// Lot date-montant (22/12/2026) : une date ou une heure imprimée juste avant un montant n'est plus lue comme ses milliers
// (le jour « 01 » devenait un millier). Un test par cas de docs/lancements/LOT-date-montant.json ; montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { montantsDuTexte, contextesDuTexte, montantDansPiece } from '../api/_verite.js';

const a = (texte, c, msg = texte) => assert.ok(montantsDuTexte(texte).includes(c), `${msg} : ${c} attendu, lu ${montantsDuTexte(texte)}`);
const pas = (texte, c, msg = texte) => assert.ok(!montantsDuTexte(texte).includes(c), `${msg} : ${c} refusé, lu ${montantsDuTexte(texte)}`);
const seulement = (texte, bon, faux) => { a(texte, bon); pas(texte, faux); };

test('date AAAA-MM-JJ puis montant : le jour n’est jamais des milliers', () => {
  seulement('Appel de fonds du 2025-07-01 456,78 €', 45678, 145678); // inventé
  seulement('2025-07-15 456,78', 45678, 1545678); // inventé
  seulement('2025-02-28 456,78', 45678, 2845678); // inventé
  seulement('2025/07/15 456,78', 45678, 1545678); // inventé
  seulement('2025-07-15\u00a0456,78', 45678, 1545678); // inventé
  seulement('2025-07-15\u202f456,78', 45678, 1545678); // inventé
  seulement('2025-07-15 456.78', 45678, 1545678); // inventé
});
test('date AAAA-MM-JJ puis vrais milliers : le montant reste entier', () => {
  a('2025-07-15 1 234,56', 123456); // inventé
  a('2025-07-15 12 345,67', 1234567); // inventé
  seulement('2025-07-15 234 567,89', 23456789, 1523456789); // inventé
});
test('date JJ/MM/AA ou JJ-MM-AA puis montant, avec ou sans centimes', () => {
  seulement('01/07/25 456,78', 45678, 2545678); // inventé
  seulement('01-07-25 456,78', 45678, 2545678); // inventé
  seulement('01/07/25 456 €', 45600, 2545600);
  a('45/07/25 456,78', 2545678, 'jour impossible : pas une date'); // inventé
});
test('date JJ/MM sans année : seulement devant un montant avec centimes', () => {
  seulement('PRLV 25/12 456,78', 45678, 1245678); // inventé
  a('lot 25/12 456 €', 1245600, 'sans centimes : inchangé');
  a('fraction 1/2 456,78', 245678, 'un seul chiffre : inchangé'); // inventé
});
test('dates déjà bien lues : inchangées', () => {
  seulement('01/07/2025 456,78', 45678, 202545678); // inventé
  seulement('01/01/2025 31/12/2025 456,78', 45678, 202545678); // inventé
  a('01.07.2025 456,78', 45678); // inventé
  a('01.07.25 456,78', 45678); // inventé
});
test('heure juste avant un montant', () => {
  seulement('14:32 456,78', 45678, 3245678); // inventé
  seulement('14:32:35 456,78', 45678, 3545678); // inventé
  seulement('14h32 456,78', 45678, 3245678); // inventé
  seulement('12/07/202518:04 456,78', 45678, 445678); // inventé
  seulement('12/07/202518:34 456,78', 45678, 3445678); // inventé
  seulement('14:32 456 €', 45600, 3245600);
});
test('durée ou échelle : inchangé', () => {
  a('14h 32 456,78', 3245678); // inventé
  a('échelle 1:10 456', 1045600);
  a('14:32 456', 3245600, 'ni centimes ni € : inchangé');
  a('99:32 456,78', 3245678, 'heure impossible'); // inventé
});
test('nombre à milliers sans date devant : inchangé', () => {
  for (const e of [' ', '\u00a0', '\u202f']) { a(`Total 1${e}234,56`, 123456); a(`Total 12${e}345,67`, 1234567); a(`Total 123${e}456,78`, 12345678); } // inventé
  a('Total 1 234 567 €', 123456700);
});
test('premier groupe qui commence par zéro : jamais des milliers, seulement devant un montant sûr', () => {
  seulement('appel du 01 456,78', 45678, 145678); // inventé
  seulement('appel du 01 456 €', 45600, 145600);
  assert.deepEqual(montantsDuTexte('SIREN 012 345 678'), [1234567800], 'numéro : aucun nouveau montant');
});
test('le reste ne commence jamais par zéro', () => {
  a('Lot 12/10 000,00', 1000000); // inventé
  a('2025-12-10 000,00', 1000000); // inventé
  pas('Lot 12/10 000,00', 0); // inventé
  pas('2025-12-10 000,00', 0); // inventé
});
test('quantité, mois en lettres, référence : ambigu, inchangé', () => {
  a('qté 3 456,78', 345678); // inventé
  a('1 juillet 25 456,78', 2545678); // inventé
  a('réf 12-15 456,78', 1545678); // inventé
  a('réf 2025-99-15 456,78', 1545678); // inventé
  a('Période 07/25 456,78', 2545678, 'mois/année : limite connue'); // inventé
});
test('contextes : le jour sorti est faible, jamais une preuve', () => {
  const texte = 'Appel de fonds du 2025-07-01 456,78 €'; // inventé
  const cs = contextesDuTexte(texte);
  assert.deepEqual(cs.filter((x) => x.faible === 'date').map((x) => x.c), [100]);
  const fiche = { noms: ['x.pdf'], le: '2026-12-22T09:00:00.000Z', texte: true, montants: montantsDuTexte(texte), contextes: cs };
  assert.equal(montantDansPiece(fiche, 1456.78, { libelle: 'Appel de fonds' }), 'non'); // inventé
  assert.notEqual(montantDansPiece(fiche, 456.78, { libelle: 'Appel de fonds' }), 'non'); // inventé
});
test('bornes : jour de 1 à 31, minutes sous 60, deux chiffres au plus (relecture)', () => {
  a('réf 2025-07-45 456,78', 4545678); // inventé
  a('14:75 456,78', 7545678); // inventé
  a('réf 2025-07-012 345', 1234500);
});
test('contextes : le libellé du montant s’arrête juste avant lui, après le jour (relecture)', () => {
  const x = contextesDuTexte('Total du 2025-07-15 456,78 €').find((y) => y.c === 45678); // inventé
  assert.ok(x && x.avant.endsWith('15 '), JSON.stringify(x));
  const z = contextesDuTexte('Total 14:32 456,78 €').find((y) => y.c === 45678); // inventé
  assert.ok(z && z.avant.endsWith('32 '), JSON.stringify(z));
});
test('pourcentage et parts : règles inchangées', () => {
  assert.deepEqual(montantsDuTexte('2 500 100 %'), [250000]);
  assert.deepEqual(montantsDuTexte('Nombre de parts 2 456,78'), [45678]); // inventé
  assert.deepEqual(contextesDuTexte('2025-07-01 100 %').filter((x) => x.faible).map((x) => x.faible), ['annee', 'pourcent', 'pourcent'], 'lecture d’avant ce lot, gardée');
});
test('texte vide ou nul : liste vide', () => { assert.deepEqual(montantsDuTexte(''), []); assert.deepEqual(montantsDuTexte(null), []); });
