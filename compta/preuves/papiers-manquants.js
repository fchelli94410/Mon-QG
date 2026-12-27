// Lot papiers-manquants-1 (27/12/2026) : un papier manque après fouille, l'utilisateur dit s'il avance quand même et donne lui-même le
// chiffre, marqué « provisoire ». L'appli ne propose jamais de montant et n'en rend jamais de somme. Un chiffre provisoire n'est jamais
// prouvé et n'entre dans aucun calcul, aucune case, aucune déclaration : seule la route de l'écran lit ces données (essai bloquant :
// tests/papiers-manquants-etanche.test.js). Le vrai papier trouvé le remplace sans clic. Fonctions pures ; montants en centimes. La liste
// vient de la base, jamais du dépôt. Cas : docs/lancements/LOT-papiers-manquants-1.json.
import { sha256 } from './cache-robot.js';
import { trie } from './ecarts-constates.js';

export const VERSION_LISTE = 'papiers-manquants-1', VERSION_CHOIX = 'papiers-choix-1';
export const CHOIX = ['avancer', 'attendre'];
/** ce que le papier aurait donné ; « aucun montant » : contrat, procès-verbal, statuts */
export const SANS_MONTANT = 'aucun montant', ATTENDUS = ['TTC', 'HT', 'TVA', 'solde', 'capital', 'intérêts', SANS_MONTANT];
const CHAMPS = ['id', 'entite', 'annee', 'papier', 'pour', 'attendu', 'cherche', 'trouve'];

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const ouNul = (/** @type {any} */ x, /** @type {(v: any) => boolean} */ f) => x === null || f(x);
const centimes = (/** @type {any} */ x) => Number.isSafeInteger(x);
/** seulement ces champs, tous présents sauf les facultatifs @param {any} x @param {string[]} champs @param {string[]} [facultatifs] */
const seulement = (x, champs, facultatifs = []) => objet(x) && champs.every((k) => Object.hasOwn(x, k)) && Object.keys(x).every((k) => champs.includes(k) || facultatifs.includes(k));
const jour = (/** @type {any} */ x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x);

/** Un montant écrit dans un texte : « euro » à côté d'un chiffre, « TTC », « HT » ou « k » après un chiffre, ou deux décimales (ni une
 * date « 31.12.2031 » ni un taux en % n'en sont un) */
const AVEC_EUROS = /€|(?<!\p{L})(?:eur|euros?|centimes?)(?!\p{L})/iu;
const AVEC_DECIMALES = /(?<!\d|\d[.,])\d+[.,]\d{2}(?!\d|[.,]\d)|\d[ .\u00a0\u202f]\d{3}[.,]\d{2}(?!\d|[.,]\d)|\d\s*(?:TTC|HT|k)(?!\p{L})/iu;
export const porteMontant = (/** @type {string} */ t) => (AVEC_EUROS.test(t) && /\d/.test(t)) || AVEC_DECIMALES.test(t.replace(/\d+[.,]\d+\s*%/g, ''));

/** papier trouvé : sa référence et la date ; « retire » : la référence ne valait pas, gardée avec la date du retrait @param {any} t */
const trouveLisible = (t) => seulement(t, ['reference', 'le'], ['retire']) && texte(t.reference) && jour(t.le) && (t.retire === undefined || (jour(t.retire) && t.retire >= t.le));
/** @param {any} l */
function ligneLisible(l) {
  if (!seulement(l, CHAMPS) || ![l.id, l.entite, l.papier, l.pour].every(texte) || !Number.isInteger(l.annee) || l.annee < 2000 || l.annee > 2100) return false;
  if (!ATTENDUS.includes(l.attendu) || !Array.isArray(l.cherche) || !l.cherche.length || !l.cherche.every(texte) || !ouNul(l.trouve, trouveLisible)) return false;
  return ![l.id, l.entite, l.papier, l.pour, ...l.cherche, ...(l.trouve ? [l.trouve.reference] : [])].some(porteMontant);
}
const net = (/** @type {any} */ t) => String(t).normalize('NFKD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim();
/** même papier pour le même usage, quel que soit son nom dans la liste @param {any} l */
const memePapier = (l) => trie([l.entite, l.annee, l.papier, l.pour].map(net));

/** le vrai papier est là : plus rien à décider @param {any} l */
export const papierTrouve = (l) => !!l.trouve && l.trouve.retire === undefined;
/** Ce que l'utilisateur a accepté : le papier, son usage et ce qu'il aurait donné. L'endroit où l'on a cherché n'y est pas ; une référence retirée y est, elle demande de redire @param {any} l */
export const empreinteLigne = ({ id, entite, annee, papier, pour, attendu, trouve }) => sha256(trie({ id, entite, annee, papier, pour, attendu, retire: trouve && trouve.retire !== undefined ? trouve : null }));

/** Liste rangée : absente, illisible et vide sont trois réponses ; une ligne illisible est comptée, les autres gardées @param {any} v
 * @returns {{ ok: true, maj: string, lignes: any[], illisibles: number, ids: Set<string> } | { ok: false, code: string }} ids : ceux des lignes illisibles */
export function lireListe(v) {
  if (v === null || v === undefined) return { ok: false, code: 'liste-absente' };
  if (!objet(v) || v.version !== VERSION_LISTE || !texte(v.maj) || !Array.isArray(v.lignes)) return { ok: false, code: 'liste-illisible' };
  const ids = v.lignes.filter((/** @type {any} */ l) => objet(l) && texte(l.id)).map((/** @type {any} */ l) => l.id);
  if (new Set(ids).size !== ids.length) return { ok: false, code: 'liste-illisible' };
  const vus = new Map(); for (const l of v.lignes) if (objet(l)) vus.set(memePapier(l), (vus.get(memePapier(l)) || 0) + 1);
  const lignes = v.lignes.filter((/** @type {any} */ l) => ligneLisible(l) && vus.get(memePapier(l)) === 1), bons = new Set(lignes.map((/** @type {any} */ l) => l.id));
  return { ok: true, maj: v.maj, lignes, illisibles: v.lignes.length - lignes.length, ids: new Set(ids.filter((/** @type {string} */ id) => !bons.has(id))) };
}

/** « avancer » est toujours dit provisoire, avec un montant si le papier en portait un ; « attendre » n'a ni l'un ni l'autre @param {any} c @param {string} id */
const choixLisible = (c, id) => objet(c) && CHOIX.includes(c.choix) && texte(c.empreinte) && texte(c.le) && objet(c.ligne_vue) && c.ligne_vue.id === id
  && c.provisoire === (c.choix === 'avancer') && (c.choix === 'avancer' && c.ligne_vue.attendu !== SANS_MONTANT ? centimes(c.montant) : c.montant === null);
/** Choix rangés : absents = aucun ; toute autre forme = illisible, jamais « aucun » @param {any} v
 * @returns {{ ok: true, choix: Record<string, any>, historique: any[] } | { ok: false }} */
export function lireChoix(v) {
  if (v === null || v === undefined) return { ok: true, choix: {}, historique: [] };
  const suite = (/** @type {any} */ h) => objet(h) && texte(h.le) && texte(h.id) && [h.avant, h.apres].every((c) => ouNul(c, (x) => choixLisible(x, h.id)));
  if (!objet(v) || v.version !== VERSION_CHOIX || !objet(v.choix) || !Object.entries(v.choix).every(([id, c]) => choixLisible(c, id)) || !Array.isArray(v.historique) || !v.historique.every(suite)) return { ok: false };
  return { ok: true, choix: v.choix, historique: v.historique };
}
const choixVu = (/** @type {any} */ c) => ({ choix: c.choix, montant: c.montant, provisoire: c.provisoire, le: c.le, empreinte: c.empreinte });
const memeChoix = (/** @type {any} */ a, /** @type {any} */ b) => (a === null || b === null ? a === b : trie(choixVu(a)) === trie(choixVu(b)));

/** @param {any} ligne @param {any} c @param {string} empreinte */
function etatDe(ligne, c, empreinte) {
  if (papierTrouve(ligne)) return 'remplace';
  if (!c) return 'a-decider';
  return c.empreinte !== empreinte ? 'a-redire' : c.choix === 'avancer' ? 'provisoire' : 'attendre';
}
/** Réponse de l'écran ; comptes de papiers, jamais une somme @param {any} listeRangee @param {any} choixRanges */
export function vuePapiers(listeRangee, choixRanges) {
  const liste = lireListe(listeRangee), lus = lireChoix(choixRanges), ch = lus.ok ? lus.choix : {}, bons = new Set(liste.ok ? liste.lignes.map((l) => l.id) : []);
  const absence = (/** @type {string} */ id) => (!liste.ok ? 'liste' : liste.ids.has(id) ? 'illisible' : 'retiree');
  // choix dont la ligne n'est plus montrée : gardés, visibles et annulables
  const partis = Object.entries(ch).filter(([id]) => !bons.has(id)).map(([id, c]) => ({ id, etat: absence(id), choix: choixVu(c), ligne: c.ligne_vue }));
  const base = { maj: liste.ok ? liste.maj : null, illisibles: liste.ok ? liste.illisibles : null };
  if (!lus.ok || !liste.ok) return { code: !lus.ok ? 'choix-illisibles' : /** @type {any} */ (liste).code, ...base, lignes: null, partis, comptes: null };
  const lignes = liste.lignes.map((ligne) => {
    const empreinte = empreinteLigne(ligne), c = Object.hasOwn(ch, ligne.id) ? ch[ligne.id] : null;
    return { ligne, empreinte, etat: etatDe(ligne, c, empreinte), choix: c && choixVu(c) };
  });
  const combien = (/** @type {string} */ x) => lignes.filter((l) => l.etat === x).length;
  return { code: null, ...base, lignes, partis, comptes: { a_decider: combien('a-decider'), a_redire: combien('a-redire'), provisoires: combien('provisoire'), attendre: combien('attendre'), remplaces: combien('remplace') } };
}

const vuLisible = (/** @type {any} */ v) => seulement(v, ['choix', 'montant', 'provisoire', 'le', 'empreinte']) && CHOIX.includes(v.choix) && ouNul(v.montant, centimes) && typeof v.provisoire === 'boolean' && texte(v.le) && texte(v.empreinte);
/** Demande lisible, ou null ; un seul papier, aucun champ en trop. « avancer » : « provisoire: true » exigé ; « attendre » : ni montant ni « provisoire » @param {any} b */
export function demandeLue(b) {
  if (!objet(b) || !texte(b.id) || !Object.hasOwn(b, 'vu') || !ouNul(b.vu, vuLisible)) return null;
  const { id, vu } = b;
  if (seulement(b, ['id', 'annuler', 'vu'])) return b.annuler === true ? { id, annuler: true, choix: null, montant: null, empreinte: null, vu } : null;
  if (!texte(b.empreinte)) return null;
  if (b.choix === 'attendre') return seulement(b, ['id', 'choix', 'empreinte', 'vu']) ? { id, annuler: false, choix: b.choix, montant: null, empreinte: b.empreinte, vu } : null;
  if (b.choix !== 'avancer' || !seulement(b, ['id', 'choix', 'provisoire', 'empreinte', 'vu'], ['montant']) || b.provisoire !== true || (Object.hasOwn(b, 'montant') && !centimes(b.montant))) return null;
  return { id, annuler: false, choix: b.choix, montant: Object.hasOwn(b, 'montant') ? b.montant + 0 : null, empreinte: b.empreinte, vu }; // + 0 : jamais « moins zéro »
}

/** pourquoi ce choix ne peut pas être rangé, ou la ligne à garder @param {any} q @param {any} rangee @returns {any} */
function ligneChoisie(q, rangee) {
  const liste = lireListe(rangee);
  if (!liste.ok) return { statut: 409, code: liste.code };
  const ligne = liste.lignes.find((l) => l.id === q.id);
  if (!ligne) return { statut: 409, code: 'ligne-retiree' };
  if (papierTrouve(ligne)) return { statut: 409, code: 'papier-trouve' };
  if (empreinteLigne(ligne) !== q.empreinte) return { statut: 409, code: 'ligne-changee' };
  if (q.choix === 'avancer' && (ligne.attendu === SANS_MONTANT) !== (q.montant === null)) return { statut: 400, code: q.montant === null ? 'montant-manquant' : 'montant-en-trop' };
  return { ligne };
}

/** Ce qu'il faut écrire pour une demande, ou pourquoi rien ne s'écrit @param {{ q: any, liste: any, choix: any, le: string }} e
 * @returns {{ statut: number, code: string } | { valeur: any, entrees: any[] }} entrees vides : déjà rangé, montant compris */
export function appliquer({ q, liste, choix: ranges, le }) {
  const lus = lireChoix(ranges);
  if (!lus.ok) return { statut: 500, code: 'choix-illisibles' };
  const { id } = q, avant = Object.hasOwn(lus.choix, id) ? lus.choix[id] : null;
  /** @type {any} */ let apres = null;
  if (!q.annuler) {
    const r = ligneChoisie(q, liste);
    if (r.code) return r;
    apres = { choix: q.choix, montant: q.montant, provisoire: q.choix === 'avancer', empreinte: q.empreinte, ligne_vue: r.ligne, le };
  }
  if (apres && avant ? memeChoix({ ...apres, le: avant.le }, avant) : !apres && !avant) return { valeur: ranges, entrees: [] };
  if (!memeChoix(avant, q.vu)) return { statut: 409, code: 'choix-change' };
  const { [id]: _avant, ...autres } = lus.choix, entree = { le, id, avant, apres };
  return { valeur: { version: VERSION_CHOIX, choix: apres ? { ...autres, [id]: apres } : autres, historique: [...lus.historique, entree] }, entrees: [entree] };
}
