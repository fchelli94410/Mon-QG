// Lot FCI-78-ca3od-2 (29/12/2026, fiche docs/lancements/LOT-FCI-78-ca3od-2.json, avis avant code « pro », M1 à M4) : OD de CA3
// trimestrielles depuis le jeu TVA (compta/faits/ca3-entite.js, seule source des montants), écrites SEULEMENT si la TVA collectée ET la
// TVA déductible déjà portées au journal du trimestre (mouvements hors à-nouveaux) égalent au centime les cases du jeu ; sinon aucune
// OD et « à prouver » avec la cause chiffrée (compta/faits/od-ca3.js, branché dans compta/faits/journal-entite.js, journal-15).
// Données INVENTÉES (aucun nom, n° ni montant réel) : chaque valeur ci-dessous est // inventé, sauf la config réelle lue telle quelle.
// Rouge test par test : les nouveaux exports sont lus par leur présence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import * as OD from '../compta/faits/od-ca3.js';
import * as JE from '../compta/faits/journal-entite.js';
import * as API from '../api/_compta_journal_entite.js';
import { VERSION_JOURNAL } from '../compta/faits/journal.js';
import { VERSION_CA3 } from '../compta/faits/ca3-entite.js';
import { empreinteTva } from '../compta/faits/achats-entite.js';
import { formeFec } from '../compta/preuves/forme-fec.js';

const req = createRequire(import.meta.url);
const fn = (/** @type {any} */ m, /** @type {string} */ n) => { assert.equal(typeof m[n], 'function', `export ${n} absent`); return m[n]; };
const cst = (/** @type {any} */ m, /** @type {string} */ n) => { assert.ok(m[n] !== undefined, `export ${n} absent`); return m[n]; };

const AN = 2030; // inventé
const COMPTES = { collectee: '445712', deductible: '445660', a_decaisser: '445510', credit: '445670' }; // inventé (numéros du PCG, sous-comptes de test)
const CA3C = { journal: 'OD', comptes: COMPTES }; // inventé
const CLE_CL = `jeu:classement-x:${AN}:${'a'.repeat(64)}`; // inventé
const CLE_TVA = `jeu:tva-x:${AN}:${'b'.repeat(64)}`; // inventé
const BORNES = [['01-01', '03-31'], ['04-01', '06-30'], ['07-01', '09-30'], ['10-01', '12-31']];
const caseDe = (/** @type {number} */ valeur, statut = 'a-comparer') => ({ valeur, statut, raisons: ['raison de la case inventée'], preuves: [], manque: [] }); // inventé
/** trimestre du jeu : { c: collectée, d: déductible, n: nette due, cr: crédit reporté, ca: crédit à reporter, p: ids de paiement, ep: écart de paiement } */
const trim = (/** @type {number} */ t, /** @type {any} */ o = {}) => {
  const c = o.c ?? 0, d = o.d ?? 0, cr = o.cr ?? 0, x = c - d - cr, n = o.n ?? (x > 0 ? x : 0), ca = o.ca ?? (x < 0 ? -x : 0), s = o.statut || 'a-comparer';
  return { t, du: `${AN}-${BORNES[t - 1][0]}`, au: `${AN}-${BORNES[t - 1][1]}`, statut: 'a-comparer : CA3 introuvable', a_prouver: [],
    ecart_paiement: o.ep ?? null, comparaison_ca3: 'à comparer : CA3 introuvable',
    cases: { base_ht: caseDe(c * 5, s), collectee: caseDe(c, s), deductible: caseDe(d, s), credit_reporte: caseDe(cr, s), nette_due: caseDe(n, s), credit_a_reporter: caseDe(ca, s), paiement: { ...caseDe((o.p || []).length ? n : 0, s), preuves: o.p || [] } } };
}; // inventé
/** jeu TVA rangé (forme d'api/_compta_faits_tva.js) */
const jeuTva = (/** @type {Record<number, any>} */ q = {}, /** @type {any} */ plus = {}) => ({ cle: CLE_TVA, valeur: { version_code: VERSION_CA3, entite: 'X', an: AN, classement: CLE_CL,
  trimestres: [1, 2, 3, 4].map((t) => trim(t, q[t] || {})), paiements_exercice_precedent: [], debits_3310ca3_non_attribues: [], comparaison_cabinet: { etat: 'en-attente' }, ...plus } }); // inventé
const lu = (/** @type {any} */ j) => fn(OD, 'tvaPourJournal')(j, CLE_CL);

// ---------- journal (journal-entite.js), config minimale inventée ----------
const TVA1 = 'FR00999999981'; // inventé
const FOURNISSEURS = [{ id: 'f-conseil', tva_sha256: empreinteTva(TVA1), nature: 'services', nature_source: `doc:${'1'.repeat(64)}:v page 1` }]; // inventé
const A = { journal: 'AC', journal_tva: 'OD', fournisseur: '401000', tva_attente: '445880', tva_deductible: '445660', regle: 'regle-achats-inventee', // inventé
  tiers: { 'f-conseil': { alias: 'ALPHA', charges: { '\\bconseil\\b': '622600' } } } }; // inventé
const ALIAS = { ALPHA: 'FALPHA' }; // inventé
const PRO = [{ id: 'regle-achats-inventee', verdict: 'pro' }]; // inventé
const CFG0 = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { k0: '512000' }, journaux: { k0: { code: 'BQ' } }, // inventé
  contreparties: { 'r-coll': '445712', 'r-ded': '445660', 'r-frais': '627500', 'r-impots': '445510', 'r-fourn': '401000' }, aux_libelle: { regles: ['r-fourn'], alias: ALIAS }, od: {} }; // inventé
const CFG = { ...CFG0, od: { ca3: CA3C } }; // inventé
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const cl = (/** @type {any[]} */ ls) => ({ colonnes: COL, compteurs: { lignes: ls.length }, lignes: ls.map((l) => COL.map((c) => l[c] ?? null)) });
let k = 0;
/** ligne de banque inventée : r = règle (contrepartie), m = montant signé en centimes */
const L = (/** @type {string} */ date, /** @type {number} */ m, /** @type {string} */ r, /** @type {any} */ o = {}) => { k++; return { id: `k0|j|${k}`, compte: 'k0', date: `${AN}-${date}`, montant: m, libelle: `LIGNE ${r}`, regle: r, type: 'x', famille: 3, statut: 'a-prouver', raison: 'raison du classement inventée', preuve: null, ...o }; }; // inventé
const journal = (/** @type {any} */ cfg, /** @type {any[]} */ ls, /** @type {any} */ tva, /** @type {any} */ plus = {}) => JE.journalEntite(/** @type {any} */ ({ an: AN, cfg, entite: 'X', classement: cl(ls), fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, choix: PRO, ...(tva === undefined ? {} : { tva }), ...plus }));
const odCa3De = (/** @type {any} */ r, /** @type {number} */ t) => r.journal.ecritures.find((/** @type {any} */ x) => x.source === `ca3-${AN}-T${t}`) || null;
const mvt = (/** @type {any} */ r, /** @type {string} */ compte, /** @type {number} */ t) => r.journal.ecritures.filter((/** @type {any} */ x) => x.origine !== 'ouverture' && x.date >= `${AN}-${BORNES[t - 1][0]}` && x.date <= `${AN}-${BORNES[t - 1][1]}`)
  .flatMap((/** @type {any} */ x) => x.lignes).filter((/** @type {any} */ y) => y.compte === compte).reduce((s, /** @type {any} */ y) => s + y.debit - y.credit, 0);
const statutT = (/** @type {any} */ r, /** @type {number} */ t) => r.statuts.find((/** @type {any} */ s) => s.quoi === `OD de CA3 T${t}`);
const ctlT = (/** @type {any} */ r, /** @type {number} */ t) => r.journal.controles.tva_ca3.trimestres.find((/** @type {any} */ q) => q.t === t);
const jambes = (/** @type {any} */ x) => x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit]);

// facture d'achat lue (forme du chargeur, comme tests/fci-78-achats.test.js)
let n = 0;
const fac = (/** @type {any} */ o = {}) => { n++; const cle = `fait:facture-recue:${String(n).padStart(64, 'c')}:o0:facture-recue-v1`; // inventé
  return { cle, doc: `doc:${String(n).padStart(64, 'c')}:facture-recue-v1`, numero: `Y${100000 + n}`, date: `${AN}-04-02`, fournisseurTva: TVA1, ht: 10000, tva: 2000, ttc: 12000, etiquette: 'facture', mention: 'encaissements',
    raisons: [], copie: false, autreExercice: false, lignes: [{ libelle: 'Mission de conseil', ht: 10000, au: null }], ...o }; }; // inventé
const jeuAchats = (/** @type {any[]} */ factures) => ({ lu: true, complet: true, raison: null, cle: `jeu:documents-x-achats:${AN}:${'d'.repeat(64)}`, familles: [15], fournisseurs: FOURNISSEURS, factures }); // inventé
const payee = (/** @type {any} */ f, /** @type {string} */ date) => L(date, -f.ttc, 'r-fourn', { libelle: 'VIR ALPHA', famille: 15, statut: 'reliee', preuve: f.cle }); // inventé

test('OD-0 exports, version journal-16 (journal-15 de ce lot, puis FCI-164-controle-1), module od-ca3-1', () => {
  for (const x of ['tvaPourJournal', 'odCa3', 'garderCa3', 'relierPaiementsCa3', 'controleCa3']) fn(OD, x);
  cst(OD, 'TEXTES_OD_CA3'); fn(API, 'tvaDuJournal');
  assert.equal(cst(OD, 'VERSION_OD_CA3'), 'od-ca3-1');
  assert.equal(VERSION_JOURNAL, 'journal-17');
});

test('OD-1 frais bancaires pas comptés deux fois : frais toutes taxes comprises au compte de frais, TVA des frais dans la case déductible → aucune OD, compte déductible jamais crédité, charge inchangée', () => {
  k = 0;
  const ls = [L('05-10', 200000, 'r-coll'), L('05-20', -600, 'r-frais')]; // inventé : collectée portée au journal, frais TTC
  const r = journal(CFG, ls, lu(jeuTva({ 2: { c: 200000, d: 100 } }))); // inventé : TVA imprimée des frais = 100 dans la case
  assert.equal(odCa3De(r, 2), null, 'aucune OD au T2');
  assert.ok(!r.journal.ecritures.some((/** @type {any} */ x) => x.lignes.some((/** @type {any} */ y) => y.compte === '445660' && y.credit > 0)), 'compte déductible jamais crédité');
  assert.equal(mvt(r, '445660', 2), 0); assert.equal(mvt(r, '627500', 2), 600, 'charge de frais inchangée (TTC)');
  assert.equal(mvt(r, '445510', 2), 0, 'compte à décaisser non crédité');
  const s = statutT(r, 2);
  assert.equal(s.statut, 'a-prouver');
  assert.match(s.raison, /TVA liquidée par le jeu ≠ TVA portée au journal dans le trimestre/);
  assert.match(s.raison, /déductible : jeu 100 \/ journal 0 centimes, écart -100/);
  assert.match(s.raison, /OD non écrite pour ne pas compter la TVA deux fois/);
  const q = ctlT(r, 2);
  assert.deepEqual([q.ecrite, q.collectee, q.deductible], [false, { jeu: 200000, journal: 200000, ecart: 0 }, { jeu: 100, journal: 0, ecart: -100 }]);
  assert.equal(r.journal.controles.refusees.length, 0); assert.equal(r.journal.controles.equilibre, true);
});

test('OD-2 contre-épreuve : la TVA est portée au débit du compte déductible dans le trimestre → OD écrite (débit collectée, crédit déductible, crédit à décaisser), déductible du trimestre soldé', () => {
  k = 0;
  const ls = [L('05-10', 200000, 'r-coll'), L('05-12', -100, 'r-ded')]; // inventé
  const r = journal(CFG, ls, lu(jeuTva({ 2: { c: 200000, d: 100 } }))); // inventé
  const x = odCa3De(r, 2);
  assert.ok(x, 'OD du T2 écrite');
  assert.equal(x.date, `${AN}-06-30`); assert.equal(x.journal, 'OD'); assert.equal(x.piece, `CA3-${AN}-T2`);
  assert.deepEqual(jambes(x), [['445712', 200000, 0], ['445660', 0, 100], ['445510', 0, 199900]]);
  assert.equal(mvt(r, '445660', 2), 0, 'déductible du trimestre revenu à zéro'); assert.equal(mvt(r, '445712', 2), 0, 'collectée du trimestre liquidée');
  assert.ok(x.lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver' && /à comparer : CA3 introuvable/.test(y.raison)), 'jamais meilleur que la case (a-comparer)');
  assert.deepEqual(x.pieceManque, { cas: 'piece-introuvable', papier: 'déclaration CA3 déposée du T2' });
  assert.equal(ctlT(r, 2).ecrite, true); assert.equal(r.journal.controles.tva_ca3.ecrites, 1);
  assert.equal(r.journal.controles.equilibre, true); assert.equal(r.journal.controles.refusees.length, 0);
});

test('OD-3 trimestre mixte : TVA d\'un achat virée au compte déductible par le journal des achats + TVA de frais bancaires dans la case (frais toutes taxes comprises) → aucune OD, écart = TVA des frais', () => {
  k = 0; n = 0;
  const f = fac(); // inventé : TVA 2000
  const ls = [L('05-10', 500000, 'r-coll'), payee(f, '05-15'), L('05-20', -600, 'r-frais')]; // inventé
  const r = journal({ ...CFG, achats: A }, ls, lu(jeuTva({ 2: { c: 500000, d: 2100 } })), { achatsJournal: jeuAchats([f]) }); // inventé : case = 2000 (achat) + 100 (frais)
  assert.ok(r.journal.ecritures.some((/** @type {any} */ x) => String(x.source).startsWith('achat-tva-')), 'TVA de l\'achat virée au déductible (journal des achats)');
  assert.equal(odCa3De(r, 2), null, 'aucune OD au T2');
  assert.equal(mvt(r, '445660', 2), 2000, 'déductible du journal = part achats seule');
  assert.ok(mvt(r, '445660', 2) >= 0, 'compte déductible jamais créditeur');
  assert.equal(mvt(r, '445510', 2), 0, 'aucun crédit du compte à décaisser');
  assert.equal(mvt(r, '627500', 2), 600, 'charge de frais inchangée');
  assert.deepEqual(ctlT(r, 2).deductible, { jeu: 2100, journal: 2000, ecart: -100 });
  assert.match(statutT(r, 2).raison, /déductible : jeu 2100 \/ journal 2000 centimes, écart -100/);
});

test('OD-4 facture du chemin des factures à recevoir (TVA gardée à son compte d\'attente) comptée par le jeu, ou TVA d\'une facture non virée : aucune OD, écart chiffré, aucune écriture qui le comble', () => {
  k = 0;
  const ls = [L('08-10', 300000, 'r-coll')]; // inventé : la TVA de la facture n'est jamais portée au compte déductible
  const r = journal(CFG, ls, lu(jeuTva({ 3: { c: 300000, d: 1500 } }))); // inventé
  assert.equal(odCa3De(r, 3), null);
  assert.deepEqual(ctlT(r, 3).deductible, { jeu: 1500, journal: 0, ecart: -1500 });
  assert.ok(!r.journal.ecritures.some((/** @type {any} */ x) => x.origine === 'od' && x.lignes.some((/** @type {any} */ y) => y.compte === '445660')), 'aucune écriture de l\'appli sur le compte déductible');
});

test('OD-5 collectée du journal différente de la case (encaissement non relié) : aucune OD, cause chiffrée', () => {
  k = 0;
  const r = journal(CFG, [L('11-10', 150000, 'r-coll')], lu(jeuTva({ 4: { c: 200000 } }))); // inventé
  assert.equal(odCa3De(r, 4), null);
  assert.deepEqual(ctlT(r, 4).collectee, { jeu: 200000, journal: 150000, ecart: -50000 });
  assert.match(statutT(r, 4).raison, /collectée : jeu 200000 \/ journal 150000 centimes, écart -50000/);
});

test('OD-6 écart d\'un centime sur la déductible : aucune OD (égalité stricte, aucune tolérance)', () => {
  k = 0;
  const r = journal(CFG, [L('05-10', 200000, 'r-coll'), L('05-12', -99, 'r-ded')], lu(jeuTva({ 2: { c: 200000, d: 100 } }))); // inventé
  assert.equal(odCa3De(r, 2), null);
  assert.deepEqual(ctlT(r, 2).deductible, { jeu: 100, journal: 99, ecart: -1 });
  const r2 = journal(CFG, [L('05-10', 200001, 'r-coll'), L('05-12', -100, 'r-ded')], lu(jeuTva({ 2: { c: 200000, d: 100 } }))); // inventé
  assert.equal(odCa3De(r2, 2), null, 'collectée à un centime près : aucune OD');
});

test('OD-7 propriété : pour tout journal produit, aucune OD de CA3 ne rend le compte déductible créditeur sur ses mouvements du trimestre', () => {
  for (const dj of [0, 1, 50, 99, 100, 101, 150]) for (const d of [0, 100]) { // inventé
    k = 0;
    const ls = [L('05-10', 200000, 'r-coll'), ...(dj ? [L('05-12', -dj, 'r-ded')] : [])];
    const r = journal(CFG, ls, lu(jeuTva({ 2: { c: 200000, d } })));
    assert.ok(mvt(r, '445660', 2) >= 0, `déductible ${dj} / case ${d}`);
    assert.equal(!!odCa3De(r, 2), dj === d, `OD seulement à l'égalité (${dj} / ${d})`);
    // relecture FAIBLE 5 : le statut « OD écrite » va avec une OD présente au journal et jamais refusée
    assert.ok(!r.journal.controles.refusees.some((/** @type {any} */ x) => String(x.source).startsWith('ca3-')), `aucune OD de CA3 refusée (${dj} / ${d})`);
    assert.equal(/OD de CA3 écrite/.test(String(statutT(r, 2).raison)), !!odCa3De(r, 2), `statut « écrite » seulement si l'OD est au journal (${dj} / ${d})`);
  }
});

test('OD-8 trimestre à 0 avec un prélèvement rattaché : aucune écriture, statut « trimestre à 0 », prélèvement relié (raison), statut de la ligne inchangé', () => {
  k = 0;
  const p = L('04-11', -23700, 'r-impots'); // inventé
  const r = journal(CFG, [p], lu(jeuTva({ 1: { p: [p.id], ep: 23700 } }))); // inventé
  assert.equal(odCa3De(r, 1), null);
  assert.ok(!r.journal.ecritures.some((/** @type {any} */ x) => String(x.source).startsWith('ca3-')), 'jamais une OD à 0');
  assert.equal(statutT(r, 1).statut, 'a-prouver'); assert.match(statutT(r, 1).raison, /trimestre à 0/);
  const y = r.journal.ecritures.find((/** @type {any} */ x) => x.source === p.id).lignes.find((/** @type {any} */ z) => z.compte === '445510');
  assert.equal(y.statut, 'a-prouver', 'statut inchangé');
  assert.match(y.raison, /^raison du classement inventée ; paiement de la CA3 du T1 rattaché par le jeu TVA/);
  assert.match(y.raison, /écart avec la nette due : 23700 centimes/);
  assert.equal(r.journal.controles.tva_ca3.liens_relies, 1); assert.equal(r.journal.controles.tva_ca3.a_zero, 4, 'les 4 trimestres de ce jeu sont à 0');
});

test('OD-9 crédit de TVA (crédit à reporter ou crédit reporté non nul) : aucune OD, règle du crédit de TVA en attente', () => {
  k = 0;
  const ls = [L('08-10', 10000, 'r-coll'), L('08-12', -60000, 'r-ded'), L('11-10', 90000, 'r-coll')]; // inventé
  const r = journal(CFG, ls, lu(jeuTva({ 3: { c: 10000, d: 60000 }, 4: { c: 90000, cr: 50000 } }))); // inventé : T3 en crédit, imputé au T4
  assert.equal(odCa3De(r, 3), null); assert.equal(odCa3De(r, 4), null);
  for (const t of [3, 4]) { assert.equal(statutT(r, t).statut, 'a-prouver'); assert.match(statutT(r, t).raison, /règle du crédit de TVA en attente \(CGI art\. 271 à recopier\)/); }
  assert.ok(!r.journal.balance['445670'], 'compte de crédit jamais écrit');
});

test('OD-10 contrôle (d′) : T4 écrit → solde du compte à décaisser au 31/12 comparé à la nette due du T4 du jeu, causes lues dans le jeu ; T4 sans OD → « à prouver : OD du T4 non écrite » avec la cause', () => {
  k = 0;
  const p = L('07-09', -150000, 'r-impots'); // inventé : paiement du T2 plus grand que la nette due
  const ls = [L('05-10', 100000, 'r-coll'), p, L('11-10', 50000, 'r-coll')]; // inventé
  const r = journal(CFG, ls, lu(jeuTva({ 2: { c: 100000, p: [p.id], ep: 50000 }, 4: { c: 50000 } }))); // inventé
  assert.ok(odCa3De(r, 2)); assert.ok(odCa3De(r, 4));
  const c = r.journal.controles.tva_ca3.cloture;
  assert.equal(c.compte, '445510'); assert.equal(c.attendu, 50000); assert.equal(c.solde, 100000 - 150000 + 50000);
  assert.equal(c.ecart, c.solde - c.attendu); assert.equal(c.statut, 'a-prouver');
  assert.ok(c.causes.some((/** @type {string} */ x) => /T2 : écart de paiement du jeu 50000 centimes/.test(x)), JSON.stringify(c.causes));
  assert.ok(!r.journal.ecritures.some((/** @type {any} */ x) => x.origine === 'od' && x.source !== `ca3-${AN}-T2` && x.source !== `ca3-${AN}-T4` && x.lignes.some((/** @type {any} */ y) => y.compte === '445510')), 'aucune écriture qui solde l\'écart');
  const r2 = journal(CFG, [L('11-10', 49999, 'r-coll')], lu(jeuTva({ 4: { c: 50000 } }))); // inventé
  const c2 = r2.journal.controles.tva_ca3.cloture;
  assert.equal(c2.statut, 'a-prouver'); assert.match(c2.causes[0], /^à prouver : OD du T4 non écrite : /); assert.match(c2.causes[0], /collectée : jeu 50000 \/ journal 49999/);
});

test('OD-11 paiement de la CA3 du T4 de l\'exercice précédent et prélèvement non attribué : reliés par la raison seulement, statut inchangé, aucune OD nouvelle', () => {
  k = 0;
  const p0 = L('01-14', -70000, 'r-impots'), px = L('09-02', -3000, 'r-impots'); // inventé
  const t = lu(jeuTva({}, { paiements_exercice_precedent: [{ id: p0.id, date: p0.date, reference: 'R', montant: p0.montant }], debits_3310ca3_non_attribues: [{ id: px.id, date: px.date, reference: 'R2', montant: px.montant }] })); // inventé
  const r = journal(CFG, [p0, px], t);
  const y0 = r.journal.ecritures.find((/** @type {any} */ x) => x.source === p0.id).lignes.find((/** @type {any} */ z) => z.compte === '445510');
  const yx = r.journal.ecritures.find((/** @type {any} */ x) => x.source === px.id).lignes.find((/** @type {any} */ z) => z.compte === '445510');
  assert.match(y0.raison, /paiement de la CA3 du T4 de l'exercice précédent/); assert.match(yx.raison, /prélèvement de TVA non rattaché à un trimestre/);
  assert.equal(y0.statut, 'a-prouver'); assert.equal(yx.statut, 'a-prouver');
  assert.ok(!r.journal.ecritures.some((/** @type {any} */ x) => String(x.source).startsWith('ca3-')));
});

test('OD-12 TVA collectée jamais virée : à-nouveau créditeur du compte collectée exclu de la comparaison, jamais liquidé, statut « à prouver »', () => {
  k = 0;
  const O = (/** @type {string} */ compte, /** @type {number} */ solde) => ({ compte, aux: null, auxLib: null, debit: Math.max(solde, 0), credit: Math.max(-solde, 0), statut: 'a-prouver', raison: 'repris (inventé)' }); // inventé
  const ouv = [O('101300', -50000), O('512000', 80000), O('445712', -30000)]; // inventé
  const cfg = { ...CFG, ouverture: { code: 'AN', lib: 'A-nouveaux' } };
  const r = journal(cfg, [L('05-10', 200000, 'r-coll'), L('05-12', -100, 'r-ded')], lu(jeuTva({ 2: { c: 200000, d: 100 } })), { ouverture: { lignes: ouv } }); // inventé
  assert.ok(odCa3De(r, 2), 'à-nouveau exclu : l\'OD du T2 reste écrite');
  assert.equal(odCa3De(r, 2).lignes[0].debit, 200000, 'jamais liquidé avec l\'à-nouveau');
  const s = r.statuts.find((/** @type {any} */ x) => x.quoi === 'à-nouveau de la TVA collectée');
  assert.ok(s); assert.equal(s.statut, 'a-prouver'); assert.match(s.raison, /non liquidé par l'appli : à prouver/);
  assert.equal(r.journal.balance['445712'].solde, -30000, 'à-nouveau seul au compte collectée');
});

test('OD-13 pannes : jeu absent, autre version, autre classement, illisible (base muette), mal formé (3 trimestres, valeur non entière, cases non équilibrées) → aucune OD, statut « à prouver » avec la raison, refusées à 0', () => {
  const ok = jeuTva({ 2: { c: 200000, d: 100 } }); // inventé
  const casse = (/** @type {(v: any) => void} */ f) => { const j = structuredClone(ok); f(j.valeur); return j; };
  const pannes = /** @type {[string, any, RegExp][]} */ ([
    ['absent', lu(null), /jeu TVA absent/],
    ['autre-version', lu({ ...ok, valeur: { ...ok.valeur, version_code: 'ca3-entite-0' } }), /autre version/],
    ['autre-classement', lu({ ...ok, valeur: { ...ok.valeur, classement: 'jeu:classement-x:2030:autre' } }), /autre classement/],
    ['illisible', { etat: 'illisible', raison: 'lecture du jeu TVA en erreur' }, /lecture du jeu TVA en erreur/],
    ['3 trimestres', lu(casse((v) => { v.trimestres.pop(); })), /jeu TVA incohérent/],
    ['valeur non entière', lu(casse((v) => { v.trimestres[1].cases.deductible.valeur = 1.5; })), /jeu TVA incohérent/],
    ['valeur null', lu(casse((v) => { v.trimestres[1].cases.collectee.valeur = null; })), /jeu TVA incohérent/],
    ['cases non équilibrées', lu(casse((v) => { v.trimestres[1].cases.nette_due.valeur = 199000; })), /jeu TVA incohérent/]]);
  for (const [nom, tva, motif] of pannes) {
    k = 0;
    const r = journal(CFG, [L('05-10', 200000, 'r-coll'), L('05-12', -100, 'r-ded')], tva); // inventé
    assert.ok(!r.journal.ecritures.some((/** @type {any} */ x) => String(x.source).startsWith('ca3-')), `${nom} : aucune OD`);
    const s = r.statuts.find((/** @type {any} */ x) => x.quoi === 'OD de CA3');
    assert.ok(s, nom); assert.equal(s.statut, 'a-prouver', nom); assert.match(s.raison, motif, nom);
    assert.equal(r.journal.controles.refusees.length, 0, nom); assert.equal(r.journal.controles.tva_ca3.ecrites, 0, nom);
  }
  assert.equal(lu(null).etat, 'absent'); assert.equal(lu({ cle: 'x', valeur: null }).etat, 'absent');
  assert.equal(lu({ cle: 'x', valeur: 'pas un objet' }).etat, 'illisible');
});

test('OD-14 exercice tenu par Mon QG (jeu TVA sans objet) : statut « sans objet », aucune OD', () => {
  k = 0;
  const r = journal(CFG, [L('05-10', 200000, 'r-coll')], { etat: 'sans-objet', raison: 'exercice tenu par Mon QG' }); // inventé
  assert.ok(!r.journal.ecritures.some((/** @type {any} */ x) => String(x.source).startsWith('ca3-')));
  const s = r.statuts.find((/** @type {any} */ x) => x.quoi === 'OD de CA3');
  assert.equal(s.statut, 'prouve'); assert.match(s.raison, /^sans objet : /); assert.deepEqual(s.comptes, []);
});

test('OD-15 OD de TVA du cabinet hors liquidation : jamais écrites, un statut les nomme (comparaison seulement)', () => {
  k = 0;
  const r = journal(CFG, [L('05-10', 200000, 'r-coll'), L('05-12', -100, 'r-ded')], lu(jeuTva({ 2: { c: 200000, d: 100 } }, { comparaison_cabinet: { etat: 'lu', regularisations: 2, trimestres: [] } }))); // inventé
  const s = r.statuts.find((/** @type {any} */ x) => x.quoi === 'régularisations de TVA du cabinet');
  assert.ok(s); assert.equal(s.statut, 'a-prouver'); assert.match(s.raison, /2 OD de TVA du cabinet hors liquidation : non écrites par l'appli/);
  assert.equal(r.journal.ecritures.filter((/** @type {any} */ x) => String(x.source).startsWith('ca3-')).length, 1, 'seule la liquidation de l\'appli');
});

test('OD-16 jamais « prouvé » si la case ne l\'est pas ; case prouvée → jambe prouvée', () => {
  k = 0;
  const ls = [L('05-10', 200000, 'r-coll'), L('05-12', -100, 'r-ded')]; // inventé
  const ap = odCa3De(journal(CFG, ls, lu(jeuTva({ 2: { c: 200000, d: 100, statut: 'a-prouver' } }))), 2); // inventé
  assert.ok(ap.lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver'));
  k = 0;
  const pr = odCa3De(journal(CFG, ls, lu(jeuTva({ 2: { c: 200000, d: 100, statut: 'prouvee' } }))), 2); // inventé
  assert.ok(pr.lignes.every((/** @type {any} */ y) => y.statut === 'prouve'));
});

test('OD-17 réglage absent (société sans od.ca3, comme CHELSY ou la location meublée) : journal identique à l\'octet à celui d\'avant le lot', () => {
  k = 0;
  const ls = [L('05-10', 200000, 'r-coll'), L('05-12', -100, 'r-ded'), L('05-20', -600, 'r-frais')]; // inventé
  const r = journal(CFG0, ls, lu(jeuTva({ 2: { c: 200000, d: 100 } })));
  assert.equal(createHash('sha256').update(JSON.stringify({ ...r, journal: { ...r.journal, version: null } })).digest('hex').slice(0, 16), EMPREINTE_SANS_REGLAGE, 'journal sans réglage od.ca3 changé');
  const J = req('../config/journal-entites.json');
  for (const [E, c] of Object.entries(/** @type {Record<string, any>} */ (J.entites))) if (E !== 'FCI') assert.ok(!(c.od && c.od.ca3), `${E} sans réglage od.ca3`);
  assert.ok(!(J.lmnp && J.lmnp.od && J.lmnp.od.ca3), 'location meublée sans réglage');
});
const EMPREINTE_SANS_REGLAGE = '0b17253eec61c1e6'; // calculée sur la base 4e333dff (avant le lot), version du journal mise à null

test('OD-18 relancé deux fois = mêmes écritures ; journal identique hors OD de CA3 (mêmes lignes de banque, mêmes autres écritures)', () => {
  k = 0;
  const ls = [L('05-10', 200000, 'r-coll'), L('05-12', -100, 'r-ded'), L('11-10', 50000, 'r-coll')]; // inventé
  const t = lu(jeuTva({ 2: { c: 200000, d: 100 }, 4: { c: 50000, d: 1 } })); // inventé : T4 refusé
  const a = journal(CFG, ls, t), b = journal(CFG, ls, t), sans = journal(CFG0, ls, t);
  assert.deepEqual(a.journal.ecritures, b.journal.ecritures);
  const net = (/** @type {any} */ r) => r.journal.ecritures.filter((/** @type {any} */ x) => !String(x.source).startsWith('ca3-')).map((/** @type {any} */ x) => ({ ...x, num: null }));
  assert.deepEqual(net(a), net(sans));
  assert.equal(a.journal.controles.lignes_banque.ecritures, sans.journal.controles.lignes_banque.ecritures);
  assert.equal(a.journal.ecritures.length, sans.journal.ecritures.length + 1);
});

test('OD-19 FEC de contrôle : OD sans date de pièce (CA3 introuvable) dite « date-piece-piece-introuvable » avec son papier', () => {
  k = 0;
  const r = journal(CFG, [L('05-10', 200000, 'r-coll'), L('05-12', -100, 'r-ded')], lu(jeuTva({ 2: { c: 200000, d: 100 } }))); // inventé
  const f = formeFec({ an: AN, journal: r.journal, cfg: CFG });
  assert.ok(f.erreurs['date-piece-piece-introuvable'] >= 1, JSON.stringify(f.erreurs));
  assert.ok((f.pieces_a_relier || []).some((/** @type {any} */ x) => x.cas === 'piece-introuvable' && x.papier === 'déclaration CA3 déposée du T2'));
});

test('OD-20 réglage réel : FCI seul a od.ca3, comptes égaux à ceux de la config de la société (collectée, déductible), compte à décaisser = celui des prélèvements de TVA, source du PCG écrite', () => {
  const J = req('../config/journal-entites.json'), S = req('../config/fci.json');
  const C = J.entites.FCI.od.ca3;
  assert.equal(C.journal, 'OD');
  assert.equal(C.comptes.collectee, S.tva.comptes.collectee['20']); assert.equal(C.comptes.deductible, S.tva.comptes.deductible);
  assert.ok(J.entites.FCI.compte_libelle.some((/** @type {any} */ x) => Object.values(x.noms || {}).includes(C.comptes.a_decaisser)), 'compte à décaisser = compte des prélèvements de TVA');
  assert.match(C.comptes.credit, /^44567\d$/);
  assert.match(J.entites.FCI.od._ca3, /1214-44/); assert.match(J.entites.FCI.od._ca3, /89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b/);
  assert.deepEqual(fn(OD, 'controlerReglageCa3')(C), []);
  assert.ok(OD.controlerReglageCa3({ journal: 'OD', comptes: { ...C.comptes, deductible: '4456' } }).length > 0, 'compte illisible refusé');
});

test('OD-21 chargeur : jeu TVA lu une fois (jeuActif), panne de la base = « illisible », exercice tenu = « sans objet », autre classement dit', async () => {
  const tvaDuJournal = fn(API, 'tvaDuJournal');
  const t = jeuTva(); // inventé
  const vus = /** @type {string[]} */ ([]);
  const faits = { jeuActif: async (/** @type {string} */ nom, /** @type {number} */ an) => { vus.push(`${nom}:${an}`); return t; } };
  assert.equal((await tvaDuJournal({ faits, entite: 'X', an: AN, classement: CLE_CL, premierExercice: null })).etat, 'lu');
  assert.deepEqual(vus, [`tva-x:${AN}`]);
  assert.equal((await tvaDuJournal({ faits, entite: 'X', an: AN, classement: 'jeu:autre', premierExercice: null })).etat, 'autre-classement');
  assert.equal((await tvaDuJournal({ faits: { jeuActif: async () => { throw new Error('base muette'); } }, entite: 'X', an: AN, classement: CLE_CL, premierExercice: null })).etat, 'illisible');
  assert.equal((await tvaDuJournal({ faits, entite: 'X', an: AN, classement: CLE_CL, premierExercice: AN })).etat, 'sans-objet');
});

test('OD-22 forme des journaux : chaque champ de controles.tva_ca3 est connu de config/forme-journaux.json', () => {
  k = 0;
  const p = L('04-11', -23700, 'r-impots'); // inventé
  const r = journal(CFG, [L('05-10', 200000, 'r-coll'), L('05-12', -100, 'r-ded'), p], lu(jeuTva({ 1: { p: [p.id], ep: 23700 }, 2: { c: 200000, d: 100 } }))); // inventé
  const F = req('../config/forme-journaux.json').journaux.societe, connus = new Set([...F.donnees, ...Object.keys(F.exigences)]);
  /** @type {string[]} */ const champs = [];
  const parcourir = (/** @type {any} */ v, /** @type {string} */ c) => { champs.push(c); if (Array.isArray(v)) v.forEach((x) => parcourir(x, `${c}[]`)); else if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) parcourir(x, `${c}.${kk}`); };
  parcourir(r.journal.controles.tva_ca3, '.controles.tva_ca3');
  const inconnus = [...new Set(champs)].filter((c) => !connus.has(c));
  assert.deepEqual(inconnus, []);
});

// ---------- pannes en mémoire (tests/panne-chargee.mjs, jamais écrites) : M3 de l'avis avant code ----------
const TITRE_MIXTE = 'OD-3 trimestre mixte : TVA d\'un achat virée au compte déductible par le journal des achats + TVA de frais bancaires dans la case (frais toutes taxes comprises) → aucune OD, écart = TVA des frais';
const GARDE = 'const egal = collectee.journal === collectee.jeu && deductible.journal === deductible.jeu;';
test('OD-pannes en mémoire : garde retirée, ou réduite à « déductible du journal ≤ case » → le test du trimestre mixte (OD-3) est rouge', { timeout: 180000 }, async () => {
  const { lancer, refusPanne } = await import('./aide-pannes.js');
  const F = 'tests/fci-78-ca3od.test.js';
  const retiree = { fichier: 'compta/faits/od-ca3.js', de: GARDE, par: 'const egal = true;' };
  const inferieure = { fichier: 'compta/faits/od-ca3.js', de: GARDE, par: 'const egal = collectee.journal === collectee.jeu && deductible.journal <= deductible.jeu;' };
  assert.equal(refusPanne(retiree), null); assert.equal(refusPanne(inferieure), null);
  assert.equal((await lancer(F, TITRE_MIXTE)).etat, 'ok');
  assert.deepEqual(await lancer(F, TITRE_MIXTE, retiree), { etat: 'rouge', posee: true });
  assert.deepEqual(await lancer(F, TITRE_MIXTE, inferieure), { etat: 'rouge', posee: true });
});
