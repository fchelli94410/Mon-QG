// 08/12/2026 (n° 14 de Franck, export de nuit coupé en 504 le 08/12 à 2 h 16) : la page d'export (50 lignes de la mémoire)
// passait plus de 60 s dans le masquage des secrets. Cause : la recherche des adresses e-mail (non bornée) prenait un temps
// quadratique sur une longue suite sans espace : 20 s pour 200 000 caractères. Cause probable, pas lue sur la vraie ligne
// (2e relecture : RE_SEP prenait 11,5 s pour 100 caractères, des minutes au-delà, sur une seule ligne « mot de passe www.… » sans « : » ; corrigé aussi).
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

test('masquage : un long mot sans « : » après un mot-clé (lien sans https, chemin, base64) passe en moins de 2 s, même résultat', () => {
  const cas = ['mot de passe www.exemple.fr/' + 'a'.repeat(100), 'pwd ' + 'Q'.repeat(76), 'voir le code pin dans /home/x/releve-2026-' + 'b'.repeat(40) + '.pdf',
    'mot de passe oublié www.impots.gouv.fr/portail/particulier/' + 'c'.repeat(60)];
  for (const texte of cas) { const t = Date.now(); masquerSecrets(texte); assert.ok(Date.now() - t < 2000, `${texte.slice(0, 20)}… : ${Date.now() - t} ms`); }
  assert.equal(masquerSecrets('mot de passe Free : soleil94').texte, `mot de passe Free : ${MASQUE}`);
  assert.equal(masquerSecrets('mot de passe Free -> soleil94').texte, `mot de passe Free -> ${MASQUE}`);
  assert.equal(masquerSecrets('mdp de la box free = soleil94').texte, `mdp de la box free = ${MASQUE}`);
});

test('export : une liste d’échanges (question « mot de passe ? » puis la valeur dans le champ suivant) ne laisse aucun secret dans le CSV', async () => {
  const { tableCSV } = await import('../api/_export_tables.js');
  const { secretsRestants } = await import('../api/_secret.js');
  const lignes = [{ id: 1, echanges: [{ q: 'Quel est ton mot de passe ?', r: 'Soleil94!' }] }, { id: 2, echanges: ['mot de passe :', 'soleil94'] },
    { id: 3, echanges: [{ texte: 'le mot de passe :\nsoleil94' }] }, { id: 4, echanges: [{ texte: 'rien de secret ici' }] }];
  const t = tableCSV('qg_discussions', lignes);
  assert.deepEqual(secretsRestants(t.csv).bloquants, []);
  assert.ok(!/soleil94/i.test(t.csv));
  assert.deepEqual(t.propres[3].echanges, [{ texte: 'rien de secret ici' }]); // sans secret : l'objet reste tel quel
});
