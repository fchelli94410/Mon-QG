// Point 3 (13/12/2026, D93) : relevés Société Générale 2026 « mal lus ». Le détail d'un paiement carte à l'étranger
// (« 15/09 788,74 EUR THAILANDE », ligne en retrait sous l'opération) était pris pour une NOUVELLE opération : date « 15/09 »
// et montant « 09 788,74 » lus ensemble = débit fantôme de 9 788,74 € sans libellé. 12 débits fantômes en 2026 (5 129 ;
// 29 250 ; 9 788,74 ; 10 775,54 ; 21,60 ×3 ; 17,46 ; 6 ; 17,81 ; 92,33 ; 29,04), relevés juin à novembre.
// Mise en page reprise des vrais relevés (pdftotext -layout), montants et marchands réels, sans numéro de compte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireColonnes } from '../robots/pointage.mjs';

const ENTETE = '    Date           Valeur                                 Nature de l\'opération                                                  Débit                    Crédit';
const RELEVE = [ENTETE,
  ' 17/09/2026 17/09/2026                  FRAIS PAIEMENT HORS ZONE EURO                                  1,58',
  '                                        CARTE X6649',
  '                                        14/09 21,60 EUR ETATS-UNIS D',
  ' 17/09/2026 17/09/2026                  FRAIS RETRAIT HORS ZONE EURO                                  24,30',
  '                                        CARTE X6649',
  '                                        15/09 788,74 EUR THAILANDE',
  ' 19/09/2026 19/09/2026                  COTISATION JAZZ                                                9,00',
  ' 23/06/2026 23/06/2026                  FRAIS RETRAIT HORS ZONE EURO                                  24,19',
  '                                        CARTE X6649',
  '                                        18/06 29.250,00 THB THAILANDE',
  '                                        31/05 129,00 THB THAILANDE',
  '                                        22/10 6,00 USD ETATS-UNIS D'].join('\n');

test('D93 : le détail d’un paiement carte en devise (jj/mm montant DEVISE PAYS) n’est jamais une opération', () => {
  const ops = lireColonnes(RELEVE, { an: 2026, moisFin: 9 });
  assert.deepEqual(ops.map((o) => [o.date, o.montant, o.sens]), [['2026-09-17', 1.58, 'debit'], ['2026-09-17', 24.3, 'debit'], ['2026-09-19', 9, 'debit'], ['2026-06-23', 24.19, 'debit']]);
  assert.ok(ops.every((o) => /\p{L}/u.test(o.libelle)), 'chaque opération garde son libellé');
  assert.match(ops[1].libelle, /CARTE X6649 \/ 15\/09 788,74 EUR THAILANDE/, 'le détail reste lisible dans le libellé de l’opération');
});

test('D93 : une vraie opération datée jj/mm (LCL, BRED) reste lue', () => {
  const t = ['DATE LIBELLE VALEUR DEBIT CREDIT', '06.01 PRLV SEPA ASSURANCE 06.01.26 15,88'].join('\n');
  assert.equal(lireColonnes(t, { an: 2026, moisFin: 1 }).length, 1);
});
