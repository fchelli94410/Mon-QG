// Lot A77m (23/12/2026) : cas des échéances de prêt que le journal des prêts (journal-prets.js, lot A77b) laissait de côté : crédit qui
// rend une échéance (« ECHE jjmmaaaa », lu par dateRendue de prets-interets.js, jamais un 2e lecteur), échéance payée en plusieurs
// débits (délai de retard déclaré par prêt : config/classement.json › prets › delai_retard_jours), sous-compte 1648 propre au prêt
// pour les intérêts différés hors du restant dû (config/classement.json › prets › compte_differes). Rien n'est deviné : toute
// condition non remplie = une raison. Fonctions pures, montants en centimes.
import { createRequire } from 'node:module';
import { dateRendue } from './prets-interets.js';

const req = createRequire(import.meta.url);
/** compte des intérêts courus de fin d'année (écritures de clôture, avec extourne) : jamais le sous-compte des différés d'un prêt */
const COMPTE_FIN = String(((((req('../../config/fin-lmnp.json').regularisation || {}).comptes || {})['1648']) || {}).compte_od || '');
const CREDIT = 'crédit sur le prêt dans l\'exercice';
const net = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const dateReelle = (/** @type {string} */ d) => { const t = Date.parse(`${d}T00:00:00Z`); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d; };
/** date + n jours (aaaa-mm-jj) */
export const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const parDate = (/** @type {any} */ a, /** @type {any} */ b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.id < b.id ? -1 : 1);

/**
 * Sous-compte 1648 des intérêts différés du prêt (config › compte_differes) : null si absent ; sinon { compte } ou { refus }.
 * Refusé : pas une chaîne « 1648… » plus longue que 1648, compte des intérêts courus de fin d'année (config/fin-lmnp.json), compte 164
 * d'un prêt, ou sous-compte d'un autre prêt.
 * @param {any} p @param {any[]} prets
 */
export function sousCompte(p, prets) {
  if (p.compte_differes === undefined) return null;
  const c = p.compte_differes, ko = (/** @type {string} */ r) => ({ refus: `sous-compte 1648 des intérêts différés du prêt ${r} (config/classement.json › prets › compte_differes)` });
  if (typeof c !== 'string' || !/^1648\d+$/.test(c)) return ko('illisible : « 1648 » suivi de chiffres attendu');
  if (c === COMPTE_FIN) return ko('égal au compte des intérêts courus de fin d\'année');
  if (prets.some((y) => Array.isArray(y.comptes) && y.comptes.includes(c))) return ko('égal au compte d\'un emprunt');
  if (prets.filter((y) => y && y.compte_differes === c).length > 1) return ko('déclaré pour deux prêts');
  return { compte: c };
}

/**
 * Crédits du prêt : chacun doit rendre UN débit du prêt, du même montant au centime, daté de l'échéance lue dans son libellé
 * (dateRendue), dans l'exercice, antérieur au crédit, les deux lignes écrites au compte du prêt. Un seul crédit par débit.
 * @param {{ id: string, date: string, montant: number, ecrite: boolean, libelle?: string }[]} lignes lignes du prêt @param {number} an
 * @returns {{ refus: string } | { paires: { debit: any, credit: any }[] }}
 */
export function apparierCredits(lignes, an) {
  /** @type {{ debit: any, credit: any }[]} */ const paires = [];
  const ko = (/** @type {any} */ c, /** @type {string} */ r) => ({ refus: `${CREDIT} : crédit du ${c.date} ${r}` });
  for (const c of lignes.filter((l) => l.montant > 0).sort(parDate)) {
    const d = dateRendue(c.libelle);
    if (!d) return ko(c, 'sans date d\'échéance lisible dans son libellé (« ECHE jjmmaaaa ») : échéance rejetée ou rendue à lire');
    if (!d.startsWith(`${an}-`)) return ko(c, `: échéance citée du ${d} hors de l'exercice`);
    const memes = lignes.filter((l) => l.montant === -c.montant && l.date === d);
    if (!memes.length) return ko(c, `: aucun débit du même montant le ${d} (remboursement partiel ou autre montant)`);
    if (memes.length > 1) return ko(c, `: deux débits du même montant le ${d}`);
    if (paires.some((x) => x.debit === memes[0])) return ko(c, `: deux crédits pour un seul débit du ${d}`);
    if (c.date <= d) return ko(c, `antérieur au débit qu'il rend, ou du même jour (${d})`);
    if (!c.ecrite || !memes[0].ecrite) return ko(c, ': débit ou crédit apparié pas écrit au compte du prêt');
    paires.push({ debit: memes[0], credit: c });
  }
  return { paires };
}

/**
 * Paire débit + crédit neutre seulement si le tableau en vigueur le jour du débit n'imprime ni capital ni intérêts ce jour-là.
 * @param {{ debit: any }[]} paires @param {any[]} ech échéances de l'exercice @param {(d: string) => boolean} couvre
 * @returns {string | null} raison du refus d'ensemble
 */
export function refusVigueur(paires, ech, couvre) {
  for (const { debit } of paires) {
    if (!couvre(debit.date)) return `${CREDIT} : aucun tableau en vigueur le ${debit.date}`;
    if (ech.some((x) => x.date === debit.date && (x.capital || x.payes))) return `${CREDIT} : le tableau en vigueur le ${debit.date} imprime du capital ou des intérêts ce jour-là`;
  }
  return null;
}

/** dates écrites dans un libellé : « jj/mm/aaaa », « jj.mm.aaaa », « jj-mm-aaaa » (chiffres isolés), et la date lue après « ECHE » */
export function datesDuLibelle(/** @type {unknown} */ lib) {
  const s = String(lib || ''), out = new Set();
  for (const m of s.matchAll(/(?<!\d)(\d{2})([/.-])(\d{2})\2(\d{4})(?!\d)/g)) { const d = `${m[4]}-${m[3]}-${m[1]}`; if (dateReelle(d)) out.add(d); }
  const e = dateRendue(s);
  if (e) out.add(e);
  return [...out].sort();
}

/**
 * Échéance payée en plusieurs débits : débits du prêt (non encore pris) du jour imprimé au jour imprimé + délai, au moins deux. Partagée
 * seulement si : tous des débits écrits au compte du prêt, aucune autre échéance imprimée dans la fenêtre, chaque débit tardif porte
 * « solde retard » ou la date de l'échéance, aucun libellé ne cite une autre échéance (ni « ECHE » d'une autre date, même d'un
 * exercice antérieur), somme = échéance imprimée au centime.
 * @param {{ x: any, attendu: number, lignes: any[], ech: any[], delai: unknown, pris: Set<string>, an: number }} e
 * @returns {null | { ok: true, debits: any[] } | { ok: false, raison: string }} null = pas de fenêtre (délai non déclaré, moins de deux débits)
 */
export function fenetre({ x, attendu, lignes, ech, delai, pris, an }) {
  if (!Number.isInteger(delai) || /** @type {number} */ (delai) < 0) return null;
  const fin = plusJours(x.date, /** @type {number} */ (delai)), w = lignes.filter((l) => !pris.has(l.id) && l.date >= x.date && l.date <= fin).sort(parDate);
  if (w.length < 2) return null;
  const ko = (/** @type {string} */ raison) => ({ ok: /** @type {false} */ (false), raison });
  if (w.some((l) => l.montant >= 0)) return ko('crédit dans la fenêtre de retard de l\'échéance');
  if (w.some((l) => !l.ecrite)) return ko('débit de la fenêtre de retard pas écrit à son compte');
  if (ech.some((y) => y !== x && y.date > x.date && y.date <= fin)) return ko('deux échéances dans la fenêtre de retard');
  const autres = new Set(ech.filter((y) => y !== x).map((y) => y.date));
  if (w.some((l) => datesDuLibelle(l.libelle).some((d) => autres.has(d)))) return ko('libellé d\'un débit qui cite une autre échéance');
  if (w.some((l) => { const d = dateRendue(l.libelle); return d !== null && d !== x.date; })) return ko('libellé d\'un débit qui cite une autre échéance (« ECHE »), même d\'un exercice antérieur');
  if (w.some((l) => l.date > x.date && !net(l.libelle).includes('solderetard') && !datesDuLibelle(l.libelle).includes(x.date))) return ko('débit tardif sans « solde retard » ni la date de l\'échéance au libellé');
  const s = -w.reduce((t, l) => t + l.montant, 0);
  if (s < attendu && fin > `${an}-12-31`) return ko('échéance non débitée en entier dans l\'exercice (banque de l\'exercice suivant non lue)');
  if (s !== attendu) return ko('somme des débits de la fenêtre de retard ≠ échéance imprimée');
  return { ok: true, debits: w };
}
