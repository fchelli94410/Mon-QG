// D358 (16/12/2026) : une commande payée en plusieurs prélèvements qui citent tous son numéro (ex. Amazon « 407-1234567-1234567 ») :
// la ligne du registre qui porte ce numéro est payée quand la somme de ces prélèvements = son montant TTC au centime. Noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { relierPaiements } = await import('../api/_compta_paiements.js');

const N = '407-1111111-2222222';
const deb = (montant, date = '2031-06-30', lib = `PRLV SEPA MARCHAND EU MOTIF ${N}`, extra = {}) => ({ date, montant, sens: 'debit', libelle: lib, compte: 'Banque X', statut: 'sans facture', ...extra });
const l = (montant, objet = `Produits (commande ${N})`, extra = {}) => ({ id: 'a', bien: 'B', date: '2031-06-29', fournisseur: 'Marchand', objet, montant, justificatif: 'LMNP31/B/2031-06-29 - Marchand - récap commande - 53,95 € - B.pdf', ...extra });

test('BLOQUANT D358 : prélèvements citant le n° de commande, somme = ligne → payée par ces débits', () => {
  const D = [deb(10.92), deb(2.61), deb(40.42, '2031-07-01')];
  const m = relierPaiements({ lignes: [l(5395)], debits: D, an: 2031 });
  assert.equal(m.get('a').comment, 'somme'); assert.equal(m.get('a').debits.length, 3); assert.match(m.get('a').detail, /citant la commande/);
});

test('BLOQUANT D358 : (règle D358 seule ; la somme ordinaire D222 garde ses propres règles) somme fausse, n° absent de la ligne, n° sur deux lignes, débit hors fenêtre, crédit → rien', () => {
  const D = [deb(10.92), deb(2.61), deb(40.42, '2031-07-01')];
  assert.doesNotMatch(String(relierPaiements({ lignes: [l(5396)], debits: D, an: 2031 }).get('a').detail || ''), /citant la commande/);
  assert.doesNotMatch(String(relierPaiements({ lignes: [l(5395, 'Produits')], debits: D, an: 2031 }).get('a').detail || ''), /citant la commande/);
  assert.doesNotMatch(String(relierPaiements({ lignes: [l(5395), { ...l(100), id: 'b' }], debits: D, an: 2031 }).get('a').detail || ''), /citant la commande/);
  assert.doesNotMatch(String(relierPaiements({ lignes: [l(5395)], debits: [deb(10.92), deb(2.61), deb(40.42, '2031-09-30')], an: 2031 }).get('a').detail || ''), /citant la commande/);
  assert.doesNotMatch(String(relierPaiements({ lignes: [l(5395)], debits: [deb(10.92), deb(2.61), deb(40.42, '2031-07-01', undefined, { sens: 'credit' })], an: 2031 }).get('a').detail || ''), /citant la commande/);
});

test('BLOQUANT D358 (relecture) : débit d\'un autre bien, date vide, n° dans un nombre plus long, débit perso par défaut sans pièce nommée → rien', () => {
  const ok = (lignes, debits) => /citant la commande/.test(String(relierPaiements({ lignes, debits, an: 2031 }).get('a').detail || ''));
  const D = () => [deb(10.92), deb(2.61), deb(40.42, '2031-07-01')];
  assert.equal(ok([l(5395)], [deb(10.92), deb(2.61), deb(40.42, '2031-07-01', undefined, { pour: 'C' })]), false);
  assert.equal(ok([{ ...l(5395), date: '' }], D()), false);
  assert.equal(ok([l(5395)], [deb(10.92), deb(2.61), deb(40.42, '2031-07-01', `MOTIF 1${N}8`)]), false);
  assert.equal(ok([{ ...l(5395), justificatif: 'manquant' }], D().map((x) => ({ ...x, statut: 'sans facture', parDefautMixte: true, defaut: true }))), false);
});
