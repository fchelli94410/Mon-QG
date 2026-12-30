// Lot FCI-32-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-32-1.md v1 relu « pro », feuille de route action 32) :
// cases de TVA par trimestre d'un exercice ANTÉRIEUR à fec.premierExercice (les exercices tenus par Mon QG ont leur TVA dans
// api/_compta_tva_ventes.js : jamais deux calculs du même exercice). Sources = jeu « classement-<entité> » (lignes et preuves),
// factures émises lues (HT, TVA imprimés) et relevés de factures de frais bancaires lus (TVA imprimée). Aucun document relu.
// Règles (sources écrites en config) :
//   - collectée (CGI art. 269-2-c, exigibilité lue à config/<entité>.json › ventes.exigibilite) : « encaissements » seulement ;
//     facture comptée dans T si TOUTES ses lignes reliées sont datées dans T et que leur somme = TTC imprimé ; sinon à prouver ;
//   - déductible (CGI art. 271 et 269-2) : services (frais bancaires) à la date du débit, TVA imprimée sur la facture ; avoir en négatif ;
//   - aucun zéro prouvé par absence : relevés incomplets, compte hors suivi actif dans T, ou ligne bloquante (config › tva) = à prouver ;
//   - statut maximum « a-comparer » sans périodicité lue pour l'exercice (config › tva.periodiciteLue) ; nette due et crédit :
//     « a-comparer » au plus tant que la règle d'arrondi n'est pas sourcée (lot 32-2).
// Fonction pure, aucune lecture réseau.

// Lot FCI-32-4 (27/12/2026, fiche docs/lancements/LOT-FCI-32-4.json, nouveau critère de l'étape 32) : chaque case garde la valeur
// de sa part lue (lignes manquantes écrites dans « manque »), périodicité reconstituée d'après les prélèvements « 3310CA3 »
// (« a-comparer », jamais prouvée), paiements rattachés par le mois du motif, dernier trimestre lu dans le classement de l'exercice
// suivant, contrôle annuel au centime (collectée − déductible − crédit d'ouverture + crédit final = prélèvements rattachés).
export const VERSION_CA3 = 'ca3-entite-10'; // lot FCI-32-frais-1 : famille des notes de frais à motif lu en face, forme écrite par le classement (constante FORME_MOTIF) reprise : km = « indemnité kilométrique », note = tickets ; ca3-entite-9 : lot FCI-32-9 : loyer hors champ dont la raison du classement porte la partie « avenant signé rangé en base » (partieAvenant) : reprise au lieu de « <pièce> en attente » ; ca3-entite-8 : lot FCI-32-8 : raison du classement reprise pour l'encaissement non relié et le débit d'achat non relié (ca3-entite-7 : lot FCI-32-5 : totaux comparés aux cases 374 et 378 de la liasse lue (écart, causes possibles sans montant), raison « OD du cabinet » sans cause retirée (ca3-entite-6 : lot FCI-32-hc-3 ; ca3-entite-5 : lot FCI-32-od-3 ; ca3-entite-4 : lot FCI-32-achats-2 ; ca3-entite-3 : lot FCI-32-4 ; ca3-entite-2 : lot FCI-32-2))
// Lot FCI-32-achats-2 (fiche docs/lancements/LOT-FCI-32-achats-2.json, avis « pro ») : familles de l'entrée « achats » (e.achats.familles)
// reliées à une ou plusieurs factures d'achat (preuve « clé1 clé2 … », clés de faits sans doublon) : TVA imprimée de CHAQUE facture
// additionnée, chacune une fois, à la date du débit seulement si la mention « encaissements » est lue ET la nature « services » prouvée
// (nature lue sur la facture si le lecteur la donne, sinon fournisseurs[].nature = « services » avec une source doc:… en config) ;
// sinon toute la ligne dans « manque » avec la raison (CGI art. 269-2-a et c, 271-I-2). Famille 2 (preuve « clé doc ») inchangée.
import { createHash } from 'node:crypto';
import { moisDuVirement, RAISONS_FRAIS } from './frais-entite.js';
import { nette, MOTIF_EN_FACE, FORME_MOTIF, FORMES_MOTIF, partieAvenant } from './banque-entite.js';
import { RAISONS_ACHATS, RAISON_MAX } from './achats-entite.js';
// Lot FCI-32-8 (fiche docs/lancements/LOT-FCI-32-8.json, avis « pro ») : la raison du classement (colonne « raison ») est reprise, sans
// rien en retirer, pour un encaissement non relié (« encaissement non relié : <raison> ») et un débit d'achat non relié (« débit non
// relié : <raison> », sauf « aucune facture candidate », vraie, qui garde « TVA non lue ») ; raison illisible (pas une chaîne, vide,
// plus de RAISON_MAX caractères) = texte générique. Aucun lien, aucun statut, aucun montant ne change.
/** raison du classement lisible, sinon null */
export const raisonLue = (/** @type {any} */ r) => (typeof r === 'string' && r.trim() !== '' && r.length <= RAISON_MAX ? r : null);
/** « <préfixe> : <raison> », préfixe jamais écrit deux fois de suite */
const prefixer = (/** @type {string} */ p, /** @type {string} */ r) => (r.startsWith(`${p} : `) ? r : `${p} : ${r}`);
// Lot FCI-32-hc-3 (fiche docs/lancements/LOT-FCI-32-hc-3.json, avis « pro ») : débit d'une famille de tva.horsChamp (texte officiel
// obligatoire, jamais de famille écrite en dur) = « hors champ ou exonéré possible, non prouvé » : jamais prouvé dans ce lot (statut
// « non-prouve », preuve null, quelle que soit la preuve doc: du classement), reste dans le manque et les causes. Famille des notes de
// frais (tva.notesFrais) : forme LUE dans un ordre fixe (a) reliée : raison posée par le classement d'après le document ; (b') motif lu
// en face : forme non lue ; (b) libellé lu par moisDuVirement(nette(libellé)), sans mot repère : forme non lue (CGI art. 271).
// Aucune valeur ni aucun statut ne change ; comparaison_ca3 par trimestre (aucune CA3 lue en entrée).
export const TEXTES_HC = {
  prefixe: 'hors champ ou exonéré possible, non prouvé',
  double: 'à prouver : famille à la fois déductible et hors champ',
  km: 'indemnité kilométrique : aucune TVA déductible (pas de facture, CGI art. 271)',
  noteReliee: 'justificatifs des dépenses non reliés : TVA des tickets en attente',
  tickets: 'TVA des tickets en attente',
  formeNonLue: 'forme (note ou km) non lue, TVA à prouver',
  ca3: 'à comparer : CA3 introuvable'
};
/** entrées valides de tva.horsChamp (nature et texte non vides), par famille */
export function horsChampDe(/** @type {any} */ tvaCfg) {
  /** @type {Map<any, any>} */ const m = new Map();
  for (const h of (tvaCfg && Array.isArray(tvaCfg.horsChamp) ? tvaCfg.horsChamp : [])) {
    if (h && typeof h.texte === 'string' && h.texte.trim() && typeof h.nature === 'string' && h.nature.trim()) m.set(h.famille, h);
  }
  return m;
}
/** raison d'un débit de la famille des notes de frais, d'après la forme lue (ordre fixe a, b', b) */
export function raisonNoteFrais(/** @type {any} */ l) {
  const raison = String(l.raison || '');
  const suite = (/** @type {string} */ t) => (raison ? `${raison} : ${t}` : t);
  if (/^doc:/.test(String(l.preuve || ''))) {
    if (raison.startsWith(RAISONS_FRAIS.km)) return TEXTES_HC.km;
    if (raison.startsWith(RAISONS_FRAIS.note)) return TEXTES_HC.noteReliee;
  }
  if (raison.includes(MOTIF_EN_FACE)) {
    // lot FCI-32-frais-1 : forme écrite par le classement après le motif lu en face (aucun calcul refait) ; sans elle : forme non lue
    if (raison.includes(`${FORME_MOTIF}${FORMES_MOTIF['releve-km']}`)) return TEXTES_HC.km;
    if (raison.includes(`${FORME_MOTIF}${FORMES_MOTIF.note}`)) return suite(TEXTES_HC.tickets);
    return suite(TEXTES_HC.formeNonLue);
  }
  const v = moisDuVirement(nette(String(l.libelle || '')));
  if (!v.repere) return suite(TEXTES_HC.formeNonLue);
  return v.forme === 'releve-km' ? TEXTES_HC.km : suite(TEXTES_HC.tickets);
}
const empreinte = (/** @type {string | null | undefined} */ n) => (n ? createHash('sha256').update(String(n).replace(/\s/g, '').toUpperCase()).digest('hex') : null);
export const STATUTS_CA3 = ['prouvee', 'a-comparer', 'a-prouver'];
export const CASES = ['base_ht', 'collectee', 'deductible', 'credit_reporte', 'nette_due', 'credit_a_reporter', 'paiement'];
export const RAISONS_CA3 = {
  periodicite: 'périodicité de l\'exercice non lue dans une pièce (trimestres civils pris par défaut)',
  reconstituee: 'périodicité trimestrielle reconstituée d\'après les prélèvements « 3310CA3 » (janvier, avril, juillet, octobre), jamais lue',
  periodiciteDouteuse: 'prélèvement « 3310CA3 » hors de janvier, avril, juillet, octobre, ou hors de la famille impôts : périodicité non reconstituée',
  mensuelle: 'périodicité mensuelle : non traitée',
  exigibilite: 'exigibilité de la TVA collectée non écrite en config avec sa source',
  debits: 'option pour les débits : non traitée',
  releves: 'relevés de l\'exercice incomplets',
  partiel: 'facture encaissée en partie ou sur plusieurs trimestres (prorata non imprimé)',
  factureInconnue: 'encaissement relié à une facture sans HT ou TVA lus',
  encaissement: 'encaissement non relié à une facture',
  credit: 'crédit de nature non prouvée',
  fraisInconnus: 'frais bancaires reliés à une facture sans TVA lue',
  debit: 'débit sans facture reliée (TVA non lue)',
  creditT1: 'crédit du dernier trimestre de l\'exercice précédent non lu (CA3 introuvable)',
  partLue: 'part lue : 0, aucune pièce',
  composante: 'composante à prouver',
  calculPartiel: 'calculée sur des parts lues : composante à prouver',
  arrondi: 'règle d\'arrondi des cases de la CA3 non sourcée',
  liasse: 'à comparer : liasse non lue (2033-D cases 374 et 378 ; jeu liasse-<entité> absent)',
  vide: 'aucune ligne prouvée dans le trimestre : zéro non prouvé par une pièce',
  premier: 'fec.premierExercice absent de la config de la société',
  option: 'mention « option pour les débits » non lue sur les factures émises : exigibilité de chaque facture non contrôlée',
  rattachement: 'périodicité non lue : rattachement d\'un débit de TVA au trimestre non prouvé',
  motif: 'motif de la référence de paiement absent de la config',
  aucunPrelevement: 'aucun prélèvement « 3310CA3 » lu au mois de dépôt : trimestre en crédit ou à zéro, CA3 introuvable',
  plusieurs: 'plusieurs prélèvements de TVA au même mois de dépôt',
  suivantAbsent: 'banque de l\'exercice suivant non lue (aucun classement de l\'exercice suivant)',
  moisNonCouvert: 'mois de dépôt non couvert par les relevés lus de l\'exercice suivant (jusqu\'à la date du débit)',
  ca3NonLue: 'CA3 déposée introuvable : montant lu en banque, jamais prouvé par la seule banque',
  centimes: 'montant non entier : les montants sont en centimes entiers',
  causeHorsSuivi: 'compte hors suivi : mouvements de TVA possibles non lus',
  causeOd: 'OD « TVA sur frais » et « régul » du cabinet non lues',
  causeLigne29: 'taxes assimilées de la déclaration (ligne 29) non lues',
  causeNonDeclaree: 'facture comptée par l\'appli mais non déclarée ou déclarée un autre trimestre (CA3 introuvable)',
  causePenalite: 'pénalité ou majoration possible sous le même motif',
  achatInconnu: 'débit relié à une facture d\'achat sans TVA lue',
  achatMention: 'facture d\'achat sans mention « encaissements » lue (TVA des débits, ou mention absente) : date de déduction non prouvée',
  achatBiens: 'nature biens lue sur la facture : TVA déduite à la livraison, pas au paiement',
  achatNature: 'nature « services » du fournisseur non prouvée en config (source doc:…) : date de déduction non prouvée',
  achatDouble: 'facture d\'achat déjà comptée sur une autre ligne',
  // lot FCI-32-5 : causes possibles d'un écart avec la liasse, sans montant
  baseCollectee: 'base différente : la case 374 porte la TVA collectée comptabilisée sur l\'exercice (d\'après les factures) ; l\'appli compte la TVA exigible à l\'encaissement (CGI art. 269-2-c)',
  baseDeductible: 'base différente : la case 378 porte la TVA déductible comptabilisée sur biens et services, immobilisations exclues (2033-D, cadre III ; notice 2033-NOT-SD) ; l\'appli la compte à la date du débit relié',
  causeManque: 'lignes « manque » des trimestres (encaissements ou débits non reliés, TVA non lue)',
  causeOdLiasse: 'OD de TVA du cabinet hors liquidation (comparaison_cabinet)',
  causeGlNonLu: 'grand livre du cabinet non lu : OD de TVA hors liquidation possibles, non vues', // relecture 2 du 28/12/2026 (FAIBLE 1)
  deductibleNonComparee: 'déductible jamais comparée à la CA3 déposée (CA3 introuvable) : au plus « à comparer »', // relecture 2 du 28/12/2026 (GRAVE 2)
  causeArrondi: 'arrondi à l\'euro des cases de la liasse (0,50 € au plus)' // relecture du 28/12/2026 (FAIBLE 2)
};

const rang = (/** @type {string} */ s) => STATUTS_CA3.indexOf(s);
const pire = (/** @type {string[]} */ ss) => ss.reduce((a, b) => (rang(b) > rang(a) ? b : a), 'prouvee');
/** @typedef {{ id: string, date: string, montant: number, raison: string }} Manque */
/** @typedef {{ valeur: number | null, statut: string, raisons: string[], preuves: string[], manque?: Manque[] }} Case */
/** lot FCI-32-5 : case de la liasse lue (api/_compta_faits_tva.js liasseTva) : valeur en centimes, ou raison ; jamais 0 créé
 * @typedef {{ valeur?: number, raison?: string, source: string | null, case: string, info?: string }} LiasseCase */
const aProuver = (/** @type {string[]} */ raisons, /** @type {number | null} */ valeur = null, /** @type {Manque[]} */ manque = []) =>
  /** @type {Case} */ ({ valeur, statut: 'a-prouver', raisons: [...new Set(raisons)], preuves: [], manque });

/** trimestres civils de l'exercice */
export function trimestres(/** @type {number} */ an) {
  return [['01-01', '03-31'], ['04-01', '06-30'], ['07-01', '09-30'], ['10-01', '12-31']].map(([d, a], i) => ({ t: i + 1, du: `${an}-${d}`, au: `${an}-${a}` }));
}

/** famille d'une ligne pour les listes de config (« sans-regle » si aucune règle) */
const fam = (/** @type {any} */ l) => (l.famille === null || l.famille === undefined ? 'sans-regle' : l.famille);
const finMois = (/** @type {string} */ aaaa, /** @type {string} */ mm) => new Date(Date.UTC(Number(aaaa), Number(mm), 0)).toISOString().slice(0, 10);
const MOIS_TRIM = new Set(['01', '04', '07', '10']);

/**
 * Lot FCI-78-achats-1 (avis avant code, M2) : règle de déduction de la TVA d'un débit relié à une ou plusieurs factures d'achat, sortie
 * sans changement de la fermeture de calculerCa3 (lot FCI-32-achats-2) en fonction pure : null = TVA déductible à la date du débit, sinon
 * la raison. « comptees » est lu, jamais modifié (l'appelant ajoute les clés). Seul calcul de cette règle : réutilisé par
 * compta/faits/achats-journal.js (TVA virée de l'attente vers le déductible au paiement).
 * @param {any[]} fs factures (undefined = clé sans facture lue) @param {string[]} cles
 * @param {{ fournisseurs: any[], comptees: Set<string> }} o @returns {string | null}
 */
export function achatRefus(fs, cles, { fournisseurs, comptees }) {
  if (fs.some((f) => !f || f.tva === null || f.tva === undefined)) return RAISONS_CA3.achatInconnu;
  if (cles.some((k) => comptees.has(k))) return RAISONS_CA3.achatDouble;
  if (fs.some((f) => f.mention !== 'encaissements')) return RAISONS_CA3.achatMention;
  if (fs.some((f) => f.nature && f.nature !== 'services')) return RAISONS_CA3.achatBiens;
  const prouvee = (/** @type {any} */ f) => f.nature === 'services' || (fournisseurs || []).some((x) => x.tva_sha256 === empreinte(f.fournisseurTva) && x.nature === 'services' && /^doc:[0-9a-f]{64}:/.test(String(x.nature_source || '')));
  if (!fs.every(prouvee)) return RAISONS_CA3.achatNature;
  return null;
}
const refusAchat = achatRefus;

/**
 * @param {{ an: number, lignes: any[], ventes: { cle: string, ht: number | null, tva: number | null, ttc: number | null }[],
 *   factures: { cle: string, tva: number | null, avoir: boolean }[], societe: any, tvaCfg: any,
 *   horsSuivi?: { id: string, debut: string | null, fin: string | null, raison: string, source: string }[], relevesComplet: boolean,
 *   creditInitial?: Case | null, deposee?: string | null, liasse?: Record<'collectee' | 'deductible', LiasseCase> | null,
 *   suivant?: { cle: string, lignes: any[], couvertJusqu: string | null } | null,
 *   cabinet?: { etat: string, ecritures?: any[], egaux?: string[], source?: string | null } | null,
 *   achats?: { familles: number[], factures: { cle: string, tva: number | null, mention: string | null, fournisseurTva: string | null, nature?: string | null }[], fournisseurs: { tva_sha256: string, nature?: string, nature_source?: string }[] } | null }} e
 */
export function calculerCa3(e) {
  const { an, lignes, ventes, factures, societe, tvaCfg } = e;
  const premier = societe && societe.fec && Number(societe.fec.premierExercice);
  if (!premier) return { erreur: RAISONS_CA3.premier };
  if (an >= premier) return { erreur: `exercice tenu par Mon QG (fec.premierExercice) : TVA calculée par api/_compta_tva_ventes.js` };
  const suivant = e.suivant || null;
  for (const l of [...lignes, ...(suivant ? suivant.lignes : [])]) if (!Number.isInteger(l.montant)) return { erreur: `${RAISONS_CA3.centimes} (${l.id})` };
  const vivantes = lignes.filter((l) => l.statut !== 'annulee');
  const vivantesSuiv = suivant ? suivant.lignes.filter((l) => l.statut !== 'annulee') : [];
  // prélèvements « 3310CA3 » : motif complet (mois et année de dépôt) ou partiel, cherchés dans toutes les familles
  const motif = tvaCfg.motifPaiement ? new RegExp(tvaCfg.motifPaiement) : null;
  const lireDebit = (/** @type {any} */ l) => {
    const lib = String(l.libelle || ''), m = motif ? motif.exec(lib) : null;
    if (m) return { id: l.id, date: l.date, reference: m[0], mois: m[1], annee: m[2], montant: l.montant, famille: fam(l), complet: true };
    if (/3310CA3/i.test(lib)) return { id: l.id, date: l.date, reference: '3310CA3', mois: null, annee: null, montant: l.montant, famille: fam(l), complet: false };
    return null;
  };
  const tous = motif ? vivantes.map(lireDebit).filter((d) => d !== null) : [];
  const tousSuiv = motif ? vivantesSuiv.map(lireDebit).filter((d) => d !== null) : [];
  const horsFamille = [...tous, ...tousSuiv].filter((d) => /** @type {any} */ (d).famille !== 5);
  const debits = /** @type {any[]} */ (tous.filter((d) => /** @type {any} */ (d).famille === 5 && /** @type {any} */ (d).complet));
  const debitsSuiv = /** @type {any[]} */ (tousSuiv.filter((d) => /** @type {any} */ (d).famille === 5 && /** @type {any} */ (d).complet));
  const precedent0 = debits.filter((d) => d.mois === '01' && d.annee === String(an));
  // périodicité : lue en config, sinon reconstituée d'après les prélèvements de l'exercice et le premier de l'exercice suivant
  const lue = societe && societe.tva && societe.tva.periodiciteLue ? societe.tva.periodiciteLue[an] : null;
  const recon = debits.filter((d) => !precedent0.includes(d));
  const douteux = horsFamille.length > 0 || tous.some((d) => !(/** @type {any} */ (d).complet)) || recon.some((d) => !MOIS_TRIM.has(d.mois));
  const periodicite = lue && lue.valeur === 'trimestrielle' && lue.source ? { valeur: 'trimestrielle', statut: 'prouvee', raison: null, source: lue.source }
    : lue && lue.valeur === 'mensuelle' && lue.source ? { valeur: 'mensuelle', statut: 'a-prouver', raison: RAISONS_CA3.mensuelle, source: lue.source }
    : recon.length && !douteux ? { valeur: 'trimestrielle', statut: 'a-comparer', raison: RAISONS_CA3.reconstituee, source: null }
    : { valeur: null, statut: 'a-prouver', raison: recon.length || douteux ? RAISONS_CA3.periodiciteDouteuse : RAISONS_CA3.periodicite, source: null };
  const mensuelle = periodicite.valeur === 'mensuelle';
  const plafond = periodicite.statut === 'prouvee' ? 'prouvee' : 'a-comparer';
  const rPlafond = plafond === 'prouvee' ? [] : [/** @type {string} */ (periodicite.raison)];
  const plafondNette = tvaCfg && tvaCfg.arrondi && tvaCfg.arrondi.source ? plafond : 'a-comparer';
  const rNette = plafondNette === plafond ? rPlafond : [...rPlafond, RAISONS_CA3.arrondi];
  const exig = societe && societe.ventes && societe.ventes.exigibiliteSource ? societe.ventes.exigibilite : null;
  const dans = (/** @type {any} */ l, /** @type {any} */ q) => String(l.date) >= q.du && String(l.date) <= q.au;
  const collFam = new Set(tvaCfg.collectee), dedFam = new Set(tvaCfg.deductible);
  const bloqueC = new Set(tvaCfg.bloquentCollectee), bloqueD = new Set(tvaCfg.bloquentDeductible);
  const horsChamp = horsChampDe(tvaCfg), notesFrais = tvaCfg.notesFrais ?? null; // lot FCI-32-hc-3
  /** @type {Map<string, any[]>} */ const parFacture = new Map();
  for (const l of vivantes) if (collFam.has(l.famille) && l.statut === 'reliee' && l.preuve) parFacture.set(String(l.preuve), [...(parFacture.get(String(l.preuve)) || []), l]);
  const horsSuiviSur = (/** @type {string} */ du, /** @type {string} */ au) => (e.horsSuivi || []).filter((h) => (!h.debut || h.debut <= au) && (!h.fin || h.fin >= du)).map((h) => `compte ${h.id} non couvert (${h.raison})`);
  /** @type {Set<string>} */ const attribues = new Set();
  /** paiement du trimestre q : prélèvements imprimant le mois qui suit la fin de q (dernier trimestre : exercice suivant) */
  const payer = (/** @type {any} */ q) => {
    if (!motif) return aProuver([RAISONS_CA3.motif]);
    const mm = q.t === 4 ? '01' : String(q.t * 3 + 1).padStart(2, '0'), aaaa = String(q.t === 4 ? an + 1 : an);
    const source = q.t === 4 ? debitsSuiv : debits;
    const cands = source.filter((d) => d.mois === mm && d.annee === aaaa);
    const valeur = cands.reduce((s, d) => s - d.montant, 0), preuves = cands.map((d) => d.id);
    const ap = (/** @type {string[]} */ r) => ({ ...aProuver(r, valeur), preuves });
    if (periodicite.valeur !== 'trimestrielle') return ap([periodicite.raison || RAISONS_CA3.rattachement]);
    for (const d of cands) attribues.add(d.id);
    const fin = cands.reduce((m, d) => (String(d.date) > m ? String(d.date) : m), finMois(aaaa, mm));
    /** @type {string[]} */ const r = horsSuiviSur(`${aaaa}-${mm}-01`, fin);
    if (q.t === 4 && !suivant) r.push(RAISONS_CA3.suivantAbsent);
    else if (q.t === 4 && (!suivant || !suivant.couvertJusqu || suivant.couvertJusqu < fin)) r.push(RAISONS_CA3.moisNonCouvert);
    if (cands.length > 1) r.push(RAISONS_CA3.plusieurs);
    if (r.length) return ap(r);
    return { valeur, statut: pire([plafond, 'a-comparer']), raisons: [...new Set([...rPlafond, cands.length ? RAISONS_CA3.ca3NonLue : RAISONS_CA3.aucunPrelevement])], preuves, manque: [] };
  };
  // lot FCI-32-achats-2 : factures d'achat reliées (famille de l'entrée « achats ») ; une facture comptée une fois sur l'exercice
  const achats = e.achats || { familles: [], factures: [], fournisseurs: [] };
  const achatsFam = new Set(achats.familles || []);
  /** @type {Set<string>} */ const comptees = new Set();
  const achatRefus = (/** @type {any[]} */ fs, /** @type {string[]} */ cles) => refusAchat(fs, cles, { fournisseurs: achats.fournisseurs || [], comptees }); // lot FCI-78-achats-1 : règle exportée (M2), résultat inchangé
  // lot FCI-32-od-3 : grand livre du cabinet (e.cabinet) : texte de la raison « OD du cabinet » par trimestre (a, b ou c) ; le statut ne change jamais
  const odActif = !!(tvaCfg.odCabinetTextes || tvaCfg.odCabinet);
  const cab = preparerCabinet(e.cabinet, tvaCfg, an);
  const texteOd = (/** @type {number} */ t) => (!odActif ? [] : textesOdTrimestre(cab, tvaCfg, t));
  const out = [];
  /** @type {Case} */ let precedent = e.creditInitial || aProuver([RAISONS_CA3.creditT1, RAISONS_CA3.partLue], 0);
  for (const q of trimestres(an)) {
    const ici = vivantes.filter((l) => dans(l, q));
    /** @type {string[]} */ const communs = [];
    if (!e.relevesComplet) communs.push(RAISONS_CA3.releves);
    if (mensuelle) communs.push(RAISONS_CA3.mensuelle);
    communs.push(...horsSuiviSur(q.du, q.au));
    // collectée : part lue = factures reliées entières dans T ; le reste écrit dans « manque »
    /** @type {string[]} */ const rc = [...communs]; /** @type {Manque[]} */ const mc = [];
    if (!exig) rc.push(RAISONS_CA3.exigibilite); else if (exig !== 'encaissements') rc.push(RAISONS_CA3.debits);
    const manqueC = (/** @type {any} */ l, /** @type {string} */ r) => { rc.push(`${r} le ${l.date}`); mc.push({ id: l.id, date: l.date, montant: l.montant, raison: r }); };
    for (const l of ici) {
      if (collFam.has(l.famille) && l.statut !== 'reliee') { const r = raisonLue(l.raison); manqueC(l, r ? prefixer('encaissement non relié', r) : RAISONS_CA3.encaissement); }
      else if (l.montant > 0 && bloqueC.has(fam(l))) manqueC(l, RAISONS_CA3.credit);
    }
    let ht = 0, tc = 0; /** @type {string[]} */ const pc = [];
    for (const cle of new Set(ici.filter((l) => collFam.has(l.famille) && l.statut === 'reliee' && l.preuve).map((l) => String(l.preuve)))) {
      const ls = /** @type {any[]} */ (parFacture.get(cle)), f = ventes.find((v) => v.cle === cle);
      if (!f || f.ht === null || f.tva === null || f.ttc === null) { for (const l of ls.filter((x) => dans(x, q))) manqueC(l, RAISONS_CA3.factureInconnue); continue; }
      if (!ls.every((l) => dans(l, q)) || ls.reduce((s, l) => s + l.montant, 0) !== f.ttc) { for (const l of ls.filter((x) => dans(x, q))) manqueC(l, RAISONS_CA3.partiel); continue; }
      ht += f.ht; tc += f.tva; pc.push(cle, ...ls.map((l) => l.id));
    }
    const ok = (/** @type {number} */ v, /** @type {string[]} */ p) => /** @type {Case} */ (p.length ? { valeur: v, statut: plafond, raisons: rPlafond, preuves: p, manque: [] }
      : { valeur: v, statut: pire([plafond, 'a-comparer']), raisons: [...rPlafond, RAISONS_CA3.vide], preuves: p, manque: [] });
    const okC = (/** @type {number} */ v) => { const c = ok(v, pc); return { ...c, statut: pire([c.statut, 'a-comparer']), raisons: [...c.raisons, RAISONS_CA3.option] }; };
    const collectee = rc.length ? { ...aProuver(rc, tc, mc), preuves: pc } : okC(tc), base_ht = rc.length ? { ...aProuver(rc, ht, mc), preuves: pc } : okC(ht);
    // déductible : part lue = TVA imprimée des frais reliés ; débits bloquants écrits dans « manque »
    /** @type {string[]} */ const rd = [...communs]; /** @type {Manque[]} */ const md = [];
    const manqueD = (/** @type {any} */ l, /** @type {string} */ r) => { rd.push(`${r} le ${l.date}`); md.push({ id: l.id, date: l.date, montant: l.montant, raison: r }); };
    let td = 0; /** @type {string[]} */ const pd = [];
    /** @type {any[]} */ const hc = [];
    for (const l of ici) {
      if (dedFam.has(l.famille) && horsChamp.has(l.famille)) manqueD(l, TEXTES_HC.double);
      else if (dedFam.has(l.famille) && achatsFam.has(l.famille)) {
        if (l.statut !== 'reliee' || !l.preuve) { const r = raisonLue(l.raison); manqueD(l, r && r !== RAISONS_ACHATS.aucune ? prefixer('débit non relié', r) : RAISONS_CA3.debit); continue; }
        const cles = [...new Set(String(l.preuve).split(' ').filter(Boolean))];
        const fs = cles.map((k) => achats.factures.find((x) => x.cle === k));
        const r = achatRefus(fs, cles);
        if (r) { manqueD(l, r); continue; }
        for (const k of cles) comptees.add(k);
        td += Math.sign(-l.montant) * fs.reduce((t, f) => t + Math.abs(Number(/** @type {any} */ (f).tva)), 0); pd.push(...cles, l.id);
      } else if (dedFam.has(l.famille)) {
        if (l.statut !== 'reliee' || !l.preuve) { manqueD(l, RAISONS_CA3.debit); continue; }
        const f = factures.find((x) => x.cle === String(l.preuve).split(' ')[0]);
        if (!f || f.tva === null || f.tva === undefined) { manqueD(l, RAISONS_CA3.fraisInconnus); continue; }
        td += Math.sign(-l.montant) * Math.abs(f.tva); pd.push(f.cle, l.id);
      } else if (bloqueD.has(fam(l)) && (l.montant < 0 || fam(l) === 'sans-regle')) {
        const h = l.montant < 0 ? horsChamp.get(l.famille) : undefined;
        if (h) {
          manqueD(l, `${TEXTES_HC.prefixe} : ${h.nature} (${h.texte}), ${partieAvenant(l.raison) || `${h.piece || 'pièce'} en attente`}`); // lot FCI-32-9 : partie avenant de la raison du classement (motif ancré), sinon pièce en attente
          hc.push({ id: l.id, date: l.date, famille: l.famille, nature: h.nature, texte: h.texte, libelle: h.libelle, statut: 'non-prouve', preuve: null });
        } else if (notesFrais !== null && l.famille === notesFrais && l.montant < 0) manqueD(l, raisonNoteFrais(l));
        else manqueD(l, RAISONS_CA3.debit);
      }
    }
    rd.push(...texteOd(q.t));
    // relecture 2 du 28/12/2026 (GRAVE 2) : comme la collectée, la déductible est au plus « a-comparer » (CA3 introuvable), quelle que soit la périodicité lue
    const okD = (/** @type {number} */ v) => { const c = ok(v, pd); return c.statut !== 'prouvee' ? c : { ...c, statut: 'a-comparer', raisons: [...c.raisons, RAISONS_CA3.deductibleNonComparee] }; };
    const deductible = rd.length ? { ...aProuver(rd, td, md), preuves: pd } : okD(td);
    // crédit reporté, nette due, crédit à reporter : même calcul sur les parts lues, « a-prouver » si une composante l'est
    const credit_reporte = precedent;
    const comp = [collectee, deductible, credit_reporte];
    const d = /** @type {number} */ (collectee.valeur) - /** @type {number} */ (deductible.valeur) - Number(credit_reporte.valeur || 0);
    const rOd = texteOd(q.t);
    let nette_due, credit_a_reporter;
    if (comp.some((c) => c.statut === 'a-prouver')) {
      nette_due = aProuver([RAISONS_CA3.calculPartiel, ...rOd], d > 0 ? d : 0);
      credit_a_reporter = aProuver([RAISONS_CA3.calculPartiel, ...rOd], d < 0 ? -d : 0);
    } else {
      const s = pire([...comp.map((c) => c.statut), plafondNette]), r = [...new Set([...comp.flatMap((c) => c.raisons), ...rNette])];
      nette_due = { valeur: d > 0 ? d : 0, statut: s, raisons: r, preuves: [], manque: [] };
      credit_a_reporter = { valeur: d < 0 ? -d : 0, statut: s, raisons: r, preuves: [], manque: [] };
    }
    precedent = { ...credit_a_reporter, preuves: [], manque: [] };
    const paiement = payer(q);
    const cases = { base_ht, collectee, deductible, credit_reporte, nette_due, credit_a_reporter, paiement };
    const ap = CASES.filter((c) => /** @type {any} */ (cases)[c].statut === 'a-prouver');
    out.push({ t: q.t, du: q.du, au: q.au, deposee: e.deposee || null, statut: ap.length ? 'a-prouver' : 'a-comparer : CA3 introuvable', a_prouver: ap,
      ecart_paiement: paiement.valeur === null ? null : paiement.valeur - /** @type {number} */ (nette_due.valeur), cases,
      comparaison_ca3: TEXTES_HC.ca3, ...(horsChamp.size ? { hors_champ: hc } : {}) });
  }
  // relecture du 28/12/2026 (MOYEN 3) : cause dite seulement si vraie : au moins une OD hors liquidation lue, ou grand livre non lu
  // relecture 2 du 28/12/2026 (FAIBLE 1) : grand livre non lu = sa propre cause, jamais « OD hors liquidation »
  const glNonLu = odActif && cab.etat !== 'lu';
  const odLiasse = odActif && !glNonLu && [1, 2, 3, 4].some((t) => ((cab.regs || {})[t] || []).length > 0);
  const total = (/** @type {'collectee' | 'deductible'} */ c) => {
    const cs = out.map((q) => q.cases[c]);
    const valeur = cs.reduce((s, x) => s + Number(x.valeur || 0), 0);
    // lot FCI-32-5 : comparaison seulement (jamais reprise, jamais un statut relevé) ; case non lue = sa raison, aucun écart
    const x = e.liasse ? e.liasse[c] : null, info = x && x.info ? { info: x.info } : {};
    const comparaison = !x ? RAISONS_CA3.liasse : !Number.isInteger(x.valeur) ? { source: x.source ?? null, case: x.case, raison: x.raison || RAISONS_CA3.liasse, ...info }
      : { source: x.source ?? null, case: x.case, liasse: x.valeur, ecart: valeur - /** @type {number} */ (x.valeur), ...info,
        causes_possibles: [c === 'collectee' ? RAISONS_CA3.baseCollectee : RAISONS_CA3.baseDeductible, ...(cs.some((y) => (y.manque || []).length) ? [RAISONS_CA3.causeManque] : []), ...(odLiasse ? [RAISONS_CA3.causeOdLiasse] : []), ...(glNonLu ? [RAISONS_CA3.causeGlNonLu] : []), ...(valeur % 100 !== 0 ? [RAISONS_CA3.causeArrondi] : [])] };
    if (cs.some((x) => x.statut === 'a-prouver')) return { ...aProuver([RAISONS_CA3.composante, ...(c === 'deductible' ? [1, 2, 3, 4].flatMap((t) => texteOd(t).map((x) => `T${t} : ${x}`)) : [])], valeur), comparaison };
    return { valeur, statut: pire(cs.map((x) => x.statut)), raisons: [...new Set(cs.flatMap((x) => x.raisons))], preuves: [], comparaison };
  };
  const totaux = { collectee: total('collectee'), deductible: total('deductible') };
  /** @type {Record<string, number>} */ const compteurs = Object.fromEntries(STATUTS_CA3.map((s) => [s, 0]));
  for (const q of out) for (const c of CASES) compteurs[/** @type {any} */ (q.cases)[c].statut]++;
  const cle = (/** @type {any} */ x) => ({ id: x.id, date: x.date, reference: x.reference, montant: x.montant });
  const debits_3310ca3_non_attribues = [...tous, ...tousSuiv].filter((x) => !attribues.has(/** @type {any} */ (x).id) && !precedent0.includes(x) && /** @type {any} */ (x).famille === 5)
    .filter((x) => tous.includes(x) || /** @type {any} */ (x).mois === null).map(cle);
  // contrôle annuel (critère de l'étape 32, 27/12/2026)
  const ouverture = out[0].cases.credit_reporte, final = out[3].cases.credit_a_reporter, paiements = out.map((q) => q.cases.paiement);
  const entrees = [...out.map((q) => q.cases.collectee), ...out.map((q) => q.cases.deductible), ouverture, final, ...paiements];
  const lisible = entrees.every((x) => x.valeur !== null);
  const gauche = lisible ? totaux.collectee.valeur - totaux.deductible.valeur - Number(ouverture.valeur) + Number(final.valeur) : null;
  const droite = lisible ? paiements.reduce((s, x) => s + Number(x.valeur), 0) : null;
  const ecart = lisible ? /** @type {number} */ (gauche) - /** @type {number} */ (droite) : null;
  /** @type {string[]} */ const rCtl = [];
  if (periodicite.statut === 'a-prouver') rCtl.push(/** @type {string} */ (periodicite.raison));
  if (horsFamille.length) rCtl.push(RAISONS_CA3.periodiciteDouteuse);
  const sCtl = !lisible || ecart !== 0 || horsFamille.length ? 'a-prouver' : pire([...entrees.map((x) => x.statut), periodicite.statut]);
  const comparaison_cabinet = comparerCabinet(cab, tvaCfg, an, out, { tous: [...tous, ...tousSuiv], precedent0 });
  const causeCab = comparaison_cabinet.etat === 'lu' ? [`comparaison au grand livre du cabinet (comparaison_cabinet) : ${(comparaison_cabinet.trimestres || []).filter((/** @type {any} */ q) => q.statut === 'a-prouver').length} trimestre(s) à prouver, ${comparaison_cabinet.regularisations} régularisation(s) du cabinet, ${comparaison_cabinet.paiements_non_apparies} paiement(s) non apparié(s)`] : [RAISONS_CA3.causeOd];
  const possibles = [...((e.horsSuivi || []).length ? [RAISONS_CA3.causeHorsSuivi] : []), ...(odActif ? causeCab : []),
    RAISONS_CA3.causeLigne29, RAISONS_CA3.causeNonDeclaree, RAISONS_CA3.causePenalite];
  const controle_annuel = { regle: 'collectée − déductible − crédit reporté d\'ouverture + crédit à reporter final = somme des prélèvements « 3310CA3 » rattachés à l\'exercice',
    gauche, droite, ecart, statut: sCtl, raisons: [...new Set([...rCtl, ...entrees.filter((x) => x.statut === 'a-prouver').flatMap((x) => x.raisons).filter((x) => !new Set([1, 2, 3, 4].flatMap(texteOd)).has(x)),
      ...(odActif && entrees.some((x) => x.statut === 'a-prouver') ? [1, 2, 3, 4].flatMap((t) => texteOd(t).map((x) => `T${t} : ${x}`)) : [])])],
    causes: { lignes: out.flatMap((q) => [...(q.cases.collectee.manque || []), ...(q.cases.deductible.manque || [])]), non_attribues: debits_3310ca3_non_attribues, possibles } };
  return { version: VERSION_CA3, an, periodicite, exigibilite: exig, trimestres: out, debits_3310ca3_non_attribues,
    paiements_exercice_precedent: precedent0.map(cle), hors_famille_impots: horsFamille.map(cle), paiement_suivant_cle: suivant ? suivant.cle : null,
    totaux, controle_annuel, compteurs, comparaison_cabinet };
}

// ——— Lot FCI-32-od-3 (fiche docs/lancements/LOT-FCI-32-od-3.json, avis « pro ») : OD de TVA du grand livre du cabinet ———
// Source : écritures du jeu gl-<entité> (api/_compta_faits_tva.js). Liquidation = SEULE pièce OD dont un segment du n° est le code
// tva.pieceLiquidation ; AN et DK exclus AVANT la recherche ; sommes directes, jamais par différence ; montants « lu-cabinet », jamais
// repris dans une case ni un total (CGI art. 287, 271, 269-2-c ; BOI-TVA-DECLA-20-20 ; PCG art. 944-44).
// Lot FCI-32-5 : grand livre lu sans OD hors liquidation = aucune raison (ce n'était pas une cause) ; « lot suivant » retiré.
export const TEXTES_OD_DEFAUT = { nonLu: 'en attente : grand livre du cabinet non lu', regul: 'OD de TVA du cabinet du {date}, pièce {piece} : correction du cabinet hors liquidation, sans pièce lue par l\'appli qui l\'explique' };
const JOURNAUX_TVA = new Set(['AC', 'AN', 'CA', 'DK', 'OD', 'VE']);
const RAISON_DOUTE = 'en attente : plusieurs grands livres, aucun ne fait foi';
const RAISON_LIQ = 'à prouver : liquidation du cabinet non trouvée ou en double';

/** n° de pièce découpé sur « - », « / », « _ », espace : un segment EXACTEMENT égal au code (casse ignorée) */
export function estLiquidation(/** @type {string | null | undefined} */ piece, /** @type {string} */ code) {
  if (!piece || !code) return false;
  return String(piece).split(/[-/_\s]+/).some((x) => x.toUpperCase() === String(code).toUpperCase());
}
const trimestreDe = (/** @type {string | null} */ date, /** @type {number} */ an) => {
  if (!date || String(date).slice(0, 4) !== String(an)) return null;
  return Math.floor((Number(String(date).slice(5, 7)) - 1) / 3) + 1;
};
const textesDe = (/** @type {any} */ tvaCfg) => ({ ...TEXTES_OD_DEFAUT, ...(tvaCfg.odCabinetTextes || {}) });

/** @param {any} cabinet { etat: 'lu' | 'non-lu' | 'doute', ecritures, egaux, source } @param {any} tvaCfg @param {number} an */
export function preparerCabinet(cabinet, tvaCfg, an) {
  if (!cabinet || cabinet.etat !== 'lu' || !Array.isArray(cabinet.ecritures)) return { etat: cabinet && cabinet.etat === 'doute' ? 'doute' : 'non-lu' };
  const code = String(tvaCfg.pieceLiquidation || '');
  const ecr = cabinet.ecritures.map((/** @type {any} */ x) => ({ ...x, t: trimestreDe(x.date, an) }));
  const tva = ecr.filter((/** @type {any} */ x) => String(x.compte).startsWith('445'));
  const horsAnDk = tva.filter((/** @type {any} */ x) => x.journal !== 'AN' && x.journal !== 'DK');
  const liqPieces = new Set(horsAnDk.filter((/** @type {any} */ x) => x.journal === 'OD' && estLiquidation(x.piece, code)).map((/** @type {any} */ x) => String(x.piece)));
  /** @type {Record<number, any[]>} */ const regs = { 1: [], 2: [], 3: [], 4: [] };
  /** @type {Map<string, any>} */ const parPiece = new Map();
  for (const x of horsAnDk.filter((/** @type {any} */ x) => x.journal === 'OD' && !liqPieces.has(String(x.piece)) && x.t)) {
    const k = `${x.date}|${x.piece}`;
    if (!parPiece.has(k)) { parPiece.set(k, { date: x.date, journal: x.journal, piece: x.piece || null, t: x.t, comptes: [] }); }
    parPiece.get(k).comptes.push(x.compte);
  }
  for (const r of [...parPiece.values()].sort((a, b) => `${a.date}|${a.piece}`.localeCompare(`${b.date}|${b.piece}`))) regs[r.t].push({ date: r.date, journal: r.journal, piece: r.piece, comptes: [...new Set(r.comptes)] });
  return { etat: 'lu', source: cabinet.source || null, code, ecr, tva, horsAnDk, liqPieces, regs, egaux: new Set((cabinet.egaux || []).map(String)) };
}

/** texte de la raison « OD du cabinet » d'un trimestre : a (non lu ou en doute), b (une par OD hors liquidation) ; lu sans OD : aucune (lot FCI-32-5) */
export function textesOdTrimestre(/** @type {any} */ cab, /** @type {any} */ tvaCfg, /** @type {number} */ t) {
  const tx = textesDe(tvaCfg);
  if (cab.etat !== 'lu') return [tvaCfg.odCabinetTextes ? tx.nonLu : String(tvaCfg.odCabinet)];
  const regs = cab.regs[t] || [];
  return regs.map((/** @type {any} */ r) => tx.regul.replace('{date}', String(r.date)).replace('{piece}', String(r.piece)));
}

const somme = (/** @type {any[]} */ ls, /** @type {(x: any) => boolean} */ f, /** @type {'debit' | 'credit'} */ sens) => { const l = ls.filter(f); return l.length ? l.reduce((s, x) => s + Number(x[sens]), 0) : null; };
const pref = (/** @type {any} */ x, /** @type {string[]} */ ps) => ps.some((p) => String(x.compte).startsWith(p));

/**
 * Comparaison trimestre par trimestre à la pièce de liquidation du cabinet, contre la PART LUE de l'appli ; paiements CA rattachés
 * à la liquidation qu'ils paient. Aucun statut de case changé.
 */
export function comparerCabinet(/** @type {any} */ cab, /** @type {any} */ tvaCfg, /** @type {number} */ an, /** @type {any[]} */ out, /** @type {{ tous: any[], precedent0: any[] }} */ p) {
  if (cab.etat !== 'lu') return { etat: 'en-attente', raison: cab.etat === 'doute' ? RAISON_DOUTE : textesDe(tvaCfg).nonLu, source: null };
  const prefixes = (tvaCfg.comptesCabinet || []).map(String);
  const mention = 'contre la part lue de l\'appli';
  const ecartDe = (/** @type {any} */ c, /** @type {number | null} */ cabinet, /** @type {string} */ comparee_a) => ({ comparee_a, appli: c.valeur, statut_appli: c.statut, cabinet,
    ecart: cabinet === null || c.valeur === null ? null : c.valeur - cabinet, raison: cabinet === null ? 'aucune ligne au cabinet' : null, mention, manque: c.manque || [] });
  const trimestres = out.map((q) => {
    const t = q.t, cases = q.cases;
    /** @type {string[]} */ const raisons = [];
    let bloque = false;
    const ici = cab.horsAnDk.filter((/** @type {any} */ x) => x.t === t);
    for (const x of ici) if (!pref(x, prefixes)) raisons.push(`compte de TVA non classé : ${x.compte} (${x.date}, pièce ${x.piece || '—'})`);
    for (const x of ici) if (!JOURNAUX_TVA.has(String(x.journal))) raisons.push(`journal non classé : ${x.journal} (${x.date}, pièce ${x.piece || '—'})`);
    for (const c of [...new Set(ici.map((/** @type {any} */ x) => String(x.compte)))].sort()) if (!cab.egaux.has(c)) { raisons.push(`à prouver : écritures incomplètes (compte ${c})`); bloque = true; }
    const pieces = [...new Set(ici.filter((/** @type {any} */ x) => cab.liqPieces.has(String(x.piece))).map((/** @type {any} */ x) => String(x.piece)))];
    const lignes = cab.ecr.filter((/** @type {any} */ x) => pieces.includes(String(x.piece)) && x.journal === 'OD').map((/** @type {any} */ x) => ({ compte: x.compte, journal: x.journal, date: x.date, debit: x.debit, credit: x.credit, piece: x.piece }));
    /** @type {Record<string, number | null>} */ let m = { collectee_cabinet: null, deductible_cabinet: null, a_decaisser_cabinet: null, credit_reporte_cabinet: null, credit_impute_cabinet: null };
    if (pieces.length !== 1) { raisons.push(RAISON_LIQ); bloque = true; }
    else {
      const ls = lignes;
      const d = (/** @type {any} */ x) => x.debit > 0 && !x.credit, c = (/** @type {any} */ x) => x.credit > 0 && !x.debit;
      const classee = (/** @type {any} */ x) => (pref(x, ['4457']) && d(x)) || (pref(x, ['44566', '44562']) && c(x)) || (pref(x, ['4455']) && c(x)) || (pref(x, ['44567']) && (d(x) || c(x)));
      if (ls.some((/** @type {any} */ x) => !classee(x))) { raisons.push('ligne de liquidation non classée'); bloque = true; }
      m = { collectee_cabinet: somme(ls, (x) => pref(x, ['4457']) && d(x), 'debit'), deductible_cabinet: somme(ls, (x) => pref(x, ['44566', '44562']) && c(x), 'credit'),
        a_decaisser_cabinet: somme(ls, (x) => pref(x, ['4455']) && c(x), 'credit'), credit_reporte_cabinet: somme(ls, (x) => pref(x, ['44567']) && d(x), 'debit'),
        credit_impute_cabinet: somme(ls, (x) => pref(x, ['44567']) && c(x), 'credit') };
    }
    const ve = ici.filter((/** @type {any} */ x) => x.journal === 'VE'), ac = ici.filter((/** @type {any} */ x) => x.journal === 'AC');
    return { t, piece: pieces.length === 1 ? pieces[0] : null, nature: 'lu-cabinet', statut: bloque ? 'a-prouver' : 'compare', raisons: [...new Set(raisons)], ...m,
      ecarts: { collectee: ecartDe(cases.collectee, m.collectee_cabinet, 'collectee'), deductible: ecartDe(cases.deductible, m.deductible_cabinet, 'deductible'),
        a_decaisser: ecartDe(cases.nette_due, m.a_decaisser_cabinet, 'nette_due'), credit_reporte: ecartDe(cases.credit_a_reporter, m.credit_reporte_cabinet, 'credit_a_reporter'),
        credit_impute: ecartDe(cases.credit_reporte, m.credit_impute_cabinet, 'credit_reporte') },
      regularisations: cab.regs[t] || [], lignes,
      tva_facturee_ve: { valeur: ve.length ? ve.reduce((s, /** @type {any} */ x) => s + x.credit - x.debit, 0) : null, libelle: 'TVA facturée (VE), à la date de facture, non comparable à la liquidation' },
      tva_sur_factures_ac: { valeur: ac.length ? ac.reduce((s, /** @type {any} */ x) => s + x.debit - x.credit, 0) : null, libelle: 'TVA sur factures (AC), à la date de facture, non comparable à la liquidation' } };
  });
  const aPart = (/** @type {string} */ j) => [...new Map(cab.tva.filter((/** @type {any} */ x) => x.journal === j).map((/** @type {any} */ x) => [`${x.date}|${x.piece}`, { date: x.date, journal: j, piece: x.piece || null }])).values()]
    .sort((a, b) => `${a.date}|${a.piece}`.localeCompare(`${b.date}|${b.piece}`));
  // paiements : seul un débit d'un compte à décaisser (4455) au journal CA ; appariement un pour un
  const ca = cab.horsAnDk.filter((/** @type {any} */ x) => x.journal === 'CA').sort((/** @type {any} */ a, /** @type {any} */ b) => `${a.date}|${a.piece}`.localeCompare(`${b.date}|${b.piece}`));
  const rejets = ca.filter((/** @type {any} */ x) => !(pref(x, ['4455']) && x.debit > 0 && !x.credit)).map((/** @type {any} */ x) => ({ date: x.date, piece: x.piece || null, compte: x.compte, raison: 'remboursement ou rejet : écriture de banque sur un compte de TVA hors paiement, jamais comptée comme paiement' }));
  const anLiq = [...new Set(cab.tva.filter((/** @type {any} */ x) => x.journal === 'AN' && estLiquidation(x.piece, cab.code)).map((/** @type {any} */ x) => String(x.piece)))];
  /** @type {Set<string>} */ const liqPayees = new Set(); /** @type {Set<string>} */ const prelUtilises = new Set();
  const paiements = ca.filter((/** @type {any} */ x) => pref(x, ['4455']) && x.debit > 0 && !x.credit).map((/** @type {any} */ x) => {
    const t = x.t, o = { date: x.date, piece_paiement: x.piece || null, montant: x.debit, nature: 'lu-cabinet' }, trims = /** @type {any[]} */ (trimestres);
    /** @type {string | null} */ let liquidation = null, paye = null, adecNature = 'lu-cabinet'; /** @type {number | null} */ let adec = null;
    if (t === 1) {
      if (anLiq.length === 1) { liquidation = anLiq[0]; paye = 'exercice precedent'; adecNature = 'lu-cabinet, repris aux à-nouveaux'; adec = somme(cab.tva.filter((/** @type {any} */ y) => y.journal === 'AN' && String(y.piece) === liquidation), (y) => pref(y, ['4455']) && y.credit > 0, 'credit'); }
    } else if (t) { const q = trims[t - 2]; if (q.piece) { liquidation = q.piece; paye = `T${t - 1}`; adec = q.a_decaisser_cabinet; } }
    const base = { ...o, liquidation, paye, a_decaisser: adec, a_decaisser_nature: adecNature };
    if (!liquidation || adec === null || adec !== x.debit || liqPayees.has(liquidation)) return { ...base, preleve: null, statut: 'non apparie', raison: 'paiement non apparié : montant différent du « à décaisser » de la liquidation payée, liquidation absente ou déjà payée' };
    const vivier = t === 1 ? p.precedent0 : p.tous.filter((y) => y.famille === 5 && y.complet);
    const prel = vivier.find((y) => y.date === x.date && -y.montant === x.debit && !prelUtilises.has(y.id));
    if (!prel) return { ...base, preleve: null, statut: 'non apparie', raison: 'paiement non apparié : aucun prélèvement « 3310CA3 » de l\'appli de même date et même montant' };
    liqPayees.add(liquidation); prelUtilises.add(prel.id);
    return { ...base, preleve: prel.id, statut: 'apparie', raison: null };
  });
  return { etat: 'lu', source: cab.source, regle: 'liquidation = seule pièce OD dont un segment du n° est tva.pieceLiquidation, AN et DK exclus avant ; sommes directes ; écart contre la part lue de l\'appli ; montants lu-cabinet jamais repris',
    trimestres, ouverture: aPart('AN'), inventaire: aPart('DK'), regularisations: trimestres.reduce((s, q) => s + q.regularisations.length, 0),
    paiements, paiements_apparies: paiements.filter((x) => x.statut === 'apparie').length, paiements_non_apparies: paiements.filter((x) => x.statut !== 'apparie').length, rejets };
}
