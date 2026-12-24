// Lot A77ep (étape 77, 24/12/2026) : intérêts d'un placement privé et versements privés d'une société sans lien avec la location : crédits de l'exploitant, au 108,
// justifiés parce qu'une règle propre au crédit dit leur nature. Libellés, montants et dates inventés. Cas : docs/lancements/LOT-A77ep.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { classer } from '../compta/preuves/classement.js';
import { jeuClassement } from '../compta/faits/classement.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';

const req = createRequire(import.meta.url), CFG = req('../config/classement.json'), LMNP = req('../config/journal-entites.json').lmnp, SOURCES = req('../config/intermediaires.json').sources;
const NEUVES = ['interets-placement', 'operateur-agree-recu'], AN = 2031;
const AVANT = { ...CFG, regles: CFG.regles.filter((/** @type {any} */ r) => !NEUVES.includes(r.id)) };
const regle = (/** @type {string} */ libelle, montant = 100, cfg = CFG, compte = 'CA') => classer({ compte, montant, libelle }, cfg).regle;
const DAT = '02.01 Intérêts Dat Prog 5 Ans Part | ¨', CL = '06.06 Intérêts Cl Ville | ¨', JEU = 'VIR RECU 123S | DE: SPS BETTING FRANCE | REF: 1', JEU2 = 'VIR INST RE 12 | DE: SPS BETTING FRANCE | DATE: 01/01 | REF: 1';

test('A77ep-1 : intérêts de dépôt à terme et « Intérêts Cl » reçus, sur chaque banque, avec ou sans date, suite, accents ou majuscules', () => {
  for (const l of [DAT, CL, 'Intérêts Dat', 'Intérêts Cl', 'INTERETS DAT PROG', '02.01 intérêts cl | Page 1 / 3']) for (const c of ['CA', 'SG', 'BRED', 'LCL', 'N26']) assert.equal(regle(l, 100, CFG, c), 'interets-placement', `${l} ${c}`);
  assert.equal(regle(DAT, 100, AVANT), 'epargne', 'prise avant par la règle à deux sens');
});

test('A77ep-2 : virement reçu, ordinaire ou instantané, dont l\'émetteur imprimé est la société nommée', () => {
  for (const l of [JEU, JEU2, JEU2.toLowerCase(), 'VIR RECU 1 | DE: SPS BETTING FRANCE']) assert.equal(regle(l), 'operateur-agree-recu', l);
  assert.equal(regle(JEU, 100, AVANT), 'epargne');
});

test('A77ep-3 : au débit, même règle qu\'avant', () => {
  for (const l of [DAT, CL, JEU, JEU2]) { assert.equal(regle(l, -100), 'epargne', l); assert.equal(regle(l, -100, AVANT), 'epargne', l); }
});

test('A77ep-4 : mots écrits par un tiers, émetteur presque pareil, autres intérêts, autres crédits d\'épargne : même règle qu\'avant', () => {
  const cas = ['VIR RECU 1 | DE: M DUPONT PAUL | MOTIF: Intérêts Dat mars', 'VIR RECU 1 | DE: M DUPONT PAUL | MOTIF: DE: SPS BETTING FRANCE', 'VIR RECU 1 | DE: M DUPONT PAUL | DE: SPS BETTING FRANCE', 'VIR RECU 1 | DE: SPS BETTING FRANCES | REF: 1',
    'VIR RECU 1 | DE: M DUPONT PAUL | MOTIF: loyer', '02.01 Intérêts Clôture', '02.01 Intérêts Dater', '02.01 Intérêts de retard loyer', 'Intérêts débiteurs', '02.01 Contribution Sociale', '02.01 Prélèvement Solidarité', '02.01 Servant D\'acompte', '02.01 Frais impayé', 'Virement reçu | Page 1 / 3 | Intérêts Dat Prog',
    'De Épargne Express', '13.06 Virement Xtb SA', ''];
  for (const l of cas) { assert.ok(!NEUVES.includes(String(regle(l))), l); assert.equal(regle(l), regle(l, 100, AVANT), l); }
  assert.equal(regle('De Épargne Express'), 'epargne-virement'); for (const l of ['02.01 Contribution Sociale', '02.01 Prélèvement Solidarité', '02.01 Servant D\'acompte']) assert.equal(regle(l), 'epargne', l);
});

/** journal de banque inventé : quatre crédits visés, une reprise au débit, un remboursement de contribution, un virement de l'épargne */
const BANQUE = [[70, DAT], [3, CL], [500, JEU], [400, JEU2], [-20, DAT], [9, '02.01 Contribution Sociale'], [250, 'De Épargne Express']].map(([montant, libelle], i) => ({ compte: 'CA', releve: 'r', rang: i + 1, date: `${AN}-03-0${i + 1}`, montant: Number(montant), libelle: String(libelle) }));
/** @param {any} cfg */
const journal = (cfg) => {
  const lignes = BANQUE.map((l) => { const c = classer(l, cfg), k = c.categorie || {}; return { id: `${l.compte}|${l.releve}|${l.rang}#0`, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, regle: c.regle, type: k.type || null, pcg: k.compte || null, bien: k.bien || null }; });
  const jeu = jeuClassement(AN, { journal: BANQUE, cfg, sources: SOURCES, lignes }, new Date(`${AN}-12-20T10:00:00.000Z`)).jeu[1];
  const j = journalLmnp(/** @type {any} */ ({ an: AN, banque: BANQUE, classement: jeu.lignes, cfgClassement: cfg, cfg: LMNP, od: [], ouvertures: [], biensConnus: [], pieces: [] }));
  assert.equal(j.erreur, undefined); return j;
};
/** @param {any} j @param {number} rang */
const face = (j, rang) => { const e = j.ecritures.find((/** @type {any} */ y) => String(y.source).startsWith(`CA|r|${rang}`)); return e.lignes.find((/** @type {any} */ y) => !String(y.compte).startsWith('512')); };

test('A77ep-5 : au journal : 108 avant et après ; « recette à justifier » avant, prouvé après ; les autres lignes ne changent pas', () => {
  const a = journal(AVANT), n = journal(CFG);
  for (const r of [1, 2, 3, 4]) {
    assert.deepEqual([face(a, r).compte, face(a, r).statut, face(a, r).raison], [LMNP.exploitant, 'a-prouver', 'recette à justifier']);
    assert.deepEqual([face(n, r).compte, face(n, r).statut, face(n, r).raison], [LMNP.exploitant, 'reliee', null]);
  }
  assert.equal(face(n, 5).raison, null); assert.equal(face(n, 6).raison, 'recette à justifier'); assert.equal(face(n, 7).raison, 'virement interne : compte en face absent');
  for (const r of [5, 6, 7]) assert.deepEqual(face(n, r), face(a, r));
});

test('A77ep-6 : mêmes écritures, comptes, montants et libellés avec et sans les règles ; aucun compte de charge ni de produit', () => {
  const nu = (/** @type {any} */ j) => j.ecritures.map((/** @type {any} */ e) => [e.source, e.date, e.lib, e.lignes.map((/** @type {any} */ l) => [l.compte, l.debit, l.credit])]);
  const n = journal(CFG); assert.deepEqual(nu(n), nu(journal(AVANT))); assert.equal(n.ecritures.length, BANQUE.length);
  assert.ok(n.ecritures.every((/** @type {any} */ e) => e.lignes.every((/** @type {any} */ l) => !/^[67]/.test(String(l.compte)))));
});

test('A77ep-7 : aucune ligne de ce genre : même classement avec et sans les règles', () => {
  for (const r of CFG.regles) if (r.id === 'epargne') assert.deepEqual(r, AVANT.regles.find((/** @type {any} */ x) => x.id === 'epargne'));
  for (const l of ['Carte X1234 SUPERMARCHE', 'VIR RECU 1 | DE: M DUPONT PAUL | MOTIF: loyer mars']) for (const m of [100, -100]) assert.deepEqual(classer({ compte: 'SG', montant: m, libelle: l }, CFG), classer({ compte: 'SG', montant: m, libelle: l }, AVANT));
});
