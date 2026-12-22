// Lot A-19b, relecture « non » (22/12/2026) : chaque point devient un test.
// GRAVE : débit de banque − assurance LUE sur le tableau = capital + intérêts au centime, sinon jamais « confirme » ; « au centime »
//   jamais écrit sans être vérifié ; la somme « hors assurance » vient des débits de banque.
// MOYEN : crédit « RBT ECHE jjmmaaaa » : la date lue dans le libellé désigne le débit rendu ; absente, illisible ou sans débit ce
//   jour-là = écart « à prouver ».
// FAIBLE : attestation : l'année de l'exercice doit être celle de la période d'intérêts imprimée (pas la date de la lettre).
// FAIBLE : case 156 : une attestation d'intérêts n'est jamais lue comme tableau de restant dû, quel que soit l'ordre de la config.
// FAIBLE : « 1 rendu » au singulier.
// Données fictives : montants en centimes entiers (« // inventé »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { euros } from '../compta/preuves/quote-part.js';
import { controlePrets } from '../compta/preuves/prets-bilan.js';
import { controleBanque, controleInterets, lireAttestationInterets } from '../compta/preuves/prets-interets.js';

const REGLES = [{ id: 'r', categorie: { type: 'pret', pret: 'p' } }];
const L = (/** @type {string} */ date, /** @type {number} */ montant, libelle = 'ECH') => ({ date, montant, libelle, regle: 'r' });
// échéance : capital 90,00 + intérêts 10,00 = 100,00 hors assurance ; assurance 5,00 ; total 105,00 // inventé
const E1 = { date: '2031-01-07', capital: 9000, interets: 1000, assurance: 500, frais: 0, total: 10500 }; // inventé
const cb = (/** @type {any[]} */ banque, /** @type {any[]} */ ech = [E1]) => /** @type {any} */ (controleBanque({ an: 2031, pret: 'p', banque, regles: REGLES, ech }));

test('A19b-R1 (GRAVE) : débit − assurance lue = capital + intérêts au centime, sinon écart ; hors assurance tiré des débits', () => {
  for (const m of [-10001, -10499, -10501]) { // inventé
    const r = cb([L('2031-01-07', m)]);
    assert.equal(r.statut, 'ecart', `débit ${m}`); assert.match(r.cause, /assurance/);
  }
  const ok = cb([L('2031-01-07', -10500)]); // inventé
  assert.equal(ok.statut, 'confirme'); assert.equal(ok.hors_assurance, 10000); // inventé
  // frais lus sur le tableau : retirés comme l'assurance
  assert.equal(cb([L('2031-01-07', -10700)], [{ ...E1, frais: 200, total: 10700 }]).statut, 'confirme'); // inventé
  // assurance non lue par le lecteur : banque non contrôlée (jamais « confirme »)
  assert.equal(cb([L('2031-01-07', -10500)], [{ ...E1, assurance: undefined }]), null); // inventé
});

// tableau du lot A-19b (tests/compta-lotA19b.test.js) : on réutilise ses pièces fictives
const lclL = (/** @type {string} */ d, /** @type {number[]} */ c, debut = 'ECH') => `${debut} ${d}   ${c.map((x) => euros(x).padStart(12)).join('    ')}`;
const ech = (/** @type {number} */ k, /** @type {number} */ i, /** @type {number} */ a, /** @type {number} */ crd, dif = 0) => [k, i, a, 0, k + i + a, crd, dif, crd + dif];
const T = [
  lclL('07/12/2030', ech(9000, 1000, 500, 1000004)), lclL('07/01/2031', ech(9000, 1000, 500, 991004)), // inventé
  lclL('07/02/2031', ech(9000, 1000, 500, 982004)), lclL('07/03/2031', ech(9000, 1000, 500, 973004)), // inventé
  lclL('07/04/2031', ech(9000, 1000, 500, 964004)), lclL('07/01/2032', ech(9000, 1000, 500, 955004)), // inventé
].join('\n');
const ATT = (/** @type {number} */ i) => ['Objet : Intérêts sur Prêt(s) Immobilier(s) au 31/12/2031', 'Prêt immobilier n° : 000BBXM7', ` . Montant des intérêts payés : ${euros(i)}`].join('\n');
const TAB = [
  { pret: 'p-1', pretDe: 'p', lecteur: 'lcl', item: 'm1', periode: { au: '2031-12-31' } },
  { pret: 'p-att', pretDe: 'p', lecteur: 'attestation-interets', item: 'ma', role: 'controle', contradiction: 'a-prouver', banque: 'B', libelle_interets: 'int[ée]r[êe]ts pay[ée]s' },
];
const LUS = { 'p-1': { fichier: 'm1', texte: T, sha256: '1' }, 'p-att': { fichier: 'ma', texte: ATT(9000), sha256: '2' } }; // inventé
const FEC = [{ cle: 'f', journal: 'OD', ecriture: '1', date: '2031-12-31', compte: '661100', libelle: 'INT XM7', debit: 2000, credit: 0 }]; // inventé
const ci = (/** @type {any[]} */ banque) => /** @type {any} */ (controleInterets({ an: 2031, prets: [{ id: 'p', comptes: ['164'], refFec: 'XM7' }], tableaux: TAB, lus: LUS, quotesParts: {}, fec: FEC, banque, regles: REGLES })).prets[0];

test('A19b-R2 (GRAVE) : assurance débitée ≠ assurance du tableau : écart, la cause ne dit jamais « au centime »', () => {
  // 4 échéances du tableau en 2031 (janv. à avril), chacune débitée à son montant imprimé
  const juste = [L('2031-01-07', -10500), L('2031-02-07', -10500), L('2031-03-07', -10500), L('2031-04-07', -10500)]; // inventé
  const ok = ci(juste);
  assert.equal(ok.banque.statut, 'confirme', ok.banque.cause); assert.equal(ok.banque.hors_assurance, 40000); // inventé
  const bas = ci(juste.map((x) => (x.date === '2031-02-07' ? { ...x, montant: -10300 } : x))); // assurance débitée plus basse // inventé
  assert.equal(bas.banque.statut, 'ecart'); assert.equal(bas.statut, 'a-prouver');
  assert.match(bas.cause, /2031-02-07/); assert.doesNotMatch(bas.cause, /au centime \(/);
  assert.match(bas.cause, new RegExp(`écart ${euros(-200)} €`)); // inventé
});

test('A19b-R3 (MOYEN) : le crédit « RBT ECHE jjmmaaaa » rend le débit de la date lue ; sinon écart à prouver', () => {
  const base = [L('2031-01-07', -10500), L('2031-02-07', -10500), L('2031-03-07', -10500), L('2031-04-07', -10500)]; // inventé
  const rendu = [...base, L('2031-04-07', -10500), L('2031-04-19', 10500, 'RBT ECHE 07042031 A 07042031 | X')]; // débit en double rendu // inventé
  const r = ci(rendu);
  assert.equal(r.banque.statut, 'confirme', r.banque.cause); assert.equal(r.banque.rendues, 1);
  // date du libellé sans débit ce jour-là
  const futur = ci([...base, L('2031-04-07', -10500), L('2031-04-19', 10500, 'RBT ECHE 07122099')]); // inventé
  assert.equal(futur.banque.statut, 'ecart'); assert.match(futur.banque.cause, /à prouver/);
  // date absente ou illisible
  for (const lib of ['RBT ECHE', 'RBT ECHE 31022031', 'REMBOURSEMENT']) {
    const x = ci([...base, L('2031-04-07', -10500), L('2031-04-19', 10500, lib)]); // inventé
    assert.equal(x.banque.statut, 'ecart', lib); assert.match(x.banque.cause, /à prouver/, lib);
  }
  // plage de dates différentes : plusieurs échéances, jamais rapprochée d'un seul débit
  assert.equal(ci([...base, L('2031-04-07', -10500), L('2031-04-19', 10500, 'RBT ECHE 07032031 A 07042031')]).banque.statut, 'ecart'); // inventé
  // RBT d'une échéance plus ancienne : rend celle-là (février), jamais la plus récente → février non débitée = écart
  const ancien = ci([...base, L('2031-04-19', 10500, 'RBT ECHE 07022031')]); // inventé
  assert.equal(ancien.banque.statut, 'ecart'); assert.match(ancien.banque.cause, /2031-02-07/);
});

test('A19b-R4 (FAIBLE) : attestation : année de l’exercice = celle de la période d’intérêts imprimée', () => {
  const lib = 'int[ée]r[êe]ts pay[ée]s';
  const vieille = ['JOINVILLE Le 30/03/2031', 'Objet : Intérêts sur Prêt(s) Immobilier(s) au 31/12/2030', ` . Montant des intérêts payés : ${euros(9000)}`].join('\n'); // inventé
  const r = /** @type {any} */ (lireAttestationInterets({ texte: vieille }, 2031, lib));
  assert.equal(r.ok, false); assert.match(r.raison, /période/);
  assert.equal(/** @type {any} */ (lireAttestationInterets({ texte: vieille }, 2030, lib)).interets, 9000); // inventé
  // période sur deux années différentes : illisible
  const deux = ['Au titre des intérêts pour la période de janvier 2030 à décembre 2031 ;', ` intérêts payés : ${euros(9000)}`].join('\n'); // inventé
  assert.equal(lireAttestationInterets({ texte: deux }, 2031, lib).ok, false);
  // année seulement dans la date de la lettre : illisible
  assert.equal(lireAttestationInterets({ texte: `Le 30/03/2031\n intérêts payés : ${euros(9000)}` }, 2031, lib).ok, false); // inventé
});

test('A19b-R5 (FAIBLE) : case 156 : l’attestation n’est jamais le tableau du restant dû, même déclarée avant lui', () => {
  const t = [{ ...TAB[1], periode: undefined }, TAB[0]];
  const r = controlePrets({ an: 2031, prets: [{ id: 'p', comptes: ['164'] }], tableaux: t, lus: LUS, soldes: { 164: 964004 }, quotesParts: {} })[0]; // inventé
  assert.equal(r.statut, 'prouvee', r.cause); assert.equal(r.crd, 964004); // inventé
});

test('A19b-R6 (FAIBLE) : accord singulier / pluriel des débits rendus', () => {
  const base = [L('2031-01-07', -10500), L('2031-02-07', -10500), L('2031-03-07', -10500), L('2031-04-07', -10500)]; // inventé
  const un = ci([...base, L('2031-04-07', -10500), L('2031-04-19', 10500, 'RBT ECHE 07042031')]); // inventé
  assert.match(un.cause, /4 débits, 1 rendu\)/);
  const zero = ci(base);
  assert.match(zero.cause, /4 débits, 0 rendu\)/);
});
