// Lot C1, sous-lot 4 (21/12/2026) : règles d'OD de fin d'exercice communes (compta/faits/od-fin.js), écrites avant le branchement
// sur les pièces lues. Données inventées : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tauxLu, interetsCourus, partExercice, regles408, don, quotesParts } from '../compta/faits/od-fin.js';
import { construireJournal } from '../compta/faits/journal.js';

const C = { charge: '622600', fnp: '408100', fournisseur: '401000' };
const eq = (/** @type {any[]} */ od) => od.every((e) => e.lignes.reduce((s, /** @type {any} */ l) => s + l.debit - l.credit, 0) === 0);

test('OD-1 : taux imprimé en fraction exacte ; intérêts courus = capital × taux × jours / base, au centime', () => {
  assert.deepEqual(tauxLu('2,15 %'), { num: 215, den: 10000 });
  assert.equal(tauxLu('abc'), null);
  assert.equal(interetsCourus({ capital: 1000000, taux: '3 %', base: 360, du: '2030-01-01', au: '2030-01-31' }), 2500); // 10 000 × 3 % × 30 / 360 = 25,00
  assert.equal(interetsCourus({ capital: 1000000, taux: '', base: 360, du: '2030-01-01', au: '2030-01-31' }), null);
  assert.equal(interetsCourus({ capital: 1000000, taux: '3', base: 365, du: '2030-02-01', au: '2030-01-31' }), null);
});

test('OD-2 : part de l\'exercice d\'un montant payé pour une période imprimée (bornes comprises)', () => {
  assert.equal(partExercice({ montant: 9200, debut: '2030-11-01', fin: '2031-01-31' }, 2030), 6100); // 92 € × 61 / 92 jours
  assert.equal(partExercice({ montant: 9200, debut: '2031-02-01', fin: '2031-04-30' }, 2030), 0);
  assert.equal(partExercice({ montant: 9200, debut: '', fin: '2031-01-31' }, 2030), null);
});

test('OD-3 : règles du 408, un test par cas', () => {
  const o = (id, m, f = 'FX', ex = 2029) => ({ id, fournisseur: f, exercice: ex, montant: m });
  const fa = (id, m, date = '2030-03-10', ex = 2029, f = 'FX') => ({ id, fournisseur: f, date, exercice: ex, montant: m });
  const cas = (factures, ouverture) => regles408({ an: 2030, factures, ouverture, comptes: C });
  // égal
  let r = cas([fa('f1', 1000)], [o('o1', 1000)]);
  assert.equal(r.statuts[0].cas, '2'); assert.equal(r.statuts[0].ecart, 0);
  assert.deepEqual(r.od[0].lignes.map((l) => [l.compte, l.debit, l.credit]), [['408100', 1000, 0], ['401000', 0, 1000]]);
  // plus grand : écart en charge
  r = cas([fa('f1', 1200)], [o('o1', 1000)]);
  assert.deepEqual(r.od[0].lignes.map((l) => [l.compte, l.debit, l.credit]), [['408100', 1000, 0], ['622600', 200, 0], ['401000', 0, 1200]]);
  // plus petit : diminution de la charge
  r = cas([fa('f1', 900)], [o('o1', 1000)]);
  assert.deepEqual(r.od[0].lignes.map((l) => [l.compte, l.debit, l.credit]), [['408100', 1000, 0], ['622600', 0, 100], ['401000', 0, 900]]);
  // sans facture : 408 reste, à prouver
  r = cas([], [o('o1', 1000)]);
  assert.deepEqual([r.od.length, r.statuts[0].cas, r.statuts[0].statut], [0, '4', 'a-prouver']);
  // sans 408 : charge non provisionnée
  r = cas([fa('f1', 500)], []);
  assert.equal(r.statuts[0].cas, '2-sans-408');
  assert.deepEqual(r.od[0].lignes.map((l) => [l.compte, l.debit, l.credit]), [['622600', 500, 0], ['401000', 0, 500]]);
  // 2 factures pour 1 clé : égal, plus grand, plus petit
  for (const [a, b, ecart] of [[600, 400, 0], [700, 400, 100], [500, 400, -100]]) {
    r = cas([fa('f1', a), fa('f2', b, '2030-06-10')], [o('o1', 1000)]);
    assert.equal(r.od.length, 1); assert.equal(r.statuts[0].ecart, ecart); assert.equal(r.od[0].date, '2030-06-10');
  }
  // 1 provision commune (bilan + AG) soldée une seule fois par 2 factures de textes différents
  r = cas([fa('bilan', 700), fa('ag', 300, '2030-06-01')], [o('o1', 600), o('o2', 400)]);
  assert.equal(r.od.length, 1);
  assert.deepEqual(r.od[0].lignes.map((l) => [l.compte, l.debit, l.credit]), [['408100', 1000, 0], ['401000', 0, 1000]]);
  // (1) facture de N+1 citant N : charge de N en 408
  r = cas([fa('n1', 800, '2031-03-01', 2030)], []);
  assert.deepEqual(r.od[0].lignes.map((l) => [l.compte, l.debit, l.credit, l.aux || null]), [['622600', 800, 0, null], ['408100', 0, 800, 'FX']]);
  assert.equal(r.od[0].date, '2030-12-31');
  // (3) aucun cas ; 408 sans fournisseur reconnu
  r = cas([fa('z', 10, '2030-03-01', 2027)], [o('o9', 5, null)]);
  assert.ok(r.statuts.every((s) => s.statut === 'a-prouver'));
  assert.equal(r.od.length, 0);
  assert.ok(eq(cas([fa('f1', 700), fa('n1', 800, '2031-03-01', 2030)], [o('o1', 1000)]).od));
});

test('OD-4 : don = charge de l\'exercice du reçu, dette au compte de config ; sans reçu = à prouver', () => {
  const c = { charge: '623800', dette: '401000' };
  const r = don({ an: 2030, recu: { id: 'R', date: '2030-12-20', montant: 50000 }, comptes: c, debite: '2031-01-10' });
  assert.deepEqual(r.od[0].lignes.map((l) => [l.compte, l.debit, l.credit]), [['623800', 50000, 0], ['401000', 0, 50000]]);
  assert.equal(don({ an: 2030, recu: null, comptes: c }).statut, 'a-prouver');
  assert.equal(don({ an: 2030, recu: { id: 'R', date: '2030-12-20', montant: 1 }, comptes: c, debite: '2030-12-22' }).od.length, 0);
});

test('OD-5 : quote-part de SCI seulement avec PV + comptes + résultat + % lus ; sinon statut par SCI « à prouver »', () => {
  const c = { produit: '761000', charge: '661000' };
  const r = quotesParts({ an: 2030, comptes: c, sci: [
    { id: 'A', pv: 'pv-a', comptes: 'cpt-a', resultat: 100000, parts: { num: 1, den: 4 }, compte_courant: '455001', date: '2030-06-30' },
    { id: 'B', pv: null, comptes: null, resultat: null, parts: null, compte_courant: '455002', date: null },
    { id: 'C', pv: 'pv-c', comptes: 'cpt-c', resultat: -40000, parts: { num: 1, den: 2 }, compte_courant: '455003', date: '2030-05-31' }] });
  assert.deepEqual(r.statuts.map((s) => s.statut), ['prouve', 'a-prouver', 'prouve']);
  assert.match(r.statuts[1].raison, /PV d'AG, comptes/);
  assert.deepEqual(r.od.map((e) => e.lignes.map((l) => [l.compte, l.debit, l.credit])), [[['455001', 25000, 0], ['761000', 0, 25000]], [['661000', 20000, 0], ['455003', 0, 20000]]]);
});

test('OD-6 : les OD passent dans le moteur commun sans refus', () => {
  const { od } = regles408({ an: 2030, factures: [{ id: 'f', fournisseur: 'FX', date: '2030-03-01', exercice: 2029, montant: 1200 }], ouverture: [{ id: 'o', fournisseur: 'FX', exercice: 2029, montant: 1000 }], comptes: C });
  const j = construireJournal({ an: 2030, cfg: { journaux: {}, comptes: {}, contreparties: {}, attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' } }, od });
  assert.equal(j.controles.refusees.length, 0);
  assert.equal(j.auxiliaires['401000'].FX.solde, -1200);
});

test('OD-7 : facture de l\'année suivante pour une autre année, reçu de don d\'une autre année : aucune charge de l\'exercice, « à prouver »', () => {
  for (const exercice of [2031, 2028]) {
    const r = regles408({ an: 2030, factures: [{ id: 'f', fournisseur: 'FX', date: '2031-03-01', exercice, montant: 800 }], ouverture: [], comptes: C }); // inventé
    assert.deepEqual([r.od.length, r.statuts.map((s) => s.statut)], [0, ['a-prouver']], String(exercice));
  }
  for (const date of ['2029-12-31', '2031-01-02']) {
    const r = don({ an: 2030, recu: { id: 'R', date, montant: 50000 }, comptes: { charge: '623800', dette: '401000' }, debite: '2031-01-10' }); // inventé
    assert.deepEqual([r.od.length, r.statut], [0, 'a-prouver'], date);
  }
});
