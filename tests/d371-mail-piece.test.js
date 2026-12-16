// D371 (16/12/2026) : un avoir relié à son crédit lu dont la pièce est un mail du fournisseur, daté, qui cite son dossier, sa
// commande ou sa référence (retour d'un article remboursé à distance) = pièce nommée. Un mail sans numéro ou sans date, ou dit
// absent : manquante. Noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { pieceAchatNommee } = await import('../api/_compta_paiements.js');
const { pieceDe } = await import('../api/_compta_cashflow.js');

const avoir = (justificatif) => ({ fournisseur: 'Fournx', objet: 'Remboursement article retourné', justificatif });
const pay = { comment: 'debit', debits: [{ i: 0 }] };
const credit = [{ entree: true, statut: 'à justifier' }];

test('BLOQUANT D371 : mail daté du fournisseur qui cite son dossier → pièce nommée de l\'avoir relié', () => {
  const c = avoir('Mail service client Fournx, dossier 3956810, 07/02/2031 (retour, remboursement à distance)');
  assert.equal(pieceAchatNommee(c), true);
  assert.equal(pieceDe(c, pay, credit).statut, 'jointe');
});

test('BLOQUANT D371 : mail sans numéro, sans date, ou dit absent → manquante', () => {
  assert.equal(pieceAchatNommee(avoir('Mail service client Fournx, 07/02/2031')), false);
  assert.equal(pieceAchatNommee(avoir('Mail service client Fournx, dossier 3956810')), false);
  assert.equal(pieceAchatNommee(avoir('Mail dossier 3956810 du 07/02/2031 introuvable')), false);
  assert.equal(pieceDe(avoir('mail ?'), pay, credit).statut, 'manquante');
});

test('relecture D371 : mail en attente, demandé, envoyé, non reçu, à relancer, ou d\'un autre que le fournisseur → manquante', () => {
  for (const t of ['Mail envoyé 07/02/2031 Fournx dossier 3956810', 'Mail Fournx à relancer, dossier 123456 le 07/02/2031', 'Mail Fournx en attente de réponse dossier 123456 10/02/2031', 'Mail Fournx demandé commande 12345 le 01/01/2031', 'Mail Fournx non reçu dossier 123456 01/01/2031', 'Mail virement dossier 123456 10/02/2031']) assert.equal(pieceAchatNommee(avoir(t)), false, t);
});
