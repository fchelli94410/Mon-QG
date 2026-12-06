// SUI1 (06/12/2026) : tableau d'avancement. Chaque indicateur est calculé à partir de ses sources (matrice, registre des
// décisions, calendrier, fiscalité, config/suivi.json, état du serveur), pour une année passée en paramètre. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { tableauSuivi, anneeSuivie, declarants, dateDe } from '../api/_suivi.js';
import { lireMatrice, lireMethode, etapes, lireDocuments } from '../api/_suivi_lire.js';
import { anneeDemandee } from '../api/_calendrier.js';
import { etatReel, INDICATEURS } from '../api/_suivi_reel.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const MATRICE = lire('docs/MATRICE-EXIGENCES.md');
const vide = async () => ({}); // état du serveur vide (etatLire rend {} pour une clé absente)
const MAINTENANT = Date.parse('2026-12-06T10:00:00Z');
const base = (o = {}) => tableauSuivi({ lire: vide, aujourdhui: '2026-12-06', maintenant: MAINTENANT, ...o });

// Comptage indépendant de la matrice (même règle que tests/matrice.test.js)
const lignesMatrice = (texte) => texte.split('\n').filter((l) => /^\| [A-Z]+\d+ \|/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

test('SUI1 : exigences lues dans la vraie matrice, état Code compté ligne par ligne', async () => {
  const t = await base({ an: 2026 });
  const attendu = lignesMatrice(MATRICE);
  assert.ok(attendu.length >= 70);
  assert.equal(t.exigences.totaux.total, attendu.length);
  for (const etat of ['fait', 'partiel', 'manque']) assert.equal(t.exigences.totaux.code[etat] || 0, attendu.filter((l) => l[2] === etat).length, etat);
  assert.equal(t.exigences.lignes.find((l) => l.id === 'SUI1').code, attendu.find((l) => l[0] === 'SUI1')[2]);
});

test('SUI1 : la matrice change, le tableau suit (rien en dur)', async () => {
  const docs = lireDocuments();
  const avant = await base({ an: 2026, documents: docs });
  const ligneSui1 = MATRICE.split('\n').find((l) => l.startsWith('| SUI1 |'));
  const changee = ligneSui1.replace(/^(\| SUI1 \|[^|]*\|) [a-z]+ \|/, '$1 manque |');
  const ajout = '| ZZ9 | Exigence de test ajoutée | partiel | tests/suivi.test.js | à écrire | api/_suivi.js | S |';
  const matrice = MATRICE.replace(ligneSui1, `${changee}\n${ajout}`);
  const apres = await base({ an: 2026, documents: { ...docs, matrice } });
  const c0 = avant.exigences.totaux.code, c1 = apres.exigences.totaux.code;
  assert.equal(apres.exigences.totaux.total, avant.exigences.totaux.total + 1);
  assert.equal(apres.exigences.lignes.find((l) => l.id === 'SUI1').code, 'manque');
  assert.equal(apres.exigences.lignes.find((l) => l.id === 'ZZ9').code, 'partiel');
  const etatSui1 = avant.exigences.lignes.find((l) => l.id === 'SUI1').code;
  const attendu = { ...c0, [etatSui1]: c0[etatSui1] - 1 };
  attendu.manque = (attendu.manque || 0) + 1;
  attendu.partiel = (attendu.partiel || 0) + 1;
  assert.deepEqual(c1, attendu);
  // matrice absente : l'écran le dit, sans inventer de chiffre
  const sans = await base({ an: 2026, documents: { ...docs, matrice: null } });
  assert.equal(sans.exigences.lisible, false);
  assert.equal(sans.exigences.totaux, null);
});

test('SUI1 : état Réel mesuré sur les données, sinon « non mesuré » ; une exigence faite = Code fait et Réel vert', async () => {
  const etat = {
    sauvegarde: { quand: '2026-12-06T03:00:00Z' },
    'compteur-nuits': { n: 4, date: '2026-12-06' },
    arrivee: { lignes: [{ nom: 'LMNP', pct: 80 }], quand: '2026-12-05T20:00:00Z' },
    'signature:lmnp:2026': { quand: '2026-12-01T10:00:00Z' }
  };
  const t = await base({ an: 2026, lire: async (k) => etat[k] || {} });
  const reel = (id) => t.exigences.lignes.find((l) => l.id === id).reel;
  assert.equal(reel('T5').etat, 'vert');
  assert.match(reel('T5').texte, /7 h/);
  assert.equal(reel('SUI2').etat, 'vert');
  assert.match(reel('SUI2').texte, /4 \/ 30/);
  assert.equal(reel('T9').etat, 'vert');
  assert.match(reel('T9').texte, /LMNP 80 %/);
  assert.equal(reel('FC1').etat, 'rouge');
  assert.match(reel('FC1').texte, /1 \/ 4 feuilles 2026/);
  assert.equal(reel('COL9').etat, 'non mesuré');
  const n = t.exigences.lignes.filter((l) => l.code === 'fait' && l.reel.etat === 'vert').length;
  assert.equal(t.exigences.totaux.faites, n);
  // sans données : rouge, jamais vert par défaut
  const v = await base({ an: 2026 });
  assert.equal(v.exigences.lignes.find((l) => l.id === 'T5').reel.etat, 'rouge');
  assert.equal(v.exigences.lignes.find((l) => l.id === 'SUI2').reel.etat, 'rouge');
  // sauvegarde trop vieille
  const vieux = etatReel('T5', /** @type {any} */ ({ etat: { sauvegarde: { quand: '2026-12-04T00:00:00Z' } }, maintenant: MAINTENANT }));
  assert.equal(vieux.etat, 'rouge');
  // un indicateur qui plante est rouge, avec sa cause
  assert.equal(etatReel('X', /** @type {any} */ ({}), { X: () => { throw new Error('boum'); } }).etat, 'rouge');
  assert.ok(Object.keys(INDICATEURS).every((id) => lignesMatrice(MATRICE).some((l) => l[0] === id)), 'chaque indicateur porte sur une exigence de la matrice');
});

test('SUI1 : les 10 étapes lues dans la méthode et le registre des décisions', async () => {
  const t = await base({ an: 2026 });
  const n = lireMethode(lire('docs/PROMPT-CADRAGE-COMPTA.md')).length;
  assert.ok(n >= 10);
  assert.equal(t.etapes.liste.length, n);
  assert.equal(t.etapes.liste[0].etat, 'validée');
  assert.match(t.etapes.liste[0].decision, /^D\d+$/);
  const total = Object.values(t.etapes.compte).reduce((a, b) => a + b, 0);
  assert.equal(total, n);
  // une décision nouvelle ferme l'étape 7 et ouvre la 8 : le tableau suit
  const methode = lire('docs/PROMPT-CADRAGE-COMPTA.md');
  const decisions = lire('docs/DECISIONS.md').replace('| D21 |', '| D99 | 10/01/2027 | Tests verts ; étape 7 fermée, étape 8 (recette) ouverte | — | — | test |\n| D21 |');
  const e = etapes(methode, decisions);
  assert.equal(e[6].etat, 'validée');
  assert.equal(e[6].le, '10/01/2027');
  assert.equal(e[7].etat, 'en cours');
  assert.equal(e[8].etat, 'à faire');
});

test('SUI1 : année en paramètre (échéances, lois, préalables), rien de 2026 en dur', async () => {
  assert.equal(anneeSuivie('2026-12-06'), 2026);
  assert.deepEqual(anneeDemandee(null, '2026-12-06'), { an: 2026 });
  assert.deepEqual(anneeDemandee('2027', '2026-12-06'), { an: 2027 });
  for (const x of ['2019', '2028', '2026.5', 'abc', '02026', ' 2026', '2026.0', '+2026', '2e3']) assert.ok('erreur' in anneeDemandee(x, '2026-12-06'), x);
  assert.equal(anneeSuivie('2027-05-10'), 2026);
  assert.equal(anneeSuivie('2027-07-01'), 2027);
  assert.equal(dateDe('{an+1}-02-28', 2030), '2031-02-28');
  const calendrier = { echeances: [
    { id: 'liasse-fci-2027', quoi: 'Liasse FCI', qui: ['FCI'], regle: 'liasse', annee: 2028 },
    { id: 'liasse-lmnp-2027', quoi: 'Liasse LMNP', qui: ['LMNP'], regle: 'liasse', annee: 2028 },
    { id: 'cfe-2026', quoi: 'CFE', qui: ['FCI'], date: '2026-12-15' },
    { id: 'x-2027', quoi: 'Sans date' }
  ] };
  const fiscalite = { loiFinances2028: { statut: 'publiée', mesures: [] }, gels: {} };
  const suivi = {
    sirens: { FCI: { siren: '123456789', source: 'Kbis de test' } },
    prealables: [{ id: 'espace-pro', quoi: 'Espace pro', parDeclarant: true, echeance: '{an}-12-15' }, { id: 'relecteur', quoi: 'Relecteur', echeance: '{an+1}-02-28' }],
    faits: { 2027: { 'espace-pro:FCI': { le: '2027-11-02' } } }
  };
  const t = await tableauSuivi({ an: 2027, aujourdhui: '2027-12-20', maintenant: Date.parse('2027-12-20T10:00:00Z'), lire: vide, calendrier, fiscalite, suivi });
  assert.equal(t.an, 2027);
  assert.deepEqual(t.echeances.liste.map((e) => e.id), ['liasse-fci-2027', 'liasse-lmnp-2027']);
  assert.deepEqual(t.echeances.sansDate, ['x-2027']);
  assert.equal(t.lois.loiFinances.annee, 2028);
  assert.equal(t.lois.loiFinances.statut, 'publiée');
  assert.equal(t.lois.gel.date, null);
  const p = Object.fromEntries(t.prealables.map((x) => [x.id, x]));
  assert.deepEqual(Object.keys(p).sort(), ['espace-pro:FCI', 'espace-pro:LMNP', 'relecteur']);
  assert.equal(p['espace-pro:FCI'].etat, 'fait');
  assert.equal(p['espace-pro:FCI'].siren, '123456789');
  assert.equal(p['espace-pro:FCI'].sourceSiren, 'Kbis de test');
  assert.equal(p['espace-pro:LMNP'].etat, 'en retard');
  assert.equal(p['espace-pro:LMNP'].siren, null);
  assert.equal(p.relecteur.etat, 'à faire');
  assert.equal(p.relecteur.echeance, '2028-02-28');
  assert.deepEqual(declarants(calendrier, 2026), []);
  assert.equal(etatReel('T1', /** @type {any} */ ({ an: 2027, echeances: t.echeances.liste, sansDate: t.echeances.sansDate })).etat, 'rouge');
});

test('SUI1 : à l’écran (route, page, rendu des nombres reçus)', async () => {
  assert.match(lire('api/home.js'), /'suivi'\]\.includes\(op\)/);
  assert.match(lire('api/_ops_compta.js'), /op === 'suivi'/);
  assert.ok(JSON.parse(lire('vercel.json')).rewrites.some((r) => r.source === '/suivi' && r.destination === '/suivi.html'));
  assert.match(lire('public/suivi.html'), /suivi\.js/);
  assert.match(lire('public/comptes.js'), /href="\/suivi"/);
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/suivi.js'), ctx);
  const t = await base({ an: 2026 });
  const page = ctx.globalThis.QGSuivi.html(t);
  assert.match(page, /Tableau d’avancement 2026/);
  assert.match(page, new RegExp(`Exigences : ${t.exigences.totaux.faites} faites sur ${t.exigences.totaux.total}`));
  assert.match(page, new RegExp(`Les ${t.etapes.liste.length} étapes`));
  assert.match(page, /Loi de finances 2027/);
  assert.match(page, /SIREN à renseigner/);
  assert.match(page, /SIREN 534399787, source : Kbis du 10\/03\/2026/);
  assert.ok(lireMatrice(MATRICE).every((x) => page.includes(`<b>${x.id}</b>`)), 'chaque exigence est à l’écran');
});

test('SUI1 : SUI3 sans donnée = « non mesuré » (jamais vert) ; liste réelle d’etatLire comptée', async () => {
  const sans = await base({ an: 2026 });
  assert.equal(sans.exigences.lignes.find((l) => l.id === 'SUI3').reel.etat, 'non mesuré');
  // forme réelle d'etatLire pour une liste : { 0: …, _maj }
  const lit = async (k) => (k === 'demandes-defaut' ? { 0: { classe: 'défaut', quand: '2026-12-01', cause: 'x' }, _maj: '2026-12-06' } : {});
  const avec = await base({ an: 2026, lire: lit });
  const r = avec.exigences.lignes.find((l) => l.id === 'SUI3').reel;
  assert.equal(r.etat, 'rouge');
  assert.match(r.texte, /1 demande « défaut »/);
  const vide = await base({ an: 2026, lire: async (k) => (k === 'demandes-defaut' ? { _maj: '2026-12-06' } : {}) });
  assert.equal(vide.exigences.lignes.find((l) => l.id === 'SUI3').reel.etat, 'vert');
});

test('SUI1 : un texte de la matrice ou du registre n’est jamais du HTML à l’écran', async () => {
  const docs = lireDocuments();
  const piege = '<script>alert(1)</script>';
  const matrice = docs.matrice.replace(/^(\| SUI1 \| )/m, `$1${piege} `);
  const decisions = docs.decisions.replace('| D21 |', `| D98 | 07/12/2026 | ${piege} étape 7 fermée | — | — | test |\n| D21 |`);
  const t = await base({ an: 2026, documents: { ...docs, matrice, decisions } });
  assert.ok(t.exigences.lignes.find((l) => l.id === 'SUI1').exigence.includes(piege));
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/suivi.js'), ctx);
  const page = ctx.globalThis.QGSuivi.html(t);
  assert.ok(!page.includes('<script>'), 'balise script échappée');
  assert.match(page, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

test('SUI1 : appel réel de /api/home?op=suivi (session simulée) ; année hors bornes = 400 ; sans session = 401', async () => {
  process.env.APP_PASSWORD = 'mdp-test-suivi';
  process.env.NOTION_TOKEN = 'jeton-test';
  const cookie = 'qg_session=' + crypto.createHmac('sha256', process.env.APP_PASSWORD).update('mon-qg-session-v1').digest('hex');
  const { default: home } = await import('../api/home.js');
  const appel = async (url, headers = { cookie }) => {
    const r = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = String(b || ''); }, status(c) { this.statusCode = c; return this; } };
    await home({ method: 'GET', url, headers, query: Object.fromEntries(new URL(url, 'http://x').searchParams) }, r);
    return { code: r.statusCode, json: r.body ? JSON.parse(r.body) : null };
  };
  const ok = await appel('/api/home?op=suivi&an=2026');
  assert.equal(ok.code, 200);
  assert.equal(ok.json.an, 2026);
  assert.equal(ok.json.exigences.totaux.total, lignesMatrice(MATRICE).length);
  assert.equal(ok.json.exigences.lignes.find((l) => l.id === 'SUI3').reel.etat, 'non mesuré', 'base non branchée : rien lu, rien de vert');
  const max = new Date().getFullYear() + 1;
  for (const an of ['2019', String(max + 1), 'x']) assert.equal((await appel(`/api/home?op=suivi&an=${an}`)).code, 400, an);
  assert.equal((await appel(`/api/home?op=feuille&decl=fci&an=${max + 1}`)).code, 400);
  assert.equal((await appel('/api/home?op=suivi&an=2026', {})).code, 401);
});

test('année : une seule règle, côté serveur ; l’écran n’en calcule aucune et ne propose pas d’année hors bornes', async () => {
  const feuille = lire('public/feuille.js');
  assert.doesNotMatch(feuille, /getMonth|getFullYear/, 'la feuille ne choisit pas l’année elle-même');
  assert.match(feuille, /j\.an/, 'elle affiche l’année renvoyée par le serveur');
  assert.match(lire('api/_ops_compta.js'), /send\(res, 200, \{ an, feuille:/);
  const max = Number(new Date().toISOString().slice(0, 4)) + 1;
  const t = await base({ an: max, aujourdhui: new Date().toISOString().slice(0, 10) });
  assert.deepEqual(t.bornes, { min: 2020, max });
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/suivi.js'), ctx);
  const page = ctx.globalThis.QGSuivi.html(t);
  assert.ok(!page.includes(`?an=${max + 1}`), 'pas de lien vers une année refusée (400)');
  assert.ok(page.includes(`?an=${max - 1}`));
});
