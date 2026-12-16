// D359 (16/12/2026, Franck : Monoprix et cordonnerie Saint-Maurice « payé en liquide ») : une charge sans débit lu est payée
// quand sa remarque dit « payé en espèces » ou « payé en liquide » (sans doute : probable, ?, à vérifier) ET que sa colonne
// Justificatif nomme un ticket ou une facture : comment 'bouton' (comme « Payées autrement »), sans débit attendu. Noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { relierPaiements } = await import('../api/_compta_paiements.js');

const l = (extra = {}) => ({ id: 'a', bien: 'B', date: '2031-09-04', fournisseur: 'Epicerie Y', objet: 'Produits', montant: 949, justificatif: '2031-09-04 - Epicerie Y - Ticket - 9,49 € - B.pdf', remarque: 'payé en espèces (dit le 16/12/2031)', ...extra });
const com = (c, debits = []) => relierPaiements({ lignes: [c], debits, an: 2031 }).get('a');

test('BLOQUANT D359 : « payé en espèces » ou « payé en liquide » + ticket nommé → payée (bouton), sans débit', () => {
  assert.equal(com(l()).comment, 'bouton');
  assert.equal(com(l({ remarque: 'Payé en liquide' })).comment, 'bouton');
  assert.match(String(com(l()).detail || ''), /esp[eè]ces/);
});

test('BLOQUANT D359 : doute, pas de pièce nommée, ou rien dit → pas payée', () => {
  assert.notEqual(com(l({ remarque: 'payé en espèces probable' })).comment, 'bouton');
  assert.notEqual(com(l({ remarque: 'payé en espèces ?' })).comment, 'bouton');
  assert.notEqual(com(l({ remarque: 'payé en espèces, à vérifier' })).comment, 'bouton');
  assert.notEqual(com(l({ justificatif: 'Rangé (113 › 3)' })).comment, 'bouton');
  assert.notEqual(com(l({ justificatif: 'ticket manquant' })).comment, 'bouton');
  assert.notEqual(com(l({ remarque: '' })).comment, 'bouton');
  assert.notEqual(com(l({ remarque: 'pas payé en espèces' })).comment, 'bouton');
});

test('BLOQUANT D359 : un débit lu au centime passe avant (la règle ne sert qu\'aux lignes sans débit)', () => {
  const d = { date: '2031-09-04', montant: 9.49, sens: 'debit', libelle: 'CB EPICERIE Y 04/09', compte: 'Banque X', statut: 'justifié', justif: 'ticket' };
  assert.equal(com(l(), [d]).comment, 'debit');
});

test('BLOQUANT D359 : facture due impayée (remarque « impayée » + n° FAC ou pièce nommée) → charge à payer (nonpaye), hors « à prouver »', () => {
  const f = l({ fournisseur: 'Agence Z', objet: 'Ménage janvier', montant: 26940, justificatif: 'Rangé', remarque: 'FAC00000644 ; impayée au 16/12, charge à payer au 31/12' });
  assert.equal(com(f).comment, 'nonpaye');
  assert.notEqual(com({ ...f, remarque: 'FAC00000644 ; impayée ?' }).comment, 'nonpaye');
  assert.notEqual(com({ ...f, remarque: 'impayée' }).comment, 'nonpaye');
  const d = { date: '2031-09-05', montant: 269.4, sens: 'debit', libelle: 'VIR AGENCE Z', compte: 'Banque X', statut: 'justifié', justif: 'facture' };
  assert.equal(com(f, [d]).comment, 'debit');
});

test('BLOQUANT D359 : loyer hors trésorerie = cause lue du relevé qui cite son montant (jamais « manquant » quand un relevé le cite)', async () => {
  const { causeLoyer } = await import('../api/_compta_cashflow.js');
  const { lireReleveAbritel } = await import('../api/_compta_releve_abritel.js');
  const csv = 'Lu sur le site, le 15/12/2031\nHébergement;Réservation;Voyageur;Date;Nuits;Montant brut;Déductions;Paiement;Date de versement\n1111111;HA-XXXX01;X;6 juil. 2031;0;708,00;-69,79;638,21;7 juil. 2031\n';
  const r = lireReleveAbritel(csv, 'releve.csv');
  assert.match(r.erreurs[0], /HA-XXXX01 \(brut 708,00 €, versement 638,21 €\) annulée/);
  assert.match(String(causeLoyer({ montant: 63821 }, r.erreurs, ['1111111'])), /HA-XXXX01/);
  assert.equal(causeLoyer({ montant: 3821 }, r.erreurs), null); // 38,21 € ne prend pas 638,21 €
  assert.equal(causeLoyer({ montant: 63821 }, []), null);
});

test('BLOQUANT D359 (relecture) : négation, futur, ancienne impayée réglée, bouton de Franck, bien d\'un autre relevé', async () => {
  for (const r of ['non payé en espèces', 'sera payé en espèces', 'pas encore payé en espèces', 'jamais payé en liquide']) assert.notEqual(com(l({ remarque: r })).comment, 'bouton', r);
  assert.equal(com(l({ remarque: 'réglé en espèces' })).comment, 'bouton');
  const f = l({ justificatif: 'Rangé', remarque: 'FAC00000644 ; impayé' });
  assert.equal(com(f).comment, 'nonpaye');
  for (const r of ['FAC00000644 ; était impayée, réglée le 31/12', 'FAC00000644 ; plus impayée', 'FAC00000644 ; impayée par le locataire']) assert.notEqual(com({ ...f, remarque: r }).comment, 'nonpaye', r);
  const m = relierPaiements({ lignes: [f], debits: [], an: 2031, estPaye: () => true }).get('a');
  assert.equal(m.comment, 'bouton'); // « Payées autrement » cliqué : la décision passe avant la remarque
  const { causeLoyer } = await import('../api/_compta_cashflow.js');
  const err = ['r.csv ligne 3 : bien 1111111 : réservation HA-X (brut 708,00 €, versement 638,21 €) annulée ou à 0 nuit'];
  assert.equal(causeLoyer({ montant: 63821 }, err, ['2222222']), null); // erreur d'une annonce d'un autre bien
  assert.match(String(causeLoyer({ montant: 70800 }, err, ['1111111'])), /HA-X/); // brut cité aussi
  assert.equal(causeLoyer({ montant: 63821 }, ["x.pdf : « Plombier » 638,21 € payé par l'agence, relié à aucune charge"], []), null);
});
