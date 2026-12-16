// D378 (16/12/2026, alerte Accueil LMNP « Courbevoie : plusieurs débits Crédit Agricole en juillet ») : relevé CA de juillet,
// prêt 00002512919 débité en 2 lignes (« Echéance 05/07/26 » + « 05/07/26 Capital ») dont la somme = l'échéance des autres mois
// (1 102,44 €) : une échéance en 2 lignes, pas un double paiement. Deux débits qui font deux échéances restent signalés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cashflowLMNP } from '../api/_compta_cashflow.js';

const PRET = { banque: 'BANQUE-A', compte: 'BANQUE-A', numero: 'N1', libelle: /ECH PRET N1/, source: 'tableau lu' };
const CFG = [{ nomCourt: 'A', prets: [PRET] }];
const D = (/** @type {string} */ date, /** @type {number} */ montant, libelle = 'ECH PRET N1') => ({ date, montant, libelle, compte: 'BANQUE-A' });
const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
const calc = (/** @type {any[]} */ lignes) => cashflowLMNP({ an: 2026, aujourdhui: '2026-04-02', biens, pointage: { lignes }, config: CFG, biensCompte: [[/^X$/, /./]] });

test('BLOQUANT D378 : 2 débits dont la somme = l’échéance lue des autres mois : pas d’alerte, compté une fois', () => {
  const r = calc([D('2026-01-05', 1102.44), D('2026-02-05', 800), D('2026-02-05', 302.44, 'ECH PRET N1 Capital'), D('2026-03-05', 1102.44)]);
  assert.ok(!r.alertes.some((a) => /plusieurs débits/.test(a.texte)));
  assert.deepEqual(r.mois.map((m) => m.pret), [110244, 110244, 110244]);
});

test('BLOQUANT D378 : 2 débits = 2 échéances (double paiement) : toujours signalé', () => {
  const r = calc([D('2026-01-05', 1102.44), D('2026-02-05', 1102.44), D('2026-02-06', 1102.44), D('2026-03-05', 1102.44)]);
  assert.ok(r.alertes.some((a) => /plusieurs débits/.test(a.texte)));
});

test('BLOQUANT D378 (relecture) : un rattrapage ponctuel (2 échéances en un débit) ne fait pas taire un double paiement', () => {
  const r = calc([D('2026-01-05', 2204.88), D('2026-02-05', 1102.44), D('2026-02-06', 1102.44), D('2026-03-05', 1102.44)]);
  assert.ok(r.alertes.some((a) => /plusieurs débits/.test(a.texte)));
});
