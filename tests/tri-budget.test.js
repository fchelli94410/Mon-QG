// 04/12 : le tri des mails a été coupé à 60 s (10 h 16) par une étape de fin sans budget (fiches des documents rangés).
// Garde : après le rangement, toute étape lourde passe par etape() (budget, reportée sinon) ou par un contrôle du temps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
const corps = src.slice(src.indexOf('export async function trierMails'));
const apresRangement = corps.slice(corps.indexOf("etape('rangement'"), corps.indexOf("console.log('tri chrono :'"));

test('tri des mails : aucune étape de fin sans budget (coupure à 60 s)', () => {
  for (const m of apresRangement.matchAll(/suivreDocumentsDossiers\(/g)) {
    const ligne = apresRangement.slice(apresRangement.lastIndexOf('\n', m.index), apresRangement.indexOf('\n', m.index));
    assert.match(ligne, /etape\(/, 'fiches des documents : seulement dans une étape à budget');
  }
  assert.match(apresRangement, /fichesAttente/, 'documents reportés gardés pour le passage suivant');
  assert.match(apresRangement, /Pièces jointes enregistrées/);
  assert.match(apresRangement, /lmnp\.chemins \|\| \[\]\)\.length && Date\.now\(\) - debut < \d+/, 'journal des pièces jointes : seulement s\'il reste du temps');
  // seuil des étapes : finir avant 60 s avec la marge des écritures de fin
  assert.match(corps, /Date\.now\(\) - debut > 45000 - marge/);
});
