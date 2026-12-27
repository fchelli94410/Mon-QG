// Lot A77ls (24/12/2026, étape 77) : virement d'une plateforme lettré avec son document = ligne de banque « reliée ».
// Un essai au moins par cas et par panne de docs/lancements/LOT-A77ls.json. Montants (centimes), dates, comptes et séjours inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VERSION_LETTRAGE_STATUT, virementsLettres } from '../compta/preuves/lettrage-statut.js';
import { APRES, CFG, CFGC, J, LCL, T, banque, pret } from './aide-journal-prets.js';

const K = '467050', A_LETTRER = 'relevé de l\'intermédiaire à lettrer', clone = (x) => JSON.parse(JSON.stringify(x));
/** écriture : [source, statut de la jambe 467, origine] */
const E = (source, statut, origine = 'od', compte = K) => ({ source, origine, lignes: [{ compte, debit: 1, credit: 0, statut }, { compte: '999000', debit: 0, credit: 1, statut: 'a-prouver' }] });
const JO = (...x) => ({ ecritures: x.map((e) => E(...e)) }), B = (n) => [`A|r1|${n}`, 'a-prouver', 'banque'];
const LE = (...groupes) => ({ comptes: [{ compte: K, groupes: groupes.map((sources) => ({ lettre: 'AA', sources })) }] }), V = (l, j) => virementsLettres(l, j);

test('un séjour ou plusieurs, tous reliés ou prouvés : la ligne de banque du groupe', () => {
  assert.deepEqual(V(LE(['s1', 'A|r1|1']), JO(['s1', 'reliee'], B(1))), ['A|r1|1']);
  assert.deepEqual(V(LE(['s1', 's2', 'A|r1|1']), JO(['s1', 'reliee'], ['s2', 'prouve'], B(1))), ['A|r1|1']);
  assert.match(VERSION_LETTRAGE_STATUT, /^lettrage-statut-\d+$/);
});

test('deux versements du même montant et deux virements, un seul groupe : les deux lignes de banque, qui ne se bloquent pas entre elles', () => {
  assert.deepEqual(V(LE(['s1', 's2', 'A|r1|2', 'A|r1|1']), JO(['s1', 'reliee'], ['s2', 'reliee'], B(1), B(2))), ['A|r1|1', 'A|r1|2']);
});

test('une ligne en face encore à prouver, absente ou en double : rien', () => {
  assert.deepEqual(V(LE(['s1', 's2', 'A|r1|1']), JO(['s1', 'reliee'], ['s2', 'a-prouver'], B(1))), []);
  assert.deepEqual(V(LE(['s1', 's2', 'A|r1|1']), JO(['s1', 'reliee'], B(1))), []);
  assert.deepEqual(V(LE(['s1', 'A|r1|1']), JO(['s1', 'reliee'], ['s1', 'reliee'], B(1))), []);
  assert.deepEqual(V(LE(['s1', 'A|r1|1']), JO(['s1', 'reliee', 'od', '467060'], B(1))), [], 'même source, autre compte');
  assert.deepEqual(V(LE(['A|r1|1', 'A|r1|2']), JO(B(1), B(2))), [], 'groupe sans document');
});

test('groupe payé sur PayPal : aucune ligne de banque, rien à dire ; groupe à prouver à côté d\'un bon : seul le bon', () => {
  assert.deepEqual(V(LE(['s1', 'plateforme-paypal|2031|r1']), JO(['s1', 'reliee'], ['plateforme-paypal|2031|r1', 'a-prouver'])), []);
  assert.deepEqual(V(LE(['s1', 'A|r1|1'], ['s2', 'A|r1|2']), JO(['s1', 'a-prouver'], ['s2', 'reliee'], B(1), B(2))), ['A|r1|2']);
});

test('pannes : lettrage ou journal en erreur, absent, illisible : aucune ligne, jamais une exception ; entrées non modifiées', () => {
  const l = LE(['s1', 'A|r1|1']), j = JO(['s1', 'reliee'], B(1)), avant = clone([l, j]);
  for (const [a, b] of [[null, j], [undefined, j], [{ erreur: 'calcul impossible', comptes: l.comptes }, j], [{}, j], [{ comptes: [{ compte: K }] }, j], [l, null], [l, { erreur: 'x', ecritures: j.ecritures }], [l, {}]]) assert.deepEqual(V(a, b), []);
  assert.deepEqual(V(l, j), ['A|r1|1']); assert.deepEqual(clone([l, j]), avant);
});

// journal entier
const REGLES = { regles: [...CFGC.regles, { id: 'airbnb', sens: 'credit', categorie: { type: 'intermediaire', source: 'airbnb' } }, { id: 'perso', sens: 'credit', categorie: { type: 'perso' } }] };
const cfg = { ...CFG, intermediaires: { airbnb: K } };
/** lignes = [[règle, date, montant]] */
const journal = (lignes, lettres, o = {}) => J(lignes.map((x) => ['charge', ...x.slice(1)]), o.tableaux || [], o.textes || {}, { cfg, cfgClassement: { ...CFGC, ...REGLES }, classe: (i) => { const r = REGLES.regles.find((x) => x.id === lignes[i][0]); return { regle: r.id, type: r.categorie.type, pcg: r.categorie.compte ?? null, bien: null, ...(o.unite ? o.unite(i) : {}) }; }, ...(lettres === undefined ? {} : { lettres }), ...(o.x || {}) });
const sansStatuts = (j) => ({ e: j.ecritures.map((e) => ({ ...e, lignes: e.lignes.map(({ statut, raison, causes, ...y }) => y), statut: null })), soldes: Object.fromEntries(Object.entries(j.balance).map(([c, b]) => [c, [b.debit, b.credit, b.solde]])) });
const DEUX = [['airbnb', '2031-05-18', 8500], ['airbnb', '2031-06-18', 700]]; // inventé

test('journal : seule la ligne lettrée devient reliée, sans raison ; montants, comptes et soldes identiques', () => {
  const a = journal(DEUX), b = journal(DEUX, ['A|r1|1']); assert.equal(a.erreur, undefined);
  assert.deepEqual([banque(a, 1).statut, banque(a, 1).raison], ['a-prouver', A_LETTRER]);
  assert.deepEqual([banque(b, 1).compte, banque(b, 1).statut, banque(b, 1).raison], [K, 'reliee', null]);
  assert.deepEqual([banque(b, 2).statut, banque(b, 2).raison], ['a-prouver', A_LETTRER]);
  assert.deepEqual(clone(sansStatuts(b)), clone(sansStatuts(a))); assert.equal(b.compteurs.a_prouver, a.compteurs.a_prouver - 1); assert.notEqual(b.empreinte, a.empreinte);
});

test('journal : liste absente, vide, illisible ou source inconnue : exactement comme avant', () => {
  const a = clone(journal(DEUX)); for (const l of [[], null, 'A|r1|1', ['A|r1|9'], ['A|r1|1#0']]) assert.deepEqual(clone(journal(DEUX, l)), a);
});

test('journal : ligne privée, à prouver au classement, ou découpée en parts, citée par erreur : inchangée', () => {
  for (const [l, o] of [[[['perso', '2031-05-18', 8500]], {}], [DEUX, { unite: () => ({ statut: 'a-prouver', raison: 'zorglub' }) }], [DEUX, { unite: () => ({ id: 'A|r1|1#1' }) }]]) assert.deepEqual(clone(journal(l, ['A|r1|1'], o)), clone(journal(l, [], o))); // inventé
});

test('prêt : un crédit lettré du même montant qu\'une échéance débitée garde le doute « échéance peut-être rendue »', () => {
  const l = [['p1', '2031-01-05', -1100], ['airbnb', '2031-01-08', 1100]], o = { tableaux: [T('p1')], textes: { p1: LCL(100000, [['2031-01-05', 1000, 100], APRES]) } }; // inventé
  const a = journal(l, [], o), b = journal(l, ['A|r1|2'], o); assert.equal(banque(b, 2).statut, 'reliee');
  assert.equal(pret(a).echeances_peut_etre_rendues, 1); assert.deepEqual(clone(pret(b)), clone(pret(a)));
});
