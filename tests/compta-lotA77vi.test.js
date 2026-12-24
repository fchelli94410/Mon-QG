// Lot A77vi (étape 77, 24/12/2026) : virements internes dont l'autre moitié est imprimée sur les relevés lus. Un essai au moins par cas de
// docs/lancements/LOT-A77vi.json. Noms, dates, montants et libellés inventés ; règles et réglages : ceux du dépôt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { intituleDe } from '../compta/faits/grand-livre.js';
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
  for (const r of ['epargne-virement', 'interne']) assert.deepEqual(dit(L('SG', '03-06', -500, 'VIR PERM | POUR: BANQUE Z'), L('BRED', '03-10', 500, 'Virement SEPA reçu'), L('N26', '03-12', -500, 'Vers Épargne Express', r)), ['paire', 'paire', null], r);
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
