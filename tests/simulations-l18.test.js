// D96 / L18 (point 5, Franck 13/12/2026) : simulations micro-BIC contre réel, plus-value à la vente (LMNP et LMP), CFE.
// Tests écrits avant le code de l'écran (D65) ; cas calculés à la main, règles de config/fiscalite.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { FISCALITE, LMNP } from '../api/_config.js';
import { simulationMicro, cfeAnnee, departPlusValue } from '../api/_simulations.js';
import { testVraisLmnp } from './aide-reglages-prives.js';

const require = createRequire(import.meta.url);
require('../public/compta-simul.js');
const S = globalThis.ComptaSimul;
const PV = FISCALITE.plusValueImmo, MB = FISCALITE.microBIC, SEPT = FISCALITE.lmp151septies;

test('L18 : règles présentes avec leur source et leur date de contrôle', () => {
  for (const r of [PV, MB, SEPT]) { assert.ok(r && r.source && r.verifieLe, 'règle sourcée'); assert.ok(Array.isArray(r.annees)); }
  assert.deepEqual(MB.parAnnee['2025'], { plafond: 77700, plafondNonClasse: 15000 });
  assert.equal(MB.parAnnee['2026'].plafond, 83600);
  assert.equal(PV.tauxIR, 0.19); assert.equal(PV.tauxPS, 0.172);
  for (const b of LMNP.biens.filter((x) => x.type === 'bien')) assert.ok(b.micro && ['longue', 'tourisme'].includes(b.micro.type) && b.micro.source, `${b.nom} : type de location sourcé`);
});

// Recettes 2025 du registre (tests/d72-2025-bloquant.test.js, FIGE.biens), en centimes
const BIENS25 = [['Le Havre', 565197], ['Montévrain', 824921], ['Saint-Maurice', 2380200], ['Arles', 480235], ['Courbevoie', 2389332]];
const ch25 = { an: 2025, biens: BIENS25.map(([nom, recettes]) => ({ nom, recettes, lignesCharges: [] })), fiscal: { imposable: 0, reportsFin: { ard: 2336100, deficits: 2193700 } } };

test('L18 micro : 2025 réel obligatoire (tourisme non classé au-dessus de 15 000 €), hypothèse classés chiffrée', () => {
  const m = simulationMicro(ch25, LMNP.biens, MB);
  assert.equal(m.recettes, 6639885);
  assert.equal(m.recettesNonClasse, 2380200 + 480235 + 2389332);
  assert.equal(m.possible, false);
  assert.match(m.raison, /non classés.*15 000 €/);
  assert.equal(m.imposableMicro, null);
  // 50 % partout, arrondi par appartement : 282599 + 412461 + 1190100 + 240118 + 1194666 = 3319944
  assert.deepEqual(m.siClasses, { possible: true, imposable: 6639885 - 3319944 });
  assert.equal(m.imposableReel, 0);
  assert.equal(m.meilleur, null, 'micro impossible : pas de « meilleur » (relecture G1)');
  assert.deepEqual(m.perdus, { ard: 2336100, deficits: 2193700 });
  assert.ok(m.aVerifier.some((x) => /classement/.test(x)), 'classement inconnu dit « à vérifier »');
  assert.ok(m.aVerifier.some((x) => /Saint-Maurice.*résidence principale/.test(x)));
});

test('L18 micro : sous les plafonds, abattement 50 % / 30 %, minimum 305 €, micro meilleur si le réel est plus haut', () => {
  const biens = [{ nom: 'A', micro: { type: 'longue' } }, { nom: 'B', micro: { type: 'tourisme', classe: false } }];
  const ch = { an: 2026, biens: [{ nom: 'A', recettes: 1000000 }, { nom: 'B', recettes: 1000000 }], fiscal: { imposable: 1500000, reportsFin: { ard: 0, deficits: 0 } } };
  const m = simulationMicro(ch, biens, MB);
  assert.equal(m.possible, true);
  assert.equal(m.imposableMicro, 2000000 - 500000 - 300000);
  assert.equal(m.meilleur, 'micro');
  assert.deepEqual(m.aVerifier, []);
  const petit = simulationMicro({ an: 2026, biens: [{ nom: 'B', recettes: 40000 }], fiscal: { imposable: 0 } }, biens, MB);
  assert.equal(petit.imposableMicro, 40000 - 30500, 'abattement minimum de 305 €');
  assert.equal(simulationMicro({ an: 2031, biens: [] }, biens, MB).erreur.includes('2031'), true, 'année sans plafond = à ajouter, jamais deviné');
  const gros = simulationMicro({ an: 2026, biens: [{ nom: 'A', recettes: 10000000 }], fiscal: { imposable: 9000000 } }, biens, MB);
  assert.equal(gros.possible, false); assert.equal(gros.meilleur, null, 'au-dessus du plafond même classé : jamais « micro plus avantageux »');
  const inconnu = simulationMicro({ an: 2026, biens: [{ nom: 'Z', recettes: 100 }] }, biens, MB);
  assert.equal(inconnu.imposableMicro, null); assert.match(inconnu.aVerifier[0], /type de location inconnu/);
});

test('L18 plus-value LMNP : cas fait à la main (7 ans, forfaits, amortissements déduits retirés du prix)', () => {
  const r = S.plusValueParticulier({ prixVente: 15000000, dateVente: '2026-12-13', prixAchat: 10000000, dateAchat: '2019-02-05', cumulDeduit: 2000000 }, PV);
  assert.equal(r.ans, 7);
  assert.deepEqual(r.fraisAchat, { montant: 750000, forfait: true });
  assert.deepEqual(r.travaux, { montant: 1500000, forfait: true });
  assert.equal(r.prixCorrige, 10250000);
  assert.equal(r.brute, 4750000);
  assert.equal(r.abattementIR, 0.12); assert.equal(r.abattementPS, 0.033);
  assert.equal(r.baseIR, 4180000); assert.equal(r.impotIR, 794200);
  assert.equal(r.basePS, 4593250); assert.equal(r.prelevements, 790039);
  assert.equal(r.surtaxe, 0);
  assert.equal(r.total, 794200 + 790039);
  // frais et travaux tapés : plus de forfait ; moins de 5 ans : pas de forfait travaux
  const t = S.plusValueParticulier({ prixVente: 15000000, dateVente: '2025-06-01', prixAchat: 10000000, dateAchat: '2021-01-01', cumulDeduit: 0, fraisAchat: 800000 }, PV);
  assert.deepEqual(t.fraisAchat, { montant: 800000, forfait: false }); assert.equal(t.travaux.montant, 0); assert.equal(t.abattementIR, 0);
});

test('L18 plus-value : abattements pour durée et taxe au-delà de 50 000 €', () => {
  assert.deepEqual(S.abattements(5, PV), { ir: 0, ps: 0 });
  assert.deepEqual(S.abattements(21, PV), { ir: 0.96, ps: 0.264 });
  assert.deepEqual(S.abattements(22, PV), { ir: 1, ps: 0.28 });
  assert.deepEqual(S.abattements(25, PV), { ir: 1, ps: 0.55 });
  assert.deepEqual(S.abattements(30, PV), { ir: 1, ps: 1 });
  assert.equal(S.surtaxe(5000000, PV), 0);
  assert.equal(S.surtaxe(5500000, PV), 85000); // 55 000 × 2 % − 5 000 × 1/20
  assert.equal(S.surtaxe(8000000, PV), 160000);
  assert.equal(S.surtaxe(30000000, PV), 1800000);
  assert.equal(S.ansPleins('2019-02-05', '2026-02-04'), 6);
  assert.equal(S.ansPleins('2019-02-05', '2026-02-05'), 7);
});

test('L18 plus-value : forfait travaux dès 5 ans et 1 jour, montants négatifs et ventes avant la règle refusés', () => {
  const base = { prixVente: 15000000, prixAchat: 10000000, dateAchat: '2019-02-05', cumulDeduit: 0 };
  assert.equal(S.plusValueParticulier({ ...base, dateVente: '2024-02-05' }, PV).manque[0].includes('ancienne règle'), true);
  const r5 = S.plusValueParticulier({ ...base, dateAchat: '2020-03-01', dateVente: '2025-03-02' }, PV);
  assert.equal(r5.ans, 5); assert.equal(r5.travaux.forfait, true);
  assert.equal(S.plusValueParticulier({ ...base, dateAchat: '2020-03-01', dateVente: '2025-03-01' }, PV).travaux.montant, 0, '5 ans pile : pas plus de 5 ans');
  assert.deepEqual(S.plusValueParticulier({ ...base, dateVente: '2026-01-01', fraisAchat: -1 }, PV).manque, ['frais d’achat négatifs']);
  assert.deepEqual(S.exonerationLMP({ debutActivite: '2027-01-01', dateVente: '2026-12-13', recettes: 1 }, SEPT).manque, ['date de vente avant le début de l’activité']);
});

test('L18 plus-value : donnée manquante = « à saisir », jamais un chiffre', () => {
  const r = S.plusValueParticulier({ prixVente: 15000000, dateVente: '2026-12-13', prixAchat: null, dateAchat: '', cumulDeduit: null }, PV);
  assert.deepEqual(r.manque, ['prix d’achat', 'date d’achat (acte)', 'amortissements déduits (suivi par appartement)']);
  assert.deepEqual(S.plusValueParticulier({ prixVente: 1, dateVente: '2026-01-01', prixAchat: 1, dateAchat: '2027-01-01', cumulDeduit: 0 }, PV).manque, ['date de vente avant la date d’achat']);
});

test('L18 LMP (151 septies) : totale sous 90 000 €, partielle jusqu’à 126 000 €, rien avant 5 ans', () => {
  assert.equal(S.exonerationLMP({ debutActivite: '2019-06-01', dateVente: '2026-12-13', recettes: 6639885 }, SEPT).part, 1);
  assert.equal(S.exonerationLMP({ debutActivite: '2019-06-01', dateVente: '2026-12-13', recettes: 10000000 }, SEPT).part, 0.7222);
  assert.equal(S.exonerationLMP({ debutActivite: '2019-06-01', dateVente: '2026-12-13', recettes: 13000000 }, SEPT).part, 0);
  assert.equal(S.exonerationLMP({ debutActivite: '2023-06-01', dateVente: '2026-12-13', recettes: 100 }, SEPT).part, 0);
  assert.deepEqual(S.exonerationLMP({ debutActivite: null, dateVente: '2026-12-13', recettes: 1 }, SEPT).manque, ['date de début de l’activité']);
});

test('L18 CFE : lue au registre (2025 : 356 € à Arles), jamais calculée', () => {
  const ch = { an: 2025, biens: [{ nom: 'Arles', lignesCharges: [{ date: '2025-12-29', objet: 'CFE 2025 LMNP', fournisseur: 'DGFiP', montant: 35600, deductible: 35600 }, { objet: 'Taxe foncière 2025', montant: 90300 }] }],
    controles: { seuils: [{ code: 'cfe_due', nom: 'CFE due' }] } };
  const c = cfeAnnee(ch);
  assert.equal(c.total, 35600); assert.equal(c.lignes.length, 1); assert.equal(c.controle.code, 'cfe_due');
  assert.equal(cfeAnnee({ an: 2026, biens: [] }).total, null);
});

testVraisLmnp('L18 départ plus-value : prix lu sur l’acte, valeur d’entrée refusée comme prix d’achat, cumul déduit du suivi', () => {
  const amort = { lignes: [{ nom: 'Arles', cumulDeduit: 1234500, cumulComplet: true }] };
  const d = departPlusValue({ an: 2025, biens: [], total: { recettes: 6639885 }, datesMiseEnLocation: { 'Le Havre': { date: '2019-06-01' }, 'Montévrain': { date: '2020-01-01' }, 'Saint-Maurice': { date: '2025-01-01' }, Arles: { date: '2019-03-01' }, Courbevoie: { date: '2022-11-01' } } }, LMNP.biens, amort, { statut: 'LMP' }, FISCALITE);
  const arles = d.biens.find((x) => x.bien === 'Arles'), sm = d.biens.find((x) => x.bien === 'Saint-Maurice');
  assert.equal(arles.prixAchat, 10590000); assert.equal(arles.cumulDeduit, 1234500); assert.equal(arles.miseEnLocation, '2019-03-01');
  assert.equal(sm.prixAchat, null); assert.match(sm.raisonPrix, /valeur d.entrée/);
  assert.equal(d.statut, 'LMP'); assert.equal(d.debutActivite, '2019-03-01'); assert.equal(d.recettesAnnee, 6639885);
  assert.ok(d.regles.particuliers && d.regles.lmp);
  assert.equal(departPlusValue({ an: 2025, biens: [], datesMiseEnLocation: { Arles: { date: '2019-03-01' } } }, LMNP.biens, amort, null, FISCALITE).debutActivite, null, 'une date manquante = début inconnu (relecture M7)');
});

test('L18 : aucune valeur de Franck dans les fichiers de calcul', () => {
  const src = fs.readFileSync(new URL('../api/_simulations.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../public/compta-simul.js', import.meta.url), 'utf8');
  for (const mot of ['Arles', 'Courbevoie', 'Saint-Maurice', 'Montévrain', 'Havre', 'Franck', '2025', '2026']) assert.ok(!src.replace(/^\/\/.*$/gm, '').includes(mot), mot);
});

test('L18 écran : bloc Simulations (micro impossible, formulaire de plus-value, CFE) et résultat de la simulation', async () => {
  require('../public/compta-ui.js'); require('../public/compta-comptable.js');
  const ui = globalThis.ComptaUI, V = globalThis.ComptaVues.comptable;
  const micro = simulationMicro(ch25, LMNP.biens, MB);
  const amort = { lignes: [{ nom: 'Arles', cumulDeduit: 1234500, cumulComplet: false, cumulDepuis: 2025 }] };
  const pv = departPlusValue({ an: 2025, biens: [], total: { recettes: 6639885 }, datesMiseEnLocation: { Arles: { date: '2019-03-01' } } }, LMNP.biens, amort, { statut: 'LMP' }, FISCALITE);
  const cfe = { an: 2025, total: 35600, lignes: [{ bien: 'Arles', date: '2025-12-29', objet: 'CFE 2025 <LMNP>' }], controle: { code: 'cfe_due', texte: 'CFE due' } };
  const h = V.parcours({ an: 2025, etapes: [], simulations: { micro, plusValue: pv, cfe } }, ui);
  assert.match(h, /Micro impossible/); assert.match(h, /Le réel s’applique/); assert.ok(!/plus avantageux/.test(h));
  assert.match(h, /<form class="sim" data-simul="lmnp\|2025">/); assert.match(h, /CFE 2025 &lt;LMNP&gt;/);
  assert.ok(!/NaN|undefined/.test(h));
  const i = pv.biens.findIndex((x) => x.bien === 'Arles');
  const r = V.resultatPV(pv, i, { prix: '150 000', vente: '2026-12-13', achat: '2019-02-05', prixAchat: '', frais: '', travaux: '' }, ui);
  assert.match(r, /À saisir ou à vérifier/); assert.match(r, /cumul lu partiel depuis 2025/); assert.ok(!/Plus-value brute/.test(r), 'cumul partiel : aucun total (relecture G3)'); assert.match(r, /date de début de l’activité/);
  const tape = V.resultatPV(pv, i, { prix: '150000', vente: '2026-12-13', achat: '2019-02-05', deduits: '10 000,50' }, ui);
  assert.match(tape, /Plus-value brute/); assert.match(tape, /10 000,50 € \(tapés\)/); assert.ok(!/au plus/.test(tape));
  const complet = departPlusValue({ an: 2025, biens: [], total: { recettes: 6639885 }, datesMiseEnLocation: {} }, LMNP.biens, { lignes: [{ nom: 'Arles', cumulDeduit: 1234500, cumulComplet: true }] }, null, FISCALITE);
  const ap = V.resultatPV(complet, i, { prix: '150000', vente: '2026-12-13', achat: '2019-02-05' }, ui);
  assert.match(ap, /Total à payer \(au plus\)/); assert.match(ap, /mobilier compris/); assert.match(ap, /date de début de l’activité/);
  assert.ok(!/NaN|undefined/.test(r));
  const vide = V.resultatPV(pv, i, { prix: '', vente: '', achat: '' }, ui);
  assert.match(vide, /À saisir ou à vérifier/);
  assert.match(V.parcours({ an: 2025, etapes: [], simulations: null }, ui), /À vérifier : registre non lu/);
});
