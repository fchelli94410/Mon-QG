// Lot 2 de la refonte (TESTS-LOT2.md § A) : vue « tout » (api/_coeur/toutVue.js) — TAC8, C29, Q2, Q3, Q7, Q8, DON1, P1.
// Base en mémoire, faux Notion des idées, aucune vraie donnée (titres neutres, dates calculées depuis le jour de Paris).
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours, jourSemaine } from '../api/_coeur/dates.js';
import { codeOrdre, maJournee } from '../api/_coeur/regles.js';
import { vueTout, dimancheDe } from '../api/_coeur/toutVue.js';

const AUJ = jourParis();
const t = (id, titre, date, plus = {}) => ({ id, titre, date, statut: 'ouverte', version: 1, cree_le: `${AUJ}T0${id.length % 9}:00:00Z`, ...plus });
const ouvertes = async (c) => ({ taches: await c.base.lire('qg_taches', { statut: 'ouverte' }), relances: await c.base.lire('qg_relances', { statut: 'ouverte' }) });
const vue = async (tables, auj = AUJ, o = {}) => { const c = coeur({ base: baseMemoire(tables), qui: 'ecran' }); return vueTout(c, await ouvertes(c), auj, { faitsSeuls: async () => [], ...o }); };
const ids = (v, cle) => v.sections.find((s) => s.cle === cle).lignes.map((l) => l.id);

test('T-U1 TAC8 : Aujourd’hui dans le même ordre que l’accueil ; l’échéance due reste dans le top 3', async () => {
  const tables = {
    qg_taches: [t('a', 'Tâche A', AUJ), t('b', 'Tâche B', AUJ), t('cc', 'Tâche C', AUJ, { ordre: codeOrdre(AUJ, 0) }), t('ddd', 'Tâche D', AUJ)],
    qg_relances: [{ id: 'e', statut: 'ouverte', genre: 'echeance', objet: 'Échéance E', prochaine: AUJ, version: 1 }]
  };
  const v = await vue(tables);
  const accueil = maJournee({ taches: tables.qg_taches, relances: tables.qg_relances }, AUJ).lignes.map((l) => l.id);
  assert.deepEqual(ids(v, 'jour'), accueil);
  assert.ok(ids(v, 'jour').indexOf('e') < 3, 'échéance due dans les 3 premières');
  assert.equal(ids(v, 'jour')[0] === 'cc' || ids(v, 'jour')[1] === 'cc', true, 'la place à la main du jour compte');
});

test('T-U2 TAC8 : l’ordre à la main d’hier est ignoré', async () => {
  const hier = ajouterJours(AUJ, -1);
  const v = await vue({ qg_taches: [t('a', 'Tâche A', AUJ), t('bb', 'Tâche B', AUJ, { ordre: codeOrdre(hier, 0) })] });
  assert.deepEqual(ids(v, 'jour'), ['a', 'bb']);
});

test('T-U3 C29/Q7 : Demain et Cette semaine rangés par date puis titre, aucune ligne en double', async () => {
  const lundi = ajouterJours(AUJ, (7 - jourSemaine(AUJ)) % 7 || 7); // un lundi à venir : la semaine part de lui
  const v = await vue({ qg_taches: [t('z', 'Zèbre', ajouterJours(lundi, 1)), t('y', 'Abeille', ajouterJours(lundi, 1)), t('x', 'Milieu', ajouterJours(lundi, 3)), t('w', 'Avant', ajouterJours(lundi, 2))] }, lundi);
  assert.deepEqual(ids(v, 'demain'), ['y', 'z']);
  assert.deepEqual(ids(v, 'semaine'), ['w', 'x']);
  const tous = v.sections.flatMap((s) => s.lignes.map((l) => l.id));
  assert.equal(new Set(tous).size, tous.length);
});

test('T-U4 Q8 : samedi → la semaine = dimanche seulement ; dimanche → semaine vide', async () => {
  const samedi = ajouterJours(AUJ, (5 - jourSemaine(AUJ) + 7) % 7), dimanche = ajouterJours(samedi, 1);
  assert.equal(dimancheDe(samedi), dimanche);
  const tables = { qg_taches: [t('d', 'Tâche D', dimanche), t('l', 'Tâche L', ajouterJours(dimanche, 1)), t('m', 'Tâche M', ajouterJours(dimanche, 2))] };
  const vs = await vue(tables, samedi);
  assert.deepEqual(ids(vs, 'demain'), ['d']);
  assert.deepEqual(ids(vs, 'semaine'), [], 'samedi : demain (dimanche) exclu de la semaine, lundi hors semaine');
  const vd = await vue(tables, dimanche);
  assert.deepEqual(ids(vd, 'demain'), ['l']);
  assert.deepEqual(ids(vd, 'semaine'), []);
  const vv = await vue({ qg_taches: [t('d', 'Tâche D', dimanche)] }, ajouterJours(samedi, -1));
  assert.deepEqual(ids(vv, 'semaine'), ['d'], 'vendredi : dimanche est dans la semaine');
});

test('T-U5 DON1 : base vide mais lisible = zéros sûrs', async () => {
  const v = await vue({});
  assert.equal(v.total, 0);
  assert.ok(v.sections.every((s) => Array.isArray(s.lignes) && s.lignes.length === 0));
  assert.equal(v.ailleurs.un_jour, 0);
  assert.equal(v.ailleurs.fait_seul, 0);
});

test('T-U6 DON1 : D3 illisible → erreur avec manque D3, jamais total 0', async () => {
  const { lireVue } = await import('../api/_coeur/api.js');
  const base = baseMemoire();
  base.lire = async () => { throw new Error('base en panne'); };
  await assert.rejects(() => lireVue('tout', {}, coeur({ base, qui: 'ecran' })), (e) => Array.isArray(e.manque) && e.manque[0].source === 'D3');
});

test('T-U7 DON1 : Fait seul illisible → null + manque, le reste est rempli', async () => {
  const v = await vue({ qg_taches: [t('a', 'Tâche A', AUJ)] }, AUJ, { faitsSeuls: async () => { throw new Error('x'); } });
  assert.equal(v.ailleurs.fait_seul, null);
  assert.ok(v.manque.some((m) => /Fait seul/.test(m.texte)));
  assert.equal(v.total, 1);
});

test('T-U8 Q2 : idées trop lentes (3 s) → null, vue en moins de 2 s', async () => {
  const t0 = Date.now();
  const v = await vue({}, AUJ, { idees: () => new Promise((ok) => setTimeout(() => ok([1, 2, 3]), 3000).unref()) });
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(v.ailleurs.idees, null);
});

test('T-U9 Q2 : idées rapides → leur nombre (seulement le nombre)', async () => {
  const v = await vue({}, AUJ, { idees: () => new Promise((ok) => setTimeout(() => ok([{ titre: 'i1' }, { titre: 'i2' }, { titre: 'i3' }, { titre: 'i4' }]), 100)) });
  assert.equal(v.ailleurs.idees, 4);
  assert.doesNotMatch(JSON.stringify(v), /"i1"/, 'T-U12 : aucune idée renvoyée');
});

test('T-U10 Q3 : total = retard + aujourd’hui = reste de l’accueil', async () => {
  const { lireVue, lecteurs } = await import('../api/_coeur/api.js');
  const avant = lecteurs.idees; lecteurs.idees = async () => [];
  try {
    const hier = ajouterJours(AUJ, -1), demain = ajouterJours(AUJ, 1);
    const qg_taches = [t('r1', 'Retard 1', hier), t('r2', 'Retard 2', hier), t('j1', 'Jour 1', AUJ), t('j2', 'Jour 2', AUJ), t('j3', 'Jour 3', AUJ),
      ...[1, 2, 3, 4].map((i) => t('dm' + i, 'Demain ' + i, demain))];
    const v = await lireVue('tout', {}, coeur({ base: baseMemoire({ qg_taches }), qui: 'ecran' }));
    const j = await lireVue('jour', {}, coeur({ base: baseMemoire({ qg_taches }), qui: 'ecran' }));
    assert.equal(v.total, 5);
    assert.equal(v.total, j.reste);
    assert.equal(ids(v, 'retard').length, 2);
    assert.equal(ids(v, 'demain').length, 4);
  } finally { lecteurs.idees = avant; }
});

test('T-U11 P1 : 01 h à Bangkok = encore la veille à Paris ; la tâche du lendemain est dans Demain', async () => {
  const instant = new Date(`${AUJ}T18:30:00Z`); // 19 h 30 ou 20 h 30 à Paris, 1 h 30 du matin le lendemain à Bangkok
  const auj = jourParis(instant);
  assert.equal(auj, AUJ);
  assert.notEqual(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(instant), auj);
  const v = await vue({ qg_taches: [t('x', 'Tâche X', ajouterJours(auj, 1))] }, auj);
  assert.equal(v.aujourdhui, auj);
  assert.deepEqual(ids(v, 'demain'), ['x']);
});

test('T-U13 perf : 500 tâches en moins de 300 ms', async () => {
  const qg_taches = Array.from({ length: 500 }, (_, i) => t('p' + i, `Tâche ${i}`, ajouterJours(AUJ, (i % 9) - 3)));
  const c = coeur({ base: baseMemoire({ qg_taches }), qui: 'ecran' });
  const d = await ouvertes(c);
  const t0 = Date.now();
  await vueTout(c, d, AUJ, { faitsSeuls: async () => [] });
  assert.ok(Date.now() - t0 < 300, `${Date.now() - t0} ms`);
});
