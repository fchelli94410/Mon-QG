// Lot periode-en-lettres-1 : périodes écrites en lettres (docs/lancements/LOT-periode-en-lettres-1.json). Textes, dates et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargesAvance, periodesImprimees, lettres } from '../compta/preuves/charges-avance.js';

const FEC = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
const BIENS = [{ id: 'bx', nomCourt: 'Bx', type: 'bien' }];
const P = (k, texte, { montant = 3100, date = '2025-04-10', paye = '2025-04-20' } = {}) => ({ // inventé
  piece: { cle: `${k}#1`, fichier: k, empreinte_fichier: `e-${k}`, domaine: 'lmnp', type: 'facture', vendeur: `Vendeur${k}`, date, montant, bien: 'bx', page: 1, montant_verifie: true },
  texte: { texte, complet: true }, lignes: [{ id: `L${k}`, date: paye, montant: -montant }], lien: { piece: `${k}#1`, ligne: `L${k}`, regle: null } });
const calcul = (xs) => chargesAvance({ an: 2025, fec: FEC, journauxOuverture: ['AN'], pieces: xs.map((x) => x.piece), liens: xs.map((x) => x.lien), lignes: xs.flatMap((x) => x.lignes), lignesGerant: [], biens: BIENS,
  quotePart: [], immobilisations: [], textes: new Map(xs.map((x) => [x.piece.empreinte_fichier, x.texte])), parts: {} });
const raisons = (t) => { const r = calcul([P('a', t)]); return r.a_part.length ? r.a_part[0].raisons.join(' | ') : ''; };
const LETTRES = /écrite en toutes lettres/;
const per = (du, au) => [{ du, au }];

test('cas 1 à 3 : jour seul puis mois et année ; année une fois à la fin ; tout écrit', () => {
  assert.deepEqual(periodesImprimees('Abonnement du 1er au 30 septembre 2025'), per('2025-09-01', '2025-09-30'));
  assert.deepEqual(periodesImprimees('Période 01 novembre au 01 décembre 2025'), per('2025-11-01', '2025-12-01'));
  assert.deepEqual(periodesImprimees('Garantie du 1er janvier 2025 au 31 décembre 2025'), per('2025-01-01', '2025-12-31'));
  // période lue et finie dans l'exercice : comptée finie, plus mise à part pour « toutes lettres »
  const r = calcul([P('f', 'Abonnement du 1er au 30 septembre 2025')]);
  assert.deepEqual([r.a_part.length, r.periode_finie.nb], [0, 1]);
});

test('cas 4 et 5 : sans année, ou année du début non écrite : non lue, raison gardée', () => {
  for (const t of ['Prélèvement du 16 au 31 décembre inclus', 'Période du 1er décembre au 31 janvier 2026']) { assert.deepEqual(periodesImprimees(t), []); assert.match(raisons(t), LETTRES); }
});

test('cas 6 : date impossible ou plus de 366 jours en lettres : illisible', () => {
  for (const t of ['31 février 2025 au 1er mars 2025', '1er janvier 2025 au 2 janvier 2026', 'du 1er au 31 septembre 2025']) { assert.equal(periodesImprimees(t), null); assert.match(raisons(t), /période illisible/); }
});

test('cas 7 et 8 : même période en chiffres et en lettres = une ; deux périodes en lettres = plusieurs', () => {
  assert.deepEqual(periodesImprimees('du 01/09/2025 au 30/09/2025 soit du 1er au 30 septembre 2025'), per('2025-09-01', '2025-09-30'));
  const t = 'du 1er au 30 septembre 2025 et du 1er décembre 2025 au 28 février 2026';
  assert.equal(periodesImprimees(t).length, 2); assert.match(raisons(t), /plusieurs périodes/);
});

test('cas 9 et 10 : mois abrégé avec point ; date isolée en lettres : rien', () => {
  assert.deepEqual(periodesImprimees('1er sept. au 30 sept. 2025'), per('2025-09-01', '2025-09-30'));
  assert.deepEqual(periodesImprimees('Émise le 12 mars 2025'), []);
  assert.doesNotMatch(raisons('Émise le 12 mars 2025'), LETTRES);
});

test('cas 11 et 12 : un fragment en lettres non lu à côté d’une période lue (lettres ou chiffres) : raison gardée', () => {
  for (const t of ['du 1er au 30 septembre 2025 ; rappel : du 16 au 31 décembre inclus', 'du 01/09/2025 au 30/09/2025 ; rappel : du 16 au 31 décembre inclus']) {
    assert.equal(lettres(t).reste, true); assert.match(raisons(t), LETTRES);
  }
});

test('cas 13 : phrase d’explication datée à côté de la vraie période : plusieurs périodes', () => {
  assert.match(raisons('du 1er au 31 décembre 2025 ; prochaine échéance du 1er au 31 janvier 2026'), /plusieurs périodes/);
});

test('cas 14 : exposant, « 1 er », majuscules, sans accent, apostrophes, à, a, -, inclus', () => {
  for (const t of ['du 1ᵉʳ au 30 septembre 2025', 'du 1 er au 30 septembre 2025', 'DU 1ER AU 30 SEPTEMBRE 2025', '1er septembre jusqu\'au 30 septembre 2025', '1er septembre jusqu’au 30 septembre 2025',
    '1er septembre à 30 septembre 2025', '1er septembre a 30 septembre 2025', '1er septembre - 30 septembre 2025', '1er septembre inclus au 30 septembre 2025']) assert.deepEqual(periodesImprimees(t), per('2025-09-01', '2025-09-30'), t);
  assert.deepEqual(periodesImprimees('du 1er au 31 decembre 2025'), per('2025-12-01', '2025-12-31'));
  assert.deepEqual(periodesImprimees('du 1er au 31 aout 2025'), per('2025-08-01', '2025-08-31'));
});

test('cas 15 : OCR abîmé (« ler », collé, mois coupé, forme mixte, « jui. ») : non lu, comme avant', () => {
  for (const t of ['du ler au 30 septembre 2025', 'du 1er au 30septembre2025', 'du 1er au 30 sep-\ntembre 2025', '1er au 30/09/2025', '1er jui. au 30 jui. 2025']) {
    assert.deepEqual(periodesImprimees(t), [], t); assert.doesNotMatch(raisons(t), /période illisible/);
  }
});

test('cas 16 et 17 : année sur deux chiffres ; année écrite au début seulement : non lue, raison gardée', () => {
  for (const t of ['1er sept. au 30 sept. 25', '1er janvier 2025 au 31 mars']) { assert.deepEqual(periodesImprimees(t), [], t); assert.match(raisons(t), LETTRES); }
});

test('relecture : « à » accentué ou « 1 er » dans une période non lue : raison gardée (jamais comptée sans période)', () => {
  for (const t of ['Période du 1er décembre à 31 janvier 2026', 'du 16 décembre à 31 décembre', 'Du 16 à 31 décembre', 'du 1 er au 31 décembre']) {
    assert.deepEqual(periodesImprimees(t), [], t); assert.match(raisons(t), LETTRES, t);
  }
});
