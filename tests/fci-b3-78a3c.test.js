// Lot FCI-B3-78a-3c (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a3c.md v2) : compte rendu des ventes
// (nombres seulement) dans j.controles.ventes ; D = copies + sans n°/date + factures ; F = exercice + hors exercice. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { journalEntite as etapeJournal } from '../compta/preuves/pieces-entite.mjs';

const J = createRequire(import.meta.url)('../config/journal-entites.json');

const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const V = { journal: 'VE', journal_tva: 'OD', regles: ['ve'], client: '411000', tva_attente: '445863', tva_collectee: '445712', produits: { CALPHA: '706001' } };
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { ve: '411000' },
  aux_libelle: { regles: ['ve'], obligatoire: true, alias: { 'ALPHA SOFT': 'CALPHA' } }, ventes: V };
const GL = { totaux: { 706001: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS ALPHA SOFT' } }, a_prouver: [] };
const FEC = [{ compte_fec: '512001', date: '2028-12-31', libelle_imprime: null, journal_fec: 'BQ', champs: { debit: 100, credit: 0 } }, { compte_fec: '101000', date: '2028-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit: 0, credit: 100 } }];
const fac = (/** @type {string} */ n, o = {}) => ({ cle: `doc:${n}`, numero: n, date: '2029-03-31', client: 'ALPHA SOFT', ttc: 1200, ht: 1000, tva: 200, aProuver: null, ...o });
const run = (/** @type {any} */ ventes, cfg = CFG) => journalEntite({ an: 2029, cfg: /** @type {any} */ (cfg), classement: { colonnes: COL, compteurs: { lignes: 0 }, lignes: [] }, fec: FEC, releves: null, suivants: [], fiches: [], dat: null, gl: GL, ventes });

test('78a-3c-1 : compteurs exacts (copie, sans date, à prouver, client non relié, écrite, autre exercice) ; D = C + S + F, F = E + H, E = W + P', () => {
  const factures = [fac('101'), fac('102', { aProuver: 'raison' }), fac('103', { client: 'INCONNU' }), fac('104', { date: '2028-12-20' }), fac('105', { ht: null })];
  const r = run({ lu: true, factures, manques: [], copies: 2, sansNumeroDate: 1 });
  assert.deepEqual(r.journal.controles.ventes, { lu: true, documents: 8, copies: 2, sans_numero_date: 1, factures: 5, exercice: 4, a_prouver: 3, hors_exercice: 1, ecrites: 1 });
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

test('78a-3c-5 : serveur : rangerJournalEntite transmet ventes (jeu absent → non lues)', async () => {
  const faits = { jeuActif: async () => null, faitsDuDoc: async () => [], lire: async () => new Map(), ajouter: async () => ({ ecrites: 1 }) }; // lire : lot journal-fige-1
  const r = await rangerJournalEntite(2029, 'FCI', { premiereAnnee: 2040, faits: /** @type {any} */ (faits), base: async () => [], maintenant: new Date('2026-01-01T00:00:00Z') });
  assert.deepEqual(r.ventes, { lu: false });
});

test('78a-3c-6 : robot : ligne des ventes (nombres seulement) ; « non lues » ; rien sans compte rendu', async () => {
  const lignes = async (/** @type {any} */ ventes) => {
    /** @type {string[]} */ const log = [];
    const appel = async (/** @type {string} */ q) => q.startsWith('op=fecfaits') ? { ok: true, lignes: 1, deja: true } : q.startsWith('op=piecesentite') ? { ok: true, pieces: 1, faits: 1, aProuver: 0, deja: true }
      : { ok: true, ecritures: 1, lignesBanque: 1, lignesAttendues: 1, equilibre: true, soldesEgaux: 1, soldes: 1, refusees: 0, aProuver: 0, comptes: 1, egaux: 1, ecarts: 0, sansCause: 0, controlesOk: true, ...(ventes ? { ventes } : {}) };
    await etapeJournal(2029, 'FCI', appel, (m) => log.push(m), J);
    return log.filter((m) => m.startsWith('ventes '));
  };
  assert.deepEqual(await lignes({ lu: true, documents: 8, copies: 2, sans_numero_date: 1, factures: 5, exercice: 4, a_prouver: 3, hors_exercice: 1, ecrites: 1 }),
    ['ventes FCI 2029 : 8 documents = 2 copie(s) + 1 sans n° ou date + 5 facture(s) ; 4 de l\'exercice (1 hors exercice), 1 écrite(s), 3 à prouver']);
  assert.deepEqual(await lignes({ lu: false }), ['ventes FCI 2029 : non lues']);
  assert.deepEqual(await lignes(null), []);
});
