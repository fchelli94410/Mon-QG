// G4 et G5 (15/12) : lecture des pièces (réseau simulé) : un papier = une ligne, montant au centime, dossier des ventes lu en entier.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { piecesTVA } from '../api/_compta_tva_pieces.js';

const SFR = 'Total HT 34,08 €\nTVA 20 % 6,82 €\nTotal TTC 40,90 €';
const op = { date: '2026-03-24', libelle: 'SFR', montant: 40.9, debit: '626000', credit: '512001', journal: 'BQ' };
const cfg = { ventes: { dossiers: ['Ventes/{an}'] } };
const base = (fichiers, textes, dossiers) => ({
  fichiers: async (a) => fichiers.filter((f) => f.an === a),
  fiches: async () => new Map(fichiers.map((f) => [f.id, { montant_centimes: f.m, date_piece: f.date }])),
  texte: async (f) => textes[f.nom] || '',
  lister: async (d) => dossiers[d] || { absent: true, fichiers: [] }
});

test('facture d’achat unique au centime retenue ; deux papiers possibles = aucun', async () => {
  const f1 = { id: '1', nom: '2026-03-02 - SFR.pdf', an: 2026, m: 4090, date: '2026-03-02' };
  const r = await piecesTVA('x', { op: 'soc', an: 2026, cfg, operations: [op] }, base([f1], { [f1.nom]: SFR }, { 'Ventes/2026': { fichiers: [] } }));
  assert.equal(r.achats['512001|2026-03-24|40.90'].tva, 682);
  assert.equal(r.ventesCompletes, true);
  const f2 = { ...f1, id: '2', nom: '2026-03-03 - SFR bis.pdf' };
  const r2 = await piecesTVA('x', { op: 'soc', an: 2026, cfg, operations: [op] }, base([f1, f2], { [f1.nom]: SFR, [f2.nom]: SFR }, { 'Ventes/2026': { fichiers: [] } }));
  assert.equal(r2.achats['512001|2026-03-24|40.90'], undefined);
});

test('ventes : dossier de l’année absent ou facture illisible = incomplètes', async () => {
  const r = await piecesTVA('x', { op: 'soc', an: 2026, cfg, operations: [] }, base([], {}, {}));
  assert.equal(r.ventesCompletes, false);
  assert.match(r.ventesRaison, /introuvable/);
  const r2 = await piecesTVA('x', { op: 'soc', an: 2026, cfg, operations: [] }, base([], { 'a.pdf': 'rien' }, { 'Ventes/2026': { fichiers: [{ nom: 'a.pdf' }] } }));
  assert.equal(r2.ventesCompletes, false);
  assert.equal(r2.illisibles.length, 1);
  const r3 = await piecesTVA('x', { op: 'soc', an: 2026, cfg, operations: [] }, base([], { '2026-01-25 - Facture 268.pdf': 'Facture N° 268\nTotal HT 1 000,00\nTVA 20 % 200,00\nTotal TTC 1 200,00' }, { 'Ventes/2026': { fichiers: [{ nom: '2026-01-25 - Facture 268.pdf' }] } }));
  assert.equal(r3.ventesCompletes, true);
  assert.equal(r3.ventes[0].ttc, 120000);
});

test('dossier des ventes donné en fonction de l’année (chargeur de réglages) : lu pour l’année demandée', async () => {
  const vus = [];
  const deps = { ...base([], {}, {}), lister: async (d) => { vus.push(d); return { fichiers: [] }; } };
  const r = await piecesTVA('x', { op: 'soc', an: 2026, cfg: { ventes: { dossiers: [(an) => `Ventes/${an}`] } }, operations: [] }, deps);
  assert.deepEqual(vus, ['Ventes/2026', 'Ventes/2025']);
  assert.equal(r.ventesCompletes, true);
});
