// Lot A77e (23/12/2026) : compte à 3 chiffres du FEC du cabinet lisible (compta/preuves/fec-comptes.js), comme le lecteur commun
// compta/preuves/ligne-fec.js (PCG art. 933-1). Un test par cas de docs/lancements/LOT-A77e.json. Chiffres et comptes inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparerFec } from '../compta/preuves/fec-comptes.js';

const CFG = { comptes: { A: '512010' }, exploitant: '108000', carte: '467900', attente: '471000', virement_interne: '580000', delai_virement_jours: 5, delai_rapprochement_jours: 45 };
const E = ([source, date, ...j]) => ({ source, date, lignes: j.map(([compte, m]) => ({ compte, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut: 'prouve' })) });
const JR = (es) => {
  const ecritures = es.map(E), balance = {}, b5 = ecritures.flatMap((e) => e.lignes).filter((y) => y.compte === '512010').reduce((s, y) => s + y.debit - y.credit, 0);
  if (b5) ecritures.push(E(['passage-cloture|512010', '2031-12-31', ['512010', -b5], ['108000', b5]]));
  for (const e of ecritures) for (const y of e.lignes) { const b = balance[y.compte] || (balance[y.compte] = { debit: 0, credit: 0, solde: 0 }); b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit; }
  return { statut: 'brouillon', raisons: [], ecritures, balance };
};
const F = (es) => es.flatMap(([journal, ecriture, date, ...j]) => j.map(([compte, m], i) => ({ cle: `${journal}${ecriture}-${i}`, journal, ecriture, date, compte, libelle: 'x', debit: Math.max(m, 0), credit: Math.max(-m, 0) })));
const R = (app, cab) => comparerFec({ an: 2031, cfg: CFG, journal: JR(app), fec: F(cab), biensQuotePart: [] });
// montants inventés, en centimes entiers
const APP = [['s1', '2031-03-05', ['512010', -900], ['622600', 900]]];

test('compte à 3 chiffres du cabinet : lisible, comparé à part du compte à 6 chiffres, écart montré', () => {
  const r = R(APP, [['AC', '1', '2031-03-01', ['622600', 900], ['401', -900]], ['OD', '2', '2031-03-05', ['401', 900], ['108000', -900]]]);
  assert.equal(r.erreur, undefined);
  const c401 = r.comptes.find((x) => x.compte === '401');
  assert.ok(c401, 'compte 401 présent tel quel');
  assert.equal(c401.ecart.solde, 0);
  assert.equal(r.comptes.find((x) => x.compte === '622600').etat, 'egal');
  const r2 = R(APP, [['AC', '1', '2031-03-01', ['622600', 900], ['401', -900]]]);
  assert.equal(r2.erreur, undefined); assert.equal(r2.comptes.find((x) => x.compte === '401').etat, 'ecart');
});

test('compte de 2 chiffres, avec lettre, de classe 0, 8 ou 9 : toujours illisible', () => {
  for (const compte of ['40', '', '401A', 'ABC', '801', '901', '012']) {
    const r = R(APP, [['AC', '1', '2031-03-01', ['622600', 900], [compte, -900]]]);
    assert.match(String(r.erreur), /illisible/, compte); assert.equal(r.comptes, undefined);
  }
});

test('à-nouveau de l\'appli à 3 chiffres (repris du FEC N-1) : lisible ; exploitant à 3 chiffres côté cabinet comparé à part', () => {
  const app = [['ouverture-2031', '2031-01-01', ['401', -100], ['108000', 100]], ...APP];
  const r = R(app, [['AN', '1', '2031-01-01', ['401', -100], ['108', 100]], ['AC', '2', '2031-03-05', ['622600', 900], ['108000', -900]]]);
  assert.equal(r.erreur, undefined);
  assert.equal(r.comptes.find((x) => x.compte === '401').ecart.solde, 0);
  assert.ok(r.comptes.find((x) => x.compte === '108'), '108 à 3 chiffres gardé à part');
});

test('compte à 3 chiffres du cabinet et compte à 6 chiffres de l\'appli : jamais rapprochés, deux comptes en écart', () => {
  const app = [['s1', '2031-03-05', ['512010', -900], ['401000', 900]]];
  const r = R(app, [['OD', '1', '2031-03-05', ['401', 900], ['108000', -900]]]);
  assert.equal(r.erreur, undefined);
  const a = r.comptes.find((x) => x.compte === '401'), b = r.comptes.find((x) => x.compte === '401000');
  assert.ok(a && b, 'deux comptes distincts');
  assert.deepEqual([a.etat, b.etat], ['ecart', 'ecart']);
  assert.deepEqual([a.ecart.solde, b.ecart.solde], [-900, 900]);
});
