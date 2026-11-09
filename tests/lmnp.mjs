// Tests des règles de l'outil LMNP (sans réseau) : node tests/lmnp.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { destination, nomFichier } from '../api/_lmnp_mails.js';
import { BIENS, cases, dateDuNom, calculerChiffres, centimes, projeter } from '../api/_lmnp.js';

const doc = (bien, id) => BIENS.find((b) => b.id === bien).docs.find((d) => d.id === id);
const f = (...noms) => noms.map((nom) => ({ nom, lien: 'x' }));
const etats = (cs) => cs.map((c) => c.etat);
const AUJ = '2026-11-09';

// Dates lues dans les noms
assert.deepEqual(dateDuNom('2026-05-19 - EDF - Arles.pdf'), { an: 2026, mois: 5, jour: 19 });
assert.deepEqual(dateDuNom('2026-03 - Ohm Energie - Courbevoie.pdf'), { an: 2026, mois: 3, jour: null });
assert.deepEqual(dateDuNom('2026 - Liste depenses Arles.xlsx'), { an: 2026, mois: null, jour: null });
assert.equal(dateDuNom('courbevoie.pdf'), null);
assert.equal(dateDuNom('20261 - x'), null);

// Box RED Arles : janv.–oct. présents, novembre pas encore dû (20/11 + 7 j), décembre à venir
const red = f(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((m) => `2026-${String(m).padStart(2, '0')}-20 - RED by SFR - Box internet - 24,46 € - Arles.pdf`));
assert.deepEqual(etats(cases(doc('arles', 'box'), red, 2026, AUJ)), ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'a_venir', 'a_venir']);

// Électricité Arles : EDF tous les 2 mois puis OHM ; le relevé d'eau « pas une facture » ne compte jamais
const elec = f('2026-01-19 - EDF facture electricite - Arles.pdf', '2026-03-19 - EDF facture electricite - Arles.pdf',
  '2026-05-19 - EDF facture electricite - Arles.pdf', '2026-07 - Ohm Energie facture electricite R1 - Arles.pdf',
  '2026-08 - Ohm Energie facture electricite R2 - Arles.pdf', '2026-10 - Ohm Energie facture electricite R4 - Arles.pdf');
const ce = cases(doc('arles', 'elec'), elec, 2026, AUJ);
assert.deepEqual(ce.map((c) => c.libelle + ':' + c.etat), ['janv.:ok', 'mars:ok', 'mai:ok', 'juil.:ok', 'août:ok', 'sept.:manque', 'oct.:ok', 'nov.:a_venir', 'déc.:a_venir']);
const eau = cases(doc('arles', 'eau'), f('2026-02-28 - ACCM Eau - Relevé compteur (info, pas une facture) - Arles.msg'), 2026, AUJ);
assert.equal(eau[0].etat, 'manque');

// Booking : absence = « à vérifier » (pas de réservation possible), jamais « manquant »
const bk = cases(doc('saintmaurice', 'booking'), f('2026-02-03 - Booking - Commission janvier - 56,45 € - Saint-Maurice.pdf'), 2026, AUJ);
assert.equal(bk[0].etat, 'a_verifier');
assert.equal(bk[1].etat, 'ok');

// Cleerz : rapport et facture ne se confondent pas
const cl = f('2026-01 Rapport gestion Cleerz Courbevoie (fiche1).pdf', '2026-01 - CBV Cleerz Facture FAC-2026-02-623 (janvier).pdf', '2026-02 Facture Cleerz Courbevoie F-554.pdf');
assert.deepEqual(etats(cases(doc('courbevoie', 'rapport'), cl, 2026, AUJ)).slice(0, 2), ['ok', 'manque']);
assert.deepEqual(etats(cases(doc('courbevoie', 'facture'), cl, 2026, AUJ)).slice(0, 2), ['ok', 'ok']);

// Copro par trimestre (Saint-Maurice, ETC Gestion)
const co = f('2026-01-15 - AF T1 2026 - ETC Gestion - Saint-Maurice.pdf', '2026-04-24 - AF T2 2026 - ETC Gestion - Saint-Maurice.pdf', '2026-10-05 - AF T4 2026 - ETC Gestion - Saint-Maurice.pdf');
assert.deepEqual(etats(cases(doc('saintmaurice', 'copro'), co, 2026, AUJ)), ['ok', 'ok', 'manque', 'ok']);

// Attestation d'intérêts 2026 : attendue début 2027 → à venir
assert.equal(cases(doc('lehavre', 'pret'), [], 2026, AUJ)[0].etat, 'a_venir');
assert.equal(cases(doc('lehavre', 'pret'), f('2027-01-15 - LCL attestation intérêts 2026 - Le Havre.pdf'), 2026, '2027-03-10')[0].etat, 'ok');
assert.equal(cases(doc('lehavre', 'pret'), [], 2026, '2027-03-10')[0].etat, 'manque');

// Taxe foncière : à venir jusqu'au 31/10, manquante ensuite
assert.equal(cases(doc('lehavre', 'tf'), [], 2026, '2026-10-31')[0].etat, 'a_venir');
assert.equal(cases(doc('lehavre', 'tf'), [], 2026, AUJ)[0].etat, 'manque');
assert.equal(cases(doc('lehavre', 'tf'), f('2026-09-01 - Taxe foncière 2026 - 734 € - Le Havre.pdf'), 2026, AUJ)[0].etat, 'ok');

// ---------- Chiffres ----------
assert.equal(centimes(1234.5), 123450);
assert.equal(centimes('1 234,56 €'), 123456);
assert.equal(centimes('-13,13'), -1313);
assert.equal(centimes('abc'), null);

// Registre 2026 (copie du 09/11) : totaux identiques aux listes de dépenses par bien
const j = JSON.parse(fs.readFileSync(new URL('./registre-2026.json', import.meta.url)));
const obj = (v) => { const [h, ...l] = v; return l.map((r) => Object.fromEntries(h.map((c, i) => [c, r[i]]))); };
const ch = calculerChiffres({ charges: obj(j.Charges), recettes: obj(j.Recettes), amortissements: obj(j.Amortissements), reports: obj(j.Reports) });
const parNom = Object.fromEntries(ch.biens.map((b) => [b.nom, b]));
assert.equal(parNom['Saint-Maurice'].charges, 996553);
assert.equal(parNom.Courbevoie.charges, 1806360);
assert.equal(parNom.Arles.charges, 725147);
assert.equal(parNom['Saint-Maurice'].recettes, 2376474); // Gervais (Compté = Non) exclu
assert.equal(ch.total.avantAmort, 2708425);
assert.equal(ch.fiscal.imposable, 0);
assert.equal(ch.fiscal.reportsFin.ard, 1051075);
assert.equal(ch.fiscal.marge, 1835175);
assert.deepEqual(ch.erreurs, []);

// Cas simples : l'amortissement ne crée jamais de déficit ; déficit passé imputé en dernier
const un = (rec, chg, am, def, ard) => calculerChiffres({
  recettes: [{ Bien: 'Arles', Montant: rec, 'Compté': 'Oui' }], charges: [{ Bien: 'Arles', 'Montant TTC': chg, 'Déductible': chg, Traitement: 'Charge' }],
  amortissements: [{ Bien: 'Arles', Montant: am }], reports: [{ Nature: 'Déficits antérieurs', Montant: def }, { Nature: 'Amortissements reportés', Montant: ard }] }).fiscal;
assert.deepEqual([un(10000, 2000, 5000, 1000, 0).imposable, un(10000, 2000, 5000, 1000, 0).marge], [200000, 0]);
assert.deepEqual([un(10000, 2000, 9000, 0, 0).imposable, un(10000, 2000, 9000, 0, 0).reportsFin.ard], [0, 100000]);
assert.deepEqual([un(1000, 3000, 500, 0, 0).reportsFin.deficits, un(1000, 3000, 500, 0, 0).reportsFin.ard], [200000, 50000]);
assert.equal(un(10000, 2000, 5000, 4000, 0).imposable, 0); // 8 000 − 5 000 − 3 000 de déficit (sur 4 000)
assert.equal(un(10000, 2000, 5000, 4000, 0).reportsFin.deficits, 100000);

// Projection : rythme moyen par bien, ou montants saisis
const pr = projeter(ch, { tmi: 30 });
assert.equal(pr.biens.find((b) => b.nom === 'Le Havre').moisCouverts, 9);
assert.equal(pr.biens.find((b) => b.nom === 'Le Havre').auto.recettes, 198000); // 5 940 / 9 × 3
const zero = projeter(ch, { tmi: 30, plus: Object.fromEntries(ch.biens.map((b) => [b.nom, { recettes: 0, charges: 0 }])) });
assert.equal(zero.fiscal.imposable, ch.fiscal.imposable);
const beaucoup = projeter(ch, { tmi: 30, plus: { ...Object.fromEntries(ch.biens.map((b) => [b.nom, { recettes: 0, charges: 0 }])), Arles: { recettes: 1835175 + 100000, charges: 0 } } });
assert.equal(beaucoup.fiscal.imposable, 100000); // 1 000 € au-delà de la marge
assert.equal(beaucoup.impot.total, 30000 + 18600);

// ---------- Collecte des mails ----------
const mail = (adr, sujet, recu = '2026-11-12T09:00:00Z') => ({ from: { emailAddress: { address: adr, name: '' } }, subject: sujet, receivedDateTime: recu });
assert.equal(destination(mail('elg@pouletimmobilier.fr', 'Relevé de gérance octobre')).dossier, '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/LMNP26/Le Havre');
assert.equal(destination(mail('agence@immobaltard.com', 'CRG novembre'), 'compte 00435').bien, 'Montévrain F2 (Pinel, hors LMNP)');
assert.equal(destination(mail('agence@immobaltard.com', 'CRG novembre'), 'compte 00433').bien, 'Montévrain');
assert.equal(destination(mail('service-client@ohm-energie.com', 'Votre facture'), 'PDL 22487698879756').bien, 'Saint-Maurice');
assert.equal(destination(mail('service-client@ohm-energie.com', 'Votre facture'), 'rien').dossier.endsWith('Justificatifs à classer'), true);
assert.equal(destination(mail('contact@axa.fr', 'Votre avis d\'échéance'), 'contrat 10473214904').bien, 'Arles');
assert.equal(destination(mail('contact@axa.fr', 'Votre attestation'), 'contrat auto 999'), null); // AXA perso : ignoré
assert.equal(destination(mail('ami@gmail.com', 'Facture')), null);
assert.equal(destination(mail('csar@etcgestion.fr', 'AF T1 2027', '2027-01-15T09:00:00Z')).dossier.endsWith('LMNP27/Saint-Maurice'), true);
const nomF = nomFichier(mail('elg@pouletimmobilier.fr', 'x'), destination(mail('elg@pouletimmobilier.fr', 'x')), { nom: 'releve 10-2026.PDF' });
assert.equal(nomF, '2026-11-12 - Relevé de gérance Poulet (releve 10-2026) - Le Havre.pdf');
assert.equal(cases(doc('lehavre', 'crg'), f(nomF), 2026, '2026-12-31')[10].etat, 'ok'); // reconnu par « Ce qui manque »

console.log('OK : règles LMNP');
