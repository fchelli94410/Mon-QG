// Lot A59 (23/12/2026, feuille de route LMNP, action 59) : article 39 C, limite de déduction et amortissements reportés. Fonction pure.
// Règle : choix « lmnp-limite-39c » (config/decisions-compta.json) ; comptes, déclarations et liste FERMÉE des raisons :
// config/fin-lmnp.json › limite_39c. Montants en centimes, cases de la liasse en euros entiers.
//  - deux limites, une seule fonction de calcul (api/_lmnp_calculs.js › fiscalite : dotation d'abord, report ensuite, jamais au-delà) :
//    « depot » = tous les produits moins toutes les charges hors dotations (méthode de la liasse déposée, comparée à ses cases) ;
//    « texte » = loyers (704 à 709) moins les charges des biens : toutes, sauf les comptes de frais d'activité déclarés ;
//  - frais d'activité : compte exact déclaré pour CE FEC (empreinte du jeu et nombre de lignes) ; jamais un libellé ni un montant ;
//  - sortie possible d'un bien, amortissement exceptionnel, impôt sur les bénéfices : calcul du texte refusé (null, raison) ;
//  - report d'ouverture = ligne H de l'an dernier (case 39C-B) : non lue ou différente = null, jamais 0 ;
//  - toujours « à prouver » (la base est le FEC du cabinet) ; aucune case ni aucun statut de la liasse n'est modifié.
import { createRequire } from 'node:module';
import { fiscalite } from '../../api/_lmnp_calculs.js';
import { lireLigneFec, codeJournal } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const TOUT = req('../../config/fin-lmnp.json'), CFG = TOUT.limite_39c, C = CFG.comptes;
const SORTIES = /** @type {string[]} */ ([...TOUT.cessions.comptes_sortie, ...TOUT.cessions.comptes_creance_cession.comptes]);
export const VERSION_LIMITE_39C = CFG.version;

/** @typedef {{ limite: number | null, deduite: number | null, ecartee: number | null, imputee: number | null, report_fin: number | null, resultat: number | null }} Calcul */
const VIDE = () => /** @type {Calcul} */ ({ limite: null, deduite: null, ecartee: null, imputee: null, report_fin: null, resultat: null });
const commence = (/** @type {string} */ c, /** @type {string[]} */ l) => l.some((p) => c.startsWith(p));
const euros = (/** @type {number | null} */ c) => (c === null ? null : Math.round(c / 100) || 0);
const somme = (/** @type {{ montant: number }[]} */ l) => l.reduce((s, x) => s + x.montant, 0);

/** @param {number} limite @param {number} avant résultat avant amortissements @param {number} dotation @param {number | null} report @returns {Calcul} */
function calculer(limite, avant, dotation, report) {
  const e = fiscalite(limite, dotation, 0, report ?? 0).etapes, deduite = -e[0].montant || 0, ecartee = dotation - deduite;
  if (report === null) return { limite, deduite, ecartee, imputee: null, report_fin: null, resultat: null };
  const imputee = -e[1].montant || 0;
  return { limite, deduite, ecartee, imputee, report_fin: report + ecartee - imputee, resultat: avant - deduite - imputee };
}

/** comptes déclarés « frais d'activité » appliqués à ce FEC
 * @param {{ an: number, declarations: any, fecJeu: any, comptes: Map<string, { solde: number, lignes: number }> }} e */
function fraisDeclares({ an, declarations, fecJeu, comptes }) {
  const l = declarations && Array.isArray(declarations[an]) ? declarations[an] : [];
  /** @type {{ compte: string, montant: number, lignes: number }[]} */ const appliques = [];
  let refusees = 0;
  for (const d of l) {
    const c = d && typeof d.compte === 'string' ? comptes.get(d.compte) : null;
    const ok = c && d.compte.startsWith('6') && !commence(d.compte, C.dotations) && typeof fecJeu === 'string' && d.fec_jeu === fecJeu
      && d.lignes === c.lignes && !!d.source && l.filter((/** @type {any} */ x) => x && x.compte === d.compte).length === 1;
    if (ok) appliques.push({ compte: d.compte, montant: c.solde, lignes: c.lignes }); else refusees++;
  }
  return { appliques, absente: l.length === 0, refusees };
}

/** report d'ouverture en centimes : ligne H de l'an dernier, égale à la ligne B déposée quand celle-ci est lue @param {any[]} cases */
function reportOuverture(cases) {
  const b = cases.find((x) => x && x.formulaire === '39C' && x.case === '39C-B'), h = b ? b.cabinet : null;
  if (!Number.isSafeInteger(h) || h < 0) return { report: null, different: false };
  if (b.juge !== null && b.juge !== undefined && b.juge !== h) return { report: null, different: true };
  return { report: h * 100, different: false };
}

/** cases déposées en face des deux calculs. Arrondi démontré : la case se refait au nombre près avec la dotation et la limite
 * arrondies chacune à l'euro. @param {{ cases: any[], depot: Calcul, texte: Calcul, dotation: number, report: number | null, causes: string[] }} e */
function comparerCases({ cases, depot, texte, dotation, report, causes }) {
  const lue = (/** @type {string} */ f, /** @type {string} */ c) => { const x = cases.find((y) => y && y.formulaire === f && y.case === c); return x && Number.isSafeInteger(x.juge) ? x.juge : null; };
  const cumul = (/** @type {Calcul} */ r) => (report === null || r.ecartee === null ? null : report + r.ecartee);
  const ecarteeEuros = Math.max(0, /** @type {number} */ (euros(dotation)) - Math.max(0, /** @type {number} */ (euros(depot.limite))));
  const cumulEuros = report === null ? null : report / 100 + ecarteeEuros;
  const finEuros = cumulEuros === null ? null : cumulEuros - /** @type {number} */ (euros(depot.imputee));
  return /** @type {[string, string, number | null, number | null, number | null][]} */ ([
    ['2033-B', '318', depot.ecartee, texte.ecartee, ecarteeEuros], ['2033-B', '350', depot.imputee, texte.imputee, null],
    ['39C', '39C-C', depot.ecartee, texte.ecartee, ecarteeEuros], ['39C', '39C-D', cumul(depot), cumul(texte), cumulEuros],
    ['39C', '39C-G', depot.imputee, texte.imputee, null], ['39C', '39C-H', depot.report_fin, texte.report_fin, finEuros]
  ]).map(([formulaire, c, d, t, arrondi]) => {
    const depose = lue(formulaire, c), methode = euros(d), selon = euros(t);
    const controle = depose === null || methode === null ? 'non-lu' : depose === methode ? 'egal' : Math.abs(depose - methode) === 1 && depose === arrondi ? 'arrondi' : 'inexplique';
    const ecart = depose === null || selon === null ? null : selon - depose;
    return { case: c, depose, methode_du_depot: methode, controle, selon_texte: selon, ecart, causes: !ecart ? null : controle === 'inexplique' ? 'inexplique' : controle === 'non-lu' ? null : causes };
  });
}

/**
 * @param {{ an: number, fec: any[] | null, fecJeu?: string | null, journauxOuverture: string[], cases: any[] | null, declarations?: any }} e
 *   fec : lignes du FEC de l'exercice ; fecJeu : empreinte du jeu rangé ; cases : cases de la liasse (cabinet et juge en euros)
 */
export function limite39c({ an, fec, fecJeu = null, journauxOuverture, cases, declarations = CFG.frais_activite }) {
  /** @type {Set<string>} */ const raisons = new Set();
  const R = (/** @type {string} */ r) => { raisons.add(r); };
  R('base-a-prouver');
  const lesCases = Array.isArray(cases) ? cases : [];
  const { report, different } = reportOuverture(lesCases);
  if (different) R('report-different'); else if (report === null) R('report-non-lu');
  /** @type {any} */ const vide = { version: VERSION_LIMITE_39C, exercice: an, statut: 'a-prouver', raisons: [], report_ouverture: report, dotation: null, depot: VIDE(), texte: VIDE(),
    loyers: [], frais_activite: [], a_trancher: [], causes: [], cases: [], controles: { plafond: null, report: null, causes: null }, limites: CFG.limites };
  const rendre = (/** @type {any} */ x = {}) => ({ ...vide, ...x, raisons: [...raisons].sort() });

  if (!Array.isArray(fec) || !fec.length) { R('fec-absent'); return rendre(); }
  const lus = fec.map(lireLigneFec);
  if (lus.some((l) => !l.ligne || l.raisons.length)) { R('fec-ligne-illisible'); return rendre(); }
  const ouverture = new Set(journauxOuverture.map(codeJournal));
  const lignes = lus.map((l) => /** @type {{ journal: string, compte: string, date: string, debit: number, credit: number }} */ (l.ligne))
    .filter((l) => l.date.startsWith(`${an}-`) && !ouverture.has(l.journal));

  /** solde débiteur et nombre de lignes de chaque compte de charge ou de produit @type {Map<string, { solde: number, lignes: number }>} */
  const comptes = new Map();
  for (const l of lignes) if (/^[67]/.test(l.compte)) { const c = comptes.get(l.compte) || { solde: 0, lignes: 0 }; c.solde += l.debit - l.credit; c.lignes++; comptes.set(l.compte, c); }
  if (!comptes.size) { R('fec-sans-resultat'); return rendre(); }
  const tries = [...comptes].sort(([a], [b]) => (a < b ? -1 : 1));
  const total = (/** @type {(c: string) => boolean} */ garde) => tries.reduce((s, [c, x]) => (garde(c) ? s + x.solde : s), 0);

  const dotation = total((c) => commence(c, C.dotations));
  if (dotation < 0) { R('dotation-crediteur'); return rendre(); }
  const charges = total((c) => c.startsWith('6') && !commence(c, C.dotations));
  const loyers = tries.filter(([c]) => commence(c, C.loyers)).map(([compte, x]) => ({ compte, montant: -x.solde || 0, a_confirmer: commence(compte, C.loyers_a_confirmer) }));
  const autres = tries.filter(([c, x]) => c.startsWith('7') && !commence(c, C.loyers) && x.solde !== 0).map(([compte, x]) => ({ compte, montant: -x.solde, nature: 'produit-hors-limite' }));
  const avant = somme(loyers) + somme(autres) - charges;
  const depot = calculer(avant, avant, dotation, report);

  const frais = fraisDeclares({ an, declarations, fecJeu, comptes });
  if (frais.absente) R('declaration-absente');
  if (frais.refusees) R('declaration-perimee');
  const refus = raisons.size;
  if (lignes.some((l) => commence(l.compte, SORTIES) || (commence(l.compte, C.immobilisations) && (l.credit !== 0 || l.debit < 0)))) R('sortie-possible');
  if (tries.some(([c]) => commence(c, C.exceptionnels))) R('amortissement-exceptionnel');
  if (tries.some(([c]) => commence(c, C.impot_benefices))) R('impot-benefices');
  const refuse = raisons.size > refus;
  const texte = refuse ? VIDE() : calculer(somme(loyers) - (charges - somme(frais.appliques)), avant, dotation, report);

  const causes = refuse ? [] : [{ cause: 'frais-activite', montant: somme(frais.appliques) }, { cause: 'produits-hors-loyers', montant: -somme(autres) || 0 }];
  const calculs = refuse ? [depot] : [depot, texte];
  const n = (/** @type {number | null} */ x) => x ?? 0;
  return rendre({
    dotation, depot, texte, loyers, frais_activite: frais.appliques, causes,
    a_trancher: [...tries.filter(([c, x]) => commence(c, C.charges_a_trancher) && x.solde !== 0).map(([compte, x]) => ({ compte, montant: x.solde, nature: 'charge-retranchee' })), ...autres],
    cases: comparerCases({ cases: lesCases, depot, texte, dotation, report, causes: causes.filter((c) => c.montant).map((c) => c.cause) }),
    controles: {
      plafond: calculs.every((r) => n(r.deduite) + n(r.imputee) <= Math.max(0, n(r.limite))),
      report: report === null ? null : calculs.every((r) => n(r.report_fin) >= 0 && n(r.report_fin) + n(r.deduite) + n(r.imputee) === report + dotation),
      causes: refuse ? null : n(texte.limite) - n(depot.limite) === somme(causes)
    }
  });
}

/** même calcul, une panne rendue à part (la liasse reste rangée) @param {any} e */
export function limite39cSur(e) {
  try { return limite39c(e); } catch (x) { return { version: VERSION_LIMITE_39C, erreur: String((x && /** @type {any} */ (x).message) || x).slice(0, 160) }; }
}
