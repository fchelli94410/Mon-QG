// Lot A22a (action 22, 23/12/2026) : une case à 0 qui ne repose que sur le FEC du cabinet (aucune écriture, aucun compte) n’est plus
// « prouvee » mais « lu-cabinet » (le 0 du cabinet seul ne suffit pas). Données fictives (montants inventés, entiers en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { lireCases2033B, liasse2033B, arrondiEuro, VERSION_LIASSE, ORDRE_STATUTS, HORS_LOT_LIASSE } from '../compta/preuves/liasse.js';
const REGLES = createRequire(import.meta.url)('../config/liasse_is.json').resultat;

const pad = (/** @type {string} */ s, /** @type {number} */ n) => s.padEnd(n);
// page fictive au format de la plaquette : libellé + code à gauche, colonne N (finit avant l'en-tête N-1), colonne N-1
const L = (/** @type {string} */ lib, /** @type {string} */ n, /** @type {string} */ n1) => `${pad(lib, 60)}${n.padStart(18)}${n1.padStart(22)}`;
const PAGE = (/** @type {string[]} */ corps) => [
  `${pad('', 40)}COMPTE DE RESULTAT SIMPLIFIE            DGFiP N° 2033-B-SD2026`,
  `${pad('', 64)}Exercice N clos le     Exercice N-1 clos le`,
  ...corps].join('\n');
const BASE = [
  L('      Production vendue services 218', '1 000', '900'),
  L('      Total des produits d\'exploitation (I) 232', '1 000', '900'),
  L('      Autres charges externes 242', '600', '500'),
  L('      Impôts, taxes 244', '100', '90'),
  L('      Dotations aux amortissements 254', '700', '600'),
  L('      Total des charges d\'exploitation (II) 264', '1 400', '1 190'),
  L('      1 - RÉSULTAT D\'EXPLOITATION (I - II) 270', '(400)', '(290)'),
  L('      Charges financières (V) 294', '100', '80'),
  L('      BÉNÉFICE OU PERTE 310', '(500)', '(370)'),
  `${pad('      Reporter le bénéfice col. 1, le déficit col. 2 312', 70)}314${'500'.padStart(26)}`,
  L('      Amortissements non déductibles 318', '500', ''),
  L('      Résultat fiscal 352', '', '12'),
];
// FEC fictif : produits 706 (1 000), charges 606 (600), 635 (100), 6811 (700), 661 (100)
const E = (/** @type {string} */ cle, /** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD') => ({ cle, compte, journal, date: '2025-06-30', debit, credit, libelle: cle });
const FEC = [E('v', '706000', 0, 100000), E('a', '606000', 60000, 0), E('t', '635100', 10000, 0), E('d', '681100', 70000, 0), E('i', '661100', 10000, 0), E('ouv', '606000', 99900, 0, 'AN')];
const ECARTS = {
  comptes: [
    { compte: '606000', egal: 60000, rapprochees: [{ ligne: 'b1', montant: 60000 }], pieces: [] },
    { compte: '635100', egal: 10000, rapprochees: [], pieces: [{ piece: 'p1', montant: 10000 }] },
    { compte: '661100', egal: 10000, rapprochees: [{ ligne: 'b2', montant: 10000 }], pieces: [] },
  ],
  ecarts: [
    { cle: 'v', sens: 'fec', compte: '706000', montant: -100000, statut: 'autre-etape', source: 'src', cause: 'étape 3' },
    { cle: 'd', sens: 'fec', compte: '681100', montant: 70000, statut: 'autre-etape', cause: 'dotation' },
  ],
};
const JUGE = { texte: PAGE(BASE), fichier: 'x.pdf', sha256: 'f'.repeat(64), accuse: 'accusé fictif' };
const base = (/** @type {any} */ o = {}) => liasse2033B({ an: 2025, fec: FEC, ecarts: ECARTS, verdicts: [{ ligne: 'b1', verdict: 'reliee', montant_ocr: false }, { ligne: 'b2', verdict: 'reliee', montant_ocr: false }],
  lignes: [{ id: 'b1', bien: 'b' }, { id: 'b2', bien: 'b' }], pieces: [{ cle: 'p1', bien: 'b' }], acceptes: [], juge: JUGE, journauxOuverture: ['AN'], regles: REGLES, sources: { src: { prouvee: true, raison: '' } }, ...o });
const cas = (/** @type {any} */ r, /** @type {string} */ k) => r.cases.find((/** @type {any} */ x) => x.case === k);

test('version de la liasse montée (liasse-10)', () => { assert.equal(VERSION_LIASSE, 'liasse-10'); });

test('2033-B : case sans aucun compte au FEC (ex. 209) = « lu-cabinet » avec la cause du cabinet seul, plus « prouvee »', () => {
  const juge = { ...JUGE, texte: PAGE([L('      Ventes de marchandises 209', '', ''), ...BASE]) };
  const r = base({ juge }), c = cas(r, '209');
  assert.ok(c, 'case 209 rendue (lue à 0 sur la plaquette)');
  assert.equal(c.statut, 'lu-cabinet'); assert.match(c.causes[0].cause, /cabinet seulement/);
  assert.ok(!r.cases.some((/** @type {any} */ x) => x.statut === 'prouvee' && x.cabinet === 0 && x.fec_centimes === 0 && !x.causes.length), 'aucune case à 0 sans compte reste prouvée');
});

test('2033-B : case dont les comptes sont rapprochés banque + pièce vérifiée = inchangée (prouvée)', () => {
  const r = base();
  assert.equal(cas(r, '242').statut, 'prouvee'); assert.equal(cas(r, '244').statut, 'prouvee'); assert.equal(cas(r, '218').statut, 'prouvee');
});

test('2033-B : un total dont une composante n’a aucun compte perd « prouvee » (232, 270, 310 et suivants)', () => {
  const r = base();
  for (const k of ['232', '270', '310', '312', '314']) assert.notEqual(cas(r, k).statut, 'prouvee', k);
  assert.equal(cas(r, '232').statut, 'lu-cabinet', 'produits : 209, 210… sans compte');
});

test('2033-B : 318 sans aucun compte de dotation (254 absent) n’est pas « prouvee »', () => {
  const fec = FEC.filter((l) => l.compte !== '681100');
  const ec = { ...ECARTS, ecarts: ECARTS.ecarts.filter((x) => x.compte !== '681100') };
  const r = base({ fec, ecarts: ec });
  assert.notEqual(cas(r, '318').statut, 'prouvee');
});

test('non-régression : la baisse des cases à 0 du cabinet seul est admise par config (liasse-10, choix « pro ») ; une autre case perdue reste refusée', async () => {
  const { nonRegression } = await import('../api/_compta_liasse_suivi.js');
  const req = createRequire(import.meta.url), tp = req('../config/tableau-pro.json'), dc = req('../config/decisions-compta.json');
  const choix = dc.choix.find((/** @type {any} */ c) => c.id === 'lmnp-zero-cabinet');
  assert.equal(choix.verdict, 'pro'); assert.match(choix.source, /NEP 500/);
  const avant = { version: 'liasse-9', prouvees_journal: ['2033-B|209', '2033-B|242'], prouvees_sans_ecriture: ['2033-A|172', '2033-C|400'] };
  const apres = { version: 'liasse-10', prouvees_journal: [], prouvees_sans_ecriture: [] };
  const r = nonRegression(avant, apres, tp.baisses, dc.choix);
  assert.deepEqual(r.admises, ['2033-A|172', '2033-B|209', '2033-C|400']); assert.deepEqual(r.refusees, ['2033-B|242']);
  assert.ok(!tp.baisses.some((/** @type {any} */ x) => x.cases.includes('*')), 'cases nommées une par une');
});

test('2033-B : compte du FEC soldé à 0 dans l’exercice (écritures qui s’annulent) = case sans détail, « lu-cabinet » avec la cause', () => {
  const fec = [...FEC, E('s1', '641000', 5000, 0), E('s2', '641000', 0, 5000)]; // inventé
  const juge = { ...JUGE, texte: PAGE([L('      Salaires et traitements 250', '', ''), ...BASE]) };
  const c = cas(base({ fec, juge }), '250');
  assert.ok(c, 'case 250 rendue'); assert.equal(c.statut, 'lu-cabinet'); assert.match(c.causes[0].cause, /cabinet seulement/);
});
