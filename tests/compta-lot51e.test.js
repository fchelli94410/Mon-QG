// Lot 51e (étape 51, 23/12/2026) : un test par choix comptable (config/decisions-compta.json) et par règle de classement des sociétés
// (config/classement-entites.json), bloquant en recette. Tableau : tests/regles-choix.json ; essais : tests/aide-pannes.js. Exemples inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { classer } from '../compta/preuves/classement.js';
import { reglesTestees, metriques, RAISONS } from '../scripts/tableau-pro.mjs';
import { reglesDe } from '../compta/faits/banque-entite.js';
import { RACINE, ecartsChoix, ecartsEntites, empreinteChoix, empreinteRegle, lancer, parPaquets, refusPanne, voitLaPanne } from './aide-pannes.js';

const lire = (/** @type {string} */ f) => JSON.parse(fs.readFileSync(path.join(RACINE, f), 'utf8'));
const CHOIX = lire('config/decisions-compta.json').choix, ENTITES = lire('config/classement-entites.json').entites, T = lire('tests/regles-choix.json');
// seuls choix admis sans test, faute de code : la liste ne s'allonge que par une relecture de ce fichier
const SANS_TEST = ['correction-erreur-comptable', 'correction-erreur-fiscale', 'part-charges-tantiemes'];
const CODE = ['compta', 'api'].flatMap((d) => fs.readdirSync(path.join(RACINE, d), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.m?js$/.test(f.name)).map((f) => fs.readFileSync(path.join(f.parentPath, f.name), 'utf8'))).join('\n');
const rendue = (/** @type {any} */ l, /** @type {string} */ e, /** @type {any} */ cfg = reglesDe(e)) => classer(l, cfg);

test('51e : chaque choix comptable a sa ligne, à jour ; sans test = liste fermée, et jamais cité dans le code', () => {
  const e = ecartsChoix(CHOIX, T.choix, SANS_TEST, CODE);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(CHOIX.length >= 36, 'aucun choix perdu');
});

test('51e : chaque test nommé réussit sans la panne et échoue avec elle, sur une comparaison', async () => {
  const lignes = T.choix.filter((/** @type {any} */ l) => !l.sans_test);
  const r = await parPaquets(lignes, 4, voitLaPanne);
  const e = lignes.map((/** @type {any} */ l, /** @type {number} */ i) => r[i] && `${l.id} : ${r[i]}`).filter(Boolean);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(lignes.length >= 33, 'aucune ligne perdue');
});

test('51e : chaque règle FCI et Chelsy a sa ligne, dans l\'ordre, et son exemple la rend', () => {
  const e = ecartsEntites(ENTITES, T.entites, rendue);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(T.entites.length >= 23, 'aucune règle perdue');
});

test('51e : choix ajouté, retiré, changé, double, sans « non_couvert » ou « sans test » hors liste : vu', () => {
  const ligne = (/** @type {string} */ id) => T.choix.find((/** @type {any} */ l) => l.id === id), C = 'lmnp-prorata-jours', S = SANS_TEST[0];
  const avec = (/** @type {(c: any[], l: any[]) => void} */ f, code = '') => { const c = structuredClone(CHOIX), l = structuredClone(T.choix); f(c, l); return ecartsChoix(c, l, SANS_TEST, code); };
  const trouve = (/** @type {any[]} */ xs, /** @type {string} */ id) => xs.find((x) => x.id === id);
  assert.deepEqual(avec(() => {}), []);
  assert.match(avec((c) => { c.push({ id: 'nouveau', choix: 'x' }); }).join(), /^choix nouveau sans ligne .*"empreinte": "[0-9a-f]{16}"$/);
  assert.deepEqual(avec((c) => { c.splice(c.findIndex((x) => x.id === C), 1); }), [`ligne sans choix : ${C}`]);
  for (const k of ['choix', 'source', 'passage', 'date_texte', 'premiere_annee']) assert.match(avec((c) => { trouve(c, C)[k] = 'autre'; }).join(), new RegExp(`^choix ${C} changé`), k);
  assert.deepEqual(avec((c) => { Object.assign(trouve(c, C), { verdict: 'autre', rapport: 'autre', relecteur: 'autre' }); }), [], 'un verdict ne change pas la règle');
  assert.match(avec((_c, l) => { l.push(structuredClone(ligne(C))); }).join(), /ligne en double/);
  assert.match(avec((_c, l) => { delete trouve(l, C).non_couvert; }).join(), /« non_couvert » obligatoire/);
  for (const v of [undefined, '', ' ']) assert.match(avec((_c, l) => { trouve(l, C).prouve = v; }).join(), /« prouve » obligatoire/);
  assert.match(avec((_c, l) => { trouve(l, C).non_couvert = ['']; }).join(), /« non_couvert » obligatoire/);
  assert.match(avec((_c, l) => { const x = trouve(l, C); for (const k of ['test', 'titre', 'panne', 'prouve', 'non_couvert']) delete x[k]; x.sans_test = { raison: 'x', etape: 'y' }; }).join(), /liste fermée/);
  assert.match(avec((_c, l) => { trouve(l, S).sans_test = { raison: '' }; }).join(), /raison et étape/);
  assert.match(avec((_c, l) => { trouve(l, S).test = 'x'; }).join(), /à la fois/);
  assert.match(avec(() => {}, `// règle ${S}`).join(), /cité dans le code/);
  assert.equal(empreinteChoix(trouve(CHOIX, C)), ligne(C).empreinte);
});

test('51e : règle de société ajoutée, retirée, changée, déplacée ou cachée : vue, sans jamais montrer le motif', () => {
  const avec = (/** @type {(e: any, l: any[]) => void} */ f) => { const e = structuredClone(ENTITES), l = structuredClone(T.entites); f(e, l); return ecartsEntites(e, l, (x, ent) => rendue(x, ent, { ...reglesDe(ent), regles: e[ent].regles })); };
  assert.deepEqual(avec(() => {}), []);
  const neuve = { id: 'neuve', libelle: 'zorglub', sens: 'debit', famille: 2, categorie: { type: 'frais' }, source: 'x' };
  const ajout = avec((e) => { e.FCI.regles.push(neuve); });
  assert.match(ajout.join(), /^règle FCI › neuve : sans ligne ; .*"empreinte": "[0-9a-f]{16}"/);
  assert.ok(!ajout.join().includes('zorglub'), 'motif jamais affiché');
  assert.match(avec((e) => { e.CHELSY.regles.pop(); }).join(), /ligne sans règle : CHELSY ›/);
  assert.match(avec((e) => { e.FCI.regles[0].famille = 99; }).join(), /^règle FCI › \S+ changée/);
  assert.match(avec((e) => { e.FCI.regles.push(e.FCI.regles.shift()); }).join(), /déplacée/);
  const cache = avec((e) => { e.CHELSY.regles.unshift({ ...e.CHELSY.regles[0], id: 'neuve', libelle: '.', sens: undefined, comptes: undefined }); });
  assert.ok(cache.some((x) => /son exemple est rendu par neuve/.test(x)), cache.join('\n'));
  assert.match(avec((_e, l) => { l[0].exemple = ['x', 'autre', 'y']; }).join(), /exemple mal écrit/);
  // classement abîmé : sens ignoré, compte ignoré, catégorie perdue
  const abime = (/** @type {(r: any) => any} */ regle, sortie = (/** @type {any} */ x) => x) => ecartsEntites(ENTITES, T.entites, (x, ent) => sortie(rendue(x, ent, { ...reglesDe(ent), regles: ENTITES[ent].regles.map(regle) })));
  assert.match(abime((r) => ({ ...r, sens: undefined })).join(), /rendue malgré le sens inverse/);
  assert.match(abime((r) => ({ ...r, comptes: undefined })).join(), /rendue sur un autre compte/);
  assert.equal(abime((r) => r, (x) => ({ ...x, categorie: null })).length, T.entites.length, 'catégorie perdue : vue pour chaque règle');
  assert.equal(empreinteRegle({ b: 1, a: { d: 2, c: [3] } }), empreinteRegle({ a: { c: [3], d: 2 }, b: 1 }), 'ordre des clés sans effet');
});

test('51e : la panne est posée quelle que soit la façon de lire le fichier (import, require, readFileSync), une seule fois', () => {
  const panne = { fichier: 'config/journal-entites.json', de: '"_source": "', par: '"_source": "PANNE ' };
  const lu = (/** @type {string} */ code) => spawnSync(process.execPath, ['--import', './tests/panne-chargee.mjs', '--input-type=module', '-e', code], { cwd: RACINE, encoding: 'utf8', env: { ...process.env, PANNE: JSON.stringify(panne) } });
  const dire = 'process.stdout.write(x._source.slice(0, 12))';
  for (const [quoi, code] of [
    ['import', `import x from './config/journal-entites.json' with { type: 'json' }; ${dire}`],
    ['require', `import { createRequire } from 'node:module'; const x = createRequire(process.cwd() + '/')('./config/journal-entites.json'); ${dire}`],
    ['readFileSync', `import { readFileSync } from 'node:fs'; const x = JSON.parse(readFileSync('config/journal-entites.json', 'utf8')); ${dire}`],
    ['readFileSync sans encodage', `import fs from 'node:fs'; const x = JSON.parse(fs.readFileSync(new URL('file://' + process.cwd() + '/config/journal-entites.json')).toString()); ${dire}`]
  ]) {
    const r = lu(code);
    assert.equal(r.stderr, 'PANNE POSEE\n', quoi);
    assert.match(r.stdout, /^PANNE (?!PANNE)/, quoi);
  }
});

test('51e : test inutile, absent, double, sauté ou panne qui casse le programme : refusé avec sa raison', async () => {
  const bon = T.choix.find((/** @type {any} */ l) => l.id === 'lmnp-prorata-jours'), p = bon.panne;
  const dit = async (/** @type {any} */ x, /** @type {RegExp} */ attendu) => assert.match(String(await voitLaPanne({ ...bon, ...x })), attendu);
  await Promise.all([
    dit({ panne: { ...p, de: '/** Part de l\'année', par: '/** Portion de l\'année' } }, /panne non vue/),
    dit({ panne: { ...p, de: 'export function dotationTheorique(', par: 'export function (((' } }, /titre introuvable|casse le programme/),
    dit({ panne: { ...p, de: 'const v = cts(l.valeur), j = joursAmortis(l.debut, an);', par: 'const v = inconnue, j = null;' } }, /casse le programme/),
    dit({ panne: { fichier: 'compta/faits/ca3-entite.js', de: 'option pour les débits : non traitée', par: 'autre' } }, /jamais chargé/),
    dit({ titre: `${bon.titre} x` }, /introuvable/),
    dit({ test: 'tests/inconnu.test.js' }, /fichier de test absent/),
    dit({ test: 'compta/preuves/part-privee.js' }, /mal écrit/)
  ]);
  for (const [x, attendu] of /** @type {[any, RegExp][]} */ ([
    [{ ...p, de: 'morceau inconnu' }, /vu 0 fois/], [{ ...p, de: 'annee' }, /vu \d+ fois/], [{ ...p, par: p.de }, /mal écrite/], [null, /mal écrite/],
    [{ fichier: 'tests/aide-regles.js', de: 'a', par: 'b' }, /non permis/], [{ fichier: 'config/../tests/aide-regles.js', de: 'a', par: 'b' }, /non permis/], [{ fichier: 'config/decisions-compta.json', de: 'a', par: 'b' }, /non permis/],
    [{ fichier: 'compta/preuves/inconnu.js', de: 'a', par: 'b' }, /fichier absent/], [{ fichier: 'compta/preuves/liasse.js', de: "'liasse-10';", par: "'liasse-9';" }, /ligne de version/], [{ fichier: 'compta/preuves/liasse.js', de: "'liasse-10'", par: "'autre'" }, /ligne de version/]
  ])) assert.match(String(refusPanne(x)), attendu);
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-51e-'));
  try {
    const f = path.join(dossier, 'x.test.js');
    fs.writeFileSync(f, "import { test } from 'node:test';\ntest('double', () => {});\ntest('double', () => {});\ntest('saute', { skip: 'données absentes' }, () => {});\ntest('long', async () => { await new Promise((r) => setTimeout(r, 20000)); });\ntest('dièse # et (signes) \\\\ .*', () => {});\n");
    const etats = await Promise.all([['double'], ['saute'], ['long', null, 1500], ['dièse # et (signes) \\ .*']].map(([t, q, ms]) => lancer(f, /** @type {any} */ (t), q, /** @type {any} */ (ms))));
    assert.deepEqual(etats.map((x) => x.etat), ['double', 'saute', 'trop-long', 'ok']);
  } finally { fs.rmSync(dossier, { recursive: true }); }
});

test('51e : métrique 8 du tableau : testés, en partie, sans test ; verte seulement si tout est testé', () => {
  const j = { choix: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }, l = { choix: [{ id: 'a', titre: 'x', entiere: true, non_couvert: [] }, { id: 'b', titre: 'x', non_couvert: ['reste'] }], entites: [{ id: 'r' }] }, r = { regles: [{ id: 'q' }, { id: 's' }] };
  const m = reglesTestees(j, l, r);
  assert.deepEqual([m.id, m.vert], ['8', false]);
  assert.match(m.valeur, /3 règles de classement testées/); assert.match(m.valeur, /choix comptables : 1 testés, 1 en partie, 1 sans test \(c\)/); assert.match(m.valeur, /hors config\/decisions-ecarts\.json/);
  assert.equal(reglesTestees({ choix: [{ id: 'a' }] }, l, r).vert, true);
  assert.equal(reglesTestees({ choix: [{ id: 'a' }, { id: 'b' }] }, l, r).vert, false, '« en partie » n\'est jamais « testé »');
  for (const faux of [{}, { entiere: 'true' }, { entiere: true, non_couvert: ['reste'] }]) assert.match(reglesTestees({ choix: [{ id: 'a' }] }, { choix: [{ id: 'a', titre: 'x', non_couvert: [], ...faux }], entites: [{ id: 'r' }] }, r).valeur, /0 testés, 1 en partie/, 'liste vide seule : jamais « testé »');
  for (const abime of [null, {}, { choix: 'x' }]) assert.equal(reglesTestees({ choix: [{ id: 'a' }] }, /** @type {any} */ (abime), r).vert, false, 'tableau abîmé = rouge');
  assert.equal(reglesTestees(j, { choix: [null, { id: 'a', titre: 'x' }], entites: [] }, r).vert, false, 'ligne mal écrite = sans test');
  const vrai = metriques({}).find((x) => x.id === '8');
  assert.deepEqual(vrai, reglesTestees()); assert.ok(vrai.vert || RAISONS()['8'], 'rouge sans raison');
});
