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

/** Lève une erreur (status 423) si l'écriture n'est pas permise. @param {{ lire?: () => Promise<any>, maintenant?: number }} [o] */
export async function porteEcriture({ lire, maintenant = Date.now() } = {}) {
  let v;
  try {
    v = await (lire || (async () => (await import('./_souvenirs.js')).etatLire('sauvegarde')))();
  } catch (e) {
    if (e && e.pasBranchee && !lire) return { ok: true, sansBase: true };
    throw Object.assign(new Error('Enregistrement refusé : impossible de vérifier la dernière sauvegarde (' + String((e && e.message) || e).slice(0, 80) + '). Réessaie dans quelques minutes.'), { status: 423, lecture: true });
  }
  const s = sauvegardeRecente(v && v.quand, maintenant);
  if (!s.ok) throw Object.assign(new Error(`Enregistrement refusé : ${s.raison}. Relance la sauvegarde (robot « Sauvegarde de la base ») puis réessaie.`), { status: 423, lecture: true });
  return { ok: true };
}
