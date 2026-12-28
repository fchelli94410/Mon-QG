// Outil « Mes comptes perso » (20/11, demande de Franck) : impôt sur le revenu du foyer, même présentation que l'outil LMNP.
// Étape 1 = déclaration des revenus 2025, étape 2 = revenus 2026, étape 3 = au fil de l'eau (20/11) : chaque papier fiscal reçu
// par mail est rangé seul dans « 31 - Impôts/Revenus AAAA » (api/_lmnp_mails.js, fiscalPerso), l'onglet montre ce qui est reçu ou attendu.
// Chiffres lus dans les documents OneDrive (avis et déclarations), règles fiscales écrites ici. Aucun calcul par l'IA.

import { BASE as BASE_COMMUNE, repartir, valeur, lireMontantFr } from './_commun.js';
import { PERSO as CONFIG_PERSO, FISCALITE, CALENDRIER, SOCIETE_GERANT, PRENOM, EFI, imprimesLus } from './_config.js';
import { casesDeficitsLMNP } from './_declaration_controles.js';
import { echeances } from './_calendrier.js';
import { avantDepot } from './_avant_depot.js';
import { declarations2044 } from './_foncier.js';
import { etatDri3916 } from './_dri3916.js';
import { comparaisons } from './_comparer_cases.js';
import { reglesAVerifier, suiviLoiFinances } from './_veille.js';
// 04/12 (audit M10) : années tirées de la configuration (la plus récente « anneeAAAA » = année estimée), plus écrites en dur
export const ANNEE_ESTIMEE = Math.max(...Object.keys(CONFIG_PERSO).filter((k) => /^annee\d{4}$/.test(k)).map((k) => Number(k.slice(5))));
export const ANNEE_CLOSE = ANNEE_ESTIMEE - 1;
const p26 = () => CONFIG_PERSO[`annee${ANNEE_ESTIMEE}`]; // lot 72c : lu à la demande (jeu privé absent hors de l'appli en ligne) ; 07/12 (T13) : bloc de l'année estimée, plus « annee2026 » écrit en dur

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
export const donneesClose = () => CONFIG_PERSO[`annee${ANNEE_CLOSE}`]; // config/perso.json (déclaration et avis lus dans les documents)

// ---------- 2026 : revenus connus au 20/11/2026 ----------
// Loyers nets de la location nue (config/perso.json › foncier ; ex. Montévrain F2 + parking) d'une année : ceux de 2025 (déclaration), corrigés de l'écart des frais du prêt LCL.
// Les frais du prêt viennent de la base commune (api/_commun.js) : un chiffre corrigé là change aussi ce calcul.
// 2025 : seule la part du F2 a été déduite (intérêts et assurance) ; la part du parking ne l'a pas été.
const GC = /** @type {any} */ (CONFIG_PERSO).gerantCommun || {}, SG = SOCIETE_GERANT ? SOCIETE_GERANT.court : 'la société'; // 07/12 (T13) : lignes de la base (config/perso.json) et société du gérant (config/gestion.json)
const FONCIER = /** @type {any} */ (CONFIG_PERSO).foncier || {}; // 07/12 (T13) : config/perso.json (libellé, lignes du prêt, lots)
const fraisPret = (base, a, lots, ids = [FONCIER.pretInterets, FONCIER.pretAssurance].filter(Boolean)) =>
  ids.reduce((s, id) => { const r = repartir(base, id, a) || {}; return s + lots.reduce((t, q) => t + (r[q] || 0), 0); }, 0);
export function loyersFonciers(base, an) {
  return Math.round(p26().loyersFonciersClos + fraisPret(base, ANNEE_CLOSE, FONCIER.lotsClos || []) - fraisPret(base, an, FONCIER.lots || []));
}
// Intérêts d'emprunt déduits des loyers de la location nue de l'année : sert à isoler la part « intérêts » d'un déficit foncier (CGI art. 156, I, 3°)
export const interetsFonciers = (base, an) => Math.round(fraisPret(base, an, FONCIER.lots || [], [FONCIER.pretInterets].filter(Boolean)));
const fr = (n) => Math.round(n).toLocaleString('fr-FR');
// 04/12 (audit 2, CGI art. 1736) : amende d'un compte à l'étranger non déclaré : 1 500 € (banque), 750 € (actifs numériques, 1 500 € au-delà de 50 000 €)
const AMENDES = FISCALITE.amendesComptesEtranger;
const amendeCompte = (c) => (c.crypto ? `${fr(AMENDES.compteActifsNumeriques)} € d’amende sinon, ${fr(AMENDES.compteActifsNumeriquesGros)} € si le compte dépasse ${fr(AMENDES.seuilGros)} €` : `${fr(AMENDES.compteBancaire)} € d’amende sinon`);
export function anneeEstimee(base = BASE_COMMUNE) {
  const P26 = p26();
  const per = valeur(base, /** @type {any} */ (CONFIG_PERSO).perCommun, ANNEE_ESTIMEE); // 07/12 (T13) : ligne lue dans config/perso.json ; plan retraite payé par FCI, déduit du revenu de gérant
  // 04/12 (audit M12) : revenus financiers (intérêts, dividendes, plus-values) de l'année, taxés au PFU.
  // Lignes « revenusCapitaux » (intérêts, dividendes) et « plusValuesCapitaux » (plus-values, crypto) de config/perso.json (annee2026),
  // 0 tant qu'elles ne sont pas remplies : jamais de montant inventé.
  const revenusCapitaux = Number(/** @type {any} */ (P26).revenusCapitaux) || 0;
  const plusValuesCapitaux = Number(/** @type {any} */ (P26).plusValuesCapitaux) || 0;
  const comptesEtranger = P26.comptesEtranger.map((c) => ({ ...c, amende: amendeCompte(c) }));
  const aCompleter = revenusCapitaux === 0 && plusValuesCapitaux === 0 && comptesEtranger.length
    ? [`Revenus financiers ${ANNEE_ESTIMEE} (intérêts, dividendes, plus-values, dont ${comptesEtranger.map((c) => c.nom).join(', ')}) : à compléter, comptés 0 € dans l’estimation.`] : [];
  return {
    connus: [
      { ...P26.allocation },
      { libelle: `${FONCIER.libelle} (estimation : comme ${ANNEE_CLOSE}, mais presque sans intérêts d’emprunt en ${ANNEE_ESTIMEE})`, montant: loyersFonciers(base, ANNEE_ESTIMEE), abattement: false, interetsEmprunt: interetsFonciers(base, ANNEE_ESTIMEE), loyersBruts: Number(/** @type {any} */ (P26).loyersBrutsFonciersClos) || 0 }
    ],
    // 20/11 : en 2025, FCI a versé un petit salaire et bien plus de cotisations, comptées aussi dans le revenu de gérant
    noteGerant: `Les cotisations payées par ${SG} (URSSAF, retraite, prévoyance, mutuelle, CSG) comptent dans le revenu de gérant, même sans salaire. En ${ANNEE_CLOSE} : ${valeur(base, GC.salaire, ANNEE_CLOSE).toLocaleString('fr-FR')} € de salaire et ${valeur(base, GC.cotisations, ANNEE_CLOSE).toLocaleString('fr-FR')} € de cotisations payées par ${SG}, pour ${String(P26.revenuGerantDeclareClos).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} € déclarés (écart de ${(valeur(base, GC.salaire, ANNEE_CLOSE) + valeur(base, GC.cotisations, ANNEE_CLOSE) - P26.revenuGerantDeclareClos).toLocaleString('fr-FR')} €, une partie des cotisations étant déductible). Sans salaire en ${ANNEE_ESTIMEE}, il resterait environ ${fr(P26.revenuGerantSansSalaire)} € de revenu de gérant après le plan retraite (cotisations non déductibles), soit ${fr(P26.revenuGerantSansSalaire + per)} € avant.`,
    revenuGerantSansSalaire: P26.revenuGerantSansSalaire, // audit FCI du 20/11 : CSG non déductible + prévoyance et mutuelle au-delà du plafond Madelin (APRÈS PER)
    per,
    pinel: P26.pinel,
    conseil: P26.conseil || null, conseilRelance: P26.conseilRelance || null, // 07/12 (T13) : conseil de l'année et date de relance, écrits dans les réglages
    revenusCapitaux,
    plusValuesCapitaux,
    comptesEtranger,
    aCompleter
  };
}

// Estimation de l'impôt 2026 pour un revenu de gérant donné (case 1GB, après cotisations sociales)
// Déduction forfaitaire de 10 % (salaires, allocations, gérant art. 62) : minimum et plafond indexés (config/fiscalite.json)
export const DEDUCTION_10 = { taux: FISCALITE.deduction10.taux, minimum: FISCALITE.deduction10.minimum, plafond: FISCALITE.deduction10.plafond };
export const PRELEVEMENTS_FONCIERS = FISCALITE.prelevementsFonciers.taux; // revenus fonciers (location nue), inchangé par la LFSS 2026
export const SEUIL_RECOUVREMENT = FISCALITE.seuilRecouvrementIR.montant; // 61 € : en dessous, l'impôt n'est pas réclamé
export const SEUIL_RECOUVREMENT_PS = FISCALITE.seuilRecouvrementPS.montant; // 61 € : prélèvements sociaux du patrimoine non réclamés en dessous
// Taux du PFU de l'année, datés dans config/fiscalite.json ; année absente : la plus récente connue.
// sociaux = intérêts et dividendes ; sociauxPlusValues = plus-values et crypto (18,6 % dès les revenus 2025, LFSS 2026 art. 12)
export function tauxPfu(an = ANNEE_ESTIMEE) {
  const t = /** @type {Record<string, { impot: number, sociaux: number, sociauxPlusValues?: number }>} */ (FISCALITE.pfu.parAnnee);
  const x = t[an] || t[Object.keys(t).sort().at(-1) || ''];
  return { ...x, sociauxPlusValues: x.sociauxPlusValues ?? x.sociaux };
}
// Déficit foncier (CGI art. 156, I, 3°) : la part due aux intérêts d'emprunt ne réduit pas le revenu global, elle se reporte
// sur les revenus fonciers des 10 années suivantes ; le reste réduit le revenu global jusqu'à 10 700 €, l'excédent se reporte aussi.
// 04/12 (audit 4, D) : les loyers BRUTS s'imputent d'abord sur les intérêts : seule la part des intérêts qui dépasse les loyers
// est un « déficit d'intérêts » (BOI-RFPI-BASE-30-20-10) ; loyers 6 000, intérêts 2 000, autres charges 7 000 → 3 000 sur le revenu global.
// Loyers inconnus (0) : tous les intérêts sont comptés comme part « intérêts » (estimation prudente, rien de trop déduit).
export function deficitFoncier(resultat, interets = 0, loyers = 0) {
  if (resultat >= 0) return { total: 0, dontInterets: 0, imputeRevenuGlobal: 0, reporte: 0, reporteInterets: 0 };
  const total = -resultat, dontInterets = Math.min(total, Math.max(0, (Number(interets) || 0) - Math.max(0, Number(loyers) || 0)));
  const imputeRevenuGlobal = Math.min(total - dontInterets, FISCALITE.deficitFoncier.plafondRevenuGlobal);
  return { total, dontInterets, imputeRevenuGlobal, reporte: total - imputeRevenuGlobal, reporteInterets: dontInterets };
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
export function estimerAnnee(revenuGerant, d = anneeEstimee(), { perDeduit = false } = {}) {
  const gerant = lireRevenu(revenuGerant);
  const avecAbattement = Math.max(0, gerant - (perDeduit ? 0 : d.per)) + d.connus.filter((x) => x.abattement).reduce((s, x) => s + x.montant, 0);
  const fonciers = d.connus.filter((x) => !x.abattement);
  const sans = fonciers.reduce((s, x) => s + x.montant, 0);
  // 04/12 (audit 2) : un résultat foncier négatif ne s'ajoute plus tel quel au revenu (CGI art. 156, I, 3°) : part « intérêts » reportée
  // 04/12 (audit 4, D) : loyers bruts (loyersBruts) passés pour imputer d'abord les loyers sur les intérêts
  const somme = (k) => fonciers.reduce((s, x) => s + (Number(/** @type {any} */ (x)[k]) || 0), 0);
  const deficit = deficitFoncier(sans, somme('interetsEmprunt'), somme('loyersBruts'));
  // 04/12 (audit M6) : la déduction de 10 % a un plafond (CGI art. 83, 3°), en plus de son minimum
  const deduction = avecAbattement > 0 ? Math.min(avecAbattement, DEDUCTION_10.plafond, Math.max(DEDUCTION_10.minimum, Math.round(avecAbattement * DEDUCTION_10.taux))) : 0;
  const revenuImposable = Math.round(avecAbattement - deduction + (sans >= 0 ? sans : -deficit.imputeRevenuGlobal));
  const imp = impotBareme(revenuImposable);
  const r = avecReduction(imp.net, d.pinel);
  // Revenus financiers au PFU (audit M12) : 12,8 % d'impôt + prélèvements sociaux de l'année. Le Pinel ne réduit pas le PFU (CGI art. 197, I, 5).
  // Intérêts et dividendes (revenusCapitaux) et plus-values (plusValuesCapitaux) : taux sociaux distincts pour les revenus 2025
  const pfu = tauxPfu(), capitaux = Math.max(0, Number(d.revenusCapitaux) || 0), plusValues = Math.max(0, Number(/** @type {any} */ (d).plusValuesCapitaux) || 0);
  const impotCapitaux = Math.round((capitaux + plusValues) * pfu.impot);
  // 04/12 (audit B3) : impôt sur le revenu sous 61 € : pas mis en recouvrement (CGI art. 1657, 1 bis), donc 0 € à payer
  const irAvantSeuil = r.reste + impotCapitaux;
  const nonRecouvre = irAvantSeuil > 0 && irAvantSeuil < SEUIL_RECOUVREMENT;
  const impotFinal = nonRecouvre ? 0 : r.reste;
  // 04/12 (audit 2) : prélèvements sociaux du patrimoine (fonciers, plus-values) sous 61 € : pas mis en recouvrement (CSS art. L136-6 III)
  const psPatrimoine = Math.round(Math.max(0, sans) * PRELEVEMENTS_FONCIERS) + Math.round(plusValues * pfu.sociauxPlusValues);
  const psPatrimoineNonRecouvre = psPatrimoine > 0 && psPatrimoine < SEUIL_RECOUVREMENT_PS;
  const prelevementsSociaux = (psPatrimoineNonRecouvre ? 0 : psPatrimoine) + Math.round(capitaux * pfu.sociaux);
  // 04/12 (audit B4) : totalAPayer = impôt DÛ pour l'année (affiché « Impôt dû »), avant prélèvement à la source et acomptes déjà versés
  const totalAPayer = impotFinal + (nonRecouvre ? 0 : impotCapitaux) + prelevementsSociaux;
  return { revenuGerant: gerant, revenuImposable, ...imp, pinelUtilise: r.utilisee, pinelPerdu: r.perdue, impotCalcule: r.reste, nonRecouvre, impotFinal,
    revenusCapitaux: capitaux, plusValuesCapitaux: plusValues, impotCapitaux: nonRecouvre ? 0 : impotCapitaux, prelevementsSociaux, psPatrimoineNonRecouvre,
    deficitFoncier: deficit, deduction, totalAPayer }; // relecture D125 : déduction de 10 % renvoyée (affichée dans Résultats perso)
}
// Plus petit revenu de gérant (à 100 € près, avant PER) qui utilise toute la réduction Pinel
export function revenuPourPinel(d = anneeEstimee()) {
  for (let g = 0; g <= 200000; g += 100) if (estimerAnnee(g, d).pinelPerdu === 0) return g;
  return null;
}

// Exigence P1 : l'avis rejoué depuis les cases de la 2042 déposée (pas depuis le revenu imposable recopié de l'avis) :
// 1GB − déduction de 10 % (plancher, plafond) + revenus fonciers nets (4BA) − CSG déductible (6DE) → revenu imposable → barème,
// décote, puis Pinel (7JW, ou celui donné). Un écart avec l'avis est rendu, jamais caché.
/** @param {any} a année de config/perso.json (cases2042, avis) @param {{ pinel?: number }} [o] */
export function rejouerAvis(a, { pinel } = {}) {
  const c = (a.cases2042 && a.cases2042.cases) || {};
  const g = Number(c['1GB']) || 0;
  const deduction = g > 0 ? Math.min(g, DEDUCTION_10.plafond, Math.max(DEDUCTION_10.minimum, Math.round(g * DEDUCTION_10.taux))) : 0;
  const revenuImposable = Math.round(g - deduction + (Number(c['4BA']) || 0) - (Number(c['6DE']) || 0));
  const imp = impotBareme(revenuImposable);
  const r = avecReduction(imp.net, pinel ?? (Number(c['7JW']) || 0));
  return { deduction, revenuImposable, ...imp, impot: r.reste, pinelUtilise: r.utilisee,
    ecarts: [...(a.revenuImposable !== undefined && a.revenuImposable !== revenuImposable ? [`revenu imposable ${revenuImposable} € ≠ avis ${a.revenuImposable} €`] : []),
      ...(pinel === undefined && a.avis && a.avis.impot !== r.reste ? [`impôt ${r.reste} € ≠ avis ${a.avis.impot} €`] : [])] };
}

// D132 (P10, règle de Franck du 09/12 11 h : faire ce que ferait un expert-comptable) : l'avis de l'année close est-il refait à
// l'identique par l'appli (barème lu appliqué au revenu imposable lu sur l'avis) ? Seule source de anClos.controleOk (Bilan
// étape 6, carte d'impôt) et de « papiers d'impôts à relire » (api/_chiffres_connus.js) : D72.
export const avisRefaitEgal = (a = donneesClose()) => !!(a && a.avis && Number.isFinite(a.revenuImposable) && Number.isFinite(a.avis.impot) && impotBareme(a.revenuImposable).net === a.avis.impot);

export function etatPerso(base = BASE_COMMUNE) {
  const close = donneesClose();
  const controle = impotBareme(close.revenuImposable).net; // doit redonner l'impôt de l'avis
  const corrige = avecReduction(close.avis.impot, close.pinel);
  const d = anneeEstimee(base);
  const e = {
    maj: new Date().toISOString(),
    bareme: BAREME.annee,
    annee: ANNEE_ESTIMEE, anneeCloturee: ANNEE_CLOSE, // 04/12 (audit M10) : libellés des onglets tirés des données
    d2044: declarations2044(CONFIG_PERSO), // 05/12 (faille A06) : 2044 case par case, contrôlée sur la déclaration déposée
    dri3916: etatDri3916(CONFIG_PERSO), // 05/12 (faille A07) : DRI et 3916 case par case, contrôlés sur la déclaration déposée
    regles: reglesAVerifier(FISCALITE, ANNEE_ESTIMEE, new Date().toISOString().slice(0, 10)), // 05/12 (faille A10) : règles à revérifier
    loiFinances: suiviLoiFinances(FISCALITE.loiFinances, new Date().toISOString().slice(0, 10)), // 05/12 (faille A11)
    calendrier: echeances(CALENDRIER, new Date().toISOString().slice(0, 10), { perso: CONFIG_PERSO }), // 05/12 (faille A12)
    comparaisons: comparaisons(CONFIG_PERSO), // 05/12 (faille A08) : cases N-1 absentes en N signalées
    aVerifier: Object.entries(CONFIG_PERSO).flatMap(([k, v]) => (/^annee\d{4}$/.test(k) && Array.isArray(/** @type {any} */ (v).aVerifier) ? /** @type {any} */ (v).aVerifier.map((texte) => ({ annee: Number(k.slice(5)), texte })) : [])), // 06/12 (P7)
    anClos: { ...close, controle, controleOk: avisRefaitEgal(), avecPinel: corrige, rejoue: rejouerAvis(close), rejoueAvecPinel: rejouerAvis(close, { pinel: close.pinel }) },
    // 04/12 (audit M4) : même sens que le formulaire : revenu de gérant AVANT PER (1 500 € après PER + le PER)
    anEstime: { ...d, sansSalaire: estimerAnnee(d.revenuGerantSansSalaire + d.per, d), cible: revenuPourPinel(d) }
  };
  // 05/12 (faille A15) : contrôle avant dépôt, année à déclarer puis année déposée (ce que le contrôle y aurait trouvé)
  const jour = new Date().toISOString().slice(0, 10);
  return { ...e, avantDepot: [ANNEE_ESTIMEE, ANNEE_CLOSE].map((an) => avantDepot({ ...e, regles: reglesAVerifier(FISCALITE, an, jour), loiFinances: an === ANNEE_ESTIMEE ? e.loiFinances : null, imprimes: imprimesLus(an) /* lot imprimes-81-8 : toujours fourni, jamais « non fourni » */ }, an)) };
}

// Déclaration des revenus de l'année en cours, préparée AVANT le dépôt (08/12/2026, n° 6 de Franck : « déclaration 2026 »).
// Règle de Franck (08/12) : l'appli suit, valide et calcule même s'il manque un papier. Chaque case vient d'une source lue
// (registre LMNP, base commune, réglages, chiffre fourni par Franck avec sa date) ; une source absente = case « manquante »,
// montrée avec ce qu'il faut fournir, jamais un chiffre deviné, et elle ne bloque pas le calcul des autres cases.
// Fonction pure (tests/perso-preparee.test.js) : l'appelant (api/_signature.js › feuillePerso) lui passe la liasse LMNP lue.

const eurosDeCentimes = (c) => (c == null || !Number.isFinite(Number(c)) ? null : Math.round(Number(c) / 100));

/**
 * @param {{ an: number, annee: any,
 *   lmnp?: { d2042?: Record<string, number|null>, debut?: { an: number|null, montant: number }[] | null, source?: string, erreur?: string } | null,
 *   gerance?: { societe: string, remuneration: number, cotisations: number, jusquau?: string, erreur?: string }[] | null, aujourdhui?: string }} o
 *   gerance = comptes de l'année de chaque société gérée (euros, opérations réelles seulement) ; aujourdhui AAAA-MM-JJ
 *   annee = config/perso.json › anneeAAAA ;
 *   lmnp.d2042 et lmnp.debut en CENTIMES (liasse et registre LMNP, api/_lmnp.js)
 * @returns {{ cases: Record<string, number|boolean>, sources: Record<string, string>, manquants: { case: string, texte: string }[], provisoire: string|null }}
 */
export function casesPreparees({ an, annee, lmnp = null, gerance = null, aujourdhui = new Date().toISOString().slice(0, 10) }) {
  const a = annee || {}, cases = /** @type {Record<string, number|boolean>} */ ({}), sources = /** @type {Record<string, string>} */ ({}), manquants = [];
  const poser = (k, v, src) => { cases[k] = v; sources[k] = src; };
  const manque = (k, texte) => manquants.push({ case: k, texte });
  // chiffres fournis par Franck, au plus près du réel, chacun daté (config/perso.json › anneeAAAA.fournis)
  const fournis = a.fournis || {};
  const fourni = (k) => { const f = fournis[k]; return f && f.montant != null && f.le ? f : null; };
  const deFranck = (k, f) => poser(k, f.montant, `chiffre fourni par ${PRENOM} le ${f.le}${f.note ? ` (${f.note})` : ''}`);

  // 1AP : allocation chômage (France Travail), lue dans les réglages (versement daté)
  const al = a.allocation;
  if (al && Number(al.montant) > 0) poser('1AP', Number(al.montant), `réglages : ${al.libelle || 'allocation'}`);
  // 1GB : rémunération de gérant de TOUTES les sociétés gérées, tirée des comptes de l'année (opérations réelles des relevés) ;
  // tout à 0 = 0 ; sinon la part imposable (cotisations en partie déductibles) n'est pas calculée ici : case manquante, chiffres montrés
  const f1 = fourni('1GB');
  if (f1) deFranck('1GB', f1);
  else if (!gerance || !gerance.length) manque('1GB', `rémunération de gérant ${an} : comptes des sociétés non lus`);
  else {
    const ko = gerance.filter((g) => g.erreur), eu = (n) => `${Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} €`;
    const detail = gerance.filter((g) => !g.erreur).map((g) => `${g.societe} : rémunération ${eu(g.remuneration)}, cotisations ${eu(g.cotisations)} (relevés lus jusqu'au ${g.jusquau || '?'})`).join(' ; ');
    if (ko.length) manque('1GB', `rémunération de gérant ${an} : ${ko.map((g) => `${g.societe} ${g.erreur}`).join(' ; ')}${detail ? ` ; ${detail}` : ''}`);
    else if (gerance.every((g) => !g.remuneration && !g.cotisations)) poser('1GB', 0, `comptes ${an} des sociétés gérées (opérations réelles) : ${detail}`);
    else manque('1GB', `rémunération de gérant ${an} à faire calculer (part des cotisations non déductible) : ${detail}`);
  }
  // DSAE / DSEC : déclaration des revenus des indépendants
  for (const [k, texte] of [
    ['DSEC', `rémunération de gérant ${an} brute de cotisations (DRI) : à fournir (attestation Urssaf ${an} ou grand livre ${an})`]]) {
    const f = fourni(k); if (f) deFranck(k, f); else manque(k, texte);
  }
  if (fournis.DSAE && fournis.DSAE.le && fournis.DSAE.montant !== undefined) deFranck('DSAE', fournis.DSAE); else manque('DSAE', `affiliation au régime des indépendants en ${an} : à confirmer`);

  // 4BA : revenus fonciers (location nue) de l'année : jamais estimés (relecture 08/12 : une estimation n'est pas une valeur lue) ;
  // chiffre fourni par Franck (daté) ou 2044 de l'année, sinon manquant
  const f4 = fourni('4BA');
  if (f4) deFranck('4BA', f4); else manque('4BA', `revenus fonciers ${an} : 2044 à préparer avec les loyers encaissés et les charges payées en ${an}`);

  // 5NA / 5NY et 5GA à 5GJ : liasse LMNP et registre des déficits de l'année (onglet Reports)
  if (lmnp && lmnp.d2042) {
    const na = eurosDeCentimes(lmnp.d2042['5NA']), ny = eurosDeCentimes(lmnp.d2042['5NY']);
    if (na != null) poser('5NA', na, lmnp.source || `liasse LMNP ${an} (registre)`);
    else manque('5NA', `résultat LMNP ${an} : case 5NA vide dans la liasse`);
    if (ny) poser('5NY', ny, lmnp.source || `liasse LMNP ${an} (registre)`);
  } else manque('5NA', `résultat LMNP ${an} : ${lmnp && lmnp.erreur ? lmnp.erreur : 'liasse LMNP non lue'}`);
  if (lmnp && Array.isArray(lmnp.debut)) {
    const parCase = casesDeficitsLMNP(an);
    // correspondance case / année lue sur la 2042 C PRO des seules années de la règle : sinon « à vérifier » (relecture 08/12)
    const regle = /** @type {any} */ (FISCALITE).casesDeficitsLMNP || {};
    const aVerifier = (regle.annees || []).includes(an) ? '' : ` ; à vérifier sur la 2042 C PRO des revenus ${an} (correspondance lue pour ${(regle.annees || []).join(', ') || 'aucune année'})`;
    for (const [k, y] of Object.entries(parCase)) {
      const m = eurosDeCentimes(lmnp.debut.filter((x) => x.an === y).reduce((s, x) => s + (Number(x.montant) || 0), 0));
      if (m) poser(k, m, `registre LMNP ${an}, onglet Reports (déficit de ${y} restant au 1er janvier)${aVerifier}`);
    }
    const hors = lmnp.debut.filter((x) => x.an != null && x.montant && !Object.values(parCase).includes(x.an));
    if (hors.length) manque('5GA-5GJ', `déficits LMNP d'années hors des 10 cases (${hors.map((x) => x.an).join(', ')}) : année à vérifier dans l'onglet Reports`);
    const sans = lmnp.debut.filter((x) => x.an == null && x.montant);
    if (sans.length) manque('5GA-5GJ', `déficits LMNP sans année d'origine dans le registre : année à écrire dans l'onglet Reports`);
  } else manque('5GA-5GJ', `déficits LMNP des années passées : registre ${an} non lu`);

  // 7JW : réduction Pinel (report annuel), lue dans la déclaration de l'an passé et les réglages
  const pinel = Number(a.pinel) || 0;
  if (pinel) poser('7JW', pinel, `réglages (config/perso.json › annee${an}.pinel)`);

  // 8UU : comptes à l'étranger (3916)
  const etr = (a.comptesEtranger || []).filter((c) => c.aDeclarer);
  if (etr.length) poser('8UU', true, `réglages : comptes à déclarer (${etr.map((c) => c.nom).join(', ')})`);

  // revenus financiers, CSG déductible, acomptes : connus en début d'année suivante
  for (const [k, texte] of [['2TR', `intérêts ${an} : imprimé fiscal unique (IFU) des banques, reçu en février ${an + 1}`],
    ['6DE', `CSG déductible ${an} : avis d'impôt ${an} ou IFU`],
    ['8HW', `acomptes de prélèvement à la source payés en ${an} : espace impots.gouv (janvier ${an + 1})`]]) {
    const f = fourni(k); if (f) deFranck(k, f); else manque(k, texte);
  }
  // lot imprimes-81-11 : case vue jusqu'à une année seulement (config/efi.json) : un chiffre fourni est transmis à la feuille, qui le refuse ; jamais perdu
  for (const { case: k } of /** @type {any} */ (EFI).perso.lignes.filter((/** @type {any} */ x) => x.jusqu_aux_revenus)) {
    const f = fournis[k];
    if (!f || (typeof f === 'object' && ('montant' in f ? !f.montant : !Object.keys(f).length))) continue; // rien, ou zéro
    if (f.montant && f.le) deFranck(k, f); else manque(k, `chiffre fourni pour la case ${k} sans date ou mal écrit : montant et date à écrire`);
  }
  // année pas finie : tout est « provisoire », connu au jour du calcul ; recalculé à chaque ouverture, donc juste une fois l'année close
  return { cases, sources, manquants, provisoire: aujourdhui <= `${an}-12-31` ? aujourdhui : null };
}
