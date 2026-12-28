// Lot FCI-32-od-3 (relecture) : aucun texte exporté de compta/faits/ca3-entite.js ne porte un nom du propriétaire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as ca3 from '../compta/faits/ca3-entite.js';

const textes = [];
const fouiller = (/** @type {any} */ v) => {
  if (typeof v === 'string') textes.push(v);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) fouiller(x);
};
for (const v of Object.values(ca3)) if (typeof v !== 'function') fouiller(v);

test('OD3-NOM : textes exportés de ca3-entite sans prénom ni nom du propriétaire', () => {
  assert.ok(textes.length > 0);
  const perso = JSON.parse(readFileSync(new URL('../config/perso.json', import.meta.url), 'utf8'));
  const noms = new Set(['franck']);
  for (const k of ['prenom', 'nom', 'proprietaire', 'titulaire']) {
    const v = perso[k] ?? perso.identite?.[k];
    if (typeof v === 'string') for (const m of v.toLowerCase().split(/\s+/)) if (m.length >= 3) noms.add(m);
  }
  for (const t of textes) for (const n of noms)
    assert.ok(!new RegExp(`\\b${n}\\b`, 'i').test(t), `texte exporté avec « ${n} » : ${t}`);
});
