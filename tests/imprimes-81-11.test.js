// Lot imprimes-81-11 (28/12/2026) : cases de la DRI imprimées jusqu'aux revenus 2024 seulement (DSCA, DSEA), et source écrite de DSAE.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { construireFeuille } from '../api/_feuille.js';
import { feuillePerso } from '../api/_signature.js';
import { casesPreparees } from '../api/_perso.js';

const lire = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));
const EFI = lire('efi.json').perso, S = lire('imprimes-2026.json').statuts_81;
const sources = { declaration: [{ nom: 'essai' }] };
const f = (/** @type {number} */ an, /** @type {any} */ cases, /** @type {any} */ n1 = null) => construireFeuille(EFI, { cases, controles: [] }, { an, sources, n1, imprimes: null });
const raison = (/** @type {any} */ x, /** @type {string} */ c) => x.raisons.filter((/** @type {string} */ r) => r.includes(c) && r.includes('2024'));

test('IMP81-11 : jusqu_aux_revenus = une année entière, sur DSCA et DSEA seulement', () => {
  const l = EFI.lignes.filter((/** @type {any} */ x) => 'jusqu_aux_revenus' in x);
  assert.deepEqual(l.map((/** @type {any} */ x) => [x.case, x.jusqu_aux_revenus]), [['DSCA', 2024], ['DSEA', 2024]]);
});

test('IMP81-11 : feuille 2024 et feuille 2025 inchangées', () => {
  const cases = { DSAE: 1, DSAA: 10, DSCA: 20, DSEA: 30 };
  const sans = { ...EFI, lignes: EFI.lignes.map((/** @type {any} */ x) => { const y = { ...x }; delete y.jusqu_aux_revenus; return y; }) };
  const avant = (/** @type {number} */ an, /** @type {any} */ c) => construireFeuille(sans, { cases: c, controles: [] }, { an, sources, imprimes: null });
  const a = f(2024, cases), b = f(2025, { DSAE: 1, DSEC: 40, DSAA: 0 });
  assert.deepEqual(a.lignes.map((/** @type {any} */ x) => x.case), ['DSAE', 'DSAA', 'DSCA', 'DSEA']);
  assert.equal(a.empreinte, avant(2024, cases).empreinte); assert.deepEqual(a.raisons, avant(2024, cases).raisons);
  assert.equal(b.empreinte, avant(2025, { DSAE: 1, DSEC: 40, DSAA: 0 }).empreinte); assert.deepEqual(b.raisons, avant(2025, { DSAE: 1, DSEC: 40, DSAA: 0 }).raisons);
});

test('IMP81-11 : après 2024, toute valeur sur DSCA ou DSEA est refusée avec sa raison ; zéro, faux ou absent ne dit rien', () => {
  for (const an of [2025, 2026]) {
    for (const v of [20, -20, '1200', true, 0.4, NaN]) { const x = f(an, { DSCA: v }); assert.equal(raison(x, 'DSCA').length, 1, `${an} ${v}`); assert.equal(x.signable, false); assert.equal(raison(x, 'DSEA').length, 0); }
    for (const v of [0, false, null, undefined, '']) { const x = f(an, { DSCA: v }); assert.equal(raison(x, 'DSCA').length, 0, `${an} ${v}`); assert.equal(x.lignes.length, 0); }
    assert.equal(raison(f(an, { DSEA: 5 }), 'DSEA').length, 1);
    assert.ok(f(an, { DSCA: 20 }).lignes.some((/** @type {any} */ x) => x.case === 'DSCA'), 'la valeur reste montrée');
  }
});

test('IMP81-11 : le verrou seul : feuille 2025 signable, avec le vrai état des imprimés, puis refusée dès que DSCA ou DSEA porte une valeur', () => {
  const g = (/** @type {any} */ cases) => construireFeuille(EFI, { cases, controles: [] }, { an: 2025, sources });
  assert.equal(g({ DSAA: 10 }).signable, true, 'jumeau sain');
  for (const c of ['DSCA', 'DSEA']) for (const v of [20, -20, '1200']) {
    const x = g({ DSAA: 10, [c]: v });
    assert.equal(x.signable, false, `${c} ${v}`); assert.equal(x.raisons.length, 1); assert.equal(raison(x, c).length, 1);
  }
});

test('IMP81-11 : valeur de l’an dernier (n1) : ligne non proposée après 2024, sans raison ; les autres cases restent comparées', () => {
  const x = f(2025, { DSAA: 10 }, { cases: { DSCA: 20, DSEC: 40 } });
  assert.deepEqual(x.lignes.map((/** @type {any} */ y) => y.case), ['DSAA', 'DSEC']);
  assert.equal(raison(x, 'DSCA').length, 0);
  assert.ok(f(2024, { DSAA: 10 }, { cases: { DSCA: 20 } }).lignes.some((/** @type {any} */ y) => y.case === 'DSCA'));
});

test('IMP81-11 : déclaration préparée de bout en bout : chiffre fourni jamais perdu', async () => {
  const prep = (/** @type {any} */ fournis) => feuillePerso(2026, null, { annee2026: { fournis } }, {});
  const a = /** @type {any} */ (await prep({ DSCA: { montant: 1200, le: '2026-12-08' } }));
  assert.equal(raison(a, 'DSCA').length, 1); assert.equal(raison(a, 'DSEA').length, 0); assert.equal(a.signable, false);
  assert.ok(a.lignes.some((/** @type {any} */ x) => x.case === 'DSCA' && x.montant === 1200 && x.sources.length));
  const t = /** @type {any} */ (await prep({ DSEA: { montant: '1200', le: '2026-12-08' } }));
  assert.equal(raison(t, 'DSEA').length, 1);
  const s = casesPreparees({ an: 2026, annee: { fournis: { DSCA: { montant: 1200 } } } });
  assert.ok(s.manquants.some((m) => m.case === 'DSCA' && /date/.test(m.texte))); assert.equal(s.cases.DSCA, undefined);
  for (const v of [1200, '1200', { valeur: 1200, le: '2026-12-08' }]) {
    const p = casesPreparees({ an: 2026, annee: { fournis: { DSCA: /** @type {any} */ (v) } } });
    assert.ok(p.manquants.some((m) => m.case === 'DSCA') && !('DSCA' in p.cases), `mal écrit : ${JSON.stringify(v)}`);
  }
  for (const v of [undefined, {}, { montant: 0, le: '2026-12-08' }, { montant: 0 }, { montant: false }]) {
    const p = casesPreparees({ an: 2026, annee: { fournis: { DSCA: v } } });
    assert.ok(!p.manquants.some((m) => m.case === 'DSCA') && !('DSCA' in p.cases), JSON.stringify(v));
  }
});

test('IMP81-11 : corrective des revenus 2025 qui ajoute DSCA : refus', async () => {
  const cfg = { annee2025: { cases2042: { source: 'déposée', cases: { DSAA: 10 }, corrective: { source: 'corrective', cases: { DSCA: 20 } } } } };
  const x = /** @type {any} */ (await feuillePerso(2025, null, cfg));
  assert.equal(raison(x, 'DSCA').length, 1); assert.equal(x.signable, false);
});

test('IMP81-11 : source de DSAE écrite (déclaration déposée, pas la notice) ; DSCA et DSEA datées, sans dire qu’elles n’existent plus', () => {
  const e = S.DRI.hors_notice; // lot 81-12 : raisons gardées, hors des cases de la notice
  assert.match(e.DSAE, /déclarations? déposées? en ligne des revenus 2024 et 2025/); assert.match(e.DSAE, /non vu dans la notice/);
  for (const c of ['DSCA', 'DSEA']) { assert.match(e[c], /déclaration déposée en ligne des revenus 2024/); assert.match(e[c], /non vu sur celle des revenus 2025/); assert.doesNotMatch(e[c], /n'existe plus/); }
  assert.match(EFI.lignes.find((/** @type {any} */ x) => x.case === 'DSAE').clair, /affilié/);
});
