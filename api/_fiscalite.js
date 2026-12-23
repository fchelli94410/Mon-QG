// Lecture d'une valeur de config/fiscalite.json (action 53, 23/12/2026) : aucun taux ni seuil fiscal n'est écrit dans le code
// (tests/regles-fiscales.test.js, bloquant). Valeur absente ou illisible = erreur qui nomme la règle, au moment du calcul et
// jamais au chargement : une limite vide rendrait tout « en dessous » ou « au-dessus » sans le dire.
import { FISCALITE } from './_config.js';

/** Valeur d'une règle, dans l'unité de la config (euros, part de 1, nombre d'années ou de nuits). @param {string} regle @param {string} champ @param {Record<string, any>} [config] @returns {number} */
export function valeurFiscale(regle, champ, config = FISCALITE) {
  const v = config && config[regle] ? config[regle][champ] : undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error(`config/fiscalite.json › ${regle}.${champ} absent ou illisible : calcul refusé`);
  return v;
}
/** Seuil en centimes. @param {string} regle @param {string} champ */
export const centimesFiscaux = (regle, champ) => Math.round(valeurFiscale(regle, champ) * 100);
/** Taux en pour cent (0,55 → 55 ; 0,075 → 7,5), sans reste de virgule flottante. @param {string} regle @param {string} champ */
export const pourcentFiscal = (regle, champ) => Math.round(valeurFiscale(regle, champ) * 1e6) / 1e4;

// Textes d'écran : espaces ordinaires (23 000 €), millions abrégés (10 M€), virgule française (7,5 %)
const nombre = (/** @type {number} */ n) => n.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ');
/** « 42 500 ». @param {string} regle @param {string} champ */
export const nombreFiscal = (regle, champ) => nombre(valeurFiscale(regle, champ));
/** « 23 000 € ». @param {string} regle @param {string} champ */
export const eurosFiscaux = (regle, champ) => `${nombreFiscal(regle, champ)} €`;
/** « 10 M€ ». @param {string} regle @param {string} champ */
export const millionsFiscaux = (regle, champ) => `${nombre(valeurFiscale(regle, champ) / 1e6)} M€`;
/** « 55 % ». @param {string} regle @param {string} champ */
export const tauxFiscal = (regle, champ) => `${nombre(pourcentFiscal(regle, champ))} %`;
/** « dix ans » (écrit en lettres quand c'est dix, sinon en chiffres). @param {number} n */
export const ansEnMots = (n) => `${n === 10 ? 'dix' : n} ans`;
/** Années de report d'un déficit de location meublée non professionnelle (CGI art. 156, I, 1° ter). */
export const ansReportLmnp = () => valeurFiscale('statutLoueurMeuble', 'ansReport');
