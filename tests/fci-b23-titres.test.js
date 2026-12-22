// Lot FCI-B2-3-1 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3.md v2, relu « pro ») : pièce OD d'achat ou de vente
// de titres prouvée par UNE opération de l'historique contrôlé du compte-titres (même date, type, frais imprimés = débit du compte de
// frais, net imprimé = crédit (achat) ou débit (vente) du compte titres). Données inventées, montants en centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventaireEntite, RAISONS_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { lectureTitres } from '../compta/faits/historique-titres.js';

const ti = { id: 'ti', objet: 'o', comptes: ['511111', '622222', '766666'], regle: 'x', source: 'S', piece: 'pi', action: '32 quater',
  preuve: { type: 'titres', entree: 'titres', compte: '511111', frais: '622222', fraisRegle: '622222' } };
const cfg = { journaux: ['OD'], rubriques: [ti] };
const e = (compte, piece, date, debit, credit) => ({ compte, piece, date, journal: 'OD', libelle: 'L', debit, credit });
// achat : brut au débit, net (brut + frais) au crédit, frais au débit ; vente : brut au crédit, net (brut − frais) au débit
const achat = (p, date, brut, frais) => [e('511111', p, date, brut, 0), e('511111', p, date, 0, brut + frais), e('622222', p, date, frais, 0)];
const vente = (p, date, brut, frais) => [e('511111', p, date, 0, brut), e('511111', p, date, brut - frais, 0), e('622222', p, date, frais, 0)];
const op = (cle, date, type, montant, frais) => ({ cle, date, type, montant, frais });
const lu = ['511111', '622222', '766666'];
const run = (ecritures, titres, plus = {}) => inventaireEntite({ an: 2030, ecritures, refus: 0, comptesTotalLu: lu, ecartsGl: 0, cfg, titres, ...plus });
const hist = (operations, manquantes = []) => ({ doc: 'doc:t', operations, manquantes });
const sur = (r, p) => r.pieces.find((x) => x.piece === p);

test('B25-1 : achat et vente prouvés (une opération chacun), preuves = document + opération, notes prix', () => {
  const r = run([...achat('A', '2030-03-02', 1000, 10), ...vente('V', '2030-03-05', 2000, 20)], // inventé
    hist([op('o1', '2030-03-02', 'ACHAT COMPTANT', -1010, 10), op('o2', '2030-03-05', 'VENTE COMPTANT', 1980, 20)])); // inventé
  assert.deepEqual(r.erreurs, []);
  for (const [p, o] of [['A', 'o1'], ['V', 'o2']]) {
    assert.equal(sur(r, p).statut, 'prouvee', p); assert.deepEqual(sur(r, p).raisons, []); assert.deepEqual(sur(r, p).preuves, ['doc:t', o]);
    assert.ok(sur(r, p).notes.some((n) => /prix unitaire non imprimé/.test(n)));
    assert.ok(!sur(r, p).notes.some((n) => /règle du journal/.test(n)));
  }
  assert.equal(r.compteurs.prouvees, 2);
});

test('B25-2 : frais, net, date, type ou sens différents → à prouver « opération ambiguë ou absente »', () => {
  const ec = achat('A', '2030-03-02', 1000, 10); // inventé
  for (const o of [op('o1', '2030-03-02', 'ACHAT COMPTANT', -1010, 11), op('o1', '2030-03-02', 'ACHAT COMPTANT', -1011, 10), // inventé
    op('o1', '2030-03-03', 'ACHAT COMPTANT', -1010, 10), op('o1', '2030-03-02', 'PAIEMENT DE COUPON', -1010, 10), // inventé
    op('o1', '2030-03-02', 'VENTE COMPTANT', 1010, 10)]) { // inventé
    const r = run(ec, hist([o]));
    assert.equal(sur(r, 'A').statut, 'a-prouver', JSON.stringify(o)); assert.ok(sur(r, 'A').raisons.includes(RAISONS_INVENTAIRE.titresOperation));
    assert.ok(sur(r, 'A').raisons.includes(RAISONS_INVENTAIRE.action('32 quater')));
  }
});

test('B25-3 : deux opérations candidates → à prouver ; une opération ne sert qu\'à une pièce', () => {
  const o1 = op('o1', '2030-03-02', 'ACHAT COMPTANT', -1010, 10), o2 = { ...o1, cle: 'o2' }; // inventé
  let r = run(achat('A', '2030-03-02', 1000, 10), hist([o1, o2])); // inventé
  assert.equal(sur(r, 'A').statut, 'a-prouver'); assert.ok(sur(r, 'A').raisons.includes(RAISONS_INVENTAIRE.titresOperation));
  r = run([...achat('A', '2030-03-02', 1000, 10), ...achat('B', '2030-03-02', 1000, 10)], hist([o1])); // inventé
  assert.deepEqual([sur(r, 'A').statut, sur(r, 'B').statut], ['prouvee', 'a-prouver']);
});

test('B25-4 : forme : 4 lignes, pièce déséquilibrée, frais au crédit → à prouver « forme »', () => {
  const o = hist([op('o1', '2030-03-02', 'ACHAT COMPTANT', -1010, 10)]); // inventé
  for (const ec of [[...achat('A', '2030-03-02', 1000, 10), e('622222', 'A', '2030-03-02', 0, 0)], // inventé
    [e('511111', 'A', '2030-03-02', 1000, 0), e('511111', 'A', '2030-03-02', 0, 1010), e('622222', 'A', '2030-03-02', 11, 0)], // inventé
    [e('511111', 'A', '2030-03-02', 1010, 0), e('511111', 'A', '2030-03-02', 0, 1000), e('622222', 'A', '2030-03-02', 0, 10)]]) { // inventé
    const r = run(ec, o);
    assert.equal(sur(r, 'A').statut, 'a-prouver'); assert.ok(sur(r, 'A').raisons.includes(RAISONS_INVENTAIRE.titresForme));
  }
});

test('B25-5 : historique absent ou à prouver, total refusé, ouverture → jamais prouvée', () => {
  const ec = achat('A', '2030-03-02', 1000, 10), o = op('o1', '2030-03-02', 'ACHAT COMPTANT', -1010, 10); // inventé
  assert.equal(sur(run(ec, null), 'A').statut, 'a-prouver');
  let r = run(ec, { doc: null, operations: [], manquantes: ['historique « titres » de l\'exercice non lu ou à prouver'] });
  assert.equal(sur(r, 'A').statut, 'a-prouver'); assert.ok(sur(r, 'A').raisons.includes('historique « titres » de l\'exercice non lu ou à prouver'));
  r = inventaireEntite({ an: 2030, ecritures: ec, refus: 0, comptesTotalLu: ['622222'], ecartsGl: 0, cfg, titres: hist([o]) });
  assert.equal(sur(r, 'A').statut, 'a-prouver'); assert.ok(sur(r, 'A').raisons.includes(RAISONS_INVENTAIRE.totalRefuse));
  r = run(achat('A', '2030-01-01', 1000, 10), hist([{ ...o, date: '2030-01-01' }])); // inventé
  assert.equal(sur(r, 'A').statut, 'a-prouver');
});

test('B25-6 : plus-value (titres / produit) jamais prouvée ; compte de frais ≠ règle → note, prouvée quand même', () => {
  const pv = [e('511111', 'P', '2030-03-09', 50, 0), e('766666', 'P', '2030-03-09', 0, 50)]; // inventé
  let r = run(pv, hist([op('o1', '2030-03-09', 'PAIEMENT DE COUPON', 50, 0)])); // inventé
  assert.equal(sur(r, 'P').statut, 'a-prouver'); assert.ok(sur(r, 'P').raisons.includes(RAISONS_INVENTAIRE.action('32 quater')));
  const cfg2 = { journaux: ['OD'], rubriques: [{ ...ti, preuve: { ...ti.preuve, fraisRegle: '633333' } }] };
  r = inventaireEntite({ an: 2030, ecritures: achat('A', '2030-03-02', 1000, 10), refus: 0, comptesTotalLu: lu, ecartsGl: 0, cfg: cfg2, // inventé
    titres: hist([op('o1', '2030-03-02', 'ACHAT COMPTANT', -1010, 10)]) }); // inventé
  assert.equal(sur(r, 'A').statut, 'prouvee'); assert.ok(sur(r, 'A').notes.some((n) => /622222.*633333/.test(n)));
});

test('B25-7 : lectureTitres rend les frais imprimés de chaque opération', () => {
  const f = [['fait:1', { periode_imprimee: '02/03/2030', libelle_imprime: 'ACHAT COMPTANT', montant: -1010, champs: { etiquette: 'operation', frais: 10, quantite: '5' } }]]; // inventé
  assert.deepEqual(lectureTitres(f).operations, [{ cle: 'fait:1', date: '2030-03-02', type: 'ACHAT COMPTANT', montant: -1010, frais: 10, valeur: '', quantite: '5' }]); // inventé
});
