// Lot prets-differes-2 (24/12/2026) : le doute « des frais peuvent être compris dans les intérêts différés » tombe seulement quand le
// tableau de la banque le prouve (compta/preuves/prets-bilan.js › differesProuves) : frais nuls imprimés, origine du stock prouvée,
// chaque hausse = restant d'avant hors différés × taux / 1200 au centime (demi-centime vers le haut), baisses d'un stock prouvé.
// Montants, dates, taux et prêts : tous inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { differesProuves, interetsDuMois, lireEcheances } from '../compta/preuves/prets-bilan.js';
import { J, T, ep, eu, m2 } from './aide-journal-prets.js';

const FRAIS = 'des frais peuvent être compris dans les intérêts différés';
/** ligne « ca » placée en colonnes (montant 70, capital 80, intérêts 90, différés 125, restant 163), taux sur la ligne (inventé) */
const place = (/** @type {string} */ type, /** @type {string} */ d, /** @type {Array<[string, number]>} */ m, taux = '1,2000') => m.reduce((l, [v, fin]) => l.padEnd(fin - v.length - 2) + '  ' + v, `${type.padEnd(33)}${d}       ${taux}`);
const jma = (/** @type {string} */ d) => d.split('-').reverse().join('/');
/** en-tête « ca » : titre, montant du prêt, frais (inventé) */
const tete = ({ titre = true, montant = 10000000, gestion = '0,0000', realisation = '0', deuxMontants = false } = {}) => [
  titre ? 'TABLEAU D\'AMORTISSEMENT DEPUIS SON ORIGINE' : 'TABLEAU D\'AMORTISSEMENT',
  `Montant ${eu(montant)} EUR`, ...(deuxMontants ? [`Montant ${eu(montant)} EUR`] : []), `Frais de gestion ${gestion} %`, `Frais réalisation différés ${realisation} EUR`];
/** lignes « ca » : ['R', date, montant] réalisation, ['D', date, différé] échéance différée, ['E', date, capital, intérêts, remboursé]
 * échéance ; restant enchaîné (inventé) */
const lignesCa = (/** @type {any[]} */ l, depart = 0) => {
  let r = depart;
  return l.map(([t, d, a, b = 0, c = 0]) => {
    if (t === 'R') { r += a; return `REALISATION                      ${jma(d)}       0,0000   ${eu(a)}   ${eu(r)}`; }
    if (t === 'D') { r += a; return place('ECHEANCE DIFFEREE', jma(d), [[eu(a), 125], [eu(r), 163]]); }
    r -= a + c; return place('ECHEANCE', jma(d), [[eu(a + b), 70], [eu(a), 80], [eu(b), 90], [eu(r), 163]]);
  });
};
// prêt de 100 000,00 à 1,2 % : 99 000,00 de capital pendant la pause = 99,00 de différé par mois // inventé
const PAUSE = [['R', '2030-12-01', 10000000], ['E', '2031-01-05', 100000, 10000], ['D', '2031-02-05', 9900], ['D', '2031-03-05', 9900],
  ['E', '2031-04-05', 100000, 29700, 19800], ['E', '2031-05-05', 100000, 9800], ['E', '2032-01-05', 100000, 9000]];
const ca = (/** @type {any} */ o = {}, l = PAUSE) => [...tete(o), ...lignesCa(l)].join('\n');

test('formule : demi-centime vers le haut, en entiers', () => {
  assert.equal(interetsDuMois(9900000, 1200000), 9900); // inventé
  assert.equal(interetsDuMois(1050, 1200000), 1); // 1,05 €, 1,05 / 100 = 0,0105 € : 1 centime (inventé)
  assert.equal(interetsDuMois(125, 12000000), 1); // 125 × 12 / 1200 = 1,25 centime : 1 (inventé)
  assert.equal(interetsDuMois(50, 12000000), 1); // 0,5 centime : demi vers le haut = 1 (inventé)
  assert.equal(interetsDuMois(49, 12000000), 0); // 0,49 centime : 0 (inventé)
});

test('CA : origine par réalisation, différés égaux à la formule, remboursement : toutes les variations prouvées', () => {
  const t = ca();
  assert.equal(/** @type {any} */ (lireEcheances(t, 'ca')).ok, true);
  assert.deepEqual([...differesProuves(t, 'ca')], ['2031-01-05', '2031-02-05', '2031-03-05', '2031-04-05', '2031-05-05', '2032-01-05']);
});

test('journal : doute « frais » levé sur la pause prouvée, gardé si le tableau imprime des frais ; montants identiques', () => {
  const banque = [['p1', '2031-01-05', -110000], ['p1', '2031-04-05', -129700], ['p1', '2031-05-05', -109800]];
  const prouve = J(banque, [T('p1', 'ca')], { p1: ca() }), frais = J(banque, [T('p1', 'ca')], { p1: ca({ gestion: '0,1000' }) });
  const raisons = (/** @type {any} */ j) => ep(j).flatMap((/** @type {any} */ e) => e.lignes.filter((/** @type {any} */ x) => x.compte === '661900').map((/** @type {any} */ x) => [e.date, String(x.raison || '').includes(FRAIS)]));
  assert.deepEqual(raisons(prouve), [['2031-01-05', false], ['2031-02-05', false], ['2031-03-05', false], ['2031-04-05', false], ['2031-05-05', false]]);
  assert.deepEqual(raisons(frais).filter(([, f]) => f).map(([d]) => d), ['2031-02-05', '2031-03-05', '2031-04-05']);
  const montants = (/** @type {any} */ j) => ep(j).map((/** @type {any} */ e) => [e.date, e.source, e.lignes.map((/** @type {any} */ x) => [x.compte, x.debit, x.credit])]);
  assert.deepEqual(montants(prouve), montants(frais));
});

test('CA : en-tête de frais absent ou non nul, titre « depuis son origine » absent, montant imprimé deux fois : rien de prouvé', () => {
  for (const o of [{ gestion: '0,0500' }, { realisation: '150' }, { titre: false }, { deuxMontants: true }]) assert.equal(differesProuves(ca(o), 'ca').size, 0, JSON.stringify(o));
  assert.equal(differesProuves(lignesCa(PAUSE).join('\n'), 'ca').size, 0); // aucun en-tête
});

test('CA : origine par une 1re échéance sans capital au restant égal au montant imprimé ; sinon aucun stock nul supposé', () => {
  // 1re ligne : intérêts seuls (franchise), restant = 100 000,00 = montant imprimé // inventé
  const l = [['E', '2030-12-05', 0, 10000], ['D', '2031-02-05', 10000], ['E', '2031-03-05', 100000, 20000, 10000], ['E', '2032-01-05', 100000, 9900]];
  const t = (/** @type {number} */ montant) => [...tete({ montant }), ...lignesCa(l, 10000000)].join('\n');
  assert.deepEqual([...differesProuves(t(10000000), 'ca')], ['2030-12-05', '2031-02-05', '2031-03-05', '2032-01-05']);
  // montant imprimé différent du restant de la 1re ligne : origine non prouvée, hausse ET baisse gardent le doute (inventé)
  assert.equal(differesProuves(t(12000000), 'ca').size, 0);
});

test('CA : un différé hors formule garde le doute jusqu\'au retour du stock à zéro, années d\'avant comprises', () => {
  // 2030 : différé de 99,01 au lieu de 99,00 (hors formule), remboursé en 2031 ; nouvelle pause prouvée ensuite (inventé)
  const l = [['R', '2029-12-01', 10000000], ['E', '2030-01-05', 100000, 10000], ['D', '2030-02-05', 9901], ['E', '2030-03-05', 100000, 9900], ['E', '2031-01-05', 100000, 19801, 9901],
    ['D', '2031-02-05', 9700], ['E', '2031-03-05', 100000, 19400, 9700]];
  const p = differesProuves([...tete(), ...lignesCa(l)].join('\n'), 'ca');
  assert.equal(p.has('2030-02-05'), false); assert.equal(p.has('2030-03-05'), false);
  assert.equal(p.has('2031-01-05'), false, 'baisse dans l\'exercice d\'un stock né d\'une hausse non prouvée l\'année d\'avant');
  assert.equal(p.has('2031-02-05'), true, 'stock revenu à zéro : la pause suivante est prouvée');
  assert.equal(p.has('2031-03-05'), true);
});

test('CA : déblocage pendant que des différés sont dus : doute jusqu\'au retour à zéro', () => {
  const l = [['R', '2030-12-01', 10000000], ['E', '2031-01-05', 100000, 10000], ['D', '2031-02-05', 9900], ['R', '2031-02-20', 500000], ['E', '2031-03-05', 100000, 20300, 9900], ['D', '2031-04-05', 10300]];
  const p = differesProuves([...tete(), ...lignesCa(l)].join('\n'), 'ca');
  assert.equal(p.has('2031-02-05'), true); assert.equal(p.has('2031-03-05'), false);
  assert.equal(p.has('2031-04-05'), true, 'après le retour à zéro, la formule joue de nouveau'); // 103 000,00 × 1,2 % / 12 = 103,00 // inventé
});

test('CA : différé nouveau sur une ligne ECHEANCE : prouvé si intérêts du mois (exigibles − remboursés + différé nouveau) = formule, sinon doute', () => {
  const base = [...tete(), `REALISATION                      01/12/2030       0,0000   ${eu(10000000)}   ${eu(10000000)}`,
    place('ECHEANCE', '05/01/2031', [['1 100,00', 70], ['1 000,00', 80], ['100,00', 90], ['99 000,00', 163]]), // inventé
    place('ECHEANCE DIFFEREE', '05/02/2031', [['99,00', 125], ['99 099,00', 163]])]; // inventé
  // 05/03 : montant 99,00 = intérêts exigibles (différé de février remboursé), différé nouveau 99,00 (colonne des différés) (inventé)
  const juste = [...base, place('ECHEANCE', '05/03/2031', [['99,00', 70], ['99,00', 90], ['99,00', 125], ['99 099,00', 163]])].join('\n'); // inventé
  const faux = [...base, place('ECHEANCE', '05/03/2031', [['99,00', 70], ['99,00', 90], ['98,00', 125], ['99 098,00', 163]])].join('\n'); // inventé
  const r = /** @type {any} */ (lireEcheances(juste, 'ca'));
  assert.equal(r.ok, true, r.raison); assert.deepEqual([r.details[2].nouveau, r.details[2].rembourse], [9900, 9900]);
  assert.equal(differesProuves(juste, 'ca').has('2031-03-05'), true);
  // 99,00 exigibles − 99,00 remboursés + 98,00 différés = 98,00 ≠ 99,00 du mois : le différé nouveau n'est pas prouvé, même à net presque nul (inventé)
  assert.equal(/** @type {any} */ (lireEcheances(faux, 'ca')).ok, true);
  assert.equal(differesProuves(faux, 'ca').has('2031-03-05'), false);
});

// « lcl » : [date, capital, intérêts, assurance, frais, différés] ; DBL initial à différés 0 ; prêt de 100 000,00 à 1,2 % // inventé
const lcl = (/** @type {string[]} */ entete, /** @type {any[]} */ ech) => {
  let r = 10000000;
  return [...entete, `DBL 01/12/2030   0,00   0,00   0,00   0,00   0,00   ${eu(r)}   0,00   ${eu(r)}`, ...ech.map(([d, k, i, a, f, x]) => { r -= k; return `ECH ${jma(d)}   ${[k, i, a, f, k + i + a + f, r, x, r + x].map(eu).join('   ')}`; })].join('\n');
};
const PAUSE_LCL = [['2031-01-05', 100000, 10000, 500, 0, 0], ['2031-02-05', 0, 0, 500, 0, 9900], ['2031-03-05', 0, 0, 500, 0, 19800], ['2031-04-05', 80200, 29700, 500, 0, 0]];

test('LCL : taux de la liste fermée, différés égaux à la formule, rattrapage : prouvés ; autres taux ou périodes : rien', () => {
  assert.deepEqual([...differesProuves(lcl(['Taux d\'intérêt : 1,200000'], PAUSE_LCL), 'lcl')], ['2031-01-05', '2031-02-05', '2031-03-05', '2031-04-05']);
  assert.equal(differesProuves(lcl(['TAUX DEBITEUR EN COURS : 1,200000 %', 'AMORTISSEMENT   300   MENSUELLE   1,200000 %'], PAUSE_LCL), 'lcl').size, 4);
  for (const e of [['TAUX DEBITEUR EN COURS : 1,200000 %', 'AMORTISSEMENT   300   MENSUELLE   1,300000 %'], ['Taux d\'intérêt : 1,200000', 'TAUX DEBITEUR EN COURS : 1,300000 %'], ['TAEG : 1,200000 %'], []]) {
    assert.equal(differesProuves(lcl(e, PAUSE_LCL), 'lcl').size, 0, JSON.stringify(e));
  }
});

test('LCL : hausse avec intérêts payés le même mois, ou hors formule : doute jusqu\'au retour à zéro', () => {
  const autre = [['2031-01-05', 100000, 10000, 500, 0, 0], ['2031-02-05', 0, 100, 500, 0, 9900], ['2031-03-05', 0, 0, 500, 0, 19800], ['2031-04-05', 80200, 29700, 500, 0, 0], ['2031-05-05', 0, 0, 500, 0, 9820]];
  const p = differesProuves(lcl(['Taux d\'intérêt : 1,200000'], autre), 'lcl');
  assert.deepEqual(['2031-02-05', '2031-03-05', '2031-04-05'].map((d) => p.has(d)), [false, false, false]);
  assert.equal(p.has('2031-05-05'), true, 'après le retour à zéro'); // 98 198,00 × 1,2 % / 12 = 98,198 : 98,20 // inventé
  const hors = [['2031-01-05', 100000, 10000, 500, 0, 0], ['2031-02-05', 0, 0, 500, 0, 9901]];
  assert.equal(differesProuves(lcl(['Taux d\'intérêt : 1,200000'], hors), 'lcl').has('2031-02-05'), false);
});

test('autres lecteurs, tableau illisible : rien de prouvé', () => {
  assert.equal(differesProuves(ca(), 'lcl-num').size, 0);
  assert.equal(differesProuves('ECHEANCE 05/01/2031 1,2000   1,00   2,00   3,00', 'ca').size, 0);
  assert.equal(m2(5), '05');
});

test('remboursement : des frais ajoutés à la ligne qui rembourse les différés gardent le doute (CA et LCL)', () => {
  // CA : 5,00 de plus dans les intérêts exigibles de la ligne de remboursement (inventé)
  const l = [['R', '2030-12-01', 10000000], ['E', '2031-01-05', 100000, 10000], ['D', '2031-02-05', 9900], ['D', '2031-03-05', 9900], ['E', '2031-04-05', 100000, 30200, 19800]];
  const p = differesProuves([...tete(), ...lignesCa(l)].join('\n'), 'ca');
  assert.equal(p.has('2031-03-05'), true); assert.equal(p.has('2031-04-05'), false);
  // LCL : rattrapage avec 5,00 d'intérêts en plus (inventé)
  const e = [['2031-01-05', 100000, 10000, 500, 0, 0], ['2031-02-05', 0, 0, 500, 0, 9900], ['2031-03-05', 0, 0, 500, 0, 19800], ['2031-04-05', 80200, 30200, 500, 0, 0]];
  const q = differesProuves(lcl(['Taux d\'intérêt : 1,200000'], e), 'lcl');
  assert.equal(q.has('2031-03-05'), true); assert.equal(q.has('2031-04-05'), false);
});

test('LCL : 1re ligne lue avec des différés déjà dus (ni DBL ni zéro imprimé avant) : doute jusqu\'au retour à zéro', () => {
  const t = ['Taux d\'intérêt : 1,200000', ...[['2031-02-05', 0, 0, 500, 0, 9900], ['2031-03-05', 0, 0, 500, 0, 19800], ['2031-04-05', 80200, 29700, 500, 0, 0], ['2031-05-05', 0, 0, 500, 0, 9820]]
    .map(([d, k, i, a, f, x], n) => { const r = 9900000 - (n >= 2 ? 80200 : 0); return `ECH ${d.split('-').reverse().join('/')}   ${[k, i, a, f, k + i + a + f, r, x, r + x].map(eu).join('   ')}`; })].join('\n');
  const p = differesProuves(t, 'lcl');
  assert.deepEqual(['2031-02-05', '2031-03-05', '2031-04-05', '2031-05-05'].map((d) => p.has(d)), [false, false, false, true]);
});
