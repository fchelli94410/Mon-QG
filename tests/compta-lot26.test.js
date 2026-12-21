// Lot 26 (pièces payées par un gérant ; demande du coordinateur du 21/12/2026). Tests écrits avant le branchement. Données fictives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relierGerants } from '../compta/preuves/gerants.js';
import { finAnnee } from '../compta/preuves/fin-annee.js';

const P = (cle, montant, extra = {}) => ({ cle, domaine: 'lmnp', type: 'facture', vendeur: 'Zorglub Peinture', date: '2025-04-08', montant, montant_verifie: true, bien: 'b1', ...extra });
const L = (fait, montant, extra = {}) => ({ fait, bien: 'b1', periode: '2025-04', date: null, classe: 'depense', sens: 'debit', libelle: 'FACTURE ZORGLUB PLAQUE', montant, controlee: true, ...extra });
const lien = (piece, ligne = null) => ({ piece, ligne, regle: null, raison: 'aucune ligne au montant' });
const G = (lignes, complet = true) => [{ source: 'g1', complet, lignes }];

test('lot 26 : une ligne du compte rendu au montant, vendeur dans le libellé : payée par le gérant', () => {
  const r = relierGerants({ pieces: [P('p1', 41230)], liens: [lien('p1')], gerants: G([L('f1', 41230)]) });
  assert.deepEqual(r[0].gerant, { source: 'g1', faits: ['f1'] }); assert.equal(r[0].regle, 'gerant-1:ligne'); assert.equal(r[0].raison, null); assert.equal(r[0].ligne, null);
});

test('lot 26 : acompte + solde du même vendeur = montant', () => {
  const r = relierGerants({ pieces: [P('p1', 41230)], liens: [lien('p1')], gerants: G([L('f1', 15005), L('f2', 26225)]) });
  assert.deepEqual(r[0].gerant.faits, ['f1', 'f2']); assert.equal(r[0].regle, 'gerant-1:acomptes');
});

test('lot 26 : jamais sans vendeur, ni ligne non contrôlée, ni source incomplète, ni autre bien, ni hors fenêtre, ni pièce déjà payée en banque', () => {
  const un = (o) => relierGerants({ pieces: [P('p1', 41230, o.p)], liens: [lien('p1', o.ligne || null)], gerants: o.g || G([L('f1', 41230, o.l)]) })[0].gerant;
  assert.equal(un({ l: { libelle: 'TRAVAUX' } }), undefined);
  assert.equal(un({ l: { controlee: false } }), undefined);
  assert.equal(un({ g: G([L('f1', 41230)], false) }), undefined);
  assert.equal(un({ l: { bien: 'b2' } }), undefined);
  assert.equal(un({ l: { periode: '2025-12' } }), undefined);
  assert.equal(un({ l: { sens: 'credit' } }), undefined);
  assert.equal(un({ ligne: 'B1' }), undefined);
  assert.equal(un({ p: { bien: null, bien_du_dossier: 'b1' } }).faits[0], 'f1', 'bien du dossier de rangement : lu, pas deviné');
  assert.equal(un({ p: { bien: null } }), undefined);
});

test('lot 26 : une ligne candidate de deux pièces n’en paie aucune', () => {
  const r = relierGerants({ pieces: [P('p1', 41230), P('p2', 41230, { cle: 'p2', date: '2025-04-10' })], liens: [lien('p1'), lien('p2')], gerants: G([L('f1', 41230)]) });
  assert.equal(r[0].gerant, undefined); assert.equal(r[1].gerant, undefined);
});

test('lot 26 : fin d’année : acquisition payée par le gérant = prouvée', () => {
  const immos = { au: '2025-12-31', total: { dotation: 0 }, sousTotaux: {}, terrains: [], lignes: [
    { numero: 'A1', compte: '218999', bien: 'b1', nature: 'mobilier', debut: '2025-04-08', designation: 'Zorglub plaque', valeur: 412.3, duree: 5, amortDebut: 0, dotation: 0, amortFin: 0 }] };
  const liens = relierGerants({ pieces: [P('p1', 41230)], liens: [lien('p1')], gerants: G([L('f1', 41230)]) });
  const r = finAnnee({ an: 2025, immos, fec: [], pieces: [P('p1', 41230)], liens, biens: [] });
  const a = r.acquisitions[0];
  assert.equal(a.statut, 'prouvee'); assert.deepEqual(a.gerant, { source: 'g1', faits: ['f1'] });
});

test('lot 26 : fin d’année : bien du dossier de rangement accepté, autre dossier refusé', () => {
  const immos = { au: '2025-12-31', total: { dotation: 0 }, sousTotaux: {}, terrains: [], lignes: [
    { numero: 'A1', compte: '218999', bien: 'b1', nature: 'mobilier', debut: '2025-04-08', designation: 'Zorglub plaque', valeur: 412.3, duree: 5, amortDebut: 0, dotation: 0, amortFin: 0 }] };
  const ok = finAnnee({ an: 2025, immos, fec: [], pieces: [P('p1', 41230, { bien: null, bien_du_dossier: 'b1' })], liens: [{ piece: 'p1', ligne: 'B1' }], biens: [] });
  assert.equal(ok.acquisitions[0].statut, 'prouvee');
  const non = finAnnee({ an: 2025, immos, fec: [], pieces: [P('p1', 41230, { bien: null, bien_du_dossier: 'b2' })], liens: [{ piece: 'p1', ligne: 'B1' }], biens: [] });
  assert.equal(non.acquisitions[0].statut, 'a-prouver');
});

test('lot 26 : branché au recalcul des liens (noter_pieces, robot) : jeu actif du gérant lu dans les faits', async () => {
  const { rangerBanque } = await import('../api/_compta_base.js');
  const { depotMemoire } = await import('../api/_pieces.js');
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await import('../api/_faits.js');
  const { createRequire } = await import('node:module');
  const src = createRequire(import.meta.url)('../config/intermediaires.json').sources.find((s) => s.faits && s.faits.bien);
  const d = depotMemoire([]); d.faits = creerFaits(stockageMemoire());
  const jeuV = { regle: 'r', version_code: 'gerant-v3', lignes: [L('fait:x', 41230, { bien: src.faits.bien })], a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, totaux: {} };
  const jeu = cleJeu(src.id, 2025, jeuV);
  await d.faits.ajouter([[jeu, jeuV], [cleFin(src.id, 2025, new Date('2025-12-31T10:00:00Z')), { jeu, version_code: 'gerant-v3', lignes: 1 }]]);
  const r = await rangerBanque({ an: 2025, lignes: [{ id: 'b1', compte: 'c', date: '2025-03-03', montant: -100, libelle: 'X', regle: 'r', type: 'lmnp', pcg: '616100' }] },
    { depot: d, porte: async () => {}, maintenant: () => '2025-12-20T10:00:00.000Z' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const li = d.etat.get('base-liens:2025');
  assert.deepEqual(li.gerants, { [src.id]: jeu });
});

test('lot 26 : nom de métier jamais seul la preuve du vendeur ; montant non vérifié ou avoir : jamais relié', () => {
  const un = (p, l = {}) => relierGerants({ pieces: [P('p1', 41230, p)], liens: [lien('p1')], gerants: G([L('f1', 41230, l)]) })[0].gerant;
  assert.equal(un({ vendeur: 'Dupont Peinture' }, { libelle: 'TRAVAUX PEINTURE' }), undefined);
  assert.equal(un({ montant_verifie: false }), undefined);
  assert.equal(un({ montant_verifie: false, montant_ocr: true }).faits[0], 'f1');
  assert.equal(un({ type: 'avoir' }), undefined);
  const r = relierGerants({ pieces: [P('p1', 41230, { montant_verifie: false, montant_ocr: true })], liens: [lien('p1')], gerants: G([L('f1', 41230)]) });
  assert.equal(r[0].regle, 'gerant-1:ligne+ocr');
});
