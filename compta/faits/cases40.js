// Action 40 (23/12/2026, feuille de route refaire-zero, section D, lot e40-1) : statut de chaque case de l'action 40 de la
// déclaration déposée de l'exercice (liste fermée config/perso.json papiersFiscaux.declaration.actions.40) et de chaque bloc
// « économie collaborative » imprimé. Aucune lecture de document : jeux déjà rangés seulement (« declaration », « statutbic »).
// « juste » seulement si deux preuves lues concordent ; sinon « écart » (preuves lues et différentes) ou « à prouver » avec la
// pièce qui manque. 0 case sans statut. Aucun montant, nom ou plateforme dans ce fichier.
//   5NA 5NY 5NZ : en attente de l'étape 29 (résultat de la location meublée de l'exercice) : l'action 40 n'est pas finie sans eux.
//   5GA … 5GJ : déficit antérieur, 5GA = exercice - 10 … 5GJ = exercice - 1 (brochure 2042-C-PRO) ; jugé avec l'imputation (étape 29).
//   DSAE : coche d'affiliation aux indépendants. Le jeu « statutbic » ne juge que la voie du loueur (CSS art. L611-1, 6°) ;
//     la coche vaut aussi pour le gérant majoritaire (voie non jugée). Donc : « oui » + cochée = juste ; « oui » sans coche = écart ;
//     « non », « à prouver » ou jeu absent = à prouver (jamais un faux écart ni un faux juste).
//   1GB DSEC DSAA : à prouver avec la pièce manquante (net imposable et CSG non déductible, cotisations personnelles, part des
//     dividendes soumise à cotisations).
import { cleJeu, cleFin } from '../../api/_faits.js';

export const VERSION_CASES40 = 'cases40-v1';
export const ATTENTE_29 = ['5NA', '5NY', '5NZ'];
const DEFICITS = ['5GA', '5GB', '5GC', '5GD', '5GE', '5GF', '5GG', '5GH', '5GI', '5GJ'];
const RAISONS = {
  '1GB': 'net imposable de chaque société versante non lu (bulletin, attestation de la société ou DSN) ; le net versé en banque n\'est pas le net imposable ; CSG non déductible à ajouter, non prouvée',
  DSEC: 'rémunération brute de cotisations : cotisations personnelles de l\'exercice non prouvées (aucune pièce de l\'organisme) ; CSG non déductible comprise, non prouvée',
  DSAA: 'part des dividendes soumise à cotisations (seuil du capital, des primes et des comptes courants, CSS art. L131-6) non calculée ; dividendes versés jugés en 2DC (action 41)'
};
const ECO = 'relevé annuel de la plateforme (DAC7) : montants pas encore lus ; versements en banque jugés à l\'étape 29';

/**
 * @param {number} an
 * @param {{ decl: any, statutbic: { cle: string, valeur: any } | null, connues: string[] }} e
 *   decl : valeur du jeu « declaration » actif (ou null) ; statutbic : jeu actif (clé + valeur) ou null ; connues : liste de l'action 40
 */
export function statutsCases40(an, e) {
  /** @type {{ case: string, statut: string, raison?: string, preuves?: Record<string, any> }[]} */ const cases = [];
  const l = e.decl && e.decl.lecture;
  if (!l) return { cases, raison: 'déclaration déposée pas encore rangée (jeu « declaration ») : rien à juger' };
  const illisibles = (l.illisibles || []).map((/** @type {any} */ x) => String(x.cle || ''));
  const ap = (/** @type {string} */ k, /** @type {string} */ raison) => cases.push({ case: k, statut: 'à prouver', raison });
  for (const k of e.connues) {
    const imprimee = Object.prototype.hasOwnProperty.call(l.cases || {}, k), v = imprimee ? l.cases[k] : undefined;
    const avant = imprimee ? '' : 'non imprimée ; ';
    // l'illisibilité passe avant tout statut (avis avant code)
    if (illisibles.includes(k)) { ap(k, 'case illisible sur la déclaration déposée'); continue; }
    if ((l.fois && l.fois[k]) > 1) { ap(k, 'case imprimée deux fois'); continue; }
    if (ATTENTE_29.includes(k)) { ap(k, `${avant}en attente de l'étape 29 (résultat de la location meublée ${an} de l'appli)`); continue; }
    const d = DEFICITS.indexOf(k);
    if (d >= 0) { ap(k, `${avant}déficit de ${an - 10 + d} : jugé avec l'imputation de l'étape 29`); continue; }
    if (k === 'DSAE') {
      const aff = e.statutbic && e.statutbic.valeur && e.statutbic.valeur.statut && e.statutbic.valeur.statut.affiliation;
      const rep = aff && aff.reponse, coche = v === 'X';
      const preuves = { statutbic: e.statutbic ? e.statutbic.cle : null, reponse: rep || null, cochee: coche };
      if (rep === 'oui' && coche) { cases.push({ case: k, statut: 'juste', preuves }); continue; }
      if (rep === 'oui') { cases.push({ case: k, statut: 'écart', raison: 'affiliation des loueurs (CSS art. L611-1, 6°) établie, case non cochée', preuves }); continue; }
      ap(k, !e.statutbic ? 'jeu « statutbic » pas encore rangé' : `affiliation comme loueur « ${rep || 'vide'} » ; affiliation comme gérant non jugée`);
      continue;
    }
    ap(k, avant + (RAISONS[/** @type {keyof typeof RAISONS} */ (k)] || 'preuve de cette case pas encore codée'));
  }
  // blocs « économie collaborative », dans l'ordre imprimé, deux blocs de même nom gardés à part (dits par leur rang)
  const ecoIllisible = illisibles.some((c) => /^eco_/.test(c));
  (l.eco || []).forEach((/** @type {any} */ b, /** @type {number} */ i) => {
    const manque = ['brut', 'commissions', 'transactions'].filter((r) => b[r] === undefined || b[r] === null);
    ap(`eco ${i + 1}`, ECO + (manque.length ? ` ; rubrique non imprimée : ${manque.join(', ')}` : '') + (ecoIllisible ? ' ; valeur de bloc illisible' : ''));
  });
  return { cases, raison: null };
}

/**
 * Jeu « cases40 ». Fini quand (action 40) : chaque case a un statut, 0 sans statut, et 5NA, 5NY, 5NZ ont leur source finale.
 * @param {number} an @param {Parameters<typeof statutsCases40>[1]} e @param {Date} maintenant
 */
export function jeuCases40(an, e, maintenant) {
  const { cases, raison } = statutsCases40(an, e);
  const n = (/** @type {string} */ s) => cases.filter((x) => x.statut === s).length;
  const contenu = {
    regle: 'action 40 : chaque case de la liste et chaque bloc « économie collaborative » imprimé a un statut ; DSAE juste seulement si l\'affiliation des loueurs (jeu « statutbic ») est « oui » et la case cochée ; le reste à prouver avec la pièce manquante ; 5NA, 5NY, 5NZ en attente de l\'étape 29',
    version_code: VERSION_CASES40,
    sources: { declaration: !!(e.decl && e.decl.lecture), statutbic: e.statutbic ? e.statutbic.cle : null },
    cases, a_prouver: raison ? [{ raison }] : cases.filter((x) => x.statut === 'à prouver').map((x) => ({ case: x.case, raison: x.raison })),
    compteurs: { cases: cases.length, justes: n('juste'), ecarts: n('écart'), a_prouver: raison ? 1 : n('à prouver'), sans_statut: cases.filter((x) => !x.statut).length,
      attente29: cases.filter((x) => ATTENTE_29.includes(x.case)).length, eco: cases.filter((x) => /^eco /.test(x.case)).length },
    action40_finie: false,
    pas_finie: '5NA, 5NY et 5NZ en attente de l\'étape 29 (source finale)',
    complet: !raison && cases.length > 0 && cases.every((x) => x.statut === 'juste')
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('cases40', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('cases40', an, maintenant), { jeu: jeu[0], version_code: VERSION_CASES40, cases: cases.length, a_prouver: contenu.compteurs.a_prouver }]);
  return { jeu, fin };
}
