// 04/12 (bonne pratique 2.5) : le schéma de la base est écrit dans le dépôt et vérifié contre la vraie base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TABLES, FONCTIONS, schemaDepuisOpenapi, ecartsSchema, blocsFonctions, ecartsFonctions } from '../api/_schema.js';

function tablesDesFichiersSql() {
  const out = {};
  for (const f of ['schema-coeur.sql', 'schema-memoire.sql', 'schema-compta-journal.sql']) {
    const s = readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8');
    for (const m of s.matchAll(/create table if not exists (\w+) \(([\s\S]*?)\n\);/g)) {
      const cols = m[2].split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('--'))
        .map((l) => l.split(/\s+/)[0].replace(/,$/, '')).filter((w) => !/^(constraint|primary|unique|check|foreign)$/i.test(w) && !w.includes('('));
      out[m[1]] = [...new Set([...(out[m[1]] || []), ...cols])];
    }
  }
  return out;
}

test('schéma attendu (api/_schema.js) = exactement les fichiers SQL du dépôt', () => {
  assert.deepEqual(TABLES, tablesDesFichiersSql());
  const sql = readFileSync(new URL('../docs/schema-memoire.sql', import.meta.url), 'utf8');
  for (const [f, params] of Object.entries(FONCTIONS)) {
    const m = new RegExp(`create or replace function ${f}\\(([^)]*)\\)`).exec(sql);
    assert.ok(m, `fonction ${f} écrite dans docs/schema-memoire.sql`);
    // « (text) » = paramètre sans nom ('') ; « () » = aucun paramètre
    const noms = m[1].trim() ? m[1].split(',').map((x) => { const w = x.trim().split(/\s+/); return w.length > 1 ? w[0] : ''; }) : [];
    assert.deepEqual(noms.sort(), params);
  }
});

test('chaque fonction rpc appelée par le code est décrite', () => {
  const src = readdirSync(new URL('../api/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL('../api/' + f, import.meta.url), 'utf8')).join('\n');
  for (const m of src.matchAll(/rpc\/(\w+)/g)) assert.ok(FONCTIONS[m[1]], `rpc/${m[1]} manque dans api/_schema.js`);
});

test('comparaison avec la vraie base : écart trouvé dans les deux sens, rien si identique', () => {
  const doc = { definitions: Object.fromEntries(Object.entries(TABLES).map(([t, c]) => [t, { properties: Object.fromEntries(c.map((x) => [x, {}])) }])),
    paths: Object.fromEntries(Object.entries(FONCTIONS).map(([f, p]) => ['/rpc/' + f, { post: { parameters: [{ in: 'body', schema: { properties: Object.fromEntries(p.map((x) => [x, {}])) } }] } }])) };
  assert.deepEqual(ecartsSchema(schemaDepuisOpenapi(doc)), []);
  doc.definitions.qg_taches.properties.nouvelle = {};
  delete doc.definitions.qg_etat.properties.maj;
  doc.definitions.qg_inconnue = { properties: { id: {} } };
  delete doc.paths['/rpc/qg_chercher'];
  const e = ecartsSchema(schemaDepuisOpenapi(doc)).join(' | ');
  assert.match(e, /qg_taches : colonnes pas décrites dans le dépôt \(nouvelle\)/);
  assert.match(e, /qg_etat : colonnes absentes de la base \(maj\)/);
  assert.match(e, /table qg_inconnue pas décrite/);
  assert.match(e, /fonction qg_chercher absente/);
});

test('texte complet des fonctions de recherche (docs/fonctions-memoire.sql) : même signature que le schéma', () => {
  const sql = readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8');
  for (const f of ['qg_chercher', 'qg_sujet']) {
    const m = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${f}\\(([^)]*)\\)\\n`).exec(sql);
    assert.ok(m, f + ' écrite en entier');
    assert.deepEqual(m[1].split(',').map((x) => x.trim().split(/\s+/)[0]).sort(), FONCTIONS[f]);
  }
  assert.deepEqual(Object.keys(blocsFonctions(sql)).sort(), Object.keys(FONCTIONS).sort(), 'toutes les fonctions de la base écrites en entier');
});

test('texte des fonctions : identique malgré espaces de fin et « ; », écart signalé dans les deux sens', () => {
  const sql = readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8');
  const b = blocsFonctions(sql);
  const vu = Object.fromEntries(Object.entries(b).map(([f, t]) => [f, t.replace(/\n/g, '  \n') + '\n']));
  assert.deepEqual(ecartsFonctions(vu, sql), []);
  const e = ecartsFonctions({ ...vu, qg_sujet: vu.qg_sujet.replace('limit 8', 'limit 9'), qg_nouvelle: 'x' }, sql).join(' | ');
  assert.match(e, /qg_sujet : texte différent/);
  assert.match(e, /qg_nouvelle : texte pas recopié/);
  assert.match(ecartsFonctions({ qg_sujet: vu.qg_sujet }, sql).join(), /qg_chercher absente de la base/);
});

test('C186 : un mot rare est compté dans toute la mémoire (101 lignes lues au plus), les filtres viennent après', () => {
  const sql = readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8');
  const f = sql.slice(sql.indexOf('FUNCTION public.qg_chercher('));
  const sonde = f.split('\n').find((l) => /limit 101\)/.test(l)) || '';
  assert.match(sonde, /tsv @@ to_tsquery/);
  assert.doesNotMatch(sonde, /sources|depuis|jusqua/, 'un filtre dans le comptage fait relire tous les textes d’un mot courant ailleurs');
  const garde = f.split('\n').find((l) => l.includes('cardinality(lot) <= 100')) || '';
  for (const x of ['m.id = any(lot)', 'm.source = any(sources)', 'm.quand >= depuis', 'm.quand <= jusqua']) assert.ok(garde.includes(x), x);
});

test('C184 : qg_chercher cherche d’abord les textes qui ont tous les mots, et garde la recherche complète', () => {
  const f = blocsFonctions(readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8')).qg_chercher;
  assert.match(f, /for niv in reverse cardinality\(mots\)\.\.2 loop/);
  assert.match(f, /exit when cardinality\(lot\) >= voulu;/);
  assert.equal(f.match(/ts_rank_cd\(m\.tsv, tq_or, 32\)/g).length, 2, 'même note dans les deux chemins');
  assert.match(f, /m\.id = any\(ids\)/);
  assert.match(f, /tq_or is not null and m\.tsv @@ tq_or/);
});
