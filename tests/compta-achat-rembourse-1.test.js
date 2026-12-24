// Lot achat-rembourse-1 (24/12/2026, règle lmnp-achat-rembourse) : achat payé par carte, remboursé en entier par le même marchand.
// Cas de docs/lancements/LOT-achat-rembourse-1.json. Marchands, dates et montants inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jugerLignes, REGLAGE_REMBOURSES as REGLAGE, VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { trancherPieces } from '../compta/faits/classement-verdicts.js';
import { rangerBanque } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';

const ACHAT = 'CARTE X1 02/03 ZORGLUB SHOP | COMMERCE ELECTRONIQUE', RETOUR = 'CARTE X1 REMBT 01/04 ZORGLUB SHOP | COMMERCE ELECTRONIQUE';
const L = (id, date, montant, libelle, o = {}) => ({ id, compte: 'B1', date, montant, libelle, regle: 'r', type: 'piece', ...o });
const A = (o = {}) => L('a', '2031-03-03', -700, ACHAT, o), R = (o = {}) => L('r', '2031-04-02', 700, RETOUR, o);
const P = (cle, o = {}) => ({ cle, domaine: 'lmnp', type: 'facture', vendeur: 'Zorglub', date: '2031-03-02', montant: 700, montant_verifie: true, ...o });
const lien = (piece, ligne) => ({ piece, ligne, regle: 'unique', raison: null });
const juge = (ls, liens = [], pieces = [], reglage = REGLAGE, contrats = {}) => new Map(jugerLignes(ls, liens, pieces, contrats, reglage).verdicts.map((v) => [v.ligne, v]));
const annules = (m) => [...m.values()].filter((v) => v.verdict === 'annule').map((v) => `${v.ligne}>${v.contrepartie}`).sort();
const rien = (...x) => assert.deepEqual(annules(juge(...x)), []);
const couple = (...x) => assert.deepEqual(annules(juge(...x)), ['a>r', 'r>a']);

test('achat par carte relié à sa facture puis remboursé : les deux « annule », la facture citée et gardée sur l\'achat', () => {
  assert.equal(VERSION_VERDICTS, 'verdicts-6');
  for (const date of ['2031-03-06', '2031-04-02', '2031-04-22']) {
    const m = juge([A(), R({ date })], [lien('f', 'a')], [P('f')]); assert.deepEqual(annules(m), ['a>r', 'r>a']);
    for (const i of ['a', 'r']) assert.match(m.get(i).raison, new RegExp(`2031-03-03 remboursé le ${date}.*solde nul ; pièce de l'achat : Zorglub du 2031-03-02`));
    assert.deepEqual([m.get('a').pieces, m.get('r').pieces], [['f'], []]);
  }
  const deux = juge([A(), R()], [lien('f', 'a'), lien('g', 'a')], [P('f'), P('g', { vendeur: 'Autre' })]);
  assert.deepEqual(deux.get('a').pieces, ['f', 'g']); assert.match(deux.get('a').raison, /pièces de l'achat : Zorglub.*Autre/);
});

test('sans facture : remboursé après 13, 28, 30 ou 90 jours oui, 91 jours ou avant l\'achat non', () => {
  for (const date of ['2031-03-16', '2031-03-31', '2031-04-02', '2031-06-01']) couple([A(), R({ date })]);
  for (const date of ['2031-06-02', '2031-03-02']) rien([A(), R({ date })]);
  assert.match(juge([A(), R()]).get('a').raison, /solde nul$/);
  // remboursement de l'année suivante : absent des lignes de l'exercice ; seul, l'achat ou le remboursement garde son verdict
  assert.equal(juge([A({ date: '2031-12-20' })]).get('a').verdict, 'a-prouver'); assert.equal(juge([R({ date: '2031-01-05' })]).get('r').verdict, 'a-prouver');
});

test('carte à débit différé : dates d\'achat lues des deux côtés ; remboursement antérieur à l\'achat refusé', () => {
  const nom = { libelle: 'Zorglub Shop' }, a = (d) => A({ ...nom, date: '2031-04-30', date_achat: d }), r = (d) => R({ ...nom, date: '2031-05-31', date_achat: d });
  couple([a('2031-04-01'), r('2031-05-20')]);
  rien([a('2031-04-20'), r('2031-04-10')]); rien([a('2031-02-10'), r('2031-05-20')]);
  // sans le mot carte, seule une date d'achat valide et pas après la ligne dit que c'est une carte
  for (const d of [undefined, null, 'illisible', '2031-05-02']) rien([a(d), r('2031-05-20')]);
});

test('plus d\'une contrepartie possible : rien, même si l\'autre achat est relié, personnel, en charge ou payé autrement', () => {
  for (const o of [{}, { type: 'perso' }, { type: 'lmnp' }, { type: 'interne' }]) rien([A(), L('b', '2031-03-10', -700, ACHAT, o), R()]);
  rien([A(), L('b', '2031-03-10', -700, ACHAT), R()], [lien('f', 'b')], [P('f')]);
  rien([A(), R(), L('s', '2031-04-12', 700, RETOUR)]);
  couple([A(), L('b', '2030-12-20', -700, ACHAT), R()]); // hors délai : ne gêne pas
});

test('premier passage à dix jours inchangé, et ses deux lignes ne servent pas deux fois', () => {
  const ls = [A(), L('b', '2031-03-28', -700, ACHAT), R()];
  assert.deepEqual(annules(juge(ls)), ['b>r', 'r>b']); assert.equal(juge(ls).get('a').verdict, 'a-prouver');
  assert.deepEqual(annules(juge(ls, [], [], null)), ['b>r', 'r>b']);
  // l'achat proche est personnel, donc non jugé : le remboursement est pris quand même
  assert.deepEqual(annules(juge([A(), L('b', '2031-03-28', -700, ACHAT, { type: 'perso' }), R()])), ['r>b']);
  // limite connue, d'avant ce lot : l'achat relié ne compte pas dans le premier passage
  const m = juge(ls, [lien('f', 'a')], [P('f')]); assert.deepEqual(annules(m), ['b>r', 'r>b']); assert.equal(m.get('a').verdict, 'reliee');
  // les deux lignes proches sont personnelles : le crédit a deux achats possibles
  rien([A(), L('b', '2031-03-28', -700, ACHAT, { type: 'perso' }), R({ type: 'perso' })]);
});

test('un nouveau couple libère le crédit : un autre achat du même montant hors délai n\'est jamais annulé par lui', () => {
  const m = juge([A(), L('b', '2031-04-20', -700, ACHAT), R()], [lien('f', 'b')], [P('f')]);
  assert.deepEqual(annules(m), ['a>r', 'r>a']); assert.equal(m.get('b').verdict, 'reliee');
});

test('montant, marchand ou compte différent : rien', () => {
  for (const o of [{ montant: 699 }, { montant: 300 }, { compte: 'B2' }, { compte: undefined }, { libelle: 'CARTE X1 REMBT AUTRE SHOP' }, { libelle: 'CARTE X1 REMBT ZORGLUB SHOPS' }]) rien([A(), R(o)]);
  // relecture (MOYEN) : deux noms courts ou à chiffres ne sont pas le même marchand parce que la ville est la même
  for (const [x, y] of [['H&M LYON', 'C&A LYON'], ['4ZORG ARLES', '3KRON ARLES'], ['ZG | COMMERCE ELECTRONIQUE LYON', 'KB | COMMERCE ELECTRONIQUE LYON']]) {
    rien([A({ libelle: `CARTE X1 02/03 ${x}` }), R({ libelle: `CARTE X1 REMBT 01/04 ${y}` })]); couple([A({ libelle: `CARTE X1 02/03 ${x}` }), R({ libelle: `CARTE X1 REMBT 01/04 ${x}` })]);
  }
  rien([A({ compte: undefined }), R({ compte: undefined })]); rien([A({ libelle: 'CARTE X1' }), R({ libelle: 'CARTE X1' })]);
});

test('jamais un virement, un prélèvement, un service de paiement, un compte sans mode de paiement', () => {
  for (const l of ['VIR INST ZORGLUB SHOP CARTE', 'PRLV SEPA CARTE ZORGLUB', 'PRELEVEMENT CARTE ZORGLUB', 'Prélèvements carte ZORGLUB', 'ZORGLUB SYNDIC', 'CARTE X1 PAYPAL', 'CARTE X1 PAYPAL ZORGLUB', 'CARTE X1 WISE']) rien([A({ libelle: l }), R({ libelle: l })]);
  rien([A(), R({ libelle: 'ZORGLUB SHOP' })]); // remboursement dont le mode n'est pas lu
  const c = { compte: REGLAGE.comptesSansMode[0] }; assert.ok(c.compte); rien([A(c), R(c)]);
  assert.deepEqual(annules(juge([A(c), R({ ...c, date: '2031-03-08' })])), ['a>r', 'r>a'], 'règle à dix jours gardée');
});

test('pièce d\'une autre entité, domaines mêlés, avoir relié au remboursement : verdicts d\'avant gardés', () => {
  for (const [liens, pieces] of [[[lien('f', 'a')], [P('f', { domaine: 'autre' })]], [[lien('f', 'a'), lien('g', 'a')], [P('f'), P('g', { domaine: 'autre' })]], [[lien('v', 'r')], [P('v', { montant: -700 })]]]) {
    assert.deepEqual([...juge([A(), R()], liens, pieces).values()], [...juge([A(), R()], liens, pieces, null).values()]);
  }
});

test('ligne classée charge par une règle, prêt, interne ou liée à un contrat : verdict inchangé, remboursement à prouver', () => {
  for (const type of ['lmnp', 'pret', 'interne', null]) { rien([A({ type }), R()], [lien('f', 'a')], [P('f')]); rien([A(), R({ type })]); }
  const m = juge([A({ type: 'lmnp' }), R({ date: '2031-03-23' })], [lien('f', 'a')], [P('f')]);
  assert.deepEqual([m.get('a').verdict, m.get('r').verdict], ['reliee', 'a-prouver']);
  rien([A({ regle: 'loyer-x' }), R()], [], [], REGLAGE, { 'loyer-x': { ok: false, raison: 'contrat absent' } });
});

test('achat personnel remboursé après plus de dix jours : le remboursement devient personnel avec lui ; sinon annulée des deux côtés', () => {
  const tranche = (ls) => { const vs = juge(ls); return trancherPieces(ls.map((l) => ({ ...l, statut: l.type === 'piece' ? 'piece-attendue' : 'classee' })), { ok: true, sha: 'x', parLigne: new Map([...vs].map(([k, v]) => [k, [v]])) }); };
  const p = tranche([A({ type: 'perso' }), R()]); assert.equal(p.get('r').statut, 'perso'); assert.equal(p.has('a'), false);
  const n = tranche([A(), R()]); assert.deepEqual([n.get('a').statut, n.get('r').statut, n.get('a').repli, n.get('r').repli], ['annulee', 'annulee', null, null]);
  rien([A({ type: 'perso' }), R({ type: 'perso' })]);
});

test('réglage lu dans la configuration : délai, libellés refusés, comptes sans mode', () => {
  assert.ok(Number.isInteger(REGLAGE.delai) && REGLAGE.delai > 10); assert.ok(REGLAGE.mots.includes('paypal')); assert.ok(Array.isArray(REGLAGE.comptesSansMode));
});

test('réglage absent ou faux, montant ou date illisible : règle à dix jours seule, aucune erreur', () => {
  for (const g of [null, undefined, {}, { ...REGLAGE, delai: 0 }, { ...REGLAGE, delai: '90' }, { ...REGLAGE, delai: null }, { ...REGLAGE, mots: null }, { ...REGLAGE, comptesSansMode: undefined }]) rien([A(), R()], [], [], g === undefined ? null : g);
  rien([A(), R({ montant: 7.5 })]); rien([A(), R({ date: 'illisible' })]); assert.equal(juge([], null, null).size, 0);
});

test('ordre des lignes et des pièces changé, autre exercice : mêmes verdicts ; entrées non modifiées', () => {
  const ls = [A(), R(), L('b', '2031-05-01', -900, 'CARTE X1 KRONKO'), L('c', '2031-05-20', 900, 'CARTE X1 REMBT KRONKO')], avant = JSON.stringify(ls);
  const f = (x) => [...juge(x, [lien('f', 'a')], [P('f')]).values()].sort((x1, y) => x1.ligne.localeCompare(y.ligne));
  assert.deepEqual(f(ls), f([...ls].reverse())); assert.equal(JSON.stringify(ls), avant); assert.equal(annules(juge(ls)).length, 4);
  const s = (x) => ({ ...x, date: x.date.replace('2031', '2040') }); assert.equal(annules(juge(ls.map(s))).length, 4);
});

test('rangé en base : le délai et les refus de la configuration arrivent jusqu\'au juge', async () => {
  const d = depotMemoire(), l = (id, date, montant, libelle, compte = 'B1') => ({ id, compte, date, montant, libelle, regle: 'r', type: 'piece', pcg: null, bien: null });
  const ok = await rangerBanque({ an: 2031, lignes: [l('a', '2031-03-03', -700, ACHAT), l('r', '2031-04-02', 700, RETOUR), l('n', '2031-03-03', -800, ACHAT, 'N26'), l('m', '2031-04-02', 800, RETOUR, 'N26')] }, { depot: d, porte: async () => {}, maintenant: () => 'le' });
  assert.equal(ok.ok, true);
  const v = d.etat.get('base-verdicts:2031'); assert.equal(v.version, VERSION_VERDICTS);
  assert.deepEqual(v.verdicts.filter((x) => x.verdict === 'annule').map((x) => x.ligne).sort(), ['a', 'r']);
});
