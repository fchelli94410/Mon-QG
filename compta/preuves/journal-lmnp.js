// Lot A77a (action 77, 23/12/2026) : journal en partie double de la location meublée, premier lot : les lignes de banque.
// Un seul moteur : compta/faits/journal.js › construireJournal (commun à toutes les entités, inchangé). Ce module prépare ses entrées :
// chaque ligne imprimée du journal de banque de l'exercice = UNE écriture, compte 512 « de passage » contre un seul compte, choisi
// par la règle de classement ; ce qui n'est pas tranché va au compte d'attente 471. Le montant et la date viennent du journal de banque,
// jamais du classement. Règle comptable : config/decisions-compta.json › lmnp-journal-passage (comptes personnels hors du bilan :
// 512 ouverts et soldés par le 108). Cas : docs/lancements/LOT-A77a.json. Comptes : config/journal-entites.json › lmnp.
// Dépense reliée à sa pièce, sans règle à compte fixe : compte choisi sur la pièce par compte-piece.js (lot A77f), toujours à prouver.
// Dépense sans pièce validée ou écartée par l'utilisateur : sans-justificatif.js (lot SJ-1), toujours à prouver, totalisée à part.
// Échéances de prêt : ligne entière au 164, puis partage par journal-prets.js (lot A77b).
// Hors de ce lot, donc journal toujours « brouillon » : écritures de fin d'année (reçues de l'appelant, jamais calculées ici), règlement des dettes et créances ouvertes par les à-nouveaux, achats de décembre prélevés en janvier,
// opérations hors des comptes suivis. Fonctions pures, aucune lecture réseau ; montants en centimes.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { construireJournal, controlerConfigJournal } from '../faits/journal.js';
import { ajouterCausePret, partagePrets, SOURCES_PRETS } from './journal-prets.js';
import { abonnementsPayes } from './abonnements.js';
import { impotsPayes } from './impots-payes.js';
import { creditsPaypal } from './paypal-lien.js';
import { comptePiece, contextePieces, erreursComptesPieces } from './compte-piece.js';
import { attenteParCause, chargesParStatut, erreursNonRattache, erreursSansJustificatif, jugeDecisions } from './sans-justificatif.js';
import { jugeVirements, PLUSIEURS } from './virements-internes.js';
import { PREFIXE_EXTOURNE, REGLEMENT, est408 } from './extournes-ouverture.js';
import { CAUSE_POSSIBLE, apresDettes } from './dettes-reglees.js';
import { cleDe, coherent, unitesDe } from './unites-classement.js';
import { codePieceAttendue } from './causes-pieces.js';
import { causeDe } from './causes.js';
import { achatAEcrire, codesAchatsDecembre, motifAchat } from './veille-cloture.js';
import { facturesDites } from './factures-dites.js';
import { compteLoyer } from './journal-plateformes.js';

const req = createRequire(import.meta.url);
/** @type {any} */ const ENTITES = req('../../config/journal-entites.json'), CONFIG = ENTITES.lmnp;
/** @type {string} */ const JOURNAL_OD = req('../../config/fin-lmnp.json').regularisation.journal_od;
export const VERSION_JOURNAL_LMNP = 'journal-lmnp-37'; // lot dates-pieces-cb-tva-1 : date de pièce des achats par carte (37) ; lot attente-cherchee-1 : ligne cherchée à la main jusqu'au bout, au compte d'attente avec sa cause (36) ; lot pieces-sans-usage-1 : ligne reliée dont les pièces n'écrivent aucun usage, au 108000 (35) ; lot papiers-lus-1 : papier lu, hors location ou sans usage locatif écrit, au 108000 (34) ; lot regles-lues-1 : part déductible non lue au 108000, à prouver (33) ; lot a-part-1 : dépenses mises à part au 108900 (32) ; lot attente-ocr-1 : pièce lue par OCR, confirmée par la banque (30) ; réunion avec causes-prets-1, causes des textes de prêt (29) ; lot factures-dites-1 : état des factures de l'exercice (28) ; lot dette-reglee-2 : paiement d'une dette de l'exercice précédent au 401 (27, fusion) ; fusion causes-rangees-2 + virements-2026-1 (26) ; lot causes-rangees-2 : causes posées par chemin ; lot virements-2026-1 : référence, banque nommée, virements rendus ; lot achats-decembre-carte-1 : achats de carte de décembre (24) ; lot hors-suivis-a-prouver-1 : opérations hors comptes suivis à prouver (23) ; lot d6-ouverture-havre-1 : ouverture du 467 d'un gérant hors de « deja » ; lot d6-gerant-havre-1 : lignes des gérants au compte d'attente ; lot g4-verdicts-1 : causes des lignes « pièce attendue »
/** lot A77g1 : ligne de charge sur un compte crédité par une extourne d'ouverture encore à prouver */
const CHARGE_EXTOURNEE = 'charge de l\'an dernier extournée, à prouver : ce paiement peut la solder';
const CODE = /^[A-Z0-9]{2,6}$/;
// lot d6-gerant-havre-1 : écriture d'un compte rendu au compte d'attente (journal-gerants.js) : seule exception au refus du compte d'attente
const GERANTS = new Set(Object.keys(req('../../config/journal-gerants.json').gerants));
const marqueeAttente = (/** @type {any} */ o) => !!o && o.attente_gerant !== undefined && o.attente_gerant !== null;
/** forme fermée : journal PG, source gerant|an|, deux jambes à prouver avec raison, compte d'attente et 467 de CE gérant, montants opposés non nuls @param {any} o @param {number} an @param {any} cfg */
function attenteDuGerant(o, an, cfg) {
  const l = Array.isArray(o.lignes) ? o.lignes : [], id = o.attente_gerant, k = cfg.intermediaires && typeof id === 'string' && GERANTS.has(id) && Object.hasOwn(cfg.intermediaires, id) ? cfg.intermediaires[id] : null;
  const s = (/** @type {any} */ y) => (y && Number.isSafeInteger(y.debit) && Number.isSafeInteger(y.credit) ? y.debit - y.credit : NaN);
  return !!k && o.journal === CONFIG.journal_intermediaires.code && typeof o.source === 'string' && o.source.startsWith(`gerant|${an}|`) && l.length === 2
    && l.every((/** @type {any} */ y) => y && y.statut === 'a-prouver' && typeof y.raison === 'string' && y.raison.trim() !== '' && (y.debit === 0 || y.credit === 0))
    && String(l[0].compte) === String(k) && String(l[1].compte) === String(cfg.attente) && s(l[0]) !== 0 && s(l[0]) + s(l[1]) === 0;
}

/** lot d6-ouverture-havre-1 : ouverture du 467 d'un gérant (journal-gerants-ouverture.js), forme fermée : journal PG, 1er janvier, source gerant-ouverture|an|gérant,
 * deux jambes, 467 de CE gérant puis compte de l'exploitant, montants opposés entiers non nuls ; seule cette forme reste hors de « deja » @param {any} o @param {number} an @param {any} cfg */
function ouvertureDuGerant(o, an, cfg) {
  const l = Array.isArray(o && o.lignes) ? o.lignes : [], id = o && o.ouverture_gerant, k = cfg.intermediaires && typeof id === 'string' && GERANTS.has(id) && Object.hasOwn(cfg.intermediaires, id) ? cfg.intermediaires[id] : null;
  const s = (/** @type {any} */ y) => (y && Number.isSafeInteger(y.debit) && Number.isSafeInteger(y.credit) && (y.debit === 0 || y.credit === 0) ? y.debit - y.credit : NaN);
  return !!k && o.journal === CONFIG.journal_intermediaires.code && o.date === `${an}-01-01` && o.source === `gerant-ouverture|${an}|${id}` && l.length === 2
    && String(l[0].compte) === String(k) && typeof cfg.exploitant === 'string' && String(l[1].compte) === cfg.exploitant && s(l[0]) !== 0 && s(l[0]) + s(l[1]) === 0;
}

/**
 * Lot A77n (action 77, c1) : liste fermée des journaux LMNP, dérivée de cfg (aucune liste à part). OD : config/fin-lmnp.json seul ;
 * PG (intermédiaires) et raisons : config du dépôt seule, même quand cfg est injectée ; un champ injecté différent = erreur.
 * @param {any} cfg @returns {{ liste: { role: string, code: string, lib: string, raison: string }[] } | { erreur: string }}
 */
export function journauxLmnp(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {}, R = CONFIG.raisons_journaux || {}, PG = CONFIG.journal_intermediaires;
  if (Object.hasOwn(c, 'journal_od') && c.journal_od !== JOURNAL_OD) return { erreur: 'journal_od : une seule source, config/fin-lmnp.json' };
  if (Object.hasOwn(c, 'journal_intermediaires') && canon(c.journal_intermediaires) !== canon(PG)) return { erreur: 'journal_intermediaires : une seule source, la config du dépôt' };
  /** @type {[string, any][]} */ const roles = [...Object.values(c.journaux && typeof c.journaux === 'object' ? c.journaux : {}).map((j) => /** @type {[string, any]} */ (['banque', j])),
    ['ouverture', c.ouverture], ['passage', c.passage], ['carte', c.journal_carte], ['prets', c.journal_prets], ['od', { code: JOURNAL_OD, lib: (ENTITES.journaux_communs || {})[JOURNAL_OD] }], ['intermediaires', PG]];
  if (!roles.some(([role]) => role === 'banque')) return { erreur: 'journaux de banque absents' };
  const liste = [];
  for (const [role, j] of roles) {
    if (!j || typeof j !== 'object' || Array.isArray(j)) return { erreur: `journal ${role} : objet { code, lib } attendu` };
    if (typeof j.code !== 'string' || !CODE.test(j.code)) return { erreur: `journal ${role} : code invalide` };
    if (typeof j.lib !== 'string' || !j.lib.trim()) return { erreur: `journal ${role} : libellé vide` };
    if (typeof R[role] !== 'string' || R[role].length < 15) return { erreur: `journal ${role} : raison absente` };
    if (liste.some((x) => x.code === j.code)) return { erreur: `journal ${role} : code ${j.code} déjà pris` };
    liste.push({ role, code: j.code, lib: j.lib, raison: R[role] });
  }
  return { liste };
}

const PRIVE = 'Opération privée', NON_DEDUIT = 'Paiement non déduit, part à prouver', A_JUSTIFIER = 'Ligne à justifier';
const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const net = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const jours = (/** @type {string} */ a, /** @type {string} */ b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
const parTexte = (/** @type {any} */ a, /** @type {any} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const parCanon = (/** @type {any[]} */ l) => l.map((x) => /** @type {[string, any]} */ ([canon(x), x])).sort((a, b) => parTexte(a[0], b[0])).map((x) => x[1]);
/** dette ou créance (classe 4), intérêts courus : le règlement en N n'est jamais une charge ou un produit de N */
const estDette = (/** @type {string} */ c) => /^(4|1648|1688)/.test(c);

/** erreurs de la configuration (celles du moteur, plus les comptes propres à ce journal) @param {any} c */
function erreursConfig(c) {
  const err = controlerConfigJournal(c);
  if (!c || typeof c !== 'object') return err;
  const num = (/** @type {any} */ x) => typeof x === 'string' && /^\d{6,}$/.test(x);
  for (const k of ['exploitant', 'carte', 'interets', 'assurance_pret']) if (!num(c[k])) err.push(`${k} : numéro de compte attendu`);
  for (const k of ['passage', 'journal_carte', 'journal_prets']) if (!c[k] || !/^[A-Z0-9]{2,6}$/.test(c[k].code || '')) err.push(`${k} : code de journal attendu`);
  if (!c.intermediaires || !Object.values(c.intermediaires).every(num)) err.push('intermediaires : numéros de compte attendus');
  if (!(Number.isInteger(c.delai_virement_jours) && c.delai_virement_jours >= 0 && c.delai_virement_jours <= 10)) err.push('delai_virement_jours : entier de 0 à 10 attendu');
  return [...err, ...erreursComptesPieces(c.comptes_pieces), ...erreursSansJustificatif(c.sans_justificatif), ...erreursNonRattache(c)];
}

/** lignes imprimées de l'exercice : retenues, à zéro, illisibles, répétées */
function trierBanque(/** @type {any[]} */ banque, /** @type {number} */ an, /** @type {any} */ cfg) {
  /** @type {Map<string, any[]>} */ const parCle = new Map();
  /** @type {{ ligne: string, raison: string }[]} */ const illisibles = [];
  let imprimees = 0;
  // un même identifiant porté par des lignes différentes (autre date, autre exercice, montant illisible) : aucune n'est écrite
  const complet = (/** @type {any} */ l) => l && l.compte && l.releve && Number.isInteger(l.rang), contenu = (/** @type {any} */ l) => canon([l.date, String(l.montant), l.libelle]);
  /** @type {Map<string, Set<string>>} */ const versions = new Map();
  for (const l of banque) if (complet(l)) versions.set(cleDe(l), (versions.get(cleDe(l)) || new Set()).add(contenu(l)));
  const dans = (/** @type {any} */ l) => !l || !dateOk(l.date) || l.date.startsWith(`${an}-`), touchees = new Set(banque.filter((l) => complet(l) && dans(l)).map(cleDe));
  const doubles = new Set();
  for (const l of banque) {
    const cle = complet(l) ? cleDe(l) : null, contraire = cle !== null && touchees.has(cle) && /** @type {Set<string>} */ (versions.get(cle)).size > 1;
    if (!dans(l) && !contraire) continue;
    imprimees++;
    if (contraire) { doubles.add(cle); illisibles.push({ ligne: cle, raison: 'même identifiant, lignes différentes' }); continue; }
    const defaut = !l ? 'ligne vide' : !dateOk(l.date) ? 'date illisible' : !Object.hasOwn(cfg.comptes, l.compte) ? 'compte inconnu' : !l.releve ? 'relevé absent'
      : !Number.isInteger(l.rang) ? 'rang illisible' : !Number.isInteger(l.montant) ? 'montant illisible' : null;
    if (defaut) illisibles.push({ ligne: l ? cleDe(l) : '?', raison: defaut });
    else parCle.set(cleDe(l), [...(parCle.get(cleDe(l)) || []), l]);
  }
  const retenues = [], zeros = [];
  for (const cle of [...parCle.keys()].sort(parTexte)) {
    const g = /** @type {any[]} */ (parCle.get(cle)), l = g[0];
    if (g.length > 1) doubles.add(cle);
    (l.montant === 0 ? zeros : retenues).push(l);
  }
  return { imprimees, retenues, zeros, doubles: [...doubles].sort(parTexte), illisibles: parCanon(illisibles) };
}

const CHOISI = 'compte choisi sur la pièce', APRES_CLOTURE = 'remboursement après le 31/12 non vérifié';
// lot causes-rangees-2 : codes posés par chemin, jamais tirés d'un texte déjà joint ; aucune cause « papier » posée ici (rien ne passe en attente)
const SANS_PAPIER = Object.freeze(/** @type {Record<string, string>} */ ({ 'nature-non-lue': 'compte-a-confirmer', 'montant-incertain': 'controle-non-fait' }));
/** code d'un texte entier venu de la pièce reliée (déjà codé dans causes.js), cause papier remplacée @param {any} t */
const codePiece = (t) => (typeof t !== 'string' ? 'cause-inconnue' : t === APRES_CLOTURE ? 'remboursement-possible' : t === CHOISI ? 'compte-a-confirmer' : t === CHARGE_EXTOURNEE ? 'double-possible' : codeBlocage(t) || SANS_PAPIER[causeDe(t)] || causeDe(t));
/** code des deux textes de blocage des à-nouveaux @param {any} t */
const codeBlocage = (t) => (t === 'dette ou créance des à-nouveaux pas encore soldée' ? 'ouverture-non-soldee' : typeof t === 'string' && t.startsWith('à-nouveaux non fournis') ? 'controle-non-fait' : null);
const uniques = (/** @type {string[]} */ l) => [...new Set(l)];
/** réserve propre d'une règle (lot A26j-10), ou null ; liste ou texte illisible, règle en double = à prouver, jamais ignoré */
function reserveRegle(/** @type {any} */ liste, /** @type {string} */ regle) {
  if (liste === undefined) return null;
  const illisible = 'réserve de la règle illisible', texte = (/** @type {any} */ t) => typeof t === 'string' && t.trim() !== '';
  if (!Array.isArray(liste) || liste.some((r) => !r || !texte(r.regle))) return illisible;
  const l = liste.filter((r) => r.regle === regle);
  if (!l.length) return null;
  return l.length === 1 && texte(l[0].reserve) ? l[0].reserve : illisible;
}

/** virements internes jugés avec les débits « pièce attendue » qu'une annulation peut rendre ; paire gardée seulement si le verdict du débit la dit aussi, sinon aucune des deux lignes */
function virementsDuJournal(/** @type {any} */ { internes, attendus, verdicts, cfg, regles }) {
  const v = jugeVirements({ lignes: [...internes, ...attendus.map((/** @type {any} */ y) => ({ ...y, statut: undefined }))], delai: cfg.delai_virement_jours, reglages: cfg.virements_internes, regles }), rendus = new Set(), refuses = new Set();
  for (const d of attendus) {
    const c = v.couples.get(d.id); if (c === undefined) continue;
    const vs = verdicts && verdicts.ok ? verdicts.parLigne.get(`${d.id}#0`) || [] : [];
    if (d.statut === 'annulee' && vs.length === 1 && vs[0].virement_rendu === true && String(vs[0].contrepartie) === `${c}#0`) { rendus.add(d.id); rendus.add(c); } else { refuses.add(d.id); refuses.add(c); }
  }
  return { ...v, sort: new Map([...v.sort].filter(([id]) => !refuses.has(id))), rendus };
}

/** contrepartie d'une unité classée (ligne entière ou achat de carte) : { contre, prouve, raison, lib, codes? } @returns {any} */
function contrepartie(/** @type {any} */ u, /** @type {any} */ x) {
  const { cfg, regles, prets, quotes, verdicts, unites, virements, blocage, extournees } = x, debit = u.montant < 0;
  const aJustifier = (/** @type {string} */ raison, code = 'controle-non-fait') => ({ contre: cfg.attente, prouve: false, raison, lib: A_JUSTIFIER, codes: [code] });
  const vs = verdicts && verdicts.ok ? verdicts.parLigne.get(String(u.id)) || [] : [], v = vs.length === 1 ? vs[0] : null;
  if (u.statut === 'a-prouver') return aJustifier(u.raison || 'à prouver selon le classement');
  // lot virements-2026-1 : pièce venue de l'année d'avant, de la location ou privée ; reprise depuis en N-1, elle ne prouve plus cette ligne
  const avantDe = (/** @type {any} */ c) => (x.pieces.parCle && x.pieces.parCle.get(String(c))) || [];
  if (v && Array.isArray(v.reportees) && v.reportees.some((/** @type {any} */ c) => avantDe(c).length !== 1)) return aJustifier('facture de l\'année d\'avant introuvable ou en double : pièce à relier');
  // lot virements-2026-1 : virement rendu par la banque ; les deux lignes au compte d'attente, ou aucune (paire refaite ici, égale au verdict)
  const face = virements.couples.get(String(u.id).replace(/#0$/, '')), rendu = virements.rendus.has(String(u.id).replace(/#0$/, ''));
  if (rendu && u.statut === 'annulee') return { contre: cfg.attente, prouve: true, raison: null, lib: 'Opération annulée', annule: `${face}#0` };
  if (u.statut === 'annulee') {
    const o = v && v.verdict === 'annule' ? unites.get(String(v.contrepartie)) : null;
    const os = o ? verdicts.parLigne.get(String(o.id)) || [] : [];
    const ok = !!o && o.id !== u.id && o.statut === 'annulee' && o.montant === -u.montant && os.length === 1 && String(os[0].contrepartie) === String(u.id);
    if ([u, o].some((y) => y && dateOk(y.date_achat) && y.date_achat < `${x.an}-01-01`)) return { contre: cfg.exploitant, prouve: false, raison: 'annulation à cheval sur l\'exercice précédent', lib: 'Opération annulée', codes: ['periode-a-prouver'] };
    // lot lmnp-attente-en-face-1 : l'autre ligne de la paire, pour la liste des annulations (seule source de la paire)
    return { contre: cfg.attente, prouve: ok, raison: ok ? null : 'annulation dont l\'autre ligne manque dans l\'exercice', lib: 'Opération annulée', ...(ok ? { annule: String(/** @type {any} */ (o).id) } : { codes: ['remboursement-possible'] }) };
  }
  const prive = (/** @type {boolean} */ prouve) => ({ contre: cfg.exploitant, prouve, raison: prouve ? null : 'recette à justifier', lib: PRIVE, ...(prouve ? {} : { codes: ['cause-inconnue'] }) });
  if (u.statut === 'hors-lmnp' || u.statut === 'perso') return prive(debit);
  if (u.statut === 'piece-attendue' && x.retraitsPaypal.has(String(u.id))) return { ...prive(true), lib: `Virement du compte PayPal, opération ${x.retraitsPaypal.get(String(u.id))}` }; // lot PP4 : l'opération en face est écrite
  // lot g4-verdicts-1 : code de cause posé dans ce seul chemin (jamais tiré du statut relu après coup)
  if (u.statut === 'piece-attendue') return { ...aJustifier(u.raison || 'pièce attendue'), codes: [/** @type {string} */ (codePieceAttendue(u, verdicts))] };
  if (u.statut === 'piece-reliee') {
    const p = comptePiece(u, vs, dateOk(u.date_achat) && u.date_achat <= u.date ? u.date_achat : u.date, x.pieces);
    x.comptage.push(dateOk(u.date_achat) && u.date_achat < `${x.an}-01-01` ? { raison: 'achat de l\'exercice précédent' } : p);
    if (p.compte === undefined) return aJustifier(`pièce reliée : ${p.raison}`, codePiece(p.raison));
    // lot foncier-prouve-1 : avis de taxe foncière payé ; il répond à quatre réserves nommées, jamais à une autre
    const reserves = [blocage, extournees.has(String(p.compte)) ? CHARGE_EXTOURNEE : null, CHOISI, ...p.reserves].filter(Boolean), non = x.impots.get(String(u.id));
    const levees = [blocage, CHOISI, APRES_CLOTURE, ...cfg.comptes_pieces.couples.filter((/** @type {any} */ c) => c.taxe_fonciere && c.compte === p.compte).map((/** @type {any} */ c) => c.reserve)];
    if (non === null && reserves.every((r) => levees.includes(r))) return { contre: p.compte, prouve: true, raison: null, lib: null };
    return { contre: p.compte, prouve: false, raison: [...reserves, non && `taxe foncière : ${non}`].filter(Boolean).join(' ; '), lib: null, codes: uniques([...reserves.map(codePiece), ...(non ? ['cause-inconnue'] : [])]) };
  }
  const r = regles.get(u.regle), k = (r && r.categorie) || {};
  if (!coherent(u, r)) return aJustifier('classement différent des règles');
  if (k.type === 'perso') { // lot regles-lues-1 : part déductible non lue : rien déduit, la réserve de la règle reste dite
    const reserve = reserveRegle(cfg.reserves_regles, String(u.regle));
    if (reserve) return { contre: cfg.exploitant, prouve: false, raison: reserve, lib: NON_DEDUIT, codes: ['detail-a-sortir'] };
    return prive(debit || (r.sens === 'credit' && typeof k.raison === 'string' && k.raison !== ''));
  }
  if (k.type === 'interne') { // lot A77vi : où est l'autre moitié (compta/preuves/virements-internes.js)
    const sort = virements.sort.get(String(u.id).replace(/#0$/, ''));
    if (sort === 'paire') return { contre: cfg.virement_interne, prouve: true, raison: null, lib: 'Virement entre comptes suivis' };
    if (sort === 'livret') return { contre: cfg.exploitant, prouve: true, raison: null, lib: 'Virement avec un livret de l\'exploitant' };
    if (sort === 'annule') return { contre: cfg.attente, prouve: true, raison: null, lib: 'Opération annulée', ...(rendu ? { annule: `${face}#0` } : {}) };
    return { contre: cfg.exploitant, prouve: false, raison: virements.raison || (virements.doutes.has(String(u.id).replace(/#0$/, '')) ? PLUSIEURS : 'virement interne : compte en face absent'), lib: 'Virement interne', codes: ['controle-non-fait'] };
  }
  if (k.type === 'pret') {
    const p = prets.get(k.pret);
    if (!p) return aJustifier('prêt inconnu');
    if (p.illisible) return aJustifier('comptes du prêt illisibles');
    if (!(p.comptes || []).length) return { contre: cfg.exploitant, prouve: false, raison: 'prêt hors bilan', lib: 'Prêt hors bilan', codes: ['autre-regime'] };
    if (p.comptes.length > 1) return aJustifier('prêt à plusieurs comptes');
    return { contre: p.comptes[0], prouve: false, raison: 'échéance entière : intérêts, assurance et part privée à sortir depuis l\'échéancier', lib: null, pret: k.pret, codes: ['detail-a-sortir'] };
  }
  if (k.type === 'intermediaire') return Object.hasOwn(cfg.intermediaires, k.source) ? { contre: cfg.intermediaires[k.source], prouve: false, raison: 'relevé de l\'intermédiaire à lettrer', lib: null, aLettrer: true, codes: ['controle-non-fait'] } : aJustifier('intermédiaire sans compte');
  if (k.type !== 'lmnp' || !k.compte) return aJustifier('règle sans compte');
  // lot virements-2026-1 : facture venue de l'année d'avant ; datée hors de l'exercice : jamais une charge de l'année
  for (const c of v && Array.isArray(v.reportees) ? v.reportees : []) {
    if (!String(avantDe(c)[0].date ?? '').startsWith(`${x.an}-`)) return aJustifier('facture datée d\'un autre exercice : charge ou dette à trancher', 'periode-a-prouver');
  }
  /** @type {string[]} */ const raisons = [], codes = [];
  const ajoute = (/** @type {string} */ t, /** @type {string} */ c) => { raisons.push(t); codes.push(c); };
  if (blocage && /^[267]/.test(k.compte)) ajoute(blocage, /** @type {string} */ (codeBlocage(blocage) || 'cause-inconnue'));
  if (extournees.has(String(k.compte))) ajoute(CHARGE_EXTOURNEE, 'double-possible');
  const biens = [k.bien, u.bien, ...(v && Array.isArray(v.biens) ? v.biens : [])].filter(Boolean);
  if (debit && !quotes) ajoute('biens à quote-part non fournis', 'controle-non-fait');
  else if (debit && (k.quotePart || biens.some((b) => quotes.has(net(b))))) ajoute('part privée à retirer au 31/12', 'part-privee');
  else if (debit && !k.bien && !u.bien && v && Array.isArray(v.pieces) && biens.length && v.pieces.length > new Set(biens.map(net)).size) ajoute('bien non lu sur une pièce : part privée possible', 'bien-non-lu');
  else if (debit && !biens.length) ajoute('bien non lu, ni sur la règle ni sur la pièce : part privée possible', 'bien-non-lu');
  if (!verdicts || !verdicts.ok) ajoute((verdicts && verdicts.raison) || 'verdicts des pièces non fournis', 'controle-non-fait');
  else if (!v) { if (vs.length) ajoute('verdicts en double pour la ligne', 'controle-non-fait'); else ajoute('aucune pièce reliée', 'cause-inconnue'); }
  else if (v.verdict !== 'reliee') ajoute('aucune pièce reliée selon le juge des pièces', 'cause-inconnue');
  else if (v.montant_ocr !== false) ajoute('pièce au montant lu par OCR seulement', 'controle-non-fait');
  // lot A26j-6 : facture mensuelle payée ; elle répond seule à la réserve des à-nouveaux, jamais à une autre
  // lot A26j-10 : la raison propre reste dite quand la réserve générale tombe ; abonnement non jugé, ou autre règle : sa réserve écrite
  const juge = debit && x.abonnements.has(String(u.id));
  if (juge && raisons.every((r) => r === blocage)) { const non = x.abonnements.get(String(u.id)); if (non) ajoute(non, 'cause-inconnue'); else { raisons.length = 0; codes.length = 0; } }
  const propre = juge ? null : reserveRegle(cfg.reserves_regles, String(u.regle));
  if (propre) ajoute(propre, 'cause-inconnue');
  return { contre: k.compte, prouve: !raisons.length, raison: raisons.join(' ; ') || null, lib: null, ...(raisons.length ? { codes: uniques(codes) } : {}) };
}

/**
 * Lot A77b1 : biens d'une unité classée (ligne entière ou part de carte), lus sur la règle, l'unité et le verdict de sa pièce, en
 * identifiants de config/lmnp.json, triés, sans doublon. [] = inconnu, jamais deviné : un bien illisible ou inconnu, des verdicts absents
 * ou en double, une pièce qui peut dire un autre bien. Calculé à part de la contrepartie : aucun montant, compte, statut ni raison n'en dépend.
 */
function biensDe(/** @type {any} */ u, /** @type {any} */ x) {
  const { verdicts, regles } = x, table = x.pieces.biens;
  if (!table || !verdicts || !verdicts.ok) return [];
  const r = regles.get(u.regle), k = (r && r.categorie) || {};
  // sur le chemin par règle (statuts que contrepartie() ne traite pas avant la règle), une règle qui ne colle pas au classement ne dit rien
  if (!['a-prouver', 'annulee', 'hors-lmnp', 'perso', 'piece-attendue', 'piece-reliee'].includes(u.statut) && !coherent(u, r)) return [];
  const vs = verdicts.parLigne.get(String(u.id)) || [];
  if (vs.length > 1) return [];
  const v = vs.length === 1 ? vs[0] : null, aPieces = (/** @type {any} */ y) => Array.isArray(y) && y.length > 0;
  const lus = [k.bien, u.bien];
  if (!v) { if (aPieces(u.pieces)) return []; } else {
    if (Object.hasOwn(v, 'biens')) { if (!Array.isArray(v.biens)) return []; } else if (aPieces(v.pieces)) return [];
    const vb = Array.isArray(v.biens) ? v.biens : [];
    if (!vb.every((b) => typeof b === 'string')) return [];
    if (!k.bien && !u.bien && v.contrat !== true && Array.isArray(v.pieces) && v.pieces.length > new Set(vb.map(net)).size) return [];
    lus.push(...vb);
  }
  const dits = lus.filter((b) => b !== null && b !== undefined && b !== '');
  if (!dits.every((b) => typeof b === 'string')) return [];
  const ids = dits.map((b) => table.get(net(b)));
  return ids.every(Boolean) ? [...new Set(/** @type {string[]} */ (ids))].sort(parTexte) : [];
}

/** dépenses et avoirs reliés à une pièce : nombre par compte choisi et par raison d'attente ; total = toutes les lignes reliées */
function compterPieces(/** @type {any[]} */ l) {
  /** @type {Record<string, number>} */ const comptes = {}, /** @type {Record<string, number>} */ attente = {};
  for (const p of l) if (p.compte !== undefined) comptes[p.compte] = (comptes[p.compte] || 0) + 1; else attente[p.raison] = (attente[p.raison] || 0) + 1;
  return { total: l.length, comptes, attente };
}

/** choix de l'utilisateur ou papier lu, sinon null ; une ligne reliée reste comptée parmi les lignes reliées, avec sa raison (lot pieces-sans-usage-1) */
function tranchee(/** @type {any} */ x, /** @type {any} */ u, /** @type {string} */ date) {
  const c = x.decisions.contrepartie(u, date);
  if (c && u.statut === 'piece-reliee') x.comptage.push({ raison: c.raison });
  return c;
}

/** achat de carte : son compte contre celui de la carte, à la date d'achat (exercice d'avant : 1er janvier contre 108) */
function achatCarte(/** @type {any} */ u, /** @type {any} */ l, /** @type {any} */ x) {
  let c = tranchee(x, u, l.date) || contrepartie(u, x), date = u.date_achat;
  if (!(dateOk(date) && date <= l.date && date < `${x.an}-01-01`)) c = x.apres(c, u, l.date); // achat de l'exercice précédent : jamais une charge
  if (!dateOk(date) || date > l.date) { date = l.date; c = { ...c, prouve: false, raison: ['date d\'achat absente ou postérieure au prélèvement', c.raison].filter(Boolean).join(' ; '), codes: uniques([...(c.codes || (c.prouve ? [] : ['cause-inconnue'])), 'periode-a-prouver']) }; } else if (date < `${x.an}-01-01`) {
    date = `${x.an}-01-01`; c = { contre: x.cfg.exploitant, prouve: false, raison: 'achat de l\'exercice précédent : jamais une charge de l\'exercice', lib: 'Achat de l\'exercice précédent', codes: ['periode-a-prouver'] };
  }
  const m = Math.abs(u.montant), d = u.montant < 0;
  // lot dates-pieces-cb-tva-1 : la pièce est la ligne du relevé de carte (piece = u.id) ; sa date = date d'achat de cette ligne, réelle et au
  // plus tard le jour du prélèvement (A47 A-1 LPF), sinon aucune
  const pieceDate = dateOk(u.date_achat) && u.date_achat <= l.date ? { pieceDate: u.date_achat } : {};
  return { journal: x.cfg.journal_carte.code, journalLib: x.cfg.journal_carte.lib, date, ...pieceDate, piece: u.id, source: u.id, lib: c.lib || String(l.libelle || '').slice(0, 200), lignes: [
    { compte: x.cfg.carte, debit: d ? 0 : m, credit: d ? m : 0, statut: 'prouve' },
    { compte: c.contre, debit: d ? m : 0, credit: d ? 0 : m, statut: c.prouve ? 'reliee' : 'a-prouver', raison: c.raison, ...(!c.prouve && c.codes ? { causes: c.codes.map((code) => ({ code, ref: String(u.id) })) } : {}) }] };
}

/** contrôle de chaque relevé imprimé : début + lignes = fin, et fin = début du suivant du même compte */
function controlerReleves(/** @type {any[] | null | undefined} */ releves, /** @type {any[]} */ ecrites, /** @type {number} */ an, /** @type {any} */ ouverture, /** @type {any} */ fin) {
  const lus = parCanon((releves || []).filter(Boolean)), dans = (/** @type {any} */ d) => String(d || '').startsWith(`${an}-`);
  const out = lus.map((r) => {
    const n = lus.filter((y) => y.compte === r.compte && y.releve === r.releve).length;
    const etat = n > 1 ? 'en double' : !dateOk(r.debut) || !dateOk(r.fin) || !Number.isInteger(r.solde_debut) || !Number.isInteger(r.solde_fin) ? 'non fourni' : r.fin < `${an}-01-01` || r.debut > `${an}-12-31` ? 'hors exercice' : !dans(r.debut) || !dans(r.fin) ? 'à cheval'
      : r.solde_debut + ecrites.filter((l) => l.compte === r.compte && l.releve === r.releve).reduce((s, l) => s + l.montant, 0) === r.solde_fin ? 'juste' : 'faux';
    return { compte: r.compte, releve: r.releve, fin: r.fin, etat };
  });
  const connus = new Set(out.map((r) => `${r.compte}|${r.releve}`));
  for (const k of [...new Set(ecrites.map((l) => `${l.compte}|${l.releve}`))].filter((c) => !connus.has(c)).sort(parTexte)) { const [compte, ...r] = k.split('|'); out.push({ compte, releve: r.join('|'), fin: null, etat: 'non fourni' }); }
  const ruptures = [];
  for (const compte of [...new Set(lus.map((r) => r.compte))].sort(parTexte)) {
    const s = lus.filter((r, i) => r.compte === compte && dateOk(r.fin) && out[i].etat !== 'hors exercice').sort((a, b) => parTexte(a.fin, b.fin));
    for (let i = 1; i < s.length; i++) if (s[i].solde_debut !== s[i - 1].solde_fin) ruptures.push({ compte, releve: s[i].releve, raison: 'relevé manquant ou en double' });
  }
  // solde fourni par l'appelant contre solde imprimé du relevé qui commence le 1er janvier ou finit le 31 décembre
  const ecarts = lus.filter((r) => (r.debut === `${an}-01-01` && r.solde_debut !== (ouverture || {})[r.compte]) || (r.fin === `${an}-12-31` && r.solde_fin !== (fin || {})[r.compte])).map((r) => ({ compte: r.compte, releve: r.releve }));
  return { releves: out, ruptures, ecarts };
}

/** écriture reçue lisible : journal, date, jambes à compte et montants entiers positifs */
const bienFormee = (/** @type {any} */ o) => typeof o.journal === 'string' && /^[A-Z0-9]{2,6}$/.test(o.journal) && dateOk(o.date) && Array.isArray(o.lignes) && o.lignes.length > 1
  && o.lignes.every((/** @type {any} */ y) => y && /^\d{3,}$/.test(String(y.compte)) && [y.debit || 0, y.credit || 0].every((m) => Number.isInteger(m) && m >= 0));

/** écriture de passage : 512 contre 108 (m > 0 : débit du 512) */
const passage = (/** @type {any} */ cfg, /** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ m, /** @type {string} */ lib, /** @type {string} */ source) => ({ journal: cfg.passage.code, journalLib: cfg.passage.lib, date, piece: source, source, lib, statut: 'prouve',
  lignes: [{ compte: cfg.comptes[id], debit: Math.max(m, 0), credit: Math.max(-m, 0) }, { compte: cfg.exploitant, debit: Math.max(-m, 0), credit: Math.max(m, 0) }] });

/**
 * Lot A77g1 : extournes d'ouverture reçues (extournes-ouverture.js). Gardée = bien formée, journal OD, datée du 1/1, équilibrée, source
 * « extourne-ouverture- » unique, aucun compte réservé, à-nouveaux écrits ; seules ses lignes 408 au débit soldent un 408 d'ouverture,
 * et seulement si leur somme égale le solde d'ouverture au centime (par compte et auxiliaire). Charges créditées = comptes 6 de ses lignes.
 * @param {any} liste @param {{ an: number, ouvertes: Map<string, number>, ecrits: boolean, reserve: (c: any) => boolean, refusees: any[] }} o
 */
function extournesGardees(liste, { an, ouvertes, ecrits, reserve, refusees }) {
  const recues = Array.isArray(liste) ? parCanon(liste.filter(Boolean)) : [];
  let gardees = recues.filter((o) => {
    const ls = bienFormee(o) ? o.lignes : null;
    const ok = !!ls && ecrits && o.journal === JOURNAL_OD && o.date === `${an}-01-01` && typeof o.source === 'string' && o.source.startsWith(PREFIXE_EXTOURNE)
      && recues.filter((y) => y.source === o.source).length === 1 && ls.reduce((/** @type {number} */ t, /** @type {any} */ y) => t + (y.debit || 0) - (y.credit || 0), 0) === 0 && !ls.some((/** @type {any} */ y) => reserve(y.compte));
    if (!ok) refusees.push({ source: String(o.source || '?'), raison: ecrits ? 'extourne d\'ouverture mal formée ou en double' : 'à-nouveaux non écrits : extourne d\'ouverture non écrite' });
    return ok;
  });
  const cle408 = (/** @type {any} */ y) => `${y.compte}|${y.aux || y.auxLib || ''}`, de408 = (/** @type {any} */ o) => o.lignes.filter((/** @type {any} */ y) => est408(y.compte));
  // jusqu'à stabilité : une extourne dont un compte 408 ne tombe pas juste au centime n'est pas écrite (jamais une extourne partielle)
  /** @type {Set<string>} */ let soldes = new Set();
  for (;;) {
    /** @type {Map<string, number>} */ const parCle = new Map();
    for (const o of gardees) for (const y of de408(o)) parCle.set(cle408(y), (parCle.get(cle408(y)) || 0) + (y.debit || 0) - (y.credit || 0));
    soldes = new Set([...parCle].filter(([c, m]) => m !== 0 && (ouvertes.get(c) || 0) + m === 0).map(([c]) => c));
    const justes = gardees.filter((o) => de408(o).length > 0 && de408(o).every((y) => soldes.has(cle408(y))));
    if (justes.length === gardees.length) break;
    for (const o of gardees.filter((y) => !justes.includes(y))) refusees.push({ source: String(o.source), raison: 'extourne d\'ouverture qui ne solde pas le compte au centime' });
    gardees = justes;
  }
  const charges = new Set(gardees.flatMap((o) => o.lignes.filter((/** @type {any} */ y) => /^6/.test(String(y.compte)) && (y.credit || 0) > 0).map((/** @type {any} */ y) => String(y.compte))));
  return { gardees, soldes, charges };
}

function construire(/** @type {any} */ e) {
  const { an, banque, classement, cfgClassement, cfg, verdicts, releves, soldesOuverture, soldesFin, od, odPlateformes, biensQuotePart, tableaux, lus, pieces, biensConnus, decisions, libelles, dettesAvant } = e;
  const ouvertures = Array.isArray(e.ouvertures) && e.ouvertures.length ? e.ouvertures : null; // liste vide = non fournie, jamais « aucune dette »
  if (!Number.isInteger(an)) throw new Error('exercice illisible');
  const errs = erreursConfig(cfg);
  if (errs.length) throw new Error(`configuration : ${errs.join(' ; ')}`);
  const jl = journauxLmnp(cfg);
  if ('erreur' in jl) throw new Error(`configuration : ${jl.erreur}`);
  // écritures reçues : seulement les journaux des opérations diverses et des intermédiaires, libellé pris dans la liste
  const recevables = new Map(jl.liste.filter((j) => j.role === 'od' || j.role === 'intermediaires').map((j) => [j.code, j.lib]));
  if (!Array.isArray(banque)) throw new Error('journal de banque non fourni');
  if (!cfgClassement || !Array.isArray(cfgClassement.regles)) throw new Error('règles de classement non fournies');
  const tri = trierBanque(banque, an, cfg);
  // classement, regroupé par ligne imprimée
  /** @type {Map<string, any[]>} */ const parLigne = new Map();
  for (const c of (classement || []).filter((/** @type {any} */ y) => y && y.id)) { const b = String(c.id).replace(/#\d+$/, ''); parLigne.set(b, [...(parLigne.get(b) || []), c]); }
  const connues = new Set([...tri.retenues.map(cleDe), ...tri.zeros.map(cleDe), ...tri.illisibles.map((i) => i.ligne)]);
  const enTrop = [...parLigne].filter(([b]) => !connues.has(b)).flatMap(([, g]) => g.map((x) => String(x.id))).concat((classement || []).filter((/** @type {any} */ y) => !y || !y.id).map(() => '?')).sort(parTexte);
  const jugees = tri.retenues.map((l) => ({ l, u: /** @type {any} */ (unitesDe(l, parLigne.get(cleDe(l)))) }));
  // prélèvement de carte à zéro (achats = remboursements) : pas d'écriture de banque, mais ses achats sont écrits
  const zeros = tri.zeros.filter((l) => parLigne.has(cleDe(l))).map((l) => ({ l, u: /** @type {any} */ (unitesDe(l, parLigne.get(cleDe(l)))) }));
  const zerosFaux = zeros.filter(({ u }) => u.raison).map(({ l }) => cleDe(l));
  // à-nouveaux : comptes de passage refusés ; dette ou créance ouverte = charges, produits et immobilisations à prouver
  const refusees = [], fixes = new Set([...Object.values(cfg.comptes), cfg.virement_interne, cfg.attente, cfg.carte]);
  const reserve = (/** @type {any} */ c) => fixes.has(String(c)) || /^(512|58|471)/.test(String(c));
  const ouv = ouvertures ? parCanon(ouvertures.filter((/** @type {any} */ o) => o && (o.debit || o.credit))) : [];
  /** @type {Map<string, number>} */ const soldesAn = new Map();
  for (const o of ouv) { const c = `${o.compte}|${o.aux || o.auxLib || ''}`; soldesAn.set(c, (soldesAn.get(c) || 0) + (o.debit || 0) - (o.credit || 0)); } // par auxiliaire : deux tiers ne se compensent jamais
  for (const o of ouv) if (reserve(o.compte)) refusees.push({ source: `à-nouveau ${o.compte}`, raison: 'compte de passage ou d\'attente dans les à-nouveaux : aucun à-nouveau écrit' });
  // lot A77g1 : extournes d'ouverture (paramètre dédié), gardées seulement si les à-nouveaux sont écrits et l'écriture saine ; elles seules soldent un 408
  // à-nouveaux écrits seulement s'ils passent la garde du moteur (deux lignes au moins, comptes lisibles, centimes entiers, débit = crédit) :
  // sinon aucune extourne n'est gardée et aucune dette n'est soldée
  const ouvD = ouv.reduce((t, o) => t + (o.debit || 0), 0), ouvC = ouv.reduce((t, o) => t + (o.credit || 0), 0);
  const ouvEcrits = !!ouvertures && !refusees.some((r) => r.source.startsWith('à-nouveau ')) && ouv.length >= 2 && Number.isInteger(ouvD) && Number.isInteger(ouvC) && ouvD === ouvC
    && ouv.every((o) => /^\d{3,}$/.test(String(o.compte)));
  const ext = extournesGardees(e.odExtournes, { an, ouvertes: soldesAn, ecrits: ouvEcrits, reserve, refusees });
  const dettes = [...new Set([...soldesAn].filter(([c, s]) => estDette(c) && s !== 0 && !ext.soldes.has(c)).map(([c]) => c.split('|')[0]))].sort(parTexte);
  const blocage = !ouvertures ? 'à-nouveaux non fournis : une dette ou créance d\'avant peut être en cause' : dettes.length ? 'dette ou créance des à-nouveaux pas encore soldée' : null;
  // lot A26j-1 : la dette d'un fournisseur (compte 40) ne peut pas porter sur un intérêt lu sur le tableau du prêt et débité au même montant
  const blocagePrets = !ouvertures || dettes.some((c) => !c.startsWith('40')) ? blocage : null;
  // contreparties
  const declares = (cfgClassement.prets || []).filter((/** @type {any} */ p) => p && typeof p === 'object').map((/** @type {any} */ p) => (p.comptes === undefined || (Array.isArray(p.comptes) && p.comptes.every((/** @type {any} */ c) => /^\d{3,}$/.test(String(c)))) ? p : { ...p, comptes: [], illisible: true }));
  const regles = new Map(cfgClassement.regles.map((/** @type {any} */ r) => [r.id, r]));
  const unites = new Map([...jugees, ...zeros].flatMap(({ u }) => (u.entiere ? [u.entiere] : u.parts || [])).map((x) => [String(x.id), x]));
  const internes = jugees.filter(({ u }) => u.entiere && u.entiere.type === 'interne' && coherent(u.entiere, regles.get(u.entiere.regle))).map(({ l, u }) => ({ id: cleDe(l), compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, regle: u.entiere.regle }));
  const virements = virementsDuJournal({ internes, attendus: jugees.filter(({ l, u }) => l.montant < 0 && u.entiere && u.entiere.type === 'piece').map(({ l, u }) => ({ id: cleDe(l), compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, regle: u.entiere.regle, statut: u.entiere.statut, piece: true })), verdicts, cfg, regles });
  const quotes = Array.isArray(biensQuotePart) ? new Set([...biensQuotePart, ...Object.keys(cfgClassement.quotesParts || {})].map(net)) : null;
  // crédit qui peut rembourser un achat : tout sauf un loyer (classe 7), un prêt ou un virement classé par sa règle, ou une annulation déjà appariée
  const remboursable = (/** @type {any} */ y) => y.statut !== 'annulee' && !(coherent(y, regles.get(y.regle)) && (['interne', 'intermediaire', 'pret'].includes(y.type) || /^7/.test(String(y.pcg))));
  const credits = [...jugees, ...zeros].flatMap(({ l, u }) => (u.raison ? [l] : (u.entiere ? [u.entiere] : u.parts || []).filter(remboursable)).filter((/** @type {any} */ y) => y.montant > 0)
    .map((/** @type {any} */ y) => ({ date: dateOk(y.date_achat) && y.date_achat <= l.date ? y.date_achat : l.date, montant: y.montant, compte: l.compte, libelle: y === l || /#0$/.test(String(y.id)) ? l.libelle ?? null : (libelles || {})[y.id] ?? null })));
  /** @type {any[]} */ const comptage = [];
  // écritures reçues, refusées comprises : une charge ou une dette de même montant arrête une dépense sans justificatif
  const recues = parCanon([...(Array.isArray(od) ? od : []), ...(Array.isArray(odPlateformes) ? odPlateformes : [])].filter(Boolean));
  const deja = new Set([...recues.filter((o) => !marqueeAttente(o) && !ouvertureDuGerant(o, an, cfg)).flatMap((o) => (Array.isArray(o.lignes) ? o.lignes : [])).filter(Boolean).map((/** @type {any} */ y) => (/^6/.test(String(y.compte)) ? y.debit : /^4/.test(String(y.compte)) ? y.credit : 0)), ...[...soldesAn].filter(([c]) => estDette(c)).map(([, s]) => Math.abs(s))].filter((m) => m > 0));
  const contexte = contextePieces({ an, cfg: cfg.comptes_pieces, pieces, biensConnus, quotes, credits });
  const abonnements = ouvertures ? abonnementsPayes({ an, cfg, regles, unites: [...jugees, ...zeros].flatMap(({ u }) => (u.entiere ? [u.entiere] : [])), verdicts, pieces: contexte, ouvertures: ouv, deja }) : new Map();
  const impots = impotsPayes({ an, declares: cfg.taxes_foncieres, taxes: ouvertures ? e.taxes : null, pieces: contexte, ouvertures: ouv, deja, unites: [...jugees, ...zeros].flatMap(({ u }) => (u.entiere ? [u.entiere] : [])), biensConnus });
  const retraitsPaypal = creditsPaypal({ an, jeu: e.paypalBanque, classement });
  // lot attente-restes-1 : lignes de l'exercice suivant déjà lues avec la banque, créances des à-nouveaux et compte de recettes d'un bien (papiers-lus.js)
  const lignesSuivantes = banque.filter((/** @type {any} */ l) => l && dateOk(l.date) && l.date.startsWith(`${an + 1}-`)).map((/** @type {any} */ l) => ({ ...l, id: `${cleDe(l)}#0` }));
  const creances = ouvertures ? new Set([...[...soldesAn].filter(([c]) => /^4/.test(c)).map(([, s]) => s), ...ouv.filter((o) => /^4/.test(String(o.compte))).map((o) => o.debit || 0)].filter((m) => m > 0)) : null;
  const loyerDe = (/** @type {string} */ b) => { const bien = contexte.biens && contexte.biens.get(net(b)), compte = bien && Array.isArray(biensConnus) ? compteLoyer(bien, biensConnus) : null; return bien && compte ? { compte, bien } : null; };
  const x = { an, cfg, abonnements, impots, regles, prets: new Map(declares.map((/** @type {any} */ p) => [p.id, p])), verdicts, unites, blocage, extournees: ext.charges, virements,
    retraitsPaypal, quotes, comptage, pieces: contexte, decisions: jugeDecisions({ an, cfg, decisions, aPart: e.aPart ?? null, papiersLus: e.papiersLus ?? null, expliquees: retraitsPaypal, pieces: contexte, unites, nonClassees: jugees.filter(({ u }) => u.raison).map(({ l }) => l), lignesSuivantes, creances, compteLoyer: loyerDe, libelles, verdicts, biens: contexte.biens, quotes, credits, deja: dettesAvant ? new Set([...deja, ...dettesAvant.montants]) : deja, verifiable: !!ouvertures && Array.isArray(od), blocage, doubles: new Set(tri.doubles), regles, ...(dettesAvant ? { reglees: dettesAvant.lignes } : {}) }) };
  // lot dette-reglee-2 : ligne qui règle une dette de l'exercice précédent ; une charge répond à l'extourne du 408 seulement si le journal garde les extournes
  const extournesGardeesToutes = ext.gardees.length === (e.odExtournes || []).length;
  x.reglement = (/** @type {any} */ u) => {
    const r = dettesAvant ? dettesAvant.lignes.get(String(u.id)) : null;
    if (r) tranchee(x, u, u.date); // un choix sur cette ligne est refusé, et le dit
    if (r && u.statut === 'piece-reliee') comptage.push({ raison: 'règle une dette de l\'exercice précédent' });
    return !r ? null : r.sort === 'a-departager' && !extournesGardeesToutes ? { contre: cfg.attente, prouve: false, raison: r.raison, lib: A_JUSTIFIER, codes: [CAUSE_POSSIBLE] } : { contre: r.compte, prouve: false, raison: r.raison, lib: 'Règlement d\'une facture de l\'exercice précédent', codes: [r.cause] };
  };
  let nonLues = 0; // charges du début d'exercice gardées à prouver : dettes de l'exercice précédent non lues
  x.apres = (/** @type {any} */ c, /** @type {any} */ u, /** @type {string} */ date) => { const r = apresDettes(c, u, date, dettesAvant, cfg.attente, extournesGardeesToutes); if (r !== c && dettesAvant.etat === 'non-lue') nonLues += 1; if (r.contre !== c.contre && u.statut === 'piece-reliee' && comptage.length) comptage[comptage.length - 1] = { raison: 'paiement possible d\'une dette de l\'exercice précédent' }; return r; };
  /** @type {any[]} */ const lignes = [], propres = [], echeances = [], creditsAProuver = [];
  const pretsDe = (/** @type {any} */ l) => new Set((parLigne.get(cleDe(l)) || []).map((y) => { const k = (regles.get(y.regle) || {}).categorie; return k && k.type === 'pret' ? k.pret : null; }).filter(Boolean));
  const lettres = new Set(Array.isArray(e.lettres) ? e.lettres : []);
  /** @type {Map<string, { autre: string, compte: string }>} */ const annulees = new Map();
  /** @type {Map<string, string[]>} */ const codesParSource = new Map();
  for (const { l, u } of jugees) {
    const c0 = u.raison ? { contre: cfg.attente, prouve: false, raison: u.raison, lib: A_JUSTIFIER, codes: ['controle-non-fait'] } : u.entiere ? x.reglement(u.entiere) || x.apres(tranchee(x, u.entiere, l.date) || contrepartie(u.entiere, x), u.entiere, l.date) : { contre: cfg.carte, prouve: true, raison: null, lib: 'Prélèvement de la carte' };
    // lot A77ls : virement d'une plateforme lettré avec son document déjà relié (lettrage-statut.js) ; aucune autre raison n'est levée
    const lettre = c0.aLettrer === true && lettres.has(cleDe(l)), c = lettre ? { ...c0, prouve: true, raison: null } : c0;
    // lot lmnp-attente-en-face-1 : ligne entière au compte d'attente par le chemin « annulée » (jamais une décision, une part de carte ni une ligne en double)
    if (u.entiere && c.annule && c.contre === cfg.attente && c.annule.endsWith('#0') && !tri.doubles.includes(cleDe(l))) annulees.set(cleDe(l), { autre: c.annule.replace(/#0$/, ''), compte: l.compte });
    lignes.push({ id: cleDe(l), compte: l.compte, date: l.date, montant: l.montant, libelle: c.lib || l.libelle, regle: null, contre: c.contre, statut: c.prouve ? 'reliee' : 'a-prouver', raison: c.raison });
    if (!c.prouve && c.codes) codesParSource.set(cleDe(l), c.codes); // lot g4-verdicts-1 : posés après le moteur (il ne les recopie pas pour la banque)
    // toute ligne qui porte la règle d'un prêt compte, même « à prouver » : un crédit ou un deuxième débit n'est jamais ignoré
    for (const id of pretsDe(l)) echeances.push({ id: cleDe(l), pret: id, date: l.date, montant: l.montant, ecrite: c.pret === id, libelle: l.libelle, compte: l.compte });
    if (l.montant > 0 && !c0.prouve) creditsAProuver.push({ id: cleDe(l), montant: l.montant, date: l.date, libelle: l.libelle }); // lot A77m : id = retrait d'un crédit apparié ; date et libellé : virement d'un tiers ; lot A77ls : un crédit lettré y reste, le doute d'une échéance rendue aussi
    for (const p of u.parts || []) propres.push(achatCarte(p, l, x));
  }
  for (const { l, u } of zeros) for (const p of u.parts || []) propres.push(achatCarte(p, l, x));
  // lot lmnp-attente-en-face-1 : paires réciproques, même compte bancaire, deux lignes entières de l'exercice ; sources triées
  const annulations = [...annulees].filter(([a, y]) => { const b = annulees.get(y.autre); return a < y.autre && !!b && b.autre === a && b.compte === y.compte; }).map(([a, y]) => ({ sources: [a, y.autre] })).sort((p, q) => parTexte(p.sources.join(), q.sources.join()));
  // prêt touché par une ligne qui n'est pas écrite telle quelle : illisible, répétée, classée sans ligne de banque, ou part d'une carte à
  // zéro. Règle générale : une telle ligne met en doute le prêt de sa règle ; sans règle connue qui dise autre chose, tous les prêts (« * »)
  /** @type {Map<string, string>} */ const pretsDouteux = new Map();
  const douter = (/** @type {any[]} */ g, /** @type {string} */ raison) => {
    for (const k of g.length ? g.map((y) => (regles.get(y && y.regle) || {}).categorie) : [null]) if (!k || !k.type) pretsDouteux.set('*', `${raison}, sans règle connue : elle peut être une ligne du prêt`); else if (k.type === 'pret') pretsDouteux.set(String(k.pret), raison);
  };
  for (const c of new Set([...tri.illisibles.map((y) => y.ligne), ...tri.doubles])) douter(parLigne.get(c) || [], 'ligne de banque illisible ou en double');
  for (const y of classement || []) if (!y || !y.id || !connues.has(String(y.id).replace(/#\d+$/, ''))) { if (!(y && dateOk(y.date) && !y.date.startsWith(`${an}-`))) douter([y], 'classement sans ligne de banque'); }
  for (const { l, u } of zeros) if (u.raison || u.parts) for (const id of pretsDe(l)) pretsDouteux.set(String(id), 'part d\'un prélèvement de carte à zéro');
  const achats = propres.length, prets = partagePrets({ an, cfg, prets: declares, lignes: echeances, creditsAProuver, pretsDouteux, biensQuotePart, comptesOuverts: new Set(ouv.map((o) => String(o.compte))), soldesOuverts: ouvertures ? soldesAn : null, tableaux, lus, quotesParts: cfgClassement.quotesParts, blocage: blocagePrets });
  propres.push(...prets.od);
  for (const l of lignes) if (prets.partagees.has(l.id)) Object.assign(l, { statut: 'reliee', raison: null }); else if (prets.raisons.has(l.id)) {
    l.raison = `${l.raison} ; ${prets.raisons.get(l.id)}`;
    // lot causes-prets-1 : cause du texte de prêt après les causes d'origine, seulement sur une ligne à prouver qui en a déjà
    const c = l.statut === 'a-prouver' ? ajouterCausePret(codesParSource.get(l.id), prets.codes.get(l.id) || 'cause-inconnue') : undefined;
    if (c) codesParSource.set(l.id, c);
  }
  const comptes = Object.keys(cfg.comptes).sort(parTexte);
  for (const id of comptes) { const s = (soldesOuverture || {})[id]; if (Number.isInteger(s) && s !== 0) propres.push(passage(cfg, id, `${an}-01-01`, s, 'Solde d\'ouverture du compte suivi', `passage-ouverture|${id}`)); }
  // écritures reçues : une source en double, absente ou déjà prise n'est jamais écrite
  if (od && !Array.isArray(od)) refusees.push({ source: '?', raison: 'écritures reçues illisibles : une liste est attendue' });
  const prises = new Set([...lignes.map((l) => l.id), ...propres.map((p) => p.source), ...comptes.map((id) => `passage-cloture|${id}`), ...ext.gardees.map((o) => o.source)]);
  const gardees = recues.filter((o) => {
    if (!bienFormee(o)) { refusees.push({ source: String(o.source || '?'), raison: 'écriture mal formée' }); return false; }
    if (!recevables.has(o.journal)) { refusees.push({ source: String(o.source || '?'), raison: 'journal hors liste' }); return false; }
    const unique = typeof o.source === 'string' && o.source !== '' && !prises.has(o.source) && ![...SOURCES_PRETS, 'ouverture-', PREFIXE_EXTOURNE].some((d) => o.source.startsWith(d)) && recues.filter((y) => y.source === o.source).length === 1;
    const libre = !(o.lignes || []).some((/** @type {any} */ y) => y && reserve(y.compte)) || attenteDuGerant(o, an, cfg);
    if (!unique || !libre) refusees.push({ source: String(o.source || '?'), raison: unique ? 'compte de banque, de virement, d\'attente ou de carte dans une écriture de fin d\'année' : 'source absente ou en double' });
    return unique && libre;
  });
  const gardeesLib = gardees.map((o) => ({ ...o, journalLib: recevables.get(o.journal) }));
  // lot A77g1 : extournes d'ouverture (journal OD de la liste fermée), libellé lu dans la liste
  const extLib = ext.gardees.map((/** @type {any} */ o) => ({ ...o, journalLib: recevables.get(o.journal) ?? o.journalLib }));
  // moteur, première fois : contrôle des 512 au 31/12 AVANT la clôture ; deuxième fois avec la clôture si tout est juste
  const soldes = Object.fromEntries(comptes.filter((id) => Number.isInteger((soldesFin || {})[id])).map((id) => [id, { date: `${an}-12-31`, solde: soldesFin[id] }]));
  const entree = { an, cfg, lignes, ouvertures: refusees.some((r) => r.source.startsWith('à-nouveau ')) ? [] : ouv, attendu: lignes.length };
  const avant = construireJournal({ ...entree, od: [...propres, ...gardeesLib, ...extLib], soldes });
  const chaine = controlerReleves(releves, tri.retenues, an, soldesOuverture, soldesFin), sb = avant.controles.soldes_banque;
  const banqueJuste = comptes.every((id) => Number.isInteger((soldesOuverture || {})[id])) && sb.length === comptes.length && sb.every((s) => s.egal)
    && !!releves && !chaine.ruptures.length && !chaine.ecarts.length && chaine.releves.every((r) => ['juste', 'à cheval', 'hors exercice'].includes(r.etat)) && !tri.illisibles.length;
  const clotures = banqueJuste ? sb.filter((s) => s.journal !== 0).map((s) => passage(cfg, s.compte, `${an}-12-31`, -s.journal, 'Clôture du compte suivi', `passage-cloture|${s.compte}`)) : [];
  const fin = clotures.length ? construireJournal({ ...entree, od: [...propres, ...gardeesLib, ...extLib, ...clotures] }) : avant;
  refusees.push(...fin.controles.refusees);
  // lot A77b1 : biens sur la ligne de contrepartie des écritures de banque et d'achat de carte, posés avant l'empreinte du journal
  /** @type {Map<string, string[]>} */ const biensParSource = new Map();
  for (const { l, u } of jugees) { const lu = u.entiere && x.decisions.bienLu(u.entiere); biensParSource.set(cleDe(l), lu ? [lu] : u.entiere ? biensDe(u.entiere, x) : []); for (const p of u.parts || []) biensParSource.set(String(p.id), biensDe(p, x)); }
  for (const { u } of zeros) for (const p of u.parts || []) biensParSource.set(String(p.id), biensDe(p, x));
  for (const e of fin.ecritures) if ((e.origine === 'banque' || (e.origine === 'od' && e.journal === cfg.journal_carte.code)) && biensParSource.has(String(e.source)) && e.lignes.length === 2) e.lignes[1].biens = biensParSource.get(String(e.source));
  for (const e of fin.ecritures) if (e.origine === 'banque' && codesParSource.has(String(e.source)) && e.lignes.length === 2 && e.lignes[1].statut === 'a-prouver') e.lignes[1].causes = /** @type {string[]} */ (codesParSource.get(String(e.source))).map((code) => ({ code, ref: String(e.source) }));
  const solde = (/** @type {string} */ c) => (fin.balance[c] ? fin.balance[c].solde : 0), lb = fin.controles.lignes_banque, aProuver = fin.controles.a_prouver.length;
  const sans = x.decisions.bilan(), choisies = sans.comptees.length + sans.non_comptees.length;
  // lot SJ-2a : ce que l'écran montre, calculé ici une seule fois
  const attente = attenteParCause({ ecritures: fin.ecritures, balance: fin.balance, compte: cfg.attente, examinees: sans.examinees }), charges = chargesParStatut({ ecritures: fin.ecritures, balance: fin.balance, comptees: sans.comptees, total: sans.total });
  /** @type {{ code: string, nombre?: number }[]} */ const raisons = [];
  const si = (/** @type {any} */ oui, /** @type {string} */ code, /** @type {number} */ nombre = 0) => { if (oui) raisons.push(nombre ? { code, nombre } : { code }); };
  si(!lignes.length, 'aucune-ligne-de-banque');
  si(!classement, 'classement-non-fourni');
  si(!fin.controles.equilibre || lb.attendu !== lb.ecritures, 'moteur-faux');
  si(!banqueJuste, 'banque-non-controlee');
  si(chaine.ruptures.length, 'releve-manquant-ou-en-double', chaine.ruptures.length);
  si(chaine.ecarts.length, 'solde-fourni-different-du-releve', chaine.ecarts.length);
  si(tri.illisibles.length, 'lignes-illisibles', tri.illisibles.length);
  si(tri.doubles.length, 'lignes-en-double', tri.doubles.length);
  si(enTrop.length, 'classement-en-trop', enTrop.length);
  const cd = jugees.filter(({ u }) => u.raison === 'identifiant en double au classement').length;
  si(cd, 'classement-en-double', cd);
  si(zerosFaux.length, 'detail-de-carte-illisible', zerosFaux.length);
  si(refusees.length, 'ecritures-refusees', refusees.length);
  si(solde(cfg.attente), 'attente-non-soldee');
  si(solde(cfg.virement_interne), 'virements-non-soldes');
  si(solde(cfg.carte), 'carte-non-soldee');
  si(aProuver - choisies, 'lignes-a-prouver', aProuver - choisies);
  si(choisies, 'sans-justificatif', choisies);
  si(sans.refusees.length, 'decisions-refusees', sans.refusees.length);
  si(e.aPart && !e.aPart.ok, 'non-rattache-illisible');
  si(e.papiersLus && !e.papiersLus.ok, 'papiers-lus-illisible');
  si(!attente, 'attente-incoherente');
  si(!charges, 'charges-incoherentes');
  const memes = (/** @type {any} */ p) => prets.prets.filter((y) => y.compte === p.compte), partage = (/** @type {any} */ p) => declares.filter((/** @type {any} */ y) => (y.comptes || []).includes(p.compte)).length > memes(p).length;
  // deux prêts sur le même compte : comparés ensemble, seulement si tous sont complets
  const restes = prets.prets.map((p) => (p.complet && ouvertures && !partage(p) && memes(p).every((y) => y.complet) ? { ...p, ecart_restant_du: -solde(p.compte) - memes(p).reduce((t, y) => t + y.restant_du, 0) } : { ...p, comparaison: 'restant dû non comparé : prêt incomplet, à-nouveaux absents ou autre prêt du même compte non calculé' })), incomplets = restes.filter((p) => !p.complet).length;
  si(incomplets, 'echeances-de-pret-incompletes', incomplets);
  si(restes.some((p) => p.ecart_restant_du), 'capital-restant-du-different');
  si(!ouvertures, 'a-nouveaux-non-fournis');
  si(dettes.length, 'dettes-ou-creances-ouvertes', dettes.length);
  si(!od, 'ecritures-de-fin-d-annee-non-fournies');
  // lot achats-decembre-carte-1 : achats de carte de décembre débités en janvier (veille-cloture.js, fourni par l'appelant ; absent = non lus) ;
  // lot factures-dites-1 : factures de l'exercice (factures-dites.js) ; liste absente = « non lues », bloquante
  const veille = e.veille ?? null, codesAchats = codesAchatsDecembre(veille);
  for (const x of codesAchats) raisons.push(x);
  const dites = facturesDites({ an, factures: e.factures ?? null, veille, ecritures: fin.ecritures });
  for (const x of dites.codes) raisons.push(x);
  si(true, 'operations-hors-comptes-suivis-a-prouver'); // lot hors-suivis-a-prouver-1 : réponse de l'exploitant (27/12) « on ne peut pas le savoir » : limite à prouver, listée, jamais prouvée
  si(true, 'validation-dans-un-autre-lot');
  return {
    version: VERSION_JOURNAL_LMNP, moteur: fin.version, an, statut: 'brouillon', raisons, annulations, ecritures: fin.ecritures, balance: fin.balance, controles: fin.controles,
    controles_banque: { ...chaine, soldes: sb }, prets: restes, sans_justificatif: { ...sans, attente, charges }, empreinte: createHash('sha256').update(canon(fin.ecritures)).digest('hex'),
    listes: { achats_decembre: listeAchats(veille, codesAchats), factures: dites.liste, zeros: tri.zeros.map(cleDe), details_illisibles: zerosFaux, doubles: tri.doubles, illisibles: tri.illisibles, classement_en_trop: enTrop, dettes_ouvertes: dettes, refusees, extournes_ouverture: { ecrites: ext.gardees.map((o) => ({ source: o.source, comptes: [...new Set(o.lignes.filter((/** @type {any} */ y) => est408(y.compte)).map((/** @type {any} */ y) => String(y.compte)))], reglement: REGLEMENT })), causes: Array.isArray(e.causesExtournes) ? e.causesExtournes : [] },
      ...(dettesAvant && dettesAvant.etat !== 'aucune' ? { dettes_avant: { etat: dettesAvant.etat, non_lues: nonLues, dettes: dettesAvant.dettes } } : {}) },
    compteurs: { imprimees: tri.imprimees, ecritures_banque: lb.ecritures, achats_carte: achats, pieces_reliees: compterPieces(comptage), a_prouver: aProuver, sans_justificatif: choisies, cloture: banqueJuste }
  };
}

/**
 * Journal de l'exercice (toujours « brouillon » dans ce lot), ou { erreur } si une entrée obligatoire manque : jamais une exception.
 * @param {{ an: number, banque: any[] | null, classement?: any[] | null, cfgClassement: any, cfg?: any, verdicts?: any, releves?: any[] | null,
 *   soldesOuverture?: Record<string, number> | null, soldesFin?: Record<string, number> | null, ouvertures?: any[] | null, od?: any[] | null, odPlateformes?: any[] | null, odExtournes?: any[] | null, causesExtournes?: any[] | null, biensQuotePart?: string[] | null,
 *   tableaux?: any[] | null, lus?: Record<string, any> | null, pieces?: any[] | null, biensConnus?: any[] | null, decisions?: Record<string, any> | null, libelles?: Record<string, string> | null, paypalBanque?: { cle: string, valeur: any } | null, dettesAvant?: any, veille?: any, factures?: any, aPart?: any, papiersLus?: any }} e
 *   banque : lignes du journal de banque (compte, releve, rang, date, montant signé, libelle), toutes dates ; classement : lignes du jeu
 *   « classement » ; cfgClassement : config/classement.json ; verdicts : verdictsDuJeu() (compta/faits/classement-verdicts.js) ; releves :
 *   { compte, releve, debut, fin, solde_debut, solde_fin } imprimés ; soldesOuverture, soldesFin : solde imprimé de chaque compte suivi au
 *   1er janvier et au 31 décembre ; ouvertures : à-nouveaux ; od : écritures de fin d'année déjà calculées ; odPlateformes : loyers et commissions (journal-plateformes.js) ; odExtournes, causesExtournes : extournes d'ouverture et causes par compte (extournes-ouverture.js) ; biensQuotePart : noms (id, nom,
 *   nom court) des biens à quote-part non prouvée (compta/preuves › biensAQuotePart) ; absent = toute dépense reste à prouver ;
 *   tableaux, lus : tableaux d'amortissement déclarés et textes lus, mêmes entrées que controlePrets ; pieces : piecesDeLAnnee, tous
 *   domaines ; biensConnus : biens de config/lmnp.json ; l'un des deux absent = dépenses reliées au compte d'attente ;
 *   decisions : dépenses sans justificatif tranchées par l'utilisateur (sans-justificatif.js), par identifiant d'unité ; libelles : libellé de chaque unité ; aPart : lireMisesAPart ; papiersLus : lirePapiersLus ;
 *   paypalBanque : jeu actif « paypal-banque » (paypal-lien.js) ; absent = aucun crédit relié à un retrait PayPal
 * @returns {any}
 */
/** liste rangée des achats de décembre : état, nombres par motif, opérations (id, compte, motif, statut, pièces) ; ni montant, ni libellé, ni vendeur */
function listeAchats(/** @type {any} */ v, /** @type {{ code: string }[]} */ codes) {
  if (codes.some((x) => x.code === 'achats-de-decembre-non-lus')) return { etat: 'inconnu', pas_carte: 0, motifs: {}, operations: [], raisons: v && Array.isArray(v.raisons) ? v.raisons.map(String) : ['veille non fournie'] };
  const ops = v.operations.map((/** @type {any} */ o) => ({ id: String(o.id), compte: String(o.compte), motif: String(o.motif), statut: String(o.statut), pieces: Array.isArray(o.pieces) ? o.pieces.map(String) : [] }));
  /** @type {Record<string, number>} */ const motifs = {};
  for (const o of v.operations) if (o.statut !== 'dette-deja-ecrite' && !achatAEcrire(o)) { const k = motifAchat(o); motifs[k] = (motifs[k] || 0) + 1; }
  return { etat: 'lu', pas_carte: Number.isSafeInteger(v.pas_carte) ? v.pas_carte : 0, motifs, operations: ops, raisons: [] };
}

export function journalLmnp(e) {
  try { return construire({ ...e, cfg: e.cfg || CONFIG }); } catch (x) { return { version: VERSION_JOURNAL_LMNP, erreur: String((x && /** @type {any} */ (x).message) || x) }; }
}
