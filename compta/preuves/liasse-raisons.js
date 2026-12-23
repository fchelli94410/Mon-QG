// Lot A22b (action 22) : une case non prouvée dit toujours pourquoi, et une case chiffrée non nulle est « prouvee » ou « a-prouver ».
// Fonction pure, appelée une seule fois, à l'assemblage de la liasse LMNP (liasse-entiere.js › fusionnerLiasse), refaite à chaque passage.
//  - total de la 2033-B sans cause : son défaut propre d'abord (illisible, différent du dépôt, dépôt à vérifier), puis toutes ses
//    composantes non prouvées, mêmes listes que le calcul (liasse.js) ;
//  - case chiffrée au statut plus faible que « a-prouver » : « a-prouver », ancien statut gardé dans statut_detail, causes inchangées.
// Aucun montant ne change ; aucune case ne devient ni ne cesse d'être « prouvee ».
import { ORDRE_STATUTS, PRODUITS, CHARGES } from './liasse.js';

const FISCALES = ['310', '316', '318', '322', '324', '330', '342', '350'];
/** composantes de chaque total de la 2033-B (liasse.js › tot, fiscal) */
export const COMPOSANTES_2033B = /** @type {Record<string, string[]>} */ ({
  232: PRODUITS, 264: CHARGES, 270: ['232', '264'], 310: ['232', '280', '290', '264', '294', '300', '306'],
  312: ['310'], 314: ['310'], 318: ['310', '254'], 350: ['310', '254', '342'], 352: FISCALES, 354: FISCALES, 370: ['352', '354', '360'], 372: ['352', '354', '360'],
});
const STOCK_39C = ['318', '350'];
const PLUS_FAIBLES = ['controle-different', 'lu-cabinet', 'a-corriger', 'explique', 'ouverture-n-1'];
const PROPRES = /** @type {Record<string, string>} */ ({
  illisible: 'case illisible ou absente sur la liasse déposée',
  'juge-a-verifier': 'dépôt de cette version de la liasse non prouvé',
  'hors-lot': 'case hors de la tenue',
});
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

/** @param {any[]} cases toutes les cases de la liasse @param {any} [etat39c] éléments de l'état 39 C (liasse.js) @returns {any[]} */
export function raisonsDesCases(cases, etat39c) {
  const B = new Map(cases.filter((x) => x.formulaire === '2033-B').map((x) => [x.case, x]));
  return cases.map((x) => {
    const y = x.statut !== 'prouvee' && !(Array.isArray(x.causes) && x.causes.length) ? { ...x, causes: raisons(x, B, etat39c) } : x;
    if (y !== x) y.nb_causes = y.causes.length;
    return PLUS_FAIBLES.includes(x.statut) && (chiffree(x.cabinet) || chiffree(x.juge)) ? { ...y, statut: 'a-prouver', statut_detail: x.statut } : y;
  });
}

/** compteur par statut @param {any[]} cases @returns {Record<string, number>} */
export const compterStatuts = (cases) => Object.fromEntries(ORDRE_STATUTS.map((s) => [s, cases.filter((x) => x.statut === s).length]));
