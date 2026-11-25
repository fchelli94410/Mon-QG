// Outil « Mes comptes perso » (20/11, demande de Franck) : impôt sur le revenu du foyer, même présentation que l'outil LMNP.
// Étape 1 = déclaration des revenus 2025, étape 2 = revenus 2026, étape 3 = au fil de l'eau (20/11) : chaque papier fiscal reçu
// par mail est rangé seul dans « 31 - Impôts/Revenus AAAA » (api/_lmnp_mails.js, fiscalPerso), l'onglet montre ce qui est reçu ou attendu.
// Chiffres lus dans les documents OneDrive (avis et déclarations), règles fiscales écrites ici. Aucun calcul par l'IA.

import { BASE as BASE_COMMUNE, repartir, valeur } from './_commun.js';

// Barème des revenus 2025 (loi de finances 2026, service-public.fr) ; sert aussi d'estimation pour 2026 tant que le barème 2026 n'est pas voté.
export const BAREME = {
  annee: 2025,
  tranches: [[11600, 0], [29579, 0.11], [84577, 0.30], [181917, 0.41], [Infinity, 0.45]],
  decote: { seuil: 1982, base: 897, taux: 0.4525 } // personne seule
};

// Impôt au barème pour 1 part, en euros arrondis (même arrondi que l'avis)
export function impotBareme(revenuImposable, b = BAREME) {
  let brut = 0, bas = 0;
  for (const [haut, taux] of b.tranches) { if (revenuImposable > bas) brut += (Math.min(revenuImposable, haut) - bas) * taux; bas = haut; }
  brut = Math.round(brut);
  const decote = brut < b.decote.seuil ? Math.min(brut, Math.round(b.decote.base - b.decote.taux * brut)) : 0;
  return { brut, decote: Math.max(0, decote), net: Math.max(0, brut - Math.max(0, decote)) };
}

// Une réduction d'impôt (Pinel) ne fait pas rembourser : elle s'arrête à l'impôt dû, le reste est perdu
export function avecReduction(impotNet, reduction) {
  const utilisee = Math.min(impotNet, reduction);
  return { utilisee, perdue: reduction - utilisee, reste: impotNet - utilisee };
}

// ---------- 2025 : déclaration déposée le 03/06/2026, avis du 08/07/2026 ----------
const SOURCES = '03 - Finances personnelles/31 - Impôts/Déclarations et avis IR 2021-2026';
export const ANNEE_2025 = {
  sources: [`${SOURCES}/2026-06-03 - Declaration revenus 2025.pdf`, `${SOURCES}/2026 - Avis impot 2026 sur revenus 2025.pdf`, `${SOURCES}/2026-06-03 - Declaration revenus fonciers 2025.pdf`],
  revenus: [
    { libelle: 'Revenus de gérant (case 1GB)', montant: 27655 },
    { libelle: 'Déduction de 10 %', montant: -2766 },
    { libelle: 'Loyers Montévrain (revenus fonciers nets)', montant: 15 },
    { libelle: 'CSG déductible', montant: -163 }
  ],
  revenuImposable: 24741,
  avis: { impot: 1203, acomptes: 6219, avance: 2604, rembourse: 2514, rembourseLe: '2026-07-24', rfr: 26749, tmi: 11 },
  pinel: 4340,
  // Points trouvés en relisant la déclaration (20/11)
  points: [
    { id: 'pinel', titre: 'Réduction Pinel oubliée', detail: '4 340 € (case 7JW) déclarés en 2024, absents en 2025. Le logement de Montévrain est resté loué toute l’année (8 452 € de loyers).', gain: 1203, action: 'Corriger en ligne sur impots.gouv avant le 30/11/2026 (Espace particulier > Correction en ligne > case 7JW : 4 340 €).', echeance: '2026-11-30', qui: 'Toi' },
    { id: 'per', titre: 'Plan retraite AG2R 2025', detail: '3 004,98 € versés en 2025. Ils n’apparaissent pas dans la déclaration : déjà retirés des 27 655 € ? Une fois le Pinel corrigé, l’impôt 2025 tombe à 0 : le PER ne ferait plus rien gagner en 2025.', gain: 0, action: 'Question posée à Fideliance (visio du 25/11).', qui: 'Fideliance' },
    { id: 'deficits', titre: 'Anciennes pertes LMNP', detail: 'L’avis de 2025 comptait 21 937 € (2019 : 14 219 € ; 2020 : 7 718 €). La liasse LMNP 2025 corrigée par Fideliance (25/11/2026) donne un résultat de 0 € sans utiliser ces pertes : les 21 937 € restent entiers pour effacer de futurs bénéfices LMNP (jusqu’en 2029-2030). La déclaration 2025 n’en reprenait que 7 841 €.', gain: null, action: 'Faire confirmer par Fideliance les cases à remplir dans la correction en ligne (visio du 25/11).', qui: 'Fideliance' }
  ]
};

// ---------- 2026 : revenus connus au 20/11/2026 ----------
// Loyers nets Montévrain (F2 + parking) d'une année : ceux de 2025 (15 €, déclaration), corrigés de l'écart des frais du prêt LCL.
// Les frais du prêt viennent de la base commune (api/_commun.js) : un chiffre corrigé là change aussi ce calcul.
// 2025 : seule la part du F2 a été déduite (5 226 € d'intérêts + 808 € d'assurance) ; la part du parking (3,17 %) ne l'a pas été.
export function loyersMontevrain(base, an) {
  const frais = (a, lots) => ['lcl_montevrain_interets', 'lcl_montevrain_assurance'].reduce((s, id) => { const r = repartir(base, id, a) || {}; return s + lots.reduce((t, q) => t + (r[q] || 0), 0); }, 0);
  return Math.round(15 + frais(2025, ['f2']) - frais(an, ['f2', 'parking']));
}
export function annee2026(base = BASE_COMMUNE) {
  return {
    connus: [
      { libelle: 'Allocation France Travail (travailleur indépendant), versée le 23/03/2026', montant: 4787, abattement: true },
      { libelle: 'Loyers Montévrain F2 et parking (estimation : comme 2025, mais presque sans intérêts d’emprunt en 2026)', montant: loyersMontevrain(base, 2026), abattement: false }
    ],
    // 20/11 : en 2025, FCI a versé 2 578 € de salaire mais 26 439 € de cotisations, comptées aussi dans le revenu de gérant (27 655 €)
    noteGerant: `Les cotisations payées par FCI (URSSAF, retraite, prévoyance, mutuelle, CSG) comptent dans le revenu de gérant, même sans salaire. En 2025 : ${valeur(base, 'gerant_fci_salaire', 2025).toLocaleString('fr-FR')} € de salaire et ${valeur(base, 'gerant_fci_cotisations', 2025).toLocaleString('fr-FR')} € de cotisations payées par FCI, pour 27 655 € déclarés (écart de ${(valeur(base, 'gerant_fci_salaire', 2025) + valeur(base, 'gerant_fci_cotisations', 2025) - 27655).toLocaleString('fr-FR')} €, une partie des cotisations étant déductible). Sans salaire en 2026, il resterait environ 1 500 € de revenu de gérant (cotisations non déductibles).`,
    revenuGerantSansSalaire: 1500, // audit FCI du 20/11 : CSG non déductible + prévoyance et mutuelle au-delà du plafond Madelin

    per: valeur(base, 'per_ag2r', 2026), // AG2R, payé par FCI, déduit du revenu de gérant
    pinel: 4340,
    comptesEtranger: [{ nom: 'bunq (Pays-Bas)', ouvert: 2026, aDeclarer: true }, { nom: 'Binance', ouvert: 2025, aDeclarer: true }, { nom: 'Trade Republic (IBAN français)', ouvert: 2026, aDeclarer: false }]
  };
}
export const ANNEE_2026 = annee2026();

// Estimation de l'impôt 2026 pour un revenu de gérant donné (case 1GB, après cotisations sociales)
// Déduction forfaitaire de 10 % (salaires, allocations, gérant art. 62) : minimum 509 € (revenus 2025, indexé)
export const DEDUCTION_10 = { taux: 0.1, minimum: 509 };
export const PRELEVEMENTS_FONCIERS = 0.172; // revenus fonciers (location nue), inchangé par la LFSS 2026
// perDeduit : le revenu de gérant donné est déjà net du PER (cas « sans salaire », estimé après Madelin)
export function estimer2026(revenuGerant, d = ANNEE_2026, { perDeduit = false } = {}) {
  const gerant = Math.max(0, Number(revenuGerant) || 0);
  const avecAbattement = Math.max(0, gerant - (perDeduit ? 0 : d.per)) + d.connus.filter((x) => x.abattement).reduce((s, x) => s + x.montant, 0);
  const sans = d.connus.filter((x) => !x.abattement).reduce((s, x) => s + x.montant, 0);
  const deduction = avecAbattement > 0 ? Math.min(avecAbattement, Math.max(DEDUCTION_10.minimum, Math.round(avecAbattement * DEDUCTION_10.taux))) : 0;
  const revenuImposable = Math.round(avecAbattement - deduction + sans);
  const imp = impotBareme(revenuImposable);
  const r = avecReduction(imp.net, d.pinel);
  const prelevementsSociaux = Math.round(Math.max(0, sans) * PRELEVEMENTS_FONCIERS);
  return { revenuGerant: gerant, revenuImposable, ...imp, pinelUtilise: r.utilisee, pinelPerdu: r.perdue, impotFinal: r.reste, prelevementsSociaux, totalAPayer: r.reste + prelevementsSociaux };
}
// Plus petit revenu de gérant (à 100 € près) qui utilise toute la réduction Pinel
export function revenuPourPinel(d = ANNEE_2026) {
  for (let g = 0; g <= 200000; g += 100) if (estimer2026(g, d).pinelPerdu === 0) return g;
  return null;
}

export function etatPerso(base = BASE_COMMUNE) {
  const controle = impotBareme(ANNEE_2025.revenuImposable).net; // doit redonner l'impôt de l'avis
  const corrige = avecReduction(ANNEE_2025.avis.impot, ANNEE_2025.pinel);
  const d = annee2026(base);
  return {
    maj: new Date().toISOString(),
    bareme: BAREME.annee,
    a2025: { ...ANNEE_2025, controle, controleOk: controle === ANNEE_2025.avis.impot, avecPinel: corrige },
    a2026: { ...d, sansSalaire: estimer2026(d.revenuGerantSansSalaire, d, { perDeduit: true }), cible: revenuPourPinel(d) }
  };
}
