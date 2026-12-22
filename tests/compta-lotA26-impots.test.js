// Lot A-26-impots (22/12/2026, action 26, case 244) : impôts et taxes de l'exercice depuis les avis et leurs débits
// (compta/preuves/impots-taxes.js). Un test par cas réel de docs/lancements/LOT-A-26-impots.json. Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { impotsTaxes, VERSION_IMPOTS } from '../compta/preuves/impots-taxes.js';

const CFG = JSON.parse(readFileSync(new URL('../config/fin-lmnp.json', import.meta.url), 'utf8')).impots_taxes;
const AN = 2031;
const cfg = { ...CFG, biens_a_part: { lots: { raison: 'plusieurs lots', part: null } } };
const biens = [{ id: 'bx', nom: 'Bien X' }, { id: 'by', nom: 'Bien Y' }];
/** @param {string} cle @param {any} [plus] */
const avis = (cle, plus = {}) => ({ cle, domaine: 'lmnp', type: 'avis-impot', bien: 'bx', numero: `N-${cle}`, date: `${AN}-08-07`, montant: 10000, montant_verifie: true, ...plus });
/** @param {string} id @param {any} [plus] */
const debit = (id, plus = {}) => ({ id, date: `${AN}-10-27`, montant: -10000, regle: 'tf', libelle: 'PRLV IMPOT TF', ...plus });
const lien = (/** @type {string} */ piece, /** @type {string[]} */ ...ls) => ({ piece, ligne: ls[0] || null, lignes: ls });
const Y = { p: avis('py', { bien: 'by', montant: 7000 }), l: debit('ly', { montant: -7000 }), k: lien('py', 'ly') }; // 2e bien, toujours prouvé
/** @param {any} [e] */
const calcul = ({ pieces = [], lignes = [], liens = [], ...plus } = {}) => impotsTaxes({ an: AN, pieces: [Y.p, ...pieces], lignes: [Y.l, ...lignes], liens: [Y.k, ...liens],
  fec: [], biens, quotePart: [], banqueComplete: true, cfg, ...plus });
const raisons = (/** @type {any} */ r) => r.a_prouver.map((/** @type {any} */ x) => x.raison);
/** la ligne refusée ne compte jamais : seul le 2e bien reste au total @param {any} r @param {string} raison */
const refusee = (r, raison) => { assert.ok(raisons(r).includes(raison), `${raison} ∈ ${raisons(r)}`); assert.equal(r.statut, 'a-prouver'); assert.equal(r.prouve_centimes, 7000); };
const simple = { pieces: [avis('p1')], lignes: [debit('l1')], liens: [lien('p1', 'l1')] };

test('taxe foncière d\'un bien loué en entier, débit égal : prouvée, case prouvée', () => {
  const r = calcul(simple);
  assert.equal(r.prouve_centimes, 17000); assert.deepEqual(r.a_prouver, []); assert.equal(r.statut, 'prouvee'); assert.equal(r.version, VERSION_IMPOTS);
});
test('cotisation foncière sans bien, lue par OCR : comptée en entier, preuve « ocr »', () => {
  const r = calcul({ pieces: [...simple.pieces, avis('pc', { bien: null, montant: 300, montant_verifie: false, montant_ocr: true })], lignes: [...simple.lignes, debit('lc', { regle: 'cfe', montant: -300 })], liens: [...simple.liens, lien('pc', 'lc')] });
  assert.equal(r.prouve_centimes, 17300); assert.equal(r.statut, 'prouvee');
  assert.equal(r.prouvees.find((/** @type {any} */ x) => x.piece === 'pc').preuve, 'ocr');
});
test('avis de plusieurs lots : à prouver sans part ; avec une fraction sourcée, part au centime', () => {
  const e = { pieces: [avis('p1', { bien: 'lots' })], lignes: [debit('l1')], liens: [lien('p1', 'l1')], biens: [{ id: 'lots', nom: 'Lots' }, biens[1]] };
  const r = calcul(e);
  refusee(r, 'part-non-prouvee'); assert.equal(r.a_prouver[0].avis, 10000);
  assert.equal(calcul({ ...e, cfg: { ...cfg, biens_a_part: { lots: { part: { num: 1, den: 3 }, source: 'pièce inventée' } } } }).prouve_centimes, 7000 + 3333);
  refusee(calcul({ ...e, cfg: { ...cfg, biens_a_part: { lots: { part: { num: 1, den: 3 } } } } }), 'part-non-prouvee'); // sans source : refusée
});
test('bien à usage mixte : à prouver, même avec une fraction ; liste absente = tous à prouver', () => {
  refusee(calcul({ ...simple, quotePart: ['Bien X'] }), 'part-non-prouvee');
  assert.equal(calcul({ ...simple, quotePart: undefined }).prouve_centimes, 0);
});
test('taxe d\'habitation : jamais comptée d\'office, avec ou sans avis', () => {
  refusee(calcul({ pieces: [avis('p1')], lignes: [debit('l1', { regle: 'th' })], liens: [lien('p1', 'l1')] }), 'occupant-a-etablir');
  refusee(calcul({ lignes: [debit('l1', { regle: 'th' })] }), 'occupant-a-etablir');
});
test('même avis rangé deux fois : compté une fois, doublon dit, l\'avis relié gagne', () => {
  const r = calcul({ ...simple, pieces: [avis('p0', { numero: 'N p1' }), avis('p1', { numero: 'N-p1' })] });
  assert.equal(r.prouve_centimes, 17000); assert.deepEqual(r.doublons, [{ piece: 'p0', de: 'p1' }]); assert.equal(r.statut, 'prouvee');
});
test('avis d\'une autre année débité dans l\'exercice : rien au total ; sans débit ici : ignoré', () => {
  refusee(calcul({ ...simple, pieces: [avis('p1', { date: `${AN - 1}-08-07` })] }), 'autre-exercice');
  assert.ok(!raisons(calcul({ ...simple, pieces: [...simple.pieces, avis('v', { date: `${AN - 1}-08-07` })] })).includes('autre-exercice'));
});
test('plusieurs débits : prouvé si la somme est égale ; majoration ou débit manquant : à prouver', () => {
  const deux = { pieces: [avis('p1')], lignes: [debit('l1', { montant: -4000 }), debit('l2', { montant: -6000 })], liens: [lien('p1', 'l1', 'l2')] };
  assert.equal(calcul(deux).prouve_centimes, 17000);
  refusee(calcul({ ...deux, lignes: [deux.lignes[0]] }), 'montant-different');
  refusee(calcul({ ...simple, lignes: [debit('l1', { montant: -11000 })] }), 'montant-different');
});
test('acompte de cotisation foncière sans avis : listé, le solde relié reste compté', () => {
  const r = calcul({ pieces: [...simple.pieces, avis('pc', { bien: null, montant: 300 })], lignes: [...simple.lignes, debit('lc', { regle: 'cfe', montant: -300 }), debit('la', { regle: 'cfe', montant: -200, date: `${AN}-06-15` })], liens: [...simple.liens, lien('pc', 'lc')] });
  assert.equal(r.prouve_centimes, 17300); assert.deepEqual(raisons(r), ['debit-sans-avis']); assert.equal(r.statut, 'a-prouver');
});
test('bien sans avis foncier : avis absent, même si un autre impôt porte ce bien', () => {
  refusee(calcul(), 'avis-absent');
  const r = calcul({ pieces: [avis('pc')], lignes: [debit('lc', { regle: 'cfe' })], liens: [lien('pc', 'lc')] });
  assert.ok(raisons(r).includes('avis-absent'));
});
test('avis d\'un autre domaine : ni au total, ni à prouver', () => {
  const r = calcul({ pieces: [...simple.pieces, avis('pp', { domaine: 'perso' })], lignes: [...simple.lignes, debit('lp')], liens: [...simple.liens, lien('pp', 'lp')] });
  assert.equal(r.prouve_centimes, 17000); assert.equal(r.statut, 'prouvee');
});
test('dégrèvement ou crédit d\'impôt local : à prouver ; crédit d\'impôt sur le revenu : ignoré', () => {
  assert.ok(raisons(calcul({ ...simple, pieces: [...simple.pieces, avis('d', { montant: -500 })] })).includes('degrevement'));
  assert.ok(raisons(calcul({ ...simple, lignes: [...simple.lignes, debit('c', { regle: null, montant: 500, libelle: 'VIR DGFIP DEGREVEMENT' })] })).includes('credit-impot'));
  assert.deepEqual(raisons(calcul({ ...simple, lignes: [...simple.lignes, debit('c', { regle: 'ir', montant: 500, libelle: 'VIR DGFIP AVANCE CREDIMPOT' })] })), []);
});
test('avis foncier sans bien ou bien inconnu ; avis impayé au 31/12', () => {
  for (const bien of [null, 'inconnu']) refusee(calcul({ ...simple, pieces: [avis('p1', { bien })] }), 'bien-non-identifie');
  const r = calcul({ pieces: [avis('p1')] });
  refusee(r, 'sans-debit'); assert.equal(r.a_prouver[0].avis, 10000);
});
test('cabinet : écriture au même montant prise une fois, autre montant nommé, à-nouveaux exclus', () => {
  const f = (/** @type {string} */ cle, /** @type {number} */ debit_, /** @type {any} */ plus = {}) => ({ cle, date: `${AN}-12-31`, journal: 'OD', compte: '635120', libelle: cle, debit: debit_, credit: 0, ...plus });
  const c = calcul({ ...simple, fec: [f('a', 10000), f('b', 10000), f('n', 500, { journal: 'AN' }), f('z', 900, { compte: '606000' })], journauxOuverture: ['AN'] }).cabinet;
  assert.equal(c.total_centimes, 20000); assert.equal(c.ecart_centimes, -3000);
  assert.deepEqual(c.ecritures_sans_avis_prouve.map((/** @type {any} */ x) => x.cle), ['b']); assert.deepEqual(c.avis_sans_ecriture, [{ piece: 'py', montant: 7000 }]);
});
test('pannes : rien de prouvé par défaut (avis, banque ou FEC absents, relevés incomplets, montant illisible, débit partagé, règle inconnue)', () => {
  // relecture 1 : total vide (null) sans aucun avis, jamais zéro
  const vide = impotsTaxes({ an: AN, pieces: null, liens: null, lignes: null, fec: null, biens, quotePart: [], banqueComplete: false, cfg });
  assert.equal(vide.prouve_centimes, null); assert.equal(vide.cabinet.ecart_centimes, null); assert.equal(vide.statut, 'a-prouver'); assert.equal(vide.cabinet.total_centimes, null);
  for (const x of ['aucun-avis', 'avis-absent', 'releves-incomplets']) assert.ok(raisons(vide).includes(x), x);
  const inc = calcul({ ...simple, banqueComplete: false }); assert.equal(inc.statut, 'a-prouver'); assert.equal(inc.prouve_centimes, 17000);
  for (const plus of [{ montant: null }, { montant: 10.5 }, { date: 'x' }]) refusee(calcul({ ...simple, pieces: [avis('p1', plus)] }), 'avis-illisible');
  refusee(calcul({ ...simple, pieces: [avis('p1', { montant_verifie: false })] }), 'avis-non-verifie');
  refusee(calcul({ ...simple, pieces: [avis('p1'), avis('p2')], liens: [lien('p1', 'l1'), lien('p2', 'l1')] }), 'debit-partage');
  refusee(calcul({ ...simple, lignes: [debit('l1', { regle: null })] }), 'nature-inconnue');
});
test('liste fermée des raisons : code ↔ config dans les deux sens ; aucun montant en config', () => {
  const src = readFileSync(new URL('../compta/preuves/impots-taxes.js', import.meta.url), 'utf8');
  for (const x of Object.keys(CFG.raisons)) assert.ok(src.includes(`'${x}'`), `${x} jamais produite`);
  for (const [, x] of src.matchAll(/(?:refus|sans)\('([a-z-]+)'/g)) assert.ok(x in CFG.raisons, x);
  assert.ok(!/€/.test(JSON.stringify(CFG)));
});
test('fin d\'année : impôts rangés dans fin_lmnp, version dans la fraîcheur, une panne n\'arrête pas le reste', async () => {
  const { finLmnpBase, impotsSur } = await import('../compta/preuves/fin-lmnp.js');
  const f = /** @type {any} */ (await finLmnpBase({ fx: null, an: AN, fec: [], lignes: [Y.l], pieces: [Y.p], liens: [Y.k], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: [{ ...biens[1], type: 'bien' }, { id: 'zz', type: 'commun' }], quotePartLmnp: [] }));
  assert.equal(f.impots.prouve_centimes, 7000); assert.deepEqual(raisons(f.impots), ['releves-incomplets'], 'relevés non prouvés complets ; entrée « commun » jamais un bien');
  assert.ok(f.sources.versions.includes(VERSION_IMPOTS)); assert.ok(f.ouverture && f.cessions && f.acquisitions);
  const panne = /** @type {any} */ (await finLmnpBase({ fx: null, an: AN, fec: [], lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: [], quotePartLmnp: [], impotsDe: () => impotsSur(null) }));
  assert.ok(panne.erreurs.some((/** @type {string} */ x) => /impôts en panne/.test(x)), 'panne dite dans les erreurs'); assert.ok(panne.ouverture);
  assert.match(impotsSur(/** @type {any} */ (null)).erreur, /impôts en panne/);
});
test('relecture 1 (GRAVE) : même numéro mais autre montant, date, bien ou débit : aucun compté ; dégrèvement au même numéro : jamais ignoré', () => {
  const deux = (/** @type {any} */ plus, /** @type {any[]} */ ...ks) => calcul({ ...simple, pieces: [avis('p1', { numero: 'N1' }), avis('p2', { numero: 'N 1', ...plus })], lignes: [debit('l1'), debit('l2', { montant: -(plus.montant || 10000) })], liens: [lien('p1', 'l1'), ...ks] });
  for (const plus of [{ montant: 2000 }, { date: `${AN}-09-01` }, { bien: 'by' }, {}]) {
    const r = deux(plus, lien('p2', 'l2'));
    refusee(r, 'numero-en-conflit'); assert.deepEqual(r.doublons, []);
  }
  const d = calcul({ ...simple, pieces: [avis('p1', { numero: 'N1' }), avis('d', { numero: 'N1', montant: -500 })] });
  assert.deepEqual(raisons(d), ['degrevement']); assert.equal(d.prouve_centimes, 17000); assert.equal(d.statut, 'a-prouver');
  // copie du même avis sans lien, comme son original (paiement ambigu) : à prouver, jamais comptée
  refusee(calcul({ pieces: [avis('p1', { numero: 'N1' }), avis('p2', { numero: 'N1' })], lignes: [debit('l1')] }), 'sans-debit');
});
test('relecture 1 (MOYEN) : cotisation foncière à l\'avis rangé ailleurs dite ; remboursement en abrégé dit ; écriture illisible = pas de comparaison', () => {
  const r = calcul({ ...simple, pieces: [...simple.pieces, avis('pp', { domaine: 'fci', montant: 300 })], lignes: [...simple.lignes, debit('lc', { regle: 'cfe', montant: -300 })], liens: [...simple.liens, lien('pp', 'lc')] });
  assert.deepEqual(raisons(r), ['avis-autre-domaine']); assert.equal(r.statut, 'a-prouver');
  for (const libelle of ['VIR DGFIP DEGREVT', 'REMBT TAXE FONCIERE', 'DGFIP RESTITUTION CFE']) assert.deepEqual(raisons(calcul({ ...simple, lignes: [...simple.lignes, debit('c', { regle: null, montant: 500, libelle })] })), ['credit-impot'], libelle);
  const c = calcul({ ...simple, fec: [{ date: `${AN}-12-31`, compte: '635', debit: 1.5, credit: 0 }] }).cabinet;
  assert.equal(c.total_centimes, null); assert.equal(c.ecart_centimes, null);
});
