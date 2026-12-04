import test from 'node:test';
import assert from 'node:assert/strict';
const { centimes, dotationAchat, repartirParMois, moisCites, calculerChiffres, fiscalite, ligneLiasse, categorieImmo } = await import('../api/_lmnp.js');

test('centimes : valeurs piégeuses des flottants (0,29 ; 1,15 ; 1,005) et refus des 3 décimales', () => {
  assert.equal(centimes('0,29'), 29); assert.equal(centimes('1,15'), 115); assert.equal(centimes(1.005), 100);
  assert.equal(centimes('1 234,56'), 123456); assert.equal(centimes('12,345'), null); assert.equal(centimes('abc'), null);
  assert.equal(centimes(''), 0); assert.equal(centimes(null), 0); assert.equal(centimes(-5.5), -550); assert.equal(centimes('-5,5'), -550);
  assert.equal(centimes(Infinity), null);
});
test('dotationAchat : prorata au jour près, durée lue (« amorti N ans »), « déjà compté » = 0, date absente ou hors année = erreur', () => {
  assert.deepEqual(dotationAchat(120000, '2026-07-01', 'amorti 10 ans', 2026), { duree: 10, jours: 184, dotation: 6049 });
  // 04/12 (audit LMNP-H9) : sans date d'achat, plus d'année pleine inventée : erreur, dotation 0
  assert.deepEqual(dotationAchat(120000, '', '', 2026), { duree: 10, jours: 0, dotation: 0, erreur: "date d'achat absente" });
  assert.equal(dotationAchat(120000, '2026-01-01', 'amorti sur 5 ans', 2026).dotation, 24000);
  assert.equal(dotationAchat(120000, '2026-01-01', '5 ans', 2026).duree, 10, '« 5 ans » seul (garantie ?) ne donne pas la durée');
  assert.equal(dotationAchat(120000, '2026-07-01', 'déjà compté', 2026).dotation, 0);
  assert.equal(dotationAchat(120000, '2026-01-01', 'amorti 0 an', 2026).duree, 10);
  assert.match(dotationAchat(120000, '2025-07-01', 'amorti 10 ans', 2026).erreur, /hors de l'année 2026/); // acheté l'an dernier : à l'onglet Amortissements
  assert.equal(dotationAchat(120000, '2026-12-31', 'amorti 10 ans', 2026).jours, 1);
});
test('repartirParMois : N x M exact, mois unique, plusieurs mois sans détail, montant qui ne tombe pas juste', () => {
  assert.deepEqual(repartirParMois('2026-06', 'Loyers janv.-juin (6 x 620)', 372000).mois.map((x) => [x.mois, x.montant]), [[1, 62000], [2, 62000], [3, 62000], [4, 62000], [5, 62000], [6, 62000]]);
  assert.deepEqual(repartirParMois('2026-03', 'Loyers mars', 100000).mois, [{ mois: 3, montant: 100000 }]);
  assert.deepEqual(repartirParMois('2026-09', 'Booking janv.-sept.', 50000), { mois: [], periode: '1-9' });
  assert.equal(repartirParMois('2026-06', 'Loyers janv.-juin (6 x 620)', 372001).mois.length, 0);
  assert.equal(repartirParMois('2026-03', 'Loyers février', 100000).mois.length, 0);
  assert.deepEqual(moisCites('de oct. à janv.'), [10, 1]);
});
test('ligneLiasse et categorieImmo', () => {
  assert.equal(ligneLiasse('Impôts', ''), 244); assert.equal(ligneLiasse('Prêt', 'Intérêts'), 294); assert.equal(ligneLiasse('Prêt', 'Assurance'), 242); assert.equal(ligneLiasse('Gestion', ''), 242);
  assert.equal(categorieImmo('Canapé meuble'), 'Mobilier'); assert.equal(categorieImmo('Chauffe-eau'), 'Agencements'); assert.equal(categorieImmo('Terrain'), 'Terrains'); assert.equal(categorieImmo('Construction'), 'Constructions');
});
test('fiscalite : amortissement plafonné au résultat, reports utilisés dans l\'ordre, marge', () => {
  const f = fiscalite(302000, 506049, 10000, 200000);
  assert.equal(f.imposable, 0); assert.equal(f.reportsFin.ard, 404049); assert.equal(f.reportsFin.deficits, 10000); assert.equal(f.marge, 414049);
  const g = fiscalite(1000000, 400000, 50000, 100000);       // 10 000 − 4 000 amort − 1 000 ARD − 500 déficit = 4 500 imposables
  assert.equal(g.imposable, 450000); assert.equal(g.reportsFin.ard, 0); assert.equal(g.reportsFin.deficits, 0); assert.equal(g.marge, 0);
  const h = fiscalite(-30000, 50000, 0, 0);                  // perte : déficit créé, amortissement entièrement reporté
  assert.equal(h.imposable, 0); assert.equal(h.reportsFin.deficits, 30000); assert.equal(h.reportsFin.ard, 50000);
});
test('calculerChiffres : jeu de référence calculé à la main, au centime', () => {
  const R = (Date, Objet, Montant, c = 'Oui', Source = 'Airbnb') => ({ Bien: 'Arles', Date, Objet, Montant, 'Compté': c, Source, Remarque: '' });
  const C = (Cat, Objet, ttc, ded, Trait, Date = '2026-02-01', Remarque = '') => ({ Bien: 'Arles', Date, 'Catégorie': Cat, Fournisseur: 'F', Objet, 'Montant TTC': ttc, 'Déductible': ded, Traitement: Trait, Remarque });
  const ch = calculerChiffres({
    an: 2026,
    recettes: [R('2026-03', 'Loyers mars', 1000), R('2026-06', 'Loyers janv.-juin (6 x 620)', 3720), R('2026-09', 'Booking janv.-sept.', 500, 'Oui', 'Booking'), R('2026-04', 'x', 200, 'Non')],
    charges: [C('Assurance', 'PNO', 300, 300, 'Charge'), C('Impôts', 'Taxe foncière', 800, 800, 'Charge'), C('Prêt', 'Intérêts prêt', 1000, 1000, 'Charge'), C('Gestion', 'Conciergerie', 120, 100, 'Charge'), C('Mobilier', 'Canapé', 1200, 0, 'À amortir', '2026-07-01', '10 ans')],
    amortissements: [{ Bien: 'Arles', Composant: 'Construction', Montant: 5000 }],
    reports: [{ Nature: 'Déficit', Montant: 100 }, { Nature: 'Amortissement', Montant: 2000 }]
  });
  assert.deepEqual(ch.erreurs, []);
  assert.deepEqual(ch.total, { recettes: 522000, charges: 220000, avantAmort: 302000, amort: 506049 });
  assert.deepEqual(ch.parLigne, { 242: 40000, 244: 80000, 294: 100000 });
  const a = ch.biens.find((b) => b.nom === 'Arles');
  assert.equal(a.recettes, 522000); assert.equal(a.recurrentes, 10000);
  assert.deepEqual(a.parMois.slice(0, 6), [62000, 62000, 162000, 62000, 62000, 62000]);
  assert.equal(a.aDetailler.length, 1); assert.equal(a.aDetailler[0].montant, 50000);
  assert.equal(ch.dotationsParCategorie.Mobilier, 6049); assert.equal(ch.dotationsParCategorie.Constructions, 500000);
  assert.equal(ch.fiscal.imposable, 0); assert.equal(ch.fiscal.reportsFin.ard, 404049);
  for (const b of ch.biens) if (b.nom !== 'Arles') assert.equal(b.recettes + b.charges + b.amort, 0);
});
test('calculerChiffres : bien inconnu, montant illisible, déductible > montant = erreurs signalées, rien d\'inventé', () => {
  const ch = calculerChiffres({ an: 2026, recettes: [{ Bien: 'Paris', Montant: 10, 'Compté': 'Oui' }, { Bien: 'Arles', Montant: 'abc', 'Compté': 'Oui' }],
    charges: [{ Date: '2026-05-02', Bien: 'Arles', 'Montant TTC': 10, 'Déductible': 20, Traitement: 'Charge', 'Catégorie': 'Divers' }, { Bien: 'Arles', 'Montant TTC': 'x', 'Déductible': 1, Traitement: 'Charge' }],
    amortissements: [{ Bien: 'Arles', Montant: 'zz' }], reports: [] });
  assert.equal(ch.erreurs.length, 5);
  assert.equal(ch.total.recettes, 0);
});

test('bornes : N x M sans mois cités, 12 mois pile, 13 refusé, déductible = montant accepté, catégories cumulées', () => {
  assert.deepEqual(repartirParMois('2026-06', 'Loyers (3 x 100)', 30000).mois.map((x) => x.mois), [4, 5, 6]);
  assert.deepEqual(repartirParMois('2026-12', 'Loyers (12 x 100)', 120000).mois.map((x) => x.mois), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(repartirParMois('2026-12', 'Loyers (13 x 100)', 130000).mois.length, 0);
  assert.equal(repartirParMois('2026-03', 'Loyers (3 x 100)', 30000).mois.length, 3);
  assert.equal(repartirParMois('2026-02', 'Loyers (3 x 100)', 30000).mois.length, 0);       // débuterait avant janvier
  assert.deepEqual(repartirParMois('2026-01', 'Loyer (1 x 100)', 10000).mois, [{ mois: 1, montant: 10000 }]);
  const L = (cat, ttc, ded) => ({ Date: '2026-05-02', Bien: 'Arles', 'Montant TTC': ttc, 'Déductible': ded, Traitement: 'Charge', 'Catégorie': cat, Objet: 'o' });
  const ch = calculerChiffres({ an: 2026, recettes: [], amortissements: [], reports: [], charges: [L('Assurance', 100, 100), L('Assurance', 50, 50), L('Divers', 10, 10)] });
  assert.deepEqual(ch.erreurs, []);
  assert.deepEqual(ch.biens.find((b) => b.nom === 'Arles').parCategorie, [{ nom: 'Assurance', montant: 15000 }, { nom: 'Divers', montant: 1000 }]);
  assert.equal(calculerChiffres({ an: 2026, recettes: [], amortissements: [], reports: [], charges: [L('Divers', 10, 10.01)] }).erreurs.length, 1);
});
