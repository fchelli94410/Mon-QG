// Lot A-4c (22/12/2026, feuille de route LMNP 2025, actions 19 et 20) : (1) tableau LCL : capitalisation des intérêts différés de la
// franchise (hausse du restant = montant capitalisé imprimé en tête, une seule fois), intérêts capitalisés comptés en charge ;
// (2) 1re ligne d'un tableau qui suit un autre tableau du même prêt contrôlée par le restant de la dernière échéance du précédent ;
// (3) attestation : montant lu sur la 1re ligne non vide après le libellé, seulement derrière le libellé du montant déclaré ;
// (4) tableau BRED (nouvelle mise en page « bred ») et attestation en CONTRÔLE (jamais additionnée) : échéances de l'exercice non
// versées au 31/12 = dette ; (5) case 156 : écart avec une raison écrite sans pièce = « a-prouver » avec la raison.
// Données fictives (aucun montant réel : dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lireEcheances, lireCapitalRestant, controlePrets, LECTEURS } from '../compta/preuves/prets-bilan.js';
import { interetsTableau, lireAttestationInterets, controleInterets, LECTEURS_ATTESTATION } from '../compta/preuves/prets-interets.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
const req = createRequire(import.meta.url);

const lcl = (/** @type {string} */ d, /** @type {string[]} */ c, debut = 'ECH') => `${debut} ${d}   ${c.map((x) => x.padStart(12)).join('    ')}`;
const CAP = 'MONTANT DES INTERETS CAPITALISES AU COURS DE LA FRANCHISE : EUR 30,00'; // inventé
// franchise : intérêts différés qui montent, puis capitalisation (restant + 30,00, différés remis à 0), puis amortissement // inventé
const FRANCHISE = [
  'MONTANT TOTAL DEBLOQUE : EUR 1 000,00', CAP, // inventé
  lcl('05/11/2029', ['0,00', '0,00', '0,00', '0,00', '0,00', '1 000,00', '0,00', '1 000,00'], 'DBL'), // inventé
  lcl('07/12/2029', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 000,00', '0,00', '1 000,00']), // inventé
  lcl('07/01/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 000,00', '10,00', '1 010,00']), // inventé
  lcl('07/02/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 000,00', '20,00', '1 020,00']), // inventé
  lcl('07/03/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 030,00', '0,00', '1 030,00']), // capitalisation // inventé
  lcl('07/04/2030', ['90,00', '10,00', '1,00', '0,00', '101,00', '940,00', '0,00', '940,00']), // inventé
  lcl('07/01/2031', ['91,00', '9,00', '1,00', '0,00', '101,00', '849,00', '0,00', '849,00']), // inventé
].join('\n');

test('LCL : capitalisation des différés lue (hausse = montant imprimé en tête) et comptée en charge de l’exercice', () => {
  const r = /** @type {any} */ (lireEcheances(FRANCHISE, 'lcl'));
  assert.equal(r.ok, true, r.raison);
  const c = r.lignes.find((/** @type {any} */ x) => x.date === '2030-03-07');
  assert.equal(c.capitalises, 3000); assert.equal(c.differes, 0); assert.equal(c.crd, 103000); // inventé
  // intérêts 2030 = différés courus de janvier et février (20,00) + 10,00 du mois de mars capitalisés + 10,00 d'avril = 40,00 // inventé
  const i = /** @type {any} */ (interetsTableau(FRANCHISE, 'lcl', 2030));
  assert.equal(i.ok, true, i.raison); assert.equal(i.interets, 4000); assert.equal(i.capital, 9000); // inventé
  assert.equal(/** @type {any} */ (lireCapitalRestant(FRANCHISE, 'lcl', 2030)).crd, 94000); // inventé
});

test('LCL : capitalisation sans montant imprimé, d’un autre montant, deux fois, ou sans différés dus = illisible', () => {
  const r = (/** @type {string} */ t) => /** @type {any} */ (lireEcheances(t, 'lcl'));
  assert.match(r(FRANCHISE.replace(CAP + '\n', '')).raison, /restant ≠ précédent − amortissement/);
  assert.match(r(FRANCHISE.replace('EUR 30,00', 'EUR 29,99')).raison, /restant ≠ précédent − amortissement/); // inventé
  const deux = FRANCHISE.replace(lcl('07/04/2030', ['90,00', '10,00', '1,00', '0,00', '101,00', '940,00', '0,00', '940,00']), // inventé
    [lcl('07/04/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 030,00', '30,00', '1 060,00']), lcl('07/05/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 060,00', '0,00', '1 060,00'])].join('\n')); // inventé
  assert.match(r(deux).raison, /2030-05-07.*restant ≠ précédent − amortissement/, 'une seule capitalisation par tableau');
  const sansDiff = FRANCHISE.replace(lcl('07/02/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 000,00', '20,00', '1 020,00']), lcl('07/02/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 000,00', '0,00', '1 000,00'])); // inventé
  assert.equal(r(sansDiff).ok, false, 'différés remis à 0 sans être dus juste avant');
  // capitalisation avec un amortissement : jamais
  assert.equal(r(FRANCHISE.replace(lcl('07/03/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 030,00', '0,00', '1 030,00']), lcl('07/03/2030', ['1,00', '0,00', '1,00', '0,00', '2,00', '1 030,00', '0,00', '1 030,00']))).ok, false); // inventé
});

// tableau après report : commence par une échéance de l'exercice, sans déblocage ni échéance avant
const AVANT = [
  lcl('07/12/2030', ['90,00', '10,00', '1,00', '0,00', '101,00', '700,00', '0,00', '700,00']), // inventé
  lcl('07/05/2031', ['90,00', '10,00', '1,00', '0,00', '101,00', '610,00', '0,00', '610,00']), // inventé
  lcl('07/06/2031', ['90,00', '10,00', '1,00', '0,00', '101,00', '520,00', '0,00', '520,00']), // inventé
  lcl('07/07/2031', ['90,00', '10,00', '1,00', '0,00', '101,00', '430,00', '0,00', '430,00']), // inventé
].join('\n');
const REPORT = [
  lcl('07/07/2031', ['0,00', '0,00', '1,00', '0,00', '1,00', '520,00', '5,00', '525,00'], '062'), // inventé
  lcl('07/08/2031', ['80,00', '10,00', '1,00', '0,00', '91,00', '440,00', '0,00', '440,00'], '063'), // inventé
  lcl('07/01/2032', ['80,00', '5,00', '1,00', '0,00', '86,00', '360,00', '0,00', '360,00'], '064'), // inventé
].join('\n');

test('tableau qui suit un autre : 1re ligne contrôlée par le restant de la dernière échéance du précédent, sinon illisible', () => {
  const p = { du: '2031-07-01' };
  assert.match(/** @type {any} */ (interetsTableau(REPORT, 'lcl', 2031, p)).raison, /sans restant contrôlé/, 'sans tableau d’avant : comme avant');
  const ok = /** @type {any} */ (interetsTableau(REPORT, 'lcl', 2031, p, { crd: 52000, differes: 0, date: '2031-06-07' })); // inventé
  // 0 (juillet, 5,00 différés) + 10,00 en août (dont les 5,00 différés payés) ; différés dus au 31/12 : 0 // inventé
  assert.equal(ok.ok, true, ok.raison); assert.equal(ok.interets, 1000); assert.equal(ok.capital, 8000); // inventé
  assert.match(/** @type {any} */ (interetsTableau(REPORT, 'lcl', 2031, p, { crd: 51999, differes: 0, date: '2031-06-07' })).raison, /tableau d’avant/); // inventé
  const prets = [{ id: 'p-r', comptes: ['164900'], refFec: 'VILLE R' }];
  const tableaux = [
    { pret: 'p-r-1', pretDe: 'p-r', lecteur: 'lcl', item: 'r1', periode: { au: '2031-06-30' } },
    { pret: 'p-r-2', pretDe: 'p-r', lecteur: 'lcl', item: 'r2', periode: { du: '2031-07-01' } },
  ];
  const lus = { 'p-r-1': { fichier: 'r1', texte: AVANT, sha256: '1' }, 'p-r-2': { fichier: 'r2', texte: REPORT, sha256: '2' } };
  const fec = [{ cle: 'r', journal: 'OD', ecriture: '1', date: '2031-12-31', compte: '661100', libelle: 'INTERETS VILLE R', debit: 3000, credit: 0 }]; // inventé
  const c = controleInterets({ an: 2031, prets, tableaux, lus, quotesParts: {}, fec }).prets[0];
  // 2031 : 10,00 + 10,00 (mai, juin) puis 0 + 10,00 (août) = 30,00 // inventé
  assert.equal(c.statut, 'prouvee', c.cause); assert.equal(c.tableau, 3000); // inventé
  const l1 = lcl('07/07/2031', ['0,00', '0,00', '1,00', '0,00', '1,00', '521,00', '5,00', '526,00'], '062'); // inventé
  const casse = { ...lus, 'p-r-2': { ...lus['p-r-2'], texte: [l1, ...REPORT.split('\n').slice(1)].join('\n') } };
  assert.equal(controleInterets({ an: 2031, prets, tableaux, lus: casse, quotesParts: {}, fec }).prets[0].statut, 'illisible');
});

const LIB = 'int[ée]r[êe]ts', LIBM = 'la somme de';
const ATT2 = ['Attestation', ' Au titre des intérêts du prêt pour la période de janvier 2031 à décembre 2031 ;', '', '       la somme de : 1 234,56 €', 'Fait le 01/02/2032'].join('\n'); // inventé

test('attestation : montant sur la 1re ligne non vide après le libellé, seulement derrière le libellé du montant déclaré', () => {
  assert.deepEqual(lireAttestationInterets({ texte: ATT2 }, 2031, LIB, LIBM), { ok: true, interets: 123456 }); // inventé
  const r = (/** @type {string} */ t, m = LIBM) => /** @type {any} */ (lireAttestationInterets({ texte: t }, 2031, LIB, m));
  assert.match(r(ATT2, '').raison, /aucun montant après le libellé/, 'libellé du montant non déclaré : comme avant');
  assert.match(r(ATT2.replace('la somme de', 'soit')).raison, /aucun montant après le libellé/);
  assert.match(r(ATT2.replace('\n\n', '\nAutre ligne\n')).raison, /aucun montant après le libellé/, 'ligne non vide entre les deux : jamais sautée');
  assert.match(r(ATT2.replace('1 234,56 €', '1 234,56 € et 2,00 €')).raison, /plusieurs montants/); // inventé
  assert.match(r(ATT2.replace('la somme de : 1 234,56 €', 'la somme de : ')).raison, /aucun montant après le libellé/); // inventé
});

const bred = (/** @type {string} */ n, /** @type {string} */ d, /** @type {string[]} */ c) => `${n.padEnd(5)}${d}   ${c.map((x) => x.padStart(14)).join('    ')}`;
const BRED = [
  'Montant         :         1 000,00 EUR', // inventé
  '              Montant de l\'échéance : 102,00 EUR', // inventé
  bred('1', '05/11/2030', ['90,00', '2,00', '0,00', '10,00', '0,00', '0,00', '910,00', '18,00']), // inventé
  bred('2', '05/12/2030', ['91,00', '2,00', '0,00', '9,00', '0,00', '0,00', '819,00', '16,00']), // inventé
  bred('3', '05/01/2031', ['92,00', '2,00', '0,00', '8,00', '0,00', '0,00', '727,00', '14,00']), // inventé
  bred('4', '05/11/2031', ['93,00', '2,00', '0,00', '7,00', '0,00', '0,00', '634,00', '12,00']), // inventé
  bred('5', '05/12/2031', ['94,00', '2,00', '0,00', '6,00', '0,00', '0,00', '540,00', '10,00']), // inventé
  bred('6', '05/01/2032', ['95,00', '2,00', '0,00', '5,00', '0,00', '0,00', '445,00', '8,00']), // inventé
].join('\n');

test('tableau BRED : lignes contrôlées (restant, charges restantes, montant de l’échéance imprimé), intérêts de l’échéance seuls', () => {
  assert.ok(LECTEURS.includes('bred'));
  const r = /** @type {any} */ (lireEcheances(BRED, 'bred'));
  assert.equal(r.ok, true, r.raison); assert.equal(r.lignes.length, 6); assert.equal(r.premierControle, true);
  const i = /** @type {any} */ (interetsTableau(BRED, 'bred', 2031));
  assert.equal(i.interets, 2100); assert.equal(i.capital, 27900); // inventé : 8 + 7 + 6 ; franchise amortie jamais comptée
  assert.equal(/** @type {any} */ (lireCapitalRestant(BRED, 'bred', 2031)).crd, 54000); // inventé
  const k = (/** @type {string} */ t) => /** @type {any} */ (lireEcheances(t, 'bred'));
  assert.match(k(BRED.replace('819,00', '820,00')).raison, /restant/); // inventé
  assert.match(k(BRED.replace('16,00', '17,00')).raison, /charges restantes/); // inventé
  assert.match(k(BRED.replace('102,00 EUR', '101,00 EUR')).raison, /montant de l’échéance/); // inventé
  assert.match(k(BRED.split('\n').filter((l) => !/Montant de l/.test(l)).join('\n')).raison, /montant de l’échéance/);
  const ap = BRED.replace(bred('2', '05/12/2030', ['91,00', '2,00', '0,00', '9,00', '0,00', '0,00', '819,00', '16,00']), bred('2', '05/12/2030', ['91,00', '2,00', '1,00', '8,00', '0,00', '0,00', '819,00', '15,00'])); // inventé
  assert.match(k(ap).raison, /intérêts à percevoir/);
  assert.match(k(BRED.replace('Montant         :         1 000,00 EUR', 'x')).raison, /montant du prêt/); // inventé
});

const PRETS_S = [{ id: 'p-s', comptes: [], refFec: 'VILLE S' }];
const T_TAB = { pret: 'p-s-tab', pretDe: 'p-s', lecteur: 'bred', item: 'tab', quotePart: 'q-s' };
const ATT_S = ATT2.replace('1 234,56', '15,00'); // 8 + 7 (échéances de janvier et novembre) // inventé
const T_ATT = { pret: 'p-s', lecteur: 'attestation-interets', role: 'controle', fichier: 'd/att.pdf', libelle_interets: LIB, libelle_montant: LIBM, quotePart: 'q-s' };
const LUS_S = { 'p-s-tab': { fichier: 'tab', texte: BRED, sha256: 't' }, 'p-s': { fichier: 'd/att.pdf', texte: ATT_S, sha256: 'a', ocr: { relues: 0, nonLues: 0 } } };
const FEC_S = [{ cle: 's1', journal: 'OD', ecriture: '1', date: '2031-12-31', compte: '661100', libelle: 'INTERETS VILLE S', debit: 700, credit: 0 }]; // inventé
const ES = { an: 2031, prets: PRETS_S, tableaux: [T_TAB, T_ATT], lus: LUS_S, fec: FEC_S };

test('BRED + attestation en contrôle : intérêts de l’exercice lus sur le tableau, échéances non versées au 31/12 = dette', () => {
  const p = controleInterets({ ...ES, quotesParts: { 'q-s': { taux: null, raison: 'part louée à prouver' } } }).prets[0];
  assert.equal(p.statut, 'a-prouver'); assert.match(p.cause, /quote-part/);
  assert.equal(p.tableau, null, 'part du bien jamais déduite');
  assert.equal(p.interets_banque, 2100, 'prêt entier : échéances de l’exercice'); // inventé
  assert.equal(p.attestation.verse, 1500); assert.equal(p.attestation.statut, 'lu'); // inventé
  assert.deepEqual(p.dette_31_12.echeances, [{ date: '2031-12-05', interets: 600 }]); assert.equal(p.dette_31_12.interets, 600); // inventé
  assert.equal(p.dette_31_12.statut, 'a-prouver'); // correction de la 1re relecture (M1) : impayé à prouver par la banque
  const ok = controleInterets({ ...ES, quotesParts: { 'q-s': { taux: 1 / 3, source: 'pièce fictive' } } }).prets[0];
  assert.equal(ok.statut, 'prouvee', ok.cause); assert.equal(ok.tableau, 700); assert.equal(ok.dette_31_12.interets, 600); // inventé
  // attestation qui ne tombe sur aucune suite d'échéances de l'exercice : illisible
  const faux = controleInterets({ ...ES, quotesParts: { 'q-s': { taux: 1 / 3, source: 'pièce fictive' } }, lus: { ...LUS_S, 'p-s': { ...LUS_S['p-s'], texte: ATT2.replace('1 234,56', '14,00') } } }).prets[0]; // inventé
  assert.equal(faux.statut, 'illisible'); assert.match(faux.cause, /attestation/);
  // attestation illisible : le prêt l'est aussi
  assert.equal(controleInterets({ ...ES, quotesParts: {}, lus: { ...LUS_S, 'p-s': { ...LUS_S['p-s'], texte: '' } } }).prets[0].statut, 'illisible');
  // attestation sans rôle « controle » à côté d'un tableau : jamais additionnés (comme avant)
  const mele = controleInterets({ ...ES, quotesParts: {}, tableaux: [T_TAB, { ...T_ATT, role: undefined }] }).prets[0];
  assert.equal(mele.statut, 'illisible'); assert.match(mele.cause, /attestation/);
  // attestation en contrôle sans tableau : rien à contrôler
  assert.equal(controleInterets({ ...ES, quotesParts: {}, tableaux: [T_ATT] }).prets[0].statut, 'illisible');
});

test('case 156 : raison écrite sans sens ni nature, écart hors borne : « a-prouver » sans la raison ; écart nul : prouvée', () => {
  const T = [lcl('13/11/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '590,00', '0,00', '590,00']), lcl('13/12/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '500,00', '0,00', '500,00']), lcl('13/01/2031', ['90,00', '10,00', '0,00', '0,00', '100,00', '410,00', '0,00', '410,00'])].join('\n'); // inventé
  const e = { an: 2030, prets: [{ id: 'p', comptes: ['164990'] }], lus: { p: { fichier: 'f', texte: T, sha256: 'x' } }, quotesParts: {} };
  const t = { pret: 'p', lecteur: 'lcl', item: 'f', raison_ecart: 'taux arrondi dans la config' };
  const a = controlePrets({ ...e, tableaux: [t], soldes: { 164990: 49000 } })[0]; // inventé
  assert.equal(a.statut, 'a-prouver'); assert.doesNotMatch(a.cause, /taux arrondi/); assert.equal(a.ecart, 1000); // inventé (relecture M2 : raison non justifiée)
  assert.equal(controlePrets({ ...e, tableaux: [t], soldes: { 164990: 50000 } })[0].statut, 'prouvee'); // inventé
});

test('config 2025 : Saint-Maurice lu sur le tableau BRED, attestation en contrôle ; Montévrain 156 avec sa raison ; version', () => {
  const lia = req('../config/liasses-deposees.json').lmnp['2025'];
  const sm = lia.prets.filter((/** @type {any} */ x) => x.pret === 'saint-maurice-bred' || x.pretDe === 'saint-maurice-bred');
  const tab = sm.find((/** @type {any} */ x) => x.lecteur === 'bred'), att = sm.find((/** @type {any} */ x) => LECTEURS_ATTESTATION.includes(x.lecteur));
  assert.ok(tab && tab.item && !tab.fichier, 'tableau BRED déclaré par son identifiant OneDrive');
  assert.ok(att && att.role === 'controle' && att.libelle_montant);
  assert.equal(sm.length, 2);
  const nv = lia.prets.find((/** @type {any} */ x) => x.pret === 'montevrain-lcl-nouveau');
  assert.ok(nv.raison_ecart && !nv.cause_ecart, '156 Montévrain : raison écrite, pas « a-corriger »');
  for (const t of lia.prets) assert.doesNotMatch(JSON.stringify(t), /\d+,\d\d/, `aucun montant en config (${t.pret})`);
  assert.equal(VERSION_LIASSE, 'liasse-10'); // lot AOUV (liasse-7 : lot A-19b ; liasse-6 : action 27)
});
