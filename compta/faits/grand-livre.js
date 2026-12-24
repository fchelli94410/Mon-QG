// Lot A77gm (étape 77, c10, 24/12/2026) : grand livre de la location meublée, tiré du journal rangé (base-journal-lmnp:<an>).
// Règle : config/decisions-compta.json › lmnp-grand-livre (C. com. art. R123-173 à R123-175). Cas : docs/lancements/LOT-A77gm.json.
// Aucun chiffre nouveau : les lignes sont celles du journal, et chaque compte est comparé à la balance du même journal ; au moindre écart,
// rien n'est rendu. Fonctions pures, montants en centimes ; lu par api/_compta_grand_livre.js, jamais rangé en base.
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const PCG = /** @type {Record<string, string>} */ (req('../../config/grand-livre.json').intitules_pcg);
const PLAN = req('../../config/plan-comptable-lmnp.json'), JOURNAL = req('../../config/journal-entites.json').lmnp;
export const VERSION_GRAND_LIVRE = 'grand-livre-1';
/** d'où vient l'écriture. Le journal ne dit pas s'il existe une facture ou une autre pièce : jamais affirmé ici */
const ORIGINES = /** @type {Record<string, string>} */ ({ ouverture: 'à-nouveau', banque: 'ligne de relevé', od: 'écriture de l’appli', piece: 'écriture de l’appli' });
/** ce que ce grand livre ne contrôle pas : dit avec la date du calcul */
export const LIMITES = ['La référence est celle du journal : elle ne prouve pas qu’une pièce existe.', 'Changés après la date du calcul, ceux-ci ne sont pas vus : à-nouveaux, journal de banque, tableaux de prêt, plateformes, gérants, conciergerie, autre profil, pièces, réglages de TVA et de taxe de séjour.'];
const PROUVES = new Set(['prouve', 'reliee']);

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
 * Grand livre d'un journal rangé, ou { code } sans aucun montant.
 * @param {any} v valeur de base-journal-lmnp:<an> @param {number} an
 * @returns {any} { code: null, version, an, maj, statut, complet, reserves, comptes, total, lignes, a_prouver, limites, sans_intitule, ecritures, ecritures_refusees }
 */
export function grandLivre(v, an) {
  if (!v) return { code: 'pas-calcule' };
  if (v.erreur) return { code: 'journal-en-erreur' };
  const j = v.journal, refusees = j && j.listes ? j.listes.refusees : null;
  if (v.an !== an || !j || j.an !== an || typeof v.maj !== 'string' || typeof j.statut !== 'string' || !Array.isArray(j.ecritures) || !j.ecritures.length || !j.balance || typeof j.balance !== 'object' || !Array.isArray(refusees)
    || ![j.raisons, v.raisons].every((l) => Array.isArray(l) && l.every(reserveLue)) || !j.ecritures.every((/** @type {any} */ e) => ecritureLisible(e, an))
    || new Set(j.ecritures.map((/** @type {any} */ e) => e.num)).size !== j.ecritures.length) return { code: 'journal-illisible' };
  // à-nouveaux, puis date, puis numéro (code du journal, puis rang) : l'ordre reçu ne compte pas
  const ecritures = [...j.ecritures].sort((a, b) => rang(a) - rang(b) || parTexte(a.date, b.date) || parTexte(a.num, b.num));
  /** @type {Map<string, any>} */ const m = new Map();
  for (const e of ecritures) for (const l of e.lignes) {
    const compte = String(l.compte), c = m.get(compte) || { compte, intitule: intituleDe(compte), debit: 0, credit: 0, solde: 0, a_prouver: 0, lignes: [] }, prouve = PROUVES.has(l.statut);
    c.debit += l.debit; c.credit += l.credit; c.solde += l.debit - l.credit;
    if (!prouve) c.a_prouver++;
    c.lignes.push({ date: e.date, journal: e.journal, num: e.num, origine: ORIGINES[e.origine], reference: e.piece || null, libelle: e.lib || '', tiers: l.auxLib || l.aux || null, debit: l.debit, credit: l.credit, solde: c.solde,
      statut: prouve ? 'prouvé' : 'à prouver', raison: prouve ? null : l.raison || 'à prouver' });
    m.set(compte, c);
  }
  const comptes = [...m.values()].sort((a, b) => parTexte(a.compte, b.compte)), somme = (/** @type {string} */ k) => comptes.reduce((s, c) => s + c[k], 0), total = { debit: somme('debit'), credit: somme('credit') };
  const egal = (/** @type {any} */ c) => { const b = Object.hasOwn(j.balance, c.compte) ? j.balance[c.compte] : null; return !!b && b.debit === c.debit && b.credit === c.credit && b.solde === c.solde && b.a_prouver === c.a_prouver; };
  if (Object.keys(j.balance).length !== comptes.length || !comptes.every(egal) || total.debit !== total.credit) return { code: 'grand-livre-different' };
  const reserves = [...j.raisons, ...v.raisons];
  return { code: null, version: VERSION_GRAND_LIVRE, an, maj: v.maj, statut: j.statut, complet: !reserves.length, reserves, comptes, total, lignes: comptes.reduce((s, c) => s + c.lignes.length, 0), a_prouver: somme('a_prouver'),
    limites: LIMITES, sans_intitule: comptes.filter((c) => !c.intitule).map((c) => c.compte), ecritures: ecritures.length, ecritures_refusees: refusees.length };
}

const cel = (/** @type {any} */ v) => { const s = String(v ?? '').replace(/\s+/g, ' '), t = /^ ?[=+\-@]/.test(s) ? `'${s}` : s; return /[;"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const euros = (/** @type {number} */ c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`;
const jour = (/** @type {string} */ d) => d.split('-').reverse().join('/');

/** export pour un tableur (« ; ») : l'état du journal en tête, puis une ligne par ligne du grand livre et un total par compte @param {any} g grandLivre(), code null */
export function csvGrandLivre(g) {
  const reserves = g.reserves.map((/** @type {any} */ r) => (r.nombre ? `${r.code} (${r.nombre})` : r.code)).join(', ') || 'aucune';
  const L = [
    [cel(`Grand livre de contrôle ${g.an}, ${g.statut}`)], ['Journal calculé le', cel(g.maj)], ...g.limites.map((/** @type {string} */ x) => ['Limite', cel(x)]), ['Réserves ouvertes', cel(reserves)], ['Lignes à prouver', g.a_prouver], ['Écritures refusées, absentes d’ici', g.ecritures_refusees], [],
    ['Compte', 'Intitulé', 'Date', 'Journal', 'Écriture', 'Origine', 'Référence', 'Libellé', 'Tiers', 'Débit', 'Crédit', 'Solde', 'Statut', 'Raison']
  ];
  for (const c of g.comptes) {
    for (const l of c.lignes) L.push([c.compte, cel(c.intitule), jour(l.date), cel(l.journal), cel(l.num), l.origine, cel(l.reference), cel(l.libelle), cel(l.tiers), euros(l.debit), euros(l.credit), euros(l.solde), l.statut, cel(l.raison)]);
    L.push([c.compte, cel(`Total ${c.intitule || c.compte}`), '', '', '', '', '', '', '', euros(c.debit), euros(c.credit), euros(c.solde), c.a_prouver ? `${c.a_prouver} à prouver` : 'prouvé', '']);
  }
  return '\uFEFF' + L.map((l) => l.join(';')).join('\r\n') + '\r\n';
}
