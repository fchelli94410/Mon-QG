// Lot A26j-1 (étape 26) : cases de la 2033-B lues sur le journal de la location meublée (compta/preuves/cases-lmnp.js), intérêts d'emprunt
// que la dette d'un fournisseur ne bloque plus (journal-prets.js), clé base-cases-lmnp:<an> et sa lecture (api/_compta_cases_lmnp.js).
// Un test au moins par cas de docs/lancements/LOT-A26j-1.json. Montants (centimes), comptes, prêts, dates et libellés inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { casesDuJournal } from '../compta/preuves/cases-lmnp.js';
import { casesRangees } from '../api/_compta_cases_lmnp.js';
import { CLES, CLE_DECISIONS, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { depotMemoire } from '../api/_pieces.js';
import { J, T, LCL, APRES, AN as A_NOUVEAUX, CFGC, ep, pret } from './aide-journal-prets.js';

const req = createRequire(import.meta.url), REGLES = req('../config/liasse_is.json').resultat, CASES = req('../config/journal-entites.json').lmnp.cases_journal;
const AN = 2031, FOURNISSEUR = 'facture sans pièce', DETTE = /dette ou créance des à-nouveaux/, PREMIERE = /^première échéance de l'exercice/;
/** ligne [compte, débit, crédit, statut, raison] */
const E = (/** @type {any[][]} */ ...ls) => ({ lignes: ls.map(([compte, debit, credit, statut = 'reliee', raison = null]) => ({ compte, debit, credit, statut, raison })) });
const balance = (/** @type {any[]} */ es) => { /** @type {Record<string, any>} */ const b = {}; for (const l of es.flatMap((e) => e.lignes)) { b[l.compte] = b[l.compte] || { solde: 0 }; b[l.compte].solde += l.debit - l.credit; } return b; };
const cases = (/** @type {any[]} */ ecritures, o = {}) => casesDuJournal({ journal: { ecritures, balance: balance(ecritures), prets: [], listes: { refusees: [] }, ...o }, regles: REGLES, cases: CASES, attente: '471000' });

// lot A77-b11 (accord du fil « Finir déficits », 24/12) : 254 rendue, avec l'écart au tableau à côté, jamais ajouté au total ; 244 reste dehors
test('réglages : six cases, 254 rendue avec son écart au tableau, 244 calculée ailleurs reste dehors', () => assert.deepEqual(CASES, ['218', '230', '242', '254', '262', '294']));

test('total, prouvé et à prouver par raison ; produit au crédit, remboursement au débit ; statut du journal seule source', () => {
  const r = cases([E(['706000', 0, 900], ['512000', 900, 0, 'prouve']), E(['706000', 0, 400, 'a-prouver', 'séjour sans crédit']), E(['706000', 100, 0, 'a-prouver', 'séjour sans crédit']), E(['606300', 70, 0]), E(['616000', 30, 0, 'a-prouver', FOURNISSEUR]), E(['622600', 20, 0, 'a-prouver'])]);
  assert.deepEqual(r.cases['218'], { total: 1200, prouve: 900, a_prouver: [{ raison: 'séjour sans crédit', nombre: 2, montant: 300 }], lignes: 3 });
  assert.deepEqual(r.cases['242'], { total: 120, prouve: 70, a_prouver: [{ raison: FOURNISSEUR, nombre: 1, montant: 30 }, { raison: 'raison non écrite au journal', nombre: 1, montant: 20 }], lignes: 3 });
  for (const c of Object.values(r.cases)) assert.equal(c.total, c.prouve + c.a_prouver.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x.montant, 0));
});

test('case sans ligne : dite, jamais un 0 prouvé', () => {
  const r = cases([E(['606300', 70, 0])]);
  for (const c of ['230', '262']) assert.deepEqual(r.cases[c], { total: 0, prouve: 0, a_prouver: [], lignes: 0, note: 'aucune ligne au journal' });
});

test('compte sans case listé à part ; case non demandée nommée ; 6087 va en 234', () => {
  const r = cases([E(['698700', 5, 0]), E(['690000', 7, 0]), E(['635100', 9, 0]), E(['608700', 3, 0]), E(['164000', 4, 0])]);
  assert.deepEqual(r.non_rendues, ['234', '244', '306']); assert.deepEqual(r.sans_case, [{ compte: '690000', solde: 7 }]); assert.equal(r.cases['242'].total, 0);
});

test('somme différente du solde, montant ou statut illisible : case en erreur, aucun montant', () => {
  const es = [E(['606300', 70, 0]), E(['661100', 10, 0])];
  let r = cases(es, { balance: { 606300: { solde: 71 }, 661100: { solde: 10 } } }); assert.deepEqual(Object.keys(r.cases['242']), ['erreur']); assert.equal(r.cases['294'].prouve, 10);
  r = cases(es, { balance: { ...balance(es), 625100: { solde: 8 } } }); assert.ok(r.cases['242'].erreur, 'compte au solde sans aucune ligne');
  for (const f of [(/** @type {any} */ l) => { l.debit = '70'; }, (/** @type {any} */ l) => { l.credit = null; }, (/** @type {any} */ l) => { l.debit = 70.5; }, (/** @type {any} */ l) => { l.statut = 'zorglub'; }, (/** @type {any} */ l) => { l.debit = -70; }]) {
    const x = structuredClone(es); f(x[0].lignes[0]); r = cases(x, { balance: balance(es) }); assert.deepEqual(Object.keys(r.cases['242']), ['erreur']); assert.equal(r.cases['294'].prouve, 10);
  }
  for (const j of [null, {}, { ecritures: 'x', balance: {} }, { ecritures: [null], balance: {} }, { ecritures: [{}], balance: {} }]) { const x = casesDuJournal({ journal: j, regles: REGLES, cases: CASES, attente: '471000' }); assert.equal(x.erreur, 'journal-illisible'); assert.equal(x.cases, undefined); }
});

test('total du journal, pas la case définitive : attente, écritures refusées ; prêt ou échéance non partagés dits sur 294 seulement', () => {
  const es = [E(['606300', 70, 0]), E(['471000', 50, 0, 'a-prouver', 'x'])], prets = [{ pret: 'p1', complet: true }, { pret: 'p2', complet: false, raison: 'échéancier du prêt non déclaré' }, { pret: 'p3', complet: false, echeances_non_partagees: [{ date: '2031-05-05', raison: 'deux débits du prêt le même jour' }] }, { pret: 'p4', complet: false }];
  const r = cases(es, { prets, listes: { refusees: [{ source: 'x' }] } });
  assert.deepEqual(r.manques, ['compte d\'attente non soldé : des lignes n\'ont pas encore leur compte', 'écritures refusées par le journal : 1']);
  assert.deepEqual(r.cases['294'].manques, ['prêt p2 : échéancier du prêt non déclaré', 'prêt p3, échéance du 2031-05-05 : deux débits du prêt le même jour', 'prêt p4 : échéances incomplètes']); assert.equal(r.cases['242'].manques, undefined);
  assert.deepEqual(cases([E(['606300', 70, 0])]).manques, []);
});

// --- intérêts d'emprunt ---
const MOIS = [['2031-01-05', 1000, 100], ['2031-02-05', 1000, 90], ['2031-03-05', 1000, 80]], DEBITS = [['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -1090], ['p1', '2031-03-05', -1080]];
const ouvre = (/** @type {string[]} */ ...cs) => ({ ouvertures: [...A_NOUVEAUX, ...cs.map((compte) => ({ compte, debit: 0, credit: 7 }))] });
const interets = (/** @type {any} */ j) => ep(j).flatMap((/** @type {any} */ e) => e.lignes.filter((/** @type {any} */ l) => l.compte === '661900').map((/** @type {any} */ l) => [e.date.slice(5, 7), l.statut, l.raison]));
const un = (/** @type {any} */ o) => J(DEBITS, [T('p1')], { p1: LCL(100000, [...MOIS, APRES]) }, o);

test('dette d\'un fournisseur (compte 40) : sans effet sur un intérêt lu et débité ; la première échéance reste à prouver ; autres charges inchangées', () => {
  for (const c of ['401000', '408100', '404000']) { const r = interets(un(ouvre(c))); assert.deepEqual(r.map((x) => x[1]), ['a-prouver', 'reliee', 'reliee'], c); assert.match(r[0][2], PREMIERE); assert.doesNotMatch(r[0][2], DETTE); }
  const j = J([...DEBITS, ['charge', '2031-02-10', -33]], [T('p1')], { p1: LCL(100000, [...MOIS, APRES]) }, ouvre('408100'));
  const l = j.ecritures.find((/** @type {any} */ e) => e.source === 'A|r1|4').lignes[1]; assert.equal(l.statut, 'a-prouver'); assert.match(l.raison, DETTE);
});

test('autre dette ouverte, seule ou avec celle d\'un fournisseur, ou à-nouveaux absents : intérêts à prouver', () => {
  for (const cs of [['168800'], ['444000'], ['455000'], ['467000'], ['471000'], ['408100', '168800'], ['401000', '467000']]) { const r = interets(un(ouvre(...cs))); assert.ok(r.length === 3 && r.every((x) => x[1] === 'a-prouver' && DETTE.test(x[2])), cs.join()); }
  const r = interets(un({ ouvertures: null })); assert.ok(r.length === 3 && r.every((x) => x[1] === 'a-prouver' && /à-nouveaux non fournis/.test(x[2])));
});

test('première échéance : celle du premier tableau seulement ; débit de janvier absent : février garde sa preuve ; à zéro : raison jusqu\'aux premiers intérêts', () => {
  const t = [T('t1', 'lcl', { pretDe: 'p1', periode: { au: '2031-01-31' } }), T('t2', 'lcl', { pretDe: 'p1', periode: { du: '2031-02-01' } })], x = LCL(100000, [...MOIS, APRES]);
  assert.deepEqual(interets(J(DEBITS, t, { t1: x, t2: x })).map((y) => y[1]), ['a-prouver', 'reliee', 'reliee']);
  assert.deepEqual(interets(J(DEBITS.slice(1), [T('p1')], { p1: x })).map((y) => y.slice(0, 2)), [['02', 'reliee'], ['03', 'reliee']]);
  const zero = interets(J([['p1', '2031-02-05', -1090], ['p1', '2031-03-05', -1080]], [T('p1')], { p1: LCL(100000, [['2031-01-05', 0, 0], ...MOIS.slice(1), APRES]) }));
  assert.deepEqual(zero.map((y) => y.slice(0, 2)), [['02', 'a-prouver'], ['03', 'reliee']]); assert.match(zero[0][2], PREMIERE);
});

test('première échéance différée : les deux raisons ; échéance peut-être rendue : à prouver ; payée en deux débits : prouvée ; prêt refusé : dit sur 294', () => {
  const P = { cfgc: { prets: [{ ...CFGC.prets[0], compte_differes: '164890', delai_retard_jours: 7 }, ...CFGC.prets.slice(1)] } };
  let r = interets(J([['p1', '2031-02-05', -1200]], [T('p1')], { p1: LCL(100000, [['2030-12-05', 0, 0], ['2031-01-05', 0, 0, 0, 0, 50], ['2031-02-05', 1000, 200], ['2032-01-05', 100, 1]]) }, P));
  assert.deepEqual(r[0].slice(0, 2), ['01', 'a-prouver']); assert.match(r[0][2], PREMIERE); assert.match(r[0][2], /différés/);
  r = interets(J([...DEBITS, ['charge', '2031-02-20', 1090]], [T('p1')], { p1: LCL(100000, [...MOIS, APRES]) })); assert.equal(r[1][1], 'a-prouver'); assert.match(r[1][2], /peut-être rendue/); assert.equal(r[2][1], 'reliee');
  r = interets(J([DEBITS[0], ['p1', '2031-02-05', -1000, 'ECH PRET CAPITAL 05/02/2031'], ['p1', '2031-02-08', -90, 'ECH PRET SOLDE RETARD PRET 0042'], DEBITS[2]], [T('p1')], { p1: LCL(100000, [...MOIS, APRES]) }, P)); assert.deepEqual(r.map((x) => x[1]), ['a-prouver', 'reliee', 'reliee']);
  const j = J(DEBITS, [], {}); assert.equal(pret(j).complet, false);
  assert.match(casesDuJournal({ journal: j, regles: REGLES, cases: CASES, attente: '471000' }).cases['294'].manques[0], /^prêt p1 : /);
});

test('294 depuis un vrai journal : prouvé = intérêts des échéances payées, première exceptée ; intérêts courus à prouver', () => {
  const j = un({ ...ouvre('408100'), od: [{ journal: 'OD', date: '2031-12-31', piece: 'x', source: 'interets-courus|p1', lib: 'x', lignes: [{ compte: '661900', debit: 40, credit: 0, statut: 'a-prouver', raison: 'intérêts courus' }, { compte: '168800', debit: 0, credit: 40, statut: 'a-prouver', raison: 'intérêts courus' }] }] });
  const c = casesDuJournal({ journal: j, regles: REGLES, cases: CASES, attente: '471000' }).cases['294'];
  assert.equal(c.total, 310); assert.equal(c.prouve, 170); assert.deepEqual(c.a_prouver.map((/** @type {any} */ x) => x.montant), [100, 40]);
});

// --- clé rangée et lecture ---
/** base sans aucune donnée : le journal s'arrête, les trois clés le disent */
const vide = async () => { const depot = depotMemoire([]); const lancer = () => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits: { jeuActif: async () => null, faitsDuDoc: async () => [], lire: async () => new Map() }, banque: async () => ({ ok: true, lignes: [] }), porte: async () => {}, maintenant: () => '2031-12-31T01:00:00.000Z' }); return { depot, lancer }; };

test('journal arrêté : trois clés en erreur sous le même calcul, jamais un ancien chiffre ; la lecture le dit', async () => {
  const { depot, lancer } = await vide(); assert.equal(CLES(AN).length, 3); assert.equal(CLES(AN)[2], `base-cases-lmnp:${AN}`);
  await depot.etatEcrire(CLES(AN)[2], { cases: { 218: { total: 5, prouve: 5 } } });
  const r = await lancer(), lus = await Promise.all(CLES(AN).map((c) => depot.etatLire(c))); assert.equal(r.ok, false);
  assert.equal(new Set(lus.map((x) => x.calcul)).size, 1); assert.ok(lus.every((x) => x.erreur === r.code)); assert.equal(lus[2].cases, undefined);
  assert.deepEqual(await casesRangees(depot, AN, null), { etat: 'journal-en-erreur', maj: lus[2].maj });
});

test('mêmes sources : rien réécrit ; clé des cases d\'un autre calcul : les trois réécrites', async () => {
  const { depot, lancer } = await vide(); await lancer();
  /** @type {string[]} */ const ecrits = []; const ecrire = depot.etatEcrire.bind(depot); depot.etatEcrire = async (/** @type {string} */ k, /** @type {any} */ v) => { ecrits.push(k); return ecrire(k, v); }; /** @type {any} */ (depot).etatEcrirePlusieurs = undefined;
  assert.equal((await lancer()).deja, true); assert.deepEqual(ecrits, []);
  await ecrire(CLES(AN)[2], { ...(await depot.etatLire(CLES(AN)[2])), calcul: 'autre' }); assert.equal((await lancer()).deja, false); assert.deepEqual(ecrits, [CLES(AN)[2], ...CLES(AN)]);
});

test('lecture : à jour, absente, autre liasse, choix changé, ancienne version, illisible, lecture ratée', async () => {
  const { depot, lancer } = await vide(); await lancer(); const cle = CLES(AN)[2], { erreur: _e, ...tete } = await depot.etatLire(cle);
  const bon = { ...tete, liasse_maj: 'L', ...cases([E(['606300', 70, 0])]) }, etat = async (/** @type {any} */ v, m = 'L') => { await depot.etatEcrire(cle, v); return casesRangees(depot, AN, m); };
  const r = await etat(bon); assert.equal(r.etat, 'a-jour'); assert.equal(r.cases['242'].prouve, 70); assert.deepEqual(r.manques, []);
  const { version: _v, ...sansVersion } = bon;
  for (const [v, m] of [[bon, 'L2'], [{ ...bon, liasse_maj: null }, undefined], [{ ...bon, version: 'autre' }, 'L'], [sansVersion, 'L'], [{ ...bon, sources: { ...bon.sources, versions: ['autre'] } }, 'L'], [{ ...bon, sources: null }, 'L'], [{ ...bon, cases: 'x' }, 'L'], ['x', 'L']]) { const x = await etat(v, m); assert.equal(x.etat, 'a-recalculer', JSON.stringify(v).slice(0, 60)); assert.equal(x.cases, undefined); }
  await depot.etatEcrire(CLE_DECISIONS(AN), { version: 'x', decisions: {} }); assert.equal((await etat(bon)).etat, 'a-recalculer');
  assert.deepEqual(await casesRangees(/** @type {any} */ ({ etatLire: async () => null }), AN, 'L'), { etat: 'pas-calcule' });
  assert.deepEqual(await casesRangees(/** @type {any} */ ({ etatLire: async () => { throw new Error('saturé'); } }), AN, 'L'), { etat: 'lecture-ratee' });
});
