// Lot alertes-1 (22/12/2026) : un robot programmé que GitHub ne lance plus ne peut pas prévenir lui-même (api/_departs_robots.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DEPARTS, DEPART_MAX_MS, lireDeparts, nomDepart, suivreDeparts } from '../api/_departs_robots.js';
import { surveillerRobots, lectureRobots, ROBOTS_RETIRES } from '../api/_orga_robots.js';
import { alerte, retabli } from '../api/_garde.js';
import { ouvertesTechniques } from '../api/_coeur/technique.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { avertissementSources } from '../api/_coeur/api.js';

const T0 = Date.parse('2026-12-22T20:00:00Z'), H = 3600e3;
const REGLAGES = JSON.parse(readFileSync('config/organisation.json', 'utf8'));
const WF = '.github/workflows/';
const programmes = readdirSync(WF).filter((f) => /^\s+- cron:/m.test(readFileSync(WF + f, 'utf8')));
/** faux GitHub : heures depuis le dernier départ programmé, par fichier (null = jamais vu). Les départs à la main n'y sont pas. */
function github(heures = {}, { panne = false, vieux = 80 } = {}) {
  const urls = [];
  const gh = async (/** @type {string} */ url) => {
    urls.push(url);
    if (panne) return { erreur: 502 };
    const il_y_a = (/** @type {number} */ h) => new Date(T0 - h * H).toISOString();
    if (url.startsWith('/actions/runs?')) {
      const l = Object.keys(DEPARTS).filter((f) => heures[f] !== null).map((f) => ({ path: WF + f, conclusion: 'failure', created_at: il_y_a(heures[f] ?? 5) }));
      return { workflow_runs: [...l, ...Array.from({ length: 100 - l.length }, (_, i) => ({ path: WF + 'memoire.yml', created_at: il_y_a(1 + (vieux * i) / 99) }))] };
    }
    if (url.includes('/jobs')) return { jobs: [{ steps: [{ name: 'Copier les tables', conclusion: 'success' }] }] };
    return { workflow_runs: [{ id: 1, status: 'completed', conclusion: 'success', created_at: il_y_a(1) }] };
  };
  return { gh, urls };
}
/** un passage de surveillance avec les VRAIES fonctions d'alerte sur une base en mémoire */
async function passage(base, gh, vus = []) {
  base.kv.set('tri:nuit', { quand: new Date(T0 - 2 * H).toISOString(), statut: 'OK' });
  const k = { base, terminerTache: async () => ({}) };
  const e = await surveillerRobots({ base, gh, maintenant: T0,
    alerter: async (o) => { vus.push(['alerte', o.robot, o.detail]); return alerte(o, { k, quand: '2026-12-22', noterJournal: async () => {} }); },
    retablir: async (o) => { vus.push(['rétabli', o.robot]); return retabli(o, { k }); } });
  return { e, vus, ouvertes: (await ouvertesTechniques(base)).map((l) => l.titre) };
}
const PIECES = nomDepart(DEPARTS['pieces.yml'].nom);

test('C5 : tout robot programmé est suivi ou en exception écrite ; aucun suivi sans horaire (il serait en alerte pour toujours)', () => {
  const exclus = Object.keys(REGLAGES.departs_exclus);
  for (const f of programmes) assert.ok(DEPARTS[f] || exclus.includes(f), `${f} est programmé : l'ajouter à config/organisation.json › departs (ou departs_exclus avec la raison)`);
  for (const f of [...Object.keys(DEPARTS), ...exclus]) assert.ok(programmes.includes(f), `${f} n'a pas d'horaire`);
  for (const f of exclus) { assert.ok(!DEPARTS[f], f); assert.ok(REGLAGES.departs_exclus[f].length > 10, f + ' : raison écrite'); }
  for (const s of Object.values(DEPARTS)) assert.ok(nomDepart(s.nom).length <= 60, `${s.nom} : nom coupé à 60 signes, l'alerte ne se fermerait plus`);
  assert.equal(new Set(Object.values(DEPARTS).map((s) => s.nom)).size, Object.keys(DEPARTS).length);
});

test('C5 : tous les robots suivis partent au moins une fois par jour (la tolérance de 30 h vaut pour eux)', () => {
  for (const f of Object.keys(DEPARTS)) {
    const crons = [...readFileSync(WF + f, 'utf8').matchAll(/^\s+- cron: '([^']+)'/gm)].map((m) => m[1]);
    assert.ok(crons.some((c) => / \* \* \*$/.test(c)), `${f} : ${crons.join(' | ')}`);
  }
});

test('C5 : arrêté depuis 31 h = une seule alerte, avec la date du dernier départ ; reparti = fermée ; un échec ne compte pas ici', async () => {
  const base = baseMemoire(), arrete = github({ 'pieces.yml': 31 });
  const a = await passage(base, arrete.gh);
  assert.deepEqual(a.vus, [['alerte', PIECES, 'dernier départ programmé le 21/12 à 14:00']]); // les autres sont partis il y a 5 h, en échec : rien
  assert.equal(arrete.urls.filter((u) => u.startsWith('/actions/runs?')).length, 1, 'un seul appel pour tous');
  assert.match(arrete.urls.find((u) => u.startsWith('/actions/runs?')) || '', /event=schedule/, 'un lancement à la main ne prouve pas que l’horaire marche');
  assert.match((await ouvertesTechniques(base))[0].detail, /dernier départ programmé le 21\/12/i);
  assert.ok(lectureRobots(a.e, T0).alertes.some((x) => x.robot === PIECES));
  assert.ok(a.e.rouges_du_jour.includes(PIECES));
  const b = await passage(base, arrete.gh);
  assert.deepEqual(b.vus, [], 'déjà ouverte');
  assert.equal(b.ouvertes.length, 1);
  const muet = await passage(base, github({}, { panne: true }).gh);
  assert.equal(muet.ouvertes.length, 1, 'GitHub muet : rien n’est fermé'); assert.deepEqual(muet.vus, []);
  base.kv.delete('robots:etat'); // état perdu : l'alerte se retrouve au journal technique
  const c = await passage(base, github().gh);
  assert.deepEqual(c.vus, [['rétabli', PIECES]]); assert.deepEqual(c.ouvertes, []);
});

test('C5 : 29 h = rien ; GitHub muet = dit une seule fois ; liste trop courte = inconnu, jamais une fausse alerte', async () => {
  assert.deepEqual((await passage(baseMemoire(), github({ 'pieces.yml': 29.9 }).gh)).vus, []);
  const m = await passage(baseMemoire(), github({}, { panne: true }).gh);
  const texte = lectureRobots(m.e, T0).manque?.texte || '';
  assert.equal(texte.split('départs des robots programmés').length, 2); assert.ok(!texte.includes('ne part plus'));
  const un = { 'pieces.yml': { nom: 'Pièces' } };
  const etat = async (o, suivis = un) => (await lireDeparts({ ...github({ 'pieces.yml': null }, o), suivis, maintenant: T0 }))[0].etat;
  assert.equal(await etat({ vieux: 40 }), 'rouge', 'absent d’une liste qui remonte à plus de 30 h');
  assert.equal(await etat({ vieux: 10 }), 'inconnu', 'absent d’une liste trop courte');
  assert.equal(await etat({ vieux: 80 }, { 'pieces.yml': { nom: 'Pièces', depuis: '2026-12-22' } }), 'ok', 'robot ajouté aujourd’hui');
  assert.equal(await etat({ vieux: 80 }, { 'pieces.yml': { nom: 'Pièces', depuis: '2026-12-19' } }), 'rouge', 'ajouté il y a 3 jours');
  for (const gh of [async () => ({}), async () => ({ workflow_runs: [] }), async () => null, async () => { throw new Error('réseau'); }]) assert.equal((await lireDeparts({ gh, suivis: un, maintenant: T0 }))[0].etat, 'inconnu');
  assert.equal(DEPART_MAX_MS, 30 * H);
});

test('C5 : un autre fichier au nom voisin ne compte pas ; « path » suivi de la branche est compris', async () => {
  const lire = async (path) => (await lireDeparts({ gh: async () => ({ total_count: 1, workflow_runs: [{ path, created_at: new Date(T0 - H).toISOString() }] }), suivis: { 'pieces.yml': { nom: 'Pièces' } }, maintenant: T0 }))[0].etat;
  assert.equal(await lire(WF + 'pieces.yml'), 'ok'); assert.equal(await lire(WF + 'pieces.yml@refs/heads/main'), 'ok');
  assert.equal(await lire(WF + 'autres-pieces.yml'), 'rouge');
});

test('C5 : robot retiré de la liste = alerte fermée ; alerte d’un autre genre laissée ; alerte ou lecture du journal ratée = retentée', async () => {
  const base = baseMemoire(), k = { base }, sans = { k, quand: '2026-12-22', noterJournal: async () => {} };
  await alerte({ robot: nomDepart('Ancien robot') }, sans); await alerte({ robot: 'Fiches des pièces' }, sans);
  assert.deepEqual((await passage(base, github().gh)).vus, [['rétabli', nomDepart('Ancien robot')]]);
  assert.equal((await ouvertesTechniques(base)).length, 1);
  const b2 = baseMemoire(), etats = b2.etats.bind(b2), arrete = github({ 'pieces.yml': 31 }).gh;
  b2.etats = async (p) => { if (String(p).startsWith('journal-technique')) throw new Error('base'); return etats(p); };
  const rate = await passage(b2, arrete);
  assert.deepEqual(rate.vus, [], 'journal illisible : rien'); assert.ok(rate.e.robots.some((r) => r.nom === PIECES && r.etat === 'rouge'), 'mais rouge à l’écran');
  b2.etats = etats;
  assert.equal((await passage(b2, arrete)).ouvertes.length, 1, 'retentée');
  assert.ok(!ROBOTS_RETIRES.some((n) => n.endsWith('ne part plus')));
});

test('C5 : tout arrêté d’un coup = 3 alertes par passage, tous rouges à l’écran dès le premier', async () => {
  // un robot ajouté depuis moins de 48 h (« depuis ») n'est pas encore en alerte
  const base = baseMemoire(), noms = Object.keys(DEPARTS).filter((f) => !(T0 - Date.parse(DEPARTS[f].depuis || '2026-01-01') < 48 * H)), tout = github(Object.fromEntries(noms.map((f) => [f, 40]))).gh;
  const a = await passage(base, tout);
  assert.equal(a.ouvertes.length, 3);
  assert.equal(a.e.robots.filter((r) => r.etat === 'rouge').length, noms.length);
  for (let i = 0; i < Math.ceil(noms.length / 3); i++) await passage(base, tout);
  assert.equal((await ouvertesTechniques(base)).length, noms.length);
});

test('C5 : réponse partielle de GitHub (moins de 100 départs sur beaucoup) = inconnu, pas une fausse alerte ; réglages vides = rien de fermé', async () => {
  const gh = async () => ({ total_count: 400, workflow_runs: [{ path: WF + 'memoire.yml', created_at: new Date(T0 - H).toISOString() }] });
  assert.equal((await lireDeparts({ gh, suivis: { 'pieces.yml': { nom: 'Pièces' } }, maintenant: T0 }))[0].etat, 'inconnu');
  const base = baseMemoire(), vus = [];
  await alerte({ robot: PIECES }, { k: { base }, quand: '2026-12-22', noterJournal: async () => {} });
  await suivreDeparts({ base, departs: [], alerter: async () => {}, retablir: async (o) => { vus.push(o); } });
  assert.deepEqual(vus, []);
});

test('C5 : le tri des mails qui ne part plus est alerté le premier et dit avec « J’attends » ; un autre robot non', async () => {
  assert.equal(Object.keys(DEPARTS)[0], 'tri-mails.yml');
  const dit = async (/** @type {string} */ f) => {
    const base = baseMemoire(), quand = new Date().toISOString();
    base.kv.set('tri:dernier', { quand, statut: 'OK', ok_le: quand });
    base.kv.set('robots:etat', { quand, robots: [{ id: 'depart:' + f, nom: nomDepart(DEPARTS[f].nom), etat: 'rouge', quand }] });
    return avertissementSources('attente', coeur({ qui: 'test', base }));
  };
  assert.match(String(await dit('tri-mails.yml')), /Tri des mails : ne part plus/);
  assert.equal(await dit('pieces.yml'), null);
});
