// Lots 72c à 72e : essais qui vérifient de vrais montants (impôts perso, FCI, Chelsy et LMNP). Ils tournent avec le vrai jeu (toujours en recette, où sa clé est
// donnée) et sont sautés avec la raison sur le jeu inventé (tests/donnees-inventees/reglages/), comme les autres vraies données chiffrées.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { jeuEmploye, garder, poser } from '../api/_prive.js';

/** `test` si tous ces fichiers ont le vrai jeu, sinon sauté avec la raison. @param {string[]} noms @param {string} quoi @returns {typeof test} */
function selonJeu(noms, quoi) {
  const jeux = noms.map((n) => jeuEmploye(n));
  if (jeux.includes(null)) throw new Error('réglages privés non écrits : lancer d’abord bash tests/syntaxe.sh');
  if (jeux.every((j) => j === 'vrai')) return test;
  if (process.env.CI && process.env.QG_CLE_DONNEES_TEST) throw new Error('clé des données de test donnée, mais jeu inventé employé : ces essais ne doivent pas être sautés en recette');
  return /** @type {any} */ ((/** @type {string} */ nom) => test(nom, { skip: `${quoi} : clé QG_CLE_DONNEES_TEST absente sur ce poste (le test tourne en recette)` }, () => {}));
}

/** `test`, sauté sur le jeu inventé des impôts perso. */
export const testVraisPerso = selonJeu(['perso.json'], 'vrais montants perso');
/** `test`, sauté sur le jeu inventé de FCI ou de Chelsy (un seul suffit). */
export const testVraisSocietes = selonJeu(['fci.json', 'chelsy.json'], 'vrais montants des sociétés');
/** `test`, sauté sur le jeu inventé de LMNP ou de la base commune. */
export const testVraisLmnp = selonJeu(['lmnp.json', 'commun.json'], 'vrais montants LMNP');
/** `test`, sauté sur le jeu inventé des entrées hors LMNP (config/pointage.json). */
export const testVraisPointage = selonJeu(['pointage.json'], 'vrais payeurs hors LMNP');
/** `test`, sauté si un seul des jeux est inventé. */
export const testVraisTous = selonJeu(['perso.json', 'fci.json', 'chelsy.json', 'lmnp.json', 'commun.json'], 'vrais montants perso, des sociétés et LMNP');

/** Un fichier de config/ comme l'appli le lit. @param {string} nom @returns {any} */
export const configLue = (nom) => garder(nom, poser(nom, JSON.parse(readFileSync(new URL('../config/' + nom, import.meta.url), 'utf8'))));
export const persoBrut = () => configLue('perso.json');
