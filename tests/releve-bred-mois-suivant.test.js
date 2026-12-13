// D94 (13/12/2026, point 3 des 7 améliorations LMNP) : le relevé BRED d'un mois sort début du mois suivant
// (fiches lues : relevé du 01/12/2026 = novembre). Décembre ne doit donc pas être « manque » le 13/12 :
// « à venir » jusqu'au 5 janvier + la marge. Même règle que le relevé de gérance (moisSuivant).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cases } from '../api/_lmnp.js';

const conf = JSON.parse(fs.readFileSync(new URL('../config/lmnp.json', import.meta.url)));
const bred = conf.biens.flatMap((b) => b.docs || []).find((d) => d.id === 'bred');

test('config : relevé BRED marqué moisSuivant (relevé d\'un mois envoyé le mois d\'après)', () => {
  assert.ok(bred, 'document bred trouvé dans config/lmnp.json');
  assert.equal(bred.moisSuivant, true);
});

test('BRED : novembre lu sur la fiche = ok ; décembre « à venir » le 13/12, « manque » après la limite de janvier', () => {
  const doc = { ...bred, mots: /bred/i };
  // fiches sûres, comme celles de OneDrive : relevé n°13 du 01/12/2026 = novembre
  const fichiers = Array.from({ length: 11 }, (_, i) => ({ nom: `2026-${String(i + 2).padStart(2, '0')}-01 - BRED releve.pdf`, pour: 'bred', parFiche: true,
    pFiche: { d: { an: 2026, mois: i + 2, jour: 1 }, p: { annee: 2026, mois: i + 1 } } }));
  const c = cases(doc, fichiers, 2026, '2026-12-13');
  assert.equal(c.length, 12);
  for (const x of c.slice(0, 11)) assert.equal(x.etat, 'ok', x.periode);
  assert.equal(c[11].etat, 'a_venir');
  assert.ok(c[11].limite >= '2027-01-05', c[11].limite);
  assert.equal(cases(doc, fichiers, 2026, '2027-02-20')[11].etat, 'manque');
});
