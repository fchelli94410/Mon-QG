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

test('MAI3 : chaque robot prévu passe exactement aux heures de config/organisation.json', () => {
  const noms = Object.keys(ROBOTS).filter((k) => !k.startsWith('_'));
  assert.deepEqual(noms.sort(), ['memoire.yml', 'tri-mails.yml']);
  // C93 (MES2 T6) : memoire.yml a une 2e ligne, qui ne lance que le job ecran-t6 (la mémoire ne repasse pas : synchro sautée)
  const enPlus = (n) => (n === 'memoire.yml' && ROBOTS._memoire_t6 ? [ROBOTS._memoire_t6] : []);
  for (const n of noms) assert.deepEqual(crons(lire('.github/workflows/' + n)), [ROBOTS[n], ...enPlus(n)], n);
});

test('MAI3 : le tri couvre le matin en Thaïlande (passage à 0 h UTC = 7 h à Bangkok), le jour reste celui de Paris (G58)', () => {
  for (const n of ['tri-mails.yml', 'memoire.yml']) {
    const heures = ROBOTS[n].split(' ')[1];
    assert.match(heures, /^0-\d+\/3$/, n + ' : premier passage à 0 h UTC, puis toutes les 3 h');
  }
});

test('MAI2 : l’en-tête de tri-mails.yml dit les mêmes heures que sa ligne cron', () => {
  const y = lire('.github/workflows/tri-mails.yml');
  const e = entete(y);
  assert.doesNotMatch(e, /30 minutes|7 h à 23 h/, 'ancien horaire dans l’en-tête');
  const [min, h] = crons(y)[0].split(' ');
  const [de, a] = h.split('/')[0].split('-').map(Number);
  const pas = Number(h.split('/')[1]);
  const passages = Math.floor((a - de) / pas) + 1;
  assert.match(e, new RegExp(`\\b${passages} passages\\b`), 'nombre de passages par jour');
  assert.match(e, new RegExp(`toutes les ${pas} h de ${de} h à ${a} h UTC`), 'plage et pas');
  assert.equal(min, '5');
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

test('MES4 : état des 4 robots lu (GitHub + passages notés par le serveur) ; rouge, vert, inconnu', async () => {
  const ok = await lireRobots({ gh: faux(), nuit: nuitOk, tri: { statut: 'OK' }, maintenant: T0 });
  assert.deepEqual(ok.map((r) => [r.id, r.etat]), [['tri', 'ok'], ['memoire', 'ok'], ['nuit', 'ok'], ['copie', 'ok']]);
  const ko = await lireRobots({ gh: faux({ tri: 'failure', copie: 'failure' }), nuit: { quand: nuitOk.quand, statut: 'Raté' }, maintenant: T0 });
  assert.deepEqual(ko.map((r) => [r.id, r.etat]), [['tri', 'rouge'], ['memoire', 'ok'], ['nuit', 'rouge'], ['copie', 'rouge']]);
  const serveur = await lireRobots({ gh: faux(), nuit: nuitOk, tri: { quand: new Date(T0).toISOString(), statut: 'Raté' }, maintenant: T0 });
  assert.equal(serveur[0].etat, 'rouge', 'tri raté sur le serveur alors que le robot GitHub est vert');
  const vieilleNuit = await lireRobots({ gh: faux(), nuit: { quand: new Date(T0 - 30 * 3600e3).toISOString(), statut: 'OK' }, maintenant: T0 });
  assert.equal(vieilleNuit[2].etat, 'rouge');
  const sansGithub = await lireRobots({ gh: faux({ panne: true }), nuit: nuitOk, maintenant: T0 });
  assert.deepEqual(sansGithub.map((r) => r.etat), ['inconnu', 'inconnu', 'ok', 'inconnu'], 'GitHub illisible = inconnu, jamais vert');
});

test('C93 : un run « T6 seul » réussi après une mémoire en échec ne rend jamais « Mémoire » verte', async () => {
  const { RUN_T6 } = await import('../api/_orga_robots.js');
  const gh = async (url) => {
    if (url.includes('memoire.yml')) return { workflow_runs: [{ ...run('success', 7, 0.5), display_title: RUN_T6 }, { ...run('failure', 6, 0.6), display_title: 'Mémoire totale (mails, Notion, OneDrive)' }] };
    return faux()(url);
  };
  const r = await lireRobots({ gh, nuit: nuitOk, tri: { statut: 'OK' }, maintenant: T0 });
  assert.equal(r.find((x) => x.id === 'memoire').etat, 'rouge');
  const seul = await lireRobots({ gh: async (url) => (url.includes('memoire.yml') ? { workflow_runs: [{ ...run('success', 7, 0.5), display_title: RUN_T6 }] } : faux()(url)), nuit: nuitOk, maintenant: T0 });
  assert.equal(seul.find((x) => x.id === 'memoire').etat, 'inconnu', 'seulement des runs T6 : état de la mémoire inconnu, jamais vert');
  const y = lire('.github/workflows/memoire.yml');
  assert.ok(y.includes(`'7 21 * * *' && '${RUN_T6}' || github.workflow }}`), 'le run-name du fichier est celui que le serveur écarte');
  assert.ok(y.includes("group: memoire-${{ github.event.schedule == '7 21 * * *' && 't6' || 'm' }}"), 'groupe à part : les deux runs de 21 h 07 ne s’annulent pas');
});

test('MES4 : à chaque passage du tri, l’état est gardé (rouges du jour pour T7) ; le rangement de nuit rouge devient une alerte le jour même', async () => {
  const base = baseMemoire();
  base.kv.set('tri:nuit', { quand: new Date(T0 - 2 * 3600e3).toISOString(), statut: 'Raté' });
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

test('MES4 (C86) : un robot GitHub arrêté (mémoire sans passage depuis plus de 8 h, copie depuis plus de 30 h) est rouge, prévenu ici une fois, fermé quand il repasse', async () => {
  const { lectureRobots } = await import('../api/_orga_robots.js');
  let memH = 9, copieH = 8;
  const gh = async (url) => {
    if (url.includes('memoire.yml')) return { workflow_runs: [run('success', 2, memH)] };
    if (url.includes('sauvegarde.yml')) return { workflow_runs: [run('success', 3, copieH)] };
    if (url.includes('/actions/runs/3/jobs')) return { jobs: [{ steps: [{ name: 'Copier les tables', conclusion: 'success' }] }] };
    return faux()(url);
  };
  const base = baseMemoire();
  base.kv.set('tri:nuit', nuitOk);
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
  memH = 1; copieH = 2;
  for (let i = 7; i < 10; i++) await surveillerRobots(o(i));
  assert.deepEqual(retablis.sort(), ['Copie de la sauvegarde', 'Mémoire et robots de nuit']);
  // un échec ordinaire (le robot tourne) reste prévenu par le robot lui-même, pas en double ici
  const b2 = baseMemoire(); b2.kv.set('tri:nuit', nuitOk);
  const a2 = [];
  await surveillerRobots({ base: b2, gh: faux({ memoire: 'failure' }), alerter: async (x) => { a2.push(x.robot); }, retablir: async () => {}, maintenant: T0 });
  assert.deepEqual(a2, []);
  // alerte pas donnée : « inconnu », retentée au passage suivant
  const b3 = baseMemoire(); b3.kv.set('tri:nuit', nuitOk); memH = 9;
  let n = 0;
  const e3 = await surveillerRobots({ base: b3, gh, alerter: async () => { n++; throw new Error('journal injoignable'); }, retablir: async () => {}, maintenant: T0 });
  assert.equal(e3.robots.find((r) => r.id === 'memoire').etat, 'inconnu');
  await surveillerRobots({ base: b3, gh, alerter: async () => { n++; return { ok: true }; }, retablir: async () => {}, maintenant: T0 + 60e3 });
  assert.equal(n, 2);
});

test('MES4 (relecture C86, M1) : base injoignable au moment du « rétabli » : la marque reste, l’alerte se ferme au passage suivant', async () => {
  let memH = 9;
  const gh = async (url) => {
    if (url.includes('memoire.yml')) return { workflow_runs: [run('success', 2, memH)] };
    return faux()(url);
  };
  const base = baseMemoire();
  base.kv.set('tri:nuit', { quand: new Date(T0 - 2 * 3600e3).toISOString(), statut: 'Raté' });
  let panne = false;
  const retablis = [];
  const o = (i) => ({ base, gh, alerter: async () => ({ ok: true }), maintenant: T0 + i * 60e3,
    retablir: async (x) => { if (panne) throw new Error('base injoignable'); retablis.push(x.robot); return { ok: true }; } });
  await surveillerRobots(o(0)); // mémoire arrêtée et rangement de nuit raté : les deux prévenus ici
  memH = 1; base.kv.set('tri:nuit', { quand: new Date(T0).toISOString(), statut: 'OK' }); panne = true;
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

test('C144 : une carte « Rangement de nuit en panne » restée ouverte après un état « inconnu » se ferme quand le robot est vert', async () => {
  const titre = 'Robot « Rangement de nuit des mails » en panne : le faire réparer par Claude';
  const base = baseMemoire({ qg_taches: [{ id: 'p1', statut: 'ouverte', source: 'garde', titre }] });
  base.kv.set('tri:nuit', nuitOk);
  base.kv.set('robots:etat', { quand: new Date(T0 - 3600e3).toISOString(), robots: [{ id: 'nuit', etat: 'inconnu' }] });
  const retablis = [], o = { base, gh: faux(), alerter: async () => ({ ok: true }), retablir: async (x) => { retablis.push(x.robot); }, maintenant: T0 };
  await surveillerRobots(o);
  assert.deepEqual(retablis, ['Rangement de nuit des mails']);
  await base.modifier('qg_taches', 'p1', { statut: 'faite' });
  await surveillerRobots({ ...o, maintenant: T0 + 60e3 });
  assert.equal(retablis.length, 1, 'plus de carte ouverte : rien de plus');
});
