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

export const ANNEE_2025 = CONFIG_CHELSY.annee2025; // config/chelsy.json (bilan 2025 lu dans les documents)

// Estimation 2026. En comptabilité, 2026 compte les parts des SCI 2025 ; pour l'impôt, on les remplace par celles de 2026
// (inconnues : on reprend celles de 2025, donc pas d'écart). loyerToutLAnnee : le loyer continue en novembre et décembre.
export function estimer2026(base = BASE_COMMUNE, { loyerToutLAnnee = true } = {}) {
  const qp = ANNEE_2025.quotesParts2025;
  const loyerConnu = valeur(base, 'loyer_bureau_sm_chelsy', 2026); // janvier à octobre
  const est = CONFIG_CHELSY.estimation2026; // hypothèses de l'estimation : config/chelsy.json
  const loyer = loyerToutLAnnee ? Math.round(loyerConnu / est.moisLoyerConnus * 12) : loyerConnu;
  const calcul = {
    loyer: () => ({ libelle: `Loyer du bureau de Saint-Maurice (${loyerToutLAnnee ? '12 mois' : 'janvier à octobre'})`, montant: loyer }),
    partsSCI: () => ({ libelle: `Parts de bénéfice des SCI 2025 (Les 3M ${qp.les3m}, Les Freeriders ${qp.freeriders}, Le Trident ${qp.trident})`, montant: qp.les3m + qp.freeriders + qp.trident })
  };
  const ligne = (x) => (x.calcul ? calcul[x.calcul]() : { libelle: x.libelle, montant: x.montant });
  const charges = est.charges.map(ligne);
  const produits = est.produits.map(ligne);
  const totC = charges.reduce((s, x) => s + x.montant, 0), totP = produits.reduce((s, x) => s + x.montant, 0);
  const resultat = totP - totC;
  const fiscal = resultat; // parts SCI 2026 supposées égales à celles de 2025
  return { charges, produits, totalCharges: totC, totalProduits: totP, resultat, resultatFiscal: fiscal, impotAvantMecenat: impotSocietes(fiscal), impot: Math.max(0, impotSocietes(fiscal) - ANNEE_2025.fiscal.mecenat), mecenatReporte: Math.max(0, ANNEE_2025.fiscal.mecenat - impotSocietes(fiscal)), loyerToutLAnnee };
}

// Les points « identique à la base commune » sont recalculés : une correction dans la base les fait passer en rouge
function pointsChelsy(base) {
  const loyerBilan = /** @type {{ montant: number }} */ (ANNEE_2025.charges.find((c) => c.commun === 'loyer_bureau_sm_chelsy')).montant;
  const loyerBase = valeur(base, 'loyer_bureau_sm_chelsy', 2025);
  return ANNEE_2025.points.map((p) => (p.titre === 'Loyer du bureau'
    ? { ...p, ok: loyerBase === loyerBilan, detail: loyerBase === loyerBilan ? p.detail : `Bilan : ${loyerBilan.toLocaleString('fr-FR')} € ; base commune : ${loyerBase.toLocaleString('fr-FR')} €. À vérifier.` } : p));
}
export function etatChelsy(base = BASE_COMMUNE) {
  const totC = ANNEE_2025.charges.reduce((s, x) => s + x.montant, 0), totP = ANNEE_2025.produits.reduce((s, x) => s + x.montant, 0);
  return {
    maj: new Date().toISOString(),
    // résultat = produits − charges + réduction mécénat (comptée en moins d'impôt)
    a2025: { ...ANNEE_2025, points: pointsChelsy(base), totalCharges: totC, totalProduits: totP, controleOk: totP - totC + ANNEE_2025.fiscal.mecenat === ANNEE_2025.resultat,
      controleFiscal: ANNEE_2025.resultat + ANNEE_2025.fiscal.reintegre - ANNEE_2025.fiscal.deduit === ANNEE_2025.fiscal.resultat,
      loyerCommun: valeur(base, 'loyer_bureau_sm_chelsy', 2025) },
    a2026: estimer2026(base), a2026SansNovDec: estimer2026(base, { loyerToutLAnnee: false })
  };
}
