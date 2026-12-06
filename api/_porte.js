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

/** Lève une erreur (status 423) si l'écriture n'est pas permise. V6 : avec `periode` ({ decl, an, ans? }), une période validée
 * (feuille signée) exige un motif écrit ; la réponse porte alors `verrou` (à passer à avecVersion, qui fait l'écriture).
 * ans = toutes les années que l'écriture touche (une décision « une fois » vaut aussi pour les années voisines).
 * @param {{ lire?: () => Promise<any>, maintenant?: number, periode?: { decl: string, an: number, ans?: number[] }, motif?: string, lireEtat?: (k: string) => Promise<any> }} [o] */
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
  const verrou = await verrouPeriode({ decl: periode.decl, an: periode.an, ans: periode.ans, motif, lireEtat });
  return { ok: true, verrou };
}

// V6 (06/12/2026) : période validée = verrouillée. Une période (déclaration + année) est validée quand Franck a signé sa feuille
// (qg_etat `signature:<decl>:<an>`, api/_signature.js). Ensuite, toute écriture qui touche cette période passe par la même porte :
//  - sans motif écrit (10 caractères au moins) : refusée (423) AVANT toute écriture ;
//  - avec motif : avecVersion garde la modification « en attente » dans qg_etat `versions:<decl>:<an>` (avant, après, motif,
//    qui, quand, empreinte de la signature), fait l'écriture, puis la confirme ; écriture en échec = version retirée (jamais de
//    version fantôme). Numéro = n-ième modification depuis CETTE signature (repart à 1 à chaque nouvelle signature).
//  - l'ancienne décision reste lisible (versionsDe : versions confirmées).
// Les robots de nuit ne posent plus de question sur une période signée : alerte unique (alerteVerrou) à la place.
// Sans base branchée (tests, machine de travail), aucune signature n'existe : rien n'est verrouillé.
// tests/periodes-verrouillees.test.js. Reste (docs/MATRICE-EXIGENCES.md V6) : plusieurs serveurs en même temps (file d'attente locale).
export const MOTIF_MIN = 10;
export const motifValide = (m) => String(m || '').trim().length >= MOTIF_MIN;
export const MESSAGE_VERROU = 'Année validée : demande la correction à Claude avec un motif';

const etatParDefaut = async () => (await import('./_souvenirs.js')).etatLire;

// Années que touche une décision LMNP : « …|unique » et « fic|… → ignore » valent aussi pour l'année d'avant et d'après
// (decisionsCorrigees de api/_lmnp.js, lues par etatLMNP) ; une année voisine signée est donc verrouillée elle aussi.
/** @param {string} cle @param {string} decision @param {number} an */
export function anneesTouchees(cle, decision, an) {
  return /\|unique$/.test(String(cle)) || (/^fic\|/.test(String(cle)) && decision === 'ignore') ? [an - 1, an, an + 1] : [an];
}

/** Années signées parmi `ans` (lecture seule). Lève si la base est illisible ; sans base : [].
 * @param {string} decl @param {number[]} ans @param {((k: string) => Promise<any>) | null} [lireEtat] */
export async function anneesSignees(decl, ans, lireEtat = null) {
  const lit = lireEtat || await etatParDefaut();
  const { valeurEtat } = await import('./_etat.js');
  const out = [];
  for (const a of [...new Set(ans.map(Number))].sort()) {
    let s;
    try { s = await lit(`signature:${decl}:${a}`); } catch (e) { if (e && e.pasBranchee && !lireEtat) return []; throw e; }
    const sig = valeurEtat(s);
    if (sig && sig.empreinte) out.push({ an: a, quand: sig.quand || null, qui: sig.qui || null, empreinte: sig.empreinte });
  }
  return out;
}

/** Période verrouillée ? Lève 423 si une année touchée est signée et que le motif manque.
 * @param {{ decl: string, an: number, ans?: number[], motif?: string, lireEtat?: (k: string) => Promise<any> }} o */
export async function verrouPeriode({ decl, an, ans, motif, lireEtat }) {
  let signes;
  try { signes = await anneesSignees(decl, ans && ans.length ? [an, ...ans] : [an], lireEtat || null); }
  catch (e) { throw Object.assign(new Error(`Enregistrement refusé : impossible de savoir si ${decl} ${an} est validée (${String((e && e.message) || e).slice(0, 80)}). Réessaie dans quelques minutes.`), { status: 423, lecture: true }); }
  if (!signes.length) return { verrouillee: false };
  if (!motifValide(motif)) throw Object.assign(new Error(`${MESSAGE_VERROU} (${decl} ${signes.map((x) => x.an).join(', ')}, signée le ${String(signes[0].quand || '').slice(0, 10) || '?'}).`), { status: 423, verrou: true, annees: signes.map((x) => x.an) });
  return { verrouillee: true, decl, an, motif: String(motif).trim(), signes, signature: signes[0] };
}

// File d'attente par liste (un serveur) : lire-modifier-écrire l'un après l'autre.
const files = new Map();
function enFile(k, fn) { const p = (files.get(k) || Promise.resolve()).then(fn, fn); files.set(k, p.catch(() => {})); return p; }
async function modifierListe(k, fn, lireEtat, ecrireEtat) {
  return enFile(k, async () => {
    const lit = lireEtat || await etatParDefaut();
    const ecrit = ecrireEtat || (await import('./_souvenirs.js')).etatEcrire;
    const { listeDe } = await import('./_etat.js');
    const liste = listeDe(await lit(k));
    const { liste: nouvelle, valeur } = fn(liste);
    if (nouvelle !== liste) await ecrit(k, nouvelle);
    return valeur;
  });
}

/**
 * Fait l'écriture `ecrire` en gardant la version si la période est verrouillée : « en attente » avant, confirmée après succès,
 * retirée si l'écriture échoue (exception ou { erreur }). Sans verrou : écriture seule. → { resultat, version }
 * @param {{ verrou: any, cle: string, avant: any, apres: any, qui?: string, quand?: string, lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any> }} o
 * @param {() => Promise<any>} ecrire
 */
export async function avecVersion({ verrou, cle, avant, apres, qui = 'Franck', quand = new Date().toISOString(), lireEtat, ecrireEtat }, ecrire) {
  if (!verrou || !verrou.verrouillee) return { resultat: await ecrire(), version: null };
  const id = `${quand}|${Math.random().toString(36).slice(2, 10)}`;
  const cles = verrou.signes.map((s) => ({ k: `versions:${verrou.decl}:${s.an}`, s }));
  for (const { k, s } of cles) {
    await modifierListe(k, (l) => ({ liste: [...l, { id, cle, etat: 'en attente', avant: avant === undefined ? null : avant, apres, motif: verrou.motif, qui, quand, signature: s.empreinte, ecritDans: verrou.an }] }), lireEtat, ecrireEtat);
  }
  const retirer = async () => { for (const { k } of cles) await modifierListe(k, (l) => ({ liste: l.filter((v) => !v || v.id !== id) }), lireEtat, ecrireEtat).catch(() => {}); };
  let resultat;
  try { resultat = await ecrire(); } catch (e) { await retirer(); throw e; }
  if (resultat && resultat.erreur) { await retirer(); return { resultat, version: null }; }
  let premiere = null;
  for (const { k, s } of cles) {
    const v = await modifierListe(k, (l) => {
      const n = l.filter((x) => x && x.etat === 'confirmée' && x.cle === cle && x.signature === s.empreinte).length + 1;
      let trouvee = null;
      const liste = l.map((x) => (x && x.id === id ? (trouvee = { ...x, etat: 'confirmée', version: n }) : x));
      return { liste, valeur: trouvee };
    }, lireEtat, ecrireEtat);
    if (!premiere) premiere = v;
  }
  return { resultat, version: premiere };
}

/** Versions confirmées d'une période (toutes, ou celles d'une clé), de la plus ancienne à la plus récente.
 * @param {string} decl @param {number} an @param {string|null} [cle] @param {((k: string) => Promise<any>) | null} [lireEtat] */
export async function versionsDe(decl, an, cle = null, lireEtat = null) {
  const { listeDe } = await import('./_etat.js');
  const liste = listeDe(await (lireEtat || await etatParDefaut())(`versions:${decl}:${an}`)).filter((v) => v && v.etat === 'confirmée');
  return cle ? liste.filter((v) => v.cle === cle) : liste;
}

/**
 * Alerte lisible, une seule fois par (déclaration, année, sujet) : une réponse ou une question de la nuit qui toucherait une
 * période signée n'écrit rien et ne tourne pas en boucle. Gardée dans qg_etat « verrou-alertes » ; tache(t) : tâche Mon QG
 * (par défaut : cœur, source « garde », clé unique). → { nouvelle, texte }
 * @param {{ decl: string, an: number, sujet: string, quoi?: string }} a
 * @param {{ lireEtat?: (k: string) => Promise<any>, ecrireEtat?: (k: string, v: any) => Promise<any>, tache?: ((t: any) => Promise<any>) | null }} [deps]
 */
export async function alerteVerrou({ decl, an, sujet, quoi = '' }, { lireEtat, ecrireEtat, tache } = {}) {
  const id = `${decl}:${an}:${sujet}`;
  const texte = `${decl.toUpperCase()} ${an} : année validée : à corriger avec un motif via Claude${quoi ? ` (${quoi})` : ''}`;
  const nouvelle = await modifierListe('verrou-alertes', (l) => (l.some((x) => x && x.id === id) ? { liste: l, valeur: false } : { liste: [...l, { id, texte, le: new Date().toISOString() }].slice(-500), valeur: true }), lireEtat, ecrireEtat);
  if (nouvelle) {
    const t = { titre: texte.slice(0, 160), detail: `Une réponse ou une question touchait une année dont la feuille est signée : rien n'a été écrit. ${MESSAGE_VERROU}.`, source_id: `verrou:${id}` };
    const creer = tache !== undefined ? tache : async (x) => {
      const { coeurActif } = await import('./_coeur/robots.js');
      if (!coeurActif()) return null;
      return (await import('./_coeur/index.js')).coeur({ qui: 'garde' }).creerTache({ ...x, date: new Date().toISOString().slice(0, 10), source: 'garde', forcer: true });
    };
    if (creer) await creer(t).catch((e) => console.warn('alerte verrou', e.message));
  }
  return { nouvelle, texte };
}
