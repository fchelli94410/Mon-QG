// D425 (lot 1 de l'audit « outil pro », écart A6) : un écart gérant (versement reçu ≠ relevé du gérant) n'est jamais « sûr » :
// la trésorerie garde l'argent lu en banque, mais le mois, le bien et le total passent « incomplets » avec une alerte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { marquerEcartsGerant } from '../api/_compta_ecarts_gerant.js';

const cf = () => ({ total: { complet: true }, mois: Array.from({ length: 12 }, () => ({ complet: true })), alertes: [], biens: [
  { nom: 'A', complet: true, detail: [{ k: 'loyers', m: 3, montant: 1376, ecartGerant: true, libelle: 'écart gérant X : reçu 2031-03-12 469,76 au lieu de 456,00 € au relevé' }, { k: 'loyers', m: 3, montant: 45600 }] },
  { nom: 'B', complet: true, detail: [{ k: 'loyers', m: 4, montant: 50000 }] },
] });

test('BLOQUANT D425 : écart gérant = bien, mois et total incomplets, alerte qui dit reçu / relevé', () => {
  const o = marquerEcartsGerant(cf());
  assert.equal(o.biens[0].complet, false);
  assert.equal(o.biens[1].complet, true);
  assert.equal(o.mois[2].complet, false);
  assert.equal(o.mois[3].complet, true);
  assert.equal(o.total.complet, false);
  const al = o.biens[0].alertes[0];
  assert.match(al.texte, /^A : 1 écart gérant non expliqué/);
  assert.match(al.detail, /reçu 2031-03-12 469,76 au lieu de 456,00/);
  assert.match(al.auto, /au centime/);
  assert.doesNotMatch(al.auto, /réglé seul/);
  assert.ok(o.alertes.some((x) => x.texte === al.texte));
  assert.ok(o.biens[0].manques.includes(al.texte));
});

test('BLOQUANT D425 : aucun écart = rien changé (chiffre sûr reste complet)', () => {
  const c = cf(); c.biens[0].detail = c.biens[0].detail.filter((d) => !d.ecartGerant);
  const o = marquerEcartsGerant(c);
  assert.equal(o.total.complet, true);
  assert.equal(o.alertes.length, 0);
  assert.ok(o.mois.every((t) => t.complet));
});

test('BLOQUANT D425 : branché dans la photo /compta après la trésorerie', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../api/_compta_etat.js', import.meta.url), 'utf8');
  assert.match(src, /marquerEcartsGerant\(cf\)/);
});

test('BLOQUANT D425 : 2 écarts (pluriel), mois inconnu = bien et total seulement, cf vide sans erreur', () => {
  const c = cf(); c.biens[0].detail.push({ k: 'loyers', m: null, montant: -1, ecartGerant: true, libelle: 'écart gérant X : reçu y' });
  const o = marquerEcartsGerant(c);
  assert.match(o.biens[0].alertes[0].texte, /2 écarts gérant non expliqués/);
  assert.equal(o.mois.filter((t) => !t.complet).length, 1);
  assert.deepEqual(marquerEcartsGerant({}), {});
  assert.equal(marquerEcartsGerant(null), null);
});
