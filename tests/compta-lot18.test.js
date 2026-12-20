// Lot 18 (étape 5, 20/12/2026, demande du coordinateur) : tests écrits AVANT le code. Données fictives.
// 1. montant lu par OCR et retrouvé dans le texte OCR gardé : « montant_ocr » (montant_verifie reste faux) ; relié seulement
//    par la banque (vendeur dans le libellé, fenêtre, règles a/b/c), règle suffixée « +ocr ».
// 2. avis d'impôt : prélèvement jusqu'à 90 jours après l'avis (taxe foncière : avis fin août, prélèvement fin octobre).
// 3. fin des relevés lus : une pièce dont la fenêtre dépasse la dernière ligne de banque ne compte pas dans un groupe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joindre, VERSION_JOINDRE } from '../compta/preuves/joindre.js';
import { noterPieces, CLE_TEXTE } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';
import { clePiece } from '../api/_verite.js';

const L = (id, date, montant, libelle) => ({ id, compte: 'banque1', date, montant, libelle, regle: 'r', type: 'piece' });
const P = (cle, date, montant, vendeur, extra = {}) => ({ cle, type: 'facture', vendeur, date, montant, montant_verifie: true, ...extra });
const O = (cle, date, montant, vendeur, extra = {}) => P(cle, date, montant, vendeur, { montant_verifie: false, montant_ocr: true, ...extra });

test('version joindre-5', () => assert.equal(VERSION_JOINDRE, 'joindre-5'));

test('OCR retrouvé dans le texte : relié par la banque, règle « unique+ocr » ; OCR non retrouvé : jamais relié', () => {
  const ls = [L('l1', '2025-03-10', -4210, 'PRLV FOURNISSEUR TEST')];
  const r = joindre([O('s', '2025-03-04', 4210, 'Fournisseur Test')], ls)[0];
  assert.deepEqual([r.ligne, r.regle], ['l1', 'unique+ocr']);
  const n = joindre([P('s', '2025-03-04', 4210, 'Fournisseur Test', { montant_verifie: false })], ls)[0];
  assert.equal(n.ligne, null); assert.equal(n.raison, 'montant non vérifié sur le texte');
  // toujours jamais par le montant seul
  assert.equal(joindre([O('s', '2025-03-04', 4210, 'Fournisseur Test')], [L('l1', '2025-03-10', -4210, 'PRLV AUTRE')])[0].ligne, null);
});

test('OCR : abonnement mêlant pièces OCR et vérifiées : règle suffixée seulement pour les pièces OCR', () => {
  const ps = [P('a', '2025-01-20', 2446, 'Opérateur Essai'), O('b', '2025-02-20', 2446, 'Opérateur Essai')];
  const r = joindre(ps, [L('l1', '2025-01-28', -2446, 'PRLV OPERATEUR ESSAI'), L('l2', '2025-02-28', -2446, 'PRLV OPERATEUR ESSAI')]);
  assert.deepEqual(r.map((x) => [x.ligne, x.regle]), [['l1', 'abonnement'], ['l2', 'abonnement+ocr']]);
});

test('avis d’impôt : prélèvement jusqu’à +90 jours ; une facture garde +60', () => {
  const ls = [L('l1', '2025-10-27', -168600, 'PRLV DIRECTION GENERALE DES FINANCES PUBLIQUE')];
  const av = joindre([P('tf', '2025-08-07', 168600, 'Direction Générale des Finances Publiques', { type: 'avis-impot' })], ls)[0];
  assert.deepEqual([av.ligne, av.regle], ['l1', 'unique']);
  const fa = joindre([P('f', '2025-08-07', 168600, 'Direction Générale des Finances Publiques')], ls)[0];
  assert.equal(fa.ligne, null);
});

test('fin des relevés : la facture de janvier suivant (paiement hors relevés lus) ne bloque plus l’abonnement de l’année', () => {
  const ps = ['2025-08-02', '2025-09-02', '2025-10-02', '2025-11-02', '2025-12-02', '2026-01-02'].map((d, i) => P(`f${i}`, d, 6098, 'Opérateur Essai'));
  const ls = ['2025-08-06', '2025-09-05', '2025-10-06', '2025-11-06', '2025-12-05'].map((d, i) => L(`l${i}`, d, -6098, 'PRLV OPERATEUR ESSAI'));
  ls.push(L('fin', '2026-01-20', -999, 'AUTRE'), L('deb', '2025-01-02', -999, 'AUTRE')); // lignes lues du 02/01/2025 au 20/01/2026
  const r = joindre(ps, ls);
  assert.deepEqual(r.slice(0, 5).map((x) => x.ligne), ['l0', 'l1', 'l2', 'l3', 'l4']);
  assert.equal(r[5].ligne, null);
  assert.match(r[5].raison, /après la fin des lignes lues/);
});

test('fin des relevés : un paiement manquant en milieu d’année reste « ambigu » (relecture du lot 17)', () => {
  const ps = [P('j', '2025-01-19', 4099, 'Opérateur Essai'), P('f', '2025-02-19', 4099, 'Opérateur Essai'), P('m', '2025-03-19', 4099, 'Opérateur Essai')];
  const r = joindre(ps, [L('l1', '2025-02-28', -4099, 'PRLV OPERATEUR ESSAI'), L('l2', '2025-03-31', -4099, 'PRLV OPERATEUR ESSAI'), L('z', '2025-12-31', -1, 'AUTRE')]);
  assert.ok(r.every((x) => x.ligne === null && /ambigu/.test(x.raison)));
});

test('noter_pieces : montant OCR retrouvé dans le texte OCR gardé = montant_ocr vrai, montant_verifie faux ; absent = montant_ocr faux', async () => {
  const SHA3 = '3'.repeat(64);
  const d = depotMemoire([]);
  d.etat.set('pieces-liste:lmnp:2025', { fichiers: [{ id: 'P3', nom: 'photo ticket.jpg', dossier: 'X/BienB/2025', modifie: '2025-06-01T10:00:00Z', bien: 'bienb' }], docs: {}, biens: [{ id: 'bienb', nom: 'Bien B' }] });
  d.etat.set(clePiece(SHA3), { noms: ['photo ticket.jpg'], fichiers: { P3: '2025-06-01T10:00:00Z' }, texte: false, montants: [] });
  d.etat.set(CLE_TEXTE + SHA3, { texte: 'MAGASIN ESSAI 30/05/2025\nTOTAL 5,50 EUR', origine: 'ocr', complet: true });
  const o = { depot: d, porte: async () => ({ ok: true }), maintenant: () => '2025-12-20T10:00:00.000Z' };
  const t = (m) => ({ type: 'ticket', vendeur: 'Magasin Essai', date: '2025-05-30', montant: m, preuve: 'Ticket total EUR lu' });
  assert.equal((await noterPieces({ domaine: 'lmnp', an: 2025, id: 'P3', empreinte: SHA3, pieces: [t('5,50')] }, o)).ok, true);
  let p = d.etat.get('base-pieces:lmnp:2025:P3').pieces[0];
  assert.deepEqual([p.montant_verifie, p.montant_ocr], [false, true]);
  await noterPieces({ domaine: 'lmnp', an: 2025, id: 'P3', empreinte: SHA3, pieces: [t('6,50')] }, o);
  p = d.etat.get('base-pieces:lmnp:2025:P3').pieces[0];
  assert.deepEqual([p.montant_verifie, p.montant_ocr], [false, false]);
});

test('relecture lot 18 : OCR dont la date n’est pas dans le texte OCR gardé = montant_ocr faux (date jamais devinée)', async () => {
  const SHA4 = '4'.repeat(64);
  const d = depotMemoire([]);
  d.etat.set('pieces-liste:lmnp:2025', { fichiers: [{ id: 'P4', nom: 'scan.jpg', dossier: 'X/BienB/2025', modifie: '2025-06-01T10:00:00Z', bien: 'bienb' }], docs: {}, biens: [{ id: 'bienb', nom: 'Bien B' }] });
  d.etat.set(clePiece(SHA4), { noms: ['scan.jpg'], fichiers: { P4: '2025-06-01T10:00:00Z' }, texte: false, montants: [] });
  d.etat.set(CLE_TEXTE + SHA4, { texte: 'MAGASIN ESSAI 30/03/2025\nTOTAL 42,10 EUR', origine: 'ocr', complet: true });
  const o = { depot: d, porte: async () => ({ ok: true }), maintenant: () => '2025-12-20T10:00:00.000Z' };
  await noterPieces({ domaine: 'lmnp', an: 2025, id: 'P4', empreinte: SHA4, pieces: [{ type: 'ticket', vendeur: 'Magasin Essai', date: '2025-05-04', montant: '42,10', preuve: 'Ticket total EUR lu' }] }, o);
  const p = d.etat.get('base-pieces:lmnp:2025:P4').pieces[0];
  assert.deepEqual([p.montant_verifie, p.montant_ocr], [false, false]);
});

test('relecture lot 18 : fin des relevés prise sur les comptes du vendeur, pas sur un autre compte lu plus loin', () => {
  const ps = ['2025-04-02', '2025-05-02', '2025-06-02'].map((d, i) => P(`f${i}`, d, 6098, 'Opérateur Essai'));
  const ls = [L('d', '2025-01-02', -1, 'AUTRE'), L('l0', '2025-04-06', -6098, 'PRLV OPERATEUR ESSAI'), L('l1', '2025-05-06', -6098, 'PRLV OPERATEUR ESSAI'), L('a', '2025-06-10', -1, 'AUTRE')];
  ls.push({ ...L('b', '2025-12-31', -1, 'AUTRE'), compte: 'banque2' }); // autre compte lu jusqu'au 31/12
  const r = joindre(ps, ls);
  // compte du vendeur lu jusqu'au 10/06 : la pièce de juin sort du groupe, son raison le dit
  assert.deepEqual(r.map((x) => x.ligne), ['l0', 'l1', null]);
  assert.match(r[2].raison, /après la fin des lignes lues de l’année sur les comptes de ce vendeur/);
  // si le compte du vendeur est lu jusqu'au 31/12, le paiement de juin manque AVANT la fin : ambigu, aucun lien
  const r2 = joindre(ps, [...ls.slice(0, 3), L('z', '2025-12-31', -1, 'AUTRE')]);
  assert.ok(r2.every((x) => x.ligne === null && /ambigu/.test(x.raison)));
});

test('relecture lot 18 : pièce OCR dans une référence de paiement d’un vendeur configuré : règle « ref_paiement+ocr »', () => {
  const groupes = [{ vendeur: 'Boutique', libelle: ['BOUTIQUE'] }];
  const ps = [P('a', '2025-04-02', 2000, 'Boutique Test', { ref_paiement: 'R' }), O('b', '2025-04-02', 3000, 'Boutique Test', { ref_paiement: 'R' })];
  const r = joindre(ps, [L('l1', '2025-04-03', -5000, 'CB BOUTIQUE TEST')], { groupes });
  assert.deepEqual(r.map((x) => [x.ligne, x.regle]), [['l1', 'ref_paiement'], ['l1', 'ref_paiement+ocr']]);
});

test('relecture 2 lot 18 : facture datée du 31, prélevée le 15 : ligne de janvier orpheline → tout reste « ambigu »', () => {
  const fins = ['01-31', '02-28', '03-31', '04-30', '05-31', '06-30', '07-31', '08-31', '09-30', '10-31', '11-30', '12-31'];
  const ps = fins.map((d, i) => P(`f${i}`, `2025-${d}`, 2999, 'Service Essai'));
  const ls = fins.map((d, i) => L(`l${i}`, `2025-${d.slice(0, 2)}-15`, -2999, 'PRLV SERVICE ESSAI'));
  const r = joindre(ps, ls);
  assert.ok(r.every((x) => x.ligne === null && /ambigu/.test(x.raison)));
});

test('relecture 2 lot 18 : avis d’impôt et facture du même vendeur au même montant : chaque paire garde la fenêtre de SA pièce', () => {
  const ps = [P('av', '2025-08-01', 1000, 'Service Essai', { type: 'avis-impot' }), P('fa', '2025-09-01', 1000, 'Service Essai')];
  const r = joindre(ps, [L('l1', '2025-09-20', -1000, 'PRLV SERVICE ESSAI'), L('l2', '2025-11-25', -1000, 'PRLV SERVICE ESSAI'), L('z', '2026-03-31', -1, 'AUTRE')]);
  assert.ok(r.every((x) => x.ligne === null));
});

test('relecture 3 lot 18 : lignes lues qui commencent moins de 60 j avant la 1re pièce : aucun retrait (paiement anticipé de l’année d’avant invisible)', () => {
  const ps = ['01-01', '02-01', '03-01', '04-01', '05-01', '06-01', '07-01', '08-01', '09-01', '10-01', '11-01', '12-01'].map((d, i) => P(`f${i}`, `2025-${d}`, 1500, 'Service Essai'));
  const ls = ['01-20', '02-20', '03-20', '04-20', '05-20', '06-20', '07-20', '08-20', '09-20', '10-20', '11-20'].map((d, i) => L(`l${i}`, `2025-${d}`, -1500, 'PRLV SERVICE ESSAI'));
  ls.push(L('a', '2025-01-02', -1, 'AUTRE'), L('z', '2025-11-25', -1, 'AUTRE'));
  assert.ok(joindre(ps, ls).every((x) => x.ligne === null && /ambigu/.test(x.raison)));
});

test('relecture 3 lot 18 : groupe bloqué : ses lignes restent candidates (règle d), l’autre vendeur n’est pas relié', () => {
  const ps = [P('m1', '2025-01-01', 1999, 'Free Mobile'), P('m2', '2025-06-01', 1999, 'Free Mobile'), P('f', '2025-03-10', 1999, 'Free')];
  const ls = [L('d', '2024-10-01', -1, 'AUTRE'), L('l1', '2024-12-05', -1999, 'PRLV FREE MOBILE'), L('l2', '2025-03-15', -1999, 'PRLV FREE MOBILE'), L('z', '2025-06-20', -1, 'AUTRE')];
  assert.ok(joindre(ps, ls).every((x) => x.ligne === null));
});
