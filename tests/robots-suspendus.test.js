// Lot alertes-4 (22/12/2026) : robots arrêtés exprès (config/organisation.json › suspendus) : pas de fausse alerte, mais une vraie
// panne n'est jamais cachée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DEPARTS, SUSPENDUS, lireDeparts, suspendu } from '../api/_departs_robots.js';
import { surveillerRobots, lireRobots, lectureRobots } from '../api/_orga_robots.js';
import { fraicheur } from '../api/_compta_fraicheur.js';
import { lireTaux } from '../api/_pieces_taux.js';
import { alerte, retabli } from '../api/_garde.js';
import { ouvertesTechniques } from '../api/_coeur/technique.js';
import { baseMemoire } from '../api/_coeur/base.js';

const H = 3600e3, WF = '.github/workflows/';
// réglages figés du 22/12 : le test ne dépend pas du jour où la vraie liste sera vidée
const LE = Date.parse('2026-12-22T21:34:00Z'), FIN = Date.parse('2027-01-05T06:00:00Z');
const S = { le: new Date(LE).toISOString(), jusqu_au: new Date(FIN).toISOString(), raison: 'essai', robots: [...Object.keys(DEPARTS), 'memoire.yml'] };
const iso = (/** @type {number} */ t) => new Date(t).toISOString();
const MEMOIRE = 'Mémoire et robots de nuit';

/** faux GitHub : même dernier passage pour tous (ou par fichier) ; la Sauvegarde passe toujours, sauf `copie` */
function github({ dernier = LE - H, par = {}, conclusion = 'success', copie = null, now }) {
  const quand = (/** @type {string} */ f) => par[f] ?? dernier;
  return async (/** @type {string} */ url) => {
    if (url.startsWith('/actions/runs?')) return { total_count: Object.keys(DEPARTS).length, workflow_runs: Object.keys(DEPARTS).map((f) => ({ path: WF + f, created_at: iso(quand(f)) })) };
    if (url.includes('/jobs')) return { jobs: [{ steps: [{ name: 'Copier les tables', conclusion: 'success' }] }] };
    const f = url.split('/')[3];
    return { workflow_runs: [{ id: 1, status: 'completed', conclusion: f === 'memoire.yml' ? conclusion : 'success', created_at: iso(f === 'sauvegarde.yml' ? copie ?? now - H : quand(f)) }] };
  };
}
async function passage(base, now, o = {}, suspendus = S) {
  base.kv.set('tri:nuit', { quand: iso(now - 2 * H), ok_le: iso(now - 2 * H), statut: 'OK' });
  const k = { base, terminerTache: async () => ({}) };
  const e = await surveillerRobots({ base, gh: github({ now, ...o }), maintenant: now, suspendus,
    alerter: (x) => alerte(x, { k, quand: iso(now).slice(0, 10), noterJournal: async () => {} }), retablir: (x) => retabli(x, { k }) });
  return { e, etat: (id) => e.robots.find((r) => r.id === id).etat, ouvertes: (await ouvertesTechniques(base)).map((l) => l.titre) };
}

test('tous suspendus, sans passage depuis 40 h : aucune alerte, rien de rouge ; état « suspendu » avec sa date et sa raison', async () => {
  const now = LE + 40 * H, r = await passage(baseMemoire(), now);
  assert.deepEqual(r.ouvertes, []);
  assert.deepEqual(r.e.rouges_du_jour, []);
  for (const f of Object.keys(DEPARTS)) assert.equal(r.etat('depart:' + f), 'suspendu', f);
  assert.equal(r.etat('memoire'), 'suspendu');
  assert.match(r.e.robots.find((x) => x.id === 'memoire').detail, /suspendu exprès depuis le 22\/12 à 22:34 : essai/);
  assert.deepEqual(lectureRobots(r.e, now), { alertes: [], manque: null });
});

test('deuxième matin (6 h 17) : la Mémoire n’est plus passée depuis plus de 30 h, pas d’alerte ; sans la liste, alerte', async () => {
  const now = Date.parse('2026-12-24T05:17:00Z'), par = { 'memoire.yml': Date.parse('2026-12-22T21:11:39Z') };
  assert.deepEqual((await passage(baseMemoire(), now, { par })).ouvertes, []);
  assert.equal((await passage(baseMemoire(), now, { par }, {})).ouvertes.filter((t) => t.includes(MEMOIRE)).length, 1);
});

test('date de fin passée : les alertes partent comme avant', async () => {
  const r = await passage(baseMemoire(), FIN + 1);
  assert.equal(r.etat('depart:pieces.yml'), 'rouge'); assert.equal(r.etat('memoire'), 'rouge');
  assert.ok(r.ouvertes.some((t) => t.includes(MEMOIRE)));
});

test('robot hors de la liste (Sauvegarde, ou Fiches retirées) : alerte comme avant', async () => {
  const now = LE + 40 * H, r = await passage(baseMemoire(), now, { copie: now - 31 * H }, { ...S, robots: S.robots.filter((f) => f !== 'pieces.yml') });
  assert.equal(r.etat('copie'), 'rouge'); assert.equal(r.etat('depart:pieces.yml'), 'rouge');
  assert.equal(r.ouvertes.length, 2);
});

test('alertes ouvertes avant la suspension : fermées au passage suivant (Mémoire et « ne part plus »)', async () => {
  const base = baseMemoire(), now = LE + 40 * H;
  const avant = await passage(base, now, {}, {});
  assert.ok(avant.ouvertes.some((t) => t.includes(MEMOIRE)) && avant.ouvertes.some((t) => t.includes('ne part plus')));
  assert.deepEqual((await passage(base, now + H)).ouvertes, []);
});

test('un vrai échec reste rouge : dernier passage de la Mémoire en échec, ou tri interne raté', async () => {
  const now = LE + 10 * H;
  assert.equal((await passage(baseMemoire(), now, { conclusion: 'failure' })).etat('memoire'), 'rouge');
  const l = await lireRobots({ gh: github({ now }), tri: { quand: iso(now), statut: 'Raté' }, maintenant: now, suspendus: S });
  assert.equal(l.find((r) => r.id === 'tri')?.etat, 'rouge');
});

test('rallumé : « suspendu » jusqu’au premier départ, « ok » ensuite, puis alerte normale s’il s’arrête de nouveau', async () => {
  const f = 'pieces.yml', retour = LE + 50 * H, par = { [f]: retour, 'memoire.yml': retour };
  assert.equal((await passage(baseMemoire(), retour - 1)).etat('depart:' + f), 'suspendu');
  const ok = await passage(baseMemoire(), retour + H, { par });
  assert.equal(ok.etat('depart:' + f), 'ok'); assert.equal(ok.etat('memoire'), 'ok');
  const re = await passage(baseMemoire(), retour + 31 * H, { par });
  assert.equal(re.etat('depart:' + f), 'rouge'); assert.equal(re.etat('memoire'), 'rouge');
  assert.equal(re.ouvertes.length, 2);
});

test('rallumé, vu reparti, puis en panne : son départ sorti de la liste de GitHub, il reste rouge et l’alerte reste ouverte', async () => {
  const f = 'pieces.yml', retour = LE + 48 * H, base = baseMemoire();
  assert.deepEqual((await passage(base, retour + H, { par: { [f]: retour } })).e.repris, { le: S.le, robots: [f] });
  const now = retour + 5 * 24 * H, gh = github({ now, par: { [f]: retour } });
  // liste pleine de départs plus récents : celui des Fiches n'y est plus
  const sorti = async (/** @type {string} */ url) => (url.startsWith('/actions/runs?') ? { total_count: 900, workflow_runs: Array.from({ length: 100 }, (_, i) => ({ path: WF + 'sauvegarde.yml', created_at: iso(now - i * H) })) } : gh(url));
  for (const t of [now, now + H]) {
    const e = await surveillerRobots({ base, gh: sorti, maintenant: t, suspendus: S, alerter: (x) => alerte(x, { k: { base }, quand: iso(t).slice(0, 10), noterJournal: async () => {} }), retablir: (x) => retabli(x, { k: { base } }) });
    assert.equal(e.robots.find((r) => r.id === 'depart:' + f).etat, 'rouge');
    assert.equal(e.robots.find((r) => r.id === 'depart:maintenance.yml').etat, 'suspendu', 'jamais reparti : toujours suspendu');
    assert.ok((await ouvertesTechniques(base)).some((l) => l.titre.includes('Fiches des pièces : ne part plus')));
  }
  const autre = await passage(base, now + 2 * H, {}, { ...S, le: iso(now + H) });
  assert.deepEqual(autre.e.repris.robots, [], 'nouvelle suspension : la marque de l’ancienne ne compte plus');
});

test('tri suspendu : état des robots lisible 26 h (un passage par jour), puis inconnu ; tri reparti : 8 h', async () => {
  const now = LE + 8 * H, { e } = await passage(baseMemoire(), now);
  assert.equal(lectureRobots(e, now + 25 * H).manque, null);
  assert.match(lectureRobots(e, now + 27 * H).manque?.texte || '', /État des robots inconnu/);
  const b = await passage(baseMemoire(), now, { par: { 'tri-mails.yml': now - H } });
  assert.match(lectureRobots(b.e, now + 9 * H).manque?.texte || '', /État des robots inconnu/);
});

test('GitHub illisible : « inconnu », la suspension ne le cache pas', async () => {
  const [d] = await lireDeparts({ gh: async () => ({ erreur: 502 }), maintenant: LE + H, suspendus: S });
  assert.equal(d.etat, 'inconnu');
});

test('écran /compta et mesure des fiches : toujours en retard, avec la raison « suspendu »', async () => {
  const now = LE + 40 * H, regles = { robots: [{ workflow: 'pieces.yml', nom: 'Fiches', groupe: 'G', maxHeures: 30 }] };
  const ligne = (/** @type {any} */ suspendus, conclusion = 'success') => fraicheur({ pointage: null, regles, maintenant: now, suspendus, runs: { 'pieces.yml': [{ status: 'completed', conclusion, created_at: iso(LE - H) }] } }).groupes.flatMap((g) => g.lignes).find((l) => l.nom === 'Fiches');
  assert.equal(ligne(S)?.retard, true); assert.match(String(ligne(S)?.action), /^suspendu exprès depuis le 22\/12/);
  assert.equal(ligne({})?.action, 'pas passé depuis plus de 30 h');
  assert.match(String(ligne(S, 'failure')?.action), /échec/);
  const taux = async (/** @type {any} */ suspendus) => String((await lireTaux('lmnp', { lire: async () => ({ taux: 100, sans_fiche: 0, mesure_le: iso(LE - H) }), maintenant: () => now, suspendus }))?.alerte);
  assert.match(await taux(S), /plus de 36 h : le robot de nuit des fiches est suspendu exprès/);
  assert.match(await taux({}), /n’est pas passé/);
});

test('liste absente, sans raison, sans dates ou illisible : aucune suspension', () => {
  for (const s of [{}, { ...S, raison: '' }, { ...S, jusqu_au: undefined }, { ...S, le: 'hier' }, { ...S, jusqu_au: 'bientôt' }, { ...S, robots: undefined }]) assert.equal(suspendu('pieces.yml', null, LE + H, s), null);
  assert.equal(suspendu('pieces.yml', null, LE - 1, S), null, 'pas encore commencée');
  assert.ok(suspendu('pieces.yml', null, LE + H, S));
});

test('vraie liste : robots existants et programmés, 31 jours au plus, Sauvegarde jamais dedans ; expirée = pas de blocage', () => {
  assert.ok(Array.isArray(SUSPENDUS.robots), 'config/organisation.json › suspendus › robots (liste vide = aucun)');
  const l = SUSPENDUS.robots || [];
  if (!l.length) return;
  for (const f of l) { assert.ok(existsSync(WF + f), f); assert.match(readFileSync(WF + f, 'utf8'), /^\s+- cron:/m, f); }
  assert.ok(!l.includes('sauvegarde.yml'), 'la seule copie de la base ne se suspend pas en silence');
  const j = (Date.parse(String(SUSPENDUS.jusqu_au)) - Date.parse(String(SUSPENDUS.le))) / (24 * H);
  assert.ok(j > 0 && j <= 31, `${j} jours`);
  assert.ok(String(SUSPENDUS.raison).length > 5);
});
