// D129 (lot P7, 14/12/2026) : dépenses perso : un papier n'est demandé que s'il a un effet fiscal (règle d'expert-comptable, source
// service-public F19134) ; les débits des comptes perso ni perso ni pro (D39) restent à trancher dans la location meublée, sans être
// appelés « à justifier » côté perso. Même mot et même nombre à l'Accueil, dans la tuile et la ligne de Papiers, et dans l'Agenda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('P7-4 : le nombre reste lu (banque.voirLmnp.aJustifier), rien recalculé ni retiré du serveur', () => {
  const p = lire('public/compta-papiers.js');
  assert.match(p, /const ailleurs = aj && !aj\.length && vl \? vl\.aJustifier : null;/);
  const s = lire('api/_banque_societe.js');
  assert.match(s, /if \(statutJuge\(l\) === 'à justifier'\) \{ voirLmnp\.aJustifier\+\+; autres\.push\(l\); \}/);
});

