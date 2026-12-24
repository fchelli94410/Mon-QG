// Lot FCI-71f (étape 71, 24/12/2026) : code de lettrage (n° de facture) posé sur les encaissements reliés à une facture de vente
// écrite en VE, seulement si le groupe est soldé et sûr. Un test par cas et par panne de docs/lancements/LOT-FCI-71f.json.
// Données inventées (clients, comptes, montants, dates).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite, lettrerVentes } from '../compta/faits/journal-entite.js';

const AN = 2030, COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const V = { journal: 'VE', journal_tva: 'OD', regles: ['ve'], client: '411000', tva_attente: '445863', tva_collectee: '445712', produits: { CALPHA: '706001', CBETA: '706002' } };
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { bt: '512300' }, journaux: { bt: { code: 'BQ3' } }, contreparties: { ve: '411000' },
  aux_libelle: { regles: ['ve'], obligatoire: true, alias: { 'ALPHA SOFT': 'CALPHA', 'BETA LAB': 'CBETA' } }, ventes: V };
const GL = { totaux: { 706001: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS ALPHA SOFT' }, 706002: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS BETA LAB' } }, a_prouver: [] };
const fac = (numero, o = {}) => ({ cle: `doc:${numero}`, numero, date: `${AN}-03-31`, client: 'ALPHA SOFT SAS', ttc: 1200, ht: 1000, tva: 200, aProuver: null, ...o }); // inventé
const enc = (id, montant, preuve, o = {}) => ({ id, date: `${AN}-04-15`, montant, libelle: 'VIR ALPHA SOFT', statut: 'reliee', preuve, ...o }); // inventé
const ligne = (x) => [x.id, 'bt', x.date, x.montant, x.libelle, 've', 'piece', 14, x.statut, x.raison || null, null, x.preuve];
const jr = ({ factures = [fac('101')], encs = [enc('l1', 1200, 'doc:101')], cfg = {} } = {}) => {
  const lignes = encs.map(ligne);
  return journalEntite({ an: AN, cfg: { ...CFG, ...cfg }, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null,
    suivants: [], fiches: [], dat: null, gl: GL, ventes: { lu: true, factures, manques: [] } });
};
const client = (r, id) => r.journal.ecritures.find((x) => x.source === id).lignes.find((y) => y.compte === '411000');
const ve = (r, n) => r.journal.ecritures.find((x) => x.source === `vente-${n}`);

test('cas 1 : facture soldée par une ligne reliée du même client : lettrée avec le n° de facture', () => {
  const r = jr();
  assert.ok(ve(r, '101'));
  assert.equal(client(r, 'l1').lettrage, '101');
});

test('cas 2 : facture soldée par deux lignes reliées : les deux lettrées avec le même n°', () => {
  const r = jr({ encs: [enc('l1', 700, 'doc:101'), enc('l2', 500, 'doc:101', { date: `${AN}-05-02` })] }); // inventé
  assert.equal(client(r, 'l1').lettrage, '101');
  assert.equal(client(r, 'l2').lettrage, '101');
});

test('cas 3 : facture sans encaissement relié : aucun code posé ailleurs', () => {
  const r = jr({ encs: [enc('l1', 1200, null, { statut: 'a-prouver', raison: 'sans facture (inventé)' })] });
  assert.ok(!client(r, 'l1').lettrage);
});

test('cas 4 : total relié inférieur ou supérieur au TTC : aucun code', () => {
  for (const m of [1000, 1300]) assert.ok(!client(jr({ encs: [enc('l1', m, 'doc:101')] }), 'l1').lettrage, String(m)); // inventé
});

test('cas 5 : ligne reliée sur un autre client, ou rendue « à prouver » par la config : aucun code, groupe entier', () => {
  const autre = jr({ encs: [enc('l1', 700, 'doc:101'), enc('l2', 500, 'doc:101', { libelle: 'VIR BETA LAB' })] }); // inventé
  assert.ok(!client(autre, 'l1').lettrage); assert.ok(!client(autre, 'l2').lettrage);
  const marquee = jr({ cfg: { lignes_a_prouver: { 411000: 'client à prouver (inventé)' } } });
  assert.ok(!client(marquee, 'l1').lettrage);
});

test('cas 6 : document relié sans écriture VE (à prouver, n° en double, hors exercice) : aucun code', () => {
  for (const f of [fac('101', { aProuver: 'avoir (inventé)' }), fac('101', { date: `${AN - 1}-12-30` })]) assert.ok(!client(jr({ factures: [f] }), 'l1').lettrage);
  const doubles = jr({ factures: [fac('101'), fac('101', { cle: 'doc:101b' })] });
  assert.ok(!client(doubles, 'l1').lettrage);
});

test('cas 7 : une ligne du groupe a déjà un code différent : groupe tout ou rien, codes existants gardés ; collision de code : rien', () => {
  const vente = { source: 'vente-101', origine: 'od', lignes: [{ compte: '411000', aux: 'CALPHA', debit: 1200, credit: 0, lettrage: '101', statut: 'prouve' }] }; // inventé
  const bq = (id, credit, lettrage = null) => ({ source: id, origine: 'banque', lignes: [{ compte: '512300', debit: credit, credit: 0 }, { compte: '411000', aux: 'CALPHA', debit: 0, credit, statut: 'reliee', lettrage }] });
  const F = [{ cle: 'doc:101', numero: '101', ttc: 1200, aux: 'CALPHA' }], E = [{ id: 'l1', statut: 'reliee', preuve: 'doc:101' }, { id: 'l2', statut: 'reliee', preuve: 'doc:101' }];
  const j1 = { ecritures: [vente, bq('l1', 700, 'X9'), bq('l2', 500)] };
  lettrerVentes(j1, '411000', F, E);
  assert.equal(j1.ecritures[1].lignes[1].lettrage, 'X9'); assert.equal(j1.ecritures[2].lignes[1].lettrage, null);
  const j2 = { ecritures: [vente, bq('l1', 700), bq('l2', 500), { source: 'od-x', origine: 'od', lignes: [{ compte: '411000', aux: 'CALPHA', debit: 0, credit: 3, lettrage: '101' }] }] };
  lettrerVentes(j2, '411000', F, E);
  assert.equal(j2.ecritures[1].lignes[1].lettrage, null);
  const j3 = { ecritures: [vente, bq('l1', 700), bq('l2', 500)] };
  lettrerVentes(j3, '411000', F, E);
  assert.equal(j3.ecritures[1].lignes[1].lettrage, '101'); assert.equal(j3.ecritures[2].lignes[1].lettrage, '101');
});

test('cas 8 : société sans option ventes : aucun code', () => {
  const r = jr({ cfg: { ventes: undefined }, factures: [] });
  assert.ok(!client(r, 'l1').lettrage);
});

test('cas 9 : virement annulé relié à la facture : aucun code', () => {
  const r = jr({ encs: [enc('l1', 1200, 'doc:101', { statut: 'annulee' })] });
  assert.ok(!client(r, 'l1').lettrage);
});

test('cas 10 : un virement pour deux factures (une seule preuve) : aucune facture soldée, aucun code', () => {
  const r = jr({ factures: [fac('101'), fac('102')], encs: [enc('l1', 2400, 'doc:101')] }); // inventé
  assert.ok(!client(r, 'l1').lettrage);
});

test('cas 11 : avoir imputé (total relié < TTC) : aucun code', () => {
  assert.ok(!client(jr({ encs: [enc('l1', 1100, 'doc:101')] }), 'l1').lettrage); // inventé
});

test('cas 12 : encaissement daté avant la facture qui la solde : code posé', () => {
  assert.equal(client(jr({ encs: [enc('l1', 1200, 'doc:101', { date: `${AN}-02-01` })] }), 'l1').lettrage, '101');
});

test('cas 13 : facture de N+1 (pas de VE en N) : aucun code', () => {
  assert.ok(!client(jr({ factures: [fac('101', { date: `${AN + 1}-01-05` })] }), 'l1').lettrage);
});
