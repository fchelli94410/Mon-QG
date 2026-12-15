// D226 (15/12/2026) : recette ajoutée et ligne corrigée du registre LMNP : validations pures (rien deviné, trace obligatoire).
// Données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
const R = await import('../api/_lmnp_registre_lignes.js');
const B = ['Appart A', 'Appart B'];

test('recette : bien connu, date, montant lisible, source, objet et remarque (pièce lue) obligatoires', () => {
  const ok = R.ligneRecetteValide({ date: '2031-11', bien: 'Appart A', source: 'Gérant', objet: 'Loyer novembre', montant: 594, compte: 'Oui', remarque: 'relevé du gérant de novembre' }, B);
  assert.deepEqual(ok.valeurs, ['2031-11', 'Appart A', 'Gérant', 'Loyer novembre', 594, 'Oui', 'relevé du gérant de novembre']);
  assert.ok(R.ligneRecetteValide({ ...ok, date: '2031-11', bien: 'Inconnu', source: 'x', objet: 'y', montant: 1, remarque: 'relevé du gérant' }, B).erreur);
  assert.ok(R.ligneRecetteValide({ date: '2031-11', bien: 'Appart A', source: 'x', objet: 'y', montant: 1, compte: 'Oui', remarque: 'vu' }, B).erreur, 'remarque trop courte');
  assert.ok(R.ligneRecetteValide({ date: '2031-11', bien: 'Appart A', source: 'x', objet: 'y', montant: 1, compte: 'Peut-être', remarque: 'relevé du gérant' }, B).erreur);
  assert.ok(R.ligneRecetteValide({ date: '2031-13-45', bien: 'Appart A', source: 'x', objet: 'y', montant: 1, remarque: 'relevé du gérant' }, B).erreur);
});

test('correction : une raison, quelque chose à changer, déductible avec le montant des Charges, jamais plus que le montant', () => {
  const base = { onglet: 'Charges', date: '2031-07', bien: 'Appart B', objet: 'Ménage juillet', raison: 'facture F-1 : 7 x 31 = 217' };
  assert.ok(R.correctionValide({ ...base }, B).erreur, 'rien à changer');
  assert.ok(R.correctionValide({ ...base, montant: 217 }, B).erreur, 'déductible manquant');
  assert.ok(R.correctionValide({ ...base, montant: 217, deductible: 300 }, B).erreur, 'déductible > montant');
  assert.ok(R.correctionValide({ ...base, montant: 217, deductible: 217, raison: 'car' }, B).erreur, 'raison trop courte');
  assert.ok(R.correctionValide({ ...base, onglet: 'Description', montant: 1, deductible: 1 }, B).erreur, 'seuls Charges et Recettes');
  const ok = R.correctionValide({ ...base, montant: 217, deductible: 217 }, B);
  assert.deepEqual(ok.ch, { montant: 217, deductible: 217 });
  assert.deepEqual(R.correctionValide({ ...base, onglet: 'Recettes', nouvel_objet: 'Loyers janv.-sept.' }, B).ch, { objet: 'Loyers janv.-sept.' });
});

test('ligne cherchée par date, bien et objet (mois écrit seul ou date Excel) ; 1re ligne de la plage lue', () => {
  const v = [['Date', 'Bien', 'Catégorie', 'Fournisseur', 'Objet'], ['2031-07', 'Appart B', 'Ménage', 'X', 'Ménage juillet'], ['2031-07-10', 'Appart B', 'Ménage', 'X', 'ménage JUILLET '], ['2031-07', 'Appart A', 'Ménage', 'X', 'Ménage juillet']];
  assert.equal(R.lignesTrouvees(v, 'Charges', { date: '2031-07', bien: 'Appart B', objet: 'Ménage juillet' }).length, 2, 'deux lignes = refus à l’écriture');
  assert.equal(R.lignesTrouvees(v, 'Charges', { date: '2031-07-10', bien: 'Appart A', objet: 'Ménage juillet' }).length, 1);
  assert.equal(R.premiereLigne('Charges!A1:J186'), 1);
  assert.equal(R.premiereLigne('Recettes!B3:G40'), 3);
});

test('relecture D226 : « Compté » jamais supposé ; déductible jamais seul', () => {
  assert.ok(R.ligneRecetteValide({ date: '2031-11', bien: 'Appart A', source: 'x', objet: 'y', montant: 1, remarque: 'relevé du gérant' }, B).erreur);
  assert.ok(R.correctionValide({ onglet: 'Charges', date: '2031-07', bien: 'Appart B', objet: 'Ménage juillet', deductible: 10, raison: 'facture F-1 relue' }, B).erreur);
});
