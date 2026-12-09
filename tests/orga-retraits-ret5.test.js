// RET5 (09/12/2026, C89) : ancien écran (routes et aides), Coach du matin et workflows morts retirés, après relevé des appelants.
// Un test par route retirée : fichier absent, vercel.json sans réécriture ni réglage vers lui, plus aucun appelant
// (public/, api/, robots/, .github/, .claude/, tests/ecrans-*, vercel.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RACINE = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8');
const existe = (f) => fs.existsSync(path.join(RACINE, f));

function parcourir(dossier) {
  const d = path.join(RACINE, dossier);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const rel = path.posix.join(dossier, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === 'vendor' ? [] : parcourir(rel);
    return /\.(m?js|html|ya?ml|json|sh|md)$/.test(e.name) ? [rel] : [];
  });
}
const APPELANTS = [...['public', 'api', 'robots', '.github', '.claude'].flatMap(parcourir),
  ...fs.readdirSync(path.join(RACINE, 'tests')).filter((f) => /^ecrans-.*\.mjs$/.test(f)).map((f) => 'tests/' + f), 'vercel.json'];
const chercher = (re) => APPELANTS.filter((f) => existe(f) && re.test(lire(f)));

const ROUTES = ['items', 'item', 'batch', 'event', 'relance'];

for (const r of ROUTES) {
  test(`RET5 : route /api/${r} retirée (fichier absent, vercel.json sans elle, aucun appelant)`, () => {
    assert.ok(!existe(`api/${r}.js`), `api/${r}.js existe encore`);
    const v = JSON.parse(lire('vercel.json'));
    assert.ok(!Object.keys(v.functions || {}).includes(`api/${r}.js`), 'réglage de fonction restant');
    const cible = new RegExp(`/api/${r}(?![\\w-])`);
    assert.deepEqual((v.rewrites || []).filter((x) => cible.test(x.source) || cible.test(x.destination)), [], 'réécriture restante');
    assert.deepEqual(chercher(new RegExp(`/api/${r}(?![\\w-])|['"]\\.{1,2}/(api/)?${r}\\.js['"]`)), [], 'appelant restant');
  });
}

test('RET5 : aides de l’ancien écran retirées, sans importeur', () => {
  for (const f of ['api/_proposer.js', 'api/_titres.js', 'api/_ranger.js', 'api/_dicte.js']) assert.ok(!existe(f), `${f} existe encore`);
  assert.deepEqual(chercher(/_(proposer|titres|ranger|dicte)\.js/), []);
  const morts = /\b(getMsEventsAuto|getMsToken|createMsEvent|readMsCookies|fermerMailDeTache|rendezVousDepuisNotion|pouls)\s*\(/;
  assert.deepEqual(APPELANTS.filter((f) => f.startsWith('api/') && morts.test(lire(f))), [], 'fonction de l’ancien écran encore là');
});

test('RET5 : Coach du matin retiré ; la réponse aux questions Coach déjà posées reste', async () => {
  const d = lire('api/_dossiers.js');
  for (const n of ['questionsDuJour', 'coachEnCours', 'aPoser', 'texteQuestion', 'MAX_COACH']) assert.doesNotMatch(d, new RegExp(`\\b${n}\\b`), n);
  assert.deepEqual(chercher(/\bquestionsDuJour\b/), []);
  assert.doesNotMatch(lire('api/_tri.js'), /etape\('coach'/, 'plus d’étape « coach » dans le tri');
  const D = await import('../api/_dossiers.js');
  assert.equal(typeof D.repondreDossier, 'function', 'guichet et api/journal.js : réponse Oui/Non à une ancienne question Coach');
  assert.equal(typeof D.propsMiseAJour, 'function', 'outil maj_dossier : champs « Question de Claude » et « Reporté au » gardés');
});

const WORKFLOWS = { 'methode-franck': 'Méthode de recherche', 'regroupement-mails': 'Regroupement des dossiers mails', 'test-mail-claude': 'Test réponse mail par Claude' };
for (const [f, nom] of Object.entries(WORKFLOWS)) {
  test(`RET5 : workflow ${f} retiré, absent de la surveillance, aucun appelant`, async () => {
    assert.ok(!existe(`.github/workflows/${f}.yml`));
    assert.ok(!lire('.github/workflows/surveillance.yml').includes(`'${nom}'`), 'encore surveillé');
    assert.deepEqual(chercher(new RegExp(`${f}\\.yml|${nom}`)).filter((x) => x !== 'api/_orga_robots.js'), []);
    if (f !== 'test-mail-claude') assert.ok((await import('../api/_orga_robots.js')).ROBOTS_RETIRES.includes(nom), 'alerte ouverte fermée par le tri');
  });
}

test('RET5 : op « regrouper » d’api/home.js (gelé) répond vide sans rien lire, déplacer ni supprimer', async () => {
  const avant = globalThis.fetch;
  let appels = 0;
  globalThis.fetch = /** @type {any} */ (async () => { appels++; throw new Error('aucun appel attendu'); });
  try {
    const B = await import('../api/_tri_boite.js');
    assert.deepEqual(await B.inventaireDossiers('jeton'), []);
    assert.deepEqual(await B.regrouperTout('jeton', { carte: { A: 'Perso' }, supprimer: true, budget: 400 }), { deplaces: 0, fini: true, sansCarte: [], supprimes: [], dossiers: [] });
  } finally { globalThis.fetch = avant; }
  assert.equal(appels, 0);
  assert.doesNotMatch(lire('api/_tri_boite.js'), /method: 'DELETE'/, 'plus de suppression de dossier de mails');
});

test('RET5 : rien de visible ne disparaît (C07) : pages et routes de l’écran actuel présentes', () => {
  for (const f of ['public/index.html', 'public/lmnp.html', 'public/compta.html', 'api/journal.js', 'api/login.js', 'api/home.js', 'api/mcp.js']) assert.ok(existe(f), f);
  const v = JSON.parse(lire('vercel.json'));
  for (const s of ['/jour', '/lmnp', '/compta', '/api/notif', '/api/tri']) assert.ok(v.rewrites.some((x) => x.source === s), s);
});
