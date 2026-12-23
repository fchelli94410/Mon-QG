// Lot A22b (action 22) : une case non prouvée dit toujours pourquoi, et une case chiffrée non nulle est « prouvee » ou « a-prouver ».
// Fonction pure, appelée une seule fois, à l'assemblage de la liasse LMNP (liasse-entiere.js › fusionnerLiasse), refaite à chaque passage.
//  - total de la 2033-B sans cause : son défaut propre d'abord (illisible, différent du dépôt, dépôt à vérifier), puis toutes ses
//    composantes non prouvées, mêmes listes que le calcul (liasse.js) ;
//  - case chiffrée au statut plus faible que « a-prouver » : « a-prouver », ancien statut gardé dans statut_detail, causes inchangées.
// Aucun montant ne change ; aucune case ne devient ni ne cesse d'être « prouvee ».
// Lot A22c (action 22) : la raison est la vraie : cases calculées de la 2033-A, de la 2033-C et de l'état 39 C = leurs composantes non
// prouvées ; autres cases = leurs comptes au FEC, ouverture et écritures de l'exercice séparées (causesBilan, causesImmo).
import { ORDRE_STATUTS, PRODUITS, CHARGES } from './liasse.js';
import { RANGEES_2033C } from './liasse-pages.js';

const FISCALES = ['310', '316', '318', '322', '324', '330', '342', '350'];
/** composantes de chaque total de la 2033-B (liasse.js › tot, fiscal) */
export const COMPOSANTES_2033B = /** @type {Record<string, string[]>} */ ({
  232: PRODUITS, 264: CHARGES, 270: ['232', '264'], 310: ['232', '280', '290', '264', '294', '300', '306'],
  312: ['310'], 314: ['310'], 318: ['310', '254'], 350: ['310', '254', '342'], 352: FISCALES, 354: FISCALES, 370: ['352', '354', '360'], 372: ['352', '354', '360'],
});
/** lot A22c : composantes directes des cases calculées hors 2033-B, « formulaire|case » */
export const COMPOSANTES = /** @type {Record<string, string[]>} */ ({});
for (const [f, t] of /** @type {[string, Record<string, string[]>][]} */ ([['2033-A', { '044': ['010', '014', '028', '040'], '048': ['012', '016', '030', '042'],
  '096': ['050', '060', '064', '068', '072', '092', '080', '084'], '098': ['052', '062', '066', '070', '074', '094', '082', '086'], 110: ['044', '096'], 112: ['048', '098'],
  142: ['120', '124', '126', '130', '132', '134', '136', '137', '140'], 176: ['156', '164', '166', '172', '173', '175', '174'], 180: ['142', '154', '176'] }],
['39C', { '39C-D': ['39C-B', '39C-C'], '39C-H': ['39C-D', '39C-G'] }]])) for (const [k, ks] of Object.entries(t)) COMPOSANTES[`${f}|${k}`] = ks.map((x) => `${f}|${x}`);
Object.assign(COMPOSANTES, { '2033-A|136': ['2033-B|310'], '2033-A|182': ['2033-C|492'], '39C|39C-C': ['2033-B|318'], '39C|39C-G': ['2033-B|350'] });
// 2033-C : fin = début, augmentations, diminutions de la rangée ; total = sa colonne sur chaque rangée (la fin d'un total : ses rangées)
for (const q of RANGEES_2033C) COMPOSANTES[`2033-C|${q[3]}`] = q.slice(0, 3).map((x) => `2033-C|${x}`);
for (const [i0, a, b] of [[490, 0, 9], [570, 10, 18]]) for (let i = 1; i < 4; i++) COMPOSANTES[`2033-C|${i0 + 2 * i}`] = RANGEES_2033C.slice(a, b).map((q) => `2033-C|${q[i]}`);
const STOCK_39C = ['318', '350'];
const PLUS_FAIBLES = ['controle-different', 'lu-cabinet', 'a-corriger', 'explique', 'ouverture-n-1'];
const PROPRES = /** @type {Record<string, string>} */ ({
  illisible: 'case illisible ou absente sur la liasse déposée',
  'juge-a-verifier': 'dépôt de cette version de la liasse non prouvé',
  'hors-lot': 'case hors de la tenue',
});
/** lot A22a : 0 « sans écriture », lu au FEC du cabinet seulement */
export const SANS_ECRITURE = { cause: '0 lu au FEC du cabinet seulement (aucune écriture de l’exercice ni à-nouveau sur les comptes de cette case ; ouverture = bilan de l’an dernier déposé, PCG art. 112-2) : aucune source indépendante (relevés, pièces, papiers du gérant) ne dit 0' };
const DOTATIONS = 'dépendent de la valeur d’entrée, de la date et de la durée de chaque immobilisation, à prouver une par une (détail, s’il est calculé : fin_lmnp.dotations)';
const chiffree = (/** @type {any} */ v) => typeof v === 'number' && Number.isFinite(v) && v !== 0;

/** défaut propre de la case, indépendant de ses composantes @param {any} x @returns {any[]} */
function defautPropre(x) {
  if (x.statut === 'illisible' && x.juge !== null && x.juge !== undefined) return [{ cause: 'une annexe ou une case dont elle dépend n’est pas lue sur la liasse déposée' }];
  if (PROPRES[x.statut]) return [{ cause: PROPRES[x.statut] }];
  if (x.statut !== 'correspondance-a-verifier') return [];
  return [{ cause: x.juge !== x.cabinet ? 'montant de la liasse déposée différent du calcul' : 'un compte du FEC n’est classé dans aucune case' }];
}

/** @param {any} x case sans cause @param {Map<string, any>} B cases de la 2033-B @param {any} etat39c @returns {any[]} */
function raisons(x, B, etat39c) {
  const propre = defautPropre(x), ks = x.formulaire === '2033-B' ? COMPOSANTES_2033B[x.case] : null;
  if (!ks) return propre.length ? propre : [{ cause: 'aucune raison écrite par le calcul : à prouver' }];
  const absentes = ks.filter((k) => !B.has(k)), reste = ks.filter((k) => B.has(k) && B.get(k).statut !== 'prouvee');
  const cabinet = reste.filter((k) => B.get(k).statut === 'lu-cabinet'), autres = reste.filter((k) => !cabinet.includes(k));
  // 318 ne dépend du stock que si le résultat est bénéficiaire (liasse.js › depasse)
  const r310 = B.get('310') || {}, sert = x.case !== '318' || (r310.fec_centimes || r310.cabinet || 0) > 0;
  const stock = STOCK_39C.includes(x.case) && sert && (etat39c || {}).statut_b !== 'prouvee';
  const groupes = [autres.length && `à prouver : ${autres.join(', ')}`, cabinet.length && `lues sur les papiers du cabinet seulement : ${cabinet.join(', ')}`,
    absentes.length && `sans compte au FEC : ${absentes.join(', ')}`, stock && 'stock d’amortissements non déduits de l’an dernier (état 39 C) non prouvé'].filter(Boolean);
  if (!groupes.length) return propre.length ? propre : [{ cause: 'aucune raison écrite par le calcul : à prouver' }];
  return [...propre, { cause: `calculée à partir d’autres cases, pas encore prouvées (${groupes.join(' ; ')})` }];
}

/** lot A22c : composantes non prouvées d'une case calculée hors 2033-B @param {any} x @param {Map<string, any>} T toutes les cases @returns {any[]} */
function composantes(x, T) {
  const ks = COMPOSANTES[`${x.formulaire}|${x.case}`];
  if (!ks || x.statut === 'prouvee' || (x.causes || []).some((/** @type {any} */ y) => y && y.cause === SANS_ECRITURE.cause)) return [];
  const nom = (/** @type {string} */ k) => { const [f, c] = k.split('|'); return f === x.formulaire ? c : `${c} de la ${f}`; };
  const reste = ks.filter((k) => T.has(k) && T.get(k).statut !== 'prouvee'), cabinet = reste.filter((k) => T.get(k).statut === 'lu-cabinet' && !chiffree(T.get(k).cabinet));
  const autres = reste.filter((k) => !cabinet.includes(k)), absentes = ks.filter((k) => !T.has(k));
  const groupes = [autres.length && `à prouver : ${autres.map(nom).join(', ')}`, cabinet.length && `0 lu sur les papiers du cabinet seulement : ${cabinet.map(nom).join(', ')}`, absentes.length && `non calculées : ${absentes.map(nom).join(', ')}`].filter(Boolean);
  return groupes.length ? [...defautPropre(x), { cause: `calculée à partir d’autres cases, pas encore prouvées (${groupes.join(' ; ')})` }] : [];
}

const liste = (/** @type {string[]} */ ns) => ns.length > 12 ? `${ns.slice(0, 12).join(', ')} et ${ns.length - 12} autres` : ns.join(', ');
const bouge = (/** @type {any} */ c) => c.debit !== c.ouverture.debit || c.credit !== c.ouverture.credit;
/** 0 non prouvé d'une case touchée ou non établie @param {string[]} touches comptes touchés @param {boolean} complet FEC lu en entier */
const zero = (touches, complet) => [{ cause: touches.length ? `0 calculé sur les écritures du cabinet (comptes ${liste(touches)}) : aucune source indépendante ne dit 0`
  : !complet ? '0 non établi : FEC de l’exercice incomplet, ou compte sans case dans la liasse' : '0 au FEC du cabinet, mais la rangée de la liasse déposée porte un montant ou n’est pas lue' }];

/** lot A22c : raisons d'une case non calculée du bilan, tirées de ses comptes au FEC
 * @param {{ montant: number, comptes: string[], touches: string[], fec: Record<string, any>, complet: boolean }} e comptes = comptes au solde non nul rangés dans la case (liasseIS › a.details) */
export function causesBilan({ montant, comptes, touches, fec, complet }) {
  if (!montant && !comptes.length) return zero(touches, complet);
  const ouv = comptes.filter((n) => fec[n] && fec[n].ouverture.debit !== fec[n].ouverture.credit), an = comptes.filter((n) => fec[n] && bouge(fec[n]));
  return [...(ouv.length ? [{ cause: `ouverture au 1er janvier (comptes ${liste(ouv)}) : pas reconstruite depuis la banque et les pièces` }] : []),
    ...(an.length ? [{ cause: `écritures de l’exercice au FEC du cabinet (comptes ${liste(an)}) : pas rattachées une par une à une pièce et à un paiement dans cette case` }] : [])];
}

/** lot A22c : raisons d'une case non calculée de la 2033-C (hors ouverture non nulle)
 * @param {{ montant: number, colonne: number, amort: boolean, touches: string[], complet: boolean }} e colonne 0 début, 1 augmentations, 2 diminutions */
export function causesImmo({ montant, colonne, amort, touches, complet }) {
  if (!montant) return zero(touches, complet);
  const c = `(comptes ${liste(touches)})`;
  if (colonne === 1) return [{ cause: amort ? `dotations ou corrections de l’exercice au FEC du cabinet ${c} : ${DOTATIONS}` : `acquisitions, virements ou corrections de l’exercice au FEC du cabinet ${c} : facture et paiement à prouver achat par achat (détail, s’il est calculé : fin_lmnp.acquisitions)` }];
  return [{ cause: `sorties, virements ou reprises de l’exercice au FEC du cabinet ${c} : pièce de chaque écriture à prouver` }];
}

/** @param {any[]} cases toutes les cases de la liasse @param {any} [etat39c] éléments de l'état 39 C (liasse.js) @returns {any[]} */
export function raisonsDesCases(cases, etat39c) {
  const B = new Map(cases.filter((x) => x.formulaire === '2033-B').map((x) => [x.case, x]));
  const T = new Map(cases.map((x) => [`${x.formulaire}|${x.case}`, x]));
  return cases.map((x0) => {
    let x = x0; // lot A22c : la raison vraie en tête, les contrôles déjà écrits ensuite
    const plus = x.formulaire === '2033-B' ? (x.case === '254' && x.statut !== 'prouvee' && chiffree(x.cabinet) ? [{ cause: `dotations aux amortissements, sans facture ni paiement propre : ${DOTATIONS}` }] : []) : composantes(x, T);
    if (plus.length) x = { ...x, causes: [...plus, ...(x.causes || [])], nb_causes: (x.nb_causes || 0) + plus.length };
    const y = x.statut !== 'prouvee' && !(Array.isArray(x.causes) && x.causes.length) ? { ...x, causes: raisons(x, B, etat39c) } : x;
    if (y !== x) y.nb_causes = y.causes.length;
    return PLUS_FAIBLES.includes(x.statut) && (chiffree(x.cabinet) || chiffree(x.juge)) ? { ...y, statut: 'a-prouver', statut_detail: x.statut } : y;
  });
}

/** compteur par statut @param {any[]} cases @returns {Record<string, number>} */
export const compterStatuts = (cases) => Object.fromEntries(ORDRE_STATUTS.map((s) => [s, cases.filter((x) => x.statut === s).length]));
