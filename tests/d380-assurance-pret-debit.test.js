// D380 (16/12/2026, 12 « dépenses pas encore reliées à un débit lu » de l'Accueil LMNP) : 11 lignes CAAE « Assurance emprunteur »
// de Courbevoie et 1 AXA d'Arles n'étaient jamais reliées à leur débit, car toute assurance de prêt était retirée du lien
// charge → débit. Règle : retirée seulement si la mensualité lue la contient (prêt « assuranceIncluse ») ; sinon reliée à son débit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cashflowLMNP } from '../api/_compta_cashflow.js';

const charge = { date: '2026-02-03', categorie: 'Assurance', fournisseur: 'ASSUREUR-X', objet: 'Assurance emprunteur février', montant: 5082, deductible: 5082, traitement: 'Charge', ligne: 300, justificatif: 'Rangé' };
const calc = (/** @type {boolean} */ incluse) => cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biensCompte: [[/^X$/, /./]],
  biens: [{ nom: 'A', lignesRecettes: [], lignesCharges: [charge] }],
  pointage: { lignes: [{ date: '2026-02-03', montant: 50.82, sens: 'debit', libelle: 'PRLV ASSUREUR-X ASSURANCE EMPRUNTEUR', compte: 'X', statut: 'justifié', justif: 'piece.pdf' }], releves: [] },
  config: [{ nomCourt: 'A', _assurancePret: /assurance emprunteur/i, prets: [{ banque: 'B', compte: 'X', numero: 'N1', libelle: /ECH PRET N1/, source: 't', assuranceIncluse: incluse }] }] });

test('BLOQUANT D380 : assurance de prêt hors mensualité, débit lu au centime : reliée (plus « à vérifier »)', () => {
  const b = calc(false).biens[0];
  assert.equal((b.preuve || {}).depensesAVerifier || 0, 0);
  assert.deepEqual((b.preuve || {}).aVerifierLignes || [], []);
});

test('BLOQUANT D380 : assurance comprise dans la mensualité : jamais comptée une 2e fois', () => {
  const r = calc(true);
  assert.equal(r.mois.reduce((a, m) => a + (m.depenses || 0), 0), 0);
});
