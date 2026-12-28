// Lot chelsy-c1 (28/12/2026, fiche docs/lancements/LOT-chelsy-c1.json, avis avant code « pro ») : sous-points de l'étape 79 sans test
// sur main avant ce lot. (a′) aucun compte 445 au journal de l'entité non assujettie (choix chelsy-sans-tva), réglage sans ventes ni
// factures à recevoir avec TVA ; (c′) aucune écriture d'IS en C1 ; (d′) virement interne non soldé = contrôles faux et lignes listées ;
// compte de solde nul qui porte des lignes « à prouver » = compte, case et cases du résultat « à prouver » ; (b′) FEC de N-1 qui porte
// l'écriture de détermination du résultat : résultat repris une seule fois. Réglage réel de l'entité lu dans la config ; montants, dates,
// libellés inventés : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe, aNouveauxDuFec, controleResultatN1 } from '../compta/faits/journal.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { classer } from '../compta/preuves/classement.js';
import { jugerBanqueEntite, reglesDe } from '../compta/faits/banque-entite.js';
import { contratDuJeu } from '../compta/preuves/contrat-loyer.js';
import { jugerLignes } from '../compta/preuves/verdicts.js';
import { VERSION_CONVENTION_LOYER } from '../compta/faits/convention-loyer.js';

const BRUT = JSON.parse(fs.readFileSync('config/journal-entites.json', 'utf8')).entites.CHELSY;
const CFG = { ...journalDe('CHELSY'), arretes: false };
const AN = 2029;
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const lc = (/** @type {string} */ id, /** @type {string} */ compte, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle, /** @type {string | null} */ regle, statut = 'a-prouver') => [id, compte, date, montant, libelle, regle, null, null, statut, statut === 'reliee' ? null : 'r', null];
const CL = (/** @type {any[][]} */ l) => ({ colonnes: COL, compteurs: { lignes: l.length }, lignes: l });
// charges payées par la banque : loyer, frais, fournisseur, impôt ; virement interne relié des deux côtés ; intérêts
const LIGNES = [
  lc('a1', 'chelsy-ca-courant', `${AN}-02-10`, -10000, '10.02 Virement Web X | Lyr Msel', 'chelsy-loyer-bureau'), // inventé
  lc('a2', 'chelsy-ca-courant', `${AN}-03-01`, -50000, '01.03 Virement Web Chelsy Invest', 'chelsy-interne', 'reliee'), // inventé
  lc('a3', 'chelsy-ca-excedent', `${AN}-03-01`, 50000, '01.03 Virement De Chelsy Invest', 'chelsy-interne', 'reliee'), // inventé
  lc('a4', 'chelsy-ca-courant', `${AN}-04-05`, -1200, '05.04 Virement Web Capex Facture', 'chelsy-fournisseurs'), // inventé
  lc('a5', 'chelsy-ca-courant', `${AN}-04-30`, -350, '30.04 Frais Tenue De Compte', 'chelsy-frais-banque'), // inventé
  lc('a6', 'chelsy-ca-courant', `${AN}-06-15`, -2000, '15.06 Prlv Dgfip Impot', 'chelsy-impots'), // inventé
  lc('a7', 'chelsy-ca-excedent', `${AN}-05-01`, 300, '01.05 Intérêts Du Trimestre 1', 'chelsy-interets')]; // inventé
const fecL = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, aux = /** @type {string | null} */ (null)) => ({ compte_fec: compte, date: `${AN - 1}-12-31`, libelle_imprime: 'x', journal_fec: 'AN', champs: { debit, credit, aux_num: aux, aux_lib: null } });
const FEC = [fecL('512000', 100000, 0), fecL('512100', 20000, 0), fecL('401', 0, 1200, 'FCAPEX'), fecL('101300', 0, 118800)]; // inventé
const run = (/** @type {any[][]} */ lignes = LIGNES) => journalEntite({ an: AN, cfg: CFG, classement: CL(lignes), fec: FEC, releves: null, suivants: [], fiches: [], dat: null, gl: null });

/** Lignes d'un journal portées à un compte 445 (TVA) : la liste doit rester vide pour une entité non assujettie. @param {any} j */
const lignes445 = (j) => j.ecritures.flatMap((/** @type {any} */ e) => e.lignes.filter((/** @type {any} */ y) => /^445/.test(String(y.compte))).map((/** @type {any} */ y) => `${e.num || e.source} ${y.compte}`));

test('C1-TVA-1 (bloquant, choix chelsy-sans-tva) : aucun compte 445 au journal Chelsy construit depuis la config réelle ; charges payées en banque au montant entier (T.T.C.)', () => {
  const j = run().journal;
  assert.ok(j.ecritures.length >= LIGNES.length, 'journal construit');
  assert.deepEqual(lignes445(j), []);
  assert.deepEqual(Object.keys(j.balance).filter((c) => /^445/.test(c)), []);
  // charge T.T.C. : la charge reçoit le montant entier de la ligne de banque, aucune part de taxe séparée
  for (const [id, n] of [['a1', 10000], ['a5', 350]]) { // inventé
    const e = j.ecritures.find((/** @type {any} */ x) => x.source === id);
    assert.equal(e.lignes.length, 2, `${id} : deux jambes seulement`);
    assert.equal(e.lignes.filter((/** @type {any} */ y) => /^6/.test(y.compte)).reduce((/** @type {number} */ s, /** @type {any} */ y) => s + y.debit, 0), n, id);
  }
});

test('C1-TVA-2 (bloquant) : réglage réel de l\'entité sans ventes, sans factures à recevoir avec TVA, sans aucun compte 445 ; le contrôle mord sur un journal inventé qui en porte un', () => {
  for (const k of ['ventes', 'fnp_tva']) { assert.equal(Object.hasOwn(BRUT, k), false, k); assert.equal(Object.hasOwn(CFG, k), false, k); }
  assert.deepEqual(JSON.stringify(BRUT).match(/"445\d*"/g) || [], [], 'aucun compte 445 dans le réglage de l\'entité');
  const j = run().journal;
  const faux = { ...j, ecritures: [...j.ecritures, { num: 'OD-999999', source: 'essai-tva', lignes: [{ compte: '622600', debit: 1000, credit: 0 }, { compte: '445660', debit: 200, credit: 0 }, { compte: '401000', debit: 0, credit: 1200 }] }] }; // inventé
  assert.deepEqual(lignes445(faux), ['OD-999999 445660']);
});

test('C1-IS-0 (c′) : aucune écriture d\'impôt sur les sociétés ni de réduction en C1 : aucune ligne 695 ou 699, impôt payé en banque contre la seule dette 444', () => {
  const j = run().journal;
  assert.deepEqual(j.ecritures.flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ y) => /^69[59]/.test(String(y.compte))), []);
  const is = j.ecritures.find((/** @type {any} */ x) => x.source === 'a6');
  assert.deepEqual(is.lignes.map((/** @type {any} */ y) => y.compte).sort(), [BRUT.comptes['chelsy-ca-courant'], BRUT.od.is.compte].sort());
});

test('C1-512-1 (choix chelsy-banques-512) : un compte bancaire = une subdivision distincte de 512 et un journal à lui ; courant 512000 (BQ1), excédent 512100 (BQ2), jamais compensés', () => {
  const ids = Object.keys(BRUT.comptes), nums = ids.map((k) => BRUT.comptes[k]);
  assert.ok(nums.every((n) => /^512\d{3}$/.test(n)), nums.join(' '));
  assert.equal(new Set(nums).size, nums.length, 'une subdivision par compte bancaire');
  assert.deepEqual([BRUT.comptes['chelsy-ca-courant'], BRUT.comptes['chelsy-ca-excedent']], ['512000', '512100']);
  assert.deepEqual([BRUT.journaux['chelsy-ca-courant'].code, BRUT.journaux['chelsy-ca-excedent'].code], ['BQ1', 'BQ2']);
  const j = run().journal;
  // à-nouveau, virement interne et intérêts : chaque compte garde son solde propre
  assert.equal(j.balance['512000'].solde, 100000 - 10000 - 50000 - 1200 - 350 - 2000); // inventé
  assert.equal(j.balance['512100'].solde, 20000 + 50000 + 300); // inventé
});

test('C1-580-1 (d′) : virement sans ligne inverse dans l\'exercice : 580 non soldé, contrôles faux, la ligne est listée « à prouver », jamais soldée à la main', () => {
  const ok = run().journal;
  assert.equal(BRUT.virement_interne, '580000');
  assert.deepEqual(ok.ecritures.filter((/** @type {any} */ e) => e.source === 'a2' || e.source === 'a3').map((/** @type {any} */ e) => [e.journal, e.lignes[1].compte, e.lignes[1].statut]), [['BQ1', '580000', 'reliee'], ['BQ2', '580000', 'reliee']]);
  assert.equal(ok.controles.virement_interne_solde, 0);
  // moitié du virement passée l'année suivante : seule la sortie du compte courant est de l'exercice, non reliée
  const seule = LIGNES.filter((l) => l[0] !== 'a3').map((l) => (l[0] === 'a2' ? lc('a2', 'chelsy-ca-courant', `${AN}-12-31`, -50000, '31.12 Virement Web Chelsy Invest', 'chelsy-interne') : l)); // inventé
  const j = run(seule).journal;
  assert.equal(j.controles.virement_interne_solde, 50000); // inventé
  assert.equal(j.controles.ok, false);
  assert.equal(j.balance[BRUT.virement_interne].statut, 'a-prouver');
  assert.ok(j.controles.a_prouver.some((/** @type {any} */ x) => x.source === 'a2' && x.compte === BRUT.virement_interne), JSON.stringify(j.controles.a_prouver));
  assert.equal(j.ecritures.filter((/** @type {any} */ e) => e.lignes.some((/** @type {any} */ y) => y.compte === BRUT.virement_interne)).length, 1, 'aucune écriture qui solde le 580');
});

test('C1-NUL-1 (d′) : compte de solde nul qui porte des lignes « à prouver » : compte « à prouver » au journal, sa case, ses totaux et les cases du résultat « à prouver » en 38', () => {
  const compte = BRUT.contreparties['chelsy-loyer-bureau'];
  // un loyer payé puis remboursé le même mois : solde nul, deux lignes « à prouver »
  const nul = [lc('n1', 'chelsy-ca-courant', `${AN}-09-10`, -7000, '10.09 Virement Web X | Lyr Msel', 'chelsy-loyer-bureau'), lc('n2', 'chelsy-ca-courant', `${AN}-09-20`, 7000, '20.09 Remboursement Lyr Msel', 'chelsy-loyer-bureau')]; // inventé
  const sans = LIGNES.filter((l) => l[0] !== 'a1');
  const j0 = run(sans).journal, j1 = run([...sans, ...nul]).journal;
  assert.equal(j0.balance[compte], undefined, 'compte absent sans les deux lignes');
  assert.equal(j1.balance[compte].solde, 0);
  assert.equal(j1.balance[compte].statut, 'a-prouver');
  assert.equal(j1.balance[compte].a_prouver, 2);
  const cases = (/** @type {any} */ j) => casesEntite({ an: AN, cfg: CFG, journal: j, liasse: null, regles: LIASSE_IS }).cases;
  const c0 = cases(j0), c1 = cases(j1);
  const propre = (/** @type {any} */ c) => Object.keys(c).filter((id) => String(c[id].raison || '').includes(`compte ${compte} à prouver`));
  assert.deepEqual(propre(c0), []);
  const [k] = propre(c1);
  assert.ok(k && c1[k].statut === 'a-prouver', `case du compte de solde nul : ${propre(c1).join(' ')}`);
  // totaux qui lisent la case, puis cases du résultat (résultat comptable, résultat fiscal, bilan) et 2065 : « à prouver »
  const tot = Object.keys(c1).filter((id) => c1[id].statut === 'a-prouver' && String(c1[id].raison).includes(`dépend de ${k} à prouver`));
  assert.ok(tot.length >= 1, `totaux de ${k}`);
  assert.ok(tot.some((t) => String(c1['2033-B|310'].raison).includes(`dépend de ${t} à prouver`)), c1['2033-B|310'].raison);
  for (const id of ['2033-B|310', '2033-B|312', '2033-B|352', '2033-A|136']) assert.equal(c1[id].statut, 'a-prouver', id);
  for (const id of Object.keys(c1).filter((x) => x.startsWith('2065|'))) assert.equal(c1[id].statut, 'a-prouver', id);
});

test('C1-AN-12 (b′) : FEC de N-1 avec l\'écriture de détermination du résultat : 12x repris du FEC, aucun second résultat calculé', () => {
  const f = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte_fec: compte, champs: { debit, credit, aux_num: null, aux_lib: null } });
  // exercice : produit 900, charge 300 ; détermination : 7 et 6 soldés contre 120 (bénéfice 600)
  const fec = [f('512000', 160000, 0), f('101300', 0, 100000), f('706000', 0, 90000), f('613200', 30000, 0), f('706000', 90000, 0), f('613200', 0, 30000), f('120000', 0, 60000)]; // inventé
  const an = aNouveauxDuFec(fec);
  assert.deepEqual(an.map((x) => [x.compte, x.debit, x.credit, x.resultat_n1 || false]), [['101300', 0, 100000, false], ['120000', 0, 60000, false], ['512000', 160000, 0, false]]); // inventé
  assert.equal(an.reduce((s, x) => s + x.debit - x.credit, 0), 0);
  // sans l'écriture de détermination : résultat Σ7 − Σ6 au 120, marqué resultat_n1
  const sansDet = aNouveauxDuFec(fec.slice(0, 4));
  assert.deepEqual(sansDet.filter((x) => x.resultat_n1).map((x) => [x.compte, x.credit]), [['120000', 60000]]); // inventé
});

// (b′) contrôle « Σ classe 7 − Σ classe 6 = solde 12x, calculé hors de l'écriture de détermination du résultat (repérée par son compte 12x) »
// sur le FEC de N-1 : booléen + écart en centimes dans les contrôles, jamais bloquant, aucun chiffre du journal changé.
const fd = (/** @type {string} */ jl, /** @type {string | null} */ num, /** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte_fec: compte, journal_fec: jl, date: `${AN - 1}-12-31`, libelle_imprime: 'x', champs: { debit, credit, aux_num: null, aux_lib: null, ecriture_num: num } });
// exercice N-1 : produit 900, charge 300 (bénéfice 600) ; banque et capital pour équilibrer
const EXO = [fd('AN', '1', '512000', 100000, 0), fd('AN', '1', '101300', 0, 100000), fd('VE', '2', '706000', 0, 90000), fd('VE', '2', '512000', 90000, 0), fd('AC', '3', '613200', 30000, 0), fd('AC', '3', '512000', 0, 30000)]; // inventé
const DET = (/** @type {number} */ r12) => [fd('CL', '9', '706000', 90000, 0), fd('CL', '9', '613200', 0, 30000), fd('CL', '9', r12 >= 0 ? '120000' : '129000', r12 < 0 ? -r12 : 0, r12 > 0 ? r12 : 0), ...(r12 !== 60000 ? [fd('CL', '9', '108000', r12 - 60000 > 0 ? r12 - 60000 : 0, 60000 - r12 > 0 ? 60000 - r12 : 0)] : [])]; // inventé
const vue = (/** @type {any} */ k) => [k.determination, k.resultat_calcule, k.resultat_lu, k.ecart, k.egal, k.statut];

test('C1-AN-13 (b′) : bénéfice avec écriture de détermination : Σ7 − Σ6 hors de cette écriture = 12x lu, écart 0', () => {
  const k = controleResultatN1([...EXO, ...DET(60000)]);
  assert.deepEqual(vue(k), [true, 60000, 60000, 0, true, 'prouve']); // inventé
  assert.deepEqual(k.ecritures, ['CL|9']);
  // l'écriture de détermination est exclue : comptée, le calcul donnerait 0
  assert.notEqual(k.resultat_calcule, 0);
});

test('C1-AN-14 (b′) : perte avec écriture de détermination au 129 : écart 0 ; 12x différent du calcul = écart en centimes, « à prouver »', () => {
  const perte = [fd('VE', '2', '706000', 0, 10000), fd('VE', '2', '512000', 10000, 0), fd('AC', '3', '613200', 30000, 0), fd('AC', '3', '512000', 0, 30000), // inventé
    fd('CL', '9', '706000', 10000, 0), fd('CL', '9', '613200', 0, 30000), fd('CL', '9', '129000', 20000, 0)]; // inventé
  assert.deepEqual(vue(controleResultatN1(perte)), [true, -20000, -20000, 0, true, 'prouve']); // inventé
  const k = controleResultatN1([...EXO, ...DET(59000)]); // inventé
  assert.deepEqual(vue(k), [true, 60000, 59000, 1000, false, 'a-prouver']); // inventé
  assert.match(k.raison, /Σ7 − Σ6/);
});

test('C1-AN-15 (b′) : sans écriture de détermination (12x seulement repris du bilan) ou sans aucun 12x : rien à comparer, « sans-objet »', () => {
  // 120 ancien à l'ouverture de N-1 (écriture AN sans classe 6 ni 7) : pas une écriture de détermination
  const ancien = [...EXO, fd('AN', '1', '120000', 0, 5000), fd('AN', '1', '512000', 5000, 0)]; // inventé
  // relecture FAIBLE : rien à comparer = aucun résultat calculé rendu (null, jamais un 0 ou un Σ7 − Σ6 qui pourrait être affiché)
  assert.deepEqual(vue(controleResultatN1(ancien)), [false, null, null, null, null, 'sans-objet']);
  assert.deepEqual(vue(controleResultatN1(EXO)), [false, null, null, null, null, 'sans-objet']);
  assert.deepEqual(vue(controleResultatN1([])), [false, null, null, null, null, 'sans-objet']);
  // affectation du résultat (12x contre 10x/11x/457, sans 6 ni 7) : pas une clôture, toujours « sans-objet »
  const affecte = [...EXO, fd('OD', '5', '120000', 5000, 0), fd('OD', '5', '106800', 0, 5000)]; // inventé
  assert.deepEqual(vue(controleResultatN1(affecte)), [false, null, null, null, null, 'sans-objet']);
});

test('C1-AN-15b (b′, relecture MOYEN 2) : clôture en deux temps (6 et 7 soldés contre un 89x, puis 89x contre 12x) : détermination non repérée, « à prouver », aucun résultat calculé', () => {
  const deuxTemps = (/** @type {number} */ r12) => [...EXO, fd('CL', '9', '706000', 90000, 0), fd('CL', '9', '613200', 0, 30000), fd('CL', '9', '891000', 0, 60000), // inventé
    fd('CL', '10', '891000', 60000, 0), fd('CL', '10', '120000', 0, r12), ...(r12 !== 60000 ? [fd('CL', '10', '108000', 0, 60000 - r12)] : [])]; // inventé
  for (const r12 of [60000, 55000]) { // inventé : 120 juste, puis 120 faux
    const k = controleResultatN1(deuxTemps(r12));
    assert.deepEqual(vue(k), [false, null, null, null, null, 'a-prouver'], String(r12));
    assert.match(k.raison, /écriture de détermination non repérée \(clôture en deux temps\)/);
  }
  // 6 et 7 soldés sans 89x (autre compte de passage) : Σ7 − Σ6 = 0 avec un 12x mouvementé hors à-nouveau : « à prouver », jamais « sans-objet »
  const autre = [...EXO, fd('CL', '9', '706000', 90000, 0), fd('CL', '9', '613200', 0, 30000), fd('CL', '9', '471000', 0, 60000), fd('CL', '10', '471000', 60000, 0), fd('CL', '10', '120000', 0, 55000), fd('CL', '10', '108000', 0, 5000)]; // inventé
  const a = controleResultatN1(autre);
  assert.deepEqual(vue(a), [false, null, null, null, null, 'a-prouver']);
  assert.match(a.raison, /clôture en deux temps/);
});

test('C1-AN-16 (b′) : compte 6 ou 7 « à prouver », montant illisible ou ligne 12x sans n° d\'écriture : contrôle « à prouver » avec sa raison', () => {
  const k = controleResultatN1([...EXO, ...DET(60000)], { aProuver: ['613200'] });
  assert.deepEqual(vue(k), [true, 60000, 60000, 0, true, 'a-prouver']); // inventé
  assert.match(k.raison, /613200/);
  // compte de l'appli (reprise) déclaré à prouver : retrouvé sous son numéro du FEC
  assert.equal(controleResultatN1([...EXO, ...DET(60000)], { aProuver: ['613000'], reprise: { '613200': '613000' } }).statut, 'a-prouver');
  const ill = controleResultatN1([...EXO, ...DET(60000), fd('AC', '4', '625100', 12.5, 0)]); // inventé
  assert.deepEqual([ill.ecart, ill.egal, ill.statut], [null, null, 'a-prouver']);
  const sansNum = controleResultatN1([...EXO, fd('CL', null, '120000', 0, 60000)]); // inventé
  assert.equal(sansNum.statut, 'a-prouver');
  assert.match(sansNum.raison, /n° d'écriture/);
  assert.match(controleResultatN1(EXO, { douteux: ['résultat de N-1 non repris'] }).raison, /non repris/);
});

test('C1-AN-17 (b′) : journal de l\'entité : contrôle rangé dans controles.resultat_n1, jamais bloquant, aucun chiffre changé', () => {
  const avec = (/** @type {any[]} */ fec) => journalEntite({ an: AN, cfg: CFG, classement: CL(LIGNES), fec, releves: null, suivants: [], fiches: [], dat: null, gl: null }).journal;
  const base = run().journal;
  assert.equal(base.controles.resultat_n1.statut, 'sans-objet');
  const bon = avec([...EXO, ...DET(60000)]), faux = avec([...EXO, ...DET(59000)]); // inventé
  assert.deepEqual(vue(bon.controles.resultat_n1), [true, 60000, 60000, 0, true, 'prouve']); // inventé
  assert.deepEqual([faux.controles.resultat_n1.ecart, faux.controles.resultat_n1.egal], [1000, false]); // inventé
  // non bloquant : contrôles d'ensemble identiques, à-nouveaux = aNouveauxDuFec (12x repris du FEC, aucun second résultat)
  assert.equal(faux.controles.ok, bon.controles.ok);
  const ouv = (/** @type {any} */ j) => j.ecritures.filter((/** @type {any} */ x) => x.origine === 'ouverture').flatMap((/** @type {any} */ x) => x.lignes).filter((/** @type {any} */ y) => /^1[02]/.test(y.compte)).map((/** @type {any} */ y) => [y.compte, y.debit, y.credit]).sort();
  assert.deepEqual(ouv(bon), [['101300', 0, 100000], ['120000', 0, 60000]]); // inventé
  // même balance des deux côtés hors du 108 d'équilibre : l'écart ne déplace aucun montant
  assert.deepEqual(Object.keys(faux.balance).filter((c) => c !== '108000' && c !== '120000').map((c) => [c, faux.balance[c].solde]), Object.keys(bon.balance).filter((c) => c !== '120000').map((c) => [c, bon.balance[c].solde]));
});

test('C1-401-1 (choix chelsy-fournisseur-auxiliaire) : paiement d\'un fournisseur : 401000 avec l\'auxiliaire lu par la table d\'alias, relié à son à-nouveau, auxiliaires = solde du 401000 ; aucun alias lu : sans auxiliaire, « à prouver », jamais relié', () => {
  const A = BRUT.aux_libelle;
  assert.deepEqual(A.regles, ['chelsy-fournisseurs']);
  assert.deepEqual(BRUT.reglements.aux_obligatoire, [BRUT.contreparties['chelsy-fournisseurs']]);
  const f401 = (/** @type {any} */ j) => j.ecritures.find((/** @type {any} */ e) => e.source === 'a4').lignes.find((/** @type {any} */ y) => /^401/.test(y.compte));
  const j = run().journal, l = f401(j);
  assert.deepEqual([l.compte, l.aux, l.debit, l.statut], ['401000', 'FCAPEX', 1200, 'reliee']); // inventé
  // centralisation : total des auxiliaires = solde du 401000
  const aux = Object.values(j.auxiliaires['401000']).reduce((/** @type {number} */ s, /** @type {any} */ x) => s + x.solde, 0);
  assert.equal(aux, j.balance['401000'].solde);
  // nom de fournisseur absent de la table : aucun auxiliaire deviné, paiement non relié
  const autre = LIGNES.map((x) => (x[0] === 'a4' ? lc('a4', 'chelsy-ca-courant', `${AN}-04-05`, -1200, '05.04 Virement Web Autre Facture', 'chelsy-fournisseurs') : x)); // inventé
  const m = f401(run(autre).journal);
  assert.deepEqual([m.aux ?? null, m.statut], [null, 'a-prouver']);
});

// (d′) loyers du bureau (étape 79, REFERENCE n° 8) : la même opération vue des deux côtés. Le débit sur le compte de Chelsy (règle
// chelsy-loyer-bureau, famille 6, jugée par la convention lue : compta/faits/banque-entite.js › jugerLoyers) et le crédit chez le
// bailleur (règle loyer-chelsy de config/classement.json, liée à l'entrée CHELSY › loyer : compta/preuves/contrat-loyer.js, règle de
// l'action 8) lisent le même jeu « documents-CHELSY-loyer ». Réglages réels lus dans la config ; montant, dates, noms, document inventés.
test('C1-LOYER-1 (d′) : loyer du bureau = deux lignes inverses reliées, même montant, même pièce, un seul classement chacune', () => {
  const ENT = JSON.parse(fs.readFileSync('config/classement-entites.json', 'utf8')).entites.CHELSY;
  const LMNP = JSON.parse(fs.readFileSync('config/classement.json', 'utf8'));
  const entree = ENT.documents.find((/** @type {any} */ d) => d.id === 'loyer');
  const DOC = 'doc:avenant-x'; // inventé
  const LU = { mensuel: 32100, effet: `${AN}-01-01`, preteur: 'Jean Dupont', beneficiaire: entree.beneficiaire }; // inventé
  const debit = { id: 'c1', compte: entree.compte, date: `${AN}-03-10`, montant: -LU.mensuel, libelle: '10.03 Virement Web Jean Dupont Gs | Lyr Msel | Chelsy Invest' }; // inventé
  const credit = { id: 'p1', compte: 'compte-bailleur-x', date: `${AN}-03-10`, montant: LU.mensuel, libelle: 'VIR CHELSY INVEST LYR MSEL' }; // inventé
  // un seul classement : chaque jambe a sa règle, la règle de l'autre côté ne la prend pas
  const CH = reglesDe('CHELSY');
  assert.equal(classer(debit, CH).regle, 'chelsy-loyer-bureau');
  assert.equal(classer(credit, LMNP).regle, 'loyer-chelsy');
  assert.notEqual(classer(credit, CH).regle, 'chelsy-loyer-bureau');
  assert.notEqual(classer(debit, LMNP).regle, 'loyer-chelsy');
  const lien = LMNP.regles.find((/** @type {any} */ r) => r.id === 'loyer-chelsy').contrat;
  assert.deepEqual(lien, { entite: 'CHELSY', entree: 'loyer' });
  // côté Chelsy : débit relié par la convention, preuve = le document
  const jc = jugerBanqueEntite({ an: AN, lignes: [debit], autres: [credit], cfg: CH, annuels: [{ id: 'loyer', lecteur: entree.lecteur, compte: entree.compte, familles: [6], doc: DOC, lecture: LU }] });
  const lc1 = jc.lignes.find((/** @type {any} */ l) => l.id === 'c1');
  assert.equal(lc1.regle, 'chelsy-loyer-bureau'); assert.equal(lc1.statut, 'reliee'); assert.equal(lc1.preuve, DOC);
  // côté bailleur : crédit relié par le contrat du même jeu, pièce = le même document
  const jeu = { version_code: VERSION_CONVENTION_LOYER, complet: true, docs: [{ doc: DOC, a_prouver: [], couvre: true }] };
  const K = contratDuJeu(jeu, VERSION_CONVENTION_LOYER, entree, new Map([[DOC, { lecture: LU, origine: 'texte' }]]));
  assert.equal(K.ok, true);
  const v = jugerLignes([{ ...credit, ...classer(credit, LMNP), type: 'lmnp' }], [], [], { 'loyer-chelsy': K }).verdicts.find((/** @type {any} */ x) => x.ligne === 'p1');
  assert.equal(v.verdict, 'reliee'); assert.deepEqual(v.pieces, [DOC]);
  // deux lignes inverses : même montant au centime, sens opposés, même pièce
  assert.equal(debit.montant, -credit.montant);
  assert.equal(lc1.preuve, v.pieces[0]);
  // piège : montant d'un côté différent du loyer imprimé : ni l'un ni l'autre n'est relié
  const jc2 = jugerBanqueEntite({ an: AN, lignes: [{ ...debit, montant: -32000 }], cfg: CH, annuels: [{ id: 'loyer', lecteur: entree.lecteur, compte: entree.compte, familles: [6], doc: DOC, lecture: LU }] }); // inventé
  assert.equal(jc2.lignes[0].statut, 'a-prouver');
  const v2 = jugerLignes([{ ...credit, montant: 32000, ...classer(credit, LMNP), type: 'lmnp' }], [], [], { 'loyer-chelsy': K }).verdicts[0]; // inventé
  assert.equal(v2.verdict, 'a-prouver');
});
