// Lot reprise-1 (22/12/2026) : les robots de l'appli abandonnaient au premier raté. Leur reprise est dans un seul fichier
// (scripts/lire-qg.sh, essayé par tests/lire-qg.test.js) ; ici, les étapes des robots sont jouées pour de vrai (bash -e) avec un faux
// curl, et le pire cas de chaque tâche est compté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { alerte, retabli } from '../api/_garde.js';
import { ouvertesTechniques } from '../api/_coeur/technique.js';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { tailleBase } from '../api/_taille_base.js';
import { modeDe } from '../robots/pieces-lent.mjs';

const RACINE = new URL('../', import.meta.url).pathname;
const yml = (/** @type {string} */ f) => readFileSync(`${RACINE}.github/workflows/${f}.yml`, 'utf8');
const ROBOTS = ['bilan-nuit', 'controles-nuit', 'maintenance', 'memoire', 'pieces', 'sauvegarde', 'surveillance', 'tri-claude', 'tri-mails'];

/** Joue une étape avec de faux curl, sleep et date. `reponses` : une ligne « code HTTP, sortie de curl, corps » par appel à Mon QG (la
 * dernière est répétée). @param {string} robot @param {string} nom @param {{ reponses?: [number, number, string][], copie?: boolean, env?: Record<string, string> }} o */
function jouer(robot, nom, { reponses = [[200, 0, '{"ok":true}']], copie = true, env = {} } = {}) {
  const y = yml(robot), i = y.indexOf('- name: ' + nom); assert.ok(i > 0, nom);
  const bloc = y.slice(i), lignes = bloc.slice(bloc.indexOf('run: |\n') + 7).split('\n');
  const fin = lignes.findIndex((l) => l && !l.startsWith('          '));
  const script = lignes.slice(0, fin < 0 ? undefined : fin).map((l) => l.slice(10)).join('\n').replace(/\$\{\{[^}]*\}\}/g, 'valeur');
  const d = mkdtempSync(join(tmpdir(), 'reprise-')); mkdirSync(join(d, 'bin')); mkdirSync(join(d, 'scripts'));
  if (copie) cpSync(`${RACINE}scripts/lire-qg.sh`, join(d, 'scripts/lire-qg.sh'));
  reponses.forEach(([c, s, t], n) => writeFileSync(join(d, `r${n + 1}`), `${c}\n${s}\n${t}`));
  const outil = (/** @type {string} */ n, /** @type {string} */ c) => { writeFileSync(join(d, 'bin', n), '#!/usr/bin/env bash\n' + c); chmodSync(join(d, 'bin', n), 0o755); };
  outil('sleep', ':\n');
  outil('curl', `F=''; P=("$@"); for ((k=0;k<$#;k++)); do [ "\${P[$k]}" = -o ] && F="\${P[$((k+1))]}"; done
sortir() { if [ -n "$F" ]; then echo -n "$1" > "$F"; echo -n "$2"; else echo -n "$1"; fi; }
case "$*" in *"https://jeton"*) sortir '{"value":"jeton-valable"}' 200; exit 0;; esac
echo "$*" >> ${d}/vus; N=$(grep -c . ${d}/vus); [ -f ${d}/r$N ] || N=${reponses.length}
C=$(sed -n 1p ${d}/r$N); S=$(sed -n 2p ${d}/r$N); sortir "$(tail -n +3 ${d}/r$N)" "$C"; exit "$S"\n`);
  const r = spawnSync('bash', ['-e', '-c', script], { cwd: d, encoding: 'utf8', env: { ...process.env, PATH: `${d}/bin:${process.env.PATH}`, LIRE_PAUSE: '0', GITHUB_OUTPUT: join(d, 'sortie'), RUNNER_TEMP: d, ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x', LIEN: 'lien', ROBOT: 'Robot', ...env } });
  const lu = (/** @type {string} */ f) => { try { return readFileSync(join(d, f), 'utf8'); } catch { return ''; } };
  return { code: r.status, texte: r.stdout + r.stderr, sortie: lu('sortie').trim(), vus: lu('vus').split('\n').filter(Boolean) };
}

test('un seul fichier : dans ces robots, aucun appel direct de Mon QG, sauf le secours des étapes d’alerte', () => {
  for (const f of ROBOTS) {
    const y = yml(f), jetons = y.split('\n').filter((l) => l.includes('ACTIONS_ID_TOKEN_REQUEST_URL'));
    for (const l of jetons) assert.match(l, /^ +else JWT=/, `${f} : ${l.trim()}`);
    const directs = y.split('\n').filter((l) => /\bcurl\b.*\$JWT/.test(l));
    assert.equal(directs.length, jetons.length, f);
    for (const l of directs) assert.match(l, /"\$\{A\[@\]\}"; fi/, `${f} : ${l.trim()}`);
    assert.equal((y.match(/if \[ -f scripts\/lire-qg\.sh \]; then bash scripts\/lire-qg\.sh --ecrit --exiger-ok /g) || []).length, jetons.length, f);
  }
});

test('chaque tâche qui appelle scripts/lire-qg.sh copie d’abord le dépôt', () => {
  for (const f of ROBOTS) for (const job of yml(f).split(/\n {2}(?=[\w-]+:\n)/).slice(1)) {
    const a = job.indexOf('bash scripts/lire-qg.sh', Math.max(0, job.indexOf('\n    steps:'))); if (a < 0) continue; // un réglage « env » au-dessus des étapes n'est pas un appel
    const c = job.indexOf('uses: actions/checkout@v4'); assert.ok(c > 0 && c < a, `${f} : ${job.slice(0, 30)}`);
  }
});

test('effet double possible = « une fois » ; écritures rejouables = « écrit »', () => {
  const tout = ROBOTS.map(yml).join('\n').split('\n').filter((l) => l.includes('lire-qg.sh') && !l.trim().startsWith('#'));
  const modes = (/** @type {RegExp} */ re) => { const l = tout.filter((x) => re.test(x)); assert.ok(l.length, String(re)); return [...new Set(l.map((x) => (/--(une-fois|ecrit)/.exec(x) || [])[1] || 'lecture'))].join(); };
  for (const re of [/quoi=bilan-nuit/, /op=memoire/, /op=attentes/, /op=a-toi/, /quoi=boite&societe/, /quoi=imap/, /quoi=cibler/, /quoi=signaler/, /tri-secours-depot/, /--poste - --chemin '\/api\/home\?op=maint'/, /api\/tri\?/]) assert.equal(modes(re), 'une-fois', String(re));
  for (const re of [/quoi=controle-du-controle/, /quoi=rib/, /quoi=seance/, /quoi=robots-pc/, /quoi=mesures'/, /op=mesures-nuit/]) assert.equal(modes(re), 'ecrit', String(re));
  for (const re of [/quoi=controle&partie/, /quoi=boite'/, /quoi=definitions/, /tri-secours-liste/, /op=maint&heures/, /op=base-ecriture/]) assert.equal(modes(re), 'lecture', String(re));
});

test('mémoire : base qui refuse d’écrire = rouge avec la raison, tout de suite ; base lente ou muette = avertissement et on continue', () => {
  const etape = (/** @type {[number, number, string][]} */ reponses, copie = true) => jouer('memoire', 'La base accepte-t-elle les écritures ?', { reponses, copie });
  const seule = etape([[200, 0, '{"ok":false,"refus":"25006","message":"la base refuse"}']]);
  assert.equal(seule.code, 1); assert.match(seule.texte, /::error::la base refuse d'écrire : LECTURE SEULE \(25006\)/); assert.equal(seule.vus.length, 1);
  const plein = etape([[200, 0, '{"ok":false,"refus":"53100"}']]);
  assert.equal(plein.code, 1); assert.match(plein.texte, /DISQUE PLEIN \(53100\)/);
  const bon = etape([[200, 0, '{"ok":true}']]);
  assert.equal(bon.code, 0); assert.match(bon.texte, /écriture : oui/); assert.doesNotMatch(bon.texte, /::/);
  const passager = etape([[200, 0, '{"ok":false,"message":"écriture dans la base indisponible (503)"}'], [200, 0, '{"ok":true}']]);
  assert.equal(passager.code, 0); assert.equal(passager.vus.length, 2); assert.match(passager.texte, /écriture : oui/);
  for (const r of [etape([[200, 0, '{"ok":false,"message":"écriture dans la base indisponible (42501)"}']]), etape([[503, 0, 'x']]), etape([[200, 28, '']]), etape([[200, 0, '<html>']]), etape([[200, 0, '{"ok":true}']], false)]) {
    assert.equal(r.code, 0); assert.match(r.texte, /::warning::écriture dans la base : pas de réponse sûre/); assert.doesNotMatch(r.texte, /LECTURE SEULE|::error::/);
  }
  const y = yml('memoire');
  assert.ok(y.indexOf('La base accepte-t-elle') < y.indexOf('- name: Mettre la mémoire à jour'), 'avant toute écriture');
  assert.match(y, /- name: Compteurs de la nuit et tirage du mois\n +if: \$\{\{ !cancelled\(\) \}\}/, 'la place du disque est dite même ce jour-là');
});

test('pire cas : chaque tâche finit avant sa limite, étape d’alerte comprise', () => {
  const pire = (/** @type {string} */ f, /** @type {string} */ job, /** @type {(l: string) => number} */ fois = () => 1) => {
    const y = yml(f), j = y.slice(y.indexOf(`\n  ${job}:`) + 1), bloc = j.slice(0, (j.slice(3).search(/\n {2}[\w-]+:\n/) + 1 || j.length) + 3);
    const s = [...bloc.split('\n')].filter((l) => l.includes('bash scripts/lire-qg.sh')).map((l) => { const b = /--budget (\d+)/.exec(l); assert.ok(b, 'temps total écrit : ' + l.trim()); return Number(b[1]) * fois(l); });
    return { s: s.reduce((a, b) => a + b, 0), limite: Number(/timeout-minutes: (\d+)/.exec(bloc)?.[1]) * 60 };
  };
  // alerte OU rétabli : jamais les deux dans le même passage, d'où la seconde retirée
  let p = pire('memoire', 'synchro', (l) => (l.includes('op=memoire') ? 3 : 1)); assert.ok(p.s - 85 + 10 < p.limite, `mémoire ${p.s}`);
  p = pire('bilan-nuit', 'bilan'); assert.ok(p.s - 110 < p.limite, `bilan ${p.s}`);
  p = pire('tri-mails', 'tri'); assert.ok(p.s - 110 < p.limite, `tri ${p.s}`);
  p = pire('controles-nuit', 'prevenir'); assert.ok(p.s < p.limite);
  const societes = Object.values(JSON.parse(readFileSync(RACINE + 'config/gestion.json', 'utf8')).societes || {}).filter((/** @type {any} */ s) => s.questionBoite).length;
  p = pire('controles-nuit', 'controles', (l) => (l.includes('quoi=boite&societe') ? 2 * Math.max(1, societes) : 1)); assert.ok(p.s < p.limite, `contrôles ${p.s} pour ${p.limite}`);
});

const TRI = 'Lancer le tri';
test('tri des mails : 500 = rouge, jamais redemandé (il répondrait « déjà en cours » et cacherait la panne)', () => {
  const r = jouer('tri-mails', TRI, { reponses: [[500, 0, '{"ok":false}'], [200, 0, '{"ok":true,"fait":false}']] });
  assert.deepEqual([r.code, r.vus.length, r.sortie], [1, 1, ''], r.texte);
  assert.match(r.vus[0], /--max-time 15 .*api\/tri\?passage=robot/); assert.match(r.vus[0], /Authorization: Bearer jeton-valable/, 'D7 : la route est fermée sans jeton');
});
test('tri des mails : délai de 15 s dépassé ou « déjà en cours » = ni rouge, ni alerte fermée ; connexion refusée = redemandé', () => {
  let r = jouer('tri-mails', TRI, { reponses: [['000', 28, '']].map((x) => /** @type {any} */ (x)) }); assert.deepEqual([r.code, r.vus.length, r.sortie], [0, 1, ''], r.texte);
  r = jouer('tri-mails', TRI, { reponses: [[200, 0, '{"ok":true,"fait":false,"resume":"tri déjà en cours"}']] }); assert.deepEqual([r.code, r.sortie], [0, '']);
  r = jouer('tri-mails', TRI, { reponses: [[0, 7, ''], [200, 0, '{"ok":true,"fait":true}']] }); assert.deepEqual([r.code, r.vus.length, r.sortie], [0, 2, 'reussi=1'], r.texte);
});

const MEM = 'Mettre la mémoire à jour', DEJA = '{"ok":true,"deja_en_cours":true}', FINI = '{"ok":true,"suite":false}';
test('mémoire : un tour planté puis « déjà en cours » (verrou resté) = rouge ; une vraie mise à jour après = vert', () => {
  assert.equal(jouer('memoire', MEM, { reponses: [[500, 0, 'x'], [200, 0, DEJA]] }).code, 1);
  assert.equal(jouer('memoire', MEM, { reponses: [[200, 0, '<html>']] }).code, 1, 'illisible 3 fois : avant, vert en silence');
  assert.equal(jouer('memoire', MEM, { reponses: [[200, 0, '{"ok":false,"erreur":"x"}']] }).code, 1);
  assert.deepEqual([jouer('memoire', MEM, { reponses: [[500, 0, 'x'], [200, 0, FINI]] })].map((r) => [r.code, r.vus.length])[0], [0, 2]);
  assert.equal(jouer('memoire', MEM, { reponses: [[200, 0, FINI]] }).vus.length, 1);
  assert.equal(jouer('memoire', MEM, { reponses: [[200, 0, DEJA]] }).code, 0, 'un autre passage tourne : pas une panne');
});
test('mémoire : « à toi de faire » raté = un seul appel, avertissement ; attentes sans réponse = dit', () => {
  const r = jouer('memoire', 'Alertes « À toi de faire »', { reponses: [[500, 0, 'x'], [200, 0, '{"ok":true}']] });
  assert.deepEqual([r.code, r.vus.length], [0, 1]); assert.match(r.texte, /::warning::à toi de faire/);
  assert.match(jouer('memoire', 'Fermer les attentes réglées', { reponses: [[503, 0, 'x']] }).texte, /::warning::attentes/);
});

test('bilan de nuit : 503 une fois parti = rouge, pas de seconde notification ; connexion refusée = redemandé', () => {
  const N = 'Faire le bilan de la nuit', B = '{"ok":true,"date":"2026-12-22","bloquantes":[],"mineures":[]}';
  let r = jouer('bilan-nuit', N, { reponses: [[503, 0, 'x'], [200, 0, B]] }); assert.ok(r.code); assert.equal(r.vus.length, 1);
  r = jouer('bilan-nuit', N, { reponses: [[0, 7, ''], [200, 0, B]] }); assert.deepEqual([r.code, r.vus.length], [0, 2], r.texte);
});

test('contrôles : « ok: false » lisible reste rouge avec sa raison, sans second essai ; 500 puis bon = vert ; raison du 500 gardée', () => {
  const C = 'Contrôle de bout en bout';
  let r = jouer('controles-nuit', C, { reponses: [[200, 0, '{"ok":false,"controles":[],"rates":["écran jour"]}'], [200, 0, '{"ok":true,"controles":[]}']] });
  assert.deepEqual([r.code, r.vus.length], [1, 1]); assert.match(r.texte, /écran jour/);
  r = jouer('controles-nuit', C, { reponses: [[500, 0, '{"ok":true}'], [200, 0, '{"ok":true,"controles":[]}']] }); assert.deepEqual([r.code, r.vus.length], [0, 2], r.texte);
  r = jouer('controles-nuit', 'Contrôle du contrôle', { reponses: [[500, 0, '{"message":"base muette"}']] });
  assert.equal(r.code, 1); assert.match(r.texte, /en échec : .*HTTP 500.*base muette/); assert.doesNotMatch(r.texte, /jeton-valable/);
});

const ALERTES = /** @type {[string, string, Record<string, string>?][]} */ ([['bilan-nuit', "Alerte rouge à l'écran si le bilan a échoué"], ['tri-mails', 'Prévenir si le tri a échoué'], ['memoire', 'Prévenir l’utilisateur si la mémoire a échoué'], ['surveillance', 'Prévenir l’utilisateur'], ['controles-nuit', "Alerte rouge à l'écran si un job a échoué", { RESULTATS: 'failure' }]]);
test('alerte : redemandée sur 503 ; copie du dépôt ratée = elle part quand même par l’appel direct', () => {
  for (const [robot, nom, env] of ALERTES) {
    const a = jouer(robot, nom, { env, reponses: [[503, 0, 'x'], [200, 0, '{"ok":true}']] });
    assert.deepEqual([a.code, a.vus.length], [0, 2], `${robot} : ${a.texte}`); assert.match(a.vus[1], /quoi=alerte.*robot=/);
    const b = jouer(robot, nom, { env, copie: false });
    assert.deepEqual([b.code, b.vus.length], [0, 1], `${robot} : ${b.texte}`); assert.match(b.vus[0], /quoi=alerte.*robot=/);
    assert.equal(jouer(robot, nom, { env, reponses: [[200, 0, '{"ok":false,"message":"alerte indisponible"}']] }).code, 1, `${robot} : écrite nulle part = rouge`);
  }
});
test('« rétabli » raté = avertissement, le robot ne devient pas rouge', () => {
  for (const [robot, nom] of [['bilan-nuit', "Fermer l'alerte du bilan"], ['tri-mails', "Fermer l'alerte du tri"], ['memoire', "Fermer l'alerte de la mémoire"], ['surveillance', "Fermer l'alerte du robot"]]) for (const copie of [true, false]) {
    const r = jouer(robot, nom, { copie, reponses: [[503, copie ? 0 : 22, 'x']] });
    assert.equal(r.code, 0, `${robot} : ${r.texte}`); assert.match(r.texte, /::warning::alerte pas fermée/);
  }
});

test('maintenance : liste des erreurs illisible = « illisible », jamais 0 ; la suite tourne, puis le robot finit rouge', () => {
  const N = "Erreurs relevées dans l'appli";
  let r = jouer('maintenance', N, { env: { MODE: 'eclair' }, reponses: [[200, 0, '{"message":"rien"}']] }); assert.deepEqual([r.code, r.sortie], [0, 'nombre=illisible'], r.texte);
  r = jouer('maintenance', N, { env: { MODE: 'eclair' }, reponses: [[500, 0, 'x']] }); assert.deepEqual([r.code, r.sortie], [0, 'nombre=illisible'], r.texte);
  r = jouer('maintenance', N, { env: { MODE: 'eclair' }, reponses: [[502, 0, 'x'], [200, 0, '{"erreurs":[]}']] }); assert.equal(r.sortie, 'nombre=0');
  assert.match(yml('maintenance'), /if: always\(\) && steps\.erreurs\.outputs\.nombre == 'illisible'\n        run: exit 1\n$/);
});

test('sauvegarde : signalement raté = avertissement, la sauvegarde ne devient pas rouge', () => {
  const l = yml('sauvegarde').split('\n').find((x) => x.includes('sujet=secret-sauvegarde')) || '';
  const f = join(mkdtempSync(join(tmpdir(), 'sig-')), 'x.sh'); writeFileSync(f, l.replace('scripts/lire-qg.sh', '/dev/null'));
  const r = spawnSync('bash', ['-e', f], { encoding: 'utf8' }); assert.equal(r.status, 0); assert.match(r.stdout, /::warning::tâche « secret-sauvegarde » non créée/);
});

const neuf = () => coeur({ base: baseMemoire(), aujourdhui: () => '2026-12-22', qui: 'garde' });
test('alerte redemandée pour le même passage : une ligne au Journal, jamais zéro ; deux passages : deux', async () => {
  const c = neuf(), j = /** @type {any[]} */ ([]); let mort = true;
  const envoyer = (/** @type {string} */ lien) => alerte({ robot: 'R', lien }, { k: c, quand: '2026-12-22', noterJournal: async (/** @type {any} */ x) => { if (mort) throw new Error('coupé'); j.push(x); } });
  await envoyer('run/1'); assert.equal(j.length, 0); mort = false;
  await envoyer('run/1'); assert.equal(j.length, 1, 'premier essai mort avant le Journal : complété');
  await envoyer('run/1'); assert.equal(j.length, 1, 'redemandée : pas de doublon');
  await envoyer('run/2'); assert.equal(j.length, 2, 'autre passage');
  assert.equal((await ouvertesTechniques(c.base)).length, 1);
});
test('alerte écrite nulle part = ok: false (le robot redemande) ; un des deux suffit', async () => {
  const c = neuf(), raté = async () => { throw new Error('non'); };
  c.base.etatEcrire = raté;
  const r = /** @type {any} */ (await alerte({ robot: 'R', lien: 'run/1' }, { k: c, noterJournal: raté })); assert.equal(r.ok, false); assert.match(r.message, /indisponible/);
  assert.equal((await alerte({ robot: 'R', lien: 'run/1' }, { k: c, noterJournal: async () => {} })).ok, true);
});

test('place de la base : fermée puis rouverte = de nouveau au Journal ; tant qu’elle dure = une fois', async () => {
  const c = neuf(), j = /** @type {any[]} */ ([]);
  const dire = (/** @type {string} */ quand) => alerte({ robot: 'Place', lien: 'https://doc', detail: 'x', continu: true }, { k: c, quand, noterJournal: async (/** @type {any} */ x) => { j.push(x); } });
  await dire('2026-12-01'); await dire('2026-12-02'); assert.equal(j.length, 1);
  await retabli({ robot: 'Place' }, { k: c }); await dire('2027-03-01'); assert.equal(j.length, 2);
  assert.equal((await ouvertesTechniques(c.base)).length, 1);
});
test('tri vert sans preuve (« déjà en cours ») : la surveillance ne ferme pas son alerte à sa place', () => {
  assert.match(yml('surveillance'), /\n  retabli:\n[^\n]*\n[^\n]*\n    if: github\.event_name == 'workflow_dispatch' \|\| \(github\.event\.workflow_run\.conclusion == 'success' && github\.event\.workflow\.name != 'Tri des mails'\)\n/);
  assert.match(yml('tri-mails'), /^name: Tri des mails$/m);
  assert.match(yml('tri-mails'), /if: success\(\) && steps\.tri\.outputs\.reussi == '1'[\s\S]*quoi=retabli/, 'il la ferme lui-même');
});

test('place de la base : un raté passager est redemandé, sans ouvrir d’alerte', async () => {
  let n = 0; const vus = /** @type {string[]} */ ([]);
  const r = await tailleBase({ pause: 0, reglages: { limite_mo: 500, alerte_pct: 80 }, lire: async () => { if (++n < 3) throw new Error('métriques 503'); return 'pg_database_size_bytes 1048576'; }, alerter: async () => { vus.push('alerte'); }, retablir: async () => { vus.push('rétabli'); } });
  assert.deepEqual([r.ok, n, vus], [true, 3, ['rétabli']]);
});

// ——— lot reprise-2 : « Fiches des pièces » (pieces.yml) et voie lente (robots/qg.mjs)
const TAUX = '{"ok":true,"taux":100}';
test('taux des fiches : 500 puis bon = vert ; sous 100 % = rouge, jamais redemandé', () => {
  const bon = jouer('pieces', 'Mesurer le taux', { reponses: [[500, 0, '{"error":"x"}'], [200, 0, TAUX]] });
  assert.deepEqual([bon.code, bon.vus.length], [0, 5], bon.texte);
  const bas = jouer('pieces', 'Mesurer le taux', { reponses: [[200, 0, '{"ok":false,"taux":97}']] });
  assert.deepEqual([bas.code, bas.vus.length], [1, 4]);
  assert.equal(jouer('pieces', 'Mesurer le taux', { reponses: [[200, 0, '{}']] }).code, 1, 'réponse sans taux = rouge');
});

test('empreintes et fiches retirées : jamais rejouées une fois parties, rejouées si l’appel n’est pas parti', () => {
  for (const [nom, ok] of [['Recalculer les empreintes', '{"ok":true}'], ['Retirer les fiches', '{"retires":["a"],"refuses":[]}']]) {
    for (const r of /** @type {[number, number, string][]} */ ([[200, 0, '{"ok":'], [500, 0, '{}'], [0, 28, ''], [0, 56, '']])) {
      const x = jouer('pieces', nom, { reponses: [r, [200, 0, ok]] }); assert.deepEqual([x.code, x.vus.length], [1, 1], `${nom} ${r}`);
    }
    const refuse = jouer('pieces', nom, { reponses: [[0, 7, ''], [200, 0, ok]] }); assert.deepEqual([refuse.code, refuse.vus.length], [0, 2], nom);
  }
  assert.equal(jouer('pieces', 'Recalculer les empreintes', { reponses: [[200, 0, '{"ok":false,"alterations":[1]}']] }).code, 1, 'altération = rouge');
});

test('export du mois : arrêté à 40 s = repris tout de suite, 3 fois au plus ; autre échec = rouge sans reprise', () => {
  const deux = ['{"ok":false,"a_reprendre":true,"erreurs":["arrêté à 40 s : à reprendre la nuit suivante"]}', '{"ok":false,"erreurs":["arrêté à 40 s pendant la lecture des FEC : à reprendre la nuit suivante"]}'];
  for (const a of deux) {
    const r = jouer('pieces', 'Export mensuel', { reponses: [[200, 0, a], [200, 0, '{"ok":true}']] }); assert.deepEqual([r.code, r.vus.length], [0, 2], r.texte);
    const non = jouer('pieces', 'Export mensuel', { reponses: [[200, 0, a]] }); assert.deepEqual([non.code, non.vus.length], [1, 3]);
  }
  const ko = jouer('pieces', 'Export mensuel', { reponses: [[200, 0, '{"ok":false,"erreurs":["PDF : écart"]}']] }); assert.deepEqual([ko.code, ko.vus.length], [1, 1]);
  assert.match(readFileSync(RACINE + 'api/_export_mensuel.js', 'utf8'), /arrêté à 40 s : à reprendre/, 'texte du serveur reconnu par le robot');
});

test('contrôle des factures : lot illisible redemandé ; toujours raté = avertissement ; arrêt à 10 minutes', () => {
  const r = jouer('pieces', 'Contrôler les factures', { reponses: [[200, 0, '<html>'], [200, 0, '{"fin":true}']] }); assert.deepEqual([r.code, r.vus.length], [0, 3]);
  const ko = jouer('pieces', 'Contrôler les factures', { reponses: [[503, 0, '']] }); assert.equal(ko.code, 0); assert.match(ko.texte, /::warning::fci : lot sans contrôle/);
  const bloc = yml('pieces').split('\n  controle:\n')[1]; assert.match(bloc, /FIN=\$\(\( \$\(date \+%s\) \+ 10\*60 \)\)/);
  assert.match(bloc, /\[ "\$\(date \+%s\)" -lt "\$FIN" \] \|\| \{ echo "::warning::\$D : 10 minutes écoulées/);
});

test('fiche demandée à la main : panne = rouge, jamais « rien trouvé »', () => {
  const r = jouer('pieces', 'Fiche gardée', { reponses: [[503, 0, '']], env: { NOM: 'facture' } }); assert.equal(r.code, 1); assert.match(r.texte, /réponse sans résultat/);
  assert.equal(jouer('pieces', 'Fiche gardée', { reponses: [[200, 0, '{"trouve":0}']], env: { NOM: 'facture' } }).code, 0);
});

test('alerte des pièces : copie du dépôt ratée = elle part quand même ; écrite nulle part = rouge', () => {
  const env = { RESULTATS: 'success failure', MATIN: '0' };
  const s = jouer('pieces', 'Alerte rouge', { copie: false, env }); assert.equal(s.code, 0); assert.match(s.vus[0], /quoi=alerte/);
  const r = jouer('pieces', 'Alerte rouge', { reponses: [[500, 0, ''], [200, 0, '{"ok":true}']], env }); assert.deepEqual([r.code, r.vus.length], [0, 2]);
  assert.equal(jouer('pieces', 'Alerte rouge', { reponses: [[200, 0, '{"ok":false}']], env }).code, 1);
});

test('pièces : modes de chaque appel, et limites de temps tenues', () => {
  const y = yml('pieces'), ligne = (/** @type {string} */ op) => y.split('\n').find((l) => l.includes('lire-qg.sh') && new RegExp(`op=${op}["&]`).test(l)) || '';
  for (const [op, mode] of [['pieces', 'ecrit'], ['pieces-controle', 'ecrit'], ['export-mensuel', 'ecrit'], ['empreintes', 'une-fois'], ['pieces-retirer', 'une-fois'], ['pieces-taux', ''], ['pieces-fiche', '']]) assert.equal((/--(une-fois|ecrit)/.exec(ligne(op)) || ['', ''])[1], mode, op);
  const limite = (/** @type {string} */ job) => 60 * Number(/timeout-minutes: (\d+)/.exec(y.split(`\n  ${job}:\n`)[1])?.[1]);
  const b = (/** @type {string} */ op) => Number(/--budget (\d+)/.exec(ligne(op))?.[1]);
  assert.ok(40 * 60 + b('pieces') + 390 + 60 < limite('fiches'));
  assert.ok(10 * 60 + b('pieces-controle') + 60 < limite('controle'));
  assert.ok(4 * b('pieces-taux') + 60 < limite('taux')); assert.ok(3 * b('export-mensuel') + 60 < limite('export'));
  assert.ok(b('empreintes') + 60 < limite('empreintes')); assert.ok(b('pieces-retirer') + 60 < limite('retirer')); assert.ok(b('pieces-fiche') + 60 < limite('fiche'));
  // voie lente : 100 min, puis dernière pièce : lien 300 s, téléchargement 300 s, texte et OCR 840 s, fiche 300 s
  assert.ok(100 * 60 + 300 + 300 + 840 + 300 + 300 < limite('lent'), 'dont 5 min d’installation');
  const lent = readFileSync(RACINE + 'robots/pieces-lent.mjs', 'utf8'); assert.match(lent, /appelQG\(op, params, corps, \{ mode: modeDe\(op\),/); assert.match(lent, /if \(Date\.now\(\) > finA\) \{.*break tous; \}/, 'plus aucune liste demandée après la fin');
  assert.deepEqual(['liste', 'url', 'fiche'].map((x) => modeDe('pieces-lent-' + x)), ['lecture', 'lecture', 'une-fois']);
  assert.match(y.split('\n  lent:\n')[1], /sparse-checkout: \|\n +robots\n +scripts\n/);
  assert.doesNotMatch(readFileSync(RACINE + 'robots/pieces-lent.mjs', 'utf8'), /ACTIONS_ID_TOKEN|mon-qg\.vercel/);
});

test('voie lente : l’appel Node passe par la reprise ; texte entier dans le corps, jamais dans l’adresse ni au journal', () => {
  const essai = (/** @type {[number, number, string][]} */ reponses, /** @type {string} */ corps, mode = 'lecture') => {
    const d = mkdtempSync(join(tmpdir(), 'qg-')); mkdirSync(join(d, 'bin'));
    reponses.forEach(([c, s, t], n) => writeFileSync(join(d, `r${n + 1}`), `${c}\n${s}\n${t}`));
    writeFileSync(join(d, 'bin/sleep'), '#!/bin/sh\n:'); chmodSync(join(d, 'bin/sleep'), 0o755);
    writeFileSync(join(d, 'bin/curl'), `#!/usr/bin/env bash
F=''; P=("$@"); for ((k=0;k<$#;k++)); do [ "\${P[$k]}" = -o ] && F="\${P[$((k+1))]}"; case "\${P[$k]}" in @*) cp "\${P[$k]#@}" ${d}/corps;; esac; done
case "$*" in *"https://jeton"*) echo '{"value":"j"}' > "$F"; echo -n 200; exit 0;; esac
echo "$*" >> ${d}/vus; N=$(grep -c . ${d}/vus); [ -f ${d}/r$N ] || N=${reponses.length}
tail -n +3 ${d}/r$N > "$F"; sed -n 1p ${d}/r$N | tr -d '\\n'; exit "$(sed -n 2p ${d}/r$N)"\n`); chmodSync(join(d, 'bin/curl'), 0o755);
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import { appelQG } from ${JSON.stringify(RACINE + 'robots/qg.mjs')}; console.log(JSON.stringify(await appelQG('pieces-lent-url', { domaine: 'fci', id: 'a!b&c' }, ${corps || 'undefined'}, { mode: ${JSON.stringify(mode)} })));`],
      { encoding: 'utf8', env: { ...process.env, PATH: `${d}/bin:${process.env.PATH}`, LIRE_PAUSE: '0', ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x' } });
    const lu = (/** @type {string} */ f) => { try { return readFileSync(join(d, f), 'utf8'); } catch { return ''; } };
    return { r: JSON.parse(r.stdout), journal: r.stderr, vus: lu('vus').split('\n').filter(Boolean), corps: lu('corps') };
  };
  const l = essai([[503, 0, ''], [200, 0, '{"url":"u"}']], '');
  assert.deepEqual([l.r, l.vus.length], [{ url: 'u' }, 2]); assert.match(l.vus[0], /op=pieces-lent-url&domaine=fci&id=a%21b%26c/);
  const doc = { texte: 'Reçu « été » "cité"\n$HOME `x` \'y\' \\ fin' };
  const e = essai([[200, 0, '{"ok":true}']], JSON.stringify(doc), 'une-fois');
  assert.deepEqual([e.r, JSON.parse(e.corps)], [{ ok: true }, doc]); assert.doesNotMatch(e.vus.join() + e.journal, /Reçu|HOME/);
  const perdu = essai([[0, 56, ''], [200, 0, '{"ok":true}']], JSON.stringify(doc), 'une-fois');
  assert.deepEqual([perdu.r.ok, perdu.vus.length], [false, 1], 'réponse perdue : jamais envoyée deux fois');
});
