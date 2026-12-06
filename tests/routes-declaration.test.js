// 06/12/2026 : routes des contrôles de déclaration (P7 deficits, P9 archives, FC3 saisie, FC4 planb).
// 1) api/home.js lu par un vrai analyseur (acorn) : la route existe dans le CODE, pas dans un commentaire ;
// 2) le gestionnaire de api/home.js est réellement appelé pour chaque route (réseau coupé) ;
// 3) api/_ops_compta.js appelé avec OneDrive et la mémoire simulés : chaque route rend ce qu'elle doit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as acorn from 'acorn';
import { traiter } from '../api/_ops_compta.js';
import { RACINE_IMPOTS } from '../api/_declaration_archives.js';
import { PERSO } from '../api/_config.js';

const ROUTES = ['deficits', 'archives', 'saisie', 'planb'];

// Parcours de l'arbre syntaxique (sans dépendance de plus)
const noeuds = (n, out = []) => {
  if (!n || typeof n.type !== 'string') return out;
  out.push(n);
  for (const v of Object.values(n)) for (const x of Array.isArray(v) ? v : [v]) if (x && typeof x === 'object' && typeof x.type === 'string') noeuds(x, out);
  return out;
};

test('api/home.js analysé par acorn : chaque route nouvelle est dans un vrai « if (…includes(op)) » qui appelle _ops_compta.js', () => {
  const src = fs.readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  const arbre = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const ifs = noeuds(arbre).filter((n) => n.type === 'IfStatement' && n.test.type === 'CallExpression' && n.test.callee.type === 'MemberExpression'
    && n.test.callee.property.name === 'includes' && n.test.callee.object.type === 'ArrayExpression' && n.test.arguments[0] && n.test.arguments[0].name === 'op');
  const routees = ifs.filter((n) => src.slice(n.consequent.start, n.consequent.end).includes('_ops_compta.js'))
    .flatMap((n) => n.test.callee.object.elements.map((e) => e.value));
  for (const r of ROUTES) assert.ok(routees.includes(r), `route ${r} absente du code (seulement en commentaire ?)`);
});

// Requête et réponse minimales, session de Franck (même cookie que api/_lib.js)
const reqDe = (url, { method = 'GET', body } = {}) => ({ url, method, body, query: Object.fromEntries(new URL(url, 'http://x').searchParams), headers: { cookie: `qg_session=${crypto.createHmac('sha256', 'mdp-test').update('mon-qg-session-v1').digest('hex')}` } });
const resDe = () => {
  const r = { statusCode: 0, entetes: {}, corps: '', headersSent: false, writableEnded: false };
  return Object.assign(r, { setHeader: (k, v) => { r.entetes[k.toLowerCase()] = v; }, end: (b) => { r.corps = String(b ?? ''); r.writableEnded = true; return r; } });
};
const coupe = async (f) => {
  const avant = { fetch: globalThis.fetch, t: process.env.NOTION_TOKEN, p: process.env.APP_PASSWORD };
  globalThis.fetch = /** @type {any} */ (async () => { throw new Error('réseau coupé (test)'); });
  process.env.NOTION_TOKEN = 'jeton-test'; process.env.APP_PASSWORD = 'mdp-test';
  try { return await f(); } finally {
    globalThis.fetch = avant.fetch;
    if (avant.t === undefined) delete process.env.NOTION_TOKEN; else process.env.NOTION_TOKEN = avant.t;
    if (avant.p === undefined) delete process.env.APP_PASSWORD; else process.env.APP_PASSWORD = avant.p;
  }
};

test('gestionnaire de api/home.js réellement appelé : deficits, archives, saisie, planb arrivent à _ops_compta.js', () => coupe(async () => {
  const home = (await import('../api/home.js')).default;
  const appel = async (q) => { const res = resDe(); await home(reqDe(`/api/home?${q}`), res); return res; };
  for (const op of ['deficits', 'archives']) {
    const r = await appel(`op=${op}&an=2025`);
    assert.equal(r.statusCode, 503, `${op} : ${r.corps}`);
    assert.equal(JSON.parse(r.corps).error, 'onedrive', `${op} : OneDrive coupé = dit clairement`);
  }
  const s = await appel('op=saisie&decl=perso&an=2025');
  assert.equal(s.statusCode, 200, s.corps);
  assert.equal(JSON.parse(s.corps).saisie, null);
  const p = await appel('op=planb&decl=perso&an=2025');
  assert.equal(p.statusCode, 200);
  assert.match(p.entetes['content-type'], /text\/markdown/);
  assert.match(p.corps, /# Plan B : Impôt sur le revenu/);
  assert.equal((await appel('op=saisie&decl=inconnue&an=2025')).statusCode, 400);
  const sans = resDe(); await home({ ...reqDe('/api/home?op=planb&decl=perso&an=2025'), headers: {} }, sans);
  assert.equal(sans.statusCode, 401, 'sans session : refusé');
}));

test('routes avec OneDrive et mémoire simulés : déficits faux signalés, archives trouvées, saisie gardée et comparée', () => coupe(async () => {
  const memoire = new Map([['sauvegarde', { quand: new Date().toISOString() }]]);
  const deps = { jeton: async () => 'at', lire: async (k) => memoire.get(k) || {}, ecrire: async (k, v) => { memoire.set(k, v); },
    chiffres: async () => ({ fiscal: { deficitsParAn: { debut: [{ an: 2019, montant: 1421900 }, { an: 2020, montant: 771800 }] } } }) };
  const json = async (op, q = '', o = {}) => { const res = resDe(); await traiter(op, reqDe(`/api/home?op=${op}&an=2025${q}`, o), res, deps); return { code: res.statusCode, j: JSON.parse(res.corps) }; };

  const d = await json('deficits');
  assert.equal(d.code, 200);
  assert.equal(d.j.ok, false, 'déclaration 2025 (config) comparée au registre simulé');
  assert.equal(d.j.source, 'déclaration déposée (config/perso.json)');
  assert.deepEqual(d.j.lignes.map((x) => x.case), ['5GE', '5GF']);

  globalThis.fetch = /** @type {any} */ (async (url) => {
    const chemin = decodeURIComponent(String(url).split('/root:/')[1].split(':/children')[0]);
    const arbre = { [RACINE_IMPOTS]: [{ name: 'Déclarations et avis IR 2021-2026', folder: {} }], [`${RACINE_IMPOTS}/Déclarations et avis IR 2021-2026`]: [{ name: '2026-06-03 - Declaration revenus 2025.pdf', file: {} }, { name: '2026 - Avis impot 2026 sur revenus 2025.pdf', file: {} }] };
    return arbre[chemin] ? { ok: true, status: 200, json: async () => ({ value: arbre[chemin] }) } : { ok: false, status: 404 };
  });
  const a = await json('archives');
  assert.equal(a.code, 200);
  assert.equal(a.j.ok, true);

  assert.equal((await json('saisie', '&decl=perso')).j.saisie, null, 'rien de relu : mémoire vide ({}) = pas de saisie');
  const cases = { ...PERSO.annee2025.cases2042.cases, '1GB': 27565 };
  const s = await json('saisie', '', { method: 'POST', body: { decl: 'perso', cases } });
  assert.equal(s.code, 200, JSON.stringify(s.j));
  assert.equal(s.j.comparaison.ok, false);
  assert.match(s.j.comparaison.ecarts.join(' '), /1GB/);
  assert.ok(memoire.get('saisie:perso:2025').quand, 'saisie gardée avec sa date');
  const d2 = await json('deficits');
  assert.equal(d2.j.source, 'relu sur impots.gouv');
}));

test('écran : sous chaque feuille, formulaire des montants relus (FC3) ; perso : déficits (P7) et archives (P9)', () => {
  const lireF = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const js = lireF('public/apres-depot.js');
  acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'script' });
  assert.match(js, /op=saisie/); assert.match(js, /op=deficits/); assert.match(js, /op=archives/);
  assert.match(js, /data-case=/); assert.match(js, /depuisPdf: true/);
  assert.match(lireF('public/feuille.js'), /window\.apresDepot\(el, j\.feuille, decl, an\)/);
  for (const h of ['perso', 'lmnp', 'fci', 'chelsy']) assert.match(lireF(`public/${h}.html`), /<script src="\/apres-depot\.js\?v=\d+"><\/script>\s*<script src="\/feuille\.js/);
});
