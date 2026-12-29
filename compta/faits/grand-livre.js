// Lot A77gm (étape 77, c10, 24/12/2026) : grand livre de la location meublée, tiré du journal rangé (base-journal-lmnp:<an>).
// Règle : config/decisions-compta.json › lmnp-grand-livre (C. com. art. R123-173 à R123-175). Cas : docs/lancements/LOT-A77gm.json.
// Lot grand-livre-entite-1 (28/12/2026) : même module pour une société, tiré du jeu « journal-<e> » actif (règle entite-grand-livre,
// PCG art. 1021-1, 1021-2, 1031-3, 1032-1). Cas : docs/lancements/LOT-grand-livre-entite-1.json.
// Aucun chiffre nouveau : les lignes sont celles du journal ; débit, crédit, solde, statut et lignes à prouver de chaque compte sont LUS
// dans la balance du même journal ; le solde après chaque ligne vient de la seule fonction de solde (journal.js › cumuler) ; le dernier
// solde courant, les sommes et les comptes de lignes sont des contrôles : au moindre écart, rien n'est rendu.
// Fonctions pures, montants en centimes ; lu par api/_compta_grand_livre.js, jamais rangé en base.
import { createRequire } from 'node:module';
import { cumuler, prouvee } from './journal.js';
import { douteuse } from './journal-entite.js';
import { REPRIS } from '../preuves/reprise-n1.js';

const req = createRequire(import.meta.url);
const PCG = /** @type {Record<string, string>} */ (req('../../config/grand-livre.json').intitules_pcg);
const PLAN = req('../../config/plan-comptable-lmnp.json'), JOURNAL = req('../../config/journal-entites.json').lmnp;
export const VERSION_GRAND_LIVRE = 'grand-livre-2';
/** d'où vient l'écriture. Le journal ne dit pas s'il existe une facture ou une autre pièce : jamais affirmé ici */
const ORIGINES = /** @type {Record<string, string>} */ ({ ouverture: 'à-nouveau', banque: 'ligne de relevé', od: 'écriture de l’appli', piece: 'écriture de l’appli' });
/** ce que ce grand livre ne contrôle pas : dit avec la date du calcul */
export const LIMITES = ['La référence est celle du journal : elle ne prouve pas qu’une pièce existe.', 'Changés après la date du calcul, ceux-ci ne sont pas vus : à-nouveaux, journal de banque, tableaux de prêt, plateformes, gérants, conciergerie, autre profil, pièces, réglages de TVA et de taxe de séjour.'];
/** lot grand-livre-entite-1 : ce que le grand livre d'une société ne contrôle pas (aucune limite propre à la location meublée) */
export const LIMITES_ENTITE = ['La référence est celle du journal : elle ne prouve pas qu’une pièce existe.', 'Le journal peut dater d’avant un changement de ses sources (classement, relevés, pièces, réglages, code) : aucun contrôle « à recalculer » ici ; la date du calcul est donnée.'];
export const DIT_REPRIS = 'repris de N-1, jamais une preuve';

const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const rang = (/** @type {any} */ e) => (e.origine === 'ouverture' ? 0 : 1);
const entier = (/** @type {any} */ v) => Number.isInteger(v);
const reserveLue = (/** @type {any} */ r) => !!r && typeof r.code === 'string' && !!r.code;

/** numéro de compte → intitulé écrit dans les réglages ; deux intitulés différents = aucun des deux @param {any} plan @param {any} journal */
function intitulesPropres(plan, journal) {
  /** @type {Map<string, string | null>} */ const m = new Map();
  const noter = (/** @type {string} */ c, /** @type {any} */ lib) => { if (typeof lib === 'string' && lib) m.set(c, m.has(c) && m.get(c) !== lib ? null : lib); };
  const lire = (/** @type {any} */ o) => { if (!o || typeof o !== 'object') return; if (typeof o.compte === 'string') noter(o.compte, o.lib); if (typeof o.amort === 'string') noter(o.amort, o.amortLib); for (const v of Object.values(o)) lire(v); };
  lire(plan);
  for (const [id, c] of Object.entries(journal.comptes || {})) noter(String(c), journal.journaux && journal.journaux[id] ? journal.journaux[id].lib : null);
  if (journal.non_rattache) noter(journal.non_rattache.compte, journal.non_rattache.lib);
  return m;
}
const PROPRES = intitulesPropres(PLAN, JOURNAL);

/** intitulé propre, sinon celui du plan comptable général au début le plus long, sinon null
 * @param {string} compte @param {Map<string, string | null>} [propres] @param {Record<string, string>} [pcg] @returns {string | null} */
export function intituleDe(compte, propres = PROPRES, pcg = PCG) {
  const lib = propres.get(compte);
  if (lib) return lib;
  for (let n = compte.length; n > 0; n--) if (Object.hasOwn(pcg, compte.slice(0, n))) return pcg[compte.slice(0, n)];
  return null;
}

/** écriture lisible : numéro, date de l'année, montants entiers, équilibre @param {any} e @param {number} an */
function ecritureLisible(e, an) {
  if (!e || typeof e.num !== 'string' || !e.num || !Object.hasOwn(ORIGINES, e.origine) || typeof e.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !e.date.startsWith(`${an}-`) || !Array.isArray(e.lignes) || !e.lignes.length) return false;
  if (!e.lignes.every((/** @type {any} */ l) => l && /^\d{3,}$/.test(String(l.compte)) && entier(l.debit) && entier(l.credit) && typeof l.statut === 'string')) return false;
  return e.lignes.reduce((/** @type {number} */ s, /** @type {any} */ l) => s + l.debit - l.credit, 0) === 0;
}

/**
 * Lignes rangées par compte et comptes lus dans la balance, ou null au moindre écart avec la balance. Contrôles : mêmes comptes des deux
 * côtés ; pour chaque compte, Σ débits, Σ crédits, dernier solde courant et lignes à prouver (selon le prédicat du journal) = balance ;
 * nombre de lignes = nombre de jambes ; Σ débits = Σ crédits des lignes. Montants rendus : ceux de la balance.
 * @param {any[]} lues écritures lisibles @param {Record<string, any>} balance
 * @param {{ intitule: (c: string) => string | null, douteuse: (l: any) => boolean, etat: (l: any) => { statut: string, raison: string | null }, tiers: (compte: string, l: any) => string | null, statutCompte: boolean }} o
 */
function livre(lues, balance, o) {
  // à-nouveaux, puis date, puis numéro (code du journal, puis rang) : l'ordre reçu ne compte pas
  const ecritures = [...lues].sort((a, b) => rang(a) - rang(b) || parTexte(a.date, b.date) || parTexte(a.num, b.num));
  /** @type {Map<string, any>} */ const m = new Map();
  for (const e of ecritures) for (const l of e.lignes) {
    const compte = String(l.compte), c = m.get(compte) || { compte, cumul: { debit: 0, credit: 0, solde: 0 }, a_prouver: 0, lignes: [] };
    cumuler(c.cumul, l);
    if (o.douteuse(l)) c.a_prouver++;
    c.lignes.push({ date: e.date, journal: e.journal, num: e.num, origine: ORIGINES[e.origine], reference: e.piece || null, libelle: e.lib || '', tiers: o.tiers(compte, l), debit: l.debit, credit: l.credit, solde: c.cumul.solde, ...o.etat(l) });
    m.set(compte, c);
  }
  const egal = (/** @type {any} */ c) => { const b = Object.hasOwn(balance, c.compte) ? balance[c.compte] : null; return !!b && [b.debit, b.credit, b.solde, b.a_prouver].every(entier) && b.debit === c.cumul.debit && b.credit === c.cumul.credit && b.solde === c.cumul.solde && b.a_prouver === c.a_prouver; };
  const vus = [...m.values()].sort((a, b) => parTexte(a.compte, b.compte)), jambes = ecritures.reduce((s, e) => s + e.lignes.length, 0);
  const lu = (/** @type {string} */ k) => vus.reduce((s, c) => s + c.cumul[k], 0); // Σ des lignes, contrôle seulement
  if (Object.keys(balance).length !== vus.length || !vus.every(egal) || vus.reduce((s, c) => s + c.lignes.length, 0) !== jambes || lu('debit') !== lu('credit')) return null;
  const comptes = vus.map((c) => { const b = balance[c.compte]; return { compte: c.compte, intitule: o.intitule(c.compte), debit: b.debit, credit: b.credit, solde: b.solde, ...(o.statutCompte ? { statut: b.statut } : {}), a_prouver: b.a_prouver, nb_lignes: c.lignes.length, lignes: c.lignes }; });
  const somme = (/** @type {string} */ k) => comptes.reduce((s, c) => s + /** @type {any} */ (c)[k], 0), total = { debit: somme('debit'), credit: somme('credit') };
  return { comptes, total, lignes: jambes, a_prouver: somme('a_prouver') };
}

/**
 * Lot grand-livre-champs-1 : ligne de relevé de chaque écriture d'origine « banque », recopiée de sa première ligne (le moteur du journal y range
 * le compte bancaire). Rendue seulement si ce compte est celui du journal de l'écriture dans les réglages et le seul compte bancaire de
 * l'écriture ; sinon l'écriture est comptée illisible. Les autres origines n'en ont pas, même si elles touchent un compte bancaire.
 * @param {any[]} ecritures écritures lisibles @param {any} cfg réglages du journal : comptes et journaux par compte bancaire
 * @returns {{ releves: Record<string, { date: string, compte: string, debit: number, credit: number }>, releves_illisibles: number }}
 */
function relevesDe(ecritures, cfg) {
  const banques = Object.entries((cfg && cfg.comptes) || {}).map(([id, c]) => ({ compte: String(c), code: cfg.journaux && cfg.journaux[id] ? cfg.journaux[id].code : null }));
  const estBanque = (/** @type {any} */ l) => banques.some((b) => b.compte === String(l.compte));
  /** @type {Record<string, any>} */ const releves = {}; let illisibles = 0;
  for (const e of ecritures) {
    if (e.origine !== 'banque') continue;
    const [l, ...suite] = e.lignes, compte = String(l.compte);
    if (banques.some((b) => b.compte === compte && b.code && b.code === e.journal) && !suite.some(estBanque)) releves[e.num] = { date: e.date, compte, debit: l.debit, credit: l.credit };
    else illisibles++;
  }
  return { releves, releves_illisibles: illisibles };
}

/** statut d'une ligne de la location meublée @param {any} l */
const etatLmnp = (l) => { const prouve = prouvee(l); return { statut: prouve ? 'prouvé' : 'à prouver', raison: prouve ? null : l.raison || 'à prouver' }; };

/**
 * Grand livre d'un journal rangé, ou { code } sans aucun montant.
 * @param {any} v valeur de base-journal-lmnp:<an> @param {number} an @param {{ cfg?: any }} [o] réglages du journal, ceux de config/ par défaut
 * @returns {any} { code: null, version, an, maj, statut, complet, reserves, comptes, total, lignes, a_prouver, limites, sans_intitule, ecritures, ecritures_refusees, releves, releves_illisibles }
 */
export function grandLivre(v, an, { cfg = JOURNAL } = {}) {
  if (!v) return { code: 'pas-calcule' };
  if (v.erreur) return { code: 'journal-en-erreur' };
  const j = v.journal, refusees = j && j.listes ? j.listes.refusees : null;
  if (v.an !== an || !j || j.an !== an || typeof v.maj !== 'string' || typeof j.statut !== 'string' || !Array.isArray(j.ecritures) || !j.ecritures.length || !j.balance || typeof j.balance !== 'object' || !Array.isArray(refusees)
    || ![j.raisons, v.raisons].every((l) => Array.isArray(l) && l.every(reserveLue)) || !j.ecritures.every((/** @type {any} */ e) => ecritureLisible(e, an))
    || new Set(j.ecritures.map((/** @type {any} */ e) => e.num)).size !== j.ecritures.length) return { code: 'journal-illisible' };
  const r = livre(j.ecritures, j.balance, { intitule: (c) => intituleDe(c), douteuse: (l) => !prouvee(l), etat: etatLmnp, tiers: (_c, l) => l.auxLib || l.aux || null, statutCompte: false });
  if (!r) return { code: 'grand-livre-different' };
  const reserves = [...j.raisons, ...v.raisons], { comptes } = r;
  return { code: null, version: VERSION_GRAND_LIVRE, an, maj: v.maj, statut: j.statut, complet: !reserves.length, reserves, comptes, total: r.total, lignes: r.lignes, a_prouver: r.a_prouver,
    limites: LIMITES, sans_intitule: comptes.filter((c) => !c.intitule).map((c) => c.compte), ecritures: j.ecritures.length, ecritures_refusees: refusees.length, ...relevesDe(j.ecritures, cfg) };
}

/** intitulés propres d'une société : journal de chaque compte bancaire, nom imprimé de chaque compte de tiers (compte_libelle) ; deux intitulés différents = aucun @param {any} cfg */
function intitulesEntite(cfg) {
  /** @type {Map<string, string | null>} */ const m = new Map();
  const noter = (/** @type {any} */ c, /** @type {any} */ lib) => { if (typeof c === 'string' && typeof lib === 'string' && lib) m.set(c, m.has(c) && m.get(c) !== lib ? null : lib); };
  for (const [id, c] of Object.entries((cfg && cfg.comptes) || {})) noter(c, cfg.journaux && cfg.journaux[id] ? cfg.journaux[id].lib : null);
  const cl = cfg && cfg.compte_libelle, tables = Array.isArray(cl) ? cl : cl ? [cl] : [];
  for (const t of tables) for (const [nom, c] of Object.entries((t && t.noms) || {})) noter(c, nom);
  return m;
}

/** statut d'une ligne d'une société : prédicat du journal (journal-entite.js › douteuse) ; reprise des comptes approuvés dite à part @param {any} l */
const etatEntite = (l) => (douteuse(l) ? { statut: 'à prouver', raison: l.raison || 'à prouver' } : l.statut === REPRIS ? { statut: DIT_REPRIS, raison: l.raison || null } : { statut: 'prouvé', raison: null });
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);

/**
 * Lot grand-livre-entite-1 : grand livre d'une société, tiré du jeu « journal-<e> » actif (jamais le provisoire), ou { code } sans montant.
 * @param {{ cle: string, valeur: any, le?: string } | null} actif faits.jeuActifDate(`journal-<e>`, an) @param {number} an @param {string} E entité en majuscules
 * @param {{ cfg: any, gel: any }} o réglages du journal de l'entité ; gel = compta/preuves/journal-fige.js › etatGel
 * @returns {any} mêmes champs que grandLivre(), avec entite et jeu
 */
export function grandLivreEntite(actif, an, E, { cfg, gel }) {
  if (!actif) return { code: 'pas-calcule' };
  const v = actif.valeur, cle = new RegExp(`^jeu:journal-${String(E).toLowerCase()}:${an}:[0-9a-f]{64}$`);
  if (objet(v) && v.erreur) return { code: 'journal-en-erreur' };
  if (!objet(v) || !cle.test(String(actif.cle)) || v.entite !== E || typeof actif.le !== 'string' || Number.isNaN(Date.parse(actif.le)) || !Array.isArray(v.ecritures) || !v.ecritures.length || !objet(v.balance)
    || !(v.auxiliaires === undefined || objet(v.auxiliaires)) || !objet(v.controles) || !Array.isArray(v.controles.refusees) || !Array.isArray(v.statuts)
    || !v.ecritures.every((/** @type {any} */ e) => ecritureLisible(e, an)) || new Set(v.ecritures.map((/** @type {any} */ e) => e.num)).size !== v.ecritures.length) return { code: 'journal-illisible' };
  const aux = v.auxiliaires || {}, propres = intitulesEntite(cfg);
  const tiers = (/** @type {string} */ compte, /** @type {any} */ l) => (l.aux ? (aux[compte] && aux[compte][l.aux] && aux[compte][l.aux].lib) || l.aux : null);
  const r = livre(v.ecritures, v.balance, { intitule: (c) => intituleDe(c, propres), douteuse, etat: etatEntite, tiers, statutCompte: true });
  if (!r) return { code: 'grand-livre-different' };
  const reserves = [...v.statuts.filter((/** @type {any} */ s) => s && s.statut !== 'prouve').map((/** @type {any} */ s) => ({ code: String(s.quoi), statut: s.statut })), ...(v.controles.ok === true ? [] : [{ code: 'controles-du-journal' }])];
  const valide = !!gel && gel.etat === 'ok' && !!gel.fiche && gel.fiche.cle === actif.cle, { comptes } = r;
  return { code: null, version: VERSION_GRAND_LIVRE, entite: E, an, jeu: actif.cle, maj: actif.le, statut: valide ? 'validé' : 'brouillon', complet: !reserves.length, reserves, comptes, total: r.total, lignes: r.lignes, a_prouver: r.a_prouver,
    limites: LIMITES_ENTITE, sans_intitule: comptes.filter((c) => !c.intitule).map((c) => c.compte), ecritures: v.ecritures.length, ecritures_refusees: v.controles.refusees.length, ...relevesDe(v.ecritures, cfg) };
}

const cel = (/** @type {any} */ v) => { const s = String(v ?? '').replace(/\s+/g, ' '), t = /^ ?[=+\-@]/.test(s) ? `'${s}` : s; return /[;"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const euros = (/** @type {number} */ c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`;
const jour = (/** @type {string} */ d) => d.split('-').reverse().join('/');

/** export pour un tableur (« ; ») : l'état du journal en tête, puis une ligne par ligne du grand livre et un total par compte @param {any} g grandLivre(), code null */
export function csvGrandLivre(g) {
  const reserves = g.reserves.map((/** @type {any} */ r) => (r.nombre ? `${r.code} (${r.nombre})` : r.code)).join(', ') || 'aucune';
  const L = [
    [cel(`Grand livre de contrôle ${g.entite ? `${g.entite} ` : ''}${g.an}, ${g.statut}`)], ['Journal calculé le', cel(g.maj)], ...g.limites.map((/** @type {string} */ x) => ['Limite', cel(x)]), ['Réserves ouvertes', cel(reserves)], ['Lignes à prouver', g.a_prouver], ['Écritures refusées, absentes d’ici', g.ecritures_refusees], [],
    ['Compte', 'Intitulé', 'Date', 'Journal', 'Écriture', 'Origine', 'Référence', 'Libellé', 'Tiers', 'Débit', 'Crédit', 'Solde', 'Statut', 'Raison']
  ];
  for (const c of g.comptes) {
    for (const l of c.lignes) L.push([c.compte, cel(c.intitule), jour(l.date), cel(l.journal), cel(l.num), l.origine, cel(l.reference), cel(l.libelle), cel(l.tiers), euros(l.debit), euros(l.credit), euros(l.solde), l.statut, cel(l.raison)]);
    L.push([c.compte, cel(`Total ${c.intitule || c.compte}`), '', '', '', '', '', '', '', euros(c.debit), euros(c.credit), euros(c.solde), c.a_prouver ? `${c.a_prouver} à prouver` : c.statut === REPRIS ? 'repris de N-1' : 'prouvé', '']);
  }
  return '\uFEFF' + L.map((l) => l.join(';')).join('\r\n') + '\r\n';
}
