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

test('mots forts : sans accents ni mots vides, années gardées', () => {
  assert.deepEqual([...motsForts('Attestation des intérêts 2025 à recevoir.pdf')].sort(), ['2025', 'attestation', 'interets']);
});

import { lireFiche, ecrireFiche, cocherDocuments, propsMiseAJour, etatDocuments } from '../api/_dossiers.js';

test('liste cochable : ajout, relecture, coche par le robot avec le nom du fichier en preuve', () => {
  const d = { fiche: lireFiche('Où on en est : visio 25/11'), contact: '', echeance: null, question: '', relances: 0 };
  const props = propsMiseAJour(d, { documents_attendus: [{ libelle: 'Bilan LMNP 2025 corrigé', mots: 'bilan lmnp 2025' }, 'Attestation intérêts BRED 2025'] }, '2026-11-23');
  const f = lireFiche(props['Détail'].rich_text[0].text.content);
  assert.equal(f.documents.length, 2);
  assert.deepEqual(etatDocuments(f).manquants, ['Bilan LMNP 2025 corrigé', 'Attestation intérêts BRED 2025']);
  const r = cocherDocuments(f, [{ nom: '2026-11-30 - Bilan LMNP 2025 rectifié - Fideliance.pdf', quand: '2026-11-30' }]);
  assert.deepEqual(r.coches, ['Bilan LMNP 2025 corrigé']);
  const g = lireFiche(ecrireFiche(r.fiche));
  assert.equal(etatDocuments(g).recus[0].fichier, '2026-11-30 - Bilan LMNP 2025 rectifié - Fideliance.pdf');
  assert.deepEqual(etatDocuments(g).manquants, ['Attestation intérêts BRED 2025']);
});

test('jamais coché par un vieux document (avant la date d\'ajout) ni s\'il manque un mot', () => {
  const f = lireFiche('☐ Bilan LMNP 2025 corrigé | mots: bilan lmnp 2025 | depuis 2026-11-23');
  assert.equal(cocherDocuments(f, [{ nom: 'LMNP plaquette Bilan 2025.pdf', quand: '2026-07-06' }]).coches.length, 0);
  assert.equal(cocherDocuments(f, [{ nom: 'Bilan 2025 - FCI.pdf', quand: '2026-12-01' }]).coches.length, 0);
});

test('coche manuelle seulement avec un fichier en preuve', () => {
  const d = { fiche: lireFiche('☐ FEC 2025 | mots: fec 2025 | depuis 2026-11-23'), contact: '', echeance: null, question: '', relances: 0 };
  const sans = lireFiche(propsMiseAJour(d, { cocher: [{ libelle: 'FEC 2025' }] }, '2026-11-24')['Détail'].rich_text[0].text.content);
  assert.equal(sans.documents[0].recu, false);
  const avec = lireFiche(propsMiseAJour(d, { cocher: [{ libelle: 'FEC 2025', fichier: 'LMNP25/FEC 2025.txt' }] }, '2026-11-24')['Détail'].rich_text[0].text.content);
  assert.equal(avec.documents[0].recu, true);
  assert.equal(avec.documents[0].fichier, 'FEC 2025.txt');
});

test('listes reçues en texte JSON : comprises, pas lettre par lettre ; document déjà en main ajouté coché', () => {
  const d = { fiche: lireFiche('Où on en est : x'), contact: '', echeance: null, question: '', relances: 0 };
  const p = propsMiseAJour(d, { documents_attendus: '[{"libelle":"Attestation BRED 2025","mots":"attestation bred 2025","fichier":"113/2026-11-19 - BRED - Attestation 2025.pdf","quand":"2026-11-19"},{"libelle":"FEC 2025"}]' }, '2026-11-23');
  const f = lireFiche(p['Détail'].rich_text[0].text.content);
  assert.equal(f.documents.length, 2);
  assert.deepEqual(etatDocuments(f).manquants, ['FEC 2025']);
  assert.equal(etatDocuments(f).recus[0].recu_le, '2026-11-19');
  const v = lireFiche(propsMiseAJour({ ...d, fiche: f }, { vider_documents: true }, '2026-11-23')['Détail'].rich_text[0].text.content);
  assert.equal(v.documents.length, 0);
});
