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

test('export : une liste d’échanges très longue (rangée dans longs/) se relit comme dans son CSV, chaque texte à part', async () => {
  const { exportTout } = await import('../api/_export_tables.js');
  const { secretsRestants } = await import('../api/_secret.js');
  const echanges = [{ role: 'user', texte: 'le mot de passe :\nsoleil94' }, ...Array.from({ length: 400 }, (_, i) => ({ role: 'assistant', texte: 'réponse ' + i + ' ' + 'x'.repeat(100) }))];
  const r = exportTout({ tables: { qg_discussions: [{ id: '127', echanges }], qg_etat: [] } });
  const longs = Object.keys(r.fichiers).filter((f) => f.startsWith('longs/'));
  assert.equal(longs.length, 1);
  assert.ok(!/soleil94/.test(r.fichiers[longs[0]]));
  assert.ok(r.relu.ok, r.relu.ecarts.join(' ; '));
  assert.ok(JSON.parse(r.fichiers[longs[0]].replace(/^\uFEFF/, '')).length === 401); // rien de perdu : toute la liste reste lisible
  assert.equal(secretsRestants('le mot de passe : soleil94').bloquants.length, 1); // un vrai secret en clair reste refusé
});
