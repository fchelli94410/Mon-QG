// 05/12 (COL12) : le compte-titres FCI n'a pas été téléchargé, les cases orange « à vérifier » étaient devinées.
// La banque juge : un coupon sur le relevé exige l'avis ; un mois couvert sans mouvement est sans objet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerParBanque, relevesPourBanque, SOCIETES } from '../api/_gestion.js';

const coupons = { id: 'coupons', banque: { releve: /esp[èe]ces titres/i, op: /^(coupons?|dividendes?)\b/i } };
const especes = { id: 'especes', banque: { releve: /esp[èe]ces titres/i } };
const octobre = { nom: '2026-10 - Releve CA Especes titres - FCI.pdf', du: '2026-07-31', au: '2026-10-31',
  operations: [{ date: '2026-10-02', libelle: 'Coupons Stmicroelectron', montant: 8.07, sens: 'credit' }] };
const cs = ['2026-08', '2026-09', '2026-10', '2026-11'].map((periode) => ({ periode, etat: 'a_verifier' }));

test('coupon sur le relevé : avis exigé ; août et septembre couverts sans coupon : sans objet ; novembre non couvert : à vérifier', () => {
  const r = jugerParBanque(coupons, cs, [octobre]);
  assert.deepEqual(r.map((c) => c.etat), ['ok', 'ok', 'manque', 'a_verifier']);
  assert.equal(r[0].decision, 'sansobjet');
  assert.match(r[0].motif, /31\/07\/2026 au 31\/10\/2026/);
  assert.match(r[2].motif, /Coupons Stmicroelectron 8,07 € le 02\/10\/2026/);
});

test('relevé espèces : un mois couvert est ok par ce relevé, jamais deviné ; sans relevé rien ne change', () => {
  const r = jugerParBanque(especes, cs, [octobre]);
  assert.deepEqual(r.map((c) => c.etat), ['ok', 'ok', 'ok', 'a_verifier']);
  assert.equal(r[1].fichiers[0].nom, octobre.nom);
  assert.deepEqual(jugerParBanque(especes, cs, []), cs);
  assert.deepEqual(jugerParBanque({ id: 'x' }, cs, [octobre]), cs);
});

test('une case déjà tranchée ou manquante n’est pas touchée', () => {
  const r = jugerParBanque(coupons, [{ periode: '2026-08', etat: 'manque' }, { periode: '2026-09', etat: 'ok' }], [octobre]);
  assert.deepEqual(r.map((c) => c.etat), ['manque', 'ok']);
});

test('relevés lus parmi les fichiers déjà listés ; relevé illisible dit, jamais tu', async () => {
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci');
  const lus = new Map([['x', { fichiers: [{ id: 'a', nom: '2026-10 - Releve CA Especes titres - FCI.pdf' }, { id: 'b', nom: '2026-04 - Releve CA Especes titres - FCI.pdf' }, { id: 'c', nom: '2026-10 - autre.pdf' }] }]]);
  const textes = { a: 'Ancien solde créditeur au 31.07.2026 100,00\n02.10 23.09 Coupons Stmicroelectron 8,07 ¨\nTotal des opérations 8,07\nNouveau solde créditeur au 31.10.2026 108,07', b: 'rien' };
  const { banque, erreurs } = await relevesPourBanque('t', fci, 2026, lus, async (at, f) => textes[f.id]);
  const l = banque.get('coupons');
  assert.equal(l.length, 1);
  assert.equal(l[0].du, '2026-07-31');
  assert.equal(l[0].operations[0].montant, 8.07);
  assert.equal(erreurs.length, 1);
  assert.match(erreurs[0], /2026-04 .*illisible/);
});

// 06/12 (COL12, suite) : toutes les entrées d'argent des relevés des sociétés sont jugées, pas seulement les coupons du
// compte-titres : reconnue (règle du relevé ou famille connue : coupons, dividendes, loyers, remboursements) = classée ;
// inconnue = question obligatoire ; mois couvert sans entrée = sans objet ; mois non couvert = jamais deviné.
import { jugerEntrees } from '../api/_banque_entrees.js';
import { debitsSociete } from '../api/_gestion.js';
import { aTrancherGestion } from '../api/_garde.js';
import { GESTION } from '../api/_config.js';

const familles = GESTION.entrees.familles;
const entree = (date, libelle, montant, compte = '512001') => ({ compte, date, libelle, montant, sens: 'credit' });
const entrees = [
  entree('2026-08-03', 'Coupon Totalenergies', 12.5, '512300'),
  entree('2026-08-05', 'Dividende Bnp Paribas', 40, '512300'),
  entree('2026-10-04', 'Virement Locataire Loyer Octobre', 650),
  entree('2026-10-12', 'Avoir Edf Regularisation', 50),
  entree('2026-10-20', 'Virement Up My Factory', 1200),
  entree('2026-10-25', 'Virement Sarl Xyz Conseil', 300),
  { compte: '512001', date: '2026-10-26', libelle: 'Prlv Sfr', montant: 30, sens: 'debit' }
];
const reglesFci = [{ re: 'Up My Factory', compte: '411', lib: 'Règlement client', sens: 'credit' }, { re: 'Sfr', compte: '626000', sens: 'debit' }];

test('entrée reconnue = classée (règle du relevé, puis famille connue) ; entrée inconnue = question obligatoire', () => {
  const r = jugerEntrees({ operations: entrees, regles: reglesFci, familles });
  assert.equal(r.total, 6, 'les débits ne sont pas jugés ici');
  assert.deepEqual(r.lignes.map((l) => l.sorte || l.compteProbable || l.statut), ['coupon', 'coupon', 'loyer', 'remboursement', '411', 'question']);
  assert.equal(r.classees, 5);
  assert.equal(r.bloquant, true);
  assert.deepEqual(r.questions.map((q) => q.cle), ['banque|512001|2026-10-25|300.00']);
  assert.match(r.questions[0].question, /Entrée de 300,00 € le 25\/10\/2026 sur le compte 512001 \(« Virement Sarl Xyz Conseil »\) : c'est quoi \?/);
});

test('question tranchée (decider_gestion) = décidée, plus bloquante ; sans famille connue, coupons, loyer et avoir deviennent des questions', () => {
  const r = jugerEntrees({ operations: entrees, regles: reglesFci, familles, decisions: { 'banque|512001|2026-10-25|300.00': 'entrée : apport d’un client, facture 2026-14' } });
  assert.equal(r.bloquant, false);
  assert.equal(r.decidees, 1);
  const sans = jugerEntrees({ operations: entrees, regles: reglesFci, familles: [] });
  assert.equal(sans.questions.length, 5); // coupon, dividende, loyer, avoir et l’inconnue
});

test('mois par compte : couvert sans entrée = sans objet ; entrées classées = jugé ; inconnue = question ; trou = non couvert', () => {
  const couverture = [
    { compte: '512001', du: '2026-07-31', au: '2026-08-31' },
    { compte: '512001', du: '2026-09-30', au: '2026-10-15' },
    { compte: '512001', du: '2026-10-15', au: '2026-10-31' },
    { compte: '512300', du: '2026-07-31', au: '2026-08-31' }
  ];
  const r = jugerEntrees({ operations: entrees, regles: reglesFci, familles, couverture });
  assert.deepEqual(r.mois.map((m) => `${m.compte} ${m.mois} ${m.etat}`), [
    '512001 2026-08 sans objet', '512001 2026-09 non couvert', '512001 2026-10 question', '512300 2026-08 jugé'
  ]);
  assert.deepEqual(jugerEntrees({ operations: [], couverture: [couverture[0]] }).mois, [{ compte: '512001', mois: '2026-08', entrees: 0, questions: 0, etat: 'sans objet' }]);
});

test('écran de la société : les entrées du relevé sont jugées avec les débits ; la nuit en fait un point à trancher', async () => {
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci');
  const aout = 'Ancien solde créditeur au 31.07.2026 1 030,00\n15.08 15.08 Prlv Sfr 30,00 ¨\nTotal des opérations 30,00\nNouveau solde créditeur au 31.08.2026 1 000,00';
  const sept = 'Ancien solde créditeur au 31.08.2026 1 000,00\n03.09 03.09 Virement Sarl Xyz Conseil 300,00 ¨\n10.09 10.09 Avoir Edf Regularisation 50,00 ¨\nTotal des opérations 350,00\nNouveau solde créditeur au 30.09.2026 1 350,00';
  const lire = async () => ({ 512001: [{ nom: '2026-08 cc.pdf', texte: aout }, { nom: '2026-09 cc.pdf', texte: sept }] });
  const { juge, erreurs } = await debitsSociete('t', fci, 2026, new Map(), {}, lire);
  assert.deepEqual(erreurs, []);
  assert.equal(juge.entrees.total, 2);
  assert.equal(juge.entrees.questions.length, 1);
  assert.equal(juge.entrees.questions[0].libelle, 'Virement Sarl Xyz Conseil');
  assert.match(juge.entrees.consigne, /question obligatoire/);
  assert.equal(juge.bloquant, true);
  assert.deepEqual(juge.entrees.mois.map((m) => `${m.mois} ${m.etat}`), ['2026-08 sans objet', '2026-09 question']);
  const l = aTrancherGestion([{ nom: 'FCI', groupes: [], banque: juge }]);
  assert.ok(l.some((x) => x === "FCI · banque : 1 entrée d'argent inconnue, question obligatoire (03/09/2026 Virement Sarl Xyz Conseil 300 €)"), l.join(' | '));
});
