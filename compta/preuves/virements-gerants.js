// Lot A77vg (24/12/2026, étape 77) : virement d'un gérant et part des lots hors location meublée, dits « reliés » quand le mois est payé.
// Règle : config/decisions-compta.json › lmnp-gerant-virement-rapproche. Fonctions pures, jamais une exception.
//  - mois payés : jugés par journal-gerants-mois.js, rendus par journal-gerants.js (« virements_payes ») ;
//  - la ligne de banque est jugée sur le journal lui-même : une seule écriture, jamais lue en double, entière (#0), au compte de ce gérant, sans autre raison ;
//  - la part et son virement vont ensemble : jamais l'un sans l'autre, sauf mois sans part ; ni montant, ni compte, ni solde ne change.
// Cas : docs/lancements/LOT-A77vg.json.
import { PART } from './journal-gerants-lots.js';

/** seule raison levée : celle qu'écrit journal-lmnp.js pour une ligne d'intermédiaire ; un écart entre les deux ne relie plus rien, vu par les essais */
const A_LETTRER = 'relevé de l\'intermédiaire à lettrer';

export const VERSION_VIREMENTS_GERANTS = 'virements-gerants-1';
const seule = (/** @type {any[]} */ l) => (l.length === 1 ? l[0] : null);

/**
 * Virements à dire reliés, avec l'écriture de leur part (null : aucune part ce mois-là), triés.
 * @param {any[]} familles familles rendues par ecrituresGerants @param {any} journal premier journal, sans eux @returns {{ source: string, part: string | null }[]}
 */
export function virementsGerants(familles, journal) {
  try {
    /** @type {Map<string, any[]>} */ const par = new Map();
    for (const x of journal.ecritures) par.set(String(x.source), [...(par.get(String(x.source)) || []), x]);
    const uneRaison = (/** @type {string} */ source, /** @type {string} */ origine, /** @type {string} */ compte, /** @type {string} */ raison) => {
      const x = seule(par.get(source) || []), y = x && x.origine === origine ? seule(x.lignes.filter((/** @type {any} */ l) => l.compte === compte)) : null;
      return !!y && y.statut === 'a-prouver' && y.raison === raison;
    };
    const payes = familles.flatMap((/** @type {any} */ f) => f.virements_payes || []), lignes = payes.map((/** @type {any} */ v) => v.ligne), doubles = new Set(journal.listes.doubles);
    return payes.filter((/** @type {any} */ v) => v.ligne.endsWith('#0') && lignes.filter((/** @type {string} */ l) => l === v.ligne).length === 1
      && !doubles.has(v.ligne.slice(0, -2)) && uneRaison(v.ligne.slice(0, -2), 'banque', v.compte, A_LETTRER) && (v.part === null || uneRaison(v.part, 'od', v.compte, PART)))
      .map((/** @type {any} */ v) => ({ source: v.ligne.slice(0, -2), part: v.part })).sort((/** @type {any} */ a, /** @type {any} */ b) => (a.source < b.source ? -1 : 1));
  } catch { return []; }
}

/** écritures des gérants, les parts de ces virements passées « reliées » ; les autres rendues telles quelles, entrées non modifiées
 * @param {any[]} od @param {{ part: string | null }[]} virements @returns {any[]} */
export function partsReliees(od, virements) {
  const parts = new Set(virements.map((v) => v.part).filter(Boolean));
  return od.map((o) => (parts.has(o.source) ? { ...o, statut: 'reliee', lignes: o.lignes.map((/** @type {any} */ { causes: _causes, ...l }) => ({ ...l, statut: 'reliee', raison: null })) } : o));
}
