// D229 (G1 de l'audit expert-comptable du 15/12/2026 ; Franck : « la banque est le seul juge ») : BLOQUANT. Pour chaque relevé
// lu : solde d'ouverture + mouvements lus = solde de clôture, au centime ; sinon l'appartement du compte attitré est « non arrêté ».
// Données fictives (année 2031, comptes et biens inventés).
import test from 'node:test';
import assert from 'node:assert/strict';
const { soldesReleve, controleSoldes } = await import('../robots/releves_lecture.mjs');
const { cashflowLMNP, soldesDuBien } = await import('../api/_compta_cashflow.js');

test('BLOQUANT : soldes lus sur les formats usuels (ancien/nouveau, précédent/final, ouverture/clôture, débiteur)', () => {
  assert.deepEqual(soldesReleve('Relevé\nAncien solde au 01/03/2031     1 234,56\n05/03 CB X 10,00\nNouveau solde au 31/03/2031    1 224,56\n'), { ouverture: 123456, cloture: 122456 });
  assert.deepEqual(soldesReleve('Solde précédent 100.00\nop\nVotre solde final 80.00'), { ouverture: 10000, cloture: 8000 });
  assert.deepEqual(soldesReleve("Solde d'ouverture 50,00 €\nSolde de clôture 25,00 € débiteur"), { ouverture: 5000, cloture: -2500 });
  assert.equal(soldesReleve('Aucune ligne de solde ici\n05/03 CB X 10,00'), null, 'introuvable = null, jamais deviné');
});

test('BLOQUANT : ouverture + crédits − débits = clôture, sinon écart au centime', () => {
  const s = { ouverture: 100000, cloture: 95000 };
  assert.equal(controleSoldes(s, [{ montant: 60, sens: 'debit' }, { montant: 10, sens: 'credit' }]).ecart, 0);
  assert.equal(controleSoldes(s, [{ montant: 60, sens: 'debit' }]).ecart, 1000, 'un crédit de 10 € manque');
  assert.equal(controleSoldes(null, []), null);
});

const bc = [[/^Banque A/, /appart un/i], [/^Banque C/, /appart un|appart deux/i]];
const rel = (compte, ecart, mois = '2031-03') => ({ compte, nom: `${mois} - Releve ${compte}.pdf`, mois, soldes: ecart == null ? null : { ouverture: 0, cloture: ecart, mouvements: 0, ecart } });

test('BLOQUANT : écart sur un compte attitré = appartement « non arrêté » ; compte partagé non compté ; soldes non lus dits', () => {
  const s = soldesDuBien([rel('Banque A', 0), rel('Banque A', 1234, '2031-04'), rel('Banque C', 99), rel('Banque A', null, '2031-05')], 'Appart un', ['Appart un', 'Appart deux'], 2031, bc);
  assert.equal(s.controles, 1); assert.equal(s.ecarts.length, 1); assert.equal(s.ecarts[0].ecart, 1234); assert.equal(s.nonLus.length, 1);
  const r = cashflowLMNP({ an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'Appart un', lignesRecettes: [], lignesCharges: [] }, { nom: 'Appart deux', lignesRecettes: [], lignesCharges: [] }],
    pointage: { lignes: [], releves: [rel('Banque A', 1234)] }, config: [], biensCompte: bc });
  const b = r.biens.find((x) => x.nom === 'Appart un');
  assert.equal(b.complet, false);
  assert.ok(r.alertes.some((a) => /Appart un : non arrêté, soldes de la banque faux/.test(a.texte) && /12,34 €/.test(a.detail)));
  assert.deepEqual(b.preuve.soldes, { justes: 0, ecarts: 1, nonLus: 0 });
  assert.equal(r.total.complet, false, 'le total n’est pas arrêté non plus');
});

test('relecture D229 : vrais formats (date à points, « créditeur au », « Solde au » bunq, autre sous-compte, report de page)', () => {
  assert.deepEqual(soldesReleve('Ancien solde créditeur au 31.03.2031     224,56\nop\nNouveau solde créditeur au 30.04.2031     1 004,56'), { ouverture: 22456, cloture: 100456 });
  assert.deepEqual(soldesReleve('Ancien solde débiteur au 31.03.2031  12,00\nNouveau solde créditeur au 30.04.2031  3,00'), { ouverture: -1200, cloture: 300 });
  assert.deepEqual(soldesReleve('Solde au 2031-01-01: 0,00 €\n2031-01-05 CB 10,00\nSolde au 2031-01-31: 90,00 €'), { ouverture: 0, cloture: 9000 });
  assert.deepEqual(soldesReleve('bunq Arles Solde au 2031-01-01: 5,00 €\nbunq Ville Solde au 2031-01-01: 7,00 €\nbunq Arles Solde au 2031-01-31: 6,00 €\nbunq Ville Solde au 2031-01-31: 9,00 €', ['bunq Ville']), { ouverture: 500, cloture: 600 });
  assert.deepEqual(soldesReleve('Ancien solde 10,00\nSolde intermédiaire de fin de page 55,00\nNouveau solde 20,00'), { ouverture: 1000, cloture: 2000 });
});

test('D243 BLOQUANT : relevé à colonnes Débit/Crédit (solde débiteur lu à la colonne) et à 2 postes dans le même fichier', () => {
  const t = [
    'Relevé d\'opérations du poste principal',
    '    Date                     Référence           Débit            Crédit',
    '    05.12          Solde précédent            1.000,00',
    '    09.12   Prélèvement SEPA      0092         50,00',
    '                   Total des mouvements          50,00',
    '    02.01          Nouveau solde              1.050,00',
    'Relevé d\'opérations poste annexe',
    '  Date                     Référence             Débit            Crédit',
    '  26.09          Solde précédent                                   10,00',
    '  31.12   Intérêts créditeurs   2190                               100,00',
    '  02.01          Nouveau solde                                    110,00',
  ].join('\n');
  const s = soldesReleve(t);
  assert.deepEqual(s, { ouverture: -100000 + 1000, cloture: -105000 + 11000, postes: 2 });
  assert.equal(controleSoldes(s, [{ montant: 50 }, { montant: 100, sens: 'credit' }]).ecart, 0);
  // un seul poste, solde créditeur (colonne Crédit) : signe gardé
  assert.deepEqual(soldesReleve(t.split('\n').slice(6).join('\n')), { ouverture: 1000, cloture: 11000 });
});

test('D243 relecture : solde en texte libre = sens écrit gardé ; encadré de résumé en double jamais additionné', () => {
  const h = '  Date     Libellé            Débit        Crédit';
  assert.deepEqual(soldesReleve([h, 'Solde précédent au 31/10/2031 : 1 234,56', 'Nouveau solde au 30/11 : 1 300,00'].join('\n')), { ouverture: 123456, cloture: 130000 });
  assert.deepEqual(soldesReleve(['Ancien solde 100,00', 'Nouveau solde 120,00', h, '  Solde précédent                     100,00', '  Nouveau solde                       120,00'].join('\n')), { ouverture: 10000, cloture: 12000 });
  // même compte répété page après page (clôture = ouverture suivante) : 1re ouverture, dernière clôture
  assert.deepEqual(soldesReleve([h, '  Solde précédent                     100,00', '  Nouveau solde                       120,00', h, '  Solde précédent                     120,00', '  Nouveau solde                       150,00'].join('\n')), { ouverture: 10000, cloture: 15000 });
});
