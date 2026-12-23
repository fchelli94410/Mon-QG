// Failles A01 (FCI) et A03 (Chelsy) : l'outil passe lui-même les écritures (affectation, à-nouveaux, opérations, FEC, liasse).
import test from 'node:test';
import assert from 'node:assert/strict';
import { affecter, aNouveaux, passer, tenirAnnee, operationsEstimees, resultatDe, decisionOuverture } from '../api/_ecritures.js';
import { liasseIS } from '../api/_liasse_is.js';
import { donnee, testDonnees } from './donnees-lues.js';
import { FCI, CHELSY } from '../api/_config.js';
import { estimerAnnee as estFci } from '../api/_fci.js';
import { estimerAnnee as estChelsy, reporterDeficits } from '../api/_chelsy.js';
import { testVraisSocietes } from './aide-reglages-prives.js';

const bal = (cfg) => cfg.liasse.annees['2025'].balance;
const ouverture = (cfg) => bal(cfg).map((x) => ({ num: x.num, lib: x.lib, solde: x.ouverture }));
const solde = (b, n) => (b.find((x) => x.num === n) || { solde: 0 }).solde;

const testD = testDonnees('releves-chelsy-2026/', 'releves-fci-2026/');

testVraisSocietes('affectation 2024 refaite = celle des cabinets (FCI et Chelsy, classe 1 au 31/12/2025)', () => {
  // FCI : bénéfice 2024 de 33 954,90 € tout en autres réserves (réserve légale déjà à 10 % du capital)
  const f = affecter(ouverture(FCI));
  assert.equal(f.resultat, 33954.9);
  for (const n of ['101300', '106100', '106800']) assert.equal(solde(f.soldes, n), solde(bal(FCI), n), n);
  assert.deepEqual(f.points, []);
  // Chelsy : bénéfice 2024 de 5 635,45 € : apure d'abord le report à nouveau débiteur (3 638,53 €), le reste en autres réserves
  const c = affecter(ouverture(CHELSY));
  assert.equal(c.resultat, 5635.45);
  for (const n of ['101300', '106800']) assert.equal(solde(c.soldes, n), solde(bal(CHELSY), n), n);
  assert.equal(solde(c.soldes, '119000'), 0);
  assert.deepEqual(c.lignes.map((l) => [l.vers, l.montant]), [['119000', 3638.53], ['106800', 1996.92]]);
  // le cabinet n'a pas doté la réserve légale : l'outil le signale (5 % de 1 996,92 €)
  assert.match(c.points[0].detail, /99\.85 € dus/);
});

testVraisSocietes('à-nouveaux 2026 FCI : équilibrés, perte 2025 (41 422 €) au report à nouveau débiteur', () => {
  const r = aNouveaux(bal(FCI), { an: 2026 });
  assert.deepEqual(r.erreurs, []);
  assert.equal(Math.round(r.affectation.resultat), FCI.annee2025.resultat);
  // lot A51m : la perte est rouverte au 129 (avant répartition) puis affectée au 119 par l'écriture OD AFF2025 du 01/01
  const ran = r.affectationEcriture.lignes.find((l) => l.compte === '119000');
  assert.equal(Math.round(ran.debit / 100), -FCI.annee2025.resultat);
  assert.equal(Math.round(r.ecriture.lignes.find((l) => l.compte === '129000').debit / 100), -FCI.annee2025.resultat);
  assert.ok(!r.ecriture.lignes.some((l) => /^[67]|^12[^9]/.test(l.compte)));
  // trésorerie reprise au centime
  assert.equal(r.ecriture.lignes.find((l) => l.compte === '503200').debit, 10000000);
});

test('FCI 2026 tenu par l’outil : FEC → liasse = estimation, contrôles verts', () => {
  const est = estFci();
  const ops = operationsEstimees(est, FCI.estimation, { an: 2026, banque: FCI.estimation.ecritures.banque });
  assert.deepEqual(ops.erreurs, []);
  const t = tenirAnnee({ an: 2026, balancePrecedente: bal(FCI), operations: ops.operations });
  assert.deepEqual(t.erreurs, []);
  assert.ok(t.fec.equilibre.ok);
  const stock = reporterDeficits(FCI.annee2025.fiscal.deficitsAvant, FCI.annee2025.fiscal.resultat).fin;
  const l = liasseIS(t.fec, { fiscal: { deficitsAvant: stock, acomptes: 0, distributions: 0 } });
  assert.deepEqual(l.erreurs, []);
  assert.equal(l.b.cases['310'], est.resultat);
  assert.equal(l.d[870], est.deficitsFin);
  assert.equal(l.d2065.impot, est.impot);
  for (const c of l.controles) assert.ok(c.ok, c.nom + ' ' + c.detail);
});

test('Chelsy 2026 tenu par l’outil : parts de SCI en réintégration, résultat fiscal = estimation', () => {
  const est = estChelsy();
  const ops = operationsEstimees(est, CHELSY.estimation, { an: 2026, banque: CHELSY.estimation.ecritures.banque });
  assert.deepEqual(ops.erreurs, []);
  assert.equal(ops.reintegrations.length, 1);
  // lot A51m : la décision d'affectation 2025 lue (comme comptaTenue) ; sans elle, un bénéfice 2025 n'a pas de compte de destination (erreur dite)
  const t = tenirAnnee({ an: 2026, balancePrecedente: bal(CHELSY), decision: decisionOuverture(CHELSY, 2026), operations: ops.operations });
  assert.deepEqual(t.erreurs, []);
  const parts = ops.reintegrations[0].montant;
  const stock = reporterDeficits(CHELSY.annee2025.fiscal.deficitsAvant || 0, CHELSY.annee2025.fiscal.resultat).fin;
  const l = liasseIS(t.fec, { fiscal: { reintegrations: ops.reintegrations, deficitsAvant: stock, acomptes: 0, distributions: 0 } });
  assert.deepEqual(l.erreurs, []);
  assert.equal(l.b.cases['310'], est.resultat - parts);
  assert.equal(l.b.cases['370'], est.resultatImposable);
  assert.equal(l.d2065.impot, est.impotAvantMecenat);
  for (const c of l.controles) assert.ok(c.ok, c.nom + ' ' + c.detail);
});

test('écritures refusées avec la raison, jamais un zéro', () => {
  const r = passer([
    { date: '2026-03-01', libelle: 'ok', montant: 10, debit: '627500', credit: '512001' },
    { date: '2026-03-01', libelle: 'montant', montant: 'abc', debit: '627500', credit: '512001' },
    { date: '2025-03-01', libelle: 'date', montant: 5, debit: '627500', credit: '512001' },
    { date: '2026-03-01', libelle: 'compte', montant: 5, debit: '62x', credit: '512001' }
  ], { an: 2026 });
  assert.equal(r.ecritures.length, 1);
  assert.equal(r.erreurs.length, 3);
  const faux = aNouveaux([{ num: '512000', solde: 100 }, { num: '101300', solde: -90 }], { an: 2026 });
  assert.match(faux.erreurs[0], /déséquilibrés/);
  assert.equal(resultatDe([{ num: '706000', solde: -100 }, { num: '613000', solde: 40 }]), -6000);
  const trop = affecter([{ num: '101300', solde: -1000 }, { num: '512000', solde: 1100 }, { num: '706000', solde: -100 }], { dividendes: 200 });
  assert.match(trop.erreurs[0], /dépassent/);
});

test('écran Déclaration 2026 : liasse tirée des écritures de l’outil, marquée provisoire, FEC téléchargeable', async () => {
  const { comptaTenue } = await import('../api/_ecritures.js');
  const { liasseSociete } = await import('../api/_liasse_is.js');
  assert.equal(await comptaTenue('fci', 2025), null); // année close : FEC ou balance, pas d'écritures estimées
  for (const [op, cfg] of [['fci', FCI], ['chelsy', CHELSY]]) {
    const t = await comptaTenue(op, 2026);
    assert.deepEqual(t.erreurs, []);
    const r = liasseSociete(cfg, 2026, null, t);
    assert.equal(r.source.type, 'tenue');
    assert.ok(r.provisoire);
    assert.match(r.fecTexte, /^JournalCode\t/);
    assert.equal(r.points[0].titre, 'Provisoire : année en cours');
    assert.deepEqual(r.erreurs, []);
    for (const c of r.controles) assert.ok(c.ok, op + ' ' + c.nom);
  }
  // un FEC réel ou une balance 2026 passent toujours avant les écritures estimées
  assert.equal(liasseSociete(FCI, 2025, null, await comptaTenue('fci', 2026)).source.type, 'balance');
});

testD('A17 : relevés réels FCI janvier–avril 2026 lus, contrôlés et passés en écritures (solde retrouvé au centime)', async () => {
  const { readFileSync } = await import('node:fs');
  const { lireReleveCA, enchainer } = await import('../api/_releves.js');
  const { comptaTenue } = await import('../api/_ecritures.js');
  const { parseFEC } = await import('../api/_fec.js');
  const releves = ['01', '02', '03', '04'].map((m) => ({ nom: `2026-${m} - Releve CA Compte courant - FCI.pdf`, texte: donnee(`releves-fci-2026/2026-${m}.txt`, 'utf8') }));
  // montant collé à une référence (« Intérêts Dat Prof Revenu 5 107,92 » = 107,92 €) : tranché par les totaux du relevé
  const mars = lireReleveCA(releves[2].texte, { an: 2026 });
  assert.deepEqual(mars.operations.filter((o) => /Dat/.test(o.libelle)).map((o) => o.montant), [107.92, 503.62, 107.92]);
  // relevé faux (un montant changé) : refusé, jamais pris à moitié
  const faux = lireReleveCA(releves[0].texte.replace('46,14 ¨', '46,15 ¨'), { an: 2026 });
  assert.equal(faux.operations.length, 0);
  assert.match(faux.erreurs[0], /≠ totaux du relevé/);
  // mois manquant : signalé
  assert.match(enchainer([lireReleveCA(releves[0].texte, { an: 2026 }), lireReleveCA(releves[2].texte, { an: 2026 })]).erreurs[0], /relevé manquant/);
  const t = await comptaTenue('fci', 2026, { releves });
  assert.deepEqual(t.erreurs, []);
  assert.equal(t.releves.jusquau, '2026-04-30');
  assert.equal(t.releves.solde, 1175.11);
  const banque = parseFEC(t.texte).comptes['512001'];
  assert.equal(banque.debit - banque.credit, 117511); // solde du relevé d'avril, au centime
  // les « apports compte courant S.a.r.l. F… » sont des virements depuis le compte excédent de FCI : virements internes (580000)
  assert.deepEqual(t.releves.aClasser, []);
  // compte excédent pas lu : 580000 non soldé, signalé
  assert.ok(t.points.some((p) => /Virements internes non soldés/.test(p.titre)));
});

testD('A18 : compte courant + compte excédent FCI lus ensemble : virements internes soldés, deux soldes au centime', async () => {
  const { readFileSync } = await import('node:fs');
  const { comptaTenue } = await import('../api/_ecritures.js');
  const { parseFEC } = await import('../api/_fec.js');
  const lit = (n) => donnee(`releves-fci-2026/${n}.txt`, 'utf8');
  const mois = ['01', '02', '03', '04'];
  const t = await comptaTenue('fci', 2026, { releves: {
    '512001': mois.map((m) => ({ nom: `cc-${m}`, texte: lit(`2026-${m}`) })),
    '512200': mois.map((m) => ({ nom: `exc-${m}`, texte: lit(`excedent-2026-${m}`) }))
  } });
  assert.deepEqual(t.erreurs, []);
  const c = parseFEC(t.texte).comptes;
  assert.equal(c['512001'].debit - c['512001'].credit, 117511);
  assert.equal(c['512200'].debit - c['512200'].credit, 69744); // solde du relevé excédent d'avril
  assert.equal(c['580000'].debit, c['580000'].credit);
  assert.ok(!t.points.some((p) => /non soldés/.test(p.titre)));
  assert.deepEqual(t.releves.comptes.map((x) => x.compte), ['512001', '512200']);
  // intérêts courus au 31/12/2025 extournés (jamais comptés deux fois avec leur versement de 2026)
  assert.ok(t.points.some((p) => /Intérêts courus extournés/.test(p.titre)));
  assert.equal(c['518000'] ? c['518000'].debit - c['518000'].credit : 0, 0);
  // un compte excédent non lu (OneDrive en panne) : dit, jamais pris pour « aucun mouvement »
  const p = await comptaTenue('fci', 2026, { releves: { '512001': mois.map((m) => ({ nom: m, texte: lit(`2026-${m}`) })), '512200': { nonLu: true, erreur: 'OneDrive 503' } } });
  assert.ok(p.points.some((x) => /512200 non lus/.test(x.titre)));
});

testD('A17 : relevé Chelsy à un seul total (mois sans crédit) lu, classé, sans double compte des intérêts', async () => {
  const { readFileSync } = await import('node:fs');
  const { lireReleveCA, classerOperations } = await import('../api/_releves.js');
  const texte = donnee('releves-chelsy-2026/2026-10.txt', 'utf8');
  const r = lireReleveCA(texte, { an: 2026 });
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(r.totaux, { debit: 1014.2, credit: 0 });
  const cl = classerOperations(r.operations, CHELSY.releves.regles, { banque: '512000' });
  assert.equal(lireReleveCA(texte.replace('Prlv Commission', 'Intérêts Du Trimestre').replace('Total des opérations 1 014,20', 'Total des opérations 999,20 15,00').replace('5 618,29', '5 648,29'), { an: 2026 }).operations[0].sens, 'credit');
  assert.deepEqual(cl.aClasser, []);
  assert.deepEqual(cl.operations.map((o) => o.debit), ['627500', '613000', '627500', '622600']);
  // un total seul qui ne tombe pas juste avec les soldes : refusé
  assert.equal(lireReleveCA(texte.replace('1 014,20', '1 014,21'), { an: 2026 }).operations.length, 0);
  // intérêts du dépôt à terme lus sur le relevé : l'estimation de 768000 est retirée (FCI)
  const { comptaTenue } = await import('../api/_ecritures.js');
  const releves = ['01', '02', '03', '04'].map((m) => ({ nom: `2026-${m}.pdf`, texte: donnee(`releves-fci-2026/2026-${m}.txt`, 'utf8') }));
  const t = await comptaTenue('fci', 2026, { releves });
  const { parseFEC } = await import('../api/_fec.js');
  const p = parseFEC(t.texte).comptes['768000'];
  const lus = releves.flatMap((x) => lireReleveCA(x.texte, { an: 2026 }).operations).filter((o) => /Intérêts Dat/.test(o.libelle)).reduce((s, o) => s + Math.round(o.montant * 100), 0);
  const courus = Math.round(FCI.liasse.annees['2025'].balance.find((x) => x.num === '518000').solde * 100);
  assert.equal(p.credit - p.debit, lus - courus); // extourne des intérêts courus au 31/12/2025
});

testD('A18 : compte espèces titres FCI : achat et vente STMicro, plus-value en 767000, solde au centime', async () => {
  const { readFileSync } = await import('node:fs');
  const { comptaTenue } = await import('../api/_ecritures.js');
  const { parseFEC } = await import('../api/_fec.js');
  const texte = donnee('releves-fci-2026/titres-2026-01.txt', 'utf8');
  const t = await comptaTenue('fci', 2026, { releves: { '512300': [{ nom: 'titres-01', texte }] } });
  assert.deepEqual(t.erreurs, []);
  const c = parseFEC(t.texte).comptes;
  assert.equal(c['512300'].debit - c['512300'].credit, 1331520);
  // D111 (7) (relecture F1+F4, 14/12) : plus-value SUPPOSÉE (tous les titres vendus) : calculée au centime mais jamais passée au FEC ;
  // 503128 reste créditeur de son montant jusqu'au relevé de titres de fin d'année, et la plus-value est listée « à vérifier »
  assert.equal(c['767000'], undefined);
  assert.equal(c['503128'].debit - c['503128'].credit, -57096); // 13 269,04 − 12 698,08
  assert.deepEqual(t.supposees.map((o) => [o.debit, o.credit, Math.round(o.montant * 100)]), [['503128', '767000', 57096]]);
  assert.ok(t.points.some((p) => /Plus-value sur titres 503128 : 570.96 € non passée/.test(p.titre)));
});

// 06/12 (2e relecture de COL12, M8) : opération de décembre N-1 sur le relevé de janvier N : gardée au 01/01/N, solde du 512 juste
import { dansExercice } from '../api/_ecritures.js';
import { lireReleveCA, classerOperations } from '../api/_releves.js';
test('relevé de janvier avec une opération de décembre : passée au 01/01 avec sa date réelle, le 512 tombe sur le relevé', () => {
  const t = 'Ancien solde créditeur au 31.12.2026 100,00\n30.12 02.01 Coupon Totalenergies 10,00 ¨\n05.01 05.01 Prlv Sfr 30,00 ¨\nTotal des opérations 30,00 10,00\nNouveau solde créditeur au 31.01.2027 80,00';
  const cl = classerOperations(lireReleveCA(t, { an: 2027 }).operations, [{ re: 'Coupon', compte: '764000' }, { re: 'Sfr', compte: '626000' }], { banque: '512001' });
  assert.equal(passer(cl.operations, { an: 2027 }).erreurs.length, 1, 'sans correction, l’opération de décembre est refusée');
  const dx = dansExercice(cl.operations, 2027);
  assert.equal(dx.decalees.length, 1);
  assert.equal(dx.operations[0].date, '2027-01-01');
  assert.equal(dx.operations[0].dateReelle, '2026-12-30');
  assert.match(dx.operations[0].libelle, /opération du 30\/12\/2026/);
  const p = passer(dx.operations, { an: 2027 });
  assert.deepEqual(p.erreurs, []);
  const banque = p.ecritures.flatMap((e) => e.lignes).filter((l) => l.compte === '512001').reduce((s, l) => s + l.debit - l.credit, 0);
  assert.equal(10000 + banque, 8000, 'ancien solde + mouvements = nouveau solde du relevé');
});

test('D142 (point 23, S1) : opération à classer en 471000 avec le libellé PCG « Compte d’attente » (CompteLib jamais vide)', () => {
  const ops = [{ date: '2040-01-12', libelle: 'CHEQUE 1234567', montant: 1000, sens: 'debit', releve: 'Relevé 001' }];
  const cl = classerOperations(ops, [], { banque: '512000' });
  assert.equal(cl.aClasser.length, 1);
  assert.deepEqual([cl.operations[0].debit, cl.operations[0].debitLib], ['471000', 'Compte d’attente']);
  const cr = classerOperations([{ ...ops[0], sens: 'credit' }], [], { banque: '512000' });
  assert.deepEqual([cr.operations[0].credit, cr.operations[0].creditLib], ['471000', 'Compte d’attente']);
});
