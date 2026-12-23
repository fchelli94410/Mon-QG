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
  // lot A24d : une dépense rangée et son texte gardé, lus en vrai par le recalcul (période à cheval, sans paiement relié)
  const emp = 'c'.repeat(64);
  d.etat.set(`base-pieces-index:lmnp:${an}`, { ids: ['p1'] });
  d.etat.set(`base-pieces:lmnp:${an}:p1`, { fichier: 'p1', nom: 'avis.pdf', dossier: 'x', empreinte: emp, pieces: [{ rang: 1, type: 'facture', vendeur: 'Assureur', date: `${an}-05-02`, montant: 36500, bien: 'arles', page: 1, montant_verifie: true }] }); // inventé
  d.etat.set(`texte-piece:${emp}`, { texte: `période du 01/05/${an} au 30/04/${an + 1}`, complet: true });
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
  // lot A-5a-3 (correction) : acquisitions retirées de base-fin ; rendues depuis fin_lmnp (compta/preuves/acquisitions.js)
  assert.equal(f.acquisitions, undefined);
  assert.equal(c.nombre, d.etat.get(`base-liasse:${an}`).fin_lmnp.acquisitions.acquisitions.length);
  assert.equal(c.compte_fin.egales, IMMOS.lignes.length);
  const av = d.etat.get(`base-liasse:${an}`).fin_lmnp.charges_avance;
  assert.deepEqual([av.erreur, av.a_part.map((x) => [x.cle, x.periode])], [undefined, [['p1#1', { du: `${an}-05-01`, au: `${an + 1}-04-30` }]]]);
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

test('lot 25 : compte sans sous-total imprimé signalé', () => {
  const r = finAnnee({ ...base, immos: { ...I, sousTotaux: { 213000: I.sousTotaux['213000'] } } });
  const s = r.sousTotaux.find((x) => x.compte === '218400');
  assert.equal(s.egal, false); assert.match(s.cause, /aucun sous-total/);
});


test('lot 25 (lot A-5a-3, correction) : acquisitions de l’exercice retirées de finAnnee : une seule source, compta/preuves/acquisitions.js', () => {
  const r = finAnnee(base);
  assert.equal(r.acquisitions, undefined); assert.equal(r.compte.acquisitions, undefined);
  assert.doesNotMatch(JSON.stringify(r), /prouvee/);
});
