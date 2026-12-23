// Lot 52a-registre (étape 52) : registre LMNP des essais, forme { onglet: [titres, ...lignes] }. Le vrai registre 2026 n'est dans le dépôt
// public que chiffré (tests/donnees/registre-2026.json.enc) : employé en recette, ou sur un poste qui a la copie en clair. Sinon, registre
// inventé (tests/donnees-inventees/registre-2026.json) : mêmes onglets, mêmes biens, montants et textes inventés.
// Refaire le vrai registre (règle C16) : écrire tests/donnees/registre-2026.json (ignoré par git), l'ajouter avec « git add -f » sur une
// branche claude/…, lancer le workflow chiffrer-donnees-test.yml (il le remplace par le .enc), puis ranger la nouvelle empreinte dans le
// réglage privé lmnp.json › copieTest (scripts/reglages-prives.mjs). Un vrai chiffre vérifié dans un essai : essaiVraiRegistre, jamais `test`.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { octetsDonnee, RAISON } from './donnees-lues.js';

const octets = octetsDonnee('registre-2026.json'); // sous GitHub, sans clé ni QG_SANS_DONNEES_REELLES : erreur (D120)
/** Vrai registre employé (sinon l'exemple). */
export const registreVrai = octets !== null;
const TEXTE = octets ? octets.toString('utf8') : readFileSync(new URL('./donnees-inventees/registre-2026.json', import.meta.url), 'utf8');
for (const o of ['Charges', 'Recettes', 'Amortissements', 'Reports', 'Immobilisations', 'Bilan N-1']) if (!Array.isArray(JSON.parse(TEXTE)[o])) throw new Error(`registre des essais : onglet « ${o} » illisible`);

/** Une copie neuve à chaque appel : un essai qui la modifie n'en touche pas un autre. @returns {any} */
export const registreEssai = () => JSON.parse(TEXTE);

/** Un essai qui vérifie un vrai chiffre du registre : `selon` (test, testVraisLmnp, testDonnees…) avec le vrai registre, sinon sauté avec la
 * raison. @param {typeof test} [selon] @returns {typeof test} */
export const essaiVraiRegistre = (selon = test) => (registreVrai ? selon : /** @type {any} */ ((/** @type {string} */ nom) => test(nom, { skip: RAISON }, () => {})));
