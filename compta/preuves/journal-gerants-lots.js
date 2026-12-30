// Lot A77k (action 77, 23/12/2026) : part des lots hors location meublée dans les virements d'un gérant, sortie de son 467 vers le 108.
// Règle : config/decisions-compta.json › lmnp-gerant-brut. Lots : config/journal-gerants.json › gerants › recapitulatif (liste fermée).
//  - récapitulatif du mois lu dans son jeu de faits : une ligne signée par lot, un total ; un lot inconnu n'est jamais supposé privé ;
//  - ligne du lot loué meublé confirmée par le solde de fin de son propre compte rendu du mois ;
//  - virement et récapitulatif rapprochés au centime, un pour un, dans la fenêtre du mois ; sinon rien d'écrit, mois dit dans « restes ».
// Fonctions pures, centimes.
import { VERSION_GERANT } from '../faits/gerant.js';
import { DOCUMENT_INCONNU, causesDe } from './causes.js';
import { finDeMois } from './journal-plateformes.js';
import { dateDuPapier, pieceDite, placeDuFait } from './piece-ecriture.js';

export const PART = 'part des lots hors location meublée, lue sur le récapitulatif du gérant';
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const signe = (/** @type {any} */ l) => (l.sens === 'credit' ? l.montant : -l.montant);
const somme = (/** @type {any[]} */ l) => l.reduce((s, x) => s + signe(x), 0);
const MOIS = /^\d{4}-(0[1-9]|1[0-2])$/;
/** numéro de lot imprimé en tête de ligne, ou null */
const numero = (/** @type {any} */ l) => (/^\s*(\d+)(?=\s|$)/.exec(String(l.libelle || '')) || [])[1] || null;
/** @param {string} jour @param {number} n */
const plusJours = (jour, n) => new Date(Date.parse(jour) + n * 864e5).toISOString().slice(0, 10);

/** pourquoi le jeu entier n'est pas utilisable, ou null @param {any} jeu */
function refusJeu(jeu) {
  if (jeu === null || jeu === undefined) return 'récapitulatif du gérant absent';
  const v = jeu.valeur;
  if (!objet(v) || !Array.isArray(v.lignes) || !v.lignes.every(objet) || !Array.isArray(v.a_prouver)) return 'récapitulatif du gérant illisible';
  if (v.version_code !== VERSION_GERANT) return 'récapitulatif du gérant d\'une autre version que le lecteur';
  if (v.hors_section !== 0 || v.sans_sens !== 0 || v.hors_colonne !== 0) return 'récapitulatif du gérant : montants hors section, sans sens ou hors colonne';
  return v.a_prouver.some((/** @type {any} */ x) => !objet(x) || !MOIS.test(String(x.periode))) ? 'récapitulatif du gérant : document à prouver sans mois lu' : null;
}

/** un mois du récapitulatif : total viré, part du lot meublé, raison qui empêche de l'écrire
 * @param {string} periode @param {any[]} ls @param {any} r @param {Set<string>} douteux @param {Map<string, number>} fins */
function lireMois(periode, ls, r, douteux, fins) {
  const totaux = ls.filter((l) => l.classe === 'solde'), lots = ls.filter((l) => l.classe === 'lots'), nus = lots.map(numero);
  const lisibles = ls.every((l) => (l.sens === 'credit' || l.sens === 'debit') && Number.isSafeInteger(l.montant));
  const total = totaux.length === 1 && lisibles ? signe(totaux[0]) : null, propres = lots.filter((l) => numero(l) === r.lot), lot = propres.length === 1 && lisibles ? signe(propres[0]) : null;
  const raison = douteux.has(periode) || !ls.every((l) => l.controlee) ? 'récapitulatif à prouver' : !lisibles ? 'montant ou sens non lu' : totaux.length + lots.length !== ls.length ? 'ligne de nature inconnue' : total === null ? 'total viré absent ou en double'
    : lot === null ? 'ligne du lot loué meublé absente ou en double' : new Set(nus).size !== nus.length || nus.some((/** @type {string | null} */ x) => x !== r.lot && !r.lots_hors_lmnp.includes(String(x))) ? 'lot inconnu, en double ou numéro non lu' : somme(lots) !== total ? 'total différent de la somme des lots'
      : !fins.has(periode) ? 'compte rendu du lot absent pour ce mois' : fins.get(periode) !== lot ? 'ligne du lot différente du solde de fin de son compte rendu' : null;
  return { periode, total, lot, raison, ligne: totaux.length === 1 ? totaux[0] : null };
}

/**
 * @param {{ an: number, id: string, recapitulatif: { lot: string, lots_hors_lmnp: string[], delai_jours: number }, jeu: { cle: string, valeur: any } | null, compte: string, exploitant: string, journal: string, journalLib: string, virements: any[], douteux: any[],
 *   fins: Map<string, number>, imprimes: any[], bien: string, textes?: Record<string, any> | null }} e
 *   virements : lignes de banque classées au gérant, acomptes du propriétaire retirés ; douteux : lignes du gérant pas encore classées, candidates mais jamais rapprochées ; fins : solde de fin imprimé du lot par mois ; imprimes : virements imprimés sur les comptes rendus du lot ; bien : son nom ; textes : texte gardé par empreinte du PDF
 * @returns {{ od: any[], resume: any, montant: number, complet: boolean, payes: { periode: string, lot: number, virement: any, ref: any, part: string | null }[] }} payes : mois rapprochés d'un virement unique (lot A26j-4), référence du total et écriture de sa part (lot A77vg) ; montant : part sortie du 467 ; complet : 12 mois rapprochés, chaîne des papiers égale
 */
export function partsAutresLots(e) {
  const r = e.recapitulatif, motif = !/^\d+$/.test(String(e.exploitant || '')) ? 'compte de l\'exploitant absent de la configuration' : refusJeu(e.jeu);
  /** @type {any} */ const resume = { recapitulatifs: 0, virements: e.virements.length + e.douteux.length, rapproches: 0, ecrites: 0, montant: 0, chaine: [], restes: [], refus: motif };
  if (motif) return { od: [], resume, montant: 0, complet: false, payes: [] };
  const v = /** @type {any} */ (e.jeu).valeur, douteux = new Set(v.a_prouver.map((/** @type {any} */ x) => x.periode));
  /** @type {Map<string, any[]>} */ const parMois = new Map();
  for (const l of v.lignes) parMois.set(String(l.periode), [...(parMois.get(String(l.periode)) || []), l]);
  const mois = [...parMois].sort(([a], [b]) => (a < b ? -1 : 1)).map(([p, ls]) => (MOIS.test(p) && p.startsWith(`${e.an}-`) ? lireMois(p, ls, r, douteux, e.fins) : { periode: p, total: null, lot: null, raison: 'mois non lu ou hors de l\'exercice', ligne: null }));
  resume.recapitulatifs = mois.length;
  const convient = (/** @type {any} */ m, /** @type {any} */ u) => m.total !== null && u.montant === m.total && u.date >= `${m.periode}-01` && u.date <= plusJours(String(finDeMois(m.periode)), r.delai_jours);
  /** @type {any[]} */ const od = [];
  for (const m of mois) {
    const us = [...e.virements, ...e.douteux].filter((u) => convient(m, u)), u = us.length === 1 && mois.filter((x) => convient(x, us[0])).length === 1 ? us[0] : null;
    const raison = m.raison || (!us.length ? 'aucun virement égal en banque dans la fenêtre du mois' : !u ? 'plusieurs virements ou récapitulatifs possibles' : e.douteux.includes(u) || u.journal_ok !== true ? 'virement à prouver dans le classement' : null);
    if (raison) { resume.restes.push({ periode: m.periode, montant: m.total, raison }); continue; }
    // référence du total cherchée même sans part à écrire (lot A77vg) : sans elle, le virement n'est jamais dit relié
    const ref = m.ligne ? placeDuFait(m.ligne.fait, m.ligne.montant, v.docs, e.textes) : null, part = /** @type {number} */ (m.total) - /** @type {number} */ (m.lot);
    m.virement = u; m.ref = ref; m.part = part ? `gerant-lots|${e.an}|${u.id}` : null; resume.rapproches += 1;
    if (!part) continue;
    const raisons = [PART, ...(ref ? [] : [DOCUMENT_INCONNU])];
    const jambe = (/** @type {string} */ compte, /** @type {number} */ s) => ({ compte, debit: Math.max(s, 0), credit: Math.max(-s, 0), statut: 'a-prouver', raison: raisons.join(' ; '), causes: causesDe(raisons, u.id) });
    od.push({ journal: e.journal, journalLib: e.journalLib, date: u.date, ...dateDuPapier(ref, v.docs, e.textes, m.periode), piece: pieceDite(ref, 'Récapitulatif du gérant', m.periode, e.bien), piece_ref: ref, source: m.part, lib: `Virement du gérant ${m.periode} : part des lots hors location meublée`, statut: 'a-prouver', lignes: [jambe(e.compte, part), jambe(e.exploitant, -part)] });
    resume.ecrites += 1; resume.montant += part;
  }
  const pris = new Set(mois.map((/** @type {any} */ m) => m.virement).filter(Boolean));
  for (const u of [...e.virements, ...e.douteux]) if (!pris.has(u)) resume.restes.push({ source: String(u.id), date: u.date, montant: u.montant, raison: 'virement du gérant sans récapitulatif rapproché' });
  // preuve indépendante : le compte rendu du mois suivant imprime le virement de la part du lot ; le dernier mois attend le suivant, dit
  for (const [i, m] of mois.entries()) {
    const suivant = mois[i + 1];
    if (!suivant) resume.dernier_sans_suite = m.periode;
    else if (m.lot === null || -somme(e.imprimes.filter((x) => x.periode === suivant.periode)) !== m.lot) resume.chaine.push(m.periode);
  }
  const suivis = mois.length === 12 && mois.every((m, i) => m.periode === `${e.an}-${String(i + 1).padStart(2, '0')}`);
  const payes = mois.filter((/** @type {any} */ m) => m.virement).map((/** @type {any} */ m) => ({ periode: m.periode, lot: m.lot, virement: m.virement, ref: m.ref, part: m.part }));
  return { od, resume, payes, montant: resume.montant, complet: suivis && !resume.restes.length && !resume.chaine.length && resume.rapproches === 12 };
}
