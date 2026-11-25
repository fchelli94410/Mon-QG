// Outil Chelsy Invest (20/11, accord de Franck : même modèle que « Mes comptes perso »).
// Étape 1 = bilan 2025 vérifié (Fideliance, 27/04/2026), étape 2 = estimation 2026, étape 3 = au fil de l'eau.
// Chiffres lus dans les documents ; règles écrites ici ; les chiffres partagés viennent de la base commune (api/_commun.js).
import { BASE as BASE_COMMUNE, valeur } from './_commun.js';

const BILANS = '02 - Activités Professionnelles/22.Chelsy Invest/223 - Bilans et impôts';
// Impôt sur les sociétés : 15 % jusqu'à 42 500 € de bénéfice (PME), 25 % au-delà
export function impotSocietes(resultatFiscal) {
  const r = Math.max(0, Math.round(resultatFiscal));
  return Math.round(Math.min(r, 42500) * 0.15 + Math.max(0, r - 42500) * 0.25);
}

export const ANNEE_2025 = {
  source: `${BILANS}/2025 - Bilan - Chelsy Invest.pdf`,
  charges: [
    { libelle: 'Loyer du bureau de Saint-Maurice', montant: 2988, commun: 'loyer_bureau_sm_chelsy' },
    { libelle: 'Honoraires (Fideliance)', montant: 1585 },
    { libelle: 'Don (association Saint-Amour)', montant: 1000 },
    { libelle: 'Banque et assurance', montant: 385 },
    { libelle: 'Droits d’enregistrement (notaire, achat Levetti annulé)', montant: 240 },
    { libelle: 'Part de perte de la SCI Les Freeriders 2024', montant: 2552 }
  ],
  produits: [
    { libelle: 'Part de bénéfice des SCI 2024 (Les 3M 10 747, Le Trident 741)', montant: 11488 },
    { libelle: 'Intérêts du dépôt à terme et du compte excédent', montant: 1011 }
  ],
  resultat: 4349,
  // Pour l'impôt, on remplace les parts 2024 des SCI (comptées en 2025) par les parts 2025, et on retire le don
  fiscal: { reintegre: 7513, deduit: 12088, resultat: -226, impot: 0, mecenat: 600 },
  quotesParts2025: { les3m: 146, freeriders: 1872, trident: 1943 },
  points: [
    { titre: 'Bilan 2025 cohérent', detail: 'Bénéfice 4 349 €, mais petite perte pour l’impôt (−226 €) une fois les parts des SCI 2025 prises à la place de celles de 2024 : pas d’impôt sur les sociétés.', ok: true },
    { titre: 'Réduction mécénat de 600 €', detail: 'Pour le don de 1 000 € (reçu fiscal n° 265348). Formulaire 2069-M rempli par Fideliance (reçu le 25/11). Pas d’impôt en 2025 : elle n’est pas remboursée, elle se reporte sur l’impôt des 5 années suivantes (2026 à 2030).', ok: true },
    { titre: 'Grand livre 2025 vérifié', detail: 'Reçu le 25/11. Droits 240 € = notaire d’un achat Levetti annulé (13/03/2025). Intérêts 1 010,67 € = compte excédent 284,20 € + dépôt à terme + intérêts courus. Compte Le Trident : 1 150 € de remboursements reçus (350 + 400 + 400). Compte Crédit Agricole au 31/12 : 4 312,11 €, tous les mouvements vus.', ok: true },
    { titre: 'Loyer du bureau', detail: '2 988 € : identique au chiffre de la base commune (recette du LMNP Saint-Maurice).', ok: true }
  ],
  bilan: { dat: 20000, caCourant: 4312, caExcedent: 25561, ccTrident: 5035, ccFreeriders: 8958, detteLes3M: 25716, capitauxPropres: 36980 }
};

// Estimation 2026. En comptabilité, 2026 compte les parts des SCI 2025 ; pour l'impôt, on les remplace par celles de 2026
// (inconnues : on reprend celles de 2025, donc pas d'écart). loyerToutLAnnee : le loyer continue en novembre et décembre.
export function estimer2026(base = BASE_COMMUNE, { loyerToutLAnnee = true } = {}) {
  const qp = ANNEE_2025.quotesParts2025;
  const loyerConnu = valeur(base, 'loyer_bureau_sm_chelsy', 2026); // janvier à octobre
  const loyer = loyerToutLAnnee ? Math.round(loyerConnu / 10 * 12) : loyerConnu;
  const charges = [
    { libelle: `Loyer du bureau de Saint-Maurice (${loyerToutLAnnee ? '12 mois' : 'janvier à octobre'})`, montant: loyer },
    { libelle: 'Honoraires Fideliance (bilan et AG, comme les factures de 2026)', montant: 1645 },
    { libelle: 'Banque et assurance (comme 2025)', montant: 385 }
  ];
  const produits = [
    { libelle: `Parts de bénéfice des SCI 2025 (Les 3M ${qp.les3m}, Les Freeriders ${qp.freeriders}, Le Trident ${qp.trident})`, montant: qp.les3m + qp.freeriders + qp.trident },
    { libelle: 'Intérêts du dépôt à terme et du compte excédent (comme 2025)', montant: 1011 }
  ];
  const totC = charges.reduce((s, x) => s + x.montant, 0), totP = produits.reduce((s, x) => s + x.montant, 0);
  const resultat = totP - totC;
  const fiscal = resultat; // parts SCI 2026 supposées égales à celles de 2025
  return { charges, produits, totalCharges: totC, totalProduits: totP, resultat, resultatFiscal: fiscal, impotAvantMecenat: impotSocietes(fiscal), impot: Math.max(0, impotSocietes(fiscal) - ANNEE_2025.fiscal.mecenat), mecenatReporte: Math.max(0, ANNEE_2025.fiscal.mecenat - impotSocietes(fiscal)), loyerToutLAnnee };
}

// Les points « identique à la base commune » sont recalculés : une correction dans la base les fait passer en rouge
function pointsChelsy(base) {
  const loyerBilan = ANNEE_2025.charges.find((c) => c.commun === 'loyer_bureau_sm_chelsy').montant;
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
