// Lot e48-calc (fiche docs/lancements/LOT-e48-calc.json) : comptes de chaque case (compta/faits/liasse-entite.js), preuve gardée
// sur chaque ligne du journal rangé, classement pièce + banque (compta/preuves/preuve-case.js). Données inventées : aucun montant,
// nom ni compte réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, comptesDesCases, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { centimesIS } from '../api/_liasse_is.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { classerEcriture, classerCases, docsDe } from '../compta/preuves/preuve-case.js';
import { readFileSync } from 'node:fs';

const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte, debit, credit, statut: 'prouve' });
function journal(/** @type {any[]} */ ecritures) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; }
  return { ecritures, balance, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
}
const OUV = { source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)] };
const OD = (/** @type {any[]} */ lignes) => ({ source: 'od-x', origine: 'od', lignes });
function plaquette() {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) cases[`${c.formulaire}|${c.case}`] = { etat: 'imprime', centimes: 0 };
  return { cases, a_prouver: [] };
}
const run = (/** @type {any} */ j) => casesEntite({ an: AN, cfg: CFG, journal: j, liasse: plaquette(), regles: LIASSE_IS }).cases;

test('E48C-1 : version de la liasse montée ; chaque case porte ses comptes, statuts et montants sans les comptes', () => {
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-17');
  const j = journal([OUV, OD([L('627000', 1240, 0), L('512000', 0, 1240)]), OD([L('401000', 5000, 0), L('512000', 0, 5000)]), OD([L('606000', 5000, 0), L('401000', 0, 5000)])]);
  const c = run(j);
  const avec = Object.entries(c).filter(([, x]) => Array.isArray(x.comptes));
  assert.ok(avec.length > 0);
  for (const [, x] of avec) assert.ok(x.comptes.every((n) => typeof n === 'string') && x.comptes.join() === [...x.comptes].sort().join());
  const charge = Object.entries(c).find(([, x]) => (x.comptes || []).includes('627000'));
  assert.ok(charge, 'le compte de frais bancaires est rattaché à une case');
  // fournisseur mouvementé puis soldé à 0 : rattaché aux cases où les règles peuvent le classer (jamais oublié)
  assert.ok(Object.values(c).some((x) => (x.comptes || []).includes('401000')), '401 soldé présent dans les comptes d\'une case');
  // un total porte l'union de ses composantes
  const tot = c['2033-B|264'];
  assert.ok(tot && tot.comptes.includes('627000') && tot.comptes.includes('606000'));
});

test('E48C-2 : les comptes rangés sont exactement ceux de comptesDesCases (statuts et montants : suite Chelsy C2 inchangée)', () => {
  const j = journal([OUV, OD([L('627000', 1240, 0), L('512000', 0, 1240)])]);
  const a = run(j);
  const m = comptesDesCases(j.balance, centimesIS(Object.fromEntries(Object.entries(j.balance).map(([n, x]) => [n, { lib: '', debit: x.debit, credit: x.credit }])), LIASSE_IS), LIASSE_IS);
  for (const [id, l] of m) if (a[id]) assert.deepEqual(a[id].comptes, l);
});

test('E48C-3 : le journal rangé garde la preuve de chaque ligne et le dit (preuves_lignes)', () => {
  const src = readFileSync(new URL('../api/_compta_journal_entite.js', import.meta.url), 'utf8');
  assert.match(src, /preuve: y\.preuve \|\| null/);
  assert.match(src, /preuves_lignes: true/);
});

const DOC = 'doc:' + 'a'.repeat(64) + ':releve-factures-ca-v2';
const DOC2 = 'doc:' + 'b'.repeat(64) + ':facture-emise-v2';
const B = (/** @type {any} */ contre) => ({ origine: 'banque', source: 'l1', piece: 'l1', date: `${AN}-03-14`, lib: 'FRAIS', lignes: [{ compte: '512000', debit: 0, credit: 1240, statut: 'prouve' }, { compte: '627000', debit: 1240, credit: 0, ...contre }] });
const O = { docs: new Set([DOC, DOC2]), virement: '580000' };

test('E48C-4 : écriture de banque : banque + pièce seulement si reliée et document présent en base', () => {
  assert.equal(classerEcriture(B({ statut: 'reliee', preuve: `fait:releve-factures:${'a'.repeat(64)}:o1:releve-factures-ca-v2 ${DOC}` }), O).etat, 'banque');
  assert.equal(classerEcriture(B({ statut: 'reliee', preuve: DOC2 }), O).etat, 'banque', 'vente encaissée : document de la facture émise');
  const absent = classerEcriture(B({ statut: 'reliee', preuve: 'doc:' + 'c'.repeat(64) + ':x-v1' }), O);
  assert.equal(absent.etat, 'a-prouver'); assert.match(absent.raison, /absent de la base/);
  assert.match(classerEcriture(B({ statut: 'a-prouver', raison: 'facture absente' }), O).raison, /sans pièce : facture absente/);
  assert.match(classerEcriture(B({ statut: 'reliee', preuve: null }), O).raison, /sans pièce/);
  assert.match(classerEcriture({ ...B({ statut: 'reliee' }), lignes: [B({}).lignes[0], { compte: '580000', statut: 'reliee' }] }, O).raison, /virement interne/);
  assert.match(classerEcriture(B({ statut: 'reliee', preuve: `total-annuel k ${DOC}` }), O).raison, /total annuel/);
  assert.match(classerEcriture(B({ statut: 'reliee', preuve: `fait:historique-titres:${'d'.repeat(64)}:o2:historique-titres-ca-v1 ${DOC}` }), O).raison, /titres/);
  assert.match(classerEcriture(B({ statut: 'reliee', preuve: 'F001 P12' }), O).raison, /forme de preuve pas encore lue/);
  assert.match(classerEcriture({ origine: 'banque', lignes: [] }, O).raison, /illisible/);
});

test('E48C-5 : écritures sans banque : calcul (liste fermée, lignes prouvées) ; à-nouveau, facture, autres : à prouver', () => {
  for (const source of ['courus-dat', 'courus-n1-x', 'extourne-168', `inv-OD-P1-${AN}-12-31`]) assert.equal(classerEcriture({ origine: 'od', source, lignes: [L('168', 0, 1), L('661', 1, 0)] }, O).etat, 'calcul', source);
  const ext = classerEcriture({ origine: 'od', source: 'extourne-168', lignes: [{ compte: '168', statut: 'a-prouver', raison: 'à-nouveau à prouver' }] }, O);
  assert.equal(ext.etat, 'a-prouver'); assert.match(ext.raison, /calcul non prouvée/);
  assert.match(classerEcriture({ origine: 'ouverture', source: 'ouverture', lignes: [L('101', 0, 1)] }, O).raison, /à-nouveau/);
  assert.match(classerEcriture({ origine: 'piece', source: 'fac-12', lignes: [L('606', 1, 0)] }, O).raison, /facture sans ligne de banque/);
  assert.match(classerEcriture({ origine: 'od', source: 'notaire-provision', lignes: [{ ...L('6', 1, 0), preuve: 'fait:x' }] }, O).raison, /fait:x/);
  assert.deepEqual(docsDe(`a ${DOC} ; b`), [DOC]);
  assert.deepEqual(docsDe(null), []);
});

test('E48C-6 : cases : juste, par calcul (même mêlée), à 0 sans écriture, à prouver ; compte partagé par deux cases', () => {
  const ok = B({ statut: 'reliee', preuve: DOC });
  const calc = { origine: 'od', source: 'courus-dat', lignes: [L('168800', 0, 5), L('661100', 5, 0)] };
  const non = { origine: 'ouverture', source: 'ouverture', lignes: [L('101300', 0, 9)] };
  const j = { ecritures: [ok, calc, non], preuves_lignes: true };
  const J = (/** @type {any} */ x) => ({ statut: 'juste', ...x });
  const cases = { A: J({ comptes: ['627000'] }), Bm: J({ comptes: ['627000', '661100'] }), C: J({}), D: J({ comptes: ['101300'] }), E: J({}), F: J({ comptes: ['627000'] }), G: { statut: 'ecart', comptes: ['627000'] } };
  const r = classerCases(j, cases, O, new Map([['C', 0], ['E', 12]]));
  assert.equal(r.cases.get('A').etat, 'juste');
  assert.equal(r.cases.get('F').etat, 'juste', 'même compte dans deux cases : les deux voient l\'écriture');
  assert.equal(r.cases.get('Bm').etat, 'calcul', 'banque + calcul mêlés = par calcul, jamais juste');
  assert.equal(r.cases.get('C').etat, 'zero');
  assert.equal(r.cases.get('E').etat, 'a-prouver', 'sans écriture et montant non nul : jamais juste');
  assert.equal(r.cases.get('D').etat, 'a-prouver');
  assert.match(r.cases.get('D').raison, /à-nouveau/);
  assert.deepEqual(r.cases.get('A').ecritures, [0]);
  assert.equal(r.classes.length, 3);
  assert.equal(r.cases.get('G').etat, 'a-prouver', 'case non juste au calcul : jamais classée juste');
  assert.match(r.cases.get('G').raison, /à prouver au calcul \(statut « ecart »\)/);
});

test('E48C-7 : ancien rangement : liasse sans comptes par case ou journal sans preuves = aucune case juste, ni à 0', () => {
  const ok = B({ statut: 'reliee', preuve: DOC });
  const sans = classerCases({ ecritures: [ok], preuves_lignes: true }, { A: { statut: 'juste' }, C: { statut: 'juste' } }, O, new Map([['C', 0]]));
  for (const id of ['A', 'C']) { assert.equal(sans.cases.get(id).etat, 'a-prouver'); assert.match(sans.cases.get(id).raison, /comptes par case non rangés/); }
  const vieux = classerCases({ ecritures: [ok] }, { A: { statut: 'juste', comptes: ['627000'] } }, O, new Map());
  assert.equal(vieux.cases.get('A').etat, 'a-prouver'); assert.match(vieux.cases.get('A').raison, /preuves non rangées/);
  assert.equal(classerCases(/** @type {any} */ ({}), { A: { statut: 'juste', comptes: ['627000'] } }, O, new Map()).cases.get('A').etat, 'a-prouver', 'journal illisible');
});
