// D427 (lot 1 de l'audit « outil pro », écart A10) : un relevé dont les soldes ne sont pas lus ne prouve pas que tous ses mouvements
// ont été lus : l'appartement du compte n'est pas « arrêté » (complet: false) en année ouverte, plus seulement un doute. Fictif.
import test from 'node:test';
import assert from 'node:assert/strict';
const { cashflowLMNP } = await import('../api/_compta_cashflow.js');
const PRET = { banque: 'BANQUE-A', compte: 'BANQUE-A', numero: 'N1', libelle: /ECH PRET N1/, source: 'tableau lu' };
const D = (date, montant, libelle, sens = 'debit') => ({ date, montant, sens, libelle, compte: 'BANQUE-A', statut: 'justifié', justif: 'piece.pdf' });
const run = (soldes) => cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', config: [{ nomCourt: 'A', prets: [PRET] }], biensCompte: [[/^BANQUE-A$/, /^a$/i]],
  biens: [{ nom: 'A', lignesRecettes: [{ date: '2026-01-10', montant: 100000, compte: true }], lignesCharges: [{ date: '2026-01-05', deductible: 20000, montant: 20000, ligne: 242, traitement: 'Charge', categorie: 'Divers', objet: '' }] }],
  pointage: { lignes: [D('2026-01-05', 400.82, 'ECH PRET N1'), D('2026-01-05', 200, 'PAIEMENT')], entrees: [{ date: '2026-01-10', montant: 1000, sens: 'credit', libelle: 'LOYER RECU', compte: 'BANQUE-A' }],
    releves: [{ compte: 'BANQUE-A', nom: '2026-01 - Releve BANQUE-A.pdf', mois: '2026-01', soldes }] } });

test('BLOQUANT D427 : témoin, soldes lus et justes = appartement complet', () => {
  const o = run({ ouverture: 0, cloture: 0, mouvements: 0, ecart: 0 });
  assert.equal(o.biens[0].complet, true);
  assert.equal(o.total.complet, true);
});

test('BLOQUANT D427 : soldes non lus = appartement et total incomplets, doute dit', () => {
  const o = run(null);
  assert.equal(o.biens[0].complet, false);
  assert.equal(o.total.complet, false);
  assert.ok(o.doutes.some((x) => /A : soldes non lus sur 1 relevé/.test(x.texte)));
});
