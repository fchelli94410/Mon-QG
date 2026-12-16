// D366 (16/12/2026) : pièce d'achat nommée au registre. (1) « Prélèvement » dans la colonne Justificatif n'est pas « relevé » :
// une facture nommée + le prélèvement qui l'a payée = pièce nommée. (2) « preuve d'achat » rangée = pièce (Rangé + objet qui la
// nomme). Restent refusés : « Relevé … (pas de facture) », « sans preuve d'achat », « preuve d'achat introuvable ».
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { pieceAchatNommee } = await import('../api/_compta_paiements.js');

test('BLOQUANT D366 : facture nommée + « prélèvement » dans le justificatif = pièce nommée', () => {
  assert.equal(pieceAchatNommee({ justificatif: 'Facture Fournisseur R1 152,21 € ; prélèvement « 1er Prelevement Fournisseur » du 18/03', objet: 'Électricité' }), true);
});
test('BLOQUANT D366 : relevé bancaire seul, toujours refusé', () => {
  assert.equal(pieceAchatNommee({ justificatif: 'Relevé banque (pas de facture)', objet: 'x' }), false);
  assert.equal(pieceAchatNommee({ justificatif: 'Facture ; voir relevé', objet: 'x' }), false);
});
test('BLOQUANT D366 : « preuve d’achat » rangée = pièce ; sans / introuvable = non', () => {
  assert.equal(pieceAchatNommee({ justificatif: 'Rangé', objet: "Filtres (preuve d'achat rangée, 9,99)" }), true);
  assert.equal(pieceAchatNommee({ justificatif: "Preuve d'achat marchand 9,99", objet: 'Filtres' }), true);
  assert.equal(pieceAchatNommee({ justificatif: 'Rangé', objet: "Filtres (sans preuve d'achat)" }), false);
  assert.equal(pieceAchatNommee({ justificatif: "Preuve d'achat introuvable", objet: 'Filtres' }), false);
});

test('relecture D366 : « pas de facture », « aucune facture », « facture non fournie » = pas de pièce', () => {
  for (const j of ['Pas de facture', 'Aucune facture', 'Facture non fournie']) assert.equal(pieceAchatNommee({ justificatif: j, objet: 'x' }), false, j);
});
