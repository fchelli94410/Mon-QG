// D357 (16/12/2026) : une dépense payée par l'agence sur le compte du gérant (relevé de gérance lu) que le registre classe « Exclu »
// (refacturée au locataire : pas une charge) au même montant, même bien, même mois, une seule ligne possible, est expliquée :
// elle ne bloque plus le mois du relevé. Une dépense sans ligne, ou avec deux lignes possibles, bloque toujours. Noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { depensesAgenceExpliquees } = await import('../api/_compta_cashflow.js');

const d = (montant, mois = '2031-01', bien = 'B') => ({ montant, sens: 'debit', libelle: 'DUPONTEL intervention', compte: 'compte du gérant G', bien, versement: `g|${bien}|${mois}`, fichier: 'r.pdf' });
const ex = (montant, date = '2031-01', bien = 'B', traitement = 'Exclu') => ({ bien, date, montant, traitement, fournisseur: 'J. Dupontel', objet: 'Intervention (refacturée au locataire)' });

test('BLOQUANT D357 : dépense de l\'agence = ligne Exclu du même bien, même mois, même montant → expliquée', () => {
  assert.deepEqual([...depensesAgenceExpliquees([d(86)], [ex(8600)])], [0]);
});

test('BLOQUANT D357 : autre montant, autre mois, autre bien, ligne Charge, ou deux lignes possibles → pas expliquée', () => {
  assert.equal(depensesAgenceExpliquees([d(86)], [ex(8601)]).size, 0);
  assert.equal(depensesAgenceExpliquees([d(86)], [ex(8600, '2031-02')]).size, 0);
  assert.equal(depensesAgenceExpliquees([d(86)], [ex(8600, '2031-01', 'C')]).size, 0);
  assert.equal(depensesAgenceExpliquees([d(86)], [ex(8600, '2031-01', 'B', 'Charge')]).size, 0);
  assert.equal(depensesAgenceExpliquees([d(86)], [ex(8600), ex(8600, '2031-01-20')]).size, 0);
});

test('BLOQUANT D357 : une ligne Exclu n\'explique qu\'une seule dépense', () => {
  assert.equal(depensesAgenceExpliquees([d(86), d(86)], [ex(8600)]).size, 0);
});

test('BLOQUANT D357 : retenue dont le justificatif nomme un export de plateforme (CSV) = pièce nommée ; « à trouver » jamais', async () => {
  const { pieceDe } = await import('../api/_compta_cashflow.js');
  assert.equal(pieceDe({ justificatif: 'Export Airbnb LMNP31/B/2031-12 - Airbnb - Montant payé (colonne Frais de service)' }, { comment: 'retenu' }, []).statut, 'jointe');
  assert.equal(pieceDe({ justificatif: 'LMNP31/B/versements.csv' }, { comment: 'retenu' }, []).statut, 'jointe');
  assert.equal(pieceDe({ justificatif: 'export à trouver' }, { comment: 'retenu' }, []).statut, 'manquante');
});

test('BLOQUANT D357 (relecture) : ligne Exclu non refacturée (doublon) ou fournisseur absent du libellé → pas expliquée ; export « à faire » jamais une pièce', async () => {
  assert.equal(depensesAgenceExpliquees([d(86)], [{ ...ex(8600), objet: 'Doublon facture' }]).size, 0);
  assert.equal(depensesAgenceExpliquees([d(86)], [{ ...ex(8600), fournisseur: 'Autre Artisan' }]).size, 0);
  const { pieceDe } = await import('../api/_compta_cashflow.js');
  for (const j of ['export à faire', 'export à demander', "pas d'export", 'Export non reçu']) assert.equal(pieceDe({ justificatif: j }, { comment: 'retenu' }, []).statut, 'manquante', j);
  assert.equal(pieceDe({ justificatif: 'LMNP31/B/versements.csv' }, { comment: 'bouton' }, []).statut, 'manquante');
});
