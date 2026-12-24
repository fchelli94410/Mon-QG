// Lot FCI-72c (fiche docs/lancements/LOT-FCI-72c.json, avis « pro ») : charges constatées d'avance (486) d'ouverture reprises au 1er janvier
// quand aucune ouverture n'est rangée : écriture d'origine lue au FEC de N-1 (journal + n° d'écriture). Comptes, pièces et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { RAISON_CCA, RAISON_CCA_FEC } from '../compta/faits/cca-ouverture.js';

const AN = 2030, N1 = `${AN - 1}-12-31`, J1 = `${AN}-01-01`, D1 = `${AN - 1}-01-01`;
const CFG = { attente: '471000', comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: {}, reprise: {}, ouverture: { code: 'AN', lib: 'A-nouveaux' }, od: { extourne: [], cca: ['486000'] } };
/** ligne du FEC de N-1 : m > 0 au débit */
const F = (compte, m, num = '7', plus = {}) => ({ compte_fec: compte, date: N1, journal_fec: 'DK', reference: 'REF-COMMUNE', libelle_imprime: 'x', champs: { debit: Math.max(m, 0), credit: Math.max(-m, 0), ecriture_num: num }, ...plus });
const BASE = [F('101300', -90000, '1', { date: D1, journal_fec: 'AN' }), F('512001', 90000, '1', { date: D1, journal_fec: 'AN' })];
const lancer = (fec, cfg = CFG) => journalEntite({ an: AN, cfg, classement: null, fec: [...BASE, ...fec], releves: null, suivants: [], fiches: [], dat: null, gl: null, fac: null });
const ext = (r) => r.journal.ecritures.filter((x) => String(x.source).startsWith('extourne-486-'));
const dits = (r) => r.statuts.filter((s) => s.quoi === '486 d\'ouverture');
const solde = (r, c) => (r.journal.balance[c] ? r.journal.balance[c].solde : 0);
// pièce du dernier jour : 486 au débit, deux charges au crédit (cotisation, assurance) ; le 486 est soldé par sa reprise
const DEUX = [F('486000', 700, '7'), F('646100', -700, '7'), F('486000', 30, '8'), F('616000', -30, '8')];

test('72c-1 : sans ouverture rangée, deux écritures du FEC de N-1 → deux reprises au 1er janvier, 486 soldé, raison du FEC puis raison d\'ouverture', () => {
  const r = lancer(DEUX), x = ext(r);
  assert.equal(x.length, 2); assert.equal(dits(r).length, 0);
  assert.deepEqual(x.map((e) => [e.date, e.journal, e.source]), [[J1, 'OD', 'extourne-486-DK-7'], [J1, 'OD', 'extourne-486-DK-8']]);
  assert.deepEqual(x[0].lignes.map((y) => [y.compte, y.debit, y.credit]), [['646100', 700, 0], ['486000', 0, 700]]);
  assert.deepEqual(x[1].lignes.map((y) => [y.compte, y.debit, y.credit]), [['616000', 30, 0], ['486000', 0, 30]]);
  assert.equal(solde(r, '486000'), 0);
  assert.ok(x.every((e) => e.lignes.every((y) => y.statut === 'a-prouver' && y.raison.includes(RAISON_CCA_FEC))));
  assert.match(RAISON_CCA_FEC, /FEC de l'exercice précédent/); assert.notEqual(RAISON_CCA_FEC, RAISON_CCA);
});

test('72c-2 : raison exacte quand l\'ouverture a une raison « à prouver » (marquage des sources « extourne- » gardé)', () => {
  const OUV = 'à-nouveau = solde de clôture du FEC (inventé)';
  const r = lancer(DEUX, { ...CFG, ouverture: { ...CFG.ouverture, a_prouver: OUV } });
  const raisons = [...new Set(ext(r).flatMap((e) => e.lignes.map((y) => y.raison)))];
  assert.equal(raisons.length, 1); assert.ok(raisons[0].includes(RAISON_CCA_FEC)); assert.ok(raisons[0].includes(`extourne : ${OUV}`));
});

test('72c-3 : deux écritures de même référence de pièce, n° différents : jamais mêlées (une est refusée seule)', () => {
  const r = lancer([F('486000', 700, '7'), F('646100', -700, '7'), F('486000', 30, '8'), F('512001', -30, '8')]);
  assert.equal(ext(r).length, 0, 'une écriture qui touche la banque refuse tout le compte (repris en entier ou pas du tout)');
  assert.match(dits(r)[0].raison, /autre chose que des charges/);
  const r2 = lancer([F('486000', 700, '7'), F('646100', -700, '7')]);
  assert.equal(ext(r2).length, 1);
});

test('72c-4 : somme différente du solde, 486 crédité le dernier jour, n° d\'écriture absent : rien, cause qui cite le FEC', () => {
  for (const [fec, re] of [
    [[F('486000', 700, '7'), F('646100', -700, '7'), F('486000', 50, '3', { date: `${AN - 1}-06-30` }), F('646100', -50, '3', { date: `${AN - 1}-06-30` })], /débits du dernier jour au FEC de l'exercice précédent différents du solde/],
    [[F('486000', 700, '7'), F('646100', -700, '7'), F('486000', -100, '9'), F('646100', 100, '9')], /486 crédité.*FEC de l'exercice précédent|débits du dernier jour/],
    [[F('486000', 700, ''), F('646100', -700, '')], /sans pièce ou sans journal au FEC de l'exercice précédent/]]) {
    const r = lancer(fec);
    assert.equal(ext(r).length, 0, String(re)); assert.equal(dits(r).length, 1); assert.match(dits(r)[0].raison, re);
  }
});

test('72c-5 : ligne du journal d\'ouverture datée du dernier jour : jamais prise comme écriture d\'origine', () => {
  const r = lancer([F('486000', 700, '7', { journal_fec: 'AN' }), F('646100', -700, '7', { journal_fec: 'AN' })]);
  assert.equal(ext(r).length, 0); assert.match(dits(r)[0].raison, /débits du dernier jour/);
});

test('72c-6 : entité sans réglage od.cca : rien de changé, aucun statut ; FEC absent : rien', () => {
  const sans = { ...CFG, od: { extourne: [] } };
  assert.equal(ext(lancer(DEUX, sans)).length, 0); assert.equal(dits(lancer(DEUX, sans)).length, 0);
  const r = journalEntite({ an: AN, cfg: CFG, classement: null, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, fac: null });
  assert.equal(ext(r).length, 0); assert.equal(dits(r).length, 0);
});

test('72c-7 : autre compte 486 non réglé : « compte sans réglage », rien d\'écrit pour lui ; le compte réglé est repris', () => {
  const r = lancer([...DEUX, F('486100', 40, '9'), F('616000', -40, '9')]);
  assert.deepEqual(ext(r).map((e) => e.source), ['extourne-486-DK-7', 'extourne-486-DK-8']);
  assert.equal(dits(r).length, 1); assert.match(dits(r)[0].raison, /486100.*compte sans réglage/);
});
