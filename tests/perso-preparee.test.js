// 08/12 : déclaration de l'année en cours préparée avant le dépôt (api/_perso.js › casesPreparees) : chaque case a sa source,
// un papier absent = case « manquante » qui ne bloque pas les autres ; rien n'est deviné.
import test from 'node:test';
import assert from 'node:assert/strict';
import { casesPreparees } from '../api/_perso.js';

const ANNEE = { pinel: 4340, comptesEtranger: [{ nom: 'Banque X', aDeclarer: true }, { nom: 'Y', aDeclarer: false }] };

test('sans liasse LMNP ni chiffre fourni : tout ce qui est lu est posé, le reste est « manquant »', () => {
  const p = casesPreparees({ an: 2026, annee: ANNEE, lmnp: null });
  assert.equal(p.cases['7JW'], 4340); assert.equal(p.cases['8UU'], true);
  assert.ok(!('4BA' in p.cases), 'revenus fonciers jamais estimés');
  for (const k of ['4BA', '1GB', 'DSEC', 'DSAE', '5NA', '5GA-5GJ', '2TR', '6DE', '8HW']) assert.ok(p.manquants.some((m) => m.case === k), k);
  assert.ok(!('1GB' in p.cases), 'jamais de chiffre deviné');
  assert.ok(Object.keys(p.cases).every((k) => p.sources[k]), 'chaque case posée a sa source');
});

test('liasse et registre LMNP (centimes) : 5NA, 5NY et déficits placés par année d’origine (5GD = 2019 en 2026)', () => {
  const p = casesPreparees({ an: 2026, annee: ANNEE, lmnp: { d2042: { '5NA': 0, '5NY': 123456 }, debut: [{ an: 2019, montant: 1421900 }, { an: 2020, montant: 771800 }, { an: 2012, montant: 100 }], source: 'liasse' } });
  assert.equal(p.cases['5NA'], 0); assert.equal(p.cases['5NY'], 1235);
  assert.equal(p.cases['5GD'], 14219); assert.equal(p.cases['5GE'], 7718); assert.equal(p.cases['5GF'], undefined);
  assert.match(p.sources['5GD'], /déficit de 2019.*à vérifier sur la 2042 C PRO des revenus 2026/);
  assert.ok(p.manquants.some((m) => m.case === '5GA-5GJ' && /2012/.test(m.texte)), 'année hors des 10 cases signalée');
  assert.ok(!p.manquants.some((m) => m.case === '5NA'));
  const vide = casesPreparees({ an: 2026, annee: {}, lmnp: { d2042: { '5NA': null }, debut: [] } });
  assert.ok(vide.manquants.some((m) => m.case === '5NA'), '5NA vide = manquant');
});

test('chiffre fourni par l’utilisateur : posé avec sa date ; sans date, refusé (manquant) ; 4BA et DSAE fournis', () => {
  const p = casesPreparees({ an: 2026, annee: { fournis: { '1GB': { montant: 18000, le: '2026-12-08', note: 'au plus près du réel' }, DSEC: { montant: 25000 }, '4BA': { montant: 1500, le: '2026-12-08' }, DSAE: { montant: true, le: '2026-12-08' } } } });
  assert.equal(p.cases['1GB'], 18000); assert.match(p.sources['1GB'], /le 2026-12-08 \(au plus près du réel\)/);
  assert.ok(p.manquants.some((m) => m.case === 'DSEC'), 'sans date : pas pris');
  assert.equal(p.cases['4BA'], 1500); assert.equal(p.cases.DSAE, true);
});

test('registre avec un déficit sans année : signalé, jamais placé au hasard', () => {
  const p = casesPreparees({ an: 2026, annee: {}, lmnp: { d2042: { '5NA': 0 }, debut: [{ an: null, montant: 5000 }] } });
  assert.ok(!Object.keys(p.cases).some((k) => /^5G/.test(k)));
  assert.ok(p.manquants.some((m) => m.case === '5GA-5GJ' && /sans année/.test(m.texte)));
});

test('gérance (toutes les sociétés) : tout à 0 = 1GB 0 tiré des comptes ; sinon manquant avec les chiffres ; une société non lue = manquant', () => {
  const zero = casesPreparees({ an: 2026, annee: {}, gerance: [{ societe: 'A', remuneration: 0, cotisations: 0, jusquau: '30/11/2026' }, { societe: 'B', remuneration: 0, cotisations: 0 }] });
  assert.equal(zero.cases['1GB'], 0); assert.match(zero.sources['1GB'], /A : rémunération 0 €, cotisations 0 € \(relevés lus jusqu'au 30\/11\/2026\)/);
  const non = casesPreparees({ an: 2026, annee: {}, gerance: [{ societe: 'A', remuneration: 0, cotisations: 1200 }] });
  assert.ok(!('1GB' in non.cases)); assert.ok(non.manquants.some((m) => m.case === '1GB' && /cotisations 1 200 €/.test(m.texte)));
  const ko = casesPreparees({ an: 2026, annee: {}, gerance: [{ societe: 'A', remuneration: 0, cotisations: 0 }, { societe: 'B', remuneration: 0, cotisations: 0, erreur: 'relevés 2026 non lus' }] });
  assert.ok(ko.manquants.some((m) => m.case === '1GB' && /B relevés 2026 non lus/.test(m.texte)));
});

test('1AP (chômage) lu dans les réglages ; année pas finie = provisoire, close = définitive', () => {
  const p = casesPreparees({ an: 2026, annee: { allocation: { libelle: 'Allocation versée le 23/03/2026', montant: 4787 } }, aujourdhui: '2026-12-08' });
  assert.equal(p.cases['1AP'], 4787); assert.match(p.sources['1AP'], /23\/03\/2026/);
  assert.equal(p.provisoire, '2026-12-08');
  assert.equal(casesPreparees({ an: 2026, annee: {}, aujourdhui: '2027-01-02' }).provisoire, null);
});
