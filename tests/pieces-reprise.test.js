// 22/12/2026 (« Fiches des pièces » rouge, passages 76 et 77) : une pièce refusée par l'IA gratuite (saturée) restait sans fiche :
// le robot disait « fin » sans la reprendre, et les modèles de secours essayés étaient retirés par Google (404).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as P from '../api/_pieces.js';
import { gemini, oublierModeles, BUDGET_MS } from '../api/_secours.js';
import { MODELES } from '../api/_gemini.js';

const piece = (id) => ({ id, nom: id + '.pdf', dossier: 'D', modifie: '2030-03-03T10:00:00Z', bien: 'b', docs: [], biens: [] });
const lireTexte = async () => ({ texte: 'Facture de travaux du 3 mars, montant à payer, merci de votre règlement.' });

test('pièce refusée par l’IA : comptée « à reprendre », même quand elle est trop récente pour être relue dans le lot', async () => {
  const depot = P.depotMemoire(), refuse = { raison: 'modele-x 503' };
  const lot = (ia, h = Date.now) => P.remplirFiches([piece('A'), piece('B')], { depot, lire: lireTexte, ia, horloge: h });
  const r1 = await lot(async (t) => (t.includes('A.pdf') ? refuse : { out: { type_doc: null, confiance: 0 } }));
  assert.deepEqual([r1.lues, r1.fin, r1.aReprendre], [2, true, 1]);
  const r2 = await lot(async () => assert.fail('moins de 60 s : pas relue'));
  assert.deepEqual([r2.lues, r2.fin, r2.aReprendre], [0, true, 1], 'jamais oubliée');
  const r3 = await lot(async () => ({ out: { type_doc: null, confiance: 0 } }), () => Date.now() + 61e3);
  assert.deepEqual([r3.lues, r3.fin, r3.aReprendre], [1, true, 0]);
});

test('voie lente, scan illisible et réponse de l’utilisateur : jamais « à reprendre » ici', async () => {
  const depot = P.depotMemoire();
  await depot.ecrire([['A', 'ia indisponible (lecture lente : x 503)', 'contenu'], ['B', 'illisible : texte vide, lu par le robot GitHub', 'contenu'], ['C', 'ia indisponible', 'franck']]
    .map(([id, erreur, source]) => ({ id, erreur, source, modifie: piece('A').modifie, lu_le: new Date().toISOString() })));
  assert.equal((await P.remplirFiches(['A', 'B', 'C'].map(piece), { depot, lire: lireTexte, ia: async () => null })).aReprendre, 0);
});

test('IA : tous les modèles gratuits vérifiés de l’appli sont essayés ; un modèle retiré (404) ne prend pas la place d’un bon', async () => {
  process.env.GEMINI_API_KEY = ['cle', 'test'].join('-'); delete process.env.GEMINI_TRI_MODEL; oublierModeles();
  const vus = /** @type {string[]} */ ([]);
  const fe = async (/** @type {string} */ url) => {
    if (url.includes('/models?')) return { ok: true, json: async () => ({ models: ['gemini-a-flash', 'gemini-b-flash', 'gemini-c-flash'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }) };
    const m = String((/models\/([^:]+):/.exec(url) || [])[1]); vus.push(m);
    if (m === 'gemini-c-flash') return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"ok":1}' }] } }] }) };
    return { ok: false, status: /-[ab]-/.test(m) ? 404 : 503 };
  };
  try {
    assert.equal((await gemini('x', 10, [], fe)).model, 'gemini-c-flash');
    assert.deepEqual(vus, [...MODELES, 'gemini-a-flash', 'gemini-b-flash', 'gemini-c-flash']);
    vus.length = 0; await gemini('x', 10, [], fe);
    assert.deepEqual(vus, [...MODELES, 'gemini-c-flash'], 'modèle retiré : plus appelé');
  } finally { delete process.env.GEMINI_API_KEY; oublierModeles(); }
});

test('IA : tous les modèles lents = rendu avant les 20 s d’une pièce (« ia indisponible », reprise), jamais « trop long »', async (t) => {
  assert.ok(BUDGET_MS <= P.LIMITE_FICHIER_MS - 3000);
  process.env.GEMINI_API_KEY = ['cle', 'test'].join('-'); oublierModeles();
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const vus = /** @type {string[]} */ ([]), diag = /** @type {string[]} */ ([]);
  let rendu = false;
  const p = gemini('x', 10, diag, (/** @type {string} */ url) => { if (url.includes('/models?')) return Promise.resolve({ ok: false }); vus.push(url); return new Promise(() => {}); }).then((g) => { rendu = true; return g; });
  let ms = 0;
  for (; ms <= 20000 && !rendu; ms += 100) { await new Promise((ok) => setImmediate(ok)); t.mock.timers.tick(100); }
  t.mock.timers.reset(); delete process.env.GEMINI_API_KEY; oublierModeles();
  assert.equal(await p, null);
  assert.ok(ms <= BUDGET_MS + 500, `rendu après ${ms} ms`);
  assert.ok(vus.length >= 3, `${vus.length} modèles essayés`);
});

/** Joue l'étape « Lire les fichiers sans fiche » de pieces.yml avec de fausses réponses (la dernière est répétée). @param {any[]} reponses */
function jouer(reponses) {
  const y = readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8');
  const bloc = y.slice(y.indexOf('- name: Lire les fichiers sans fiche')), debut = bloc.indexOf('run: |\n') + 7;
  const script = bloc.slice(debut, bloc.indexOf('\n  # 07/12 (point 1) : voie lente')).split('\n').map((l) => l.slice(10)).join('\n');
  const d = mkdtempSync(join(tmpdir(), 'pieces-'));
  mkdirSync(join(d, 'scripts')); for (const f of ['lire-qg.sh', 'public.sh', 'public.jq']) cpSync(new URL('../scripts/' + f, import.meta.url).pathname, join(d, 'scripts', f));
  reponses.forEach((r, i) => writeFileSync(join(d, `r${i + 1}`), typeof r === 'string' ? r : JSON.stringify(r)));
  const outil = (/** @type {string} */ nom, /** @type {string} */ corps) => { writeFileSync(join(d, nom), '#!/usr/bin/env bash\n' + corps); chmodSync(join(d, nom), 0o755); };
  // lire-qg.sh : la réponse va dans le fichier « -o », la sortie est le code HTTP ; « délai » = curl coupé à 70 s (28)
  outil('curl', `F=''; P=("$@"); for ((k=0;k<$#;k++)); do [ "\${P[$k]}" = -o ] && F="\${P[$((k+1))]}"; done
case "$*" in *op=pieces*) N=$(( $(cat ${d}/n 2>/dev/null || echo 0) + 1 )); echo $N > ${d}/n; [ $N -gt ${reponses.length} ] && N=${reponses.length}; [ "$(cat ${d}/r$N)" = délai ] && exit 28; cat ${d}/r$N > "$F"; echo -n 200;; *) echo '{"value":"x"}' > "$F"; echo -n 200;; esac`);
  outil('sleep', `echo "$1" >> ${d}/pauses`);
  const r = spawnSync('bash', ['-e', '-c', script], { cwd: d, encoding: 'utf8', env: { ...process.env, PATH: `${d}:${process.env.PATH}`, DOMAINE: 'fci', AN: '2030', ACTIONS_ID_TOKEN_REQUEST_URL: 'x' } });
  const lu = (/** @type {string} */ f) => { try { return readFileSync(join(d, f), 'utf8').trim().split('\n').map(Number); } catch { return []; } };
  return { code: r.status, texte: r.stdout + r.stderr, appels: lu('n')[0], pauses: lu('pauses') };
}
const fini = (/** @type {number} */ aReprendre, lues = 0) => ({ suivis: 9, aJour: 9, lues, restants: 0, fin: true, aReprendre, erreurs: [] });

test('robot : rien à reprendre = un seul passage ; pièce refusée = reprise après une pause jusqu’à la fiche', () => {
  assert.deepEqual([jouer([fini(0)]).appels, jouer([fini(0)]).pauses], [1, []]);
  const r = jouer([{ ...fini(1, 4), restants: 3, fin: false, erreurs: [{ erreur: 'ia indisponible (x 503)' }] }, fini(1, 3), fini(1), fini(0, 1)]);
  assert.deepEqual([r.code, r.appels, r.pauses], [0, 4, [2, 90, 150]], 'cas du passage 77');
});

test('robot : 40 refus de l’IA = arrêt aussi pendant les reprises', () => {
  const r = jouer([{ ...fini(15, 15), erreurs: Array(15).fill({ erreur: 'ia indisponible (x 503)' }) }]);
  assert.deepEqual([r.code, r.appels, r.pauses], [0, 3, [90, 150]]);
  assert.match(r.texte, /45 refus dans ce passage/);
});

test('robot : IA refusée jusqu’au bout = 6 reprises, avertissement, arrêt ; le contrôle du taux reste bloquant sous 100 %', () => {
  const r = jouer([fini(2)]);
  assert.deepEqual([r.code, r.appels, r.pauses], [0, 7, [90, 150, 210, 270, 330, 390]]);
  assert.match(r.texte, /::warning::fci 2030 : 2 pièce\(s\) toujours refusée\(s\)/);
  assert.match(readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8'), /\[ "\$ROUGE" = 0 \] \|\| \{ echo 'au moins un outil sous 100 % de fiches : alerte'; exit 1; \}/);
});

test('robot : une réponse illisible est redemandée, la pile continue, rien ne compte comme passage vide', () => {
  const r = jouer(['<html>panne</html>', { ...fini(0, 3), fin: false, restants: 1 }, fini(0, 1)]);
  assert.deepEqual([r.code, r.appels, r.pauses], [0, 3, [15, 2]]);
  assert.match(r.texte, /op=pieces : essai 1 sur 6/);
});

test('robot : délai de 70 s dépassé = pas redemandé aussitôt (le serveur lit peut-être encore), 3 de suite = rouge', () => {
  const un = jouer(['délai', fini(0, 1)]);
  assert.deepEqual([un.code, un.appels, un.pauses], [0, 2, [20]], 'une fois : la boucle continue après sa pause');
  const r = jouer(['délai']);
  assert.deepEqual([r.code, r.appels, r.pauses], [1, 3, [20, 20]]);
});
