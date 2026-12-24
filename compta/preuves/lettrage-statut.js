// Lot A77ls (24/12/2026, étape 77) : lignes de banque d'une plateforme dont le lettrage prouve le document en face.
// Règles : config/decisions-compta.json › lmnp-lettrage-plateformes et lmnp-lettrage-booking. Fonction pure.
//  - seules les lignes de banque d'un groupe lettré (compta/preuves/lettrage-lmnp.js) dont toutes les autres lignes sont déjà reliées ou prouvées ;
//  - une ligne de séjour, de facture ou de reçu encore « à prouver », absente ou en double : le groupe ne prouve rien ;
//  - rien d'autre ne change : ni montant, ni compte, ni solde ; les autres lignes gardent leur propre statut.
// Cas : docs/lancements/LOT-A77ls.json.
export const VERSION_LETTRAGE_STATUT = 'lettrage-statut-1';
const PROUVES = ['prouve', 'reliee'];

/**
 * Sources des lignes de banque à dire « reliées », triées ; lettrage ou journal en erreur, illisible ou absent : aucune.
 * @param {any} lettrage résultat de lettrageLmnp @param {any} journal journal lu par ce lettrage @returns {string[]}
 */
export function virementsLettres(lettrage, journal) {
  try {
    if (!lettrage || lettrage.erreur || !journal || journal.erreur) return [];
    return lettrage.comptes.flatMap((/** @type {any} */ c) => {
      /** @type {Map<string, { banque: boolean, prouve: boolean }[]>} */ const par = new Map();
      for (const x of journal.ecritures) for (const y of x.lignes) if (y.compte === c.compte) par.set(String(x.source), [...(par.get(String(x.source)) || []), { banque: x.origine === 'banque', prouve: PROUVES.includes(y.statut) }]);
      return c.groupes.flatMap((/** @type {any} */ g) => {
        const lues = g.sources.map((/** @type {string} */ s) => ({ s, l: par.get(s) || [] }));
        if (lues.some((/** @type {any} */ x) => x.l.length !== 1)) return [];
        const autres = lues.filter((/** @type {any} */ x) => !x.l[0].banque);
        return autres.length && autres.every((/** @type {any} */ x) => x.l[0].prouve) ? lues.filter((/** @type {any} */ x) => x.l[0].banque).map((/** @type {any} */ x) => x.s) : [];
      });
    }).sort();
  } catch { return []; }
}
