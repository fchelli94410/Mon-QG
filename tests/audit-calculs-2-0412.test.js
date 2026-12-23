// 04/12/2026 : second audit des calculs de l'impôt perso — chaque défaut prouvé par un script est bloqué par un test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { testVraisPerso } from './aide-reglages-prives.js';
const C = await import('../api/_commun.js');
const P = await import('../api/_perso.js');
const { FISCALITE } = await import('../api/_config.js');
const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ---------- F1 : plafond de la déduction de 10 % des revenus 2025 = 14 555 € ----------
test('F1 : plafond de la déduction de 10 % (revenus 2025) = 14 555 €, source écrite, plus « à vérifier »', () => {
  assert.equal(P.DEDUCTION_10.plafond, 14555);
  assert.equal(FISCALITE.deduction10.parAnnee['2025'].plafond, 14555);
  assert.doesNotMatch(JSON.stringify(FISCALITE.deduction10), /vérifier|14 ?556/);
  assert.match(FISCALITE.deduction10.source, /BOI-BAREME-000035-20260217/);
  const d = { ...P.anneeEstimee(), connus: [], per: 0, pinel: 0, revenusCapitaux: 0 };
  assert.equal(P.estimerAnnee(200000, d).revenuImposable, 200000 - 14555);
  assert.equal(P.estimerAnnee(160002, d).net, P.impotBareme(160002 - 14555).net); // l'euro d'écart changeait l'impôt ici
});

// ---------- F2 : déficit foncier (CGI art. 156, I, 3°) ----------
// 04/12 (audit 4, D) : les loyers bruts (8 452 €) s'imputent d'abord sur les intérêts : seule la part des intérêts au-delà
// des loyers est reportée, le reste du déficit réduit le revenu global (avant : tout le déficit était mis sur les intérêts)
testVraisPerso('F2 : la part du déficit foncier due aux intérêts au-delà des loyers est reportée, le reste réduit le revenu global', () => {
  const base = C.fusion(C.BASE, { 'flux.lcl_montevrain_interets.annees.2026': 15000 });
  const d = P.anneeEstimee(base);
  assert.ok(d.connus[1].montant < 0 && d.connus[1].interetsEmprunt > -d.connus[1].montant);
  assert.equal(d.connus[1].loyersBruts, 8452);
  const r = P.estimerAnnee(70000, d);
  const partInterets = d.connus[1].interetsEmprunt - d.connus[1].loyersBruts;
  assert.equal(r.deficitFoncier.reporteInterets, partInterets);
  assert.equal(r.deficitFoncier.imputeRevenuGlobal, -d.connus[1].montant - partInterets);
  assert.equal(r.deficitFoncier.reporte, partInterets);
  assert.equal(r.revenuImposable, 63989 - r.deficitFoncier.imputeRevenuGlobal);
  assert.equal(r.prelevementsSociaux, 0); // pas de prélèvements sociaux sur un déficit
});
test('F2 : part hors intérêts imputée sur le revenu global dans la limite de 10 700 €, excédent reporté', () => {
  assert.equal(FISCALITE.deficitFoncier.plafondRevenuGlobal, 10700);
  assert.deepEqual(P.deficitFoncier(-15000, 2000), { total: 15000, dontInterets: 2000, imputeRevenuGlobal: 10700, reporte: 4300, reporteInterets: 2000 });
  assert.deepEqual(P.deficitFoncier(-3000, 0), { total: 3000, dontInterets: 0, imputeRevenuGlobal: 3000, reporte: 0, reporteInterets: 0 });
  assert.equal(P.deficitFoncier(500, 2000).total, 0);
  const sans = { connus: [], per: 0, pinel: 0 };
  const avec = { ...sans, connus: [{ libelle: 'Loyers', montant: -15000, abattement: false, interetsEmprunt: 2000 }] };
  assert.equal(P.estimerAnnee(50000, sans).revenuImposable - P.estimerAnnee(50000, avec).revenuImposable, 10700);
});

// ---------- F3 : prélèvements sociaux fonciers sous 61 € ----------
test('F3 : prélèvements sociaux sur revenus fonciers sous 61 € → 0 € (CSS art. L136-6 III)', () => {
  const d = { ...P.anneeEstimee(), connus: [{ ...P.anneeEstimee().connus[0] }, { libelle: 'Loyers', montant: 300, abattement: false }], revenusCapitaux: 0 };
  const r = P.estimerAnnee(5188.3, d);
  assert.equal(r.prelevementsSociaux, 0);
  assert.equal(r.totalAPayer, 0);
  assert.equal(r.psPatrimoineNonRecouvre, true);
  const d2 = { ...d, connus: [d.connus[0], { libelle: 'Loyers', montant: 400, abattement: false }] }; // 68,80 € : réclamés
  assert.equal(P.estimerAnnee(5188.3, d2).prelevementsSociaux, 69);
  assert.equal(FISCALITE.seuilRecouvrementPS.montant, 61);
});

// ---------- F4 : PFU des revenus 2025 : 17,2 % intérêts et dividendes, 18,6 % plus-values ----------
test('F4 : PFU 2025 : prélèvements sociaux 17,2 % (intérêts, dividendes) et 18,6 % (plus-values, crypto), tauxPfu compatible', () => {
  const t25 = P.tauxPfu(2025), t26 = P.tauxPfu(2026);
  assert.equal(t25.sociaux, 0.172);
  assert.equal(t25.sociauxPlusValues, 0.186);
  assert.equal(Math.round(10000 * t25.sociauxPlusValues), 1860);
  assert.equal(t26.sociaux, 0.186);
  assert.equal(t26.sociauxPlusValues, 0.186);
  assert.equal(Math.round((t25.impot + t25.sociaux) * 1000), 300); // ancien sens de « sociaux » gardé
  assert.match(t25.source, /2025-1403/);
  const base = { connus: [], per: 0, pinel: 0 };
  const sans = P.estimerAnnee(40000, base), pv = P.estimerAnnee(40000, { ...base, plusValuesCapitaux: 1000 });
  assert.equal(pv.impotCapitaux, 128);
  assert.equal(pv.prelevementsSociaux - sans.prelevementsSociaux, 186);
});

// ---------- F5 : amende d'un compte crypto à l'étranger non déclaré : 750 € (1 500 € au-delà de 50 000 €) ----------
testVraisPerso('F5 : Binance (actifs numériques) : 750 € d’amende (1 500 € si > 50 000 €), comptes bancaires : 1 500 €', () => {
  const comptes = P.anneeEstimee().comptesEtranger;
  const binance = comptes.find((c) => /Binance/.test(c.nom)), bunq = comptes.find((c) => /bunq/.test(c.nom));
  assert.equal(/** @type {any} */ (binance).crypto, true);
  assert.match(binance.amende, /^750\s€.*1\s500\s€.*50\s000\s€/);
  assert.match(bunq.amende, /^1\s500\s€ d’amende sinon$/);
  assert.equal(FISCALITE.amendesComptesEtranger.compteActifsNumeriques, 750);
  const ecran = lire('public/perso.js');
  assert.doesNotMatch(ecran, /1 500 € d’amende sinon/);
  assert.match(ecran, /c\.amende/);
});

// ---------- Pinel et PFU : note « à vérifier » retirée (CGI art. 197, I, 5) ----------
test('Pinel non imputé sur le PFU : règle sourcée, plus de « à vérifier »', () => {
  const src = lire('api/_perso.js');
  assert.doesNotMatch(src, /Pinel : à vérifier/);
  assert.match(src, /CGI art\. 197, I, 5/);
  const base = { connus: [], per: 0, pinel: 100000 };
  const r = P.estimerAnnee(40000, { ...base, revenusCapitaux: 1000 });
  assert.equal(r.impotFinal, 0);
  assert.equal(r.impotCapitaux, 128); // le Pinel ne réduit pas l'impôt sur les revenus financiers
});
