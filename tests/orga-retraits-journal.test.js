// Plan de tests agenda § 4 — RET7 (G51, C83) : les « Objectifs » du journal sont retirés.
// 0 type Objectif créé par noter_journal (refus clair : utiliser Activité ou Décision) ; Décision, Activité et Coach marchent ;
// la liste des outils annoncés ne propose plus Objectif ni ses champs (Statut, Étape, Tour) ; un ancien Objectif n'est ni effacé
// ni modifié, et mon_journal ne le met plus en avant. Faux Notion et base en mémoire : aucune vraie donnée.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, page, LISTE, RELANCES, JOURNAL } from './faux.js';

process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.NOTION_JOURNAL_ID = JOURNAL;

let M = creerMonde();
installer(M);
const { TOOLS } = await import('../api/mcp.js');
const { brancherBase } = await import('../api/_coeur/pont.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const outil = (nom) => TOOLS.find((t) => t.name === nom);
const lignesJournal = () => [...M.pages.values()].filter((p) => String(p.parent.data_source_id).replace(/-/g, '') === JOURNAL.replace(/-/g, ''));
const typeDe = (p) => p.properties.Type && p.properties.Type.select && p.properties.Type.select.name;

let base;
beforeEach(() => { M = creerMonde(); installer(M); base = baseMemoire(); brancherBase(base); });

test('RET7 : noter_journal type Objectif refusé avec un message clair, 0 ligne Objectif créée', async () => {
  const r = await outil('noter_journal').run({ type: 'Objectif', titre: 'Mission inventée', resume: 'où on en est', etape: 2, tour: 1 });
  assert.equal(r.ok, false);
  assert.match(r.erreur, /Objectif/);
  assert.match(r.erreur, /Activité/);
  assert.match(r.erreur, /Décision/);
  assert.equal(lignesJournal().filter((p) => typeDe(p) === 'Objectif').length, 0, '0 type Objectif créé');
  assert.equal(M.appels.filter((a) => a.method === 'POST' && /\/pages$/.test(a.url)).length, 0, 'rien écrit dans Notion');
});

test('RET7 : variantes du mot (« objectif », « OBJECTIF », « Objectif  », « Objectifs ») et type inconnu refusés, rien écrit', async () => {
  for (const type of ['objectif', 'OBJECTIF', 'Objectif ', 'Objectifs', 'Mission', '', undefined]) {
    const r = await outil('noter_journal').run({ type, titre: 'Mission inventée' });
    assert.equal(r.ok, false, String(type));
    assert.match(r.erreur, /Décision, Activité ou Coach/);
  }
  assert.equal(lignesJournal().length, 0);
  assert.equal(M.appels.filter((a) => a.method === 'POST' && /\/pages$/.test(a.url)).length, 0);
});

test('RET7 : Décision et Activité créent leur ligne ; Coach passe par le guichet (pas de ligne au journal)', async () => {
  const d = await outil('noter_journal').run({ type: 'Décision', titre: 'On garde la formule simple', resume: 'contexte inventé' });
  const a = await outil('noter_journal').run({ type: 'Activité', titre: 'Classement fait' });
  assert.equal(d.ok, true); assert.equal(d.ligne, 'créée');
  assert.equal(a.ok, true); assert.equal(a.ligne, 'créée');
  assert.equal(typeDe(page(M, d.id)), 'Décision');
  assert.equal(typeDe(page(M, a.id)), 'Activité');
  const n = lignesJournal().length;
  const c = await outil('noter_journal').run({ type: 'Coach', titre: 'On range le garage samedi ?', resume: 'je pose la tâche' });
  assert.equal(c.ok, true, JSON.stringify(c));
  assert.ok(c.question || c.reunie || c.pas_posee, 'question posée par le guichet');
  assert.equal(lignesJournal().length, n, 'plus de ligne Coach au journal (règle A)');
  assert.equal((await base.lire('qg_questions')).length, 1);
});

test('RET7 : un ancien Objectif n’est ni modifié par noter_journal ni effacé, et mon_journal ne le montre plus', async () => {
  const id = '0bec0bec-0bec-4bec-8bec-0bec0bec0bec';
  M.pages.set(id.replace(/-/g, ''), { object: 'page', id, url: 'https://www.notion.so/x', parent: { type: 'data_source_id', data_source_id: JOURNAL },
    properties: { Titre: { title: [{ plain_text: 'Ancienne mission' }] }, Type: { select: { name: 'Objectif' } }, Statut: { select: { name: 'En cours' } }, Quand: { date: { start: new Date().toISOString() } } },
    created_time: new Date().toISOString(), last_edited_time: new Date().toISOString(), in_trash: false });
  const avant = structuredClone(page(M, id).properties);
  const r = await outil('noter_journal').run({ type: 'Activité', id, titre: 'Terminé' });
  assert.equal(r.ok, false);
  assert.match(r.erreur, /Objectif/);
  assert.deepEqual(page(M, id).properties, avant, 'ancien Objectif intact');
  assert.equal(M.appels.filter((a) => a.method === 'PATCH' || a.method === 'DELETE').length, 0, 'aucun PATCH ni DELETE');
  const j = await outil('mon_journal').run({});
  assert.equal(j.lignes.filter((l) => l.type === 'Objectif').length, 0, 'mon_journal ne met plus les objectifs en avant');
  assert.equal(page(M, id).in_trash, false, 'jamais effacé');
});

test('RET7 : correction par id d’un ancien Objectif refusée AVANT de fermer les questions (regle_coach)', async () => {
  const id = '0bec0bec-0bec-4bec-8bec-0bec0bec0bed';
  M.pages.set(id.replace(/-/g, ''), { object: 'page', id, url: 'https://www.notion.so/y', parent: { type: 'data_source_id', data_source_id: JOURNAL },
    properties: { Titre: { title: [{ plain_text: 'Ancienne mission' }] }, Type: { select: { name: 'Objectif' } }, Statut: { select: { name: 'En cours' } } },
    created_time: new Date().toISOString(), last_edited_time: new Date().toISOString(), in_trash: false });
  const posee = await outil('noter_journal').run({ type: 'Coach', titre: 'On trie la cave dimanche ?' });
  assert.ok(posee.question, JSON.stringify(posee));
  const r = await outil('noter_journal').run({ type: 'Activité', id, titre: 'Terminé', regle_coach: [posee.question], reponse: 'Oui' });
  assert.equal(r.ok, false);
  assert.equal(r.questions_coach_fermees, undefined, 'aucune question fermée');
  const q = (await base.lire('qg_questions')).find((x) => x.id === posee.question);
  assert.equal(q.statut, 'ouverte', 'la question reste ouverte');
});

test('RET7 : la liste des outils annoncés ne propose plus Objectif (enum, description, Statut / Étape / Tour)', () => {
  const nj = outil('noter_journal');
  const props = nj.inputSchema.properties;
  assert.deepEqual(props.type.enum, ['Décision', 'Activité', 'Coach']);
  for (const k of ['etape', 'tour', 'statut']) assert.equal(props[k], undefined, `champ ${k} retiré`);
  assert.doesNotMatch(nj.description, /Objectif|Étape|Tour 1/);
  assert.doesNotMatch(outil('mon_journal').description, /objectif/i);
  assert.doesNotMatch(outil('lire_en_premier').description, /objectif/i);
  const tout = JSON.stringify(TOOLS.filter((t) => ['noter_journal', 'mon_journal', 'lire_en_premier'].includes(t.name)).map((t) => [t.description, t.inputSchema]));
  assert.doesNotMatch(tout, /'Objectif'|"Objectif"/);
});

test('RET7 : regle_coach sans type (ni titre ni id) ferme toujours la question ; Décision en accents décomposés acceptée', async () => {
  const posee = await outil('noter_journal').run({ type: 'Coach', titre: 'On range le garage samedi ?' });
  assert.ok(posee.question, JSON.stringify(posee));
  const r = await outil('noter_journal').run({ regle_coach: [posee.question], reponse: 'Oui' });
  assert.notEqual(r.ok, false, JSON.stringify(r));
  const q = (await base.lire('qg_questions')).find((x) => x.id === posee.question);
  assert.notEqual(q.statut, 'ouverte', 'la question est fermée');
  const d = await outil('noter_journal').run({ type: 'Décision'.normalize('NFD'), titre: 'Décision inventée', resume: 'contexte' });
  assert.notEqual(d.ok, false, JSON.stringify(d));
  assert.ok(lignesJournal().some((p) => typeDe(p) === 'Décision'), 'type écrit en NFC');
  const sansRien = await outil('noter_journal').run({ titre: 'sans type' });
  assert.equal(sansRien.ok, false, 'sans type et avec un titre : refusé');
});
