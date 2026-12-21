// G4 et G5 (audit expert-comptable du 15/12/2026, D-TVA) : TVA séparée du hors-taxe d'après la facture, chiffre d'affaires et
// clients tenus d'après les factures émises, lettrage des encaissements. Tests écrits AVANT le code (CLAUDE.md, D65).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireMontantsFacture, ventilerTVA, ecrituresVentes, lireFactureEmise, payeurDe } from '../api/_compta_tva_ventes.js';

const COMPTES = { attente: '445800', libelles: { 445660: 'TVA déductible sur autres biens et services', 445800: 'TVA en attente' }, deductible: '445660', immobilisations: '445620', collectee: { 20: '445712', 10: '445711', 5.5: '445713', 2.1: '445714' }, collecteeAutre: '445710' };

test('montants : HT + TVA = TTC au centime, sinon rien', () => {
  assert.deepEqual(lireMontantsFacture('Total HT 34,08 €\nTVA 20 % 6,82 €\nTotal TTC 40,90 €'), { ht: 3408, tva: 682, ttc: 4090 });
  // somme fausse : rien n'est retenu (jamais une TVA devinée)
  assert.equal(lireMontantsFacture('Total HT 34,00 €\nTVA 20 % 6,82 €\nTotal TTC 40,90 €'), null);
  // numéro de TVA intracommunautaire : jamais un montant
  assert.equal(lireMontantsFacture('N° TVA FR12345678901\nTotal TTC 40,90 €'), null);
  // franchise en base écrite : TVA 0, HT = TTC
  assert.deepEqual(lireMontantsFacture('TVA non applicable, art. 293 B du CGI\nTotal 120,00 €'), { ht: 12000, tva: 0, ttc: 12000 });
  // deux lectures possibles qui tombent juste : refusé (ambigu)
  assert.equal(lireMontantsFacture('Total HT 100,00\nTotal HT 50,00\nTVA 10,00\nTVA 60,00\nTotal TTC 110,00\nTotal TTC 110,00'), null);
  // montants en format anglais
  assert.deepEqual(lireMontantsFacture('Subtotal excl. VAT 1,000.00\nVAT 20% 200.00\nTotal incl. VAT 1,200.00'), { ht: 100000, tva: 20000, ttc: 120000 });
});

const op = (o) => ({ journal: 'BQ', piece: 'relevé 2026-03', ...o });

test('ventilation : débit avec facture lue au centime → charge HT + TVA déductible', () => {
  const ops = [op({ date: '2026-03-24', libelle: 'Téléphone (Prlv SFR)', montant: 40.9, debit: '626000', credit: '512001' })];
  const r = ventilerTVA(ops, { pieces: { '512001|2026-03-24|40.90': { ht: 3408, tva: 682, ttc: 4090, nom: '2026-03 - SFR facture.pdf' } }, comptes: COMPTES });
  assert.equal(r.operations.length, 2);
  assert.deepEqual(r.operations.map((x) => [x.debit, x.credit, x.montant]), [['626000', '512001', 34.08], ['445660', '512001', 6.82]]);
  assert.equal(r.operations[1].piece, '2026-03 - SFR facture.pdf');
  assert.equal(r.aProuver.length, 0);
  assert.equal(r.separees, 1);
});

test('ventilation : immobilisation → TVA sur immobilisations (44562)', () => {
  const ops = [op({ date: '2026-04-02', libelle: 'Ordinateur', montant: 1200, debit: '218300', credit: '512001' })];
  const r = ventilerTVA(ops, { pieces: { '512001|2026-04-02|1200.00': { ht: 100000, tva: 20000, ttc: 120000, nom: 'f.pdf' } }, comptes: COMPTES });
  assert.deepEqual(r.operations.map((x) => [x.debit, x.montant]), [['218300', 1000], ['445620', 200]]);
});

test('ventilation : sans facture lue → TTC gardé (TVA non déductible sans facture, CGI 271) et listé « à prouver »', () => {
  const ops = [op({ date: '2026-08-10', libelle: 'Capex', montant: 2409.6, debit: '622600', credit: '512001' })];
  const r = ventilerTVA(ops, { pieces: {}, comptes: COMPTES });
  assert.deepEqual(r.operations, ops);
  assert.equal(r.aProuver.length, 1);
  assert.match(r.aProuver[0].raison, /facture/);
  // TTC de la facture ≠ débit : jamais séparé
  const r2 = ventilerTVA(ops, { pieces: { '512001|2026-08-10|2409.60': { ht: 200000, tva: 40000, ttc: 240000, nom: 'x.pdf' } }, comptes: COMPTES });
  assert.equal(r2.operations.length, 1);
  assert.equal(r2.aProuver.length, 1);
});

test('ventilation : hors champ ou exonéré (règle écrite) et lignes sans charge : inchangées, rien à prouver', () => {
  const ops = [
    op({ date: '2026-01-05', libelle: 'AXA', montant: 46.14, debit: '646200', credit: '512001', sansTVA: 'assurance exonérée (CGI art. 261 C 2°)' }),
    op({ date: '2026-01-08', libelle: 'Avance', montant: 1000, debit: '455011', credit: '512001' }),
    op({ date: '2026-03-11', libelle: 'Intérêts', montant: 107.92, debit: '512001', credit: '768000' })
  ];
  const r = ventilerTVA(ops, { pieces: {}, comptes: COMPTES });
  assert.deepEqual(r.operations, ops);
  assert.equal(r.aProuver.length, 0);
});

test('ventilation : remboursement (avoir) avec avoir lu → TVA reprise au crédit', () => {
  const ops = [op({ date: '2026-09-22', libelle: 'Free remboursement', montant: 6.76, debit: '512001', credit: '626000' })];
  const r = ventilerTVA(ops, { pieces: { '512001|2026-09-22|6.76': { ht: 563, tva: 113, ttc: 676, nom: 'avoir.pdf' } }, comptes: COMPTES });
  assert.deepEqual(r.operations.map((x) => [x.debit, x.credit, x.montant]), [['512001', '626000', 5.63], ['512001', '445660', 1.13]]);
});

test('ventilation : TVA 0 lue (franchise) → aucune TVA, rien à prouver', () => {
  const ops = [op({ date: '2026-05-02', libelle: 'Formation', montant: 120, debit: '618000', credit: '512001' })];
  const r = ventilerTVA(ops, { pieces: { '512001|2026-05-02|120.00': { ht: 12000, tva: 0, ttc: 12000, nom: 'f.pdf' } }, comptes: COMPTES });
  assert.equal(r.operations.length, 1);
  assert.equal(r.aProuver.length, 0);
});

test('facture émise : numéro, date (nom du fichier), montants', () => {
  const f = lireFactureEmise({ nom: '2026-01-25 - Facture 268 - FCI.pdf', texte: 'FACTURE N° 268\nClient : Up My Factory\nTotal HT 1 000,00 €\nTVA 20 % 200,00 €\nTotal TTC 1 200,00 €' });
  assert.deepEqual({ numero: f.numero, date: f.date, ht: f.ht, tva: f.tva, ttc: f.ttc }, { numero: '268', date: '2026-01-25', ht: 100000, tva: 20000, ttc: 120000 });
  assert.match(lireFactureEmise({ nom: 'sans date.pdf', texte: 'Total TTC 10,00' }).erreur, /date|montants/);
});

test('payeur lu dans le libellé du virement reçu', () => {
  assert.equal(payeurDe('Virement Vir Inst de Up My Factory'), 'up my factory');
  assert.equal(payeurDe('Virement Les Freeriders / Rembcc Fci'), 'les freeriders');
});

const F268 = { numero: '268', date: '2026-01-25', ht: 100000, tva: 20000, ttc: 120000, nom: '2026-01-25 - Facture 268 - FCI.pdf', texte: 'facture 268 client up my factory' };
const VCFG = { compteProduit: '706000', compteClient: '411' };

test('ventes : facture → 411 au débit, 706 HT et TVA au crédit (en attente si exigible à l’encaissement, 4457x sinon)', () => {
  const r = ecrituresVentes({ factures: [F268], encaissements: [], an: 2026, comptes: COMPTES, cfg: VCFG });
  assert.deepEqual(r.operations.map((x) => [x.journal, x.debit, x.credit, x.montant]), [['VT', '411', '706000', 1000], ['VT', '411', '445800', 200]]);
  assert.equal(r.operations[1].creditLib, 'TVA en attente');
  assert.equal(r.operations[0].journalLib, 'Ventes');
  const d = ecrituresVentes({ factures: [F268], encaissements: [], an: 2026, comptes: COMPTES, cfg: { ...VCFG, exigibilite: 'debits' } });
  assert.deepEqual(d.operations.map((x) => x.credit), ['706000', '445712']);
  assert.equal(r.chiffreAffaires, 100000);
  assert.equal(r.creances.length, 1);
  assert.equal(r.creances[0].restant, 120000);
});

test('ventes : taux non standard → pas d’écriture, « à prouver »', () => {
  const r = ecrituresVentes({ factures: [{ ...F268, tva: 17000, ht: 103000 }], encaissements: [], an: 2026, comptes: COMPTES, cfg: VCFG });
  assert.equal(r.operations.length, 0);
  assert.equal(r.aProuver.length, 1);
});

test('lettrage : encaissement EXACT lettré, TVA virée de l’attente en collectée ; paiement partiel = à prouver', () => {
  const enc = [{ date: '2026-02-03', libelle: 'Règlement client (Virement Vir Inst de Up My Factory)', montant: 1200, debit: '512001', credit: '411' }];
  const r = ecrituresVentes({ factures: [F268], encaissements: enc, an: 2026, comptes: COMPTES, cfg: VCFG });
  assert.equal(r.lettrage.length, 1);
  assert.equal(r.lettrage[0].facture, '268');
  assert.deepEqual(r.operations.slice(-1).map((x) => [x.journal, x.debit, x.credit, x.montant, x.date]), [['OD', '445800', '445712', 200, '2026-02-03']]);
  assert.equal(r.creances.length, 0);
  assert.equal(r.aProuver.length, 0);
  const p = ecrituresVentes({ factures: [F268], encaissements: [{ ...enc[0], montant: 1000 }], an: 2026, comptes: COMPTES, cfg: VCFG });
  assert.equal(p.lettrage.length, 0);
  assert.equal(p.aProuver.length, 1);
  assert.equal(p.creances[0].restant, 120000);
});

test('lettrage : encaissement sans facture du client → « à prouver », jamais lettré au hasard', () => {
  const enc = [{ date: '2026-02-03', libelle: 'Virement Vir Inst de Autre Client', montant: 500, debit: '512001', credit: '411', payeur: 'autre client' }];
  const r = ecrituresVentes({ factures: [F268], encaissements: enc, an: 2026, comptes: COMPTES, cfg: VCFG });
  assert.equal(r.lettrage.length, 0);
  assert.equal(r.aProuver.length, 1);
  assert.match(r.aProuver[0].raison, /facture/);
  // montant supérieur au reste dû : pas lettré
  const r2 = ecrituresVentes({ factures: [F268], encaissements: [{ ...enc[0], payeur: 'up my factory', montant: 1500 }], an: 2026, comptes: COMPTES, cfg: VCFG });
  assert.equal(r2.lettrage.length, 0);
  assert.equal(r2.aProuver.length, 1);
});

test('lettrage : facture d’une année d’avant lettrée seulement pour son TTC exact, sous le solde client du 1er janvier', () => {
  const f267 = { numero: '267', date: '2025-05-10', ht: 324500, tva: 64900, ttc: 389400, nom: '2025-05-10 - Fact 267 - FCI.pdf', texte: 'facture 267 up my factory' };
  const enc = [{ date: '2026-02-03', libelle: 'Virement Vir Inst de Up My Factory', montant: 3894, debit: '512001', credit: '411' }];
  const r = ecrituresVentes({ factures: [], anterieures: [f267], encaissements: enc, an: 2026, comptes: COMPTES, cfg: VCFG, ouverture: 562200 });
  assert.equal(r.lettrage.length, 1);
  assert.equal(r.chiffreAffaires, 0); // CA déjà compté l'année de la facture
  assert.ok(r.aProuver.some((x) => x.quoi === 'TVA')); // TVA en attente du cabinet : à vérifier
  assert.equal(r.creances.length, 0); // reste dû d'avant jamais affiché (non lu)
  // reste dû non lu : un acompte ne se lettre pas ; sans solde client d'ouverture, rien non plus
  assert.equal(ecrituresVentes({ factures: [], anterieures: [f267], encaissements: [{ ...enc[0], montant: 1250 }], an: 2026, comptes: COMPTES, cfg: VCFG, ouverture: 562200 }).lettrage.length, 0);
  assert.equal(ecrituresVentes({ factures: [], anterieures: [f267], encaissements: enc, an: 2026, comptes: COMPTES, cfg: VCFG, ouverture: 0 }).lettrage.length, 0);
});

test('immobilisations 20-23 seulement : titres et prêts (26-27) jamais ventilés', () => {
  const ops = [{ date: '2026-04-02', libelle: 'Titres', montant: 1000, debit: '271000', credit: '512001', journal: 'BQ' }];
  const r = ventilerTVA(ops, { pieces: {}, comptes: COMPTES });
  assert.equal(r.aProuver.length, 0);
});

test('facture émise : date du nom ≠ date de la facture lue = illisible', () => {
  const f = lireFactureEmise({ nom: '2026-01-25 - Facture 268', texte: 'Date de facture : 20/01/2026\nTotal HT 10,00\nTVA 2,00\nTotal TTC 12,00' });
  assert.match(f.erreur, /≠/);
});

test('aucune valeur propre à une personne dans le module (T13)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../api/_compta_tva_ventes.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /franck|fci|chelsy|up my factory|2026/i);
});

// lot FCI-31d-3 (plan-31d.md v2.1) : plus de lettrage par ancienneté ; une seule facture possible, sinon « à prouver »
test('lettrage : 3 factures du même client au même reste dû → aucun lettrage, « à prouver » (jamais la plus ancienne)', () => {
  const f = (numero, date) => ({ numero, date, ht: 10000, tva: 2000, ttc: 12000, nom: `${date} - Facture ${numero}.pdf`, texte: `facture ${numero} client exemple sarl` }); // inventé
  const enc = [{ date: '2026-06-30', libelle: 'Virement de Exemple Sarl', montant: 120, debit: '512001', credit: '411', payeur: 'exemple sarl' }]; // inventé
  const r = ecrituresVentes({ factures: [f('901', '2026-01-10'), f('902', '2026-02-10'), f('903', '2026-03-10')], encaissements: enc, an: 2026, comptes: COMPTES, cfg: VCFG });
  assert.equal(r.lettrage.length, 0);
  assert.equal(r.aProuver.length, 1);
  assert.match(r.aProuver[0].raison, /plusieurs factures/);
  assert.equal(r.creances.length, 3);
  // une seule facture possible (les autres postérieures à l'encaissement) : lettrée
  const u = ecrituresVentes({ factures: [f('901', '2026-01-10'), f('902', '2026-08-10')], encaissements: enc, an: 2026, comptes: COMPTES, cfg: VCFG });
  assert.deepEqual(u.lettrage.map((x) => x.facture), ['901']);
});
