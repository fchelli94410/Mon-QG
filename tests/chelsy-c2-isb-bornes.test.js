// Lot chelsyC2-isb : impôt nul établi par borne haute du résultat fiscal (plan refaire-zero/chelsy/plan-c2-isb.md v2 relu « pro »).
// Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { borneIs } from '../compta/faits/is-bornes.js';
import { rfAssocie, lireComptesSci } from '../compta/faits/comptes-sci.js';
import { statutImpot } from '../compta/faits/liasse-entite.js';

const AN = 2029;
const CFG = { od: { don: { charge: '623800' }, sci: { produit: '761000', charge: '655000', liste: [{ id: 'sci-a', compte_courant: '455000' }, { id: 'sci-b', compte_courant: '455001' }] },
  is_bornes: { charges_admises: ['622600'], titres_sci: ['261000'] } } };
const b = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit, statut: 'prouve' });
const SCI = { sci: [{ id: 'sci-a', exercice: `${AN}-12-31`, ir: true, rf_associe: 100, raison_rf: null }, { id: 'sci-b', exercice: `${AN}-12-31`, ir: true, rf_associe: 200, raison_rf: null }], a_prouver: [] }; // inventé
const qpA = { source: 'qp-sci-a', lignes: [{ compte: '455000', debit: 50000, credit: 0 }, { compte: '761000', debit: 0, credit: 50000 }] }; // inventé
const qpB = { source: 'qp-sci-b', lignes: [{ compte: '655000', debit: 10000, credit: 0 }, { compte: '455001', debit: 0, credit: 10000 }] }; // inventé
const J = (/** @type {any} */ x = {}) => ({
  version_code: 'journal-15', controles: { ok: true, a_prouver: [] }, comparaison: { resultat_avant_is: { appli: 20000 } }, sources: { sci: 'jeu:sci' }, // inventé
  balance: { '622600': b(30000, 0), '623800': b(100000, 0), '761000': b(0, 50000), '655000': b(10000, 0), '261000': b(5000, 0) }, // inventé
  statuts: [{ quoi: 'don', statut: 'a-prouver' }, { quoi: 'quote-part SCI sci-a', statut: 'a-prouver' }], ecritures: [qpA, qpB], ...x });
const go = (/** @type {any} */ j, /** @type {any} */ s = SCI, cle = 'jeu:sci') => borneIs({ an: AN, cfg: CFG, journal: j, sci: s, sciCle: cle });

test('déficit : borne = RAI − quotes-parts comptables + part 2072 (+ 50 c par SCI) + don, impôt nul établi', () => {
  // 200 − (500 − 100) + (100 + 200 + 1) + 1 000 = 1 101 € > 0 : pas établi ; avec RAI −2 000 € : −1 099 € établi
  const r1 = go(J());
  assert.equal(r1.etabli, false);
  assert.equal(r1.borne, 1101);
  const r2 = go(J({ comparaison: { resultat_avant_is: { appli: -200000 } } })); // inventé
  assert.equal(r2.etabli, true);
  assert.equal(r2.borne, -1099);
});

test('gardes : chaque cas non couvert donne null, jamais un zéro', () => {
  const neg = { comparaison: { resultat_avant_is: { appli: -200000 } } }; // inventé
  const cas = [
    ['journal absent', go(null)],
    ['contrôles faux', go(J({ ...neg, controles: { ok: false, a_prouver: [] } }))],
    ['grand livre absent', go(J({ comparaison: null }))],
    ['autre jeu sci', go(J(neg), SCI, 'jeu:autre')],
    ['statut 408 non prouvé', go(J({ ...neg, statuts: [{ quoi: '408 X|2029', statut: 'a-prouver' }] }))],
    ['charge hors liste blanche', go(J({ ...neg, balance: { ...J().balance, '671200': b(100, 0) } }))],
    ['compte 698', go(J({ ...neg, balance: { ...J().balance, '698000': b(100, 0) } }))],
    ['titres hors SCI', go(J({ ...neg, balance: { ...J().balance, '261900': b(100, 0) } }))],
    ['charge à prouver', go(J({ ...neg, controles: { ok: true, a_prouver: [{ compte: '622600', source: 'banque|1', montant: 100 }] } }))],
    ['charge du notaire à prouver (chelsy-notaire-1 : compte seul en doute, borne refusée tant que la règle de borne n\'existe pas)', go(J({ ...neg, controles: { ok: true, a_prouver: [{ compte: '622600', source: 'notaire-provision', montant: 100 }] } }))],
    ['entrée de banque au bilan à prouver', go(J({ ...neg, controles: { ok: true, a_prouver: [{ compte: '467000', source: 'banque|1', montant: -100 }] } }))],
    ['761 hors quote-part', go(J({ ...neg, ecritures: [qpA, qpB, { source: 'banque|2', lignes: [{ compte: '761000', debit: 0, credit: 100 }] }] }))],
    ['2072 non lue', go(J(neg), { ...SCI, sci: [SCI.sci[0], { ...SCI.sci[1], rf_associe: null, raison_rf: 'catégorie fiscale du résultat autre que l\'impôt sur les sociétés' }] })],
    ['produit débité à prouver', go(J({ ...neg, controles: { ok: true, a_prouver: [{ compte: '768000', source: 'banque|1', montant: 100 }] } }))],
    ['OPCVM', go(J({ ...neg, balance: { ...J().balance, '503000': b(100, 0) } }))],
    ['journal d\'une autre version', go(J({ ...neg, version_code: 'journal-0' }))],
    ['réglage absent', borneIs({ an: AN, cfg: { od: {} }, journal: J(neg), sci: SCI, sciCle: 'jeu:sci' })]
  ];
  for (const [nom, r] of cas) { assert.equal(r.borne, null, nom); assert.equal(r.etabli, false, nom); assert.ok(r.raison, nom); }
});

test('lignes à prouver admises : produit, sortie de banque au bilan, compte courant de SCI, OD don et quote-part', () => {
  const r = go(J({ comparaison: { resultat_avant_is: { appli: -200000 } }, controles: { ok: true, a_prouver: [ // inventé
    { compte: '768000', source: 'banque|1', montant: -500 }, { compte: '401000', source: 'banque|2', montant: 700 }, { compte: '455001', source: 'banque|3', montant: -900 },
    { compte: '623800', source: 'don-x', montant: 100000 }, { compte: '761000', source: 'qp-sci-a', montant: -50000 }] } })); // inventé
  assert.equal(r.etabli, true);
});

test('ligne 28 de la 2072 : catégorie IS exigée, une seule ligne, montant lu', () => {
  const bloc = (/** @type {string} */ cat, /** @type {string[]} */ l28) => ['ASSOCIE n° 1', ...l28.map((x) => `28   Résultat fiscal de l'associé (RE35 * % de détention)   ${x}`), '3      N° SIREN    123456789', `4      Catégorie fiscale du résultat    ${cat}`];
  assert.deepEqual(rfAssocie(bloc('Impôt sur les sociétés', ['213'])), { euros: 213, raison: null }); // inventé
  assert.deepEqual(rfAssocie(bloc('Impôt sur les sociétés', ['(1 234)'])), { euros: -1234, raison: null }); // inventé
  assert.equal(rfAssocie(bloc('Impôt sur le revenu', ['213'])).euros, null);
  assert.equal(rfAssocie(bloc('Impôt sur les sociétés', ['213', '214'])).euros, null);
  assert.equal(rfAssocie(bloc('Impôt sur les sociétés', [])).euros, null);
  assert.equal(rfAssocie(bloc('Impôt sur les sociétés', ['1,46'])).euros, null);
  assert.equal(lireComptesSci('', { an: AN, siren_entite: '1', siren_sci: '2' }).rf_associe, null);
});

test('statut de l\'impôt : 0 établi seulement avec le texte « résultat fiscal exact à prouver »', () => {
  const cases = { '2033-B|352': { statut: 'a-prouver', imprime: 0 }, '2033-B|354': { statut: 'a-prouver', imprime: 300 } }; // inventé
  const s = statutImpot(cases, {}, null, null, { borne: -250, etabli: true, raison: null, detail: {} }); // inventé
  assert.equal(s.centimes, 0);
  assert.equal(s.statut, 'etabli');
  assert.equal(s.texte, 'impôt 0 € établi, résultat fiscal exact à prouver (-300 cabinet, -250 appli)');
  const n = statutImpot(cases, {}, null, null, { borne: null, etabli: false, raison: 'journal absent', detail: null });
  assert.equal(n.centimes, null);
  assert.equal(n.statut, 'a-prouver');
  assert.equal(statutImpot(cases, {}, null, null, null).centimes, null);
});
