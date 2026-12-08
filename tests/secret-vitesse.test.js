// 08/12/2026 (n° 14 de Franck, export de nuit coupé en 504 le 08/12 à 2 h 16) : la page d'export (50 lignes de la mémoire)
// passait plus de 60 s dans le masquage des secrets. Cause : la recherche des adresses e-mail (non bornée) prenait un temps
// quadratique sur une longue suite sans espace (image en base64 d'un mail) : 20 s pour 200 000 caractères.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { masquerObjet, masquerSecrets, contientSecret, MASQUE } from '../api/_secret.js';

test('masquage : une longue suite sans espace (base64, 200 000 caractères) passe en moins de 2 s', () => {
  for (const texte of ['a'.repeat(200000), randomBytes(150000).toString('base64'), 'x@'.repeat(100000)]) {
    const t = Date.now();
    masquerObjet({ texte });
    assert.ok(Date.now() - t < 2000, `${texte.slice(0, 10)}… : ${Date.now() - t} ms`);
  }
});

test('masquage : une adresse e-mail reste jamais lue comme un secret (pin.franck@…, code.1234@…), même collée à du base64', () => {
  assert.equal(contientSecret('écrire à pin.franck@exemple.fr demain'), false);
  assert.equal(contientSecret('contact : code.1234@exemple.fr'), false);
  assert.equal(contientSecret('a'.repeat(5000) + ' pin.dupont@exemple.fr'), false);
  assert.equal(masquerSecrets('mot de passe : soleil94').texte, `mot de passe : ${MASQUE}`);
});
