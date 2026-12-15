// Lecture du « Rapport de gestion mensuel » de la conciergerie (preuve des loyers LMNP) : textes FICTIFS (année 2031,
// propriétés inventées), même mise en page que les vrais rapports (page 1, retours à la ligne du PDF).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireRapportConciergerie, sommeConciergerie, centimes } from '../api/_compta_releve_conciergerie.js';

const rapport = ({ mois = 'Août 2031', prop = 'ZZ - Studio Test - Alpha', enc = '1500.40', frais = [], du = '0.00' } = {}) => [
  'Rapport de gestion mensuel', `Période : ${mois}`, 'Propriété', prop, 'Résumé financier', 'REVENUS',
  `Total encaissé sur les plateformes ${enc} €`, 'FRAIS DÉDUITS', ...frais, 'MONTANT DÛ AU CLIENT', `${du} €`,
  'Cleerz - Conciergerie immobilière Page 1 / 4 Généré le 02/09/2031 à 10:00',
].join('\n');
const FRAIS = (refact) => [
  'Frais de ménage facturés -240.00 €', 'Prestation de blanchisserie', 'professionnelle – lavage du linge', 'facturée', '-0.00 €',
  'Commission conciergerie -277.29 € (22% sur 1260.40 €)', 'Frais de consommables -21.12 €',
  ...(refact ? [`Factures fournisseur refacturées -${refact} € (détail en annexe)`] : []), 'Remise +10.00 €',
];

test('rapport complet : encaissé, retenues (remise en moins, refacturation comprise), dû, au centime', () => {
  const r = lireRapportConciergerie(rapport({ frais: FRAIS('12.50'), du: '959.49' }), 'f1.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.source, 'cleerz', 'nom lu au pied de page');
  assert.equal(r.mois, '2031-08');
  assert.equal(r.propriete, 'ZZ - Studio Test - Alpha');
  assert.equal(r.encaisse, 150040);
  assert.equal(r.retenues, 24000 + 0 + 27729 + 2112 + 1250 - 1000);
  assert.equal(r.du, 95949);
  assert.equal(r.lignes.length, 6, 'le « 22% sur … » non signé n\'est pas compté');
});

test('écart d\'un centime entre encaissé − retenues et dû = erreur', () => {
  const r = lireRapportConciergerie(rapport({ frais: FRAIS(''), du: '971.98' }), 'f1.pdf');
  assert.equal(r.erreurs.length, 1);
  assert.match(r.erreurs[0], /≠ dû/);
});

test('mois vide (tout à 0) : lu sans erreur', () => {
  const frais = ['Frais de ménage facturés -0.00 €', 'Commission conciergerie -0.00 € (22% sur 0.00 €)', 'Remise +0.00 €'];
  const r = lireRapportConciergerie(rapport({ mois: 'Février 2031', enc: '0.00', frais, du: '0.00' }), 'vide.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual([r.mois, r.encaisse, r.retenues, r.du], ['2031-02', 0, 0, 0]);
});

test('texte illisible : erreurs, jamais de chiffre inventé', () => {
  const r = lireRapportConciergerie('Rapport de gestion mensuel sans rien', 'x.pdf');
  assert.equal(r.encaisse, null);
  assert.equal(r.du, null);
  assert.equal(r.mois, null);
  assert.ok(r.erreurs.length >= 3);
});

test('deux annonces d\'un même logement s\'additionnent ; un doublon (même propriété, même mois) n\'est pas compté deux fois', () => {
  const a = lireRapportConciergerie(rapport({ frais: FRAIS(''), du: '971.99' }), 'f1.pdf');
  const b = lireRapportConciergerie(rapport({ prop: 'ZZ - Studio Test - Beta', enc: '100.00', frais: ['Frais de ménage facturés -60.00 €', 'Commission conciergerie -8.80 € (22% sur 40.00 €)', 'Remise +0.00 €'], du: '31.20' }), 'f2.pdf');
  const [m] = sommeConciergerie([a, b, { ...a, fichier: 'copie.pdf' }]);
  assert.equal(m.mois, '2031-08');
  assert.equal(m.encaisse, 160040);
  assert.equal(m.du, 97199 + 3120);
  assert.equal(m.encaisse - m.retenues, m.du);
  assert.equal(m.erreurs.length, 1, 'doublon signalé');
});

test('centimes : formats lus', () => {
  assert.equal(centimes('1800.15'), 180015);
  assert.equal(centimes('1 800,15'), 180015);
  assert.equal(centimes('0.00'), 0);
  assert.equal(centimes('12'), null);
});
