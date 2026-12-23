// Étape 72 (23/12/2026) : les montants et les noms des réglages sortent du dépôt public. Ils sont rangés en base (qg_etat, clé
// reglages:<fichier>:<empreinte>, texte jamais modifié), lus UNE fois pendant la construction de la mise en ligne
// (scripts/reglages-prives.mjs) et embarqués dans api/_prive_genere.json, jamais suivi par git. Aucune lecture au réveil.
// config/prives.json dit, par fichier, l'empreinte attendue et les chemins privés. Repère = chemin listé ET valeur null dans config/ ;
// un null ailleurs est une valeur normale. Sans fichier généré (essais, robots, poste) : config/ tel quel, sans erreur.
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);

/** @typedef {Record<string, { empreinte: string, chemins: string[] }>} Prives */
/** @typedef {Record<string, { empreinte: string, valeurs: Record<string, any> }> | null} Genere */

export const PRIVES = /** @type {Prives} */ (req('../config/prives.json').fichiers);
const GENERE = /** @type {Genere} */ ((() => { try { return req('./_prive_genere.json'); } catch { return null; } })());

/** Jeu généré du fichier, seulement si c'est celui que config/ attend. @param {string} nom @param {Prives} prives @param {Genere} genere */
const jeuDe = (nom, prives, genere) => {
  const p = Object.hasOwn(prives, nom) ? prives[nom] : null, g = p && genere && Object.hasOwn(genere, nom) ? genere[nom] : null;
  return p && g && g.empreinte === p.empreinte ? { chemins: p.chemins, valeurs: g.valeurs } : null;
};

/** Pose les valeurs privées sur leurs repères ; rend une copie, ou le réglage tel quel s'il n'y a rien à poser.
 * @template T @param {string} nom nom du fichier de config/ @param {T} brut @param {Prives} [prives] @param {Genere} [genere] @returns {T} */
export function poser(nom, brut, prives = PRIVES, genere = GENERE) {
  const jeu = jeuDe(nom, prives, genere);
  if (!jeu) return brut;
  const sortie = structuredClone(brut);
  for (const chemin of jeu.chemins) {
    const cles = chemin.split('.'), derniere = /** @type {string} */ (cles.pop());
    const parent = cles.reduce((/** @type {any} */ v, k) => (v && Object.hasOwn(v, k) ? v[k] : null), sortie);
    if (parent && Object.hasOwn(parent, derniere) && parent[derniere] === null) parent[derniere] = structuredClone(jeu.valeurs[chemin]);
  }
  return sortie;
}

/** Ligne du journal d'exécution : le nom et 12 signes d'empreinte, jamais une valeur. @param {Prives} prives @param {Genere} genere */
export function dire(prives, genere) {
  if (!genere) return 'réglages privés : fichier généré absent';
  const noms = Object.keys(prives), lus = noms.filter((n) => jeuDe(n, prives, genere));
  if (!noms.length) return 'réglages privés : fichier généré lu, aucun réglage listé';
  return lus.length === noms.length ? `réglages privés : lus (${lus.map((n) => `${n} ${prives[n].empreinte.slice(0, 12)}`).join(', ')})`
    : `réglages privés : non lus (${noms.filter((n) => !lus.includes(n)).join(', ')})`;
}
if (process.env.VERCEL) console.log(dire(PRIVES, GENERE));
