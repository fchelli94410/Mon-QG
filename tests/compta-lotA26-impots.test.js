// Lot A-26-impots (22/12/2026, action 26, case 244) : impôts et taxes de l'exercice depuis les avis et leurs débits
// (compta/preuves/impots-taxes.js). Un test par cas réel de docs/lancements/LOT-A-26-impots.json. Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIN_LMNP_BRUT } from '../api/_brut.js';
import { impotsTaxes, VERSION_IMPOTS } from '../compta/preuves/impots-taxes.js';

const CFG = FIN_LMNP_BRUT.impots_taxes; // avec les parts posées par le jeu privé (lot 72i)
const AN = 2031;
const cfg = { ...CFG, biens_a_part: { lots: { raison: 'plusieurs lots', parts: null } } };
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
// ---------- lot A-26-part : bien à part (un avis pour plusieurs lots), part rangée par année ----------
const lots = (/** @type {any} */ parts, /** @type {any} */ plus = {}) => calcul({ pieces: [avis('p1', { bien: 'lots' })], lignes: [debit('l1')], liens: [lien('p1', 'l1')], biens: [{ id: 'lots', nom: 'Lots' }, biens[1]],
  cfg: { ...cfg, biens_a_part: { lots: { raison: 'plusieurs lots', ...(parts === undefined ? {} : { parts }) } } }, ...plus });
const TIERS = { num: 1, den: 3, source: `pièces inventées de ${AN}` };
test('avis de plusieurs lots : à prouver sans part ; avec la part de l\'année et sa source, part au centime', () => {
  const r = lots(null);
  refusee(r, 'part-non-prouvee'); assert.equal(r.a_prouver[0].avis, 10000); assert.equal(r.a_prouver[0].detail, 'plusieurs lots');
  const ok = lots({ [AN]: TIERS });
  assert.equal(ok.prouve_centimes, 7000 + 3333); assert.equal(ok.statut, 'prouvee');
  assert.deepEqual(ok.prouvees.find((/** @type {any} */ x) => x.piece === 'p1').part, { num: 1, den: 3 });
});
test('part d\'une autre année : jamais reprise ; deux années écrites : chacune la sienne', () => {
  refusee(lots({ [AN - 1]: { ...TIERS, source: `pièces inventées de ${AN - 1}` } }), 'part-non-prouvee');
  refusee(lots({ [AN + 1]: { ...TIERS, source: `pièces inventées de ${AN + 1}` } }), 'part-non-prouvee');
  const n1 = { an: AN + 1, pieces: [avis('p1', { bien: 'lots', date: `${AN + 1}-08-07` })], lignes: [debit('l1', { date: `${AN + 1}-10-27` })] };
  assert.deepEqual(lots({ [AN + 1]: TIERS }, n1).prouvees, [], 'entrée recopiée telle quelle sous l\'année suivante');
  const deux = { [AN]: TIERS, [AN + 1]: { num: 1, den: 4, source: `pièces inventées de ${AN + 1}` } };
  assert.equal(lots(deux).prouve_centimes, 7000 + 3333);
  const suivant = lots(deux, n1);
  assert.equal(suivant.prouvees.find((/** @type {any} */ x) => x.piece === 'p1').montant, 2500);
});
test('part refusée : source absente, vide ou sans l\'année, taux décimal, fraction non réduite, nulle ou plus grande que 1', () => {
  for (const q of [{ num: 1, den: 3 }, { ...TIERS, source: '' }, { ...TIERS, source: '   ' }, { ...TIERS, source: 'pièce sans date' }, { ...TIERS, source: `pièces inventées de ${AN - 1}` }, { ...TIERS, source: `n° 1${AN}7` }, { taux: 0.5, source: TIERS.source },
    { ...TIERS, source: `pièces de ${AN}, lues en ${AN + 1}` }, { ...TIERS, source: { toString: () => TIERS.source } },
    { ...TIERS, num: 2, den: 6 }, { ...TIERS, num: 0 }, { ...TIERS, num: 4 }, null, 'x', []]) refusee(lots({ [AN]: q }), 'part-non-prouvee');
});
test('parts absentes ou mal formées, ancien champ sans année : à prouver, jamais l\'avis en entier, aucune exception', () => {
  for (const ps of [undefined, null, {}, [], [TIERS], 'x', 3, Object.create({ [AN]: TIERS }), Object.assign([], { [AN]: TIERS }), { [`${AN} `]: TIERS }, { an: TIERS }]) refusee(lots(ps), 'part-non-prouvee');
  for (const x of [null, 'x', [], { part: { num: 1, den: 3 }, source: TIERS.source }]) refusee(lots(null, { cfg: { ...cfg, biens_a_part: { lots: x } } }), 'part-non-prouvee');
});
test('bien à part : débit différent, usage mixte, plusieurs débits, demi-centime', () => {
  const parts = { [AN]: TIERS };
  for (const montant of [-9999, -10001]) refusee(lots(parts, { lignes: [debit('l1', { montant })] }), 'montant-different');
  refusee(lots(parts, { quotePart: ['Lots'] }), 'part-non-prouvee');
  const r = lots(parts, { pieces: [avis('p1', { bien: 'lots', montant: 10004 })], lignes: [debit('l1', { montant: -5002 }), debit('l2', { montant: -5002 })], liens: [lien('p1', 'l1', 'l2')] });
  assert.equal(r.prouve_centimes, 7000 + 3335); // avis entier ; débit par débit donnerait 1 667 deux fois, un centime de moins // inventé
  const demi = lots({ [AN]: { num: 1, den: 2, source: TIERS.source } }, { pieces: [avis('p1', { bien: 'lots', montant: 10001 })], lignes: [debit('l1', { montant: -10001 })] });
  assert.equal(demi.prouve_centimes, 7000 + 5001); // 5 000,5 → 5 001
});
test('bien à part : deux avis fonciers la même année = les deux à prouver ; la taxe d\'habitation à côté ne gêne pas', () => {
  const deux = (/** @type {any} */ p2, /** @type {any} */ l2) => lots({ [AN]: TIERS }, { pieces: [avis('p1', { bien: 'lots' }), avis('p2', { bien: 'lots', montant: 3000, ...p2 })], lignes: [debit('l1'), ...(l2 ? [debit('l2', { montant: -3000, ...l2 })] : [])],
    liens: [lien('p1', 'l1'), ...(l2 ? [lien('p2', 'l2')] : [])] });
  for (const r of [deux({}, {}), deux({}, null)]) { refusee(r, 'part-non-prouvee'); assert.equal(r.a_prouver.filter((/** @type {any} */ x) => ['p1', 'p2'].includes(x.piece)).length, 2); assert.match(r.a_prouver.find((/** @type {any} */ x) => x.piece === 'p1').detail, /plusieurs avis/); }
  assert.equal(deux({}, { regle: 'th' }).prouve_centimes, 7000 + 3333);
  assert.equal(deux({ date: `${AN - 1}-08-07` }, null).prouve_centimes, 7000 + 3333);
});
test('config réelle : chaque part écrite par année est une fraction réduite avec une source qui nomme l\'année', () => {
  for (const [bien, x] of Object.entries(/** @type {Record<string, any>} */ (CFG.biens_a_part))) {
    assert.equal(x.part, undefined, `${bien} : ancien champ « part » retiré`);
    for (const [a, q] of Object.entries(/** @type {Record<string, any>} */ (x.parts || {}))) {
      const r = impotsTaxes({ an: Number(a), pieces: [avis('p1', { bien, date: `${a}-08-07` })], lignes: [debit('l1', { date: `${a}-10-27` })], liens: [lien('p1', 'l1')], fec: [], biens: [{ id: bien, nom: bien }], quotePart: [], banqueComplete: true });
      assert.deepEqual(r.prouvees.map((/** @type {any} */ y) => y.part), [{ num: q.num, den: q.den }], `${bien} ${a}`);
      const b = Number(a) + 1, copie = impotsTaxes({ an: b, pieces: [avis('p1', { bien, date: `${b}-08-07` })], lignes: [debit('l1', { date: `${b}-10-27` })], liens: [lien('p1', 'l1')], fec: [], biens: [{ id: bien, nom: bien }], quotePart: [], banqueComplete: true,
        cfg: { ...CFG, biens_a_part: { [bien]: { ...x, parts: { [b]: q } } } } });
      assert.deepEqual(copie.prouvees, [], `${bien} : part ${a} recopiée en ${b}`); assert.match(q.lu_le, /^\d{4}-\d{2}-\d{2}$/);
    }
  }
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
