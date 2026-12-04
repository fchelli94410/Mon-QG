// 04/12 : fiches dossiers dans le cœur, Notion = copie
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../api/_coeur/fiches.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { versDossier, propsMiseAJour } from '../api/_dossiers.js';

const pageNotion = (id, titre, { archive = false, detail = 'Où on en est : début' } = {}) => ({
  id, url: 'https://notion.so/' + id.replace(/-/g, ''), last_edited_time: '2026-12-01T10:00:00.000Z',
  properties: {
    'Élément': { title: [{ plain_text: titre }] }, Type: { select: { name: 'Projet' } },
    'Détail': { rich_text: [{ plain_text: detail }] }, 'Archivé': { checkbox: archive }, Contact: { rich_text: [] }
  }
});
function fauxNotion(pages) {
  const appels = [];
  return {
    appels, dataSource: () => 'ds',
    async appel(chemin, methode = 'GET', corps) {
      appels.push([methode, chemin]);
      if (chemin.endsWith('/query')) return { results: Object.values(pages), has_more: false };
      if (chemin === 'pages' && methode === 'POST') { const id = 'aaaaaaaa-0000-0000-0000-00000000000' + Object.keys(pages).length; pages[id] = { ...pageNotion(id, 'Nouveau'), properties: { ...pageNotion(id, 'x').properties, ...corps.properties } }; return pages[id]; }
      const id = chemin.slice(6);
      if (methode === 'PATCH') { pages[id] = { ...pages[id], properties: { ...pages[id].properties, ...corps.properties } }; return pages[id]; }
      return pages[id];
    }
  };
}
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';

test('fiches : import une fois, puis lues dans le cœur sans Notion', async () => {
  const n = fauxNotion({ [A]: pageNotion(A, 'AG2R'), [B]: pageNotion(B, 'Vieux', { archive: true }) });
  F.brancher({ base: baseMemoire(), notion: n });
  const ouv = (await F.liste()).map(versDossier);
  assert.deepEqual(ouv.map((d) => d.titre), ['AG2R']);
  assert.deepEqual((await F.liste({ archives: true })).map((p) => versDossier(p).titre), ['Vieux']);
  n.appels.length = 0;
  await F.liste(); await F.page(A);
  assert.equal(n.appels.length, 0, 'plus aucune lecture Notion');
  F.brancher();
});

test('fiches : écriture dans le cœur puis copie Notion ; relue comme Notion la renverrait', async () => {
  const pages = { [A]: pageNotion(A, 'AG2R') };
  const n = fauxNotion(pages);
  F.brancher({ base: baseMemoire(), notion: n });
  const d = versDossier(await F.page(A));
  const props = propsMiseAJour(d, { ou: 'PER signé', attend: 'Mme Gaspard' }, '2026-12-04');
  await F.modifier(A, props);
  const relu = versDossier(await F.page(A.replace(/-/g, ''))); // id sans tirets accepté
  assert.equal(relu.fiche.ou, 'PER signé');
  assert.equal(relu.fiche.attend, 'Mme Gaspard');
  assert.equal(relu.etat, 'En attente');
  assert.ok(n.appels.some(([m, c]) => m === 'PATCH' && c === 'pages/' + A), 'copie Notion faite');
  F.brancher();
});

test('fiches : copie Notion ratée = écriture du cœur gardée', async () => {
  const n = fauxNotion({ [A]: pageNotion(A, 'AG2R') });
  const b = baseMemoire();
  F.brancher({ base: b, notion: n });
  await F.page(A);
  F.brancher({ base: b, notion: { ...n, appel: async () => { throw new Error('Notion en panne'); } } });
  await F.modifier(A, { Contact: { rich_text: [{ type: 'text', text: { content: 'durand@notaires.fr' } }] } });
  assert.equal(versDossier(await F.page(A)).contact, 'durand@notaires.fr');
  F.brancher();
});

test('fiches : références gardées dans le cœur, ajout en fin ; recopie depuis Notion les garde', async () => {
  const n = fauxNotion({ [A]: pageNotion(A, 'AG2R') });
  F.brancher({ base: baseMemoire(), notion: n });
  assert.equal(await F.references(A), null);
  await F.garderReferences(A, 'Contrat : 123');
  await F.garderReferences(A, 'Tél : 01', { ajouter: true });
  assert.equal(await F.references(A), 'Contrat : 123\nTél : 01');
  await F.recopier(A);
  assert.equal(await F.references(A), 'Contrat : 123\nTél : 01');
  F.brancher();
});

test('fiches : nouvelle fiche créée dans Notion puis gardée dans le cœur ; import de nuit sans écraser', async () => {
  const pages = { [A]: pageNotion(A, 'AG2R') };
  const n = fauxNotion(pages);
  F.brancher({ base: baseMemoire(), notion: n });
  await F.liste();
  await F.modifier(A, { 'Détail': { rich_text: [{ type: 'text', text: { content: 'Où on en est : cœur' } }] } });
  pages[A].properties['Détail'] = { rich_text: [{ plain_text: 'Où on en est : vieux Notion' }] };
  const neuve = await F.creer({ 'Élément': { title: [{ type: 'text', text: { content: 'Saint-Amour' } }] }, Type: { select: { name: 'Projet' } } });
  assert.ok((await F.liste()).some((p) => p.id === neuve.id));
  await F.importer();
  assert.equal(versDossier(await F.page(A)).fiche.ou, 'cœur', 'le cœur reste la vérité');
  F.brancher();
});

test('fiches : sans base, lecture Notion (liste null)', async () => {
  F.brancher({ notion: fauxNotion({}) });
  if (!F.coeurActif()) assert.equal(await F.liste(), null);
  F.brancher();
});

test('04/12 : mails avec tâche lus dans le cœur (Notion en panne = le cœur suffit)', async () => {
  const QG = await import('../api/_coeur/claude.js');
  QG.brancherBase(baseMemoire());
  await QG.k().creerTache({ titre: 'Répondre à Durand', source_id: 'outlook:AAA1', source: 'tri', forcer: true });
  const { mailsAvecTache } = await import('../api/_mailtache.js');
  const ids = await mailsAvecTache();
  assert.ok(ids.has('AAA1'));
  QG.brancherBase(null);
});
