// Lot C2-2b2b-2 : schéma de l'outil chercher_base : statuts R1 de la liasse d'une entité (plan-c2-2b2b-1.md, partie 2b2b-2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OUTILS } from '../api/_outils_notes.js';
import { STATUTS_R1 } from '../compta/faits/liasse-entite.js';
import { ORDRE_STATUTS } from '../compta/preuves/liasse.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

test('C2-2b2b-2 : l\'outil chercher_base accepte les statuts R1 et dit comment lire la liasse d\'une entité', () => {
  const c = OUTILS.find((x) => x.name === 'chercher_base');
  const st = c.inputSchema.properties.statut;
  for (const s of STATUTS_R1) assert.ok(st.enum.includes(s), s);
  for (const s of ORDRE_STATUTS) assert.ok(st.enum.includes(s), s);
  assert.equal(new Set(st.enum).size, st.enum.length);
  assert.match(st.description, /juste, ecart, erreur-cabinet, a-prouver, illisible : table liasse avec domaine = entité/);
  assert.match(c.inputSchema.properties.table.description, /liasse avec domaine = entité/);
  const d = c.inputSchema.properties.table.description;
  assert.match(d, /aucune somme/); assert.match(d, /a_jour faux/); assert.match(d, /version du calcul/);
  assert.match(d, /filtres theme \(case ou formulaire\), type \(formulaire\), statut, q/);
  assert.match(d, /statuts juste, a-prouver, ecart, erreur-cabinet, illisible/);
  assert.ok(d.includes(`max ≥ ${LIASSE_CASES.cases.length} pour tout voir`));
  assert.match(d, /sinon 0 ligne et une note/);
  assert.match(st.description, /table liasse sans domaine d'entité/);
  assert.equal(c.annotations.readOnlyHint, true);
});
