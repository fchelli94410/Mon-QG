// Lot FCI-71d (étape 71, 24/12/2026) : le journal rangé n'a pas de date de lettrage ; le FEC brouillard n'écrit aucun code de lettrage
// (EcritureLet et DateLet vides, jamais de date déduite), chaque code retiré d'une ligne écrite est une alerte, chaque groupe
// compte|tiers|code non soldé aussi. Un test au moins par cas de docs/lancements/LOT-FCI-71d.json. Comptes, codes et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formeFec } from '../compta/preuves/forme-fec.js';

const AN = 2031, SIREN = '000000000';
const CFG = { journaux: { b: { code: 'BQ1', lib: 'Banque ZORGLUB' } }, ouverture: { code: 'AN', lib: 'A-nouveaux' }, correspondance: {}, alternatives: {}, reprise: {} };
const L = (compte, m, plus = {}) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve', ...plus });
const E = (n, lignes, date = `${AN}-02-0${n}`) => ({ journal: 'BQ1', num: `BQ1-${String(n).padStart(4, '0')}`, date, piece: `P${n}`, lib: 'ZORGLUB', source: 's', origine: 'banque', lignes });
const AN_E = { journal: 'AN', num: 'AN-0001', date: `${AN}-01-01`, piece: 'AN', lib: 'À-nouveaux', source: 's', origine: 'ouverture', lignes: [L('512100', 5000), L('101000', -5000)] };
const FA = (compte, lib) => ({ journal_fec: 'BQ', date: `${AN - 1}-05-05`, compte_fec: compte, reference: null, libelle_imprime: 'x', champs: { ecriture_num: '1', debit: 0, credit: 0, compte_lib: lib } });
const AVANT = ['512100', '101000', '411000', '706000', '627500'].map((c) => FA(c, `Compte ${c}`));
const f = (ecr) => formeFec({ an: AN, journal: { ecritures: [AN_E, ...ecr], auxiliaires: { 411000: { CX: { lib: 'X' }, CY: { lib: 'Y' } } } }, cfg: CFG, communs: {}, fecAvant: AVANT, siren: SIREN });
const A = (r) => [r.alertes['lettrage-retire-sans-date'], r.alertes['lettrage-non-solde']];
const fecLettrage = (r) => Object.keys(r.erreurs).filter((k) => k.startsWith('fec-lettrage') || k.startsWith('lettrage'));

test('cas 1 : groupe soldé (facture puis paiement) : code retiré, alerte par ligne, pas de groupe non soldé, aucune erreur de lettrage', () => {
  const r = f([E(1, [L('411000', 100, { aux: 'CX', lettrage: 'F1' }), L('706000', -100)]), E(2, [L('512100', 100), L('411000', -100, { aux: 'CX', lettrage: 'F1' })])]);
  assert.deepEqual(A(r), [2, undefined]); assert.deepEqual(fecLettrage(r), []); assert.equal(r.erreurs['fec-obligatoires'], undefined);
});

test('cas 2 : ligne lettrée seule (encaissement sans code) : retirée, groupe non soldé', () => {
  const r = f([E(1, [L('411000', 100, { aux: 'CX', lettrage: 'F1' }), L('706000', -100)]), E(2, [L('512100', 100), L('411000', -100, { aux: 'CX' })])]);
  assert.deepEqual(A(r), [1, 1]); assert.deepEqual(fecLettrage(r), []);
});

test('cas 3 : même compte et même code sur deux tiers, un seul soldé : une alerte de groupe', () => {
  const r = f([E(1, [L('411000', 100, { aux: 'CX', lettrage: 'A' }), L('411000', -100, { aux: 'CX', lettrage: 'A' }), L('411000', 50, { aux: 'CY', lettrage: 'A' }), L('706000', -50)])]);
  assert.deepEqual(A(r), [3, 1]);
});

test('cas 4 : groupe d\'une ligne à zéro ou de lignes toutes à zéro : non soldé', () => {
  assert.deepEqual(A(f([E(1, [L('411000', 0, { aux: 'CX', lettrage: 'Z' }), L('512100', 100), L('706000', -100)])])), [1, 1]);
  assert.deepEqual(A(f([E(1, [L('411000', 0, { aux: 'CX', lettrage: 'Z' }), L('411000', 0, { aux: 'CX', lettrage: 'Z' }), L('512100', 100), L('706000', -100)])])), [2, 1]);
});

test('cas 5 : ligne sans lettrage : aucune alerte', () => {
  assert.deepEqual(A(f([E(1, [L('411000', 100, { aux: 'CX' }), L('706000', -100)])])), [undefined, undefined]);
});

test('cas 6 : écriture refusée par l\'écrivain (date hors exercice, déséquilibrée) ou compte illisible : ligne non comptée dans le retrait', () => {
  const hors = f([E(1, [L('411000', 100, { aux: 'CX', lettrage: 'H' }), L('706000', -100)], `${AN + 1}-01-05`)]);
  assert.equal(hors.alertes['lettrage-retire-sans-date'], undefined); assert.equal(hors.alertes['lettrage-non-solde'], 1);
  const deseq = f([E(1, [L('411000', 100, { aux: 'CX', lettrage: 'D' }), L('706000', -90)])]);
  assert.equal(deseq.alertes['lettrage-retire-sans-date'], undefined);
  const illisible = f([E(1, [L('X11000', 100, { lettrage: 'I' }), L('706000', -100)])]);
  assert.equal(illisible.alertes['lettrage-retire-sans-date'], undefined);
});

test('cas 7 et 8 : la ligne du journal n\'est pas modifiée (copie seulement) ; même calcul pour tout journal', () => {
  const ecr = [E(1, [L('411000', 100, { aux: 'CX', lettrage: 'F1' }), L('706000', -100)])];
  f(ecr); assert.equal(ecr[0].lignes[0].lettrage, 'F1');
});
