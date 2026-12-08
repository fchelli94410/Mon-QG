// Plan de tests agenda § 4 — liste des tâches (TAC10). Données inventées, faux Notion / faux Outlook (tests/faux.js).
// TAC10 (C03) : « Effacer » remplace « abandon » sur les tâches : 0 « abandon » côté tâches dans modifier_tache,
// api/_outils_aides.js et api/_outils_dossiers.js ; « Effacer » marche (rangée, PAS comptée faite, rien supprimé).
// Les relances gardent leur raison de fermeture « abandon » déjà écrite en base (hors TAC10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerMonde, installer, ajouterItem, page, LISTE, RELANCES, JOURNAL } from './faux.js';

process.env.NOTION_TOKEN = 'x';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.NOTION_JOURNAL_ID = JOURNAL;

const lire = (f) => fs.readFileSync(new URL('../api/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
// lignes côté tâches : celles qui ne parlent ni d'une attente ni d'une relance
// la ligne d'alias de l'ancien nom (entrée seulement, jamais dans le schéma) est marquée « alias-ancien-nom »
const coteTaches = (texte) => texte.split('\n').filter((l) => !/attente|relance|alias-ancien-nom/i.test(l));

test('TAC10 : 0 « abandon » côté tâches (modifier_tache, _outils_aides.js, _outils_dossiers.js)', () => {
  const journee = lire('_outils_journee.js');
  const debut = journee.indexOf("name: 'modifier_tache'");
  assert.ok(debut > 0, 'outil modifier_tache trouvé');
  const fin = journee.indexOf('\n  {\n    name:', debut + 10);
  const modifierTache = journee.slice(debut, fin > 0 ? fin : undefined);
  const restes = [
    ...coteTaches(modifierTache).filter((l) => /abandon/i.test(l)).map((l) => 'modifier_tache : ' + l.trim()),
    ...coteTaches(lire('_outils_aides.js')).filter((l) => /abandon/i.test(l)).map((l) => '_outils_aides.js : ' + l.trim()),
    ...coteTaches(lire('_outils_dossiers.js')).filter((l) => /abandon/i.test(l)).map((l) => '_outils_dossiers.js : ' + l.trim())
  ];
  assert.deepEqual(restes, [], 'plus aucun « abandon » côté tâches');
  assert.match(modifierTache, /effacer: \{ type: 'boolean'/, 'le champ « effacer » remplace « abandon »');
});

test('TAC10 : le cœur efface une tâche avec « effacer » (statut « supprimee » inchangé en base)', async () => {
  const { baseMemoire } = await import('../api/_coeur/base.js');
  const QG = await import('../api/_coeur/claude.js');
  const b = baseMemoire(); QG.brancherBase(b);
  const { tache } = await QG.creerTache({ titre: 'Commander les étagères', date: '2026-12-04' });
  assert.equal((await QG.modifierTache(tache, { effacer: true })).statut, 'supprimee');
  assert.equal(b.tables.qg_taches.length, 1, 'rien supprimé : la tâche reste en base');
});

test('TAC10 : l’outil modifier_tache « effacer » range la tâche sans la compter faite, et la fiche le dit', async () => {
  const M = creerMonde(); installer(M);
  const C = await import('../api/_cascade.js');
  C.brancherRappels(() => {});
  const { TOOLS } = await import('../api/mcp.js');
  const outil = TOOLS.find((t) => t.name === 'modifier_tache');
  assert.ok(outil.inputSchema.properties.effacer, 'champ effacer publié pour Claude');
  assert.equal(outil.inputSchema.properties.abandon, undefined, 'ancien champ retiré');
  const id = ajouterItem(M, { title: 'Peindre le portail', date: '2026-12-04' });
  const r = await outil.run({ id, effacer: true });
  assert.equal(r.modifie, true);
  assert.equal(r.effacee, true);
  assert.equal(r.fait, false, 'PAS comptée comme faite');
  const p = page(M, id);
  assert.equal(p.properties['Archivé'].checkbox, true, 'rangée');
  assert.equal(p.properties['Fait le'].date, null, 'sans « Fait le »');
  const note = M.appels.find((a) => a.method === 'PATCH' && /blocks\/.*\/children/.test(a.url));
  assert.ok(note && /effacée par .*, PAS faite/.test(JSON.stringify(note.corps)), 'la fiche dit « effacée, PAS faite »');
  assert.equal(M.appels.filter((a) => a.method === 'DELETE').length, 0, 'rien supprimé');
});

test('TAC10 : un vieil appel « abandon » (discussion ouverte avant la mise en ligne) efface quand même ; rien demandé = rien modifié', async () => {
  const M = creerMonde(); installer(M);
  const C = await import('../api/_cascade.js');
  C.brancherRappels(() => {});
  const { TOOLS } = await import('../api/mcp.js');
  const outil = TOOLS.find((t) => t.name === 'modifier_tache');
  const id = ajouterItem(M, { title: 'Ranger le garage', date: '2026-12-04' });
  const r = await outil.run({ id, abandon: true });
  assert.equal(r.modifie, true);
  assert.equal(r.effacee, true, 'l’ancien nom marche encore en entrée');
  assert.equal(page(M, id).properties['Archivé'].checkbox, true);
  assert.equal(page(M, id).properties['Fait le'].date, null, 'PAS comptée faite');
  const id2 = ajouterItem(M, { title: 'Tailler la haie', date: '2026-12-04' });
  M.appels.length = 0;
  const vide = await outil.run({ id: id2 });
  assert.equal(vide.modifie, false, 'rien demandé : modifie false');
  assert.equal(M.appels.filter((a) => a.method !== 'GET').length, 0, 'aucune écriture');
  assert.equal(page(M, id2).properties['Archivé'].checkbox, false);
});

test('TAC10 : une attente qui remplace une tâche la range avec la note « effacée, PAS faite »', () => {
  const code = lire('_outils_dossiers.js');
  assert.equal(code.split('{ archived: true, faitLe: null }').length - 1, 0, 'jamais rangée sans effacer: true');
  assert.equal(code.split('{ archived: true, faitLe: null, effacer: true }').length - 1, 2);
});
