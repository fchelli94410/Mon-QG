// Lot factures-dites-1 (28/12/2026), étape 77 : ce que le journal LMNP dit des factures et appels de fonds de l'exercice, d'après la liste de
// factures-etat.js demandée dans le même passage. Remplace la raison posée d'office « factures de décembre non payées non lues ».
//  - facture payée dans l'exercice, ou dont la dette est écrite au 401 de CE journal : rien à dire ;
//  - payée l'année suivante ou non payée, montant sûr, sans dette écrite : à écrire, bloque ;
//  - papier qui manque (liste fermée de factures-etat.js), montant non sûr, papier sans nature lue : à prouver, en attente ;
//  - liste absente, périmée, trop tôt, vide, illisible, ou code qui vient du calcul : « non lues », bloque.
// Aucune écriture, aucun montant rendu. Fonction pure.
import { CODES_PAPIER, ETATS, VERSION_FACTURES_ETAT } from './factures-etat.js';

export const VERSION_FACTURES_DITES = 'factures-dites-1';
export const NON_LUES = 'factures-de-decembre-non-payees-non-lues', A_ECRIRE = 'factures-de-l-exercice-a-ecrire', A_PROUVER = 'factures-de-l-exercice-a-prouver', LUES = 'factures-de-l-exercice-lues';
const LISIBLE = 'facture lisible (date, montant et numéro)', NATURE = 'papier lisible : sa nature n’est pas lue';
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const nombres = (/** @type {any} */ x) => objet(x) && Object.values(x).every((n) => Number.isSafeInteger(n) && n >= 0);

/** liste mal formée, ou nombres qui se contredisent @param {any} l @param {number} an */
function formeFausse(l, an) {
  if (!objet(l) || l.version !== VERSION_FACTURES_ETAT || l.an !== an) return true;
  if (!Array.isArray(l.lignes) || !Array.isArray(l.sans_nature) || !nombres(l.etats) || !nombres(l.autres_natures)) return true;
  if (!l.lignes.every((/** @type {any} */ x) => objet(x) && typeof x.cle === 'string' && ETATS.includes(x.etat) && typeof x.code === 'string' && typeof x.montant_sur === 'boolean' && Array.isArray(x.cles) && x.cles.includes(x.cle) && (x.montant === null || Number.isSafeInteger(x.montant)))) return true;
  if (!l.sans_nature.every((/** @type {any} */ x) => objet(x) && typeof x.cle === 'string')) return true;
  const cles = [...l.lignes.flatMap((/** @type {any} */ x) => x.cles), ...l.sans_nature.map((/** @type {any} */ x) => x.cle)];
  return new Set(cles).size !== cles.length || ETATS.some((e) => l.etats[e] !== l.lignes.filter((/** @type {any} */ x) => x.etat === e).length);
}

/**
 * @param {{ an: number, factures: { liste: any, passe: boolean, raison?: string | null } | null, veille: any, ecritures: any[] }} e
 *   factures : liste du passage (null = pas faite, raison) ; passe : délai de paiement passé ; veille : résultat de veille-cloture.js ;
 *   ecritures : écritures rendues de ce journal
 * @returns {{ codes: { code: string, nombre?: number }[], liste: any }}
 */
export function facturesDites({ an, factures, veille, ecritures }) {
  const nonLues = (/** @type {string[]} */ raisons, plus = {}) => ({ codes: [{ code: NON_LUES }], liste: { etat: 'inconnu', sorts: {}, autres_natures: {}, lignes: [], raisons, ...plus } });
  const l = factures ? factures.liste : null;
  if (!factures || !l) return nonLues([String((factures && factures.raison) || 'liste non fournie')]);
  if (factures.passe !== true) return nonLues(['délai de paiement pas encore passé']);
  if (formeFausse(l, an)) return nonLues(['liste illisible']);
  if (!l.lignes.length) return nonLues(['aucune facture dans l’année']);
  // dette au crédit d'un 401, au montant de la facture, sous la clé d'une de ses copies
  const credit = (/** @type {any} */ x) => (x.lignes || []).reduce((/** @type {number} */ t, /** @type {any} */ y) => t + (/^401/.test(String(y.compte)) ? (y.credit || 0) - (y.debit || 0) : 0), 0);
  const dettes = new Map((ecritures || []).filter((x) => String(x.source).startsWith(`dette-${an}-`)).map((x) => [String(x.source).slice(`dette-${an}-`.length), credit(x)]));
  // achat déjà dit « facture de l'exercice » par la veille, avec cette seule facture : il bloque déjà là-bas
  const achats = new Set((veille && veille.etat === 'lu' && Array.isArray(veille.operations) ? veille.operations : []).filter((/** @type {any} */ o) => o.statut === 'facture-de-l-exercice' && Array.isArray(o.pieces) && o.pieces.length === 1).map((/** @type {any} */ o) => String(o.pieces[0])));
  const sort = (/** @type {any} */ x) => {
    if (x.etat === 'payee') return ['payee', null];
    if (x.etat === 'a-prouver') return CODES_PAPIER.has(x.code) ? ['a-prouver', x.papier || LISIBLE] : ['calcul', null];
    if (x.cles.some((/** @type {string} */ c) => dettes.has(c) && dettes.get(c) === x.montant)) return ['en-dette', null];
    if (!x.montant_sur) return ['a-prouver', LISIBLE];
    return x.cles.some((/** @type {string} */ c) => achats.has(c)) ? ['achat-de-decembre', null] : ['a-ecrire', null];
  };
  const vues = [...l.lignes.map((/** @type {any} */ x) => { const [s, papier] = sort(x); return { cle: x.cle, sort: s, code: x.code, papier }; }),
    ...l.sans_nature.map((/** @type {any} */ x) => ({ cle: x.cle, sort: 'a-prouver', code: 'nature-non-lue', papier: NATURE }))];
  /** @type {Record<string, number>} */ const sorts = {};
  for (const v of vues) sorts[v.sort] = (sorts[v.sort] || 0) + 1;
  const detail = { sorts, autres_natures: { ...l.autres_natures }, lignes: vues.filter((v) => v.sort !== 'payee') };
  if (sorts.calcul) return nonLues([`${sorts.calcul} facture(s) dont le lien ou le paiement n’est pas calculé`], detail);
  const codes = [...(sorts['a-ecrire'] ? [{ code: A_ECRIRE, nombre: sorts['a-ecrire'] }] : []), ...(sorts['a-prouver'] ? [{ code: A_PROUVER, nombre: sorts['a-prouver'] }] : [])];
  return { codes: codes.length ? codes : [{ code: LUES }], liste: { etat: 'lu', ...detail, raisons: [] } };
}
