// 05/12/2026 : onglet « À faire » du LMNP (maquette téléphone validée par Franck)
//  - les fichiers des dossiers locataires et litiges ne sont jamais « à classer » (pièces hors compta)
//  - l'écran : 4 onglets, bandeau d'état avec un seul bouton, grilles des biens repliées
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { BIENS, nonReconnus } = await import('../api/_lmnp.js');

const bien = BIENS.find((b) => b.type === 'bien' && b.docs.length);
const f = (id, nom, dossier) => ({ id, nom, dossier, lien: 'x', modifie: '2026-09-01T10:00:00Z' });

test('dossiers locataires et litiges : jamais « à classer » ; un fichier inconnu ailleurs le reste', () => {
  const hors = [
    f('a', 'Bulletin de salaire août 2026.pdf', `Immo/${bien.nom}/2 - Locataires/Dossier locataire X 2026`),
    f('b', '2026-01-22 - Courrier.pdf', `Immo/${bien.nom}/2 - Locataires/Litige Y`),
    f('c', '2026-01-23 - Courrier.pdf', `Immo/${bien.nom}/Litiges`),
    f('d', 'Promesse d\'embauche (21-09-2026).pdf', `Immo/${bien.nom}/Locataire`)
  ];
  assert.deepEqual(nonReconnus(bien.docs, hors, 2026, {}), []);
  const autre = f('e', '2026-11-16 - Courrier inconnu.pdf', `Immo/${bien.nom}/LMNP26`);
  assert.equal(nonReconnus(bien.docs, [autre], 2026, {}).length, 1);
  assert.equal(nonReconnus(bien.docs, [f('g', '2026-11-16 - Courrier inconnu.pdf', `Immo/${bien.nom}/Colocations`)], 2026, {}).length, 1);
});

test('écran : 4 onglets, bandeau à un bouton, biens repliés, collecte et « tout voir » accessibles', () => {
  const js = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
  const af = fs.readFileSync(new URL('../public/lmnp-afaire.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../public/lmnp.html', import.meta.url), 'utf8');
  assert.equal((js.match(/<button data-o="[a-z]+" class="\$\{onglet/g) || []).length, 4);
  assert.match(js, /data-o="tout"/);
  assert.match(af, /data-o="collecte"/);
  assert.match(af, /id="jeu-go"/);
  assert.match(af, /<details class="pb">/);
  assert.ok(html.indexOf('lmnp-afaire.js') < html.indexOf('/lmnp.js'), 'lmnp-afaire.js chargé avant lmnp.js');
});

test('collecte 05/12 : acte « VENTE » et n° « DeclaLoc » reconnus ; une promesse de vente n’est pas l’acte', async () => {
  const { cases } = await import('../api/_lmnp.js');
  const avec = (id) => BIENS.find((b) => b.type === 'bien' && b.docs.some((d) => d.id === id)).docs.find((d) => d.id === id);
  const f2 = (nom) => ({ nom, dossier: 'Immo/X/1 - Achat', lien: 'x', modifie: '2026-10-21T00:00:00Z' });
  assert.equal(cases(avec('acte'), [f2('2020-07-02 - VENTE - BEN - YOUNES.pdf')], 2026, '2026-12-05')[0].etat, 'ok');
  assert.equal(cases(avec('acte'), [f2('2019-11-13 - CBV Promesse de vente Ben Younes.pdf')], 2026, '2026-12-05')[0].etat, 'manque');
  assert.equal(cases(avec('acte'), [f2('2019-11-13 - Compromis de vente.pdf')], 2026, '2026-12-05')[0].etat, 'manque');
  assert.equal(cases(avec('tourisme'), [f2('2026-11-09 - DeclaLoc - Numero enregistrement.txt')], 2026, '2026-12-05')[0].etat, 'ok');
});
