// Lot papiers-lus-1 (29/12/2026) : lignes restées au compte d'attente dont un papier a été lu et montre une opération hors location, ou
// n'écrit aucun usage locatif : compte de l'exploitant, à prouver, rien déduit (règle config/decisions-compta.json › lmnp-papier-lu-non-deduit).
// Liste en base (clé papiers-lus:<an>), jamais écrite par l'appli. Un crédit n'y entre qu'avec la sortie du même montant qu'il annule, les deux
// ou aucune : jamais une recette ni une charge en trop cachée. Le jugement d'une ligne se fait avant l'écriture, ici, une seule fois.
// Lot pieces-sans-usage-1 (29/12/2026) : second tableau « reliees », lignes déjà reliées à leurs pièces et arrêtées par un doute sur l'usage ; un
// remboursement partiel n'y entre qu'avec sa sortie. La charge gagne toujours ; un motif technique n'ouvre jamais le compte de l'exploitant.
// Pas vus : dépense de l'exercice précédent qu'un crédit de janvier rembourserait ; période imprimée sur la pièce ; remboursement partiel hors de la liste, plus tardif que le délai réglé, sur un compte non suivi, ou rangé par une règle (loyer, prêt, virement) ; la nature écrite dans la liste est lue à la main.
// Lot attente-cherchee-1 (29/12/2026) : troisième tableau « cherchees », lignes dont le papier a été cherché à la main jusqu'au bout. Elles restent au
// compte d'attente, à prouver, avec une cause propre que le juge de fin d'étape met en attente sans bloquer (règle lmnp-recherche-finie).
// Lot attente-restes-1 (29/12/2026) : deux constats de plus (papier au même montant sans lien prouvé ; même montant parti puis revenu, chaque ligne
// nommant l'autre) et un quatrième tableau « entrees », entrées dont un papier ou le motif bancaire dit la nature : loyer direct au compte de
// recettes de son bien, revenu d'une autre activité au compte de l'exploitant, toujours à prouver (règles lmnp-recherche-finie-suite et lmnp-entree-lue).
// Pas vus : caution rendue en partie ; sort, dans son exercice, d'un crédit de l'exercice suivant ; conditions du parking, lues par une personne.
// Pas vu : un bail, un séjour ou un relevé de plateforme arrivé après la recherche ; sa date est dite (lu_le).
// Fonctions pures ; montants en centimes. Cas : docs/lancements/LOT-papiers-lus-1.json, LOT-pieces-sans-usage-1.json, LOT-attente-cherchee-1.json et LOT-attente-restes-1.json.

import { codePieceAttendue } from './causes-pieces.js';
import { DOUTES_USAGE, jugerPiece, porteMot } from './compte-piece.js';
import { pieceLueOcr, pieceVerifiee, verdictVerifie } from './piece-verifiee.js';

export const VERSION_PAPIERS_LUS = 'papiers-lus-1';
/** raison portée par la ligne, selon la nature lue ; un crédit porte la nature de sa sortie */
export const NATURES = Object.freeze({
  'hors-location': 'papier lu : hors location, rien déduit',
  'usage-non-ecrit': 'papier lu : aucun usage locatif écrit, rien déduit',
  'virement-propre': 'papier lu : virement entre comptes suivis du loueur'
});
export const ANNULE = 'annule une sortie de la même liste';
export const REMBOURSE = 'rembourse une partie d\'une sortie de la même liste';
/** natures de pièce admises dans « reliees » : jamais énergie, eau, assurance, copropriété, impôt ni conciergerie */
export const NATURES_RELIEES = Object.freeze(['equipement', 'mobilier', 'menage', 'frais-divers', 'autre']);
/** champs de la pièce recopiés à la lecture : un seul changé = pièce à relire */
export const CHAMPS_PIECE = Object.freeze(['domaine', 'type', 'theme', 'vendeur', 'date', 'montant', 'devise', 'bien', 'bien_du_dossier', 'remarque']);
/** mots de la remarque qui disent autre chose qu'un doute sur l'usage */
const REMARQUE_REFUSEE = ['illisible', 'illisibles', 'avoir', 'avoirs', 'note de crédit', 'remboursement', 'remboursements', 'remboursé', 'remboursée', 'remboursés', 'remboursées'];
/** constat de la recherche à la main : raison dite sur la ligne, cause rangée (config/causes.json) ; « loyer-non-exclu » ne vaut que pour une entrée */
export const CONSTATS = Object.freeze({
  'papier-absent': Object.freeze({ code: 'papier-cherche', sortie: 'recherche finie : aucun papier', entree: 'recherche finie : aucun papier, aucun indice de loyer' }),
  'loyer-non-exclu': Object.freeze({ code: 'loyer-non-exclu', sortie: null, entree: 'recherche finie : émetteur ou objet inconnu, un loyer n\'est pas exclu' }),
  'lien-non-prouve': Object.freeze({ code: 'lien-non-prouve', sortie: 'recherche finie : papier au même montant, lien ou logement non prouvé', entree: null }),
  'retour-non-prouve': Object.freeze({ code: 'retour-non-prouve', sortie: 'recherche finie : même montant parti puis revenu, retour non prouvé', entree: 'recherche finie : même montant parti puis revenu, retour non prouvé' })
});
/** constat « retour-non-prouve », dépense : un papier ou le motif bancaire du crédit de l'exercice suivant dit que c'est elle qui est rendue */
export const RENDU_APRES = 'recherche finie : rendu après l\'exercice';
/** tableau « entrees » : raison portée par la ligne */
export const ENTREES = Object.freeze({
  'loyer-direct': 'loyer direct selon le motif bancaire ; prix, nuits (exercice compris), taxe de séjour et absence de doublon avec une plateforme non prouvés',
  'autre-activite': 'papier lu : revenu d\'une autre activité, jamais une recette de la location meublée'
});
export const CAUTION_NON_VERIFIEE = 'caution rendue après le 31/12 non vérifiée', CHARGES_A_REVOIR = 'charges à revoir';
/** place louée seule, dans un local non aménagé, au mois, sans service (BOI-BIC-CHAMP-60-20 § 400) : une seule condition non montrée = refusée */
export const CONDITIONS_PLACE = Object.freeze(['place_seule', 'local_non_amenage', 'un_mois_au_moins', 'sans_service']);
/** délai de remboursement qui dépasse l'exercice, sans crédit trouvé dans la banque fournie */
export const NON_VERIFIE = 'remboursement après le 31/12 non vérifié', AVANT_NON_VERIFIE = 'dépense de l\'exercice précédent non vérifiée';

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const jours = (/** @type {string} */ de, /** @type {string} */ a) => (Date.parse(a) - Date.parse(de)) / 86400000;
const achatDe = (/** @type {any} */ x) => (dateOk(x.date_achat) ? x.date_achat : x.date);

/** liste rangée en base : absente = null ; une seule ligne mal formée, en double, d'une autre année, sans papier, de nature inconnue, ou un
 * crédit sans sa propre sortie du même montant = illisible en entier @param {any} v @param {number} an
 * @returns {null | { ok: false } | { ok: true, lu_le: string, lignes: Map<string, any>, reliees: Map<string, any>, cherchees: Map<string, any>, entrees: Map<string, any> }} */
export function lirePapiersLus(v, an) {
  if (v === null || v === undefined) return null;
  const ls = objet(v) && Array.isArray(v.lignes) ? v.lignes : [], rs = objet(v) && v.reliees !== undefined ? v.reliees : [], hs = objet(v) && v.cherchees !== undefined ? v.cherchees : [], es = objet(v) && v.entrees !== undefined ? v.entrees : [];
  if (!objet(v) || v.version !== VERSION_PAPIERS_LUS || !dateOk(v.lu_le) || !Array.isArray(v.lignes) || !Array.isArray(hs) || !Array.isArray(es) || !(ls.length || hs.length || es.length)) return { ok: false };
  const base = (/** @type {any} */ l) => objet(l) && typeof l.ligne === 'string' && /#\d+$/.test(l.ligne) && texte(l.compte) && dateOk(l.date) && l.date.startsWith(`${an}-`) && (l.date_achat === null || dateOk(l.date_achat))
    && Number.isSafeInteger(l.montant) && l.montant !== 0 && typeof l.libelle === 'string' && texte(l.papier);
  const ligneOk = (/** @type {any} */ l) => base(l) && Object.hasOwn(NATURES, l.nature) && Array.isArray(l.pieces) && l.pieces.every(texte);
  if (!ls.every(ligneOk) || !Array.isArray(rs) || !rs.every((l) => relieeOk(l, base)) || !hs.every((l) => chercheeOk(l, base, an)) || !es.every((l) => entreeOk(l, base)) || !retoursOk(hs)) return { ok: false };
  /** @type {Map<string, any>} */ const lignes = new Map(ls.map((/** @type {any} */ l) => [l.ligne, l])), sorties = new Set();
  if (lignes.size !== ls.length) return { ok: false };
  const ids = [...ls, ...hs, ...es, ...rs.flatMap((l) => (l.remboursement ? [l, l.remboursement] : [l]))].map((l) => l.ligne);
  if (new Set(ids).size !== ids.length) return { ok: false };
  for (const l of ls) {
    if (l.montant < 0) { if (l.annule !== undefined) return { ok: false }; continue; }
    const s = lignes.get(l.annule);
    if (!s || s.montant !== -l.montant || s.nature !== l.nature || jours(achatDe(s), l.date) < 0 || sorties.has(l.annule)) return { ok: false };
    sorties.add(l.annule);
  }
  // un virement entre comptes du loueur a toujours ses deux jambes, sur deux comptes
  const seul = (/** @type {any} */ l) => l.nature === 'virement-propre' && (l.montant < 0 ? !sorties.has(l.ligne) : lignes.get(l.annule).compte === l.compte);
  return ls.some(seul) ? { ok: false } : { ok: true, lu_le: v.lu_le, lignes, reliees: new Map(rs.map((l) => [l.ligne, l])), cherchees: new Map(hs.map((/** @type {any} */ l) => [l.ligne, l])), entrees: new Map(es.map((/** @type {any} */ l) => [l.ligne, l])) };
}

/** ligne du tableau « cherchees » : son constat, les pièces vues et écartées, les dépenses du même montant examinées (entrée seulement) */
function chercheeOk(/** @type {any} */ l, /** @type {(l: any) => boolean} */ base, /** @type {number} */ an) {
  if (!base(l) || !Object.hasOwn(CONSTATS, l.constat) || !Array.isArray(l.pieces) || !l.pieces.every(texte)) return false;
  if (l.constat === 'loyer-non-exclu' && l.montant < 0) return false;
  if (l.constat === 'lien-non-prouve' && (l.montant > 0 || l.papier_montant !== -l.montant)) return false;
  if (l.constat === 'retour-non-prouve') {
    const a = l.autre, sortie = l.montant < 0;
    if (l.depenses_vues !== undefined || !nommee(a) || a.montant !== -l.montant || !(sortie ? [an, an + 1] : [an]).some((y) => a.date.startsWith(`${y}-`)) || (sortie ? a.date < achatDe(l) : a.date > l.date)) return false;
    if (l.rendu_apres !== undefined && !(sortie && texte(l.rendu_apres) && a.date.startsWith(`${an + 1}-`))) return false;
    return l.autres_vues === undefined || (Array.isArray(l.autres_vues) && l.autres_vues.every((/** @type {any} */ y) => nommee(y) && Math.abs(y.montant) === Math.abs(l.montant) && ![l.ligne, a.ligne].includes(y.ligne)));
  }
  return depensesVuesOk(l);
}
/** ligne de banque nommée par une autre */
const nommee = (/** @type {any} */ y) => objet(y) && texte(y.ligne) && dateOk(y.date) && Number.isSafeInteger(y.montant);
/** dépenses du même montant examinées à la lecture : entrée seulement */
const depensesVuesOk = (/** @type {any} */ l) => l.depenses_vues === undefined || (l.montant > 0 && Array.isArray(l.depenses_vues) && l.depenses_vues.every((/** @type {any} */ y) => nommee(y) && y.montant === -l.montant));

/** un retour ne sert qu'une fois ; deux lignes cherchées qui se répondent se nomment l'une l'autre @param {any[]} hs */
function retoursOk(hs) {
  const rs = hs.filter((l) => l.constat === 'retour-non-prouve'), par = new Map(hs.map((l) => [l.ligne, l]));
  return new Set(rs.map((l) => l.autre.ligne)).size === rs.length && rs.every((l) => { const o = par.get(l.autre.ligne); return !o || (o.constat === 'retour-non-prouve' && o.autre.ligne === l.ligne); });
}

/** ligne du tableau « entrees » : un crédit, sa nature ; le logement d'un loyer, les conditions lues d'une place de parking */
function entreeOk(/** @type {any} */ l, /** @type {(l: any) => boolean} */ base) {
  if (!base(l) || l.montant < 0 || !Object.hasOwn(ENTREES, l.nature) || !Array.isArray(l.pieces) || !l.pieces.every(texte) || !depensesVuesOk(l)) return false;
  if (l.nature === 'loyer-direct') return texte(l.bien);
  return objet(l.conditions) && CONDITIONS_PLACE.every((c) => typeof l.conditions[c] === 'boolean') && (l.charges_a_revoir === undefined || typeof l.charges_a_revoir === 'boolean');
}

/** ligne du tableau « reliees » : une sortie, ses pièces recopiées, et au plus un remboursement partiel qui la suit */
function relieeOk(/** @type {any} */ l, /** @type {(l: any) => boolean} */ base) {
  if (!base(l) || l.montant >= 0 || l.nature !== 'usage-non-ecrit' || !Array.isArray(l.pieces) || !l.pieces.length) return false;
  const cles = l.pieces.map((/** @type {any} */ p) => (objet(p) && texte(p.cle) && CHAMPS_PIECE.every((c) => p[c] !== undefined) ? p.cle : null)), c = l.remboursement;
  if (cles.includes(null) || new Set(cles).size !== cles.length) return false;
  return c === undefined || (base(c) && c.montant > 0 && c.montant < -l.montant && jours(achatDe(l), achatDe(c)) >= 0);
}

/**
 * Pièces d'une ligne reliée, toutes jugées une par une : null si chacune n'est arrêtée que par un doute sur l'usage, sinon le code du refus.
 * @param {any} l ligne de la liste @param {any} u unité du classement @param {any[]} vs verdicts de la ligne @param {any} x contextePieces
 * @param {Map<string, Set<string>>} usages lignes reliées à chaque pièce @param {Set<number>} deja montants comptés ailleurs
 */
function codePieces(l, u, vs, x, usages, deja) {
  if (!x || !x.parCle || !x.biens) return 'recherche-a-refaire';
  const cles = l.pieces.map((/** @type {any} */ p) => p.cle).sort(), v = vs[0], memes = (/** @type {any} */ y) => Array.isArray(y) && y.length === cles.length && [...y].map(String).sort().every((c, i) => c === cles[i]);
  if (vs.length !== 1 || v.verdict !== 'reliee' || !verdictVerifie(v) || !memes(v.pieces) || !memes(u.pieces)) return 'recherche-a-refaire';
  if (x.cfg.regles_en_attente.includes(u.regle)) return 'nature-contraire';
  const ocr = cles.length === 1 && v.ocr_confirme_banque === true, jugees = [];
  for (const lue of l.pieces) {
    const ps = x.parCle.get(lue.cle) || [], p = ps[0];
    if (ps.length !== 1 || CHAMPS_PIECE.some((c) => (p[c] ?? null) !== lue[c])) return 'papier-change';
    if (p.domaine !== 'lmnp' || !['facture', 'ticket'].includes(p.type) || !NATURES_RELIEES.includes(p.theme)) return 'nature-contraire';
    if (!dateOk(p.date) || !p.date.startsWith(`${x.an}-`)) return 'autre-annee';
    if (p.devise !== 'EUR' || !Number.isSafeInteger(p.montant) || p.montant <= 0 || !(pieceVerifiee(p) || (ocr && pieceLueOcr(p))) || porteMot(p.remarque, REMARQUE_REFUSEE)) return 'papier-douteux';
    if ((usages.get(lue.cle) || new Set()).size !== 1) return 'papier-deja-utilise';
    jugees.push(jugerPiece(p, x, ocr).raison);
  }
  if (jugees.some((r) => r === undefined)) return 'charge-possible'; // toutes ou une seule : la charge gagne, ou la ligne mixte attend
  if (!jugees.every((r) => DOUTES_USAGE.includes(String(r)))) return 'papier-douteux';
  if (l.pieces.reduce((/** @type {number} */ s, /** @type {any} */ p) => s + p.montant, 0) !== -u.montant) return 'montant-different';
  if (-u.montant > x.cfg.plafond_consommable) return 'a-immobiliser-possible';
  return [-u.montant, ...l.pieces.map((/** @type {any} */ p) => p.montant)].some((m) => deja.has(m)) ? 'deja-en-charge-possible' : null;
}

/**
 * Juge chaque ligne de la liste contre le classement du jour.
 * @param {{ an: number, liste: ReturnType<typeof lirePapiersLus>, unites: Map<string, any>, libelles: Record<string, any>, verdicts: any,
 *   credits: { date: string, montant: number }[], suivants?: { id?: string, date: string, montant: number }[], nonClassees?: any[], delai: number, doubles: Set<string>, comptables?: Set<string>, choisies: Set<string>, reglees: Map<string, any> | null, pieces?: any, deja?: Set<number>, expliquees?: Map<string, any>, creances?: Set<number> | null, compteLoyer?: (bien: string) => { compte: string, bien: string } | null }} e
 *   credits : crédits de l'exercice qui peuvent rembourser un achat ; suivants : lignes de la banque datées de l'exercice suivant, des deux signes ; nonClassees : lignes au classement absent ou illisible, des deux signes
 *   unites : unités écrites au journal, par identifiant ; choisies : lignes tranchées par l'utilisateur ; comptables : celles qu'il a choisi de compter ; reglees : dettes de l'exercice précédent réglées
 *   pieces : contextePieces ; deja : montants des charges et dettes écrites ailleurs (lignes reliées seulement)
 *   creances : montants des créances des à-nouveaux, null = non fournis ; compteLoyer : compte de recettes et identifiant d'un bien, null = inconnu
 *   expliquees : crédits qu'un retrait PayPal explique (lignes cherchées seulement) ; en sortie, cherchees : lignes gardées au compte d'attente, recherche finie : raison, cause et constat
 * @returns {{ admises: Map<string, { raison: string }>, cherchees: Map<string, { raison: string, code: string, constat: string }>, entrees: Map<string, { raison: string, nature: string, compte: string | null, bien: string | null }>, reliees: Set<string>, refusees: { ligne: string, code: string }[] }}
 */
export function jugerPapiersLus({ an, liste, unites, libelles, verdicts, credits, suivants = [], nonClassees = [], delai, doubles, choisies, comptables = new Set(), reglees, pieces = null, deja = new Set(), expliquees = new Map(), creances = null, compteLoyer = () => null }) {
  /** @type {Map<string, any>} */ const lignes = liste && liste.ok ? liste.lignes : new Map(), codes = new Map(), admises = new Map();
  /** @type {Map<string, any>} */ const reliees = liste && liste.ok ? liste.reliees : new Map(), verdictsDe = (/** @type {string} */ id) => (verdicts && verdicts.ok ? verdicts.parLigne.get(id) || [] : []);
  /** l'autre jambe de la paire listée, ou rien */
  const autre = new Map([...lignes.values()].filter((l) => l.montant > 0).flatMap((l) => [[l.ligne, l.annule], [l.annule, l.ligne]]));
  const rendu = (/** @type {any} */ l, /** @type {any} */ u) => [...credits, ...suivants].some((c) => c.montant === -l.montant && jours(achatDe(u), c.date) >= 0 && jours(achatDe(u), c.date) <= delai);
  /** ce que toute ligne doit être, quel que soit son tableau : statut = contrôle du statut au classement */
  const commun = (/** @type {any} */ l, /** @type {any} */ u, /** @type {(u: any) => string | null} */ statut) => {
    if (!u || doubles.has(l.ligne.replace(/#\d+$/, ''))) return 'ligne-inconnue';
    if (reglees && reglees.has(l.ligne)) return 'deja-en-charge-possible';
    if (choisies.has(l.ligne)) return 'choix-de-l-utilisateur';
    const non = statut(u);
    if (non) return non;
    if (!Object.hasOwn(libelles, l.ligne) || libelles[l.ligne] !== l.libelle || l.compte !== u.compte || l.date !== u.date || l.montant !== u.montant || l.date_achat !== (u.date_achat ?? null)) return 'ligne-changee';
    if (!/#0$/.test(l.ligne) && (!dateOk(u.date_achat) || u.date_achat > u.date)) return 'date-achat-illisible';
    return achatDe(u) < `${an}-01-01` ? 'autre-annee' : null;
  };
  /** ligne sans pièce reliée ; vues : pièces examinées à la lecture ; retour : son retour est nommé, jugé à part @param {any} l @param {string[]} vues */
  const codeDe = (l, vues, retour = false) => {
    // « annulée » (paire réciproque du juge) : admise seulement si le juge désigne l'autre jambe de la liste, contrôlé plus bas
    const u = unites.get(l.ligne), non = commun(l, u, (x) => (x.statut === 'piece-reliee' || x.statut === 'hors-lmnp' ? 'papier-retrouve' : x.statut !== 'piece-attendue' && !(x.statut === 'annulee' && autre.has(l.ligne)) ? 'sans-objet' : null));
    if (non) return non;
    const vs = verdictsDe(l.ligne);
    if (vs.length !== 1) return 'recherche-a-refaire';
    if (vs[0].verdict === 'annule') { if (!autre.has(l.ligne) || String(vs[0].contrepartie) !== autre.get(l.ligne)) return 'remboursement-possible'; } else if (vs[0].verdict !== 'a-prouver') return 'papier-possible';
    // pièce citée par le juge : seulement celles déjà examinées à la lecture
    if (!Array.isArray(vs[0].pieces) || vs[0].pieces.some((/** @type {any} */ p) => !vues.includes(p))) return 'papier-possible';
    return l.montant < 0 && !autre.has(l.ligne) && rendu(l, u) && !retour ? 'remboursement-possible' : null;
  };
  for (const l of lignes.values()) codes.set(l.ligne, codeDe(l, l.pieces));
  /** @type {Map<string, Set<string>>} */ const usages = new Map();
  if (reliees.size && verdicts && verdicts.ok) for (const [id, vs] of verdicts.parLigne) for (const v of vs) if (v.verdict === 'reliee') for (const p of Array.isArray(v.pieces) ? v.pieces : []) usages.set(String(p), (usages.get(String(p)) || new Set()).add(id));
  for (const l of reliees.values()) {
    const u = unites.get(l.ligne);
    codes.set(l.ligne, commun(l, u, (x) => (x.statut === 'piece-reliee' ? null : 'sans-objet')) || codePieces(l, u, verdictsDe(l.ligne), pieces, usages, deja) || (rendu(l, u) ? 'remboursement-possible' : null));
    const c = l.remboursement;
    if (c) codes.set(c.ligne, codeDe(c, l.pieces.map((/** @type {any} */ p) => p.cle)) || (jours(achatDe(u || l), achatDe(c)) > delai ? 'remboursement-possible' : null));
  }
  // lignes cherchées : jugées à part de « codes », pour qu'une dépense cherchée reste rivale d'un crédit qui en annule une autre
  /** @type {Map<string, { raison: string, code: string, constat: string }>} */ const cherchees = new Map(), /** @type {{ ligne: string, code: string }[]} */ sansSuite = [];
  const depenses = [...unites.values(), ...nonClassees], memeDepense = (/** @type {any} */ v, /** @type {any} */ y) => String(y.id) === v.ligne && y.date === v.date && y.montant === v.montant;
  /** dépense du même montant, avant l'entrée et dans le délai, que la lecture n'a pas examinée ; une dépense examinée inconnue ou changée refuse aussi */
  const rembourse = (/** @type {any} */ l, /** @type {any} */ u, vues = l.depenses_vues || []) => vues.some((/** @type {any} */ v) => !depenses.some((y) => memeDepense(v, y)))
    || depenses.some((y) => y.montant === -l.montant && y.type !== 'interne' && jours(achatDe(y), achatDe(u)) >= 0 && jours(achatDe(y), achatDe(u)) <= delai && !vues.some((/** @type {any} */ v) => memeDepense(v, y)));
  const tard = (/** @type {any} */ l) => (jours(l.date, `${an}-12-31`) < delai ? NON_VERIFIE : null);
  const avant = (/** @type {any} */ l) => (jours(`${an}-01-01`, l.date) < delai ? AVANT_NON_VERIFIE : null);
  /** refus communs aux lignes cherchées et aux entrées lues */
  const codeLu = (/** @type {any} */ l, retour = false) => codeDe(l, l.pieces, retour) || (expliquees.has(l.ligne) ? 'sans-objet' : null)
    // facture reportée de l'année d'avant citée par le juge : à relier, même nommée dans la liste
    || (verdictsDe(l.ligne).some((v) => Array.isArray(v.reportees) && v.reportees.length) ? 'papier-possible' : null)
    // pièce ou verdict du classement en désaccord avec le juge des pièces, date ou montant illisible : le contrôle est à refaire, jamais caché
    || (codePieceAttendue(unites.get(l.ligne), verdicts) === 'controle-non-fait' ? 'recherche-a-refaire' : null);
  // lot attente-restes-1 : toutes les lignes de banque connues, des deux signes, exercice suivant compris ; un virement interne n'est ni un achat ni un retour
  const toutes = [...depenses, ...suivants].filter((/** @type {any} */ y) => y.type !== 'interne'), rembourses = new Set([...reliees.values()].flatMap((l) => (l.remboursement ? [l.ligne, l.remboursement.ligne] : [])));
  /** l'autre ligne nommée par un retour : là, telle quelle, et écrite au compte d'attente (ou, pour une dépense, chez l'exploitant) ; sinon le code du refus */
  const codeRetour = (/** @type {any} */ l, /** @type {any} */ u) => {
    const a = l.autre, memes = [...unites.values(), ...suivants].filter((/** @type {any} */ y) => String(y.id) === a.ligne), y = memes[0];
    if (memes.length !== 1 || doubles.has(a.ligne.replace(/#\d+$/, ''))) return 'ligne-inconnue';
    if (y.date !== a.date || y.montant !== a.montant) return 'ligne-changee';
    if (a.date.startsWith(`${an}-`)) {
      const attente = ['piece-attendue', 'a-prouver'].includes(y.statut), chezLui = a.montant < 0 && (['hors-lmnp', 'perso'].includes(y.statut) || (y.type === 'perso' && !['annulee', 'piece-reliee'].includes(y.statut)) || (reliees.has(a.ligne) && !codes.get(a.ligne)));
      if (!(attente || chezLui) || comptables.has(a.ligne) || (a.montant > 0 && choisies.has(a.ligne)) || (reglees && reglees.has(a.ligne)) || autre.has(a.ligne) || rembourses.has(a.ligne) || expliquees.has(a.ligne) || lues.has(a.ligne)) return 'remboursement-possible';
    }
    // une autre ligne du même montant, dans le délai, que la lecture n'a pas nommée : on ne sait plus laquelle rend l'autre
    const vues = l.autres_vues || [], [d, c] = l.montant < 0 ? [achatDe(u), a.date] : [achatDe(y), achatDe(u)], dans = (/** @type {number} */ n) => n >= 0 && n <= delai;
    const rivale = (/** @type {any} */ z) => Math.abs(z.montant) === Math.abs(l.montant) && ![l.ligne, a.ligne].includes(String(z.id)) && dans(z.montant > 0 ? jours(d, achatDe(z)) : jours(achatDe(z), c)) && !vues.some((/** @type {any} */ v) => memeDepense(v, z));
    return vues.some((/** @type {any} */ v) => !toutes.some((z) => memeDepense(v, z))) || toutes.some(rivale) ? 'remboursement-possible' : null;
  };
  /** @type {Map<string, any>} */ const lues = liste && liste.ok ? liste.entrees : new Map(), entrees = new Map();
  for (const l of liste && liste.ok ? liste.cherchees.values() : []) {
    const c = CONSTATS[/** @type {keyof typeof CONSTATS} */ (l.constat)], u = unites.get(l.ligne), retour = l.constat === 'retour-non-prouve';
    const non = codeLu(l, retour) || (retour ? codeRetour(l, u) : l.montant > 0 && rembourse(l, u) ? 'remboursement-possible' : null);
    if (non) { sansSuite.push({ ligne: l.ligne, code: non }); continue; }
    cherchees.set(l.ligne, { raison: [l.rendu_apres ? RENDU_APRES : l.montant < 0 ? c.sortie : c.entree, l.montant > 0 ? avant(l) : retour ? null : tard(l)].filter(Boolean).join(' ; '), code: c.code, constat: l.constat });
  }
  // lot attente-restes-1 : entrées lues ; un loyer direct n'est jamais compté deux fois, ni une caution rendue comptée en loyer
  const finBanque = suivants.reduce((/** @type {string} */ m, y) => (y.date > m ? y.date : m), '');
  /** compte du bien, ou le code du refus */
  const loyer = (/** @type {any} */ l, /** @type {any} */ u) => {
    const apres = (/** @type {any} */ y) => y.montant === -l.montant && jours(l.date, achatDe(y)) >= 0 && jours(l.date, achatDe(y)) <= delai;
    if (toutes.some(apres)) return 'remboursement-possible';
    if ([...unites.values(), ...nonClassees].some((/** @type {any} */ y) => y.montant === l.montant && String(y.id) !== l.ligne) || !creances || creances.has(u.montant)) return 'double-possible';
    return compteLoyer(l.bien) || 'bien-inconnu';
  };
  for (const l of lues.values()) {
    const u = unites.get(l.ligne), direct = l.nature === 'loyer-direct', non = codeLu(l) || (rembourse(l, u) ? 'remboursement-possible' : null) || (!direct && !CONDITIONS_PLACE.every((c) => l.conditions[c]) ? 'nature-contraire' : null), sort = non || (direct ? loyer(l, u) : null);
    if (typeof sort === 'string') { sansSuite.push({ ligne: l.ligne, code: sort }); continue; }
    const caution = direct && jours(l.date, `${an}-12-31`) < delai && !(finBanque && jours(l.date, finBanque) >= delai) ? CAUTION_NON_VERIFIEE : null;
    entrees.set(l.ligne, { nature: l.nature, compte: sort ? sort.compte : null, bien: sort ? sort.bien : null, raison: [ENTREES[/** @type {keyof typeof ENTREES} */ (l.nature)], l.charges_a_revoir ? CHARGES_A_REVOIR : null, caution, avant(l)].filter(Boolean).join(' ; ') });
  }
  /** @type {[string, string, any][]} sortie, crédit, ligne du crédit : ensemble ou pas du tout */
  const paires = [...[...lignes.values()].filter((l) => l.montant > 0).map((l) => /** @type {[string, string, any]} */ ([l.annule, l.ligne, l])), ...[...reliees.values()].filter((l) => l.remboursement).map((l) => /** @type {[string, string, any]} */ ([l.ligne, l.remboursement.ligne, l.remboursement]))];
  // une dépense hors de la liste, ou refusée, du même montant et avant le crédit : c'est peut-être elle qu'il rembourse
  const rival = (/** @type {any} */ c) => c.nature !== 'virement-propre' && [...unites.values(), ...nonClassees].some((y) => y.montant === -c.montant && y.type !== 'interne' && !(codes.has(String(y.id)) && !codes.get(String(y.id)))
    && jours(achatDe(y), achatDe(c)) >= 0 && jours(achatDe(y), achatDe(c)) <= delai);
  for (let change = true; change;) { // un refus peut en entraîner un autre : jusqu'à ce que rien ne bouge, quel que soit l'ordre
    change = false;
    for (const [s, c, l] of paires) {
      if (!codes.get(s) && !codes.get(c) && rival(l)) { codes.set(c, 'autre-depense-possible'); change = true; }
      if (codes.get(s) && !codes.get(c)) { codes.set(c, 'paire-refusee'); change = true; } else if (!codes.get(s) && codes.get(c)) { codes.set(s, 'paire-refusee'); change = true; }
    }
  }
  const dite = (/** @type {any} */ l, /** @type {string | null} */ fin) => admises.set(l.ligne, { raison: [NATURES[/** @type {keyof typeof NATURES} */ (l.nature)], fin].filter(Boolean).join(' ; ') });
  for (const l of lignes.values()) if (!codes.get(l.ligne)) dite(l, l.montant > 0 && l.nature !== 'virement-propre' ? ANNULE : autre.has(l.ligne) ? null : tard(l));
  for (const l of reliees.values()) if (!codes.get(l.ligne)) { dite(l, tard(l)); if (l.remboursement) dite({ ...l.remboursement, nature: l.nature }, REMBOURSE); }
  // reliees : lignes du second tableau, remboursements compris : leur total est rangé à part (charges peut-être perdues)
  return { admises, cherchees, entrees, reliees: new Set([...reliees.values()].flatMap((l) => (l.remboursement ? [l.ligne, l.remboursement.ligne] : [l.ligne]))), refusees: [...codes].filter(([, c]) => c).map(([ligne, code]) => ({ ligne, code })).concat(sansSuite) };
}
