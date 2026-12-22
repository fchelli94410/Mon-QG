// Lot C2-3a1 : ligne « réduction mécénat » de la case 350 lue sur la balance du journal (plan refaire-zero/chelsy/plan-c2-3a1.md
// relu « pro »). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { donEtImpot } from '../compta/faits/corrections-fiscales.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';

const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, od: { don: { charge: '623800' } } };
const b = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit, statut: 'prouve' });
const J = (/** @type {any} */ balance) => ({ balance, statuts: [], ecritures: [] });
const red = (/** @type {any} */ journal) => donEtImpot(CFG, journal).filter((l) => l.motif === 'reduction-mecenat');
const COURTE = 'aucune réduction d\'impôt trouvée en 695 / 699 au journal de l\'appli (aucun mouvement créditeur) : rien à déduire en 350';
const RAISON = COURTE + ' ; l\'appli ne passe pas encore l\'écriture de réduction (lot C2-3b) ; imputation de la réduction sur l\'IS de l\'exercice ou report du solde (CGI art. 220 E ; BOI-BIC-RICI-20-30-30 § 10) : à déterminer quand le résultat fiscal sera prouvé';

test('C2-3a1-1 : journal sans 695 / 699 : ligne 350 à 0 lue, raison exacte (aucun report affirmé ; phrase sur l\'imputation seulement avec un don chiffré, C2-3a2)', () => {
  const r = red(J({ '623800': b(100, 0) })); // C2-3a2 : sans ligne don chiffrée, raison courte
  assert.deepEqual(r.map((l) => [l.case, l.centimes, l.raison]), [['350', 0, COURTE]]);
  const j = { ...J({ '623800': b(100, 0) }), statuts: [{ quoi: 'don', statut: 'a-prouver', raison: 'r' }], ecritures: [{ source: 'don-r1', lignes: [{ compte: '623800', debit: 100, credit: 0 }, { compte: '401000', debit: 0, credit: 100 }] }] };
  assert.deepEqual(red(j).map((l) => [l.case, l.centimes, l.raison]), [['350', 0, RAISON]]);
});

test('C2-3a1-2 : mouvement créditeur compensé (695 ou 699) : ligne null « nature non lue » ; balance absente : null', () => {
  for (const n of ['695000', '699000']) {
    for (const x of [b(100, 100), b(200, 100)]) {
      const r = red(J({ [n]: x }));
      assert.deepEqual(r.map((l) => [l.case, l.centimes]), [['350', null]]); assert.match(r[0].raison, new RegExp(`${n}, solde net non créditeur : nature non lue`));
    }
  }
  assert.deepEqual(red({ statuts: [], ecritures: [] }).map((l) => [l.centimes, l.raison]), [[null, 'balance du journal absente : réduction mécénat non lue']]);
});

test('C2-3a1-3 : un compte net créditeur (même avec un autre compensé) : aucune ligne réduction, ligne produit-impot null ; journal absent : aucune ligne réduction', () => {
  const ls = donEtImpot(CFG, J({ '699000': b(0, 50), '695000': b(100, 100) }));
  assert.equal(ls.filter((l) => l.motif === 'reduction-mecenat').length, 0);
  assert.deepEqual(ls.filter((l) => l.motif === 'produit-impot').map((l) => [l.case, l.centimes]), [['350', null]]);
  assert.equal(red(null).length, 0);
  assert.deepEqual(donEtImpot({ ...CFG, od: {} }, J({})), []);
});

test('C2-3a1-4 : case 350 = lignes chiffrées + réduction à 0 ; seule la ligne réduction : case à 0 (lue, a-prouver)', () => {
  const JOURNAL = { balance: { '101300': b(0, 100000), '512000': b(100000, 0) }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
  const c = (/** @type {any[]} */ lignes) => casesEntite({ an: AN, cfg: CFG, journal: JOURNAL, liasse: null, regles: LIASSE_IS, corrections: { lignes } }).cases['2033-B|350'];
  const r0 = { motif: 'reduction-mecenat', case: '350', centimes: 0, raison: RAISON };
  const x = c([{ motif: 'sci-n1', case: '350', centimes: 30000, raison: 'r' }, r0]);
  assert.equal(x.appli, 300); assert.equal(x.statut, 'a-prouver');
  const y = c([r0]);
  assert.equal(y.appli, 0); assert.equal(y.statut, 'a-prouver'); assert.match(y.raison, /reduction-mecenat : aucune réduction/);
});
