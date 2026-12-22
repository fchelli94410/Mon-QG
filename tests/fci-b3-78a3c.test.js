// Lot FCI-B3-78a-3c (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a3c.md v2) : compte rendu des ventes
// (nombres seulement) dans j.controles.ventes ; D = copies + sans n°/date + factures ; F = exercice + hors exercice. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite } from '../compta/faits/journal-entite.js';

const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const V = { journal: 'VE', journal_tva: 'OD', regles: ['ve'], client: '411000', tva_attente: '445863', tva_collectee: '445712', produits: { CALPHA: '706001' } };
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { ve: '411000' },
  aux_libelle: { regles: ['ve'], obligatoire: true, alias: { 'ALPHA SOFT': 'CALPHA' } }, ventes: V };
const GL = { totaux: { 706001: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS ALPHA SOFT' } }, a_prouver: [] };
const FEC = [{ compte_fec: '512001', date: '2028-12-31', libelle_imprime: null, journal_fec: 'BQ', champs: { debit: 100, credit: 0 } }, { compte_fec: '101000', date: '2028-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit: 0, credit: 100 } }];
const fac = (/** @type {string} */ n, o = {}) => ({ cle: `doc:${n}`, numero: n, date: '2029-03-31', client: 'ALPHA SOFT', ttc: 1200, ht: 1000, tva: 200, aProuver: null, ...o });
const run = (/** @type {any} */ ventes, cfg = CFG) => journalEntite({ an: 2029, cfg: /** @type {any} */ (cfg), classement: { colonnes: COL, compteurs: { lignes: 0 }, lignes: [] }, fec: FEC, releves: null, suivants: [], fiches: [], dat: null, gl: GL, ventes });

test('78a-3c-1 : compteurs exacts (copie, sans date, à prouver, client non relié, écrite, autre exercice) ; D = C + S + F, F = E + H, E = W + P', () => {
  const factures = [fac('101'), fac('102', { aProuver: 'raison' }), fac('103', { client: 'INCONNU' }), fac('104', { date: '2028-12-20' })];
  const r = run({ lu: true, factures, manques: [], copies: 2, sansNumeroDate: 1 });
  assert.deepEqual(r.journal.controles.ventes, { lu: true, documents: 7, copies: 2, sans_numero_date: 1, factures: 4, exercice: 3, a_prouver: 2, hors_exercice: 1, ecrites: 1 });
});

test('78a-3c-2 : jeu absent ou configuration invalide → { lu: false }, pas de zéros ; option absente → pas de compte rendu', () => {
  assert.deepEqual(run(null).journal.controles.ventes, { lu: false });
  assert.deepEqual(run({ lu: true, factures: [fac('101')], manques: [] }, { ...CFG, ventes: { ...V, regles: [] } }).journal.controles.ventes, { lu: false });
  const { ventes, ...sans } = CFG;
  assert.equal(run({ lu: true, factures: [fac('101')], manques: [] }, sans).journal.controles.ventes, undefined);
});

test('78a-3c-3 : facture à prouver d\'un client relié → statut sur 411, 706 du client, 445863 et 445712 (FAIBLE 3b)', () => {
  const r = run({ lu: true, factures: [fac('102', { aProuver: 'raison' })], manques: [] });
  assert.deepEqual(r.statuts.find((/** @type {any} */ s) => s.quoi === 'facture émise 102').comptes, ['411000', '706001', '445863', '445712']);
});
