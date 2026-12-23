// Lot EC-1 (23/12/2026) : écarts constatés dans des comptes déjà déclarés, que l'utilisateur valide ou écarte. Un choix ne change aucun
// chiffre, aucune case, aucun statut du juge ni aucune déclaration. Les écarts se recouvrent : jamais de total en euros. Fonctions pures ;
// montants en centimes. La liste vient de la base, jamais du dépôt. Cas : docs/lancements/LOT-EC-1.json.
import { sha256 } from './cache-robot.js';

export const VERSION_LISTE = 'ecarts-constates-1', VERSION_CHOIX = 'ecarts-choix-1';
export const CHOIX = ['valide', 'pas-un-ecart'];
const TYPES = ['ecart', 'choix', 'corrige'], RISQUES = ['aucun', 'rappel', 'amende', 'cotisations', 'report'], ETATS = ['sure', 'soupconnee'];

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const ouNul = (/** @type {any} */ x, /** @type {(v: any) => boolean} */ f) => x === null || f(x);
const centimes = (/** @type {any} */ x) => Number.isSafeInteger(x);
/** JSON à clés triées : la base peut rendre les clés d'un objet dans un autre ordre @param {any} v @returns {string} */
export const trie = (v) => JSON.stringify(v, (_k, x) => (objet(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
/** toute la ligne compte : un mot changé demande un nouveau regard @param {any} ligne */
export const empreinteLigne = (ligne) => sha256(trie(ligne));

/** @param {any} l */
function ligneLisible(l) {
  return objet(l) && texte(l.id) && TYPES.includes(l.type) && [l.entite, l.nature, l.libelle].every(texte)
    && (typeof l.annee === 'number' ? Number.isInteger(l.annee) && l.annee >= 2000 && l.annee <= 2100 : /^\d{4}-\d{4}$/.test(String(l.annee)))
    && [l.montant, l.declare, l.sans_erreur].every((x) => ouNul(x, centimes)) && (l.montant === null || l.montant >= 0) && ouNul(l.effet_resultat, centimes)
    && RISQUES.includes(l.risque) && ETATS.includes(l.etat) && [l.bien, l.effet_impot, l.reserve, l.manque, l.consequence, l.reste, l.delai].every((x) => ouNul(x, texte));
}

/** Liste rangée : absente, illisible et vide sont trois réponses ; une ligne illisible est comptée, les autres gardées. @param {any} v
 * @returns {{ ok: true, maj: string, lignes: any[], illisibles: number, ids: Set<string> } | { ok: false, code: string }} ids : ceux des lignes illisibles */
export function lireListe(v) {
  if (v === null || v === undefined) return { ok: false, code: 'liste-absente' };
  if (!objet(v) || v.version !== VERSION_LISTE || !texte(v.maj) || !Array.isArray(v.lignes)) return { ok: false, code: 'liste-illisible' };
  const ids = v.lignes.filter((/** @type {any} */ l) => objet(l) && texte(l.id)).map((/** @type {any} */ l) => l.id);
  if (new Set(ids).size !== ids.length) return { ok: false, code: 'liste-illisible' };
  const lignes = v.lignes.filter(ligneLisible), bons = new Set(lignes.map((/** @type {any} */ l) => l.id));
  return { ok: true, maj: v.maj, lignes, illisibles: v.lignes.length - lignes.length, ids: new Set(ids.filter((/** @type {string} */ id) => !bons.has(id))) };
}

const choixLisible = (/** @type {any} */ c) => objet(c) && CHOIX.includes(c.choix) && texte(c.empreinte) && texte(c.le) && objet(c.ligne_vue);
/** Choix rangés : absents = aucun ; toute autre forme = illisible, jamais « aucun » @param {any} v
 * @returns {{ ok: true, choix: Record<string, any>, historique: any[] } | { ok: false }} */
export function lireChoix(v) {
  if (v === null || v === undefined) return { ok: true, choix: {}, historique: [] };
  const suite = (/** @type {any} */ h) => objet(h) && texte(h.le) && texte(h.id) && [h.avant, h.apres].every((c) => ouNul(c, choixLisible));
  if (!objet(v) || v.version !== VERSION_CHOIX || !objet(v.choix) || !Object.values(v.choix).every(choixLisible) || !Array.isArray(v.historique) || !v.historique.every(suite)) return { ok: false };
  return { ok: true, choix: v.choix, historique: v.historique };
}

/** « Pas un écart » : jamais sur un écart sûr sans réserve, un simple choix ou une erreur déjà corrigée @param {any} l @returns {string[]} */
export const choixPermis = (l) => (l.type === 'ecart' && (l.etat === 'soupconnee' || l.reserve !== null) ? CHOIX : ['valide']);
const choixVu = (/** @type {any} */ c) => ({ choix: c.choix, le: c.le, empreinte: c.empreinte });
export const memeChoix = (/** @type {any} */ a, /** @type {any} */ b) => (a === null || b === null ? a === b : trie(choixVu(a)) === trie(choixVu(b)));

/** Réponse de l'écran @param {any} listeRangee @param {any} choixRanges */
export function vueEcarts(listeRangee, choixRanges) {
  const liste = lireListe(listeRangee), lus = lireChoix(choixRanges), ch = lus.ok ? lus.choix : {}, bons = new Set(liste.ok ? liste.lignes.map((l) => l.id) : []);
  const etatDe = (/** @type {string} */ id) => (!liste.ok ? 'liste' : liste.ids.has(id) ? 'illisible' : 'retiree');
  // choix dont la ligne n'est plus montrée : gardés, visibles et annulables
  const partis = Object.entries(ch).filter(([id]) => !bons.has(id)).map(([id, c]) => ({ id, etat: etatDe(id), ...choixVu(c), ligne: c.ligne_vue }));
  const base = { maj: liste.ok ? liste.maj : null, illisibles: liste.ok ? liste.illisibles : null };
  if (!lus.ok || !liste.ok) return { code: !lus.ok ? 'choix-illisibles' : /** @type {any} */ (liste).code, ...base, lignes: null, partis, comptes: null };
  const lignes = ETATS.flatMap((e) => liste.lignes.filter((l) => l.etat === e)).map((ligne) => {
    const empreinte = empreinteLigne(ligne), c = Object.hasOwn(ch, ligne.id) ? ch[ligne.id] : null;
    return { ligne, empreinte, permis: choixPermis(ligne), choix: c && { ...choixVu(c), a_revoir: c.empreinte !== empreinte } };
  });
  const combien = (/** @type {string | null} */ x) => lignes.filter((l) => (l.choix && !l.choix.a_revoir ? l.choix.choix : null) === x).length;
  return { code: null, ...base, lignes, partis, comptes: { a_voir: combien(null), validees: combien('valide'), pas_un_ecart: combien('pas-un-ecart') } };
}

/** demande lisible, ou null : { id, choix, empreinte, vu } ou { id, annuler: true, vu } ; vu = choix affiché, ou null @param {any} b */
export function demandeLue(b) {
  if (!objet(b) || !texte(b.id) || !ouNul(b.vu, (v) => objet(v) && CHOIX.includes(v.choix) && texte(v.le) && texte(v.empreinte))) return null;
  if (b.annuler === true && b.choix === undefined) return { id: b.id, annuler: true, choix: null, empreinte: null, vu: b.vu };
  return b.annuler === undefined && CHOIX.includes(b.choix) && texte(b.empreinte) ? { id: b.id, annuler: false, choix: b.choix, empreinte: b.empreinte, vu: b.vu } : null;
}

/** Ce qu'il faut écrire pour une demande, ou pourquoi rien ne s'écrit @param {{ q: any, liste: any, choix: any, le: string }} e
 * @returns {{ statut: number, code: string } | { deja: true } | { valeur: any, entree: any }} */
export function appliquer({ q, liste: rangee, choix: ranges, le }) {
  const lus = lireChoix(ranges);
  if (!lus.ok) return { statut: 500, code: 'choix-illisibles' };
  const { id } = q, avant = Object.hasOwn(lus.choix, id) ? lus.choix[id] : null;
  if (q.annuler ? !avant : avant && avant.choix === q.choix && avant.empreinte === q.empreinte) return { deja: true };
  /** @type {any} */ let apres = null;
  if (!q.annuler) {
    const liste = lireListe(rangee);
    if (!liste.ok) return { statut: 409, code: liste.code };
    const ligne = liste.lignes.find((l) => l.id === id);
    if (!ligne) return { statut: 409, code: 'ligne-retiree' };
    if (empreinteLigne(ligne) !== q.empreinte) return { statut: 409, code: 'ligne-changee' };
    if (!choixPermis(ligne).includes(q.choix)) return { statut: 400, code: 'choix-refuse' };
    apres = { choix: q.choix, empreinte: q.empreinte, ligne_vue: ligne, le };
  }
  if (!memeChoix(avant, q.vu)) return { statut: 409, code: 'choix-change' };
  const { [id]: _avant, ...autres } = lus.choix, entree = { le, id, avant, apres };
  return { valeur: { version: VERSION_CHOIX, choix: apres ? { ...autres, [id]: apres } : autres, historique: [...lus.historique, entree] }, entree };
}
