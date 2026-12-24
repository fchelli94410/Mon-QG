// Lot A24h (suite de A24g) : nom court du fournisseur accepté quand la banque prouve le même compte bénéficiaire, cas de docs/lancements/LOT-A24h.json.
// Vendeurs, dates, comptes et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dettesCloture } from '../compta/preuves/dettes-cloture.js';

const M = 40000, CPT = '00123456789', BIC = 'ABCDFRPP123';
const P = (/** @type {any} */ x = {}) => ({ cle: 'a#1', fichier: 'a', empreinte_fichier: 'e-a', domaine: 'lmnp', type: 'facture', vendeur: 'DUPIN LYON', date: '2025-12-30', montant: M, bien: 'bx', page: 1, montant_verifie: true, ...x });
/** libellé de virement émis @param {string} pour @param {any} [x] */
const vir = (pour, { cpt = `CPT ${CPT}`, chez = `CHEZ: ${BIC}`, motif = 'dec25' } = {}) => `000001 VIR EUROPEEN EMIS LOGITEL | POUR: ${pour} | 19 01 BQ 1234500678 ${cpt} | REF: 1111111111111 | MOTIF: ${motif} | ${chez}`;
const L = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle, compte = 'banque-a') => ({ id, compte, date, montant, libelle });
const PAIE = L('L1', '2026-01-19', -M, vir('Dupin')), REF = L('R1', '2025-01-20', -5700, vir('DUPIN LYON')), LOIN = L('z', '2026-03-20', -5, 'PAIN');
const calcul = (/** @type {any[]} */ lignes, /** @type {any[]} */ apres = [PAIE], /** @type {any} */ piece = {}) => /** @type {any} */ (dettesCloture({ an: 2025, fec: [], soldes: { 401: 0, 408: 0 }, journauxOuverture: ['AN'], pieces: [P(piece)], liens: [{ piece: 'a#1', ligne: null }], lignes,
  suivantes: [...apres, LOIN], biens: [{ id: 'bx', nomCourt: 'Bx', type: 'bien' }], quotePart: [], immobilisations: [], textes: new Map(), banqueComplete: true, parts: {} }));
const refuse = (/** @type {any} */ r) => { assert.deepEqual(r.dettes, []); assert.ok(r.a_part[0].raisons.some((/** @type {string} */ x) => /tous les mots du vendeur/.test(x)), JSON.stringify(r.a_part)); };

test('A24h : nom court accepté quand un autre débit vers le même compte et la même banque porte le nom complet ; ligne de preuve citée, compte jamais écrit', () => {
  for (const r of [calcul([REF]), calcul([], [PAIE, L('R1', '2026-02-10', -5700, vir('DUPIN LYON'))])]) {
    assert.deepEqual(r.dettes.map((/** @type {any} */ d) => [d.montant, d.paiement.ligne, d.paiement.nom_prouve_par]), [[M, 'L1', 'R1']]);
    assert.ok(!JSON.stringify(r).includes(CPT) && !JSON.stringify(r).includes(BIC));
  }
});

test('A24h : nom complet dans le débit : accepté sans regarder le compte, comme avant', () => {
  const d = calcul([], [L('L1', '2026-01-19', -M, 'VIR EMIS POUR: Dupin Lyon')]).dettes; assert.equal(d.length, 1); assert.ok(!('nom_prouve_par' in d[0].paiement));
});

test('A24h : sans débit de référence, autre compte, autre banque, crédit, autre compte du client, ville dans le motif seulement : refusé', () => {
  refuse(calcul([]));
  for (const x of [{ libelle: vir('DUPIN LYON', { cpt: 'CPT 00987654321' }) }, { libelle: vir('DUPIN LYON', { chez: 'CHEZ: WXYZFRPP123' }) }, { libelle: vir('DUPIN LYON', { chez: '' }) }, { montant: 5700 }, { compte: 'banque-b' },
    { libelle: vir('DUPIN', { motif: 'travaux Lyon' }) }, { libelle: vir('DUPINET LYON') }, { libelle: vir('DUPIN LYON').replace('| POUR: DUPIN LYON', '').replace('dec25', 'POUR: Dupin Lyon') }]) refuse(calcul([{ ...REF, ...x }]));
});

test('A24h : débit payé sans compte, avec deux comptes ou deux banques, ou compte trop court : refusé', () => {
  for (const x of [{ cpt: '' }, { chez: '' }, { motif: 'CPT 00987654321' }, { motif: 'CHEZ: WXYZFRPP123' }, { cpt: 'CPT 1234' }]) refuse(calcul([REF], [{ ...PAIE, libelle: vir('Dupin', x) }]));
  refuse(calcul([{ ...REF, libelle: vir('DUPIN LYON', { cpt: 'CPT ABCDEFGHIJ' }) }], [{ ...PAIE, libelle: vir('Dupin', { cpt: 'CPT ABCDEFGHIJ' }) }]));
});

test('A24h : compte bénéficiaire partagé (un débit vers lui sans mot du vendeur dans « POUR: », même d’un autre compte du client) : refusé', () => {
  for (const l of [vir('MARTIN'), vir('MARTIN', { motif: 'Dupin Lyon' }), `VIR EMIS CPT ${CPT} CHEZ: ${BIC} Dupin`]) {
    refuse(calcul([REF, L('S', '2025-06-02', -900, l, 'banque-b')])); refuse(calcul([REF], [PAIE, L('S', '2026-02-02', -900, l)]));
  }
  assert.equal(calcul([REF, L('S', '2025-06-02', 900, vir('MARTIN'))]).dettes.length, 1); // crédit : ne dit rien du bénéficiaire
});

test('A24h : le nom prouvé ne lève aucune autre raison ; libellé absent sans panne', () => {
  const seule = (/** @type {any} */ r, /** @type {RegExp} */ re) => { assert.deepEqual(r.dettes, []); assert.equal(r.a_part[0].raisons.length, 1); assert.match(r.a_part[0].raisons[0], re); };
  seule(calcul([REF], undefined, { date: '2025-10-05' }), /trop éloigné/);
  seule(calcul([REF, L('m', '2025-11-19', -M, vir('Dupin'))]), /récurrent/);
  seule(calcul([REF], [{ ...PAIE, libelle: vir('Dupin').replace('VIR ', 'CARTE ') }]), /carte/);
  seule(dettesClotureCourte(), /assez loin/);
  assert.equal(calcul([REF, /** @type {any} */ ({ ...REF, id: 'n', libelle: null })]).dettes.length, 1);
});
const dettesClotureCourte = () => { const e = { ...LOIN, date: '2026-01-22' }; return /** @type {any} */ (dettesCloture({ an: 2025, fec: [], soldes: { 401: 0, 408: 0 }, journauxOuverture: ['AN'], pieces: [P()], liens: [{ piece: 'a#1', ligne: null }], lignes: [REF], suivantes: [PAIE, e],
  biens: [{ id: 'bx', nomCourt: 'Bx', type: 'bien' }], quotePart: [], immobilisations: [], textes: new Map(), banqueComplete: true, parts: {} })); };

test('A24h : l’exercice écrit le nom de la banque, l’année suivante l’identifiant du compte : reconnus comme le même compte, jamais ceux d’une autre banque', () => {
  const suivis = JSON.parse(readFileSync(new URL('../config/comptes-suivis.json', import.meta.url), 'utf8')).comptes.filter((/** @type {any} */ c) => c.entites.includes('LMNP'));
  assert.equal(new Set(suivis.map((/** @type {any} */ c) => c.banque)).size, suivis.length); // un seul compte par banque
  const [a, b] = suivis, loin = { ...LOIN, compte: a.id }, paie = { ...PAIE, compte: a.id };
  assert.equal(calcul([{ ...REF, compte: a.banque }], [paie, loin]).dettes.length, 1);
  refuse(calcul([{ ...REF, compte: b.banque }], [paie, loin]));
});
