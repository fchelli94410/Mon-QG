// MES1 (plan de tests) : la raison facultative après Effacer, Abandonner, Reçu ou Fait (élément créé par Mon QG) ; lignes
// qg_historique au format lu par api/_mesures.js (raisonDe, compteursDuJour : T1, T2, T8) ; un appui au plus ; 10 s ;
// sans appui = « non classé ». Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { agir } from '../api/_coeur/api.js';
import { jourParis } from '../api/_coeur/dates.js';
import { raisonDe, compteursDuJour } from '../api/_mesures.js';
import { RAISONS, NON_CLASSE, apresGeste, noterRaison } from '../api/_coeur/raisons.js';
import { DUREE_RAISONS, raisonsHTML } from '../public/jour-plus.js';

const neuf = (tables = {}) => { const base = baseMemoire(tables); return { base, c: coeur({ base, qui: 'ecran' }) }; };
const lignes = (base) => base.tables.qg_historique.filter((h) => h.action === 'raison');

test('MES1 : Effacer écrit « non classé » tout de suite et propose la liste ; un appui ajoute la raison, un 2e ne compte pas', async () => {
  const { base, c } = neuf();
  const t = (await c.creerTache({ titre: 'Tâche inventée en double', forcer: true })).tache;
  const r = await agir({ action: 'effacer', id: t.id }, c);
  assert.deepEqual(r.raisons, RAISONS.qg_taches);
  assert.deepEqual(lignes(base).map((h) => [h.table_nom, h.element_id, h.apres.raison, h.apres.geste]), [['qg_taches', t.id, NON_CLASSE, 'effacer']]);
  assert.equal(raisonDe(lignes(base)[0]), 'non_classe');
  assert.equal((await agir({ action: 'raison', id: t.id, genre: 'tache', raison: 'en double' }, c)).message, 'Merci, c’est noté');
  assert.equal((await agir({ action: 'raison', id: t.id, genre: 'tache', raison: 'tâche fausse' }, c)).message, 'Déjà noté');
  assert.deepEqual(lignes(base).map((h) => raisonDe(h)), ['non_classe', 'en_double'], 'un seul appui compte');
  assert.equal((await agir({ action: 'raison', id: t.id, genre: 'tache', raison: 'autre chose' }, c)).ok, false, 'raison hors liste refusée');
});

test('MES1 : Reçu et Abandonner sur une attente ; « déjà répondu » compté par T1, « en double » par T2', async () => {
  const { base, c } = neuf();
  const a = (await c.creerRelance({ objet: 'Devis inventé', contact: 'Société Exemple', prochaine: '2099-01-01', forcer: true })).relance;
  const b = (await c.creerRelance({ objet: 'Autre attente', contact: 'Atelier Exemple', prochaine: '2099-01-01', forcer: true })).relance;
  assert.deepEqual((await agir({ action: 'relance_reponse', id: a.id }, c)).raisons, RAISONS.qg_relances);
  assert.deepEqual((await agir({ action: 'relance_abandon', id: b.id }, c)).raisons, RAISONS.qg_relances);
  await agir({ action: 'raison', id: a.id, genre: 'attente', raison: 'déjà répondu' }, c);
  const t = (await c.creerTache({ titre: 'Doublon inventé', forcer: true })).tache;
  await agir({ action: 'effacer', id: t.id }, c);
  await agir({ action: 'raison', id: t.id, genre: 'tache', raison: 'en double' }, c);
  const jour = jourParis();
  const m = compteursDuJour({ historique: base.tables.qg_historique }, jour, { maintenant: Date.now() });
  assert.equal(m.T1.valeur, 1, 'T1 : une relance fermée « déjà répondu »');
  assert.equal(m.T2.detail.effacees_en_double, 1, 'T2 : une tâche effacée « en double »');
});

test('MES1 : « Fait » ne demande rien sur une tâche de l’utilisateur, propose la liste sur une tâche créée par Mon QG', async () => {
  const { base, c } = neuf();
  const moi = (await c.creerTache({ titre: 'Tâche dite par moi', source: 'ecran', forcer: true })).tache;
  const revue = (await c.creerTache({ titre: 'Choisir la prochaine action : dossier inventé', source: 'revue', forcer: true })).tache;
  assert.equal((await agir({ action: 'faite', id: moi.id }, c)).raisons, undefined);
  assert.deepEqual((await agir({ action: 'faite', id: revue.id }, c)).raisons, RAISONS.qg_taches);
  assert.deepEqual(lignes(base).map((h) => h.element_id), [revue.id]);
  assert.equal(await apresGeste(base, { table: 'qg_autre', id: 'x', geste: 'effacer' }), null);
  assert.equal((await noterRaison(base, { table: 'qg_taches', id: '', raison: 'en double' })).ok, false);
});

test('MES1 écran : la ligne de raisons part seule après 10 s, un bouton par raison, pas de bouton « Autre »', () => {
  assert.equal(DUREE_RAISONS, 10000);
  const h = raisonsHTML(RAISONS.qg_relances);
  assert.equal((h.match(/data-raison="/g) || []).length, 4);
  assert.match(h, /data-raison="déjà répondu">Déjà répondu</);
  assert.match(h, /si tu veux/, 'facultatif');
});
