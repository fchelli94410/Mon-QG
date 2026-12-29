// Lot nuits-calcul-1 (29/12/2026, étape 50) : nuits de calcul réussies de suite, recalculées chaque matin depuis GitHub. Faux GitHub, données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { journalNuits } from '../scripts/nuits-calcul.mjs';

const RACINE = new URL('../', import.meta.url).pathname, JETON = ['jeton', 'invente'].join('-');
const REGLES = { depuis: '2031-03-01', visees: 7, robots: ['a.yml', 'b.yml'], sauvegarde: { workflow: 's.yml', tache: 'copie' } };
const PLAFONDS = [{ workflow: 'a.yml', tache: 'jour', tache_nuit: 'nuit', nom: 'Robot A', minutes: 10 }, { workflow: 'b.yml', tache: 'jour', tache_nuit: 'nuit', nom: 'Robot B', minutes: 10 }];
const jour = (/** @type {number} */ n) => new Date(Date.UTC(2031, 2, n)).toISOString().slice(0, 10);
const h = (/** @type {number} */ n, /** @type {string} */ hm) => `${jour(n)}T${hm}:00Z`;
const JUSTES = (/** @type {any} */ v = {}) => Object.entries({ 'AAA 2030': 5, 'BBB 2030': 0, ...v }).filter(([, x]) => x !== null).map(([k, x]) => `${k} : ${typeof x === 'number' ? `${x} justes sur 20, 0 perdue(s) sur 3 calculs` : x}`).join(' ; ');
const note = (/** @type {string} */ valeur) => ({ annotation_level: 'notice', title: 'tableau-nuit', message: JSON.stringify({ le: 'x', metriques: [{ id: '13', vert: false, valeur }] }) });
/** monde : passages programmés ou non, une tâche qui travaille par passage. change(cle, passage) avec cle « a3 », « b3 », « s3 » @param {number} dernier @param {(cle: string, p: any) => any} [change] */
function monde(dernier, change = (_, p) => p) {
  /** @type {any[]} */ const l = [];
  for (let n = 1; n <= dernier + 1; n++) for (const [r, d, f] of [['s', '01:41', '01:46'], ['a', '05:40', '05:42'], ['b', '06:40', '06:43']]) {
    if (n === dernier + 1 && r !== 's') continue;
    const p = { workflow: `${r}.yml`, event: 'schedule', status: 'completed', conclusion: 'success', run_attempt: 1, created_at: h(n, d), nom: r === 's' ? 'copie' : 'nuit', tache: 'success', debut: h(n, d), fin: h(n, f), notes: r === 's' ? [note(JUSTES())] : [{ annotation_level: 'warning', title: '', message: 'vieux programme' }] };
    const c = change(`${r}${n}`, p); if (c) l.push(...[c].flat());
  }
  return l.map((p, i) => ({ id: 100 + i, ...p }));
}
/** @param {any[]} l @param {(u: string) => any} [force] */
const github = (l, force = () => null) => /** @type {any} */ (async (/** @type {string} */ url) => {
  const f = await force(url); if (f) return f;
  const u = new URL(url), rep = (/** @type {any} */ v) => ({ ok: true, json: async () => v });
  let m = /workflows\/([^/]+)\/runs$/.exec(u.pathname);
  if (m) {
    assert.equal(u.searchParams.get('event'), 'schedule'); assert.equal(u.searchParams.get('branch'), 'main');
    const nom = m[1], r = l.filter((x) => x.workflow === nom && x.event === 'schedule' && x.created_at.startsWith(String(u.searchParams.get('created'))));
    r.reverse(); // GitHub rend le plus récent d'abord
    return rep({ total_count: r.length, workflow_runs: r.map(({ id, status, conclusion, run_attempt, created_at }) => ({ id, status, conclusion, run_attempt, created_at })) });
  }
  m = /runs\/(\d+)\/jobs$/.exec(u.pathname);
  if (m) {
    const p = l.find((x) => x.id === Number(m?.[1])), autre = { id: p.id * 10 + 1, name: 'jour', conclusion: 'skipped', started_at: p.debut, completed_at: p.debut };
    const jobs = [...(p.tache === null ? [] : [{ id: p.id * 10, name: p.nom, conclusion: p.tache, started_at: p.debut, completed_at: p.fin }]), ...(p.nom === 'nuit' ? [{ ...autre, ...(p.autre || {}) }] : [])];
    return rep({ total_count: jobs.length, jobs });
  }
  m = /check-runs\/(\d+)(\/annotations)?$/.exec(u.pathname);
  const p = l.find((x) => x.id * 10 === Number(m?.[1]));
  return rep(m?.[2] ? p.notes : { output: { annotations_count: p.annonce ?? p.notes.length } });
});
/** @param {any[]} l @param {any} [o] */
async function dire(l, { jourDuBilan = 2, force, regles = REGLES, ...o } = {}) {
  const /** @type {string[]} */ dit = [];
  await journalNuits({ regles, plafonds: PLAFONDS }, { token: JETON, depot: 'a/b', fetch: github(l, force), maintenant: Date.parse(h(jourDuBilan, '05:10')), dire: (x) => dit.push(x), ...o });
  return dit;
}
const total = (/** @type {string[]} */ d) => d[d.length - 1].replace('::notice title=nuits-calcul::', '');
/** une nuit changée → sa ligne et le total @param {string} cle @param {any} plus */
async function une(cle, plus) { const d = await dire(monde(1, (c, p) => (c === cle ? (typeof plus === 'function' ? plus(p) : { ...p, ...plus }) : p))); assert.equal(d.length, 2, d.join('\n')); return d; }
const refusee = async (/** @type {string} */ cle, /** @type {any} */ plus, /** @type {RegExp} */ raison) => { const [ligne, fin] = await une(cle, plus); assert.match(ligne, /^nuit du 01\/03 : non comptée, /); assert.match(ligne, raison); assert.match(fin, / : 0 sur 7/); };

test('nuit réussie : comptée, avec durées, maximums, passages et compteurs', async () => {
  const d = await dire(monde(1));
  assert.deepEqual(d, ['nuit du 01/03 : comptée ; Robot A 2 min sur 10 (run 101), Robot B 3 min sur 10 (run 102) ; justes, veille puis matin : AAA 2030 5 puis 5 (0 perdue), BBB 2030 0 puis 0 (0 perdue)', '::notice title=nuits-calcul::nuits de calcul réussies de suite : 1 sur 7']);
});
test('compteur en hausse, cases perdues en hausse, entité ou année nouvelle : comptée', async () => {
  for (const v of [{ 'AAA 2030': 6 }, { 'AAA 2030': '9 justes sur 20, 3 perdue(s) sur 4 calculs' }, { 'AAA 2031': 1 }, { 'AAA 2030': '5 justes sur 20, rien à comparer' }]) assert.match(total(await une('s2', { notes: [note(JUSTES(v))] })), /1 sur 7/, JSON.stringify(v));
  assert.match((await une('s2', { notes: [note(JUSTES({ 'AAA 2030': '9 justes sur 20, 3 perdue(s) sur 4 calculs' }))] }))[0], /AAA 2030 5 puis 9 \(3 perdues\)/);
});
test('robot pas parti, en échec, annulé, relancé, ou parti deux fois dont une ratée : non comptée', async () => {
  await refusee('b1', () => null, /Robot B : pas de passage programmé/);
  for (const c of ['failure', 'cancelled', 'timed_out']) await refusee('a1', { conclusion: c }, new RegExp(`Robot A : ${c} \\(run 101\\)`));
  await refusee('a1', { run_attempt: 2 }, /Robot A : relancé \(run 101\)/);
  await refusee('a1', (/** @type {any} */ p) => [p, { ...p, conclusion: 'failure' }], /Robot A : failure/);
  assert.match(total(await une('a1', (/** @type {any} */ p) => [p, { ...p }])), /1 sur 7/);
});
test('passage lancé à la main, raté : sans effet', async () => {
  const d = await une('a1', (/** @type {any} */ p) => [p, { ...p, event: 'workflow_dispatch', conclusion: 'failure' }]); assert.match(total(d), /1 sur 7/);
});
test('tâche de nuit sautée, absente ou non réussie, ou autre tâche partie : non comptée', async () => {
  for (const t of ['skipped', 'failure', null]) await refusee('a1', { tache: t }, /Robot A : tâche de nuit pas faite/);
  await refusee('a1', { autre: { conclusion: 'success' } }, /Robot A : tâche de nuit pas faite/);
});
test('durée : au-dessus du maximum = non comptée ; égale = comptée', async () => {
  await refusee('a1', { fin: h(1, '05:51') }, /Robot A : trop long, 11 min sur 10/);
  assert.match(total(await une('a1', { fin: h(1, '05:50') })), /1 sur 7/);
});
test('erreur au journal : non comptée ; avertissement : comptée', async () => {
  await refusee('b1', { notes: [{ annotation_level: 'failure', title: '', message: 'privé' }] }, /Robot B : erreur au journal \(run 102\)$/);
});
test('compteur : baisse ou disparition = non comptée, une autre hausse ne la masque pas', async () => {
  await refusee('s2', { notes: [note(JUSTES({ 'AAA 2030': 4, 'BBB 2030': 9 }))] }, /AAA 2030 : 5 justes la veille, 4 le matin \(entre deux sauvegardes, cause non attribuée à la nuit\)/);
  await refusee('s2', { notes: [note(JUSTES({ 'AAA 2030': 4, 'AAA 2031': 9 }))] }, /AAA 2030 : 5 justes la veille, 4 le matin/);
  await refusee('s2', { notes: [note(JUSTES({ 'AAA 2030': null }))] }, /AAA 2030 : compteur disparu/);
  const perime = await dire(monde(1, (c, p) => (c === 's1' ? { ...p, notes: [note(JUSTES({ 'AAA 2030': '6 justes sur 20, 0 perdue(s) sur 3 calculs, périmé (liasse)' }))] } : p))); assert.match(perime[0], /6 justes la veille, 5 le matin/, 'périmé la veille puis baisse');
  // deux sauvegardes programmées avant la nuit : la dernière finie sert de veille
  await refusee('s1', (/** @type {any} */ p) => [p, { ...p, created_at: h(1, '02:41'), debut: h(1, '02:41'), fin: h(1, '02:46'), notes: [note(JUSTES({ 'AAA 2030': 8 }))] }], /AAA 2030 : 8 justes la veille, 5 le matin/);
});
test('compteur périmé, absent ou illisible après la nuit : pas à jour', async () => {
  for (const t of ['5 justes sur 20, 0 perdue(s) sur 3 calculs, périmé (liasse)', 'liasse absente', 'liasse illisible']) await refusee('s2', { notes: [note(JUSTES({ 'BBB 2030': t }))] }, /BBB 2030 : compteur pas à jour/);
  await refusee('s1', { notes: [note(JUSTES({ 'AAA 2030': 'liasse absente' }))] }, /compteur non mesuré/);
  assert.match(total(await une('s1', { notes: [note(JUSTES({ 'AAA 2030': '5 justes sur 20, 0 perdue(s) sur 3 calculs, périmé (liasse)' }))] })), /1 sur 7/, 'périmé la veille : le nombre reste une borne');
});
test('mesures du compteur : manquantes, ratées, relancées, à la main ou en désordre = non mesuré', async () => {
  await refusee('s1', () => null, /compteur non mesuré/);
  for (const x of [{ event: 'workflow_dispatch' }, { conclusion: 'failure' }, { tache: 'failure' }, { run_attempt: 2 }, { notes: [] }, { fin: h(1, '05:41') }]) await refusee('s1', x, /compteur non mesuré/);
  // après : jugée une fois le lendemain fini ; le dernier jour a un passage en cours, pour que la lecture remonte jusqu'à la nuit du 01/03
  for (const x of [null, { event: 'workflow_dispatch' }, { conclusion: 'failure' }, { run_attempt: 2 }, { notes: [] }, { fin: h(2, '05:41') }, { debut: h(1, '06:42') }]) {
    const l = monde(2, (c, p) => (c === 's2' ? (x ? { ...p, ...x } : null) : c === 'b2' ? { ...p, status: 'in_progress', conclusion: null } : p)), d = await dire(l, { jourDuBilan: 3 });
    assert.match(d.join('\n'), /nuit du 01\/03 : non comptée, compteur non mesuré le lendemain/, JSON.stringify(x));
  }
});
test('sauvegarde du lendemain pas passée, ou passage en cours : pas jugée, la suite d’avant est gardée ; un raté connu est dit tout de suite', async () => {
  const sans = monde(3, (c, p) => (c === 's4' ? null : p)), d = await dire(sans, { jourDuBilan: 4 });
  assert.equal(d[0], 'nuit du 03/03 : pas encore jugée (sauvegarde du lendemain pas passée)'); assert.match(total(d), /: 2 sur 7$/);
  for (const c of ['s4', 'b3']) assert.match(total(await dire(monde(3, (k, p) => (k === c ? { ...p, status: 'in_progress', conclusion: null } : p)), { jourDuBilan: 4 })), /: 2 sur 7$/, c);
  assert.match((await dire(monde(3, (c, p) => (c === 's4' ? null : c === 'a3' ? { ...p, conclusion: 'failure' } : p)), { jourDuBilan: 4 }))[0], /nuit du 03\/03 : non comptée, Robot A : failure/);
  const vieux = await dire(monde(3, (k, p) => (k === 'b2' ? { ...p, status: 'queued', conclusion: null } : p)), { jourDuBilan: 4 }); assert.match(total(vieux), /au moins 1 sur 7/);
});
test('suite : les dernières seulement, la coupure nommée ; arrêt à 7 ; rien avant la date de départ', async () => {
  const d = await dire(monde(5, (c, p) => (c === 'a3' ? { ...p, conclusion: 'failure' } : p)), { jourDuBilan: 6 });
  assert.equal(d.length, 4); assert.match(d[2], /nuit du 03\/03 : non comptée, Robot A : failure/); assert.match(total(d), /: 2 sur 7$/);
  const vus = new Set(), sept = await dire(monde(9), { jourDuBilan: 10, force: (/** @type {string} */ u) => { const x = /created=([\d-]+)/.exec(u); if (x) vus.add(x[1]); return null; } });
  assert.equal(sept.length, 8); assert.match(total(sept), /: 7 sur 7$/); assert.ok(!vus.has(jour(2)), 'huitième nuit pas lue');
  assert.match(total(await dire(monde(4), { jourDuBilan: 5, regles: { ...REGLES, depuis: jour(3) } })), /: 2 sur 7$/);
  assert.deepEqual(await dire(monde(1), { jourDuBilan: 1 }), ['::notice title=nuits-calcul::nuits de calcul réussies de suite : 0 sur 7']);
});
test('GitHub muet ou illisible au milieu : « au moins », nuit non lue, jamais ratée', async () => {
  const l = monde(3), run = l.find((p) => p.created_at === h(2, '05:40')).id;
  const casse = [(/** @type {string} */ u) => (u.includes(`runs/${run}/jobs`) ? { ok: false, status: 502 } : null), (/** @type {string} */ u) => (u.includes(`runs/${run}/jobs`) ? { ok: true, json: async () => { throw new Error('x'); } } : null),
    (/** @type {string} */ u) => (u.includes(`runs/${run}/jobs`) ? { ok: true, json: async () => ({ total_count: 3, jobs: [] }) } : null), (/** @type {string} */ u) => (/a\.yml.*created=2031-03-02/.test(u) ? { ok: true, json: async () => ({ total_count: 2, workflow_runs: [] }) } : null),
    (/** @type {string} */ u) => { if (u.includes(`runs/${run}/jobs`)) throw new Error('réseau'); return null; }];
  for (const force of casse) { const d = await dire(l, { jourDuBilan: 4, force }); assert.match(d[1], /^nuit du 02\/03 : non lue \(/); assert.match(total(d), /: au moins 1 sur 7$/); }
  const annonce = await dire(monde(1, (c, p) => (c === 'a1' ? { ...p, annonce: 60 } : p))); assert.match(annonce[0], /non lue/); assert.match(total(annonce), /au moins 0 sur 7/);
  const forme = await dire(monde(1, (c, p) => (c === 's2' ? { ...p, notes: [{ annotation_level: 'notice', title: 'tableau-nuit', message: 'coupé {' }] } : p))); assert.match(forme[0], /non lue/);
  const nul = await dire(l, { jourDuBilan: 4, force: (/** @type {string} */ u) => (u.includes(`runs/${run}/jobs`) ? { ok: true, json: async () => ({ total_count: 1, jobs: [null] }) } : null) }); assert.match(nul[1], /non lue \(réponse de forme inconnue\)/);
  const lent = await dire(l, { jourDuBilan: 4, budget: 60, force: (/** @type {string} */ u) => (/created=2031-03-02/.test(u) && u.includes('a.yml') ? new Promise(() => {}) : null) }); assert.match(total(lent), /au moins 1 sur 7/); assert.match(lent.join('\n'), /temps de lecture dépassé/);
});
test('jeton, réglage ou date absents : une ligne, rien d’inventé', async () => {
  for (const [o, r] of /** @type {[any, RegExp][]} */ ([[{ token: '' }, /jeton GitHub absent/], [{ regles: null }, /réglage absent/], [{ regles: { ...REGLES, depuis: 'hier' } }, /réglage absent/], [{ regles: { ...REGLES, robots: ['inconnu.yml'] } }, /réglage absent/], [{ regles: { ...REGLES, robots: [] } }, /réglage absent/]])) {
    const d = await dire(monde(1), o); assert.equal(d.length, 1); assert.match(d[0], r); assert.match(d[0], /^nuits de calcul réussies de suite : non mesuré/);
  }
});
test('copie partielle du bilan : le programme se charge, une ligne, code 0 ; réglages du dépôt lisibles', () => {
  const d = mkdtempSync(join(tmpdir(), 'nuits-')); for (const x of ['scripts', 'config', '.github/actions']) cpSync(RACINE + x, join(d, x), { recursive: true });
  const r = spawnSync(process.execPath, ['scripts/nuits-calcul.mjs'], { cwd: d, encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout.trim(), 'nuits de calcul réussies de suite : non mesuré (jeton GitHub absent)');
  const c = JSON.parse(readFileSync(`${RACINE}config/tableau-pro.json`, 'utf8')), n = c.nuitsCalcul;
  assert.equal(n.depuis, '2026-12-29'); assert.equal(n.visees, 7); assert.deepEqual(n.robots, ['compta-journal.yml', 'compta-classement.yml']);
  for (const w of n.robots) assert.equal(c.plafondsRobots.find((/** @type {any} */ p) => p.workflow === w).tache_nuit, 'nuit', w);
  const s = readFileSync(`${RACINE}.github/workflows/${n.sauvegarde.workflow}`, 'utf8'); assert.match(s, new RegExp(`^  ${n.sauvegarde.tache}:$`, 'm')); assert.match(s, /^ +- cron:/m);
});
test('étape du bilan : à part, après l’alerte, sans effet sur son résultat, droits en lecture seule', () => {
  const y = readFileSync(`${RACINE}.github/workflows/bilan-nuit.yml`, 'utf8'), [avant, apres] = y.split('      - name: Nuits de calcul réussies de suite\n'), etape = apres.split('\n      - name:')[0];
  assert.ok(avant.includes('- name: Durée de chaque robot'));
  for (const x of ['if: ${{ !cancelled() }}', 'continue-on-error: true', 'timeout-minutes: 2', 'GH_TOKEN: ${{ github.token }}', 'run: node scripts/nuits-calcul.mjs']) assert.ok(etape.includes(x), x);
  assert.match(y, /  actions: read[^\n]*\n  checks: read/);
});
