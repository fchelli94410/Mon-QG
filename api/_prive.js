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

export const PRIVES = /** @type {Prives} */ (req('../config/prives.json').fichiers);
const GENERE = /** @type {Genere} */ ((() => { try { return req('./_prive_genere.json'); } catch { return null; } })());

const SOUS_ESSAIS = !process.env.VERCEL && !process.env.RENDER && (!!process.env.NODE_TEST_CONTEXT || /[\\/]tests[\\/][^\\/]+$/.test(process.argv[1] || ''));

/** Jeu généré du fichier, seulement si c'est celui que config/ attend. @param {string} nom @param {Prives} prives @param {Genere} genere @param {boolean} [essais] */
const jeuDe = (nom, prives, genere, essais = SOUS_ESSAIS) => {
  const p = Object.hasOwn(prives, nom) ? prives[nom] : null, g = p && genere && Object.hasOwn(genere, nom) ? genere[nom] : null;
  return p && g && g.empreinte === p.empreinte && (!g.exemple || essais) ? { chemins: p.chemins, valeurs: g.valeurs } : null;
};

/** Pose les valeurs privées sur leurs repères ; rend une copie, ou le réglage tel quel s'il n'y a rien à poser.
 * @template T @param {string} nom nom du fichier de config/ @param {T} brut @param {Prives} [prives] @param {Genere} [genere] @param {boolean} [essais] @returns {T} */
export function poser(nom, brut, prives = PRIVES, genere = GENERE, essais = SOUS_ESSAIS) {
  const jeu = jeuDe(nom, prives, genere, essais);
  if (!jeu) return brut;
  const sortie = structuredClone(brut);
  for (const chemin of jeu.chemins) {
    const cles = chemin.split('.'), derniere = /** @type {string} */ (cles.pop());
    const parent = cles.reduce((/** @type {any} */ v, k) => (v && Object.hasOwn(v, k) ? v[k] : null), sortie);
    if (parent && Object.hasOwn(parent, derniere) && parent[derniere] === null) parent[derniere] = structuredClone(jeu.valeurs[chemin]);
  }
  return sortie;
}

/** Un repère encore vide (jeu privé absent) s'arrête dès qu'on le lit, au lieu de passer pour « rien ». À appeler sur le réglage fini :
 * après la pose et la compilation. @template T @param {string} nom @param {T} reglage modifié sur place @param {Prives} [prives] @returns {T} */
export function garder(nom, reglage, prives = PRIVES) {
  for (const chemin of Object.hasOwn(prives, nom) ? prives[nom].chemins : []) {
    const cles = chemin.split('.'), derniere = /** @type {string} */ (cles.pop());
    const parent = cles.reduce((/** @type {any} */ v, k) => (v && Object.hasOwn(v, k) ? v[k] : null), /** @type {any} */ (reglage));
    if (parent && Object.hasOwn(parent, derniere) && parent[derniere] === null) {
      Object.defineProperty(parent, derniere, { enumerable: true, configurable: true, get() { throw new Error(`réglage privé non lu : ${nom} › ${chemin} (essais : bash tests/syntaxe.sh ; sinon, avec les clés de la base : node scripts/reglages-prives.mjs)`); } });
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
if (process.env.VERCEL) console.log(dire(PRIVES, GENERE));
