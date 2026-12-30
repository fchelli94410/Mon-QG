// Lot FCI-31a (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-action-31.md relu « pro », feuille de route action 31) :
// statut de CHAQUE ligne de banque de l'exercice d'une entité autre que LMNP (FCI…), rangé en JEU « classement-<entité> »
// (api/_faits.js). Population = lignes du journal de banque (compta_lignes) des relevés du jeu « releves-<entité> », datées de
// l'exercice (lot Chelsy-36 : entité CHELSY et famille 16 « notaire » ajoutées en config). Une ligne = une entrée, un seul statut dans une liste fermée :
//   « reliee »     : preuve au centime dans la base (virement entre deux comptes de l'entité, les deux jambes lues) ;
//   « annulee »    : virement rejeté et son annulation (même compte, montants opposés, ≤ VIREMENT_J jours, même objet imprimé entier nommant un destinataire) ;
//   « a-prouver »  : tout le reste, avec sa raison (table RAISONS, fermée, par famille de preuve du plan).
// Règles : config/classement-entites.json (LA fonction classer de compta/preuves/classement.js, première règle qui gagne).
// Appariements : LA fonction apparierVirements, appelée une fois par famille, dans l'ordre 9 → 8 → 6/10/11 (une ligne prise par
// une famille n'est plus candidate). Les familles 6/10/11 restent « nature non prouvée » même avec une jambe en face dans un
// autre compte suivi (nécessaire, pas suffisant) : la jambe est seulement notée. Fonctions pures, aucune lecture réseau.
import { createRequire } from 'node:module';
import { cleJeu, cleFin } from '../../api/_faits.js';
import { classer, apparierVirements, sansPied, VIREMENT_J } from '../preuves/classement.js';
import { empreinteConfig } from './classement.js';
import { jugerFrais, moisDuVirement, mentionsFamille11 } from './frais-entite.js';
import { jugerVentes } from './ventes-entite.js';
import { jugerAchats } from './achats-entite.js';
import { MOTIF_CONTRAT_LIBELLE } from './releve-assureur.js';

const req = createRequire(import.meta.url);
/** @type {{ entites: Record<string, any> }} */
const REGLES = req('../../config/classement-entites.json');

export const VERSION_BANQUE_ENTITE = 'banque-entite-19'; // banque-entite-19 : lot FCI-32-frais-1 : famille 7, plusieurs mois et mois MMAA lus, raison de lecture (contrôles rangés recopiés) et raison chiffrée (totaux lus), forme lue sur le motif d'en face écrite dans la raison (FORME_MOTIF) ; famille 11, mention « lien à confirmer » d'une note contrôlée sans virement du même montant ; banque-entite-18 : fusion de FCI-34-471-causes-1 (banque-entite-17) et de la tête du fil Chelsy (FCI-32-9, banque-entite-16) : les deux comportements gardés (famille 6 : raison de l'avenant rangé puis segment des autres comptes suivis jugés ; jeu : autres_releves et pieces_avenant) ; banque-entite-17 : lot FCI-34-471-causes-1 : absence de ligne en face des familles 6/10/11 jugée sur les relevés de l'exercice des autres comptes suivis (complets ou « relevés de <id> incomplets »), clés des relevés lus dans le jeu (autres_releves), texte générique d'une famille exporté (raisonGenerique) ; 15 et 16 pris par FCI-32-8 et FCI-32-9 ; banque-entite-16 : lot FCI-32-9 : famille 6, avenant signé rangé en base (fiche de pièce de l'empreinte de config) = raison vraie, sans lien ; banque-entite-15 : lot FCI-32-8 : achat, facture du montant ôtée du pool par citeesAilleurs = raison « vue en base, lien à confirmer » ; banque-entite-14 : lot FCI-32-6 (reprise de FCI-32-5) : noms à voir des achats jugés tiers par tiers (tiers hors fournisseurs en config), étape C du lien encaissement-facture ; banque-entite-13 : lot FCI-34-471-2 : famille 4, attestation (forme lue) appariée échéance par échéance, document porté par la preuve d'une ligne à prouver d'un contrat lu ; lot FCI-32-achats-2 : familles de l'entrée « achats » (débits ↔ factures d'achat lues) ; lot frais-motif-1 : motif d'un virement au gérant lu sur la ligne d'en face ; lot FCI-B3-78a5a : famille 4, n° d'adhésion en chiffres seuls après « CONTRAT » ; lot C2-2c7 : famille 6 (loyer mensuel imprimé d'une convention contrôlée) ; lot FCI-31c-2b-1 : famille 7 ; lot FCI-31d-2 : famille 12 (encaissements ↔ factures émises) ; lot FCI-31e-1 : famille 4 (contrats d'assurance, total annuel) ; lot FCI-31e-2 : raisons finales (pièce à fournir, recherche en config)
// banque-entite-4 : // lot FCI-31b-2 : familles 13 (total annuel imprimé) et 14 (historique des titres) ; lot FCI-31c-1 : famille 1 (tableau d'amortissement)
export const STATUTS = ['reliee', 'annulee', 'a-prouver'];
export const COLONNES = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];

/** raison « à prouver » de chaque famille de preuve (plan action 31) ; une famille hors table = erreur de config (test) */
export const RAISONS = {
  1: 'échéance de prêt : aucun document de prêt configuré (recherche faite : config prets[].source) ; pièce à fournir : tableau d\'amortissement ou attestation de l\'exercice',
  2: 'frais bancaires : relevé de factures non relié',
  3: 'Urssaf : cotisation non reliée (pièce à fournir : appel, échéancier ou attestation de cotisations de l\'exercice)',
  4: 'prévoyance ou retraite : aucun n° de contrat d\'un document lu sur la ligne (pièce à fournir : appel ou attestation de versements de l\'assureur)',
  5: 'impôt : paiement non relié (pièce à fournir : avis CFE ou IS, ou déclaration déposée CA3, 2571, 2572)',
  6: 'nature non prouvée : loyer du bureau (pièce à fournir : convention et quittance de l\'exercice)',
  7: 'note de frais : document du mois non relié (pièce à fournir : note ou relevé de km du mois)',
  8: 'virement entre comptes de l\'entité sans jambe en face au centime',
  9: 'annulation sans virement rejeté en face au centime',
  10: 'nature non prouvée : avance entre sociétés (pièce à fournir : convention ou reconnaissance de dette, et relevé de l\'autre société)',
  11: 'nature non prouvée : virement au gérant (pièce à fournir : décision de rémunération ou relevé du compte courant d\'associé)',
  12: 'vente : encaissement non relié (pièce à fournir : facture émise lue et contrôlée)',
  13: 'intérêts : versement non relié (pièce à fournir : relevé annuel ou avis de crédit)',
  14: 'titres : historique des opérations du compte-titres non relié (aucune entrée de documents sur ce compte)',
  15: 'fournisseur ou chèque : paiement non relié (pièce à fournir : facture du fournisseur, ou talon et pièce du chèque)',
  16: 'notaire ou dépôt au Trésor : acte, décompte ou reçu non relié' // lot Chelsy-36 : aller-retour d'un achat annulé
};
/** lot FCI-32-achats-2 : réglages de l'entrée de documents « achats » (lecteur facture-recue) d'une entité, ou null @param {any} cfg */
export const entreeAchats = (cfg) => ((cfg && cfg.documents) || []).find((/** @type {any} */ d) => d.lecteur === 'facture-recue' && Array.isArray(d.familles) && d.familles.length) || null;
/** lot FCI-31e-2 : familles dont la pièce se cherche hors de la banque : la recherche faite (config entites.<E>.recherches.<an>.<famille>) est écrite ; absente = « non notée » */
export const AVEC_RECHERCHE = [3, 4, 5, 15];
/**
 * Raison « à prouver » d'une famille, avec la recherche faite pour l'exercice (texte de config, jamais en code).
 * @param {number} f @param {any} cfg @param {number} an
 */
export function raisonFamille(f, cfg, an) {
  const r = /** @type {Record<number, string>} */ (RAISONS)[f];
  if (!AVEC_RECHERCHE.includes(f)) return r;
  const t = cfg && cfg.recherches && cfg.recherches[String(an)] && cfg.recherches[String(an)][String(f)];
  return `${r} ; recherche : ${typeof t === 'string' && t ? t : 'non notée pour l\'exercice'}`;
}
/** lot FCI-32-9 : partie de la raison d'un loyer (famille 6) dont l'avenant signé est rangé en base (scan, jamais relu par le code) */
export const AVENANT_RANGE = 'avenant signé rangé en base (scan manuscrit, montant non lisible par programme)';
const SHA64 = /^[0-9a-f]{64}$/, DATE_ISO = /^\d{4}-\d\d-\d\d$/;
/**
 * Lot FCI-32-9 : entrées de documents d'une entité qui portent l'empreinte d'un avenant signé rangé (avenant_scan, 64 hexadécimaux
 * minuscules, une seule valeur) ; date d'effet vue à l'image (avenant_effet_vu, AAAA-MM-JJ, sinon null). Valeur non conforme = entrée
 * ignorée ; deux entrées sur le même compte = ignorées toutes les deux (jamais un choix).
 * @param {any} cfg @returns {{ id: string, compte: string, scan: string, effetVu: string | null }[]}
 */
export function entreesAvenant(cfg) {
  const es = ((cfg && cfg.documents) || []).filter((/** @type {any} */ d) => d && typeof d.avenant_scan === 'string' && SHA64.test(d.avenant_scan) && typeof d.compte === 'string' && d.compte)
    .map((/** @type {any} */ d) => ({ id: d.id, compte: d.compte, scan: d.avenant_scan, effetVu: typeof d.avenant_effet_vu === 'string' && DATE_ISO.test(d.avenant_effet_vu) ? d.avenant_effet_vu : null }));
  return es.filter((e) => es.filter((x) => x.compte === e.compte).length === 1);
}
/**
 * Lot FCI-32-9 : partie avenant de la raison (sans « loyer du bureau : »), ou null si le scan n'est pas rangé. Partie attestation
 * seulement avec une attestation contrôlée de l'exercice (lecture de annuelsControles) dont l'effet et l'année sont lus, et une date
 * d'effet vue en config : « avec une autre date d'effet » si elles diffèrent. Jamais un lien, une preuve ni un montant.
 * @param {{ range: boolean, effetVu: string | null, attestation: any }} e
 */
export function texteAvenant({ range, effetVu, attestation }) {
  if (!range) return null;
  const a = attestation, ok = !!(a && typeof a.effet === 'string' && DATE_ISO.test(a.effet) && /^\d{4}$/.test(String(a.periode || '')) && effetVu);
  return `${AVENANT_RANGE}${ok ? `, attestation ${a.periode} en base${a.effet !== effetVu ? ' avec une autre date d\'effet' : ''}` : ''} : lien à confirmer`;
}
const MOTIF_AVENANT = new RegExp(`^loyer du bureau : (${AVENANT_RANGE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:, attestation \\d{4} en base(?: avec une autre date d'effet)?)? : lien à confirmer)(?= ;|$)`);
/** Lot FCI-32-9 : partie avenant reconnue au début d'une raison du classement (les trois formes, suite de la l. « montant opposé » admise), sinon null */
export const partieAvenant = (/** @type {any} */ raison) => { const m = MOTIF_AVENANT.exec(String(raison ?? '')); return m ? m[1] : null; };
const SANS_REGLE = 'aucune règle écrite ne couvre ce libellé (rien par défaut)';
/** lot FCI-34-471-causes-1 : segment des familles 6/10/11 sans ligne en face quand l'état des relevés des autres comptes n'est pas fourni */
export const SEGMENT_AUTRES_NON_JUGES = 'aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)';
/** lot FCI-34-471-causes-1 : même segment quand les relevés de l'exercice de TOUS les autres comptes suivis sont jugés complets */
export const SEGMENT_AUTRES_COMPLETS = 'aucune ligne de montant opposé dans les autres comptes suivis (relevés de l\'exercice complets)';
/**
 * Lot FCI-34-471-causes-1 (C1) : segment d'une ligne des familles 6/10/11 sans ligne en face, d'après l'état des relevés des autres comptes
 * ({ <compte>: { complet: true | autre } }, api/_compta_faits_releves.js › jugerAutresReleves). Non fourni ou illisible : « non jugés ici ».
 * @param {any} etat @returns {string}
 */
export function segmentAutres(etat) {
  if (!etat || typeof etat !== 'object' || Array.isArray(etat)) return SEGMENT_AUTRES_NON_JUGES;
  const ko = Object.keys(etat).filter((k) => !(etat[k] && etat[k].complet === true)).sort();
  return ko.length ? `aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ${ko.join(', ')} incomplets)` : SEGMENT_AUTRES_COMPLETS;
}
/**
 * Lot FCI-34-471-causes-1 : texte GÉNÉRIQUE d'une famille = raison écrite par le classement pour une ligne de cette famille sans autre
 * cause (familles 6/10/11 : aucune ligne en face, relevés des autres comptes complets). Seul calcul, relu par le journal
 * (journal-entite.js › raisonFamilleAdmise). @param {number} f @param {any} cfg @param {number} an
 */
export const raisonGenerique = (f, cfg, an) => ([6, 10, 11].includes(f) ? `${raisonFamille(f, cfg, an)} ; ${SEGMENT_AUTRES_COMPLETS}` : raisonFamille(f, cfg, an));
/** lot FCI-31b-2 (Note 31b-2 du plan action 31) : raison écrite d'une ligne reliée par le total annuel d'un relevé annuel */
export const PAR_TOTAL = 'reliée par total annuel imprimé (versement non imprimé)';
/** lot C2-2c7 : raison écrite d'une ligne de la famille 6 reliée par le loyer mensuel imprimé d'une convention contrôlée */
export const PAR_CONVENTION = 'reliée par le loyer mensuel imprimé de la convention (une ligne par mois, prêteur imprimé sur la ligne)';
/** lot FCI-31e-1 : raison écrite d'une ligne de la famille 4 reliée par le total annuel imprimé du contrat (versements listés par l'assureur) */
export const PAR_TOTAL_CONTRAT = 'reliée par total annuel imprimé du contrat (versements listés par l\'assureur)';
/** lot FCI-34-471-2 : raison écrite d'une ligne de la famille 4 reliée à l'échéance du mois d'une attestation (forme « attestation ») */
export const PAR_ECHEANCE = 'reliée à l\'échéance du mois imprimée sur l\'attestation du contrat (mois lu dans le libellé, montant au centime)';
/** lot FCI-34-471-2 : raisons (liste fermée) d'une ligne d'un contrat dont l'attestation est appariée échéance par échéance */
export const RAISONS_ECHEANCE = Object.freeze({
  ambigu: 'prévoyance ou retraite : mois de l\'échéance ambigu dans le libellé (pièce à fournir : avis d\'échéance du prélèvement)',
  sansMois: 'prévoyance ou retraite : mois de l\'échéance non imprimé dans le libellé (pièce à fournir : avis d\'échéance du prélèvement)',
  aucune: 'prévoyance ou retraite : aucune échéance du mois sur le document (pièce à fournir : avis d\'échéance du mois, avis de résiliation ou relevé de compte de l\'assureur)',
  montant: 'prévoyance ou retraite : montant différent de l\'échéance du mois (pièce à fournir : avis d\'échéance du prélèvement ou relevé de compte de l\'assureur)',
  deux: 'prévoyance ou retraite : plus de lignes que d\'échéances du même mois et du même montant (aucune reliée ; pièce à fournir : relevé de compte de l\'assureur)',
  remboursement: 'prévoyance ou retraite : remboursement non imprimé sur l\'attestation (pièce à fournir : lettre ou décompte de remboursement de l\'assureur)'
});
/** lot frais-motif-1 : fin de la raison d'une ligne dont la règle vient du motif imprimé sur la ligne d'en face */
export const MOTIF_EN_FACE = ' ; motif lu sur la ligne d\'en face';
/** lot FCI-32-frais-1 : forme lue sur le motif d'en face (moisDuVirement), écrite après MOTIF_EN_FACE ; lue par la TVA (ca3-entite.js raisonNoteFrais) */
export const FORME_MOTIF = ' ; forme lue sur le motif : ';
export const FORMES_MOTIF = Object.freeze({ 'releve-km': 'relevé de km', note: 'note' });
/** mots génériques : un objet fait seulement de ces mots ne nomme aucun destinataire */
const VIDES = new Set(['annul', 'virement', 'vir', 'inst', 'vers', 'web', 'rejet', 'prlv', 'sepa', 'avis', 'fact', 'sas', 'sarl', 'eurl', 'sasu', 'sci', 'ste', 'societe', 'des', 'les', 'pour']);

/** objet imprimé d'un virement sans date de valeur, « Annul. » ni « Virement » : « Annul. Vir Inst vers X » = « Virement Vir Inst vers X » */
const objet = (/** @type {string} */ l) => sansPied(String(l)).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\d\d\.\d\d\s+/, '').replace(/^annul\.?\s*/, '').replace(/^virement\s+/, '')
  .split('|').map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => /[a-z0-9]/.test(x)).join(' | ');
/** l'objet désigne un destinataire : au moins un mot hors mots génériques (VIDES) ; le nom de l'entité compte (virement vers elle-même) */
/** écart en jours calendaires de deux dates AAAA-MM-JJ */
const ecart = (/** @type {string} */ x, /** @type {string} */ y) => Math.abs(Date.parse(`${x}T12:00:00Z`) - Date.parse(`${y}T12:00:00Z`)) / 864e5;
const objetNomme = (/** @type {string} */ o) => o.split(/[^a-z0-9]+/).some((m) => m.length >= 3 && !VIDES.has(m) && !/^\d+$/.test(m));

/** règles de l'entité (null si l'entité n'a pas de règles) @param {string} entite */
export const reglesDe = (entite) => REGLES.entites[entite] || null;
/** nom du jeu d'une entité (MOT de api/_faits.js) @param {string} entite */
export const nomJeuClassement = (entite) => `classement-${String(entite).toLowerCase()}`;

const simple = (/** @type {string} */ t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const nomSociete = (/** @type {string} */ t) => simple(t).replace(/\./g, '');

/**
 * Lot frais-motif-1 : contrôle du réglage « motif_en_face » d'une règle { comptes, emetteur, motif, regle } : comptes qui reçoivent,
 * raison sociale imprimée après « DE: », motif permis (texte sans accents, minuscules), règle à appliquer à la place.
 * @param {{ regles: any[] }} cfg @returns {string[]} défauts (vide = réglage juste)
 */
export function controlerMotifsEnFace(cfg) {
  const d = [];
  for (const r of cfg.regles || []) {
    const o = r.motif_en_face;
    if (!o) continue;
    if (!Array.isArray(o.comptes) || !o.comptes.length) d.push(`${r.id} : motif_en_face sans comptes`);
    if (typeof o.emetteur !== 'string' || !nomSociete(o.emetteur)) d.push(`${r.id} : motif_en_face sans émetteur`);
    let motif = typeof o.motif === 'string' && o.motif !== '';
    try { new RegExp(o.motif); } catch { motif = false; }
    if (!motif) d.push(`${r.id} : motif_en_face, motif absent ou illisible`);
    if (o.regle === r.id || !cfg.regles.some((x) => x.id === o.regle)) d.push(`${r.id} : motif_en_face, règle visée inconnue`);
  }
  return d;
}

/**
 * Motif imprimé sur la ligne d'en face (« … | DE: <émetteur> | … | MOTIF: … | REF: … ») : champs lus par leur nom ; MOTIF, sinon REF ;
 * null si l'émetteur n'est pas celui du réglage, si le motif n'est pas permis, s'il est imprimé sur deux lignes ou s'il est le dernier
 * champ d'une ligne coupée.
 * @param {string} libelle @param {{ emetteur: string, motif: string }} o
 */
function motifImprime(libelle, o) {
  const entier = sansPied(libelle), parts = entier.split('|').map((x) => x.trim()), suite = parts.findIndex((x) => /^suite\b/i.test(x));
  const lus = suite < 0 ? parts : parts.slice(0, suite), coupee = suite >= 0 || entier !== String(libelle);
  // un champ suivi d'un morceau sans nom est coupé sur deux lignes imprimées : son texte n'est pas entier
  const champ = (/** @type {string} */ nom) => {
    const k = lus.findIndex((x) => new RegExp(`^${nom} ?:`, 'i').test(x)), apres = k < 0 ? undefined : lus[k + 1];
    return { k, texte: k < 0 ? '' : simple(lus[k].slice(lus[k].indexOf(':') + 1)), entier: apres === undefined || /^[^:]{1,20}:/.test(apres) };
  };
  if (!champ('DE').entier || !champ('MOTIF').entier) return null;
  if (nomSociete(champ('DE').texte) !== nomSociete(o.emetteur)) return null;
  const c = champ('MOTIF').texte ? champ('MOTIF') : champ('REF');
  if (!c.texte || !c.entier || (coupee && c.k === lus.length - 1)) return null;
  return new RegExp(o.motif).test(c.texte) ? c.texte : null;
}

/**
 * Statut de chaque ligne de l'exercice.
 * @param {{ an: number, lignes: { id: string, compte: string, date: string, montant: number, libelle: string }[],
 *   autres?: { id: string, compte: string, date: string, montant: number, libelle: string }[], cfg: { regles: any[] },
 *   factures?: { cle: string, doc: string, reference: string, montant: number, date: string | null, avoir: boolean }[],
 *   couverture?: { du: string, au: string }[], annuels?: any[], frais?: any[], ventes?: any[], achats?: any, ventesC?: any, autresEtat?: any, avenants?: { id: string, compte: string, scan?: string, effetVu?: string | null, range: boolean }[] }} e
 *   avenants : lot FCI-32-9, entrées de entreesAvenant(cfg) avec range = fiche de pièce de l'empreinte présente en base (noms non vides), lue par api/_compta_faits_releves.js avenantsRanges
 *   ventesC : étape C du lien encaissement-facture (lot FCI-32-5, compta/faits/ventes-entite.js jugerVentes etapeC) ; absent = pas d'étape C
 *   achats : factures d'achat du jeu documents-<e>-achats (lot FCI-32-achats-2, api/_compta_faits_documents.js achatsControles)
 *   ventes : factures émises du jeu documents-<e>-ventes (lot FCI-31d-2, api/_compta_faits_documents.js ventesControlees)
 *   frais : documents du dossier FRAIS (lot FCI-31c-2b-1, api/_compta_faits_documents.js fraisControles)
 *   annuels : entrées annuelles et lecture de leur document contrôlé de l'exercice (lot FCI-31b-2, api/_compta_faits_documents.js annuelsControles)
 *   lignes : journal de banque des comptes de l'entité (dates hors exercice permises : jambes d'un virement à cheval) ;
 *   autres : lignes de l'exercice des AUTRES comptes suivis (jambes en face des familles 6/10/11, jamais une preuve) ;
 *   autresEtat : état des relevés de l'exercice de ces comptes (lot FCI-34-471-causes-1, segmentAutres) ; absent = « non jugés ici » ;
 *   factures : factures et avoirs des relevés de factures CONTRÔLÉS (jeu documents-<entité>, lot FCI-31b-1) { cle, doc, reference, montant, date, avoir } ;
 *   couverture : périodes { du, au } de ces documents contrôlés
 */
export function jugerBanqueEntite({ an, lignes, autres = [], cfg, factures = [], couverture = [], annuels = [], frais = [], ventes = [], achats = null, ventesC = null, autresEtat = /** @type {any} */ (undefined), avenants = [] }) {
  const defauts = controlerMotifsEnFace(cfg);
  if (defauts.length) throw new Error(`réglage de classement : ${defauts.join(' ; ')}`);
  const it = lignes.map((l) => {
    const k = classer(l, cfg);
    const r = k.regle ? cfg.regles.find((x) => x.id === k.regle) : null;
    return { id: l.id, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, annee: String(l.date).startsWith(`${an}`), regle: k.regle, type: k.categorie ? k.categorie.type : null, famille: r ? r.famille : null };
  });
  const pris = new Set(), statut = new Map(), enFace = new Map();
  // famille 9 : annulation (crédit) ↔ virement rejeté (débit), même compte, montant opposé au centime, débit daté AU PLUS TARD le jour
  // de l'annulation et au plus VIREMENT_J jours avant, MÊME objet imprimé (libellé entier sans « Annul. »/« Virement », références
  // comprises) qui nomme un destinataire ; aucun pied de page dans les deux libellés (suite coupée) ; le débit n'est pas lui-même
  // une annulation. Jamais « le plus proche » (relecture 4) : voir les groupes ci-dessous ; rejet refait = « annulation ambiguë ».
  const pied = (/** @type {string} */ l) => sansPied(String(l)) !== String(l);
  const cand = (/** @type {any} */ a, /** @type {any} */ d) => a.famille === 9 && a.montant > 0 && d.montant === -a.montant && d.compte === a.compte && !/^(\d\d\.\d\d\s+)?annul/i.test(d.libelle)
    && d.date <= a.date && ecart(d.date, a.date) <= VIREMENT_J && !pied(a.libelle) && !pied(d.libelle) && objet(a.libelle) === objet(d.libelle) && objetNomme(objet(a.libelle));
  // groupes reliés par au moins un lien candidat : un groupe avec autant d'annulations que de débits, tous appariés, est entièrement
  // annulé (deux virements identiques rejetés le même jour : chaque ligne est annulée, quelle que soit la paire) ; sinon ambigu
  const chef = it.map((_, i) => i), racine = (/** @type {number} */ i) => { while (chef[i] !== i) i = chef[i] = chef[chef[i]]; return i; };
  const dans = new Set();
  it.forEach((a, i) => { if (a.famille === 9) it.forEach((d, k) => { if (cand(a, d)) { chef[racine(k)] = racine(i); dans.add(i); dans.add(k); } }); });
  /** @type {Map<number, number[]>} */ const groupes = new Map();
  for (const i of dans) groupes.set(racine(i), [...(groupes.get(racine(i)) || []), i]);
  const equilibres = new Set([...groupes.values()].filter((g) => 2 * g.filter((i) => it[i].montant > 0).length === g.length).flat());
  const local = new Set();
  const p9brut = apparierVirements(it, { predicat: (x, y) => cand(x, y) || cand(y, x), depart: 'tous', ordre: 'paires', pris: local });
  const ambigu = new Set();
  /** @type {[number, number][]} */ const p9 = [];
  for (const g of groupes.values()) {
    const paires = p9brut.filter(([i]) => g.includes(i));
    if (g.every((i) => equilibres.has(i)) && 2 * paires.length === g.length) { p9.push(...paires); for (const i of g) pris.add(i); } else for (const i of g) ambigu.add(i);
  }
  for (const [i, k] of p9) { statut.set(i, 'annulee'); statut.set(k, 'annulee'); }
  for (const i of ambigu) pris.add(i); // MOYEN 31a-1 (lot FCI-31b-2) : une ligne d'un groupe d'annulation ambigu n'est plus candidate ailleurs
  // MOYEN 31a-2 : annulation sans débit candidat à VIREMENT_J jours ou moins du début des relevés lus de son compte = le virement
  // rejeté peut être avant ce début : ambiguë (jamais « sans virement en face »)
  /** @type {Map<string, string>} */ const debut = new Map();
  for (const x of it) if (!debut.has(x.compte) || x.date < /** @type {string} */ (debut.get(x.compte))) debut.set(x.compte, x.date);
  const avantDebut = new Set();
  it.forEach((a, i) => { if (a.famille === 9 && a.montant > 0 && !dans.has(i) && ecart(a.date, /** @type {string} */ (debut.get(a.compte))) <= VIREMENT_J) { avantDebut.add(i); pris.add(i); } });
  // famille 8 : deux jambes de type interne sur deux comptes de l'entité
  const p8 = apparierVirements(it, { predicat: (x, y) => x.famille === 8 && y.famille === 8 && x.compte !== y.compte, depart: 'debits', ordre: 'paires', pris });
  for (const [i, k] of p8) { statut.set(i, 'reliee'); statut.set(k, 'reliee'); }
  // lot frais-motif-1 : le compte de la société n'imprime pas le motif du virement ; il est lu sur la ligne d'en face (même jour, montant
  // opposé, compte du réglage), unique des deux côtés hors lignes annulées ; la règle visée remplace alors la règle de la ligne, qui
  // reste candidate de sa nouvelle famille, et la ligne d'en face ne sert plus à aucune autre
  /** @type {Map<number, string>} */ const motifs = new Map();
  for (const [i, x] of it.entries()) {
    const o = x.regle ? cfg.regles.find((r) => r.id === x.regle).motif_en_face : null;
    if (!o || !x.annee || x.montant >= 0 || pris.has(i)) continue;
    if (it.filter((y, k) => y.date === x.date && y.montant === x.montant && statut.get(k) !== 'annulee').length !== 1) continue;
    const f = autres.flatMap((y, k) => (o.comptes.includes(y.compte) && y.date === x.date && y.montant === -x.montant ? [k] : []));
    const m = f.length === 1 ? motifImprime(autres[f[0]].libelle, o) : null;
    if (m === null) continue;
    const v = cfg.regles.find((r) => r.id === o.regle);
    Object.assign(x, { regle: v.id, type: v.categorie.type, famille: v.famille });
    motifs.set(i, m); enFace.set(i, autres[f[0]].compte); pris.add(it.length + f[0]);
  }
  // familles 6/10/11 : jambe en face dans un autre compte suivi (notée, jamais une preuve de la nature)
  const n = it.length;
  const tous = [...it, ...autres.map((a) => ({ id: a.id, compte: a.compte, date: a.date, montant: a.montant, libelle: a.libelle, annee: false, famille: null, autre: true }))];
  const p6 = apparierVirements(tous, { predicat: (x, y) => [6, 10, 11].includes(x.famille) && !x.autre && !!y.autre, depart: 'tous', ordre: 'paires', pris });
  /** @type {Map<number, string>} */ const enFaceLibelle = new Map(); // lot FCI-32-frais-1 : libellé de la ligne d'en face (MOTIF ou REF imprimé ?)
  for (const [i, k] of p6) if (i < n) { enFace.set(i, tous[k].compte); enFaceLibelle.set(i, String(tous[k].libelle)); }
  // famille 2 (lot FCI-31b-1) : n° de facture imprimé sur la ligne = n° imprimé sur un relevé de factures contrôlé ; une facture
  // prouve une seule ligne ; la facture est cherchée par son n° dans TOUS les documents, jamais par la date (plan 31b-1 v3)
  const refs = (/** @type {string} */ l) => [...sansPied(String(l)).matchAll(/(Avoir )?[Ff]acture N[°˚o]\s*(\d{13})\b/g)].map((m) => ({ ref: m[2], avoir: !!m[1] }));
  /** @type {Map<number, { raison?: string, preuve?: string }>} */ const f2 = new Map();
  const memes = (/** @type {{ ref: string, avoir: boolean }} */ r) => it.filter((y) => y.famille === 2 && y.annee && refs(y.libelle).some((z) => z.ref === r.ref && z.avoir === r.avoir)).length;
  /** @type {Set<string>} */ const utilisees = new Set();
  for (const [i, x] of it.entries()) {
    if (x.famille !== 2 || !x.annee || pris.has(i)) continue;
    const r = refs(x.libelle);
    const ici = (/** @type {string} */ m) => f2.set(i, { raison: `frais bancaires : ${m}` });
    if (r.length > 1) { ici('plusieurs n° de facture imprimés'); continue; }
    if (!r.length) { ici('n° de facture non imprimé'); continue; }
    if (memes(r[0]) > 1) { ici('facture imprimée sur plusieurs lignes de banque'); continue; }
    const fs = factures.filter((f) => f.reference === r[0].ref && f.avoir === r[0].avoir);
    if (fs.length > 1) { ici('facture imprimée deux fois dans les relevés de factures'); continue; }
    if (!fs.length) { ici(couverture.some((c) => c.du <= x.date && x.date <= c.au) ? 'facture absente du relevé de factures qui couvre la date' : 'aucun relevé de factures lu et contrôlé ne couvre la date de la ligne'); continue; }
    const f = fs[0];
    if (Math.sign(f.montant) !== -Math.sign(x.montant)) { ici('sens différent de la facture (débit/crédit contre facture/avoir)'); continue; }
    if (f.montant !== -x.montant) { ici('montant différent de la facture'); continue; }
    if (!f.date || ecart(f.date, x.date) > VIREMENT_J) { ici('date de la facture à plus de 5 jours de la ligne'); continue; }
    f2.set(i, { preuve: `${f.cle} ${f.doc}` }); statut.set(i, 'reliee'); pris.add(i); utilisees.add(f.cle);
  }
  const sansLigne = factures.filter((f) => !utilisees.has(f.cle) && String(f.date).startsWith(`${an}-`)) // factures de l'exercice seulement (dossiers AAAA±1 lus pour le n°)
   .map((f) => ({ cle: f.cle, doc: f.doc, raison: 'facture imprimée sans ligne de banque reliée' }));
  const a = jugerAnnuels({ an, it, pris, statut, annuels });
  // lot C2-2c7 : famille 6 jugée même si une jambe en face a été notée (p6 la met dans « pris », jamais une preuve)
  const f6 = jugerLoyers({ an, it, statut, annuels, exclus: new Set([...ambigu, ...avantDebut]) });
  sansLigne.push(...a.sansLigne);
  // lot FCI-31c-2b-1 : famille 7, statut toujours « à prouver » (raison et preuve écrites)
  const f7 = jugerFrais({ an, it: it.map((x, i) => (motifs.has(i) ? { ...x, libelle: /** @type {string} */ (motifs.get(i)) } : x)), pris, net: nette, frais });
  sansLigne.push(...f7.sansLigne);
  // lot FCI-32-frais-1 : famille 11 sans motif en face, note contrôlée sans virement du même montant : mention seule
  const m11 = mentionsFamille11({ an, it, statut, enFaceLibelle, frais, sansLigne: f7.sansLigne });
  // lot FCI-31d-2 : famille 12 (étape A par n° imprimé + client, étape B au reste dû), créances au 31/12
  const f12 = jugerVentes({ an, it, pris, net: nette, ventes, etapeC: ventesC });
  for (const i of f12.reliees) { statut.set(i, 'reliee'); pris.add(i); }
  sansLigne.push(...f12.sansLigne);
  // lot FCI-32-achats-2 : familles de l'entrée « achats » (débits ↔ factures d'achat lues et contrôlées, affectation unique)
  const fA = jugerAchats({ an, it, pris, net: nette, achats, cfg: entreeAchats(cfg) });
  for (const i of fA.reliees) { statut.set(i, 'reliee'); pris.add(i); }
  // lot FCI-32-9 : raison de la famille 6 sur le compte d'une entrée dont l'avenant signé est rangé (fait lu en base par l'appelant)
  /** @type {Map<string, string>} */ const avenant = new Map();
  const entreesAv = entreesAvenant(cfg);
  /** @type {{ entree: string, piece: string, rangee: boolean }[]} */ const piecesAvenant = []; // traçabilité : fiche de pièce lue, portée par le jeu
  for (const e of avenants || []) {
    const x = e ? entreesAv.find((y) => y.id === e.id && y.compte === e.compte) : undefined;
    if (!x) continue;
    piecesAvenant.push({ entree: x.id, piece: `piece_lue:${x.scan}`, rangee: e.range === true });
    const t = texteAvenant({ range: e.range === true, effetVu: e.effetVu ?? null, attestation: (annuels.find((a) => a.id === e.id && a.compte === e.compte && a.doc) || { lecture: null }).lecture });
    if (t) avenant.set(e.compte, `loyer du bureau : ${t}`);
  }
  const out = [];
  for (const [i, x] of it.entries()) {
    if (!x.annee) continue;
    const s = statut.get(i) || 'a-prouver';
    let raison = null;
    if (s === 'a-prouver') {
      raison = f2.get(i)?.raison ?? a.raisons.get(i) ?? f6.raisons.get(i) ?? f7.raisons.get(i) ?? f12.raisons.get(i) ?? fA.raisons.get(i) ?? (ambigu.has(i) ? 'annulation ambiguë : plusieurs virements de même objet et de même montant en face (lequel est rejeté n\'est pas imprimé)' : avantDebut.has(i) ? 'annulation ambiguë : aucun virement en face, à 5 jours ou moins du début des relevés lus (le virement rejeté peut être daté avant)' : x.famille === null ? SANS_REGLE : x.famille === 6 && avenant.has(x.compte) ? /** @type {string} */ (avenant.get(x.compte)) : raisonFamille(x.famille, cfg, an));
      if (x.famille === 8 && x.montant > 0) raison += ' (seuls les débits de l\'exercice cherchent leur jambe : un débit hors exercice reste à prouver)';
      if ([6, 10, 11].includes(/** @type {number} */ (x.famille))) raison += enFace.has(i) ? ` ; ligne de montant opposé trouvée (${enFace.get(i)}), candidate non prouvée` : ` ; ${segmentAutres(autresEtat)}`;
      if (m11.has(i)) raison += /** @type {string} */ (m11.get(i));
    } else if (a.parTotal.has(i)) raison = x.famille === 4 ? PAR_TOTAL_CONTRAT : PAR_TOTAL;
    else if (a.parEcheance.has(i)) raison = PAR_ECHEANCE; // lot FCI-34-471-2
    else if (f6.reliees.has(i)) raison = PAR_CONVENTION;
    if (motifs.has(i)) {
      raison += `${MOTIF_EN_FACE} (${enFace.get(i)})`;
      // lot FCI-32-frais-1 : forme lue sur le motif gardée dans la raison (même lecture que jugerFrais, aucun autre calcul)
      const v = moisDuVirement(nette(/** @type {string} */ (motifs.get(i))));
      if (v.repere) raison += `${FORME_MOTIF}${FORMES_MOTIF[v.forme]}`;
    }
    out.push({ id: x.id, compte: x.compte, date: x.date, montant: x.montant, libelle: String(x.libelle).slice(0, 200), regle: x.regle, type: x.type, famille: x.famille, statut: s, raison, en_face: enFace.get(i) || null, preuve: f2.get(i)?.preuve || a.preuves.get(i) || f6.preuves.get(i) || f7.preuves.get(i) || f12.preuves.get(i) || fA.preuves.get(i) || null });
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  /** @type {Record<string, { lignes: number, montant: number }>} */ const parStatut = Object.fromEntries(STATUTS.map((s) => [s, { lignes: 0, montant: 0 }]));
  for (const l of out) { parStatut[l.statut].lignes++; parStatut[l.statut].montant += l.montant; }
  return { piecesAvenant, lignes: out, parStatut, total: out.length, sansRegle: out.filter((l) => l.regle === null).length, sansLigne, parTotal: out.filter((l) => l.statut === 'reliee' && (l.raison === PAR_TOTAL || l.raison === PAR_TOTAL_CONTRAT)).length, notes: a.notes, notesReliees: f7.reliees, ventesReliees: f12.reliees.size, achatsRelies: fA.reliees.size, achatsDits: fA.dits || [] };
}

/**
 * Jeu « classement-<entité> » de l'exercice (et sa fin), calculé sur les lignes du journal de banque.
 * @param {string} entite @param {number} an @param {{ lignes: any[], autres?: any[], autresEtat?: any, releves: string, documents?: Record<string, string | null> | string | null, factures?: any[], couverture?: any[], annuels?: any[], frais?: any[], ventes?: any[], achats?: any, ventesC?: any, avenants?: any[] }} e
 *   releves / documents = clés des jeux « releves-<entité> » et « documents-<entité> » lus
 * @param {Date} maintenant
 */
export function jeuBanqueEntite(entite, an, e, maintenant) {
  const cfg = reglesDe(entite);
  if (!cfg) throw new Error('entité sans règles de classement');
  const j = jugerBanqueEntite({ an, lignes: e.lignes, autres: e.autres || [], cfg, factures: e.factures || [], couverture: e.couverture || [], annuels: e.annuels || [], frais: e.frais || [], ventes: e.ventes || [], achats: e.achats || null, ventesC: e.ventesC || null, autresEtat: e.autresEtat, avenants: e.avenants || [] });
  const nom = nomJeuClassement(entite);
  const contenu = {
    regle: `classement des lignes de banque d'une entité : règles de config/classement-entites.json (première qui gagne) ; appariement au centime à ${VIREMENT_J} jours au plus par apparierVirements, une fois par famille dans l'ordre 9 (annulation, même compte, même objet imprimé entier nommant un destinataire) → 8 (deux comptes de l'entité) → 6/10/11 (jambe en face dans un autre compte suivi, notée seulement ; sans jambe en face : relevés de l'exercice des autres comptes suivis jugés (lot FCI-34-471-causes-1) : « relevés de l'exercice complets » si, pour chaque compte, un jeu actif complet des relevés d'une de ses entités le porte prouvé, aucun ne le porte non prouvé, chaque relevé du compte au journal de banque à la version du lecteur et chaque ligne lue d'un de ces relevés, sinon « relevés de <id> incomplets », état non fourni « non jugés ici ») ; famille 2 : n° de facture imprimé = n° d'un relevé de factures contrôlé, même sens, montant au centime, date à 5 jours au plus, une facture = une ligne ; famille 13 : groupe de lignes par entrée de relevé annuel contrôlé (DAT : désignation du contrat imprimée en mots entiers ; épargne : compte de l'entrée), Σ des lignes = total annuel imprimé au centime et, jours de souscription distincts, Σ des lignes du jour = intérêts du contrat, sinon tout le groupe à prouver ; reliée par total annuel (raison écrite, compteur à part) ; famille 14 : une opération de l'historique contrôlé = une ligne (même compte, même jour, même sens, montant au centime, une seule candidate des deux côtés) ; famille 1 : composante imprimée (capital, intérêts, commission) de la ligne = celle de l'échéance du tableau d'amortissement contrôlé datée du jour imprimé, au centime, n° imprimé finissant par les 4 chiffres du tableau, ligne de 0 à 5 jours après, une composante = une ligne ; famille 7 : mois imprimé sur le virement après « frais », « km » ou « kilometrique », forme (km ou note), document contrôlé du même mois et de la même forme au total imprimé au centime, candidat unique des deux côtés, ligne toujours à prouver (justificatifs, carte grise, compteur) avec la clé du document ; lot FCI-32-frais-1 : plusieurs mois lus (un mois sans année prend celle du mois suivant de la suite, de n° plus grand), mois « MMAA » juste après le mot repère, virement de plusieurs mois relié seulement à un document aux mêmes mois, sinon « aucun document des mêmes mois » ; document à prouver : raison de lecture qui recopie ses contrôles rangés, puis totaux imprimés des documents contrôlés du mois ; forme lue sur le motif d'en face écrite dans la raison ; famille 11 sans MOTIF ni REF en face : mention « lien à confirmer » d'une seule note contrôlée sans virement du même total, seule ligne de la famille à ce montant, datée au plus tôt le premier jour de son premier mois ; virement d'une règle à réglage motif_en_face : motif lu sur la ligne d'en face (même jour, montant opposé, émetteur = la société, unique des deux côtés), règle visée appliquée, jamais une preuve ; famille 12 : étape A, n° imprimé sur la ligne (motif fermé) = n° d'une seule facture émise lue et contrôlée, datée au plus tard le jour de la ligne, client imprimé en mots entiers, Σ des lignes d'une facture ≤ TTC ; étape B, ligne sans n° = reste dû exact de la seule facture du client déjà reliée par A, une seule ligne candidate ; jamais par le montant seul ; étape C, ligne sans n° (lot FCI-32-6), jugée sur l'état après A et B seulement : un seul client imprimé, une seule facture du client (toutes comptées, même sans n° ou bloquées) non touchée par A ou B à ce TTC au centime, aucune autre facture du client au reste dû égal, aucune autre ligne de crédit non reliée à ce montant (toutes familles et années, nom du client imprimé ou non), facture datée au plus tard le jour de la ligne, seule raison bloquante possible « n° en double » avec un autre client non candidat, solde du client au FEC de l'exercice précédent lu (compte auxiliaire reconnu par son nom, 411 à 0 et aucune pièce ouverte sur ses autres comptes clients), jeu des factures complet ; sinon « facture <n°> vue en base, lien à confirmer : <condition> », jamais un lettrage refait ; facture de l'exercice non soldée par une ligne reliée = reste dû listé (créance au 31/12 ou encaissement non relié) ; famille 6 : convention de loyer contrôlée de l'exercice sur le compte de la ligne (un seul avenant), montant = −loyer mensuel imprimé au centime, date ≥ date d'effet imprimée, prêteur imprimé (mots entiers) dans le libellé, une seule ligne de la famille 6 du compte dans le mois, sinon à prouver avec la raison ; famille 4 : n° de contrat imprimé dans le libellé (2 lettres + 12 chiffres, suivi d'un non-chiffre ou de l'année de l'exercice + mois) ou « CONTRAT » (non précédé d'une lettre) immédiatement suivi du n° d'adhésion (12 à 20 chiffres, sans borne de fin : la référence de mandat est collée) d'une attestation de paiement contrôlée = n° d'un relevé ou d'une attestation contrôlé de l'exercice (un document par contrat) ; document de forme lue « attestation » (lot FCI-34-471-2) : chaque débit relié à l'échéance imprimée du mois lu sur toutes les occurrences n° + année de l'exercice + mois du libellé (une seule valeur), même montant au centime, autant de lignes que d'échéances du même mois et du même montant ou moins, sinon à prouver avec sa raison (crédit jamais apparié) ; autre forme ou forme non lue : −Σ des lignes du contrat = total annuel imprimé au centime, sinon tout le groupe à prouver ; reliée par total annuel du contrat (raison écrite, compteur par total) ; ligne d'un contrat lu restée à prouver : document dans la preuve (« contrat-lu ») ; familles de l'entrée « achats » (lot FCI-32-achats-2) : débit d'un fournisseur reconnu par le motif du libellé (empreinte de son n° de TVA en config) relié à une facture d'achat lue et contrôlée de l'exercice, ou à un sous-ensemble de somme TTC exacte, seulement si l'affectation est la même dans toutes les solutions du fournisseur ; jeu des achats incomplet : toute la famille à prouver ; noms à voir jugés tiers par tiers (lot FCI-32-6) : nom qui cite un seul tiers hors fournisseurs listé en config = dit sans bloquer, un seul fournisseur = ses seuls débits à prouver, sans tiers unique reconnu = toute la famille à prouver ; facture ou avoir du fournisseur à prouver, n° cité différent, facture qu'un débit à prouver aurait pu payer, bornes de calcul : à prouver ; statut fermé reliee / annulee / a-prouver + raison de la famille`,
    version_code: VERSION_BANQUE_ENTITE,
    entite, config_sha: empreinteConfig(cfg), releves: e.releves, documents: e.documents ?? null, ...(e.autresEtat && typeof e.autresEtat === 'object' ? { autres_releves: Object.fromEntries(Object.keys(e.autresEtat).sort().map((k) => [k, e.autresEtat[k] && typeof e.autresEtat[k].cle === 'string' ? e.autresEtat[k].cle : null])) } : {}), // lot FCI-34-471-causes-1 (M6)
    ...(e.ventesC ? { fec_n1: e.ventesC.fecN1Cle ?? null } : {}), // lot FCI-32-5 : FEC de l'exercice précédent lu pour l'étape C
    colonnes: COLONNES, lignes: j.lignes.map((l) => COLONNES.map((c) => /** @type {any} */ (l)[c] ?? null)),
    compteurs: { lignes: j.total, sans_regle: j.sansRegle, factures_sans_ligne: j.sansLigne.filter((x) => /^facture/.test(x.raison)).length, sans_ligne: j.sansLigne.length, reliee_par_total: j.parTotal, notes_reliees: j.notesReliees, ventes_reliees: j.ventesReliees, achats_relies: j.achatsRelies, ...Object.fromEntries(STATUTS.map((s) => [s, j.parStatut[s].lignes])) },
    montants: Object.fromEntries(STATUTS.map((s) => [s, j.parStatut[s].montant])),
    sans_ligne: j.sansLigne, notes: j.notes, ...(j.achatsDits.length ? { achats_dits: j.achatsDits } : {}), // lot FCI-32-5 : noms à voir d'un tiers listé, dits sans bloquer
    ...(j.piecesAvenant.length ? { pieces_avenant: j.piecesAvenant } : {}), // lot FCI-32-9 : fiche de pièce de l'avenant lue (clé piece_lue, rangée ou non), sans entrée = champ absent
    complet: j.parStatut['a-prouver'].lignes === 0
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(nom, an, maintenant), { jeu: jeu[0], version_code: VERSION_BANQUE_ENTITE, lignes: j.total, a_prouver: j.parStatut['a-prouver'].lignes }]);
  return { jeu, fin, juge: j };
}

/** libellé comparable : sans pied, sans date de valeur « jj.mm », minuscules sans accents (exportée telle quelle, lot FCI-32-hc-3 : même lecture de forme que le classement) */
export const nette = (/** @type {string} */ l) => sansPied(String(l)).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\d\d\.\d\d\s+/, '').replace(/\s+/g, ' ').trim();
const motsEntiers = (/** @type {string} */ texte, /** @type {string} */ m) => new RegExp(`(^|[^a-z0-9])${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(texte);
/** sens imprimé d'une ligne du compte espèces titres → type d'opération de l'historique */
const typeTitres = (/** @type {string} */ l) => { const n = nette(l); return /^achat\b/.test(n) ? 'ACHAT COMPTANT' : /^vente\b/.test(n) ? 'VENTE COMPTANT' : /^coupons?\b/.test(n) ? 'PAIEMENT DE COUPON' : null; };

/**
 * Lot FCI-34-471-2 (fiche docs/lancements/LOT-FCI-34-471-2.json, (b) et M1) : lignes d'un contrat dont le document contrôlé est de
 * forme « attestation » (échéances datées) jugées une à une. Mois de la ligne = mois lu sur TOUTES les occurrences, dans le libellé, du
 * n° du contrat lu en base suivi immédiatement de l'année de l'exercice et d'un mois 01-12 (une occurrence suivie d'une autre suite ne
 * compte pas) : aucune → « mois non imprimé », mois différents → « ambigu ». Crédit : jamais apparié. Échéance candidate = échéance
 * imprimée datée du même mois et de même montant au centime ; par (mois, montant) : autant de lignes que d'échéances ou moins → reliées
 * une à une dans l'ordre des dates (échéances identiques), plus de lignes → toutes à prouver. Échéance sans ligne : listée (sansLigne).
 * @param {{ an: number, it: any[], lignes: number[], lecture: any, doc: string }} e
 * @returns {{ reliees: Map<number, string>, raisons: Map<number, string>, sansLigne: { cle: string, doc: string, raison: string }[] }}
 */
function apparierEcheances({ an, it, lignes, lecture, doc }) {
  /** @type {Map<number, string>} */ const reliees = new Map(), raisons = new Map();
  const n = String(lecture.contrat || ''), versements = /** @type {any[]} */ (lecture.versements || []);
  /** @type {Map<string, number[]>} */ const parCle = new Map();
  for (const i of lignes) {
    const x = it[i], lib = String(x.libelle);
    if (x.montant >= 0) { raisons.set(i, RAISONS_ECHEANCE.remboursement); continue; }
    const mois = new Set();
    for (const m of lib.matchAll(new RegExp(MOTIF_CONTRAT_LIBELLE, 'g'))) {
      if (m[1] + m[2] !== n) continue;
      const s = new RegExp(`^${an}(0[1-9]|1[0-2])`).exec(lib.slice(/** @type {number} */ (m.index) + m[0].length));
      if (s) mois.add(s[1]);
    }
    if (!mois.size) { raisons.set(i, RAISONS_ECHEANCE.sansMois); continue; }
    if (mois.size > 1) { // ambigu ; « montant différent » ajouté si aucune échéance des mois lus n'a ce montant
      const dif = !versements.some((v) => mois.has(String(v.date).slice(5, 7)) && String(v.date).startsWith(`${an}-`) && v.montant === -x.montant);
      raisons.set(i, dif ? `${RAISONS_ECHEANCE.ambigu} ; ${RAISONS_ECHEANCE.montant}` : RAISONS_ECHEANCE.ambigu); continue;
    }
    const mm = `${an}-${[...mois][0]}`, duMois = versements.filter((v) => String(v.date).slice(0, 7) === mm);
    if (!duMois.length) { raisons.set(i, RAISONS_ECHEANCE.aucune); continue; }
    if (!duMois.some((v) => v.montant === -x.montant)) { raisons.set(i, RAISONS_ECHEANCE.montant); continue; }
    const k = `${mm}|${-x.montant}`;
    parCle.set(k, [...(parCle.get(k) || []), i]);
  }
  /** @type {Set<string>} */ const prises = new Set();
  for (const [k, ls] of parCle) {
    const [mm, m] = k.split('|'), es = versements.filter((v) => String(v.date).slice(0, 7) === mm && v.montant === Number(m)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.cle).localeCompare(String(b.cle)));
    if (ls.length > es.length) { for (const i of ls) raisons.set(i, RAISONS_ECHEANCE.deux); continue; }
    [...ls].sort((a, b) => String(it[a].date).localeCompare(String(it[b].date)) || String(it[a].id).localeCompare(String(it[b].id))).forEach((i, j) => { reliees.set(i, es[j].cle); prises.add(es[j].cle); });
  }
  const sansLigne = versements.filter((v) => !prises.has(v.cle)).map((v) => ({ cle: String(v.cle), doc, raison: 'échéance imprimée sans ligne de banque reliée (payée hors des comptes suivis de l\'entité, ou non payée)' }));
  return { reliees, raisons, sansLigne };
}

/**
 * Lot C2-2c7 : famille 6 (loyer du bureau) : ligne de l'exercice reliée par l'avenant de convention de loyer CONTRÔLÉ de l'exercice
 * (entrée de documents de famille 6 sur le compte de la ligne, document unique) : montant = −loyer mensuel imprimé au centime, date
 * ≥ date d'effet imprimée, prêteur imprimé dans le libellé (mots entiers), une seule ligne de la famille 6 du compte dans le mois.
 * Sans entrée de documents sur le compte : RAISONS[6] (inchangée). Marque reliee dans statut.
 * Une ligne déjà jugée (annulée, reliée) ou dans un groupe d'annulation ambigu n'est jamais rejugée (relecture 2c7, MOYEN 1).
 * @param {{ an: number, it: any[], statut: Map<number, string>, annuels: { compte: string, familles: number[], doc: string | null, lecture: any }[], exclus: Set<number> }} e
 */
function jugerLoyers({ an, it, statut, annuels, exclus }) {
  /** @type {Map<number, string>} */ const raisons = new Map(), preuves = new Map();
  const reliees = new Set();
  /** @type {Map<string, number>} */ const parMois = new Map();
  for (const [i, x] of it.entries()) if (x.famille === 6 && x.annee && !statut.has(i) && !exclus.has(i)) parMois.set(`${x.compte}|${String(x.date).slice(0, 7)}`, (parMois.get(`${x.compte}|${String(x.date).slice(0, 7)}`) || 0) + 1);
  for (const [i, x] of it.entries()) {
    if (x.famille !== 6 || !x.annee || statut.has(i) || exclus.has(i)) continue;
    const es = annuels.filter((e) => e.familles.includes(6) && e.compte === x.compte);
    if (!es.length) continue;
    const ici = (/** @type {string} */ m) => raisons.set(i, `loyer du bureau : ${m}`);
    if (es.length > 1) { ici('plusieurs entrées de convention sur ce compte'); continue; }
    const e = es[0], lu = e.lecture;
    if (!e.doc || !lu) { ici(`aucune convention de loyer lue et contrôlée pour l'exercice ${an} (pièce à fournir : convention ou avenant signé en vigueur)`); continue; }
    if (!Number.isInteger(lu.mensuel) || x.montant !== -lu.mensuel) { ici('montant différent du loyer mensuel imprimé sur la convention'); continue; }
    if (!lu.effet || x.date < lu.effet) { ici('ligne datée avant la date d\'effet imprimée sur la convention'); continue; }
    const mots = nette(String(lu.preteur || '')).split(' ').filter((m) => m.length >= 2);
    if (!mots.length || !mots.every((m) => motsEntiers(nette(x.libelle), m))) { ici('prêteur imprimé sur la convention absent du libellé'); continue; }
    if (/** @type {number} */ (parMois.get(`${x.compte}|${String(x.date).slice(0, 7)}`)) > 1) { ici('deux loyers ou plus dans le même mois'); continue; }
    statut.set(i, 'reliee'); reliees.add(i); preuves.set(i, e.doc);
  }
  return { raisons, preuves, reliees };
}

/**
 * Lot FCI-31b-2 : familles 13 (intérêts, relevés annuels DAT et épargne : total annuel imprimé, Note 31b-2) et 14 (titres :
 * historique des opérations, une opération = une ligne) ; lot FCI-31c-1 : famille 1 (prêt : tableau d'amortissement, une composante = une ligne).
 * Une ligne dont le compte n'a aucune entrée de documents garde RAISONS[f].
 * Marque reliee dans statut et pris ; rend les raisons « à prouver », les preuves, les lignes reliées par total et les documents sans ligne.
 * @param {{ an: number, it: any[], pris: Set<number>, statut: Map<number, string>, annuels: { id: string, lecteur: string, compte: string, familles: number[], doc: string | null, lecture: any, docs?: { doc: string, lecture: any }[] }[] }} e
 */
function jugerAnnuels({ an, it, pris, statut, annuels }) {
  /** @type {Map<number, string>} */ const raisons = new Map(), preuves = new Map();
  const parTotal = new Set(), parEcheance = new Set(), notes = /** @type {string[]} */ ([]), sansLigne = /** @type {{ cle: string, doc: string, raison: string }[]} */ ([]);
  const entrees = (/** @type {number} */ f, /** @type {string} */ compte) => annuels.filter((e) => e.familles.includes(f) && e.compte === compte);
  // famille 13 : groupes { entrée, clé, lignes }
  /** @type {Map<string, { e: any, designation: string | null, lignes: number[] }>} */ const groupes = new Map();
  for (const [i, x] of it.entries()) {
    if (x.famille !== 13 || !x.annee || pris.has(i)) continue;
    const es = entrees(13, x.compte);
    if (!es.length) continue;
    if (es.length > 1) { raisons.set(i, 'intérêts : ligne dans deux groupes de documents (plusieurs relevés annuels sur ce compte)'); continue; }
    const e = es[0], dat = e.lecteur === 'releve-dat-ca';
    if (!e.doc) { raisons.set(i, dat ? 'intérêts : aucun relevé annuel du dépôt à terme lu et contrôlé pour l\'exercice (pièce à fournir : relevé annuel DAT de l\'exercice)' : 'intérêts : aucun relevé annuel d\'épargne lu et contrôlé pour l\'exercice (pièce à fournir : relevé annuel du compte d\'épargne)'); continue; }
    let designation = null;
    if (dat) {
      const ds = [...new Set(/** @type {any[]} */ (e.lecture.contrats).map((c) => c.designation))].filter((d) => motsEntiers(nette(x.libelle), nette(d)));
      if (!ds.length) { raisons.set(i, 'intérêts : désignation du contrat non imprimée dans le libellé (pièce à fournir : avis de crédit des intérêts)'); continue; }
      if (ds.length > 1) { raisons.set(i, 'intérêts : plusieurs contrats imprimés dans le libellé'); continue; }
      designation = ds[0];
    }
    const k = designation ? `${e.id}|${designation}` : e.id;
    if (!groupes.has(k)) groupes.set(k, { e, designation, lignes: [] });
    /** @type {any} */ (groupes.get(k)).lignes.push(i);
  }
  for (const [k, g] of groupes) {
    const contrats = g.designation ? /** @type {any[]} */ (g.e.lecture.contrats).filter((c) => c.designation === g.designation) : [];
    const total = g.designation ? contrats.reduce((t, c) => t + c.nets, 0) : g.e.lecture.interets ? g.e.lecture.interets.montant : null;
    const somme = g.lignes.reduce((t, i) => t + it[i].montant, 0);
    let raison = null;
    if (total === null || somme !== total) raison = 'intérêts : somme des lignes différente du total annuel imprimé sur le relevé (pièce à fournir : avis de crédit de chaque versement)';
    else if (g.designation) {
      const jours = contrats.map((c) => String(c.souscrit || '').slice(8, 10));
      if (new Set(jours).size !== jours.length || jours.some((j) => !j)) notes.push(`${k} : répartition par contrat non contrôlée (jours de souscription en double ou illisibles)`);
      else if (contrats.some((c, n) => g.lignes.filter((i) => it[i].date.slice(8, 10) === jours[n]).reduce((t, i) => t + it[i].montant, 0) !== c.nets)) raison = 'intérêts : répartition par contrat différente du relevé (lignes du jour de souscription ≠ intérêts du contrat ; pièce à fournir : avis de crédit de chaque versement)';
    }
    for (const i of g.lignes) {
      if (raison) { raisons.set(i, raison); continue; }
      statut.set(i, 'reliee'); pris.add(i); parTotal.add(i); preuves.set(i, `total-annuel ${k} ${g.e.doc}`);
    }
  }
  // documents de la famille 13 dont rien n'est relié : contrats ou intérêts imprimés (> 0) sans aucune ligne
  for (const e of annuels.filter((x) => x.familles.includes(13) && x.doc && x.lecture)) {
    if (e.lecteur === 'releve-dat-ca') { for (const c of e.lecture.contrats) if (c.nets > 0 && !groupes.has(`${e.id}|${c.designation}`)) sansLigne.push({ cle: c.cle, doc: /** @type {string} */ (e.doc), raison: 'intérêts du contrat imprimés sans ligne de banque' }); }
    else if (e.lecture.interets && e.lecture.interets.montant > 0 && !groupes.has(e.id)) sansLigne.push({ cle: e.lecture.interets.cle, doc: /** @type {string} */ (e.doc), raison: 'intérêts imprimés sans ligne de banque' });
  }
  // famille 4 (lot FCI-31e-1) : n° de contrat imprimé dans le libellé (2 lettres + 12 chiffres, suivi d'un non-chiffre ou de l'année
  // de l'exercice + mois, forme des références de prélèvement) = n° d'un document contrôlé de l'exercice (un par contrat) ; groupe du
  // contrat : −Σ (débits et remboursements) = total imprimé au centime → toutes reliées par total, sinon tout le groupe à prouver.
  /** @type {Map<string, { d: any, lignes: number[] }>} */ const g4 = new Map();
  const reAn = new RegExp(`^(?:\\D|$|${an}(?:0[1-9]|1[0-2]))`);
  for (const [i, x] of it.entries()) {
    if (x.famille !== 4 || !x.annee || pris.has(i)) continue;
    const es = entrees(4, x.compte);
    if (!es.length) continue;
    const lib = String(x.libelle);
    const nums = new Set([...lib.matchAll(new RegExp(MOTIF_CONTRAT_LIBELLE, 'g'))].filter((m) => reAn.test(lib.slice(/** @type {number} */ (m.index) + m[0].length))).map((m) => m[1] + m[2]));
    // lot FCI-B3-78a5a : n° d'adhésion fait de chiffres seuls (attestation de paiement) reconnu si le libellé contient « CONTRAT »
    // (non précédé d'une lettre) immédiatement suivi de ce n° ; deux documents reconnus → à prouver (raison existante)
    for (const e of es) for (const d of /** @type {any[]} */ (e.docs || [])) {
      const n = d.lecture && d.lecture.contrat;
      if (typeof n === 'string' && /^\d{12,20}$/.test(n) && new RegExp(`(?<![A-Za-z])CONTRAT${n}`).test(lib)) nums.add(n);
    }
    if (!nums.size) continue; // sans n° de contrat : raison de la famille (RAISONS[4] + recherche)
    const ds = es.flatMap((e) => /** @type {any[]} */ (e.docs || []).filter((d) => d.lecture && nums.has(d.lecture.contrat)).map((d) => ({ ...d, e })));
    if (ds.length > 1 || (!ds.length && nums.size > 1)) { raisons.set(i, 'prévoyance ou retraite : plusieurs n° de contrat imprimés ou plusieurs documents du contrat (aucun relié)'); continue; }
    if (!ds.length) { raisons.set(i, 'prévoyance ou retraite : n° de contrat imprimé, aucun relevé ni attestation du contrat lu et contrôlé pour l\'exercice (pièce à fournir : relevé annuel ou attestation de versements du contrat)'); continue; }
    const k = `${ds[0].e.id}|${ds[0].doc}`;
    if (!g4.has(k)) g4.set(k, { d: ds[0], lignes: [] });
    /** @type {any} */ (g4.get(k)).lignes.push(i);
  }
  // lot FCI-34-471-2 (M1, M2) : document de forme « attestation » (forme LUE) : échéance par échéance ; autre forme ou forme non lue :
  // ancienne règle par total. Une ligne d'un contrat lu restée à prouver porte le document : preuve « contrat-lu <entrée>|<doc> <doc> ».
  for (const [k, g] of g4) {
    if (g.d.lecture.forme === 'attestation') {
      const r = apparierEcheances({ an, it, lignes: g.lignes, lecture: g.d.lecture, doc: g.d.doc });
      for (const i of g.lignes) {
        const c = r.reliees.get(i);
        if (c) { statut.set(i, 'reliee'); pris.add(i); parEcheance.add(i); preuves.set(i, `echeance ${c} ${g.d.doc}`); }
        else { raisons.set(i, /** @type {string} */ (r.raisons.get(i))); preuves.set(i, `contrat-lu ${k} ${g.d.doc}`); }
      }
      sansLigne.push(...r.sansLigne);
      continue;
    }
    const total = g.d.lecture.total ? g.d.lecture.total.montant : null, somme = -g.lignes.reduce((t, i) => t + it[i].montant, 0);
    for (const i of g.lignes) {
      if (total === null || somme !== total) { raisons.set(i, 'prévoyance ou retraite : somme des lignes du contrat différente du total imprimé (pièce à fournir : avis d\'échéance de chaque prélèvement)'); preuves.set(i, `contrat-lu ${k} ${g.d.doc}`); continue; }
      statut.set(i, 'reliee'); pris.add(i); parTotal.add(i); preuves.set(i, `total-annuel ${k} ${g.d.doc}`);
    }
  }
  for (const e of annuels.filter((x) => x.familles.includes(4))) for (const d of /** @type {any[]} */ (e.docs || [])) if (d.lecture && d.lecture.total && d.lecture.total.montant > 0 && !g4.has(`${e.id}|${d.doc}`)) sansLigne.push({ cle: d.lecture.total.cle, doc: d.doc, raison: 'versements du contrat imprimés sans ligne de banque' });
  // famille 14 : une opération = une ligne, candidates uniques des deux côtés
  /** @type {Map<number, any[]>} */ const cand = new Map();
  /** @type {Map<string, number>} */ const nb = new Map();
  for (const [i, x] of it.entries()) {
    if (x.famille !== 14 || !x.annee || pris.has(i)) continue;
    const es = entrees(14, x.compte);
    if (!es.length) continue;
    if (es.length > 1) { raisons.set(i, 'titres : ligne dans deux groupes de documents (plusieurs historiques sur ce compte)'); continue; }
    const e = es[0];
    if (!e.doc) { raisons.set(i, 'titres : aucun historique des opérations du compte-titres lu et contrôlé pour l\'exercice (pièce à fournir : historique annuel des opérations)'); continue; }
    const t = typeTitres(x.libelle);
    const c = /** @type {any[]} */ (e.lecture.operations).filter((o) => o.date === x.date && o.type === t && o.montant === x.montant).map((o) => ({ ...o, doc: e.doc }));
    cand.set(i, c);
    for (const o of c) nb.set(o.cle, (nb.get(o.cle) || 0) + 1);
  }
  const reliees = new Set();
  for (const [i, c] of cand) {
    if (!c.length) { raisons.set(i, 'titres : aucune opération de l\'historique au même jour, même sens et même montant (pièce à fournir : avis d\'opéré)'); continue; }
    if (c.length > 1 || /** @type {number} */ (nb.get(c[0].cle)) > 1) { raisons.set(i, 'titres : plusieurs opérations ou lignes candidates (aucune reliée)'); continue; }
    statut.set(i, 'reliee'); pris.add(i); preuves.set(i, `${c[0].cle} ${c[0].doc}`); reliees.add(c[0].cle);
  }
  for (const e of annuels.filter((x) => x.familles.includes(14) && x.doc && x.lecture)) for (const o of e.lecture.operations) if (!reliees.has(o.cle) && o.date.startsWith(`${an}-`)) sansLigne.push({ cle: o.cle, doc: /** @type {string} */ (e.doc), raison: 'opération de l\'historique sans ligne de banque reliée' });
  // famille 1 (lot FCI-31c-1) : chaque composante imprimée sur la ligne (« Ech Prêt <n°> <jj/mm/aa> Capital | Intérêts | Com Gar Eta »)
  // = la même composante de l'échéance du tableau datée du jour imprimé, au centime ; n° imprimé qui finit par les 4 chiffres gardés du
  // tableau ; ligne datée du jour de l'échéance à VIREMENT_J jours après au plus ; une composante = une ligne. Les lignes hors exercice
  // (it) consomment aussi leur composante (jamais un faux « sans ligne » à cheval) ; statut écrit pour l'exercice seulement.
  /** @type {Map<number, { k: string, doc: string }>} */ const candP = new Map();
  /** @type {Map<string, number>} */ const nbP = new Map();
  const COMP = /** @type {Record<string, string>} */ ({ capital: 'capital', interets: 'interets', 'com gar eta': 'commission' });
  for (const [i, x] of it.entries()) {
    if (x.famille !== 1 || pris.has(i)) continue;
    const es = entrees(1, x.compte);
    if (!es.length) continue;
    if (es.length > 1) { raisons.set(i, 'prêt : ligne dans deux groupes de documents (plusieurs tableaux sur ce compte)'); continue; }
    const e = es[0];
    if (!e.doc) { raisons.set(i, 'prêt : aucun tableau d\'amortissement lu et contrôlé pour l\'exercice (pièce à fournir : tableau d\'amortissement du prêt)'); continue; }
    const m = /(?:^|\s)ech pret (\d+) (\d\d)\/(\d\d)\/(\d\d) (capital|interets|com gar eta)\b/.exec(nette(x.libelle));
    if (!m) { raisons.set(i, 'prêt : référence, date d\'échéance ou composante non imprimées'); continue; }
    if (!e.lecture.refFin || !m[1].endsWith(e.lecture.refFin)) { raisons.set(i, 'prêt : référence imprimée différente du tableau'); continue; }
    const date = `20${m[4]}-${m[3]}-${m[2]}`, ech = /** @type {any[]} */ (e.lecture.echeances).find((y) => y.date === date);
    if (!ech) { raisons.set(i, 'prêt : aucune échéance du tableau à la date imprimée'); continue; }
    const j = (Date.parse(`${x.date}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 864e5;
    if (j < 0 || j > VIREMENT_J) { raisons.set(i, `prêt : ligne datée avant l'échéance imprimée ou plus de ${VIREMENT_J} jours après`); continue; }
    const comp = COMP[m[5]];
    if (-x.montant !== ech[comp]) { raisons.set(i, 'prêt : montant différent du tableau'); continue; }
    const k = `${ech.cle}:${comp}`;
    candP.set(i, { k, doc: /** @type {string} */ (e.doc) }); nbP.set(k, (nbP.get(k) || 0) + 1);
  }
  /** @type {Set<string>} */ const utilisees = new Set();
  for (const [i, c] of candP) {
    utilisees.add(c.k);
    if (/** @type {number} */ (nbP.get(c.k)) > 1) { raisons.set(i, 'prêt : composante d\'échéance imprimée sur plusieurs lignes'); continue; }
    statut.set(i, 'reliee'); pris.add(i); preuves.set(i, `${c.k} ${c.doc}`);
  }
  for (const e of annuels.filter((x) => x.familles.includes(1) && x.doc && x.lecture)) for (const ech of e.lecture.echeances) {
    if (!String(ech.date).startsWith(`${an}-`)) continue;
    for (const comp of ['capital', 'interets', 'commission']) if (ech[comp] > 0 && !utilisees.has(`${ech.cle}:${comp}`)) sansLigne.push({ cle: `${ech.cle}:${comp}`, doc: /** @type {string} */ (e.doc), raison: 'échéance du tableau sans ligne de banque reliée' });
  }
  return { raisons, preuves, parTotal, parEcheance, notes, sansLigne };
}

/** Lot 2026-prov-2 : jeu à part du classement d'une année dont il ne manque que la fin (aucun lecteur du jeu « classement-<e> » ne le trouve) @param {string} entite */
export const nomJeuClassementProvisoire = (entite) => `classement-provisoire-${String(entite).toLowerCase()}`;
/** statut du jeu provisoire : vrai aussi en janvier tant que le relevé de décembre n'est pas lu */
export const STATUT_PROVISOIRE = 'provisoire : relevés de fin d\'exercice pas encore tous lus';
/** mentions ajoutées à la raison d'une ligne « à prouver » d'un classement provisoire (faits du jeu des relevés, jamais tirés des lignes) */
export const MENTIONS_PROVISOIRES = {
  commune: (/** @type {string} */ d) => `provisoire : un compte de la société n'est lu que jusqu'au ${d}`,
  sansReleve: 'provisoire : un compte de la société n\'a aucun relevé de l\'exercice',
  autres: 'provisoire : jambe en face cherchée dans les comptes d\'autres entités tels qu\'en base',
  totaux: 'provisoire : total ou historique comparé sur une année pas finie'
};
const NOTE_PROVISOIRE = 'documents sans ligne de banque et créances : pas jugés avant la fin de l\'exercice ; lignes reliées ou annulées proches de la date commune peuvent encore changer';
/** jour AAAA-MM-JJ moins n jours */
const moinsJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);

/**
 * Lot 2026-prov-2 : comptes du jeu des relevés (dernier relevé lu et relevés de l'exercice, lus dans comptes[].releves[].au) et date commune
 * (plus petit dernier relevé parmi les comptes qui ont un relevé de l'exercice ; null s'il n'y en a aucun).
 * @param {number} an @param {any} releves valeur du jeu des relevés
 */
export function couvertureProvisoire(an, releves) {
  const debut = `${an}-01-01`, jour = (/** @type {any} */ x) => /^\d{4}-\d\d-\d\d$/.test(String(x));
  const comptes = ((releves && releves.comptes) || []).map((/** @type {any} */ c) => {
    const aus = (c.releves || []).map((/** @type {any} */ r) => r && r.au).filter(jour).sort();
    return { compte: c.compte, dernier: aus.length ? aus[aus.length - 1] : null, releves_exercice: aus.filter((/** @type {string} */ a) => a >= debut).length };
  });
  const lus = comptes.filter((/** @type {any} */ c) => c.releves_exercice > 0).map((/** @type {any} */ c) => c.dernier).sort();
  return { comptes, date_commune: lus.length ? lus[0] : null, sans_releve: comptes.some((/** @type {any} */ c) => c.releves_exercice === 0) };
}

/** mentions d'une ligne « à prouver » d'un classement provisoire @param {any} l ligne jugée @param {{ date_commune: string | null, sans_releve: boolean }} k */
function mentionsDe(l, k) {
  const m = [], f = l.famille;
  if (k.date_commune && (l.date > k.date_commune || ((f === 8 || f === 9) && l.date > moinsJours(k.date_commune, VIREMENT_J)))) m.push(MENTIONS_PROVISOIRES.commune(k.date_commune));
  if (f === 8 && k.sans_releve) m.push(MENTIONS_PROVISOIRES.sansReleve);
  if (f === 6 || f === 10 || f === 11) m.push(MENTIONS_PROVISOIRES.autres);
  if (f === 4 || f === 13 || f === 14) m.push(MENTIONS_PROVISOIRES.totaux);
  return m;
}

/**
 * Lot 2026-prov-2 : classement provisoire d'une année dont il ne manque que la fin (même calcul que jeuBanqueEntite, inchangé) ;
 * jamais complet ; aucune liste « sans ligne » ni créance jugée ; mention ajoutée à la raison des lignes « à prouver » concernées.
 * @param {string} entite @param {number} an @param {any} e mêmes entrées que jeuBanqueEntite @param {Date} maintenant @param {any} releves valeur du jeu des relevés
 */
export function jeuBanqueProvisoire(entite, an, e, maintenant, releves) {
  const { jeu, juge } = jeuBanqueEntite(entite, an, e, maintenant);
  const k = couvertureProvisoire(an, releves), d = jeu[1], iS = COLONNES.indexOf('statut'), iR = COLONNES.indexOf('raison'), iF = COLONNES.indexOf('famille'), iD = COLONNES.indexOf('date');
  const lignes = d.lignes.map((/** @type {any[]} */ r) => {
    if (r[iS] !== 'a-prouver') return r;
    const m = mentionsDe({ famille: r[iF], date: r[iD] }, k);
    return m.length ? r.map((x, i) => (i === iR ? `${x} ; ${m.join(' ; ')}` : x)) : r;
  });
  const nom = nomJeuClassementProvisoire(entite);
  const contenu = { ...d, lignes, sans_ligne: [], compteurs: { ...d.compteurs, factures_sans_ligne: null, sans_ligne: null }, complet: false,
    provisoire: { statut: STATUT_PROVISOIRE, comptes: k.comptes, date_commune: k.date_commune, note: NOTE_PROVISOIRE } };
  const j = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(nom, an, maintenant), { jeu: j[0], version_code: VERSION_BANQUE_ENTITE, lignes: juge.total, a_prouver: juge.parStatut['a-prouver'].lignes, provisoire: true }]);
  return { jeu: j, fin, juge };
}
