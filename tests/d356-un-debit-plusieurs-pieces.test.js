// D356 (16/12/2026) : un débit que le pointage a justifié par PLUSIEURS pièces (« A.pdf + B.pdf ») paie les lignes du registre qui
// nomment chacune une de ces pièces (Charge, et Perso du même achat), quand chaque pièce a une seule ligne et que la somme des lignes
// (montant TTC) = le débit au centime. Sinon rien. Année et noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { relierPaiements } = await import('../api/_compta_paiements.js');

const J = (n) => `116-Compta/LMNP31/B/${n}`;
const deb = (montant, justif, date = '2031-01-16') => ({ date, montant, sens: 'debit', libelle: 'CARTE MARCHAND', compte: 'Banque X', statut: 'justifié', justif });
const l = (id, montant, fichier, date = '2031-01-14') => ({ id, bien: 'B', date, fournisseur: 'Marchand', objet: id, montant, justificatif: `LMNP31/B/${fichier}` });

test('BLOQUANT D356 : deux lignes qui nomment les deux pièces du débit, somme = débit → payées par ce débit', () => {
  const D = [deb(62.71, `${J('a.pdf')} + ${J('b.pdf')}`)];
  const m = relierPaiements({ lignes: [l('a', 3755, 'a.pdf'), l('b', 2516, 'b.pdf')], debits: D, an: 2031 });
  assert.equal(m.get('a').comment, 'somme'); assert.equal(m.get('b').comment, 'somme'); assert.equal(m.get('a').debits[0].i, 0);
});

test('BLOQUANT D356 : la part Perso du même débit compte dans la somme (jamais payée en charge)', () => {
  const D = [deb(319, `${J('club.pdf')} + ${J('lave.pdf')}`, '2031-04-15')];
  const persos = [{ bien: 'B', date: '2031-04-14', fournisseur: 'Marchand', montant: 1000, justificatif: 'LMNP31/B/club.pdf', traitement: 'Perso' }];
  const m = relierPaiements({ lignes: [l('lave', 30900, 'lave.pdf', '2031-04-15')], persos, debits: D, an: 2031 });
  assert.equal(m.get('lave').comment, 'somme');
});

test('BLOQUANT D356 : somme fausse, pièce sans ligne, pièce nommée par 2 lignes, ou débit non justifié = rien', () => {
  const D = [deb(62.71, `${J('a.pdf')} + ${J('b.pdf')}`)];
  assert.notEqual(relierPaiements({ lignes: [l('a', 3755, 'a.pdf'), l('b', 2517, 'b.pdf')], debits: D, an: 2031 }).get('a').comment, 'somme');
  assert.notEqual(relierPaiements({ lignes: [l('a', 3755, 'a.pdf')], debits: D, an: 2031 }).get('a').comment, 'somme');
  assert.notEqual(relierPaiements({ lignes: [l('a', 3755, 'a.pdf'), l('b', 2516, 'b.pdf'), l('c', 1, 'b.pdf')], debits: D, an: 2031 }).get('a').comment, 'somme');
  const D2 = [{ ...D[0], statut: 'décidé' }];
  assert.notEqual(relierPaiements({ lignes: [l('a', 3755, 'a.pdf'), l('b', 2516, 'b.pdf')], debits: D2, an: 2031 }).get('a').comment, 'somme');
});
