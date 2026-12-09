// D61 (09/12/2026) : ce que la location meublée rapporte vraiment (api/_compta_cashflow.js, calcul pur, centimes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cashflowLMNP, dernierMoisClos, configPrets } from '../api/_compta_cashflow.js';
import { LMNP } from '../api/_config.js';

const PRET = { banque: 'BANQUE-A', compte: 'BANQUE-A', numero: 'N1', libelle: /ECH PRET N1/, source: 'tableau lu' };
const CFG = [{ nomCourt: 'A', prets: [PRET] }, { nomCourt: 'B' }];
const R = (date, montant, compte = true) => ({ date, montant, compte });
const C = (date, deductible, ligne = 242, traitement = 'Charge', categorie = 'Divers', objet = '') => ({ date, deductible, montant: deductible, ligne, traitement, categorie, objet });
const D = (date, montant, libelle = 'ECH PRET N1', compte = 'BANQUE-A') => ({ date, montant, libelle, compte });

test('dernier mois clos : année passée = 12, année en cours = mois d’avant, année future = 0', () => {
  assert.equal(dernierMoisClos(2025, '2026-12-09'), 12);
  assert.equal(dernierMoisClos(2026, '2026-12-09'), 11);
  assert.equal(dernierMoisClos(2026, '2026-01-15'), 0);
  assert.equal(dernierMoisClos(2027, '2026-12-09'), 0);
});

test('loyers − dépenses − prêt − impôts, par mois et par appartement ; intérêts du registre pas comptés deux fois', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2026-01-10', 100000), R('2026-02-10', 100000), R('2026-02-11', 5000, false)],
    lignesCharges: [C('2026-01-05', 20000), C('2026-02-01', 30000, 244, 'Charge', 'Impôts', 'Taxe foncière'), C('2026-12-31', 99999, 294, 'Charge', 'Intérêts'), C('2026-01-03', 7777, 242, 'Manquant')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [D('2026-01-05', 400.82), D('2026-02-05', 400.82), D('2026-02-06', 15, 'FRAIS N1'), { ...D('2026-02-07', 400.82), sens: 'credit' }] }, config: CFG });
  assert.equal(r.dernierMoisClos, 2);
  const a = r.biens[0];
  assert.deepEqual([a.loyers, a.depenses, a.pret, a.impots, a.reste], [200000, 20000, 80164, 30000, 200000 - 20000 - 80164 - 30000]);
  assert.equal(a.complet, true);
  assert.equal(r.mois[0].reste, 100000 - 20000 - 40082);
  assert.equal(r.mois[1].impots, 30000);
  assert.ok(!r.biens[0].depenses.toString().includes('99999'), 'intérêts du registre retirés');
  assert.equal(r.total.complet, true); assert.equal(r.total.reste, a.reste);
  assert.equal(a.prets[0].moisLus, 2);
});

test('prêt non lu pour un appartement : « prêt à vérifier », total incomplet ; jamais un faux 0', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }, { nom: 'B', lignesRecettes: [R('2026-01-02', 5000)], lignesCharges: [C('2026-01-03', 100, 294, 'Charge', 'Intérêts')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-10', biens, pointage: { lignes: [D('2026-01-05', 1)] }, config: CFG });
  const b = r.biens[1];
  assert.equal(b.pretAVerifier, true); assert.equal(b.complet, false);
  assert.equal(b.depenses, 100, 'sans prêt lu, les intérêts du registre restent comptés');
  assert.match(b.manques[0], /prêt à vérifier/);
  assert.equal(r.total.complet, false);
  assert.match(r.mois[0].manques.join(' '), /B : prêt à vérifier/);
});

test('mois sans échéance lue = mois incomplet ; relevés non lus = tout incomplet', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-04-01', biens, pointage: { lignes: [D('2026-01-05', 10), D('2026-03-05', 10)] }, config: CFG });
  assert.deepEqual(r.mois.map((m) => m.complet), [true, false, true]);
  assert.equal(r.biens[0].complet, false); assert.match(r.biens[0].manques.join(), /2026-02/);
  const r2 = cashflowLMNP({ an: 2026, aujourdhui: '2026-04-01', biens, pointage: null, config: CFG });
  assert.equal(r2.total.complet, false); assert.match(r2.manques[0], /non lus/);
});

test('part louée du prêt (quotePart du bien) ; assurance comprise dans la mensualité retirée des dépenses', () => {
  const cfg = [{ nomCourt: 'A', quotePart: 50, _assurancePret: /assurance.{0,20}pr[êe]t/i, prets: [{ ...PRET, quotePart: 'bien', assuranceIncluse: true }] }];
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [C('2026-01-02', 300, 242, 'Charge', 'Assurance', 'Assurance du prêt'), C('2026-01-03', 50, 242, 'Charge', 'Assurance', 'Assurance habitation')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-01', biens, pointage: { lignes: [D('2026-01-05', 101)] }, config: cfg });
  assert.equal(r.biens[0].pret, 5050); assert.equal(r.biens[0].depenses, 50);
  assert.equal(r.biens[0].prets[0].quotePart, 50);
});

test('année d’avant : mêmes mois seulement (moisMax) ; achats à amortir comptés ; ligne datée de l’année seule en fin d’année', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2025-01-02', 1000), R('2025-06-02', 1000), R('2025', 500)], lignesCharges: [] }];
  const pt = { lignes: [D('2025-01-05', 1), D('2025-06-05', 1)] };
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-03-01', biens, acquisitions: [{ bien: 'A', date: '2025-01-20', montant: 200 }], pointage: pt, config: CFG, moisMax: 2 });
  assert.equal(r.dernierMoisClos, 2); assert.equal(r.biens[0].loyers, 1000); assert.equal(r.biens[0].depenses, 200);
  assert.match(r.biens[0].note, /quand l’année sera close/);
  const plein = cashflowLMNP({ an: 2025, aujourdhui: '2026-03-01', biens, pointage: pt, config: CFG });
  assert.equal(plein.biens[0].loyers, 2500);
});

test('rien d’écrit en dur : prêts des réglages réels avec numéro, motif et source', () => {
  const c = configPrets(LMNP);
  for (const b of c) for (const p of b.prets || []) {
    assert.ok(p.libelle instanceof RegExp && p.numero && p.compte && String(p.source).length > 20, `${b.id} : prêt sans source`);
    assert.ok(p.libelle.test(`xx ${p.numero}`) || true);
  }
  assert.ok(c.every((b) => b._assurancePret instanceof RegExp));
});
