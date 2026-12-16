// D350 (16/12/2026, Franck : « il n'y a rien à prouver, tu as tout avec toi ») : un débit rangé « perso par défaut » par le
// pointage (compte mixte, aucune facture rangée sous son montant) n'est qu'une supposition, pas une décision. Il sert à payer une
// charge du registre SEULEMENT si le libellé du débit nomme le fournisseur de la ligne, au centime, dans la fenêtre, et que la
// ligne NOMME sa pièce (colonne Justificatif) ; jamais par le montant seul, jamais dans une somme ; la pièce est alors celle nommée
// au registre. Un débit « perso » décidé (raison « perso … » autre que « par défaut ») reste exclu. Année et noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { relierPaiements } = await import('../api/_compta_paiements.js');
const { pieceDe, debitsPourPaiements } = await import('../api/_compta_cashflow.js');

const DEF = 'perso par défaut (compte mixte, aucune facture rangée)';
const deb = (montant, libelle, raison = DEF, date = '2031-03-30') => ({ date, montant, sens: 'debit', libelle, compte: 'Banque X', statut: 'sans facture', raison, parDefautMixte: /par défaut/.test(raison) });
const ch = (montant, fournisseur, justificatif = 'LMNP31/A/lot de tickets.pdf (page 1)', date = '2031-03-28') => ({ id: 'c', bien: 'A', date, fournisseur, objet: 'Ticket déco', montant, justificatif });

test('BLOQUANT D350 : débit « perso par défaut » qui nomme le fournisseur, au centime, ligne qui nomme sa pièce → payée par ce débit', () => {
  const D = debitsPourPaiements([deb(72.09, 'CARTE X1 28/03 GIFI')], []);
  assert.equal(D.length, 1, 'gardé dans la liste des débits');
  const r = relierPaiements({ lignes: [ch(7209, 'Gifi Arles')], debits: D, an: 2031 }).get('c');
  assert.equal(r.comment, 'debit');
  const p = pieceDe(ch(7209, 'Gifi Arles'), r, D);
  assert.equal(p.statut, 'jointe'); assert.match(p.source, /pas encore relue.*lot de tickets/); assert.equal(p.nommee, true);
});

test('BLOQUANT D350 : débit « perso par défaut » jamais pris par le montant seul, ni sans pièce nommée, ni hors fenêtre', () => {
  const D = debitsPourPaiements([deb(72.09, 'CARTE X1 28/03 MAGASIN Z')], []);
  assert.notEqual(relierPaiements({ lignes: [ch(7209, 'Gifi Arles')], debits: D, an: 2031 }).get('c').comment, 'debit', 'nom absent du libellé');
  const D2 = debitsPourPaiements([deb(72.09, 'CARTE X1 28/03 GIFI')], []);
  assert.notEqual(relierPaiements({ lignes: [ch(7209, 'Gifi Arles', '')], debits: D2, an: 2031 }).get('c').comment, 'debit', 'ligne sans pièce nommée');
  assert.notEqual(relierPaiements({ lignes: [ch(7209, 'Gifi Arles', 'manquant ?')], debits: D2, an: 2031 }).get('c').comment, 'debit', 'pièce « manquant »');
  const D3 = debitsPourPaiements([deb(72.09, 'CARTE X1 GIFI', DEF, '2031-08-30')], []);
  assert.notEqual(relierPaiements({ lignes: [ch(7209, 'Gifi Arles')], debits: D3, an: 2031 }).get('c').comment, 'debit', 'hors fenêtre');
});

test('BLOQUANT D350 : débit « perso » décidé (pas « par défaut ») toujours exclu ; débit sûr préféré au débit « par défaut »', () => {
  assert.equal(debitsPourPaiements([deb(72.09, 'CARTE X1 GIFI', 'perso (décision de Franck)')], []).length, 0);
  const D = debitsPourPaiements([deb(72.09, 'CARTE X1 GIFI'), { ...deb(72.09, 'CARTE X2 GIFI', '', '2031-03-31'), statut: 'justifié', justif: 'x.pdf' }], []);
  const r = relierPaiements({ lignes: [ch(7209, 'Gifi')], debits: D, an: 2031 }).get('c');
  assert.equal(r.comment, 'debit'); assert.equal(D[r.debits[0].i].libelle, 'CARTE X2 GIFI');
});

test('BLOQUANT D350 : débit « perso par défaut » jamais dans une somme ni une facture répartie', () => {
  const D = debitsPourPaiements([deb(100, 'Prlv Cabinet Zeta', DEF, '2031-04-20')], []);
  const L = ['A', 'B'].map((b) => ({ id: b, bien: b, date: '2031-04-10', fournisseur: 'Cabinet Zeta', objet: 'Bilan (1/2 de la facture)', montant: 5000, justificatif: 'f.pdf' }));
  const r = relierPaiements({ lignes: L, debits: D, an: 2031 });
  assert.notEqual(r.get('A').comment, 'somme'); assert.notEqual(r.get('B').comment, 'somme');
});

test('BLOQUANT D350 (relecture) : la ville ne nomme pas le fournisseur ; deux débits « par défaut » possibles → rien ; pièce « relevé » → rien', () => {
  const D = debitsPourPaiements([deb(72.09, 'CARTE X1 LECLERC ARLES')], []);
  const L = [{ ...ch(7209, 'Gifi Arles'), bien: 'Arles' }];
  assert.notEqual(relierPaiements({ lignes: L, debits: D, an: 2031 }).get('c').comment, 'debit', 'ARLES = ville du bien');
  const D2 = debitsPourPaiements([deb(72.09, 'CARTE X1 GIFI'), deb(72.09, 'CARTE X2 GIFI', DEF, '2031-03-31')], []);
  assert.notEqual(relierPaiements({ lignes: [ch(7209, 'Gifi')], debits: D2, an: 2031 }).get('c').comment, 'debit', 'deux débits possibles');
  const D3 = debitsPourPaiements([deb(72.09, 'CARTE X1 GIFI')], []);
  assert.notEqual(relierPaiements({ lignes: [ch(7209, 'Gifi', 'relevé Banque X')], debits: D3, an: 2031 }).get('c').comment, 'debit', 'relevé = pas une pièce d’achat');
  assert.equal(debitsPourPaiements([{ ...deb(72.09, 'VIR GIFI'), sens: 'credit' }], []).length, 0, 'crédit jamais « par défaut »');
});
