// Lot FCI-B3-78a-1a (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a1.md v3 § 8) : options facultatives du moteur
// commun du journal d'une entité (annulation, compte_libelle en tableau + verifier_gl, aux_libelle.obligatoire, plan_comptes,
// lignes_a_prouver, ouverture.a_prouver, comparaison « a-comparer ») ; sans ces options, résultat identique (Chelsy). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite, marquerAProuver } from '../compta/faits/journal-entite.js';
import { controlerConfigJournal, journalDe } from '../compta/faits/journal.js';
import { controlesOk } from '../api/_compta_journal_entite.js';

const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const BASE = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001', x: '512200' }, journaux: { b: { code: 'BQ1' }, x: { code: 'BQ2' } },
  contreparties: { av: '471000', pr: '471000', ve: '411000', fr: '401000', in: '580000', an: '580000', it: '768000' } };
const lig = (/** @type {string} */ id, /** @type {string} */ lib, /** @type {string} */ regle, statut = 'reliee', montant = 1000, compte = 'b') => [id, compte, '2029-03-01', montant, lib, regle, null, null, statut, statut === 'a-prouver' ? 'r' : null, null];
const run = (/** @type {any[]} */ lignes, /** @type {any} */ cfg, /** @type {any} */ x = {}) => journalEntite({ an: 2029, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: x.fec || [], releves: null, suivants: [], fiches: [], dat: null, gl: x.gl || null });
const jambe = (/** @type {any} */ j, /** @type {string} */ id) => j.ecritures.find((/** @type {any} */ e) => e.source === id).lignes[1];
const fecL = (/** @type {string} */ compte, debit = 0, credit = 0) => ({ compte_fec: compte, date: '2028-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit, credit } });

test('78a-1a-1 : config : compte_libelle en tableau accepté ; règle dans deux objets, options mal formées refusées ; CHELSY et BASE valides', () => {
  assert.deepEqual(controlerConfigJournal(journalDe('CHELSY')), []);
  const C = journalDe('CHELSY'); // Chelsy n'active aucune option nouvelle : son journal suit le chemin d'avant
  for (const k of ['annulation', 'plan_comptes', 'lignes_a_prouver', 'comparaison']) assert.equal(C[k], undefined, k);
  assert.ok(!Array.isArray(C.compte_libelle) && C.compte_libelle.verifier_gl === undefined && C.ouverture.a_prouver === undefined && C.aux_libelle.obligatoire === undefined);
  const t = [{ regles: ['av'], noms: { 'SOC A': '455003' } }, { regles: ['pr'], noms: { CAPITAL: '164100' } }];
  assert.deepEqual(controlerConfigJournal({ ...BASE, compte_libelle: t }), []);
  assert.match(controlerConfigJournal({ ...BASE, compte_libelle: [t[0], { regles: ['av'], noms: { X1Y: '455004' } }] }).join(), /plusieurs objets/);
  assert.match(controlerConfigJournal({ ...BASE, compte_libelle: [] }).join(), /au moins un objet/);
  const e = controlerConfigJournal({ ...BASE, annulation: '58', plan_comptes: 'oui', lignes_a_prouver: { 768000: 'court' }, ouverture: { code: 'AN', a_prouver: 1 }, comparaison: 'x', aux_libelle: { obligatoire: 1 } }).join();
  for (const m of [/annulation/, /plan_comptes/, /lignes_a_prouver/, /ouverture\.a_prouver/, /comparaison/, /aux_libelle\.obligatoire/]) assert.match(e, m);
});

test('78a-1a-2 : annulation : paire annulée → compte de config, prouvée, soldé à 0 ; prioritaire sur compte_libelle ; absente = règle', () => {
  const cfg = { ...BASE, annulation: '580000', compte_libelle: [{ regles: ['av'], noms: { 'SOC A': '455003' } }] };
  const L = [lig('d', '01.03 Vir inst vers Soc Inconnue', 'av', 'annulee', -1000), lig('c', '01.03 Annul. Vir inst vers Soc Inconnue', 'an', 'annulee', 1000)];
  const j = run(L, cfg).journal;
  assert.equal(jambe(j, 'd').compte, '580000'); assert.equal(jambe(j, 'd').statut, 'reliee');
  assert.equal(jambe(j, 'c').compte, '580000'); assert.equal(j.balance['580000'].solde, 0);
  const j0 = run(L, { ...BASE, compte_libelle: cfg.compte_libelle }).journal;
  assert.equal(jambe(j0, 'd').compte, '471000', 'sans option : compte_libelle comme avant (aucun nom = attente)');
});

test('78a-1a-3 : compte_libelle en tableau ; verifier_gl : libellé du compte au grand livre sans le nom = à prouver', () => {
  const cfg = { ...BASE, compte_libelle: [{ regles: ['av'], noms: { 'SOC A': '455003', 'SOC B': '455004' }, verifier_gl: true }, { regles: ['pr'], noms: { CAPITAL: '164100', INTERETS: '661160' } }] };
  const gl = { totaux: { 455003: { debit: 0, credit: 0, solde: 0, lib: 'C/C Soc A' }, 455004: { debit: 0, credit: 0, solde: 0, lib: 'AUTRE' } }, a_prouver: [] };
  const j = run([lig('a', 'Virement Soc A | apport', 'av', 'reliee', -500), lig('b', 'Virement Soc B | apport', 'av', 'reliee', -500), lig('k', 'Ech Pret 0001 Capital', 'pr', 'reliee', -300), lig('i', 'Ech Pret 0001 Intérêts', 'pr', 'reliee', -20)], cfg, { gl }).journal;
  assert.equal(jambe(j, 'a').compte, '455003'); assert.equal(jambe(j, 'a').statut, 'reliee');
  assert.equal(jambe(j, 'b').compte, '455004'); assert.equal(jambe(j, 'b').statut, 'a-prouver'); assert.match(jambe(j, 'b').raison, /absent du libellé du compte/);
  assert.equal(jambe(j, 'k').compte, '164100');
  assert.equal(jambe(j, 'i').compte, '661160', 'lot 78a-1b : libellé sans accents, « Intérêts » imprimé = clé « INTERETS »');
  const jsans = run([lig('b', 'Virement Soc B | apport', 'av', 'reliee', -500)], cfg).journal;
  assert.equal(jambe(jsans, 'b').statut, 'a-prouver', 'grand livre absent : nom non vérifiable = à prouver');
});

test('78a-1a-4 : aux_libelle.obligatoire : alias lu = auxiliaire ; aucun alias = à prouver ; option absente = comme avant', () => {
  const A = { regles: ['ve'], alias: { 'CLIENT X': 'CCLIX' } };
  const L = [lig('v', 'Virement Client X Fact 12', 've', 'reliee', 800), lig('w', 'Virement Inconnu Fact 13', 've', 'reliee', 900)];
  const j = run(L, { ...BASE, aux_libelle: { ...A, obligatoire: true } }).journal;
  assert.equal(jambe(j, 'v').aux, 'CCLIX'); assert.equal(jambe(j, 'v').statut, 'reliee');
  assert.equal(jambe(j, 'w').statut, 'a-prouver'); assert.match(jambe(j, 'w').raison, /auxiliaire du tiers non lu/);
  assert.equal(jambe(run(L, { ...BASE, aux_libelle: A }).journal, 'w').statut, 'reliee');
});

test('78a-1a-5 : plan_comptes : contrepartie absente du FEC N-1 et du grand livre = à prouver ; correspondance appliquée ; attente ignorée', () => {
  const cfg = { ...BASE, plan_comptes: true, correspondance: { 411000: '41' } };
  const gl = { totaux: { 41: { debit: 0, credit: 0, solde: 0 } }, a_prouver: [] };
  const L = [lig('t', 'Interets', 'it', 'reliee', 50), lig('v', 'Fact', 've', 'reliee', 60), lig('s', 'sans', 'av', 'a-prouver', 70), lig('f', 'Fourn', 'fr', 'reliee', -40)];
  const j = run(L, cfg, { gl, fec: [fecL('768000', 0, 10), fecL('120000', 10, 0)] }).journal;
  assert.equal(jambe(j, 't').statut, 'reliee', '768000 au FEC N-1');
  assert.equal(jambe(j, 'v').statut, 'reliee', '411000 → 41 au grand livre');
  assert.equal(jambe(j, 'f').statut, 'a-prouver'); assert.match(jambe(j, 'f').raison, /absent du plan de comptes/);
  assert.equal(jambe(j, 's').raison, 'r', 'attente : raison d\'origine gardée');
  assert.equal(jambe(run(L, BASE).journal, 'f').statut, 'reliee', 'option absente');
});

test('78a-1a-6 : lignes_a_prouver et ouverture.a_prouver : chaque jambe (extourne, à-nouveaux) à prouver ; banque d\'ouverture gardée ; balance recalculée', () => {
  const cfg = { ...BASE, od: { produit_interets: '768000', extourne: ['518000'] }, ouverture: { code: 'AN', a_prouver: 'à-nouveau à prouver par la liasse inventée' }, lignes_a_prouver: { 768000: 'courus et extourne inventés à prouver', 518000: 'courus d\'ouverture inventés à prouver', 503128: 'plus-value à prouver (inventé)' } };
  const fec = [fecL('518000', 120, 0), fecL('512001', 5000, 0), fecL('101000', 0, 5120)]; // inventé
  const r = run([lig('t', 'Interets', 'it', 'reliee', 50)], cfg, { fec });
  const j = r.journal;
  const an = j.ecritures.find((/** @type {any} */ e) => e.origine === 'ouverture');
  assert.equal(an.lignes.find((/** @type {any} */ y) => y.compte === '512001').statut, 'prouve');
  assert.equal(an.lignes.find((/** @type {any} */ y) => y.compte === '101000').statut, 'a-prouver');
  const ext = j.ecritures.find((/** @type {any} */ e) => String(e.source).startsWith('extourne-'));
  assert.ok(ext && ext.lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver'), 'extourne : 768000 et 518000 à prouver');
  assert.equal(jambe(j, 't').statut, 'a-prouver'); assert.match(jambe(j, 't').raison, /courus et extourne/);
  assert.equal(j.balance['768000'].statut, 'a-prouver'); assert.equal(j.balance['512001'].statut, 'prouve');
  assert.equal(j.controles.a_prouver.length, j.ecritures.flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ y) => y.statut === 'a-prouver').length);
  const j0 = run([lig('t', 'Interets', 'it', 'reliee', 50)], { ...BASE, od: cfg.od }, { fec }).journal;
  assert.equal(jambe(j0, 't').statut, 'reliee'); assert.ok(j0.ecritures.find((/** @type {any} */ e) => e.origine === 'ouverture').lignes.every((/** @type {any} */ y) => y.statut === 'prouve'), 'options absentes : comme avant');
});

test('78a-1a-7 : a-comparer : 580 non soldé = ses jambes à prouver ; contrôles bloquants limités ; sans option, règle stricte d\'avant', () => {
  const cfg = { ...BASE, comparaison: 'a-comparer' };
  const L = [lig('i', 'Virement interne', 'in', 'reliee', -700)];
  const j = run(L, cfg).journal;
  assert.notEqual(j.controles.virement_interne_solde, 0);
  assert.equal(jambe(j, 'i').statut, 'a-prouver'); assert.match(jambe(j, 'i').raison, /non soldé/);
  const c = { absent: false, sansCause: 3 };
  const k = { ...j.controles, soldes_banque: [{ egal: true }, { egal: true }] };
  assert.equal(controlesOk(k, c, cfg), true, 'écarts sans cause et 580 non bloquants');
  assert.equal(controlesOk({ ...k, soldes_banque: [{ egal: true }, { egal: false }] }, c, cfg), false);
  assert.equal(controlesOk({ ...k, lignes_banque: { attendu: 2, recues: 1, ecritures: 1 } }, c, cfg), false);
  assert.equal(controlesOk({ ...k, refusees: [{}] }, c, cfg), false);
  assert.equal(controlesOk(k, { absent: true, sansCause: 0 }, cfg), false);
  assert.equal(controlesOk(k, c, BASE), false, 'sans option : sans cause et 580 bloquants');
  assert.equal(jambe(run(L, BASE).journal, 'i').statut, 'reliee');
});

test('78a-1a-8 : marquerAProuver ne touche que les jambes prouvées retenues et garde les autres raisons', () => {
  const j = run([lig('a', 'x', 'it', 'reliee', 10), lig('b', 'y', 'av', 'a-prouver', 20)], BASE).journal;
  marquerAProuver(j, (x, y) => y.compte === '471000', 'autre');
  assert.equal(jambe(j, 'b').raison, 'r ; autre', 'lot 78a-1b : raison ajoutée à une jambe déjà à prouver');
  assert.equal(jambe(j, 'a').statut, 'reliee');
  marquerAProuver(j, (x, y) => y.compte === '471000', 'autre');
  assert.equal(jambe(j, 'b').raison, 'r ; autre', 'jamais deux fois la même raison');
});
