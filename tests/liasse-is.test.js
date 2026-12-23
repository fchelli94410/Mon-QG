// Liasse des sociétés à l'IS (FCI, Chelsy) : chaque case refaite à partir des comptes doit retomber sur la liasse déposée
// par Fideliance (05/12/2026, failles A02 et A04). Zéro écart : chaque cas où le cabinet fait autrement est écrit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFEC } from '../api/_fec.js';
import { liasseIS, balanceVersComptes, liasseSociete, classer } from '../api/_liasse_is.js';
import { FCI, CHELSY, LIASSE_IS } from '../api/_config.js';
import { donnee, testDonnees } from './donnees-lues.js';
import { testVraisSocietes } from './aide-reglages-prives.js';
const testD = testDonnees('chelsy-fec-2024.txt');

const pris = (o, cles) => Object.fromEntries(cles.map((k) => [k, o[k]]));
const tousOk = (l) => assert.deepEqual(l.controles.filter((c) => !c.ok), [], 'contrôles');

testD('Chelsy 2024 : FEC Fideliance → liasse déposée (plaquette 2024, pages 17 à 29)', () => {
  const fec = parseFEC(donnee('chelsy-fec-2024.txt', 'utf8'));
  const l = liasseIS(fec, { fiscal: { reintegrations: [{ case: '330', libelle: 'quotes-parts SCI', montant: 13760 }], deductions: [{ case: '350', libelle: 'quotes-parts SCI 2023', montant: 14561 }], deficitsAvant: 0, acomptes: 0 } });
  assert.deepEqual(l.erreurs, []); tousOk(l);
  assert.deepEqual(pris(l.a.cases, ['040', '044', '072', '080', '084', '096', '110', '120', '132', '134', '136', '142', '166', '172', '173', '176', '180', '199']),
    { '040': 734, '044': 734, '072': 16955, '080': 20000, '084': 30933, '096': 67888, 110: 68622, 120: 20000, 132: 10635, 134: -3639, 136: 5635, 142: 32632, 166: 1674, 172: 853, 173: 33463, 176: 35990, 180: 68622, 199: 16955 });
  assert.deepEqual(pris(l.b.cases, ['242', '264', '270', '280', '294', '306', '310', '312', '324', '330', '350', '352', '370']),
    { 242: 5030, 264: 5030, 270: -5030, 280: 13790, 294: 2272, 306: 853, 310: 5635, 312: 5635, 324: 853, 330: 13760, 350: 14561, 352: 5687, 370: 5687 });
  // Total I du passif : Fideliance arrondit le total exact (32 631,56 €), pas la somme des lignes arrondies (32 631)
  assert.equal(l.a.cases['120'] + l.a.cases['132'] + l.a.cases['134'] + l.a.cases['136'], 32631);
  assert.deepEqual(pris(l.c, ['480', '486', '490', '496']), { 480: 734, 486: 734, 490: 734, 496: 734 });
  assert.equal(l.d2065.impot, 853); // 15 % de 5 687 € = l'impôt passé en charge (compte 695)
  assert.deepEqual(l.d2572, { impot: 853, reductions: [], reductionsImputees: 0, reductionsReportees: 0, acomptes: 0, solde: 853 });
});

testVraisSocietes('Chelsy 2025 : soldes du grand livre → liasse déposée (bilan 2025, pages 19 à 32)', () => {
  const y = CHELSY.liasse.annees['2025'];
  const l = liasseIS(balanceVersComptes(y.balance), { fiscal: y.fiscal, societe: CHELSY.societe });
  assert.deepEqual(l.erreurs, []); tousOk(l);
  assert.deepEqual(pris(l.a.cases, ['040', '072', '199', '080', '084', '096', '110', '120', '132', '136', '142', '166', '173', '176', '180']),
    { '040': 734, '072': 14593, 199: 13993, '080': 20000, '084': 29954, '096': 64547, 110: 65281, 120: 20000, 132: 12632, 136: 4349, 142: 36980, 166: 2585, 173: 25716, 176: 28301, 180: 65281 });
  assert.deepEqual(pris(l.b.cases, ['242', '244', '264', '270', '280', '294', '306', '310', '324', '330', '350', '352', '354', '372']),
    { 242: 5958, 244: 240, 264: 6198, 270: -6198, 280: 12499, 294: 2552, 306: -600, 310: 4349, 324: 0, 330: 7513, 350: 12088, 352: 0, 354: 226, 372: 226 });
  assert.deepEqual(pris(l.d, ['860', '870']), { 860: 226, 870: 226 });
  // la réduction mécénat (compte 699) va dans les divers à déduire, comme « MEC-Réduction d'impôt mécénat 600 » de Fideliance
  assert.equal(l.corrections.automatiques[350], 600);
  assert.deepEqual(pris(l.d2572, ['impot', 'reductionsImputees', 'reductionsReportees', 'solde']), { impot: 0, reductionsImputees: 0, reductionsReportees: 600, solde: 0 });
  // même résultat que le bilan 2025 saisi (config/chelsy.json, annee2025)
  const a = CHELSY.annee2025;
  assert.equal(l.b.cases['310'], a.resultat); assert.equal(l.b.cases['330'], a.fiscal.reintegre); assert.equal(l.b.cases['350'], a.fiscal.deduit);
  assert.equal(-l.b.cases['354'], a.fiscal.resultat);
  assert.equal(l.f.associes[0].parts, 199); assert.equal(l.g.length, 3);
});

testVraisSocietes('FCI 2025 : soldes du grand livre → liasse déposée (bilan 2025, pages 20 à 32)', () => {
  const y = FCI.liasse.annees['2025'];
  const l = liasseIS(balanceVersComptes(y.balance), { fiscal: y.fiscal, societe: FCI.societe });
  assert.deepEqual(l.erreurs, []); tousOk(l);
  assert.deepEqual(pris(l.a.cases, ['028', '030', '040', '042', '044', '048', '068', '070', '072', '092', '080', '084', '096', '098', '110', '112']),
    { '028': 2040, '030': 1293, '040': 9300, '042': 8100, '044': 11340, '048': 9393, '068': 29112, '070': 19575, '072': 201674, '092': 7801, '080': 100000, '084': 35180, '096': 373766, '098': 19575, 110: 385106, 112: 28967 });
  assert.deepEqual(pris(l.a.cases, ['120', '126', '132', '136', '142', '156', '166', '172', '169', '173', '175', '176', '180', '199']),
    { 120: 180000, 126: 18000, 132: 171601, 136: -41422, 142: 328179, 156: 3786, 166: 2267, 172: 7375, 169: 4852, 173: 12804, 175: 1728, 176: 27960, 180: 356139, 199: 201085 });
  assert.deepEqual(pris(l.b.cases, ['218', '230', '232', '242', '244', '243', '250', '252', '254', '256', '262', '264', '270', '280', '290', '294', '300', '310', '314', '330', '350', '354', '360', '372']),
    { 218: 42055, 230: 8, 232: 42063, 242: 35939, 244: 4353, 243: 1134, 250: 2578, 252: 23338, 254: 115, 256: 19575, 262: 90, 264: 85988, 270: -43925, 280: 10265, 290: 2820, 294: 8781, 300: 1800, 310: -41422, 314: 41422, 330: 9782, 350: 185, 354: 31825, 360: 231038, 372: 31825 });
  assert.deepEqual(pris(l.d, ['632', '636', '652', '656', '682', '686', '982', '983', '860', '870']),
    { 632: 8100, 636: 8100, 652: 19575, 656: 19575, 682: 27675, 686: 27675, 982: 231038, 983: 0, 860: 31825, 870: 262863 });
  assert.deepEqual(pris(l.c, ['450', '456', '470', '476', '480', '540', '542', '546', '560', '566']), { 450: 1150, 456: 1150, 470: 890, 476: 890, 480: 9300, 540: 288, 542: 115, 546: 403, 560: 890, 566: 890 });
  assert.deepEqual(l.d2065bis, { H: [{ nom: 'CHELLI Franck', parts: 1800, remuneration: 2578 }], distributions: 0 }); // salaire du gérant (compte 644000)
  const a = FCI.annee2025;
  assert.equal(l.b.cases['310'], a.resultat); assert.equal(l.b.cases['330'], a.fiscal.reintegre); assert.equal(l.b.cases['350'], a.fiscal.deduit);
  assert.equal(-l.b.cases['354'], a.fiscal.resultat); assert.equal(l.d2065.impot, 0);
});

test('compte sans case, correction illisible, pertes inconnues : signalés, jamais un zéro caché', () => {
  const f = balanceVersComptes([{ num: '512000', ouverture: 0, solde: 100 }, { num: '691000', ouverture: 0, solde: 50 }, { num: '101300', ouverture: 0, solde: -150 }]);
  const l = liasseIS(f, { fiscal: { reintegrations: [{ case: '33', montant: 'x' }] } });
  assert.ok(l.erreurs.some((e) => /691000/.test(e)), 'participation des salariés : pas de case sur la 2033-B');
  assert.ok(l.erreurs.some((e) => /réintégration ligne 1 illisible/.test(e)));
  assert.ok(l.controles.some((c) => !c.ok && /comptes ont une case/.test(c.nom)));
  assert.ok(l.points.some((p) => /Pertes des années d’avant/.test(p.titre)) && l.points.some((p) => /Acomptes/.test(p.titre)));
  assert.equal(l.d2572.solde, null);
  assert.deepEqual(liasseIS(null).erreurs, ['FEC absent ou illisible']);
  assert.ok(balanceVersComptes([{ num: 'abc', ouverture: 0, solde: 1 }]).erreurs.length === 1);
});

test('bénéfice : 15 % jusqu’à 42 500 €, pertes d’avant imputées, réduction mécénat imputée sur l’impôt', () => {
  const f = balanceVersComptes([{ num: '512000', ouverture: 0, solde: 60000 }, { num: '706000', ouverture: 0, solde: -60000 }]);
  const l = liasseIS(f, { fiscal: { deficitsAvant: 10000, acomptes: 1000, reductions: [{ libelle: 'mécénat', montant: 600 }] } });
  assert.equal(l.b.cases['352'], 60000); assert.equal(l.b.cases['360_imputes'], 10000); assert.equal(l.b.cases['370'], 50000);
  assert.deepEqual(pris(l.d2065, ['beneficeTauxReduit', 'beneficeTauxNormal', 'impot']), { beneficeTauxReduit: 42500, beneficeTauxNormal: 7500, impot: 8250 });
  assert.deepEqual(pris(l.d2572, ['reductionsImputees', 'reductionsReportees', 'solde']), { reductionsImputees: 600, reductionsReportees: 0, solde: 6650 });
  assert.ok(l.controles.some((c) => !c.ok && /699/.test(c.nom)), 'réduction saisie sans compte 699 : signalée');
});

testD('liasseSociete : FEC d’abord, sinon balance de la configuration, sinon la raison', () => {
  const avecBalance = liasseSociete(CHELSY, 2025, null);
  assert.equal(avecBalance.source.type, 'balance'); assert.equal(avecBalance.a.cases['180'], 65281);
  const fec = { nom: 'FEC 2024', ...parseFEC(donnee('chelsy-fec-2024.txt', 'utf8')) };
  assert.equal(liasseSociete(CHELSY, 2024, fec).source.type, 'fec');
  const rien = liasseSociete(CHELSY, 2019, null);
  assert.equal(rien.absent, true); assert.match(rien.raison, /Pas de FEC 2019/);
  const refuse = liasseSociete(CHELSY, 2019, { rejete: true, nom: 'x FEC 2019', anomalies: [{ detail: 'débit ≠ crédit' }] });
  assert.match(refuse.raison, /refusé.*débit ≠ crédit/);
  assert.ok(liasseSociete(CHELSY, 2025, { rejete: true, nom: 'f', anomalies: [{ detail: 'd' }] }).points.some((p) => p.titre === 'FEC refusé'));
});

test('règles : la première qui reconnaît le compte gagne (fournisseurs d’immobilisations avant fournisseurs)', () => {
  const comptes = { 404000: { lib: 'F immo', debit: 0, credit: 500 }, 401000: { lib: 'F', debit: 0, credit: 200 }, 409100: { lib: 'Acompte', debit: 50, credit: 0 } };
  const r = classer(comptes, LIASSE_IS.bilan, () => true);
  assert.deepEqual(r.centimes, { 175: 500, 166: 200, '064': 50 });
});

// 06/12 (S4, CP24) : acomptes d'IS dus seulement si l'impôt de référence DÉPASSE 3 000 € (art. 1668, 1 du CGI)
test('S4 : acomptes d’IS : 3 000 € = aucun acompte ; 3 001 € = acomptes dus ; impôt inconnu = rien supposé', async () => {
  const { acomptesDus, SEUIL_ACOMPTES_IS } = await import('../api/_ecritures.js');
  const { FISCALITE } = await import('../api/_config.js');
  assert.equal(SEUIL_ACOMPTES_IS, FISCALITE.acomptesIS.seuil, 'seuil lu dans config/fiscalite.json, pas écrit dans le code');
  assert.equal(FISCALITE.acomptesIS.seuil, 3000);
  assert.match(FISCALITE.acomptesIS.source, /1668/);
  assert.doesNotMatch(readFileSync(new URL('../api/_ecritures.js', import.meta.url), 'utf8'), /\b3000\b/);
  assert.equal(acomptesDus(3000), false);
  assert.equal(acomptesDus(3001), true);
  assert.equal(acomptesDus(0), false);
  assert.equal(acomptesDus(null), null);
  assert.equal(acomptesDus(undefined), null);
  assert.equal(acomptesDus(NaN), null);
});
