// Lot A-5a-1d2 (21/12/2026, remplace le lot A-5a-1c2) : cessions (action 58). MOYEN et FAIBLE des relectures des lots A-5a-1a et A-5a-1c, GRAVE de la 2e
// relecture du lot A-5a-1c (ligne du FEC de l'exercice datée hors exercice). Données INVENTÉES (dépôt public) : aucun montant, nom ni
// compte réel ; année inventée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { cessionsLmnp } from '../compta/preuves/cessions.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json');
const AN = 2031; // année inventée
const fecL = (/** @type {string} */ journal, /** @type {string} */ compte, /** @type {any} */ debit, /** @type {any} */ credit, /** @type {any} */ date = `${AN}-01-01`) => ({ cle: `f-${journal}-${compte}-${debit}-${credit}-${date}`, journal, date, compte, libelle: '', debit, credit });
const OUV = [fecL('AN', '512000', 500, 0), fecL('AN', '108000', 0, 500)]; // inventé
const ligne = (/** @type {string} */ id, /** @type {any} */ montant, /** @type {string} */ libelle, /** @type {any} */ o = {}) => ({ id, compte: 'cpt-a', date: `${AN}-05-02`, montant, libelle, regle: 'r1', type: 'perso', pcg: null, bien: null, ...o });
const TOUT = { types: ['perso', 'intermediaire'], regles: [] }; // injecté (la config réelle est vide) pour isoler chaque cas
const ces = (/** @type {any[]} */ fec, /** @type {any} */ o = {}) => cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [], fec, journauxOuverture: ['AN'], actes: [], autorises: TOUT, ...o });

test('C2 témoin : ouverture seule, aucun crédit = « aucune-cession »', () => {
  assert.equal(ces(OUV).statut, 'aucune-cession');
});

test('C2 (MOYEN) : crédit au libellé neutre rangé par une règle large au-dessus du seuil = « non classé », jamais « aucune cession »', () => {
  for (const type of ['perso', 'intermediaire', 'interne', 'lmnp']) {
    const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('n1', 30000000, 'VIR M X', { type })], fec: OUV, journauxOuverture: ['AN'], actes: [] }); // inventé
    assert.equal(r.statut, 'a-prouver', type); assert.equal(r.compteurs.non_classes, 1, type);
    assert.equal(r.credits[0].motif, 'seuil'); assert.equal(r.credits[0].raison, 'credit-non-classe');
  }
  const ok = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('n2', 30000000, 'VIR M X', { regle: 'r-ok' })], fec: OUV, journauxOuverture: ['AN'], actes: [], autorises: { types: [], regles: ['r-ok'] } }); // inventé
  assert.equal(ok.statut, 'aucune-cession'); assert.equal(ok.credits[0].statut, 'classe');
  const sous = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('n3', 900, 'VIR M X')], fec: OUV, journauxOuverture: ['AN'], actes: [], seuil: 1000 }); // inventé
  assert.equal(sous.statut, 'aucune-cession'); assert.equal(sous.compteurs.credits_notaire_vente, 0);
  assert.deepEqual([CFG.cessions.classement_credit.types, CFG.cessions.classement_credit.regles], [[], []]);
});

test('C2 (MOYEN) : montant illisible d\'un crédit de banque ou d\'une ligne de FEC = « montant-illisible », jamais « aucune cession »', () => {
  for (const v of [null, undefined, NaN, '700', 2.5]) {
    const b = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('m1', v, 'VIR NOTAIRE')], fec: OUV, journauxOuverture: ['AN'], actes: [], autorises: TOUT }); // inventé
    assert.equal(b.statut, 'a-prouver', String(v)); assert.ok(b.raisons.includes('montant-illisible'), `banque ${v}`);
    for (const [d, c] of [[v, 0], [0, v]]) {
      const f = ces([...OUV, fecL('OD', '213000', d, c, `${AN}-07-01`)]); // inventé
      assert.equal(f.statut, 'a-prouver', `fec ${d}/${c}`); assert.ok(f.raisons.includes('montant-illisible'), `fec ${d}/${c}`);
    }
  }
  // une ligne de BANQUE d'une autre année (datée) ne bloque pas l'exercice
  assert.equal(cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('m2', null, 'X', { date: `${AN - 1}-05-02` })], fec: OUV, journauxOuverture: ['AN'], actes: [], autorises: TOUT }).statut, 'aucune-cession');
  assert.ok('montant-illisible' in CFG.cessions.raisons);
});

test('C2 (FAIBLE) : ligne 675/775 ou crédit d\'immobilisation dans un journal d\'ouverture = sortie « sortie-en-ouverture »', () => {
  for (const l of [fecL('AN', '775000', 0, 400), fecL('AN', '675000', 400, 0), fecL('AN', '213000', 0, 400)]) { // inventé
    const r = ces([...OUV, l]);
    assert.equal(r.statut, 'a-prouver', l.compte); assert.equal(r.compteurs.sorties, 1, l.compte);
    assert.equal(r.sorties[0].raison, 'sortie-en-ouverture'); assert.ok('sortie-en-ouverture' in CFG.cessions.raisons);
  }
  assert.equal(ces([...OUV, fecL('AN', '213000', 400, 0)]).statut, 'aucune-cession', 'immobilisation au débit : pas une sortie');
});

// 2e relecture du lot A-5a-1c (GRAVE, cessions.js:61 et :65) : une ligne du FEC de l'exercice datée hors exercice donnait
// « aucune-cession » quel que soit son journal. Les sorties et les montants illisibles du FEC de l'exercice ne sont jamais filtrés par
// la date ; une ligne datée hors exercice = « ligne-hors-exercice », jamais « aucune-cession ».
const HORS = [`${AN - 1}-12-31`, `${AN + 1}-01-01`, `${AN + 1}-06-30`, `${AN - 3}-06-15`];
const JOURNAUX = ['OD', 'AN', 'an', ' AN', 'AN ', ' an ', 'VT', ''];

test('C2 (GRAVE) : sortie (775, 675, crédit d\'immobilisation brute) datée hors exercice, quel que soit son journal = sortie, « ligne-hors-exercice »', () => {
  for (const date of HORS) for (const j of JOURNAUX) {
    for (const l of [fecL(j, '775000', 0, 400, date), fecL(j, '675000', 400, 0, date), fecL(j, '213000', 0, 400, date)]) { // inventé
      const r = ces([...OUV, l]), m = `${l.compte} « ${j} » ${date}`;
      assert.equal(r.statut, 'a-prouver', m); assert.notEqual(r.statut, 'aucune-cession', m);
      assert.equal(r.compteurs.sorties, 1, m); assert.ok(r.raisons.includes('ligne-hors-exercice'), m);
      const ouverture = j.trim().toUpperCase() === 'AN';
      assert.equal(r.sorties[0].raison, ouverture ? 'sortie-en-ouverture' : 'acte-absent', m);
    }
  }
  assert.ok('ligne-hors-exercice' in CFG.cessions.raisons);
});

test('C2 (GRAVE) : montant illisible d\'une ligne du FEC datée hors exercice, quel que soit son journal = « montant-illisible »', () => {
  for (const date of HORS) for (const j of JOURNAUX) for (const [d, c] of [[NaN, 0], [0, NaN], [null, 0], [0, undefined], ['5', 0], [1.5, 0]]) {
    const r = ces([...OUV, fecL(j, '512000', d, c, date)]), m = `${d}/${c} « ${j} » ${date}`; // inventé
    assert.equal(r.statut, 'a-prouver', m); assert.ok(r.raisons.includes('montant-illisible'), m); assert.ok(r.raisons.includes('ligne-hors-exercice'), m);
  }
});

test('C2 (GRAVE) : toute ligne du FEC de l\'exercice datée hors exercice (même sans sortie) = « ligne-hors-exercice », jamais « aucune-cession »', () => {
  for (const date of HORS) for (const j of JOURNAUX) {
    const r = ces([...OUV, fecL(j, '512000', 100, 0, date), fecL(j, '108000', 0, 100, date)]); // inventé
    const attendues = j.trim() ? ['ligne-hors-exercice'] : ['journal-illisible', 'ligne-hors-exercice'];
    assert.equal(r.statut, 'a-prouver', `« ${j} » ${date}`); assert.deepEqual([...r.raisons].sort(), attendues, `« ${j} » ${date}`);
  }
});

test('C2 (GRAVE) : code du journal normalisé (espaces, casse) des deux côtés pour reconnaître l\'ouverture', () => {
  for (const j of ['an', ' AN', 'AN ', ' an ']) {
    const r = ces([...OUV, fecL(j, '775000', 0, 400)]); // inventé, daté du 1er jour de l'exercice
    assert.equal(r.sorties[0].raison, 'sortie-en-ouverture', `« ${j} »`); assert.ok(!r.raisons.includes('ligne-hors-exercice'));
  }
  const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [], fec: [...OUV, fecL('AN', '775000', 0, 400)], journauxOuverture: [' an '], actes: [], autorises: TOUT }); // inventé
  assert.equal(r.sorties[0].raison, 'sortie-en-ouverture');
});

test('C2 (FAIBLE) : 269 / 279 créditeurs ne sont pas des sorties ; liste d\'exclusion en config avec sa source (numéro d\'article non vérifié)', () => {
  assert.deepEqual(CFG.cessions.comptes_immobilisation_exclus.comptes, ['269', '279']);
  assert.match(CFG.cessions.comptes_immobilisation_exclus.source, /numéro d.article non vérifié/);
  for (const c of ['269000', '279000']) {
    const r = ces([...OUV, fecL('AN', c, 0, 400)]); // inventé
    assert.equal(r.statut, 'aucune-cession', c); assert.equal(r.compteurs.sorties, 0, c);
  }
  assert.equal(ces([...OUV, fecL('AN', '271000', 0, 400)]).compteurs.sorties, 1, '271 au crédit reste une sortie');
});

test('C2 : version relevée', () => {
  assert.equal(CFG.cessions.version, 'cessions-8');
});

// relecture du lot A-5a-1c2 (« non ») : lignes du FEC lues brutes (cessions.js:67-68) ; banque [] prise pour complète (:48, :59) ;
// élément null ignoré. Lecture commune compta/preuves/ligne-fec.js.
test('C2 (GRAVE) : compte de sortie avec espaces reconnu ; compte absent, vide, null ou illisible = « compte-illisible », jamais « aucune-cession »', () => {
  for (const c of [' 775000', '775000 ', ' 675000 ']) {
    const r = ces([...OUV, fecL('OD', c, 0, 400, `${AN}-07-01`)]); // inventé
    assert.equal(r.statut, 'a-prouver', `« ${c} »`); assert.equal(r.compteurs.sorties, 1, `« ${c} »`); assert.equal(r.sorties[0].compte, c.trim());
  }
  assert.equal(ces([...OUV, fecL('OD', ' 213000', 0, 400, `${AN}-07-01`)]).compteurs.sorties, 1, 'immobilisation avec espace'); // inventé
  for (const c of [null, undefined, '', '   ', 'abc', '8000', '0775']) {
    const r = ces([...OUV, fecL('OD', /** @type {any} */ (c), 0, 400, `${AN}-07-01`)]); // inventé
    assert.equal(r.statut, 'a-prouver', String(c)); assert.ok(r.raisons.includes('compte-illisible'), String(c));
  }
  const sans = /** @type {any} */ (fecL('OD', '775000', 0, 400, `${AN}-07-01`)); delete sans.compte;
  assert.ok(ces([...OUV, sans]).raisons.includes('compte-illisible'));
  assert.ok('compte-illisible' in CFG.cessions.raisons);
});

test('C2 (FAIBLE) : élément null ou non objet dans le FEC ou la banque = raison, jamais ignoré', () => {
  for (const x of [null, undefined, 7, 'texte']) {
    const f = ces([...OUV, /** @type {any} */ (x)]);
    assert.equal(f.statut, 'a-prouver', `fec ${x}`); assert.ok(f.raisons.includes('ligne-fec-illisible'), `fec ${x}`);
    const b = ces(OUV, { lignes: [x] });
    assert.equal(b.statut, 'a-prouver', `banque ${x}`); assert.ok(b.raisons.includes('banque-ligne-illisible'), `banque ${x}`);
  }
  assert.ok('ligne-fec-illisible' in CFG.cessions.raisons); assert.ok('banque-ligne-illisible' in CFG.cessions.raisons);
});

test('C2 (MOYEN) : « aucune-cession » exige banqueComplete === true ; sans indicateur = « banque-non-complete »', () => {
  for (const o of [{}, { banqueComplete: false }, { banqueComplete: 'true' }, { banqueComplete: 1 }, { banqueComplete: null }]) {
    const r = cessionsLmnp({ an: AN, lignes: [], fec: OUV, fecComplet: true, journauxOuverture: ['AN'], actes: [], autorises: TOUT, ...o });
    assert.equal(r.statut, 'a-prouver', JSON.stringify(o)); assert.deepEqual(r.raisons, ['banque-non-complete'], JSON.stringify(o));
  }
  assert.equal(ces(OUV).statut, 'aucune-cession');
  // banque absente : la raison « banque-absente » suffit
  assert.deepEqual(cessionsLmnp({ an: AN, lignes: null, fec: OUV, fecComplet: true, journauxOuverture: ['AN'], actes: [] }).raisons, ['banque-absente']);
  assert.ok('banque-non-complete' in CFG.cessions.raisons);
});

// 2e relecture du lot A-5a-1c2 (« non »), corrigée au lot A-5a-1d2.
test('D2 (GRAVE) : comptes de sortie du règlement ANC n° 2022-06 (657, 667, 757, 767) et anciens (675, 775) = sortie, avec leur source en config', () => {
  assert.deepEqual([...CFG.cessions.comptes_sortie].sort(), ['657', '667', '675', '757', '767', '775']);
  assert.match(CFG.cessions.comptes_sortie_source, /règlement ANC n° 2022-06/);
  assert.match(CFG.cessions.comptes_sortie_source, /texte du règlement non lu/);
  for (const c of ['657000', '667000', '675000', '757000', '767000', '775000', ' 757100 ']) for (const [d, k] of [[400, 0], [0, 400]]) {
    const r = ces([...OUV, fecL('OD', c, d, k, `${AN}-07-01`)]), m = `« ${c} » ${d}/${k}`; // inventé
    assert.equal(r.statut, 'a-prouver', m); assert.equal(r.compteurs.sorties, 1, m); assert.equal(r.sorties[0].compte, c.trim(), m);
    assert.equal(r.sorties[0].raison, 'acte-absent', m);
  }
  // banque : crédit classé sur un compte 757 = sortie aussi
  const b = ces(OUV, { lignes: [ligne('v1', 900, 'VIR X', { regle: 'r-ok', pcg: '757000' })], autorises: { types: [], regles: ['r-ok'] } }); // inventé
  assert.equal(b.compteurs.sorties, 1); assert.equal(b.statut, 'a-prouver');
});

test('D2 (GRAVE) : FEC vide, ou sans aucune ligne de l\'exercice = « fec-vide », jamais « aucune-cession »', () => {
  const vide = ces([]);
  assert.equal(vide.statut, 'a-prouver'); assert.deepEqual(vide.raisons, ['fec-vide']);
  for (const fec of [[fecL('OD', '512000', 100, 0, `${AN - 1}-06-01`)], [{ ...fecL('OD', '512000', 100, 0), date: null }], [null]]) {
    const r = ces(/** @type {any[]} */ (fec));
    assert.equal(r.statut, 'a-prouver', JSON.stringify(fec)); assert.ok(r.raisons.includes('fec-vide'), JSON.stringify(fec));
  }
  assert.ok(!ces(OUV).raisons.includes('fec-vide'));
  assert.ok('fec-vide' in CFG.cessions.raisons);
});

test('D2 (GRAVE) : toute raison de lireLigneFec (journal, compte, date, montant, élément null) = cette raison, jamais « aucune-cession »', () => {
  const cas = /** @type {[any, string][]} */ ([
    [fecL(/** @type {any} */ (null), '512000', 100, 0, `${AN}-07-01`), 'journal-illisible'],
    [fecL('', '512000', 100, 0, `${AN}-07-01`), 'journal-illisible'],
    [fecL(/** @type {any} */ (7), '512000', 100, 0, `${AN}-07-01`), 'journal-illisible'],
    [fecL('OD', '51', 100, 0, `${AN}-07-01`), 'compte-illisible'],
    [fecL('OD', '775 000', 100, 0, `${AN}-07-01`), 'compte-illisible'],
    [fecL('OD', '512000', 100, 0, 'x'), 'fec-ligne-non-datee'],
    [fecL('OD', '512000', NaN, 0, `${AN}-07-01`), 'montant-illisible'],
    [null, 'ligne-fec-illisible']
  ]);
  for (const [l, raison] of cas) {
    const r = ces([...OUV, l]);
    assert.equal(r.statut, 'a-prouver', raison); assert.ok(r.raisons.includes(raison), `${raison} : ${r.raisons}`);
    assert.ok(raison in CFG.cessions.raisons, raison);
  }
  const sans = /** @type {any} */ (fecL('OD', '512000', 100, 0, `${AN}-07-01`)); delete sans.journal;
  assert.ok(ces([...OUV, sans]).raisons.includes('journal-illisible'));
});
