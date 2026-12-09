// 07/12 (point 38, COL21) : relevé des moyennes BCE par le robot (scripts/taux-bce.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireCsvBce, fusionnerBce, urlCsv, ligneCsv, formater } from '../scripts/taux-bce.mjs';

const VRAI = JSON.parse(readFileSync(new URL('../config/taux-bce.json', import.meta.url), 'utf8'));
const ENTETE = 'KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE,OBS_STATUS,TITLE';
/** CSV construit à partir du vrai fichier (années relevées le 07/12), plus des lignes en option. */
function csv(extra = []) {
  const l = [ENTETE];
  for (const [an, t] of Object.entries(VRAI.annees)) for (const [d, v] of Object.entries(t)) l.push(`EXR.A.${d}.EUR.SP00.A,A,${d},EUR,SP00,A,${an},${v},A,"${d}/Euro, moyenne"`);
  return l.concat(extra).join('\n');
}

test('ligne CSV : virgule entre guillemets gardée dans le champ', () => {
  assert.deepEqual(ligneCsv('a,"b, c",d'), ['a', 'b, c', 'd']);
  assert.deepEqual(ligneCsv('"x ""y""",z'), ['x "y"', 'z']);
});

test('lecture : colonnes prises par leur nom, années et devises du vrai fichier relues à l’identique', () => {
  const lu = lireCsvBce(csv());
  assert.deepEqual(lu, VRAI.annees);
  assert.throws(() => lireCsvBce('A,B,C\n1,2,3'), /illisible/);
  assert.throws(() => lireCsvBce(''), /vide/);
});

test('année finie publiée : ajoutée avec toutes les devises du fichier, date du relevé et URL mises à jour', () => {
  const devs = Object.keys(VRAI.annees['2025']);
  const lignes = devs.map((d, i) => `EXR.A.${d}.EUR.SP00.A,A,${d},EUR,SP00,A,2026,${1 + i / 10},A,x`);
  const r = fusionnerBce(VRAI, lireCsvBce(csv(lignes)), '2027-01-06');
  assert.equal(r.ok, true);
  assert.deepEqual(r.ajoutees, ['2026']);
  assert.deepEqual(Object.keys(r.bce.annees['2026']), devs);
  assert.equal(r.bce.releveLe, VRAI.releveLe); // date du relevé des années déjà écrites gardée
  assert.deepEqual(r.bce.releves, { 2026: '2027-01-06' });
  assert.match(r.bce.url, /format=csvdata.*endPeriod=2026/);
  assert.deepEqual(r.bce.annees['2025'], VRAI.annees['2025']); // rien d'autre ne change
});

test('jamais l’année en cours, jamais une année incomplète', () => {
  const une = 'EXR.A.USD.EUR.SP00.A,A,USD,EUR,SP00,A,2026,1.17,A,x';
  assert.deepEqual(fusionnerBce(VRAI, lireCsvBce(csv([une])), '2027-01-06').ajoutees, []); // USD seul : incomplète
  const devs = Object.keys(VRAI.annees['2025']);
  const toutes = devs.map((d) => `EXR.A.${d}.EUR.SP00.A,A,${d},EUR,SP00,A,2026,1.1,A,x`);
  assert.deepEqual(fusionnerBce(VRAI, lireCsvBce(csv(toutes)), '2026-12-07').ajoutees, []); // 2026 pas finie
});

test('relecture différente d’une année déjà écrite : rien n’est écrit, erreur dite', () => {
  const faux = csv().replace(`,2025,${VRAI.annees['2025'].USD},`, ',2025,1.5,');
  const r = fusionnerBce(VRAI, lireCsvBce(faux), '2027-01-06');
  assert.equal(r.ok, false);
  assert.match(r.erreur, /2025 USD/);
  assert.equal(r.bce, VRAI);
});

test('URL : devises et 1re année lues dans le fichier, fin = année écoulée (rien en dur)', () => {
  const u = urlCsv(VRAI, '2027-01-06');
  assert.match(u, /format=csvdata/);
  assert.match(u, /startPeriod=2023&endPeriod=2026/);
  assert.ok(u.includes(`A.${Object.keys(VRAI.annees['2025']).join('+')}.EUR`));
});

test('robot de janvier : branche claude/ et demande de fusion en brouillon, jamais main ni recette', () => {
  const y = readFileSync(new URL('../.github/workflows/taux-bce.yml', import.meta.url), 'utf8');
  assert.match(y, /br="claude\/taux-bce-\$ANNEES"/);
  assert.match(y, /pulls\?state=open/); // branche sans demande ouverte = robot en rouge
  // C93 (09/12) : surveillé par le serveur comme tous les robots GitHub (api/_orga_robots.js › robotsGithub), plus par surveillance.yml
  assert.doesNotMatch(readFileSync(new URL("../api/_orga_robots.js", import.meta.url), "utf8"), /GITHUB_A_PART = \[[^\]]*taux-bce/);
  assert.match(y, /draft=true/);
  assert.doesNotMatch(y, /push origin (main|recette|HEAD:)/);
});

test('valeur provisoire (OBS_STATUS autre que A) ou autre série : jamais prise', () => {
  const devs = Object.keys(VRAI.annees['2025']);
  const prov = devs.map((d) => `EXR.A.${d}.EUR.SP00.A,A,${d},EUR,SP00,A,2026,1.1,P,x`);
  assert.deepEqual(fusionnerBce(VRAI, lireCsvBce(csv(prov)), '2027-01-06').ajoutees, []);
  const autre = devs.map((d) => `EXR.A.${d}.EUR.SP00.E,A,${d},EUR,SP00,E,2026,1.1,A,x`);
  assert.deepEqual(fusionnerBce(VRAI, lireCsvBce(csv(autre)), '2027-01-06').ajoutees, []);
});

test('année déjà écrite absente de la réponse : rien n’est écrit', () => {
  const sans = csv().split('\n').filter((l) => !l.includes(',2023,')).join('\n');
  const r = fusionnerBce(VRAI, lireCsvBce(sans), '2027-01-06');
  assert.equal(r.ok, false);
  assert.match(r.erreur, /2023 .* absent/);
});

test('fichier réécrit : même présentation que le fichier écrit à la main (une année par ligne)', () => {
  const brut = readFileSync(new URL('../config/taux-bce.json', import.meta.url), 'utf8');
  assert.equal(formater(VRAI), brut);
});
