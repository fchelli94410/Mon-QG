// D197 (15/12/2026) : relevé du Crédit Agricole scanné (sans texte) : lu par l'OCR gratuit de l'appli (Tesseract), puis
// accepté SEULEMENT si ancien solde + crédits − débits = nouveau solde ET si les opérations redonnent les deux totaux au centime.
// Textes réels lus par l'OCR de l'appli sur les 4 relevés FCI 2025 scannés (bruit de l'OCR gardé : « | », « 1) », « Oo »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireReleveCA, normaliserOCR } from '../api/_releves.js';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('releves-ocr-fci-2025/');

const lire = (n) => donnee(`releves-ocr-fci-2025/${n}.txt`, 'utf8');
const somme = (r, s) => Math.round(r.operations.filter((o) => o.sens === s).reduce((t, o) => t + o.montant * 100, 0)) / 100;

testD('D197 : les 4 relevés FCI 2025 scannés tombent juste après OCR', () => {
  const attendus = { '2025-09-excedent': [3000, 0, 1], '2025-10-excedent': [10000, 0, 2], '2025-11-excedent': [0, 577.69, 1], '2025-12-courant': [8472.46, 1927.47, 20] };
  for (const [n, [deb, cre, nb]] of Object.entries(attendus)) {
    const r = lireReleveCA(lire(n), { an: 2025 });
    assert.deepEqual(r.erreurs, [], n);
    assert.equal(r.ocr, true, `${n} marqué lu par OCR`);
    assert.equal(r.operations.length, nb, `${n} nombre d'opérations`);
    assert.equal(somme(r, 'debit'), deb, `${n} débits`);
    assert.equal(somme(r, 'credit'), cre, `${n} crédits`);
  }
  const d = lireReleveCA(lire('2025-12-courant'), { an: 2025 });
  assert.ok(d.operations.some((o) => o.montant === 1200 && o.sens === 'credit' && /Panda/.test(o.libelle)));
  assert.ok(d.operations.some((o) => o.montant === 509.23 && o.sens === 'credit'));
});

testD('D197 : un chiffre mal lu par l\'OCR fait refuser le relevé (jamais un montant faux accepté)', () => {
  const faux = lire('2025-12-courant').replace('283,82', '288,82');
  const r = lireReleveCA(faux, { an: 2025 });
  assert.equal(r.operations.length, 0);
  assert.ok(r.erreurs.length);
});

test('D197 : la mise en forme de l\'OCR ne touche pas un texte de PDF normal', () => {
  assert.equal(normaliserOCR('Ancien solde créditeur au 31.12.2024 16 579,59'), 'Ancien solde créditeur au 31.12.2024 16 579,59'); // inventé
  assert.equal(normaliserOCR('=== OCR ===\n| || Ancien solde créditeur au 31.05.2025 1) 33 619,75 |').split('\n')[1], 'Ancien solde créditeur au 31.05.2025 33 619,75');
  assert.equal(normaliserOCR('=== OCR ===\nLL | Total des opérations 10000,00| |').split('\n')[1], 'Total des opérations 10 000,00');
  assert.equal(normaliserOCR('=== OCR ===\n[11.12 | 11.12 [Intérêts Dat Prof Revenu 5 | | 109,12| O|').split('\n')[1], '11.12 11.12 Intérêts Dat Prof Revenu 5 109,12 ¨');
});

test('D197 (relecture) : marques ôtées seulement après un montant', () => {
  assert.equal(normaliserOCR('=== OCR ===\n05.12 | 05.12 |Prlv Sepa Edf SA').split('\n')[1], '05.12 05.12 Prlv Sepa Edf SA');
  assert.equal(normaliserOCR('=== OCR ===\n17.12 | 17.12 |Virement Panda 1 200,00 1)').split('\n')[1], '17.12 17.12 Virement Panda 1 200,00 ¨');
});
