// C118 (14/12/2026) : la vue « jour » (accueil) lit tout ce qui est indépendant EN MÊME TEMPS (api/_coeur/vueJour.js).
// Faux cœur dont chaque lecture prend 500 ms, jeu inventé (tests/aide-vue-jour.js) : la vue répond en moins de 2 s quand le
// guichet a trié il y a moins de 5 minutes (avant : environ 5,6 s, la somme des étapes) et rend EXACTEMENT le même objet
// qu'avant (instantané tests/donnees/vue-jour-avant.json, pris avec l'ancien code le 14/12, même jeu, même jour figé).
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAINTENANT, jeuInvente, guichetSansReseau, coeurLent, brancherAgenda } from './aide-vue-jour.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { brancherGuichet } from '../api/_coeur/guichet.js';

const AVANT = JSON.parse(fs.readFileSync(new URL('./donnees/vue-jour-avant.json', import.meta.url), 'utf8'));
// relecture C118 (F3) : même jeu + agenda Outlook simulé ; instantané pris avec l'ancien code (7f6c740a)
const AVANT_AGENDA = JSON.parse(fs.readFileSync(new URL('./donnees/vue-jour-agenda-avant.json', import.meta.url), 'utf8'));

test('C118 : vue « jour » en parallèle : même objet qu’avant, moins de 2 s quand le tri est récent (lectures de 500 ms)', async () => {
  mock.timers.enable({ apis: ['Date'], now: MAINTENANT });
  const sync = process.env.COEUR_SANS_SYNCHRO; process.env.COEUR_SANS_SYNCHRO = '1';
  try {
    const api = await import('../api/_coeur/api.js');
    guichetSansReseau();
    api.remettreTriAZero();
    const base = jeuInvente();
    const c = coeurLent(base, 500);
    const t1 = performance.now(); const premier = await api.lireVue('jour', {}, c); const ms1 = performance.now() - t1;
    const t2 = performance.now(); const second = await api.lireVue('jour', {}, c); const ms2 = performance.now() - t2;
    assert.deepEqual(premier, AVANT.premier, '1re ouverture (tri du guichet fait) : même objet qu’avant');
    assert.deepEqual(second, AVANT.second, '2e ouverture (tri récent) : même objet qu’avant');
    assert.deepEqual(base.tables, AVANT.tables, 'mêmes écritures dans les tables (questions planifiées, historique)');
    assert.deepEqual([...base.kv].filter(([k]) => !k.startsWith('guichet:')), AVANT.kv, 'mêmes états du cœur');
    assert.ok(ms2 < 2000, `tri récent : ${Math.round(ms2)} ms (moins de 2 s ; avant : environ 5 600 ms)`);
    assert.ok(ms1 < 3500, `tri du guichet à faire : ${Math.round(ms1)} ms (avant : environ 6 700 ms)`);
    assert.ok(base.kv.get('guichet:dernier_tri'), 'date du dernier tri gardée dans qg_etat');
  } finally { mock.timers.reset(); if (sync === undefined) delete process.env.COEUR_SANS_SYNCHRO; else process.env.COEUR_SANS_SYNCHRO = sync; brancherGuichet(null); }
});

test('C118 : démarrage à froid : le tri complet du guichet n’est pas refait si qg_etat dit qu’il a tourné il y a moins de 5 min', async () => {
  // module neuf = instance neuve (sa mémoire du dernier tri revient à 0, comme sur Vercel)
  const froid = async () => import(`../api/_coeur/api.js?froid=${Math.random()}`);
  const essai = async (ilYa) => {
    const base = baseMemoire();
    if (ilYa != null) await base.etatEcrire('guichet:dernier_tri', new Date(Date.now() - ilYa).toISOString());
    let tris = 0;
    const c = { base, guichet: () => ({ trier: async () => { tris++; return { ouvertes: [] }; }, planifier: async (f) => f, rang: () => 0 }) };
    await (await froid()).fileQuestions(c, null, { plan: true });
    return { tris, date: base.kv.get('guichet:dernier_tri') };
  };
  assert.equal((await essai(60000)).tris, 0, 'tri d’il y a 1 min (autre instance) : pas refait');
  const vieux = await essai(6 * 60000);
  assert.equal(vieux.tris, 1, 'tri d’il y a 6 min : refait');
  assert.ok(Date.now() - Date.parse(vieux.date) < 5000, 'et sa date est notée');
  assert.equal((await essai(null)).tris, 1, 'aucune date connue : tri fait (QUE5 et règles du guichet inchangées)');
});

test('C118 (relecture F3) : avec un agenda simulé (rendez-vous lié, doublon, du jour, de demain, de la semaine) : même objet qu’avant', async () => {
  mock.timers.enable({ apis: ['Date'], now: MAINTENANT });
  const sync = process.env.COEUR_SANS_SYNCHRO; process.env.COEUR_SANS_SYNCHRO = '1';
  const base = jeuInvente();
  const fin = await brancherAgenda(base, 500);
  try {
    const api = await import('../api/_coeur/api.js');
    guichetSansReseau();
    api.remettreTriAZero();
    const c = coeurLent(base, 500);
    const premier = await api.lireVue('jour', {}, c);
    const t2 = performance.now(); const second = await api.lireVue('jour', {}, c); const ms2 = performance.now() - t2;
    assert.equal(premier.agenda, 'ok');
    assert.deepEqual(premier.rendez_vous.map((e) => e.titre), ['Dentiste'], 'lié (rdv-tache) et doublon montrés une fois, comme tâche');
    assert.deepEqual(premier, AVANT_AGENDA.premier);
    assert.deepEqual(second, AVANT_AGENDA.second);
    assert.deepEqual(base.tables, AVANT_AGENDA.tables);
    assert.deepEqual([...base.kv].filter(([k]) => !k.startsWith('guichet:')), AVANT_AGENDA.kv);
    assert.ok(ms2 < 2000, `agenda lent aussi (500 ms) : ${Math.round(ms2)} ms (avant : environ 5 600 ms)`);
  } finally { fin(); mock.timers.reset(); if (sync === undefined) delete process.env.COEUR_SANS_SYNCHRO; else process.env.COEUR_SANS_SYNCHRO = sync; brancherGuichet(null); }
});

test('C118 (relecture M1, M2) : 3 lectures en même temps = 1 seul tri ; un tri qui plante n’écrit pas de date', async () => {
  const froid = async () => import(`../api/_coeur/api.js?simultane=${Math.random()}`);
  const lent = (ms) => new Promise((r) => setTimeout(r, ms));
  const base = baseMemoire();
  let tris = 0;
  const c = { base, guichet: () => ({ trier: async () => { tris++; await lent(50); return { ouvertes: [] }; }, planifier: async (f) => f, rang: () => 0 }) };
  const A = await froid();
  await Promise.all([A.fileQuestions(c, null, { plan: true }), A.fileQuestions(c, null, { plan: true }), A.fileQuestions(c, null, { plan: true })]);
  assert.equal(tris, 1, '3 vues simultanées : un seul tri du guichet');
  await lent(10);
  assert.ok(base.kv.get('guichet:dernier_tri'), 'date écrite après le tri réussi');
  const base2 = baseMemoire();
  const c2 = { base: base2, guichet: () => ({ trier: async () => { throw new Error('guichet en panne'); }, planifier: async (f) => f, rang: () => 0 }) };
  const B = await froid();
  assert.deepEqual(await B.fileQuestions(c2, null, { plan: true }), [], 'la file est lue quand même');
  await lent(10);
  assert.equal(base2.kv.get('guichet:dernier_tri'), undefined, 'tri en panne : aucune date gardée');
  const base3 = baseMemoire();
  await base3.etatEcrire('guichet:dernier_tri', new Date(Date.now() + 3600000).toISOString());
  let tris3 = 0;
  const c3 = { base: base3, guichet: () => ({ trier: async () => { tris3++; return { ouvertes: [] }; }, planifier: async (f) => f, rang: () => 0 }) };
  await (await froid()).fileQuestions(c3, null, { plan: true });
  assert.equal(tris3, 1, 'date gardée dans le futur (plus de 60 s) : ignorée, tri fait (F2)');
});
