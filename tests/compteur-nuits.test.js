// Lot 50a (23/12/2026) : le compteur des 30 nuits n'ignore que les fausses causes, une par une ; une vraie panne le remet
// toujours à 0 ; chaque nuit est comparée à la veille. Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMOIN } from '../api/_controle_quotidien.js';
import { bilanNuit, compteurSuivant, feux } from '../api/_bilan_nuit.js';

const T = Date.parse('2026-12-10T05:10:00Z'), HIER = '2026-12-09';
const garde = (source_id, x = {}) => ({ titre: `Tâche ${source_id}`, source: 'garde', source_id, date: HIER, cree_le: '2026-12-08T06:00:00Z', statut: 'ouverte', ...x });
const robot = (source_id, x = {}) => ({ titre: `Ligne ${source_id}`, source: 'robot', source_id, date: HIER, cree_le: '2026-12-09T03:00:00Z', maj_le: '2026-12-09T03:00:00Z', statut: 'ouverte', ...x });
const baseDe = ({ taches = [], lignes = [], journal } = {}) => ({
  lire: async () => taches,
  etats: async () => ({ '': journal === undefined ? { lignes } : journal })
});
const etat = (init = {}) => {
  const m = new Map(Object.entries({ sauvegarde: { quand: '2026-12-10T02:00:00Z' }, 'compteur-nuits': { n: 4, date: HIER, nuits: [{ date: HIER, bloquantes: 0, mineures: 0 }] }, ...init }));
  return { m, lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); return v; } };
};
const calme = { echeancesDuJour: async () => [], archivesImpots: async () => [], boites: async () => [], alertesAgenda: async () => [], notifier: async () => ({ ok: true }), sourcesControle: async () => structuredClone(TEMOIN), suspendus: {}, maintenant: T };
const nuit = (o = {}, init = {}) => { const e = etat(init); return bilanNuit({ lire: e.lire, ecrire: e.ecrire, ...calme, base: baseDe(), ...o }).then((r) => ({ ...r, m: e.m })); };
const zero = (r, re) => { assert.equal(r.compteur.n, 0, 'compteur à 0'); assert.ok(r.bloquantes.some((x) => re.test(x)), r.bloquantes.join(' | ') || 'aucune bloquante'); };
const monte = (r, re) => { assert.deepEqual(r.bloquantes, []); assert.equal(r.compteur.n, 5); if (re) assert.ok(r.mineures.some((x) => re.test(x)), r.mineures.join(' | ')); };

test('nuit calme : le compteur monte de 1 et dit la valeur de la veille', async () => {
  const r = await nuit();
  monte(r);
  assert.equal(r.compteur.veille, 4);
  assert.equal(r.compteur.remis_a_zero, false);
  assert.equal(r.compteur.raison, null);
});

// ---------- fausses causes : une démarche ouverte n'est pas une panne ----------
for (const id of ['rib:marchand:2026-12-01', 'papiers:2026:2026-12-01', 'trancher:2026:2026-12-01', 'tva-sie:exemple', 'test-compta-demat:exemple:2026', 'seance:2026-12-09', 'verrou:lmnp:2025:x', 'controle-du-controle:2026-12', '2072:2025']) {
  test(`fausse cause « ${id.split(':')[0]} » : mineure, le compteur monte`, async () => {
    monte(await nuit({ base: baseDe({ taches: [garde(id)] }) }), new RegExp(id));
  });
}
test('fausse cause : ancien registre absent, vide ou trop lent, la raison reste écrite', async () => {
  for (const s of [async () => { throw new Error('OneDrive indisponible'); }, async () => ({ outil: [], banque: [], pieces: [] })]) monte(await nuit({ sourcesControle: s }), /contrôle impossible/);
  monte(await nuit({ sourcesControle: () => new Promise(() => {}), delaiControleMs: 20 }), /contrôle impossible.*délai/);
});
test('longues chaînes de l’export du dimanche : mineures (signal écrit « sans bloquer »)', async () => {
  monte(await nuit({ base: baseDe({ lignes: [robot('signal:longues-chaines')] }) }), /longues-chaines/);
});
test('les causes réelles des nuits du 19 au 21/12 ne donnent plus aucune bloquante', async () => {
  monte(await nuit({ base: baseDe({ taches: [garde('rib:a:2026-12-01'), garde('rib:b:2026-12-01')] }), sourcesControle: async () => { throw new Error('OneDrive indisponible'); } }));
});

// ---------- vraies pannes : toujours 0 ----------
test('robot en panne depuis la veille : 0, et la baisse est expliquée', async () => {
  const r = await nuit({ base: baseDe({ lignes: [robot('alerte:Sauvegarde:2026-12-09')] }) });
  zero(r, /alerte:Sauvegarde/);
  assert.equal(r.compteur.veille, 4);
  assert.equal(r.compteur.remis_a_zero, true);
  assert.match(r.compteur.raison, /alerte:Sauvegarde/);
});
test('robot en panne depuis cette nuit seulement : mineure', async () => {
  monte(await nuit({ base: baseDe({ lignes: [robot('alerte:Tri:2026-12-10', { date: '2026-12-10', cree_le: '2026-12-10T03:00:00Z' })] }) }));
});
test('secret signalé deux nuits de suite, ligne redatée : bloquant par sa première date', async () => {
  zero(await nuit({ base: baseDe({ lignes: [robot('signal:secret-sauvegarde', { date: '2026-12-10', maj_le: '2026-12-10T01:45:00Z' })] }) }), /secret-sauvegarde/);
});
test('secret retiré, plus revu par la sauvegarde depuis plus de 26 h : mineur, dit', async () => {
  monte(await nuit({ base: baseDe({ lignes: [robot('signal:secret-sauvegarde', { cree_le: '2026-12-01T01:45:00Z', maj_le: '2026-12-08T01:45:00Z', date: '2026-12-08' })] }) }), /plus revu depuis le 08\/12\/2026/);
});
test('secret sans date de passage lisible : bloquant', async () => {
  zero(await nuit({ base: baseDe({ lignes: [robot('signal:secret-sauvegarde', { maj_le: null })] }) }), /secret-sauvegarde/);
});
test('signal d’un sujet inconnu : bloquant tant qu’il est ouvert', async () => {
  zero(await nuit({ base: baseDe({ lignes: [robot('signal:autre', { maj_le: '2026-12-02T01:00:00Z', cree_le: '2026-12-02T01:00:00Z' })] }) }), /signal:autre/);
});
test('état qui dure (place de la base), redaté à chaque passage : bloquant dès la 2e nuit', async () => {
  zero(await nuit({ base: baseDe({ lignes: [robot('alerte:Place:en cours', { date: '2026-12-10', maj_le: '2026-12-10T04:00:00Z' })] }) }), /Place/);
});
test('famille inconnue, absente, ou version différente : bloquante', async () => {
  for (const x of [garde('nouvelle:x'), garde(null), garde('versions-divergente:lmnp:x'), garde('ribambelle:x'), garde('nouvelle:x', { date: null, cree_le: null })]) zero(await nuit({ base: baseDe({ taches: [x] }) }), /Tâche/);
});
test('la famille décide, jamais le titre', async () => {
  zero(await nuit({ base: baseDe({ lignes: [robot('alerte:X:2026-12-09', { titre: 'RIB à changer : marchand' })] }) }), /RIB à changer/);
});
test('une tâche qui n’est pas d’un robot ne compte pas', async () => {
  monte(await nuit({ base: baseDe({ taches: [{ ...garde('x'), source: 'manuel' }] }) }));
});
test('sauvegarde trop vieille ou boîte mail non lue : bloquantes', async () => {
  zero(await nuit({}, { sauvegarde: { quand: '2026-12-08T02:00:00Z' } }), /sauvegarde/);
  zero(await nuit({ boites: async () => [{ decl: 'boîtes mail', message: 'non lue', bloquant: true }] }), /boîtes mail/);
});
test('contrôle quotidien planté ou témoin raté : bloquant', async () => {
  zero(await nuit({ controle: async () => { throw new Error('panne'); } }), /n’a pas tourné/);
  zero(await nuit({ controle: async ({ ecrire }) => { await ecrire('controle-quotidien:2026-12-10', { date: '2026-12-10', temoin: { ok: false, raison: 'x' }, impossible: 'y' }); return { signaux: [] }; } }), /témoin raté/);
});

// ---------- lecture en panne : jamais « aucune panne » ----------
test('journal des pannes ou tâches illisibles : bloquant, le bilan est écrit', async () => {
  const ko = async () => { throw new Error('base muette'); };
  for (const base of [{ ...baseDe(), etats: ko }, { ...baseDe(), lire: ko }, baseDe({ journal: { lignes: 'x' } }), baseDe({ journal: 'x' }), null]) {
    const r = await nuit({ base });
    zero(r, /alertes des robots non lues/);
    assert.ok(r.m.get('nuit:2026-12-10'));
  }
});
test('journal jamais créé (nouvel utilisateur) : aucune panne', async () => {
  monte(await nuit({ base: { lire: async () => [], etats: async () => ({}) } }));
});

// ---------- robots arrêtés exprès ----------
const arret = { le: '2026-12-08T20:00:00Z', jusqu_au: '2026-12-20T06:00:00Z', raison: 'essai', robots: ['tri.yml', 'pieces.yml', 'bilan-nuit.yml'] };
test('robots arrêtés exprès : une nuit sans eux ne compte pas', async () => {
  zero(await nuit({ suspendus: arret }), /2 robots arrêtés exprès/);
  zero(await nuit({ suspendus: arret }, { 'robots:etat': { repris: { le: arret.le, robots: ['tri.yml'] } } }), /1 robot arrêté exprès/);
});
test('robots repassés, ou suspension finie : la nuit compte', async () => {
  monte(await nuit({ suspendus: arret }, { 'robots:etat': { repris: { le: arret.le, robots: ['tri.yml', 'pieces.yml'] } } }));
  monte(await nuit({ suspendus: { ...arret, jusqu_au: '2026-12-10T05:00:00Z' } }));
});
test('reprise illisible pendant une suspension : bloquant', async () => {
  const e = etat();
  const r = await bilanNuit({ ...calme, base: baseDe(), suspendus: arret, ecrire: e.ecrire, lire: async (k) => { if (k === 'robots:etat') throw new Error('panne'); return e.lire(k); } });
  zero(r, /robots arrêtés.*reprise non lue/);
});

// ---------- lot boite-lue-1 (29/12) : l'alerte d'un robot arrêté exprès n'est comptée qu'une fois ----------
const A = { ...arret, noms: { 'tri.yml': 'Tri', 'pieces.yml': 'Pièces', 'bilan-nuit.yml': 'Bilan de nuit' } };
const panne = (nom, maj_le = '2026-12-08T06:00:00Z', x = {}) => robot(`alerte:${nom}:2026-12-08`, { titre: `Robot en panne : « ${nom} »`, date: '2026-12-08', maj_le, ...x });
const avec = (lignes, init, s = A, taches = []) => nuit({ suspendus: s, base: baseDe({ lignes, taches }) }, init);
test('robot arrêté exprès, raté avant l’arrêt : mineure et nommée, l’arrêt reste la seule cause bloquante', async () => {
  const r = await avec([panne('Tri')]);
  assert.deepEqual(r.bloquantes, ['robots : 2 robots arrêtés exprès : nuit sans preuve']);
  assert.ok(r.mineures.some((x) => /« Tri » \(arrêté exprès\)/.test(x)), r.mineures.join());
  assert.equal(r.compteur.n, 0);
});
test('raté après l’arrêt, déjà repassé, suspension finie, reprise illisible, date illisible, autre robot : vraie panne bloquante', async () => {
  zero(await avec([panne('Tri', '2026-12-09T06:00:00Z')]), /« Tri » \(2 nuits/);
  zero(await avec([panne('Tri')], { 'robots:etat': { repris: { le: arret.le, robots: ['tri.yml'] } } }), /« Tri » \(2 nuits/);
  zero(await avec([panne('Tri')], {}, { ...A, jusqu_au: '2026-12-10T05:00:00Z' }), /« Tri » \(2 nuits/);
  zero(await avec([panne('Tri', 'x')]), /« Tri » \(2 nuits/);
  zero(await avec([panne('Inconnu')]), /« Inconnu » \(2 nuits/);
  const e = etat(), r = await bilanNuit({ ...calme, base: baseDe({ lignes: [panne('Tri')] }), suspendus: A, ecrire: e.ecrire, lire: async (k) => { if (k === 'robots:etat') throw new Error('panne'); return e.lire(k); } });
  zero(r, /« Tri » \(2 nuits/); zero(r, /reprise non lue/);
});
test('jamais « arrêté exprès » : le bilan lui-même, un état qui dure, une ligne des tâches', async () => {
  zero(await avec([panne('Bilan de nuit')]), /« Bilan de nuit » \(2 nuits/);
  zero(await avec([panne('Tri', undefined, { source_id: 'alerte:Tri:en cours' })]), /« Tri » \(2 nuits/);
  zero(await avec([], {}, A, [garde('alerte:Tri:2026-12-08', { titre: 'Robot en panne : « Tri »', maj_le: '2026-12-08T06:00:00Z' })]), /« Tri » \(2 nuits/);
});

// ---------- comparaison avec la veille ----------
const rien = { bloquantes: [], mineures: [] };
test('une nuit sans bilan : la suite repart à 1, avec la raison', () => {
  const c = compteurSuivant({ n: 9, date: '2026-12-08', nuits: [{ date: '2026-12-08' }] }, rien, '2026-12-10');
  assert.equal(c.n, 1);
  assert.match(c.raison, /nuit du 09\/12\/2026 sans bilan/);
  assert.match(compteurSuivant({ n: 9, date: '2026-12-05' }, rien, '2026-12-10').raison, /nuits du 06\/12\/2026 au 09\/12\/2026 sans bilan/);
  const f = feux({ arrivee: [], compteur: c, maintenant: T });
  assert.match(f[1].texte, /^1 \/ 30.*sans bilan/);
});
test('relancé la même nuit : même veille, jamais compté deux fois, trou compris', () => {
  let c = compteurSuivant({ n: 9, date: HIER, nuits: [{ date: HIER }] }, { bloquantes: ['x'], mineures: [] }, '2026-12-10');
  assert.deepEqual([c.n, c.nAvant, c.raison], [0, 9, 'x']);
  c = compteurSuivant(c, rien, '2026-12-10');
  assert.deepEqual([c.n, c.nAvant, c.raison], [10, 9, null]);
  let t = compteurSuivant({ n: 9, date: '2026-12-08', nuits: [{ date: '2026-12-08' }] }, rien, '2026-12-10');
  t = compteurSuivant(t, rien, '2026-12-10');
  assert.deepEqual([t.n, t.nAvant], [1, 9]);
  assert.equal(compteurSuivant(t, rien, '2026-12-11').n, 2);
});
test('compteur illisible : nuit bloquante, jamais écrasé ; compteur abîmé : bloquante, puis repart', async () => {
  const e = etat();
  const r = await bilanNuit({ ...calme, base: baseDe(), ecrire: e.ecrire, lire: async (k) => { if (k === 'compteur-nuits') throw new Error('panne'); return e.lire(k); } });
  zero(r, /compteur de la veille illisible/);
  assert.equal(e.m.get('compteur-nuits').n, 4);
  const a = await nuit({}, { 'compteur-nuits': { n: 'douze', date: HIER } });
  zero(a, /compteur de la veille illisible/);
  assert.equal(a.m.get('compteur-nuits').n, 0, 'abîmé : repart de 0 en le disant, sinon bloqué pour toujours');
});
test('le journal public montre les deux nombres, jamais la raison', async () => {
  const { readFileSync } = await import('node:fs');
  const y = readFileSync(new URL('../.github/workflows/bilan-nuit.yml', import.meta.url), 'utf8');
  assert.match(y, /\.compteur \| compteurs\(\["n", "veille", "remis_a_zero", "derniere"\]\)/);
});
