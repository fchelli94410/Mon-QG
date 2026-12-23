// Lot 72c : essais qui vérifient de vrais montants des impôts perso. Ils tournent avec le vrai jeu (toujours en recette, où sa clé est
// donnée) et sont sautés avec la raison sur le jeu inventé (tests/reglages-exemple/), comme les autres vraies données chiffrées.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { jeuEmploye, garder, poser } from '../api/_prive.js';

const JEU = jeuEmploye('perso.json');
if (JEU === null) throw new Error('réglages privés non écrits : lancer d’abord bash tests/syntaxe.sh');
if (JEU !== 'vrai' && process.env.CI && process.env.QG_CLE_DONNEES_TEST) throw new Error('clé des données de test donnée, mais jeu inventé employé : ces essais ne doivent pas être sautés en recette');

/** `test`, sauté sur le jeu inventé. @type {typeof test} */
export const testVraisPerso = JEU === 'vrai' ? test : /** @type {any} */ ((/** @type {string} */ nom) => test(nom, { skip: 'vrais montants perso : clé QG_CLE_DONNEES_TEST absente sur ce poste (le test tourne en recette)' }, () => {}));

/** config/perso.json comme l'appli le lit. @returns {any} */
export const persoBrut = () => garder('perso.json', poser('perso.json', JSON.parse(readFileSync(new URL('../config/perso.json', import.meta.url), 'utf8'))));
