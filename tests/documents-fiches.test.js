import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentsPourDossiers, motsForts } from '../api/_dossiers.js';

const fiche = (attend) => ({ id: 'x', titre: 'T', fiche: { ou: '', attend, etape: '', histo: [] } });

test('23/11 raté BRED : l\'attestation rangée est reliée à la fiche qui l\'attendait', () => {
  const d = fiche('attestation intérêts 2025 à recevoir de la BRED');
  const r = documentsPourDossiers([d], ['01 - Immobilier/11.LMNP/113-Saint-Maurice/2026-11-19 - BRED - Attestation intérêts 2025 - Saint-Maurice.pdf']);
  assert.equal(r.length, 1);
  assert.ok(r[0][2].includes('bred'));
});

test('un seul mot en commun ne suffit pas', () => {
  const d = fiche('bilan 2025 rectifié de Fideliance');
  assert.equal(documentsPourDossiers([d], ['04 - Quotidien/2026-11-20 - Facture Fideliance - FCI.pdf']).length, 0);
});

test('fiche sans « On attend » : rien', () => {
  assert.equal(documentsPourDossiers([fiche('')], ['a/BRED Attestation.pdf']).length, 0);
});

test('mots forts : sans accents, sans nombres, sans mots vides', () => {
  assert.deepEqual([...motsForts('Attestation des intérêts 2025 à recevoir.pdf')].sort(), ['attestation', 'interets']);
});
