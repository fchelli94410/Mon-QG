// 2e relecture (eb7804c, 06/12/2026) : chaque point corrigé a son test réaliste (rouge avant, vert après).
//  G1 L9 : composant de l'année au prorata ou sur une autre durée ; G2 fonds de travaux : « hors / exclu » seulement collé à
//  « fonds (de) travaux » ; mineurs : nuits (objet / remarque, années, « Oui (50 %) », vide), limite en texte, autres revenus,
//  art. 14-2, fournisseur vide, date de mise en location (Excel, future).
import test from 'node:test';
import assert from 'node:assert/strict';
import { doubleAmortissement, fondsTravauxEnCharge } from '../api/_controles.js';
import { controlesSeuils, autresRevenusActivite, nuitsDuBien } from '../api/_controles_compta.js';
import { registreDe } from '../api/_registre39c.js';
import { etat39C } from '../api/_lmnp_calculs.js';

// ---------- G1 : L9 au prorata ----------
const compo = (m) => ({ Bien: 'Le Havre', Composant: 'Chauffe-eau', 'Montant 2026': m });
const achat = (date, extra = {}) => ({ Date: date, Bien: 'Le Havre', Fournisseur: 'Leroy Merlin', Objet: 'Chauffe-eau 200 L', 'Montant TTC': 520, Traitement: 'À amortir', Remarque: '', ...extra });
test('G1 : achat du 10/03 (520 €, 10 ans) face au composant de l’année au prorata (42,30 €) → signalé', () => {
  assert.equal(doubleAmortissement([compo(42.30)], 2026, [achat('2026-03-10')]).length, 1);
});
test('G1 : achat du 01/07 face au composant au prorata (26,21 €) → signalé', () => {
  assert.equal(doubleAmortissement([compo(26.21)], 2026, [achat('2026-07-01')]).length, 1);
});
test('G1 : durée différente (achat sur 5 ans, composant sur 10 ans à 52 €) → signalé', () => {
  assert.equal(doubleAmortissement([compo(52)], 2026, [achat('2026-01-01', { Remarque: 'amorti sur 5 ans' })]).length, 1);
  assert.equal(doubleAmortissement([compo(104)], 2026, [achat('2026-01-01')]).length, 1, 'composant sur 5 ans, achat sur 10');
});
test('G1 : une pièce de 80 € face au composant de 52 € ou de 42,30 € → pas d’alerte', () => {
  for (const m of [52, 42.30]) assert.deepEqual(doubleAmortissement([compo(m)], 2026, [achat('2026-03-10', { Objet: 'Thermostat du chauffe-eau', 'Montant TTC': 80 })]), []);
});

// ---------- G2 : fonds de travaux ----------
const ch = (Objet, Remarque = '', extra = {}) => ({ Date: '2026-01-15', Bien: 'Courbevoie', Fournisseur: 'L’ADB', Objet, 'Montant TTC': 100, 'Déductible': 100, Traitement: 'Charge', Remarque, ...extra });
test('G2 : « hors taxes », « exclusivement », « hors frais de relance » ne retirent pas le fonds → signalé', () => {
  for (const [o, r] of [['Cotisation fonds de travaux (hors taxes)', ''], ['Fonds de travaux exclusivement', ''], ['Appel T1', 'dont fonds travaux 50 €, hors frais de relance']]) assert.equal(fondsTravauxEnCharge([ch(o, r)]).length, 1, `${o} ${r}`);
});
test('G2 : exclusion collée au fonds → rien ; cas réels gardés', () => {
  for (const [o, r] of [['Appel T1 hors fonds travaux', ''], ['Appel T1 sans le fonds de travaux', ''], ['Appel T1', 'fonds de travaux non inclus'], ['4 appels + régul 2025', 'Fonds travaux 31,40 retiré'], ['Appel T1', 'fonds travaux exclu']]) assert.deepEqual(fondsTravauxEnCharge([ch(o, r)]), [], `${o} ${r}`);
  assert.equal(fondsTravauxEnCharge([ch('Appel de fonds T4 2026', 'part fonds travaux non déductible à isoler')]).length, 1);
});

// ---------- Mineurs ----------
const rec = (Objet, Remarque = '', Compte = 'Oui') => ({ Bien: 'Saint-Maurice', Objet, Remarque, 'Compté': Compte, Montant: 100 });
const SM = /saint[- ]?maurice/i;
test('nuits : même nombre dans l’objet et la remarque compté une fois (l’objet d’abord, sinon la remarque)', () => {
  assert.equal(nuitsDuBien([rec('Booking 12 nuits', '12 nuits, facture du 31/03')], SM), 12);
  assert.equal(nuitsDuBien([rec('Booking mars', '12 nuits')], SM), 12);
});
test('nuits : « 2026 nuits » ou nombre ≥ 366 ignoré ; « Oui (50 %) » compte ; nuits vides ≠ ok', () => {
  assert.equal(nuitsDuBien([rec('Booking 2026 nuits')], SM), null);
  assert.equal(nuitsDuBien([rec('Booking 400 nuits')], SM), null);
  assert.equal(nuitsDuBien([rec('Booking 10 nuits'), rec('Airbnb 5 nuits', '', 'Oui (50 %)')], SM), 15);
  const c = (n) => controlesSeuils({ recettesMeublees: 0, nuitsResidencePrincipale: n }).find((x) => x.code.startsWith('nuits'));
  for (const v of ['', ' ', undefined]) assert.equal(c(v).code, 'nuits_a_renseigner', JSON.stringify(v));
});
test('limite des nuits écrite en texte (« 90 ») lue comme un nombre', () => {
  assert.equal(controlesSeuils({ recettesMeublees: 0, nuitsResidencePrincipale: 95, nuitsMax: /** @type {any} */ ('90') }).find((x) => x.code.startsWith('nuits')).code, 'nuits_depassees');
});
test('autres revenus : BIC non professionnels, 5NA, meublé exclus ; « traitement » seulement dans « traitements et salaires »', () => {
  assert.equal(autresRevenusActivite({ revenus: [{ libelle: 'BIC non professionnels', montant: 500 }, { libelle: 'Résultat 5NA', montant: 300 }, { libelle: 'BIC meublé', montant: 200 }, { libelle: 'Traitement de la déclaration', montant: 10 }] }), null);
  assert.equal(autresRevenusActivite({ revenus: [{ libelle: 'Traitements et salaires', montant: 1000 }] }), 100000);
});
test('fonds : « art. 14-2 » seul (autre loi) ≠ fonds ; fournisseur vide : pas d’extension aux autres appels', () => {
  assert.deepEqual(fondsTravauxEnCharge([ch('Indemnité art. 14-2 du bail')]), []);
  assert.equal(fondsTravauxEnCharge([ch('Cotisation art. 14-2 (copropriété)')]).length, 1);
  const l = [ch('Appel de fonds T1', '', { Fournisseur: '' }), ch('Appel de fonds T4', 'fonds travaux compris', { Fournisseur: '' })];
  assert.equal(fondsTravauxEnCharge(l).filter((x) => x.code === 'fonds_travaux_probable').length, 0);
});
test('registreDe : date de mise en location Excel lue ; date future ≠ complet', () => {
  const e = etat39C([{ nom: 'Arles', amort: 100000, recettes: 500000, charges: 100000 }], { B: 0, C: 0, G: 0 });
  assert.equal(registreDe(e, 2026, { Arles: /** @type {any} */ (46082) }, {}).biens[0].cumulComplet, true, '46082 = 01/03/2026');
  assert.equal(registreDe(e, 2026, { Arles: '2027-02-01' }, {}).biens[0].cumulComplet, false, 'mise en location après l’année');
  assert.equal(registreDe(e, 2026, { Arles: '2019-02-05' }, {}).biens[0].cumulComplet, false);
});
