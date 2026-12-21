// Lot C2-2b2b-2 : schéma de l'outil chercher_base : statuts R1 de la liasse d'une entité (plan-c2-2b2b-1.md, partie 2b2b-2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OUTILS } from '../api/_outils_notes.js';
import { STATUTS_R1 } from '../compta/faits/liasse-entite.js';
import { ORDRE_STATUTS } from '../compta/preuves/liasse.js';

test('C2-2b2b-2 : l\'outil chercher_base accepte les statuts R1 et dit comment lire la liasse d\'une entité', () => {
  const c = OUTILS.find((x) => x.name === 'chercher_base');
  const st = c.inputSchema.properties.statut;
  for (const s of STATUTS_R1) assert.ok(st.enum.includes(s), s);
  for (const s of ORDRE_STATUTS) assert.ok(st.enum.includes(s), s);
  assert.equal(new Set(st.enum).size, st.enum.length);
  assert.match(st.description, /juste, ecart, erreur-cabinet : table liasse avec domaine = entité/);
  assert.match(c.inputSchema.properties.table.description, /liasse avec domaine = entité/);
  assert.match(c.inputSchema.properties.table.description, /aucune somme/);
  assert.equal(c.annotations.readOnlyHint, true);
});
