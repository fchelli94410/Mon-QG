// 04/12 (bonne pratique 2.5) : le schéma de la base est écrit dans le dépôt et vérifié contre la vraie base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TABLES, GARDEES, FONCTIONS, schemaDepuisOpenapi, ecartsSchema, blocsFonctions, blocsProcedures, ecartsFonctions } from '../api/_schema.js';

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

test('table gardée hors de l\'appli : un seul nom exact excusé, tout autre écart reste dit', () => {
  const base = () => ({ tables: Object.fromEntries(Object.entries(TABLES).map(([t, c]) => [t, [...c]])), fonctions: Object.fromEntries(Object.entries(FONCTIONS).map(([f, p]) => [f, [...p]])) });
  const avec = () => { const b = base(); b.tables.qg_serrer_avant = ['id', 'x']; return b; };
  assert.deepEqual(Object.keys(GARDEES), ['qg_serrer_avant']);
  for (const t of Object.keys(GARDEES)) assert.equal(TABLES[t], undefined, 'jamais une table de l\'appli');
  assert.deepEqual(ecartsSchema(avec()), []);
  assert.deepEqual(ecartsSchema(base()), [], 'effacée un jour : pas un écart');
  for (const t of ['qg_serrer_avant2', 'qg_serrer', 'compta_inconnue']) { const b = avec(); b.tables[t] = ['id']; assert.deepEqual(ecartsSchema(b), [`table ${t} pas décrite dans le dépôt`]); }
  const b = avec(); b.tables.qg_etat.push('neuve'); b.tables.qg_taches.pop(); b.fonctions.qg_neuve = [];
  assert.equal(ecartsSchema(b).length, 3);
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

test('procédures : à part des fonctions, comparées comme elles ; aucune n’efface une ligne', () => {
  const sql = readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8'), p = blocsProcedures(sql), tout = { ...blocsFonctions(sql), ...p };
  assert.deepEqual(Object.keys(p), ['qg_serrer']); assert.ok(!Object.hasOwn(blocsFonctions(sql), 'qg_serrer'));
  assert.doesNotMatch(p.qg_serrer, /\b(delete|drop|truncate)\b/i);
  assert.match(sql, /revoke all on procedure public\.qg_serrer\([^)]*\) from public, anon, authenticated;/);
  assert.deepEqual(ecartsFonctions(tout, sql), []);
  assert.match(ecartsFonctions({ ...tout, qg_serrer: tout.qg_serrer + ' x' }, sql).join(), /qg_serrer : texte différent/);
  assert.match(ecartsFonctions({ ...tout, qg_autre: 'CREATE OR REPLACE PROCEDURE' }, sql).join(), /qg_autre : texte pas recopié/);
});

test('texte des fonctions : identique malgré espaces de fin et « ; », écart signalé dans les deux sens', () => {
  const sql = readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8');
  const b = { ...blocsFonctions(sql), ...blocsProcedures(sql) };
  const vu = Object.fromEntries(Object.entries(b).map(([f, t]) => [f, t.replace(/\n/g, '  \n') + '\n']));
  assert.deepEqual(ecartsFonctions(vu, sql), []);
  const e = ecartsFonctions({ ...vu, qg_sujet: vu.qg_sujet.replace('limit 8', 'limit 9'), qg_nouvelle: 'x' }, sql).join(' | ');
  assert.match(e, /qg_sujet : texte différent/);
  assert.match(e, /qg_nouvelle : texte pas recopié/);
  assert.match(ecartsFonctions({ qg_sujet: vu.qg_sujet }, sql).join(), /qg_chercher absente de la base/);
});

test('C186 : un mot rare est compté dans toute la mémoire (401 textes au plus), les filtres viennent après', () => {
  const f = blocsFonctions(readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8')).qg_chercher;
  // un filtre dans le comptage ferait relire tous les textes d'un mot courant ailleurs ; lignes entières : « and » changé en « or » ou filtre retiré = échec
  assert.ok(f.includes("lot := array(select x.id from (select m.id from public.qg_memoire m where m.tsv @@ to_tsquery('french', quote_literal(mots[i]) || ':*') offset 0) x limit 401);"));
  assert.ok(f.includes('if cardinality(lot) <= 400 then ids := ids || array(select m.id from public.qg_memoire m where m.id = any(lot) and (sources is null or m.source = any(sources)) and (depuis is null or m.quand >= depuis) and (jusqua is null or m.quand <= jusqua)); end if;'));
  assert.equal(f.split('ids := ids || lot;').length, 2, 'le lot non filtré n’est jamais ajouté (seule l’étape des niveaux, déjà filtrée, le fait)');
});

test('C184 : qg_chercher cherche d’abord les textes qui ont tous les mots, et garde la recherche complète', () => {
  const f = blocsFonctions(readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8')).qg_chercher;
  assert.match(f, /for niv in reverse cardinality\(mots\)\.\.2 loop/);
  assert.match(f, /exit when cardinality\(lot\) >= voulu;/);
  assert.equal(f.match(/ts_rank_cd\(m\.tsv, tq_or, 32\)/g).length, 2, 'même note dans les deux chemins');
  assert.match(f, /m\.id = any\(ids\)/);
  assert.match(f, /tq_or is not null and m\.tsv @@ tq_or/);
});
