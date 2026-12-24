// Lot A63d (action 63, 23/12/2026) : causes calculées par règle des écarts avec le FEC du cabinet (compta/preuves/fec-causes.js).
// Un test au moins par cas de docs/lancements/LOT-A63d.json. Chiffres, comptes, biens et pièces inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { causesCalculees, dotationsManquantes } from '../compta/preuves/fec-causes.js';

const CFG = { comptes: { A: '512010', B: '512020' }, exploitant: '108000', carte: '467900', attente: '471000', virement_interne: '580000', delai_virement_jours: 5, delai_rapprochement_jours: 45 };
const E = ([source, date, ...j]) => ({ source, date, lignes: j.map(([compte, m, statut = 'a-prouver']) => ({ compte, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut })) });
const JR = (es, o = {}) => {
  const ecritures = es.map(E), balance = {}, b5 = (c) => ecritures.flatMap((e) => e.lignes).filter((y) => y.compte === c).reduce((s, y) => s + y.debit - y.credit, 0);
  for (const c of ['512010', '512020']) { const m = b5(c); if (m) ecritures.push(E([`passage-cloture|${c}`, '2031-12-31', [c, -m], ['108000', m]])); }
  for (const e of ecritures) for (const y of e.lignes) { const b = balance[y.compte] || (balance[y.compte] = { debit: 0, credit: 0, solde: 0 }); b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit; }
  return { statut: 'brouillon', raisons: [], ecritures, balance, ...o };
};
const F = (es) => es.flatMap(([journal, ecriture, date, ...j]) => j.map(([compte, m], i) => ({ cle: `${journal}${ecriture}-${i}`, journal, ecriture, date, compte, libelle: 'x', debit: Math.max(m, 0), credit: Math.max(-m, 0) })));
const PRET = (compte, o = {}) => ({ pret: `p${compte}`, compte, complet: true, attestation: null, ecart_restant_du: 0, ...o });
const R = (app, cab, o = {}) => { const { prets = [], ...reste } = o; const r = comparerFec({ an: 2031, cfg: CFG, journal: JR(app, { prets }), fec: F(cab), biensQuotePart: ['b1'], calculees: true, dotationsEcartees: [], ...reste }); assert.equal(r.erreur, undefined); return r; };
const cpt = (r, c) => r.comptes.find((x) => x.compte === c), types = (r) => r.resultat.passage.map((x) => x.id), raison = (r, c) => (r.causes_non_calculees.find((x) => x.compte === c) || {}).raison;
/** les causes ne changent aucun chiffre, aucune n'est refusée, somme des écarts à 0 */
const sain = (r, app, cab, o = {}) => {
  const s = R(app, cab, { ...o, calculees: false }), nu = (x) => x.comptes.map(({ compte, ecart, appli, cabinet, prouve }) => ({ compte, ecart, appli, cabinet, prouve }));
  assert.deepEqual(nu(r), nu(s)); assert.deepEqual([r.resultat.appli, r.resultat.cabinet, r.compteurs.egaux, r.compteurs.prouves], [s.resultat.appli, s.resultat.cabinet, s.compteurs.egaux, s.compteurs.prouves]);
  assert.deepEqual(r.causes_refusees, []); assert.equal(r.comptes.reduce((t, x) => t + x.ecart.solde, 0), 0);
  assert.ok(r.resultat.passage.every((x) => x.statut === 'a-prouver')); assert.equal(s.causes_non_calculees, undefined);
};

const D = (n, c28, m) => [`dotation-2031-${n}`, '2031-12-31', ['681120', m], [c28, -m]];
const DK = (...ps) => ['DK', '9', '2031-12-31', ...ps.map(([c, m]) => [c, -m]), ...ps.map(([, m]) => ['681120', m])];

test('dotations : une cause par compte 28, contrepartie 681 de même montant, effet zéro', () => {
  const app = [D('a', '281300', 100), D('b', '281300', 50), D('c', '281400', 30), D('d', '281400', 40)], cab = [DK(['281300', 150], ['281400', 70])], r = R(app, cab);
  sain(r, app, cab); assert.deepEqual(types(r), ['calcul|amortissement|281300', 'calcul|amortissement|281400']);
  for (const c of ['281300', '281400', '681120']) { assert.equal(cpt(r, c).sans_cause.nombre, 0); assert.ok(cpt(r, c).causes.length); }
  assert.deepEqual(r.causes_non_calculees, []); assert.equal(r.compteurs.sans_cause, 0); assert.match(r.causes_calculees[0].motif, /par immobilisation dans l'appli, par compte chez le cabinet/);
});

test('ligne nommée comme jumelle par une cause reçue : pas prise par une cause calculée', () => {
  const r = R([D('a', '281300', 100), D('b', '281300', 50)], [DK(['281300', 150]), ['HA', '1', '2031-03-05', ['606000', 5], ['108000', -5]]], { causes: [{ id: 'k1', type: 'charge-et-immobilisation', motif: 'motif écrit pour cet essai', lignes: ['cabinet:HA1-0', 'cabinet:HA1-1'], jumelles: ['cabinet:DK9-0'] }] });
  assert.equal(r.causes_refusees.length, 1); assert.deepEqual(types(r), []); assert.match(raison(r, '281300'), /une cause reçue cite déjà/);
});

test('dotations : total différent, motif distinct, effet montré, jamais « arrondi »', () => {
  const app = [D('a', '281300', 100), D('b', '281300', 52)], cab = [DK(['281300', 150])], r = R(app, cab);
  sain(r, app, cab); const k = r.causes_calculees[0]; assert.equal(k.type, 'amortissement'); assert.match(k.motif, /montant.*différent/); assert.doesNotMatch(k.motif, /arrondi/);
  assert.equal(cpt(r, '281300').causes[0].solde, -2); assert.equal(cpt(r, '681120').causes[0].solde, 2); assert.equal(r.resultat.passage[0].effet, -2);
});

test('dotations : une dotation manquante de l\'appli bloque la cause du compte qui diffère, pas des autres', () => {
  const app = [D('a', '281300', 100), D('b', '281300', 40), D('c', '281400', 30), D('d', '281400', 40), D('e', '281500', 5), D('f', '281500', 6)], cab = [DK(['281300', 150], ['281400', 70], ['281500', 12])];
  let r = R(app, cab, { dotationsEcartees: [{ compte28: '281300', raison: 'dotation sans montant' }] });
  sain(r, app, cab, { dotationsEcartees: [] }); assert.deepEqual(types(r), ['calcul|amortissement|281400', 'calcul|amortissement|281500']); assert.match(raison(r, '281300'), /manque.*appli/);
  for (const d of [null, undefined, [{ compte28: null, raison: 'x' }]]) { r = R(app, cab, { dotationsEcartees: d }); assert.deepEqual(types(r), ['calcul|amortissement|281400']); assert.ok(raison(r, '281300') && raison(r, '281500')); assert.ok(raison(r, '681120')); }
});

test('dotations : deux 681 de même montant servent une fois chacune ; ordre des entrées sans effet', () => {
  const app = [D('a', '281300', 40), D('b', '281300', 30), D('c', '281400', 20), D('d', '281400', 50)], cab = [DK(['281300', 70], ['281400', 70])], r = R(app, cab);
  sain(r, app, cab); assert.equal(types(r).length, 2); assert.equal(cpt(r, '681120').sans_cause.nombre, 0);
  const x = JR(app, { prets: [] }), f = F(cab), g = (j, l) => comparerFec({ an: 2031, cfg: CFG, journal: j, fec: l, calculees: true, dotationsEcartees: [] });
  assert.equal(JSON.stringify(g({ ...x, ecritures: [...x.ecritures].reverse() }, [...f].reverse())), JSON.stringify(g(x, f)));
});

test('dotations : 28 sans 681 de même montant, ou une ligne de plusieurs sans contrepartie, jamais de cause partielle', () => {
  const app = [D('a', '281300', 100), D('b', '281300', 50)];
  let cab = [['DK', '9', '2031-12-31', ['281300', -150], ['681120', 90], ['681120', 60]]], r = R(app, cab);
  sain(r, app, cab); assert.deepEqual(types(r), []); assert.match(raison(r, '281300'), /contrepartie/); assert.ok(cpt(r, '281300').sans_cause.nombre);
  cab = [DK(['281300', 90], ['281300', 60])]; r = R(app, cab); sain(r, app, cab); assert.equal(r.causes_calculees[0].lignes.filter((l) => l.startsWith('cabinet:')).length, 4);
  cab = [['DK', '9', '2031-12-31', ['281300', -170], ['681120', 170], ['281300', 20], ['681120', -20]]]; r = R(app, cab); sain(r, app, cab); assert.equal(types(r).length, 1); // reprise au débit
  cab = [['DK', '9', '2031-12-31', ['281300', -90], ['281300', -60], ['681120', 90], ['681110', 60]]]; r = R(app, cab); sain(r, app, cab); assert.equal(types(r).length, 1);
  cab = [['DK', '9', '2031-12-31', ['281300', -90], ['281300', -60], ['681120', 90], ['658000', 60]]]; r = R(app, cab); assert.deepEqual(types(r), []);
});

test('dotations : compte égal ligne à ligne, dotation d\'un seul côté, à-nouveau et sortie jamais cités', () => {
  let app = [D('a', '281300', 100)], cab = [DK(['281300', 100])], r = R(app, cab);
  sain(r, app, cab); assert.deepEqual(types(r), []); assert.equal(cpt(r, '281300').etat, 'egal'); assert.deepEqual(r.causes_non_calculees, []);
  app = [D('a', '281300', 100), D('b', '281400', 7)]; cab = [DK(['281300', 100], ['281500', 9])]; r = R(app, cab);
  sain(r, app, cab); assert.deepEqual(types(r), []); assert.match(raison(r, '281400'), /un seul côté/); assert.match(raison(r, '281500'), /un seul côté/);
  const an1 = ['ouverture-2031', '2031-01-01', ['281300', -500], ['164100', -900], ['120000', 300], ['218000', 1100]], AN1 = ['AN', '1', '2031-01-01', ['281300', -500], ['164100', -900], ['120000', 300], ['218000', 1100]];
  app = [an1, D('a', '281300', 60), D('b', '281300', 40), ['sortie', '2031-06-01', ['281300', 25], ['218000', -25]]]; cab = [AN1, DK(['281300', 100])]; r = R(app, cab);
  sain(r, app, cab); assert.equal(types(r).length, 1); assert.ok(r.causes_calculees[0].lignes.every((l) => !/ouverture|sortie|AN1/.test(l))); assert.equal(cpt(r, '281300').sans_cause.nombre, 1); assert.match(raison(r, '281300'), /restées seules/);
});

/** prêt : échéance m payée, dont intérêts i ; appli : banque puis partage */
const EA = (n, c, m, i) => [[`A|${n}`, `2031-0${n}-05`, ['512010', -m], [c, m]], [`echeance|A|${n}`, `2031-0${n}-05`, ['661100', i], [c, -i]]];
const LOT = (c, m) => ['OD', `s${c}`, '2031-12-31', [c, m], ['108000', -m]];

test('prêt complet : appli échéance par échéance, cabinet remboursement de l\'année ; une cause, 108 compris', () => {
  const app = [...EA(1, '164100', 100, 10), ...EA(2, '164100', 100, 9)], cab = [['OD', '1', '2031-01-05', ['164100', -10], ['661100', 10]], ['OD', '2', '2031-02-05', ['164100', -9], ['661100', 9]], LOT('164100', 200)], o = { prets: [PRET('164100')] }, r = R(app, cab, o);
  sain(r, app, cab, o); assert.deepEqual(types(r), ['calcul|pret|164100']); assert.equal(r.compteurs.sans_cause, 0); assert.match(r.causes_calculees[0].motif, /mêmes montants, écrits autrement/);
  const app2 = [...app, ['echeance-differee|p|2031-07-05', '2031-07-05', ['661100', 8], ['164100', -8]]], r2 = R(app2, cab, o);
  sain(r2, app2, cab, o); assert.match(r2.causes_calculees[0].motif, /montants différents/); assert.equal(cpt(r2, '164100').causes[0].solde, -8); assert.equal(cpt(r2, '661100').causes[0].solde, 8);
});

test('prêt : part privée au 108 comprise', () => {
  const app = [['A|1', '2031-01-05', ['512010', -100], ['164100', 100]], ['echeance|A|1', '2031-01-05', ['661100', 6], ['108000', 40], ['164100', -46]]], cab = [['OD', '1', '2031-12-31', ['164100', -6], ['661100', 6]], LOT('164100', 60)], o = { prets: [PRET('164100', { part_privee: 40 })] }, r = R(app, cab, o);
  sain(r, app, cab, o); assert.deepEqual(types(r), ['calcul|pret|164100']); assert.match(r.causes_calculees[0].motif, /mêmes montants/); assert.match(r.causes_calculees[0].motif, /part privée comprise/); assert.equal(r.causes_calculees[0].type, 'pret');
});

test('trois prêts dans la même écriture du cabinet : seul le morceau équilibré des prêts complets est cité', () => {
  const app = [...EA(1, '164100', 100, 10), ...EA(1, '164120', 70, 7).map(([s, ...x]) => [`${s}b`, ...x])], mois = ['OD', '1', '2031-01-05', ['164100', -95], ['164100', 85], ['661100', 10], ['164120', -65], ['164120', 58], ['661100', 7]];
  const cab = [mois, LOT('164100', 100), LOT('164120', 71)], o = { prets: [PRET('164100'), PRET('164120', { complet: false, ecart_restant_du: undefined })] }, r = R(app, cab, o);
  sain(r, app, cab, o); assert.deepEqual(types(r), ['calcul|pret|164100']); assert.equal(cpt(r, '164100').sans_cause.nombre, 0); assert.ok(cpt(r, '164120').sans_cause.nombre); assert.match(raison(r, '164120'), /pas entièrement partagé/);
});

test('prêt non citable : incomplet, attestation contraire, restant dû différent ou non comparé, compte partagé, aucun prêt', () => {
  const app = [...EA(1, '164100', 100, 10)], cab = [['OD', '1', '2031-01-05', ['164100', -10], ['661100', 10]], LOT('164100', 101)];
  for (const [p, re] of [[[PRET('164100', { complet: false })], /pas entièrement/], [[PRET('164100', { attestation: 'attestation différente' })], /attestation/], [[PRET('164100', { ecart_restant_du: 3 })], /restant dû/], [[PRET('164100', { ecart_restant_du: undefined })], /restant dû/], [[PRET('164100'), PRET('164100', { complet: false })], /pas entièrement/], [[PRET('164100', { attestation: undefined })], /attestation/], [[], /aucun prêt calculé/], [undefined, /aucun prêt calculé/], ['?', /aucun prêt calculé/], [[null, 3, {}], /aucun prêt calculé/]]) {
    const r = R(app, cab, { prets: p === undefined ? null : p }); assert.deepEqual(types(r), []); assert.match(raison(r, '164100'), re); assert.ok(cpt(r, '164100').sans_cause.nombre);
  }
});

test('prêt : morceau ambigu, sans contrepartie exacte, ou d\'un seul côté : aucune cause', () => {
  const app = [...EA(1, '164100', 100, 10)], o = { prets: [PRET('164100')] };
  let cab = [['OD', '1', '2031-01-05', ['164100', -10], ['661100', 10], ['616110', 10], ['164120', -10]], LOT('164100', 101)], r = R(app, cab, o); // 661 et 616 du même montant
  sain(r, app, cab, o); assert.deepEqual(types(r), []); assert.match(raison(r, '164100'), /contrepartie/);
  cab = [['OD', '1', '2031-01-05', ['164100', -10], ['661100', 7], ['616110', 3], ['164120', -4], ['661100', 4]], LOT('164100', 101)]; r = R(app, cab, o); assert.deepEqual(types(r), []); assert.match(raison(r, '164100'), /contrepartie/);
  cab = [['OD', '1', '2031-01-05', ['164100', -10], ['661100', 7], ['616110', 3]], LOT('164100', 101)]; r = R(app, cab, o); sain(r, app, cab, o); assert.equal(types(r).length, 1); // écriture qui ne porte que ce prêt
  cab = [['OD', '1', '2031-01-05', ['606000', 10], ['108000', -10]]]; r = R(app, cab, o); sain(r, app, cab, o); assert.deepEqual(types(r), []); assert.match(raison(r, '164100'), /un seul côté/);
  cab = [['AN', '1', '2031-01-01', ['164100', -10], ['101000', 10]]]; r = R(app, cab, o); assert.deepEqual(types(r), []); assert.match(raison(r, '164100'), /un seul côté/);
  r = R([['x', '2031-03-01', ['606000', 5], ['512010', -5]]], [LOT('164100', 101)], o); assert.deepEqual(types(r), []); assert.match(raison(r, '164100'), /un seul côté/);
});

test('prêt : compte étranger dans une écriture, aucune cause', () => {
  const app = [...EA(1, '164100', 100, 10)], o = { prets: [PRET('164100')] }, cab = [['OD', '1', '2031-01-05', ['164100', 90], ['606000', 5], ['108000', -95]]], r = R(app, cab, o);
  assert.deepEqual(types(r), []); assert.match(raison(r, '164100'), /contrepartie/);
});

test('prêt écrit pareil des deux côtés, ou cause qui défait un compte juste ou une ligne rapprochée : aucune cause', () => {
  const o = { prets: [PRET('164100')] }; let app = [...EA(1, '164100', 100, 10)], cab = [['OD', '1', '2031-01-05', ['164100', -10], ['661100', 10]], LOT('164100', 100)], r = R(app, cab, o);
  sain(r, app, cab, o); assert.deepEqual(types(r), []); assert.equal(cpt(r, '164100').etat, 'egal'); assert.equal(r.compteurs.ecarts, 0);
  // 164 égal ligne à ligne, intérêts et 108 différents : le compte égal le reste
  app = [['A|1', '2031-01-05', ['512010', -100], ['164100', 100]]]; cab = [['OD', '1', '2031-01-05', ['164100', 100], ['661100', 5], ['108000', -105]]]; r = R(app, cab, o); sain(r, app, cab, o); assert.deepEqual(types(r), []); assert.equal(cpt(r, '164100').etat, 'egal');
  // l'assurance du cabinet, à part, est déjà rapprochée d'une ligne que la cause citerait
  app = [['A|1', '2031-01-05', ['512010', -100], ['164100', 100]], ['echeance|A|1', '2031-01-05', ['616110', 4], ['164100', -4]]]; cab = [['AC', '1', '2031-01-31', ['616110', 4], ['108000', -4]], LOT('164100', 90)]; r = R(app, cab, o);
  sain(r, app, cab, o); assert.deepEqual(types(r), []); assert.match(raison(r, '164100'), /déjà/);
});

test('centimes du cabinet au 658 ou 758 : cités sous un euro ; au-delà, côté appli ou sans ligne 16 : refusés, reçus compris', () => {
  const o = { prets: [PRET('164100')] }, app = [...EA(1, '164100', 100, 10)], base = (m) => [['OD', '1', '2031-01-05', ['164100', -10], ['661100', 10]], LOT('164100', 101), ['OD', '3', '2031-12-31', ['658000', m], ['164100', -m]]];
  let r = R(app, base(6), o); sain(r, app, base(6), o); assert.equal(types(r).length, 1); assert.equal(cpt(r, '658000').sans_cause.nombre, 0);
  r = R(app, base(100), o); assert.deepEqual(types(r), []); assert.match(raison(r, '164100'), /euro/);
  const recue = (a, c, lignes) => R(a, c, { causes: [{ id: 'k', type: 'pret', motif: 'motif écrit pour cet essai', lignes }] });
  assert.match(recue([['x', '2031-02-01', ['606000', 5], ['512010', -5]]], [['OD', '3', '2031-12-31', ['658000', 6], ['108000', -6]]], ['cabinet:OD3-0', 'cabinet:OD3-1']).causes_refusees[0].raison, /658 ou 758/);
  assert.match(recue([['x', '2031-02-01', ['658000', 5], ['164100', -5]]], [LOT('164100', 3)], ['appli:x#0', 'appli:x#1']).causes_refusees[0].raison, /658 ou 758/);
  assert.match(recue([['x', '2031-02-01', ['606000', 5], ['512010', -5]]], [['OD', '3', '2031-12-31', ['658000', 60], ['758000', -60], ['164100', 5], ['108000', -5]]], [0, 1, 2, 3].map((i) => `cabinet:OD3-${i}`)).causes_refusees[0].raison, /658 ou 758/);
});

test('intérêts courus : une cause par écriture, sauf si le cabinet a un 1648 ou 1688', () => {
  const app = [['regul-1648-a', '2031-12-31', ['661100', 12], ['164800', -12]], ['regul-1648-b', '2031-12-31', ['661100', 5], ['168800', -5]], ['autre', '2031-11-30', ['661100', 3], ['164800', -3]]], cab = [['OD', '1', '2031-02-01', ['606000', 9], ['108000', -9]]];
  let r = R(app, cab); sain(r, app, cab); assert.deepEqual(types(r), ['calcul|interets-courus|regul-1648-a', 'calcul|interets-courus|regul-1648-b']); assert.match(r.causes_calculees[0].motif, /absents chez le cabinet aux comptes 1648 et 1688/); assert.equal(cpt(r, '164800').sans_cause.nombre, 1); assert.match(raison(r, '164800'), /restées seules/);
  const cab2 = [...cab, ['OD', '2', '2031-12-31', ['661100', 4], ['168810', -4]]]; r = R(app, cab2); sain(r, app, cab2); assert.deepEqual(types(r), []); assert.match(raison(r, '164800'), /aussi chez le cabinet/);
});

test('intérêts courus : extourne au 31/12, à-nouveau du cabinet au 1688 : aucune cause', () => {
  const cab = [['OD', '1', '2031-02-01', ['606000', 9], ['108000', -9]]]; let r = R([['ext', '2031-12-31', ['164800', 12], ['661100', -12]]], cab); assert.deepEqual(types(r), []); assert.match(raison(r, '164800'), /restées seules/);
  r = R([['regul-1648-a', '2031-12-31', ['661100', 12], ['164800', -12]]], [...cab, ['AN', '1', '2031-01-01', ['168800', -4], ['101000', 4]]]); assert.deepEqual(types(r), []); assert.match(raison(r, '164800'), /aussi chez le cabinet/);
});

test('dotation : lignes pareilles ôtées, un seul côté reste : aucune cause ; prêt : même intérêt pour deux prêts, chacun sa ligne', () => {
  const app = [D('a', '281300', 100)], cab = [DK(['281300', 100], ['281300', 7])]; let r = R(app, cab); sain(r, app, cab); assert.deepEqual(types(r), []); assert.match(raison(r, '281300'), /restante d'un seul côté/);
  const a2 = [...EA(1, '164100', 100, 10), ...EA(1, '164120', 70, 10).map(([s, ...x]) => [`${s}b`, ...x])], c2 = [['OD', '1', '2031-01-05', ['164100', -10], ['661100', 10], ['164120', -10], ['661100', 10]], LOT('164100', 101), LOT('164120', 71)], o = { prets: [PRET('164100'), PRET('164120')] };
  r = R(a2, c2, o); sain(r, a2, c2, o); assert.equal(types(r).length, 2); assert.deepEqual([cpt(r, '164100').sans_cause.nombre, cpt(r, '164120').sans_cause.nombre], [0, 0]);
});

test('lignes ôtées d\'une cause : celles déjà rapprochées d\'abord, les lignes restées seules sont citées', () => {
  const l = (cote, cle, ecriture, compte, m) => ({ cote, cle, ecriture, date: '2031-12-31', origine: compte, compte, debit: Math.max(m, 0), credit: Math.max(-m, 0) });
  const lignes = [...['a', 'b'].flatMap((n) => [l('appli', `${n}1`, n, '281300', -50), l('appli', `${n}2`, n, '681120', 50)]), l('cabinet', 'k1', 'K', '281300', -50), l('cabinet', 'k2', 'K', '681120', 50), l('cabinet', 'k3', 'K', '281300', -51), l('cabinet', 'k4', 'K', '681120', 51)];
  for (const n of ['a', 'b']) assert.deepEqual(causesCalculees({ an: 2031, exploitant: '108000', lignes, seules: new Set([`${n}1`, `${n}2`, 'k3', 'k4']), prets: [], dotationsEcartees: [] }).causes[0].lignes, [`${n}1`, `${n}2`, 'k3', 'k4']);
});

test('gardes : chacune seule empêche la cause, avec sa raison', () => {
  const o = { prets: [PRET('164100')] };
  // 108 égal, dont la ligne du prêt est rapprochée d'une autre écriture du cabinet
  let app = [['A|1', '2031-01-05', ['512010', -100], ['164100', 100]]], cab = [['HA', '1', '2031-01-05', ['606000', 100], ['108000', -100]], ['OD', '1', '2031-01-05', ['164100', -5], ['661100', 5]]], r = R(app, cab, o);
  sain(r, app, cab, o); assert.deepEqual(types(r), []); assert.equal(cpt(r, '108000').etat, 'egal'); assert.equal(raison(r, '164100'), 'elle défait un compte déjà égal');
  // 616 pas égal, mais une de ses lignes est déjà rapprochée
  app = [['A|1', '2031-01-05', ['512010', -100], ['164100', 100]], ['echeance|A|1', '2031-01-05', ['616110', 4], ['164100', -4]]]; cab = [['AC', '1', '2031-01-31', ['616110', 4], ['108000', -4]], ['AC', '2', '2031-01-31', ['616110', 9], ['108000', -9]], LOT('164100', 90)]; r = R(app, cab, o);
  sain(r, app, cab, o); assert.deepEqual(types(r), []); assert.equal(raison(r, '164100'), 'elle laisse seule une ligne déjà rapprochée');
});

test('correspondance de comptes : prêts et dotations manquantes convertis comme les lignes', () => {
  const app = [...EA(1, '164100', 100, 10), D('a', '281300', 100), D('b', '281300', 40)], cab = [['OD', '1', '2031-01-05', ['164900', -10], ['661100', 10]], LOT('164900', 101), DK(['281900', 150])], o = { prets: [PRET('164100')], correspondance: { 164100: '164900', 281300: '281900' } };
  let r = R(app, cab, o); sain(r, app, cab, o); assert.deepEqual(types(r), ['calcul|amortissement|281900', 'calcul|pret|164900']);
  r = R(app, cab, { ...o, dotationsEcartees: [{ compte28: '281300', raison: 'x' }] }); assert.deepEqual(types(r), ['calcul|pret|164900']); assert.match(raison(r, '281900'), /manque/);
});

test('causes reçues : jugées d\'abord, jamais prises ni refusées à cause d\'une cause calculée ; préfixe réservé', () => {
  const app = [D('a', '281300', 100), D('b', '281300', 50), D('c', '281400', 30), D('d', '281400', 40)], cab = [DK(['281300', 150], ['281400', 70])];
  const k = (o) => ({ id: 'main', type: 'amortissement', motif: 'motif écrit pour cet essai', lignes: ['appli:dotation-2031-a#0', 'appli:dotation-2031-a#1'], ...o });
  let r = R(app, cab, { causes: [k()] }); assert.deepEqual(r.causes_refusees, []); assert.deepEqual(types(r), ['calcul|amortissement|281400', 'main']); assert.match(raison(r, '281300'), /cause reçue/);
  r = R(app, cab, { causes: [k({ id: 'calcul|amortissement|281400' })] }); assert.match(r.causes_refusees[0].raison, /préfixe réservé/); assert.ok(types(r).includes('calcul|amortissement|281400'));
  const p2 = ['calcul|b', 'calcul|a'].map((id) => k({ id })); assert.deepEqual(R(app, cab, { causes: p2 }).causes_refusees, R(app, cab, { causes: [...p2].reverse() }).causes_refusees);
  // « double » reçu : sa jumelle n'est citée par aucune cause ; une cause calculée qui la citerait n'est pas produite
  const cab2 = [DK(['281300', 150]), ['OD', '7', '2031-12-30', ['681120', 150], ['108000', -150]]];
  r = R(app.slice(0, 2), cab2, { causes: [{ id: 'dbl', type: 'double', motif: 'motif écrit pour cet essai', lignes: ['cabinet:OD7-0', 'cabinet:OD7-1'] }] });
  assert.deepEqual(r.causes_refusees, []); assert.deepEqual(types(r), ['dbl']); assert.match(raison(r, '281300'), /cause reçue/);
});

test('rien à calculer, entrées illisibles ou exception : comparaison rendue, jamais en silence', () => {
  const app = [['x', '2031-02-01', ['606000', 5], ['512010', -5]]], cab = [['HA', '1', '2031-02-01', ['606000', 5], ['108000', -5]]];
  const r = R(app, cab); assert.deepEqual([r.causes_calculees, r.causes_non_calculees], [[], []]);
  const hostile = new Proxy([], { get() { throw new Error('hostile'); } }), h = R([D('a', '281300', 100), D('b', '281300', 50)], [DK(['281300', 150])], { dotationsEcartees: hostile });
  assert.equal(h.erreur, undefined); assert.ok(h.raisons.some((x) => x.code === 'causes-non-calculees')); assert.deepEqual(types(h), []); assert.ok(h.compteurs.sans_cause > 0);
  assert.deepEqual(causesCalculees({ an: 2031, exploitant: '108000', lignes: [], seules: new Set(), prets: null, dotationsEcartees: null }), { causes: [], non_calculees: [] });
});

test('dotations manquantes de l\'appli : écartées, refusées par le journal, achats sans ligne ; null si non comparées', () => {
  const plan = new Map([['213000', '281300'], ['214000', '281400']]), tableau = { an: 2031, lignes: [{ numero: 'a', compte: '213000' }, { numero: 'b', compte: '214000' }, { numero: 'z', compte: '219999' }], anomalies: [{ raison: 'achat-sans-ligne', compte: '214000', cle: 'k' }, { raison: 'ligne-sans-achat', numero: 'a', compte: '213000' }] };
  const f = (o = {}) => dotationsManquantes({ an: 2031, tableau, achatsLus: true, plan, refusees: [{ source: 'dotation-2031-b', raison: 'écriture mal formée' }, { source: 'regul-1', raison: 'x' }], ecartees: [{ famille: 'dotations', source: 'dotation-2031-a', montant: null, raison: 'sans montant' }, { famille: 'dotations', source: 'dotation-2031-b', montant: 0, raison: 'nulle' }, { famille: 'dotations', source: '?', montant: 4, raison: 'numéro absent' }, { famille: 'dotations', source: 'dotation-2031-z', montant: 4, raison: 'compte inconnu' }, { famille: 'interets-courus', source: 's', montant: 4, raison: 'x' }], ...o });
  assert.deepEqual(f().map((x) => x.compte28), ['281300', null, null, '281400', '281400']);
  // source en double : numéro porté par deux lignes, tous leurs comptes sont bloqués
  const deuxFois = { ...tableau, anomalies: [], lignes: [{ numero: '7', compte: '213000' }, { numero: '7', compte: '214000' }] }, e7 = [{ famille: 'dotations', source: 'dotation-2031-7', montant: 50, raison: 'source en double' }];
  assert.deepEqual(f({ tableau: deuxFois, ecartees: e7, refusees: [] }).map((x) => x.compte28), ['281300', '281400']); assert.deepEqual(f({ tableau: deuxFois, ecartees: [], refusees: [{ source: 'dotation-2031-7', raison: 'x' }] }).map((x) => x.compte28), ['281300', '281400']);
  for (const o of [{ achatsLus: false }, { tableau: null }, { tableau: { ...tableau, anomalies: null } }, { tableau: { ...tableau, an: 2030 } }, { ecartees: null }, { refusees: undefined }]) assert.equal(f(o), null);
});

test('aucun montant, bien ni compte propre à une personne dans le module', () => {
  const s = readFileSync(new URL('../compta/preuves/fec-causes.js', import.meta.url), 'utf8');
  assert.doesNotMatch(s, /\b(164[1-9]\d\d|281\d{3}|512\d{3})\b/); assert.doesNotMatch(s, /\d+[.,]\d{2}\b/);
});
