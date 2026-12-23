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
import { testVraisPerso } from './aide-reglages-prives.js';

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

testVraisPerso('routes avec OneDrive et mémoire simulés : déficits faux signalés, archives trouvées, saisie gardée et comparée', () => coupe(async () => {
  const memoire = new Map([['sauvegarde', { quand: new Date().toISOString() }]]);
  const deps = { jeton: async () => 'at', aujourdhui: '2026-12-06', lire: async (k) => memoire.get(k) || {}, ecrire: async (k, v) => { memoire.set(k, v); },
    chiffres: async () => ({ fiscal: { deficitsParAn: { debut: [{ an: 2019, montant: 1421900 }, { an: 2020, montant: 771800 }] } } }) };
  const json = async (op, q = '', o = {}) => { const res = resDe(); await traiter(op, reqDe(`/api/home?op=${op}&an=2025${q}`, o), res, deps); return { code: res.statusCode, j: JSON.parse(res.corps) }; };

  const d = await json('deficits');
  assert.equal(d.code, 200);
  assert.equal(d.j.ok, true, 'déclaration 2025 en vigueur (corrective du 30/11/2026 : 5GE 14 219, 5GF 7 718) = registre simulé');
  assert.equal(d.j.source, 'déclaration en vigueur, corrective comprise (config/perso.json)');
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
  // cases cochées (true) envoyées comme l'écran : 1 (champ texte)
  const cases = { ...Object.fromEntries(Object.entries(PERSO.annee2025.cases2042.cases).map(([k, v]) => [k, v === true ? 1 : v])), '1GB': 28675 };
  const s = await json('saisie', '', { method: 'POST', body: { decl: 'perso', cases } });
  assert.equal(s.code, 200, JSON.stringify(s.j));
  assert.equal(s.j.comparaison.ok, false);
  assert.match(s.j.comparaison.ecarts.join(' '), /1GB/);
  assert.ok(memoire.get('saisie:perso:2025').quand, 'saisie gardée avec sa date');
  // P7 avec les clés réelles de l'écran (public/apres-depot.js : « 2042 C PRO 5Gx », les 10 envoyées, vides = '0')
  const ecran = Object.fromEntries([...'ABCDEFGHIJ'].map((l) => [`2042 C PRO 5G${l}`, '0']));
  Object.assign(ecran, { '2042 C PRO 5GE': '14 219', '2042 C PRO 5GF': '7718' });
  const s2 = await json('saisie', '', { method: 'POST', body: { decl: 'perso', cases: ecran } });
  assert.equal(s2.code, 200, JSON.stringify(s2.j));
  assert.ok(!s2.j.comparaison.enTrop.some((x) => /5G/.test(x.case)), 'déficits 5G : contrôlés par P7, pas « en trop »');
  assert.ok(memoire.get('saisie:perso:2025').manuel, 'la nouvelle saisie remplace la saisie manuelle précédente');
  const d2 = await json('deficits');
  assert.equal(d2.j.source, 'relu sur impots.gouv');
  assert.equal(d2.j.ok, true, `clés « 2042 C PRO 5GE/5GF » lues (pas de faux rouge) : ${d2.j.ecarts}`);
  assert.deepEqual(d2.j.lignes.map((x) => [x.case, x.declare, x.monQG]), [['5GE', 14219, 14219], ['5GF', 7718, 7718]]);
  // une seule case 5GF fausse : écart rouge sur cette case
  const s3 = await json('saisie', '', { method: 'POST', body: { decl: 'perso', cases: { ...ecran, '2042 C PRO 5GF': '7841' } } });
  assert.equal(s3.code, 200);
  const d3 = await json('deficits');
  assert.equal(d3.j.ok, false);
  assert.match(d3.j.ecarts.join(' '), /Case 5GF \(déficit de 2020\) : impots.gouv dit 7\s841 €, Mon QG 7\s718 €/);
}));

test('année pas encore relue : « rien de relu », jamais « impots.gouv dit 0 € » ; années hors bornes refusées', () => coupe(async () => {
  let registreLu = false;
  const deps = { jeton: async () => 'at', lire: async () => ({}), ecrire: async () => {}, aujourdhui: '2026-12-06',
    chiffres: async () => { registreLu = true; return { fiscal: { deficitsParAn: { debut: [{ an: 2019, montant: 100 }] } } }; } };
  const json = async (op, q) => { const res = resDe(); await traiter(op, reqDe(`/api/home?op=${op}${q}`), res, deps); return { code: res.statusCode, j: JSON.parse(res.corps) }; };
  const d = await json('deficits', '&an=2026');
  assert.equal(d.code, 200);
  assert.equal(d.j.rienRelu, true);
  assert.equal(d.j.ok, null);
  assert.deepEqual(d.j.ecarts, []);
  assert.match(d.j.message, /pas encore relue/);
  assert.equal(registreLu, false);
  for (const op of ['deficits', 'archives', 'saisie', 'planb', 'feuille', 'suivi']) {
    assert.equal((await json(op, '&an=2019&decl=perso')).code, 400, `${op} : année avant 2020 refusée`);
    assert.equal((await json(op, '&an=2028&decl=perso')).code, 400, `${op} : année trop lointaine refusée`);
  }
}));

test('op=saisie : corps trop gros (413) et formes interdites (400), rien n\'est écrit', () => coupe(async () => {
  let ecrit = false;
  const deps = { jeton: async () => 'at', lire: async (k) => (k === 'sauvegarde' ? { quand: new Date().toISOString() } : {}), ecrire: async () => { ecrit = true; } };
  const post = async (body) => { const res = resDe(); await traiter('saisie', reqDe('/api/home?op=saisie&an=2025', { method: 'POST', body }), res, deps); return res.statusCode; };
  const gros = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`C${i}`, 'x'.repeat(300)]));
  assert.equal(await post({ decl: 'perso', cases: gros }), 413);
  assert.equal(await post({ decl: 'perso', cases: [1, 2] }), 400);
  assert.equal(await post({ decl: 'perso', cases: { '5GF': { a: 1 } } }), 400);
  assert.equal(await post({ decl: 'perso', totaux: { Total: 'douze' } }), 400);
  assert.equal(ecrit, false);
}));

test('écran : sous chaque feuille, formulaire des montants relus (FC3) ; perso : déficits (P7) et archives (P9)', () => {
  const lireF = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const js = lireF('public/apres-depot.js');
  acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'script' });
  assert.match(js, /op=saisie/); assert.match(js, /op=deficits/); assert.match(js, /op=archives/);
  assert.match(js, /data-case=/); assert.match(js, /depuisPdf: true/);
  assert.match(js, /2042 C PRO \$\{c\}/, 'perso : cases de déficits dans le formulaire, avec la clé « 2042 C PRO 5Gx »');
  assert.doesNotMatch(js, /ABCDEFGHIJ|an\) - 10/, '08/12 : cases et années servies par l’API (config/fiscalite.json), jamais écrites à l’écran');
  assert.match(js, /rienRelu/, '« non relu » montré, jamais « aucun écart »');
  assert.match(lireF('public/feuille.js'), /window\.apresDepot\(el, j\.feuille, decl, String\(j\.an\), j\.casesDeficits\)/);
  for (const h of ['perso', 'lmnp', 'societe']) assert.match(lireF(`public/${h}.html`), /<script src="\/apres-depot\.js\?v=\d+"><\/script>\s*<script src="\/feuille\.js/);
});

test('point 35 (07/12) : saisie d’une déclaration signée : 1re saisie libre ; la REMPLACER exige un motif, version gardée', () => coupe(async () => {
  const memoire = new Map([['sauvegarde', { quand: new Date().toISOString() }], ['signature:perso:2025', { declaration: 'perso', an: 2025, qui: 'Franck', quand: '2026-06-01T10:00:00Z', empreinte: 'abc123def4567890' }]]);
  const deps = { jeton: async () => 'at', aujourdhui: '2026-12-06', lire: async (k) => memoire.get(k) || {}, ecrire: async (k, v) => { memoire.set(k, v); }, chiffres: async () => ({}) };
  const post = async (body) => { const res = resDe(); await traiter('saisie', reqDe('/api/home?op=saisie&an=2025', { method: 'POST', body }), res, deps); return { code: res.statusCode, j: JSON.parse(res.corps || '{}') }; };
  const s1 = await post({ decl: 'perso', cases: { '1GB': 28675 } });
  assert.equal(s1.code, 200, JSON.stringify(s1.j));
  const s2 = await post({ decl: 'perso', cases: { '1GB': 28765 } });
  assert.equal(s2.code, 423, JSON.stringify(s2.j));
  assert.equal(memoire.get('saisie:perso:2025').manuel.cases['1GB'], 28675, 'rien n’est remplacé sans motif');
  const s3 = await post({ decl: 'perso', cases: { '1GB': 28765 }, motif: 'erreur de recopie de la case 1GB' });
  assert.equal(s3.code, 200, JSON.stringify(s3.j));
  const v = memoire.get('versions:perso:2025');
  const liste = Array.isArray(v) ? v : Object.values(v || {}).flat().filter((x) => x && x.cle);
  assert.ok(liste.some((x) => x.cle === 'saisie|manuel' && x.motif === 'erreur de recopie de la case 1GB'), JSON.stringify(v));
}));

test('08/12 (n° 5) : op=feuille perso sert les cases de déficits et leur année (config/fiscalite.json)', async () => {
  const { casesDeficitsLMNP } = await import('../api/_declaration_controles.js');
  const c = casesDeficitsLMNP(2026);
  assert.equal(c['5GD'], 2019); assert.equal(c['5GE'], 2020); assert.equal(Object.keys(c).length, 10);
  const src = fs.readFileSync(new URL('../api/_ops_compta.js', import.meta.url), 'utf8');
  assert.match(src, /casesDeficits: \(await import\('\.\/_declaration_controles\.js'\)\)\.casesDeficitsLMNP\(an\)/);
});

testVraisPerso('P7 (D140, 14/12) : registre réel 2025 = déficits SANS année ; la route reprend l’année d’origine écrite (config/lmnp.json › deficitsParOrigine), même source que la 2042 produite', () => coupe(async () => {
  const deps = { jeton: async () => 'at', aujourdhui: '2026-12-14', lire: async () => ({}), ecrire: async () => {},
    chiffres: async () => ({ fiscal: { deficitsParAn: { debut: [{ an: null, montant: 2193700 }] } } }) };
  const res = resDe(); await traiter('deficits', reqDe('/api/home?op=deficits&an=2025'), res, deps);
  const j = JSON.parse(res.corps);
  assert.equal(j.ok, true, `${j.ecarts} ${j.points}`);
  assert.deepEqual(j.lignes.map((x) => [x.case, x.monQG, x.declare]), [['5GE', 14219, 14219], ['5GF', 7718, 7718]]);
  assert.match(j.origine, /Fideliance/, 'source de l’année d’origine dite');
  // total différent de la répartition écrite : rien n’est réparti en silence, le point « sans année » reste
  const deps2 = { ...deps, chiffres: async () => ({ fiscal: { deficitsParAn: { debut: [{ an: null, montant: 2193800 }] } } }) };
  const r2 = resDe(); await traiter('deficits', reqDe('/api/home?op=deficits&an=2025'), r2, deps2);
  const j2 = JSON.parse(r2.corps);
  assert.equal(j2.ok, false);
  assert.match(j2.points.join(' '), /sans année d'origine/);
  // registre sans déficits lus : jamais « Mon QG 0 € » ni source d'origine affichée
  const deps3 = { ...deps, chiffres: async () => ({ fiscal: {} }) };
  const r3 = resDe(); await traiter('deficits', reqDe('/api/home?op=deficits&an=2025'), r3, deps3);
  const j3 = JSON.parse(r3.corps);
  assert.equal(j3.ok, null);
  assert.match(j3.points.join(' '), /non lu/);
  assert.equal(j3.origine, undefined);
}));
