// Lot 20 (plan de reconstruction, étape 6 : « chaque débit qui attend une pièce a son verdict et sa raison ») : fonction pure,
// sans IA, sans réseau. Lignes : base-banque (robot « Classement ») ; liens : base-liens (compta/preuves/joindre.js) ; pièces :
// base-pieces de tous les domaines. Une ligne « pièce attendue » (type piece) reçoit UN verdict :
//  - « reliee »    : au moins une pièce du domaine LMNP reliée à la ligne, aucune d'un autre domaine ;
//  - « perso »     : seulement des pièces d'un autre domaine (perso, société) reliées : dépense hors LMNP prouvée par sa pièce ;
//  - « annule »    : achat puis remboursement sur le même compte (compte lu), au même montant, 10 jours au plus après, les deux
//                    libellés portant le MÊME marchand (relecture 1, GRAVE : mots du libellé identiques une fois retirés les
//                    mots de carte, de remboursement, les dates et les numéros ; un seul mot commun ne suffit pas), chacun
//                    l'unique contrepartie de l'autre, aucun des deux relié à une pièce ni virement : solde nul, rien à
//                    justifier (les deux lignes sont imprimées sur le relevé) ;
//                    lot achat-rembourse-1 (règle lmnp-achat-rembourse) : au-delà de 10 jours, ou achat relié à sa facture,
//                    seulement un achat PAYÉ PAR CARTE, remboursé dans le délai de la configuration (achatsRembourses) ;
//  - « a-prouver » : sinon, avec la raison (pièce au montant non reliée et la raison du lien manqué, ou aucune pièce au montant).
// « Payé par un gérant » attend le lot 3 du plan (comptes rendus des gérants rangés en faits) : non produit ici.
import { createRequire } from 'node:module';
import { net, apresDe, AVANT_J, APRES_J, APRES_AVIS_J, PRELEVE_AVANT_J, PRELEVE_APRES_J } from './joindre.js';
import { jugerParContrat } from './contrat-loyer.js';
import { pieceVerifiee, pieceLueOcr } from './piece-verifiee.js';

// verdicts-2 (lot A-16) : champs ajoutés pour le jeu « classement » : montant_ocr et biens (reliee), domaines (reliee, perso),
// contrepartie (annule) ; un seul calcul : le classement lit ces champs, jamais les pièces
// verdicts-3 (lot A26c) : les lignes classées « lmnp » sont jugées aussi (règle 4 : document ET banque)
// verdicts-4 (lot A26d) : une ligne sans pièce reliée, classée par une règle liée à un contrat, est jugée sur ce contrat
// verdicts-5 (lot A26h) : contrat de nature « attestation » : ligne reliée à UN débit attesté (dates du tableau, fenêtre de 4 jours)
// verdicts-6 (lot achat-rembourse-1) : achat par carte remboursé après plus de 10 jours, ou relié à sa facture : « annule »
// un sens nouveau = un mot de verdict nouveau, jamais un ancien champ détourné : la liste des dépenses sans justificatif lit aussi les
// verdicts d'une autre version (classement-verdicts.js) et ne contrôle que leur forme
export const VERSION_VERDICTS = 'verdicts-6';
/** types de ligne jugés : pièce attendue, et charge ou recette classée LMNP par sa règle (lot A26c) */
export const TYPES_JUGES = ['piece', 'lmnp'];
export const VERDICTS = ['reliee', 'perso', 'annule', 'a-prouver'];
export const ANNULE_J = 10;
/** lot g4-verdicts-1 : textes fixes du juge, lus par compta/preuves/causes-pieces.js (code de cause), jamais recopiés ailleurs */
export const AUCUNE_PIECE = 'aucune pièce rangée au montant', LIGNE_ILLISIBLE = 'montant ou date de la ligne illisible', DOMAINES = 'pièces de domaines différents reliées à la ligne';
/** lot achat-rembourse-1 : réglages déjà choisis (délai de retour, libellés qui cachent le vendeur, comptes sans mode de paiement) */
const req = createRequire(import.meta.url);
const CFG = req('../../config/journal-entites.json').lmnp, CACHES = CFG.sans_justificatif.beneficiaire_inconnu;
export const REGLAGE_REMBOURSES = { delai: CFG.comptes_pieces.delai_remboursement_jours, mots: CACHES.mots, comptesSansMode: CACHES.comptes_sans_mode };
/** mots qui ne désignent pas un marchand (carte, prélèvement, virement…) */
const GENERIQUES = new Set(['carte', 'rembt', 'remb', 'remboursement', 'commerce', 'electronique', 'mastercard', 'achat', 'avoir', 'suite']);
const jour = (/** @type {string} */ d) => Date.parse(`${String(d).slice(0, 10)}T12:00:00Z`) / 864e5;
/** marchand écrit sur la ligne : mots du libellé (3 lettres ou plus), mots de carte et de remboursement, dates et numéros retirés */
const marchand = (/** @type {any} */ l) => [...new Set(net(l.libelle).split(' ').filter((m) => m.length >= 3 && /^[a-z]+$/.test(m) && !GENERIQUES.has(m) && !/^x\d/.test(m)))].sort().join(' ');
/** nom entier : comme marchand(), mais les mots courts et les mots à chiffres sont gardés (« H&M » n'est pas « C&A ») ; seuls le numéro de carte et la date jj/mm partent */
const nomEntier = (/** @type {any} */ l) => net(String(l.libelle ?? '').replace(/\b\d\d\/\d\d\b/g, ' ')).split(' ').filter((m) => m && !GENERIQUES.has(m) && !/^x\d/.test(m)).sort().join(' ');
const virement = (/** @type {any} */ l) => /\bvir(ement|t|s)?\b/.test(net(l.libelle));
/** ligne reconnue payée par carte : mot « carte » au libellé, ou date d'achat valide lue sur le relevé de la carte ; jamais un prélèvement */
const parCarte = (/** @type {any} */ l) => { const n = net(l.libelle); return !/\b(prlv|prelevements?)\b/.test(n) && (/\bcartes?\b/.test(n) || (/^\d{4}-\d\d-\d\d$/.test(String(l.date_achat ?? '')) && jour(l.date_achat) <= jour(l.date))); };
const euros = (/** @type {number} */ c) => `${(Math.abs(c) / 100).toFixed(2).replace('.', ',')} €`;
/** lot attente-ocr-1 : liens de joindre.js où un seul débit répond à une seule pièce (jamais abonnement, mensuel ou référence de paiement) */
const LIENS_SURS = ['unique+ocr', 'prelevement+ocr', 'contrat+ocr'], CONTRATS = ['contrat', 'contrat+ocr'];
const mensualite = (/** @type {any} */ p, /** @type {number} */ du) => Array.isArray(p.mensualites) && p.mensualites.includes(du);
/** pièce sans ligne que ce débit pourrait payer : même montant (entier, prélevé ou mensualité) ; date ou période illisible = oui, par prudence */
function rivale(/** @type {any} */ q, /** @type {any} */ l) {
  const du = -l.montant, le = jour(l.date_achat || l.date), entre = (/** @type {any} */ d, /** @type {number} */ avant, /** @type {number} */ apres) => { const j = le - jour(String(d)); return j >= -avant && j <= apres; };
  const illisible = (/** @type {any} */ d) => !d || Number.isNaN(jour(String(d)));
  if (mensualite(q, du) && (illisible(q.periode_du) || illisible(q.periode_au) || (le >= jour(String(q.periode_du)) && le <= jour(String(q.periode_au))))) return true;
  if (q.montant !== du && q.montant_preleve !== du) return false;
  return illisible(q.date) || entre(q.date, AVANT_J, apresDe(q)) || (!illisible(q.preleve_le) && entre(q.preleve_le, PRELEVE_AVANT_J, PRELEVE_APRES_J));
}
/**
 * champs ajoutés au verdict « reliee » d'un débit payé pour UNE pièce : ocr_confirme_banque (montant lu par OCR, égal au centime au débit, sans
 * rivale) et echeance (débit = mensualité imprimée d'un contrat) ; absents sinon
 * @param {any} l @param {any[]} ps @param {string | null | undefined} regle règle du lien @param {any[]} pieces @param {Set<string>} payees pièces qui ont leur ligne
 */
function confirmeBanque(l, ps, regle, pieces, payees) {
  const p = ps[0], du = -l.montant;
  if (ps.length !== 1 || !(du > 0) || !Number.isInteger(p.montant) || p.montant <= 0) return {};
  const echeance = CONTRATS.includes(String(regle)) && mensualite(p, du);
  const sure = pieceLueOcr(p) && LIENS_SURS.includes(String(regle)) && (CONTRATS.includes(String(regle)) ? echeance : p.montant === du)
    && !pieces.some((q) => q && q !== p && q.cle !== p.cle && !payees.has(q.cle) && rivale(q, l));
  return { ...(sure ? { ocr_confirme_banque: true } : {}), ...(echeance ? { echeance: true } : {}) };
}
const decrit = (/** @type {any} */ p) => `${p.vendeur} du ${p.date} (${euros(p.montant)})`;

/**
 * Règle lmnp-achat-rembourse : achats par carte remboursés en entier par le même marchand, chacun seule contrepartie de l'autre.
 * @param {any[]} libres lignes lisibles qu'aucun couple n'a encore prises, reliées ou non, de tout classement
 * @param {Map<string, any[]>} versLigne pièces reliées à chaque ligne @param {Record<string, any>} contrats
 * @param {{ delai: number, mots: string[], comptesSansMode: string[] } | null} reglage absent ou faux : aucun couple
 * @returns {Map<any, any>} ligne → sa contrepartie, dans les deux sens
 */
function achatsRembourses(libres, versLigne, contrats, reglage) {
  /** @type {Map<any, any>} */ const couples = new Map();
  if (!reglage || !Number.isInteger(reglage.delai) || reglage.delai <= 0 || !Array.isArray(reglage.mots) || !Array.isArray(reglage.comptesSansMode)) return couples;
  const cache = reglage.mots.map((m) => ` ${net(m)} `);
  const permise = (/** @type {any} */ l) => l.compte && !reglage.comptesSansMode.includes(l.compte) && ['piece', 'perso'].includes(String(l.type)) && marchand(l) && parCarte(l) && !virement(l)
    && !cache.some((m) => ` ${net(l.libelle)} `.includes(m)) && !(l.regle && Object.prototype.hasOwnProperty.call(contrats || {}, l.regle));
  const le = (/** @type {any} */ l) => (/^\d{4}-\d\d-\d\d$/.test(String(l.date_achat ?? '')) && jour(l.date_achat) <= jour(l.date) ? jour(l.date_achat) : jour(l.date));
  const enFace = (/** @type {any} */ l) => libres.filter((m) => m !== l && m.compte === l.compte && m.montant === -l.montant && marchand(m) === marchand(l)
    && (() => { const [d, c] = l.montant < 0 ? [l, m] : [m, l]; const j = le(c) - le(d); return j >= 0 && j <= reglage.delai; })());
  for (const d of libres) {
    if (d.montant >= 0 || !permise(d) || (versLigne.get(d.id) || []).some((p) => p.domaine !== 'lmnp')) continue;
    const c = enFace(d);
    if (c.length !== 1 || nomEntier(c[0]) !== nomEntier(d) || !permise(c[0]) || versLigne.has(c[0].id) || enFace(c[0]).length !== 1 || (d.type !== 'piece' && c[0].type !== 'piece')) continue;
    couples.set(d, c[0]).set(c[0], d);
  }
  return couples;
}

/**
 * @param {{ id: string, compte?: string, date: string, date_achat?: string, montant: number, libelle: string, type?: string|null, regle?: string|null }[]} lignes
 * @param {{ piece: string, ligne: string|null, lignes?: string[], regle?: string|null, raison?: string|null, refusee?: string }[]} liens
 * @param {{ cle: string, domaine?: string, vendeur?: any, date?: any, montant?: any, type?: any }[]} pieces
 * @param {Record<string, any>} [contrats] lot A26d : règle → contrat de loyer (api/_compta_contrats.js)
 * @param {{ delai: number, mots: string[], comptesSansMode: string[] } | null} [reglage] lot achat-rembourse-1 : délai de remboursement et libellés refusés (configuration) ; absent : règle à 10 jours seule
 * @param {Map<string, any>} [rendus] lot virements-2026-1 : débit → crédit de la banque qui l'annule ou le rejette (virements-internes.js › virementsRendus)
 * @returns {{ version: string, compte: Record<string, number>, verdicts: { ligne: string, verdict: string, raison: string, pieces: string[] }[] }}
 */
export function jugerLignes(lignes, liens, pieces, contrats = {}, reglage = null, rendus = new Map()) {
  const lisible = (/** @type {any} */ l) => l && Number.isInteger(l.montant) && !Number.isNaN(jour(l.date));
  const ls = (lignes || []).filter(lisible);
  const pc = new Map((pieces || []).map((p) => [p.cle, p]));
  /** @type {Map<string, any[]>} */ const versLigne = new Map();
  // lot 21 : un contrat relié à plusieurs lignes (lignes) compte pour chacune
  for (const x of liens || []) if (x && x.ligne && pc.has(x.piece)) for (const id of new Set(Array.isArray(x.lignes) && x.lignes.length ? x.lignes : [x.ligne])) versLigne.set(id, [...(versLigne.get(id) || []), pc.get(x.piece)]);
  const regleLien = new Map((liens || []).filter((x) => x && x.ligne).map((x) => [x.piece, x.regle])), payees = new Set(regleLien.keys());
  const raisonLien = new Map((liens || []).filter((x) => x && !x.ligne).map((x) => [x.piece, x.raison || 'non reliée']));
  // lot liens-2026-2 : pièces dont le lien vers la ligne a été refusé (délai) : nommées même si aucune n'est au montant de la ligne (paiement groupé)
  const refusees = (/** @type {any} */ l) => (liens || []).filter((x) => x && !x.ligne && x.refusee === l.id && pc.has(x.piece)).map((x) => /** @type {any} */ (pc.get(x.piece)));
  // achat ↔ remboursement : contreparties possibles d'une ligne (même compte, montant opposé, marchand commun, crédit 0 à 10 jours après)
  const contreparties = (/** @type {any} */ l) => (!l.compte || !marchand(l) ? [] : ls.filter((m) => m !== l && m.compte === l.compte && m.montant === -l.montant && !versLigne.has(m.id) && !virement(m)
    && (() => { const [d, c] = l.montant < 0 ? [l, m] : [m, l]; const j = jour(c.date) - jour(d.date); return j >= 0 && j <= ANNULE_J; })()
    && marchand(m) === marchand(l)));
  /** premier passage (10 jours, sans pièce) : couples figés avant le second @type {Map<any, any>} */ const proches = new Map();
  for (const l of ls) if (TYPES_JUGES.includes(String(l.type)) && !versLigne.has(l.id) && l.montant !== 0 && !virement(l)) {
    const c = contreparties(l);
    if (c.length === 1 && contreparties(c[0]).length === 1 && contreparties(c[0])[0] === l) proches.set(l, c[0]);
  }
  const pris = new Set([...proches].flat()), rembourses = achatsRembourses(ls.filter((l) => !pris.has(l)), versLigne, contrats, reglage);
  // relecture 1 (MOYEN) : une ligne « pièce attendue » illisible a aussi son verdict
  const illisibles = (lignes || []).filter((l) => l && TYPES_JUGES.includes(String(l.type)) && !lisible(l))
    .map((l) => ({ ligne: String(l.id ?? ''), verdict: 'a-prouver', raison: LIGNE_ILLISIBLE, pieces: [] }));
  const verdicts = ls.filter((l) => TYPES_JUGES.includes(String(l.type))).map((l) => {
    const ps = versLigne.get(l.id) || [], face = proches.get(l) || rembourses.get(l);
    if (face) {
      const [d, r] = l.montant < 0 ? [l, face] : [face, l], preuves = versLigne.get(d.id) || [];
      // les pièces de l'achat restent sur sa ligne : la facture est vue comme payée, jamais une dette ni une seconde charge
      return { ligne: l.id, verdict: 'annule', raison: `achat du ${d.date} remboursé le ${r.date} (${euros(l.montant)}, même marchand, même compte) : solde nul${preuves.length ? ` ; pièce${preuves.length > 1 ? 's' : ''} de l'achat : ${preuves.map(decrit).join(' ; ')}` : ''}`, pieces: ps.map((p) => p.cle), contrepartie: face.id };
    }
    if (ps.length) {
      const cles = ps.map((p) => p.cle), autres = ps.filter((p) => p.domaine !== 'lmnp');
      const domaines = [...new Set(ps.map((p) => String(p.domaine)))].sort();
      // A-16 : montant_ocr = au moins une pièce dont le montant n'est lu que par OCR (lot 18), jamais vérifié sur son texte
      if (!autres.length) return { ligne: l.id, verdict: 'reliee', raison: `pièce${ps.length > 1 ? 's' : ''} ${ps.map(decrit).join(' ; ')}`, pieces: cles, montant_ocr: ps.some((p) => !pieceVerifiee(p)), ...confirmeBanque(l, ps, regleLien.get(cles[0]), pieces || [], payees), biens: [...new Set(ps.map((p) => p.bien).filter((b) => b != null && b !== '').map(String))].sort(), domaines };
      if (autres.length === ps.length) return { ligne: l.id, verdict: 'perso', raison: `pièce ${[...new Set(autres.map((p) => p.domaine))].join('/')} : ${ps.map(decrit).join(' ; ')}`, pieces: cles, domaines };
      return { ligne: l.id, verdict: 'a-prouver', raison: `${DOMAINES} (${[...new Set(ps.map((p) => p.domaine))].join(', ')})`, pieces: cles };
    }
    const rendu = rendus.get(l.id);
    // virement_rendu : la contrepartie est une ligne « interne », sans verdict ; anciens verdicts sans ce champ : même sens, version gardée
    if (rendu) return { ligne: l.id, verdict: 'annule', raison: `virement du ${l.date} annulé ou rejeté par la banque le ${rendu.date} (${euros(l.montant)}, même bénéficiaire, même compte) : solde nul`, pieces: [], contrepartie: rendu.id, virement_rendu: true };
    // lot A26d : règle liée à un contrat (aucune pièce reliée) : le contrat seul juge, jamais le chemin des pièces
    if (l.regle && contrats && Object.prototype.hasOwnProperty.call(contrats, l.regle)) return jugerParContrat(l, contrats[l.regle], ls);
    // pièces au montant (signe opposé) dont la fenêtre −10/+60 (+90 avis d'impôt) contient la ligne, non reliées
    const refus = refusees(l), au = (pieces || []).filter((p) => Number.isInteger(p.montant) && p.montant === -l.montant && p.date && raisonLien.has(p.cle) && !refus.includes(p)
      && (() => { const j = jour(l.date_achat || l.date) - jour(String(p.date)); return j >= -AVANT_J && j <= apresDe(p); })()).concat(refus);
    if (au.length) return { ligne: l.id, verdict: 'a-prouver', raison: au.map((p) => `pièce ${decrit(p)} non reliée : ${raisonLien.get(p.cle)}`).join(' ; '), pieces: au.map((p) => p.cle) };
    return { ligne: l.id, verdict: 'a-prouver', raison: `${AUCUNE_PIECE} (date de la ligne entre −${AVANT_J} jours et le délai de paiement de la pièce : +${APRES_J} jours, +${APRES_AVIS_J} pour un avis d’impôt)`, pieces: [] };
  }).concat(illisibles);
  /** @type {Record<string, number>} */ const compte = Object.fromEntries(VERDICTS.map((v) => [v, 0]));
  for (const v of verdicts) compte[v.verdict]++;
  return { version: VERSION_VERDICTS, compte, verdicts };
}
