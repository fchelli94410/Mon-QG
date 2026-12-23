// Lot secret-reglages-1 (23/12/2026) : réglages privés (étape 72) dans la sauvegarde. Leur texte est rangé en base dans qg_etat (clé
// reglages:<fichier>:<empreinte>, scripts/reglages-prives.mjs) : masqué d'un seul signe, il ne vaut plus rien à la restauration, et une
// phrase comme « saisir le mot de passe dans Vercel » faisait refuser toute la sauvegarde. Un réglage RELU est donc copié tel quel : son
// empreinte est écrite dans config/prives.json, son texte la redonne, et rien n'y ressemble à une valeur secrète (secretsProbables).
// Limite : un mot de passe fait d'un mot simple dit en phrase (« mot de passe du wifi soleil ») n'est vu que par la relecture du réglage.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { masquerObjet, secretsProbables, secretsRestants, nomSecret, RETIRE } from './_secret.js';
const req = createRequire(import.meta.url);

/** @typedef {Record<string, { empreinte: string }>} Listes */
export const LISTES = /** @type {Listes} */ (req('../config/prives.json').fichiers);
const RE_CLE = /^reglages:([a-z0-9-]+\.json):([0-9a-f]{64})$/;
const PROFONDEUR = 12;

/** Tous les textes d'une valeur, noms de champs compris (même liste pour la copie et scripts/verifier-secrets.mjs). @param {any} v @param {string[]} [out] @param {number} [p] @returns {string[]} */
export function textesDe(v, out = [], p = 0) {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object' && p < 20) for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) out.push(k); textesDe(x, out, p + 1); }
  return out;
}

/** Aucune valeur qui ressemble à un secret, JSON intérieurs ouverts ; trop profond = non. @param {any} v @param {number} [p] @returns {boolean} */
function sansProbable(v, p = 0) {
  if (p > PROFONDEUR) return false;
  if (typeof v === 'string') {
    if (secretsProbables(v).length) return false;
    let j = null;
    if (/^\s*[[{]/.test(v)) try { j = JSON.parse(v); } catch { j = null; }
    return !j || sansProbable(j, p + 1);
  }
  if (!v || typeof v !== 'object') return true;
  return Object.entries(v).every(([k, x]) => (Array.isArray(v) || (!secretsProbables(k).length && (!nomSecret(k) || x === null || x === ''))) && sansProbable(x, p + 1));
}

/** Nom du fichier de config/ si la ligne de qg_etat est exactement son réglage relu, sinon null. @param {any} ligne @param {Listes} [listes] @returns {string | null} */
export function reglageExact(ligne, listes = LISTES) {
  const [, nom, empreinte] = RE_CLE.exec(String((ligne && ligne.cle) ?? '')) || [];
  if (!nom || !Object.hasOwn(listes, nom) || listes[nom].empreinte !== empreinte) return null;
  const v = ligne.valeur;
  if (!v || typeof v !== 'object' || Object.keys(v).join() !== 'texte' || typeof v.texte !== 'string') return null;
  if (createHash('sha256').update(v.texte).digest('hex') !== empreinte) return null;
  let j;
  try { j = JSON.parse(v.texte); } catch { return null; }
  if (!j || typeof j !== 'object' || JSON.stringify(j) !== v.texte) return null; // double clé : une valeur cachée ne serait pas jugée
  return sansProbable(v.texte) ? nom : null; // texte entier (secret coupé entre un nom et sa valeur), puis chaque partie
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
