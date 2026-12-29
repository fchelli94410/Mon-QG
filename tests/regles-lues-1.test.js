// Lot regles-lues-1 (29/12/2026) : paiements dont la part déductible n'est pas lue (108000, à prouver, rien déduit) et eau mensualisée
// (606100, à prouver). Cas de docs/lancements/LOT-regles-lues-1.json, sur les vraies règles de config/. Libellés et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { classer } from '../compta/preuves/classement.js';
import { dettesCloture } from '../compta/preuves/dettes-cloture.js';

const req = createRequire(import.meta.url), CFG = req('../config/journal-entites.json').lmnp, CFGC = req('../config/classement.json');
const AN = 2031, ATTENTE = '471000', EXPLOITANT = '108000', EAU = '606100';
const BIENS = req('../config/lmnp.json').biens;
const LIB = { caae: 'Règlement Assu. Caae Prêt Habitat 03/31', caci: 'PRLV SEPA CACI NON LIFE', eau: 'PRELEVEMENT EUROPEEN 1 | DE: ACCM EAU | MOTIF: Facture', rendu: 'VIR RECU 1 | DE: ACCM EAU | MOTIF: REMBOURSEMENT', syndic: 'PRLV SEPA Matera appel' };
const REGLE = (id) => CFGC.regles.find((r) => r.id === id);
/** ligne de banque et son unité, classée par la vraie configuration */
const ligne = (rang, compte, libelle, montant, u = {}, date = '2031-03-10') => {
  const l = { compte, releve: 'r1', rang, date, montant, libelle }, c = classer({ compte, montant, libelle }, CFGC), k = c.categorie || {};
  return { l, u: { id: `${compte}|r1|${rang}#0`, compte, date, date_achat: null, montant, regle: c.regle, type: k.type || null, pcg: k.compte || null, bien: k.bien || null, statut: !c.regle ? 'a-prouver' : k.type === 'piece' ? 'piece-attendue' : 'classee', raison: c.regle ? null : 'aucune règle', journal_ok: true, pieces: [], ...u } };
};
const J = (xs, o = {}) => { const { verdicts, cfg, ...reste } = o; return journalLmnp({ an: AN, banque: xs.map((x) => x.l), classement: xs.map((x) => x.u), cfgClassement: CFGC, cfg: { ...CFG, ...(cfg || {}) }, od: [], ouvertures: [], biensQuotePart: ['montevrain'], biensConnus: BIENS, pieces: [],
  verdicts: { ok: true, sha: 'x', parLigne: new Map(xs.map((x) => [x.u.id, [{ ligne: x.u.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [], ...(verdicts || {}) }]])) }, ...reste }); };
const jambe = (j, x) => { assert.equal(j.erreur, undefined); const e = j.ecritures.filter((y) => y.source === `${x.l.compte}|r1|${x.l.rang}`); assert.equal(e.length, 1); return e[0].lignes.find((y) => !/^512/.test(y.compte)); };
const sansCharge = (j) => assert.ok(!Object.keys(j.balance).some((c) => /^[67]/.test(c)), 'aucune charge ni produit');
const nonDeduit = (x, regle, o = {}) => {
  const j = J([x], o), y = jambe(j, x); assert.equal(x.u.regle, regle);
  assert.deepEqual([y.compte, y.debit - y.credit, y.statut], [EXPLOITANT, -x.l.montant, 'a-prouver']); assert.match(y.raison, /rien déduit/); assert.deepEqual(y.causes.map((c) => c.code), ['detail-a-sortir']);
  assert.equal(j.balance[ATTENTE], undefined); sansCharge(j); return { j, y };
};

test('assurance de prêts en partie facultative : 108000, à prouver, la part imposée non lue est dite ; aucune charge ; autre prêt du même assureur : pareil', () => {
  const { y } = nonDeduit(ligne(1, 'CA', LIB.caae, -4310), 'assur-pret-caae'); assert.match(y.raison, /part imposée par l'offre de prêt, seule déductible, n'est lue sur aucun papier/); assert.doesNotMatch(y.lib || '', /privée/);
  nonDeduit(ligne(2, 'CA', 'Règlement Assu. Caae Prêt autre logement', -990), 'assur-pret-caae');
  // reliée par le juge à une attestation : toujours rien déduit
  nonDeduit(ligne(3, 'CA', LIB.caae, -4310), 'assur-pret-caae', { verdicts: { verdict: 'reliee', pieces: ['f#1'], montant_ocr: false } });
});

test('remboursement de prime : crédit au 108000, à prouver, jamais un produit ; crédit du syndic : hors de la règle, compte d\'attente', () => {
  nonDeduit(ligne(1, 'CA', LIB.caae, 1200), 'assur-pret-caae');
  const x = ligne(1, 'LCL', LIB.syndic, 1200); assert.equal(x.u.regle, null); const j = J([x]); assert.equal(jambe(j, x).compte, ATTENTE); sansCharge(j);
});

test('assurance d\'un autre prêt encore sans certificat : inchangée, compte d\'attente ; la prime en partie facultative ne se compte pas sans justificatif', () => {
  const x = ligne(1, 'LCL', LIB.caci, -2210); assert.equal(x.u.regle, 'assur-pret-caci'); const j = J([x]); assert.equal(jambe(j, x).compte, ATTENTE); sansCharge(j);
  for (const id of ['assur-pret-caae', 'assur-pret-caci']) assert.ok(CFG.comptes_pieces.regles_en_attente.includes(id), id);
});

test('syndic payé pour plusieurs lots : 108000, à prouver, jamais les lots en 614000, même relié à un appel du même montant', () => {
  const { y } = nonDeduit(ligne(1, 'LCL', LIB.syndic, -26000), 'copro-mtv'); assert.match(y.raison, /reste à écrire appel par appel, sauf les mois déjà passés par le gérant/); // inventé
  nonDeduit(ligne(2, 'LCL', LIB.syndic, -26000), 'copro-mtv', { verdicts: { verdict: 'reliee', pieces: ['f#1'], montant_ocr: false } }); // inventé
});

test('eau mensualisée : mensualités et soldes au 606100, trop-payé remboursé au crédit du même compte ; à prouver, une seule charge', () => {
  const xs = [ligne(1, 'SG', LIB.eau, -3100), ligne(2, 'SG', LIB.eau, -2050, {}, '2031-07-04'), ligne(3, 'SG', LIB.rendu, 1240, {}, '2031-06-09'), ligne(4, 'SG', LIB.eau, -700, {}, '2031-12-05')], j = J(xs);
  for (const x of xs) { const y = jambe(j, x); assert.deepEqual([x.u.regle, y.compte, y.debit - y.credit, y.statut], ['eau-arles', EAU, -x.l.montant, 'a-prouver']); assert.match(y.raison, /mensualités et soldes payés, pas la consommation de l'exercice.*408 ou 4091.*contrat non contrôlé/); }
  assert.deepEqual(Object.keys(j.balance).filter((c) => /^[67]/.test(c)), [EAU]); assert.equal(j.balance[EAU].solde, 3100 + 2050 + 700 - 1240); assert.equal(j.balance[ATTENTE], undefined);
  // reliée à l'échéance imprimée du calendrier : la même charge, une fois
  const r = J([xs[1]], { verdicts: { verdict: 'reliee', pieces: ['f#2'], montant_ocr: true } }); assert.equal(r.balance[EAU].solde, 2050); assert.equal(jambe(r, xs[1]).statut, 'a-prouver');
  // autre banque que celle de la règle : pas de règle, compte d'attente
  const b = ligne(5, 'CA', LIB.eau, -3100); assert.notEqual(b.u.regle, 'eau-arles'); assert.equal(jambe(J([b]), b).compte, ATTENTE);
});

test('facture d\'eau semestrielle payée par mensualités, soldée en janvier : jamais une dette de clôture en plus', () => {
  const p = { cle: 'f#1', fichier: 'f', domaine: 'lmnp', type: 'facture', theme: 'eau', bien: 'arles', vendeur: 'ACCM EAU', remarque: null, date: '2031-11-13', montant: 10300, devise: 'EUR', montant_verifie: true, montant_ocr: false }; // inventé
  const mens = [7, 8, 9, 10].map((m, i) => ({ id: `SG|r1|${i}#0`, compte: 'SG', date: `2031-${String(m).padStart(2, '0')}-04`, montant: -2050, libelle: LIB.eau }));
  const r = dettesCloture({ an: AN, fec: null, soldes: {}, journauxOuverture: ['AN'], pieces: [p], liens: [], lignes: mens, suivantes: [{ id: 's1', compte: 'SG', date: '2032-01-05', montant: -2100, libelle: LIB.eau }, { id: 's2', compte: 'SG', date: '2032-03-31', montant: -100, libelle: 'AUTRE' }], biens: BIENS, quotePart: [], immobilisations: [], textes: new Map(), banqueComplete: true });
  assert.deepEqual(r.dettes, []); assert.equal(r.anterieures.nb, 1, 'facture dite, dans les factures plus anciennes sans paiement'); assert.equal(r.anterieures.total, p.montant);
});

test('eau de l\'année d\'avant : dette soldée au centime par le débit = 401 ; charge extournée dans les à-nouveaux : double possible dit', () => {
  const x = ligne(1, 'SG', LIB.eau, -3100, {}, '2031-01-05'), ouvertures = [{ compte: '408100', debit: 0, credit: 3100 }, { compte: '108000', debit: 3100, credit: 0 }];
  const y = jambe(J([x], { ouvertures }), x); assert.equal(y.statut, 'a-prouver'); assert.equal(y.compte, EAU); assert.match(y.raison, /dette ou créance des à-nouveaux pas encore soldée/);
  // dette de l'exercice précédent soldée exactement par ce débit (compta/preuves/dettes-reglees.js) : 401, jamais une seconde charge
  const j = J([x], { dettesAvant: { etat: 'lue', lignes: new Map([[x.u.id, { compte: '401000', raison: 'règle une dette', sort: 'reglee', cause: 'ouverture-non-soldee' }]]), attente: new Map(), doutes: new Map(), montants: [3100], dettes: [], jusquau: '2031-03-31' } });
  assert.equal(jambe(j, x).compte, '401000'); assert.equal(j.balance[EAU], undefined);
});

test('dépense privée ordinaire : inchangée, reliée, sans raison ; réserve illisible ou en double : à prouver, jamais une charge', () => {
  const perso = CFGC.regles.find((r) => r.categorie.type === 'perso' && !CFG.reserves_regles.some((y) => y.regle === r.id)), l = { compte: 'CA', releve: 'r1', rang: 1, date: '2031-03-10', montant: -900, libelle: 'X' };
  const p = { l, u: { id: 'CA|r1|1#0', compte: 'CA', date: l.date, date_achat: null, montant: -900, regle: perso.id, type: 'perso', pcg: null, bien: null, statut: 'classee', raison: null, journal_ok: true, pieces: [] } };
  const y = jambe(J([p]), p); assert.deepEqual([y.compte, y.statut, y.raison], [EXPLOITANT, 'reliee', null]);
  const bon = CFG.reserves_regles.find((r) => r.regle === 'copro-mtv');
  for (const reserves_regles of ['x', [bon, bon], [{ ...bon, reserve: ' ' }]]) { const x = ligne(1, 'LCL', LIB.syndic, -26000), j = J([x], { cfg: { reserves_regles } }), z = jambe(j, x); assert.deepEqual([z.compte, z.statut, z.raison], [EXPLOITANT, 'a-prouver', 'réserve de la règle illisible']); sansCharge(j); } // inventé
});

test('configuration : les trois règles ont leur catégorie, leur réserve et leur source', () => {
  assert.deepEqual(['assur-pret-caae', 'copro-mtv', 'eau-arles'].map((id) => [REGLE(id).categorie.type, REGLE(id).categorie.compte || null, CFG.reserves_regles.filter((r) => r.regle === id).length]), [['perso', null, 1], ['perso', null, 1], ['lmnp', EAU, 1]]);
  for (const id of ['assur-pret-caae', 'copro-mtv', 'eau-arles']) assert.match(REGLE(id).source, /lot regles-lues-1/, id);
});
