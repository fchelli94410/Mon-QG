// 14/12/2026 (D186, COL5) : relevé Trade Republic du 13/12/2026, lignes recopiées telles que pdftotext -layout les donne.
// « mars », « mai », « juin », « août » s'écrivent sans point et « 16 / sept. » est coupé sur 2 lignes : avant, ces opérations
// étaient sautées sans rien dire (67 opérations lues sur 129 ; 1 995,59 € de sorties lues sur 4 861,36 €). Contrôle ajouté : total lu = synthèse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireTradeRepublic, ecartSyntheseTR } from '../robots/pointage.mjs';
import { ligneMalLue } from '../api/_marchands.js';

const ENTETE = '                                                                                                           ENTRÉE      SORTIE';
const L = [
  'Compte courant             0,00 €                            100,00 €                  59,94 €                                     40,06 €',
  ENTETE,
  '08 janv.',
  '         Virement     Incoming transfer from Franck Franck (FR00)                                         100,00 €              100,00 €',
  '2026',
  '',
  '18 mai    Exécution',
  '                    Savings plan execution XF000BTC0017 Bitcoin, quantity: 0.000146                                   9,94 €     90,06 €',
  '2026      d\'ordre',
  '',
  '16',
  '           Exécution',
  'sept.                Savings plan execution XF000BTC0017 Bitcoin, quantity: 0.000147                                  9,97 €      80,09 €',
  '           d\'ordre',
  '2026',
  '',
  '03 mars Exécution',
  '                  Buy trade IE00B4NCWG09 iShares Physical Silver ETC, quantity: 1.0                                   40,03 € 40,06 €',
  '2026    d\'ordre',
];

test('Trade Republic : mois sans point (mai, mars) et date coupée (16 / sept.) lus, libellé propre', () => {
  const ops = lireTradeRepublic(L.join('\n'));
  assert.deepEqual(ops.map((o) => [o.date, o.montant, o.sens]), [
    ['2026-01-08', 100, 'credit'], ['2026-05-18', 9.94, 'debit'], ['2026-09-16', 9.97, 'debit'], ['2026-03-03', 40.03, 'debit']]);
  for (const o of ops) assert.equal(ligneMalLue(o.libelle), false);
  assert.match(ops[2].libelle, /^Savings plan execution XF000BTC0017 Bitcoin/); // « sept. » retiré du libellé
});

test('relecture : un libellé qui commence par un nom de mois garde son mot', () => {
  const ops = lireTradeRepublic([ENTETE, '12 févr.', '         Avoir        Mai Thai Restaurant                                                                     13,50 € 86,50 €', '2026'].join('\n'));
  assert.equal(ops.length, 1);
  assert.match(ops[0].libelle, /Mai Thai Restaurant/);
});

test('Trade Republic : total lu = synthèse du relevé, sinon écart dit (jamais corrigé)', () => {
  const texte = L.join('\n');
  const ops = lireTradeRepublic(texte);
  assert.equal(ecartSyntheseTR(texte, ops), null);
  const manque = ecartSyntheseTR(texte, ops.filter((o) => !o.date.startsWith('2026-03')));
  assert.match(manque, /sorties 19,91 €\) différentes de la synthèse du relevé \(entrées 100,00 €, sorties 59,94 €\)/);
  assert.match(ecartSyntheseTR('pas de synthèse', ops), /introuvable : contrôle du total impossible, à vérifier/); // relecture : jamais sauté en silence
});
