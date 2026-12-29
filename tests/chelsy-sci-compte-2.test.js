// Lot chelsy-sci-compte-2 (27/12/2026, fiche docs/lancements/LOT-chelsy-sci-compte-2.json, avis avant code « pro » ; règle
// chelsy-sci-compte-2 de config/decisions-compta.json, avis d'expert « pro », règle (A)) : compte des comptes courants des SCI (467 / 2674 /
// 468, sinon « à prouver » avec la raison exacte), effets en aval (liasse, borne IS, comparaison au grand livre, forme du FEC).
// Un test par cas réel et par piège de la fiche. Montants, dates, numéros d'écriture inventés ; aucun nom de société ni de personne écrit
// ici : les noms viennent de la config au moment du test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { classerComptesSci, deriverCfg, cfgSelonJournal, RAISONS_SCI, QUOI_SCI, LIMITE_SCI, ecartPassages, passagesSci } from '../compta/faits/compte-sci.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { refConfig } from '../compta/faits/don-fait.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { borneIs } from '../compta/faits/is-bornes.js';
import { LIASSE_IS } from '../api/_config.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { rangerJournalEntite, fecHistorique } from '../api/_compta_journal_entite.js';
import { rangerFormeFec } from '../api/_compta_fec_forme.js';
import { depotMemoire } from '../api/_pieces.js';
import { cleDoc, cleFait } from '../api/_faits.js';
import { RAISON_REPRIS } from '../compta/faits/journal-entite.js';
import { CFG as CFGR, dossier, journal as journalR, ouverture as ouvertureR } from './aide-reprise-n1.js';

const req = createRequire(import.meta.url);
const VJUR = req('../config/lecteurs.json')['jur-entite'];
const AN = 2025;

// ---------- règle seule, sur un réglage inventé ----------
const CHOIX = [{ id: 'r-essai', verdict: 'pro', premiere_annee: '2025' }]; // inventé
const NOMS = /** @type {Record<string, string>} */ ({ 'x.json:autre': 'Autre Essai', 'x.json:sci': 'Essai Murs' }); // inventé
const resoudre = (/** @type {any} */ r) => NOMS[String(r)] || null;
const SC = { 467: '467110', 468: '468110', 267: '267411' }; // inventé
const CFGT = (/** @type {any} */ o = {}, /** @type {any} */ s = {}) => ({
  comptes: { b1: '512000' }, reprise: {}, ouverture: { code: 'AN' }, alternatives: { 455000: ['267000'] }, comptes_a_prouver: { 455000: 'nature à prouver (essai)' },
  od: { sci: { produit: '761000', charge: '655000', regle_compte: 'r-essai', premier_fec: 2020, max_fec: 10, banques_fec: ['512000'], contreparties_admises: ['761000', '768000'],
    associes_non_sci: [{ ref: 'x.json:autre', forme: 'SARL' }], liste: [{ id: 'sci-1', compte_courant: '455000', sous_comptes: SC, ...s }], ...o } } }); // inventé
const SCI = (/** @type {any} */ o = {}) => ({ sci: [{ id: 'sci-1', exercice: `${AN}-12-31`, ir: true, parts: 10, parts_total: 100, ...o }], a_prouver: [] }); // inventé
const ASSOC = [{ forme: 'physique', nom: 'Personne Essai', parts: 60 }, { forme: 'morale', nom: 'SARL Autre Essai', parts: 40 }]; // inventé
const JUR = (/** @type {any} */ o = {}, /** @type {any[]} */ a = ASSOC, /** @type {any[]} */ st = a) => ({ version_code: VJUR, a_prouver: [], attestation: { signature_vue_le: '2026-01-02', associes: a }, statuts: { maj: '2024-01-01', associes: st }, ...o }); // inventé
/** journal d'un passage : écritures { journal, num, date, origine?, lignes: [compte, débit, crédit][] }, balance calculée */
const JN = (/** @type {any[]} */ es) => {
  const ecritures = es.map((x) => ({ origine: 'od', ...x, lignes: x.lignes.map(([compte, debit, credit]) => ({ compte, debit, credit })) }));
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const y of e.lignes) { const b = balance[y.compte] || (balance[y.compte] = { debit: 0, credit: 0, solde: 0 }); b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit; }
  return { ecritures, balance };
};
const AN_N = (/** @type {number} */ s) => ({ journal: 'AN', num: 'AN-1', date: `${AN}-01-01`, origine: 'ouverture', lignes: [['455000', Math.max(s, 0), Math.max(-s, 0)], ['101300', Math.max(-s, 0), Math.max(s, 0)]] }); // inventé
/** faits d'un FEC : [journal, num, date, compte, débit, crédit] */
const FEC = (/** @type {any[][]} */ l) => l.map(([journal_fec, n, date, compte_fec, debit, credit]) => ({ journal_fec, date, compte_fec, libelle_imprime: 'x', champs: { ecriture_num: String(n), debit, credit } }));
const AN_F = (/** @type {number} */ k, /** @type {number} */ s) => [['AN', 1, `${k}-01-01`, '455000', Math.max(s, 0), Math.max(-s, 0)], ['AN', 1, `${k}-01-01`, '101300', Math.max(-s, 0), Math.max(s, 0)]]; // inventé
/** à-nouveau du compte du cabinet dans un journal (lignes d'ouverture) @param {any} j */
const ouvDe = (j, c = '455000') => j.ecritures.filter((/** @type {any} */ x) => x.origine === 'ouverture').flatMap((/** @type {any} */ x) => x.lignes).filter((/** @type {any} */ y) => y.compte === c).reduce((t, /** @type {any} */ y) => t + y.debit - y.credit, 0);
// par défaut, FEC N-1 du cabinet dont la clôture du compte est l'à-nouveau du journal (seul point de départ lu ; GRAVE 1 du refus)
const juger = (/** @type {any} */ o = {}) => { const journal = o.journal || JN([AN_N(5000)]); return /** @type {any} */ (classerComptesSci({ an: AN, cfg: CFGT(), journal, fec: FEC(AN_F(AN - 1, ouvDe(journal))), fecHisto: { lus: {}, coupe: null }, sci: SCI(), jur: JUR(), choix: CHOIX, resoudre, ouvertureLue: false, ...o })); }; // inventé
const d1 = (/** @type {any} */ o = {}) => juger(o).decisions[0];
/** FEC des exercices k (lus) : { k: faits } ; historique standard : 2023 et 2024 rangés, chaîne juste */
const fecs = (/** @type {Record<string, any[][]>} */ m) => Object.fromEntries(Object.entries(m).map(([k, l]) => [k, FEC(l)]));

test('cas 2 (sci-2) : solde débiteur, aucun fonds versé depuis la banque, OD vers le compte d\'un associé sans banque : 467 prouvé, R-467 avec le repère', () => {
  const h = fecs({ 2023: [...AN_F(2023, 0), ['OD', 5, '2023-05-02', '455000', 3000, 0], ['OD', 5, '2023-05-02', '761000', 0, 3000]], // inventé : quote-part
    2024: [...AN_F(2024, 3000), ['OD', 9, '2024-03-01', '455100', 1000, 0], ['OD', 9, '2024-03-01', '455000', 0, 1000], ['OD', 12, '2024-06-01', '455000', 2500, 0], ['OD', 12, '2024-06-01', '761000', 0, 2500]] }); // inventé
  const j = JN([AN_N(4500), { journal: 'BQ1', num: 'BQ1-1', date: '2025-03-01', origine: 'banque', lignes: [['512000', 500, 0], ['455000', 0, 500]] }]); // inventé : remboursement reçu
  const d = d1({ journal: j, fec: h['2024'], fecHisto: { lus: { 2023: h['2023'] }, coupe: null } });
  assert.deepEqual([d.statut, d.cas, d.compte, d.compte_cabinet, d.fonds_verses, d.repere], ['prouve', 'R-467', SC[467], '455000', 0, 'à-nouveau 2023']);
  assert.equal(d.raison, RAISONS_SCI.R467('à-nouveau 2023', 'FEC 2023-2024', AN));
  assert.deepEqual(d.historique, { de: 2023, a: 2024, manque: [2020, 2021, 2022] });
  assert.deepEqual(d.comptes, [SC[467]]);
});

test('cas 3 (sci-3) : versements anciens (une écriture débite aussi les titres), pertes jusqu\'au solde créditeur, puis quotes-parts, intérêts et pertes : 467, versements avant le repère sans effet', () => {
  const h = fecs({ 2020: [['BQ', 3, '2020-02-01', '455000', 8000, 0], ['BQ', 3, '2020-02-01', '261000', 100, 0], ['BQ', 3, '2020-02-01', '512000', 0, 8100], // inventé : versement et titres, crédit banque
    ['OD', 7, '2020-12-31', '455000', 0, 9000], ['OD', 7, '2020-12-31', '655000', 9000, 0]], // inventé : perte imputée, solde créditeur fin 2020
  2021: [...AN_F(2021, -1000), ['OD', 2, '2021-12-31', '455000', 0, 200], ['OD', 2, '2021-12-31', '655000', 200, 0]], // inventé : créditeur fin 2021 (repère)
  2022: [...AN_F(2022, -1200), ['OD', 4, '2022-06-30', '455000', 5000, 0], ['OD', 4, '2022-06-30', '761000', 0, 5000]], // inventé : quote-part
  2023: [...AN_F(2023, 3800)],
  2024: [...AN_F(2024, 3800), ['OD', 46, '2024-06-28', '455000', 0, 900], ['OD', 46, '2024-06-28', '661000', 900, 0], ['OD', 47, '2024-12-31', '455000', 300, 0], ['OD', 47, '2024-12-31', '768000', 0, 300]] }); // inventé : perte, intérêts
  const d = d1({ journal: JN([AN_N(3200)]), fec: h['2024'], fecHisto: { lus: { 2020: h['2020'], 2021: h['2021'], 2022: h['2022'], 2023: h['2023'] }, coupe: null } });
  assert.deepEqual([d.statut, d.cas, d.compte, d.fonds_verses, d.repere], ['prouve', 'R-467', SC[467], 0, '2021-12-31']);
  assert.match(d.raison, /\(2021-12-31, FEC 2020-2024 et journal 2025\)/);
});

test('cas 4 et 19 : FEC anciens non rangés, exercice manquant ou chaîne rompue après le repère, premier exercice ouvert débiteur : R-HISTO ; rupture avant le repère sans effet', () => {
  // état réel : FEC N-1 seul, ouvert débiteur, jamais ≤ 0 ensuite
  let d = d1({ journal: JN([AN_N(4000)]), fec: FEC(AN_F(2024, 4000)) });
  assert.deepEqual([d.statut, d.cas, d.compte], ['a-prouver', 'R-HISTO', '455000']);
  assert.equal(d.raison, RAISONS_SCI.HISTO('FEC de 2020-2023 non rangés ; premier exercice lu (2024) ouvert débiteur sans solde ≤ 0 ensuite'));
  assert.deepEqual(d.comptes, ['455000', '267000']);
  // repère en 2021 mais 2022 manquant : partie contiguë 2023-2024 sans repère
  const h = fecs({ 2021: [...AN_F(2021, -10)], 2023: [...AN_F(2023, 4000)], 2024: [...AN_F(2024, 4000)] });
  d = d1({ journal: JN([AN_N(4000)]), fec: h['2024'], fecHisto: { lus: { 2021: h['2021'], 2023: h['2023'] }, coupe: null } });
  assert.equal(d.cas, 'R-HISTO'); assert.match(d.raison, /FEC de 2020-2022 non rangés/);
  // chaîne rompue après le repère (à-nouveau 2024 ≠ clôture 2023)
  const r = fecs({ 2023: [...AN_F(2023, -10)], 2024: [...AN_F(2024, 4000)] });
  d = d1({ journal: JN([AN_N(4000)]), fec: r['2024'], fecHisto: { lus: { 2023: r['2023'] }, coupe: null } });
  assert.equal(d.cas, 'R-HISTO'); assert.match(d.raison, /chaîne des à-nouveaux rompue en 2024 après le dernier solde ≤ 0/);
  // rupture AVANT le repère : sans effet
  const v = fecs({ 2022: [...AN_F(2022, 77)], 2023: [...AN_F(2023, 0)], 2024: [...AN_F(2024, 0), ['OD', 3, '2024-05-05', '455000', 4000, 0], ['OD', 3, '2024-05-05', '761000', 0, 4000]] }); // inventé
  d = d1({ journal: JN([AN_N(4000)]), fec: v['2024'], fecHisto: { lus: { 2022: v['2022'], 2023: v['2023'] }, coupe: null } });
  assert.deepEqual([d.cas, d.repere], ['R-467', 'à-nouveau 2024']);
  // FEC N-1 absent, aucune ouverture rangée : solde de départ de N non lu, jamais un 0 pris pour un repère
  d = d1({ journal: JN([{ journal: 'OD', num: 'OD-1', date: '2025-06-30', lignes: [['455000', 4000, 0], ['761000', 0, 4000]] }]), fec: [] });
  assert.equal(d.cas, 'R-HISTO'); assert.match(d.raison, /solde de départ de 2025 non lu/);
  // solde de l'historique différent du solde jugé (balance du journal) : jamais un classement
  const jx = JN([{ journal: 'OD', num: 'OD-1', date: '2025-06-30', lignes: [['455000', 4000, 0], ['761000', 0, 4000]] }]); // inventé
  d = d1({ journal: { ...jx, balance: { ...jx.balance, 455000: { debit: 4001, credit: 0, solde: 4001 } } } }); // inventé
  assert.equal(d.cas, 'R-HISTO'); assert.equal(d.raison, RAISONS_SCI.HISTO('solde de l\'historique différent du solde du journal'));
  // le même avec le FEC N-1 du cabinet (à-nouveau 0 lu) : jugé
  d = d1({ journal: JN([{ journal: 'OD', num: 'OD-1', date: '2025-06-30', lignes: [['455000', 4000, 0], ['761000', 0, 4000]] }]) });
  assert.equal(d.cas, 'R-467');
});

test('cas 6 et 15 : contreparties d\'un débit après le repère : banque de la liste = fonds versés (journal sans effet), 761 et 768 admis, banque hors liste, 471, 580, compte d\'associé ou écriture mêlée : R-ECRITURE', () => {
  const avec = (/** @type {any[][]} */ lignes, journal = 'OD') => d1({ journal: JN([AN_N(0), { journal, num: 'X-1', date: '2025-04-01', lignes }]) });
  assert.equal(avec([['455000', 4000, 0], ['761000', 0, 4000]]).cas, 'R-467');
  assert.equal(avec([['455000', 4000, 0], ['768000', 0, 4000]]).cas, 'R-467');
  for (const j of ['BQ1', 'OD', 'ZZ']) { const d = avec([['455000', 4000, 0], ['512000', 0, 4000]], j); assert.deepEqual([d.cas, d.fonds_verses, d.compte], ['R-267', 4000, SC[267]], j); }
  for (const c of ['512900', '530000', '471000', '580000', '455100', '411000']) {
    const d = avec([['455000', 4000, 0], [c, 0, 4000]]);
    assert.deepEqual([d.statut, d.cas], ['a-prouver', 'R-ECRITURE'], c);
    assert.equal(d.raison, RAISONS_SCI.ECRITURE('écriture OD X-1 du 2025-04-01'));
  }
  assert.equal(avec([['455000', 4000, 0], ['512000', 0, 3000], ['455100', 0, 1000]]).cas, 'R-ECRITURE', 'écriture mêlée');
  assert.equal(avec([['455000', 4000, 0], ['512000', 0, 3000], ['761000', 0, 1000]]).cas, 'R-ECRITURE', 'banque et quote-part mêlées');
});

test('cas 7 : fonds versés après le repère inférieurs au solde : R-MIXTE sans découpage ; au moins égaux : 2674 R-267 ; avant le repère seulement : 467', () => {
  const j = (/** @type {number} */ v) => JN([AN_N(0), { journal: 'BQ1', num: 'B-1', date: '2025-02-01', lignes: [['455000', v, 0], ['512000', 0, v]] }, { journal: 'OD', num: 'O-1', date: '2025-06-30', lignes: [['455000', 3000, 0], ['761000', 0, 3000]] }]); // inventé
  let d = d1({ journal: j(1000) });
  assert.deepEqual([d.statut, d.cas, d.compte, d.fonds_verses], ['a-prouver', 'R-MIXTE', '455000', 1000]); assert.equal(d.raison, RAISONS_SCI.MIXTE);
  d = d1({ journal: JN([AN_N(0), { journal: 'BQ1', num: 'B-1', date: '2025-02-01', lignes: [['455000', 5000, 0], ['512000', 0, 5000]] }, { journal: 'OD', num: 'O-2', date: '2025-07-01', lignes: [['455000', 0, 1000], ['655000', 1000, 0]] }]) });
  assert.deepEqual([d.statut, d.cas, d.compte, d.fonds_verses], ['prouve', 'R-267', SC[267], 5000]);
  assert.equal(d.raison, RAISONS_SCI.R267('à-nouveau 2025', 1, 'FEC 2024'));
  d = d1({ journal: JN([AN_N(0), { journal: 'BQ1', num: 'B-1', date: '2025-02-01', lignes: [['455000', 5000, 0], ['512000', 0, 5000]] }, { journal: 'OD', num: 'O-2', date: '2025-03-01', lignes: [['455000', 0, 6000], ['655000', 6000, 0]] }, { journal: 'OD', num: 'O-3', date: '2025-06-30', lignes: [['455000', 3000, 0], ['761000', 0, 3000]] }]) });
  assert.deepEqual([d.cas, d.repere, d.fonds_verses], ['R-467', '2025-03-01', 0]);
});

test('cas 1, 8, 21 : solde créditeur : 468 si la SCI n\'est pas associée ; jur absent, listes différentes, réserve, personne morale non listée : R-ASSOCIES ; nom de la SCI d\'une source nommée égal : R-ASSOCIEE, 455 gardé', () => {
  const cr = (/** @type {any} */ o = {}) => d1({ journal: JN([AN_N(-5000)]), ...o });
  let d = cr();
  assert.deepEqual([d.statut, d.cas, d.compte, d.comptes], ['prouve', 'R-468', SC[468], [SC[468]]]); assert.equal(d.raison, RAISONS_SCI.R468(AN));
  for (const [o, m] of /** @type {any[]} */ ([[{ jur: null }, /jeu jur absent/], [{ jur: JUR({}, ASSOC, [ASSOC[0]]) }, /différents/], [{ jur: JUR({ a_prouver: ['réserve'] }) }, /réserves/], [{ jur: JUR({ version_code: 'jur-ancien' }) }, /autre version/], [{ jur: JUR({ attestation: { associes: ASSOC } }) }, /non signée/],
    [{ jur: JUR({}, [ASSOC[0], { forme: 'morale', nom: 'SARL Autre Essai Holding', parts: 40 }]) }, /non identifiée et nom de la SCI sans source nommée/]])) {
    d = cr(o); assert.deepEqual([d.statut, d.cas, d.compte], ['a-prouver', 'R-ASSOCIES', '455000'], String(m)); assert.match(d.raison, m);
  }
  // égalité stricte après normaliserNom, jamais « contient »
  d = cr({ jur: JUR({}, [ASSOC[0], { forme: 'morale', nom: 's.a.r.l. autre-essai', parts: 40 }]) }); assert.equal(d.cas, 'R-468');
  // SCI associée de l'entité : nom lu dans une source nommée
  const cfg = CFGT({}, { nom_source: { ref: 'x.json:sci', source: 'statuts de la SCI (essai)' } });
  d = cr({ cfg, jur: JUR({}, [ASSOC[0], { forme: 'morale', nom: 'ESSAI MURS', parts: 40 }]) });
  assert.deepEqual([d.statut, d.cas, d.compte], ['prouve', 'R-ASSOCIEE', '455000']); assert.equal(d.raison, RAISONS_SCI.ASSOCIEE('statuts de la SCI (essai)'));
  // même nom sans source nommée : R-ASSOCIES
  d = cr({ jur: JUR({}, [ASSOC[0], { forme: 'morale', nom: 'ESSAI MURS', parts: 40 }]) }); assert.equal(d.cas, 'R-ASSOCIES');
});

test('cas 9 : parts non lues (jeu absent, SCI absente, parts nulles) : R-PARTS ; solde nul : compte du cabinet gardé, aucune case touchée', () => {
  for (const o of [{ sci: null }, { sci: { sci: [], a_prouver: [] } }, { sci: SCI({ parts: 0 }) }, { sci: SCI({ exercice: '2024-12-31' }) }]) {
    const d = d1(o); assert.deepEqual([d.statut, d.cas, d.compte, d.raison], ['a-prouver', 'R-PARTS', '455000', RAISONS_SCI.PARTS]);
  }
  const d = d1({ journal: JN([]) });
  assert.deepEqual([d.statut, d.cas, d.compte, d.raison], ['prouve', 'nul', '455000', RAISONS_SCI.NUL]);
  // MOYEN 2 (relecture 3) : un solde nul ne dérive rien : réglage brut pour ce compte (comptes à prouver et alternatives gardés)
  const C = CFGT();
  assert.equal(deriverCfg(C, [d]), C);
});

test('cas 10 : sens qui change : ouverture créditrice puis versements (repère dans N) ; ouverture débitrice, clôture créditrice : 468 jamais 267 ; solde ≤ 0 au milieu de N = repère', () => {
  let d = d1({ journal: JN([AN_N(-1000), { journal: 'BQ1', num: 'B-1', date: '2025-05-01', lignes: [['455000', 3000, 0], ['512000', 0, 3000]] }]) });
  assert.deepEqual([d.cas, d.repere, d.fonds_verses], ['R-267', 'à-nouveau 2025', 3000]);
  d = d1({ journal: JN([AN_N(4000), { journal: 'BQ1', num: 'B-1', date: '2025-05-01', lignes: [['512000', 6000, 0], ['455000', 0, 6000]] }]) });
  assert.deepEqual([d.cas, d.compte], ['R-468', SC[468]]);
  d = d1({ journal: JN([AN_N(1000), { journal: 'BQ1', num: 'B-1', date: '2025-03-01', lignes: [['512000', 1500, 0], ['455000', 0, 1500]] }, { journal: 'OD', num: 'O-1', date: '2025-09-01', lignes: [['455000', 2000, 0], ['761000', 0, 2000]] }]) });
  assert.deepEqual([d.cas, d.repere], ['R-467', '2025-03-01']);
});

test('cas 11 : règle absente ou non « pro » : R-REGLE, état d\'aujourd\'hui ; subdivision absente : R-SOUS-COMPTE pour cette SCI seule', () => {
  for (const choix of [[], [{ id: 'r-essai', verdict: 'en attente', premiere_annee: '2025' }]]) {
    const r = juger({ choix });
    assert.deepEqual([r.decisions[0].cas, r.decisions[0].statut, r.change], ['R-REGLE', 'a-prouver', false]);
    assert.equal(r.decisions[0].raison, RAISONS_SCI.REGLE('r-essai')); assert.equal(r.cfgDerive, r.cfgDerive && CFGT().comptes_a_prouver ? r.cfgDerive : null);
    assert.deepEqual(r.cfgDerive.comptes_a_prouver, CFGT().comptes_a_prouver); assert.deepEqual(r.cfgDerive.alternatives, CFGT().alternatives);
  }
  const d = d1({ cfg: CFGT({}, { sous_comptes: { 467: '467110' } }), journal: JN([AN_N(-10)]) });
  assert.deepEqual([d.cas, d.statut, d.compte], ['R-SOUS-COMPTE', 'a-prouver', '455000']); assert.equal(d.raison, RAISONS_SCI.SOUS_COMPTE('468'));
});

test('cas 14 : réglage absent (autre entité) ou exercice avant la première année de la règle : rien ne change', () => {
  assert.equal(juger({ cfg: { ...CFGT(), od: { sci: { ...CFGT().od.sci, regle_compte: undefined } } } }), null);
  assert.equal(juger({ an: 2024 }), null);
  const fci = journalDe('FCI');
  assert.equal(classerComptesSci({ an: AN, cfg: fci, journal: JN([]), fec: [] }), null);
});

test('cas 15 : lecture coupée (max_fec dépassé ou faits ≠ lignes du jeu) : R-PLAFOND, jamais un classement ; sans effet sur un solde créditeur sauf coupe du FEC N-1', () => {
  let d = d1({ fecHisto: { lus: {}, coupe: 'max_fec dépassé (essai)' } });
  assert.deepEqual([d.cas, d.statut, d.raison], ['R-PLAFOND', 'a-prouver', RAISONS_SCI.PLAFOND('max_fec dépassé (essai)')]);
  d = d1({ journal: JN([AN_N(-5)]), fecHisto: { lus: {}, coupe: 'x' } });
  assert.equal(d.cas, 'R-468');
  // FAIBLE 5 : lecture du FEC N-1 coupée (faits ≠ lignes, ou lignes du jeu illisibles) : l'à-nouveau de N n'est pas sûr, même un solde créditeur
  for (const j of [JN([AN_N(-5)]), JN([AN_N(5)]), JN([])]) {
    d = d1({ journal: j, fecHisto: { lus: {}, coupe: 'FEC 2024 : lignes du jeu illisibles', coupeN1: true } });
    assert.deepEqual([d.cas, d.statut, d.raison], ['R-PLAFOND', 'a-prouver', RAISONS_SCI.PLAFOND('FEC 2024 : lignes du jeu illisibles')]);
  }
});

// ---------- refus de la relecture du 27/12 (GRAVE 1, FAIBLE 6, 7, 8, 9) ----------
// an 2026 : à-nouveaux de l'ouverture rangée (lot ouverture-lue-1), qui peut porter la SCI sur sa subdivision décidée en 2025
const AN26 = AN + 1;
const ouv26 = (/** @type {any[][]} */ l) => ({ journal: 'AN', num: 'AN-1', date: `${AN26}-01-01`, origine: 'ouverture', lignes: l }); // inventé
const j26 = (/** @type {any} */ o = {}) => ({ an: AN26, sci: SCI({ exercice: `${AN26}-12-31` }), ouvertureLue: true, fec: FEC(AN_F(AN, 0)), ...o }); // inventé

test('GRAVE 1 : an 2026, ouverture rangée portant la subdivision 468 venue de 2025 : jamais « prouve » (ni 468 sur le seul mouvement de 455000, ni 467 sur un faux à-nouveau 0)', () => {
  const rembourse = JN([ouv26([[SC[468], 0, 5000], ['512000', 5000, 0]]), { journal: 'BQ1', num: 'B-1', date: `${AN26}-03-01`, origine: 'banque', lignes: [['512000', 700, 0], ['455000', 0, 700]] }]); // inventé
  const quotePart = JN([ouv26([[SC[468], 0, 5000], ['512000', 5000, 0]]), { journal: 'OD', num: 'O-1', date: `${AN26}-06-30`, lignes: [['455000', 4000, 0], ['761000', 0, 4000]] }]); // inventé
  for (const journal of [rembourse, quotePart]) {
    const d = d1(j26({ journal }));
    assert.deepEqual([d.statut, d.cas, d.compte], ['a-prouver', 'R-HISTO', '455000']);
    assert.equal(d.raison, RAISONS_SCI.HISTO(`à-nouveaux de ${AN26} lus dans l'ouverture rangée, pas dans le FEC ${AN} du cabinet : solde de départ du compte et de ses subdivisions non rapproché`));
    assert.deepEqual(d.comptes, ['455000', '267000']);
    // même sans le drapeau d'ouverture, la subdivision mouvementée suffit à refuser
    const e = d1(j26({ journal, ouvertureLue: false }));
    assert.deepEqual([e.statut, e.cas], ['a-prouver', 'R-HISTO']);
  }
});

test('GRAVE 1 : an 2026, ouverture rangée portant 455000 (débiteur ou créditeur) : R-HISTO, jamais « prouve » ; solde nul : jamais « prouve » non plus', () => {
  for (const s of [4000, -4000]) {
    const journal = JN([ouv26([['455000', Math.max(s, 0), Math.max(-s, 0)], ['512000', Math.max(-s, 0), Math.max(s, 0)]]), { journal: 'OD', num: 'O-1', date: `${AN26}-06-30`, lignes: [['455000', 300, 0], ['761000', 0, 300]] }]); // inventé
    const d = d1(j26({ journal, fec: FEC(AN_F(AN, s)) }));
    assert.deepEqual([d.statut, d.cas, d.compte], ['a-prouver', 'R-HISTO', '455000'], String(s));
  }
  const d = d1(j26({ journal: JN([]) }));
  assert.deepEqual([d.statut, d.cas], ['a-prouver', 'R-HISTO']);
});

test('GRAVE 1 : FEC N-1 du cabinet : subdivision ou alternative de la SCI avec un à-nouveau ou une ligne, compte absent du FEC N-1, à-nouveau du journal différent de la clôture du FEC : R-HISTO, jamais « prouve »', () => {
  // subdivision avec à-nouveau (le cabinet l'a déjà utilisée) : jamais jugé, quel que soit le sens
  for (const [k, s] of /** @type {any[]} */ ([['468', -2000], ['467', 2000], ['267', 2000]])) {
    const journal = JN([AN_N(3000), { journal: 'AN', num: 'AN-2', date: `${AN}-01-01`, origine: 'ouverture', lignes: [[SC[k], Math.max(s, 0), Math.max(-s, 0)], ['101300', Math.max(-s, 0), Math.max(s, 0)]] }]); // inventé
    const d = d1({ journal });
    assert.deepEqual([d.statut, d.cas, d.compte], ['a-prouver', 'R-HISTO', '455000'], k);
    assert.equal(d.raison, RAISONS_SCI.HISTO(`subdivision ${SC[k]} de la SCI déjà mouvementée dans l'exercice : solde de la SCI réparti, non jugé`));
  }
  // subdivision avec une ligne de l'exercice (sans à-nouveau), solde créditeur du compte du cabinet
  let d = d1({ journal: JN([AN_N(-3000), { journal: 'OD', num: 'O-1', date: '2025-05-05', lignes: [[SC[467], 10, 0], ['761000', 0, 10]] }]) });
  assert.deepEqual([d.statut, d.cas], ['a-prouver', 'R-HISTO']);
  // alternative du compte (267000) mouvementée : solde peut-être porté ailleurs par le cabinet
  d = d1({ journal: JN([AN_N(-3000), { journal: 'AN', num: 'AN-2', date: `${AN}-01-01`, origine: 'ouverture', lignes: [['267000', 500, 0], ['101300', 0, 500]] }]) });
  assert.deepEqual([d.statut, d.cas], ['a-prouver', 'R-HISTO']); assert.match(d.raison, /267000/);
  // compte du cabinet absent du FEC N-1 (aucun à-nouveau lu, pas un 0 lu)
  const sansCompte = FEC([['AN', 1, `${AN - 1}-01-01`, '512000', 100, 0], ['AN', 1, `${AN - 1}-01-01`, '101300', 0, 100]]); // inventé
  for (const s of [-500, 500]) {
    d = d1({ journal: JN([{ journal: 'OD', num: 'O-1', date: '2025-05-05', lignes: [['455000', Math.max(s, 0), Math.max(-s, 0)], ['761000', Math.max(-s, 0), Math.max(s, 0)]] }]), fec: sansCompte }); // inventé
    assert.deepEqual([d.statut, d.cas], ['a-prouver', 'R-HISTO'], String(s));
    assert.equal(d.raison, RAISONS_SCI.HISTO(`compte 455000 absent du FEC ${AN - 1} du cabinet : solde de départ non lu`));
  }
  d = d1({ journal: JN([]), fec: sansCompte });
  assert.deepEqual([d.statut, d.cas], ['a-prouver', 'R-HISTO']);
  // à-nouveau du journal différent de la clôture du FEC N-1 (compte créditeur : jamais jugé sur un autre départ)
  d = d1({ journal: JN([AN_N(-5000)]), fec: FEC(AN_F(AN - 1, -4000)) });
  assert.deepEqual([d.statut, d.cas], ['a-prouver', 'R-HISTO']);
  assert.equal(d.raison, RAISONS_SCI.HISTO(`à-nouveau ${AN} du journal différent de la clôture du FEC ${AN - 1} pour le compte 455000`));
  // FEC N-1 absent : même un solde créditeur n'est pas jugé
  d = d1({ journal: JN([AN_N(-5000)]), fec: [] });
  assert.deepEqual([d.statut, d.cas], ['a-prouver', 'R-HISTO']); assert.match(d.raison, /solde de départ de 2025 non lu/);
});

test('FAIBLE 6 et 8 : solde non entier : R-SOLDE (raison propre) ; première année de la règle illisible : R-REGLE', () => {
  const jx = JN([AN_N(5000)]);
  const d = d1({ journal: { ...jx, balance: { ...jx.balance, 455000: { debit: 5000.5, credit: 0, solde: 5000.5 } } } }); // inventé
  assert.deepEqual([d.statut, d.cas, d.raison], ['a-prouver', 'R-SOLDE', RAISONS_SCI.SOLDE]);
  for (const premiere_annee of ['x', '', null, 2025.5, '20255']) {
    const e = d1({ choix: [{ id: 'r-essai', verdict: 'pro', premiere_annee }], journal: JN([AN_N(-10)]) });
    assert.deepEqual([e.statut, e.cas], ['a-prouver', 'R-REGLE'], String(premiere_annee));
  }
});

test('FAIBLE 7 et 9 : limite écrite dans chaque décision : ordre arbitraire des écritures du même jour ; banques_fec qui contient un compte encore « à prouver »', () => {
  const d = d1();
  assert.equal(d.limite, LIMITE_SCI([])); assert.match(d.limite, /même jour/);
  const c = CFGT(); c.comptes_a_prouver['512000'] = 'nature à prouver (essai)'; // inventé
  assert.equal(d1({ cfg: c }).limite, LIMITE_SCI(['512000']));
  // réglage réel : le compte du dépôt à terme (repris) est cité
  const r = /** @type {any} */ (classerComptesSci({ an: AN, cfg: journalDe('CHELSY'), journal: JN([]), fec: [], sci: SCI0(), jur: JUR0() }));
  const cites = journalDe('CHELSY').od.sci.banques_fec.filter((/** @type {string} */ b) => journalDe('CHELSY').comptes_a_prouver[b] || journalDe('CHELSY').comptes_a_prouver[journalDe('CHELSY').reprise[b]]);
  assert.ok(cites.length >= 2);
  for (const x of r.decisions) assert.equal(x.limite, LIMITE_SCI(cites));
});

// ---------- dérivation du réglage ----------
test('cas 5 et 12 : décision « prouve » : compte du cabinet retiré ENSEMBLE des comptes à prouver et des alternatives, renvoyé au compte choisi (reprise, noms, contreparties, od.sci.liste) ; non décidé : les deux gardés', () => {
  const C = { ...CFGT(), compte_libelle: { regles: ['r'], noms: { ESSAI: '455000' } }, contreparties: { r: '455000' }, correspondance: {}, causes: {} };
  const dec = { quoi: QUOI_SCI('sci-1'), sci: 'sci-1', compte_cabinet: '455000', compte: SC[468], cas: 'R-468', statut: 'prouve' };
  const c = deriverCfg(C, [dec]);
  assert.equal(c.comptes_a_prouver['455000'], undefined); assert.equal(c.alternatives['455000'], undefined);
  assert.equal(c.reprise['455000'], SC[468]); assert.equal(c.compte_libelle.noms.ESSAI, SC[468]); assert.equal(c.contreparties.r, SC[468]);
  assert.deepEqual(c.od.sci.liste[0], { ...C.od.sci.liste[0], compte_courant: SC[468], compte_cabinet: '455000', decide: true, alternatives_cabinet: ['267000'] });
  assert.equal(c.correspondance[SC[468]], '455000'); assert.equal(c.causes['455000'].cause, 'explique'); assert.equal(c.causes['455000'].meme_solde, true);
  assert.equal(C.comptes_a_prouver['455000'], 'nature à prouver (essai)', 'réglage d\'origine inchangé');
  const n = deriverCfg(C, [{ ...dec, statut: 'a-prouver' }]);
  assert.equal(n, C);
});

test('cas 20 et 21 : liasse et borne sur un jeu journal SANS décision (ancien passage) : réglage brut, jamais « décidé » ; avec décision : réglage dérivé', () => {
  const C = CFGT();
  assert.equal(cfgSelonJournal(C, { statuts: [] }), C);
  assert.equal(cfgSelonJournal(C, null), C);
  const j = { statuts: [{ quoi: QUOI_SCI('sci-1'), sci: 'sci-1', compte_cabinet: '455000', compte: SC[467], cas: 'R-467', statut: 'prouve' }] };
  assert.equal(cfgSelonJournal(C, j).reprise['455000'], SC[467]);
  // une SCI inconnue du réglage, ou un point mal nommé, n'est jamais lu
  assert.equal(cfgSelonJournal(C, { statuts: [{ ...j.statuts[0], sci: 'sci-9', quoi: QUOI_SCI('sci-9') }] }), C);
  assert.equal(cfgSelonJournal(C, { statuts: [{ ...j.statuts[0], quoi: 'compte SCI sci-2' }] }), C);
});

// ---------- réglage réel de l'entité (données inventées de même forme qu'en base) ----------
const CFG0 = { ...journalDe('CHELSY'), arretes: false };
const S0 = CFG0.od.sci;
const [S1, S2, S3] = S0.liste;
const nomDe = (/** @type {string} */ compte) => Object.keys(CFG0.compte_libelle.noms).find((k) => CFG0.compte_libelle.noms[k] === compte); // lu en config
const ASSOC_REEL = () => S0.associes_non_sci.map((/** @type {any} */ x) => ({ forme: 'morale', nom: `${x.forme} ${refConfig(x.ref)}`, parts: 40 })).concat([{ forme: 'physique', nom: 'Personne Essai', parts: 60 }]); // nom lu en config
const JUR0 = () => ({ version_code: VJUR, a_prouver: [], attestation: { signature_vue_le: '2026-12-22', associes: ASSOC_REEL() }, statuts: { maj: '2024-01-01', associes: ASSOC_REEL() } }); // inventé
const SCI0 = () => ({ sci: S0.liste.map((/** @type {any} */ s) => ({ id: s.id, exercice: `${AN}-12-31`, ir: true, parts: 10, parts_total: 100, resultat_n1: 1000, affectation_lue: false, raison_affectation: 'essai' })), a_prouver: [] }); // inventé
// FEC 2024 de même forme que celui rangé : à-nouveaux des trois comptes (sci-1 créditeur, sci-2 et sci-3 débiteurs), écritures BQ et OD
const FEC24 = () => FEC([['AN', 1, '2024-01-01', S1.compte_courant, 0, 20000], ['AN', 1, '2024-01-01', S2.compte_courant, 3000, 0], ['AN', 1, '2024-01-01', S3.compte_courant, 6000, 0], ['AN', 1, '2024-01-01', '512000', 11000, 0], ['AN', 1, '2024-01-01', '101300', 0, 0],
  ['BQ', 7, '2024-01-17', S1.compte_courant, 0, 1000], ['BQ', 7, '2024-01-17', '512000', 1000, 0], ['OD', 44, '2024-04-04', S2.compte_courant, 500, 0], ['OD', 44, '2024-04-04', '761000', 0, 500]]); // inventé
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const CL = (/** @type {any[][]} */ l) => ({ colonnes: COL, lignes: l, compteurs: { lignes: l.length } });
const LIGNES = () => [['l1', 'chelsy-ca-courant', '2025-03-15', 700, `Virement SCI ${nomDe(S1.compte_courant)} rembcc`, 'chelsy-avances', null, null, 'a-prouver', 'r', null], // inventé
  ['l2', 'chelsy-ca-courant', '2025-04-15', 400, `Virement SCI ${nomDe(S2.compte_courant)} rembcc`, 'chelsy-avances', null, null, 'a-prouver', 'r', null]]; // inventé
const run = (/** @type {any} */ o = {}) => /** @type {any} */ (journalEntite({ an: AN, cfg: CFG0, entite: 'CHELSY', classement: CL(LIGNES()), fec: FEC24(), releves: null, suivants: [], fiches: [], dat: null, gl: null, sci: SCI0(), jur: JUR0(), maintenant: new Date('2026-12-27T00:00:00Z'), ...o }));
const sans = (/** @type {any} */ o = {}) => /** @type {any} */ (journalEntite({ an: AN, cfg: { ...CFG0, od: { ...CFG0.od, sci: { ...S0, regle_compte: undefined } } }, entite: 'CHELSY', classement: CL(LIGNES()), fec: FEC24(), releves: null, suivants: [], fiches: [], dat: null, gl: null, sci: SCI0(), jur: JUR0(), maintenant: new Date('2026-12-27T00:00:00Z'), ...o }));
const point = (/** @type {any} */ r, /** @type {string} */ id) => r.statuts.find((/** @type {any} */ x) => x.quoi === QUOI_SCI(id));

test('réglage réel : règle « pro » de première année 2025, sous-comptes distincts entre SCI et du compte du notaire, listes fermées par références', () => {
  const c = req('../config/decisions-compta.json').choix.find((/** @type {any} */ x) => x.id === S0.regle_compte);
  assert.equal(c.verdict, 'pro'); assert.equal(c.premiere_annee, String(AN));
  const tous = S0.liste.flatMap((/** @type {any} */ s) => Object.values(s.sous_comptes));
  assert.equal(new Set(tous).size, tous.length); assert.ok(!tous.includes(CFG0.od.notaire.compte));
  for (const s of S0.liste) { assert.match(s.sous_comptes['467'], /^467/); assert.match(s.sous_comptes['468'], /^468/); assert.match(s.sous_comptes['267'], /^2674/); }
  assert.ok(S0.associes_non_sci.every((/** @type {any} */ x) => refConfig(x.ref)));
  assert.deepEqual(S0.contreparties_admises, [S0.produit, CFG0.od.produit_interets]);
  assert.ok(Object.values(CFG0.comptes).every((x) => S0.banques_fec.includes(x)));
});

test('cas 18 (état réel du 27/12) et cas 1 : FEC N-1 seul : sci-2 et sci-3 R-HISTO (compte du cabinet gardé), sci-1 créditeur 468 prouvé ; toutes ses lignes sur la subdivision, montants inchangés', () => {
  const r = run(), a = sans();
  const p1 = point(r, 'sci-1'), p2 = point(r, 'sci-2'), p3 = point(r, 'sci-3');
  assert.deepEqual([p1.statut, p1.cas, p1.compte, p1.compte_cabinet], ['prouve', 'R-468', S1.sous_comptes['468'], S1.compte_courant]);
  for (const p of [p2, p3]) { assert.deepEqual([p.statut, p.cas, p.compte], ['a-prouver', 'R-HISTO', p.compte_cabinet]); assert.match(p.raison, /^à prouver : historique du compte depuis son ouverture \(FEC de 2016-2023 non rangés ; premier exercice lu \(2024\) ouvert débiteur/); }
  assert.deepEqual(r.comptes_sci, [S1.sous_comptes['468'], S2.compte_courant, S3.compte_courant]);
  // toutes les lignes de sci-1 sur la subdivision 468 ; plus rien sur le compte du cabinet
  assert.equal(r.journal.balance[S1.compte_courant], undefined);
  assert.equal(r.journal.balance[S1.sous_comptes['468']].solde, a.journal.balance[S1.compte_courant].solde);
  assert.ok(r.journal.ecritures.some((/** @type {any} */ x) => x.origine === 'banque' && x.lignes.some((/** @type {any} */ y) => y.compte === S1.sous_comptes['468'])));
  // mêmes montants, même nombre d'écritures, total inchangé ; sci-2 et sci-3 inchangés
  assert.equal(r.journal.ecritures.length, a.journal.ecritures.length);
  assert.deepEqual([r.journal.controles.total_debit, r.journal.controles.total_credit], [a.journal.controles.total_debit, a.journal.controles.total_credit]);
  for (const s of [S2, S3]) assert.deepEqual(r.journal.balance[s.compte_courant], a.journal.balance[s.compte_courant]);
});

test('GRAVE 1 en réel : journal 2026 de l\'entité, à-nouveaux de l\'ouverture rangée (sci-1 sur sa subdivision 468, sci-2 et sci-3 sur le compte du cabinet) : aucune décision « prouve », comptes du cabinet gardés', () => {
  const L = (/** @type {string} */ compte, /** @type {number} */ m) => ({ compte, aux: null, auxLib: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' }); // inventé
  const ouverture = { lignes: [L(S1.sous_comptes['468'], -20000), L(S2.compte_courant, 3000), L(S3.compte_courant, 6000), L('512000', 11000)] }; // inventé
  const sci = { sci: S0.liste.map((/** @type {any} */ s) => ({ id: s.id, exercice: `${AN + 1}-12-31`, ir: true, parts: 10, parts_total: 100 })), a_prouver: [] }; // inventé
  const r = run({ an: AN + 1, classement: null, fec: [], sci, ouverture, maintenant: new Date('2027-01-02T00:00:00Z') });
  for (const s of S0.liste) {
    const p = point(r, s.id);
    assert.deepEqual([p.statut, p.cas, p.compte], ['a-prouver', 'R-HISTO', s.compte_courant], s.id);
    assert.match(p.raison, /lus dans l'ouverture rangée/);
  }
  assert.deepEqual(r.comptes_sci, S0.liste.map((/** @type {any} */ s) => s.compte_courant));
});

test('cas 17 : deux passages : solde jugé = solde du compte du cabinet du journal calculé sans le lot (même jeu de faits), au centime', () => {
  const a = sans();
  for (const s of S0.liste) {
    const solde = a.journal.balance[s.compte_courant] ? a.journal.balance[s.compte_courant].solde : 0;
    const c = /** @type {any} */ (classerComptesSci({ an: AN, cfg: CFG0, journal: a.journal, fec: FEC24(), sci: SCI0(), jur: JUR0() })).decisions.find((/** @type {any} */ d) => d.sci === s.id);
    const p = point(run(), s.id);
    assert.deepEqual([p.cas, p.compte], [c.cas, c.compte], s.id);
    if (solde < 0) assert.equal(p.cas, 'R-468');
  }
});

test('cas 2 et 3 en réel : historique complet rangé (FEC 2016-2024, chaîne juste, repère) : sci-2 et sci-3 en 467 prouvé', () => {
  /** @type {Record<string, any[]>} */ const lus = {};
  for (let k = 2016; k <= 2023; k++) lus[String(k)] = FEC([['AN', 1, `${k}-01-01`, S2.compte_courant, k === 2016 ? 0 : 3000, 0], ['AN', 1, `${k}-01-01`, S3.compte_courant, k <= 2020 ? 0 : 6000, 0], ...(k === 2016 ? [['OD', 2, '2016-06-30', S2.compte_courant, 3000, 0], ['OD', 2, '2016-06-30', '761000', 0, 3000]] : []), ...(k === 2020 ? [['OD', 3, '2020-06-30', S3.compte_courant, 6000, 0], ['OD', 3, '2020-06-30', '761000', 0, 6000]] : [])]); // inventé
  const r = run({ fecHisto: { lus, coupe: null } });
  for (const [s, rep] of /** @type {any[]} */ ([[S2, 'à-nouveau 2016'], [S3, 'à-nouveau 2020']])) {
    const p = point(r, s.id);
    assert.deepEqual([p.statut, p.cas, p.compte, p.repere, p.fonds_verses], ['prouve', 'R-467', s.sous_comptes['467'], rep, 0], s.id);
  }
  assert.equal(r.journal.balance[S2.compte_courant], undefined);
  assert.equal(r.journal.balance[S2.sous_comptes['467']].solde, sans().journal.balance[S2.compte_courant].solde);
});

test('cas 5 (GRAVE du 2e refus) et 13 : liasse lue sur les décisions du jeu journal : aucune cause globale « classement incertain sans alternative », 173 → 175 pour sci-1, cases de sci-2 et sci-3 toujours « à prouver »', () => {
  const r = run();
  const J = { balance: r.journal.balance, statuts: r.statuts, ecritures: r.journal.ecritures, sources: {}, controles: r.journal.controles, comptes_sci: r.comptes_sci };
  const L = casesEntite({ an: AN, cfg: CFG0, journal: J, liasse: null, regles: LIASSE_IS, corrections: undefined });
  assert.ok(!L.causes_globales.some((/** @type {string} */ x) => /classement incertain sans alternative/.test(x)), L.causes_globales.join('\n'));
  const a = sans(), brut = casesEntite({ an: AN, cfg: CFG0, journal: { balance: a.journal.balance, statuts: a.statuts, ecritures: a.journal.ecritures, sources: {}, controles: a.journal.controles }, liasse: null, regles: LIASSE_IS, corrections: undefined });
  assert.ok(!brut.causes_globales.some((/** @type {string} */ x) => /classement incertain sans alternative/.test(x)));
  // sci-1 créditeur en 468 : case 173 (455 créditeur) vers 175 (autres dettes), même montant ; plus aucune raison « nature à prouver » de son compte
  const c = (/** @type {any} */ x, /** @type {string} */ k) => x.cases[`2033-A|${k}`];
  assert.deepEqual(c(brut, '173').comptes, [S1.compte_courant]);
  assert.equal(c(L, '173').appli, null); assert.deepEqual(c(L, '175').comptes, [S1.sous_comptes['468']]);
  assert.equal(c(L, '175').appli, c(brut, '173').appli);
  for (const k of ['175', '173', '040', '199']) assert.ok(!String(c(L, k).raison).includes(`compte ${S1.compte_courant}`), k);
  assert.ok(String(c(brut, '173').raison).includes(`compte ${S1.compte_courant} : `));
  // sci-2 et sci-3 non décidés : leurs cases gardent la nature à prouver du réglage et la raison exacte du point
  for (const s of [S2, S3]) { assert.ok(String(c(L, '199').raison).includes(`compte ${s.compte_courant} : `)); assert.ok(String(c(L, '199').raison).includes(`compte SCI ${s.id} : à prouver : historique`)); }
});

test('cas 13 : comparaison au grand livre : compte choisi renvoyé au compte du cabinet ; même solde = égal ou « explique » (présentation), jamais « sans cause » ; solde différent : la cause ne s\'applique pas', () => {
  const a = sans(), b = a.journal.balance[S1.compte_courant];
  const gl = (/** @type {any} */ t) => ({ totaux: { [S1.compte_courant]: t }, a_prouver: [] });
  let r = run({ gl: gl({ debit: b.debit, credit: b.credit, solde: b.solde }) });
  let l = r.comparaison.lignes.find((/** @type {any} */ x) => x.gl === S1.compte_courant);
  assert.deepEqual([l.appli, l.egal], [[S1.sous_comptes['468']], true]);
  r = run({ gl: gl({ debit: b.debit + 50, credit: b.credit + 50, solde: b.solde }) });
  l = r.comparaison.lignes.find((/** @type {any} */ x) => x.gl === S1.compte_courant);
  assert.deepEqual([l.egal, l.cause], [false, 'explique']); assert.match(l.article, /présentation seulement/);
  r = run({ gl: gl({ debit: b.debit, credit: b.credit + 50, solde: b.solde - 50 }) });
  l = r.comparaison.lignes.find((/** @type {any} */ x) => x.gl === S1.compte_courant);
  assert.notEqual(l.cause, 'explique');
});

test('cas 16 : borne IS identique au centime avec le point « compte SCI » à prouver (R-HISTO) ou prouvé (467 / 468 / 2674) ; 2674 hors contrôle des titres ; vrai 26 hors liste : borne nulle', () => {
  const B = { od: { is_bornes: CFG0.od.is_bornes, sci: S0 } };
  const jo = (/** @type {any} */ r, /** @type {any} */ plus = {}) => ({ version_code: 'journal-17', controles: { ok: true, a_prouver: [] }, comparaison: { resultat_avant_is: { appli: 0 } }, sources: { sci: 'k' }, balance: r.journal.balance, statuts: r.statuts.filter((/** @type {any} */ x) => String(x.quoi).startsWith('compte SCI')), ecritures: [], comptes_sci: r.comptes_sci, ...plus });
  const sci = { sci: S0.liste.map((/** @type {any} */ s) => ({ id: s.id, exercice: `${AN}-12-31`, ir: true, rf_associe: -1 })), a_prouver: [] }; // inventé
  const histo = borneIs({ an: AN, cfg: B, journal: jo(run()), sci, sciCle: 'k' });
  /** @type {Record<string, any[]>} */ const lus = {};
  for (let k = 2016; k <= 2023; k++) lus[String(k)] = FEC([['AN', 1, `${k}-01-01`, S2.compte_courant, 0, 0]]);
  const prouve = borneIs({ an: AN, cfg: B, journal: jo(run({ fecHisto: { lus, coupe: null } })), sci, sciCle: 'k' });
  assert.equal(histo.raison, null, String(histo.raison)); assert.equal(prouve.raison, null, String(prouve.raison));
  assert.equal(histo.borne, prouve.borne); assert.equal(histo.borne, sans() && histo.borne);
  // un compte 2674 dérivé n'est pas un titre ; un vrai compte 26 hors liste annule toujours la borne
  const bal = { ...run().journal.balance, [S1.sous_comptes['267']]: { debit: 100, credit: 0, solde: 100 }, 512000: { debit: 0, credit: 100, solde: -100 } }; // inventé
  assert.equal(borneIs({ an: AN, cfg: B, journal: jo(run(), { balance: bal, comptes_sci: [S1.sous_comptes['267'], S2.compte_courant, S3.compte_courant] }), sci, sciCle: 'k' }).raison, null);
  const faux = { ...bal, 266000: { debit: 100, credit: 0, solde: 100 } }; // inventé
  assert.match(String(borneIs({ an: AN, cfg: B, journal: jo(run(), { balance: faux }), sci, sciCle: 'k' }).raison), /titres hors SCI réglées : 266000/);
  // ancien journal sans comptes_sci : comptes courants du réglage brut
  assert.match(String(borneIs({ an: AN, cfg: B, journal: jo(run(), { balance: bal, comptes_sci: undefined }), sci, sciCle: 'k' }).raison), /titres hors SCI réglées/);
});

test('cas 13 (MOYEN 3 du refus) : à-nouveau repris des comptes approuvés N-1 (reprise-n1) : ligne d\'ouverture sur la subdivision 467 « repris-n-1 », même raison que le jugement fait sur le compte du cabinet', () => {
  const d = dossier();
  // FEC 2024 de la société inventée sous forme de journal d'à-nouveaux (même soldes) ; 2023 : quote-part portée au compte courant depuis 0
  d.fec = d.fec.map((/** @type {any} */ x) => ({ ...x, journal_fec: 'AN', date: '2024-01-01', champs: { ...x.champs, ecriture_num: '1' } })); // inventé
  const h23 = FEC([['AN', 1, '2023-01-01', '455001', 0, 0], ['OD', 4, '2023-06-30', '455001', 521800, 0], ['OD', 4, '2023-06-30', '761000', 0, 521800]]); // inventé
  const sc = { 467: '467120', 468: '468120', 267: '267412' }; // inventé
  const cfg = { ...CFGR, comptes_a_prouver: { 455001: 'nature à prouver (essai)' }, alternatives: { 455001: ['267000'] }, // inventé
    od: { ...CFGR.od, sci: { produit: '761000', charge: '655000', regle_compte: 'r-essai', premier_fec: 2023, max_fec: 5, banques_fec: ['512001'], contreparties_admises: ['761000'], associes_non_sci: [], liste: [{ id: 'sci-1', compte_courant: '455001', sous_comptes: sc }] } } }; // inventé
  const r = /** @type {any} */ (journalR({ d, cfg, sci: SCI(), choix: CHOIX, fecHisto: { lus: { 2023: h23 }, coupe: null } }));
  const p = r.statuts.find((/** @type {any} */ x) => x.quoi === QUOI_SCI('sci-1'));
  assert.deepEqual([p.statut, p.cas, p.compte], ['prouve', 'R-467', sc[467]]);
  const l = ouvertureR(r).lignes.find((/** @type {any} */ y) => y.compte === sc[467]);
  assert.ok(l, 'à-nouveau renvoyé à la subdivision'); assert.equal(ouvertureR(r).lignes.find((/** @type {any} */ y) => y.compte === '455001'), undefined);
  // jugement de la reprise fait sur le compte du FEC (455001) avant renvoi : même statut et même raison que sans le lot et sans réglage douteux
  const t = /** @type {any} */ (journalR({ d, cfg: CFGR })), l0 = ouvertureR(t).lignes.find((/** @type {any} */ y) => y.compte === '455001');
  assert.deepEqual([l0.statut, l0.raison], ['repris-n-1', RAISON_REPRIS]);
  assert.deepEqual([l.statut, l.raison, l.debit, l.credit], [l0.statut, l0.raison, l0.debit, l0.credit]);
  assert.equal(r.journal.controles.repris, t.journal.controles.repris);
});

// ---------- forme du FEC (api/_compta_fec_forme.js, MOYEN 2 du refus) ----------
test('forme du FEC (MOYEN 2) : compte décidé au jeu journal : libellé repris du compte du cabinet au FEC N-1 (libelle-correspondance), jamais « compte-sans-libelle » ; jeu sans décision : libellé absent', async () => {
  const H = (/** @type {string} */ c) => c.repeat(64);
  const monterForme = async (/** @type {any[]} */ statuts) => {
    const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
    const doc = cleDoc(H('d'), 'fec-1'), avant = FEC([['AN', 1, '2024-01-01', '455000', 0, 500000], ['AN', 1, '2024-01-01', '512000', 500000, 0]]).map((x, i) => ({ ...x, champs: { ...x.champs, compte_lib: ['C/C ESSAI', 'Banque essai'][i] } })); // inventé
    await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: H('d') }], ...avant.map((v, i) => [cleFait({ type: 'fec', sha: H('d'), position: i, version: 'fec-1' }), { ...v, texte_sha: H('d') }])]);
    const jeu = async (/** @type {string} */ mot, /** @type {number} */ an, /** @type {any} */ v) => { const k = cleJeu(mot, an, v); await faits.ajouter([[k, v], [cleFin(mot, an, MT), { jeu: k, version_code: 'x' }]]); };
    await jeu('fec-chelsy', AN - 1, { doc, lignes: avant.length });
    const L = (/** @type {string} */ compte, /** @type {number} */ m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
    await jeu('journal-chelsy', AN, { ecritures: [{ journal: 'AN', num: 'AN-0001', date: `${AN}-01-01`, piece: 'P1', lib: 'A-nouveaux', source: 's', origine: 'ouverture', lignes: [L(S1.sous_comptes['468'], -500000), L('512000', 500000)] }], statuts }); // inventé
    return rangerFormeFec(AN, 'CHELSY', { depot, faits, porte: async () => {}, maintenant: () => '2026-12-27T00:00:00.000Z', siren: '000000000' });
  };
  const dec = { quoi: QUOI_SCI(S1.id), sci: S1.id, compte_cabinet: S1.compte_courant, compte: S1.sous_comptes['468'], cas: 'R-468', statut: 'prouve' };
  const avec = await monterForme([dec]), brut = await monterForme([]);
  assert.equal(avec.ok, true); assert.equal(brut.ok, true);
  assert.equal(avec.dits['libelle-correspondance'], 1, JSON.stringify(avec));
  assert.equal(avec.erreurs['compte-sans-libelle'], undefined, JSON.stringify(avec.erreurs));
  assert.equal(brut.dits['libelle-correspondance'], undefined);
  assert.ok(brut.erreurs['compte-sans-libelle'] === 1 || brut.dits['libelle-pcg'] === 1, JSON.stringify(brut));
  assert.equal(S1.compte_courant, '455000', 'compte du cabinet de sci-1 lu en config (FEC N-1 inventé ci-dessus)');
});

// cas 19 (raison de l'OD sur un compte décidé) et anti-doublon sur le compte du cabinet : tests/chelsy-qp-ag.test.js › qp-ag-sci-compte-2

// ---------- serveur : lecture des FEC anciens (api/_compta_journal_entite.js) ----------
const MT = new Date('2026-12-27T00:00:00Z');
const SHA = (/** @type {number} */ k) => String(k % 10).repeat(64);
async function monter(/** @type {number[]} */ annees, /** @type {Record<string, any>} */ lignes = {}, sansSci = false) {
  const faits = creerFaits(stockageMemoire());
  const poser = async (/** @type {string} */ mot, /** @type {number} */ an, /** @type {any} */ v) => { const k = cleJeu(mot, an, v); await faits.ajouter([[k, v], [cleFin(mot, an, MT), { jeu: k }]]); };
  await poser('classement-chelsy', AN, CL([])); await poser('releves-chelsy', AN, { comptes: [] });
  if (!sansSci) await poser('sci-chelsy', AN, SCI0());
  for (const k of annees) {
    const fs = FEC([['AN', 1, `${k}-01-01`, '101300', 0, 0], ['OD', 2, `${k}-02-01`, '101300', 0, 0]]); // inventé
    await faits.ajouter(fs.map((f, i) => [`fait:fec:${SHA(k)}:o${i}:fec-entite-v1`, { ...f, texte_sha: SHA(k) }]));
    const l = String(k) in lignes ? lignes[String(k)] : fs.length; // « absent » : jeu sans nombre de lignes
    await poser('fec-chelsy', k, { doc: `doc:${SHA(k)}:fec-entite-v1`, ...(l === 'absent' ? {} : { lignes: l }) });
  }
  return faits;
}
const ranger = async (/** @type {any} */ faits, /** @type {any} */ cfg = undefined) => { /** @type {any} */ let vu = null; const r = await rangerJournalEntite(AN, 'CHELSY', { premiereAnnee: 2040, faits, base: async () => [], maintenant: MT, calcul: (/** @type {any} */ e) => { vu = e; return journalEntite({ ...e, cfg: { ...(cfg || e.cfg), arretes: false } }); } }); return { r, vu }; };

test('serveur : FEC de premier_fec à N-2 lus par jeu actif (N-1 déjà lu), exercices absents manquants ; clés rangées dans sources.fec_historique ; comptes_sci rangés', async () => {
  const faits = await monter([2019, 2022, 2023, 2024]);
  const { vu } = await ranger(faits);
  // FAIBLE 4 : lecture arrêtée au premier exercice manquant (2021) : 2019 n'est pas lu
  assert.deepEqual(Object.keys(vu.fecHisto.lus).sort(), ['2022', '2023']); assert.equal(vu.fecHisto.coupe, null); assert.equal(vu.fecHisto.arret, 2021);
  assert.equal(vu.fec.length, 2);
  const jj = (await faits.jeuActif('journal-chelsy', AN)).valeur;
  assert.equal(jj.sources.fec_historique.length, 3);
  assert.ok(jj.sources.fec_historique.every((/** @type {string} */ k) => k.startsWith('jeu:fec-chelsy:')));
  assert.deepEqual(jj.comptes_sci, S0.liste.map((/** @type {any} */ s) => s.compte_courant));
  assert.equal(jj.statuts.filter((/** @type {any} */ x) => String(x.quoi).startsWith('compte SCI')).length, 3);
  // arrêt dit dans la raison : FEC de l'année d'arrêt non rangé, les plus anciens non lus
  const h = await fecHistorique(faits, CFG0, 'chelsy', AN, await faits.jeuActif('fec-chelsy', AN - 1), vu.fec, { sci: SCI0() });
  assert.deepEqual([Object.keys(h.lus).sort(), h.arret], [['2022', '2023'], 2021]);
  const j = JN([AN_N(4000)]); // inventé
  const d = /** @type {any} */ (classerComptesSci({ an: AN, cfg: CFGT({ premier_fec: 2016 }), journal: j, fec: FEC([...AN_F(2024, 4000)]), fecHisto: { lus: { 2023: FEC(AN_F(2023, 4000)), 2022: FEC(AN_F(2022, 4000)) }, coupe: null, arret: 2021 }, sci: SCI(), jur: JUR(), choix: CHOIX, resoudre })).decisions[0];
  assert.equal(d.raison, RAISONS_SCI.HISTO('FEC 2021 non rangé ; FEC de 2016-2020 non lus (lecture arrêtée au premier exercice manquant) ; premier exercice lu (2022) ouvert débiteur sans solde ≤ 0 ensuite'));
});

test('serveur (FAIBLE 4) : FEC anciens lus seulement si nécessaire : aucune SCI aux parts lues, ouverture rangée, règle non « pro » ou exercice avant la règle : aucun FEC ancien lu', async () => {
  const faits = await monter([2022, 2023, 2024], {}, true);
  const { vu } = await ranger(faits);
  assert.deepEqual([vu.fecHisto.lus, vu.fecHisto.coupe], [{}, null]);
  assert.equal(vu.fecHisto.cles.length, 1, 'seul le FEC N-1, déjà lu par le journal');
  const f = await monter([2022, 2023, 2024]);
  const fe = await f.jeuActif('fec-chelsy', AN - 1), n1 = (await f.faitsDuDoc('fec', fe.valeur.doc)).map(([, v]) => v);
  /** @type {any[]} */ const lus = [];
  const espion = { ...f, faitsDuDoc: async (/** @type {any[]} */ ...a) => { lus.push(a[1]); return f.faitsDuDoc(...a); } };
  for (const o of [{ sci: SCI0(), ouverture: true }, { sci: SCI0(), choix: [] }, { sci: SCI0(), choix: [{ id: S0.regle_compte, verdict: 'en attente', premiere_annee: '2025' }] }, { sci: SCI0(), choix: [{ id: S0.regle_compte, verdict: 'pro', premiere_annee: '2026' }] }, { sci: null }, { sci: { sci: SCI0().sci.map((/** @type {any} */ x) => ({ ...x, parts: 0 })), a_prouver: [] } }]) {
    const h = /** @type {any} */ (await fecHistorique(espion, CFG0, 'chelsy', AN, fe, n1, o));
    assert.deepEqual([h.lus, h.coupe], [{}, null], JSON.stringify(o).slice(0, 80));
  }
  assert.deepEqual(lus, []);
  const h = /** @type {any} */ (await fecHistorique(espion, CFG0, 'chelsy', AN, fe, n1, { sci: SCI0() }));
  assert.deepEqual(Object.keys(h.lus).sort(), ['2022', '2023']); assert.equal(lus.length, 2);
});

test('serveur (cas 15) : faits lus ≠ lignes du jeu (N-1 ou plus ancien), ou max_fec dépassé : coupe dite, lecture arrêtée', async () => {
  let { vu } = await ranger(await monter([2023, 2024], { 2023: 9 }));
  assert.equal(vu.fecHisto.coupe, 'FEC 2023 : 2 faits lus pour 9 lignes du jeu');
  ({ vu } = await ranger(await monter([2024], { 2024: 3 })));
  assert.equal(vu.fecHisto.coupe, 'FEC 2024 : 2 faits lus pour 3 lignes du jeu'); assert.equal(vu.fecHisto.coupeN1, true);
  // FAIBLE 5 : nombre de lignes du jeu N-1 illisible : même contrôle que pour les anciens (jamais lu sans contrôle)
  for (const l of [null, 'absent']) { // la base refuse un nombre de lignes non entier : seul un nombre nul ou absent peut arriver
    ({ vu } = await ranger(await monter([2023, 2024], { 2024: l })));
    assert.deepEqual([vu.fecHisto.coupe, vu.fecHisto.coupeN1, vu.fecHisto.lus], [`FEC 2024 : 2 faits lus pour ${l === 'absent' ? undefined : l} lignes du jeu`, true, {}], String(l));
  }
  ({ vu } = await ranger(await monter([2023, 2024], { 2023: null })));
  assert.equal(vu.fecHisto.coupe, 'FEC 2023 : 2 faits lus pour null lignes du jeu'); assert.equal(vu.fecHisto.coupeN1, undefined);
  const f = await monter([2023, 2024]);
  const fe = await f.jeuActif('fec-chelsy', AN - 1);
  const n1 = (await f.faitsDuDoc('fec', fe.valeur.doc)).map(([, v]) => v);
  const h = await fecHistorique(f, { ...CFG0, od: { ...CFG0.od, sci: { ...S0, max_fec: 3 } } }, 'chelsy', AN, fe, n1, { sci: SCI0() });
  assert.deepEqual([h.coupe, h.lus], [`max_fec dépassé (${AN - S0.premier_fec} exercices de FEC pour 3)`, {}]);
  assert.equal(await fecHistorique(f, { ...CFG0, od: { ...CFG0.od, sci: { ...S0, regle_compte: undefined } } }, 'chelsy', AN, fe, n1, { sci: SCI0() }), undefined);
  assert.deepEqual(Object.keys((await fecHistorique(f, CFG0, 'chelsy', AN, fe, n1, { sci: SCI0() })).lus), ['2023']);
});

test('51t : max_fec du réglage réel : douze exercices de FEC avant l\'exercice lus, treize coupés (R-PLAFOND)', async () => {
  const f = creerFaits(stockageMemoire());
  const sci = (/** @type {number} */ an) => ({ sci: S0.liste.map((/** @type {any} */ s) => ({ id: s.id, exercice: `${an}-12-31`, ir: true, parts: 10, parts_total: 100 })), a_prouver: [] }); // inventé
  const h = async (/** @type {number} */ an) => /** @type {any} */ (await fecHistorique(f, CFG0, 'chelsy', an, null, [], { sci: sci(an) }));
  assert.deepEqual(await h(2028), { lus: {}, cles: [], coupe: null });
  assert.deepEqual(await h(2029), { lus: {}, cles: [], coupe: 'max_fec dépassé (13 exercices de FEC pour 12)' });
});

// ---------- 3e relecture (MOYEN 1, MOYEN 2, FAIBLE 4) ----------
test('MOYEN 1 (relecture 3) : SCI décidée : alternatives du compte du cabinet gardées dans od.sci.liste (alternatives_cabinet), surveillées par l\'anti-doublon ; non décidée : rien ajouté', () => {
  const dec = { quoi: QUOI_SCI('sci-1'), sci: 'sci-1', compte_cabinet: '455000', compte: SC[467], cas: 'R-467', statut: 'prouve' };
  const c = deriverCfg(CFGT(), [dec]);
  assert.equal(c.alternatives['455000'], undefined);
  assert.deepEqual(c.od.sci.liste[0].alternatives_cabinet, ['267000']);
  // réglage réel : chaque SCI décidée garde ses alternatives du cabinet
  const r = deriverCfg(CFG0, S0.liste.map((/** @type {any} */ s) => ({ ...dec, sci: s.id, quoi: QUOI_SCI(s.id), compte_cabinet: s.compte_courant, compte: s.sous_comptes['467'] })));
  for (const [i, s] of S0.liste.entries()) assert.deepEqual(r.od.sci.liste[i].alternatives_cabinet, CFG0.alternatives[s.compte_courant].map(String), s.id);
});

test('MOYEN 1 (relecture 3) : garde des deux passages : résultat ou solde des comptes d\'une SCI différent : premier passage gardé, décisions « prouve » rendues « à prouver » R-PASSAGES ; égaux : second passage', () => {
  const B = (/** @type {Record<string, number>} */ m) => Object.fromEntries(Object.entries(m).map(([c, v]) => [c, { debit: Math.max(v, 0), credit: Math.max(-v, 0), solde: v }]));
  const C = CFGT();
  const dec = { quoi: QUOI_SCI('sci-1'), sci: 'sci-1', compte_cabinet: '455000', compte: SC[467], cas: 'R-467', statut: 'prouve', comptes: [SC[467]] };
  const b1 = B({ 455000: 3000, 761000: -3000, 512000: 0 }); // inventé
  // même résultat, même solde : montant passé de 455000 à la subdivision
  assert.equal(ecartPassages({ cfg: C, decisions: [dec], b1, b2: B({ [SC[467]]: 3000, 761000: -3000, 512000: 0 }) }), null);
  // quote-part refusée au 1er passage, passée au 2e : résultat et solde de la SCI changent
  const b2 = B({ [SC[467]]: 5000, 761000: -5000, 512000: 0 }); // inventé
  assert.match(String(ecartPassages({ cfg: C, decisions: [dec], b1, b2 })), /^résultat /);
  // résultat égal mais solde de la SCI différent (alternative 267000 vidée au 2e passage)
  const b3 = B({ 455000: 3000, 267000: 1000, 512000: -1000, 761000: -3000 }), b4 = B({ [SC[467]]: 3000, 512000: 0, 761000: -3000 }); // inventé
  assert.match(String(ecartPassages({ cfg: C, decisions: [dec], b1: b3, b2: b4 })), /SCI sci-1/);
  // passagesSci : écart = premier passage gardé, décision R-PASSAGES ; sans écart = second passage
  const k = { decisions: [dec, { ...dec, sci: 'sci-9', quoi: QUOI_SCI('sci-9'), cas: 'nul', compte: '455900', compte_cabinet: '455900' }], cfgDerive: deriverCfg(C, [dec]), change: true };
  const r1 = { journal: { balance: b1 }, statuts: [] }, r2 = { journal: { balance: b2 }, statuts: [] };
  const p = passagesSci({ cfg: C, k, r1, refaire: () => r2 });
  assert.equal(p.r, r1);
  assert.deepEqual([p.decisions[0].statut, p.decisions[0].cas, p.decisions[0].compte, p.decisions[0].comptes], ['a-prouver', 'R-PASSAGES', '455000', ['455000', '267000']]);
  assert.equal(p.decisions[0].raison, RAISONS_SCI.PASSAGES(/** @type {string} */ (ecartPassages({ cfg: C, decisions: k.decisions, b1, b2 }))));
  assert.equal(p.decisions[1].cas, 'nul', 'solde nul : rien dérivé, rien à rendre');
  const r3 = { journal: { balance: B({ [SC[467]]: 3000, 761000: -3000, 512000: 0 }) }, statuts: [] };
  const q = passagesSci({ cfg: C, k, r1, refaire: () => r3 });
  assert.equal(q.r, r3); assert.equal(q.decisions, k.decisions);
  // rien de décidé : un seul passage
  let n = 0;
  assert.equal(passagesSci({ cfg: C, k: { ...k, change: false }, r1, refaire: () => { n++; return r2; } }).r, r1); assert.equal(n, 0);
});

test('MOYEN 2 (relecture 3) : solde nul : rien dérivé, un seul passage ; 2033-C identique avec et sans la décision « nul »', () => {
  const k = juger({ journal: JN([]) });
  assert.deepEqual([k.decisions[0].cas, k.change], ['nul', false]);
  assert.deepEqual(k.cfgDerive, CFGT());
  // réglage réel : les trois SCI à solde nul ; liasse lue avec et sans ces décisions
  const r = sans();
  const nuls = S0.liste.map((/** @type {any} */ s) => ({ quoi: QUOI_SCI(s.id), sci: s.id, compte_cabinet: s.compte_courant, compte: s.compte_courant, cas: 'nul', statut: 'prouve', raison: RAISONS_SCI.NUL, comptes: [s.compte_courant] }));
  const J = (/** @type {any[]} */ st) => ({ balance: r.journal.balance, statuts: [...r.statuts, ...st], ecritures: r.journal.ecritures, sources: {}, controles: r.journal.controles });
  const L = (/** @type {any[]} */ st) => casesEntite({ an: AN, cfg: CFG0, journal: J(st), liasse: null, regles: LIASSE_IS, corrections: undefined });
  const C2 = (/** @type {any} */ x) => Object.fromEntries(Object.entries(x.cases).filter(([id]) => id.startsWith('2033-C|')));
  const avec = L(nuls), sansD = L([]);
  assert.ok(Object.keys(C2(sansD)).length > 0);
  assert.deepEqual(C2(avec), C2(sansD));
  for (const id of ['480', '482', '484', '486']) assert.deepEqual(avec.cases[`2033-C|${id}`], sansD.cases[`2033-C|${id}`], id);
});

test('FAIBLE 4 (relecture 3) : limite écrite : code d\'à-nouveau tiré de cfg.ouverture.code ; une ligne illisible du FEC N-1 met toutes les SCI en R-HISTO', () => {
  assert.match(LIMITE_SCI([]), /cfg\.ouverture\.code/); assert.match(LIMITE_SCI([]), /ligne illisible du FEC N-1/);
  const fec = [...FEC(AN_F(AN - 1, 5000)), { journal_fec: 'OD', date: `${AN - 1}-05-05`, compte_fec: '606000', libelle_imprime: 'x', champs: { ecriture_num: '7', debit: 10.5, credit: 0 } }]; // inventé : ligne d'un autre compte
  const d = d1({ fec });
  assert.deepEqual([d.statut, d.cas, d.raison], ['a-prouver', 'R-HISTO', RAISONS_SCI.HISTO(`FEC ${AN - 1} illisible pour le compte 455000`)]);
});
