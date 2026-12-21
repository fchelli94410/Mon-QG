// Lot FCI-31e-2 (plan /mnt/project-files/refaire-zero/fci/plan-31e2.md v1) : raisons finales des lignes « à prouver » : aucune ne
// renvoie à un lot ; pièce à fournir écrite ; recherche faite lue en config par entité et exercice. Test écrit avant le code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAISONS, raisonFamille, reglesDe, jugerBanqueEntite } from '../compta/faits/banque-entite.js';
import { RAISONS_FRAIS } from '../compta/faits/frais-entite.js';

test('FCI31e2-1 : aucune raison ne renvoie à un lot ; familles 3 à 15 (sauf 8, 9, 14) : pièce à fournir', () => {
  for (const [f, r] of Object.entries(RAISONS)) assert.ok(!/\blot\b/i.test(r), `famille ${f} : ${r}`);
  for (const [k, r] of Object.entries(RAISONS_FRAIS)) assert.ok(!/\blot\b/i.test(r), `frais ${k} : ${r}`);
  for (const f of [3, 4, 5, 6, 7, 10, 11, 12, 13, 15]) assert.match(RAISONS[f], /pièce à fournir : /, `famille ${f}`);
});

test('FCI31e2-2 : recherche faite lue en config (familles 3, 4, 5, 15) ; absente ou autre exercice = « non faite »', () => {
  const cfg = { recherches: { 2025: { 3: 'texte inventé 3', 4: 'texte inventé 4', 5: 'texte inventé 5' } } };
  for (const f of [3, 4, 5]) assert.equal(raisonFamille(f, cfg, 2025), `${RAISONS[f]} ; recherche : texte inventé ${f}`);
  for (const f of [3, 4, 5, 15]) {
    assert.equal(raisonFamille(f, cfg, 2024), `${RAISONS[f]} ; recherche : non notée pour l'exercice`);
    assert.equal(raisonFamille(f, {}, 2025), `${RAISONS[f]} ; recherche : non notée pour l'exercice`);
  }
  // relecture 1 : famille 15 sans recherche notée = jamais un texte d'une autre famille
  assert.equal(raisonFamille(15, cfg, 2025), `${RAISONS[15]} ; recherche : non notée pour l'exercice`);
  assert.equal(raisonFamille(6, cfg, 2025), RAISONS[6]);
  const fci = reglesDe('FCI');
  assert.ok(fci.recherches && typeof fci.recherches['2025']['3'] === 'string' && !fci.recherches['2025']['15']);
  assert.ok(!/\d{5,}|\d+,\d\d/.test(JSON.stringify(fci.recherches)), 'aucun n° ni montant');
  const j = jugerBanqueEntite({ an: 2025, lignes: [{ id: 'u', compte: 'fci-ca-courant', date: '2025-01-06', montant: -100, libelle: '06.01 Prlv URSSAF D Ile De France' }], cfg: fci }); // inventé
  assert.equal(j.lignes[0].raison, raisonFamille(3, fci, 2025));
});
