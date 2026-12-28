// Lot A77b (action 77, 23/12/2026) : partage des échéances de prêt (compta/preuves/journal-prets.js) et corrections du lot A77a.
// Un test au moins par cas de docs/lancements/LOT-A77b.json. Tableaux, chiffres, prêts et libellés inventés, lus par les vrais lecteurs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { interetsTableau } from '../compta/preuves/prets-interets.js';
import { partCentimes } from '../compta/preuves/quote-part.js';

const m2 = (n) => String(n).padStart(2, '0'), eu = (c) => `${String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${m2(c % 100)}`;
const jma = (d) => d.split('-').reverse().join('/');
/** tableau « lcl » : [date, capital, intérêts, assurance, frais, différés] ; prêt débloqué en décembre 2030 */
const LCL = (pret, ech) => { let r = pret; return [`DBL 01/12/2030   0,00   0,00   0,00   0,00   0,00   ${eu(r)}   0,00   ${eu(r)}`, ...ech.map(([d, k, i, a = 0, f = 0, x = 0]) => { r -= k; return `ECH ${jma(d)}   ${[k, i, a, f, k + i + a + f, r, x, r + x].map(eu).join('   ')}`; })].join('\n'); };
/** tableau « ca » : [date, capital, intérêts] ou [date, différé] ; remb = différés remboursés dans les intérêts */
const CA = (pret, ech) => { let r = pret; return [`REALISATION 01/12/2030   ${eu(r)}   ${eu(r)}`, ...ech.map(([d, k, i, remb = 0]) => { if (i === undefined) { r += k; return `ECHEANCE DIFFEREE ${jma(d)}   ${eu(k)}   ${eu(r)}`; } r -= k + remb; return `ECHEANCE DE ${jma(d)}   ${eu(k + i)}   ${eu(k)}   ${eu(i)}   ${eu(r)}`; })].join('\n'); };
const APRES = ['2032-01-05', 100, 1];

const CFGC = {
  prets: [{ id: 'p1', bien: 'b1', comptes: ['164900'] }, { id: 'p2', bien: 'b2', comptes: ['164910'] }, { id: 'p-prive', bien: 'b3', comptes: [] }, { id: 'p-double', bien: 'b1', comptes: ['164920', '164930'] }],
  quotesParts: { tiers: { num: 1, den: 3 }, vieux: { taux: 0.33 }, vide: { taux: null }, mixte: { num: 1, den: 4 } },
  regles: [...['p1', 'p2', 'p-prive', 'p-double'].map((p) => ({ id: p, categorie: { type: 'pret', pret: p } })), { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000' } }, { id: 'charge-mixte', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'mixte' } }]
};
const CFG = { comptes: { A: '512010' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, contreparties: {}, attente: '471000', virement_interne: '580000', ouverture: { code: 'AN', lib: 'AN' }, exploitant: '108000', carte: '467900',
  comptes_pieces: JSON.parse(readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8')).lmnp.comptes_pieces, passage: { code: 'PS', lib: 'Passage' }, journal_carte: { code: 'CB', lib: 'Carte' }, journal_prets: { code: 'EP', lib: 'Prêts' }, interets: '661900', assurance_pret: '616900', intermediaires: {}, delai_virement_jours: 5 };
const L = (rang, date, montant) => ({ compte: 'A', releve: 'r1', rang, date, montant, libelle: `ECHEANCE ${rang}` });
const C = (l, regle, o = {}) => { const k = CFGC.regles.find((r) => r.id === regle).categorie; return { id: `A|r1|${l.rang}#0`, compte: 'A', date: l.date, date_achat: null, montant: l.montant, regle, type: k.type, pcg: k.compte ?? null, bien: k.bien ?? null, statut: 'classee', raison: null, journal_ok: true, ...o }; };
const T = (pret, lecteur = 'lcl', o = {}) => ({ pret, lecteur, fichier: `${pret}.pdf`, ...o });
const AN = [{ compte: '213000', debit: 100000, credit: 0 }, { compte: '164900', debit: 0, credit: 100000 }];
/** lignes = [[prêt, date, montant]], textes = { tableau: texte } */
const J = (lignes, tableaux, textes, o = {}) => {
  const ls = lignes.map(([, d, m], i) => L(i + 1, d, m));
  return journalLmnp({ an: 2031, banque: ls, classement: ls.map((l, i) => C(l, lignes[i][0])), cfgClassement: { ...CFGC, ...(o.cfgc || {}) }, cfg: CFG, ouvertures: AN, biensQuotePart: [], tableaux, lus: textes && Object.fromEntries(Object.entries(textes).map(([k, texte]) => [k, { texte, fichier: `${k}.pdf` }])), ...o });
};
const ep = (j) => j.ecritures.filter((e) => e.journal === 'EP'), jambes = (e) => e.lignes.map((x) => [x.compte, x.debit, x.credit]);
const banque = (j, n) => j.ecritures.find((e) => e.source === `A|r1|${n}`).lignes[1], pret = (j, id = 'p1') => j.prets.find((p) => p.pret === id), codes = (j) => j.raisons.map((r) => r.code);
const solde = (j, c) => (j.balance[c] ? j.balance[c].solde : 0);
/** rien de partagé : ligne laissée où elle était, raison dite */
const refuse = (j, re, id = 'p1') => { assert.equal(j.erreur, undefined); assert.equal(ep(j).length, 0); assert.equal(pret(j, id).complet, false); assert.match(pret(j, id).raison, re); for (const e of j.ecritures.filter((x) => x.origine === 'banque')) assert.equal(e.lignes[1].statut, 'a-prouver'); assert.ok(codes(j).includes('echeances-de-pret-incompletes')); };

const UNE = [['2031-01-05', 85000, 12000, 3000], ['2032-01-05', 1000, 10, 10]];
test('échéance normale : intérêts et assurance sortis du 164, qui ne garde que le capital', () => {
  const j = J([['p1', '2031-01-05', -100000]], [T('p1')], { p1: LCL(100000, UNE) }), e = ep(j);
  assert.equal(e.length, 1); assert.equal(e[0].date, '2031-01-05'); assert.equal(e[0].source, 'echeance|A|r1|1');
  assert.deepEqual(jambes(e[0]), [['661900', 12000, 0], ['616900', 3000, 0], ['164900', 0, 15000]]);
  assert.equal(solde(j, '164900'), -100000 + 85000); assert.deepEqual([banque(j, 1).compte, banque(j, 1).statut, banque(j, 1).raison], ['164900', 'reliee', null]);
  assert.deepEqual(e[0].lignes.map((x) => x.statut), ['a-prouver', 'a-prouver', 'reliee']); assert.match(e[0].lignes[0].raison, /^première échéance de l'exercice/); assert.match(e[0].lignes[1].raison, /imposée par le prêteur/);
  const p = pret(j); assert.deepEqual([p.interets, p.assurance, p.capital, p.part_privee, p.complet, p.restant_du, p.ecart_restant_du], [12000, 3000, 85000, 0, true, 15000, 0]); assert.equal(codes(j).includes('echeances-de-pret-incompletes'), false);
});

test('quote-part : arrondi sur le cumul, reste au 108 par différence, total de l\'année au centime', () => {
  const mois = Array.from({ length: 12 }, (_, i) => [`2031-${m2(i + 1)}-05`, 1000 + i, 500 - 7 * i, 101]), texte = LCL(100000, [...mois, APRES]);
  const j = J(mois.map(([d, k, i, a]) => ['p1', d, -(k + i + a)]), [T('p1', 'lcl', { quotePart: 'tiers' })], { p1: texte }), q = CFGC.quotesParts.tiers;
  const somme = (n) => mois.reduce((t, x) => t + x[n], 0), p = pret(j);
  assert.equal(p.interets, partCentimes(interetsTableau(texte, 'lcl', 2031).interets, q)); assert.equal(solde(j, '661900'), p.interets);
  assert.equal(solde(j, '616900'), partCentimes(somme(3), q)); assert.equal(solde(j, '164900'), -100000 + partCentimes(somme(1), q)); assert.equal(ep(j).length, 12);
  assert.equal(solde(j, '108000'), somme(1) + somme(2) + somme(3) - partCentimes(somme(1), q) - p.interets - p.assurance); assert.equal(p.part_privee, solde(j, '108000')); assert.equal(p.complet, true);
  const une = J([['p1', '2031-01-05', -100000]], [T('p1', 'lcl', { quotePart: 'tiers' })], { p1: LCL(100000, UNE) });
  assert.deepEqual(jambes(ep(une)[0]), [['661900', 4000, 0], ['616900', 1000, 0], ['108000', 66667, 0], ['164900', 0, 71667]]);
});

test('quote-part absente, refusée, en taux, ou bien à usage mixte sans clé : rien de partagé', () => {
  const l = [['p1', '2031-01-05', -100000]], x = { p1: LCL(100000, UNE) };
  refuse(J(l, [T('p1', 'lcl', { quotePart: 'inconnue' })], x), /quote-part/); refuse(J(l, [T('p1', 'lcl', { quotePart: 'vide' })], x), /quote-part/); refuse(J(l, [T('p1', 'lcl', { quotePart: 'vieux' })], x), /taux/);
  refuse(J(l, [T('p1')], x, { cfgc: { quotesParts: { B1: { num: 1, den: 2 } } } }), /usage mixte/);
});

test('débit différent, autre jour, deux débits le même jour, crédit : jamais un montant ajusté', () => {
  const t = [T('p1')], x = { p1: LCL(100000, UNE) };
  for (const [l, re] of [[[['p1', '2031-01-05', -100001]], /différent de l'échéance/], [[['p1', '2031-01-06', -100000]], /aucune échéance/], [[['p1', '2031-01-05', -100000], ['p1', '2031-01-05', -100000]], /deux débits/]]) {
    const j = J(l, t, x); assert.equal(ep(j).length, 0); assert.equal(pret(j).echeances_non_debitees, 1); assert.equal(pret(j).complet, false); assert.equal(pret(j).interets, 0);
    for (let i = 1; i <= l.length; i++) { assert.equal(banque(j, i).statut, 'a-prouver'); assert.match(banque(j, i).raison, re); assert.equal(banque(j, i).compte, '164900'); }
  }
  assert.equal(pret(J([['p1', '2031-01-06', -100000]], t, x)).debits_autre_jour, 1);
  refuse(J([['p1', '2031-01-05', -100000], ['p1', '2031-01-08', 100000], ['p1', '2031-01-12', -100000]], t, x), /crédit/);
});

test('échéance due sans débit, même en capital ou assurance seuls : incomplet, dit', () => {
  for (const e of [['2031-02-05', 100, 50], ['2031-02-05', 100, 0], ['2031-02-05', 0, 0, 30]]) {
    const j = J([['p1', '2031-01-05', -1100]], [T('p1')], { p1: LCL(100000, [['2031-01-05', 1000, 100], e, APRES]) });
    assert.equal(ep(j).length, 1); assert.deepEqual([pret(j).echeances_non_debitees, pret(j).complet, pret(j).etat], [1, false, 'incomplet']); assert.ok(codes(j).includes('echeances-de-pret-incompletes'));
  }
  const sans = J([], [T('p1')], { p1: LCL(100000, UNE) }); assert.equal(pret(sans).echeances_non_debitees, 1);
});

const PAUSE = [['2031-01-05', 10000, 100], ['2031-02-05', 90], ['2031-03-05', 90], ['2031-04-05', 10000, 180, 0], ['2032-01-05', 10000, 80]];
const pause = () => { const t = PAUSE.map((x) => [...x]); t[3] = ['2031-04-05', 10000, 180, 180]; return CA(100000, t); };
test('pause : charge à la date reportée, 164 augmenté, jamais comptée deux fois au remboursement', () => {
  const l = [['p1', '2031-01-05', -10100], ['p1', '2031-04-05', -10180]], texte = pause(), i = interetsTableau(texte, 'ca', 2031);
  let j = J(l, [T('p1', 'ca')], { p1: texte });
  assert.equal(i.interets, 280); assert.equal(solde(j, '661900'), 280); assert.equal(solde(j, '164900'), -80000); assert.equal(pret(j).ecart_restant_du, 0); assert.equal(pret(j).complet, true);
  const d = ep(j).filter((e) => e.source.startsWith('echeance-differee|')); assert.deepEqual(d.map((e) => [e.source, jambes(e)]), ['02', '03'].map((m) => [`echeance-differee|p1|2031-${m}-05`, [['661900', 90, 0], ['164900', 0, 90]]]));
  for (const e of d) assert.match(e.lignes[0].raison, /frais/);
  assert.equal(ep(j).some((e) => e.date === '2031-04-05'), false); assert.equal(banque(j, 2).statut, 'reliee');
  j = J(l, [T('p1', 'ca', { quotePart: 'tiers' })], { p1: texte });
  assert.equal(solde(j, '661900'), partCentimes(280, CFGC.quotesParts.tiers)); assert.equal(solde(j, '164900'), -100000 + partCentimes(20000, CFGC.quotesParts.tiers));
  for (const e of ep(j).filter((x) => x.source.startsWith('echeance-differee|'))) assert.equal(e.lignes.some((x) => x.compte === '108000'), false);
  const jour = J([...l, ['p1', '2031-02-05', -90]], [T('p1', 'ca')], { p1: texte }); assert.match(banque(jour, 3).raison, /nulle/); assert.equal(banque(jour, 3).statut, 'a-prouver'); assert.equal(pret(jour).complet, false);
});

test('mis de côté : différés hors du restant dû, frais ; assurance non imprimée jamais déduite par différence', () => {
  refuse(J([['p1', '2031-01-05', -100]], [T('p1')], { p1: LCL(100000, [['2031-01-05', 0, 100], ['2031-02-05', 0, 0, 0, 0, 50], ['2032-01-05', 10, 10, 0, 0, 50]]) }), /différés hors/);
  refuse(J([['p1', '2031-01-05', -1115]], [T('p1')], { p1: LCL(100000, [['2031-01-05', 1000, 100, 0, 15], APRES]) }), /frais/);
  const x = { p1: CA(100000, [['2031-01-05', 10000, 100], ['2032-01-05', 10000, 90]]) };
  assert.equal(pret(J([['p1', '2031-01-05', -10100]], [T('p1', 'ca')], x)).complet, true);
  const j = J([['p1', '2031-01-05', -10130]], [T('p1', 'ca')], x); assert.equal(ep(j).length, 0); assert.equal(solde(j, '616900'), 0); assert.match(banque(j, 1).raison, /différent/);
});

test('ligne qui n\'est pas au 164 : prêt privé, à plusieurs comptes, classement à prouver, double : aucun partage', () => {
  const t = [T('p1'), T('p-prive'), T('p-double')], tx = LCL(100000, UNE), x = { p1: tx, 'p-prive': tx, 'p-double': tx };
  for (const [p, c] of [['p-prive', '108000'], ['p-double', '471000']]) { const j = J([[p, '2031-01-05', -100000]], t, x); assert.equal(ep(j).length, 0); assert.equal(banque(j, 1).compte, c); if (p === 'p-prive') assert.equal(pret(j, p), undefined); else assert.match(pret(j, p).raison, /plusieurs comptes/); }
  const l = L(1, '2031-01-05', -100000), o = { an: 2031, banque: [l], cfgClassement: CFGC, cfg: CFG, ouvertures: AN, biensQuotePart: [], tableaux: [T('p1')], lus: { p1: { texte: tx, fichier: 'p1.pdf' } } };
  for (const cl of [[C(l, 'p1', { statut: 'a-prouver', raison: 'x' })], [C(l, 'p1'), C(l, 'p1')], [C(l, 'p1', { pcg: '614000' })]]) { const j = journalLmnp({ ...o, classement: cl }); assert.equal(ep(j).length, 0); assert.equal(j.ecritures.find((e) => e.origine === 'banque').lignes[1].compte, '471000'); }
});

test('tableaux non fournis, illisibles, doublés, refusés par interetsTableau : lignes laissées, jamais une exception', () => {
  const l = [['p1', '2031-01-05', -100000]];
  refuse(J(l, undefined, undefined), /non fournis/); refuse(J(l, [], {}), /non déclaré/); refuse(J(l, [T('p1')], {}), /pas encore lu/); refuse(J(l, [T('p1')], { p1: 'rien' }), /aucune échéance/);
  refuse(J(l, [T('p1')], { p1: LCL(100000, [UNE[0], UNE[0], APRES].map((e, i) => (i === 1 ? ['2031-01-05', 100, 1] : e))) }), /même date/);
  refuse(J(l, [T('p1')], { p1: LCL(100000, [UNE[0]]) }), /arrêté avant la fin/); refuse(J(l, [T('p1', 'autre')], { p1: 'x' }), /mise en page/);
});

test('tableaux successifs : chaque échéance une fois, dans la période de son tableau ; trou ou clés différentes : refus', () => {
  const a = [['2031-01-05', 1000, 100], ['2031-02-05', 1000, 99]], b = [['2031-02-05', 1000, 80], ['2031-03-05', 1000, 79], ['2032-01-05', 1000, 78]];
  const x = { t1: LCL(100000, [...a, ['2031-03-05', 1000, 98]]), t2: LCL(100000, [['2031-01-05', 1000, 100], ...b]) };
  const t = (p1, p2, q = {}) => [T('t1', 'lcl', { pretDe: 'p1', periode: { au: p1 }, quotePart: 'tiers' }), T('t2', 'lcl', { pretDe: 'p1', periode: { du: p2 }, quotePart: 'tiers', ...q })], l = [['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -1080], ['p1', '2031-03-05', -1079]];
  const j = J(l, t('2031-01-31', '2031-02-01'), x); assert.equal(pret(j).complet, true); assert.equal(ep(j).length, 3); assert.equal(solde(j, '661900'), partCentimes(100 + 80 + 79, CFGC.quotesParts.tiers));
  refuse(J(l, t('2031-01-31', '2031-02-03'), x), /non contiguës/); refuse(J(l, t('2031-02-10', '2031-02-01'), x), /non contiguës/); refuse(J(l, t('2031-01-31', '2031-02-01', { quotePart: undefined }), x), /clés de quote-part/);
  const tard = J([['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -1080]], [T('t2', 'lcl', { pretDe: 'p1', periode: { du: '2031-02-01' } })], { t2: LCL(100000, [['2031-01-05', 1000, 100], ['2031-02-05', 1000, 80], APRES]) });
  assert.equal(pret(tard).complet, false); assert.match(banque(tard, 1).raison, /aucune échéance/);
});

test('attestation de la banque contraire ou non lue, à-nouveaux absents, dette ouverte : 661 à prouver', () => {
  const l = [['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -98900]], tx = LCL(100000, [['2031-01-05', 1000, 100], ['2031-02-05', 85000, 11900, 2000], ['2032-01-05', 1000, 10, 10]]), att = (m) => `Année 2031\nIntérêts payés ${m}`, t = [T('p1'), T('p1-att', 'attestation-interets', { pretDe: 'p1', role: 'controle', libelle_interets: 'int[ée]r[êe]ts pay[ée]s' })];
  const s = (j) => { const x = ep(j)[1].lignes[0]; return [x.compte, x.debit, x.statut]; };
  assert.deepEqual(s(J(l, t, { p1: tx, 'p1-att': att('120,00') })), ['661900', 11900, 'reliee']);
  let j = J(l, t, { p1: tx, 'p1-att': att('121,00') }); assert.deepEqual(s(j), ['661900', 11900, 'a-prouver']); assert.match(ep(j)[1].lignes[0].raison, /attestation/);
  assert.deepEqual(s(J(l, t, { p1: tx })), ['661900', 11900, 'a-prouver']);
  assert.deepEqual(s(J(l, [T('p1')], { p1: tx }, { ouvertures: null })), ['661900', 11900, 'a-prouver']);
  assert.deepEqual(s(J(l, [T('p1')], { p1: tx }, { ouvertures: [...AN, { compte: '168800', debit: 0, credit: 5 }] })), ['661900', 11900, 'a-prouver']);
});

test('deux prêts débités le même jour du même montant : chacun son échéancier', () => {
  const j = J([['p2', '2031-01-05', -1000], ['p1', '2031-01-05', -1000]], [T('p1'), T('p2')], { p1: LCL(100000, [['2031-01-05', 900, 100], APRES]), p2: LCL(50000, [['2031-01-05', 700, 300], APRES]) });
  assert.deepEqual(ep(j).map((e) => [e.source, e.lignes[0].debit, e.lignes[1].compte]).sort(), [['echeance|A|r1|1', 300, '164910'], ['echeance|A|r1|2', 100, '164900']]);
});

test('capital restant dû différent du journal : dit, jamais corrigé', () => {
  const j = J([['p1', '2031-01-05', -100000]], [T('p1')], { p1: LCL(100000, UNE) }, { ouvertures: [{ compte: '213000', debit: 100001, credit: 0 }, { compte: '164900', debit: 0, credit: 100001 }] });
  assert.equal(pret(j).ecart_restant_du, 1); assert.ok(codes(j).includes('capital-restant-du-different'));
});

test('ordre des entrées sans effet ; autre exercice', () => {
  const l = [['p1', '2031-01-05', -10100], ['p1', '2031-04-05', -10180], ['p2', '2031-01-05', -1000]], t = [T('p1', 'ca'), T('p2')], x = { p1: pause(), p2: LCL(50000, [['2031-01-05', 700, 300], APRES]) };
  const ls = l.map(([, d, m], i) => L(i + 1, d, m)), cl = ls.map((y, i) => C(y, l[i][0])), o = { an: 2031, cfgClassement: CFGC, cfg: CFG, ouvertures: AN, biensQuotePart: [], lus: Object.fromEntries(Object.entries(x).map(([k, texte]) => [k, { texte, fichier: `${k}.pdf` }])) };
  const j = journalLmnp({ ...o, banque: ls, classement: cl, tableaux: t }); assert.deepEqual(journalLmnp({ ...o, banque: [...ls].reverse(), classement: [...cl].reverse(), tableaux: [...t].reverse(), cfgClassement: { ...CFGC, prets: [...CFGC.prets].reverse() } }), j);
  assert.equal(pret(J([], [T('p1')], { p1: LCL(100000, [...UNE, ['2033-01-05', 100, 1]]) }, { an: 2032 })).echeances_non_debitees, 1);
});

// Essais de la relecture indépendante du lot
/** comme J, mais o.classe(ligne, i) remplace le classement d'une ligne ([] = absente) */
const J2 = (lignes, classe, o = {}) => {
  const ls = lignes.map(([, d, m], i) => L(i + 1, d, m));
  return journalLmnp({ an: 2031, banque: ls, classement: ls.flatMap((l, i) => classe(l, i) || [C(l, lignes[i][0])]), cfgClassement: CFGC, cfg: CFG, ouvertures: AN, biensQuotePart: [], tableaux: [T('p1')], lus: { p1: { texte: LCL(100000, UNE), fichier: 'p1.pdf' } }, ...o });
};
test('crédit ou deuxième débit du prêt pas écrit à son compte : jamais ignoré', () => {
  const rendu = [['p1', '2031-01-05', -100000], ['p1', '2031-01-08', 100000]];
  for (const o of [{ statut: 'a-prouver', raison: 'x' }, { pcg: '614000' }, { journal_ok: false }]) refuse(J2(rendu, (l, i) => (i ? [C(l, 'p1', o)] : null)), /crédit/);
  const j = J2(rendu, (l, i) => (i ? [] : null)), p = pret(j); assert.equal(p.complet, false); assert.equal(p.echeances_peut_etre_rendues, 1);
  assert.equal(banque(j, 1).statut, 'a-prouver'); assert.match(ep(j)[0].lignes[0].raison, /rendue/); assert.equal(ep(j)[0].lignes[0].statut, 'a-prouver');
  assert.equal(pret(J2([rendu[0], ['p1', '2031-01-08', 99999]], (l, i) => (i ? [] : null))).complet, true);
  const deux = J2([rendu[0], ['p1', '2031-01-05', -5]], (l, i) => (i ? [C(l, 'p1', { statut: 'a-prouver', raison: 'x' })] : null)); assert.equal(ep(deux).length, 0); assert.match(banque(deux, 1).raison, /deux débits/);
  const seul = J2([rendu[0]], (l) => [C(l, 'p1', { statut: 'a-prouver', raison: 'x' })]); assert.equal(ep(seul).length, 0); assert.match(banque(seul, 1).raison, /pas écrit/); assert.equal(pret(seul).echeances_non_debitees, 1);
});

test('tableaux « ca » successifs : différés non raccordés = rien de partagé ; raccordés = une seule fois', () => {
  const per = [T('t1', 'ca', { pretDe: 'p1', periode: { au: '2031-02-28' } }), T('t2', 'ca', { pretDe: 'p1', periode: { du: '2031-03-01' } })];
  const t1 = CA(100000, [['2031-01-05', 10000, 100], ['2031-02-05', 90], ['2031-03-05', 10000, 180]]), sans = CA(100000, [['2031-01-05', 10000, 100], ['2031-02-05', 0, 90], ['2031-03-05', 10000, 90], ['2032-01-05', 10000, 80]]);
  const avec = CA(100000, [['2031-01-05', 10000, 100], ['2031-02-05', 90], ['2031-03-05', 10000, 180, 90], ['2032-01-05', 10000, 80]]), l = [['p1', '2031-01-05', -10100], ['p1', '2031-03-05', -10180]];
  refuse(J(l, per, { t1, t2: sans }), /non raccordés/); refuse(J(l, per, { t1: sans, t2: avec }), /non raccordés/);
  refuse(J(l, per, { t1, t2: ['ECHEANCE DE 05/03/2031   101,80   100,00   1,80   800,90', 'ECHEANCE DE 05/01/2032   100,80   100,00   0,80   700,90'].join('\n') }), /./); // inventé
  const j = J(l, per, { t1, t2: avec }); assert.equal(pret(j).complet, true); assert.equal(solde(j, '661900'), 100 + 90 + 90); assert.equal(pret(j).ecart_restant_du, 0);
});

test('année non couverte par les tableaux : jamais complète', () => {
  const x = { t: LCL(100000, [['2031-01-05', 1000, 100], ['2031-02-05', 1000, 99], APRES]) }, t = (periode) => [T('t', 'lcl', { pretDe: 'p1', periode })];
  for (const [l, p] of [[['p1', '2031-02-05', -1099], { du: '2031-02-01' }], [['p1', '2031-01-05', -1100], { au: '2031-01-31' }]]) { const j = J([l], t(p), x); assert.equal(ep(j).length, 1); assert.deepEqual([pret(j).complet, pret(j).echeances_non_debitees, pret(j).debits_autre_jour], [false, 0, 0]); }
});

test('restant dû × part du bien ; deux prêts sur un compte comparés ensemble', () => {
  const an = (c) => [{ compte: '213000', debit: c, credit: 0 }, { compte: '164900', debit: 0, credit: c }], l = [['p1', '2031-01-05', -100000]];
  const j = J(l, [T('p1', 'lcl', { quotePart: 'tiers' })], { p1: LCL(100000, UNE) }, { ouvertures: an(33333) }); assert.equal(pret(j).restant_du, 5000); assert.equal(pret(j).ecart_restant_du, 0);
  const prets = [CFGC.prets[0], { ...CFGC.prets[1], comptes: ['164900'] }], t = [T('p1'), T('p2')], x = { p1: LCL(100000, UNE), p2: LCL(50000, [['2031-01-05', 700, 300], APRES]) };
  let d = J([...l, ['p2', '2031-01-05', -1000]], t, x, { cfgc: { prets }, ouvertures: an(150000) }); assert.deepEqual([pret(d).ecart_restant_du, pret(d, 'p2').ecart_restant_du], [0, 0]);
  d = J(l, t, x, { cfgc: { prets }, ouvertures: an(150000) }); assert.equal(pret(d).ecart_restant_du, undefined); assert.equal(codes(d).includes('capital-restant-du-different'), false);
  d = J(l, [T('p1')], { p1: x.p1 }, { cfgc: { prets: [...prets, { id: 'p9', bien: 'b1', comptes: ['164900'] }] }, ouvertures: an(100000) }); assert.equal(pret(d, 'p9').complet, false); assert.equal(pret(d).ecart_restant_du, undefined);
});

test('un prêt mal déclaré ne fait pas perdre les autres ; prêt en double ; prêt au bilan sans rien', () => {
  const l = [['p2', '2031-01-05', -1000], ['p1', '2031-01-05', -100000]], x = { p1: LCL(100000, UNE), p2: LCL(50000, [['2031-01-05', 700, 300], APRES]), a: 'Année 2031\nIntérêts 1,00' };
  for (const t of [[T('p1', 'lcl', { periode: { au: '31/01/2031' } }), T('b', 'lcl', { pretDe: 'p1', periode: { du: '2031-02-01' } })], [T('p1'), T('a', 'attestation-interets', { pretDe: 'p1', role: 'controle', libelle_interets: '(' })]]) {
    const j = J(l, [...t, T('p2')], x); assert.equal(j.erreur, undefined); assert.equal(pret(j).complet, false); assert.equal(pret(j, 'p2').complet, true);
  }
  const j = J([l[1]], [T('p1')], x, { cfgc: { prets: [...CFGC.prets, CFGC.prets[0]] } }); refuse(j, /deux fois/); assert.equal(j.prets.length, 1);
  refuse(J([], [], {}), /non déclaré/); assert.equal(pret(J([], [], {}), 'p2'), undefined);
  refuse(J([l[1]], [T('p1')], { p1: x.p1 }, { lus: { p1: { texte: x.p1, fichier: 'autre.pdf' } } }), /./);
});

test('configuration : comptes et journal des prêts obligatoires', () => {
  for (const k of ['interets', 'assurance_pret', 'journal_prets']) assert.match(J([], [], {}, { cfg: { ...CFG, [k]: undefined } }).erreur, /configuration/);
});

// Corrections des points de la relecture du lot A77a
const V = (l, o) => ({ ok: true, sha: 'x', parLigne: new Map([[`A|r1|${l.rang}#0`, [{ ligne: `A|r1|${l.rang}#0`, verdict: 'reliee', montant_ocr: false, ...o }]]]) });
const D = (regle, v, o = {}) => { const l = L(1, '2031-03-05', -900); return journalLmnp({ an: 2031, banque: [l], classement: [C(l, regle)], cfgClassement: CFGC, cfg: CFG, ouvertures: AN, biensQuotePart: [], verdicts: V(l, v), ...o }); };
test('M1 : plus de pièces que de biens lus = à prouver', () => {
  assert.equal(banque(D('charge', { pieces: ['x'], biens: ['b1'] }), 1).statut, 'reliee');
  const c = banque(D('charge', { pieces: ['x', 'y'], biens: ['b1'] }), 1); assert.equal(c.statut, 'a-prouver'); assert.match(c.raison, /bien non lu sur une pièce/);
});

test('M2 : tout compte 512, 58 ou 471 refusé dans les à-nouveaux et les écritures reçues', () => {
  for (const compte of ['512000', '581000', '471500']) {
    const j = D('charge', {}, { ouvertures: [{ compte, debit: 9, credit: 0 }, { compte: '108000', debit: 0, credit: 9 }], od: [{ journal: 'OD', date: '2031-12-31', source: 'o', lib: 'x', lignes: [{ compte, debit: 1, credit: 0 }, { compte: '108000', debit: 0, credit: 1 }] }] });
    assert.equal(j.listes.refusees.length, 2, compte); assert.equal(j.balance[compte], undefined);
  }
});

test('M3 : bien à usage mixte, même avec sa part écrite : dépense à prouver', () => {
  const c = banque(D('charge-mixte', { pieces: ['x'], biens: ['mixte'] }), 1); assert.equal(c.statut, 'a-prouver'); assert.match(c.raison, /part privée/);
});

test('M4 : solde fourni différent du relevé du 1er janvier ou du 31 décembre : pas de clôture', () => {
  const r = (o) => ({ releves: [{ compte: 'A', releve: 'r1', debut: '2031-01-01', fin: '2031-12-31', solde_debut: 1000, solde_fin: 100 }], soldesOuverture: { A: 1000 }, soldesFin: { A: 100 }, ...o });
  assert.equal(D('charge', {}, r()).compteurs.cloture, true);
  assert.equal(D('charge', {}, r({ releves: [...r().releves, ...[2029, 2032].map((a) => ({ compte: 'A', releve: `x${a}`, debut: `${a}-02-01`, fin: `${a}-02-28`, solde_debut: 5, solde_fin: 6 }))] })).compteurs.cloture, true);
  for (const [o, ecarts] of [[{ soldesOuverture: { A: 1010 } }, 1], [{ soldesFin: { A: 110 } }, 1]]) assert.equal(D('charge', {}, r(o)).controles_banque.ecarts.length, ecarts);
  const j = D('charge', {}, r({ soldesOuverture: { A: 1010 }, soldesFin: { A: 110 } })); assert.equal(j.compteurs.cloture, false); assert.ok(codes(j).includes('solde-fourni-different-du-releve')); assert.ok(codes(j).includes('banque-non-controlee'));
});

test('FAIBLES : tiers par libellé, écriture mal formée, liste vide, relevé hors exercice, sources réservées', () => {
  let j = D('charge', { pieces: ['x'], biens: ['b1'] }, { ouvertures: [{ compte: '467000', auxLib: 'X', debit: 9, credit: 0 }, { compte: '467000', auxLib: 'Y', debit: 0, credit: 9 }] }); assert.equal(banque(j, 1).statut, 'a-prouver');
  const bon = { journal: 'OD', date: '2031-12-31', source: 'o', lib: 'x', lignes: [{ compte: '681000', debit: 1, credit: 0 }, { compte: '281000', debit: 0, credit: 1 }] };
  j = D('charge', {}, { od: [bon, { ...bon, source: 'a', lignes: [null, null] }, { ...bon, source: 'b', journal: undefined }, { ...bon, source: 'c', lignes: 'x' }, { ...bon, source: 'd', date: 'x' }, { ...bon, source: 'f', journal: 12 }, { ...bon, source: 'g', lignes: [{ compte: '681000', debit: -1, credit: 0 }, { compte: '281000', debit: 0, credit: -1 }] }, { ...bon, source: 'e', lignes: [{ compte: '681000', debit: 1.5 }, { compte: '281000', credit: 1.5 }] }, ...['echeance|z', 'echeance-differee|z', 'ouverture-2031'].map((source) => ({ ...bon, source }))] });
  assert.equal(j.erreur, undefined); assert.equal(j.listes.refusees.length, 10); assert.equal(j.ecritures.filter((e) => e.journal === 'OD').length, 1);
  j = D('charge', {}, { od: { a: 1 } }); assert.equal(j.erreur, undefined); assert.equal(j.listes.refusees.length, 1);
  j = D('charge', { pieces: ['x'], biens: ['b1'] }, { ouvertures: [] }); assert.equal(banque(j, 1).statut, 'a-prouver'); assert.ok(codes(j).includes('a-nouveaux-non-fournis'));
  j = D('charge', {}, { releves: [{ compte: 'A', releve: 'r0', debut: '2029-01-01', fin: '2029-01-31', solde_debut: 1, solde_fin: 2 }] }); assert.equal(j.controles_banque.releves.find((r) => r.releve === 'r0').etat, 'hors exercice');
});

// Corrections de la 2e relecture (23/12/2026)
test('ligne du prêt illisible, en double ou classée sans ligne de banque : le prêt n\'est pas partagé, les autres le sont', () => {
  const l1 = L(1, '2031-01-05', -100000), l2 = L(2, '2031-01-08', 100000), p2 = L(3, '2031-01-05', -1000), x = { p1: LCL(100000, UNE), p2: LCL(50000, [['2031-01-05', 700, 300], APRES]) };
  const K = (banque, classement) => journalLmnp({ an: 2031, banque, classement, cfgClassement: CFGC, cfg: CFG, ouvertures: AN, biensQuotePart: [], tableaux: [T('p1'), T('p2')], lus: Object.fromEntries(Object.entries(x).map(([k, texte]) => [k, { texte, fichier: `${k}.pdf` }])) });
  const cl = [C(l1, 'p1'), C(l2, 'p1'), C(p2, 'p2')];
  const cas = [[[l1, { ...l2, montant: 1000.5 }, p2], cl, /illisible/], [[l1, { ...l2, date: '08/01/2031' }, p2], cl, /illisible/], [[l1, l2, { ...l2, montant: 5 }, p2], cl, /en double/], [[l1, l1, p2], [cl[0], cl[2]], /en double/], [[l1, p2], cl, /sans ligne de banque/], [[l1, p2], [cl[0], cl[2], { ...cl[1], id: null }], /sans ligne de banque/]]; // inventé
  for (const [b, c, re] of cas) { const j = K(b, c); assert.equal(j.erreur, undefined); assert.match(pret(j).raison, re); assert.equal(pret(j).complet, false); assert.equal(pret(j, 'p2').complet, true, String(re)); assert.equal(ep(j).length, 1); }
  const inconnue = K([l1, { ...l2, montant: null }, p2], [cl[0], cl[2]]); assert.equal(ep(inconnue).length, 0); assert.match(pret(inconnue, 'p2').raison, /sans règle connue/);
  // entrée de classement sans règle connue (le vrai classeur en écrit une pour toute ligne non reconnue) : tous les prêts en doute
  const nu = { ...cl[1], regle: null, type: null, pcg: null, statut: 'a-prouver', raison: 'x' }, autre = { ...nu, regle: 'inconnue', type: 'pret' };
  for (const n of [nu, autre]) for (const b of [[l1, { ...l2, montant: null }, p2], [l1, { ...l2, date: 'x' }, p2], [l1, l2, { ...l2, montant: 5 }, p2], [l1, p2]]) { const j = K(b, [cl[0], n, cl[2]]); assert.equal(ep(j).length, 0); for (const p of ['p1', 'p2']) assert.match(pret(j, p).raison, /sans règle connue/); }
  assert.equal(pret(K([l1, { ...l2, montant: null }, p2], [cl[0], { ...nu, regle: 'charge', type: 'lmnp' }, cl[2]])).complet, true, 'règle connue qui n\'est pas un prêt');
  const carte = { ...l2, montant: 0 }, part = (m, n) => ({ ...cl[1], id: `A|r1|2#${n}`, montant: m, date_achat: '2031-01-08' }); assert.match(pret(K([l1, carte, p2], [cl[0], part(-5, 1), part(5, 2), cl[2]])).raison, /carte à zéro/);
  assert.equal(pret(K([l1, p2], [cl[0], cl[2], { ...cl[1], date: '2032-01-08' }])).complet, true, 'classement d\'un autre exercice : sans effet');
});

test('bien à usage mixte connu par la seule liste, liste non fournie ou bien du prêt non lu : prêt sans clé à prouver', () => {
  const l = [['p1', '2031-01-05', -100000]], x = { p1: LCL(100000, UNE) };
  refuse(J(l, [T('p1')], x, { biensQuotePart: ['B1'] }), /usage mixte/); refuse(J(l, [T('p1')], x, { biensQuotePart: null }), /non fournis/);
  refuse(J(l, [T('p1')], x, { cfgc: { prets: [{ id: 'p1', comptes: ['164900'] }] } }), /bien du prêt non déclaré/);
  refuse(J(l, [T('p1')], x, { cfgc: { prets: [{ id: 'p1', bien: ['b1', 'b7'], comptes: ['164900'] }] } }), /bien du prêt non déclaré/);
  assert.equal(pret(J(l, [T('p1', 'lcl', { quotePart: 'tiers' })], x, { biensQuotePart: ['b1'] })).complet, true, 'part lue en fraction');
});

test('période d\'un tableau, même unique, mal écrite : prêt refusé', () => {
  const l = [['p1', '2031-01-05', -100000]], x = { p1: LCL(100000, UNE) };
  for (const periode of [{ au: '31/12/2031' }, { du: '2031-02-30' }, { du: '2031-06-01', au: '2031-01-01' }, { debut: '2031-01-01' }, {}, 'x', { du: null }]) refuse(J(l, [T('p1', 'lcl', { periode })], x), /période/);
  assert.equal(pret(J(l, [T('p1', 'lcl', { periode: { du: '2031-01-01', au: '2031-12-31' } })], x)).complet, true);
});

test('échéance peut-être rendue : toutes les jambes à prouver ; crédit prouvé du même montant : aucun doute', () => {
  const l = [['p1', '2031-01-05', -100000], ['p1', '2031-01-08', 100000]], j = J2(l, (y, i) => (i ? [] : null), { tableaux: [T('p1', 'lcl', { quotePart: 'tiers' })] });
  assert.equal(ep(j)[0].lignes.length, 4); assert.ok(ep(j)[0].lignes.every((x) => x.statut === 'a-prouver' && /rendue/.test(x.raison)));
  const loyer = { id: 'loyer', sens: 'credit', categorie: { type: 'lmnp', compte: '706000', bien: 'b1' } }, cr = L(2, '2031-01-08', 100000);
  const k = journalLmnp({ an: 2031, banque: [L(1, '2031-01-05', -100000), cr], classement: [C(L(1, '2031-01-05', -100000), 'p1'), { ...C(cr, 'p1'), regle: 'loyer', type: 'lmnp', pcg: '706000', bien: 'b1' }], cfgClassement: { ...CFGC, regles: [...CFGC.regles, loyer] }, cfg: CFG, ouvertures: AN, biensQuotePart: [], verdicts: V(cr), tableaux: [T('p1')], lus: { p1: { texte: LCL(100000, UNE), fichier: 'p1.pdf' } } });
  assert.equal(banque(k, 2).statut, 'reliee'); assert.equal(pret(k).complet, true); assert.equal(pret(k).echeances_peut_etre_rendues, 0);
});

test('restant dû non raccordé entre deux tableaux, ou déblocage dans l\'exercice : prêt refusé', () => {
  const t = [T('t1', 'lcl', { pretDe: 'p1', periode: { au: '2031-01-31' } }), T('t2', 'lcl', { pretDe: 'p1', periode: { du: '2031-02-01' } })], l = [['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -1080]], ech = [['2031-01-05', 1000, 100], ['2031-02-05', 1000, 80], APRES];
  refuse(J(l, t, { t1: LCL(100000, ech), t2: LCL(90000, ech) }), /restant dû non raccordé/); assert.equal(pret(J(l, t, { t1: LCL(100000, ech), t2: LCL(100000, ech) })).complet, true);
  const ca = t.map((y) => ({ ...y, lecteur: 'ca' })), k = [['2031-01-05', 10000, 100], ['2031-02-05', 10000, 80], ['2032-01-05', 10000, 70]], lc = [['p1', '2031-01-05', -10100], ['p1', '2031-02-05', -10080]];
  refuse(J(lc, ca, { t1: CA(100000, k), t2: CA(80000, k) }), /restant dû non raccordé/); assert.equal(pret(J(lc, ca, { t1: CA(100000, k), t2: CA(100000, k) })).complet, true);
  refuse(J(l, [T('p1')], { p1: `${LCL(100000, ech).split('\n').slice(0, 3).join('\n')}\nDBL 10/02/2031   0,00   0,00   0,00   0,00   0,00   ${eu(103000)}   0,00   ${eu(103000)}` }), /./);
  refuse(J([['p1', '2031-01-05', -10100]], [T('p1', 'ca')], { p1: `${CA(100000, [['2031-01-05', 10000, 100]])}\nREALISATION 10/02/2031   ${eu(5000)}   ${eu(95000)}\nECHEANCE DE 05/01/2032   ${eu(10080)}   ${eu(10000)}   ${eu(80)}   ${eu(85000)}` }), /déblocage/);
});

test('prêt vide ou au compte illisible dans la configuration : les autres restent ; comparaison non faite dite', () => {
  const l = [['p1', '2031-01-05', -100000]], x = { p1: LCL(100000, UNE) };
  for (const faux of [null, 'x', { id: 'z', comptes: 'texte' }, { id: 'z', comptes: [null] }, { id: 'z' }]) { const j = J(l, [T('p1')], x, { cfgc: { prets: [...CFGC.prets, faux] } }); assert.equal(j.erreur, undefined); assert.equal(pret(j).complet, true); }
  const j = J(l, [T('p1')], x, { cfgc: { prets: [{ id: 'p1', bien: 'b1', comptes: 'texte' }] } }); assert.equal(banque(j, 1).compte, '471000'); assert.match(banque(j, 1).raison, /comptes du prêt illisibles/); assert.match(pret(j).raison, /comptes du prêt illisibles/); assert.ok(codes(j).includes('echeances-de-pret-incompletes'));
  const d = J(l, [T('p1')], x, { cfgc: { prets: [...CFGC.prets, { id: 'p9', bien: 'b1', comptes: ['164900'] }] } }); assert.match(pret(d).comparaison, /non comparé/); assert.equal(pret(J(l, [T('p1')], x)).comparaison, undefined);
});
