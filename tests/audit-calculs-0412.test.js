// 04/12/2026 : audit des calculs FCI / Chelsy / Perso / base commune / contrôles — chaque défaut corrigé est bloqué par un test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { testVraisLmnp, testVraisSocietes } from './aide-reglages-prives.js';
const { BASE, fusion, valeur, lireMontantFr, baseAffichee, modifierCommun } = await import('../api/_commun.js');
const P = await import('../api/_perso.js');
const F = await import('../api/_fci.js');
const C = await import('../api/_chelsy.js');
const { versCentimes, provisionsRededuites } = await import('../api/_controles.js');
const { FCI: CONFIG_FCI } = await import('../api/_config.js');
const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ---------- M3 : OneDrive en panne → l'écran le dit ----------
test('M3 : base commune illisible ou sans jeton → état « incomplet » / « horsLigne » rendu avec les chiffres', async () => {
  assert.deepEqual((await baseAffichee(async () => null)).etat, { horsLigne: true });
  const avant = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => '' });
  try {
    const r = await baseAffichee(async () => 'jeton-factice');
    assert.equal(r.etat.incomplet, true);
    assert.equal(valeur(r.base, 'per_ag2r', 2026), valeur(BASE, 'per_ag2r', 2026));
  } finally { globalThis.fetch = avant; }
  assert.equal((await baseAffichee(async () => { throw new Error('jeton en panne'); })).etat.incomplet, true);
});
test('M3 : les réponses perso / fci / chelsy portent l’état de lecture, les 3 écrans affichent le bandeau', () => {
  const home = lire('api/home.js');
  for (const f of ['etatPerso(base), ...etat', 'const e = await etatSociete(op, base);', 'return send(res, 200, { ...e, ...etat });']) assert.ok(home.includes(f), f); // 07/12 (T13) : FCI et Chelsy par le même chemin (api/_societes_modules.js)
  assert.doesNotMatch(home, /if \(at\) base = \(await lireCommun\(at\)\)\.base/);
  for (const f of ['public/perso.js', 'public/societe.js']) { // 07/12 (T13) : FCI et Chelsy sur un seul écran
    const js = lire(f);
    assert.match(js, /x\.incomplet \|\| x\.horsLigne/, f);
    assert.match(js, /\$\{alerteOneDrive\(d\)\}/, f);
  }
  assert.match(lire('public/comptes.js'), /d\.incomplet \|\| d\.horsLigne/);
});

// ---------- M4 : un seul sens pour le revenu de gérant (avant PER) ----------
test('M4 : premier affichage et « Calculer » avec le même montant donnent le même résultat', () => {
  const e = P.etatPerso(), d = P.anneeEstimee();
  const s = e.anEstime.sansSalaire;
  assert.deepEqual(P.estimerAnnee(s.revenuGerant, d), s);
  assert.deepEqual(P.estimerAnnee(String(s.revenuGerant).replace('.', ','), d), s); // valeur affichée dans le champ
  assert.equal(s.revenuGerant, d.revenuGerantSansSalaire + d.per);
  assert.doesNotMatch(lire('public/perso.js'), /perDeduit/);
  assert.match(lire('public/perso.js'), /avant plan retraite/);
});

// ---------- M5 : montant avec virgule et espaces ----------
test('M5 : « 35 000,50 » est lu 35 000,50 € ; illisible ou ambigu → refusé, jamais 0', () => {
  const d = P.anneeEstimee();
  assert.equal(P.estimerAnnee('35 000,50', d).revenuGerant, 35000.5);
  assert.equal(P.estimerAnnee('35 000', d).revenuGerant, 35000);
  for (const v of ['35.000', 'abc', '12 000 €uros']) assert.throws(() => P.estimerAnnee(v, d), (e) => e.illisible === true, v);
  assert.match(lire('api/home.js'), /if \(e\.illisible\) return send\(res, 400/);
  // même lecture côté écran (fonction lireMontant de public/perso.js)
  const src = lire('public/perso.js');
  const corps = src.slice(src.indexOf('function lireMontant(v) {'), src.indexOf('\n  }\n', src.indexOf('function lireMontant(v) {')) + 4);
  const lireMontant = new Function(corps + '; return lireMontant;')();
  assert.equal(lireMontant('35 000,50'), 35000.5);
  assert.equal(lireMontant('6.392,00'), 6392);
  assert.equal(lireMontant('6.392'), null);
  assert.equal(lireMontant('abc'), null);
  assert.match(src, /Montant illisible/);
});

// ---------- M6 : plafond de la déduction de 10 % ----------
test('M6 : déduction de 10 % plafonnée (config/fiscalite.json, source écrite)', async () => {
  const { FISCALITE } = await import('../api/_config.js');
  assert.ok(FISCALITE.deduction10.plafond > 14000 && /CGI art\. 83/.test(FISCALITE.deduction10.source));
  assert.equal(FISCALITE.deduction10.parAnnee['2024'].plafond, 14426);
  assert.equal(FISCALITE.deduction10.parAnnee['2024'].minimum, 504);
  const d = { connus: [], per: 0, pinel: 0 };
  assert.equal(P.estimerAnnee(200000, d).revenuImposable, 200000 - FISCALITE.deduction10.plafond);
  assert.equal(P.estimerAnnee(50000, d).revenuImposable, 45000); // sous le plafond : 10 %
  assert.equal(P.estimerAnnee(3000, d).revenuImposable, 3000 - FISCALITE.deduction10.minimum); // minimum
});

// ---------- M10 : années tirées des données ----------
test('M10 : années exposées par les 3 outils, onglets et textes sans année écrite en dur', () => {
  for (const e of [P.etatPerso(), F.etatFci(), C.etatChelsy()]) { assert.equal(e.annee, 2026); assert.equal(e.anneeCloturee, 2025); }
  for (const f of ['public/perso.js', 'public/societe.js']) { // 07/12 (T13) : FCI et Chelsy sur un seul écran
    const js = lire(f);
    assert.doesNotMatch(js, /'2026 en cours'|'2025 clôturé'/, f);
    assert.match(js, /à clôturer/, f);
  }
  const perso = lire('public/perso.js');
  assert.doesNotMatch(perso, /mai 2027|Pinel \(4 340|relance du 08\/12\/2026/);
  assert.doesNotMatch(perso, /RELANCE_FIDELIANCE = '20/); // 07/12 (T13) : mention ponctuelle datée retirée
  const comptes = lire('public/comptes.js');
  assert.match(comptes, /memes\(d\.annee \|\| AN,/);
  assert.doesNotMatch(lire('api/_perso.js').replace(/^\s*\/\/.*$/gm, ''), /, 202[56]\)/);
});

// ---------- M12 : revenus financiers ----------
test('M12 : revenus financiers au PFU (taux datés), 0 par défaut et point « à compléter » si comptes à l’étranger', () => {
  const t25 = P.tauxPfu(2025), t26 = P.tauxPfu(2026);
  assert.equal(Math.round((t25.impot + t25.sociaux) * 1000), 300);
  assert.equal(Math.round((t26.impot + t26.sociaux) * 1000), 314);
  const d = P.anneeEstimee();
  assert.equal(d.revenusCapitaux, 0);
  assert.equal(d.aCompleter.length, 1);
  assert.match(d.aCompleter[0], /à compléter/);
  const base = { connus: [], per: 0, pinel: 0 };
  const sans = P.estimerAnnee(40000, base), avec = P.estimerAnnee(40000, { ...base, revenusCapitaux: 1000 });
  assert.equal(avec.impotCapitaux, 128);
  assert.equal(avec.prelevementsSociaux - sans.prelevementsSociaux, 186);
  assert.equal(avec.totalAPayer - sans.totalAPayer, 314);
});

// ---------- B1 : perte fiscale Chelsy reportée ----------
testVraisSocietes('B1 : la perte fiscale Chelsy 2025 (−226 €) se reporte sur 2026, la perte 2026 est suivie', () => {
  const e = C.estimerAnnee();
  assert.equal(e.deficitsReportes, 226);
  assert.equal(e.deficitsFin, 226 - e.resultatFiscal); // perte 2026 ajoutée
  const s = C.estimerAnnee(BASE, { loyerToutLAnnee: false }); // bénéfice 452 € : 226 € effacés
  assert.equal(s.deficitsImputes, 226);
  assert.equal(s.resultatImposable, s.resultatFiscal - 226);
  assert.equal(s.impotAvantMecenat, C.impotSocietes(s.resultatFiscal - 226));
});

// ---------- B2 : pertes FCI jamais négatives, plafond 1 M€ + 50 % ----------
testVraisSocietes('B2 : report des pertes : jamais négatif, plafond 1 M€ + 50 % au-delà', () => {
  assert.deepEqual(C.reporterDeficits(219467, 300000), { imputes: 219467, imposable: 80533, fin: 0 });
  assert.deepEqual(C.reporterDeficits(5000000, 3000000), { imputes: 2000000, imposable: 1000000, fin: 3000000 });
  assert.deepEqual(C.reporterDeficits(100, -50), { imputes: 0, imposable: 0, fin: 150 });
  const f = CONFIG_FCI.annee2025.fiscal, avant = f.resultat;
  try {
    f.resultat = 300000; // année bénéficiaire au-delà des pertes antérieures
    const e = F.estimerAnnee(undefined, { missions: 100000 });
    assert.equal(e.deficitsReportes, 0);
    assert.equal(e.impot, C.impotSocietes(e.resultat));
  } finally { f.resultat = avant; }
  assert.equal(F.estimerAnnee().deficitsReportes, 262863);
  const g = F.estimerAnnee(BASE, { missions: 3000000 });
  assert.equal(g.deficitsImputes, 262863);
  assert.equal(g.deficitsFin, 0);
});

// ---------- B3 : seuil de recouvrement ----------
testVraisLmnp('B3 : impôt sur le revenu sous 61 € → 0 € à payer (seuil dans config/fiscalite.json)', () => {
  const d = { ...P.anneeEstimee(), pinel: 0 };
  let vu = 0;
  for (let g = 8000; g <= 16000; g += 50) {
    const e = P.estimerAnnee(g, d);
    if (e.impotCalcule > 0 && e.impotCalcule < P.SEUIL_RECOUVREMENT) { vu++; assert.equal(e.impotFinal, 0); assert.equal(e.nonRecouvre, true); }
    if (e.impotCalcule >= P.SEUIL_RECOUVREMENT) assert.equal(e.impotFinal, e.impotCalcule);
  }
  assert.ok(vu > 0, 'aucun cas sous le seuil testé');
  assert.equal(P.SEUIL_RECOUVREMENT, 61);
});

// ---------- B4 : « Total à payer » → « Impôt dû » ----------
test('B4 : l’écran parle d’« Impôt dû », pas de « Total à payer » (prélèvement à la source non déduit)', () => {
  const js = lire('public/perso.js');
  assert.doesNotMatch(js, /Total à payer/);
  assert.match(js, /Impôt dû pour/);
  assert.match(js, /prélevé à la source/);
});

// ---------- B6 : provisions redéduites ----------
test('B6 : 12 factures mensuelles ne déclenchent plus d’alerte par la somme ; janvier du même montant oui ; libellé générique vérifié', () => {
  const mois = (m, f = 'EDF') => Array.from({ length: 12 }, (_, i) => ({ Traitement: 'Charge', Fournisseur: f, 'Déductible': m, Bien: 'Studio', Date: `2026-${String(i + 1).padStart(2, '0')}-05` }));
  assert.deepEqual(provisionsRededuites([{ fournisseur: 'EDF', montant: 150, compte: '408100' }], mois(100)), []); // somme 1 200 > 150 : plus d'alerte
  const r = provisionsRededuites([{ fournisseur: 'EDF', montant: 100 }], mois(100));
  assert.equal(r.length, 1);
  assert.match(r[0].detail, /2026-01-05/);
  const sansJanvier = mois(100).slice(1);
  assert.deepEqual(provisionsRededuites([{ fournisseur: 'EDF', montant: 100 }], sansJanvier), []); // facture mensuelle récurrente
  const gen = [{ fournisseur: 'Factures non parvenues', montant: 480, compte: '408100' }];
  const l = (date, m = 480) => ({ Traitement: 'Charge', Fournisseur: 'Plombier Durand', 'Déductible': m, Bien: 'Studio', Date: date });
  assert.equal(provisionsRededuites(gen, [l('2026-01-12')]).length, 1);
  assert.equal(provisionsRededuites(gen, [l('2026-06-12')]).length, 0);
  assert.equal(provisionsRededuites(gen, [l('2026-01-12'), l('2026-01-02', -480)]).length, 0); // extourne
  // cas réel conservé : 5 × 225,60 = 1 128 € (somme exacte)
  const fid = Array.from({ length: 5 }, (_, i) => ({ Date: `2026-0${i + 2}-15`, Bien: 'Courbevoie', Fournisseur: 'Fideliance', 'Déductible': 225.6, Traitement: 'Charge' }));
  assert.equal(provisionsRededuites([{ fournisseur: 'Fideliance', montant: 1128 }], fid).length, 1);
});

// ---------- B7 : arrondi identique nombre / texte ----------
test('B7 : versCentimes arrondit pareil un nombre et son texte', () => {
  for (const v of [1.005, -0.005, 0.015, 2.675, 1084.645, 225.6, 123456.785]) assert.equal(versCentimes(v), versCentimes(String(v)), String(v));
  assert.equal(versCentimes(1e-7), 0);
  assert.equal(versCentimes(1.005), 101);
  assert.equal(versCentimes(-0.005), -1);
  assert.equal(versCentimes('1.234,56'), 123456);
});

// ---------- B8 : séparateur des milliers dans la base commune ----------
test('B8 : « 6.392,00 » lu 6 392 € ; « 6.392 » ambigu refusé et signalé', async () => {
  assert.deepEqual(lireMontantFr('6.392,00'), { n: 6392 });
  assert.deepEqual(lireMontantFr('3 912,60'), { n: 3912.60 }); // inventé
  assert.deepEqual(lireMontantFr('1.234.567'), { n: 1234567 });
  assert.match(lireMontantFr('6.392').erreur, /ambigu/);
  const ignorees = [];
  const b = fusion(BASE, { 'flux.loyer_bureau_sm_fci.annees.2026': '6.392,00', 'flux.per_ag2r.annees.2026': '6.392' }, ignorees);
  assert.equal(valeur(b, 'loyer_bureau_sm_fci', 2026), 6392);
  assert.equal(valeur(b, 'per_ag2r', 2026), valeur(BASE, 'per_ag2r', 2026)); // gardé, pas 6,392 €
  assert.equal(ignorees.length, 1);
  assert.equal(ignorees[0].chemin, 'flux.per_ag2r.annees.2026');
  const r = await modifierCommun('jeton-factice', 'flux.per_ag2r.annees.2026', '6.392'); // refusé avant toute lecture OneDrive
  assert.match(r.erreur, /ambigu/);
  assert.match(lire('api/home.js'), /ignorees \? \{ ignorees \} : \{\}/);
});

// ---------- B11 : mois de loyer connus : une seule valeur pour le calcul et le libellé ----------
testVraisSocietes('B11 : le libellé du loyer suit le nombre de mois connus de la configuration', () => {
  const est = CONFIG_FCI.estimation, avant = est.moisLoyerConnus;
  try {
    est.moisLoyerConnus = 8;
    const e = F.estimerAnnee(), c = F.estimerAnnee(BASE, { loyerToutLAnnee: true });
    assert.match(e.charges[0].libelle, /janvier à août/);
    assert.equal(c.charges[0].montant, Math.round(valeur(BASE, 'loyer_bureau_sm_fci', 2026) / 8 * 12));
  } finally { est.moisLoyerConnus = avant; }
  assert.match(F.estimerAnnee().charges[0].libelle, /janvier à juillet/);
  assert.match(C.estimerAnnee(BASE, { loyerToutLAnnee: false }).charges[0].libelle, /janvier à octobre/);
  assert.equal(C.moisRestants(7), 'd’août à décembre');
  assert.doesNotMatch(lire('public/societe.js'), /reprend d’août à décembre/);
  assert.doesNotMatch(lire('public/societe.js'), /continue en novembre et décembre<\/label>/);
});
