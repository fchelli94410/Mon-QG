// Lot 9.0, F1 (méthode étape 9) : un dossier de tests/donnees n'est plus jugé disponible sur son seul premier fichier.
// Disponible en partie (un fichier lisible, un autre sans copie ni .enc lisible) = erreur dite avec le nom du dossier ;
// rien de lisible = saut annoncé ; tout lisible = le test tourne. Lecture simulée (aucune vraie donnée lue ici).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manqueDossier, nomsDonnees } from './donnees-lues.js';

const DOS = 'releves-fci-2025/';

test('F1 : dossier lisible en partie (fichier manquant après le premier) : erreur dite, jamais ignorée', () => {
  const noms = nomsDonnees(DOS);
  assert.ok(noms.length >= 2, 'le dossier témoin doit avoir au moins 2 fichiers');
  const lire = (/** @type {string} */ n) => (n === DOS + noms[0] ? Buffer.from('x') : null);
  assert.throws(() => manqueDossier(DOS, lire), (e) => e instanceof Error && e.message.includes(DOS) && e.message.includes(noms[1]));
});

test('F1 : rien de lisible = manque (saut annoncé) ; tout lisible = rien ne manque', () => {
  assert.equal(manqueDossier(DOS, () => null), true);
  assert.equal(manqueDossier(DOS, () => Buffer.from('x')), false);
});
