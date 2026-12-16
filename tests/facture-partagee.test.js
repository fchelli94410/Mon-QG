// D341 (Franck 15/12/2026 12 h 21 : « tout chiffre … une preuve incontestable : pièce + mouvement bancaire ») : une facture mixte
// (box internet : part de la location + services personnels) est saisie au registre en deux lignes du même mois et du même
// fournisseur, l'une « Charge », l'autre « Perso ». Le débit de la banque paie les deux : la charge est payée si charge + lignes
// perso du même bien, même fournisseur, même date = un débit au centime qui nomme le fournisseur. Année et noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { relierPaiements } = await import('../api/_compta_paiements.js');

const deb = (date, montant, libelle = 'Prlv Telco Z / box 123') => ({ date, montant, sens: 'debit', libelle, compte: 'Banque X' });
const ch = (date, montant, id = 'c') => ({ id, bien: 'A', date, fournisseur: 'Telco Z', objet: 'Box (part location)', montant });
const pe = (date, montant, bien = 'A', fournisseur = 'Telco Z') => ({ bien, date, fournisseur, objet: 'Services perso', montant });

test('BLOQUANT D341 : charge + ligne perso du même mois = débit au centime qui nomme le fournisseur → payée (somme)', () => {
  const r = relierPaiements({ lignes: [ch('2031-02', 3000)], persos: [pe('2031-02', 3098)], debits: [deb('2031-02-05', 60.98)], an: 2031 });
  assert.equal(r.get('c').comment, 'somme');
  assert.equal(r.get('c').debits.length, 1);
  assert.match(r.get('c').detail, /perso/);
});

test('BLOQUANT D341 : sans ligne perso, perso d’un autre bien, d’un autre mois ou d’un autre fournisseur, ou somme fausse → pas payée', () => {
  const D = [deb('2031-02-05', 60.98)];
  assert.notEqual(relierPaiements({ lignes: [ch('2031-02', 3000)], persos: [], debits: D, an: 2031 }).get('c').comment, 'somme');
  assert.notEqual(relierPaiements({ lignes: [ch('2031-02', 3000)], persos: [pe('2031-02', 3098, 'B')], debits: D, an: 2031 }).get('c').comment, 'somme');
  assert.notEqual(relierPaiements({ lignes: [ch('2031-02', 3000)], persos: [pe('2031-03', 3098)], debits: D, an: 2031 }).get('c').comment, 'somme');
  assert.notEqual(relierPaiements({ lignes: [ch('2031-02', 3000)], persos: [pe('2031-02', 3098, 'A', 'Autre W')], debits: D, an: 2031 }).get('c').comment, 'somme');
  assert.notEqual(relierPaiements({ lignes: [ch('2031-02', 3000)], persos: [pe('2031-02', 3097)], debits: D, an: 2031 }).get('c').comment, 'somme');
  assert.notEqual(relierPaiements({ lignes: [ch('2031-02', 3000)], persos: [pe('2031-02', 3098)], debits: [deb('2031-02-05', 60.98, 'Prlv autre')], an: 2031 }).get('c').comment, 'somme', 'débit qui ne nomme pas le fournisseur : jamais');
});

test('BLOQUANT D341 : chaque débit et chaque ligne perso ne servent qu’une fois ; 7 mois = 7 débits', () => {
  const lignes = [ch('2031-01', 3000, 'j'), ch('2031-02', 3000, 'f')];
  const persos = [pe('2031-01', 3098), pe('2031-02', 3098)];
  const un = relierPaiements({ lignes, persos, debits: [deb('2031-01-07', 60.98)], an: 2031 });
  assert.equal([...un.values()].filter((x) => x.comment === 'somme').length, 1, 'un seul débit : une seule charge payée');
  const deux = relierPaiements({ lignes, persos, debits: [deb('2031-01-07', 60.98), deb('2031-02-05', 60.98)], an: 2031 });
  assert.equal(deux.get('j').comment, 'somme'); assert.equal(deux.get('f').comment, 'somme');
  assert.notEqual(deux.get('j').debits[0].date, deux.get('f').debits[0].date);
});

test('BLOQUANT D341 relecture : débit du mois manquant → la charge de janvier ne prend jamais le débit de février ; remise perso négative admise ; date vide jamais', () => {
  const r = relierPaiements({ lignes: [ch('2031-01', 3000, 'j'), ch('2031-02', 3000, 'f')], persos: [pe('2031-01', 3098), pe('2031-02', 3098)], debits: [deb('2031-02-05', 60.98), deb('2031-03-05', 60.98)], an: 2031 });
  assert.notEqual(r.get('j').comment, 'somme', 'janvier sans son débit');
  assert.equal(r.get('f').comment, 'somme'); assert.equal(r.get('f').debits[0].date, '2031-02-05');
  const remise = relierPaiements({ lignes: [ch('2031-02', 3000)], persos: [pe('2031-02', 4098), pe('2031-02', -1000)], debits: [deb('2031-02-05', 60.98)], an: 2031 });
  assert.equal(remise.get('c').comment, 'somme');
  const sansDate = relierPaiements({ lignes: [{ ...ch('', 3000) }], persos: [pe('', 3098)], debits: [deb('2031-02-05', 60.98)], an: 2031 });
  assert.notEqual(sansDate.get('c').comment, 'somme');
});
