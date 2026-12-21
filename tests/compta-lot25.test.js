// Lot 25 (étape « fin d'année » du plan, n° 8 de la feuille de route ; demande du coordinateur du 21/12/2026). Tests écrits
// AVANT le code. Données fictives (aucun montant réel : dépôt public).
//  1. dotations : chaque ligne du tableau du cabinet recalculée par la seule fonction du plan (annuité arrondie au centime,
//     prorata 360 j, plafond = reste, terrain jamais) = dotation imprimée ; Σ par compte = sous-total imprimé ; Σ = débit 6811 du
//     FEC de l'exercice et = crédit 28 de l'exercice (journaux d'à-nouveaux exclus, 6812 et reprises hors 6811) ;
//  2. acquisitions de l'exercice : prouvée = pièce LMNP de même montant dont le vendeur (mots entiers, un distinctif) est dans la
//     désignation, seule candidate, reliée à un paiement ; sinon « a-prouver » avec la raison ; bien à quote-part non prouvée :
//     « a-prouver » (question pour l'exploitant) ; même achat aussi en charge (classe 6) au FEC : « a-prouver » (double passage) ;
//  3. hors du lot, écrit : registre par pièce des années d'avant, seuil et durées sourcés, inventaire, charges à payer, part
//     perso, liasse calculée depuis le journal (sources de l'étape 3 pas toutes en base).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finAnnee, VERSION_FIN } from '../compta/preuves/fin-annee.js';
import { dotationTheorique } from '../api/_compta_plan_amortissement.js';
import { chercherBase, rangerBanque } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { createRequire } from 'node:module';
const IMMOS = createRequire(import.meta.url)('../config/lmnp.json').immobilisations;

const I = {
  au: '2025-12-31',
  total: { valeur: 3100, dotation: 123.57, amortFin: 400 },
  sousTotaux: { 213000: { valeur: 1000, dotation: 40 }, 218400: { valeur: 600, dotation: 83.57 } },
  terrains: [{ compte: '211000', bien: 'b1', valeur: 1500 }],
  lignes: [
    { numero: 'A1', compte: '213000', bien: 'b1', nature: 'construction', debut: '2020-01-01', designation: 'Gros œuvre', valeur: 1000, duree: 25, amortDebut: 200, dotation: 40, amortFin: 240 },
    { numero: 'A2', compte: '218400', bien: 'b1', nature: 'mobilier', debut: '2025-07-29', designation: 'Zorglub et fils pare-douche', valeur: 300.01, duree: 5, amortDebut: 0, dotation: 25.33, amortFin: 25.33 },
    { numero: 'A3', compte: '218400', bien: 'b2', nature: 'mobilier', debut: '2025-03-10', designation: 'Plouc plaque', valeur: 200, duree: 5, amortDebut: 0, dotation: 32.33, amortFin: 32.33 },
    { numero: 'A4', compte: '218400', bien: 'b2', nature: 'mobilier', debut: '2025-01-26', designation: 'Bidule cafetière', valeur: 99.99, duree: 5, amortDebut: 0, dotation: 18.61, amortFin: 18.61 },
  ],
};
const fec = [
  { cle: 'f1', journal: 'OD', date: '2025-12-31', compte: '681120', libelle: 'Dotations', debit: 11757, credit: 0 },
  { cle: 'f2', journal: 'OD', date: '2025-12-31', compte: '281300', libelle: 'Amort', debit: 0, credit: 11757 },
  { cle: 'f3', journal: 'AN', date: '2025-01-01', compte: '281300', libelle: 'A nouveau', debit: 0, credit: 20000 },
  { cle: 'f4', journal: 'HA', date: '2025-03-10', compte: '614000', libelle: 'PLOUC PLAQUE CUISSON', debit: 20000, credit: 0 },
];
const pieces = [
  { cle: 'p1', domaine: 'lmnp', type: 'facture', vendeur: 'Zorglub et fils', date: '2025-07-29', montant: 30001, montant_verifie: true, bien: 'b1' },
  { cle: 'p2', domaine: 'lmnp', type: 'facture', vendeur: 'Bidule SA', date: '2025-01-26', montant: 9999, montant_verifie: true, bien: 'b2' },
  { cle: 'p3', domaine: 'lmnp', type: 'facture', vendeur: 'Autre', date: '2025-01-26', montant: 9999 },
];
const liens = [{ piece: 'p1', ligne: 'L1' }];
const biens = [{ id: 'b1', nomCourt: 'Bien un' }, { id: 'b2', nomCourt: 'Bien deux' }, { id: 'b3', nomCourt: 'Bien trois' }];
const base = { an: 2025, immos: I, fec, pieces, liens, biens, journauxOuverture: ['AN'], quotePart: [] };

test('lot 25 : annuité arrondie au centime avant le prorata (seule fonction, aussi pour le plan des années suivantes)', () => {
  // valeurs fictives où arrondir après le prorata se tromperait d'un centime (1693 et 1866)
  assert.equal(dotationTheorique({ valeur: 200.53, duree: 5, debut: '2025-07-29' }, 2025), 1694);
  assert.equal(dotationTheorique({ valeur: 100.28, duree: 5, debut: '2025-01-26' }, 2025), 1867);
});

test('lot 25 : dotations ligne par ligne, sous-totaux, total, FEC 6811 et 28 de l’exercice', () => {
  const r = finAnnee(base);
  assert.equal(r.version, VERSION_FIN);
  const d = Object.fromEntries(r.dotations.map((x) => [x.numero, x]));
  assert.equal(d.A1.recalcule, 4000); assert.equal(d.A1.egal, true);
  assert.equal(d.A2.recalcule, 2533); assert.equal(d.A2.egal, true);
  assert.equal(d.A3.recalcule, 3233); assert.equal(d.A3.egal, true);
  assert.equal(d.A4.recalcule, 1861); assert.equal(d.A4.egal, true);
  const st = Object.fromEntries(r.sousTotaux.map((x) => [x.compte, x]));
  assert.equal(st['213000'].egal, true);
  assert.equal(st['218400'].recalcule, 7627); assert.equal(st['218400'].imprime, 8357); assert.equal(st['218400'].egal, false);
  const t = Object.fromEntries(r.totaux.map((x) => [x.nom, x]));
  assert.equal(t.fec6811.fec, 11757); assert.equal(t.fec6811.recalcule, 11627); assert.equal(t.tableau.imprime, 12357); assert.equal(t.tableau.egal, false); assert.equal(t.fec6811.egal, false);
  assert.equal(t.fec28.fec, 11757, 'à-nouveaux exclus');
  assert.equal(r.compte.lignes, 4); assert.equal(r.compte.egales, 4);
});

test('lot 25 : une dotation imprimée différente du calcul est nommée, jamais recopiée', () => {
  const I2 = { ...I, lignes: I.lignes.map((l) => (l.numero === 'A1' ? { ...l, dotation: 41 } : l)) };
  const r = finAnnee({ ...base, immos: I2 });
  const a1 = r.dotations.find((x) => x.numero === 'A1');
  assert.equal(a1.egal, false); assert.equal(a1.imprime, 4100); assert.equal(a1.recalcule, 4000);
  assert.match(a1.cause, /recalcul/);
});

test('lot 25 : acquisitions de l’exercice : pièce + paiement, pièce sans paiement, ambiguë, doublon charge, quote-part', () => {
  const r = finAnnee({ ...base, quotePart: [] });
  const a = Object.fromEntries(r.acquisitions.map((x) => [x.numero, x]));
  assert.equal(a.A1, undefined, 'avant l’exercice : hors acquisitions');
  assert.equal(a.A2.statut, 'prouvee'); assert.equal(a.A2.piece, 'p1'); assert.deepEqual(a.A2.lignes, ['L1']);
  assert.equal(a.A3.statut, 'a-prouver'); assert.match(a.A3.cause, /double passage/); assert.equal(a.A3.ecriture, 'f4');
  // contre-écriture (OD de reprise vers l'immobilisation) : pas de double passage
  const od = finAnnee({ ...base, fec: [...fec, { cle: 'f5', journal: 'OD', date: '2025-12-31', compte: '614000', libelle: 'REPRISE', debit: 0, credit: 20000 }] });
  assert.doesNotMatch(od.acquisitions.find((x) => x.numero === 'A3').cause, /double passage/);
  assert.equal(r.compte.acquisitions.a_corriger, 0, 'a-corriger seulement par une décision écrite');
  assert.equal(a.A4.statut, 'a-prouver'); assert.match(a.A4.cause, /paiement/);
  const q = finAnnee({ ...base, quotePart: ['Bien un'] });
  const b = q.acquisitions.find((x) => x.numero === 'A2');
  assert.equal(b.statut, 'a-prouver'); assert.match(b.cause, /quote-part/);
});

test('lot 25 : montant seul jamais une preuve (vendeur absent de la désignation)', () => {
  const r = finAnnee({ ...base, pieces: [{ cle: 'p9', domaine: 'lmnp', type: 'facture', vendeur: 'Inconnu', date: '2025-07-29', montant: 30001 }], liens: [{ piece: 'p9', ligne: 'L9' }] });
  const a2 = r.acquisitions.find((x) => x.numero === 'A2');
  assert.equal(a2.statut, 'a-prouver'); assert.equal(a2.piece, undefined);
});

test('lot 25 : ce qui reste hors du lot est écrit', () => {
  const r = finAnnee(base);
  assert.ok(r.hors_lot.length >= 4);
  assert.ok(r.hors_lot.some((x) => /liasse/.test(x)));
});

test('lot 25 : base-fin écrit avec les écarts (exercice du tableau du cabinet) et rendu par chercher_base table fin', async () => {
  const an = Number(String(IMMOS.au).slice(0, 4));
  const d = depotMemoire([]);
  const faits = creerFaits(stockageMemoire());
  d.faits = faits;
  const sha = 'b'.repeat(64), doc = cleDoc(sha, 'fec-1');
  const f1 = cleFait({ type: 'fec', sha, position: 10, version: 'fec-1' });
  const v = { journal_fec: 'OD', date: `${an}-12-31`, compte_fec: '681120', reference: null, libelle_imprime: 'DOT', montant: 100, sens_fec: 'D', champs: { ecriture_num: '1', piece_date: null, debit: 100, credit: 0 }, texte_sha: sha };
  const jeuV = { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: 1, totaux: {}, docs_sans_fait: 0 };
  const jeu = cleJeu('fec', an, jeuV);
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }],
    [f1, v], [jeu, jeuV], [cleFin('fec', an, new Date(`${an}-12-31T10:00:00Z`)), { jeu, version_code: 'fec-1', lignes: 1 }]]);
  const r = await rangerBanque({ an, lignes: [{ id: 'b1', compte: 'banque1', date: `${an}-03-03`, montant: -5000, libelle: 'LIGNE', regle: 'r', type: 'lmnp', pcg: '616100' }] },
    { depot: d, porte: async () => {}, maintenant: () => `${an}-12-20T10:00:00.000Z` });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.fin.lignes, IMMOS.lignes.length);
  assert.equal(r.fin.egales, IMMOS.lignes.length, 'chaque dotation du tableau du cabinet recalculée au centime');
  const f = d.etat.get(`base-fin:${an}`);
  assert.equal(f.version, VERSION_FIN); assert.equal(f.fec_jeu, jeu);
  const t = f.totaux.find((x) => x.nom === 'fec6811');
  assert.equal(t.fec, 100); assert.equal(t.egal, false);
  const c = await chercherBase({ table: 'fin', an }, { depot: d });
  assert.equal(c.nombre, f.acquisitions.length);
  assert.equal(c.compte_fin.egales, IMMOS.lignes.length);
  assert.ok(Array.isArray(c.hors_lot) && c.hors_lot.length >= 4);
  assert.ok((await chercherBase({ table: 'fin', an: an - 1 }, { depot: d })).erreur);
  // tableau des amortissements changé sans recalcul : périmé
  d.etat.set(`base-fin:${an}`, { ...f, immos_sha: 'autre' });
  assert.match((await chercherBase({ table: 'fin', an }, { depot: d })).erreur, /tableau des amortissements/);
  d.etat.set(`base-fin:${an}`, f);
  // FEC sans jeu actif : périmé
  const sansFaits = depotMemoire([]); for (const [k, x] of d.etat) sansFaits.etat.set(k, x);
  assert.ok((await chercherBase({ table: 'fin', an }, { depot: sansFaits })).erreur);
  // nouvelle ligne de banque sans recalcul : périmé
  d.etat.set(`base-banque:${an}`, { ...d.etat.get(`base-banque:${an}`), maj: 'autre' });
  assert.match((await chercherBase({ table: 'fin', an }, { depot: d })).erreur, /à vérifier/);
});

test('lot 25 : une pièce candidate de deux acquisitions identiques n’en prouve aucune', () => {
  const l2 = { ...I.lignes[1], numero: 'A2b' };
  const r = finAnnee({ ...base, immos: { ...I, lignes: [...I.lignes, l2] } });
  for (const n of ['A2', 'A2b']) assert.equal(r.acquisitions.find((x) => x.numero === n).statut, 'a-prouver');
});

test('lot 25 : compte sans sous-total imprimé signalé', () => {
  const r = finAnnee({ ...base, immos: { ...I, sousTotaux: { 213000: I.sousTotaux['213000'] } } });
  const s = r.sousTotaux.find((x) => x.compte === '218400');
  assert.equal(s.egal, false); assert.match(s.cause, /aucun sous-total/);
});

test('lot 25 : pièce d’un autre bien ou au montant non vérifié : jamais prouvée', () => {
  const autre = finAnnee({ ...base, pieces: [{ ...pieces[0], bien: 'b2' }] });
  assert.equal(autre.acquisitions.find((x) => x.numero === 'A2').statut, 'a-prouver');
  const scan = finAnnee({ ...base, pieces: [{ ...pieces[0], montant_verifie: false }] });
  const a2 = scan.acquisitions.find((x) => x.numero === 'A2');
  assert.equal(a2.statut, 'a-prouver'); assert.match(a2.cause, /non vérifié/);
});

test('lot 25 : double passage possible avec 2 écritures ou une écriture partagée : jamais prouvée', () => {
  const deux = finAnnee({ ...base, fec: [...fec, { cle: 'f6', journal: 'HA', date: '2025-07-29', compte: '606300', libelle: 'ZORGLUB', debit: 30001, credit: 0 },
    { cle: 'f7', journal: 'HA', date: '2025-07-30', compte: '615000', libelle: 'ZORGLUB', debit: 30001, credit: 0 }] });
  const a2 = deux.acquisitions.find((x) => x.numero === 'A2');
  assert.equal(a2.statut, 'a-prouver'); assert.match(a2.cause, /2 écriture/);
  const l3 = { ...I.lignes[2], numero: 'A3b', bien: 'b1' };
  const part = finAnnee({ ...base, immos: { ...I, lignes: [...I.lignes, l3] } });
  for (const n of ['A3', 'A3b']) { const x = part.acquisitions.find((y) => y.numero === n); assert.equal(x.statut, 'a-prouver'); assert.match(x.cause, /double passage/); }
});

test('lot 25 : pièce sans bien lu jamais prise ; désignation sans mot distinctif : toute charge au même montant bloque', () => {
  const r = finAnnee({ ...base, pieces: [{ ...pieces[0], bien: null }] });
  assert.equal(r.acquisitions.find((x) => x.numero === 'A2').statut, 'a-prouver');
  const l = { ...I.lignes[1], numero: 'A5', designation: 'Zag', bien: 'b1' };
  const q = finAnnee({ ...base, immos: { ...I, lignes: [I.lignes[0], l] }, pieces: [{ ...pieces[0], vendeur: 'Zag' }], fec: [...fec, { cle: 'f8', journal: 'HA', date: '2025-07-29', compte: '606300', libelle: 'ACHAT', debit: 30001, credit: 0 }] });
  assert.match(q.acquisitions.find((x) => x.numero === 'A5').cause, /double passage/);
});

test('lot 25 : une contre-écriture n’efface qu’une charge du même montant', () => {
  const r = finAnnee({ ...base, fec: [...fec, { cle: 'f9', journal: 'HA', date: '2025-03-11', compte: '614000', libelle: 'PLOUC PLAQUE', debit: 20000, credit: 0 },
    { cle: 'f10', journal: 'OD', date: '2025-12-31', compte: '614000', libelle: 'REPRISE', debit: 0, credit: 20000 }] });
  assert.match(r.acquisitions.find((x) => x.numero === 'A3').cause, /double passage/);
});
