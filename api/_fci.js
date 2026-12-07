// Outil FCI (20/11, même modèle que Chelsy Invest et « Mes comptes perso »).
// Étape 1 = bilan 2025 vérifié (Fideliance, 27/04/2026), étape 2 = estimation 2026.
// Chiffres lus dans le bilan ; les chiffres partagés (loyer du bureau, salaire et cotisations du gérant, PER) viennent de la base commune.
import { BASE as BASE_COMMUNE, valeur } from './_commun.js';
import { impotSocietes, reporterDeficits, anneeDe, moisConnus, argentDu } from './_societe_commun.js';
import { FCI as CONFIG_FCI } from './_config.js';


// 04/12 (audit M10), 07/12 (T13) : années tirées de la configuration (clé « anneeAAAA » la plus récente = année close)
export const ANNEE_CLOSE = anneeDe(CONFIG_FCI), ANNEE_ESTIMEE = ANNEE_CLOSE + 1;
export const DONNEES_CLOSE = CONFIG_FCI[`annee${ANNEE_CLOSE}`]; // config/fci.json (bilan de l'année close lu dans les documents)

// Estimation 2026 : aucune facture client trouvée pour 2026 (missions arrêtées) ; Franck ne se verse pas de salaire.
// loyerToutLAnnee : le loyer du bureau reprend après les mois connus (sinon arrêté, comme le registre LMNP).
// 04/12 (audit B11) : le nombre de mois connus (estimation.moisLoyerConnus) sert au calcul ET au libellé.
export function estimerAnnee(base = BASE_COMMUNE, { loyerToutLAnnee = false, missions = 0 } = {}) {
  const est = CONFIG_FCI.estimation; // hypothèses de l'estimation : config/fci.json
  const xLoyer = /** @type {any} */ (CONFIG_FCI.estimation.charges.find((x) => x.calcul === 'loyer') || {}); // 07/12 (T13) : libellé et ligne de la base lus dans config/fci.json
  const loyerConnu = valeur(base, xLoyer.commun, ANNEE_ESTIMEE); // est.moisLoyerConnus mois de loyer
  const loyer = loyerToutLAnnee ? Math.round(loyerConnu / est.moisLoyerConnus * 12) : loyerConnu;
  const xPer = /** @type {any} */ (CONFIG_FCI.estimation.charges.find((x) => x.calcul === 'per') || {}); // 07/12 (T13) : ligne de la base lue dans config/fci.json
  const per = Math.round(valeur(base, xPer.commun, ANNEE_ESTIMEE) || 0);
  const calcul = {
    loyer: () => ({ libelle: `${xLoyer.libelle} (${loyerToutLAnnee ? '12 mois' : moisConnus(est.moisLoyerConnus)})`, montant: loyer }),
    per: (x) => ({ libelle: x.libelle, montant: per, commun: x.commun }),
    missions: (x) => ({ libelle: x.libelle, montant: missions })
  };
  const ligne = (x) => (x.calcul ? calcul[x.calcul](x) : { libelle: x.libelle, montant: x.montant });
  const charges = est.charges.map(ligne);
  const produits = est.produits.map(ligne);
  const totC = charges.reduce((s, x) => s + x.montant, 0), totP = produits.reduce((s, x) => s + x.montant, 0);
  const resultat = totP - totC;
  // 04/12 (audit B2) : pertes à reporter à la fin de l'année clôturée = stock d'avant, plus la perte (ou moins ce qu'un
  // bénéfice a effacé, plafonné à 1 M€ + 50 %) ; jamais négatif. 2025 : 231 038 + 31 825 = 262 863 €.
  const deficits = reporterDeficits(DONNEES_CLOSE.fiscal.deficitsAvant, DONNEES_CLOSE.fiscal.resultat).fin;
  const rep = reporterDeficits(deficits, resultat);
  return { charges, produits, totalCharges: totC, totalProduits: totP, resultat, deficitsReportes: deficits, deficitsImputes: rep.imputes, resultatImposable: rep.imposable,
    deficitsFin: rep.fin, impot: impotSocietes(rep.imposable), loyerToutLAnnee, missions, moisLoyerConnus: est.moisLoyerConnus };
}

export function etatFci(base = BASE_COMMUNE) {
  const a = DONNEES_CLOSE;
  const totC = a.charges.reduce((s, x) => s + x.montant, 0), totP = a.produits.reduce((s, x) => s + x.montant, 0);
  const ligne = (id) => /** @type {{ montant: number }} */ (a.charges.find((c) => c.commun === id)).montant;
  const communOk = a.charges.filter((c) => c.commun).map((c) => c.commun).every((id) => valeur(base, id, ANNEE_CLOSE) === ligne(id)); // 07/12 (T13) : lignes de la base nommées dans config/fci.json
  const points = a.points.map((p) => (p.titre.startsWith('Loyer, salaire') ? { ...p, ok: communOk, detail: communOk ? p.detail : 'Un chiffre de la base commune ne correspond plus au bilan : à vérifier dans « Chiffres communs ».' } : p));
  return {
    maj: new Date().toISOString(),
    annee: ANNEE_ESTIMEE, anneeCloturee: ANNEE_CLOSE, // 04/12 (audit M10) : libellés des onglets tirés des données
    anClos: { ...a, points, totalCharges: totC, totalProduits: totP,
      controleOk: totP - totC === a.resultat, // 04/12 (zéro écart) : le bilan tombe juste à l'euro, sans tolérance
      controleFiscal: a.resultat + a.fiscal.reintegre - a.fiscal.deduit === a.fiscal.resultat,
      deficitsFin: reporterDeficits(a.fiscal.deficitsAvant, a.fiscal.resultat).fin,
      communOk, argent: argentDu(CONFIG_FCI, a.bilan) },
    anEstime: estimerAnnee(base), anEstimeLoyerContinue: estimerAnnee(base, { loyerToutLAnnee: true })
  };
}
