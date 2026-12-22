// Lot A-5a-1e (22/12/2026) : MOYEN et FAIBLE reportés des relectures des lots A-5a-1d1 (lecture d'une ligne du FEC), A-5a-1d2
// (cessions) et A-5a-1d3 (à-nouveaux), et branchement de banqueComplete / fecComplet. Rien n'est deviné : jamais « prouve »,
// « egal-* » ni « aucune-cession » sans preuve. Données INVENTÉES (dépôt public) : aucun montant, nom ni compte réel ; année inventée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lireLigneFec } from '../compta/preuves/ligne-fec.js';
import { cessionsLmnp } from '../compta/preuves/cessions.js';
import { aNouveauxLmnp } from '../compta/preuves/a-nouveaux.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json');
const AN = 2031; // année inventée
const ok = { cle: 'k1', journal: 'AN', date: `${AN}-01-01`, compte: '512000', debit: 500, credit: 0 }; // inventé
const fait = { journal_fec: 'AN', date: `${AN}-01-01`, compte_fec: '512000', champs: { debit: 500, credit: 0 } }; // inventé
const ILL = { ligne: null, raisons: ['ligne-fec-illisible'] };

// ---- 1. ligne-fec.js
test('A5e-1 : entrée hostile (getter qui lève, Proxy qui lève, Proxy révoqué) = ligne-fec-illisible, jamais une exception', () => {
  const getter = { ...ok }; Object.defineProperty(getter, 'compte', { enumerable: true, get() { throw new Error('piège'); } });
  const getterChamps = { ...fait, champs: {} }; Object.defineProperty(getterChamps.champs, 'debit', { enumerable: true, get() { throw new Error('piège'); } });
  const getterAutre = { ...ok }; Object.defineProperty(getterAutre, 'cle', { enumerable: true, get() { throw new Error('piège'); } });
  const getterDoux = { ...ok }; Object.defineProperty(getterDoux, 'compte', { enumerable: true, get: () => '512000' }); // getter qui ne lève pas : refusé aussi
  const leve = new Proxy({ ...ok }, { get() { throw new Error('piège'); }, getOwnPropertyDescriptor() { throw new Error('piège'); }, ownKeys() { throw new Error('piège'); }, has() { throw new Error('piège'); } });
  const doux = new Proxy({ ...ok }, {}); // Proxy sans piège : refusé (une valeur relue de jsonb n'est jamais un Proxy)
  const { proxy: revoque, revoke } = Proxy.revocable({ ...ok }, {}); revoke();
  const champsProxy = { ...fait, champs: new Proxy({ debit: 500, credit: 0 }, {}) };
  for (const [nom, l] of /** @type {[string, any][]} */ ([['getter', getter], ['getter champs', getterChamps], ['getter autre', getterAutre], ['getter doux', getterDoux],
    ['proxy qui lève', leve], ['proxy', doux], ['proxy révoqué', revoque], ['champs proxy', champsProxy]])) {
    let r; assert.doesNotThrow(() => { r = lireLigneFec(l); }, nom);
    assert.deepEqual(r, ILL, nom);
  }
});

test('A5e-1 : seules les propriétés PROPRES sont lues (Object.prototype pollué, Object.create(ok))', () => {
  const herite = lireLigneFec(Object.create(ok));
  assert.equal(herite.ligne?.journal ?? null, null); assert.equal(herite.ligne?.compte ?? null, null); assert.equal(herite.ligne?.date ?? null, null);
  for (const r of ['journal-illisible', 'compte-illisible', 'fec-ligne-non-datee', 'montant-illisible']) assert.ok(herite.raisons.includes(r), r);
  const P = /** @type {any} */ (Object.prototype);
  try {
    P.compte = '512000'; P.compte_fec = '512000'; P.debit = 500; P.credit = 0; P.journal = 'AN'; P.date = `${AN}-01-01`; P.aux_num = 'T9';
    const sans = lireLigneFec({ cle: 'k2' });
    assert.equal(sans.ligne?.compte, null); assert.equal(sans.ligne?.journal, null); assert.equal(sans.ligne?.date, null);
    assert.ok(!Object.prototype.hasOwnProperty.call(sans.ligne, 'aux_num'), 'aux_num hérité non recopié');
    for (const r of ['journal-illisible', 'compte-illisible', 'fec-ligne-non-datee', 'montant-illisible']) assert.ok(sans.raisons.includes(r), r);
    const f = lireLigneFec({ journal_fec: 'AN', date: `${AN}-01-01`, compte_fec: '512000', champs: {} }); // champs vide : débit / crédit hérités non lus
    assert.ok(f.raisons.includes('montant-illisible'));
  } finally { for (const k of ['compte', 'compte_fec', 'debit', 'credit', 'journal', 'date', 'aux_num']) delete P[k]; }
});

test('A5e-1 : BOM U+FEFF et autres invisibles en tête ou en fin refusés (jamais retirés par trim) ; espaces ASCII seuls retirés', () => {
  const inv = ['\uFEFF', '\u00A0', '\u2028', '\u2029', '\u3000', '\u2003', '\u000B', '\u000C', '\u180E', '\u202F', '\n', '\r', '\t'];
  for (const c of inv) for (const [k, raison] of [['compte', 'compte-illisible'], ['journal', 'journal-illisible']]) for (const v of [`${c}${ok[/** @type {'compte'} */ (k)]}`, `${ok[/** @type {'compte'} */ (k)]}${c}`]) {
    const r = lireLigneFec({ ...ok, [k]: v });
    assert.equal(r.ligne?.[k], null, `${k} ${JSON.stringify(v)}`); assert.ok(r.raisons.includes(raison), `${k} ${JSON.stringify(v)}`);
  }
  for (const c of ['\uFEFF', '\u00A0']) {
    assert.ok(lireLigneFec({ ...fait, compte_fec: `${c}512000` }).raisons.includes('compte-illisible'));
    assert.ok(lireLigneFec({ ...fait, journal_fec: `AN${c}` }).raisons.includes('journal-illisible'));
    assert.ok(lireLigneFec({ ...ok, date: `${c}${AN}-01-01` }).raisons.includes('fec-ligne-non-datee'));
  }
  assert.deepEqual(lireLigneFec({ ...ok, compte: '  512000  ', journal: ' an ' }).raisons, []);
});

test('A5e-1 : contradictions internes à champs (compte, journal, date) = ligne-fec-illisible', () => {
  for (const champs of [{ debit: 500, credit: 0, compte: '411000' }, { debit: 500, credit: 0, compte_fec: '411000' }, { debit: 500, credit: 0, journal: 'OD' },
    { debit: 500, credit: 0, journal_fec: 'OD' }, { debit: 500, credit: 0, date: `${AN}-02-01` }, { debit: 500, credit: 0, compte: null }]) {
    assert.deepEqual(lireLigneFec({ ...fait, champs }), ILL, JSON.stringify(champs));
  }
  // mêmes valeurs une fois lues : pas de contradiction
  assert.deepEqual(lireLigneFec({ ...fait, champs: { debit: 500, credit: 0, compte: ' 512000', journal: 'an', date: `${AN}-01-01` } }).raisons, []);
});

test('A5e-1 : aux_num = texte ASCII lisible (ou null : sans tiers), sinon ligne-fec-illisible', () => {
  for (const aux of ['T1', 'CLI-001', 'F 12', ' T1 ']) {
    assert.deepEqual(lireLigneFec({ ...ok, aux_num: aux }).raisons, [], aux);
    assert.deepEqual(lireLigneFec({ ...fait, champs: { debit: 500, credit: 0, aux_num: aux } }).raisons, [], aux);
  }
  assert.deepEqual(lireLigneFec({ ...ok, aux_num: null }).raisons, []);
  for (const aux of ['', '   ', 7, {}, [], true, '\uFEFFT1', 'T1\u200b', 'Té', 'Ｔ1', 'T\u00A01', 'T\t1', 'T\n1']) {
    assert.deepEqual(lireLigneFec({ ...ok, aux_num: aux }), ILL, JSON.stringify(aux));
    assert.deepEqual(lireLigneFec({ ...fait, champs: { debit: 500, credit: 0, aux_num: aux } }), ILL, JSON.stringify(aux));
  }
});

// ---- 2. cessions.js
const fecL = (/** @type {string} */ journal, /** @type {string} */ compte, /** @type {any} */ debit, /** @type {any} */ credit, /** @type {string} */ date = `${AN}-01-01`) => ({ cle: `f-${journal}-${compte}-${debit}-${credit}-${date}`, journal, date, compte, libelle: '', debit, credit });
const OUV = [fecL('AN', '512000', 500, 0), fecL('AN', '108000', 0, 500)]; // inventé
const ces = (/** @type {any[]} */ fec, /** @type {any} */ o = {}) => cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [], fec, journauxOuverture: ['AN'], actes: [], ...o });

test('A5e-2 : témoin : banque et FEC prouvés complets, rien d\'autre = « aucune-cession »', () => {
  assert.equal(ces(OUV).statut, 'aucune-cession');
});

test('A5e-2 : une ligne 462 ou 465 (créance sur cession) seule = « à prouver », raison de la liste fermée', () => {
  for (const c of ['462000', '465000', '4620', '465']) for (const [d, cr] of [[300, 0], [0, 300]]) {
    const r = ces([...OUV, fecL('OD', c, d, cr, `${AN}-06-01`), fecL('OD', '512000', cr, d, `${AN}-06-01`)]); // inventé
    assert.equal(r.statut, 'a-prouver', c); assert.ok(r.raisons.includes('creance-sur-cession'), c);
    assert.ok(r.sorties.some((/** @type {any} */ s) => s.compte === c && s.raison === 'creance-sur-cession'), c);
  }
  assert.ok('creance-sur-cession' in CFG.cessions.raisons);
  assert.deepEqual(CFG.cessions.comptes_creance_cession.comptes, ['462', '465']);
  assert.match(CFG.cessions.comptes_creance_cession.source, /non lu/);
  assert.equal(ces([...OUV, fecL('OD', '461000', 300, 0, `${AN}-06-01`), fecL('OD', '512000', 0, 300, `${AN}-06-01`)]).statut, 'aucune-cession', '461 n\'est pas une créance sur cession');
});

test('A5e-2 : « aucune-cession » exige fecComplet === true (défaut false) ; sinon « fec-non-complet »', () => {
  for (const o of [{ fecComplet: undefined }, { fecComplet: false }, { fecComplet: 'true' }, { fecComplet: 1 }, { fecComplet: null }]) {
    const r = ces(OUV, o);
    assert.equal(r.statut, 'a-prouver', JSON.stringify(o)); assert.deepEqual(r.raisons, ['fec-non-complet'], JSON.stringify(o));
  }
  const sansIndic = cessionsLmnp({ an: AN, banqueComplete: true, lignes: [], fec: OUV, journauxOuverture: ['AN'] });
  assert.ok(sansIndic.raisons.includes('fec-non-complet'));
  // FEC absent : la raison d'absence suffit, pas de « fec-non-complet » en plus
  assert.ok(!ces(/** @type {any} */ (null)).raisons.includes('fec-non-complet'));
  assert.match(CFG.cessions.raisons['fec-non-complet'], /complet/);
});

test('A5e-2 : sources : 667/767 (plan de comptes PCG 2025 publié par ORCOM, lu par le relecteur) ; 269/279 et règlement : « texte du règlement non lu »', () => {
  const s = CFG.cessions.comptes_sortie_source;
  assert.match(s, /plan de comptes PCG 2025 publié par ORCOM/); assert.match(s, /https:\/\/www\.orcom\.fr\/wp-content\/uploads\/2025\/04\/Plan_comptable_general_2025\.pdf/);
  assert.match(s, /lu par le relecteur/); assert.match(s, /texte du règlement non lu/);
  assert.match(CFG.cessions.comptes_immobilisation_exclus.source, /texte du règlement non lu/);
  assert.match(CFG.cessions.regle, /texte du règlement non lu/);
});

// ---- 3. a-nouveaux.js
const REGLES = req('../config/liasse_is.json');
const prec = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ journal_fec: 'OD', date: `${AN - 1}-12-31`, compte_fec: compte, champs: { debit, credit } }); // inventé
const ouvr = (/** @type {any[]} */ fec, /** @type {any} */ o = {}) => aNouveauxLmnp({ an: AN, fec, journauxOuverture: ['AN'], reglesBilan: REGLES.bilan, ...o });

test('A5e-3 : compte de classe 6 ou 7 au journal illisible listé « a-prouver »', () => {
  for (const c of ['606100', '706000']) {
    const r = ouvr([...OUV, { ...fecL('AN', c, 200, 0), journal: null }], { fecPrec: [prec('512000', 500, 0), prec('108000', 0, 500)] }); // inventé
    assert.equal(r.statut, 'a-prouver', c); assert.ok(r.raisons.includes('journal-illisible'), c);
    const x = r.comptes.find((/** @type {any} */ y) => y.compte === c);
    assert.ok(x, `${c} listé`); assert.equal(x.statut, 'a-prouver'); assert.equal(x.raison, 'journal-illisible');
    // sans juge aussi
    const s = ouvr([...OUV, { ...fecL('AN', c, 200, 0), journal: '' }]);
    assert.ok(s.comptes.some((/** @type {any} */ y) => y.compte === c && y.statut === 'a-prouver'), `${c} sans juge`);
  }
});

test('A5e-3 : montant illisible : ouverture (ou clôture de l\'an dernier) affichée du compte = null, jamais une somme partielle', () => {
  const fec = [...OUV, fecL('AN', '512000', 'x', 0), fecL('AN', '108000', 0, 300)]; // inventé
  for (const o of [{}, { fecPrec: [prec('512000', 500, 0), prec('108000', 0, 500)] }]) {
    const r = ouvr(fec, o);
    const c = r.comptes.find((/** @type {any} */ y) => y.compte === '512000');
    assert.equal(c.statut, 'a-prouver'); assert.equal(c.raison, 'montant-illisible'); assert.equal(c.ouverture, null, JSON.stringify(o));
  }
  // montant illisible dans le FEC de l'an dernier : clôture affichée null
  const r = ouvr(OUV, { fecPrec: [prec('512000', 500, 0), { ...prec('512000', 0, 0), champs: { debit: NaN, credit: 0 } }, prec('108000', 0, 500)] });
  const c = r.comptes.find((/** @type {any} */ y) => y.compte === '512000');
  assert.equal(c.statut, 'a-prouver'); assert.equal(c.cloture_precedente, null); assert.equal(c.ouverture, 500);
  // voie liasse : case touchée par un montant illisible = ouverture_euros null
  const l = ouvr(fec, { pagePrec: '2033-A-SD' }); // page sans aucune case lisible : voie liasse
  assert.equal(l.source, 'liasse-precedente');
  const cp = l.comptes.find((/** @type {any} */ y) => y.compte === '512000');
  assert.equal(cp.ouverture, null); assert.equal(cp.raison, 'montant-illisible');
  const possibles = cp.case ? [cp.case] : cp.cases_possibles;
  assert.ok(possibles.length > 0);
  for (const k of possibles) assert.equal(l.cases.find((/** @type {any} */ y) => y.case === k)?.ouverture_euros, null, k);
});

// ---- 4. branchement : banqueComplete et fecComplet
test('A5e-4 : finLmnpBase : banqueComplete = jeu « releves » de l\'exercice complet (même critère que les soldes au 31/12) ; fecComplet jamais reçu', async () => {
  const { finLmnpBase, signatureFinLmnp } = await import('../compta/preuves/fin-lmnp.js');
  const { nomJeu } = await import('../api/_compta_faits_releves.js');
  assert.equal(nomJeu('LMNP'), 'releves');
  const fxDe = (/** @type {any} */ releves) => ({
    /** @param {string} robot @param {number} an */
    jeuActif: async (robot, an) => (robot === 'releves' && an === AN ? releves : null),
    faitsDuDoc: async () => []
  });
  const base = { an: AN, fec: [...OUV, fecL('OD', '512000', 100, 0, `${AN}-03-01`), fecL('OD', '706000', 0, 100, `${AN}-03-01`)], lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: REGLES.bilan, biens: {} }; // inventé
  const complet = await finLmnpBase({ fx: fxDe({ cle: 'jeu-rel-a', valeur: { complet: true, comptes: [{ banque: 'X', solde_ouverture: 0, solde_31_12: 0 }] } }), ...base });
  assert.ok(!complet.cessions.raisons.includes('banque-non-complete')); assert.deepEqual(complet.cessions.raisons, ['fec-non-complet']);
  assert.equal(complet.cessions.statut, 'a-prouver');
  for (const rel of [null, { cle: 'jeu-rel-b', valeur: { complet: false } }, { cle: 'jeu-rel-c', valeur: { complet: 'true' } }, { cle: 'jeu-rel-d', valeur: null }]) {
    const r = await finLmnpBase({ fx: fxDe(rel), ...base });
    assert.ok(r.cessions.raisons.includes('banque-non-complete'), JSON.stringify(rel)); assert.ok(r.cessions.raisons.includes('fec-non-complet'));
  }
  const panne = await finLmnpBase({ fx: { jeuActif: async (/** @type {string} */ robot) => { if (robot === 'releves') throw new Error('panne'); return null; }, faitsDuDoc: async () => [] }, ...base });
  assert.ok(panne.cessions.raisons.includes('banque-non-complete')); assert.match(panne.erreurs.join(), /releves/);
  // l'indicateur ne peut pas être injecté par l'appelant
  const force = await finLmnpBase(/** @type {any} */ ({ fx: fxDe(null), ...base, banqueComplete: true, fecComplet: true }));
  assert.ok(force.cessions.raisons.includes('banque-non-complete')); assert.ok(force.cessions.raisons.includes('fec-non-complet'));
  // fraîcheur : le jeu « releves » fait partie des sources
  const a = await signatureFinLmnp({ fx: fxDe({ cle: 'jeu-rel-a', valeur: { complet: true } }), an: AN, precA: null });
  const b = await signatureFinLmnp({ fx: fxDe({ cle: 'jeu-rel-b', valeur: { complet: false } }), an: AN, precA: null });
  assert.notEqual(a, b); assert.equal(complet.sources_sha, a);
});
