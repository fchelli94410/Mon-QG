// Lot A77g5 (24/12/2026, étape 77) : la personne connectée confirme qu'aucune opération n'est passée par un compte que le journal ne lit
// pas. Une réponse est une déclaration, jamais une preuve. Tout doute bloque. Fonctions pures ; liste et questions :
// config/attestation-hors-suivis.json ; cas : docs/lancements/LOT-A77g5.json. Aucun journal ne lit encore ce module.
import { createRequire } from 'node:module';
import { sha256 } from './cache-robot.js';
import { trie } from './ecarts-constates.js';

const req = createRequire(import.meta.url);
export const CONFIG_ATTESTATION = req('../../config/attestation-hors-suivis.json');
const VERSION_PAYPAL = req('../../config/lecteurs.json').paypal;
export const VERSION_REPONSES = 'reponses-hors-suivis-1', PAR = 'personne connectée', TEXTE_MAX = 1000;
const CHOIX = ['non', 'oui'], GENERALE = 'generale', NATURES = ['releve', 'ligne-de-banque'];
/** seule raison du jeu PayPal qui n'est pas un trou du relevé : le versement y a été cherché (compta/preuves/somme-due-plateformes.js) */
const PAS_RETROUVE = /^pas retrouvé sur PayPal/;

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const propre = (/** @type {any} */ o, /** @type {any} */ k) => (objet(o) && Object.hasOwn(o, k) ? o[k] : null);
const uniques = (/** @type {any[]} */ l) => new Set(l).size === l.length;
const instant = (/** @type {any} */ x) => typeof x === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(x) && !Number.isNaN(Date.parse(x));
const PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' });
/** l'exercice est-il fini, à Paris, à cet instant ? @param {string} le @param {number} an */
export const exerciceFini = (le, an) => instant(le) && PARIS.format(new Date(le)) > `${an}-12-31`;

const compteLisible = (/** @type {any} */ c) => objet(c) && [c.id, c.banque, c.nom].every(texte) && (c.registre === null || texte(c.registre)) && objet(c.preuve) && NATURES.includes(c.preuve.nature) && texte(c.preuve.lu) && typeof c.sans_mouvement === 'boolean';
const questionLisible = (/** @type {any} */ q) => objet(q) && texte(q.id) && texte(q.texte) && Array.isArray(q.comptes) && (q.lecture === null || texte(q.lecture));

/** Liste de l'exercice, ou null si elle manque ou est mal faite : question générale obligatoire, et chaque compte dans une seule question,
 * sauf celui dont le relevé entier ne porte aucun mouvement. Jamais la liste d'une autre année.
 * @param {any} cfg @param {string} entite @param {number} an @returns {{ comptes: any[], questions: any[] } | null} */
export function listeDe(cfg, entite, an) {
  const l = propre(propre(propre(propre(cfg, 'entites'), entite), 'exercices'), String(an));
  if (!l || !texte(cfg.version) || !Array.isArray(l.comptes) || !Array.isArray(l.questions) || !l.comptes.every(compteLisible) || !l.questions.every(questionLisible)) return null;
  const ids = l.questions.map((/** @type {any} */ q) => q.id), cites = l.questions.flatMap((/** @type {any} */ q) => q.comptes), aDemander = l.comptes.filter((/** @type {any} */ c) => !c.sans_mouvement).map((/** @type {any} */ c) => c.id);
  const bon = uniques(ids) && ids.includes(GENERALE) && uniques(l.comptes.map((/** @type {any} */ c) => c.id)) && uniques(cites) && cites.length === aDemander.length && cites.every((/** @type {any} */ c) => aDemander.includes(c));
  return bon ? { comptes: l.comptes, questions: l.questions } : null;
}

/** ce que la personne a vu : comptes, preuves, textes ; null sans liste @param {any} cfg @param {string} entite @param {number} an @returns {string | null} */
export function empreinteListe(cfg, entite, an) {
  const l = listeDe(cfg, entite, an);
  return l && sha256(trie({ version: cfg.version, entite, an, ...l }));
}

const reponseLisible = (/** @type {any} */ r) => objet(r) && CHOIX.includes(r.choix) && (r.choix === 'oui' ? texte(r.texte) : r.texte === null) && texte(r.empreinte) && instant(r.le) && r.par === PAR;
const suiteLisible = (/** @type {any} */ h) => objet(h) && texte(h.id) && instant(h.le) && [h.avant, h.apres].every((r) => r === null || reponseLisible(r));
/** Réponses rangées : absentes = aucune ; toute autre forme, entité ou année = null, jamais « aucune ».
 * @param {any} v @param {string} entite @param {number} an @returns {{ reponses: Record<string, any>, historique: any[] } | null} */
export function lireReponses(v, entite, an) {
  if (v === null || v === undefined) return { reponses: {}, historique: [] };
  const bon = objet(v) && v.version === VERSION_REPONSES && v.entite === entite && v.an === an && objet(v.reponses) && Object.values(v.reponses).every(reponseLisible) && Array.isArray(v.historique) && v.historique.every(suiteLisible);
  // chaque réponse est la fin de sa propre suite : une valeur changée sans son histoire n'est pas une réponse de la personne
  const finales = bon ? new Map(v.historique.map((/** @type {any} */ h) => [h.id, h.apres])) : new Map();
  return bon && trie(Object.fromEntries([...finales].filter(([, r]) => r))) === trie(v.reponses) ? { reponses: v.reponses, historique: v.historique } : null;
}

/** Le relevé PayPal est-il lu pour l'exercice entier ? « complet » du jeu ne suffit pas : il devient faux pour un versement simplement absent.
 * @param {any} jeu jeu actif { cle, valeur } @param {number} an */
export function paypalLu(jeu, an) {
  const v = jeu && jeu.valeur;
  return objet(v) && v.version_code === VERSION_PAYPAL && Array.isArray(v.versements) && objet(v.periode) && [v.periode.du, v.periode.au].every((d) => /^\d{4}-\d\d-\d\d$/.test(String(d))) && v.periode.du <= `${an}-01-01` && v.periode.au >= `${an}-12-31`
    && Array.isArray(v.a_prouver) && v.a_prouver.every((/** @type {any} */ x) => objet(x) && PAS_RETROUVE.test(String(x.raison))) && (v.complet === true || v.a_prouver.length > 0);
}

/** première raison qui empêche une réponse de lever, ou null @param {any} q @param {any} r @param {{ an: number, empreinte: string | null, lectures: any }} o */
function raisonDe(q, r, { an, empreinte, lectures }) {
  if (!r) return 'sans-reponse';
  if (r.choix === 'oui') return 'operation-signalee';
  if (r.empreinte !== empreinte) return 'liste-changee';
  if (!exerciceFini(r.le, an)) return 'reponse-avant-cloture';
  return q.lecture !== null && propre(lectures, q.lecture) !== true ? 'lecture-absente' : null;
}

/**
 * Seule fonction qui dit si le blocage peut être levé. Un « oui » n'est jamais levé ici : l'opération signalée sera reliée à sa pièce par le
 * lot qui la lira, sans changer la réponse.
 * @param {{ valeur: any, cfg?: any, entite: string, an: number, lectures: Record<string, boolean> }} e valeur : clé rangée ; lectures : jeux lus pour l'exercice entier
 * @returns {{ leve: boolean, statut: 'declare' | 'bloque', dit: string, raisons: { code: string, question: string | null }[], declare_le: string | null, par: string | null }}
 */
export function jugerAttestation({ valeur, cfg = CONFIG_ATTESTATION, entite, an, lectures }) {
  const bloque = (/** @type {{ code: string, question: string | null }[]} */ raisons) => ({ leve: false, statut: /** @type {'bloque'} */ ('bloque'), dit: 'pas confirmé', raisons, declare_le: null, par: null }), seule = (/** @type {string} */ code) => bloque([{ code, question: null }]);
  if (propre(propre(cfg, 'hors_lot'), entite)) return seule('entite-hors-lot');
  const liste = listeDe(cfg, entite, an), lues = lireReponses(valeur, entite, an);
  if (!liste) return seule('liste-absente');
  if (!lues) return seule('attestation-illisible');
  const o = { an, empreinte: empreinteListe(cfg, entite, an), lectures };
  const raisons = liste.questions.flatMap((q) => { const code = raisonDe(q, propre(lues.reponses, q.id), o); return code ? [{ code, question: q.id }] : []; });
  if (raisons.length) return bloque(raisons);
  const le = liste.questions.map((q) => lues.reponses[q.id].le).sort((a, b) => Date.parse(a) - Date.parse(b));
  return { leve: true, statut: 'declare', dit: 'déclaré par l\'exploitant', raisons: [], declare_le: le[le.length - 1], par: PAR };
}

/** corps envoyé par l'écran, clés comptées : « le » et « par » viennent du serveur seulement ; null = refusé @param {any} b */
export function demandeLue(b) {
  if (!objet(b) || ![b.entite, b.question, b.empreinte].every(texte) || !Number.isInteger(b.an)) return null;
  const { entite, an, question, empreinte, ...reste } = b, cles = Object.keys(reste).sort().join(','), base = { entite, an, question, empreinte };
  if (cles === 'annuler' && reste.annuler === true) return { ...base, annuler: true, choix: null, texte: null };
  if (cles === 'choix' && reste.choix === 'non') return { ...base, annuler: false, choix: 'non', texte: null };
  if (cles === 'choix,texte' && reste.choix === 'oui' && texte(reste.texte) && reste.texte.length <= TEXTE_MAX) return { ...base, annuler: false, choix: 'oui', texte: reste.texte.trim() };
  return null;
}

/** Nouvelle valeur à ranger, avec son entrée d'historique ; même réponse = rien à écrire.
 * @param {{ q: any, valeur: any, cfg: any, le: string }} e @returns {any} { statut, code } ou { valeur, entrees } */
export function appliquerReponse({ q, valeur, cfg, le }) {
  const non = (/** @type {number} */ statut, /** @type {string} */ code) => ({ statut, code });
  if (propre(propre(cfg, 'hors_lot'), q.entite)) return non(409, 'entite-hors-lot');
  const liste = listeDe(cfg, q.entite, q.an), lues = lireReponses(valeur, q.entite, q.an);
  if (!liste) return non(409, 'liste-absente');
  if (!liste.questions.some((x) => x.id === q.question)) return non(400, 'question-inconnue');
  if (!lues) return non(500, 'attestation-illisible');
  if (q.empreinte !== empreinteListe(cfg, q.entite, q.an)) return non(409, 'liste-changee');
  if (!q.annuler && !exerciceFini(le, q.an)) return non(409, 'exercice-ouvert');
  const avant = propre(lues.reponses, q.question), apres = q.annuler ? null : { choix: q.choix, texte: q.texte, empreinte: q.empreinte, le, par: PAR };
  if (apres ? avant && trie({ ...avant, le }) === trie(apres) : !avant) return { valeur, entrees: [] };
  const { [q.question]: _avant, ...autres } = lues.reponses, entree = { id: q.question, le, avant, apres };
  return { valeur: { version: VERSION_REPONSES, entite: q.entite, an: q.an, reponses: apres ? { ...autres, [q.question]: apres } : autres, historique: [...lues.historique, entree] }, entrees: [entree] };
}

/** Ce que l'écran montrera @param {{ valeur: any, cfg: any, entite: string, an: number, lectures: Record<string, boolean> }} e */
export function vueAttestation(e) {
  const { valeur, cfg, entite, an } = e, jugement = jugerAttestation(e), liste = listeDe(cfg, entite, an), lues = lireReponses(valeur, entite, an), seul = jugement.raisons.length === 1 && jugement.raisons[0].question === null ? jugement.raisons[0].code : null;
  const dire = (/** @type {any} */ c) => ({ id: c.id, nom: c.nom, lu: c.preuve.lu });
  return {
    code: seul, raison: propre(propre(cfg, 'hors_lot'), entite), entite, an, empreinte: empreinteListe(cfg, entite, an), jugement,
    questions: seul || !liste || !lues ? [] : liste.questions.map((q) => ({ id: q.id, texte: q.texte.replaceAll('{an}', String(an)), comptes: q.comptes.map((/** @type {string} */ id) => dire(liste.comptes.find((c) => c.id === id))), reponse: propre(lues.reponses, q.id) })),
    sans_mouvement: liste ? liste.comptes.filter((c) => c.sans_mouvement).map(dire) : []
  };
}
