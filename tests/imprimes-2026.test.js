// Lot e65-imprimes : listes des cases des imprimés officiels de 2026, lues une fois dans les PDF et figées ici.
// config/imprimes-2026.json : 2572, DAS2, 2561, 2777 (une entrée par case). config/cases-2042.json : 2042, 2042 C, 2042 C PRO et
// 2042 RICI (codes page par page). La conformité aux PDF, hors dépôt, est prouvée par la relecture du lot, pas par ce test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const FS = 'config/imprimes-2026.json';
const FP = 'config/cases-2042.json';
const S = lire(FS);
const P = lire(FP);
const REVOIR = 'modèle 2026, à revoir au millésime 2027';

/** compte par clé @param {any[]} l @param {(x: any) => string} f */
const parCle = (l, f) => l.reduce((n, x) => ({ ...n, [f(x)]: (n[f(x)] || 0) + 1 }), /** @type {Record<string, number>} */ ({}));

test('IMP-1 : millésime, statut, source, exclusions et empreinte de chaque PDF écrits ; aucune suite de 5 chiffres', () => {
  for (const [f, L] of /** @type {[string, any][]} */ ([[FS, S], [FP, P]])) {
    assert.equal(L.millesime, 2026, f);
    assert.ok(L.statut.startsWith(REVOIR), `${f} : statut du millésime`);
    assert.ok(L.source.includes('www.impots.gouv.fr') && L.regle, `${f} : source ou règle`);
    assert.ok(!/\d{5,}/.test(JSON.stringify(L)), `${f} : suite de 5 chiffres (numéro CERFA ou montant ?)`);
    for (const [n, i] of Object.entries(L.imprimes)) assert.match(i.empreintePdf, /^[a-p]{64}$/, `${f} ${n} : empreinte du PDF`);
  }
  assert.equal(P.revenus, 2025, 'les 2042 de 2026 portent sur les revenus 2025');
  assert.ok(P.exclus.length >= 3);
  for (const [n, i] of Object.entries(S.imprimes)) {
    assert.ok(i.exclus.length && i.edition, `${n} : exclusions ou édition`);
    if (n.startsWith('DAS2')) assert.ok(i.edition === '01-2027' && i.statut.includes('versées en 2026'), `${n} : édition 01-2027, statut propre`);
    else assert.equal(i.statut, undefined, `${n} : statut du fichier`);
    // étape 81 : millésime lu par entrée ; 2026 exigé hors DAS2 (édition 01-2027 dite ci-dessus)
    if (!n.startsWith('DAS2')) assert.match(i.edition, /^(01-)?2026$/, `${n} : millésime 2026`);
  }
});

test('IMP-2 : nombre de cases par imprimé et par cadre figé', () => {
  /** @type {Record<string, Record<string, number>>} */ const attendu = {
    '2572-SD': { 'I-A': 7, 'II-A': 6, 'II-B': 26, 'II-C': 27, 'II-D': 1, 'II-E': 1, III: 5, IV: 3, V: 7, VI: 4, recapitulatif: 19 },
    'DAS2-T-SD': { totaux: 5, feuillets: 2 },
    'DAS2-I': { 1: 4, 2: 7, 3: 2, montants: 16 },
    2561: { payeur: 14, informations: 7, beneficiaire: 9, 'complement-beneficiaire': 6, 'montant-brut': 7, 'prelevement-liberatoire': 3, 'prelevements-sociaux-deja-appliques': 3, 'de-ruyter': 2, 'assurance-vie-moins-8-ans': 4, 'assurance-vie-plus-8-ans': 3, dac1: 3, 'revenu-fixe': 2, minibons: 2, cessions: 2, pea: 9, 'epargne-retraite': 5, 'credit-impot': 3, pep: 2, frais: 1 },
    '2561 bis': { payeur: 14, informations: 7, beneficiaire: 9, 'complement-beneficiaire': 6, 'instruments-a-terme': 3, 'pea-pme': 11, 'capital-risque': 2, 'carried-interest': 2, 'bons-de-caisse': 2, 'cessions-bons-capitalisation': 9, 'fcpr-fpci': 14, fpi: 11, peac: 6 },
    '2561 ter': { payeur: 8, beneficiaire: 7, informations: 3, 'complement-beneficiaire': 4, justificatif: 9, 'plus-values': 2 },
    '2777-SD': { entete: 5, paiement: 7, 1: 6, 2: 22, 3: 2, 4: 3, 5: 26, 6: 4, 7: 43, 8: 2, 9: 28, 10: 52, 11: 10, 12: 4, 13: 2 },
    // étape 81 (lot imprimes-81-4) : comptes du repère des cases dessinées (controle-cases.py), cadre = page pour la 2044
    2044: { 'page 1': 70, 'page 2': 98, 'page 3': 132, 'page 4': 73 },
    '2033-F': { '2033-F': 87 },
    '2033-G': { '2033-G': 83 },
    '2065-bis': { G: 15, H: 54, I: 2, J: 14, K: 2 },
  };
  /** @type {Record<string, number>} */ const total = { '2572-SD': 106, 'DAS2-T-SD': 7, 'DAS2-I': 29, 2561: 87, '2561 bis': 96, '2561 ter': 33, '2777-SD': 216, 2044: 373, '2033-F': 87, '2033-G': 83, '2065-bis': 87 };
  assert.deepEqual(Object.keys(S.imprimes).sort(), Object.keys(attendu).sort());
  for (const [n, i] of Object.entries(S.imprimes)) {
    assert.deepEqual(parCle(i.cases, (c) => c.cadre), attendu[n], n);
    assert.equal(i.cases.length, total[n], n); assert.equal(i.nombre, total[n], `${n} : nombre écrit`);
  }
  assert.equal(S.imprimes['DAS2-I'].parBeneficiaire, true);
});

test('IMP-3 : chaque case nommée, identifiant unique, code de la forme de son imprimé ; un code partagé seulement sur sa ligne', () => {
  /** @type {Record<string, RegExp | null>} */ const forme = { '2572-SD': /^(\d\d|A\d)$/, 'DAS2-T-SD': null, 'DAS2-I': null, 2561: /^[A-Z]{2}$/, '2561 bis': /^[A-Z]{2}$/, '2561 ter': null, '2777-SD': /^([A-Z]{2}|A[AB][A-I])$/, 2044: /^(\d{3}(bis)?|[A-K])$/, '2033-F': /^9\d\d$/, '2033-G': /^9\d\d$/, '2065-bis': /^[a-j]$/ };
  // étape 81 : aucune forme neuve qui accepte tout
  for (const n of ['2044', '2033-F', '2033-G', '2065-bis']) for (const x of ['x', '99999', 'ZZZZ', '0']) assert.ok(!forme[n]?.test(x), `${n} : forme trop large (${x})`);
  for (const [n, i] of Object.entries(S.imprimes)) {
    const ids = new Set();
    /** @type {Record<string, string>} */ const ligneDe = {};
    for (const c of i.cases) {
      const id = `${c.ligne}|${c.colonne}`;
      assert.ok(c.cadre && c.ligne && c.colonne && c.libelle, `${n} : case ${id} incomplète`);
      assert.ok(!ids.has(id), `${n} : case ${id} en double`); ids.add(id);
      for (const r of c.renvoi2042 || []) assert.match(r, /^\d[A-Z]{2}$/, `${n} ${id} : renvoi`);
      if (c.code === null) continue;
      const f = forme[n];
      assert.ok(f && f.test(c.code), `${n} ${id} : code ${c.code}`);
      // QR (2777) : quatre totaux à payer sous le même code ; ailleurs un code appartient à une seule ligne
      if (c.code !== 'QR') { assert.equal(ligneDe[c.code] ?? c.ligne, c.ligne, `${n} : code ${c.code} sur deux lignes`); ligneDe[c.code] = c.ligne; }
    }
  }
  assert.equal(S.imprimes['2777-SD'].cases.filter((/** @type {any} */ c) => c.code === 'QR').length, 4);
  assert.equal(S.imprimes['2777-SD'].cases.filter((/** @type {any} */ c) => c.colonne === 'taux').length, 7);
});

test('IMP-4 : famille 2042, nombre par page, codes de forme connue, répétés seulement là où l\'imprimé les répète', () => {
  /** @type {Record<string, number[]>} */ const attendu = {
    2042: [2, 25, 112, 66], '2042 C': [53, 52, 47, 50], '2042 C PRO': [15, 68, 54, 57, 49, 59, 60, 25], '2042 RICI': [27, 44, 39, 29, 35, 23, 51, 49, 39, 41, 55, 53],
  };
  /** @type {Record<string, Record<string, number>>} */ const repetes = { 2042: { F: 2, G: 2, X: 2, Z: 2 }, '2042 C': {}, '2042 C PRO': { '5FA': 3 }, '2042 RICI': { '7QF': 2, '7QH': 2 } };
  assert.deepEqual(Object.keys(P.imprimes).sort(), Object.keys(attendu).sort());
  /** @type {Map<string, string>} */ const vus = new Map();
  for (const [n, i] of Object.entries(P.imprimes)) {
    assert.deepEqual(Object.keys(i.pages), attendu[n].map((_, k) => String(k + 1)), `${n} : pages`);
    assert.deepEqual(Object.values(i.pages).map((/** @type {any} */ l) => l.length), attendu[n], `${n} : cases par page`);
    const codes = /** @type {string[]} */ (Object.values(i.pages).flat());
    assert.equal(i.nombre, codes.length, `${n} : nombre écrit`);
    for (const [p, l] of Object.entries(i.pages)) for (const c of l) assert.match(c, n === '2042' && p === '2' ? /^[A-Z]$/ : /^([\dØ][A-Z]{2}|B[DE][A-Z]|RS[EFH])$/, `${n} p. ${p} : ${c}`);
    assert.deepEqual(Object.fromEntries(Object.entries(parCle(codes, (c) => c)).filter(([, k]) => k > 1)), repetes[n], `${n} : codes répétés`);
    for (const c of new Set(codes)) { assert.ok(!vus.has(c), `${c} : dans ${vus.get(c)} et ${n}`); vus.set(c, n); }
  }
});

test('IMP-5 : chaque case de la 2042 utilisée par l\'appli est sur un imprimé, sauf exceptions dites', () => {
  // 0VA : case de la déclaration en ligne, pas imprimée. (5NZ retirée de l'action 40 par le lot e40-3 : absente des imprimés des revenus 2025.)
  const absentes = ['0VA'];
  const net = (/** @type {string} */ c) => c.replace('Ø', '0');
  /** @type {Record<string, Set<string>>} */ const par = {};
  for (const [n, i] of Object.entries(P.imprimes)) par[n] = new Set(/** @type {string[]} */ (Object.values(i.pages).flat()).map(net));
  /** @type {string[]} */ const manquent = [];
  const parcourir = (/** @type {any} */ o) => {
    if (!o || typeof o !== 'object') return;
    if (par[o.formulaire] && o.case && !par[o.formulaire].has(o.case)) manquent.push(o.case);
    Object.values(o).forEach(parcourir);
  };
  parcourir(lire('config/efi.json'));
  const actions = lire('config/perso.json').papiersFiscaux.declaration.actions; // réglages privés ou inventés selon la machine
  assert.ok(actions['40'].length && actions['41'].length, 'config/perso.json : actions 40 et 41');
  const tous = new Set(Object.values(par).flatMap((s) => [...s]));
  for (const c of [...actions['40'], ...actions['41']]) if (/^\d[A-Z]{2}$/.test(c) && !tous.has(c)) manquent.push(c);
  assert.deepEqual([...new Set(manquent)].filter((c) => !absentes.includes(c)), []);
});
