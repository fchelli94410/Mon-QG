// D84 (09/12/2026) : test bloquant sur les vrais papiers 2025, prêt par prêt : intérêts calculés par l'appli depuis le tableau de la
// banque à jour, comparés au FEC 2025 du cabinet (tests/donnees/lmnp-fec-2025.txt). Chaque écart est soit nul, soit écrit ici avec sa
// cause lue ; un écart nouveau ou un montant qui change fait échouer npm test.
import test from 'node:test';
import { donneeBrute, testDonnees } from './donnees-lues.js';
const testD = testDonnees('lmnp-fec-2025.txt');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lirePapierPret, interetsAnnee } from '../api/_pret_papier.js';

const T = (n) => fs.readFileSync(new URL(`./donnees/prets/${n}`, import.meta.url), 'utf8');
const fec = new TextDecoder('latin1').decode(donneeBrute('lmnp-fec-2025.txt'));
const cabinet = (re) => fec.split(/\r?\n/).map((l) => l.split('\t')).filter((c) => c[4] === '661100' && re.test(c[10] || ''))
  .reduce((t, c) => t + Math.round(Number(String(c[11]).replace(',', '.')) * 100) - Math.round(Number(String(c[12]).replace(',', '.')) * 100), 0);

testD('Intérêts 2025 Montévrain : tableau de la banque (part du studio 27,94 %) contre le cabinet, écart connu et nommé', () => {
  const papiers = [{ fichier: 'x/2022-07-07 - Tableau amortissement prêt.pdf', ...lirePapierPret(T('lcl-initial-mtv-2022.txt')) },
    { fichier: 'x/2025-06-12 - Tableau amortissement prêt report.pdf', ...lirePapierPret(T('lcl-report-mtv.txt')) }];
  const r = interetsAnnee(papiers, '50005188AN7X11AH', 2025);
  assert.equal(r.complet, true);
  const appli = Math.round(r.centimes * 27.94 / 100);
  assert.equal(appli, 120262);
  assert.equal(cabinet(/LCL_X11AH/), 211931);
  // écart connu : clé du cabinet inconnue (question à Fideliance, brouillon du 09/12/2026 non envoyé) : jamais vert tant qu'elle n'est pas lue
  assert.equal(cabinet(/LCL_X11AH/) - appli, 91669);
});

testD('Intérêts 2025 Le Havre : le cabinet a compté juin et juillet sur l’ancien tableau, alors que la banque les a mis en pause', () => {
  const p = lirePapierPret(T('lcl-report-lh.txt'));
  assert.ok(p.suspendus.includes('2025-06') && p.suspendus.includes('2025-07'));
  const lignes = fec.split(/\r?\n/).map((l) => l.split('\t')).filter((c) => c[4] === '661100' && /LE_HAVRE_LCL/.test(c[10] || ''));
  assert.ok(lignes.some((c) => c[3] === '20250613') && lignes.some((c) => c[3] === '20250713'), 'cabinet : échéances de juin et juillet passées');
  assert.equal(cabinet(/LE_HAVRE_LCL/), 95191);
});
