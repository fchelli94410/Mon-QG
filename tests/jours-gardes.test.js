// C152 (15/12/2026 : « entre 9 et 11 secondes pour l'ouvrir ») : la dernière lecture des 8 jours s'affiche tout de suite (iPhone et
// ordinateur), remise au jour ; la vue « huit » du serveur lit tout en même temps. Données inventées.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { remettreAuJour, avecGestesJours, garder, gardee, oublierJours, luJours, lireJours, CLE_JOURS } from '../public/jours-gardes.js';
import { rdvAnnee } from '../api/_coeur/huitJours.js';
import { MAINTENANT, jeuInvente, guichetSansReseau, coeurLent, brancherAgenda } from './aide-vue-jour.js';
import { brancherGuichet } from '../api/_coeur/guichet.js';

const carte = (id, x = {}) => ({ id, genre: 'tache', titre: id, detail: '', retard: 0, faite: false, date: null, ...x });
const jour = (date, cartes) => ({ date, nom: date, long: date, quand: null, cartes, n: cartes.length, faites: 0, cochables: cartes.length });
const vue = () => ({ aujourdhui: '2026-12-14', date: 'x', jours: [
  jour('2026-12-14', [carte('a', { date: '2026-12-14' }), carte('vieille', { date: '2026-12-10', retard: 4, detail: '4 j de retard' }), carte('finie', { faite: true }), carte('sansdate'), carte('rdv1', { genre: 'rdv' })]),
  jour('2026-12-15', [carte('b', { date: '2026-12-15' })]), jour('2026-12-16', [])] });
const boite = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('C152 : vue d’hier remise au jour : pas fait = en retard aujourd’hui, fait et rendez-vous passés sortis', () => {
  const d = remettreAuJour(vue(), '2026-12-15');
  assert.deepEqual(d.jours.map((j) => j.date), ['2026-12-15', '2026-12-16']);
  assert.deepEqual(d.jours[0].cartes.map((c) => [c.id, c.retard]), [['a', 1], ['vieille', 5], ['sansdate', 0], ['b', 0]]);
  assert.equal(d.jours[0].quand, 'aujourd’hui'); assert.equal(d.jours[1].quand, 'demain'); assert.equal(d.jours[0].cochables, 4);
  assert.equal(d.aujourdhui, '2026-12-15'); assert.equal(d.date, 'Mardi 15 décembre');
});
test('C152 : même jour = telle quelle ; vue du futur, incohérente ou vide = rien', () => {
  const v = vue(); assert.equal(remettreAuJour(v, '2026-12-14'), v);
  assert.equal(remettreAuJour(v, '2026-12-13'), null);
  assert.equal(remettreAuJour({ ...v, aujourdhui: '2000-01-01' }, '2026-12-15'), null);
  assert.equal(remettreAuJour(v, '2026-12-30'), null); assert.equal(remettreAuJour(null, '2026-12-15'), null); assert.equal(remettreAuJour({ aujourdhui: '2026-12-14', jours: [] }, '2026-12-14'), null);
});
test('C152 : un geste fait depuis la lecture est appliqué (cochée = faite, archivée = sortie) ; un geste d’avant, non', () => {
  const d = avecGestesJours(vue(), [{ id: 'a', fait: true, quand: 20 }, { id: 'b', fait: false, quand: 20 }, { id: 'vieille', fait: true, quand: 5 }], 10);
  assert.equal(d.jours[0].cartes.find((c) => c.id === 'a').faite, true); assert.equal(d.jours[0].faites, 2);
  assert.equal(d.jours[1].n, 0); assert.equal(d.jours[0].cartes.find((c) => c.id === 'vieille').faite, false);
});
test('C152 : gardée sur l’appareil 3 jours au plus, au jour de Paris ; partie à la fermeture de la session', () => {
  const b = boite(), lu = new Date('2026-12-14T09:00:00Z');
  garder(vue(), lu, b);
  assert.equal(gardee(b, new Date('2026-12-14T20:00:00Z')).d.aujourdhui, '2026-12-14');
  assert.equal(gardee(b, new Date('2026-12-14T23:30:00Z')).d.aujourdhui, '2026-12-15', 'minuit passé à Paris');
  assert.equal(gardee(b, new Date('2026-12-18T09:00:00Z')), null);
  b.setItem('qg_gestes_jour', JSON.stringify([{ id: 'a', fait: true, quand: lu.getTime() + 1000 }]));
  assert.equal(gardee(b, new Date('2026-12-14T10:00:00Z')).d.jours[0].cartes[0].faite, true);
  oublierJours(b); assert.equal(b.getItem(CLE_JOURS), null); assert.equal(gardee(b, lu), null);
  b.setItem(CLE_JOURS, '{abîmé'); assert.equal(gardee(b, lu), null);
});
test('C152 (relecture G1) : un geste fait pendant la lecture = on l’attend, puis on relit ; 3 lectures au plus, puis les gestes sont appliqués', async () => {
  const b = boite(), vrai = globalThis.localStorage; Object.defineProperty(globalThis, 'localStorage', { value: b, configurable: true });
  try {
    let enVol = 1, dernier = 0, n = 0;
    const o = { gestes: () => ({ enVol, dernier }), api: async () => { n++; return { ...vue(), lecture: n }; } };
    setTimeout(() => { enVol = 0; dernier = Date.now() - 5; }, 30);
    const d = await lireJours(o, { valable: () => true, occupe: () => false, pause: 5 });
    assert.equal(d.lecture, 2, 'la lecture d’avant le geste n’est jamais dessinée');
    n = 0; dernier = Infinity; b.setItem('qg_gestes_jour', JSON.stringify([{ id: 'a', fait: true, quand: Date.now() + 9e6 }]));
    const e = await lireJours(o, { valable: () => true, occupe: () => false, pause: 5 });
    assert.equal(n, 3); assert.equal(e.jours[0].cartes[0].faite, true);
    assert.ok(luJours(b) <= Date.now()); assert.equal(luJours(boite()), Infinity);
    enVol = 1; n = 0; const f = await lireJours(o, { valable: () => true, occupe: () => false, pause: 5, attente: 30 });
    assert.equal(n, 1); assert.equal(f.jours[0].cartes[0].faite, true, 'envoi sans réponse : l’écran se met à jour quand même, geste compris'); enVol = 0;
    assert.equal(await lireJours(o, { valable: () => false, occupe: () => false }), null);
  } finally { Object.defineProperty(globalThis, 'localStorage', { value: vrai, configurable: true }); }
});
test('C152 (relecture M1) : le Résumé suit les cartes gardées ; un autre jour, les autres périodes sont inconnues', () => {
  const v = { ...vue(), resume: { genres: [{ cle: 'tache', nom: 'Tâches', valeurs: [4, 5, 6, 7] }, { cle: 'mail', nom: 'Mails', valeurs: [null, null, null, null] }], faites_jour: 1, prevues_jour: 4, retard_jour: 1 } };
  const h = remettreAuJour(v, '2026-12-15').resume;
  assert.deepEqual(h.genres.map((g) => g.valeurs), [[4, null, null, null], [null, null, null, null]]);
  assert.deepEqual([h.prevues_jour, h.faites_jour, h.retard_jour], [4, 0, 2]);
  const g = avecGestesJours(v, [{ id: 'vieille', fait: true, quand: 20 }], 10).resume;
  assert.deepEqual([g.prevues_jour, g.faites_jour, g.retard_jour, g.genres[0].valeurs[3]], [4, 2, 0, 7]);
});
test('C152 : agenda de l’année lu en 3 morceaux en même temps, sans trou ni doublon ; un morceau illisible = agenda illisible', async () => {
  const morceaux = [];
  const r = await rdvAnnee(async (a, b) => { morceaux.push([a, b]); return { agenda: 'ok', evenements: [{ id: 'long' }, { id: a }] }; }, '2026-01-01', '2027-01-03');
  assert.deepEqual(morceaux, [['2026-01-01', '2026-04-30'], ['2026-05-01', '2026-08-31'], ['2026-09-01', '2027-01-03']]);
  assert.deepEqual(r.evenements.map((e) => e.id), ['long', '2026-01-01', '2026-05-01', '2026-09-01']);
  assert.equal((await rdvAnnee(async (a) => (a === '2026-05-01' ? { agenda: 'erreur', evenements: [] } : { agenda: 'ok', evenements: [] }), '2026-01-01', '2026-12-31')).agenda, 'erreur');
});
test('C152 : vue « huit », lectures de 500 ms chacune : moins de 1,8 s, sans la file des questions', async () => {
  mock.timers.enable({ apis: ['Date'], now: MAINTENANT });
  const base = jeuInvente(), fin = await brancherAgenda(base, 500), api = await import('../api/_coeur/api.js'), avant = api.lecteurs.idees;
  api.lecteurs.idees = async () => [];
  try {
    guichetSansReseau(); api.remettreTriAZero();
    const t = performance.now(), v = await api.lireVue('huit', {}, coeurLent(base, 500)), ms = performance.now() - t;
    assert.equal(v.agenda, 'ok'); assert.equal(v.jours.length, 8);
    assert.ok(v.jours[0].cartes.some((c) => c.id === 't1'));
    assert.equal(v.questions, undefined, 'aucune question à l’écran (C130) : jamais attendue');
    assert.equal(base.kv.get('guichet:dernier_tri'), undefined, 'le tri du guichet ne part plus d’ici');
    assert.ok(ms < 1800, `${Math.round(ms)} ms`);
  } finally { api.lecteurs.idees = avant; fin(); mock.timers.reset(); brancherGuichet(null); }
});
test('C152 : modules du départ demandés ensemble (index.html), tous dans sw.js ; fichiers numérotés servis depuis l’appareil, la page jamais', () => {
  const lire = (f) => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
  const html = lire('index.html'), sw = lire('sw.js'), vus = [];
  const suivre = (f) => { if (vus.includes(f)) return; vus.push(f); for (const m of lire(f.split('?')[0]).matchAll(/^(?:import|export)[^;]*?from '\.\/([^']+)'|;\s*import [^;]*?from '\.\/([^']+)'/gm)) suivre(m[1] || m[2]); };
  suivre(/src="\/(jour\.js\?v=\d+)"/.exec(html)[1]);
  const annonces = [...html.matchAll(/modulepreload" href="\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...annonces].sort(), [...vus].sort(), 'la liste d’index.html = les modules réellement importés');
  for (const f of vus) assert.ok(sw.includes(`'/${f}'`), `${f} dans sw.js`);
  const env = { self: { addEventListener() {} }, caches: {}, location: {}, fetch() {} };
  const numerotes = new Function(...Object.keys(env), sw + '\nreturn NUMEROTES;')(...Object.values(env));
  assert.ok(numerotes.has('/' + vus[0])); assert.ok(!numerotes.has('/') && !numerotes.has('/index.html'));
});

test('C155 : accueil : réseau lent = copie de l’appareil après 1 s, la page neuve est gardée pour la fois d’après ; réseau rapide = page neuve', async () => {
  const vm = await import('node:vm'), fs = await import('node:fs');
  const source = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const essai = async (delai, avecCopie = true) => {
    const ecoute = {}, garde = new Map(avecCopie ? [['/', 'copie']] : []), suites = [];
    const cache = { match: async (q) => garde.get(typeof q === 'string' ? q : new URL(q.url).pathname), put: async (q, v) => { garde.set(new URL(q.url).pathname, v); }, addAll: async () => {} };
    const neuve = { ok: true, clone: () => 'neuve' };
    vm.runInNewContext(source, { self: { addEventListener: (n, fn) => { ecoute[n] = fn; } }, location: { origin: 'https://x.test' }, URL, Set, Promise, setTimeout: (fn, ms) => setTimeout(fn, ms / 20), caches: { open: async () => cache, match: cache.match },
      fetch: () => new Promise((ok) => setTimeout(() => ok(neuve), delai)) });
    let rendu; ecoute.fetch({ request: { method: 'GET', url: 'https://x.test/', mode: 'navigate' }, respondWith: (p) => { rendu = p; }, waitUntil: (p) => suites.push(p) });
    const r = await rendu; await Promise.all(suites); await new Promise((ok) => setTimeout(ok, 5));
    return [r === neuve ? 'neuve' : r, garde.get('/')];
  };
  assert.deepEqual(await essai(300), ['copie', 'neuve']);
  assert.deepEqual(await essai(1), ['neuve', 'neuve']);
  assert.deepEqual(await essai(300, false), ['neuve', 'neuve'], 'rien de gardé : on attend la page');
});
