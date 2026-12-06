// Contrôles bloquants du lot 2 (05/12/2026) : L7 (terrain, composants, art. 39 C), P6 (2031 = 2042 C PRO), P5 (3916 : compte disparu).
// docs/SPECIFICATIONS-COMPTA.md RL9, RL10, RL16, RP8 ; cas CP19, CP20, CP29. Montants en centimes, bornes des deux côtés (RT-5).
import test from 'node:test';
import assert from 'node:assert/strict';
import { controlesAmortissement, controle2042CPro, disparus3916 } from '../api/_controles_compta.js';
import { PERSO } from '../api/_config.js';

const ko = (r) => r.filter((c) => !c.ok).map((c) => c.code);

test('CP19 : un terrain amorti (achat de l’année ou ligne d’amortissement) bloque ; dotation 0 sur un terrain ne bloque pas', () => {
  assert.deepEqual(ko(controlesAmortissement({ dotationsParCategorie: { Terrains: 1, Constructions: 500000 }, avant: 0, apresAmort: 0, ard: { utilise: 0 } })), ['terrain_amorti']);
  assert.deepEqual(ko(controlesAmortissement({ dotationsParCategorie: { Terrains: 0, Constructions: 500000 }, avant: 0, apresAmort: 0, ard: { utilise: 0 } })), []);
});

test('CP20 : l’amortissement ne crée pas de déficit (bénéfice avant amortissement : résultat ≥ 0 ; perte : rien déduit)', () => {
  const base = { dotationsParCategorie: {} };
  assert.deepEqual(ko(controlesAmortissement({ ...base, avant: 100000, apresAmort: 0, ard: { utilise: 0 } })), []);
  assert.deepEqual(ko(controlesAmortissement({ ...base, avant: 100000, apresAmort: -1, ard: { utilise: 0 } })), ['amortissement_cree_deficit']);
  assert.deepEqual(ko(controlesAmortissement({ ...base, avant: -50000, apresAmort: -50000, ard: { utilise: 0 } })), []);
  assert.deepEqual(ko(controlesAmortissement({ ...base, avant: -50000, apresAmort: -50001, ard: { utilise: 0 } })), ['amortissement_cree_deficit']);
  assert.deepEqual(ko(controlesAmortissement({ ...base, avant: -50000, apresAmort: -50000, ard: { utilise: 1 } })), ['amortissement_cree_deficit'], 'reports utilisés sur une perte');
});

test('RL9 : composants d’un bien = prix hors terrain (écart > 1 € bloque) ; prix non renseigné = à renseigner, bloquant (jamais vert)', () => {
  const c = (composants, prix) => controlesAmortissement({ dotationsParCategorie: {}, avant: 0, apresAmort: 0, ard: { utilise: 0 }, composants, prixHorsTerrain: prix });
  assert.deepEqual(ko(c({ Arles: 20000000 }, { Arles: 20000100 })), []);
  assert.deepEqual(ko(c({ Arles: 20000000 }, { Arles: 20000101 })), ['composants_prix']);
  const r = c({ Arles: 20000000 }, {});
  assert.deepEqual(ko(r), ['prix_a_renseigner']);
  assert.ok(r.some((x) => x.code === 'prix_a_renseigner' && !x.ok && x.bloquant));
});

test('P6 : 5NA/5NY = ligne 7 de la 2031, écart d’1 € bloque', () => {
  assert.equal(controle2042CPro({ benefice: 123456, deficit: 0 }, { '5NA': 1234 }).ok, true, '1 234,56 € déclaré 1 234 € (arrondi à l’euro inférieur des impôts) : 0,56 €');
  assert.equal(controle2042CPro({ benefice: 123456, deficit: 0 }, { '5NA': 1235 }).ok, true);
  assert.equal(controle2042CPro({ benefice: 123456, deficit: 0 }, { '5NA': 1233 }).ok, false);
  assert.equal(controle2042CPro({ benefice: 0, deficit: 50000 }, { '5NY': 500 }).ok, true);
  assert.equal(controle2042CPro({ benefice: 0, deficit: 50000 }, { '5NA': 0 }).ok, false, 'déficit non déclaré');
  assert.equal(controle2042CPro({ benefice: 0, deficit: 0 }, {}).ok, true, 'résultat nul, cases vides');
  assert.equal(controle2042CPro({ benefice: 0, deficit: 0 }, PERSO.annee2025.cases2042).ok, true, '2025 réel : liasse LMNP 0 €, 5NA 0');
});

test('CP29 : compte déclaré l’an passé, absent cette année sans preuve de clôture → bloquant (1 500 €, 750 € en actifs numériques)', () => {
  const comptes = [{ nom: 'bunq (Pays-Bas)', ouvert: 2026, aDeclarer: true }];
  const r = disparus3916(['Binance'], comptes, 2026);
  assert.equal(r.length, 1); assert.equal(r[0].ok, false); assert.match(r[0].nom, /Binance/);
  assert.deepEqual(disparus3916(['Binance'], [...comptes, { nom: 'Binance', ouvert: 2025, aDeclarer: true, crypto: true }], 2026).filter((c) => !c.ok), []);
  assert.deepEqual(disparus3916(['Binance'], [{ nom: 'Binance', ouvert: 2025, clos: 2025, preuveCloture: 'relevé de clôture.pdf', aDeclarer: true }], 2026).filter((c) => !c.ok), [], 'clos l’an passé avec preuve');
  assert.equal(disparus3916(['Binance'], [{ nom: 'Binance', ouvert: 2025, clos: 2025, aDeclarer: true }], 2026)[0].ok, false, 'clos sans preuve');
  assert.deepEqual(disparus3916(undefined, comptes, 2026), []);
  assert.deepEqual(disparus3916(PERSO.annee2025.d3916.declares, PERSO.annee2026.comptesEtranger, 2026).filter((c) => !c.ok), [], 'données réelles : Binance toujours là');
});
