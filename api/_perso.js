// Outil « Mes comptes perso » (20/11, demande de Franck) : impôt sur le revenu du foyer, même présentation que l'outil LMNP.
// Étape 1 = déclaration des revenus 2025, étape 2 = revenus 2026, étape 3 = au fil de l'eau (20/11) : chaque papier fiscal reçu
// par mail est rangé seul dans « 31 - Impôts/Revenus AAAA » (api/_lmnp_mails.js, fiscalPerso), l'onglet montre ce qui est reçu ou attendu.
// Chiffres lus dans les documents OneDrive (avis et déclarations), règles fiscales écrites ici. Aucun calcul par l'IA.

import { BASE as BASE_COMMUNE, repartir, valeur, lireMontantFr } from './_commun.js';
import { PERSO as CONFIG_PERSO, FISCALITE } from './_config.js';
const P26 = CONFIG_PERSO.annee2026;
// 04/12 (audit M10) : années tirées de la configuration (la plus récente « anneeAAAA » = année estimée), plus écrites en dur
export const ANNEE_ESTIMEE = Math.max(...Object.keys(CONFIG_PERSO).filter((k) => /^annee\d{4}$/.test(k)).map((k) => Number(k.slice(5))));
export const ANNEE_CLOSE = ANNEE_ESTIMEE - 1;

// Barème des revenus 2025 (loi de finances 2026, service-public.fr) ; sert aussi d'estimation pour 2026 tant que le barème 2026 n'est pas voté.
export const BAREME = FISCALITE.baremeIR; // config/fiscalite.json

// Impôt au barème pour 1 part, en euros arrondis (même arrondi que l'avis)
export function impotBareme(revenuImposable, b = BAREME) {
  let brut = 0, bas = 0;
  for (const [haut, taux] of /** @type {[number, number][]} */ (b.tranches)) { if (revenuImposable > bas) brut += (Math.min(revenuImposable, haut) - bas) * taux; bas = haut; }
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
export const ANNEE_2025 = CONFIG_PERSO.annee2025; // config/perso.json (déclaration et avis lus dans les documents)

// ---------- 2026 : revenus connus au 20/11/2026 ----------
// Loyers nets Montévrain (F2 + parking) d'une année : ceux de 2025 (15 €, déclaration), corrigés de l'écart des frais du prêt LCL.
// Les frais du prêt viennent de la base commune (api/_commun.js) : un chiffre corrigé là change aussi ce calcul.
// 2025 : seule la part du F2 a été déduite (5 226 € d'intérêts + 808 € d'assurance) ; la part du parking (3,17 %) ne l'a pas été.
export function loyersMontevrain(base, an) {
  const frais = (a, lots) => ['lcl_montevrain_interets', 'lcl_montevrain_assurance'].reduce((s, id) => { const r = repartir(base, id, a) || {}; return s + lots.reduce((t, q) => t + (r[q] || 0), 0); }, 0);
  return Math.round(P26.loyersMontevrain2025 + frais(ANNEE_CLOSE, ['f2']) - frais(an, ['f2', 'parking']));
}
const fr = (n) => Math.round(n).toLocaleString('fr-FR');
export function annee2026(base = BASE_COMMUNE) {
  const per = valeur(base, 'per_ag2r', ANNEE_ESTIMEE); // AG2R, payé par FCI, déduit du revenu de gérant
  // 04/12 (audit M12) : revenus financiers (intérêts, dividendes, plus-values) de l'année, taxés au PFU.
  // Ligne « revenusCapitaux » de config/perso.json (annee2026), 0 tant qu'elle n'est pas remplie : jamais de montant inventé.
  const revenusCapitaux = Number(/** @type {any} */ (P26).revenusCapitaux) || 0;
  const comptesEtranger = P26.comptesEtranger.map((c) => ({ ...c }));
  const aCompleter = revenusCapitaux === 0 && comptesEtranger.length
    ? [`Revenus financiers ${ANNEE_ESTIMEE} (intérêts, dividendes, plus-values, dont ${comptesEtranger.map((c) => c.nom).join(', ')}) : à compléter, comptés 0 € dans l’estimation.`] : [];
  return {
    connus: [
      { ...P26.allocation },
      { libelle: `Loyers Montévrain F2 et parking (estimation : comme ${ANNEE_CLOSE}, mais presque sans intérêts d’emprunt en ${ANNEE_ESTIMEE})`, montant: loyersMontevrain(base, ANNEE_ESTIMEE), abattement: false }
    ],
    // 20/11 : en 2025, FCI a versé 2 578 € de salaire mais 26 439 € de cotisations, comptées aussi dans le revenu de gérant (27 655 €)
    noteGerant: `Les cotisations payées par FCI (URSSAF, retraite, prévoyance, mutuelle, CSG) comptent dans le revenu de gérant, même sans salaire. En ${ANNEE_CLOSE} : ${valeur(base, 'gerant_fci_salaire', ANNEE_CLOSE).toLocaleString('fr-FR')} € de salaire et ${valeur(base, 'gerant_fci_cotisations', ANNEE_CLOSE).toLocaleString('fr-FR')} € de cotisations payées par FCI, pour ${String(P26.revenuGerantDeclare2025).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} € déclarés (écart de ${(valeur(base, 'gerant_fci_salaire', ANNEE_CLOSE) + valeur(base, 'gerant_fci_cotisations', ANNEE_CLOSE) - P26.revenuGerantDeclare2025).toLocaleString('fr-FR')} €, une partie des cotisations étant déductible). Sans salaire en ${ANNEE_ESTIMEE}, il resterait environ ${fr(P26.revenuGerantSansSalaire)} € de revenu de gérant après le plan retraite (cotisations non déductibles), soit ${fr(P26.revenuGerantSansSalaire + per)} € avant.`,
    revenuGerantSansSalaire: P26.revenuGerantSansSalaire, // audit FCI du 20/11 : CSG non déductible + prévoyance et mutuelle au-delà du plafond Madelin (APRÈS PER)
    per,
    pinel: P26.pinel,
    revenusCapitaux,
    comptesEtranger,
    aCompleter
  };
}
export const ANNEE_2026 = annee2026();

// Estimation de l'impôt 2026 pour un revenu de gérant donné (case 1GB, après cotisations sociales)
// Déduction forfaitaire de 10 % (salaires, allocations, gérant art. 62) : minimum et plafond indexés (config/fiscalite.json)
export const DEDUCTION_10 = { taux: FISCALITE.deduction10.taux, minimum: FISCALITE.deduction10.minimum, plafond: FISCALITE.deduction10.plafond };
export const PRELEVEMENTS_FONCIERS = FISCALITE.prelevementsFonciers.taux; // revenus fonciers (location nue), inchangé par la LFSS 2026
export const SEUIL_RECOUVREMENT = FISCALITE.seuilRecouvrementIR.montant; // 61 € : en dessous, l'impôt n'est pas réclamé
// Taux du PFU de l'année (impôt + prélèvements sociaux), datés dans config/fiscalite.json ; année absente : la plus récente connue
export function tauxPfu(an = ANNEE_ESTIMEE) {
  const t = /** @type {Record<string, { impot: number, sociaux: number }>} */ (FISCALITE.pfu.parAnnee);
  return t[an] || t[Object.keys(t).sort().at(-1) || ''];
}
// 04/12 (audit M5) : « 35 000,50 » est lu 35 000,50 € ; un texte illisible ou ambigu est refusé (erreur « illisible »), jamais 0 en silence.
export function lireRevenu(v) {
  if (v === undefined || v === null) return 0;
  const lu = lireMontantFr(v);
  if (lu.erreur) throw Object.assign(new Error(lu.erreur), { illisible: true });
  return Math.max(0, /** @type {number} */ (lu.n));
}
// 04/12 (audit M4) : revenuGerant = revenu de gérant AVANT déduction du plan retraite (PER), partout (premier affichage,
// bouton « Calculer », API ?gerant=). perDeduit:true reste possible pour un revenu déjà net du PER, mais l'écran ne s'en sert plus.
export function estimer2026(revenuGerant, d = ANNEE_2026, { perDeduit = false } = {}) {
  const gerant = lireRevenu(revenuGerant);
  const avecAbattement = Math.max(0, gerant - (perDeduit ? 0 : d.per)) + d.connus.filter((x) => x.abattement).reduce((s, x) => s + x.montant, 0);
  const sans = d.connus.filter((x) => !x.abattement).reduce((s, x) => s + x.montant, 0);
  // 04/12 (audit M6) : la déduction de 10 % a un plafond (CGI art. 83, 3°), en plus de son minimum
  const deduction = avecAbattement > 0 ? Math.min(avecAbattement, DEDUCTION_10.plafond, Math.max(DEDUCTION_10.minimum, Math.round(avecAbattement * DEDUCTION_10.taux))) : 0;
  const revenuImposable = Math.round(avecAbattement - deduction + sans);
  const imp = impotBareme(revenuImposable);
  const r = avecReduction(imp.net, d.pinel);
  // Revenus financiers au PFU (audit M12) : 12,8 % d'impôt + prélèvements sociaux de l'année (non réduits par le Pinel : à vérifier)
  const capitaux = Math.max(0, Number(d.revenusCapitaux) || 0), pfu = tauxPfu();
  const impotCapitaux = Math.round(capitaux * pfu.impot);
  // 04/12 (audit B3) : impôt sur le revenu sous 61 € : pas mis en recouvrement (CGI art. 1657, 1 bis), donc 0 € à payer
  const irAvantSeuil = r.reste + impotCapitaux;
  const nonRecouvre = irAvantSeuil > 0 && irAvantSeuil < SEUIL_RECOUVREMENT;
  const impotFinal = nonRecouvre ? 0 : r.reste;
  const prelevementsSociaux = Math.round(Math.max(0, sans) * PRELEVEMENTS_FONCIERS) + Math.round(capitaux * pfu.sociaux);
  // 04/12 (audit B4) : totalAPayer = impôt DÛ pour l'année (affiché « Impôt dû »), avant prélèvement à la source et acomptes déjà versés
  const totalAPayer = impotFinal + (nonRecouvre ? 0 : impotCapitaux) + prelevementsSociaux;
  return { revenuGerant: gerant, revenuImposable, ...imp, pinelUtilise: r.utilisee, pinelPerdu: r.perdue, impotCalcule: r.reste, nonRecouvre, impotFinal,
    revenusCapitaux: capitaux, impotCapitaux: nonRecouvre ? 0 : impotCapitaux, prelevementsSociaux, totalAPayer };
}
// Plus petit revenu de gérant (à 100 € près, avant PER) qui utilise toute la réduction Pinel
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
    annee: ANNEE_ESTIMEE, anneeCloturee: ANNEE_CLOSE, // 04/12 (audit M10) : libellés des onglets tirés des données
    a2025: { ...ANNEE_2025, controle, controleOk: controle === ANNEE_2025.avis.impot, avecPinel: corrige },
    // 04/12 (audit M4) : même sens que le formulaire : revenu de gérant AVANT PER (1 500 € après PER + le PER)
    a2026: { ...d, sansSalaire: estimer2026(d.revenuGerantSansSalaire + d.per, d), cible: revenuPourPinel(d) }
  };
}
