// Faille A16 (exigence T4) : LMNP 2025 refait case par case depuis le FEC de Fideliance (02/12/2026) = liasse déposée
// (comptes annuels et liasse fiscale 2025 rectifiés, pages 14 à 22 : 2033-A, 2033-B, 2031).
import test from 'node:test';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('lmnp-fec-2025.txt');
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFEC } from '../api/_fec.js';
import { liasseIS } from '../api/_liasse_is.js';
import { fiscalite } from '../api/_lmnp_calculs.js';

const pris = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));

testD('LMNP 2025 : FEC Fideliance → 2033-A, 2033-B et 2031 déposées, au centime arrondi', () => {
  const fec = parseFEC(donnee('lmnp-fec-2025.txt'));
  assert.deepEqual(fec.erreurs, []);
  const l = liasseIS(fec, { fiscal: { deficitsAvant: 0, acomptes: 0, distributions: 0 } });
  assert.deepEqual(l.erreurs, []);
  // 2033-B (page 15) : chiffre d'affaires 66 435, charges externes 36 035, impôts 3 214, dotations 29 926, intérêts 7 330, perte 10 069
  assert.deepEqual(pris(l.b.cases, ['218', '232', '242', '244', '254', '264', '270', '294', '310']),
    { 218: 66435, 232: 66435, 242: 36035, 244: 3214, 254: 29926, 264: 69175, 270: -2739, 294: 7330, 310: -10069 });
  // 2033-A (page 14) : immobilisations brutes 715 194, amortissements 158 553, compte de l'exploitant 94 353, emprunts 471 324, total 556 640
  assert.deepEqual(pris(l.a.cases, ['028', '030', '110', '120', '156', '176', '180']),
    { '028': 715194, '030': 158553, 110: 715194, 120: 94353, 156: 471324, 176: 472356, 180: 556640 });
  // LMNP (art. 39 C) : l'amortissement ne crée pas de déficit → 10 069 € non déduits (case 318), résultat fiscal 0 (2031 ligne 1)
  const avant = (l.b.cases['310'] + l.b.cases['254']) * 100;
  const f = fiscalite(avant, l.b.cases['254'] * 100, 0, 0, 2025);
  assert.equal((l.b.cases['254'] * 100 + f.etapes[0].montant) / 100, 10069);
  assert.equal(f.imposable, 0);
});
