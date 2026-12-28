// Lot g4-prets-1 (27/12/2026, étape 77 g4) : codes de cause (config/causes.json) sur les jambes « à prouver » du partage des échéances de
// prêt (journal EP, compta/preuves/journal-prets.js), tirés de l'état et jamais du texte. Un test au moins par cas de
// docs/lancements/LOT-g4-prets-1.json. Tableaux, montants (centimes entiers), dates, prêts et libellés : tous inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CODES, bloque } from '../compta/preuves/causes.js';
import { causesJambe } from '../compta/preuves/journal-prets.js';
import { formeDe } from '../compta/preuves/forme-journaux.js';
import { J, T, LCL, APRES, AN, CFGC, CA, ep, pret, eu } from './aide-journal-prets.js';

const MOIS = [['2031-01-05', 1000, 100], ['2031-02-05', 1000, 90], ['2031-03-05', 1000, 80]], DEBITS = [['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -1090], ['p1', '2031-03-05', -1080]];
const un = (/** @type {any} */ o = {}) => J(DEBITS, [T('p1')], { p1: LCL(100000, [...MOIS, APRES]) }, o);
/** [mois, compte, statut, codes] de chaque jambe EP */
const vues = (/** @type {any} */ j) => ep(j).flatMap((/** @type {any} */ e) => e.lignes.map((/** @type {any} */ l) => [e.date.slice(5, 7), l.compte, l.statut, l.causes ? l.causes.map((/** @type {any} */ c) => c.code) : undefined]));
const de = (/** @type {any} */ j, /** @type {string} */ compte) => vues(j).filter((x) => x[1] === compte);

/** invariants de tout journal : à prouver ⇔ causes non vides de la liste fermée, réf. = source de l'OD, bloquantes, sans doublon ; reliée : aucun champ */
const invariants = (/** @type {any} */ j) => {
  let n = 0;
  for (const e of ep(j)) for (const l of e.lignes) {
    if (l.statut === 'reliee') { assert.equal('causes' in l, false, `${e.source} ${l.compte}`); continue; }
    n++; assert.ok(Array.isArray(l.causes) && l.causes.length > 0, `${e.source} ${l.compte}`);
    for (const c of l.causes) { assert.ok(CODES.has(c.code), c.code); assert.equal(c.ref, e.source); assert.ok(c.ref && c.ref !== '?'); }
    assert.equal(new Set(l.causes.map((/** @type {any} */ c) => c.code)).size, l.causes.length); assert.equal(bloque(l.causes), true);
    assert.equal(l.causes.some((/** @type {any} */ c) => c.code === 'cause-inconnue'), false, `${e.source} ${l.compte} ${l.raison}`);
  }
  return n;
};

test('première échéance : periode-a-prouver ; les autres mois reliés sans causes', () => {
  const j = un(); invariants(j);
  assert.deepEqual(de(j, '661900'), [['01', '661900', 'a-prouver', ['periode-a-prouver']], ['02', '661900', 'reliee', undefined], ['03', '661900', 'reliee', undefined]]);
});

test('à-nouveaux non fournis, ou dette d\'ouverture non soldée : ouverture-non-soldee avant la première échéance', () => {
  for (const o of [{ ouvertures: null }, { ouvertures: [...AN, { compte: '168800', debit: 0, credit: 7 }] }]) {
    const j = un(o); invariants(j);
    assert.deepEqual(de(j, '661900').map((x) => x[3]), [['ouverture-non-soldee', 'periode-a-prouver'], ['ouverture-non-soldee'], ['ouverture-non-soldee']]);
  }
});

test('attestation d\'intérêts différente ou non lue : montant-incertain ; égale : rien', () => {
  const l = [['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -98900]], tx = LCL(100000, [['2031-01-05', 1000, 100], ['2031-02-05', 85000, 11900, 2000], ['2032-01-05', 1000, 10, 10]]);
  const att = (/** @type {string} */ m) => `Année 2031\nIntérêts payés ${m}`, t = [T('p1'), T('p1-att', 'attestation-interets', { pretDe: 'p1', role: 'controle', libelle_interets: 'int[ée]r[êe]ts pay[ée]s' })];
  const fev = (/** @type {any} */ j) => { invariants(j); return de(j, '661900')[1][3]; };
  assert.equal(fev(J(l, t, { p1: tx, 'p1-att': att('120,00') })), undefined);
  assert.deepEqual(fev(J(l, t, { p1: tx, 'p1-att': att('121,00') })), ['montant-incertain']);
  assert.deepEqual(fev(J(l, t, { p1: tx })), ['montant-incertain']);
  const j = J(l, t, { p1: tx, 'p1-att': att('121,00') }); assert.deepEqual(de(j, '661900')[0][3], ['periode-a-prouver', 'montant-incertain']);
  // relecture du lot : le résumé du prêt garde le texte seul (jamais l'objet { texte, code }), champ connu de la forme du journal
  for (const [x, a] of [[J(l, t, { p1: tx, 'p1-att': att('121,00') }), 'attestation d\'intérêts de la banque différente des tableaux'], [J(l, t, { p1: tx }), 'attestation d\'intérêts de la banque non lue'], [J(l, t, { p1: tx, 'p1-att': att('120,00') }), null]]) {
    assert.equal(pret(x).attestation, a);
    assert.deepEqual(formeDe({ journal: x }, 'lmnp').filter((c) => c.champ.startsWith('.journal.prets[].attestation') && !c.connu), []);
  }
});

test('assurance imposée : compte-a-confirmer ; échéance peut-être rendue : remboursement-possible sur chaque jambe, avant l\'assurance', () => {
  const tx = LCL(100000, [['2031-01-05', 1000, 100, 20], ['2031-02-05', 1000, 90, 20], ['2031-03-05', 1000, 80, 20], APRES]);
  const d = [['p1', '2031-01-05', -1120], ['p1', '2031-02-05', -1110], ['p1', '2031-03-05', -1100]];
  let j = J(d, [T('p1')], { p1: tx }); invariants(j);
  assert.deepEqual(de(j, '616900').map((x) => x[3]), [['compte-a-confirmer'], ['compte-a-confirmer'], ['compte-a-confirmer']]);
  j = J([...d, ['charge', '2031-02-20', 1110]], [T('p1')], { p1: tx }); invariants(j);
  const fev = vues(j).filter((x) => x[0] === '02');
  assert.deepEqual(fev.map((x) => [x[1], x[3]]), [['661900', ['remboursement-possible']], ['616900', ['remboursement-possible', 'compte-a-confirmer']], ['164900', ['remboursement-possible']]]);
});

// reprise du test du lot prets-differes-2 (tableau « ca » placé en colonnes ; inventé)
const place = (/** @type {string} */ type, /** @type {string} */ d, /** @type {Array<[string, number]>} */ m, taux = '1,2000') => m.reduce((l, [v, fin]) => l.padEnd(fin - v.length - 2) + '  ' + v, `${type.padEnd(33)}${d}       ${taux}`);
const jma = (/** @type {string} */ d) => d.split('-').reverse().join('/');
const tete = (/** @type {string} */ gestion) => ['TABLEAU D\'AMORTISSEMENT DEPUIS SON ORIGINE', `Montant ${eu(10000000)} EUR`, `Frais de gestion ${gestion} %`, 'Frais réalisation différés 0 EUR'];
const lignesCa = (/** @type {any[]} */ l) => { let r = 0; return l.map(([t, d, a, b = 0, c = 0]) => {
  if (t === 'R') { r += a; return `REALISATION                      ${jma(d)}       0,0000   ${eu(a)}   ${eu(r)}`; }
  if (t === 'D') { r += a; return place('ECHEANCE DIFFEREE', jma(d), [[eu(a), 125], [eu(r), 163]]); }
  r -= a + c; return place('ECHEANCE', jma(d), [[eu(a + b), 70], [eu(a), 80], [eu(b), 90], [eu(r), 163]]); }); };
const PAUSE = [['R', '2030-12-01', 10000000], ['E', '2031-01-05', 100000, 10000], ['D', '2031-02-05', 9900], ['D', '2031-03-05', 9900],
  ['E', '2031-04-05', 100000, 29700, 19800], ['E', '2031-05-05', 100000, 9800], ['E', '2032-01-05', 100000, 9000]];
test('frais possibles dans les intérêts différés : detail-a-sortir ; différés prouvés : rien ; montants inchangés', () => {
  const d = [['p1', '2031-01-05', -110000], ['p1', '2031-04-05', -129700], ['p1', '2031-05-05', -109800]];
  const prouve = J(d, [T('p1', 'ca')], { p1: [...tete('0,0000'), ...lignesCa(PAUSE)].join('\n') }), frais = J(d, [T('p1', 'ca')], { p1: [...tete('0,1000'), ...lignesCa(PAUSE)].join('\n') });
  invariants(frais); invariants(prouve);
  const avec = (/** @type {any} */ j) => de(j, '661900').filter((x) => (x[3] || []).includes('detail-a-sortir')).map((x) => x[0]);
  assert.deepEqual(avec(frais), ['02', '03', '04']); assert.deepEqual(avec(prouve), []);
  const m = (/** @type {any} */ j) => ep(j).map((/** @type {any} */ e) => [e.source, e.lignes.map((/** @type {any} */ x) => [x.compte, x.debit, x.credit])]);
  assert.deepEqual(m(frais), m(prouve));
  assert.ok(ep(frais).some((/** @type {any} */ e) => e.source.startsWith('echeance-differee|') && e.lignes.some((/** @type {any} */ l) => (l.causes || []).some((/** @type {any} */ c) => c.ref === e.source))), 'différé sans banque : réf. = sa source');
});

test('table état → texte + code : raison texte inchangée, causes dans l\'ordre des raisons', () => {
  const j = un({ ouvertures: null }), l = ep(j)[0].lignes[0];
  assert.match(l.raison, /^à-nouveaux non fournis.* ; première échéance de l'exercice/);
  assert.deepEqual(l.causes.map((/** @type {any} */ c) => c.code), ['ouverture-non-soldee', 'periode-a-prouver']);
});

test('état non prévu : cause-inconnue (bloque) ; aucune raison : pas de causes ; jamais de doublon', () => {
  assert.equal(causesJambe([], 'x'), undefined);
  assert.deepEqual(causesJambe([{ texte: 'nouveau doute', code: 'pas-un-code' }], 'echeance|r'), [{ code: 'cause-inconnue', ref: 'echeance|r' }]);
  assert.deepEqual(causesJambe([{ texte: 'nouveau doute' }], 'echeance|r'), [{ code: 'cause-inconnue', ref: 'echeance|r' }]);
  assert.deepEqual(causesJambe([{ texte: 'a', code: 'montant-incertain' }, { texte: 'b', code: 'montant-incertain' }], 'r').map((c) => c.code), ['montant-incertain']);
  assert.equal(bloque(causesJambe([{ texte: 'nouveau doute' }], 'r')), true);
});

test('prêt refusé : aucune OD, donc aucune cause d\'OD ; lignes de banque du prêt : échéance entière = detail-a-sortir (lot causes-rangees-2), puis controle-non-fait du refus (lot causes-prets-1)', () => {
  const j = J(DEBITS, [], {}); assert.equal(pret(j).complet, false); assert.equal(ep(j).length, 0);
  const b = j.ecritures.filter((/** @type {any} */ e) => e.origine === 'banque').flatMap((/** @type {any} */ e) => e.lignes); assert.ok(b.every((/** @type {any} */ l) => !('causes' in l) || l.compte !== '164900' || JSON.stringify(l.causes.map((/** @type {any} */ c) => c.code)) === '["detail-a-sortir","controle-non-fait"]'));
});

test('différés hors du restant dû (1648 et 164) et seconde passe : invariants tenus', () => {
  const P = { cfgc: { prets: [{ ...CFGC.prets[0], compte_differes: '164890', delai_retard_jours: 7 }, ...CFGC.prets.slice(1)] } };
  const REPORT = [['2031-05-05', 1000, 100], ['2031-06-05', 0, 0, 0, 0, 98], ['2031-07-05', 0, 0, 0, 0, 195], ['2031-08-05', 1000, 291], APRES];
  const j = J([['p1', '2031-05-05', -1100], ['p1', '2031-08-05', -1291]], [T('p1')], { p1: LCL(100000, REPORT) }, P); assert.equal(pret(j).complet, true); assert.ok(invariants(j) > 0);
  const k = J([['p1', '2031-05-05', -1100], ['p1', '2031-08-05', -1291], ['charge', '2031-08-20', 1291]], [T('p1')], { p1: LCL(100000, REPORT) }, P); invariants(k);
  assert.ok(vues(k).filter((x) => x[0] === '08' && x[2] === 'a-prouver').every((x) => x[3][0] === 'remboursement-possible'));
  const c = J([['p1', '2031-01-05', -10100]], [T('p1', 'ca')], { p1: CA(100000, [['2031-01-05', 10000, 100], ['2032-01-05', 10000, 80]]) }); invariants(c);
});
