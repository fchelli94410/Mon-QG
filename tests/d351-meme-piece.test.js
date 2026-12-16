// D351 (16/12/2026, vu en prod après D350) : 1) un débit que le pointage a justifié par la MÊME pièce (même nom de fichier) que la
// ligne du registre paie cette ligne, même si le fournisseur n'a aucun mot de 4 lettres (« RED by SFR ») et si plusieurs débits
// du même montant tombent dans la fenêtre (abonnement mensuel) ; 2) deux tours : le montant seul d'une ligne ne prend plus le
// débit qui nomme le fournisseur d'une autre ligne ; 3) débit relié sans papier au pointage, ligne qui nomme son ticket : pièce
// « nommée au registre, pas encore relue » ; 4) bloc découpé (0 €) n'est plus un bloc. Année et noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { relierPaiements } = await import('../api/_compta_paiements.js');
const { pieceDe } = await import('../api/_compta_cashflow.js');
const deb = (date, montant, libelle, x = {}) => ({ date, montant, sens: 'debit', libelle, compte: 'Banque X', statut: 'décidé', ...x });

test('BLOQUANT D351 : même pièce au pointage et au registre → payée par CE débit, même parmi des débits mensuels identiques', () => {
  const j = (m) => ({ statut: 'justifié', justif: `116-Compta/LMNP31/A/2031-${m} - RED by SFR - Box - A.pdf` });
  const D = [deb('2031-03-02', 24.46, 'Prlv SFR', j('03')), deb('2031-03-30', 24.46, 'Prlv SFR', j('03-20'))];
  const L = [{ id: 'm', bien: 'A', date: '2031-03-05', fournisseur: 'RED by SFR', objet: 'Box', montant: 2446, justificatif: 'LMNP31/A/2031-03-20 - RED by SFR - Box - A.pdf' }];
  const r = relierPaiements({ lignes: L, debits: D, an: 2031 }).get('m');
  assert.equal(r.comment, 'debit'); assert.equal(r.debits[0].date, '2031-03-30');
  const L2 = [{ ...L[0], justificatif: 'autre.pdf' }];
  assert.notEqual(relierPaiements({ lignes: L2, debits: D, an: 2031 }).get('m').comment, 'debit', 'pièce différente, deux débits : rien');
});

test('BLOQUANT D351 : le montant seul d’une ligne ne prend pas le débit qui nomme le fournisseur d’une autre ligne', () => {
  const D = [deb('2031-04-30', 25.4, 'CARTE BRICOZ PARIS')];
  const L = [{ id: 'amz', bien: 'A', date: '2031-04-26', fournisseur: 'Marchand Q', objet: 'Joints', montant: 2540 },
    { id: 'bri', bien: 'A', date: '2031-04-30', fournisseur: 'Bricoz', objet: 'Ticket peinture', montant: 2540 }];
  const r = relierPaiements({ lignes: L, debits: D, an: 2031 });
  assert.equal(r.get('bri').comment, 'debit'); assert.notEqual(r.get('amz').comment, 'debit');
});

test('BLOQUANT D351 : débit relié sans papier, ligne qui nomme son ticket → pièce nommée pas encore relue ; sans nom → manquante', () => {
  const D = [deb('2031-04-30', 25.4, 'CARTE BRICOZ')];
  const c = { id: 'b', bien: 'A', date: '2031-04-30', fournisseur: 'Bricoz', objet: 'Ticket', montant: 2540, justificatif: 'LMNP31/A/tickets groupés.pdf' };
  const pay = relierPaiements({ lignes: [c], debits: D, an: 2031 }).get('b');
  const p = pieceDe(c, pay, D); assert.equal(p.statut, 'jointe'); assert.match(p.source, /pas encore relue/);
  assert.equal(pieceDe({ ...c, justificatif: 'relevé Banque X' }, pay, D).statut, 'manquante');
  assert.equal(pieceDe({ ...c, justificatif: '' }, pay, D).statut, 'manquante');
});

test('BLOQUANT D351 (relecture) : même nom de fichier dans le dossier d’un autre bien → pas payé', () => {
  const D = [deb('2031-03-30', 24.46, 'Prlv Zeta', { statut: 'justifié', justif: '116-Compta/LMNP31/B/Facture.pdf' }), deb('2031-04-02', 24.46, 'Prlv Zeta')];
  const L = [{ id: 'm', bien: 'A', date: '2031-03-30', fournisseur: 'Ab', objet: 'x', montant: 2446, justificatif: 'LMNP31/A/Facture.pdf' },
    { id: 'n', bien: 'A', date: '2031-03-31', fournisseur: 'Ab', objet: 'y', montant: 2446 }];
  assert.notEqual(relierPaiements({ lignes: L, debits: D, an: 2031 }).get('m').comment, 'debit', 'autre bien');
});

test('BLOQUANT D351 (relecture) : débit « hors LMNP » ou « perso » relié → pièce manquante, même si la ligne nomme son ticket', () => {
  const D = [deb('2031-04-30', 25.4, 'CARTE BRICOZ', { raison: 'sans facture hors LMNP' })];
  const c = { id: 'b', bien: 'A', date: '2031-04-30', fournisseur: 'Bricoz', objet: 'Ticket', montant: 2540, justificatif: 'LMNP31/A/t.pdf' };
  const pay = relierPaiements({ lignes: [c], debits: D, an: 2031 }).get('b');
  assert.equal(pieceDe(c, pay, D).statut, 'manquante');
});
