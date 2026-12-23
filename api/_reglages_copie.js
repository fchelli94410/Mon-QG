// Lot secret-reglages-1 (23/12/2026) : réglages privés (étape 72) dans la sauvegarde. Leur texte est rangé en base dans qg_etat (clé
// reglages:<fichier>:<empreinte>, scripts/reglages-prives.mjs) : masqué d'un seul signe, il ne vaut plus rien à la restauration, et une
// phrase comme « saisir le mot de passe dans Vercel » faisait refuser toute la sauvegarde. Un réglage RELU est donc copié tel quel : son
// empreinte est écrite dans config/prives.json et son texte la redonne. Le contrôle des secrets y reste entier ; seule une phrase connue
// passe : son empreinte est listée à côté (« phrases ») et aucune valeur n'y est donnée (secretsProbables).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { masquerObjet, secretsProbables, secretsRestants, nomSecret, RETIRE } from './_secret.js';
const req = createRequire(import.meta.url);

/** @typedef {Record<string, { empreinte: string, phrases?: string[] }>} Listes */
export const LISTES = /** @type {Listes} */ (req('../config/prives.json').fichiers);
const RE_CLE = /^reglages:([a-z0-9-]+\.json):([0-9a-f]{64})$/;
const PROFONDEUR = 12;
const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');

/** Tous les textes d'une valeur, noms de champs compris (même liste pour la copie et scripts/verifier-secrets.mjs). @param {any} v @param {string[]} [out] @param {number} [p] @returns {string[]} */
export function textesDe(v, out = [], p = 0) {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object' && p < 20) for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) out.push(k); textesDe(x, out, p + 1); }
  return out;
}

/** Empreinte d'une phrase relue qui parle d'un mot de passe sans le donner, à écrire dans config/prives.json › phrases. L'aléa du jeu
 *  empêche de deviner la phrase ; il change avec le jeu, donc la phrase est relue à chaque fois. @param {string} alea @param {string} phrase */
export const empreintePhrase = (alea, phrase) => sha(`${alea}\n${phrase}`);

/** Aucun passage douteux dans aucun texte, noms compris, JSON intérieurs ouverts ; trop profond = non. @param {any} v @param {number} [p] @returns {boolean} */
function sansDoute(v, p = 0) {
  if (p > PROFONDEUR) return false;
  if (typeof v === 'string') {
    if (secretsRestants(v).bloquants.length) return false;
    let j = null;
    if (/^\s*[[{]/.test(v)) try { j = JSON.parse(v); } catch { j = null; }
    return !j || sansDoute(j, p + 1);
  }
  if (!v || typeof v !== 'object') return true;
  return Object.entries(v).every(([k, x]) => (Array.isArray(v) || (!secretsRestants(k).bloquants.length && (!nomSecret(k) || x === null || x === ''))) && sansDoute(x, p + 1));
}

/** Nom du fichier de config/ si la ligne de qg_etat est exactement son réglage relu, sinon null. @param {any} ligne @param {Listes} [listes] @returns {string | null} */
export function reglageExact(ligne, listes = LISTES) {
  const [, nom, empreinte] = RE_CLE.exec(String((ligne && ligne.cle) ?? '')) || [];
  if (!nom || !Object.hasOwn(listes, nom) || listes[nom].empreinte !== empreinte) return null;
  const v = ligne.valeur;
  if (!v || typeof v !== 'object' || Object.keys(v).join() !== 'texte' || typeof v.texte !== 'string') return null;
  if (sha(v.texte) !== empreinte) return null;
  let j;
  try { j = JSON.parse(v.texte); } catch { return null; }
  if (!j || typeof j !== 'object' || JSON.stringify(j) !== v.texte) return null; // double clé : une valeur cachée ne serait pas jugée
  // phrases relues : ôtées seulement si leur empreinte est listée et que rien n'y ressemble à une valeur ; tout le reste suit la règle du contrôle
  const phrases = listes[nom].phrases || [], valeurs = j.valeurs;
  if (!valeurs || typeof valeurs !== 'object' || Array.isArray(valeurs)) return null; // la construction de l'appli la refuserait aussi
  const connue = (/** @type {any} */ x) => typeof x === 'string' && phrases.includes(empreintePhrase(String(j.alea), x)) && !secretsProbables(x).length;
  const reste = { ...j, valeurs: Object.fromEntries(Object.entries(valeurs).map(([k, x]) => [k, connue(x) ? '' : x])) };
  // texte entier jugé aussi : un secret peut être coupé entre un nom et sa valeur
  return !secretsProbables(v.texte).length && sansDoute(JSON.stringify(reste)) ? nom : null;
}

/** masquerObjet ; un réglage qui n'est pas exact et garde un passage douteux est retiré en entier. @param {any} ligne @returns {any} */
export function masquerLigne(ligne) {
  const m = masquerObjet(ligne);
  if (!m || !String(m.cle ?? '').startsWith('reglages:') || !textesDe(m.valeur).some((t) => secretsRestants(t).bloquants.length)) return m;
  return { ...m, valeur: { texte: RETIRE } };
}

/** Ligne de qg_etat pour la sauvegarde : le réglage relu garde sa valeur telle quelle, tout le reste est masqué. @param {any} ligne @param {Listes} [listes] */
export const copierEtat = (ligne, listes = LISTES) => (reglageExact(ligne, listes) ? { ...masquerObjet({ ...ligne, valeur: null }), valeur: ligne.valeur } : masquerLigne(ligne));

/** Fichiers listés dont la sauvegarde n'a pas la ligne exacte. @param {any[]} lignes @param {Listes} [listes] @returns {string[]} */
export function reglagesManquants(lignes, listes = LISTES) {
  const vus = new Set(lignes.map((l) => reglageExact(l, listes)));
  return Object.keys(listes).filter((n) => !vus.has(n));
}
