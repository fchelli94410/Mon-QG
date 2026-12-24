// Lot A77vi (étape 77, 24/12/2026) : virements internes dont l'autre moitié est imprimée sur les relevés lus. Un essai au moins par cas de
// docs/lancements/LOT-A77vi.json. Noms, dates, montants et libellés inventés ; règles et réglages : ceux du dépôt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { intituleDe } from '../compta/faits/grand-livre.js';
import { classer } from '../compta/preuves/classement.js';
import { jeuClassement } from '../compta/faits/classement.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { jugeVirements, REGLAGE_ILLISIBLE } from '../compta/preuves/virements-internes.js';

const req = createRequire(import.meta.url);
const REGLES = new Map(req('../config/classement.json').regles.map((/** @type {any} */ r) => [r.id, r]));
const LMNP = req('../config/journal-entites.json').lmnp, REGLAGES = LMNP.virements_internes, DELAI = LMNP.delai_virement_jours;
let n = 0;
const L = (/** @type {string} */ compte, /** @type {string} */ date, /** @type {number} */ montant, /** @type {any} */ libelle, regle = 'interne') => ({ id: `${compte}|r|${++n}`, compte, date: `2031-${date}`, montant, libelle, regle });
const J = (/** @type {any[]} */ lignes, /** @type {any} */ o = {}) => { const r = jugeVirements({ lignes, delai: DELAI, reglages: REGLAGES, regles: REGLES, ...o }); return { ...r, dit: lignes.map((l) => r.sort.get(l.id) ?? null) }; };
const dit = (/** @type {any[]} */ ...lignes) => { const a = J(lignes).dit, b = J([...lignes].reverse()).dit.reverse(); assert.deepEqual(a, b, 'ordre reçu sans effet'); return a; };
const INST = 'Virement Vir Inst vers dupont zz | ¨', ANNUL = 'Annul. Vir Inst vers dupont zz | ¨', WEB = 'Virement Web dupont zz', REJET = 'Rejet Rejet Recu Virt Sepa dupont zz';
const i = (/** @type {string} */ j, /** @type {string} */ t) => `${j}.03 ${t}`;
const LIVRET = '[poste annexe : Livret Vert] | Virement 1234 | motif';

test('A77vi-1 : virement instantané annulé le même jour, même bénéficiaire : les deux lignes annulées', () => {
  assert.deepEqual(dit(L('CA', '03-10', -500, i('10', INST)), L('CA', '03-10', 500, i('10', ANNUL))), ['annule', 'annule']);
});

test('A77vi-2 : instantané annulé et virement rejeté, même montant et même bénéficiaire : chaque crédit avec son débit', () => {
  assert.deepEqual(dit(L('CA', '03-10', 500, i('10', ANNUL)), L('CA', '03-10', -500, i('10', INST)), L('CA', '03-10', -500, i('13', WEB)), L('CA', '03-14', 500, i('14', REJET))), ['annule', 'annule', 'annule', 'annule']);
});

test('A77vi-3 : autre bénéficiaire, autre montant, autre compte, hors délai, crédit daté avant : rien', () => {
  const c = () => L('CA', '03-14', 500, i('14', REJET));
  for (const d of [L('CA', '03-10', -500, i('10', 'Virement Web durand zz')), L('CA', '03-10', -499, i('10', WEB)), L('SG', '03-10', -500, i('10', WEB)), L('CA', '03-08', -500, i('08', WEB)), L('CA', '03-15', -500, i('15', WEB))]) assert.deepEqual(dit(d, c()), [null, null], d.libelle);
  assert.deepEqual(dit(L('CA', '03-09', -500, i('09', WEB)), c()), ['annule', 'annule']); // dernier jour admis
});

test('A77vi-4 : annulation d\'un virement SEPA, rejet d\'un instantané : jamais la mauvaise sorte', () => {
  assert.deepEqual(dit(L('CA', '03-10', -500, i('10', WEB)), L('CA', '03-10', 500, i('10', ANNUL))), [null, null]);
  assert.deepEqual(dit(L('CA', '03-10', -500, i('10', INST)), L('CA', '03-11', 500, i('11', REJET))), [null, null]);
});

test('A77vi-5 : deux débits pour un rejet : même libellé, un seul pris et l\'autre jamais apparié ; libellés différents, aucun choisi', () => {
  assert.deepEqual(dit(L('CA', '03-10', -500, i('10', WEB)), L('CA', '03-10', -500, i('10', WEB)), L('CA', '03-12', 500, i('12', REJET)), L('SG', '03-10', 500, 'VIR RECU | DE: M. DUPONT')), ['annule', null, 'annule', null]);
  assert.deepEqual(dit(L('CA', '03-10', -500, i('10', WEB)), L('CA', '03-11', -500, i('11', WEB)), L('CA', '03-12', 500, i('12', REJET)), L('SG', '03-10', 500, 'VIR RECU | DE: M. DUPONT')), [null, null, null, null]);
});

test('A77vi-6 : deux annulations pour un débit : une seule prise ; deux couples : deux annulations dans l\'ordre des dates', () => {
  assert.deepEqual(dit(L('CA', '03-10', -500, i('10', INST)), L('CA', '03-10', 500, i('10', ANNUL)), L('CA', '03-11', 500, i('11', ANNUL))), ['annule', 'annule', null]);
  assert.deepEqual(dit(L('CA', '03-10', -500, i('10', INST)), L('CA', '03-10', 500, i('10', ANNUL)), L('CA', '03-12', -500, i('12', INST)), L('CA', '03-12', 500, i('12', ANNUL))), ['annule', 'annule', 'annule', 'annule']);
});

test('A77vi-7 : retour resté seul (bénéficiaire vide, forme inconnue, autre mot) : ni lui ni le débit visé dans une paire', () => {
  const recu = () => L('SG', '03-10', 500, 'VIR RECU | DE: M. DUPONT');
  for (const t of ['Annul. Vir Inst vers', 'Annulation virement', 'RETOUR VIREMENT dupont zz', 'Extourne virement', 'RAPPEL VIR dupont zz', 'Rejet Rejet Recu Virt Sepa dupon']) assert.deepEqual(dit(L('CA', '03-10', -500, i('10', WEB)), L('CA', '03-11', 500, i('11', t)), recu()), [null, null, null], t);
  assert.deepEqual(dit(L('CA', '03-11', 500, i('11', REJET)), L('SG', '03-10', -500, 'VIR EMIS | POUR: M DUPONT')), [null, null]);
});

test('A77vi-8 : virement annulé puis refait, arrivé sur l\'autre compte suivi : une annulation et une paire', () => {
  assert.deepEqual(dit(L('CA', '03-10', -500, i('10', INST)), L('CA', '03-10', 500, i('10', ANNUL)), L('CA', '03-11', -500, i('11', WEB)), L('N26', '03-12', 500, 'M DUPONT')), ['annule', 'annule', 'paire', 'paire']);
});

test('A77vi-9 : l\'annulation passe avant la paire entre deux comptes : le débit annulé n\'est pas pris par l\'arrivée d\'un autre virement', () => {
  assert.deepEqual(dit(L('CA', '03-10', -500, i('10', INST)), L('CA', '03-10', 500, i('10', ANNUL)), L('N26', '03-10', 500, 'M DUPONT')), ['annule', 'annule', null]);
});

test('A77vi-10 : exercice coupé : une seule des deux lignes reçue, rien', () => {
  assert.deepEqual(dit(L('CA', '12-30', -500, i('30', WEB))), [null]); assert.deepEqual(dit(L('CA', '01-02', 500, i('02', REJET))), [null]);
});

test('A77vi-11 : rejet de prélèvement, de chèque ou de carte, frais de rejet, montant rendu en partie : rien', () => {
  for (const [t, m] of /** @type {[string, number][]} */ ([['REJET PRLV dupont zz', 500], ['REJET CHEQUE 12', 500], ['ANNUL CARTE dupont zz', 500], ['FRAIS REJET', 500], [REJET, 300]])) assert.deepEqual(dit(L('CA', '03-10', -500, i('10', WEB)), L('CA', '03-11', m, i('11', t))), [null, null], t);
});

test('A77vi-12 : livret du même relevé : la règle et la marque ; l\'une sans l\'autre, rien, et jamais dans une paire', () => {
  const autre = () => L('SG', '03-10', -500, 'VIR EMIS | POUR: M DUPONT');
  assert.deepEqual(dit(L('BRED', '03-10', 500, LIVRET, 'interne-poste-annexe'), autre()), ['livret', null]);
  assert.deepEqual(dit(L('BRED', '03-10', 500, 'Virement 1234 | motif', 'interne-poste-annexe'), autre()), [null, null]);
  assert.deepEqual(dit(L('BRED', '03-10', 500, LIVRET), autre()), [null, null]);
  assert.deepEqual(dit(L('BRED', '03-10', 500, LIVRET, 'interne-poste-annexe'), autre(), L('BRED', '03-12', 500, 'Virement SEPA reçu')), ['livret', 'paire', 'paire']);
});

test('A77vi-13 : la sortie vers l\'épargne ne prend plus la place du virement mensuel, même classée par la règle générale', () => {
  for (const r of ['epargne-virement']) assert.deepEqual(dit(L('SG', '03-06', -500, 'VIR PERM | POUR: BANQUE Z'), L('BRED', '03-10', 500, 'Virement SEPA reçu'), L('N26', '03-12', -500, 'Vers Épargne Express', r)), ['paire', 'paire', null], r);
  assert.deepEqual(dit(L('N26', '03-12', -500, 'Vers Épargne Express', 'epargne-virement')), [null]);
});

test('A77vi-14 : deux comptes suivis : dernier jour du délai admis, lendemain refusé, la plus proche d\'abord', () => {
  assert.deepEqual(dit(L('SG', '03-05', -500, 'x'), L('BRED', '03-10', 500, 'y')), ['paire', 'paire']);
  assert.deepEqual(dit(L('SG', '03-04', -500, 'x'), L('BRED', '03-10', 500, 'y')), [null, null]);
  assert.deepEqual(dit(L('SG', '03-05', -500, 'x'), L('BRED', '03-10', 500, 'y'), L('LCL', '03-06', 500, 'z')), ['paire', null, 'paire']);
});

test('A77vi-15 : libellé vide, date illisible, montant nul : rien', () => {
  for (const t of [null, undefined, '', '|']) assert.deepEqual(dit(L('CA', '03-10', -500, t), L('CA', '03-10', 500, i('10', ANNUL))), [null, null]);
  assert.deepEqual(dit(L('CA', '99-99', -500, i('10', INST)), L('CA', '03-10', 500, i('10', ANNUL)), L('SG', '99-99', 500, 'y')), [null, null, null]);
  assert.deepEqual(dit(L('CA', '03-10', 0, i('10', INST)), L('CA', '03-10', 0, i('10', ANNUL)), L('BRED', '03-10', 0, LIVRET, 'interne-poste-annexe')), [null, null, null]);
});

test('A77vi-16 : réglages absents = calcul d\'avant ; mal formés, règle inconnue ou motif illisible = rien de prouvé, raison dite', () => {
  const l = [L('CA', '03-10', -500, i('10', INST)), L('CA', '03-10', 500, i('10', ANNUL)), L('SG', '03-10', -700, 'x'), L('BRED', '03-11', 700, 'y')];
  assert.deepEqual(J(l, { reglages: undefined }).dit, [null, null, 'paire', 'paire']);
  for (const o of [null, {}, [], { ...REGLAGES, hors_suivis: [] }, { ...REGLAGES, hors_suivis: ['inconnue'] }, { ...REGLAGES, retour: '(' }, { ...REGLAGES, marque_livret: '' }, { ...REGLAGES, annulations: [{}] }]) { const r = J(l, { reglages: o }); assert.deepEqual([r.dit, r.raison], [[null, null, null, null], REGLAGE_ILLISIBLE]); }
  assert.equal(J(l).raison, null);
});

test('A77vi-17 : grand livre : le compte de la TVA due sur les achats dans l\'Union porte l\'intitulé du plan de comptes', () => {
  assert.equal(intituleDe('445200'), 'TVA due intracommunautaire');
});

// ---------- dans le journal ----------
/** règles du dépôt ; « interne » admet en plus les noms inventés de ces essais */
const CFGV = req('../config/classement.json'), CFGC = { ...CFGV, regles: CFGV.regles.map((/** @type {any} */ r) => (r.id === 'interne' ? { ...r, libelle: `${r.libelle}|dupont zz|virement fictif` } : r)) };
const SOURCES = req('../config/intermediaires.json').sources, AN = 2031;
/** journal d'une banque inventée : lignes [compte, jour, montant, libellé] ; change : retouche d'une ligne classée @param {any[]} b @param {any} [cfg] @param {(l: any) => any} [change] */
const journal = (b, cfg = LMNP, change = (/** @type {any} */ l) => l) => {
  const banque = b.map(([compte, jour, montant, libelle], k) => ({ compte, releve: 'r', rang: k + 1, date: `${AN}-${jour}`, montant, libelle }));
  const lignes = banque.map((l) => { const c = classer(l, CFGC), k = c.categorie || {}; return { id: `${l.compte}|r|${l.rang}#0`, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, regle: c.regle, type: k.type || null, pcg: k.compte || null, bien: k.bien || null }; });
  const jeu = jeuClassement(AN, { journal: banque, cfg: CFGC, sources: SOURCES, lignes }, new Date(`${AN}-12-20T10:00:00.000Z`)).jeu[1];
  const j = journalLmnp(/** @type {any} */ ({ an: AN, banque, classement: jeu.lignes.map(change), cfgClassement: CFGC, cfg, od: [], ouvertures: [], biensConnus: [], pieces: [] }));
  assert.equal(j.erreur, undefined);
  const face = (/** @type {number} */ r) => { const e = j.ecritures.find((/** @type {any} */ y) => String(y.source) === `${banque[r - 1].compte}|r|${r}`), l = e.lignes.find((/** @type {any} */ y) => !String(y.compte).startsWith('512')); return [l.compte, l.statut, l.raison, e.lib]; };
  return { j, banque, face };
};
const solde = (/** @type {any} */ j, /** @type {string} */ c) => j.ecritures.flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ l) => l.compte === c).reduce((/** @type {number} */ s, /** @type {any} */ l) => s + l.debit - l.credit, 0);
const ABSENT = 'virement interne : compte en face absent';
const BANQUE = [
  ['BRED', '03-01', 300, '[poste annexe : Livret Vert] | Virement 1234 | motif'], ['BRED', '03-02', -80, '[poste annexe : Livret Vert] | Virement 1235 | motif'],
  ['N26', '03-05', -250, 'Vers Épargne Express']];

test('A77vi-18 : au journal : livret du même relevé au 108, prouvé ; épargne au 108, à prouver, comme avant ; libellé sans nom de livret', () => {
  const { face, j } = journal(BANQUE);
  for (const r of [1, 2]) assert.deepEqual(face(r), [LMNP.exploitant, 'reliee', null, face(r)[3]]);
  assert.deepEqual(face(3).slice(0, 3), [LMNP.exploitant, 'a-prouver', ABSENT]);
  assert.ok(!JSON.stringify(j.ecritures).includes('Vert'));
  const { virements_internes: absent, ...sans } = LMNP, avant = journal(BANQUE, sans); assert.ok(absent);
  for (const r of [1, 2, 3]) assert.deepEqual(avant.face(r).slice(0, 3), [LMNP.exploitant, 'a-prouver', ABSENT]);
});

test('A77vi-19 : au journal : virement annulé et virement rejeté au 471, « Opération annulée », prouvés, solde nul ; rangés « annulée » dans l\'attente', () => {
  const { face, j } = journal([['CA', '03-10', -500, i('10', INST)], ['CA', '03-10', 500, i('10', ANNUL)], ['CA', '03-10', -500, i('10', WEB)], ['CA', '03-13', 500, i('13', REJET)]]);
  for (const r of [1, 2, 3, 4]) assert.deepEqual(face(r).slice(0, 3), [LMNP.attente, 'reliee', null]);
  assert.equal(solde(j, LMNP.attente), 0); assert.equal(solde(j, LMNP.virement_interne), 0);
  assert.ok(!j.ecritures.some((/** @type {any} */ e) => e.lignes.some((/** @type {any} */ l) => l.compte === LMNP.exploitant)));
  assert.ok(!j.raisons.some((/** @type {any} */ r) => /attente/.test(r.code)), JSON.stringify(j.raisons));
});

test('A77vi-20 : au journal : virement mensuel entre deux comptes suivis au 580, soldé ; sortie vers l\'épargne de même montant à prouver', () => {
  const l = [['SG', '03-06', -500, 'VIR PERM virement fictif'], ['BRED', '03-10', 500, 'Virement fictif reçu'], ['N26', '03-12', -500, 'Vers Épargne Express']];
  const { face, j } = journal(l);
  assert.deepEqual([1, 2, 3].map((r) => face(r).slice(0, 3)), [[LMNP.virement_interne, 'reliee', null], [LMNP.virement_interne, 'reliee', null], [LMNP.exploitant, 'a-prouver', ABSENT]]);
  assert.equal(solde(j, LMNP.virement_interne), 0);
  const { virements_internes: absent, ...sans } = LMNP; assert.ok(absent);
  assert.deepEqual([1, 2, 3].map((r) => journal(l, sans).face(r)[1]), ['a-prouver', 'reliee', 'reliee'], 'calcul d\'avant : la fausse paire');
});

test('A77vi-21 : au journal : réglage mal formé : tout au 108, à prouver, raison dite', () => {
  const { face } = journal([['SG', '03-06', -500, 'VIR PERM virement fictif'], ['BRED', '03-10', 500, 'Virement fictif reçu']], { ...LMNP, virements_internes: {} });
  for (const r of [1, 2]) assert.deepEqual(face(r).slice(0, 3), [LMNP.exploitant, 'a-prouver', REGLAGE_ILLISIBLE]);
});

test('A77vi-22 : au journal : débit classé en charge, en pièce reliée, en prêt, privé ou déjà annulé : jamais pris par un retour de même montant', () => {
  const de = (/** @type {string} */ type) => CFGC.regles.find((/** @type {any} */ r) => r.categorie.type === type && r.sens !== 'credit' && (type !== 'lmnp' || r.categorie.compte)), regle = (/** @type {string} */ type) => { const r = de(type); return { regle: r.id, type, statut: 'classee', pcg: r.categorie.compte || null }; };
  const natures = { charge: regle('lmnp'), pret: regle('pret'), prive: regle('perso'), piece: { statut: 'piece-reliee', type: 'piece' }, annulee: { statut: 'annulee' } };
  const debit = ['CA', '03-10', -500, i('10', WEB)], retour = ['CA', '03-13', 500, i('13', REJET)];
  assert.equal(journal([debit, retour]).face(1)[0], LMNP.attente, 'sans retouche : le couple est annulé');
  for (const [nom, o] of Object.entries(natures)) {
    const change = (/** @type {any} */ l) => (l.montant < 0 ? { ...l, ...o } : l), seul = journal([debit], LMNP, change), avec = journal([debit, retour], LMNP, change);
    assert.deepEqual(avec.face(1), seul.face(1), nom); assert.deepEqual(avec.face(2).slice(0, 3), [LMNP.exploitant, 'a-prouver', ABSENT], nom);
  }
});
