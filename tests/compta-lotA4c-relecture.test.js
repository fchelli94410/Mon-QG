// Lot A-4c, correction de la 1re relecture (22/12/2026) : G1 ligne de capitalisation LCL : intérêts et frais nuls exigés (sinon
// double compte des intérêts) ; M1 attestation en contrôle à 0 refusée, dette au 31/12 « à prouver par la banque » (raison en liste
// fermée de config) ; M2 case 156 : raison écrite affichée seulement si l'écart est du sens écrit et dans la borne de l'arrondi qui
// le justifie ; M3/M4 textes de config ; FAIBLE : raccord d'un tableau à capital 0 en 1re ligne seulement à date consécutive.
// Données fictives (aucun montant réel : dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as B from '../compta/preuves/prets-bilan.js';
import * as I from '../compta/preuves/prets-interets.js';
const { lireEcheances, controlePrets } = B, { interetsTableau, controleInterets } = I;
// exports ajoutés par la correction : lus par l'espace de noms (chaque test échoue seul avant le code)
const NATURES_ECART = /** @type {any} */ (B).NATURES_ECART, RAISONS_DETTE = /** @type {any} */ (I).RAISONS_DETTE || [];
const req = createRequire(import.meta.url);

const lcl = (/** @type {string} */ d, /** @type {string[]} */ c, debut = 'ECH') => `${debut} ${d}   ${c.map((x) => x.padStart(12)).join('    ')}`;
const CAPL = lcl('07/03/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 030,00', '0,00', '1 030,00']); // inventé
const FRANCHISE = [
  'MONTANT TOTAL DEBLOQUE : EUR 1 000,00', 'MONTANT DES INTERETS CAPITALISES AU COURS DE LA FRANCHISE : EUR 30,00', // inventé
  lcl('05/11/2029', ['0,00', '0,00', '0,00', '0,00', '0,00', '1 000,00', '0,00', '1 000,00'], 'DBL'), // inventé
  lcl('07/01/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 000,00', '10,00', '1 010,00']), // inventé
  lcl('07/02/2030', ['0,00', '0,00', '1,00', '0,00', '1,00', '1 000,00', '20,00', '1 020,00']), // inventé
  CAPL,
  lcl('07/04/2030', ['90,00', '10,00', '1,00', '0,00', '101,00', '940,00', '0,00', '940,00']), // inventé
  lcl('07/01/2031', ['91,00', '9,00', '1,00', '0,00', '101,00', '849,00', '0,00', '849,00']), // inventé
].join('\n');

test('G1 : ligne de capitalisation avec intérêts ou frais non nuls = illisible (jamais intérêts + capitalisés) ; assurance permise', () => {
  assert.equal(/** @type {any} */ (lireEcheances(FRANCHISE, 'lcl')).ok, true, 'assurance non nulle, intérêts et frais nuls : lue');
  const avec = (/** @type {string[]} */ c) => /** @type {any} */ (lireEcheances(FRANCHISE.replace(CAPL, lcl('07/03/2030', c)), 'lcl'));
  const i = avec(['0,00', '10,00', '1,00', '0,00', '11,00', '1 030,00', '0,00', '1 030,00']); // inventé
  assert.equal(i.ok, false, 'intérêts 10,00 sur la ligne de capitalisation'); assert.match(i.raison, /2030-03-07/);
  assert.equal(avec(['0,00', '0,00', '1,00', '5,00', '6,00', '1 030,00', '0,00', '1 030,00']).ok, false, 'frais 5,00'); // inventé
});

const LIB = 'int[ée]r[êe]ts', LIBM = 'la somme de';
const ATT = (/** @type {string} */ m) => ['Attestation', ' Au titre des intérêts du prêt pour la période de janvier 2031 à décembre 2031 ;', '', `       la somme de : ${m} €`].join('\n');
const bred = (/** @type {string} */ n, /** @type {string} */ d, /** @type {string[]} */ c) => `${n.padEnd(5)}${d}   ${c.map((x) => x.padStart(14)).join('    ')}`;
const BRED = [
  'Montant         :         1 000,00 EUR', '              Montant de l\'échéance : 102,00 EUR', // inventé
  bred('1', '05/11/2030', ['90,00', '2,00', '0,00', '10,00', '0,00', '0,00', '910,00', '18,00']), // inventé
  bred('2', '05/01/2031', ['91,00', '2,00', '0,00', '9,00', '0,00', '0,00', '819,00', '16,00']), // inventé
  bred('3', '05/12/2031', ['92,00', '2,00', '0,00', '8,00', '0,00', '0,00', '727,00', '14,00']), // inventé
  bred('4', '05/01/2032', ['93,00', '2,00', '0,00', '7,00', '0,00', '0,00', '634,00', '12,00']), // inventé
].join('\n');
const ES = (/** @type {string} */ m) => ({
  an: 2031, prets: [{ id: 'p-s', comptes: [], refFec: 'VILLE S' }], fec: [], quotesParts: { q: { taux: 1, source: 'pièce fictive' } },
  tableaux: [{ pret: 'p-s-tab', pretDe: 'p-s', lecteur: 'bred', item: 'tab', quotePart: 'q' },
    { pret: 'p-s', lecteur: 'attestation-interets', role: 'controle', fichier: 'att', libelle_interets: LIB, libelle_montant: LIBM, quotePart: 'q' }],
  lus: { 'p-s-tab': { fichier: 'tab', texte: BRED }, 'p-s': { fichier: 'att', texte: ATT(m), ocr: { relues: 0, nonLues: 0 } } },
});

test('M1 : attestation en contrôle à 0,00 = illisible ; dette au 31/12 « à prouver par la banque », intérêts seuls', () => {
  const z = controleInterets(ES('0,00')).prets[0];
  assert.equal(z.statut, 'illisible'); assert.match(z.cause, /nul/);
  const p = controleInterets(ES('9,00')).prets[0]; // janvier versé, décembre en dette // inventé
  assert.equal(p.attestation.verse, 900); // inventé
  assert.equal(p.dette_31_12.interets, 800); assert.equal(p.dette_31_12.statut, 'a-prouver'); // inventé
  assert.ok(RAISONS_DETTE.includes(p.dette_31_12.raison));
  assert.match(p.dette_31_12.texte, /à prouver par la banque/); assert.match(p.dette_31_12.texte, /intérêts seuls/);
  const cfg = req('../config/liasses-deposees.json').raisons_prets || {};
  for (const r of RAISONS_DETTE) assert.equal(typeof cfg[r], 'string', `raison ${r} écrite en config`);
});

test('M2 : case 156 : raison écrite affichée seulement dans le sens écrit et dans la borne de l’arrondi qui la justifie', () => {
  assert.deepEqual(NATURES_ECART, ['arrondi']);
  const T = [lcl('13/11/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '100 090,00', '0,00', '100 090,00']), lcl('13/12/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '100 000,00', '0,00', '100 000,00']), lcl('13/01/2031', ['90,00', '10,00', '0,00', '0,00', '100,00', '99 910,00', '0,00', '99 910,00'])].join('\n'); // inventé
  const t = { pret: 'p', lecteur: 'lcl', item: 'f', quotePart: 'q', raison_ecart: 'vient de l’arrondi du taux', sens_ecart: 'tableau>fec', nature_ecart: 'arrondi' };
  const c = (/** @type {number} */ solde, x = {}) => controlePrets({ an: 2030, prets: [{ id: 'p', comptes: ['164990'] }], lus: { p: { fichier: 'f', texte: T } }, quotesParts: { q: { taux: 0.2794, source: 'pièce fictive' } }, tableaux: [{ ...t, ...x }], soldes: { 164990: solde } })[0];
  // restant 100 000,00 × 27,94 % = 27 940,00 ; borne = 100 000,00 × 0,00005 (demi-unité du taux écrit) + 0,50 (FEC à l'euro) + 0,01 = 5,51 // inventé
  const ok = c(2793600); assert.equal(ok.ecart, 400); assert.equal(ok.statut, 'a-prouver'); assert.match(ok.cause, /arrondi du taux/); // inventé
  for (const [solde, x, motif] of /** @type {[number, any, RegExp][]} */ ([
    [2793000, {}, /borne/], // 10,00 > 5,51 // inventé
    [2794500, {}, /sens contraire/], // inventé
    [2793650, {}, /euro/], // solde du FEC non arrondi à l'euro // inventé
    [2793600, { sens_ecart: undefined }, /sens attendu/], // inventé
    [2793600, { nature_ecart: 'autre' }, /nature/], // inventé
  ])) {
    const r = c(solde, x);
    assert.equal(r.statut, 'a-prouver'); assert.doesNotMatch(r.cause, /arrondi du taux/, `${solde} ${JSON.stringify(x)}`); assert.match(r.cause, motif);
  }
  assert.equal(c(2794000).statut, 'prouvee'); // inventé
});

const AVANT = [lcl('07/05/2031', ['90,00', '10,00', '1,00', '0,00', '101,00', '610,00', '0,00', '610,00']), lcl('07/06/2031', ['90,00', '10,00', '1,00', '0,00', '101,00', '520,00', '0,00', '520,00'])].join('\n'); // inventé
const moins80 = (/** @type {string} */ r) => (Number(r.replace(/ /g, '').replace(',', '.')) - 80).toFixed(2).replace('.', ',');
const REPORT = (/** @type {string} */ d, k = '0,00', r = '520,00') => [
  lcl(d, [k, '0,00', '1,00', '0,00', (Number(k.replace(',', '.')) + 1).toFixed(2).replace('.', ','), r, '5,00', (Number(r.replace(/ /g, '').replace(',', '.')) + 5).toFixed(2).replace('.', ',')], '062'), // inventé
  lcl('07/01/2032', ['80,00', '5,00', '1,00', '0,00', '86,00', moins80(r), '0,00', moins80(r)], '063'), // inventé
].join('\n');

test('FAIBLE : 1re ligne à capital 0 raccordée au tableau d’avant seulement si elle tombe le mois suivant sa dernière échéance', () => {
  const p = { du: '2031-07-01' }, av = { crd: 52000, differes: 0, date: '2031-06-07' }; // inventé
  assert.equal(/** @type {any} */ (interetsTableau(REPORT('07/07/2031'), 'lcl', 2031, p, av)).ok, true);
  assert.match(/** @type {any} */ (interetsTableau(REPORT('07/09/2031'), 'lcl', 2031, p, av)).raison, /mois suivant/);
  assert.match(/** @type {any} */ (interetsTableau(REPORT('07/07/2031'), 'lcl', 2031, p, { crd: 52000, differes: 0 })).raison, /mois suivant/);
  // capital amorti sur la 1re ligne : restant = précédent − capital suffit (date libre) // inventé
  assert.equal(/** @type {any} */ (interetsTableau(REPORT('07/09/2031', '10,00', '510,00'), 'lcl', 2031, p, av)).ok, true);
  // contrôle de bout en bout : le tableau précédent transmet la date de sa dernière échéance retenue
  const tableaux = [{ pret: 'a', pretDe: 'x', lecteur: 'lcl', item: 'a', periode: { au: '2031-06-30' } }, { pret: 'b', pretDe: 'x', lecteur: 'lcl', item: 'b', periode: p }];
  const e = (/** @type {string} */ d) => controleInterets({ an: 2031, prets: [{ id: 'x', comptes: [] }], tableaux, quotesParts: {}, fec: [], lus: { a: { fichier: 'a', texte: [lcl('07/12/2030', ['90,00', '10,00', '1,00', '0,00', '101,00', '700,00', '0,00', '700,00']), AVANT].join('\n') }, b: { fichier: 'b', texte: REPORT(d) } } }).prets[0];
  assert.notEqual(e('07/07/2031').statut, 'illisible', e('07/07/2031').cause); assert.equal(e('07/08/2031').statut, 'illisible'); assert.match(e('07/08/2031').cause, /mois suivant/);
});

test('M3/M4 : textes de config : taux de Montévrain sans « même taux que le cabinet » ; aucun chemin de dossier pour le tableau BRED', () => {
  const q = req('../config/classement.json').quotesParts['montevrain-pret'];
  assert.doesNotMatch(q.source, /même taux que le cabinet|vérifié au centime/);
  assert.match(q.source, /arrondi/);
  const lia = req('../config/liasses-deposees.json').lmnp['2025'];
  const b = lia.prets.find((/** @type {any} */ x) => x.pret === 'saint-maurice-bred-2022');
  assert.ok(b.item && !b.fichier); assert.doesNotMatch(JSON.stringify(b), /Finances|Archives|contrat de pret|\/BRED\//);
  const m = lia.prets.find((/** @type {any} */ x) => x.pret === 'montevrain-lcl-nouveau');
  assert.equal(m.sens_ecart, 'tableau<fec'); assert.equal(m.nature_ecart, 'arrondi'); // lot A-19b : part exacte, seul reste l'arrondi à l'euro du cabinet (FEC au-dessus)
});
