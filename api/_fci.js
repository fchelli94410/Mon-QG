// Outil FCI (20/11, même modèle que Chelsy Invest et « Mes comptes perso »).
// Étape 1 = bilan 2025 vérifié (Fideliance, 27/04/2026), étape 2 = estimation 2026.
// Chiffres lus dans le bilan ; les chiffres partagés (loyer du bureau, salaire et cotisations du gérant, PER) viennent de la base commune.
import { BASE as BASE_COMMUNE, valeur } from './_commun.js';
import { impotSocietes } from './_chelsy.js';
import { FCI as CONFIG_FCI } from './_config.js';


export const ANNEE_2025 = CONFIG_FCI.annee2025; // config/fci.json (bilan 2025 lu dans les documents)

// Estimation 2026 : aucune facture client trouvée pour 2026 (missions arrêtées) ; Franck ne se verse pas de salaire.
// loyerToutLAnnee : le loyer du bureau reprend d'août à décembre (sinon arrêté après juillet, comme le registre LMNP).
export function estimer2026(base = BASE_COMMUNE, { loyerToutLAnnee = false, missions = 0 } = {}) {
  const loyerConnu = valeur(base, 'loyer_bureau_sm_fci', 2026); // 7 × 799 € de janvier à juillet
  const est = CONFIG_FCI.estimation2026; // hypothèses de l'estimation : config/fci.json
  const loyer = loyerToutLAnnee ? Math.round(loyerConnu / est.moisLoyerConnus * 12) : loyerConnu;
  const per = Math.round(valeur(base, 'per_ag2r', 2026) || 0);
  const calcul = {
    loyer: () => ({ libelle: `Loyer du bureau de Saint-Maurice (${loyerToutLAnnee ? '12 mois' : 'janvier à juillet'})`, montant: loyer }),
    per: (x) => ({ libelle: x.libelle, montant: per, commun: x.commun }),
    missions: (x) => ({ libelle: x.libelle, montant: missions })
  };
  const ligne = (x) => (x.calcul ? calcul[x.calcul](x) : { libelle: x.libelle, montant: x.montant });
  const charges = est.charges.map(ligne);
  const produits = est.produits.map(ligne);
  const totC = charges.reduce((s, x) => s + x.montant, 0), totP = produits.reduce((s, x) => s + x.montant, 0);
  const resultat = totP - totC;
  const deficits = ANNEE_2025.fiscal.deficitsAvant - ANNEE_2025.fiscal.resultat; // 262 863 € à reporter
  // Les pertes passées effacent un bénéfice jusqu'à 1 M€ : pas d'impôt tant qu'il en reste
  const imposable = Math.max(0, resultat - deficits);
  // Pertes à reporter après 2026 : celles d'avant, moins ce qui efface un bénéfice, plus la perte de l'année
  const deficitsFin = resultat >= 0 ? deficits - Math.min(deficits, resultat) : deficits - resultat;
  return { charges, produits, totalCharges: totC, totalProduits: totP, resultat, deficitsReportes: deficits, deficitsFin, impot: impotSocietes(imposable), loyerToutLAnnee, missions };
}

export function etatFci(base = BASE_COMMUNE) {
  const a = ANNEE_2025;
  const totC = a.charges.reduce((s, x) => s + x.montant, 0), totP = a.produits.reduce((s, x) => s + x.montant, 0);
  const ligne = (id) => /** @type {{ montant: number }} */ (a.charges.find((c) => c.commun === id)).montant;
  const communOk = ['gerant_fci_cotisations', 'gerant_fci_salaire', 'loyer_bureau_sm_fci'].every((id) => valeur(base, id, 2025) === ligne(id));
  const points = a.points.map((p) => (p.titre.startsWith('Loyer, salaire') ? { ...p, ok: communOk, detail: communOk ? p.detail : 'Un chiffre de la base commune ne correspond plus au bilan : à vérifier dans « Chiffres communs ».' } : p));
  return {
    maj: new Date().toISOString(),
    a2025: { ...a, points, totalCharges: totC, totalProduits: totP,
      controleOk: totP - totC === a.resultat, // 04/12 (zéro écart) : le bilan tombe juste à l'euro, sans tolérance
      controleFiscal: a.resultat + a.fiscal.reintegre - a.fiscal.deduit === a.fiscal.resultat,
      communOk },
    a2026: estimer2026(base), a2026LoyerContinue: estimer2026(base, { loyerToutLAnnee: true })
  };
}
