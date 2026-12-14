// D129 (lot P7, 14/12/2026) : dépenses perso : un papier n'est demandé que s'il a un effet fiscal (règle d'expert-comptable, source
// service-public F19134) ; les débits des comptes perso ni perso ni pro (D39) restent à trancher dans la location meublée, sans être
// appelés « à justifier » côté perso. Même mot et même nombre à l'Accueil, dans la tuile et la ligne de Papiers, et dans l'Agenda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('P7-1 : Accueil perso : « N dépenses à trancher · pro ou perso, dans la location meublée »', () => {
  const a = lire('public/compta-accueil.js');
  assert.match(a, /pl\(aJustifier, 'dépense à trancher', 'dépenses à trancher'\), 'pro ou perso · dans la location meublée'/);
  assert.doesNotMatch(a, /perso sans papier · elles se règlent/);
});

test('P7-2 : Papiers perso : tuile et ligne disent la même chose, une seule consigne', () => {
  const p = lire('public/compta-papiers.js');
  assert.match(p, /L\.depenses\.ailleurs != null \? \(L\.depenses\.n <= 1 \? 'dépense à trancher' : 'dépenses à trancher'\)/);
  // D132 (P10, P17) : « trancher » dit une fois (le lien « à trancher dans la location meublée » reste)
  assert.match(p, /'pro ou perso'/);
  assert.match(p, /'à trancher dans la location meublée'/);
  assert.doesNotMatch(p, /perso sans papier<\/div>/);
  assert.match(p, /un papier n’est gardé que pour ce qui baisse l’impôt/);
});

test('P7-3 : la règle et sa source sont écrites dans DECISIONS (D129) et au cahier', () => {
  const d = lire('docs/DECISIONS.md');
  const l = d.split('\n').find((x) => x.startsWith('| D129 |')) || '';
  assert.match(l, /service-public\.gouv\.fr\/particuliers\/vosdroits\/F19134/);
  assert.match(l, /D39/);
  assert.match(lire('docs/CAHIER-DES-CHARGES-COMPTA.md'), /\| P17 \|/);
});

test('P7-4 : le nombre reste lu (banque.voirLmnp.aJustifier), rien recalculé ni retiré du serveur', () => {
  const p = lire('public/compta-papiers.js');
  assert.match(p, /const ailleurs = aj && !aj\.length && vl \? vl\.aJustifier : null;/);
  const s = lire('api/_banque_societe.js');
  assert.match(s, /if \(statutJuge\(l\) === 'à justifier'\) \{ voirLmnp\.aJustifier\+\+; autres\.push\(l\); \}/);
});

test('P6 relecture : l’Agenda perso garde « Vérifier N papiers reçus », les papiers d’entrées et les alertes de relevé', () => {
  const a = lire('public/compta-accueil.js');
  assert.match(a, /add\('verifier', 'ambre', 'search', `Vérifier \$\{pl\(av\.length, 'papier reçu', 'papiers reçus'\)\}`/);
  assert.match(a, /add\('pieces', 'ambre', 'doc'/);
  assert.match(a, /\['alertesOuverture', 'date d’ouverture à vérifier'\], \['alertesFin', 'fin de relevé à vérifier'\]/);
  assert.doesNotMatch(a, /parts\.reduce\(\(a, \[k\]\) => a \+ k, 0\)/);
});

test('P7 relecture : Agenda perso, « dépenses à trancher » a sa propre aide (pas « retrouve la facture ») et ouvre la location meublée', () => {
  const a = readFileSync(new URL('../public/compta-agenda.js', import.meta.url), 'utf8');
  assert.match(a, /depenses: \['Ouvre la location meublée, « dépenses à justifier ».', 'Dis pour chaque ligne : pro ou perso.'/); // D131 (P9) : 3e puce ajoutée
  assert.match(a, /x\.cle === 'depenses' && x\.attrs \? `<span class="pill"\$\{x\.attrs\}>Trancher pro ou perso<\/span>`/);
  assert.match(a, /depenses: \{ faitPar: 'toi'/);
});
