// 26/11 : une case rouge est d'abord cherchée dans tout OneDrive (trouverAilleurs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { trouverAilleurs, marquerAilleurs, BIENS } from '../api/_lmnp.js';

const doc = (bien, id) => BIENS.find((b) => b.id === bien).docs.find((d) => d.id === id);
const f = (nom, dossier) => ({ nom, dossier, lien: 'x' });

test('relevé Poulet rangé ailleurs, même mois, nom qui cite le bien → trouvé', () => {
  const c = { periode: '2025-03', libelle: 'mars', etat: 'manque' };
  const t = trouverAilleurs(doc('lehavre', 'crg'), c, [f('2025-03 - Poulet - Relevé de gérance - Le Havre.pdf', '04 - Quotidien/Pièces jointes reçues/2025-04')], /havre|raspail/);
  assert.ok(t);
  assert.equal(marquerAilleurs(c, t).etat, 'ok');
});
test('autre mois, autre bien ou case déjà verte → rien', () => {
  const c = { periode: '2025-03', libelle: 'mars', etat: 'manque' };
  assert.equal(trouverAilleurs(doc('lehavre', 'crg'), c, [f('2025-04 - Poulet - Relevé de gérance - Le Havre.pdf', 'x')], /havre/), null);
  assert.equal(trouverAilleurs(doc('lehavre', 'crg'), c, [f('2025-03 - Relevé de gérance - Arles.pdf', 'x')], /havre/), null);
  assert.equal(trouverAilleurs(doc('lehavre', 'crg'), { ...c, etat: 'ok' }, [f('2025-03 - Poulet - Relevé de gérance - Le Havre.pdf', 'x')], /havre/), null);
});
test('« était dans Arles » au milieu du nom d’un document de Saint-Maurice → pas pris pour Arles', () => {
  const c = { periode: 'unique', libelle: 'une fois', etat: 'manque' };
  assert.equal(trouverAilleurs(doc('arles', 'diag'), c, [f('2025-02-26 - BS Diag Immo - Dossier de diagnostics (était dans Arles) - Saint-Maurice.pdf', '01 - Immobilier/11.LMNP/113-Saint-Maurice - Résidence principale/1 - Achat')], /arles|borie/), null);
});
test('document de l’exercice reçu l’année suivante qui cite l’exercice → trouvé', () => {
  const c = { periode: '2025', libelle: 'exercice 2025', etat: 'manque' };
  const liasse = BIENS.find((b) => b.id === 'fiscal').docs.find((d) => d.id === 'liasse');
  assert.ok(trouverAilleurs(liasse, c, [f('2026-05-02 - Liasse LMNP 2025 - Compta LMNP.pdf', 'Échanges')], /lmnp/));
});
