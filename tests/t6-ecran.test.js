// MES2, compteur T6 (cadrage § 5 « écran pas chargé » ; ECR2 « aucune tâche cachée » ; décision C93). Données inventées.
//  - robots/t6.mjs › compterT6 et etatLigne : comptage pur ; une ligne coupée par un cadre, couverte par un calque ou un clip-path
//    est CACHÉE (relecture G1) ; au navigateur (si Playwright est là), les 3 cas de la relecture sont refaits avec releverLignes ;
//  - api/_mesures.js › t6DuRobot et noterT6 : jamais un faux vert, le jour vient du robot, une mesure n'est jamais réécrite en
//    « non mesuré » (ni par noterT6 ni par les compteurs de la nuit) ;
//  - api/_coeur/api.js › lireVue lecture : la vue du robot n'écrit rien (ni tri ni planifier des questions) ;
//  - api/_home_ops.js : ops vue-jour-lecture et mesures-nuit réservées aux robots GitHub ; memoire.yml : job ecran-t6 après les compteurs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { compterT6, etatLigne, releverLignes, mesurerT6, TAILLES_T6 } from '../robots/t6.mjs';
import { t6DuRobot, T6_SANS, mesuresNuit, lireMesures, noterT6, jourMesure } from '../api/_mesures.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { opRobot, OPS_ROBOTS } from '../api/_home_ops.js';

process.env.TEST_SANS_RESEAU = '1';
const J = '2026-12-10';
const taille = (taches, cachees = 0, coupees = 0) => ({ taches, cachees, coupees, titres_replies: 0 });
const mesure = (p = {}, jour = J) => ({ jour, ecran: '390x844', par_taille: { 100: taille(5), 150: taille(5), 200: taille(5), ...p } });
const nul = (r) => { assert.equal(r.valeur, null); assert.equal(r.ok, null); return r.detail.mesure; };

test('T6 : compterT6 compte les tâches absentes, invisibles (même dépliées) et qui sortent de l’écran', () => {
  const lignes = [
    { id: 'a', visible: true, entiere: true }, { id: 'b', visible: false, entiere: false }, { id: 'c', visible: true, entiere: false },
    { id: 'd', visible: true, entiere: true, titreReplie: true }, { id: 'z', visible: true, entiere: true }
  ];
  assert.deepEqual(compterT6(['a', 'b', 'c', 'd', 'e', 'e'], lignes), { taches: 5, cachees: 2, coupees: 1, titres_replies: 1 }, 'e absente, comptée une fois');
  assert.deepEqual(compterT6([1, 2], [{ id: '1', visible: true, entiere: true }, { id: '2', visible: true, entiere: true }]), { taches: 2, cachees: 0, coupees: 0, titres_replies: 0 });
  assert.deepEqual(TAILLES_T6, [100, 150, 200], 'ECR2 : 100, 150 et 200 %');
});

test('T6 (G1) : etatLigne ne dit jamais « visible » pour une ligne coupée par un cadre, sous un calque ou sous un clip-path', () => {
  const fen = { l: 0, t: 0, r: 390, b: 844 }, titre = { r: 300, sw: 200, cw: 200, sh: 40, ch: 40 };
  const ligne = (o) => ({ id: 'x', montre: true, rect: { l: 8, t: 400, r: 382, b: 440 }, cadres: [fen], touche: true, toucheTitre: true, titre, ...o });
  assert.deepEqual(etatLigne(ligne({})), { id: 'x', visible: true, entiere: true, titreReplie: false });
  // 1) cadre max-height + overflow:hidden : la ligne est sous le bas du cadre
  assert.equal(etatLigne(ligne({ cadres: [fen, { l: 8, t: 8, r: 382, b: 208 }] })).visible, false);
  // 1 bis) à cheval sur le bas du cadre : visible mais coupée
  assert.deepEqual(etatLigne(ligne({ cadres: [fen, { l: 8, t: 8, r: 382, b: 420 }] })), { id: 'x', visible: true, entiere: false, titreReplie: false });
  // 2) calque fixe par-dessus : le centre ne tombe pas sur la ligne
  assert.equal(etatLigne(ligne({ touche: false, toucheTitre: false })).visible, false);
  assert.equal(etatLigne(ligne({ toucheTitre: false })).visible, false, 'titre couvert : la tâche ne se lit pas');
  // 3) clip-path : même chose (le point au centre ne touche pas la ligne)
  assert.equal(etatLigne(ligne({ touche: false })).visible, false);
  // parent caché, transparent ou sans titre
  assert.equal(etatLigne(ligne({ montre: false })).visible, false);
  assert.equal(etatLigne(ligne({ titre: null })).visible, false);
  assert.equal(etatLigne(null).visible, false);
  // déborde à droite : coupée
  assert.equal(etatLigne(ligne({ rect: { l: 300, t: 400, r: 690, b: 440 } })).entiere, false);
  assert.equal(etatLigne(ligne({ titre: { ...titre, sh: 80 } })).titreReplie, true);
});

// Les 3 cas de la relecture (mes2check/clip.mjs), dans un vrai Chromium si Playwright est là (NODE_PATH accepté). Le navigateur
// tourne dans un processus à part, fermé par process.exit : sous Windows, browser.close() peut ne jamais rendre la main.
let pw = false;
try { createRequire(import.meta.url).resolve('playwright'); pw = true; } catch { /* absent : cas sautés, la version pure ci-dessus reste */ }
test('T6 (G1) au navigateur : cadre overflow:hidden, calque fixe et clip-path comptent comme cachés', { skip: !pw && 'Playwright absent' }, () => {
  const robot = new URL('../robots/t6.mjs', import.meta.url).href;
  const code = `
    import { createRequire } from 'node:module';
    const { compterT6, etatLigne, releverLignes } = await import(${JSON.stringify(robot)});
    const pw = createRequire(new URL(${JSON.stringify(robot)}))('playwright');
    const lis = Array.from({ length: 12 }, (_, i) => '<li class="tache" data-id="t' + i + '"><span class="corps"><span class="t">Tâche ' + i + '</span></span></li>').join('');
    const ids = Array.from({ length: 12 }, (_, i) => 't' + i);
    const cas = {
      normal: '<div class="a4"><ul class="afaire-liste">' + lis + '</ul></div>',
      clip_overflow_hidden: '<div class="a4"><div class="carte" style="max-height:200px;overflow:hidden"><ul class="afaire-liste" style="margin:0">' + lis + '</ul></div></div>',
      sous_le_plus_fixe: '<div class="a4"><ul class="afaire-liste">' + lis + '</ul></div><div style="position:fixed;inset:0;background:#fff"></div>',
      clip_path: '<div class="a4"><ul class="afaire-liste" style="clip-path:inset(0 0 90% 0)">' + lis + '</ul></div>'
    };
    const b = await pw.chromium.launch(), r = {};
    for (const [nom, html] of Object.entries(cas)) {
      const p = await b.newPage({ viewport: { width: 390, height: 844 } });
      await p.setContent('<style>.t{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}li{height:40px}</style>' + html);
      r[nom] = compterT6(ids, (await p.evaluate(releverLignes)).map(etatLigne)).cachees;
    }
    console.log('RESULTAT ' + JSON.stringify(r));
    process.exit(0);`;
  const s = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 90000, env: process.env });
  const ligne = String(s.stdout || '').split('\n').find((l) => l.startsWith('RESULTAT '));
  assert.ok(ligne, 'navigateur : ' + String(s.stderr || '').slice(0, 300));
  assert.deepEqual(JSON.parse(ligne.slice(9)), { normal: 0, clip_overflow_hidden: 7, sous_le_plus_fixe: 12, clip_path: 11 });
});

test('T6 : t6DuRobot ne donne jamais un faux vert', () => {
  assert.equal(nul(t6DuRobot(null, J)), T6_SANS);
  assert.match(nul(t6DuRobot('{pas du json', J)), /illisible/);
  assert.match(nul(t6DuRobot({ erreur: 'jeton GitHub absent : accueil pas ouvert' }, J)), /jeton GitHub absent/);
  assert.match(nul(t6DuRobot(mesure({}, '2026-12-09'), J)), /autre jour/);
  assert.match(nul(t6DuRobot({ jour: J, par_taille: { 100: taille(5), 200: taille(5) } }, J)), /incomplète/, '150 % manquant');
  assert.match(nul(t6DuRobot(mesure({ 200: { taches: 5, cachees: -1, coupees: 0 } }), J)), /incomplète/);
  assert.match(nul(t6DuRobot(mesure({ 200: { taches: 2, cachees: 2, coupees: 1 } }), J)), /incomplète/);
  assert.match(nul(t6DuRobot(mesure({ 100: taille(0), 150: taille(0), 200: taille(0) }), J)), /aucune tâche/, '0 tâche : rien à mesurer');
  const vert = t6DuRobot(JSON.stringify(mesure()), J);
  assert.equal(vert.valeur, 0); assert.equal(vert.ok, true);
  const rouge = t6DuRobot(mesure({ 150: taille(5, 0, 1), 200: taille(5, 2, 1) }), J);
  assert.equal(rouge.valeur, 3, 'la pire taille'); assert.equal(rouge.ok, false);
});

test('T6 : sans jeton GitHub ou avec une vue illisible, le robot n’ouvre rien et le dit', async () => {
  const sauve = process.env.ACTIONS_ID_TOKEN_REQUEST_URL; delete process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  try { assert.match((await mesurerT6()).erreur, /jeton GitHub absent/); } finally { if (sauve) process.env.ACTIONS_ID_TOKEN_REQUEST_URL = sauve; }
  assert.match((await mesurerT6({ lireVue: async () => ({ lignes: 'non' }) })).erreur, /illisible/);
  assert.match((await mesurerT6({ lireVue: async () => { throw new Error('503'); } })).erreur, /vue jour pas lue/);
});

test('T6 (F2) : noterT6 prend le jour du robot, ne touche pas aux autres compteurs, ne réécrit jamais une mesure en « non mesuré »', async () => {
  const base = baseMemoire({});
  const soir = (j) => Date.parse(`${j}T21:30:00Z`);
  assert.equal(jourMesure(soir(J)), J);
  await mesuresNuit({ base, maintenant: soir(J) }); // compteurs d'abord (T6 non mesuré)
  assert.equal(base.kv.get('mesures:jours').jours[J].T6.ok, null);
  const t3 = base.kv.get('mesures:jours').jours[J].T3;
  let r = await noterT6({ base, brut: JSON.stringify(mesure({ 200: taille(5, 1) })), maintenant: soir(J) });
  assert.deepEqual([r.jour, r.T6, r.valeur], [J, false, 1]);
  assert.deepEqual(base.kv.get('mesures:jours').jours[J].T3, t3, 'les autres compteurs ne bougent pas');
  r = await noterT6({ base, brut: JSON.stringify({ erreur: 'mesure d’écran impossible' }), maintenant: soir(J) });
  assert.equal(r.garde, true); assert.equal(base.kv.get('mesures:jours').jours[J].T6.ok, false, 'le rouge reste rouge');
  await mesuresNuit({ base, maintenant: soir(J) + 600e3 }); // compteurs relancés la même nuit
  assert.equal(base.kv.get('mesures:jours').jours[J].T6.ok, false, 'les compteurs gardent la mesure d’écran');
  // déposée après minuit (Paris) : le jour reste celui de la vue mesurée ; une vraie mesure remplace une vraie mesure
  r = await noterT6({ base, brut: mesure({}, J), maintenant: Date.parse('2026-12-11T00:30:00Z') });
  assert.equal(r.jour, J); assert.equal(r.T6, true);
  // jour du robot = jour mesuré − 1 (déposée le lendemain) : noté sur la veille, pas sur le jour mesuré (relecture 2, F1)
  const lendemain = soir('2026-12-11');
  assert.equal(jourMesure(lendemain), '2026-12-11');
  r = await noterT6({ base, brut: mesure({ 200: taille(5, 0, 2) }, J), maintenant: lendemain });
  assert.deepEqual([r.jour, r.T6, r.valeur], [J, false, 2]);
  assert.equal(base.kv.get('mesures:jours').jours['2026-12-11'], undefined, 'rien noté sur le jour mesuré');
  r = await noterT6({ base, brut: mesure({}, J), maintenant: lendemain });
  assert.equal(r.jour, J);
  const lu = await lireMesures(base);
  assert.equal(lu.jours.find((x) => x.jour === J).T6.ok, true);
  // jour du robot trop ancien : « autre jour », noté sur le jour mesuré
  r = await noterT6({ base, brut: mesure({}, '2026-12-01'), maintenant: soir('2026-12-11') });
  assert.equal(r.jour, '2026-12-11'); assert.equal(r.T6, null); assert.match(r.raison, /autre jour/);
});

test('T6 (M2) : la vue jour en lecture pure ne pose ni ne compte aucune question', async () => {
  const { lireVue } = await import('../api/_coeur/api.js');
  const { coeur } = await import('../api/_coeur/index.js');
  const q = { id: 'q1', statut: 'ouverte', texte: 'Le plombier inventé a-t-il répondu ?', choix: ['Oui', 'Non'], action: { type: 'decider_relance', relance: 'r1' }, contexte: {}, cree_le: '2026-12-01T08:00:00Z', posee_le: '2026-12-01' };
  const nouvelle = () => { const base = baseMemoire({ qg_taches: [{ id: 't1', statut: 'ouverte', titre: 'Tâche inventée', date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()), cree_le: '2026-12-01T08:00:00Z' }], qg_relances: [], qg_questions: [{ ...q }] }); return { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }) }; };
  const a = nouvelle();
  const ecrites = [];
  for (const k of ['modifier', 'inserer', 'etatEcrire']) { const f = a.base[k].bind(a.base); a.base[k] = async (...x) => { ecrites.push([k, x[0]]); return f(...x); }; }
  const v = await lireVue('jour', {}, a.c, { lecture: true });
  assert.deepEqual(v.lignes.map((l) => l.id), ['t1']);
  assert.deepEqual(ecrites.filter(([, t]) => t === 'qg_questions' || t === 'qg_historique'), [], 'aucune question touchée, aucune trace');
  assert.equal((await a.base.lire('qg_questions'))[0].contexte.posee_jour, undefined, 'pas comptée comme montrée (QUE5, T4)');
});

test('T6 : ops robots et job ecran-t6 de memoire.yml (après les compteurs, sans secret, sans faire échouer la mémoire)', async () => {
  assert.ok(OPS_ROBOTS.includes('vue-jour-lecture') && OPS_ROBOTS.includes('mesures-nuit'));
  const rep = () => { const r = { code: 0, corps: null }; return [r, (res, code, corps) => { r.code = code; r.corps = corps; }]; };
  let [r, send] = rep();
  await opRobot('vue-jour-lecture', { url: '/api/home?op=vue-jour-lecture' }, {}, { send, vientDeGithub: async () => false });
  assert.equal(r.code, 401, 'jeton GitHub exigé');
  [r, send] = rep(); let vu = null;
  await opRobot('vue-jour-lecture', { url: '/api/home?op=vue-jour-lecture' }, {}, { send, vientDeGithub: async () => true, lireVue: async (...x) => { vu = x; return { lignes: [] }; } });
  assert.equal(r.code, 200); assert.equal(vu[0], 'jour'); assert.deepEqual(vu[3], { lecture: true });
  [r, send] = rep(); let brut = null;
  await opRobot('mesures-nuit', { url: '/api/home?op=mesures-nuit&t6=' + encodeURIComponent('{"erreur":"x"}') }, {}, { send, vientDeGithub: async () => true, noterT6: async (b) => { brut = b; return { ok: true }; } });
  assert.equal(r.code, 200); assert.equal(brut, '{"erreur":"x"}');
  const yml = readFileSync(new URL('../.github/workflows/memoire.yml', import.meta.url), 'utf8');
  const job = yml.slice(yml.indexOf('  ecran-t6:'));
  assert.ok(yml.indexOf('  ecran-t6:') > yml.indexOf('- name: Compteurs de la nuit'), 'job après les compteurs');
  assert.ok(/needs: synchro/.test(job) && /if: always\(\)/.test(job) && /timeout-minutes: 12/.test(job), 'job à part, son propre délai');
  // coût (relecture 2, M1) : une ligne cron à elle, condition au niveau du JOB (aucune machine aux 7 autres passages)
  assert.ok(!yml.includes("- cron: '7 0-21/3 * * *'") && yml.includes("- cron: '7 21 * * *'"), 'C96 : la mémoire passe par Vercel ; une seule ligne cron, pour T6');
  assert.ok(job.includes("if: always() && (github.event_name == 'workflow_dispatch' || github.event.schedule == '7 21 * * *')"));
  assert.ok(yml.slice(yml.indexOf('  synchro:'), yml.indexOf('  ecran-t6:')).includes("if: github.event.schedule != '7 21 * * *'"), 'la ligne T6 ne relance pas la mémoire');
  assert.ok(job.includes('continue-on-error: true'));
  assert.ok(job.includes('node t6.mjs') && job.includes('--data-urlencode "op=mesures-nuit" --data-urlencode "t6=$T6"') && job.includes('::add-mask::$JWT'));
  assert.ok(!/secrets\./.test(job), 'aucun secret');
  const robot = readFileSync(new URL('../robots/t6.mjs', import.meta.url), 'utf8');
  assert.ok(robot.includes("req.method() !== 'GET' && req.method() !== 'HEAD') return route.abort()"), 'toute écriture coupée, partout');
  assert.ok(!/scrollIntoView/.test(robot), 'seule la fenêtre défile (G1)');
  assert.ok(robot.includes("'::add-mask::' + v"), 'jeton masqué');
  assert.ok(!/console\.log\([^)]*titre/.test(robot), 'aucun titre dans le journal de GitHub');
  assert.ok(!readFileSync(new URL('../api/home.js', import.meta.url), 'utf8').includes("u.get('t6')"), 'home.js gelé');
});
