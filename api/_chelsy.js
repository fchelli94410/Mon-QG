// Outil Chelsy Invest (20/11, accord de Franck : même modèle que « Mes comptes perso »).
// Étape 1 = bilan 2025 vérifié (Fideliance, 27/04/2026), étape 2 = estimation 2026, étape 3 = au fil de l'eau.
// Chiffres lus dans les documents ; règles écrites ici ; les chiffres partagés viennent de la base commune (api/_commun.js).
import { BASE as BASE_COMMUNE, valeur } from './_commun.js';
import { CHELSY as CONFIG_CHELSY } from './_config.js';

// 07/12 (T13) : règles communes aux sociétés (impôt, report des pertes, années, mois, parts de SCI) dans api/_societe_commun.js
import { impotSocietes, reporterDeficits, anneeDe, moisConnus, moisRestants, quotePartSCI, quotesPartsSCI, argentDu } from './_societe_commun.js';
export { impotSocietes, reporterDeficits, anneeDe, moisConnus, moisRestants, quotePartSCI, quotesPartsSCI };
export const ANNEE_CLOSE = anneeDe(CONFIG_CHELSY), ANNEE_ESTIMEE = ANNEE_CLOSE + 1;
const BRUT_CLOS = CONFIG_CHELSY[`annee${ANNEE_CLOSE}`]; // 07/12 (T13) : plus « annee2025 » écrit en dur
// 07/12 (T13) : noms des SCI et ligne du loyer dans la base commune lus dans config/chelsy.json
const NOMS_SCI = /** @type {Record<string, string>} */ (/** @type {any} */ (CONFIG_CHELSY).sciNoms || {});
const LOYER_COMMUN = (/** @type {any} */ (CONFIG_CHELSY.estimation.charges.find((x) => x.calcul === 'loyer')) || {}).commun;
export const DONNEES_CLOSE = { ...BRUT_CLOS, quotesPartsClos: quotesPartsSCI(BRUT_CLOS.sci || {}) }; // config/chelsy.json (bilan de l'année close lu dans les documents)

// Estimation 2026. En comptabilité, 2026 compte les parts des SCI 2025 ; pour l'impôt, on les remplace par celles de 2026
// (inconnues : on reprend celles de 2025, donc pas d'écart). loyerToutLAnnee : le loyer continue jusqu'en décembre.
export function estimerAnnee(base = BASE_COMMUNE, { loyerToutLAnnee = true } = {}) {
  const qp = DONNEES_CLOSE.quotesPartsClos;
  const xLoyer = /** @type {any} */ (CONFIG_CHELSY.estimation.charges.find((x) => x.calcul === 'loyer') || {}); // 07/12 (T13) : libellé et ligne de la base lus dans config/chelsy.json
  const loyerConnu = valeur(base, xLoyer.commun, ANNEE_ESTIMEE); // mois connus : est.moisLoyerConnus
  const est = CONFIG_CHELSY.estimation; // hypothèses de l'estimation : config/chelsy.json
  const loyer = loyerToutLAnnee ? Math.round(loyerConnu / est.moisLoyerConnus * 12) : loyerConnu;
  const calcul = {
    loyer: () => ({ libelle: `${xLoyer.libelle} (${loyerToutLAnnee ? '12 mois' : moisConnus(est.moisLoyerConnus)})`, montant: loyer }),
    partsSCI: () => ({ libelle: `Parts de bénéfice des SCI ${ANNEE_CLOSE} (${Object.entries(qp).map(([id, v]) => `${NOMS_SCI[id] || id} ${v}`).join(', ')})`, montant: Object.values(qp).reduce((s, v) => s + v, 0) })
  };
  const ligne = (x) => (x.calcul ? calcul[x.calcul]() : { libelle: x.libelle, montant: x.montant });
  const charges = est.charges.map(ligne);
  const produits = est.produits.map(ligne);
  const totC = charges.reduce((s, x) => s + x.montant, 0), totP = produits.reduce((s, x) => s + x.montant, 0);
  const resultat = totP - totC;
  const fiscal = resultat; // parts SCI 2026 supposées égales à celles de 2025
  // 04/12 (audit B1) : la perte fiscale de l'année clôturée (−226 € en 2025) se reporte, comme chez FCI
  const f = /** @type {any} */ (DONNEES_CLOSE.fiscal);
  const deficitsReportes = reporterDeficits(f.deficitsAvant || 0, f.resultat).fin;
  const rep = reporterDeficits(deficitsReportes, fiscal);
  const isAvant = impotSocietes(rep.imposable);
  return { charges, produits, totalCharges: totC, totalProduits: totP, resultat, resultatFiscal: fiscal,
    deficitsReportes, deficitsImputes: rep.imputes, resultatImposable: rep.imposable, deficitsFin: rep.fin,
    impotAvantMecenat: isAvant, impot: Math.max(0, isAvant - DONNEES_CLOSE.fiscal.mecenat), mecenatReporte: Math.max(0, DONNEES_CLOSE.fiscal.mecenat - isAvant),
    loyerToutLAnnee, moisLoyerConnus: est.moisLoyerConnus };
}

// Les points « identique à la base commune » sont recalculés : une correction dans la base les fait passer en rouge
function pointsChelsy(base) {
  const loyerBilan = /** @type {{ montant: number }} */ (DONNEES_CLOSE.charges.find((c) => c.commun === LOYER_COMMUN)).montant;
  const loyerBase = valeur(base, LOYER_COMMUN, ANNEE_CLOSE);
  return DONNEES_CLOSE.points.map((p) => (p.titre === 'Loyer du bureau'
    ? { ...p, ok: loyerBase === loyerBilan, detail: loyerBase === loyerBilan ? p.detail : `Bilan : ${loyerBilan.toLocaleString('fr-FR')} € ; base commune : ${loyerBase.toLocaleString('fr-FR')} €. À vérifier.` } : p));
}
export function etatChelsy(base = BASE_COMMUNE) {
  const totC = DONNEES_CLOSE.charges.reduce((s, x) => s + x.montant, 0), totP = DONNEES_CLOSE.produits.reduce((s, x) => s + x.montant, 0);
  return {
    maj: new Date().toISOString(),
    annee: ANNEE_ESTIMEE, anneeCloturee: ANNEE_CLOSE, // 04/12 (audit M10) : libellés des onglets tirés des données
    // résultat = produits − charges + réduction mécénat (comptée en moins d'impôt)
    anClos: { ...DONNEES_CLOSE, points: pointsChelsy(base), totalCharges: totC, totalProduits: totP, controleOk: totP - totC + DONNEES_CLOSE.fiscal.mecenat === DONNEES_CLOSE.resultat,
      controleFiscal: DONNEES_CLOSE.resultat + DONNEES_CLOSE.fiscal.reintegre - DONNEES_CLOSE.fiscal.deduit === DONNEES_CLOSE.fiscal.resultat,
      loyerCommun: valeur(base, LOYER_COMMUN, ANNEE_CLOSE), argent: argentDu(CONFIG_CHELSY, DONNEES_CLOSE.bilan), sciNoms: NOMS_SCI },
    anEstime: estimerAnnee(base), anEstimeSansFinAnnee: estimerAnnee(base, { loyerToutLAnnee: false })
  };
}
