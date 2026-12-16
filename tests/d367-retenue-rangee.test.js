// D367 (16/12/2026) : retenue d'une plateforme déduite d'un versement relié (comment « retenu »), colonne Justificatif « Rangé »
// (ou « Rangé (8 PDF) ») et objet qui nomme la pièce (facture n°…, export …) = pièce nommée, pas encore relue. « Rangé » seul,
// objet sans pièce ou objet qui dit la pièce absente : manquante (inchangé). Bouton : jamais par l'export (comme D357).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { pieceDe } = await import('../api/_compta_cashflow.js');

const R = { comment: 'retenu' };
test('BLOQUANT D367 : Rangé + objet qui nomme la facture ou l’export = pièce nommée', () => {
  assert.equal(pieceDe({ justificatif: 'Rangé (8 PDF)', objet: 'Commission septembre (facture 1234 : commission 407,80 + frais 25,96)' }, R, []).statut, 'jointe');
  assert.equal(pieceDe({ justificatif: 'Rangé', objet: 'Frais de service janvier (export Plateforme « Montant payé » du 08/12/2031, réservation X : 79,02)' }, R, []).statut, 'jointe');
});
test('BLOQUANT D367 : Rangé seul, objet sans pièce, pièce dite absente, bouton par export → manquante', () => {
  assert.equal(pieceDe({ justificatif: 'Rangé', objet: 'Frais de service janvier' }, R, []).statut, 'manquante');
  assert.equal(pieceDe({ justificatif: 'Rangé', objet: 'Commission (facture manquante)' }, R, []).statut, 'manquante');
  assert.equal(pieceDe({ justificatif: 'Rangé', objet: 'Commission (pas de facture)' }, R, []).statut, 'manquante');
  assert.equal(pieceDe({ justificatif: 'Rangé', objet: 'Frais (export du 08/12)' }, { comment: 'bouton' }, []).statut, 'manquante');
});

test('relecture D367 : justificatif « Rangé : manquant / ? », pièce attendue, « frais de facturation » sans numéro → manquante', () => {
  for (const [j, o] of [['Rangé : manquant', 'Commission (facture 1234)'], ['Rangé ?', 'Commission (facture 1234)'], ['Rangé (à trouver)', 'Commission (facture 1234)'],
    ['Rangé', 'Commission (facture 1234 pas reçue)'], ['Rangé', 'Commission (facture 1234 à fournir)'], ['Rangé', 'Frais de facturation'], ['Rangé', 'Frais (export à venir)']])
    assert.equal(pieceDe({ justificatif: j, objet: o }, R, []).statut, 'manquante', `${j} / ${o}`);
});
