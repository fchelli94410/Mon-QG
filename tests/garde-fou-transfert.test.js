// Lot arret-sauvegarde-1 (24/12/2026) : la sauvegarde s'arrête avant la limite gratuite de Supabase. Tailles et dates inventées,
// faux GitHub et faux relais derrière un vrai serveur ; les plafonds sont ceux de config/transfert.json.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { cycle, decider, passagesDe, reglages, totalOctets } from '../scripts/garde-fou.mjs';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const config = JSON.parse(lire('config/transfert.json')), r = reglages(config), MO = 1e6;
const T = (/** @type {string} */ s) => Date.parse(s);
/** @param {string} quand @param {any} [o] @param {[string, number, boolean?][]} [faits] */
const juger = (quand, o = {}, faits = []) => decider({ maintenant: T(quand), nuit: false, complete: false, r, passages: faits.map(([le, mo, nuit = false]) => ({ le: T(le), octets: mo * MO, nuit })), ...o });
const NUIT = { nuit: true }, PLEIN = { complete: true };

test('plafonds : une nuit et une complète par jour ; un cycle normal tient ; la moitié de l’offre reste à l’appli', () => {
  assert.ok(r.nuit_mo + r.complete_mo <= r.jour_mo);
  assert.ok(26 * r.nuit_mo + 5 * r.complete_mo <= r.cycle_mo);
  assert.ok(r.cycle_mo <= config.supabase.limite_mo / 2);
  for (const faux of [null, {}, { supabase: { premier_jour_du_cycle: 11 } }, { supabase: { ...config.supabase, sauvegarde: { ...config.supabase.sauvegarde, cycle_mo: '1800' } } }, { supabase: { ...config.supabase, premier_jour_du_cycle: 31 } }]) assert.throws(() => reglages(faux), /transfert\.json/);
});

test('cycle : du 11 au 11, en jours UTC, fin d’année et mois de 28 jours compris', () => {
  const c = (/** @type {string} */ t) => { const x = cycle(T(t), 11); return [x.debut, x.fin].map((d) => new Date(d).toISOString().slice(0, 10)); };
  assert.deepEqual(c('2027-01-10T23:59:59Z'), ['2026-12-11', '2027-01-11']);
  assert.deepEqual(c('2027-01-11T00:00:00Z'), ['2027-01-11', '2027-02-11']);
  assert.deepEqual(c('2027-03-01T05:00:00Z'), ['2027-02-11', '2027-03-11']);
  assert.deepEqual(c('2027-01-31T05:00:00Z'), ['2027-01-11', '2027-02-11']);
});

test('jour : nuit puis une complète à la main = oui ; une deuxième = non ; la nuit suivante passe', () => {
  const nuit = /** @type {[string, number, boolean]} */ (['2027-01-13T01:45:00Z', 31, true]);
  assert.equal(juger('2027-01-13T01:41:00Z', NUIT).ok, true);
  assert.equal(juger('2027-01-13T10:00:00Z', PLEIN, [nuit]).ok, true);
  const non = juger('2027-01-13T18:00:00Z', PLEIN, [nuit, ['2027-01-13T10:30:00Z', 101]]);
  assert.deepEqual([non.ok, non.raison], [false, 'plafond du jour']);
  assert.equal(juger('2027-01-14T01:41:00Z', NUIT, [nuit, ['2027-01-13T10:30:00Z', 101], ['2027-01-13T23:50:00Z', 101]]).ok, true);
});

test('à la main avant la nuit : sa place est gardée ; le dimanche, refus ; la nuit passe toujours, même en retard ou relancée', () => {
  assert.equal(juger('2027-01-13T00:20:00Z', PLEIN).ok, true, 'mercredi : 110 + 42 sur 155');
  assert.equal(juger('2027-01-13T00:40:00Z', {}, [['2027-01-13T00:30:00Z', 101]]).ok, false);
  assert.equal(juger('2027-01-17T00:20:00Z', PLEIN).ok, false, 'dimanche : la complète de la nuit n’est pas passée');
  assert.equal(juger('2027-01-17T14:00:00Z', PLEIN).ok, true, 'dimanche après-midi : la nuit n’est jamais venue, on rattrape');
  assert.equal(juger('2027-01-17T05:00:00Z', { ...NUIT, ...PLEIN }, [['2027-01-17T00:30:00Z', 101], ['2027-01-17T01:50:00Z', 101, true]]).ok, true);
});

test('« Re-run » d’une nuit = passage à la main : plafond du jour et place des nuits suivantes ; « comparer » compte une nuit de plus', () => {
  const re = { nuit: false, relance: true };
  assert.equal(juger('2027-01-13T02:30:00Z', re, [['2027-01-13T01:50:00Z', 20, true]]).ok, true);
  assert.equal(juger('2027-01-17T02:30:00Z', { ...re, ...PLEIN }).ok, true, 'dimanche, premier essai mort sans rien prendre : pas de place gardée pour elle-même');
  assert.equal(juger('2027-01-13T09:00:00Z', re, [['2027-01-13T01:50:00Z', 31, true], ['2027-01-13T03:00:00Z', 90, true]]).ok, false);
  assert.equal(juger('2027-01-13T10:00:00Z', { comparer: true }).prevu, 2 * r.nuit_mo * MO);
});

test('cycle : les passages à la main s’arrêtent avant de prendre la place des nuits ; toutes les nuits passent ; vraiment plein = non', () => {
  /** @type {[string, number, boolean?][]} */ const faits = [];
  let refus = 0;
  for (let j = T('2027-01-11T00:00:00Z'); j < T('2027-02-11T00:00:00Z'); j += 86_400_000) {
    const jour = new Date(j).toISOString().slice(0, 10), complete = new Date(j).getUTCDay() === 0;
    assert.equal(juger(`${jour}T01:41:00Z`, { nuit: true, complete }, faits).ok, true, jour);
    faits.push([`${jour}T01:50:00Z`, complete ? r.complete_mo : r.nuit_mo, true]);
    if (juger(`${jour}T15:00:00Z`, PLEIN, faits).ok) faits.push([`${jour}T15:30:00Z`, r.complete_mo]); else refus++;
  }
  assert.ok(refus > 20, String(refus));
  assert.ok(faits.reduce((s, f) => s + f[1], 0) <= r.cycle_mo);
  const plein = juger('2027-01-20T01:41:00Z', NUIT, [['2027-01-12T10:00:00Z', r.cycle_mo - 10]]);
  assert.deepEqual([plein.ok, plein.raison], [false, 'plafond du cycle']);
  assert.equal(juger('2027-01-20T01:41:00Z', NUIT, [['2027-01-10T23:59:00Z', r.cycle_mo]]).ok, true, 'cycle d’avant : ne compte plus');
});

const piece = (/** @type {number} */ id, /** @type {string} */ name, /** @type {any} */ w = {}, created_at = '2027-01-13T01:50:00Z') => ({ id, name, created_at, expired: false, workflow_run: { head_branch: 'main', repository_id: 1, head_repository_id: 1, ...w } });
test('pièces jointes : seules celles de main de ce dépôt comptent ; les deux essais d’un passage comptent, pas deux fois la même', () => {
  const l = [piece(1, 'transfert-supabase-30000000-nuit-1'), piece(1, 'transfert-supabase-30000000-nuit-1'), piece(2, 'transfert-supabase-5000000-nuit-2'), piece(3, 'transfert-supabase-9-main-1', { head_repository_id: 2 }),
    piece(4, 'transfert-supabase-9-main-1', { head_branch: 'recette' }), piece(5, 'transfert-supabase--9-main-1'), piece(6, 'transfert-supabase-1e9-main-1'), piece(7, 'sauvegarde-12'), piece(8, 'transfert-supabase-9-main-1', {}, ''), { id: 9, name: 'transfert-supabase-9-main-1' }];
  assert.deepEqual(passagesDe(l).map((p) => [p.octets, p.nuit]), [[30000000, true], [5000000, true]]);
  assert.equal(totalOctets('page qg_etat 12\ncompte qg_etat 3\n'), 15);
  for (const abime of ['', '\n', 'page qg_etat 12\npage qg_etat', 'page qg_etat 1.5\n']) assert.equal(totalOctets(abime), null, abime);
});

// ---------- Le vrai programme, avec un faux GitHub et un faux relais ----------
/** @type {any} */ let serveur; let port = 0, dossier = '';
/** @type {{ liste: any[], muet: boolean, relais: number, couper: boolean }} */ const faux = { liste: [], muet: false, relais: 0, couper: false };
before(async () => {
  serveur = createServer((req, res) => {
    const u = new URL(req.url || '', 'http://x');
    if (u.pathname === '/jeton') return res.end('{"value":"j"}');
    if (u.pathname.endsWith('/actions/artifacts')) {
      if (faux.muet) { res.writeHead(502); return res.end('panne'); }
      const p = Number(u.searchParams.get('page')); return res.end(JSON.stringify({ total_count: faux.liste.length, artifacts: faux.liste.slice((p - 1) * 100, p * 100) }));
    }
    faux.relais++;
    if (faux.couper) { res.writeHead(200, { 'content-length': '5000' }); res.write('x'.repeat(1000)); setTimeout(() => res.destroy(), 30); return; }
    res.end(JSON.stringify({ lignes: [{ id: 'a' }], total: 1 }));
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null))); port = serveur.address().port;
});
after(() => serveur.close());
beforeEach(() => { Object.assign(faux, { liste: [], muet: false, relais: 0, couper: false }); dossier = mkdtempSync(tmpdir() + '/gf-'); });
/** @param {string[]} commande @param {Record<string, string>} [plus] @returns {Promise<{ code: number, texte: string }>} */
const lancer = (commande, plus = {}) => new Promise((ok) => execFile(process.execPath, commande, { env: { PATH: process.env.PATH, GARDE_FOU: dossier + '/accord.json', OCTETS: dossier + '/octets.txt', GITHUB_OUTPUT: dossier + '/sortie', GITHUB_API_URL: `http://127.0.0.1:${port}`,
  GITHUB_REPOSITORY: 'x/y', GH_TOKEN: 't', GITHUB_EVENT_NAME: 'schedule', GITHUB_RUN_ATTEMPT: '1', LIRE_PAUSE: '0', QG_RELAIS: `http://127.0.0.1:${port}/`, ACTIONS_ID_TOKEN_REQUEST_URL: `http://127.0.0.1:${port}/jeton?v=1`, MAINTENANT: String(T('2027-01-13T10:00:00Z') / 1000), ...plus } },
(e, sortie, erreurs) => ok({ code: e ? Number(e.code) : 0, texte: sortie + erreurs })));
const debut = (plus = {}) => lancer(['scripts/garde-fou.mjs', 'debut'], plus), fin = (plus = {}) => lancer(['scripts/garde-fou.mjs', 'fin'], plus);
const copier = (plus = {}) => lancer(['scripts/lire-base.mjs', '--data-urlencode', 'op=garde', '--data-urlencode', 'quoi=sauvegarde', '--data-urlencode', 'table=qg_taches', '--data-urlencode', 'apres='], plus);
const MAIN = { GITHUB_EVENT_NAME: 'workflow_dispatch', COMPLETE: 'true' };

test('LA PREUVE DE L’ARRÊT : jour plein = rouge au début, puis plus un seul appel au relais, même des étapes « always() »', async () => {
  faux.liste = [...Array.from({ length: 150 }, (_, i) => piece(1000 + i, 'causes-x')), piece(1, 'transfert-supabase-31000000-nuit-1'), piece(2, 'transfert-supabase-101000000-main-1', {}, '2027-01-13T08:00:00Z')];
  const d = await debut(MAIN);
  assert.equal(d.code, 1); assert.match(d.texte, /::error::garde-fou : sauvegarde refusée avant de lire quoi que ce soit \(plafond du jour/); assert.match(d.texte, /132\.0 Mo pris ce jour/, 'la 2e page est lue');
  const c = await copier();
  assert.equal(c.code, 1); assert.match(c.texte, /pas d'accord du garde-fou, appel non fait/); assert.equal(faux.relais, 0);
  const f = await fin(); assert.equal(f.code, 0); assert.ok(!existsSync(dossier + '/sortie'), 'rien lu : pas de pièce jointe');
});

test('passage normal : accord, copie, octets du passage dans le nom ; sans GARDE_FOU, lire-base.mjs marche comme avant', async () => {
  assert.equal((await debut()).code, 0);
  assert.equal((await copier()).code, 0); assert.equal(faux.relais, 1);
  const pris = totalOctets(readFileSync(dossier + '/octets.txt', 'utf8'));
  assert.equal((await fin({ GITHUB_RUN_ATTEMPT: '2' })).code, 0);
  assert.equal(readFileSync(dossier + '/sortie', 'utf8'), `nom=transfert-supabase-${pris}-nuit-2\n`); assert.ok(pris && pris > 0);
  assert.equal(passagesDe([piece(1, `transfert-supabase-${pris}-nuit-2`)]).length, 1, 'le nom écrit est relu');
  dossier = mkdtempSync(tmpdir() + '/gf-');
  assert.equal((await copier({ GARDE_FOU: '' })).code, 0);
});

test('liste GitHub muette : la nuit part, averti ; un passage à la main est refusé', async () => {
  faux.muet = true;
  const n = await debut(); assert.equal(n.code, 0); assert.match(n.texte, /::warning::garde-fou : total déjà pris illisible/);
  dossier = mkdtempSync(tmpdir() + '/gf-');
  assert.equal((await debut(MAIN)).code, 1); assert.ok(!existsSync(dossier + '/accord.json'));
});

test('réponse coupée : ce qui est arrivé est compté, à chaque essai', async () => {
  await debut(); faux.couper = true;
  assert.equal((await copier()).code, 1); assert.equal(faux.relais, 6);
  assert.equal(totalOctets(readFileSync(dossier + '/octets.txt', 'utf8')), 6000);
});

test('fin : plus gros que prévu = rouge mais compté ; compte abîmé = rouge, taille prévue ; voie mon-qg = taille prévue', async () => {
  await debut();
  writeFileSync(dossier + '/octets.txt', 'page qg_etat 130000000\n');
  let f = await fin(); assert.equal(f.code, 1); assert.match(f.texte, /plus que sa taille prévue/); assert.match(readFileSync(dossier + '/sortie', 'utf8'), /-130000000-nuit-1/);
  writeFileSync(dossier + '/octets.txt', ''); writeFileSync(dossier + '/sortie', '');
  f = await fin(); assert.equal(f.code, 1); assert.match(f.texte, /compte des octets illisible/); assert.match(readFileSync(dossier + '/sortie', 'utf8'), new RegExp(`-${r.nuit_mo * MO}-nuit-1`));
  f = await fin({ VOIE: 'mon-qg' }); assert.equal(f.code, 0, f.texte);
  writeFileSync(dossier + '/sortie', ''); f = await fin({ COPIE: 'skipped' }); assert.equal(f.code, 0); assert.match(f.texte, /arrêté avant la copie/); assert.equal(readFileSync(dossier + '/sortie', 'utf8'), '', 'accord, puis panne avant la copie : rien n’est compté');
});

test('dimanche après l’export : une copie ordinaire de plus tient, un second export, une seconde copie ou « comparer » non ; avant la nuit, sa place reste gardée', () => {
  const nuit = /** @type {[string, number, boolean]} */ (['2026-12-27T02:05:00Z', 101, true]), quand = '2026-12-27T08:30:00Z';
  assert.equal(juger(quand, {}, [nuit]).ok, true);
  for (const o of [{ complete: true }, { comparer: true }]) assert.equal(juger(quand, o, [nuit]).raison, 'plafond du jour');
  assert.equal(juger('2026-12-27T10:00:00Z', {}, [nuit, ['2026-12-27T08:40:00Z', 31]]).raison, 'plafond du jour');
  assert.equal(juger('2026-12-27T00:30:00Z').ok, true); assert.equal(juger('2026-12-27T00:30:00Z', {}, [['2026-12-27T00:10:00Z', 31]]).raison, 'plafond du jour');
});

test('le vrai départ : relance d’une nuit refusée quand le jour est plein ; comparer ajouté au compte', async () => {
  faux.liste = [piece(1, 'transfert-supabase-130000000-nuit-1')];
  assert.equal((await debut({ GITHUB_RUN_ATTEMPT: '2' })).code, 1); assert.equal((await debut()).code, 0);
  dossier = mkdtempSync(tmpdir() + '/gf-'); faux.liste = [];
  assert.equal((await debut({ ...MAIN, COMPLETE: 'false', COMPARER: 'true' })).code, 0);
  writeFileSync(dossier + '/octets.txt', 'page qg_etat 30000000\n'); assert.equal((await fin()).code, 0);
  assert.equal(readFileSync(dossier + '/sortie', 'utf8'), `nom=transfert-supabase-${30 * MO + r.nuit_mo * MO}-main-1\n`);
});

test('robot : décision après le jour et avant toute lecture, « complète » = dimanche, export ou allègement ; compte à la fin, gardé un cycle', () => {
  const y = lire('.github/workflows/sauvegarde.yml'), ou = (/** @type {string} */ t) => { const i = y.indexOf(t); assert.ok(i > 0, t); return i; };
  assert.ok(ou('id: jour') < ou('garde-fou.mjs debut') && ou('garde-fou.mjs debut') < ou('retrait-mails.mjs --citations') && ou('retrait-mails.mjs --citations') < ou('id: copie'));
  assert.match(y, /^ {6}GARDE_FOU: \$\{\{ github\.workspace \}\}\/garde-fou\.json/m, 'au niveau du job : vaut aussi si l’étape a planté');
  assert.match(y, /COMPARER: \$\{\{ inputs\.comparer \}\}/); assert.match(y, /COPIE: \$\{\{ steps\.copie\.outcome \}\}/);
  assert.match(y, /COMPLETE: \$\{\{ steps\.jour\.outputs\.dimanche == '1' \|\| inputs\.export \|\| inputs\.allegement \}\}/);
  assert.match(y, /if: always\(\) && steps\.copie\.outcome != 'skipped'\n\s+run: \|\n\s+\$LIRE .*quoi=definitions/);
  assert.match(y.slice(ou('id: compte')), /if: always\(\)[\s\S]*garde-fou\.mjs fin[\s\S]*steps\.compte\.outputs\.nom != ''[\s\S]*if-no-files-found: error\n\s+retention-days: 35/);
  assert.ok(ou('t += $NF') < ou('id: compte'));
  assert.match(lire('.github/workflows/surveillance.yml'), /'Sauvegarde de la base'/, 'rouge = alerte');
});
