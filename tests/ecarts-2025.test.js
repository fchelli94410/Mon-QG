// 04/12 : écarts relevés par le robot écran. Chaque erreur a sa règle.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseFEC, fusionProvisions } from '../api/_fec.js';

const ent = 'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise';
const ligne = (d, c, deb, cre) => `BQ\tBanque\t1\t${d}\t${c}\tx\t\t\t1\t${d}\tx\t${deb}\t${cre}\t\t\t${d}\t\t`;

test('FEC : on lit l\'année de l\'exercice dans les écritures (le FEC 2025 rangé le 02/12/2026 n\'est pas celui de 2026)', () => {
  const r = parseFEC([ent, ligne('20251231', '512000', '100,00', '0,00'), ligne('20251231', '706000', '0,00', '100,00')].join('\n'));
  assert.equal(r.annee, 2025);
  const src = fs.readFileSync(new URL('../api/_compta.js', import.meta.url), 'utf8');
  assert.match(src, /r\.annee === Number\(an\)/);
});

test('provisions : une provision lue deux fois (FEC, liste connue, fichier) ne compte qu\'une fois', () => {
  const p = { compte: '408', montant: 120 };
  assert.equal(fusionProvisions(fusionProvisions([p], [p]), [p]).length, 1);
  const src = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.match(src, /provisionsRededuites\(fusionProvisions\(fusionProvisions\(/);
});

test('2025 close : les écarts Montévrain ont leur cause écrite, et le FEC ne déclenche plus d\'alerte', () => {
  const c = JSON.parse(fs.readFileSync(new URL('../config/commun.json', import.meta.url), 'utf8'));
  const ex = c.ecartsExpliques.filter((e) => e.an === 2025);
  assert.deepEqual(ex.map((e) => e.ecart), [-101575, 3143, 17157]);
  for (const e of ex) { assert.ok(c.controles.some((x) => x.libelle === e.libelle)); assert.ok(e.cause.length > 20); }
  assert.match(fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8'), /ANNEES_CLOSES\[an\] \? \[\] : ecartsFEC/);
});
