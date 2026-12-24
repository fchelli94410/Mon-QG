// Action 40 (23/12/2026, feuille de route refaire-zero, section D, lot e40-1) : statut de chaque case de l'action 40 de la
// déclaration déposée de l'exercice (liste fermée config/perso.json papiersFiscaux.declaration.actions.40) et de chaque bloc
// « économie collaborative » imprimé. Jeux déjà rangés (« declaration », « statutbic ») ; lot e40-2 : + totaux des relevés DAC7
// des plateformes (compta/faits/dac7.js), lus par api/_compta_faits_cases40.js.
// « juste » seulement si deux preuves lues concordent ; sinon « écart » (preuves lues et différentes) ou « à prouver » avec la
// pièce qui manque. 0 case sans statut. Aucun montant, nom ou plateforme dans ce fichier.
//   5NA 5NY : en attente de l'étape 29 (résultat de la location meublée de l'exercice) : l'action 40 n'est pas finie sans eux.
//     Lot e40-3 : pas de 5NZ, absente des imprimés 2042 des revenus 2025 (2042 C PRO : déficit « cas général » en 5NY).
//   5GA … 5GJ : déficit antérieur, 5GA = exercice - 10 … 5GJ = exercice - 1 (brochure 2042-C-PRO) ; jugé avec l'imputation (étape 29).
//   DSAE : coche d'affiliation aux indépendants. Le jeu « statutbic » ne juge que la voie du loueur (CSS art. L611-1, 6°) ;
//     la coche vaut aussi pour le gérant majoritaire (voie non jugée). Donc : « oui » + cochée = juste ; « oui » sans coche = écart ;
//     « non », « à prouver » ou jeu absent = à prouver (jamais un faux écart ni un faux juste).
//   1GB DSEC DSAA : à prouver avec la pièce manquante (net imposable et CSG non déductible, cotisations personnelles, part des
//     dividendes soumise à cotisations).
import { cleJeu, cleFin } from '../../api/_faits.js';

export const VERSION_CASES40 = 'cases40-v3';
export const ATTENTE_29 = ['5NA', '5NY'];
const DEFICITS = ['5GA', '5GB', '5GC', '5GD', '5GE', '5GF', '5GG', '5GH', '5GI', '5GJ'];
const RAISONS = {
  '1GB': 'net imposable de chaque société versante non lu (bulletin, attestation de la société ou DSN) ; le net versé en banque n\'est pas le net imposable ; CSG non déductible à ajouter, non prouvée',
  DSEC: 'rémunération brute de cotisations : cotisations personnelles de l\'exercice non prouvées (aucune pièce de l\'organisme) ; CSG non déductible comprise, non prouvée',
  DSAA: 'part des dividendes soumise à cotisations (seuil du capital, des primes et des comptes courants, CSS art. L131-6) non calculée ; dividendes versés jugés en 2DC (action 41)'
};

/**
 * @param {number} an
 * @param {{ decl: any, statutbic: { cle: string, valeur: any } | null, connues: string[], dac7?: Parameters<typeof statutsEco>[2], pieces?: any[] }} e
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
  // blocs « économie collaborative », dans l'ordre imprimé, deux blocs de même nom gardés à part (dits par leur rang) ; lot e40-2 :
  // jugés contre le relevé DAC7 de leur plateforme (compta/faits/dac7.js › totauxDac7)
  for (const c of statutsEco(l.eco || [], illisibles, e.dac7 || null)) cases.push(c);
  return { cases, raison: null };
}

/**
 * Lot e40-2 : statut de chaque bloc « économie collaborative » imprimé. brut attendu = contrepartie + commissions + taxes retenues
 * (contrepartie DAC7 nette, directive (UE) 2021/514, annexe V, section I) ; commissions et transactions égales au relevé.
 * Égal au centime = juste ; différence de moins d'un euro = à prouver (arrondi) ; plus = écart. Commission non imprimée par le
 * relevé = brut et commissions à prouver. Deux blocs d'une même plateforme : « imprimé deux fois » (écart sur les suivants) si leurs
 * trois rubriques sont identiques, sinon tous à prouver. Relevé avec de l'activité sans bloc imprimé = ligne de plus, à prouver.
 * @param {any[]} eco blocs de lectureDeclaration › eco @param {string[]} illisibles clés illisibles de la lecture
 * @param {{ plateformes: { imprime: string, plateforme: string }[], totaux: Record<string, { total: any, raison: string | null }> } | null} dac7
 */
export function statutsEco(eco, illisibles, dac7) {
  /** @type {{ case: string, statut: string, raison?: string, preuves?: Record<string, any> }[]} */ const out = [];
  const RUB = ['brut', 'commissions', 'transactions'];
  const plateformeDe = (/** @type {string} */ r) => {
    const t = String(r || '').trim(), p = dac7 && dac7.plateformes.find((x) => t === x.imprime || (t.startsWith(`${x.imprime} `) && /^[\d ]+$/.test(t.slice(x.imprime.length))));
    return p ? p.plateforme : null;
  };
  const plats = eco.map((b) => plateformeDe(b.raison));
  const ap = (/** @type {number} */ i, /** @type {string} */ raison, /** @type {any} */ preuves = undefined) => out.push({ case: `eco ${i + 1}`, statut: 'à prouver', raison, ...(preuves ? { preuves } : {}) });
  eco.forEach((b, i) => {
    const ill = illisibles.filter((c) => /^eco_/.test(c) && (!/ /.test(c) || c.endsWith(` ${b.raison}`)));
    if (ill.length) return ap(i, `valeur de bloc illisible (${ill.map((c) => c.split(' ')[0]).join(', ')})`);
    const manque = RUB.filter((r) => b[r] === undefined || b[r] === null);
    if (manque.length) return ap(i, `rubrique non imprimée : ${manque.join(', ')}`);
    if (!dac7) return ap(i, 'relevé annuel de la plateforme (DAC7) non lu à ce passage');
    const pl = plats[i];
    if (!pl) return ap(i, 'plateforme hors de la liste (config/perso.json papiersFiscaux.declaration.eco)');
    const memes = eco.map((x, j) => j).filter((j) => plats[j] === pl);
    if (memes.length > 1) {
      const identiques = memes.every((j) => RUB.every((r) => eco[j][r] === b[r]));
      if (!identiques) return ap(i, 'deux blocs différents pour la même plateforme (second compte possible)', { plateforme: pl });
      if (memes[0] !== i) return void out.push({ case: `eco ${i + 1}`, statut: 'écart', raison: `bloc imprimé deux fois (même plateforme, mêmes montants que le bloc ${memes[0] + 1})`, preuves: { plateforme: pl } });
    }
    const t = dac7.totaux[pl];
    if (!t || !t.total) return ap(i, (t && t.raison) || 'relevé DAC7 absent', { plateforme: pl });
    const r = t.total, juge = (/** @type {number} */ imprime, /** @type {number | null} */ attendu, unite = 100) => {
      if (attendu === null) return { statut: 'à prouver' };
      const ecart = imprime - attendu;
      return ecart === 0 ? { statut: 'juste' } : Math.abs(ecart) < unite && unite === 100 ? { statut: 'à prouver', ecart } : { statut: 'écart', ecart };
    };
    const champs = {
      brut: juge(b.brut, r.commissions === null ? null : r.contrepartie + r.commissions + r.taxes),
      commissions: juge(b.commissions, r.commissions),
      transactions: juge(b.transactions, r.transactions, 1)
    };
    const preuves = { plateforme: pl, champs };
    const en = (/** @type {string} */ s) => RUB.filter((k) => /** @type {any} */ (champs)[k].statut === s);
    if (en('écart').length) return void out.push({ case: `eco ${i + 1}`, statut: 'écart', raison: `différent du relevé DAC7 : ${en('écart').join(', ')}`, preuves });
    if (en('à prouver').length) {
      const pourquoi = r.commissions === null ? 'commissions non imprimées par le relevé DAC7 (factures de commission à lire)' : `différence de moins d'un euro (arrondi) : ${en('à prouver').join(', ')}`;
      return ap(i, `${pourquoi}${en('juste').length ? ` ; justes : ${en('juste').join(', ')}` : ''}`, preuves);
    }
    out.push({ case: `eco ${i + 1}`, statut: 'juste', preuves });
  });
  if (dac7) for (const [pl, t] of Object.entries(dac7.totaux)) {
    if (t.total && t.total.transactions > 0 && !plats.includes(pl)) out.push({ case: `eco relevé ${pl}`, statut: 'à prouver', raison: 'relevé DAC7 avec de l\'activité, aucun bloc imprimé pour cette plateforme', preuves: { plateforme: pl } });
  }
  return out;
}

/**
 * Jeu « cases40 ». Fini quand (action 40) : chaque case a un statut, 0 sans statut, et 5NA, 5NY ont leur source finale.
 * @param {number} an @param {Parameters<typeof statutsCases40>[1]} e @param {Date} maintenant
 */
export function jeuCases40(an, e, maintenant) {
  const { cases, raison } = statutsCases40(an, e);
  const n = (/** @type {string} */ s) => cases.filter((x) => x.statut === s).length;
  const contenu = {
    regle: 'action 40 : chaque case de la liste et chaque bloc « économie collaborative » imprimé a un statut ; bloc juste si brut = contrepartie + commissions + taxes du relevé DAC7 et commissions et transactions égales ; DSAE juste seulement si l\'affiliation des loueurs (jeu « statutbic ») est « oui » et la case cochée ; le reste à prouver avec la pièce manquante ; 5NA, 5NY en attente de l\'étape 29',
    version_code: VERSION_CASES40,
    sources: { declaration: !!(e.decl && e.decl.lecture), statutbic: e.statutbic ? e.statutbic.cle : null, dac7: e.dac7 ? e.dac7.totaux : null },
    // pièces DAC7 lues (api/_compta_pieces_nuits.js) : un fichier inchangé n'est pas retéléchargé au passage suivant
    pieces: e.pieces || [],
    cases, a_prouver: raison ? [{ raison }] : cases.filter((x) => x.statut === 'à prouver').map((x) => ({ case: x.case, raison: x.raison })),
    compteurs: { cases: cases.length, justes: n('juste'), ecarts: n('écart'), a_prouver: raison ? 1 : n('à prouver'), sans_statut: cases.filter((x) => !x.statut).length,
      attente29: cases.filter((x) => ATTENTE_29.includes(x.case)).length, eco: cases.filter((x) => /^eco /.test(x.case)).length, eco_justes: cases.filter((x) => /^eco /.test(x.case) && x.statut === 'juste').length },
    action40_finie: false,
    pas_finie: '5NA et 5NY en attente de l\'étape 29 (source finale)',
    complet: !raison && cases.length > 0 && cases.every((x) => x.statut === 'juste')
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('cases40', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('cases40', an, maintenant), { jeu: jeu[0], version_code: VERSION_CASES40, cases: cases.length, a_prouver: contenu.compteurs.a_prouver }]);
  return { jeu, fin };
}
