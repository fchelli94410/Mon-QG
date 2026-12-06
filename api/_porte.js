// Porte d'écriture compta (05/12/2026, exigence SEC1 ; spécifications techniques ST2) : une écriture sur les vraies données
// (registre LMNP, décisions, chiffres notés, fiches des pièces) est refusée si la dernière sauvegarde réussie de la base a plus
// de 26 h. La sauvegarde de nuit (.github/workflows/sauvegarde.yml) écrit sa date dans qg_etat (clé « sauvegarde ») une fois la
// restauration vérifiée (api/_garde.js sauvegardeFaite). Sans base branchée (tests, machine de travail), rien à sauvegarder :
// la porte laisse passer. Base illisible = refus (on ne sait pas). tests/porte-ecriture.test.js.

export const SAUVEGARDE_MAX_H = 26;

/** @param {string|null|undefined} derniere @param {number} [maintenant] */
export function sauvegardeRecente(derniere, maintenant = Date.now()) {
  const t = Date.parse(String(derniere || ''));
  if (Number.isNaN(t)) return { ok: false, age_h: null, raison: 'aucune sauvegarde réussie connue' };
  const age = (maintenant - t) / 3600e3;
  return age <= SAUVEGARDE_MAX_H ? { ok: true, age_h: Math.round(age * 10) / 10 } : { ok: false, age_h: Math.round(age * 10) / 10, raison: `dernière sauvegarde réussie il y a ${Math.round(age)} h (plus de ${SAUVEGARDE_MAX_H} h)` };
}

/** Lève une erreur (status 423) si l'écriture n'est pas permise. V6 : avec `periode` ({ decl, an }), une période validée
 * (feuille signée) exige un motif écrit ; la réponse porte alors `verrou` (à passer à nouvelleVersion avant d'écrire).
 * @param {{ lire?: () => Promise<any>, maintenant?: number, periode?: { decl: string, an: number }, motif?: string, lireEtat?: (k: string) => Promise<any> }} [o] */
export async function porteEcriture({ lire, maintenant = Date.now(), periode, motif, lireEtat } = {}) {
  let v;
  try {
    v = await (lire || (async () => (await import('./_souvenirs.js')).etatLire('sauvegarde')))();
  } catch (e) {
    if (e && e.pasBranchee && !lire) return { ok: true, sansBase: true };
    throw Object.assign(new Error('Enregistrement refusé : impossible de vérifier la dernière sauvegarde (' + String((e && e.message) || e).slice(0, 80) + '). Réessaie dans quelques minutes.'), { status: 423, lecture: true });
  }
  const s = sauvegardeRecente(v && v.quand, maintenant);
  if (!s.ok) throw Object.assign(new Error(`Enregistrement refusé : ${s.raison}. Relance la sauvegarde (robot « Sauvegarde de la base ») puis réessaie.`), { status: 423, lecture: true });
  if (!periode) return { ok: true };
  const verrou = await verrouPeriode({ decl: periode.decl, an: periode.an, motif, lireEtat });
  return { ok: true, verrou };
}

// V6 (06/12/2026) : période validée = verrouillée. Une période (déclaration + année) est validée quand Franck a signé sa feuille
// (qg_etat `signature:<decl>:<an>`, api/_signature.js). Ensuite, toute écriture sur cette période passe par la même porte :
//  - sans motif écrit (10 caractères au moins) : refusée (423), rien n'est écrit ;
//  - avec motif : acceptée comme NOUVELLE VERSION ; l'ancienne valeur, la nouvelle, le motif, qui et quand sont gardés dans
//    qg_etat `versions:<decl>:<an>` (liste, jamais effacée) AVANT l'écriture : l'ancienne décision reste lisible (versionsDe).
// Sans base branchée (tests, machine de travail), aucune signature n'existe : rien n'est verrouillé.
// tests/periodes-verrouillees.test.js.
export const MOTIF_MIN = 10;
export const motifValide = (m) => String(m || '').trim().length >= MOTIF_MIN;

const etatParDefaut = async () => (await import('./_souvenirs.js')).etatLire;

/** Période verrouillée ? Lève 423 si elle l'est et que le motif manque.
 * @param {{ decl: string, an: number, motif?: string, lireEtat?: (k: string) => Promise<any> }} o */
export async function verrouPeriode({ decl, an, motif, lireEtat }) {
  let s;
  try { s = await (lireEtat || await etatParDefaut())(`signature:${decl}:${an}`); }
  catch (e) {
    if (e && e.pasBranchee && !lireEtat) return { verrouillee: false, sansBase: true };
    throw Object.assign(new Error(`Enregistrement refusé : impossible de savoir si ${decl} ${an} est validée (${String((e && e.message) || e).slice(0, 80)}). Réessaie dans quelques minutes.`), { status: 423, lecture: true });
  }
  const { valeurEtat } = await import('./_etat.js');
  const sig = valeurEtat(s);
  if (!sig || !sig.empreinte) return { verrouillee: false };
  const le = String(sig.quand || '').slice(0, 10);
  if (!motifValide(motif)) throw Object.assign(new Error(`Période ${decl} ${an} validée par ${sig.qui || 'Franck'}${le ? ' le ' + le : ''} : modification refusée sans motif écrit (motif de ${MOTIF_MIN} caractères au moins). Avec un motif, une nouvelle version est créée et l'ancienne reste lisible.`), { status: 423, verrou: true });
  return { verrouillee: true, decl, an, motif: String(motif).trim(), signature: { quand: sig.quand || null, qui: sig.qui || null, empreinte: sig.empreinte } };
}

const filesVersions = new Map();
/** Garde une nouvelle version (avant / après / motif / qui / quand) d'une valeur d'une période verrouillée. Rien n'est effacé.
 * @param {{ verrou: any, cle: string, avant: any, apres: any, qui?: string, quand?: string, lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any> }} o */
export async function nouvelleVersion({ verrou, cle, avant, apres, qui = 'Franck', quand = new Date().toISOString(), lireEtat, ecrireEtat }) {
  if (!verrou || !verrou.verrouillee) return null;
  const k = `versions:${verrou.decl}:${verrou.an}`;
  const tache = async () => {
    const lit = lireEtat || await etatParDefaut();
    const ecrit = ecrireEtat || (await import('./_souvenirs.js')).etatEcrire;
    const { listeDe } = await import('./_etat.js');
    const liste = listeDe(await lit(k));
    const version = liste.filter((v) => v && v.cle === cle).length + 2; // version 1 = la valeur validée par la signature
    const v = { cle, version, avant: avant === undefined ? null : avant, apres, motif: verrou.motif, qui, quand, signature: verrou.signature.empreinte };
    await ecrit(k, [...liste, v]);
    return v;
  };
  const p = (filesVersions.get(k) || Promise.resolve()).then(tache, tache);
  filesVersions.set(k, p.catch(() => {}));
  return p;
}

/** Versions gardées d'une période (toutes, ou celles d'une clé), de la plus ancienne à la plus récente. */
export async function versionsDe(decl, an, cle = null, lireEtat = null) {
  const { listeDe } = await import('./_etat.js');
  const liste = listeDe(await (lireEtat || await etatParDefaut())(`versions:${decl}:${an}`));
  return cle ? liste.filter((v) => v && v.cle === cle) : liste;
}
