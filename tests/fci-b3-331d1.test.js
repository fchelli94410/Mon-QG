// Lot FCI-B3-33-1d-1 (liste des cas /mnt/project-files/refaire-zero/fci/cas-B3-33-1d1.md, v1.2 après 2 relectures) : comptes touchés par
// des journaux du cabinet que l'appli n'écrit pas (banque non suivie, achats, notes de frais) → statut « à prouver » avec raison, posé
// AVANT la propagation : compte présent ou absent de l'appli → cause « a-prouver », jamais « solde-egal » ni prouvé. Données INVENTÉES.
import test from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';

const BASE = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { pr: '627001' } };
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const t = (d, c) => ({ debit: d, credit: c, solde: d - c });
const run = (od) => journalEntite({ an: 2030, cfg: { ...BASE, od }, classement: { colonnes: COL, compteurs: { lignes: 1 }, lignes: [['a', 'b', '2030-01-05', -1000, 'Frais', 'pr', 'piece', 1, 'reliee', 'r', null, 'p']] }, fec: [], releves: null, suivants: [], fiches: [], dat: null,
  gl: { totaux: { 512001: t(0, 1000), 627001: t(1300, 0), 512999: t(500, 500), 661999: t(200, 200) }, a_prouver: [] } });
const ligne = (r, g) => r.comparaison.lignes.find((l) => l.gl === g);

test('331d1-1 : sans réglage : compte absent sans cause, compte présent prouvé ; avec réglage : « a-prouver » partout', () => {
  const sans = run({});
  assert.equal(ligne(sans, '512999').cause, null);
  assert.equal(ligne(sans, '627001').statut, 'prouve');
  const avec = run({ a_prouver: [{ quoi: 'banque non suivie', raison: 'compte non suivi', comptes: ['512999', '627001', '661999'] }] });
  for (const g of ['512999', '627001', '661999']) { assert.equal(ligne(avec, g).cause, 'a-prouver', g); assert.equal(ligne(avec, g).statut, 'a-prouver', g); }
  assert.equal(avec.journal.balance['627001'].statut, 'a-prouver', 'posé avant la propagation : balance « à prouver »');
  assert.ok(avec.statuts.some((s) => s.quoi === 'banque non suivie' && s.statut === 'a-prouver'));
});

test('331d1-2 : FCI : trois statuts, listes EXACTES de comptes, raisons sans chiffre', () => {
  const ap = journalDe('FCI').od.a_prouver;
  assert.equal(ap.length, 3); // lot FCI-B3-33-1d-3 : 4e statut (cotisation d'assurance sans contrat lu) ; lot FCI-78-achats-1 : statut « achats non écrits » retiré avec le branchement du journal des achats (AC)
  const par = Object.fromEntries(ap.map((s) => [s.quoi, [...s.comptes].sort()]));
  assert.deepEqual(par, {
    'journal du compte bancaire non suivi': ['41', '512002', '580000', '627500', '661160'],
    'notes de frais non écrites par l\'appli': ['606400', '625700', '626000'],
    'cotisation d\'assurance sans contrat lu': ['646210', '646220']
  });
  for (const s of ap) { assert.ok(typeof s.raison === 'string' && s.raison.length > 20); assert.doesNotMatch(s.raison, /\d{2,}/, 'aucun montant ni numéro'); }
});
