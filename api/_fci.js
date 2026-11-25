// Outil FCI (20/11, même modèle que Chelsy Invest et « Mes comptes perso »).
// Étape 1 = bilan 2025 vérifié (Fideliance, 27/04/2026), étape 2 = estimation 2026.
// Chiffres lus dans le bilan ; les chiffres partagés (loyer du bureau, salaire et cotisations du gérant, PER) viennent de la base commune.
import { BASE as BASE_COMMUNE, valeur } from './_commun.js';
import { impotSocietes } from './_chelsy.js';

const BILANS = '02 - Activités Professionnelles/21.FCI/217 - Bilans et impôts';

export const ANNEE_2025 = {
  source: `${BILANS}/2025 - Bilan - FCI.pdf`,
  charges: [
    { libelle: 'Sous-traitance des missions', montant: 13500 },
    { libelle: 'Loyer du bureau de Saint-Maurice', montant: 9588, commun: 'loyer_bureau_sm_fci' },
    { libelle: 'Déplacements, repas et indemnités kilométriques', montant: 8592 },
    { libelle: 'Honoraires (Fideliance et juridique)', montant: 2224 },
    { libelle: 'Petits achats, fournitures, poste', montant: 981 },
    { libelle: 'Banque, assurance, bourse', montant: 1054 },
    { libelle: 'CFE, formation', montant: 1252 },
    { libelle: 'Salaire du gérant', montant: 2578, commun: 'gerant_fci_salaire' },
    { libelle: 'Cotisations du gérant (Urssaf, retraite, prévoyance, mutuelle, CSG)', montant: 26439, commun: 'gerant_fci_cotisations' },
    { libelle: 'Créance douteuse (client qui n’a pas payé, montant hors TVA)', montant: 19575 },
    { libelle: 'Titres Altedis (société liquidée)', montant: 8100 },
    { libelle: 'Intérêts, frais sur participations, amortissements, pénalités', montant: 886 },
    { libelle: 'Abandons de comptes courants (Dormez Bien 1 100, 5 Fantastiques 700)', montant: 1800 }
  ],
  produits: [
    { libelle: 'Missions facturées (Altedis 19 500, Sylolab 10 000, Panda 7 000, Up My Factory 3 245, Datalab 2 310)', montant: 42055 },
    { libelle: 'Intérêts des avances aux SCI', montant: 5269 },
    { libelle: 'Intérêts du dépôt à terme, coupons, ventes de titres', montant: 4995 },
    { libelle: 'Abandon de compte courant et divers', montant: 2828 }
  ],
  resultat: -41422,
  // Pour l'impôt : on rajoute ce qui n'est pas déductible (titres Altedis 8 100, parts de SCI, pénalités) et on retire ce qui est déjà taxé ailleurs
  fiscal: { reintegre: 9782, deduit: 185, resultat: -31825, impot: 0, deficitsAvant: 231038 },
  points: [
    { titre: 'Bilan 2025 cohérent', detail: 'Perte de 41 422 € : pas d’impôt sur les sociétés. Les pertes à reporter montent à 262 863 € : FCI ne paiera pas d’impôt avant longtemps.', ok: true },
    { titre: 'Créance douteuse de 23 490 €', detail: 'Altedis n’a pas payé. FCI n’est pas sur la liste des créanciers (délai passé le 05/09/2025). La TVA de 3 915 € n’a jamais été versée à l’État : rien à récupérer, rien de perdu.', ok: true },
    { titre: 'Titres Altedis (8 100 €)', detail: 'Déjà comptés à zéro. À retirer du bilan à la fin de la liquidation, sans effet sur l’impôt.', ok: true },
    { titre: 'Charges exceptionnelles de 1 800 €', detail: 'Grand livre 2025 reçu le 25/11 (compte 678800) : abandons des comptes courants Dormez Bien (1 100 €) et 5 Fantastiques (700 €). Un abandon de prêt à une autre société n’est en principe pas déductible : à remettre dans le résultat fiscal. Aucun impôt en jeu (262 863 € de pertes à reporter).', action: 'Demander à Fideliance s’ils ont été remis dans le résultat fiscal (visio du 25/11).' },
    { titre: 'Loyer, salaire et cotisations du gérant', detail: 'Identiques aux chiffres de la base commune (LMNP et impôts perso).', ok: true }
  ],
  bilan: { dat: 100000, caCourant: 1105, caExcedent: 21197, titres: 12744, ccOthenys: 88843, ccFreeriders: 45657, ccBoost: 27416, ccDbcn: 21330, cc5F: 12570,
    pge: 3786, ccFranck: 12366, capitauxPropres: 328179 }
};

// Estimation 2026 : aucune facture client trouvée pour 2026 (missions arrêtées) ; Franck ne se verse pas de salaire.
// loyerToutLAnnee : le loyer du bureau reprend d'août à décembre (sinon arrêté après juillet, comme le registre LMNP).
export function estimer2026(base = BASE_COMMUNE, { loyerToutLAnnee = false, missions = 0 } = {}) {
  const loyerConnu = valeur(base, 'loyer_bureau_sm_fci', 2026); // 7 × 799 € de janvier à juillet
  const loyer = loyerToutLAnnee ? Math.round(loyerConnu / 7 * 12) : loyerConnu;
  const per = Math.round(valeur(base, 'per_ag2r', 2026) || 0);
  const charges = [
    { libelle: `Loyer du bureau de Saint-Maurice (${loyerToutLAnnee ? '12 mois' : 'janvier à juillet'})`, montant: loyer },
    { libelle: 'Honoraires Fideliance (comme 2025)', montant: 2224 },
    { libelle: 'Frais du gérant (notes de frais : 2 003 € de janvier à octobre)', montant: 2400 },
    { libelle: 'Banque, assurance, bourse (comme 2025)', montant: 1054 },
    { libelle: 'CFE (comme 2025, avis 2026 pas encore lu)', montant: 1134 },
    { libelle: 'Cotisations Urssaf minimales (sans salaire, à confirmer)', montant: 1200 },
    { libelle: 'Plan retraite AG2R', montant: per, commun: 'per_ag2r' },
    { libelle: 'Prévoyance La Mondiale et mutuelle AXA (comme 2025)', montant: 4663 },
    { libelle: 'Amortissements', montant: 115 }
  ];
  const produits = [
    { libelle: 'Missions facturées', montant: missions },
    { libelle: 'Intérêts des avances aux SCI (comme 2025)', montant: 5269 },
    { libelle: 'Intérêts du dépôt à terme et du compte excédent (comme 2025)', montant: 3386 }
  ];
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
  const ligne = (id) => a.charges.find((c) => c.commun === id).montant;
  const communOk = ['gerant_fci_cotisations', 'gerant_fci_salaire', 'loyer_bureau_sm_fci'].every((id) => valeur(base, id, 2025) === ligne(id));
  const points = a.points.map((p) => (p.titre.startsWith('Loyer, salaire') ? { ...p, ok: communOk, detail: communOk ? p.detail : 'Un chiffre de la base commune ne correspond plus au bilan : à vérifier dans « Chiffres communs ».' } : p));
  return {
    maj: new Date().toISOString(),
    a2025: { ...a, points, totalCharges: totC, totalProduits: totP,
      controleOk: Math.abs(totP - totC - a.resultat) <= 1, // arrondis du bilan à l'euro
      controleFiscal: a.resultat + a.fiscal.reintegre - a.fiscal.deduit === a.fiscal.resultat,
      communOk },
    a2026: estimer2026(base), a2026LoyerContinue: estimer2026(base, { loyerToutLAnnee: true })
  };
}
