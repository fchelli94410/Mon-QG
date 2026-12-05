// Registre 39 C par bien (05/12/2026, étape 6 ; L5, RL13) : tenu d'une année sur l'autre dans qg_etat `registre39c:<an>`.
// À la signature de la feuille LMNP d'une année, le restant à déduire H de chaque bien est gardé, avec la date de mise en
// location du bien (config/lmnp.json › biens[].miseEnLocation, sinon « à renseigner ») ; l'année suivante, B de chaque bien
// = H gardé (plus de prorata). Stock au 31/12 = total de l'état 39 C (somme des H = amortissements reportés de fin).

/** @param {any} e39 état 39 C (api/_lmnp_calculs.js etat39C) @param {number} an @param {Record<string, string>} [dates] nom du bien → AAAA-MM-JJ */
export function registreDe(e39, an, dates = {}) {
  const biens = e39.biens.map((b) => ({ nom: b.nom, miseEnLocation: dates[b.nom] || null, B: b.B, C: b.C, G: b.G, H: b.H }));
  return { an, stock: e39.total.H, biens, sansDate: biens.filter((b) => !b.miseEnLocation).map((b) => b.nom), sommeOk: biens.reduce((s, b) => s + b.H, 0) + (e39.nonReparti?.H || 0) === e39.total.H };
}
/** B de chaque bien pour l'année `an` = H gardé au registre de `an - 1` (vide si pas de registre). */
export async function bDuRegistre(an, lire) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const r = await lit(`registre39c:${an - 1}`).catch(() => null);
  return r && Array.isArray(r.biens) ? Object.fromEntries(r.biens.filter((b) => b.H).map((b) => [b.nom, b.H])) : {};
}
/** Dates de mise en location lues dans config/lmnp.json (par nom de bien). */
export async function datesMiseEnLocation() {
  const { LMNP } = await import('./_config.js');
  return Object.fromEntries((/** @type {any} */ (LMNP).biens || []).filter((b) => b.miseEnLocation).map((b) => [b.nom, b.miseEnLocation]));
}
