// Lot 1 de l'audit « outil pro » (17/12/2026, écart A2, D424) : un mois sans relevé d'un compte pointé de la location meublée (compte
// sans prêt compris) rend ce mois, le bien du compte et le total « incomplets », avec le compte et le mois dits ; jamais « complet ».
// Avant : `moisManquants` ne servait qu'au compteur Papiers (rejoué : février et mars absents → complet). Écrit AVANT le code (D65).
import test from 'node:test';
import assert from 'node:assert/strict';
import { marquerRelevesManquants } from '../api/_compta_releves_manquants.js';

const cf = () => ({ total: { complet: true }, mois: Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, complet: true })), biens: [{ nom: 'Arles', complet: true }, { nom: 'Courbevoie', complet: true }], alertes: [] });
const biensDe = (/** @type {string} */ c) => (/bunq Arles/.test(c) ? ['Arles'] : null);

test('D424 : mois sans relevé d’un compte attitré = mois, bien et total incomplets, compte et mois dits', () => {
  const c = marquerRelevesManquants(cf(), [{ compte: 'bunq Arles', mois: ['2026-02', '2026-03'] }], { an: 2026, moisMax: 10, biensDe });
  assert.equal(c.total.complet, false);
  assert.deepEqual(c.mois.filter((m) => !m.complet).map((m) => m.mois), [2, 3]);
  assert.equal(c.biens[0].complet, false); assert.equal(c.biens[1].complet, true);
  assert.ok(c.alertes.some((a) => /bunq Arles/.test(a.texte) && /février.*mars|02.*03/.test(a.texte)));
});

test('D424 : compte partagé ou mixte (bien inconnu) = mois et total incomplets, aucun bien marqué à tort', () => {
  const c = marquerRelevesManquants(cf(), [{ compte: 'Société Générale', mois: ['2026-05'] }], { an: 2026, moisMax: 10, biensDe });
  assert.equal(c.total.complet, false); assert.equal(c.mois[4].complet, false);
  assert.ok(c.biens.every((b) => b.complet));
});

test('D424 : mois après le dernier mois clos ou d’une autre année = rien ; aucun manquant = rien', () => {
  const c = marquerRelevesManquants(cf(), [{ compte: 'bunq Arles', mois: ['2026-11', '2025-12'] }], { an: 2026, moisMax: 10, biensDe });
  assert.equal(c.total.complet, true); assert.equal(c.alertes.length, 0);
  assert.equal(marquerRelevesManquants(cf(), [], { an: 2026, moisMax: 10, biensDe }).total.complet, true);
});

test('D424 : texte de l’alerte sans montant (journal public, D104)', () => {
  const c = marquerRelevesManquants(cf(), [{ compte: 'bunq Arles', mois: ['2026-02'] }], { an: 2026, moisMax: 10, biensDe });
  assert.ok(c.alertes.every((a) => !/\d+,\d{2}/.test(a.texte)));
});

test('D424 : branché dans la photo /compta de la location (après le sens banque → trésorerie)', async () => {
  const { readFileSync } = await import('node:fs');
  const e = readFileSync(new URL('../api/_compta_etat.js', import.meta.url), 'utf8');
  assert.match(e, /marquerRelevesManquants\(cf, manq/);
  assert.match(e, /comptesManquants\(\{ couverture: BJ\.couverturePointage\(p\.v\)/);
});
