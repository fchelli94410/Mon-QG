// Lot 19 (étape 5, 21/12/2026, demande du coordinateur) : tests écrits AVANT le code. Données fictives.
// 1. libellé de banque d'un vendeur écrit autrement que son nom (config/classement.json › libellesVendeurs) ;
// 2. prélèvement imprimé sur la pièce (date « prélevé le » et, s'il diffère, montant « net à prélever ») : relié à la ligne
//    du vendeur à ce montant, passée entre −2 et +4 jours de cette date ; seulement si cette ligne n'est candidate d'aucune
//    autre pièce ; les deux valeurs doivent être écrites dans le texte gardé de la pièce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joindre, VERSION_JOINDRE } from '../compta/preuves/joindre.js';
import { noterPieces, CLE_TEXTE, LIBELLES_VENDEURS } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';
import { clePiece } from '../api/_verite.js';

const L = (id, date, montant, libelle) => ({ id, compte: 'banque1', date, montant, libelle, regle: 'r', type: 'piece' });
const P = (cle, date, montant, vendeur, extra = {}) => ({ cle, type: 'facture', vendeur, date, montant, montant_verifie: true, ...extra });
const alias = [{ vendeur: 'fournisseur', libelle: ['societe de fourniture'] }];

test('version des liens : joindre-5', () => assert.equal(VERSION_JOINDRE, 'joindre-5'));

test('config : libellesVendeurs lus (forme { vendeur, libelle[] })', () => {
  assert.ok(Array.isArray(LIBELLES_VENDEURS) && LIBELLES_VENDEURS.length >= 1);
  for (const a of LIBELLES_VENDEURS) assert.ok(typeof a.vendeur === 'string' && Array.isArray(a.libelle) && a.libelle.length);
});

test('libellé autrement écrit : relié avec l’alias de la config, jamais sans', () => {
  const ps = [P('p', '2025-03-04', 4210, 'Fournisseur')], ls = [L('l1', '2025-03-10', -4210, 'PRLV SOCIETE DE FOURNITURE CLIENT 12')];
  assert.deepEqual([joindre(ps, ls, { alias })[0].ligne, joindre(ps, ls, { alias })[0].regle], ['l1', 'unique']);
  assert.equal(joindre(ps, ls)[0].ligne, null);
  // l'alias d'un autre vendeur ne sert pas
  assert.equal(joindre([P('p', '2025-03-04', 4210, 'Autre Vendeur')], ls, { alias })[0].ligne, null);
});

test('prélèvement imprimé : montant « net à prélever » et date « prélevé le » reliés à la ligne du vendeur', () => {
  const p = P('s', '2025-11-17', 3017, 'Opérateur Essai', { preleve_le: '2025-12-02', montant_preleve: 3817 });
  const ls = [L('l1', '2025-12-02', -3817, 'PRLV OPERATEUR ESSAI'), L('l2', '2025-11-03', -3817, 'PRLV OPERATEUR ESSAI')];
  const r = joindre([p], ls)[0];
  assert.deepEqual([r.ligne, r.regle], ['l1', 'prelevement']);
  // ligne à +5 jours : hors tolérance, pas de lien par cette règle (et le montant de la facture n'a pas de ligne)
  assert.equal(joindre([p], [L('l1', '2025-12-07', -3817, 'PRLV OPERATEUR ESSAI')])[0].ligne, null);
  // vendeur absent du libellé : jamais
  assert.equal(joindre([p], [L('l1', '2025-12-02', -3817, 'PRLV AUTRE')])[0].ligne, null);
});

test('prélèvement imprimé : deux pièces pour la même ligne = aucune des deux par cette règle', () => {
  const ps = [P('a', '2025-11-17', 3817, 'Opérateur Essai', { preleve_le: '2025-12-02' }), P('b', '2025-11-18', 3817, 'Opérateur Essai', { preleve_le: '2025-12-03' })];
  const r = joindre(ps, [L('l1', '2025-12-02', -3817, 'PRLV OPERATEUR ESSAI')]);
  assert.ok(r.every((x) => x.ligne === null));
});

test('prélèvement imprimé : abonnement de 13 factures pour 12 lignes, chaque facture à sa ligne, la 13e reste avec sa raison', () => {
  const mois = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
  const ps = mois.map((m) => P(`f${m}`, `2025-${m}-20`, 2446, 'Box Essai', { preleve_le: `2025-${m}-28` }));
  ps.push(P('f13', '2026-01-20', 2446, 'Box Essai', { preleve_le: '2026-01-28' }));
  const ls = mois.map((m) => L(`l${m}`, `2025-${m}-28`, -2446, 'PRLV BOX ESSAI'));
  const r = joindre(ps, ls);
  assert.deepEqual(r.slice(0, 12).map((x) => [x.ligne, x.regle]), mois.map((m) => [`l${m}`, 'prelevement']));
  assert.equal(r[12].ligne, null);
});

test('prélèvement imprimé sur une pièce OCR : règle « prelevement+ocr »', () => {
  const p = P('o', '2025-11-19', 6147, 'Fournisseur', { montant_verifie: false, montant_ocr: true, preleve_le: '2025-12-04' });
  const r = joindre([p], [L('l1', '2025-12-04', -6147, 'PRLV SOCIETE DE FOURNITURE')], { alias })[0];
  assert.deepEqual([r.ligne, r.regle], ['l1', 'prelevement+ocr']);
});

test('noter_pieces : date et montant de prélèvement gardés seulement s’ils sont écrits dans le texte gardé', async () => {
  const SHA = '5'.repeat(64);
  const d = depotMemoire([]);
  d.etat.set('pieces-liste:lmnp:2025', { fichiers: [{ id: 'P5', nom: 'facture.pdf', dossier: 'X/BienB/2025', modifie: '2025-06-01T10:00:00Z', bien: 'bienb' }], docs: {}, biens: [{ id: 'bienb', nom: 'Bien B' }] });
  d.etat.set(clePiece(SHA), { noms: ['facture.pdf'], fichiers: { P5: '2025-06-01T10:00:00Z' }, texte: false, montants: [] });
  d.etat.set(CLE_TEXTE + SHA, { texte: 'OPERATEUR ESSAI facture du 17/11/2025 total 30,17 EUR net à prélever le 02/12/2025 : 38,17 EUR', origine: 'ocr', complet: true });
  const o = { depot: d, porte: async () => ({ ok: true }), maintenant: () => '2025-12-20T10:00:00.000Z' };
  const f = (x) => ({ type: 'facture', vendeur: 'Opérateur Essai', date: '2025-11-17', montant: '30,17', preuve: 'Facture total lu', ...x });
  await noterPieces({ domaine: 'lmnp', an: 2025, id: 'P5', empreinte: SHA, pieces: [f({ preleve_le: '2025-12-02', montant_preleve: '38,17' })] }, o);
  let p = d.etat.get('base-pieces:lmnp:2025:P5').pieces[0];
  assert.deepEqual([p.preleve_le, p.montant_preleve], ['2025-12-02', 3817]);
  await noterPieces({ domaine: 'lmnp', an: 2025, id: 'P5', empreinte: SHA, pieces: [f({ preleve_le: '2025-12-09', montant_preleve: '48,17' })] }, o);
  p = d.etat.get('base-pieces:lmnp:2025:P5').pieces[0];
  assert.deepEqual([p.preleve_le, p.montant_preleve], [null, null]);
});
