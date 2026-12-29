// Lot 13 (plan de reconstruction, étape 5) : lien pièce ↔ ligne de banque, fonction pure, sans IA, sans réseau.
// Pièces : celles notées par Claude après lecture (base-pieces, api/_compta_base.js) ; lignes : celles classées par le robot
// « Classement » (base-banque). Montants en centimes : pièce positive = dépense (facture, ticket…), négative = avoir ; ligne
// négative = débit. Une pièce se relie à une ligne de montant opposé au centime (dépense → débit, avoir → crédit).
// Une pièce n'entre dans AUCUN lien si :
//  - son montant n'a pas été vérifié sur le texte de la pièce (montant_verifie = false : scan sans texte), SAUF (lot 18)
//    montant_ocr = true : montant ET date retrouvés dans le texte OCR gardé ; ces pièces suivent les mêmes règles (vendeur dans
//    le libellé, fenêtre, montant exact), jamais le montant seul, et leur règle porte « +ocr » (montant_verifie reste false) ;
//  - son signe contredit son type (avoir positif, dépense négative).
// Règles (lot 13 bis, relecture du 20/12) :
//  a. « unique » : UNE pièce d'un vendeur à un montant, face à UNE seule ligne de même montant (signe opposé) dont le libellé
//     contient un mot de 3 lettres ou plus du vendeur (accents et mots vides retirés), date de la ligne entre −10 et +60 jours ;
//  b. « abonnement » : plusieurs pièces du même vendeur au même montant ; reliées SEULEMENT si le nombre de pièces = le nombre de
//     lignes candidates (même vendeur, même montant) sur la période (−10 j avant la 1re pièce, +60 j après la dernière). Les deux
//     listes triées par date sont prises une à une, et chaque paire doit respecter la fenêtre −10/+60. Sinon « ambigu », sans lien ;
//  c. « ref_paiement » : pièces d'une même référence de paiement, toutes d'un vendeur listé dans config/classement.json ›
//     paiementsGroupes ; leur somme est reliée à UNE seule ligne dont le libellé contient un mot du vendeur ou un des mots de
//     libellé écrits pour lui dans la config ; plusieurs lignes possibles = ambigu ;
//  d. une ligne candidate pour deux groupes (vendeurs ou montants différents) n'est reliée à aucun : ambigu ;
//  b bis. « mensuel » (lot 17) : quand le nombre de pièces ≠ le nombre de lignes, une pièce est reliée à une ligne SEULEMENT si
//     c'est la seule ligne candidate dans SA fenêtre −10/+35 jours et que cette ligne n'est dans la fenêtre d'aucune autre pièce
//     du groupe, et seulement s'il y a PLUS de lignes que de pièces ; les autres restent « ambigu » ;
//  c bis. (lot 17) une ref_paiement portée par UNE seule pièce (comptée sur toutes les pièces reçues, OCR compris) d'un vendeur non configuré suit les règles a/b (plus de refus) ;
//  lot 18 : avis d'impôt (type avis-impot) : fenêtre −10/+90 jours ; pièce dont la fenêtre dépasse la fin des relevés lus des
//     comptes de son vendeur, sans ligne dans sa fenêtre : retirée du groupe avec sa raison (voir plus bas) ;
//  lot 19 : « prelevement » : date de prélèvement (et montant prélevé s'il diffère) imprimés sur la pièce et retrouvés dans son texte ;
//     ligne du vendeur à ce montant passée entre −2 et +4 jours de cette date, candidate d'aucune autre pièce ; libellé de banque
//     d'un vendeur écrit autrement que son nom : config/classement.json › libellesVendeurs (règles a, b, b bis et prélèvement) ;
//  lot 21 : « contrat » : avis d'échéance qui imprime sa référence de contrat, sa période et ses mensualités (contrôlées sur le
//     texte par api/_compta_base.js) : relié à TOUTES les lignes datées DANS la période imprimée (relecture 4 : aucune marge avant son début) dont
//     le libellé porte la référence en mot entier, au montant (opposé) d'une mensualité, prises par aucune autre pièce ; une
//     ligne visée par deux contrats n'est reliée à aucun. Résultat : ligne = la 1re, lignes = toutes. Alias de libellé : source
//     obligatoire (config) ; vendeur de plusieurs mots = tous ses mots dans le vendeur de la pièce ;
//  lot A-15 : un moyen de paiement (« carte bancaire ») n'est pas une référence de paiement (vendeur non configuré : règles a/b) ;
//     raisons plus précises pour les pièces sans ligne : raisonFine ;
//  lot liens-2026-2 : vendeur payé à l'expédition (config › paiementsGroupes › delai_paiement_jours) : un lien des règles a, b, b bis ou c plus tardif
//     que ce délai (depuis la dernière pièce du groupe) est refusé après tous les liens ; la ligne refusée reste réservée (refusee) ;
//  e. sinon pas de lien, avec la raison. JAMAIS de lien par le montant seul (règle 2 du plan : rien n'est deviné).

import { pieceVerifiee, pieceLueOcr } from './piece-verifiee.js';

export { pieceVerifiee, pieceLueOcr };
export const VERSION_JOINDRE = 'joindre-8';
/** lot 19 : ligne passée entre −2 et +4 jours de la date de prélèvement imprimée sur la pièce */
export const PRELEVE_AVANT_J = 2;
export const PRELEVE_APRES_J = 4;
/** lot 17 : fenêtre d'une facture mensuelle (prélèvement dans le mois qui suit) */
export const MENSUEL_J = 35;
export const AVANT_J = 10;
export const APRES_J = 60;
const AUCUNE_LIGNE = 'aucune ligne au montant dans la fenêtre de dates';
const REF_AUCUNE_LIGNE = 'référence de paiement : aucune ligne du vendeur à la somme des pièces';
const REF_NON_CONFIGUREE = 'référence de paiement : vendeur absent de config/classement.json › paiementsGroupes';
/** lot 18 : un avis d'impôt est prélevé jusqu'à 90 jours après sa date (taxe foncière : avis début août, prélèvement fin octobre) */
export const APRES_AVIS_J = 90;
/** lot 18 : délai après la date d'une pièce au-delà duquel son paiement n'est plus cherché */
export const apresDe = (/** @type {any} */ p) => (p && p.type === 'avis-impot' ? APRES_AVIS_J : APRES_J);
const suffixe = (/** @type {any} */ p, /** @type {string} */ r) => (pieceLueOcr(p) ? `${r}+ocr` : r);
/** types de pièce dont le montant est une dépense (positif) ; un avoir est négatif */
export const TYPES_DEPENSE = ['facture', 'ticket', 'appel-fonds', 'avis-impot'];
export const MOTS_VIDES = new Set(['sas', 'sasu', 'sarl', 'eurl', 'sci', 'snc', 'ste', 'societe', 'ets', 'etablissements', 'cie', 'compagnie',
  'les', 'des', 'del', 'den', 'der', 'die', 'the', 'and', 'pour', 'par', 'sur', 'aux', 'avec', 'chez', 'une', 'ltd', 'inc', 'llc', 'gmbh',
  'france', 'europe', 'group', 'groupe', 'services', 'service', 'www', 'com', 'net', 'org', 'facture', 'factures', 'client', 'clients']);

/** texte sans accents, en minuscules, ponctuation en espaces @param {any} s */
export const net = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** mots du vendeur : 3 lettres ou plus, mots vides retirés @param {any} v */
export const motsDuVendeur = (v) => [...new Set(net(v).split(' ').filter((m) => m.length >= 3 && /[a-z]/.test(m) && !MOTS_VIDES.has(m)))];
const jour = (/** @type {string} */ d) => Date.parse(`${String(d).slice(0, 10)}T12:00:00Z`) / 864e5;
const dateOk = (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(String(d || '')) && Number.isFinite(jour(d));
/** un mot au début d'un mot du libellé */
// lot 21 (relecture 1, MOYEN) : un mot qui finit par un chiffre (« sdc 144 ») est cherché en mot entier (jamais « sdc 1447 »)
export const vendeurDans = (/** @type {string[]} */ mots, /** @type {any} */ libelle) => { const l = ` ${net(libelle)} `; return mots.some((m) => l.includes(/[0-9]$/.test(m) ? ` ${m} ` : ` ${m}`)); };
const dateLigne = (/** @type {any} */ l) => l.date_achat || l.date;
const dansFenetre = (/** @type {any} */ l, /** @type {string} */ debut, /** @type {string} */ fin, apres = APRES_J) => { const j = jour(dateLigne(l)); return j >= jour(debut) - AVANT_J && j <= jour(fin) + apres; };
const parDate = (/** @type {any} */ a, /** @type {any} */ b, /** @type {(x: any) => string} */ d) => jour(d(a)) - jour(d(b)) || String(a.id ?? a.cle).localeCompare(String(b.id ?? b.cle));

/** signe de la pièce contraire à son type → raison, sinon null @param {any} p */
export function signeIncoherent(p) {
  if (p.type === 'avoir' && p.montant > 0) return 'avoir au montant positif : signe incohérent';
  if (TYPES_DEPENSE.includes(String(p.type)) && p.montant < 0) return 'dépense au montant négatif : signe incohérent';
  return null;
}

/**
 * lot 19 : libellés de banque des vendeurs (config/classement.json › libellesVendeurs) contrôlés : [{ vendeur, libelle: string[] }] ;
 * lot 21 : entrée sans source (pièce ou libellé où l'écriture est lue, 20 caractères au moins) ignorée
 * @param {any} cfg @returns {{ vendeur: string, libelle: string[] }[]}
 */
export function libellesVendeurs(cfg) {
  return (Array.isArray(cfg) ? cfg : []).filter((x) => x && typeof x.vendeur === 'string' && net(x.vendeur) && Array.isArray(x.libelle)
    && typeof x.source === 'string' && x.source.trim().length >= 20)
    .map((x) => ({ vendeur: net(x.vendeur), libelle: x.libelle.map(net).filter((m) => m.length >= 3) })).filter((x) => x.libelle.length);
}

/** mots cherchés dans un libellé de banque pour un vendeur @param {any} alias config/classement.json › libellesVendeurs */
export function motsDeBanque(alias) {
  // lot 19 : mots du libellé de banque d'un vendeur écrit autrement que son nom (config/classement.json › libellesVendeurs)
  const al = libellesVendeurs(alias);
  // lot 21 : vendeur de l'alias en plusieurs mots (« gerant essai ») : tous ses mots parmi ceux du vendeur de la pièce
  const avec = (/** @type {string[]} */ mots) => [...mots, ...al.filter((a) => mots.includes(a.vendeur)
    || (motsDuVendeur(a.vendeur).length > 0 && motsDuVendeur(a.vendeur).every((m) => mots.includes(m)))).flatMap((a) => a.libelle)];
  // relecture 1 (MINEUR) : un vendeur écrit avec son libellé de banque (« Electricité de France ») rejoint le groupe de son nom (« EDF »)
  const motsCles = (/** @type {any} */ v) => { const n = ` ${net(v)} `, a = al.find((x) => x.libelle.some((l) => n.includes(` ${l} `)));
    return a ? [a.vendeur] : motsDuVendeur(v); };
  return { avec, motsCles };
}

/**
 * Paiements groupés de la config (config/classement.json › paiementsGroupes) contrôlés : [{ vendeur, libelle: string[], delai }]
 * delai (lot liens-2026-2) : jours entiers entre la pièce et son paiement, null si absent ou illisible (aucun refus)
 * @param {any} cfg @returns {{ vendeur: string, libelle: string[], delai: number | null }[]}
 */
export function paiementsGroupes(cfg) {
  return (Array.isArray(cfg) ? cfg : []).filter((x) => x && typeof x.vendeur === 'string' && net(x.vendeur) && Array.isArray(x.libelle))
    .map((x) => ({ vendeur: net(x.vendeur), libelle: x.libelle.map(net).filter((m) => m.length >= 3), delai: Number.isInteger(x.delai_paiement_jours) && x.delai_paiement_jours > 0 ? x.delai_paiement_jours : null }));
}

/**
 * délai de paiement d'un vendeur payé à l'expédition, null sans délai écrit ; vendeur écrit sous son nom ou comme à la banque (› libelle)
 * @param {{ vendeur: string, libelle: string[], delai: number | null }[]} pg @param {any} vendeur
 */
export const delaiDuVendeur = (pg, vendeur) => pg.find((c) => c.delai !== null && (motsDuVendeur(vendeur).includes(c.vendeur) || vendeurDans(c.libelle, vendeur)))?.delai ?? null;

/**
 * lot liens-2026-2 : liens trop tardifs refusés, une fois tous les liens faits (aucune nouvelle recherche). Règles « unique », « abonnement » et
 * « mensuel » : dépenses seulement ; un lien trop tardif fait tomber tout le groupe (même vendeur, même montant : paires peut-être décalées).
 * « ref_paiement » : toutes les pièces de la ligne tombent ensemble, avoirs compris ; délai compté depuis la dernière dépense, jamais depuis un avoir ;
 * ligne d'avoirs seuls ou de somme nulle ou négative : exemptée. Jamais « prelevement » ni « contrat ». refusee = ligne réservée.
 * @param {Map<string, any>} res @param {any[]} utiles @param {any[]} ls @param {{ vendeur: string, libelle: string[], delai: number | null }[]} pg @param {(v: any) => string[]} motsCles
 */
function refuserTardifs(res, utiles, ls, pg, motsCles) {
  const parId = new Map(ls.map((l) => [l.id, l])), /** @type {Map<string, { p: any, ligne: string, delai: number | null }[]>} */ groupes = new Map();
  for (const p of utiles) {
    const x = res.get(p.cle), regle = String((x && x.regle) || '').replace(/\+ocr$/, ''), delai = delaiDuVendeur(pg, p.vendeur);
    if (!x || !x.ligne || !(regle === 'ref_paiement' || (['unique', 'abonnement', 'mensuel'].includes(regle) && p.montant > 0 && delai !== null))) continue;
    const k = regle === 'ref_paiement' ? `ligne|${x.ligne}` : `groupe|${[...motsCles(p.vendeur)].sort().join(' ')}|${p.montant}`;
    groupes.set(k, [...(groupes.get(k) || []), { p, ligne: x.ligne, delai }]);
  }
  for (const g of groupes.values()) {
    const delais = /** @type {number[]} */ (g.map((e) => e.delai).filter((d) => d !== null)), depenses = g.filter((e) => e.p.montant > 0);
    if (!delais.length || g.reduce((s, e) => s + e.p.montant, 0) <= 0) continue;
    const delai = Math.min(...delais), derniere = (/** @type {string} */ ligne) => Math.max(...depenses.filter((e) => e.ligne === ligne).map((e) => jour(e.p.date)));
    if (!depenses.some((e) => jour(dateLigne(parId.get(e.ligne))) - derniere(e.ligne) > delai)) continue;
    for (const { p, ligne } of g) res.set(p.cle, { piece: p.cle, ligne: null, regle: null, raison: `paiement trouvé trop tard : plus de ${delai} jours après la pièce, délai de ce vendeur (ou d’une pièce du même vendeur au même montant)`, refusee: ligne });
  }
}

/** raisons d'une pièce dont le paiement est attendu après les lignes lues : reprises pour l'année suivante (pieces-reportees.js) */
export const AU_DELA = 'fenêtre de paiement au-delà de la dernière ligne lue de l’année', APRES_LA_FIN = 'paiement attendu après la fin des lignes lues de l’année';
/** lot A-15 : types de papier qui ne demandent aucun paiement (la dépense a sa propre facture ou sa ligne de prêt) */
export const TYPES_SANS_DEMANDE = ['devis', 'attestation', 'tableau-pret'];
/** lot A-15 : mots d'un moyen de paiement : « carte bancaire », « cb sans contact » ne sont pas des références de paiement */
const MOYENS = new Set(['carte', 'bancaire', 'bleue', 'cartes', 'bancaires', 'credit', 'comptant', 'nfc', 'espece', 'cb', 'sans', 'contact', 'especes', 'cheque', 'virement', 'prelevement', 'paiement', 'par', 'visa', 'mastercard', 'paypal', 'sepa', 'tip', 'en', 'ligne']);
/** « référence » qui n'est qu'un moyen de paiement @param {any} r */
const moyenSeul = (r) => net(r).split(' ').every((m) => MOYENS.has(m));
/**
 * lot A-15 : plateformes qui retiennent leur commission sur les versements (config/classement.json › retenuesVersements, source obligatoire) :
 * leur facture n'a pas de paiement séparé en banque @param {any} cfg @returns {string[]}
 */
export const retenuesVersements = (cfg) => (Array.isArray(cfg) ? cfg : []).filter((x) => x && typeof x.vendeur === 'string' && net(x.vendeur) && typeof x.source === 'string' && x.source.trim().length >= 20).map((x) => net(x.vendeur));
/**
 * lot A-15 : raison plus précise d'une pièce restée sans ligne (jamais un lien, jamais une raison « ambigu » ou « montant » remplacée)
 * @param {any} p @param {string} raison @param {number} fin dernier jour des lignes lues @param {string[]} retenues vendeurs › retenuesVersements
 */
function raisonFine(p, raison, fin, retenues) {
  const aucune = raison === AUCUNE_LIGNE || raison === REF_AUCUNE_LIGNE, preleve = raison.startsWith('prélèvement imprimé') && raison.includes(' : aucune ligne du vendeur à ');
  if (TYPES_SANS_DEMANDE.includes(String(p.type)) && (aucune || raison === REF_NON_CONFIGUREE)) return 'document sans demande de paiement (devis, attestation ou tableau de prêt)';
  if (aucune && p.type === 'facture' && retenues.some((v) => motsDuVendeur(p.vendeur).includes(v))) return 'commission retenue par la plateforme sur ses versements : aucun paiement séparé en banque';
  if ((aucune && jour(p.date) + apresDe(p) > fin) || (preleve && jour(p.preleve_le) + PRELEVE_APRES_J > fin)) return AU_DELA;
  return raison;
}

/**
 * @param {{ cle: string, type?: any, vendeur?: any, date?: any, montant?: any, ref_paiement?: any, montant_verifie?: any }[]} pieces
 * @param {{ id: string, compte?: string, date: string, date_achat?: string, montant: number, libelle: string }[]} lignes
 * @param {{ groupes?: any, alias?: any, retenues?: any }} [o] groupes = config/classement.json › paiementsGroupes (sans config : règle c non appliquée) ; alias = › libellesVendeurs (lot 19) ; retenues = › retenuesVersements (lot A-15)
 * @returns {{ piece: string, ligne: string|null, lignes?: string[], regle: string|null, raison: string|null, refusee?: string }[]} un résultat par pièce, dans l'ordre reçu
 */
export function joindre(pieces, lignes, { groupes = [], alias = [], retenues = [] } = {}) {
  const plateformes = retenuesVersements(retenues);
  const ls = (lignes || []).filter((l) => l && Number.isInteger(l.montant) && dateOk(dateLigne(l)));
  const pg = paiementsGroupes(groupes);
  const { avec, motsCles } = motsDeBanque(alias);
  const prises = new Set();
  /** @type {Map<string, { piece: string, ligne: string|null, lignes?: string[], regle: string|null, raison: string|null }>} */ const res = new Map();
  const sans = (/** @type {any} */ p, /** @type {string} */ raison) => res.set(p.cle, { piece: p.cle, ligne: null, regle: null, raison });
  // pièces écartées de tout lien
  /** @type {any[]} */ const utiles = [];
  for (const p of pieces) {
    if (!(Number.isInteger(p.montant) && p.montant !== 0 && dateOk(p.date))) sans(p, 'montant ou date manquant');
    else if (!pieceVerifiee(p) && !pieceLueOcr(p)) sans(p, 'montant non vérifié sur le texte');
    else if (signeIncoherent(p)) sans(p, /** @type {string} */ (signeIncoherent(p)));
    else utiles.push(p);
  }
  // lot 21 : contrats à échéances mensuelles (référence, période et mensualités contrôlées sur le texte de la pièce)
  // relecture 3 (MOYEN) : seule une pièce de dépense (montant positif, jamais un avoir) prouve des débits
  const estContrat = (/** @type {any} */ p) => p.montant > 0 && p.type !== 'avoir' && typeof p.ref_contrat === 'string' && p.ref_contrat.length >= 5 && dateOk(p.periode_du) && dateOk(p.periode_au)
    && Array.isArray(p.mensualites) && p.mensualites.length > 0 && p.mensualites.every((m) => Number.isInteger(m) && m > 0);
  /** @type {Map<any, any[]>} */ const parContrat = new Map();
  for (const p of utiles) {
    if (!estContrat(p)) continue;
    const ref = new RegExp(`(?:^| )${net(p.ref_contrat)}(?: |$)`);
    // relecture 1 (MOYEN) : référence de moins de 8 caractères = vendeur (ou son alias) aussi dans le libellé ; période de 366 jours au plus
    const court = net(p.ref_contrat).length < 8, motsV = avec(motsCles(p.vendeur));
    if (jour(p.periode_au) - jour(p.periode_du) > 366) { sans(p, `contrat ${p.ref_contrat} : période de plus de 366 jours`); continue; }
    parContrat.set(p, ls.filter((l) => { const j = jour(dateLigne(l));
      return p.mensualites.includes(-l.montant) && j >= jour(p.periode_du) && j <= jour(p.periode_au) && ref.test(net(l.libelle))
        && (!court || vendeurDans(motsV, l.libelle)); }));
  }
  /** @type {Map<string, number>} */ const parLigneContrat = new Map();
  for (const c of parContrat.values()) for (const l of c) parLigneContrat.set(l.id, (parLigneContrat.get(l.id) || 0) + 1);
  for (const [p, c] of parContrat) {
    if (c.some((l) => (parLigneContrat.get(l.id) || 0) > 1)) { sans(p, `ambigu : contrat ${p.ref_contrat} : une ligne visée par plusieurs contrats`); continue; }
    if (!c.length) { sans(p, `contrat ${p.ref_contrat} : aucune ligne portant la référence au montant d’une mensualité dans la période ${p.periode_du} → ${p.periode_au}`); continue; }
    // relecture 2 (MOYEN) : l'avis ne prouve que ses échéances : lignes au plus une par mois de la période, somme au plus le montant de la pièce
    const mois = Math.max(1, Math.round((jour(p.periode_au) - jour(p.periode_du) + 1) / 30.44)), somme = -c.reduce((t, l) => t + l.montant, 0);
    // relecture 5 (MOYEN) : deux lignes du même mois du calendrier (rejet puis nouvelle présentation…) : ambigu
    const moisVus = c.map((l) => String(dateLigne(l)).slice(0, 7));
    if (c.length > mois || somme > Math.abs(p.montant) || new Set(moisVus).size !== moisVus.length) { sans(p, `ambigu : contrat ${p.ref_contrat} : ${c.length} ligne(s) pour ${mois} mois : deux lignes dans un même mois, trop de lignes ou somme au-delà du montant de la pièce`); continue; }
    const tri = [...c].sort((a, b) => parDate(a, b, dateLigne));
    for (const l of tri) prises.add(l.id);
    res.set(p.cle, { piece: p.cle, ligne: tri[0].id, lignes: tri.map((l) => l.id), regle: suffixe(p, 'contrat'), raison: null });
  }
  // c. références de paiement : somme des pièces du groupe → une seule ligne du vendeur configuré
  /** @type {Map<string, any[]>} */ const refs = new Map();
  for (const p of utiles) if (!res.has(p.cle) && String(p.ref_paiement || '').trim()) { const k = net(p.ref_paiement); refs.set(k, [...(refs.get(k) || []), p]); }
  // c bis (relecture lot 17, GRAVE) : nombre de pièces d'une référence compté sur TOUTES les pièces reçues (OCR seul compris)
  /** @type {Map<string, number>} */ const nbRef = new Map();
  for (const p of pieces) if (String(p.ref_paiement || '').trim()) { const k = net(p.ref_paiement); nbRef.set(k, (nbRef.get(k) || 0) + 1); }
  for (const g of [...refs.values()].sort((a, b) => Math.min(...a.map((p) => jour(p.date))) - Math.min(...b.map((p) => jour(p.date))))) {
    const conf = pg.find((c) => g.every((p) => motsDuVendeur(p.vendeur).includes(c.vendeur)));
    if (!conf && (nbRef.get(net(g[0].ref_paiement)) === 1 || moyenSeul(g[0].ref_paiement))) continue; // c bis : règles a/b ; lot A-15 : moyen de paiement
    if (!conf) { for (const p of g) sans(p, REF_NON_CONFIGUREE); continue; }
    const somme = g.reduce((s, p) => s + p.montant, 0), dates = g.map((p) => String(p.date)).sort();
    const mots = [...new Set([...g.flatMap((p) => motsDuVendeur(p.vendeur)), ...conf.libelle])];
    const c = ls.filter((l) => !prises.has(l.id) && l.montant === -somme && vendeurDans(mots, l.libelle) && dansFenetre(l, dates[0], dates[dates.length - 1], Math.max(...g.map(apresDe))));
    if (c.length !== 1) { for (const p of g) sans(p, c.length ? `ambigu : ${c.length} lignes possibles pour la référence de paiement` : REF_AUCUNE_LIGNE); continue; }
    prises.add(c[0].id);
    for (const p of g) res.set(p.cle, { piece: p.cle, ligne: c[0].id, regle: suffixe(p, 'ref_paiement'), raison: null });
  }
  // lot 19 : prélèvement imprimé sur la pièce (« prélevé le », « net à prélever ») : ligne du vendeur à ce montant, passée entre
  // −2 et +4 jours de cette date ; reliée seulement si cette ligne n'est candidate d'aucune autre pièce (avec ou sans date de
  // prélèvement : même vendeur, ligne dans sa fenêtre, au montant de la pièce ou de son prélèvement)
  const aPayer = (/** @type {any} */ p) => (Number.isInteger(p.montant_preleve) && p.montant_preleve > 0 ? p.montant_preleve : p.montant);
  /** @type {Map<any, any[]>} */ const parPre = new Map();
  for (const p of utiles) {
    if (res.has(p.cle) || !dateOk(p.preleve_le) || p.montant <= 0) continue;
    const mots = avec(motsCles(p.vendeur));
    if (!mots.length) continue;
    parPre.set(p, ls.filter((l) => { const j = jour(String(l.date)) - jour(p.preleve_le);
      return !prises.has(l.id) && l.montant === -aPayer(p) && vendeurDans(mots, l.libelle) && j >= -PRELEVE_AVANT_J && j <= PRELEVE_APRES_J; }));
  }
  /** @type {Map<string, number>} */ const visees = new Map();
  for (const c of parPre.values()) for (const l of c) visees.set(l.id, (visees.get(l.id) || 0) + 1);
  // relecture 1 (MINEUR) : toutes les pièces non reliées comptent, écartées comprises (OCR non retrouvé, signe…)
  const concurrente = (/** @type {any} */ l, /** @type {any} */ p) => pieces.some((q) => q !== p && !parPre.has(q) && !(res.get(q.cle) || {}).ligne
    && Number.isInteger(q.montant) && dateOk(q.date) && Math.abs(l.montant) === Math.abs(aPayer(q))
    && vendeurDans(avec(motsCles(q.vendeur)), l.libelle) && dansFenetre(l, q.date, q.date, apresDe(q)));
  /** @type {Set<string>} */ const bloques = new Set();
  for (const [p, c] of parPre) {
    if (c.length === 1 && visees.get(c[0].id) === 1 && !concurrente(c[0], p)) {
      prises.add(c[0].id); res.set(p.cle, { piece: p.cle, ligne: c[0].id, regle: suffixe(p, 'prelevement'), raison: null }); continue;
    }
    // relecture 1 (GRAVE) : une pièce à la date de prélèvement imprimée n'est jamais reliée à une autre ligne ; les autres pièces
    // de son vendeur au même montant restent « ambigu » (la ligne qui lui manque pourrait être prise par elles)
    sans(p, `prélèvement imprimé le ${p.preleve_le} : ${c.length ? 'ligne visée aussi par une autre pièce' : `aucune ligne du vendeur à ${(aPayer(p) / 100).toFixed(2).replace('.', ',')} € entre −${PRELEVE_AVANT_J} et +${PRELEVE_APRES_J} jours`}`);
    const kv = [...motsCles(p.vendeur)].sort().join(' ');
    bloques.add(`${kv}|${p.montant}`); bloques.add(`${kv}|${aPayer(p)}`);
  }
  // a. et b. groupes « même vendeur, même montant »
  /** @type {Map<string, any[]>} */ const grp = new Map();
  for (const p of utiles) {
    if (res.has(p.cle)) continue;
    const mots = motsCles(p.vendeur);
    if (!mots.length) { sans(p, 'vendeur sans mot utilisable (3 lettres ou plus)'); continue; }
    const k = `${[...mots].sort().join(' ')}|${p.montant}`;
    if (bloques.has(k)) { sans(p, 'ambigu : une pièce du même vendeur au même montant, à la date de prélèvement imprimée, n’a pas sa ligne'); continue; }
    grp.set(k, [...(grp.get(k) || []), p]);
  }
  // lot 18 : début et fin des lignes lues de l'année, PAR COMPTE (date de passage des lignes reçues de ce compte)
  /** @type {Map<string, number>} */ const finCompte = new Map(), debutCompte = new Map();
  for (const l of ls) {
    const j = jour(String(l.date));
    const k = String(l.compte);
    if (!((finCompte.get(k) ?? -Infinity) >= j)) finCompte.set(k, j);
    if (!((debutCompte.get(k) ?? Infinity) <= j)) debutCompte.set(k, j);
  }
  const cands = [...grp.entries()].map(([k, g]) => {
    const tous = [...g].sort((a, b) => parDate(a, b, (x) => x.date)), mots = motsCles(tous[0].vendeur), m = tous[0].montant;
    const apres = Math.max(...tous.map(apresDe));
    const duVendeur = ls.filter((l) => !prises.has(l.id) && l.montant === -m && vendeurDans(avec(mots), l.libelle));
    // lot 18 : une pièce sans AUCUNE ligne du vendeur au montant dans sa fenêtre −10/+60 (+90 avis d'impôt), fenêtre qui dépasse
    // la fin des relevés lus de TOUS les comptes où ce vendeur est payé à ce montant : elle ne compte pas dans le groupe (raison
    // dite). Vendeur jamais vu à ce montant dans la banque : raison ordinaire (« aucune ligne au montant… »). Un paiement manquant
    // AVANT la fin des relevés reste « ambigu ».
    const fin = Math.max(-Infinity, ...duVendeur.map((l) => finCompte.get(String(l.compte)) ?? -Infinity));
    // relecture 3 (GRAVE) : retrait permis seulement si les lignes lues de ces comptes commencent au moins 60 jours avant la 1re
    // pièce (sinon un paiement anticipé de la 1re pièce, dans l'année d'avant, serait invisible et décalerait toutes les paires)
    const debut = Math.max(-Infinity, ...duVendeur.map((l) => debutCompte.get(String(l.compte)) ?? Infinity));
    const couvert = debut <= jour(tous[0].date) - APRES_J;
    const horsFin = !duVendeur.length || !couvert ? [] : tous.filter((p) => jour(p.date) + apresDe(p) > fin
      && !duVendeur.some((l) => { const j = jour(dateLigne(l)) - jour(p.date); return j >= -AVANT_J && j <= apresDe(p); }));
    for (const p of horsFin) sans(p, `${APRES_LA_FIN} sur les comptes de ce vendeur (aucune ligne dans sa fenêtre −${AVANT_J}/+${apresDe(p)} jours)`);
    const ps = tous.filter((p) => !horsFin.includes(p));
    const c = ps.length ? duVendeur.filter((l) => dansFenetre(l, ps[0].date, ps[ps.length - 1].date, apres)).sort((a, b) => parDate(a, b, dateLigne)) : [];
    // relecture 2 du lot 18 (GRAVE) : retrait permis seulement si aucune ligne du vendeur au montant ne reste sans pièce hors de
    // la période du groupe (ex. facture datée du 31 et prélevée le 15 : la ligne de janvier orpheline montre le décalage) ;
    // sinon tout le groupe reste « ambigu »
    if (horsFin.length && duVendeur.some((l) => !c.includes(l))) {
      // relecture 3 (MOYEN) : lignes candidates du groupe bloqué prises sur la période de TOUTES ses pièces (règle d)
      const cTous = duVendeur.filter((l) => dansFenetre(l, tous[0].date, tous[tous.length - 1].date, apres));
      return { k, ps: tous, mots, c: cTous, apres, bloque: `ambigu : ${tous.length} pièce(s) du vendeur au montant ; une ligne du vendeur au montant reste sans pièce hors de la période du groupe` };
    }
    return { k, ps, mots, c, apres, bloque: '' };
  });
  // d. une ligne candidate de deux groupes : aucun des deux n'est relié
  /** @type {Map<string, number>} */ const vues = new Map();
  for (const x of cands) for (const l of x.c) vues.set(l.id, (vues.get(l.id) || 0) + 1);
  for (const { ps, mots, c, apres, bloque } of cands) {
    if (!ps.length) continue;
    if (bloque) { for (const p of ps) sans(p, bloque); continue; }
    if (c.some((l) => (vues.get(l.id) || 0) > 1)) { for (const p of ps) sans(p, 'ambigu : ligne candidate pour plusieurs vendeurs ou montants'); continue; }
    if (!c.length) {
      for (const p of ps) {
        const auMontant = ls.filter((l) => l.montant === -p.montant && dansFenetre(l, p.date, p.date, apres));
        sans(p, !auMontant.length ? AUCUNE_LIGNE
          : !auMontant.some((l) => vendeurDans(avec(mots), l.libelle)) ? 'vendeur absent du libellé des lignes au montant'
            : 'lignes du vendeur au montant déjà prises par d’autres pièces');
      }
      continue;
    }
    if (c.length > ps.length) {
      // b bis : « mensuel » (relecture lot 17 : seulement s'il y a PLUS de lignes que de pièces ; un paiement manquant = ambigu)
      const fen = (/** @type {any} */ p) => c.filter((l) => { const j = jour(dateLigne(l)) - jour(p.date); return j >= -AVANT_J && j <= MENSUEL_J; });
      const parPiece = ps.map((p) => fen(p));
      const nb = /** @type {Map<string, number>} */ (new Map());
      for (const f of parPiece) for (const l of f) nb.set(l.id, (nb.get(l.id) || 0) + 1);
      // relecture 2 du lot 17 (MOYEN) : les pièces écartées (OCR seul, signe, référence) du même vendeur au même montant
      // comptent aussi : une ligne dans leur fenêtre n'est pas « à personne d'autre »
      for (const p of pieces) if (!ps.includes(p) && Number.isInteger(p.montant) && p.montant === ps[0].montant && dateOk(p.date)
        && [...motsCles(p.vendeur)].sort().join(' ') === [...mots].sort().join(' ')) for (const l of fen(p)) nb.set(l.id, (nb.get(l.id) || 0) + 1);
      ps.forEach((p, i) => {
        const f = parPiece[i];
        if (f.length === 1 && nb.get(f[0].id) === 1) { prises.add(f[0].id); res.set(p.cle, { piece: p.cle, ligne: f[0].id, regle: suffixe(p, 'mensuel'), raison: null }); }
        else sans(p, `ambigu : ${ps.length} pièce(s) du vendeur au montant pour ${c.length} ligne(s) candidate(s) sur la période ; ${f.length} ligne(s) dans la fenêtre −${AVANT_J}/+${MENSUEL_J} jours de la pièce`);
      });
      continue;
    }
    if (c.length !== ps.length) { for (const p of ps) sans(p, `ambigu : ${ps.length} pièce(s) du vendeur au montant pour ${c.length} ligne(s) candidate(s) sur la période`); continue; }
    if (!ps.every((p, i) => dansFenetre(c[i], p.date, p.date, apresDe(p)))) { for (const p of ps) sans(p, `ambigu : une paire pièce ↔ ligne (dans l’ordre des dates) sort de la fenêtre −${AVANT_J}/+${APRES_J} jours (+${APRES_AVIS_J} pour un avis d’impôt) de sa pièce`); continue; }
    ps.forEach((p, i) => { prises.add(c[i].id); res.set(p.cle, { piece: p.cle, ligne: c[i].id, regle: suffixe(p, ps.length === 1 ? 'unique' : 'abonnement'), raison: null }); });
  }
  refuserTardifs(res, utiles, ls, pg, motsCles);
  const fin = Math.max(-Infinity, ...ls.map((l) => jour(String(l.date))));
  return pieces.map((p) => { const r = /** @type {any} */ (res.get(p.cle)); return r.raison ? { ...r, raison: raisonFine(p, r.raison, ls.length ? fin : Infinity, plateformes) } : r; });
}
