// Lot imprimes-81-12 (28/12/2026) : notice DRI des revenus 2025 recomptée sur son PDF ; sept codes « à relire » levés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { imprimesDuFoyer, raisonsImprimes } from '../api/_feuille.js';
import { imprimesLus } from '../api/_config.js';

const S = JSON.parse(readFileSync(new URL('../config/imprimes-2026.json', import.meta.url), 'utf8')), D = S.statuts_81.DRI, I = /** @type {any} */ (imprimesLus(S.millesime));
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
// Codes imprimés dans le PDF (pdftotext, tous les DS + deux lettres), par première lettre après « DS » ; écrits ici sans passer par la config.
const PDF = { A: 'ABCD', B: 'ABCD', C: 'CDEFGHIJKLNZ', D: 'CDEFGHIJKLNZ', E: 'CDMN', F: 'ABCD', G: 'ABCDEF', H: 'ABCD', I: 'AB', P: 'ABCD', Q: 'AB', R: 'AB', S: 'ABCD', T: 'ABCD', U: 'AB', V: 'AB', X: 'AB', Y: 'AB', Z: 'AB' };
const codesPdf = Object.entries(PDF).flatMap(([a, l]) => [...l].map((b) => `DS${a}${b}`));

test('IMP81-12 : la liste DRI est celle du PDF, dans les deux sens : 78 codes, aucun manque, aucun en trop', () => {
  assert.equal(codesPdf.length, 78);
  assert.deepEqual(D.cases.map((/** @type {any} */ c) => c.code).sort(), codesPdf.sort());
  assert.equal(D.nombre, 78); assert.deepEqual([D.a_relire, D.ecarts], [[], {}]);
  assert.match(D.empreintePdf, /^[a-p]{64}$/); assert.match(D.pdf.lu_le, /^\d\d\/\d\d\/\d{4}$/); assert.match(D.pdf.origine, /static\.impots\.gouv\.fr/);
  // mêmes contrôles que les listes lues sans PDF (erreursLue) : source officielle, date de la copie, millésime imprimé, chacun avec sa panne
  const erreurs = (/** @type {any} */ x) => [/^https:\/\/(www|static)\.impots\.gouv\.fr\//.test(x.source || '') ? '' : 'source', /^\d\d\/\d\d\/\d{4}$/.test(x.copie_du || '') ? '' : 'copie', /(en|revenus) 2025|Mars 2026/.test(x.millesime_imprime || '') ? '' : 'millésime'].filter(Boolean);
  assert.deepEqual(erreurs(D), []);
  for (const [k, v, dit] of [['source', undefined, 'source'], ['source', 'https://exemple.fr/x.pdf', 'source'], ['copie_du', undefined, 'copie'], ['millesime_imprime', 'campagne de déclaration des revenus 2024', 'millésime']]) assert.deepEqual(erreurs({ ...D, [String(k)]: v }), [dit]);
  for (const c of D.cases) assert.ok(c.libelle && c.partie && !c.raison && c.colonnes !== null && !/brouillé|à relire/.test(JSON.stringify(c)), `${c.code} : case sûre douteuse`);
  assert.match(D.declarant_source, /déclarant non dit par la notice/);
  assert.doesNotMatch(JSON.stringify(D), /PDF non rangé|à relire|peut être incomplète/, 'texte périmé');
});

test('IMP81-12 : DSGA à DSHB : activité conventionnée, bénéfice puis déficit (tous les libellés sont figés par l’empreinte de tests/imprimes-81.test.js)', () => {
  const l = (/** @type {string} */ c) => D.cases.find((/** @type {any} */ x) => x.code === c);
  for (const c of ['DSGA', 'DSGB']) { assert.equal(l(c).partie, '6-8'); assert.match(l(c).libelle, /activité conventionnée, bénéfice$/); }
  for (const c of ['DSHA', 'DSHB']) { assert.equal(l(c).partie, '6-8'); assert.match(l(c).libelle, /activité conventionnée, déficit$/); }
  assert.match(l('DSEC').libelle, /entreprise individuelle ou société à l'IS/);
});

test('IMP81-12 : DSCA et DSEA : la notice cite des rubriques supprimées, pas les codes ; ce qu’elle ne dit pas est écrit', () => {
  assert.deepEqual(Object.keys(D.hors_notice), ['DSAE', 'DSCA', 'DSEA']);
  for (const c of ['DSCA', 'DSEA']) { assert.match(D.hors_notice[c], /Rubriques supprimées/); assert.match(D.hors_notice[c], /sans écrire le code/); }
  assert.match(D.hors_notice.DSEA, /ne cite pas, parmi les rubriques supprimées, les versements d'épargne retraite/); assert.doesNotMatch(D.hors_notice.DSAE, /supprimées/);
});

test('IMP81-12, écran : recomptée et bien formée = aucun point « liste », la parution reste et bloque ; mal formée = point rouge « non écrite »', () => {
  const p = (/** @type {(d: any) => void} */ f) => { const st = copie(S.statuts_81); f(st.DRI); return /** @type {string[]} */ (imprimesDuFoyer({ ...I, foyer: ['DRI'], statuts_81: st })); };
  const juste = p(() => {});
  assert.equal(juste.length, 1); assert.match(juste[0], /^DRI : parution 2027 : parution inconnue/);
  assert.ok(raisonsImprimes(I, ['2042']).length > 0, 'feuille perso toujours bloquée par la parution');
  /** @type {[string, (d: any) => void][]} */
  const fautes = [
    ['nombre différent', (d) => { d.nombre = 77; }], ['nombre absent', (d) => { delete d.nombre; }],
    ['double à nombre égal', (d) => { d.cases[1] = { ...d.cases[0] }; }], ['code vide', (d) => { d.cases[1].code = ''; }], ['case nulle', (d) => { d.cases[1] = null; }],
    ['empreinte absente', (d) => { delete d.empreintePdf; }], ['empreinte mal formée', (d) => { d.empreintePdf = 'z'.repeat(64); }],
    ['case à relire', (d) => { d.a_relire.push({ code: 'DSZZ' }); }], ['écart restant', (d) => { d.ecarts.DSZZ = 'écart ajouté pour l’essai'; }],
    ['raison vide', (d) => { d.hors_notice.DSAE = ' '; }], ['code dans la liste et hors notice', (d) => { d.hors_notice.DSAA = d.hors_notice.DSAE; }],
    ...['cases', 'a_relire', 'ecarts', 'hors_notice', 'source', 'raison', 'controle_le'].map((k) => /** @type {[string, (d: any) => void]} */ ([`${k} absent`, (d) => { delete d[k]; }])),
    ['libellé absent', (d) => { delete d.cases[3].libelle; }], ['partie vide', (d) => { d.cases[3].partie = ' '; }], ['code en espace', (d) => { d.cases[3].code = ' '; }],
    ['cases vides', (d) => { d.cases = []; d.nombre = 0; }],
  ];
  for (const [nom, f] of fautes) { const x = p(f); assert.equal(x.length, 2, nom); assert.match(x[0], /^DRI : liste 2026 non écrite, recomptage incomplet/, nom); }
});
