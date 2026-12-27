// Lot A77m (23/12/2026) : partage des échéances de prêt reportées (différés hors du restant dû : sous-compte 1648 du prêt), rendues
// par un crédit daté (« ECHE jjmmaaaa »), ou payées en plusieurs débits. Un test au moins par cas de docs/lancements/LOT-A77m.json.
// Tout est inventé : tableaux, montants (centimes entiers), dates, libellés, prêts « p1 / p2 » (prêt A, B, C de la fiche), bien « b1 ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { interetsTableau } from '../compta/preuves/prets-interets.js';
import { partCentimes } from '../compta/preuves/quote-part.js';
import { VERSION_JOURNAL_PRETS } from '../compta/preuves/journal-prets.js';
import { CFGC, AN, LCL, NUM, CA, APRES, J, T, ep, jambes, banque, pret, codes, solde, eu, DEJA_PARTAGES, fige } from './aide-journal-prets.js';

const req = createRequire(import.meta.url);
const Q = CFGC.quotesParts.tiers;
/** p1 avec son sous-compte des intérêts différés (inventé) et un délai de retard (inventé) */
const P1 = (o = {}) => ({ id: 'p1', bien: 'b1', comptes: ['164900'], compte_differes: '164890', delai_retard_jours: 7, ...o });
const avec = (o = {}, autres = CFGC.prets.slice(1)) => ({ cfgc: { prets: [P1(o), ...autres] } });
const liste = (j, id = 'p1') => pret(j, id).echeances_non_partagees || [];
/** refus d'ensemble : aucune écriture du prêt, raison dite */
const refuse = (j, re, id = 'p1') => { assert.equal(j.erreur, undefined); assert.equal(ep(j).filter((e) => e.lignes.some((x) => x.compte === '164900')).length, 0); assert.equal(pret(j, id).complet, false); assert.match(pret(j, id).raison, re); };

test('prêts déjà partagés : mêmes écritures, même résumé qu\'avant le lot', () => {
  const avant = JSON.parse(readFileSync(new URL('./donnees/journal-prets-fige.json', import.meta.url), 'utf8'));
  for (const [k, f] of Object.entries(DEJA_PARTAGES)) {
    const apres = JSON.parse(JSON.stringify(fige(f())));
    // lot g4-prets-1 : codes de cause ajoutés aux jambes à prouver, rien d'autre ; le fichier figé n'est jamais refait
    for (const e of apres.ecritures) for (const l of e.lignes) delete l.causes;
    // lot A26j-1 : seule différence, une fois par prêt, l'intérêt de sa première échéance, désormais à prouver
    const premieres = apres.ecritures.flatMap((/** @type {any} */ e) => e.lignes.filter((/** @type {any} */ l) => /^première échéance/.test(l.raison || '')).map((/** @type {any} */ l) => ({ l, date: e.date })));
    assert.equal(premieres.length, apres.prets.length, k); for (const { l, date } of premieres) { assert.deepEqual([l.compte, l.statut, date], ['661900', 'a-prouver', '2031-01-05'], k); Object.assign(l, { statut: 'reliee', raison: null }); }
    assert.deepEqual(apres, avant[k], k);
  }
});

test('version du partage montée', () => assert.equal(VERSION_JOURNAL_PRETS, 'journal-prets-7'));

// Prêt A : report de deux échéances, montant à payer imprimé à zéro, différés hors du restant dû, soldés le mois suivant (inventé)
const REPORT = [['2031-05-05', 1000, 100], ['2031-06-05', 0, 0, 0, 0, 98], ['2031-07-05', 0, 0, 0, 0, 195], ['2031-08-05', 1000, 291], APRES];
const DEBITS_A = [['p1', '2031-05-05', -1100], ['p1', '2031-08-05', -1291]];
test('prêt A : mois reportés = 661 contre le 1648 du prêt, sans banque ; reclassement 1648 → 164 au paiement ; 164 = capital', () => {
  const texte = LCL(100000, REPORT), j = J(DEBITS_A, [T('p1')], { p1: texte }, avec()), e = ep(j);
  assert.equal(interetsTableau(texte, 'lcl', 2031).interets, 391);
  assert.deepEqual(e.map((x) => [x.date, x.source, jambes(x)]), [
    ['2031-05-05', 'echeance|A|r1|1', [['661900', 100, 0], ['164900', 0, 100]]],
    ['2031-06-05', 'echeance-differee|p1|2031-06-05', [['661900', 98, 0], ['164890', 0, 98]]],
    ['2031-07-05', 'echeance-differee|p1|2031-07-05', [['661900', 97, 0], ['164890', 0, 97]]],
    ['2031-08-05', 'echeance|A|r1|2', [['661900', 96, 0], ['164890', 195, 0], ['164900', 0, 291]]]]);
  assert.equal(solde(j, '164890'), 0); assert.equal(solde(j, '661900'), 391); assert.equal(solde(j, '164900'), -100000 + 2000);
  assert.equal(e.some((x) => x.lignes.some((y) => y.compte === '164900') && x.source.startsWith('echeance-differee|')), false, 'jamais le 164 pour un différé');
  const p = pret(j); assert.deepEqual([p.etat, p.complet, p.interets, p.capital, p.ecart_restant_du], ['partage', true, 391, 2000, 0]); assert.equal(p.echeances_non_partagees, undefined);
  assert.equal(banque(j, 1).statut, 'reliee'); assert.equal(banque(j, 2).statut, 'reliee');
});

test('prêt A : sous-compte 1648 non déclaré, mal choisi ou en double : refus, jamais le 164', () => {
  const x = { p1: LCL(100000, REPORT) };
  refuse(J(DEBITS_A, [T('p1')], x), /différés hors du restant dû/);
  for (const c of ['164800', '164900', '165000', '1648', 164890]) refuse(J(DEBITS_A, [T('p1')], x, avec({ compte_differes: c })), /sous-compte/);
  refuse(J(DEBITS_A, [T('p1')], x, avec({}, [{ ...CFGC.prets[1], compte_differes: '164890' }])), /sous-compte/);
});

test('prêt A : capitalisation des différés dans l\'exercice toujours refusée', () => {
  const r = 100000, texte = ['MONTANT DES INTERETS CAPITALISES AU COURS DE LA FRANCHISE : EUR 0,50', `DBL 01/12/2030   0,00   0,00   0,00   0,00   0,00   ${eu(r)}   0,00   ${eu(r)}`,
    `ECH 05/04/2031   0,00   0,00   0,00   0,00   0,00   ${eu(r)}   0,00   ${eu(r)}`, `ECH 05/05/2031   0,00   0,00   0,00   0,00   0,00   ${eu(r)}   0,50   ${eu(r + 50)}`, `ECH 05/06/2031   0,00   0,00   0,00   0,00   0,00   ${eu(r + 50)}   0,00   ${eu(r + 50)}`,
    `ECH 05/01/2032   1,00   0,01   0,00   0,00   1,01   ${eu(r - 50)}   0,00   ${eu(r - 50)}`].join('\n'); // inventé
  refuse(J([], [T('p1')], { p1: texte }, avec()), /capitalis/);
});

test('prêt A : somme des charges ≠ tableau ou différés non raccordés : refus existant', () => {
  const per = [T('t1', 'lcl', { pretDe: 'p1', periode: { au: '2031-06-30' } }), T('t2', 'lcl', { pretDe: 'p1', periode: { du: '2031-07-01' } })];
  const t1 = LCL(100000, REPORT), t2 = LCL(100000, [['2031-05-05', 1000, 100], ['2031-06-05', 0, 0, 0, 0, 90], ['2031-07-05', 0, 0, 0, 0, 195], ['2031-08-05', 1000, 291], APRES]);
  refuse(J(DEBITS_A, per, { t1, t2 }, avec()), /non raccordés/);
  assert.equal(pret(J(DEBITS_A, per, { t1, t2: t1 }, avec())).complet, true);
});

test('prêt A : montant imprimé (assurance) sans débit un mois reporté : échéance à prouver, différé écrit, raison au résumé', () => {
  const t = LCL(100000, [['2031-05-05', 1000, 100], ['2031-06-05', 0, 0, 30, 0, 98], ['2031-07-05', 0, 0, 0, 0, 195], ['2031-08-05', 1000, 291], APRES]);
  const j = J(DEBITS_A, [T('p1')], { p1: t }, avec()), p = pret(j);
  assert.deepEqual([p.complet, p.echeances_non_debitees], [false, 1]); assert.deepEqual(liste(j).map((x) => x.date), ['2031-06-05']); assert.match(liste(j)[0].raison, /non nulle sans débit/);
  assert.equal(solde(j, '164890'), 0); assert.equal(solde(j, '616900'), 0); assert.equal(solde(j, '661900'), 391);
});

// Prêt B, été : débit d'assurance seule pendant le report, avec part du bien (inventé)
const ETE = [['2031-05-05', 1000, 100, 30], ['2031-06-05', 0, 0, 30, 0, 98], ['2031-07-05', 0, 0, 30, 0, 195], ['2031-08-05', 1000, 291, 30], APRES];
test('prêt B, été : assurance débitée seule ; 1648 crédité du différé ; quote-part sur le cumul ; 1648 à zéro au centime ; part privée des différés au paiement', () => {
  const l = [['p1', '2031-05-05', -1130], ['p1', '2031-06-05', -30], ['p1', '2031-07-05', -30], ['p1', '2031-08-05', -1321]];
  const sans = J(l, [T('p1')], { p1: LCL(100000, ETE) }, avec());
  assert.deepEqual(jambes(ep(sans)[1]), [['661900', 98, 0], ['616900', 30, 0], ['164890', 0, 98], ['164900', 0, 30]]);
  const j = J(l, [T('p1', 'lcl', { quotePart: 'tiers' })], { p1: LCL(100000, ETE) }, avec()), e = ep(j);
  assert.equal(e.length, 4); assert.equal(pret(j).complet, true); assert.equal(solde(j, '164890'), 0);
  const juin = e[1]; assert.equal(juin.lignes.find((x) => x.compte === '164890').credit, partCentimes(98, Q)); assert.equal(juin.lignes.find((x) => x.compte === '661900').debit, partCentimes(98, Q));
  assert.equal(juin.lignes.find((x) => x.compte === '108000').debit, 30 - partCentimes(30, Q), 'en juin, le 108 ne reçoit que la part privée de l\'assurance');
  assert.equal(juin.lignes.find((x) => x.compte === '164900').credit, 30);
  assert.equal(solde(j, '661900'), partCentimes(391, Q)); assert.equal(solde(j, '164900'), -100000 + partCentimes(2000, Q)); assert.equal(solde(j, '616900'), partCentimes(120, Q));
  assert.equal(solde(j, '108000'), 2511 - partCentimes(2000, Q) - partCentimes(391, Q) - partCentimes(120, Q));
  for (const x of e) assert.equal(x.lignes.reduce((t, y) => t + y.debit - y.credit, 0), 0);
});

test('prêt B, printemps : débits plus bas que l\'échéance imprimée : à prouver, assurance jamais déduite ; les autres partagées', () => {
  const t = LCL(100000, [['2031-03-05', 1000, 100, 30], ['2031-04-05', 1000, 99, 30], ['2031-05-05', 1000, 98, 30], APRES]);
  const j = J([['p1', '2031-03-05', -1130], ['p1', '2031-04-05', -1110], ['p1', '2031-05-05', -1120]], [T('p1')], { p1: t }, avec());
  assert.equal(ep(j).length, 1); assert.equal(solde(j, '616900'), 30); assert.equal(pret(j).echeances_non_debitees, 2);
  assert.deepEqual(liste(j), [{ date: '2031-04-05', raison: 'débit différent de l\'échéance imprimée' }, { date: '2031-05-05', raison: 'débit différent de l\'échéance imprimée' }]);
  for (const n of [2, 3]) assert.match(banque(j, n).raison, /différent/);
});

// Prêt B, remplacement par un nouveau prêt (franchise : assurance seule) puis échéance de décembre débitée et rendue (inventé)
const ANCIEN = LCL(100000, [['2031-10-05', 1000, 100], ['2031-11-05', 1000, 99], ['2031-12-05', 1000, 98], APRES]);
const NOUVEAU = NUM(98000, '2031-11-07', [['2031-12-05', 0, 0, 25], ['2032-01-05', 0, 0, 25]]);
const TB = [T('t1', 'lcl', { pretDe: 'p1', periode: { au: '2031-11-07' } }), T('t2', 'lcl-num', { pretDe: 'p1', periode: { du: '2031-11-08' } })];
const DEC = [['p1', '2031-10-05', -1100], ['p1', '2031-11-05', -1099], ['p1', '2031-12-05', -1098], ['p1', '2031-12-09', 1098, 'RBT ECHE 05122031 X9']];
test('prêt B, décembre : débit puis crédit « ECHE » apparié = paire neutre reliée ; assurance du nouveau prêt sans débit à la règle du prêt : à prouver', () => {
  const j = J(DEC, TB, { t1: ANCIEN, t2: NOUVEAU }, avec());
  assert.equal(j.erreur, undefined); assert.equal(ep(j).length, 2); assert.equal(ep(j).some((e) => e.date === '2031-12-05' || e.date === '2031-12-09'), false);
  for (const n of [3, 4]) assert.deepEqual([banque(j, n).compte, banque(j, n).statut, banque(j, n).raison], ['164900', 'reliee', null]);
  const p = pret(j); assert.deepEqual([p.complet, p.echeances_non_debitees, p.debits_autre_jour, p.echeances_peut_etre_rendues], [false, 1, 0, 0]);
  assert.deepEqual(liste(j).map((x) => x.date), ['2031-12-05']); assert.match(liste(j)[0].raison, /non nulle sans débit à la règle du prêt/);
  assert.equal(solde(j, '164900'), -100000 + 2000);
});

test('prêt B : remplacement avec différés non soldés : refus « différés non raccordés », aucun déblocage écrit', () => {
  const vieux = LCL(100000, [['2031-10-05', 1000, 100], ['2031-11-05', 0, 0, 0, 0, 99], ['2031-12-05', 1000, 98], APRES]);
  const j = J([['p1', '2031-10-05', -1100]], [T('t1', 'lcl', { pretDe: 'p1', periode: { au: '2031-11-07' } }), T('t2', 'lcl-num', { pretDe: 'p1', periode: { du: '2031-11-08' } })], { t1: vieux, t2: NUM(99000, '2031-11-07', [['2031-12-05', 0, 0, 25], ['2032-01-05', 0, 0, 25]]) }, avec());
  refuse(j, /non raccordés/);
});

test('crédit apparié : sort de creditsAProuver par son identifiant ; un crédit non prouvé du même montant fait toujours douter', () => {
  const autre = [['p2', '2031-03-05', -1098]], t2 = LCL(50000, [['2031-03-05', 1000, 98], APRES]);
  const j = J([...DEC, ...autre], [...TB, T('p2')], { t1: ANCIEN, t2: NOUVEAU, p2: t2 }, avec());
  assert.equal(pret(j, 'p2').complet, true); assert.equal(pret(j, 'p2').echeances_peut_etre_rendues, 0);
  const x = J([...autre, ['p2', '2031-03-20', 1098]], [T('p2')], { p2: t2 }, avec());
  refuse(x, /crédit sur le prêt/, 'p2');
});

test('crédits du prêt : tout autre cas = refus d\'ensemble avec la raison précise', () => {
  const x = { t1: ANCIEN, t2: NOUVEAU }, base = DEC.slice(0, 3), cr = (d, m, lib) => ['p1', d, m, lib];
  const cas = [
    [[...base, ['p1', '2031-12-05', -1098], cr('2031-12-09', 1098, 'RBT ECHE 05122031')], /deux débits du même montant/],
    [[...base, cr('2031-12-09', 1098, 'RBT ECHE 05122031'), cr('2031-12-10', 1098, 'RBT ECHE 05122031')], /deux crédits pour un seul débit/],
    [[...base, cr('2031-12-04', 1098, 'RBT ECHE 05122031')], /antérieur/],
    [[...base, cr('2031-12-05', 1098, 'RBT ECHE 05122031')], /antérieur/],
    [[...base, cr('2031-12-09', 500, 'RBT ECHE 05122031')], /même montant/],
    [[...base, cr('2031-12-09', 1098, 'RBT ECHE 05122030')], /hors de l'exercice/],
    [[...base, cr('2031-12-09', 1098, 'REMBOURSEMENT')], /sans date d'échéance lisible/],
    [[...base, cr('2031-12-09', 1098, 'RBT ECHE 05122031 A 06122031')], /sans date d'échéance lisible/]];
  for (const [l, re] of cas) { const j = J(l, TB, x, avec()); refuse(j, re); assert.match(pret(j).raison, /^crédit sur le prêt dans l'exercice/); }
  refuse(J([...base, cr('2031-12-09', 1098, 'RBT ECHE 05122031')], [T('t1', 'lcl', { pretDe: 'p1' })], { t1: ANCIEN }, avec()), /imprime du capital ou des intérêts/);
  refuse(J(DEC, TB, x, { ...avec(), classe: (i) => (i === 3 ? { statut: 'a-prouver', raison: 'x' } : null) }), /pas écrit/);
  refuse(J(DEC, TB, x, { ...avec(), classe: (i) => (i === 2 ? { statut: 'a-prouver', raison: 'x' } : null) }), /pas écrit/);
});

// Prêt C : échéance payée en trois débits (deux le jour imprimé, un « solde retard » cinq jours après) (inventé)
const JUIN = CA(100000, [['2031-05-05', 10000, 110], ['2031-06-05', 10000, 100], ['2031-07-05', 10000, 90], ['2032-01-05', 10000, 80]]);
const TROIS = [['p1', '2031-05-05', -10110], ['p1', '2031-06-05', -6000, 'ECH PRET CAPITAL 06/06/2031'], ['p1', '2031-06-05', -3000], ['p1', '2031-06-10', -1100, 'ECH PRET SOLDE RETARD PRET 0042'], ['p1', '2031-07-05', -10090]];
test('prêt C : échéance payée en plusieurs débits : partagée à la date imprimée, source = premier débit', () => {
  const j = J(TROIS, [T('p1', 'ca')], { p1: JUIN }, avec()), e = ep(j);
  assert.deepEqual(e.map((x) => [x.date, x.source]), [['2031-05-05', 'echeance|A|r1|1'], ['2031-06-05', 'echeance|A|r1|2'], ['2031-07-05', 'echeance|A|r1|5']]);
  assert.deepEqual(jambes(e[1]), [['661900', 100, 0], ['164900', 0, 100]]);
  for (const n of [2, 3, 4]) assert.equal(banque(j, n).statut, 'reliee');
  assert.deepEqual([pret(j).complet, pret(j).debits_autre_jour], [true, 0]); assert.equal(solde(j, '164900'), -100000 + 30000);
  const date = J(TROIS.map((x, i) => (i === 3 ? [...x.slice(0, 3), 'VIR 05/06/2031 PRET'] : x)), [T('p1', 'ca')], { p1: JUIN }, avec()); assert.equal(pret(date).complet, true, 'date de l\'échéance au libellé');
});

test('prêt C : pièges des débits en plusieurs fois : rien de partagé pour cette échéance, chacun garde sa raison', () => {
  const t = [T('p1', 'ca')], x = { p1: JUIN }, mod = (i, ligne) => TROIS.map((y, k) => (k === i ? ligne : y));
  const cas = [
    [mod(3, ['p1', '2031-06-10', -1105, 'SOLDE RETARD PRET']), /somme des débits/],
    [mod(3, ['p1', '2031-06-10', -1100, 'ECH PRET']), /tardif/],
    [mod(3, ['p1', '2031-06-13', -1100, 'SOLDE RETARD PRET']), /somme des débits/],
    [mod(1, ['p1', '2031-06-05', -6000, 'ECH 05/07/2031']), /autre échéance/],
    [mod(2, ['p1', '2031-06-04', -3000]), /somme des débits/]];
  for (const [l, re] of cas) {
    const j = J(l, t, x, avec()); assert.equal(ep(j).some((e) => e.date === '2031-06-05'), false); assert.equal(pret(j).complet, false);
    assert.equal(liste(j).length, 1); assert.equal(liste(j)[0].date, '2031-06-05'); assert.match(liste(j)[0].raison, re);
    assert.equal(ep(j).length, 2, 'les autres échéances partagées'); assert.equal(solde(j, '661900'), 110 + 90, 'frais jamais en intérêts');
  }
  const pasEcrite = J(TROIS, t, x, { ...avec(), classe: (i) => (i === 3 ? { statut: 'a-prouver', raison: 'x' } : null) }); assert.match(liste(pasEcrite)[0].raison, /pas écrit/);
  const sansDelai = J(TROIS, t, x, avec({ delai_retard_jours: undefined })); assert.equal(liste(sansDelai).length, 1); assert.equal(ep(sansDelai).length, 2);
  const deux = J(TROIS, t, { p1: CA(100000, [['2031-05-05', 10000, 110], ['2031-06-05', 10000, 100], ['2031-06-08', 0, 1], ['2031-07-05', 10000, 89], ['2032-01-05', 10000, 80]]) }, avec());
  assert.match(liste(deux).find((y) => y.date === '2031-06-05').raison, /deux échéances/);
});

test('prêt C : libellé d\'un autre prêt du même établissement jamais pris', () => {
  const l = TROIS.map((y, k) => (k === 3 ? ['p2', ...y.slice(1)] : y)), j = J(l, [T('p1', 'ca'), T('p2')], { p1: JUIN, p2: LCL(50000, [APRES]) }, avec());
  assert.equal(ep(j).some((e) => e.date === '2031-06-05' && e.lignes.some((x) => x.compte === '164900')), false); assert.match(liste(j)[0].raison, /somme des débits/);
});

test('prêt C, après le paiement : échéances différées à zéro sans débit = normal ; échéance non nulle sans débit à prouver', () => {
  const t = CA(100000, [['2031-06-05', 10000, 100], ['2031-07-05', 90], ['2031-08-05', 90], ['2031-09-05', 10000, 80], ['2032-01-05', 10000, 80]]);
  const j = J([['p1', '2031-06-05', -10100]], [T('p1', 'ca')], { p1: t }, avec());
  assert.deepEqual(ep(j).filter((e) => e.source.startsWith('echeance-differee|')).map((e) => jambes(e)), [[['661900', 90, 0], ['164900', 0, 90]], [['661900', 90, 0], ['164900', 0, 90]]]);
  assert.equal(ep(j).some((e) => e.lignes.some((x) => x.compte === '164890')), false, 'tableau « ca » : pas de 1648');
  assert.deepEqual(liste(j).map((x) => x.date), ['2031-09-05']); assert.equal(pret(j).echeances_non_debitees, 1);
});

test('décembre : suite de l\'échéance en janvier N+1 non lue : non débitée en entier dans l\'exercice, jamais supposée payée', () => {
  const t = CA(100000, [['2031-12-28', 10000, 100], ['2032-01-28', 10000, 90]]);
  const j = J([['p1', '2031-12-28', -6000], ['p1', '2031-12-28', -3000]], [T('p1', 'ca')], { p1: t }, avec());
  assert.equal(ep(j).length, 0); assert.match(liste(j)[0].raison, /exercice suivant non lue/);
  const sans = J([], [T('p1', 'ca')], { p1: t }, avec()); assert.match(liste(sans)[0].raison, /non débitée dans l'exercice/);
});

test('différés à cheval : ouverture exige l\'à-nouveau du 1648 du prêt au même montant ; au 31/12 le solde du 1648 reste', () => {
  const ouv = LCL(100000, [['2030-12-20', 0, 0, 0, 0, 50], ['2031-01-05', 1000, 150], APRES]), l = [['p1', '2031-01-05', -1150]];
  refuse(J(l, [T('p1')], { p1: ouv }, avec()), /différés d'ouverture sans à-nouveau/);
  const an = (m) => ({ ouvertures: [{ compte: '213000', debit: 100000 + m, credit: 0 }, { compte: '164900', debit: 0, credit: 100000 }, { compte: '164890', debit: 0, credit: m }] });
  refuse(J(l, [T('p1')], { p1: ouv }, { ...avec(), ...an(49) }), /différés d'ouverture sans à-nouveau/);
  const j = J(l, [T('p1')], { p1: ouv }, { ...avec(), ...an(50) });
  assert.deepEqual(jambes(ep(j)[0]), [['661900', 100, 0], ['164890', 50, 0], ['164900', 0, 150]]); assert.equal(solde(j, '164890'), 0); assert.equal(pret(j).interets, 100);
  refuse(J([['p1', '2031-01-05', -1100]], [T('p1')], { p1: LCL(100000, [['2031-01-05', 1000, 100], APRES]) }, { ...avec(), ...an(50) }), /à-nouveau du sous-compte/);
  const fin = J([['p1', '2031-11-05', -1100]], [T('p1')], { p1: LCL(100000, [['2031-11-05', 1000, 100], ['2031-12-05', 0, 0, 0, 0, 40], ['2032-01-05', 1000, 130]]) }, avec());
  assert.equal(solde(fin, '164890'), -40); assert.equal(pret(fin).interets, 140); assert.equal(solde(fin, '164800'), 0, 'jamais le compte des intérêts courus de fin d\'année');
});

test('configuration réelle : sous-comptes 1648 des prêts à différés, délai de retard, aucune règle de banque ajoutée ; règle comptable revue', () => {
  const c = req('../config/classement.json'), fin = req('../config/fin-lmnp.json').regularisation.comptes['1648'].compte_od;
  const d = c.prets.filter((p) => p.compte_differes);
  assert.ok(d.length >= 2); for (const p of d) { assert.match(p.compte_differes, /^1648\d+$/); assert.notEqual(p.compte_differes, fin); assert.ok(!c.prets.some((y) => (y.comptes || []).includes(p.compte_differes))); }
  assert.equal(new Set(d.map((p) => p.compte_differes)).size, d.length);
  assert.ok(c.prets.some((p) => Number.isInteger(p.delai_retard_jours) && p.delai_retard_jours > 0));
  const r = req('../config/decisions-compta.json').choix.find((x) => x.id === 'lmnp-echeance-pret');
  assert.equal(r.verdict, 'pro'); for (const m of [/1648/, /CGI art\. 39/, /BOI-BIC-CHG-50-20-20 § 1/, /PCG 2025/]) assert.match(`${r.choix} ${r.source}`, m);
});

// Corrections après relecture (lot A77m)
test('prêt A : mois mixte non débité (intérêts payés 50 + différé 48, inventé) : différé écrit au 1648 ; payé le mois suivant : 1648 soldé, charge juste', () => {
  const t = LCL(100000, [['2031-05-05', 1000, 100], ['2031-06-05', 0, 50, 0, 0, 48], ['2031-07-05', 1000, 146], APRES]); // inventé
  const j = J([['p1', '2031-05-05', -1100], ['p1', '2031-07-05', -1146]], [T('p1')], { p1: t }, avec()), e = ep(j);
  assert.deepEqual(e.map((x) => [x.date, jambes(x)]), [
    ['2031-05-05', [['661900', 100, 0], ['164900', 0, 100]]],
    ['2031-06-05', [['661900', 48, 0], ['164890', 0, 48]]],
    ['2031-07-05', [['661900', 98, 0], ['164890', 48, 0], ['164900', 0, 146]]]]);
  assert.equal(solde(j, '164890'), 0, '1648 du prêt soldé, jamais débiteur');
  assert.equal(solde(j, '661900'), 100 + 48 + 98, 'charge : intérêts payés débités + différé couru ; les 50 non débités restent à prouver');
  assert.deepEqual(liste(j).map((x) => x.date), ['2031-06-05']); assert.equal(pret(j).complet, false);
  const k = LCL(100000, [['2031-05-05', 1000, 100], ['2031-06-05', 500, 0, 0, 0, 48], ['2031-07-05', 1000, 148], APRES]); // inventé : capital + différé
  const jk = J([['p1', '2031-05-05', -1100], ['p1', '2031-07-05', -1148]], [T('p1')], { p1: k }, avec());
  assert.equal(solde(jk, '164890'), 0); assert.equal(solde(jk, '661900'), 100 + 48 + 100); assert.deepEqual(liste(jk).map((x) => x.date), ['2031-06-05']);
});

test('prêt C : débit tardif dont le libellé cite une autre échéance (« ECHE »), même d\'un exercice antérieur : refusé', () => {
  const t = [T('p1', 'ca')], x = { p1: JUIN };
  for (const lib of ['SOLDE RETARD ECHE 05052031', 'SOLDE RETARD ECHE 05062030', 'ECHE 05122030']) {
    const j = J(TROIS.map((y, k) => (k === 3 ? ['p1', '2031-06-10', -1100, lib] : y)), t, x, avec());
    assert.equal(ep(j).some((e) => e.date === '2031-06-05'), false, lib); assert.match(liste(j)[0].raison, /autre échéance/, lib);
  }
  const bon = J(TROIS.map((y, k) => (k === 3 ? ['p1', '2031-06-10', -1100, 'SOLDE RETARD ECHE 05062031'] : y)), t, x, avec());
  assert.equal(pret(bon).complet, true);
});
