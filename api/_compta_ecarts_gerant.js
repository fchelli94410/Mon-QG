// D425 (lot 1 de l'audit « outil pro », 17/12/2026, écart A6) : D369 relie un versement de gérant reçu avec écart (crédits qui le
// nomment, dans sa fenêtre) : relié par le nom et la date, PAS au centime. Règle MAR1/D291 : automatique seulement au centime.
// La trésorerie garde l'argent lu en banque (fait), mais tant que la différence n'est pas expliquée par une pièce, le mois, le bien
// et le total sont « incomplets » (jamais un chiffre plein). Pur : lit cf.biens[].detail (lignes ecartGerant, api/_compta_cashflow.js).

/** @param {any} cf trésorerie (api/_compta_cashflow.js › cashflowLMNP) */
export function marquerEcartsGerant(cf) {
  if (!cf || !Array.isArray(cf.biens)) return cf;
  for (const b of cf.biens) {
    const xs = (Array.isArray(b && b.detail) ? b.detail : []).filter((/** @type {any} */ d) => d && d.ecartGerant);
    if (!xs.length) continue;
    const al = { texte: `${b.nom} : ${xs.length} écart${xs.length > 1 ? 's' : ''} gérant non expliqué${xs.length > 1 ? 's' : ''}`,
      detail: xs.map((/** @type {any} */ d) => String(d.libelle || '').replace(/^écart gérant\s*/, '')).join(' ; '),
      auto: 'reste « incomplet » tant qu’aucune pièce du gérant n’explique l’écart au centime (lecture de cette pièce pas encore codée), même pour 0,01 € (D425)' };
    (cf.alertes = cf.alertes || []).push(al);
    cf.manques = cf.alertes.map((/** @type {any} */ y) => y.texte);
    b.complet = false; b.alertes = [...(b.alertes || []), al]; b.manques = b.alertes.map((/** @type {any} */ y) => y.texte);
    for (const m of new Set(xs.map((/** @type {any} */ d) => d.m))) { const t = (cf.mois || [])[Number(m) - 1]; if (t) { t.complet = false; t.manques = [...(t.manques || []), `écart gérant ${b.nom}`]; } }
    if (cf.total) cf.total.complet = false;
  }
  return cf;
}
