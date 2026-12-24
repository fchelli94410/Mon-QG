// Lot cleerz-recu-1 (étape 76, 24/12/2026) : virements reçus de la conciergerie de Courbevoie. Libellés, montants et dates inventés.
// Cas : docs/lancements/LOT-cleerz-recu-1.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { classer } from '../compta/preuves/classement.js';
import { jeuClassement } from '../compta/faits/classement.js';
import { ecrituresConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';

const req = createRequire(import.meta.url), CFG = req('../config/classement.json'), LMNP = req('../config/journal-entites.json').lmnp, SOURCES = req('../config/intermediaires.json').sources;
const REGLE = 'cleerz-recu', ID = 'cleerz-courbevoie', C467 = LMNP.intermediaires[ID], AN = 2031;
const AVANT = { ...CFG, regles: CFG.regles.filter((/** @type {any} */ r) => r.id !== REGLE) };
const regle = (/** @type {string} */ libelle, montant = 100, cfg = CFG, compte = 'SG') => classer({ compte, montant, libelle }, cfg).regle;
const MENSUEL = 'VIR RECU 111S | DE: S.A.S. CLEERZ | MOTIF: CLEERZ VERSEMENT MARS | REF: VIREMENT 1', INSTANTANE = 'VIR INST RE 111 | DE: S.A.S. CLEERZ | DATE: 01/03 | REF: gestion';

test('virement mensuel et virement instantané de la conciergerie : règle « cleerz-recu », au compte de la conciergerie', () => {
  for (const l of [MENSUEL, INSTANTANE]) assert.equal(regle(l, 100, AVANT), 'proches', 'pris à tort avant le lot, dans la forme rangée en base');
  const colle = MENSUEL.replaceAll(' | ', ' '); assert.deepEqual([regle(colle, 100, AVANT), regle(colle)], [null, REGLE], 'séparateurs perdus : aucune règle avant le lot');
  for (const l of [MENSUEL, INSTANTANE]) assert.deepEqual(classer({ compte: 'SG', montant: 100, libelle: l }, CFG).categorie, { type: 'intermediaire', source: ID });
});

test('nom de l\'émetteur en tête, avec ou sans suite, majuscules ou non, sur chaque banque', () => {
  for (const l of ['S.A.S. CLEERZ', 'S.A.S. CLEERZ COMPTE GESTION - virement', 's.a.s. cleerz versement']) for (const c of ['SG', 'CA', 'BRED', 'LCL', 'N26']) assert.equal(regle(l, 100, CFG, c), REGLE, `${l} ${c}`);
});

test('autre émetteur, nom presque pareil, pied de page, autre écriture, libellé vide, débit : même règle qu\'avant le lot', () => {
  const cas = ['VIR RECU 1 | DE: M DUPONT PAUL | MOTIF: cleerz mars', 'VIR INST RE 1 | DE: M DUPONT PAUL | MOTIF: S.A.S. CLEERZ', 'VIR DE: S.A.S. CLEERZOR | MOTIF: loyer', 'Virement inconnu | Page 1 / 3 | DE: S.A.S. CLEERZ',
    'VIR RECU 1 | DE: SAS CLEERZ | MOTIF: mars', 'Vir Inst de S.A.S. CLEERZ', 'Super BnB remboursement', '', 'S.A.S.'];
  for (const l of cas) { assert.notEqual(regle(l), REGLE, l); assert.equal(regle(l), regle(l, 100, AVANT), l); }
  for (const l of ['VIR EUROPEEN EMIS | POUR: Cleerz', 'REJET VIR | DE: S.A.S. CLEERZ', MENSUEL]) assert.equal(regle(l, -100), 'cleerz', l);
});

/** journal de banque inventé : facture payée, deux virements reçus */
const BANQUE = [[-900, 'VIR EMIS POUR: Cleerz'], [500, MENSUEL], [300, INSTANTANE]].map(([montant, libelle], i) => ({ compte: 'SG', releve: 'r', rang: i + 1, date: `${AN}-03-0${i + 1}`, montant: Number(montant), libelle: String(libelle) }));
/** @param {any[]} banque @param {any} cfg */
const classement = (banque, cfg) => jeuClassement(AN, { journal: banque, cfg, sources: SOURCES, lignes: banque.map((l) => {
  const c = classer(l, cfg), k = c.categorie || {};
  return { id: `${l.compte}|${l.releve}|${l.rang}#0`, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, regle: c.regle, type: k.type || null, pcg: k.compte || null, bien: k.bien || null };
}) }, new Date(`${AN}-12-20T10:00:00.000Z`)).jeu[1];
/** @param {any} jeu @param {any} cfg */
const journal = (jeu, cfg) => journalLmnp(/** @type {any} */ ({ an: AN, banque: BANQUE, classement: jeu.lignes, cfgClassement: cfg, cfg: LMNP, od: [], ouvertures: [], biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], pieces: [] }));

test('jeu de classement : les virements deviennent « classée » et sortent du repli ; au journal, au 467, à prouver, jamais en recette ni en charge', () => {
  const avant = classement(BANQUE, AVANT), apres = classement(BANQUE, CFG);
  assert.deepEqual(avant.lignes.map((/** @type {any} */ l) => l.statut), ['classee', 'piece-attendue', 'piece-attendue']); assert.equal(avant.compteurs.repli_recettes_comptees, 2);
  assert.deepEqual(apres.lignes.map((/** @type {any} */ l) => l.statut), ['classee', 'classee', 'classee']); assert.equal(apres.compteurs.repli_recettes_comptees, 0);
  const j = journal(apres, CFG); assert.equal(j.erreur, undefined);
  for (const l of BANQUE.slice(1)) {
    const x = j.ecritures.find((/** @type {any} */ y) => String(y.source).startsWith(`SG|r|${l.rang}`)); assert.ok(x, `écriture ${l.rang}`);
    const face = x.lignes.find((/** @type {any} */ y) => y.credit === l.montant); assert.deepEqual([face.compte, face.statut], [C467, 'a-prouver']); assert.ok(face.raison);
    assert.ok(!x.lignes.some((/** @type {any} */ y) => /^[67]/.test(String(y.compte))));
  }
});

test('année sans virement reçu : mêmes lignes classées et mêmes écritures au centime, avec et sans la règle', () => {
  const b = [BANQUE[0], { ...BANQUE[1], libelle: 'VIR RECU 1 | DE: M DUPONT PAUL | MOTIF: loyer' }], a = classement(b, AVANT), n = classement(b, CFG);
  assert.deepEqual(n.lignes, a.lignes); assert.deepEqual(n.compteurs, a.compteurs);
  const de = (/** @type {any} */ jeu, /** @type {any} */ cfg) => { const j = journal(jeu, cfg); return [j.ecritures, j.balance]; };
  assert.deepEqual(de(n, CFG), de(a, AVANT));
});

test('virement reçu en début d\'année suivante : les factures de l\'exercice gardent leurs écritures, statuts et raisons', () => {
  const sha = '1'.repeat(64), doc = `doc:${sha}:cleerz-v1`, l = { doc, faits: [], bien: 'courbevoie', periode: `${AN}-02`, date: `${AN}-02-28`, montants: { ttc: 900, commission: 10, encaisse: 9 }, montant: 9 };
  const faire = (/** @type {any[]} */ banque, /** @type {any} */ cfg) => ecrituresConciergerie(/** @type {any} */ ({ an: AN, comptes: { [ID]: C467 }, comptesPieces: LMNP.comptes_pieces, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], biensQuotePart: [], od: [], pieces: [], piecesReliees: [], ouvertures: [],
    jeux: { [ID]: { cle: 'k', valeur: { version_code: 'cleerz-v1', lignes: [l], docs: [{ id: 'f1', doc }], a_prouver: [] } } }, classement: classement(banque, cfg).lignes, banque }));
  const suivant = { ...BANQUE[1], rang: 9, date: `${AN + 1}-02-03` }, sans = faire([BANQUE[0]], AVANT);
  assert.equal(sans.erreur, undefined); assert.equal(sans.od.length, 1);
  assert.deepEqual(faire([BANQUE[0], suivant], CFG), sans); assert.deepEqual(faire([BANQUE[0], suivant], AVANT), sans);
});
