// Étape 72 (23/12/2026) : les montants et les noms des réglages sortent du dépôt public. Ils sont rangés en base (qg_etat, clé
// reglages:<fichier>:<empreinte>, texte jamais modifié), lus UNE fois pendant la construction de la mise en ligne
// (scripts/reglages-prives.mjs) et embarqués dans api/_prive_genere.json, jamais suivi par git. Aucune lecture au réveil.
// config/prives.json dit, par fichier, l'empreinte attendue et les chemins privés. Repère = chemin listé ET valeur null dans config/ ;
// un null ailleurs est une valeur normale. Lot 72c : un repère resté vide n'est jamais lu comme « rien » : garder() y met un accès qui
// s'arrête avec un message fixe. Les essais écrivent le fichier généré eux-mêmes (tests/syntaxe.sh) : vrai jeu avec la clé des données
// de test, sinon jeu inventé marqué « exemple », accepté seulement sous les essais.
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);

/** @typedef {Record<string, { empreinte: string, chemins: string[] }>} Prives */
/** @typedef {Record<string, { empreinte: string, valeurs: Record<string, any>, exemple?: boolean }> | null} Genere */

/** Arrêt « réglage privé non lu », seul reconnu par siLu(). */
export class PriveNonLu extends Error {}

/** Bloc lu dès le chargement d'un module. Avec le jeu : la valeur, sans changement. Sans jeu (robots, PC) : un objet qui s'arrête au premier
 * usage (lecture, parcours, longueur, copie, JSON), pour que le module se charge quand même. Seuls typeof, ===, || et ?? ne l'arrêtent pas ;
 * sans effet en ligne, où un jeu absent arrête la construction. @template T @param {() => T} lire @returns {T} */
export function siLu(lire) {
  try { return lire(); } catch (e) {
    if (!(e instanceof PriveNonLu)) throw e;
    const arret = () => { throw e; };
    return /** @type {any} */ (new Proxy([], Object.fromEntries(['get', 'has', 'ownKeys', 'set', 'getOwnPropertyDescriptor', 'getPrototypeOf', 'defineProperty', 'deleteProperty'].map((k) => [k, arret]))));
  }
}

export const PRIVES = /** @type {Prives} */ (req('../config/prives.json').fichiers);
const GENERE = /** @type {Genere} */ ((() => { try { return req('./_prive_genere.json'); } catch { return null; } })());

const SOUS_ESSAIS = !process.env.VERCEL && !process.env.RENDER && (!!process.env.NODE_TEST_CONTEXT || /[\\/]tests[\\/][^\\/]+$/.test(process.argv[1] || ''));

/** Jeu généré du fichier, seulement si c'est celui que config/ attend. @param {string} nom @param {Prives} prives @param {Genere} genere @param {boolean} [essais] */
const jeuDe = (nom, prives, genere, essais = SOUS_ESSAIS) => {
  const p = Object.hasOwn(prives, nom) ? prives[nom] : null, g = p && genere && Object.hasOwn(genere, nom) ? genere[nom] : null;
  return p && g && g.empreinte === p.empreinte && (!g.exemple || essais) ? { chemins: p.chemins, valeurs: g.valeurs } : null;
};

/** Où mène un chemin de config/prives.json : `cle.sousCle`, un rang de liste, ou `cle=valeur` pour la seule entrée d'une liste qui la porte
 * (l'entrée peut changer de rang). null si le chemin n'existe pas ou si l'identifiant est en double.
 * @param {any} objet @param {string} chemin @returns {{ parent: any, cle: string, rang: string } | null} */
export function acces(objet, chemin) {
  const pas = chemin.split('.'), rang = [];
  let parent = null, v = objet;
  for (const p of pas) {
    const [cle, ...reste] = p.split('='), vises = reste.length && Array.isArray(v) ? v.flatMap((x, i) => (x && String(x[cle]) === reste.join('=') ? [String(i)] : [])) : [];
    const k = reste.length ? (vises.length === 1 ? vises[0] : null) : p;
    if (k === null || !v || typeof v !== 'object' || !Object.hasOwn(v, k)) return null;
    parent = v; rang.push(k);
    if (rang.length < pas.length) v = v[k]; // le bout du chemin n'est pas lu : il peut être gardé
  }
  return { parent, cle: rang[rang.length - 1], rang: rang.join('.') };
}

/** Pose les valeurs privées sur leurs repères ; rend une copie, ou le réglage tel quel s'il n'y a rien à poser.
 * @template T @param {string} nom nom du fichier de config/ @param {T} brut @param {Prives} [prives] @param {Genere} [genere] @param {boolean} [essais] @returns {T} */
export function poser(nom, brut, prives = PRIVES, genere = GENERE, essais = SOUS_ESSAIS) {
  const jeu = jeuDe(nom, prives, genere, essais);
  if (!jeu) return brut;
  const sortie = structuredClone(brut);
  for (const chemin of jeu.chemins) {
    const a = acces(sortie, chemin);
    if (a && a.parent[a.cle] === null) a.parent[a.cle] = structuredClone(jeu.valeurs[chemin]);
  }
  return sortie;
}

/** Un repère encore vide (jeu privé absent) s'arrête dès qu'on le lit, au lieu de passer pour « rien ». À appeler sur le réglage fini :
 * après la pose et la compilation. @template T @param {string} nom @param {T} reglage modifié sur place @param {Prives} [prives] @returns {T} */
export function garder(nom, reglage, prives = PRIVES) {
  for (const chemin of Object.hasOwn(prives, nom) ? prives[nom].chemins : []) {
    const a = acces(reglage, chemin);
    if (a && a.parent[a.cle] === null) {
      Object.defineProperty(a.parent, a.cle, { enumerable: true, configurable: true, get() { throw new PriveNonLu(`réglage privé non lu : ${nom} › ${chemin} (essais : bash tests/syntaxe.sh ; sinon, avec les clés de la base : node scripts/reglages-prives.mjs)`); } });
    }
  }
  return reglage;
}

/** Jeu employé pour un fichier, pour les essais : « vrai », « exemple » ou null. @param {string} nom */
export const jeuEmploye = (nom) => (!jeuDe(nom, PRIVES, GENERE) ? null : /** @type {any} */ (GENERE)[nom].exemple ? 'exemple' : 'vrai');

/** Ligne du journal d'exécution : le nom et 12 signes d'empreinte, jamais une valeur. @param {Prives} prives @param {Genere} genere */
export function dire(prives, genere) {
  if (!genere) return 'réglages privés : fichier généré absent';
  const noms = Object.keys(prives), lus = noms.filter((n) => jeuDe(n, prives, genere));
  if (!noms.length) return 'réglages privés : fichier généré lu, aucun réglage listé';
  return lus.length === noms.length ? `réglages privés : lus (${lus.map((n) => `${n} ${prives[n].empreinte.slice(0, 12)}`).join(', ')})`
    : `réglages privés : non lus (${noms.filter((n) => !lus.includes(n)).join(', ')})`;
}
if (process.env.VERCEL && !/reglages-prives\.mjs$/.test(process.argv[1] || '')) console.log(dire(PRIVES, GENERE)); // le script de construction, lui, dit ce qu'il range
