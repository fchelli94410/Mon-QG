// MES2, compteur T6 (cadrage § 5 « écran pas chargé » ; ECR2 « aucune tâche cachée » ; décision C93). Données inventées.
//  - robots/t6.mjs › compterT6 : tâches de la vue jour face aux lignes mesurées à l'écran (fonction pure, sans navigateur) ;
//  - api/_mesures.js › t6DuRobot : tout ce qui n'est pas une mesure complète du bon jour reste « non mesuré » (ok null), jamais un faux zéro ;
//  - la nuit (mesuresNuit) range T6 avec les 7 autres, 30 jours glissants ; memoire.yml passe la mesure à la route des mesures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compterT6, mesurerT6, TAILLES_T6 } from '../robots/t6.mjs';
import { t6DuRobot, T6_SANS, mesuresNuit, lireMesures } from '../api/_mesures.js';
import { baseMemoire } from '../api/_coeur/base.js';

const J = '2026-12-10';
const taille = (taches, cachees = 0, coupees = 0) => ({ taches, cachees, coupees, titres_replies: 0 });
const mesure = (p = {}) => ({ jour: J, ecran: '390x844', par_taille: { 100: taille(5), 150: taille(5), 200: taille(5), ...p } });

test('T6 : compterT6 compte les tâches absentes, invisibles (même dépliées) et qui sortent de l’écran', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'e'];
  const lignes = [
    { id: 'a', visible: true, entiere: true },
    { id: 'b', visible: false, entiere: false }, // repliée sans bouton : cachée
    { id: 'c', visible: true, entiere: false }, // sort à droite : coupée
    { id: 'd', visible: true, entiere: true, titreReplie: true }, // titre sur 2 lignes, se lit en touchant (ECR9) : pas dans T6
    { id: 'z', visible: true, entiere: true } // ligne qui n'est pas dans la vue : ignorée
  ];
  assert.deepEqual(compterT6(ids, lignes), { taches: 5, cachees: 2, coupees: 1, titres_replies: 1 }, 'e absente de l’écran, comptée une fois');
  assert.deepEqual(compterT6([], lignes), { taches: 0, cachees: 0, coupees: 0, titres_replies: 0 });
  assert.deepEqual(compterT6([1, 2], [{ id: '1', visible: true, entiere: true }, { id: '2', visible: true, entiere: true }]), { taches: 2, cachees: 0, coupees: 0, titres_replies: 0 }, 'ids numériques ou textes');
  assert.deepEqual(TAILLES_T6, [100, 150, 200], 'ECR2 : 100, 150 et 200 %');
});

test('T6 : t6DuRobot ne donne jamais un faux vert', () => {
  const nul = (r) => { assert.equal(r.valeur, null); assert.equal(r.ok, null); return r.detail.mesure; };
  assert.equal(nul(t6DuRobot(null, J)), T6_SANS);
  assert.equal(nul(t6DuRobot('', J)), T6_SANS);
  assert.match(nul(t6DuRobot('{pas du json', J)), /illisible/);
  assert.match(nul(t6DuRobot(JSON.stringify({ erreur: 'secret ROBOT_LECTURE absent du robot GitHub : accueil pas ouvert' }), J)), /ROBOT_LECTURE absent/);
  assert.match(nul(t6DuRobot({ ...mesure(), jour: '2026-12-09' }, J)), /autre jour/);
  assert.match(nul(t6DuRobot({ jour: J, par_taille: { 100: taille(5), 200: taille(5) } }, J)), /incomplète/, '150 % manquant');
  assert.match(nul(t6DuRobot(mesure({ 200: { taches: 5, cachees: -1, coupees: 0 } }), J)), /incomplète/);
  assert.match(nul(t6DuRobot(mesure({ 200: { taches: 2, cachees: 2, coupees: 1 } }), J)), /incomplète/, 'plus de cachées que de tâches');
  assert.match(nul(t6DuRobot(mesure({ 100: taille(0), 150: taille(0), 200: taille(0) }), J)), /aucune tâche/, '0 tâche : rien à mesurer, pas un vert');
  const vert = t6DuRobot(JSON.stringify(mesure()), J);
  assert.equal(vert.valeur, 0); assert.equal(vert.ok, true);
  assert.deepEqual(vert.detail.par_taille['200'], taille(5));
  const rouge = t6DuRobot(mesure({ 150: taille(5, 0, 1), 200: taille(5, 2, 1) }), J);
  assert.equal(rouge.valeur, 3, 'la pire taille (200 % : 2 cachées + 1 coupée)'); assert.equal(rouge.ok, false);
});

test('T6 : sans secret, le robot n’ouvre rien et le dit (aucun navigateur lancé)', async () => {
  const r = await mesurerT6({ secret: '' });
  assert.match(r.erreur, /ROBOT_LECTURE absent/);
  assert.equal(nul(t6DuRobot(r, J)), r.erreur);
  function nul(x) { assert.equal(x.ok, null); return x.detail.mesure; }
});

test('T6 : la nuit le range avec les autres compteurs, 30 jours glissants, lisible par Claude', async () => {
  const base = baseMemoire({});
  const nuit = (jour, t6) => mesuresNuit({ base, maintenant: Date.parse(`${jour}T21:00:00Z`), t6 });
  await nuit('2026-12-08', JSON.stringify({ ...mesure(), jour: '2026-12-08' }));
  await nuit('2026-12-09', JSON.stringify({ ...mesure({ 200: taille(5, 1) }), jour: '2026-12-09' }));
  await nuit(J, undefined);
  const jours = base.kv.get('mesures:jours').jours;
  assert.equal(jours['2026-12-08'].T6.ok, true);
  assert.equal(jours['2026-12-09'].T6.ok, false);
  assert.equal(jours[J].T6.ok, null);
  const lu = await lireMesures(base);
  assert.deepEqual(lu.criteres.T6, { jours_rates: ['2026-12-09'], jours_non_mesures: 1 });
});

test('T6 : branché dans memoire.yml (dernier passage, lecture seule, sans faire échouer la mémoire) et dans la route', () => {
  const yml = readFileSync(new URL('../.github/workflows/memoire.yml', import.meta.url), 'utf8');
  const etape = yml.slice(yml.indexOf('- name: T6'), yml.indexOf('- name: Compteurs de la nuit'));
  assert.ok(etape.includes("if: steps.heure.outputs.dernier == 'oui'"), 'seulement au dernier passage du jour');
  assert.ok(etape.includes('continue-on-error: true'), 'une panne de T6 ne fait pas échouer la mémoire');
  assert.ok(etape.includes('ROBOT_LECTURE: ${{ secrets.ROBOT_LECTURE }}') && etape.includes('node t6.mjs'));
  assert.ok(/if \[ -z "\$ROBOT_LECTURE" \]/.test(etape), 'sans secret : rien installé, raison écrite');
  assert.ok(yml.includes('--data-urlencode "t6=$T6"'), 'la mesure part par la route des mesures');
  const home = readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.ok(home.includes("mesuresServeur({ t6: u.get('t6') })"));
  const robot = readFileSync(new URL('../robots/t6.mjs', import.meta.url), 'utf8');
  assert.ok(robot.includes("req.method() !== 'GET' && req.method() !== 'HEAD') return route.abort()"), 'toute écriture coupée');
  assert.ok(/\\\/api\\\/tri\\b/.test(robot), 'le tri des mails jamais lancé');
  assert.ok(!/console\.log\([^)]*titre/.test(robot), 'aucun titre dans le journal de GitHub');
});
