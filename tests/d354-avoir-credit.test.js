// D354 (16/12/2026, Franck : « il n'y a rien à prouver, tu as tout avec toi ») : un avoir du registre (montant négatif) est un
// remboursement : il se prouve par un CRÉDIT lu sur le relevé (pointage › entrees), au centime, dans la fenêtre de la ligne, avec
// les mêmes règles que le débit d'une charge (nom du fournisseur dans le libellé, sinon seul crédit de ce montant, non rond). Les
// crédits ne servent JAMAIS à payer une charge positive ; un crédit d'un payeur de loyers (gérant, plateforme) n'est jamais pris ;
// un crédit pris pour un avoir n'est plus offert aux loyers. La pièce reste celle que la ligne nomme. Année et noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { relierPaiements } = await import('../api/_compta_paiements.js');
const { pieceDe, creditsPourAvoirs } = await import('../api/_compta_cashflow.js');

const cre = (montant, libelle, date = '2031-04-15') => ({ date, montant, sens: 'credit', libelle, compte: 'Banque X' });
const av = (montant, fournisseur, justificatif = 'LMNP31/A/2031-03-29 - Boutique - Avoir - 8,35 €.pdf', date = '2031-03-29') => ({ id: 'a', bien: 'A', date, fournisseur, objet: 'Avoir', montant, justificatif });

test('BLOQUANT D354 : avoir relié au crédit qui nomme le fournisseur, au centime, dans la fenêtre ; pièce = celle nommée', () => {
  const D = creditsPourAvoirs([cre(8.35, 'CARTE X1 REMBT 14/04 BOUTIQUE PAYMENTS')]);
  const r = relierPaiements({ lignes: [av(-835, 'Boutique')], debits: D, an: 2031 }).get('a');
  assert.equal(r.comment, 'debit'); assert.equal(D[r.debits[0].i].libelle, 'CARTE X1 REMBT 14/04 BOUTIQUE PAYMENTS');
  const p = pieceDe(av(-835, 'Boutique'), r, D);
  assert.equal(p.statut, 'jointe'); assert.match(p.source, /pas encore relue.*Avoir/); assert.equal(p.nommee, true);
  assert.equal(pieceDe(av(-835, 'Boutique', 'Rangé'), r, D).statut, 'manquante', 'ligne qui ne nomme pas sa pièce');
});

test('BLOQUANT D354 : crédit seul de ce montant (non rond) accepté au 2e tour ; deux crédits possibles = rien', () => {
  const D = creditsPourAvoirs([cre(13.13, 'VIREMENT SGC / 160762-18598147432REMBOURSEMENT FACTURE', '2031-11-03')]);
  assert.equal(relierPaiements({ lignes: [av(-1313, 'Régie Eau', 'x.pdf', '2031-10-21')], debits: D, an: 2031 }).get('a').comment, 'debit');
  const D2 = creditsPourAvoirs([cre(13.13, 'VIREMENT AAA REMBOURSEMENT', '2031-11-03'), cre(13.13, 'VIREMENT BBB REMBOURSEMENT', '2031-11-04')]);
  assert.notEqual(relierPaiements({ lignes: [av(-1313, 'Régie Eau', 'x.pdf', '2031-10-21')], debits: D2, an: 2031 }).get('a').comment, 'debit');
  const D3 = creditsPourAvoirs([cre(50, 'VIREMENT AAA', '2031-11-03')]);
  assert.notEqual(relierPaiements({ lignes: [av(-5000, 'Régie Eau', 'x.pdf', '2031-10-21')], debits: D3, an: 2031 }).get('a').comment, 'debit', 'montant rond');
});

test('BLOQUANT D354 : un crédit ne paie jamais une charge positive ; hors fenêtre ou autre montant = rien', () => {
  const D = creditsPourAvoirs([cre(8.35, 'REMBT BOUTIQUE')]);
  assert.notEqual(relierPaiements({ lignes: [av(835, 'Boutique')], debits: D, an: 2031 }).get('a').comment, 'debit');
  assert.notEqual(relierPaiements({ lignes: [av(-836, 'Boutique')], debits: D, an: 2031 }).get('a').comment, 'debit');
  const D2 = creditsPourAvoirs([cre(8.35, 'REMBT BOUTIQUE', '2031-08-15')]);
  assert.notEqual(relierPaiements({ lignes: [av(-835, 'Boutique')], debits: D2, an: 2031 }).get('a').comment, 'debit');
});

test('BLOQUANT D354 : débits et crédits sans sens « credit » écartés ; crédit d\'un payeur de loyers jamais pris', () => {
  assert.equal(creditsPourAvoirs([{ ...cre(8.35, 'X'), sens: 'debit' }, null, { montant: 1 }]).length, 0);
  const D = creditsPourAvoirs([cre(8.35, 'VIREMENT GERANCE DUPONT'), cre(8.35, 'REMBT BOUTIQUE')], [/gerance/i]);
  assert.equal(D.length, 1); assert.equal(D[0].libelle, 'REMBT BOUTIQUE'); assert.equal(D[0].entree, true); assert.equal(D[0].k, 1, 'index dans pointage › entrees');
});

test('BLOQUANT D354 : appel de fonds / avis d\'échéance nommés au registre = pièce d\'achat nommée ; « appel de fonds ? » ou relevé jamais', async () => {
  const { pieceAchatNommee } = await import('../api/_compta_paiements.js');
  assert.equal(pieceAchatNommee({ justificatif: 'LMNP31/B « 2031-02-15 - Syndic Z - Appel de fonds mars, tous lots - 264,87 € »' }), true);
  assert.equal(pieceAchatNommee({ justificatif: "Avis d'échéance assurance 2031" }), true);
  assert.equal(pieceAchatNommee({ justificatif: 'Appel de fonds ?' }), false);
  assert.equal(pieceAchatNommee({ justificatif: 'Relevé de compte appel de fonds' }), false);
  assert.equal(pieceAchatNommee({ justificatif: 'appel de fonds manquant' }), false);
});

test('BLOQUANT D354 relecture : au montant seul, crédit qui ne se dit pas remboursement, ou loyer, jamais pris', () => {
  const l = av(-61237, 'Leroy Merlin', 'x.pdf', '2031-04-02');
  assert.notEqual(relierPaiements({ lignes: [l], debits: creditsPourAvoirs([cre(612.37, 'VIR SEPA M DURAND LOYER AVRIL', '2031-04-05')]), an: 2031 }).get('a').comment, 'debit');
  assert.notEqual(relierPaiements({ lignes: [l], debits: creditsPourAvoirs([cre(612.37, 'VIR SEPA M DURAND', '2031-04-05')]), an: 2031 }).get('a').comment, 'debit');
  assert.notEqual(relierPaiements({ lignes: [l], debits: creditsPourAvoirs([cre(612.37, 'REMBOURSEMENT LOYER TROP PERCU', '2031-04-05')]), an: 2031 }).get('a').comment, 'debit');
  assert.equal(relierPaiements({ lignes: [l], debits: creditsPourAvoirs([cre(612.37, 'VIR LEROY MERLIN', '2031-04-05')]), an: 2031 }).get('a').comment, 'debit', 'nom du fournisseur : pris');
});
