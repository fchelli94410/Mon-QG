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

// ---------- relecture de 78d564a7 (08/12) ----------
import { montrerRaisons, cacherRaisons, DUREE_ANNULER } from '../public/jour-plus.js';
import fs from 'node:fs';

test('MES1 : après « Fait », jamais de raison pour une tâche reprise de Notion ou gardée des anciens robots', async () => {
  const { base, c } = neuf();
  for (const source of ['transfert-notion', 'garde']) {
    const t = (await c.creerTache({ titre: `Tâche inventée ${source}`, source, forcer: true })).tache;
    assert.equal((await agir({ action: 'faite', id: t.id }, c)).raisons, undefined, source);
  }
  assert.equal(lignes(base).length, 0);
});

// faux morceau de page : le toast « Fait · Annuler » (#toast.vu #t-annuler) et la bande #raisons
function faussePage() {
  const els = {};
  const toast = { vu: false };
  const doc = {
    getElementById: (id) => els[id] || null,
    querySelector: (s) => (s === '#toast.vu #t-annuler' && toast.vu ? {} : null),
    createElement: () => ({ setAttribute() {}, hidden: true }),
    body: { appendChild: (e) => { els[e.id] = e; } }
  };
  return { doc, els, toast };
}

test('MES1 : la bande des raisons ne recouvre jamais « Fait · Annuler » (elle attend que le toast parte) ; rien si Annuler', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = faussePage();
  globalThis.document = p.doc;
  try {
    const visibles = () => !!(p.els.raisons && !p.els.raisons.hidden);
    // « Fait » : le toast avec Annuler est visible 4 s (DUREE_ANNULER)
    p.toast.vu = true;
    montrerRaisons(RAISONS.qg_taches, () => {}, { apres: DUREE_ANNULER });
    for (let ms = 0; ms < DUREE_ANNULER; ms += 250) { t.mock.timers.tick(250); assert.ok(!(visibles() && p.toast.vu), `superposés à ${ms} ms`); }
    // le toast traîne un peu : la bande attend encore
    t.mock.timers.tick(600);
    assert.equal(visibles(), false);
    p.toast.vu = false;
    t.mock.timers.tick(600);
    assert.equal(visibles(), true, 'la bande s’ouvre une fois Annuler parti');
    t.mock.timers.tick(10000);
    assert.equal(visibles(), false, 'partie seule après 10 s');
    // Annuler touché : la bande ne vient jamais
    let annule = false;
    p.toast.vu = true;
    montrerRaisons(RAISONS.qg_taches, () => {}, { apres: DUREE_ANNULER, annule: () => annule });
    annule = true; p.toast.vu = false;
    t.mock.timers.tick(DUREE_ANNULER + 2000);
    assert.equal(visibles(), false);
  } finally { delete globalThis.document; t.mock.timers.reset(); }
  // jour.js : le toast « Fait » dure DUREE_ANNULER et la bande est demandée avec ce délai
  const js = fs.readFileSync(new URL('../public/jour.js', import.meta.url), 'utf8');
  // lot 2 : la durée du toast se règle par appel (« Rangé : … Changer » 8 s) ; par défaut, celle d'Annuler
  assert.match(js, /annuler \? (DUREE_ANNULER|duree) :/);
  assert.match(js, /function toast\(message, annuler(, \{ duree = DUREE_ANNULER[^)]*)?\)/);
  assert.match(js, /raisonsApres\(r, id, 'tache', \{ apres: DUREE_ANNULER, annule: \(\) => annule \}\)/);
});

test('MES1 : A coché, sa bande ouverte, puis B coché : la bande de A se cache, l’Annuler de B reste visible et cliquable', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = faussePage();
  globalThis.document = p.doc;
  try {
    const bandeVisible = () => !!(p.els.raisons && !p.els.raisons.hidden);
    // A : Fait, toast 4 s, puis la bande s'ouvre
    p.toast.vu = true;
    montrerRaisons(RAISONS.qg_taches, () => {}, { apres: DUREE_ANNULER });
    t.mock.timers.tick(DUREE_ANNULER); p.toast.vu = false; t.mock.timers.tick(600);
    assert.equal(bandeVisible(), true, 'bande de A ouverte');
    // B : Fait → toast « Fait · Annuler » (jour.js toast() appelle cacherRaisons) puis sa bande demandée
    cacherRaisons(); p.toast.vu = true;
    montrerRaisons(RAISONS.qg_taches, () => {}, { apres: DUREE_ANNULER });
    assert.equal(bandeVisible(), false, 'la bande de A ne couvre pas l’Annuler de B');
    for (let ms = 0; ms < DUREE_ANNULER; ms += 250) { t.mock.timers.tick(250); assert.ok(!(bandeVisible() && p.toast.vu), `Annuler de B caché à ${ms} ms`); }
    // l'ancienne minuterie de 10 s de A ne rouvre rien et ne gêne pas
    t.mock.timers.tick(10000);
    assert.equal(bandeVisible(), false, 'tant que le toast de B est là');
    p.toast.vu = false; t.mock.timers.tick(600);
    assert.equal(bandeVisible(), true, 'la bande de B vient après');
  } finally { delete globalThis.document; t.mock.timers.reset(); }
  const js = fs.readFileSync(new URL('../public/jour.js', import.meta.url), 'utf8');
  assert.match(js, /function toast\(message, annuler(, \{ duree = DUREE_ANNULER[^)]*)?\) \{\r?\n  if \(annuler\) cacherRaisons\(\);/, 'tout toast avec Annuler cache la bande');
});
