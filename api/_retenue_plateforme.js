// D485 (23/12/2026, COL18) : une commission de plateforme n'est jamais débitée du compte : elle est retenue sur un versement.
// Une facture « sans paiement » (api/_rien_en_trop.js) devient « déduite du versement » avec DEUX preuves lues :
//   1. la facture dit « sera déduit du paiement … aucun paiement n'est requis » et imprime établissement, numéro, mois et total ;
//   2. l'export de versements (api/_compta_releves.js) montre la même retenue au centime : somme des retenues des séjours de CET
//      établissement partis ce mois-là, plus les ajustements de commission qui portent le NUMÉRO de cette facture.
// Une seule preuve, un montant, un mois ou un établissement différent : la question se pose comme avant. Une retenue ne règle
// qu'une facture. Panne de lecture : question reportée (reporter), jamais un vert. Rien n'est fermé ni écrit en comptabilité.
export const CLE_LUES = 'rien-en-trop:retenues', STATUT = 'déduite du versement', VERSION = 1;
const plat = (/** @type {any} */ s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cents = (/** @type {string | undefined} */ s) => (s && /^\d{1,3}(?: ?\d{3})*,\d{2}$/.test(s) ? Number(s.replace(/[ ,]/g, '')) : null);

/** ce qu'imprime la facture, par clé de plateforme (= payeur des relevés) : config/lmnp.json › nuits.versements.<clé>.factureDeduite */
const motifsDe = (/** @type {any} */ versements) => Object.fromEntries(Object.entries(versements || {}).filter(([, r]) => r && r.factureDeduite).map(([cle, r]) => {
  const f = /** @type {any} */ (r).factureDeduite, re = (/** @type {string} */ x) => new RegExp(x, 'i');
  return [cle, { phrases: f.phrases.map(re), etablissement: re(f.etablissement), numero: re(f.numero), periode: re(f.periode), total: re(f.total) }];
}));

/** Texte de la facture → { etablissement, numero, mois, total } si elle dit être déduite et que tout est lu ; null sinon. Pur. */
export function lireFactureDeduite(/** @type {any} */ m, /** @type {any} */ texte) {
  const t = String(Array.isArray(texte) ? texte.join(' ') : texte || '').replace(/\s+/g, ' ');
  if (!m || !m.phrases.every((r) => r.test(t))) return null;
  const etablissement = (m.etablissement.exec(t) || [])[1], numero = (m.numero.exec(t) || [])[1], p = m.periode.exec(t), total = cents((m.total.exec(t) || [])[1]);
  if (!etablissement || !numero || !p || !total) return null;
  const finDuMois = new Date(Date.UTC(Number(p[3]), Number(p[2]), 0)).getUTCDate();
  if (p[1] !== '01' || p[2] !== p[5] || p[3] !== p[6] || Number(p[4]) !== finDuMois) return null; // un mois entier, sinon rien d'affirmé
  return { etablissement, numero, mois: `${p[3]}-${p[2]}`, total };
}

/** Lignes de l'export qui font la retenue de cette facture : séjours du mois, puis ajustements à son numéro. Pur. */
export function lignesRetenues(/** @type {any[]} */ lignes, /** @type {string} */ cle, /** @type {{ etablissement: string, numero: string, mois: string }} */ f) {
  return (lignes || []).filter((l) => l && l.payeur === cle && l.versement && l.cleBien === f.etablissement && (l.ajustement === undefined ? l.mois === f.mois : l.ajustement === f.numero));
}
const somme = (/** @type {any[]} */ ls) => ls.reduce((a, l) => a + l.retenues, 0);

// PDF à ouvrir ? Seulement si une retenue d'un établissement et d'un mois, avec ou sans ajustements, fait le montant de la fiche
function possible(/** @type {any[]} */ lignes, /** @type {string} */ cle, /** @type {number} */ c) {
  const ls = (lignes || []).filter((l) => l && l.payeur === cle && l.versement), parMois = new Map();
  for (const l of ls) if (l.ajustement === undefined) { const k = `${l.cleBien}|${l.mois}`; parMois.set(k, (parMois.get(k) || 0) + l.retenues); }
  return [...parMois].some(([k, n]) => n === c || ls.some((l) => l.ajustement !== undefined && k.startsWith(`${l.cleBien}|`)));
}

/**
 * Pose le statut « déduite du versement » (et sa preuve) sur les verdicts réglés ; les autres ne changent pas, sauf
 * « reporter: true » quand une lecture est en panne (la question attend la nuit suivante).
 * @param {any[]} verdicts @param {{ releves: () => Promise<any>, texte: (v: any) => Promise<any>, versements: any, memoire?: Record<string, any> }} o
 * @returns {Promise<{ erreurs: string[], memoire: Record<string, any>, change: boolean }>}
 */
export async function reglerRetenues(verdicts, { releves, texte, versements, memoire = {} }) {
  const motifs = /** @type {Record<string, any>} */ (motifsDe(versements)), plateformeDe = (/** @type {any} */ v) => Object.keys(motifs).find((c) => plat(v.fournisseur).includes(c)) || null;
  const erreurs = /** @type {string[]} */ ([]), neuf = /** @type {Record<string, any>} */ ({});
  const c = (verdicts || []).filter((v) => v.statut === 'sans paiement' && v.dest === 'LMNP' && !v.devise && v.montant > 0 && plateformeDe(v))
    .map((v) => ({ v, cle: /** @type {string} */ (plateformeDe(v)), centimes: Math.round(v.montant * 100), lue: /** @type {any} */ (null) }));
  if (!c.length) return { erreurs, memoire, change: false };
  const panne = (/** @type {any} */ e, /** @type {any[]} */ vs, /** @type {string} */ quoi) => { if (e && e.reconnect) throw e; for (const v of vs) v.reporter = true; erreurs.push(`${quoi} : ${(e && e.message) || e}`); };
  let lignes, pannes = /** @type {any[]} */ ([]);
  try { const r = (await releves()) || {}; lignes = r.lignes || []; pannes = r.pannes || []; } catch (e) { panne(e, c.map((x) => x.v), 'export de versements non lu (question reportée)'); return { erreurs, memoire, change: false }; }
  const aLire = c.filter((x) => possible(lignes, x.cle, x.centimes));
  for (let i = 0; i < aLire.length; i += 5) await Promise.all(aLire.slice(i, i + 5).map(async (x) => {
    const k = `${VERSION}|${x.v.id}|${x.v.modifie || ''}`;
    try { x.lue = x.v.modifie && memoire[k] !== undefined ? memoire[k] : lireFactureDeduite(motifs[x.cle], await texte(x.v)); } catch (e) { panne(e, [x.v], 'facture de plateforme non lue (question reportée)'); return; }
    if (x.v.modifie && x.lue) neuf[k] = x.lue;
  }));
  const prises = new Set();
  for (const x of aLire) {
    if (!x.lue || x.lue.total !== x.centimes) continue;
    const k = `${x.cle}|${x.lue.etablissement}|${x.lue.mois}`, ls = lignesRetenues(lignes, x.cle, x.lue);
    if (prises.has(k) || somme(ls) !== x.centimes) continue;
    prises.add(k);
    x.v.statut = STATUT;
    x.v.preuve = { fichier: ls[0].fichier, mois: x.lue.mois, versements: [...new Set(ls.map((l) => l.versement))] };
  }
  // export ou dossier pas lu cette nuit (relevesVersements le dit sans lever d'erreur) : la retenue peut y être, question reportée
  for (const cle of new Set(c.map((x) => x.cle))) {
    const p = pannes.filter((x) => !x.cle || x.cle === cle), vs = c.filter((x) => x.cle === cle && x.v.statut !== STATUT).map((x) => x.v);
    if (p.length && vs.length) panne(p.map((x) => x.message).join(' ; '), vs, 'export de versements non lu (question reportée)');
  }
  const change = JSON.stringify(Object.keys(neuf).sort()) !== JSON.stringify(Object.keys(memoire).sort());
  return { erreurs, memoire: neuf, change };
}
