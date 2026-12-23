// D349 (16/12/2026, contrôle des « charges sans débit » demandé par Franck : « c pas possible tu dis nimporte quoi ») :
// 1) une ligne à 0 € (bloc déjà découpé) n'a rien à payer : jamais « sans débit », même chez un gérant qui retient ses frais ;
// 2) une facture répartie entre plusieurs biens (même fournisseur, même date, une ligne par bien) est payée par UN débit :
//    somme des parts = un débit au centime qui nomme le fournisseur, dans la fenêtre de la date. Année et noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { relierPaiements } = await import('../api/_compta_paiements.js');

const deb = (date, montant, libelle = 'Prlv SAS Cabinet Zeta / fichier') => ({ date, montant, sens: 'debit', libelle, compte: 'Banque X' });
const part = (bien, montant = 22560, date = '2031-04-10', fournisseur = 'Cabinet Zeta') => ({ id: bien, bien, date, fournisseur, objet: 'Bilan (1/5 de la facture)', montant });
const BIENS = ['A', 'B', 'C', 'D', 'E'];

test('BLOQUANT D349 : 5 parts d’une facture (5 biens, même fournisseur, même date) = un débit au centime → toutes payées par ce débit', () => {
  const r = relierPaiements({ lignes: BIENS.map((b) => part(b)), debits: [deb('2031-04-20', 1128)], an: 2031 });
  for (const b of BIENS) { assert.equal(r.get(b).comment, 'somme', b); assert.equal(r.get(b).debits[0].date, '2031-04-20'); assert.match(r.get(b).detail, /répartie/); }
});

test('BLOQUANT D349 : somme fausse, débit qui ne nomme pas le fournisseur, débit hors fenêtre, une seule ligne ou un seul bien → jamais', () => {
  const L = BIENS.map((b) => part(b));
  assert.notEqual(relierPaiements({ lignes: L, debits: [deb('2031-04-20', 1127.99)], an: 2031 }).get('A').comment, 'somme', 'somme fausse'); // inventé
  assert.notEqual(relierPaiements({ lignes: L, debits: [deb('2031-04-20', 1128, 'Prlv autre')], an: 2031 }).get('A').comment, 'somme', 'nom absent');
  assert.notEqual(relierPaiements({ lignes: L, debits: [deb('2031-09-20', 1128)], an: 2031 }).get('A').comment, 'somme', 'hors fenêtre');
  const memeBien = [{ ...part('A'), id: 'a1' }, { ...part('A'), id: 'a2' }];
  assert.notEqual(relierPaiements({ lignes: memeBien, debits: [deb('2031-04-20', 451.2)], an: 2031 }).get('a1').comment, 'somme', 'un seul bien : pas une facture répartie');
  const autreDate = [part('A'), { ...part('B'), date: '2031-04-11' }];
  assert.notEqual(relierPaiements({ lignes: autreDate, debits: [deb('2031-04-20', 451.2)], an: 2031 }).get('A').comment, 'somme', 'dates différentes');
});

test('BLOQUANT D349 : le débit ne sert qu’une fois (deux factures réparties de même total, un seul débit → une seule payée)', () => {
  const L = [...BIENS.map((b) => ({ ...part(b), id: `${b}1` })), ...BIENS.map((b) => ({ ...part(b, 22560, '2031-05-10'), id: `${b}2` }))];
  const r = relierPaiements({ lignes: L, debits: [deb('2031-05-15', 1128)], an: 2031 });
  assert.equal(r.get('A2').comment, 'somme', 'le débit du 15/05 paie la facture du 10/05');
  assert.notEqual(r.get('A1').comment, 'somme', 'jamais la facture du mois d’avant');
});

test('BLOQUANT D349 relecture : débit rattaché à un bien, lignes sans « 1/N » ou N ≠ nombre de lignes → jamais', () => {
  const L = BIENS.map((b) => part(b));
  assert.notEqual(relierPaiements({ lignes: L, debits: [{ ...deb('2031-04-20', 1128), pour: 'C' }], an: 2031 }).get('A').comment, 'somme', 'débit d’un bien');
  const sansPart = BIENS.map((b) => ({ ...part(b), objet: 'Abonnement' }));
  assert.notEqual(relierPaiements({ lignes: sansPart, debits: [deb('2031-04-20', 1128)], an: 2031 }).get('A').comment, 'somme', 'pas une facture répartie');
  const troisSurCinq = ['A', 'B', 'C'].map((b) => part(b));
  assert.notEqual(relierPaiements({ lignes: troisSurCinq, debits: [deb('2031-04-20', 676.8)], an: 2031 }).get('A').comment, 'somme', '3 parts d’une facture en 5');
});

test('BLOQUANT D349 : ligne à 0 € (bloc découpé) d’un gérant qui retient ses frais → rien à payer, jamais « retenu » ni « aucun »', () => {
  const r = relierPaiements({ lignes: [{ id: 'z', bien: 'A', date: '2031-10', fournisseur: 'Gérant Omega', objet: 'Frais 676 : découpé', montant: 0 }], debits: [], retenu: /omega/i, an: 2031 });
  assert.equal(r.get('z').comment, 'debit');
  assert.match(r.get('z').detail, /nul/);
});
