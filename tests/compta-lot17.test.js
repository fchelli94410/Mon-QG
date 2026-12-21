// Lot 17 (étape 5 du plan, 20/12/2026) : liens pièce ↔ banque, deux règles de plus dans compta/preuves/joindre.js.
// Tests écrits AVANT le code (méthode fabrication-appli). Données fictives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joindre, VERSION_JOINDRE } from '../compta/preuves/joindre.js';

const L = (id, date, montant, libelle) => ({ id, compte: 'banque1', date, montant, libelle, regle: 'r', type: 'piece' });
const P = (cle, date, montant, vendeur, extra = {}) => ({ cle, type: 'facture', vendeur, date, montant, montant_verifie: true, ...extra });

test('version des liens changée (joindre-6)', () => assert.equal(VERSION_JOINDRE, 'joindre-6'));

test('ref_paiement d’UNE seule pièce, vendeur non configuré : règles ordinaires (unique), plus de refus « config »', () => {
  const r = joindre([P('tf', '2025-08-31', 168600, 'Direction Générale des Finances Publiques', { type: 'avis-impot', ref_paiement: 'AVIS-1' })],
    [L('l1', '2025-10-27', -168600, 'PRLV SEPA DIRECTION GENERALE DES FINANCES PUBLIQUE'), L('l2', '2025-10-27', -72800, 'PRLV SEPA DIRECTION GENERALE')])[0];
  assert.deepEqual([r.ligne, r.regle], ['l1', 'unique']);
});

test('ref_paiement de plusieurs pièces, vendeur non configuré : toujours refusé (somme jamais devinée)', () => {
  const ps = [P('b1', '2025-04-02', 1999, 'Boutique Test', { ref_paiement: 'REF-B' }), P('b2', '2025-04-03', 3001, 'Boutique Test', { ref_paiement: 'REF-B' })];
  const r = joindre(ps, [L('l1', '2025-04-05', -5000, 'CB BOUTIQUE TEST')]);
  assert.ok(r.every((x) => x.ligne === null && /config/.test(x.raison)));
});

test('mensuel : abonnement dont le nombre de pièces ≠ lignes : chaque pièce à SA ligne si elle est seule dans sa fenêtre −10/+35 jours et à personne d’autre', () => {
  // 3 factures (mai manque) pour 4 prélèvements sur la période : avant, tout « ambigu » ; maintenant 3 liens, la ligne de mai reste libre
  const ps = [P('f', '2025-02-19', 4099, 'Orange SA'), P('m', '2025-03-19', 4099, 'Orange SA'), P('a', '2025-04-18', 4099, 'Orange SA')];
  const ls = [L('l1', '2025-05-29', -4099, 'PRLV ORANGE'), L('l2', '2025-02-28', -4099, 'PRLV ORANGE'), L('l3', '2025-03-31', -4099, 'PRLV ORANGE'), L('l4', '2025-04-29', -4099, 'PRLV ORANGE')];
  const r = Object.fromEntries(joindre(ps, ls).map((x) => [x.piece, x]));
  assert.deepEqual([r.f.ligne, r.m.ligne, r.a.ligne], ['l2', 'l3', 'l4']);
  assert.ok(Object.values(r).every((x) => x.regle === 'mensuel'));
});

test('mensuel : deux lignes dans la fenêtre d’une pièce, ou une ligne dans deux fenêtres = pas de lien, raison dite', () => {
  const ps = [P('f', '2025-02-19', 4099, 'Orange SA'), P('m', '2025-02-25', 4099, 'Orange SA')];
  const ls = [L('l1', '2025-02-28', -4099, 'PRLV ORANGE'), L('l2', '2025-03-03', -4099, 'PRLV ORANGE'), L('l3', '2025-03-31', -4099, 'PRLV ORANGE')];
  const r = joindre(ps, ls);
  assert.ok(r.every((x) => x.ligne === null && /ambigu/.test(x.raison)));
});

test('mensuel : jamais par le montant seul (vendeur absent du libellé) ; montant non vérifié toujours sans lien', () => {
  const ps = [P('f', '2025-02-19', 4099, 'Orange SA'), P('m', '2025-03-19', 4099, 'Orange SA')];
  const ls = [L('l1', '2025-02-28', -4099, 'PRLV AUTRE'), L('l2', '2025-03-31', -4099, 'PRLV AUTRE'), L('l3', '2025-04-29', -4099, 'PRLV AUTRE')];
  assert.ok(joindre(ps, ls).every((x) => x.ligne === null));
  const r = joindre([P('s', '2025-03-04', 4210, 'Fournisseur Test', { montant_verifie: false })], [L('l1', '2025-03-10', -4210, 'PRLV FOURNISSEUR TEST')])[0];
  assert.equal(r.raison, 'montant non vérifié sur le texte');
});

test('durée : 300 pièces × 1 500 lignes en moins de 1 s', () => {
  const ps = Array.from({ length: 300 }, (_, i) => P(`p${i}`, `2025-${String(1 + (i % 12)).padStart(2, '0')}-05`, 1000 + i, `Vendeur${i % 30}`));
  const ls = Array.from({ length: 1500 }, (_, i) => L(`l${i}`, `2025-${String(1 + (i % 12)).padStart(2, '0')}-10`, -(1000 + (i % 400)), `PRLV VENDEUR${i % 30}`));
  const t = Date.now(); joindre(ps, ls); assert.ok(Date.now() - t < 1000);
});

test('relecture : c bis compte la référence sur TOUTES les pièces (une pièce OCR de la même référence = paiement groupé, pas de lien)', () => {
  const r = joindre([P('a', '2025-04-02', 2000, 'Boutique Test', { ref_paiement: 'R' }), P('b', '2025-04-02', 3000, 'Boutique Test', { ref_paiement: 'R', montant_verifie: false })],
    [L('l1', '2025-04-05', -2000, 'CB BOUTIQUE TEST'), L('l2', '2025-04-05', -5000, 'CB BOUTIQUE TEST')]);
  assert.ok(r.every((x) => x.ligne === null));
  assert.match(r[0].raison, /référence de paiement/);
});

test('relecture : mensuel seulement s’il y a plus de lignes que de pièces ; un paiement manquant = ambigu', () => {
  const ps = [P('j', '2025-01-19', 4099, 'Orange SA'), P('f', '2025-02-19', 4099, 'Orange SA'), P('m', '2025-03-19', 4099, 'Orange SA')];
  const r = joindre(ps, [L('l1', '2025-02-28', -4099, 'PRLV ORANGE'), L('l2', '2025-03-31', -4099, 'PRLV ORANGE')]);
  assert.ok(r.every((x) => x.ligne === null && /ambigu/.test(x.raison)));
});

test('relecture : une seule pièce, deux lignes du vendeur sur la période : reliée à la seule ligne de sa fenêtre −10/+35', () => {
  const r = joindre([P('p', '2025-03-01', 4099, 'Orange SA')], [L('l1', '2025-03-03', -4099, 'PRLV ORANGE'), L('l2', '2025-04-20', -4099, 'PRLV ORANGE')])[0];
  assert.deepEqual([r.ligne, r.regle], ['l1', 'mensuel']);
  const r2 = joindre([P('p', '2025-03-01', 4099, 'Orange SA')], [L('l1', '2025-03-03', -4099, 'PRLV ORANGE'), L('l2', '2025-03-30', -4099, 'PRLV ORANGE')])[0];
  assert.equal(r2.ligne, null);
});

test('relecture : mensuel sur des avoirs (montant négatif ↔ crédit)', () => {
  const av = (c, d) => P(c, d, -1500, 'Orange SA', { type: 'avoir' });
  const r = joindre([av('a1', '2025-02-10'), av('a2', '2025-03-10')], [L('l1', '2025-02-15', 1500, 'REMB ORANGE'), L('l2', '2025-03-20', 1500, 'REMB ORANGE'), L('l3', '2025-04-25', 1500, 'REMB ORANGE')]);
  assert.deepEqual(r.map((x) => x.ligne), ['l1', 'l2']);
});

test('relecture 2 : mensuel compte aussi la fenêtre d’une pièce OCR du même vendeur au même montant', () => {
  const r = joindre([P('v', '2025-02-19', 4099, 'Orange SA'), P('o', '2025-03-01', 4099, 'Orange SA', { montant_verifie: false })],
    [L('l1', '2025-03-05', -4099, 'PRLV ORANGE'), L('l2', '2025-04-05', -4099, 'PRLV ORANGE')]);
  assert.equal(r[0].ligne, null);
  assert.match(r[0].raison, /ambigu/);
});
