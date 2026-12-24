// D104 (13/12/2026) : le dépôt GitHub est public, donc le journal de chaque passage d'un robot est lisible par tous. Les robots
// d'écran, OHM et des sites n'écrivent plus rien de LMNP sur la console (ni chiffre, ni texte d'écran, ni capture, ni nom de
// fichier) ; leur détail part en pièce jointe CHIFFRÉE (scripts/verrouiller.sh), et rien n'est envoyé si le chiffrement échoue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const lire = (f) => readFileSync(join(RACINE, f), 'utf8');
const sansCommentaires = (s) => s.split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.replace(/\s\/\/ .*$/, '')).join('\n');

test('D104 : robots/ecran.mjs n’écrit sur la console que le nombre de défauts (pas de capture, texte ni chiffre)', () => {
  const s = sansCommentaires(lire('robots/ecran.mjs'));
  const appels = s.match(/(console\.\w+|process\.std(out|err)\.write)\([^\n]*/g) || [];
  assert.equal(appels.length, 1, appels.join('\n'));
  assert.match(appels[0], /^console\.log\(`Robot d'écran : \$\{defauts\.length\} défaut\(s\) ; détail dans l'artefact chiffré « captures-ecran »\.`\)/);
  assert.doesNotMatch(s, /base64|CAPTURE-DEBUT|::group::/, 'plus aucune capture dans le journal');
  for (const mot of ['TEXTE ${nom}', 'CHIFFRES ${an}', 'DÉFAUT ·']) assert.ok(s.includes('journal(`' + mot), mot + ' va seulement dans captures/journal.txt');
});

test('C196 : robots/ecrans.mjs ne dit que deux phrases fixes et des nombres ; le reste dans captures/, et ecran.yml ne recopie qu’elles', () => {
  const s = sansCommentaires(lire('robots/ecrans.mjs')) + sansCommentaires(lire('robots/ecrans-gardes.mjs'));
  assert.deepEqual(s.match(/(console\.\w+|process\.std(out|err)\.write)\([^\n]*/g), [
    "console.log(`Robot d'écran : ${r.ouverts} écrans ouverts sur ${r.total}, ${r.casses.length} cassés ; détail dans l'artefact chiffré « captures-ecran ».`);",
    'console.log("Robot d\'écran : l\'écran cassé exprès n\'a pas été vu.");']);
  const y = lire('.github/workflows/ecran.yml'), motif = new RegExp(y.match(/grep -E "(.*)" captures\/passage\.txt/)[1].replace(/\\\\/g, '\\'));
  for (const l of ["Robot d'écran : 9 écrans ouverts sur 9, 0 cassés ; détail dans l'artefact chiffré « captures-ecran ».", "Robot d'écran : l'écran cassé exprès n'a pas été vu."]) assert.match(l, motif);
  for (const l of ["Robot d'écran : 9 écrans ouverts sur 9, 0 cassés ; détail dans l'artefact chiffré « captures-ecran ». x", 'TypeError: secret', "x Robot d'écran : l'écran cassé exprès n'a pas été vu."]) assert.doesNotMatch(l, motif);
  // une saisie n'est jamais recopiée : ni dans le nom du passage, ni dans une commande
  assert.match(y, /^run-name: "Robot d'écran \(lecture seule\)\$\{\{ inputs\.pages && ' · pages' \|\| '' \}\}"$/m);
  assert.deepEqual([...y.matchAll(/\$\{\{ inputs\.\w+ \}\}/g)].length, 2, 'seulement dans env');
  assert.ok(y.includes("nom: Robot d'écran (lecture seule)".replace('nom', 'name')) && lire('.github/workflows/surveillance.yml').includes("'Robot d''écran (lecture seule)'"), 'son échec est écouté');
});

test('D104 : robots/commun.mjs et ohm.mjs : log() écrit seulement dans traces/journal.txt ; console limitée à des messages fixes', () => {
  const c = sansCommentaires(lire('robots/commun.mjs'));
  assert.match(c, /export const log = \(\.\.\.a\) => \{ fs\.appendFileSync\(`\$\{TRACES\}\/journal\.txt`/);
  assert.deepEqual(c.match(/console\.\w+\(|process\.std(out|err)\.write/g), ['console.log('], 'seule journalPublic touche la console');
  for (const f of readdirSync(join(RACINE, 'robots')).filter((x) => /\.mjs$/.test(x) && x !== 'commun.mjs')) {
    const s = sansCommentaires(lire('robots/' + f));
    if (!/from '\.\/commun\.mjs'/.test(s) && f !== 'ohm.mjs') continue;
    assert.doesNotMatch(s, /console\.\w+\(|process\.std(out|err)\.write/, f + ' passe par log() (fichier chiffré) ou journalPublic (message fixe)');
    // message public = une chaîne écrite telle quelle (ou un choix entre deux chaînes), jamais une variable
    const CHAINE = "'[^'$\\n]*'";
    for (const m of s.matchAll(/journalPublic\(([^;\n]*?)\);/g)) assert.match(m[1].trim(), new RegExp(`^(${CHAINE}|\\w+ \\? ${CHAINE} : ${CHAINE})$`), f + ' : message public fixe : ' + m[1]);
  }
});

test('D104 : ecran.yml, robot-ohm.yml, robots-sites.yml et lmnp-pointage.yml chiffrent avant tout envoi ; envoi seulement si le chiffrement a réussi', () => {
  for (const [f, dossier] of [['ecran.yml', 'captures'], ['robot-ohm.yml', 'traces'], ['robots-sites.yml', 'traces'], ['lmnp-pointage.yml', 'traces']]) {
    const y = lire('.github/workflows/' + f);
    const iV = y.indexOf(`bash ../scripts/verrouiller.sh ${dossier} ../config/sauvegarde-cle-publique.pem`);
    const iU = y.indexOf('uses: actions/upload-artifact');
    assert.ok(iV > 0 && iV < iU, f + ' : chiffrement avant l’envoi');
    assert.equal((y.match(/uses: actions\/upload-artifact/g) || []).length, 1, f);
    const debut = y.lastIndexOf('\n      - ', iU), fin = y.indexOf('\n      - ', iU);
    const etapeEnvoi = y.slice(debut, fin < 0 ? undefined : fin);
    assert.match(etapeEnvoi, /\n\s*if: (always\(\) && )?steps\.verrou\.outcome == 'success'\n/, f + ' : rien n’est envoyé si le chiffrement échoue');
    assert.match(etapeEnvoi, new RegExp(`\\n\\s*path: robots/${dossier}\\n`), f + ' : seul le dossier chiffré est envoyé');
  }
});

test('D104 : aucun workflow n’envoie un artefact sans le chiffrer avant (dépôt public)', () => {
  for (const f of readdirSync(join(RACINE, '.github/workflows'))) {
    const y = lire('.github/workflows/' + f);
    const envois = [...y.matchAll(/uses: actions\/upload-artifact/g)].map((m) => m.index);
    for (const i of envois) assert.ok(y.slice(0, i).includes('scripts/verrouiller.sh'), f + ' : artefact envoyé sans scripts/verrouiller.sh avant');
  }
  // 23/12 (causes-chiffrees-1) : les actions du dépôt aussi
  for (const f of readdirSync(join(RACINE, '.github/actions'))) {
    const y = lire(`.github/actions/${f}/action.yml`);
    for (const m of y.matchAll(/uses: actions\/upload-artifact/g)) assert.ok(/\n +bash scripts\/verrouiller\.sh /.test(y.slice(0, m.index)), f + ' : artefact envoyé sans scripts/verrouiller.sh avant');
  }
});

test('D104 : la sortie entière des robots LMNP va dans le dossier chiffré (une erreur imprévue ne sort pas non plus)', () => {
  for (const [f, cmd] of [['ecran.yml', 'node ecran.mjs > captures/sortie.txt 2>&1'], ['robot-ohm.yml', 'node ohm.mjs > traces/sortie.txt 2>&1'], ['robots-sites.yml', 'node sites.mjs > traces/sortie.txt 2>&1'], ['lmnp-pointage.yml', 'node pointage-run.mjs > traces/sortie.txt 2>&1']]) {
    const y = lire('.github/workflows/' + f);
    assert.ok(y.includes(cmd), f + ' : ' + cmd);
    // D424 : un 2e lancement (janvier : année d'avant) est permis s'il écrit aussi tout dans le dossier chiffré
    const lancements = y.split('\n').filter((l) => /\bnode (ecrans?|ohm|sites|pointage-run)\.mjs/.test(l));
    assert.ok(lancements.length >= 1 && lancements.every((l) => /\.mjs > (captures|traces)\/[\w.-]+\.txt 2>&1(?: \|\| s=\$\?)?\s*$/.test(l)), f + ' : aucun autre lancement en clair');
  }
});

test('D120 : la clé des vraies données de test ne va qu’à la recette et à main ; la maintenance ne peut pas changer tests ni scripts', () => {
  for (const f of readdirSync(join(RACINE, '.github/workflows'))) {
    const y = lire('.github/workflows/' + f);
    if (!y.includes('secrets.QG_CLE_DONNEES_TEST')) continue;
    assert.ok(['recette.yml', 'tests.yml', 'chiffrer-donnees-test.yml', 'valeurs-branche.yml'].includes(f), f + ' ne doit pas recevoir la clé');
  }
  assert.match(lire('.github/workflows/tests.yml'), /QG_CLE_DONNEES_TEST: \$\{\{ github\.ref == 'refs\/heads\/main' && secrets\.QG_CLE_DONNEES_TEST \|\| '' \}\}/);
  const m = lire('.github/workflows/maintenance.yml');
  assert.match(m, /QG_SANS_DONNEES_REELLES: '1'/);
  assert.ok(m.includes('git checkout -- tests scripts package.json package-lock.json') && m.includes('git clean -fdq -- .github .claude tests scripts'), 'maintenance : tests et scripts remis tels quels');
  const c = lire('.github/workflows/chiffrer-donnees-test.yml');
  assert.ok(c.includes('ref: main') && c.includes('OUTIL="$GITHUB_WORKSPACE/outil/scripts/donnees-test.mjs"'), 'chiffrement : script pris sur main');
  assert.doesNotMatch(c, /\$\{\{ inputs\.[a-z]+ \}\}[^\n]*\n?\s*(run|node|git)/, 'entrées jamais collées dans le script');
});

test('lot valeurs-branche : essai pris sur main, branche seulement lue, départ par un envoi sur claude/ seulement, aucun vert sans les trois essais joués', () => {
  const y = lire('.github/workflows/valeurs-branche.yml').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  assert.equal(y.slice(y.indexOf('\non:'), y.indexOf('\njobs:')).trim(), "on:\n  push:\n    branches: ['claude/**']\npermissions:\n  contents: read\nconcurrency:\n  group: valeurs-${{ github.ref }}\n  cancel-in-progress: true");
  assert.deepEqual(y.match(/uses: .*/g), ['uses: actions/checkout@v4', 'uses: actions/checkout@v4', 'uses: actions/setup-node@v4']);
  assert.match(y, /ref: main\n {10}path: juge\n {10}persist-credentials: false/);
  assert.match(y, /ref: \$\{\{ github\.sha \}\}\n {10}path: branche\n {10}fetch-depth: 0\n {10}persist-credentials: false/);
  assert.deepEqual(y.match(/\b(?:node|npm|npx|bash|sh) .*/g), ['node --test --test-reporter=tap juge/tests/valeurs-privees.test.js | tee "$RUNNER_TEMP/sortie.txt"'], 'un seul programme, celui de main');
  const robot = y.slice(y.indexOf('run: |') + 6), joue = (/** @type {string} */ sortie, code = 0) => spawnSync('bash', ['-e', '-c', `node() { printf '%s\\n' "$SORTIE"; return ${code}; }\n${robot}`], { env: { PATH: process.env.PATH, SORTIE: sortie, RUNNER_TEMP: mkdtempSync(join(tmpdir(), 'vb-')) }, encoding: 'utf8' }).status;
  const bon = ['ok 1 - 52b-0 : a', 'ok 2 - 52b-1 : b', 'ok 3 - 52b-2 : c'];
  assert.equal(joue(bon.join('\n')), 0);
  assert.notEqual(joue(bon.join('\n'), 1), 0, 'échec de node gardé');
  for (const i of [0, 1, 2]) {
    assert.notEqual(joue(bon.filter((_, k) => k !== i).join('\n')), 0, `essai ${i} absent`);
    assert.notEqual(joue(bon.map((l, k) => (k === i ? l + ' # SKIP raison' : l)).join('\n')), 0, `essai ${i} sauté`);
  }
});

test('lot inventaire-avant-file : code de la branche joué sans clé, départ par un envoi sur claude/ seulement, aucun vert sans « action 67 » réussi', () => {
  const y = lire('.github/workflows/inventaire-branche.yml').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  assert.equal(y.slice(y.indexOf('\non:'), y.indexOf('\njobs:')).trim(), "on:\n  push:\n    branches: ['claude/**']\npermissions:\n  contents: read\nconcurrency:\n  group: inventaire-${{ github.ref }}\n  cancel-in-progress: true");
  assert.doesNotMatch(y, /secrets|\benv:|id-token|continue-on-error|GITHUB_TOKEN|github\.token/);
  assert.deepEqual(y.match(/uses: .*/g), ['uses: actions/checkout@v4', 'uses: actions/setup-node@v4']);
  assert.match(y, /checkout@v4\n {8}with:\n {10}persist-credentials: false/);
  assert.deepEqual(y.match(/\b(?:node|npm|npx|bash|sh) .*/g), ['npm ci --ignore-scripts --no-audit --no-fund', 'node --test --test-reporter=tap tests/inventaire.test.js | tee "$RUNNER_TEMP/sortie.txt"']);
  const robot = y.slice(y.indexOf('run: |') + 6), joue = (/** @type {string} */ sortie, code = 0) => spawnSync('bash', ['-e', '-c', `node() { printf '%s\\n' "$SORTIE"; return ${code}; }\n${robot}`], { env: { PATH: process.env.PATH, SORTIE: sortie, RUNNER_TEMP: mkdtempSync(join(tmpdir(), 'ib-')) }, encoding: 'utf8' }).status;
  const vrai = 'ok 1 - action 67 : chaque fichier a un statut', invente = 'ok 2 - un autre essai';
  assert.equal(joue(`${vrai}\n${invente}`), 0);
  assert.notEqual(joue(`${vrai}\n${invente}`, 1), 0, 'échec de node gardé');
  for (const [s, mot] of [[invente, 'absent'], ['', 'vide'], [`${vrai} # SKIP raison\n${invente}`, 'sauté'], [`${vrai} # TODO raison\n${invente}`, 'à faire'], [`not ${vrai}\n${invente}`, 'en échec']]) assert.notEqual(joue(s), 0, mot);
  // le nom cherché est bien celui du vrai essai
  assert.match(lire('tests/inventaire.test.js'), /^test\('action 67 : /m);
});

test('D120 : le registre 2025 et les chiffres figés du test bloquant ne sont dans le dépôt que chiffrés', () => {
  for (const f of ['lmnp-registre-2025.json', 'lmnp-2025-fige.json']) {
    assert.ok(!existsSync(join(RACINE, 'tests/donnees', f)), f + ' en clair interdit (dépôt public)');
    const e = JSON.parse(lire('tests/donnees/' + f + '.enc'));
    assert.equal(e.format, 'aes-256-gcm', f + '.enc');
  }
});

test('règle 11 : FEC, grand livre LMNP 2025 et exports des plateformes ne sont suivis par git que chiffrés', () => {
  const suivis = execFileSync('git', ['ls-files', '-z', 'tests/donnees'], { cwd: RACINE }).toString('utf8').split('\0').filter(Boolean);
  const proteges = ['tests/donnees/lmnp-fec-2025.txt', 'tests/donnees/lmnp-grand-livre-2025.txt'];
  for (const f of proteges) {
    assert.ok(!suivis.includes(f), f + ' en clair interdit (dépôt public)');
    assert.equal(JSON.parse(lire(f + '.enc')).format, 'aes-256-gcm', f + '.enc');
  }
  const nuits = suivis.filter((f) => f.startsWith('tests/donnees/nuits/'));
  assert.ok(nuits.length >= 5 && nuits.every((f) => f.endsWith('.enc')), 'exports des plateformes : seulement chiffrés');
  // relevés de banque (FCI, Chelsy, perso), papiers de prêt, FEC Chelsy 2024, relevé PayPal : seulement chiffrés
  const reels = suivis.filter((f) => /^tests\/donnees\/(releves-[\w-]+\/|prets\/|chelsy-fec-|[^/]*Releve PayPal)/.test(f));
  assert.ok(reels.length >= 40, 'relevés et papiers chiffrés présents');
  assert.deepEqual(reels.filter((f) => !f.endsWith('.enc')), [], 'relevés et papiers en clair interdits (dépôt public)');
  assert.match(lire('.gitignore'), /tests\/donnees\/lmnp-fec-2025\.txt/);
});

// Lot 9.1 (21/12/2026, étape 9) : le garde compta (compta/garde/, .github/workflows/compta-garde.yml) a un journal public ;
// il n'imprime que des noms de la liste fermée, des entiers et des codes (jamais une valeur, une clé, une empreinte, un corps).
test('lot 9.1 : compta/garde/ n’imprime que par une seule fonction, sans assert, corps, clé ni valeur', () => {
  const fichiers = readdirSync(join(RACINE, 'compta/garde')).filter((f) => /\.(m?js)$/.test(f));
  assert.ok(fichiers.includes('garde.mjs'), 'compta/garde/garde.mjs présent');
  for (const f of fichiers) {
    const s = sansCommentaires(lire('compta/garde/' + f));
    assert.doesNotMatch(s, /node:assert|from 'assert'|require\(/, f + ' : pas de node:assert (un échec imprimerait les valeurs comparées)');
    const sorties = s.match(/console\.\w+\(|process\.std(out|err)\.write/g) || [];
    assert.deepEqual(sorties, ['console.log('], f + ' : une seule sortie, la fonction de journal par défaut');
    assert.match(s, /const ecrire = \(\/\*\* @type \{string\} \*\/ l\) => console\.log\(l\);/, f + ' : la sortie ne reçoit que des lignes déjà formées');
    assert.doesNotMatch(s, /JSON\.stringify\([^)]*\)\s*\)|\.message\b|\.stack\b|\.erreur\b/, f + ' : ni corps, ni message d’erreur, ni pile');
  }
});

test('lot 9.1 : compta-garde.yml — lancement à la main seul, jeton OIDC en lecture, aucun secret ni artefact, entrée par env', () => {
  const y = lire('.github/workflows/compta-garde.yml');
  const on = y.slice(y.indexOf('\non:'), y.indexOf('\npermissions:'));
  assert.match(on, /workflow_dispatch:/);
  assert.doesNotMatch(on, /schedule|workflow_run|push|pull_request|deployment_status|repository_dispatch/, 'workflow_dispatch seul au lot 9.1');
  assert.match(y, /\npermissions:\n {2}contents: read\n {2}id-token: write\n/);
  assert.doesNotMatch(y, /secrets\.|upload-artifact|run:[^\n]*\$\{\{/, 'aucun secret, aucun artefact, aucune entrée collée dans la commande');
  assert.match(y, /\n {10}AN: \$\{\{ inputs\.an \}\}\n {8}run: /, 'entrée « an » passée par env');
  assert.match(y, /run: node compta\/garde\/garde\.mjs --an="\$\{AN:-\$\(\( \$\(date \+%Y\) - 1 \)\)\}"/);
  assert.doesNotMatch(y, /set -x|ACTIONS_STEP_DEBUG|curl /);
});
