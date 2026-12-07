// Outil Chelsy Invest (20/11, accord de Franck : même modèle que « Mes comptes perso »).
// Étape 1 = bilan 2025 vérifié (Fideliance, 27/04/2026), étape 2 = estimation 2026, étape 3 = au fil de l'eau.
// Chiffres lus dans les documents ; règles écrites ici ; les chiffres partagés viennent de la base commune (api/_commun.js).
import { BASE as BASE_COMMUNE, valeur } from './_commun.js';
import { CHELSY as CONFIG_CHELSY, FISCALITE } from './_config.js';

// Impôt sur les sociétés : 15 % jusqu'à 42 500 € de bénéfice (PME), 25 % au-delà
export function impotSocietes(resultatFiscal) {
  const t = FISCALITE.impotSocietes; // config/fiscalite.json
  const r = Math.max(0, Math.round(resultatFiscal));
  return Math.round(Math.min(r, t.plafondTauxReduit) * t.tauxReduit + Math.max(0, r - t.plafondTauxReduit) * t.tauxNormal);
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
export const ANNEE_CLOSE = anneeDe(CONFIG_CHELSY), ANNEE_ESTIMEE = ANNEE_CLOSE + 1;
const BRUT_CLOS = CONFIG_CHELSY[`annee${ANNEE_CLOSE}`]; // 07/12 (T13) : plus « annee2025 » écrit en dur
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
    partsSCI: () => ({ libelle: `Parts de bénéfice des SCI ${ANNEE_CLOSE} (Les 3M ${qp.les3m}, Les Freeriders ${qp.freeriders}, Le Trident ${qp.trident})`, montant: qp.les3m + qp.freeriders + qp.trident })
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
  const loyerBilan = /** @type {{ montant: number }} */ (DONNEES_CLOSE.charges.find((c) => c.commun === 'loyer_bureau_sm_chelsy')).montant;
  const loyerBase = valeur(base, 'loyer_bureau_sm_chelsy', ANNEE_CLOSE);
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
      loyerCommun: valeur(base, 'loyer_bureau_sm_chelsy', ANNEE_CLOSE) },
    anEstime: estimerAnnee(base), anEstimeSansFinAnnee: estimerAnnee(base, { loyerToutLAnnee: false })
  };
}
