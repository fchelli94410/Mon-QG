// Étape 5 du plan de reconstruction : chaque ligne « pièce attendue » est reliée à la pièce rangée dont le TEXTE contient son
// montant exact, dans la fenêtre de date du nom de la pièce. Une seule pièce candidate = reliée (bien = dossier) ; plusieurs
// dossiers différents = ambiguë (rien deviné) ; aucune = sans pièce. Données fictives (dépôt public, règle 11).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montantsDuTexte, fenetreDuNom, relierPieces } from '../compta/preuves/relier.js';

test('montants lus dans un texte de pièce, formats français et anglais', () => {
  const m = montantsDuTexte('Total TTC : 1 234,56 €\nRemise 12.30\nRéf 2025-03 n° 77 ; 45,95€ ; −8,00');
  for (const v of [123456, 1230, 4595, 800]) assert.ok(m.has(v), String(v));
  assert.ok(!m.has(77) && !m.has(7700));
});

test('fenêtre de date tirée du nom (mois ou année seule)', () => {
  assert.deepEqual(fenetreDuNom('2025-03 - EDF - Facture - Arles.pdf'), { debut: '2025-01-15', fin: '2025-06-01' });
  assert.deepEqual(fenetreDuNom('2025 - AXA - Assurance - Arles.pdf'), { debut: '2025-01-01', fin: '2026-01-31' });
  assert.equal(fenetreDuNom('facture.pdf'), null);
});

const p = (dossier, nom, texte) => ({ dossier, nom, id: `${dossier}/${nom}`, texte });
const l = (id, date, montant, libelle = 'PRLV SEPA FOURNISSEUR X') => ({ id, date, montant, libelle });

test('une pièce candidate = reliée, son dossier donne le bien', () => {
  const r = relierPieces([l('a', '2025-03-10', -4595)], [p('Arles', '2025-03 - X - Facture - Arles.pdf', 'Fournisseur SA, Total 45,95 €'), p('Courbevoie', '2025-03 - Y.pdf', 'Total 12,00')]);
  assert.equal(r.reliees.length, 1);
  assert.equal(r.reliees[0].dossier, 'Arles');
  assert.equal(r.sansPiece.length + r.ambigues.length, 0);
});

test('hors fenêtre de date ou montant absent = sans pièce (jamais deviné)', () => {
  const r = relierPieces([l('a', '2025-11-10', -4595), l('b', '2025-03-10', -4596)], [p('Arles', '2025-03 - X.pdf', 'Total 45,95 €')]);
  assert.equal(r.reliees.length, 0);
  assert.equal(r.sansPiece.length, 2);
});

test('deux dossiers différents contiennent le montant = ambiguë', () => {
  const r = relierPieces([l('a', '2025-03-10', -4595)], [p('Arles', '2025-03 - X.pdf', 'Fournisseur 45,95'), p('Courbevoie', '2025-03 - Y.pdf', 'Fournisseur 45,95')]);
  assert.equal(r.ambigues.length, 1);
  assert.equal(r.reliees.length, 0);
});

test('plusieurs pièces du MÊME dossier : bien sûr, pièce non choisie (rien deviné)', () => {
  const r = relierPieces([l('a', '2025-04-02', -1000)], [p('Arles', '2025-02 - X.pdf', 'Fournisseur 10,00'), p('Arles', '2025-04 - X.pdf', 'Fournisseur 10,00')]);
  assert.equal(r.reliees.length, 1);
  assert.equal(r.reliees[0].dossier, 'Arles');
  assert.equal(r.reliees[0].piece, null);
  assert.equal(r.reliees[0].plusieurs, true);
});

test('mois impossible dans le nom = sans date, jamais de plantage', () => {
  assert.equal(fenetreDuNom('2025-13 - x.pdf'), null);
  assert.equal(fenetreDuNom('2025-00 - x.pdf'), null);
});

test('dates et taux ne sont pas des montants ; quantité collée au prix gardée des deux façons', () => {
  const m = montantsDuTexte('le 10.03.2025, TVA 20.00 %, 3 459,50');
  assert.ok(!m.has(1003) && !m.has(2000));
  assert.ok(m.has(45950) && m.has(345950));
});

test('pièce sans texte lisible (scan) comptée à part', () => {
  const r = relierPieces([l('a', '2025-03-10', -4595)], [p('Arles', '2025-03 - scan.pdf', '   ')]);
  assert.equal(r.sansTexte, 1);
  assert.equal(r.sansPiece.length, 1);
});

test('pièces des biens : seuls les dossiers configurés sont permis (même profondeur que la liste)', async () => {
  const { cheminPieceBienPermis } = await import('../api/_compta_intermediaires.js');
  const R = 'racine/compta';
  const pb = { dossiers: ['Arles'], autres: [{ chemin: 'immo/115-Arles', sous: ['3 - Factures', '5 - Copropriété'] }] };
  assert.ok(cheminPieceBienPermis('racine/compta/LMNP25/Arles', pb, R));
  assert.ok(cheminPieceBienPermis('racine/compta/LMNP25/Arles/sous', pb, R));
  assert.ok(!cheminPieceBienPermis('racine/compta/LMNP25/Arles/sous/plus', pb, R));
  assert.ok(!cheminPieceBienPermis('racine/compta/LMNP25/Lyon', pb, R));
  assert.ok(cheminPieceBienPermis('immo/115-Arles/3 - Factures', pb, R));
  assert.ok(cheminPieceBienPermis('immo/115-Arles/3 - Factures/a/b', pb, R));
  assert.ok(!cheminPieceBienPermis('immo/115-Arles/3 - Factures/a/b/c', pb, R));
  assert.ok(!cheminPieceBienPermis('immo/115-Arles/2 - Locataires', pb, R));
  assert.ok(!cheminPieceBienPermis('immo/115-Arles/5 - Copropriété X', pb, R));
});

test('un 2e indice est exigé : sans mot du libellé dans la pièce, seulement « candidat » (jamais relié)', () => {
  const r = relierPieces([l('a', '2025-03-10', -50000, 'VIR SEPA A M. DUPONT LOYER'), l('b', '2025-03-10', -50000, 'VIR SEPA PLOMBIER MARTIN')],
    [p('Arles', '2025-03 - Devis.pdf', 'Plomberie Martin, acompte 500,00 €')]);
  assert.equal(r.reliees.length, 1);
  assert.equal(r.reliees[0].ligne, 'b');
  assert.equal(r.candidats.length, 1);
  assert.equal(r.candidats[0].ligne, 'a');
});

test('mots communs de banque ignorés comme indice', async () => {
  const { motsDuLibelle } = await import('../compta/preuves/relier.js');
  assert.deepEqual(motsDuLibelle('PRLV SEPA EDF CLIENTS PARTICULIERS | ECHEANCE 03/25'), []);
  assert.deepEqual(motsDuLibelle('16.12 Prlv Paypal Europe S.a.r.l. et Cie S.'), ['paypal']);
});

test('mot entier seulement, libellé vide = candidat, mot présent dans plus d\'un tiers des pièces ignoré', () => {
  const pieces = [p('Arles', '2025-03 - A.pdf', 'Martine Durand 500,00'), p('Arles', '2025-03 - B.pdf', 'Durand 12,00'), p('Arles', '2025-03 - C.pdf', 'Durand 13,00')];
  const r = relierPieces([l('a', '2025-03-10', -50000, 'VIR MARTIN'), l('b', '2025-03-10', -50000, ''), l('c', '2025-03-10', -50000, 'VIR DURAND')], pieces);
  assert.equal(r.reliees.length, 0);
  assert.deepEqual(r.candidats.map((x) => x.ligne), ['a', 'b', 'c']);
});

// relier-3 : factures d'un même paiement réunies dans une pièce rangée l'année suivante (valeurs inventées, dépôt public)
const MOTIFS = JSON.parse((await import('node:fs')).readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8')).piecesBiens.paiements;
const facture = (/** @type {string} */ date, /** @type {string} */ ref, /** @type {string} */ total) => `Date de la commande 2 mars 2025\nObjet ${total} €\nDate de la facture/Date de la livraison ${date}\nRéférence de paiement  ${ref}\nTotal à payer ${total} €\n`;

test('dates lues dans le texte : mois en lettres ou chiffres, date impossible ignorée', async () => {
  const { datesDuTexte } = await import('../compta/preuves/relier.js');
  assert.deepEqual(datesDuTexte('le 1er Février 2025, puis 31/04/2025 et 05/06/2025 ; 3  août  2025, 02.01.2026, 02.01/2026').map((x) => x.iso), ['2025-02-01', '2025-06-05', '2025-08-03', '2026-01-02']);
});

test('factures d\'une même référence de paiement : chaque facture et leur somme, datées par le texte', async () => {
  const { paiementsDuTexte } = await import('../compta/preuves/relier.js');
  const t = facture('3 mars 2025', 'REF0A1', '10,00') + facture('3 mars 2025', 'REF0A1', '2,50') + facture('9 mai 2025', 'REF0B2', '7,00');
  const r = paiementsDuTexte(t, MOTIFS);
  assert.deepEqual(r.map((x) => x.montant), [1000, 250, 700, 1250]);
  assert.deepEqual(r[3], { montant: 1250, debut: '2025-02-16', fin: '2025-04-02', par: 'somme', hors: null });
  assert.deepEqual(paiementsDuTexte(t, undefined), []);
  assert.deepEqual(paiementsDuTexte('Total à payer 3,00 €', MOTIFS), [], 'sans date avant le total : rien');
});

test('pièce rangée l\'année suivante : reliée par la somme du paiement et la date du texte, jamais hors de ces dates', () => {
  const t = 'www.vendeur.fr\n' + facture('3 mars 2025', 'REF0A1', '10,00') + facture('4 mars 2025', 'REF0A1', '2,50');
  const pieces = [p('Arles', '2026-01-31 - Facture - Vendeur.pdf', t)];
  const r = relierPieces([l('a', '2025-03-05', -1250, 'VENDEUR PAYMENTS'), l('b', '2025-07-05', -1250, 'VENDEUR PAYMENTS'), l('c', '2025-03-05', -1000, 'VENDEUR')], pieces, MOTIFS);
  assert.deepEqual(r.reliees.map((x) => [x.ligne, x.par]), [['a', 'somme'], ['c', 'facture']]);
  assert.deepEqual(r.sansPiece.map((x) => x.ligne), ['b']);
  assert.equal(relierPieces([l('a', '2025-03-05', -1250, 'VENDEUR')], pieces).reliees.length, 0, 'sans motifs : comme relier-2');
});

test('relecture relier-3 : accents décomposés, référence absente, total écrit deux fois', async () => {
  const { paiementsDuTexte } = await import('../compta/preuves/relier.js');
  // accents décomposés (NFD) avant le total : la date lue APRÈS le total n'est jamais prise
  const nfd = ('é'.normalize('NFD')).repeat(30);
  assert.deepEqual(paiementsDuTexte(`${nfd} 3 mars 2025\nTotal a\u0300 payer 4,00 €\n9 mai 2025`, MOTIFS).map((x) => x.debut), ['2025-02-16']);
  // référence vide en fin de ligne : le mot suivant n'est jamais pris pour référence (pas de faux paiement)
  const sansRef = 'Date 3 mars 2025\nRéférence de paiement\nTotal à payer 5,00 €\nDate 4 mars 2025\nRéférence de paiement\nTotal à payer 6,00 €';
  assert.deepEqual(paiementsDuTexte(sansRef, MOTIFS).map((x) => x.montant), [500, 600]);
  // même total écrit en haut et en bas d'une facture : compté une fois
  const deux = 'le 3 mars 2025\nRéférence de paiement REF0A1\nTotal à payer 5,00 €\nTotal à payer 5,00 €\nle 3 mars 2025\nRéférence de paiement REF0A1\nTotal à payer 2,00 €';
  assert.deepEqual(paiementsDuTexte(deux, MOTIFS).map((x) => [x.montant, x.par]), [[500, 'facture'], [200, 'facture'], [700, 'somme']]);
});

test('pièces nommées avec le jour (« AAAA-MM-JJ - … ») listées et datées par leur mois', () => {
  const pb = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8')).piecesBiens;
  const re = new RegExp(pb.motif);
  for (const n of ['2026-01-31 - Facture - Vendeur - Arles.pdf', '2025-03 - Eau.pdf', '2025 - Taxe.pdf']) assert.ok(re.test(n), n);
  for (const n of ['2025-3 - Eau.pdf', 'Facture 2025.pdf', '2025-01-31 - Eau.txt']) assert.ok(!re.test(n), n);
  assert.deepEqual(fenetreDuNom('2026-01-31 - Facture.pdf'), fenetreDuNom('2026-01 - Facture.pdf'));
});

test('relier-4 : part « hors bien » lue sur l\'en-tête de chaque facture du paiement (valeurs inventées)', async () => {
  const { paiementsDuTexte } = await import('../compta/preuves/relier.js');
  const page = (/** @type {string} */ entete, /** @type {string} */ total) => `${entete}\nVILLE\nVeuillez contacter le Service Client ici     Référence de paiement REF0A1\nDate de la facture 3 mars 2025\nTotal à payer ${total} €\n`;
  const motifs = { ...MOTIFS, entetesHorsBien: ['SOCIETE TEST'] };
  const t = [page('PARTICULIER TEST', '10,00'), page('SOCIETE TEST', '2,50')].join('\f');
  assert.deepEqual(paiementsDuTexte(t, motifs).map((x) => [x.montant, x.par, x.hors]), [[1000, 'facture', 0], [250, 'facture', 250], [1250, 'somme', 250]]);
  // page sans en-tête après une page « société » : part inconnue, jamais héritée
  const sansEntete = page('SOCIETE TEST', '2,50') + '\f' + '3 mars 2025\nRéférence de paiement REF0B2\nTotal à payer 7,00 €';
  assert.deepEqual(paiementsDuTexte(sansEntete, motifs).map((x) => x.hors), [250, null]);
  // sans en-tête lisible : part inconnue (null), jamais 0 par défaut
  assert.deepEqual(paiementsDuTexte('3 mars 2025\nRéférence de paiement REF0A1\nTotal à payer 4,00 €', motifs).map((x) => x.hors), [null]);
  const r = relierPieces([l('a', '2025-03-05', -1250, 'VENDEUR')], [p('Arles', '2026-01-31 - Facture - Vendeur.pdf', 'vendeur\n' + t)], motifs);
  assert.deepEqual(r.reliees.map((x) => [x.par, x.hors]), [['somme', 250]]);
  // deux factures au même montant aux en-têtes différents : part inconnue
  const deux = [page('PARTICULIER TEST', '3,00'), page('SOCIETE TEST', '3,00')].join('\f').replace(/REF0A1/g, (m, i) => (i > 100 ? 'REF0C3' : m));
  const r2 = relierPieces([l('b', '2025-03-05', -300, 'VENDEUR')], [p('Arles', '2026-01-31 - Facture - Vendeur.pdf', 'vendeur\n' + deux)], motifs);
  assert.deepEqual(r2.reliees.map((x) => x.hors), [null]);
});

test('pièce d\'un bien : tout format servi dans les dossiers permis (lu par le robot), refusée ailleurs', async () => {
  const { telechargerPieceBien } = await import('../api/_compta_intermediaires.js');
  const cfg = JSON.parse((await import('node:fs')).readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8'));
  const avant = globalThis.fetch;
  const servir = (parent, size = 4) => { globalThis.fetch = async (url) => (String(url).endsWith('/content') ? { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('xlsx').buffer } : { ok: true, status: 200, json: async () => ({ name: 'Tableau.xlsx', size, parentReference: { path: `/drive/root:/${parent}` } }) }); };
  try {
    servir(`${cfg.racine}/LMNP25/${cfg.piecesBiens.dossiers[0]}`);
    const p = await telechargerPieceBien('j', 'id');
    assert.equal(p.octets.toString(), 'xlsx'); assert.match(p.empreinte, /^[0-9a-f]{64}$/);
    servir(`${cfg.racine}/LMNP25/${cfg.piecesBiens.dossiers[0]}`, 31 * 1024 * 1024);
    await assert.rejects(() => telechargerPieceBien('j', 'id'), /trop lourde/, 'taille lue avant le contenu');
    servir(`${cfg.racine}/Autre`);
    await assert.rejects(() => telechargerPieceBien('j', 'id'), /hors des pièces des biens/);
  } finally { globalThis.fetch = avant; }
});

test('pièce servie en parts de 3 Mo : parts réunies = pièce entière, empreinte de la pièce entière, part inexistante refusée', async () => {
  const { decouper, PART_OCTETS } = await import('../api/_compta_mails.js');
  const crypto = await import('node:crypto');
  const o = Buffer.alloc(PART_OCTETS * 2 + 5, 7); o[o.length - 1] = 9;
  const p0 = decouper(o, 0);
  assert.equal(p0.parties, 3);
  const tout = Buffer.concat([0, 1, 2].map((i) => Buffer.from(decouper(o, i).contenu, 'base64')));
  assert.ok(tout.equals(o));
  assert.equal(p0.empreinte, crypto.createHash('sha256').update(o).digest('hex'));
  for (const i of [3, -1, 0.5, NaN]) assert.throws(() => decouper(o, i), /part inexistante/);
});
