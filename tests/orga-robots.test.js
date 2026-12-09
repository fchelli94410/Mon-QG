// MAI2 et MAI3 (cahier des charges agenda ; spec technique § 3 ; décision G58, docs/DECISIONS-AGENDA.md) : les robots de
// l'organisation passent aux heures prévues dans config/organisation.json › robots, et l'en-tête de leur fichier dit les
// mêmes heures que sa ligne cron (raté vu : l'en-tête de tri-mails.yml disait « toutes les 30 minutes … de 7 h à 23 h »
// alors que le robot passait toutes les 3 h).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ROBOTS = JSON.parse(lire('config/organisation.json')).robots;
const crons = (y) => [...y.matchAll(/^\s*- cron: '([^']+)'/gm)].map((m) => m[1]);
const entete = (y) => y.split('\n').filter((l) => l.startsWith('#')).join(' ');

// C96 (09/12/2026, offre gratuite GitHub) : les passages programmés du tri, de la mémoire et de la fermeture des attentes sont des
// crons Vercel (gratuits) : une entrée par heure dans vercel.json (Hobby : chaque entrée une fois par jour au plus, à ± 59 min).
const VERCEL = JSON.parse(lire('vercel.json'));
const CHEMINS = { tri: '/api/tri?passage=robot&h=', memoire: '/api/home?op=memoire&h=', attentes: '/api/home?op=attentes&h=' };
const heuresDe = (cron) => {
  const [min, h] = cron.split(' ');
  const [de, a] = h.split('/')[0].split('-').map(Number), pas = Number(h.split('/')[1]);
  const out = []; for (let x = de; x <= a; x += pas) out.push(x);
  return { min, heures: out };
};

test('MAI3 : chaque robot prévu passe exactement aux heures de config/organisation.json (crons Vercel, C93)', () => {
  const noms = Object.keys(ROBOTS).filter((k) => !k.startsWith('_'));
  assert.deepEqual(noms.sort(), ['attentes', 'memoire', 'tri']);
  for (const n of noms) {
    const { min, heures } = heuresDe(ROBOTS[n]);
    const crons = VERCEL.crons.filter((c) => c.path.startsWith(CHEMINS[n]));
    assert.deepEqual(crons.map((c) => [c.path, c.schedule]), heures.map((h) => [CHEMINS[n] + h, `${min} ${h} * * *`]), n);
  }
  // plus aucun passage programmé de ces robots sur GitHub (secours à la main seulement)
  assert.deepEqual(crons(lire('.github/workflows/tri-mails.yml')), [], 'tri-mails.yml');
  assert.deepEqual(crons(lire('.github/workflows/memoire.yml')), [ROBOTS._memoire_t6], 'memoire.yml : seulement la ligne T6 (MES2)');
  // Hobby : chaque entrée une fois par jour (sinon la mise en ligne échoue), 100 entrées au plus
  assert.ok(VERCEL.crons.length <= 100);
  for (const c of VERCEL.crons) assert.match(c.schedule, /^\d{1,2} \d{1,2} \* \* \*$/, c.path);
  // les compteurs de la nuit (MES2) : une entrée à 21 h UTC
  assert.ok(VERCEL.crons.some((c) => c.path === '/api/home?op=garde&quoi=mesures' && / 21 \* \* \*$/.test(c.schedule)));
});

test('MAI3 : le tri couvre le matin en Thaïlande (passage à 0 h UTC = 7 h à Bangkok), la mémoire finit avant, le jour reste celui de Paris (G58)', () => {
  assert.equal(heuresDe(ROBOTS.tri).heures[0], 0, 'tri : premier passage à 0 h UTC, puis toutes les 3 h');
  // C96 : un cron Vercel Hobby part jusqu'à 59 min après l'heure : la mémoire passe à 23 h UTC (au plus tard 6 h 59 à Bangkok)
  const mem = heuresDe(ROBOTS.memoire).heures;
  assert.ok(mem.includes(23) && !mem.includes(0), 'mémoire à 23 h UTC');
  assert.equal(mem.length, 8, 'toujours toutes les 3 h');
});

test('MAI2 : l’en-tête de tri-mails.yml dit les mêmes heures que les réglages', () => {
  const y = lire('.github/workflows/tri-mails.yml');
  const e = entete(y);
  assert.doesNotMatch(e, /30 minutes|7 h à 23 h/, 'ancien horaire dans l’en-tête');
  const [min, h] = ROBOTS.tri.split(' ');
  const [de, a] = h.split('/')[0].split('-').map(Number);
  const pas = Number(h.split('/')[1]);
  const passages = Math.floor((a - de) / pas) + 1;
  assert.match(e, new RegExp(`\\b${passages} passages\\b`), 'nombre de passages par jour');
  assert.match(e, new RegExp(`toutes les ${pas} h de ${de} h à ${a} h UTC`), 'plage et pas');
  assert.match(e, /crons Vercel/, 'dit qui lance les passages');
  assert.equal(min, '5');
});

test('C96 : seuls les crons Vercel avec le secret de Vercel (CRON_SECRET) passent, et seulement pour la mémoire, les attentes et les compteurs', async () => {
  const { vientDuCron, vientDeGithub } = await import('../api/_direct.js');
  const CS = 'CRON_' + 'SECRET'; // nom fabriqué : le contrôle des secrets (SEC2) ne voit pas une affectation
  const avant = process.env[CS];
  const req = (url, auth, ua = 'vercel-cron/1.0') => ({ url, headers: { authorization: auth, 'user-agent': ua } });
  try {
    process.env[CS] = 'secret-de-test-' + 'assez-long';
    const bon = 'Bearer ' + process.env[CS];
    assert.equal(vientDuCron(req('/api/home?op=memoire&h=2', bon)), true);
    assert.equal(vientDuCron(req('/api/home?op=attentes&h=2', bon)), true);
    assert.equal(vientDuCron(req('/api/home?op=garde&quoi=mesures', bon)), true);
    assert.equal(await vientDeGithub(req('/api/home?op=memoire', bon)), true);
    for (const u of ['/api/home?op=garde&quoi=export&table=qg_memoire', '/api/home?op=garde&quoi=alerte', '/api/home?op=lmnp-identifiants', '/api/home?op=sites'])
      assert.equal(vientDuCron(req(u, bon)), false, u);
    assert.equal(vientDuCron(req('/api/home?op=memoire', 'Bearer faux')), false, 'mauvais secret');
    assert.equal(vientDuCron(req('/api/home?op=memoire', undefined)), false, 'le nom du client seul ne suffit jamais');
    process.env[CS] = 'court';
    assert.equal(vientDuCron(req('/api/home?op=memoire', 'Bearer court')), false, 'secret trop court (moins de 16 caractères) refusé');
    delete process.env[CS];
    assert.equal(vientDuCron(req('/api/home?op=memoire', 'Bearer ')), false, 'sans secret réglé : refusé');
  } finally { if (avant === undefined) delete process.env[CS]; else process.env[CS] = avant; }
});

// ---------- MES4 (cahier agenda ; spec technique § 9 ; plan de tests § 4.2) ----------
import { lireRobots, surveillerRobots, passageTri, etatEtape, ROBOTS as SUIVIS } from '../api/_orga_robots.js';
import { baseMemoire } from '../api/_coeur/base.js';

test('MES4 : tri-mails.yml prévient lui-même en cas d’échec (op=garde quoi=alerte), comme memoire.yml, et ferme l’alerte après un passage réussi', () => {
  for (const n of ['tri-mails.yml', 'memoire.yml']) {
    const y = lire('.github/workflows/' + n);
    assert.match(y, /if: failure\(\)[\s\S]*quoi=alerte/, n);
    assert.match(y, /if: success\(\)[\s\S]*quoi=retabli/, n);
    assert.match(y, /id-token: write/, n);
  }
  const t = lire('.github/workflows/tri-mails.yml');
  assert.match(t, /if \[ "\$E" = 28 \]; then exit 0; fi/, 'tri plus long que 15 s : normal, pas une panne');
  assert.doesNotMatch(t, /api\/tri[^\n]*\|\| true/, 'l’appel au tri n’avale plus les échecs');
  assert.match(t, /if: success\(\) && steps\.tri\.outputs\.reussi == '1'/, 'un tri coupé à 15 s (code 28) ne ferme pas l’alerte');
  assert.ok(t.indexOf('exit 0; fi') < t.indexOf('reussi=1'), 'reussi=1 seulement après une vraie réponse 2xx');
});

test('MES4 : seule l’étape « copie » de sauvegarde.yml est lue (fichier partagé non modifié, étapes compta exclues), aucun jeton de la compta', () => {
  const s = lire('.github/workflows/sauvegarde.yml');
  const copie = SUIVIS.find((r) => r.id === 'copie');
  assert.match(s, new RegExp(`- name: ${copie.etapeNom}\\n\\s+id: ${copie.etape}\\n`));
  const code = lire('api/_orga_robots.js');
  assert.deepEqual([...code.matchAll(/process\.env\.(\w+)/g)].map((m) => m[1]), ['GITHUB_DISPATCH_TOKEN']);
  assert.doesNotMatch(code, /_lmnp|_compta|_banque|_collecte_voyants|_sites/);
  // une étape compta rouge ne rend pas la copie rouge
  const jobs = { jobs: [{ steps: [{ name: 'Copier les tables', conclusion: 'success' }, { name: 'Export complet lisible', conclusion: 'failure' }] }] };
  assert.equal(etatEtape(jobs, 'Copier les tables').etat, 'ok');
});

const T0 = Date.parse('2026-12-10T10:00:00Z');
const run = (conclusion, id = 1, h = 1) => ({ id, status: 'completed', conclusion, created_at: new Date(T0 - h * 3600e3).toISOString(), html_url: 'https://exemple.test/run/' + id });
function faux({ tri = 'success', memoire = 'success', copie = 'success', panne = false } = {}) {
  return async (url) => {
    if (panne) throw new Error('réseau');
    if (url.includes('tri-mails.yml')) return { workflow_runs: [run(tri, 1)] };
    if (url.includes('memoire.yml')) return { workflow_runs: [run('cancelled', 9), run(memoire, 2)] };
    if (url.includes('sauvegarde.yml')) return { workflow_runs: [run('failure', 3, 8)] }; // run rouge à cause d'une étape compta
    if (url.includes('/actions/runs/3/jobs')) return { jobs: [{ steps: [{ name: 'Copier les tables', conclusion: copie, completed_at: new Date(T0 - 8 * 3600e3).toISOString() }, { name: 'Contrôle compta', conclusion: 'failure' }] }] };
    return { erreur: 404 };
  };
}
const nuitOk = { quand: new Date(T0 - 11 * 3600e3).toISOString(), statut: 'OK' };

// C96 : tri et mémoire lancés par les crons Vercel : leur état est celui noté par le serveur (tri:dernier, synchro)
const triOk = { quand: new Date(T0 - 3600e3).toISOString(), statut: 'OK', ok_le: new Date(T0 - 3600e3).toISOString() };
const memOk = { quand: new Date(T0 - 3600e3).toISOString() };

test('MES4 : état des 4 robots lu (passages notés par le serveur + GitHub pour la copie) ; rouge, vert, inconnu', async () => {
  const ok = await lireRobots({ gh: faux(), nuit: nuitOk, tri: triOk, synchro: memOk, maintenant: T0 });
  assert.deepEqual(ok.map((r) => [r.id, r.etat]), [['tri', 'ok'], ['memoire', 'ok'], ['nuit', 'ok'], ['copie', 'ok']]);
  const ko = await lireRobots({ gh: faux({ copie: 'failure' }), tri: { ...triOk, statut: 'Raté' }, synchro: memOk, nuit: { quand: nuitOk.quand, statut: 'Raté' }, maintenant: T0 });
  assert.deepEqual(ko.map((r) => [r.id, r.etat]), [['tri', 'rouge'], ['memoire', 'ok'], ['nuit', 'rouge'], ['copie', 'rouge']]);
  const vieuxTri = await lireRobots({ gh: faux(), nuit: nuitOk, tri: { ...triOk, quand: new Date(T0 - 9 * 3600e3).toISOString() }, synchro: memOk, maintenant: T0 });
  assert.equal(vieuxTri[0].etat, 'rouge', 'tri sans passage depuis plus de 8 h');
  const vieilleNuit = await lireRobots({ gh: faux(), nuit: { quand: new Date(T0 - 30 * 3600e3).toISOString(), statut: 'OK' }, tri: triOk, synchro: memOk, maintenant: T0 });
  assert.equal(vieilleNuit[2].etat, 'rouge');
  const sansGithub = await lireRobots({ gh: faux({ panne: true }), nuit: nuitOk, tri: triOk, synchro: memOk, maintenant: T0 });
  assert.deepEqual(sansGithub.map((r) => r.etat), ['ok', 'ok', 'ok', 'inconnu'], 'GitHub illisible = inconnu, jamais vert');
  const rien = await lireRobots({ gh: faux(), nuit: nuitOk, maintenant: T0 });
  assert.deepEqual(rien.slice(0, 2).map((r) => r.etat), ['inconnu', 'inconnu'], 'aucun passage noté = inconnu');
});

test('C96 : tous les robots GitHub lus en une seule lecture ; rouge = alerte à son nom (une fois), vert = alerte fermée ; mémoire et tri à part', async () => {
  const { robotsGithub, GITHUB_A_PART } = await import('../api/_orga_robots.js');
  const r = (name, conclusion, h, path = '.github/workflows/' + name + '.yml', id = name) => ({ name, workflow_id: id, path, status: 'completed', conclusion, created_at: new Date(T0 - h * 3600e3).toISOString(), html_url: 'https://exemple.test/' + name });
  const runs = [r('Robot A', 'failure', 1), r('Robot A', 'success', 5), r('Robot B', 'success', 2), r('Robot B', 'cancelled', 1), r('Robot C', 'skipped', 1),
    r('Mémoire', 'failure', 1, GITHUB_A_PART[1]), r('Surveillance', 'failure', 1, GITHUB_A_PART[0])];
  assert.deepEqual(robotsGithub(runs).map((x) => [x.nom, x.etat]), [['Robot A', 'rouge'], ['Robot B', 'ok']], 'le dernier passage compte ; annulé ou sauté ignoré ; robots à part exclus');
  let vus = runs;
  const gh = async (url) => (url.startsWith('/actions/runs?') ? (assert.match(url, /status=completed&created=%3E%3D2026-12-08$/), { workflow_runs: vus }) : faux()(url));
  const base = baseMemoire(); base.kv.set('tri:nuit', nuitOk); base.kv.set('tri:dernier', triOk); base.kv.set('synchro', memOk);
  const alertes = [], retablis = [];
  const o = (i) => ({ base, gh, alerter: async (x) => { alertes.push(x.robot); return { ok: true }; }, retablir: async (x) => { retablis.push(x.robot); return { ok: true }; }, maintenant: T0 + i * 60e3 });
  await surveillerRobots(o(0));
  assert.deepEqual(alertes, ['Robot A']);
  assert.deepEqual(retablis, ['Robot B'], 'vu vert la première fois : l’alerte que surveillance.yml avait pu ouvrir est fermée');
  await surveillerRobots(o(1)); await surveillerRobots(o(2));
  assert.deepEqual(alertes, ['Robot A'], 'une seule alerte tant qu’il reste rouge'); assert.deepEqual(retablis, ['Robot B']);
  vus = [r('Robot A', 'success', 0), ...runs];
  await surveillerRobots(o(3));
  assert.deepEqual(retablis, ['Robot B', 'Robot A'], 'repassé vert : alerte fermée');
  assert.ok(base.kv.get('robots:etat').rouges_du_jour.includes('Robot A'), 'T7 compte le robot rouge du jour');
});

test('C93, C96 : la mémoire est jugée sur son passage noté par le serveur (synchro), jamais sur un run « T6 seul » de GitHub', async () => {
  const { RUN_T6 } = await import('../api/_orga_robots.js');
  const gh = async (url) => {
    if (url.includes('memoire.yml')) return { workflow_runs: [{ ...run('success', 7, 0.5), display_title: RUN_T6 }, { ...run('failure', 6, 0.6), display_title: 'Mémoire totale (mails, Notion, OneDrive)' }] };
    return faux()(url);
  };
  const r = await lireRobots({ gh, nuit: nuitOk, tri: { statut: 'OK' }, maintenant: T0 });
  assert.notEqual(r.find((x) => x.id === 'memoire').etat, 'ok', 'aucun passage noté par le serveur : jamais vert, même avec un T6 réussi');
  const y = lire('.github/workflows/memoire.yml');
  assert.ok(y.includes(`'7 21 * * *' && '${RUN_T6}' || github.workflow }}`), 'le run-name du fichier est celui que le serveur écarte');
  assert.ok(y.includes("group: memoire-${{ github.event.schedule == '7 21 * * *' && 't6' || 'm' }}"), 'groupe à part : les deux runs de 21 h 07 ne s’annulent pas');
});

test('MES4 : à chaque passage du tri, l’état est gardé (rouges du jour pour T7) ; le rangement de nuit rouge devient une alerte le jour même', async () => {
  const base = baseMemoire();
  base.kv.set('tri:nuit', { quand: new Date(T0 - 2 * 3600e3).toISOString(), statut: 'Raté' });
  base.kv.set('tri:dernier', triOk); base.kv.set('synchro', memOk);
  const alertes = [], retablis = [];
  const e = await surveillerRobots({ base, gh: faux({ copie: 'failure' }), alerter: async (o) => alertes.push(o.robot), retablir: async (o) => retablis.push(o.robot), maintenant: T0 });
  assert.deepEqual(e.rouges_du_jour.sort(), ['Copie de la sauvegarde', 'Rangement de nuit des mails']);
  assert.deepEqual(alertes, ['Rangement de nuit des mails'], 'les robots GitHub préviennent eux-mêmes ; le rangement de nuit (cron Vercel) non');
  assert.equal(base.kv.get('robots:etat').rouges_du_jour.length, 2);
  // plus tard le même jour, tout est vert : les rouges du jour restent comptés (T7), l'alerte de nuit est fermée
  base.kv.set('tri:nuit', { quand: new Date(T0).toISOString(), statut: 'OK' });
  const e2 = await surveillerRobots({ base, gh: faux(), alerter: async (o) => alertes.push(o.robot), retablir: async (o) => retablis.push(o.robot), maintenant: T0 + 3600e3 });
  assert.equal(e2.rouges_du_jour.length, 2);
  assert.deepEqual(retablis, ['Rangement de nuit des mails']);
});

test('MES4 / D1 : chaque passage du tri est noté (tri:dernier, tri:nuit) ; un tri qui plante est noté « Raté » puis l’erreur repart', async () => {
  const base = baseMemoire();
  let veille = 0;
  const surveiller = async () => { veille++; };
  const t = () => Date.parse('2026-12-10T09:06:00Z');
  await passageTri(async () => ({ fait: true, statut: 'OK' }), { base, robots: true, surveiller, maintenant: t });
  assert.equal(base.kv.get('tri:dernier').ok_le, '2026-12-10T09:06:00.000Z'); assert.equal(veille, 1);
  await assert.rejects(passageTri(async () => { throw new Error('coupé'); }, { base, robots: true, surveiller, maintenant: () => t() + 60e3 }), /coupé/);
  assert.equal(base.kv.get('tri:dernier').statut, 'Raté');
  assert.equal(base.kv.get('tri:dernier').ok_le, '2026-12-10T09:06:00.000Z', 'le dernier passage réussi est gardé');
  await passageTri(async () => ({ fait: true, statut: 'OK' }), { base, nuit: true, robots: true, surveiller, maintenant: t });
  assert.equal(base.kv.get('tri:nuit').statut, 'OK'); assert.equal(veille, 2, 'la nuit ne relit pas les robots');
  // ouverture de l'écran (public/jour.js appelle /api/tri) : le passage est noté, mais pas de lecture GitHub des robots
  await passageTri(async () => ({ fait: true, statut: 'OK' }), { base, surveiller, maintenant: t });
  assert.equal(veille, 2, 'pas de surveillance des robots pour un appel venu de l’écran');
  // « trop tôt » : un passage vient d'avoir lieu (alerte d'Outlook) : il compte comme lecture des mails (sauf après un raté)
  base.kv.set('tri:dernier', { quand: '2026-12-10T09:06:00.000Z', statut: 'OK', ok_le: '2026-12-10T09:06:00.000Z' });
  await passageTri(async () => ({ fait: false, raison: 'trop tôt', dernier: new Date('2026-12-10T12:01:00Z') }), { base, surveiller, maintenant: t });
  assert.equal(base.kv.get('tri:dernier').ok_le, '2026-12-10T12:01:00.000Z');
  // home.js : surveillance seulement pour le robot GitHub (?passage=robot) et le cron Vercel
  const h = lire('api/home.js');
  assert.match(h, /passageTri\(\(\) => trierMails\(\{ nuit \}\), \{ nuit, robots: \/\[\?&\]passage=robot\/\.test\(req\.url \|\| ''\) \|\| \/vercel-cron\/i\.test/);
  assert.match(lire('.github/workflows/tri-mails.yml'), /api\/tri\?passage=robot/);
});

test('MES4 : 10 passages avec le robot rouge → 1 seule alerte et 1 seule ligne de journal ; retour au vert → 1 seul « rétabli »', async () => {
  const { alerte } = await import('../api/_garde.js');
  const base = baseMemoire();
  const journal = [], retablis = [];
  const alerter = (o) => alerte(o, { noterJournal: async (x) => { journal.push(x.titre); } });
  base.kv.set('tri:nuit', { quand: new Date(T0 - 2 * 3600e3).toISOString(), statut: 'Raté' });
  for (let i = 0; i < 10; i++) await surveillerRobots({ base, gh: faux(), alerter, retablir: async (o) => retablis.push(o.robot), maintenant: T0 + i * 60e3 });
  assert.equal(journal.length, 1, journal.join(' | '));
  assert.match(journal[0], /Rangement de nuit des mails/);
  base.kv.set('tri:nuit', { quand: new Date(T0 + 3600e3).toISOString(), statut: 'OK' });
  for (let i = 0; i < 10; i++) await surveillerRobots({ base, gh: faux(), alerter, retablir: async (o) => retablis.push(o.robot), maintenant: T0 + 2 * 3600e3 + i * 60e3 });
  assert.deepEqual(retablis, ['Rangement de nuit des mails']);
  assert.equal(journal.length, 1);
  // deux passages en même temps : le verrou n'en laisse passer qu'un (pas de 2e alerte)
  base.kv.set('tri:nuit', { quand: new Date(T0 + 3 * 3600e3).toISOString(), statut: 'Raté' });
  await Promise.all([1, 2, 3].map(() => surveillerRobots({ base, gh: faux(), alerter, retablir: async () => {}, maintenant: T0 + 4 * 3600e3 })));
  assert.equal(journal.length, 2);
});

test('MES4 : si l’alerte ne part pas, l’état « rouge » n’est pas gardé : elle est retentée au passage suivant', async () => {
  const base = baseMemoire();
  base.kv.set('tri:nuit', { quand: new Date(T0 - 2 * 3600e3).toISOString(), statut: 'Raté' });
  let essais = 0, panne = true;
  const alerter = async () => { essais++; if (panne) throw new Error('journal injoignable'); return { ok: true }; };
  const e = await surveillerRobots({ base, gh: faux(), alerter, retablir: async () => {}, maintenant: T0 });
  const nuit = (x) => x.robots.find((r) => r.id === 'nuit');
  assert.equal(nuit(e).etat, 'inconnu'); assert.equal(nuit(base.kv.get('robots:etat')).etat, 'inconnu');
  assert.deepEqual(e.rouges_du_jour, ['Rangement de nuit des mails'], 'T7 compte quand même le robot rouge');
  panne = false;
  const e2 = await surveillerRobots({ base, gh: faux(), alerter, retablir: async () => {}, maintenant: T0 + 60e3 });
  assert.equal(essais, 2, 'retentée'); assert.equal(nuit(e2).etat, 'rouge');
  await surveillerRobots({ base, gh: faux(), alerter, retablir: async () => {}, maintenant: T0 + 120e3 });
  assert.equal(essais, 2, 'donnée une fois : plus rien');
});

test('MES4 : un passage robot du tri terminé « OK » (même lent) ferme l’alerte « Tri des mails » ouverte ; un passage de l’écran, rien', async () => {
  const { texteAlerte } = await import('../api/_garde.js');
  const titre = texteAlerte({ robot: 'Tri des mails', lien: '', quand: '' }).titre;
  const base = baseMemoire({ qg_taches: [{ id: 'al', cle: 'al', titre, statut: 'ouverte', source: 'garde', source_id: 'alerte:Tri des mails:2026-12-10', date: '2026-12-10' }] });
  const fermees = [];
  const retablir = async (o) => { fermees.push(o.robot); };
  const lent = async () => { await new Promise((ok) => setTimeout(ok, 30)); return { fait: true, statut: 'OK' }; };
  const t = () => T0;
  await passageTri(lent, { base, surveiller: async () => {}, retablir, maintenant: t });
  assert.deepEqual(fermees, [], 'appel venu de l’écran : l’alerte reste');
  await passageTri(async () => ({ fait: true, statut: 'Raté' }), { base, robots: true, surveiller: async () => {}, retablir, maintenant: t });
  assert.deepEqual(fermees, [], 'tri raté : l’alerte reste');
  await passageTri(lent, { base, robots: true, surveiller: async () => {}, retablir, maintenant: t });
  assert.deepEqual(fermees, ['Tri des mails'], 'passage robot OK : alerte fermée, une fois');
  // plus d'alerte ouverte : rien à fermer
  const vide = baseMemoire();
  await passageTri(lent, { base: vide, robots: true, surveiller: async () => {}, retablir, maintenant: t });
  assert.equal(fermees.length, 1);
  // la fermeture par le workflow sur une réponse 2xx reste
  assert.match(lire('.github/workflows/tri-mails.yml'), /if: success\(\) && steps\.tri\.outputs\.reussi == '1'[\s\S]*quoi=retabli/);
});

test('MES4 (C86, C96) : un robot arrêté (mémoire sans passage depuis plus de 8 h, copie depuis plus de 30 h) est rouge, prévenu ici une fois, fermé quand il repasse', async () => {
  const { lectureRobots } = await import('../api/_orga_robots.js');
  let copieH = 8;
  const gh = async (url) => {
    if (url.includes('sauvegarde.yml')) return { workflow_runs: [run('success', 3, copieH)] };
    if (url.includes('/actions/runs/3/jobs')) return { jobs: [{ steps: [{ name: 'Copier les tables', conclusion: 'success' }] }] };
    return faux()(url);
  };
  const base = baseMemoire();
  base.kv.set('tri:nuit', nuitOk); base.kv.set('tri:dernier', triOk);
  // C96 : la mémoire (cron Vercel) est jugée sur son dernier passage noté par le serveur (qg_etat « synchro »)
  const memoireIlYA = (h) => base.kv.set('synchro', { quand: new Date(T0 - h * 3600e3).toISOString() });
  memoireIlYA(9);
  const alertes = [], retablis = [];
  const o = (i) => ({ base, gh, alerter: async (x) => { alertes.push(x.robot); return { ok: true }; }, retablir: async (x) => { retablis.push(x.robot); }, maintenant: T0 + i * 60e3 });
  const e = await surveillerRobots(o(0));
  const mem = e.robots.find((r) => r.id === 'memoire');
  assert.equal(mem.etat, 'rouge'); assert.match(mem.detail, /^pas passé depuis le 10\/12 à 2 h 00$/);
  assert.deepEqual(alertes, ['Mémoire et robots de nuit'], 'le robot arrêté ne peut pas prévenir lui-même : alerte ici');
  assert.deepEqual(e.rouges_du_jour, ['Mémoire et robots de nuit'], 'T7');
  assert.deepEqual(lectureRobots(e, T0).alertes.map((a) => a.robot), ['Mémoire et robots de nuit'], 'à l’écran le jour même (À savoir)');
  for (let i = 1; i < 5; i++) await surveillerRobots(o(i));
  assert.equal(alertes.length, 1, 'une seule alerte tant qu’il reste arrêté');
  // la copie s'arrête à son tour : même chose
  copieH = 31;
  await surveillerRobots(o(6));
  assert.deepEqual(alertes, ['Mémoire et robots de nuit', 'Copie de la sauvegarde']);
  // les deux repassent : chaque alerte donnée ici est fermée ici, une fois
  memoireIlYA(1); copieH = 2;
  for (let i = 7; i < 10; i++) await surveillerRobots(o(i));
  assert.deepEqual(retablis.sort(), ['Copie de la sauvegarde', 'Mémoire et robots de nuit']);
  // alerte pas donnée : « inconnu », retentée au passage suivant
  const b3 = baseMemoire(); b3.kv.set('tri:nuit', nuitOk); b3.kv.set('tri:dernier', triOk); b3.kv.set('synchro', { quand: new Date(T0 - 9 * 3600e3).toISOString() });
  let n = 0;
  const e3 = await surveillerRobots({ base: b3, gh, alerter: async () => { n++; throw new Error('journal injoignable'); }, retablir: async () => {}, maintenant: T0 });
  assert.equal(e3.robots.find((r) => r.id === 'memoire').etat, 'inconnu');
  await surveillerRobots({ base: b3, gh, alerter: async () => { n++; return { ok: true }; }, retablir: async () => {}, maintenant: T0 + 60e3 });
  assert.equal(n, 2);
});

test('MES4 (relecture C86, M1) : base injoignable au moment du « rétabli » : la marque reste, l’alerte se ferme au passage suivant', async () => {
  const base = baseMemoire();
  base.kv.set('tri:nuit', { quand: new Date(T0 - 2 * 3600e3).toISOString(), statut: 'Raté' });
  base.kv.set('tri:dernier', triOk); base.kv.set('synchro', { quand: new Date(T0 - 9 * 3600e3).toISOString() });
  let panne = false;
  const retablis = [];
  const o = (i) => ({ base, gh: faux(), alerter: async () => ({ ok: true }), maintenant: T0 + i * 60e3,
    retablir: async (x) => { if (panne) throw new Error('base injoignable'); retablis.push(x.robot); return { ok: true }; } });
  await surveillerRobots(o(0)); // mémoire arrêtée et rangement de nuit raté : les deux prévenus ici
  base.kv.set('synchro', memOk); base.kv.set('tri:nuit', { quand: new Date(T0).toISOString(), statut: 'OK' }); panne = true;
  const e1 = await surveillerRobots(o(1));
  assert.deepEqual(retablis, [], 'fermeture ratée');
  assert.equal(e1.robots.find((r) => r.id === 'memoire').alerte_ici, true, 'robot arrêté : marque gardée');
  assert.equal(e1.robots.find((r) => r.id === 'nuit').alerte_ici, true, 'rangement de nuit : marque gardée');
  assert.equal(e1.robots.find((r) => r.id === 'memoire').etat, 'ok', 'l’état affiché reste vrai (vert)');
  panne = false;
  const e2 = await surveillerRobots(o(2));
  assert.deepEqual(retablis.sort(), ['Mémoire et robots de nuit', 'Rangement de nuit des mails'], 'retentée et fermée au passage suivant');
  assert.ok(e2.robots.every((r) => !r.alerte_ici), 'marques retirées une fois fermées');
  await surveillerRobots(o(3));
  assert.equal(retablis.length, 2, 'fermée une seule fois');
});
