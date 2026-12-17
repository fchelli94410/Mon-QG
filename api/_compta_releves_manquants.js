// D424 (lot 1 de l'audit « outil pro », 17/12/2026, écart A2) : relevé manquant = trésorerie incomplète. Pur : prend les comptes
// manquants (api/_banque_juge.js › comptesManquants : { compte, mois: ['AAAA-MM'] }) et marque, pour chaque mois de l'année jusqu'au
// dernier mois clos : le mois, le(s) bien(s) du compte s'il est attitré (biensDe), et le total « incomplets », avec une alerte sans montant.
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/**
 * @param {any} cf trésorerie (api/_compta_cashflow.js › cashflowLMNP)
 * @param {Array<{ compte: string, mois: string[] }>} manquants
 * @param {{ an: number, moisMax: number, biensDe: (compte: string) => string[]|null }} o
 */
export function marquerRelevesManquants(cf, manquants, { an, moisMax, biensDe }) {
  if (!cf) return cf;
  for (const m of manquants || []) {
    const nums = [...new Set((m.mois || []).filter((x) => String(x).startsWith(`${an}-`)).map((x) => Number(String(x).slice(5, 7))).filter((n) => n >= 1 && n <= moisMax))].sort((a, b) => a - b);
    if (!nums.length) continue;
    const noms = biensDe(m.compte) || [];
    const al = { texte: `Relevé ${m.compte} manquant : ${nums.map((n) => MOIS[n - 1]).join(', ')} ${an}`,
      detail: `aucun relevé lu pour ces mois : des opérations peuvent manquer${noms.length ? ` (${noms.join(', ')})` : ' (compte de plusieurs activités : bien inconnu)'}.`,
      auto: 'le robot du PC le télécharge (lecture seule) ; le total reste « incomplet » jusque-là (D424)' };
    (cf.alertes = cf.alertes || []).push(al);
    cf.manques = cf.alertes.map((/** @type {any} */ y) => y.texte);
    for (const n of nums) { const t = (cf.mois || [])[n - 1]; if (t) { t.complet = false; t.manques = [...(t.manques || []), `relevé ${m.compte} manquant`]; } }
    for (const b of (cf.biens || []).filter((/** @type {any} */ x) => noms.includes(x.nom))) { b.complet = false; b.alertes = [...(b.alertes || []), al]; b.manques = b.alertes.map((/** @type {any} */ y) => y.texte); }
    if (cf.total) cf.total.complet = false;
  }
  return cf;
}
