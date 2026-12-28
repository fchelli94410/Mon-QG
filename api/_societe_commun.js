// Règles communes aux sociétés à l'impôt sur les sociétés (07/12/2026, exigence T13 : sorties de api/_chelsy.js, où elles
// étaient rangées par habitude ; api/_chelsy.js les ré-exporte). Taux et plafonds lus dans config/fiscalite.json.
import { FISCALITE } from './_config.js';

// Impôt sur les sociétés : 15 % jusqu'à 42 500 € de bénéfice (PME), 25 % au-delà
// lot is-cadre-c-1 : plafond facultatif (ramené à la durée de l'exercice ; 0 = conditions du taux réduit non remplies, tout au taux normal)
/** @param {number} resultatFiscal @param {{ plafond?: number }} [o] */
export function impotSocietes(resultatFiscal, { plafond } = {}) {
  const t = FISCALITE.impotSocietes; // config/fiscalite.json
  const r = Math.max(0, Math.round(resultatFiscal)), p = plafond === undefined ? t.plafondTauxReduit : plafond;
  return Math.round(Math.min(r, p) * t.tauxReduit + Math.max(0, r - p) * t.tauxNormal);
}

// 04/12 (audit B1/B2) : report des pertes (déficits) d'impôt sur les sociétés, commun à FCI et Chelsy.
// stock = pertes à reporter au début de l'année ; resultat = résultat fiscal de l'année.
// Perte : elle s'ajoute au stock. Bénéfice : le stock l'efface jusqu'à 1 M€ + 50 % de la part au-delà (CGI art. 209),
// jamais plus que le stock (le stock ne devient jamais négatif). Rend { imputes, imposable, fin }.
export function reporterDeficits(stock, resultat) {
  const s = Math.max(0, Math.round(stock || 0)), r = Math.round(resultat || 0);
  if (r <= 0) return { imputes: 0, imposable: 0, fin: s - r };
  const t = FISCALITE.reportDeficitsIS; // config/fiscalite.json
  const plafond = t.franchise + t.tauxAuDela * Math.max(0, r - t.franchise);
  const imputes = Math.round(Math.min(s, r, plafond));
  return { imputes, imposable: r - imputes, fin: s - imputes };
}

// 04/12 (audit M10/B11) : années lues dans la configuration (clé « annee2025 » = année clôturée), jamais écrites en dur ;
// mois de loyer connus (estimation.moisLoyerConnus) : la même valeur sert au calcul ET au libellé affiché.
// (Garder le nombre de mois à côté du montant dans la base commune demanderait de migrer config/commun.json : pas fait.)
export const anneeDe = (config) => Math.max(0, ...Object.keys(config).filter((k) => /^annee\d{4}$/.test(k)).map((k) => Number(k.slice(5)))); // 07/12 (T13) : la plus récente
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const moisConnus = (n) => (n >= 12 ? '12 mois' : n <= 1 ? MOIS[0] : `${MOIS[0]} à ${MOIS[n - 1]}`);
export const moisRestants = (n) => (n >= 12 ? '' : n === 11 ? MOIS[11] : n === 10 ? `${MOIS[10]} et ${MOIS[11]}` : `${/^[aeiou]/.test(MOIS[n]) ? 'd’' : 'de '}${MOIS[n]} à ${MOIS[11]}`);

// Exigence C3 : la part de Chelsy dans chaque SCI se calcule depuis les comptes de la SCI
// (résultat de l'exercice × parts détenues / parts totales, arrondi à l'euro comme la 2072-AN2).
export const quotePartSCI = (s) => Math.round(s.resultat * s.parts / s.totalParts);
export const quotesPartsSCI = (sci) => Object.fromEntries(Object.entries(sci).map(([id, s]) => [id, quotePartSCI(s)]));

/** Lignes « Argent et dettes au 31/12 » de l'écran d'une société : libellés et ordre lus dans config/<id>.json › libellesBilan,
 * montants dans le bloc bilan de l'année close ; une ligne sans montant lu est gardée avec null (affichée « – »). 07/12 (T13).
 * @param {any} cfg @param {any} bilan @returns {Array<{ cle: string, libelle: string, montant: number|null, dette: boolean }>} */
export function argentDu(cfg, bilan) {
  return Object.entries((cfg && cfg.libellesBilan) || {}).map(([cle, l]) => ({ cle, libelle: String(l.libelle), montant: bilan && bilan[cle] != null ? bilan[cle] : null, dette: !!l.dette }));
}
