// Lot acquisitions-banque-prise-1 : une ligne de banque qui paie au centime un achat du FEC au verdict « prouve-banque » (même compte,
// sans réutilisation) n'est plus listée une seconde fois comme achat vu seulement en banque. Données inventées (dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acquisitionsLmnp, lignePrise, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';
import { acquisitionsLues } from '../api/_compta_journal_lmnp.js';
import { dotationsManquantes } from '../compta/preuves/fec-causes.js';
import { b2, c2, par, lignes } from './aide-acquisitions.js';

const SANS_BIEN = [{ ...lignes[0], bien: undefined }]; // ligne sans bien écrit, facture au nom du bien : verdict prouve-banque, achat à prouver
const R0 = acquisitionsLmnp({ ...b2, lignes: SANS_BIEN });
const banque = (/** @type {any} */ r) => r.acquisitions.filter((/** @type {any} */ a) => a.source === 'banque').map((/** @type {any} */ a) => a.cle);
const A = (/** @type {any} */ o) => ({ cle: 'a', source: 'fec', compte: '218420', statut: 'a-prouver', raisons: ['duree-source-non-lue'], paiement: { lignes: ['L1'], gerant: null }, verdict_paiement: { statut: 'prouve-banque', raisons: [], reserves: [] }, ...o });
const B = (/** @type {any} */ o) => ({ id: 'L1', pcg: '218420', ...o });

test('version', () => { assert.equal(VERSION_ACQUISITIONS, 'acquisitions-24'); });

test('Ligne de banque d\'immobilisation qui paie au centime un achat du FEC au verdict « prouve-banque », achat encore à prouver pour sa durée', () => {
  const a = par(R0, 'f1');
  assert.deepEqual([a.statut, a.raisons, a.verdict_paiement.statut, a.paiement.lignes], ['a-prouver', ['paiement-autre-bien'], 'prouve-banque', ['L1']]);
  assert.equal(a.plan.statut, 'a-prouver', 'durée de la source non lue');
  assert.deepEqual(banque(R0), [], 'L1 pas listée une seconde fois');
  assert.deepEqual(c2(R0, { lignes: SANS_BIEN }), [], 'recalcul bloquant conforme');
});

test('Ligne de banque d\'immobilisation reliée à aucun achat', () => {
  const ls = [...SANS_BIEN, { id: 'L2', date: '2025-05-01', montant: -4242, pcg: '218400', type: 'lmnp', libelle: 'CB TRUCMUCHE' }]; // inventé
  const r = acquisitionsLmnp({ ...b2, lignes: ls });
  assert.deepEqual(banque(r), ['L2']); assert.deepEqual(par(r, 'L2').raisons, ['banque-non-reliee']); assert.deepEqual(c2(r, { lignes: ls }), []);
});

test('Ligne de banque d\'un achat dont le verdict est « a-prouver » (paiement non prouvé : montant différent, autre bien, compte non suivi)', () => {
  for (const l of [{ ...lignes[0], montant: -123455 }, { ...lignes[0], bien: 'bx' }, { ...lignes[0], compte: 'inconnu' }]) { // inventé
    const r = acquisitionsLmnp({ ...b2, lignes: [l] });
    assert.notEqual(par(r, 'f1').verdict_paiement.statut, 'prouve-banque'); assert.deepEqual(banque(r), ['L1']);
  }
  assert.equal(lignePrise([A({ verdict_paiement: { statut: 'a-prouver', raisons: ['paiement-different'], reserves: [] } })], B({})), false);
});

test('Même ligne de banque citée par deux achats (paiement-ligne-reutilisee)', () => {
  const x = A({ raisons: ['paiement-ligne-reutilisee'] });
  assert.equal(lignePrise([x, A({ cle: 'b', raisons: ['paiement-ligne-reutilisee'] })], B({})), false);
});

test('Achat au verdict « prouve-gerant » (fait de gérant, sans ligne de banque) et ligne de banque d\'immobilisation du même montant', () => {
  assert.equal(lignePrise([A({ paiement: { lignes: [], faits: ['g1'], gerant: 'g' }, verdict_paiement: { statut: 'prouve-gerant', raisons: [], reserves: [] } })], B({})), false);
});

test('Ligne de banque au crédit d\'un compte d\'immobilisation (remboursement)', () => {
  const ls = [...SANS_BIEN, { id: 'L3', date: '2025-05-01', montant: 4242, pcg: '213400', type: 'lmnp', libelle: 'REMB', bien: 'bx' }]; // inventé
  const r = acquisitionsLmnp({ ...b2, lignes: ls });
  assert.ok(par(r, 'L3').raisons.includes('banque-credit-immobilisation')); assert.deepEqual(banque(r), ['L3']);
});

test('Ligne de banque d\'une autre année ou d\'une autre entité', () => {
  const ls = [...SANS_BIEN, { id: 'L4', date: '2024-05-01', montant: -4242, pcg: '218400', type: 'lmnp' }, { id: 'L5', date: '2025-05-01', montant: -4242, pcg: '218400', type: 'perso' }]; // inventé
  assert.deepEqual(banque(acquisitionsLmnp({ ...b2, lignes: ls })), []);
});

test('Achat au statut « prouvee »', () => {
  const r = acquisitionsLmnp(b2); assert.equal(par(r, 'f1').statut, 'prouvee'); assert.deepEqual(banque(r), []);
  assert.equal(lignePrise([A({ statut: 'prouvee', raisons: [], compte: '218000' })], B({})), true, 'comme avant : tout compte');
});

test('Verdict de paiement absent ou illisible (null, autre forme)', () => {
  for (const v of [null, undefined, 'prouve-banque', {}, { statut: 'PROUVE-BANQUE' }]) assert.equal(lignePrise([A({ verdict_paiement: v })], B({})), false, String(v));
  for (const p of [null, {}, { lignes: 'L1' }]) assert.equal(lignePrise([A({ paiement: p })], B({})), false);
  assert.equal(lignePrise([A({ raisons: null })], B({})), false, 'raisons illisibles');
  assert.equal(lignePrise(null, B({})), false); assert.equal(lignePrise([A({})], null), false);
});

test('Effet sur la fin d\'année : acquisitions sans source « banque », contrôles vides', () => {
  assert.equal(acquisitionsLues({ ...R0, controle: c2(R0, { lignes: SANS_BIEN }), gerants_sans_jeu: [] }, 2025), true);
  assert.equal(acquisitionsLues({ ...R0, controle: [], gerants_sans_jeu: [], acquisitions: [...R0.acquisitions, { source: 'banque' }] }, 2025), false, 'une ligne seule en banque bloque encore');
});

test('Comparaison des comptes et totaux avant et après le lot', () => {
  const c = R0.comptes.find((/** @type {any} */ x) => x.compte === '218420');
  assert.deepEqual(c.causes, ['paiement-autre-bien'], 'plus de banque-non-reliee pour la ligne prise');
  assert.equal(R0.compte.total, 5); assert.equal(R0.compte.a_prouver, 5);
  assert.deepEqual(R0.paiements.prouve_banque, { nombre: 1, total: 123456 }); // inventé : inchangé
});

test('Compte de la ligne de banque différent du compte de l\'achat du FEC', () => {
  assert.equal(lignePrise([A({})], B({ pcg: '213500' })), false);
});

test('Achat payé par plusieurs lignes (acompte et solde) au verdict « prouve-banque »', () => {
  const x = A({ paiement: { lignes: ['L1', 'L2'], gerant: null } });
  assert.equal(lignePrise([x], B({})), true); assert.equal(lignePrise([x], B({ id: 'L2' })), true); assert.equal(lignePrise([x], B({ id: 'L9' })), false);
});

test('Verdict « prouve-banque » avec réserves (bien non écrit en banque, crédits non justifiés, après le 31/12 non prouvé)', () => {
  const v = par(R0, 'f1').verdict_paiement;
  assert.ok(v.reserves.some((/** @type {any} */ x) => x.code === 'bien-non-ecrit-en-banque')); assert.ok(v.reserves.some((/** @type {any} */ x) => x.code === 'apres-le-31-12-non-prouve'));
  assert.equal(lignePrise([A({ verdict_paiement: { statut: 'prouve-banque', raisons: [], reserves: [{ code: 'credits-non-justifies', nombre: 1, total: 1 }] } })], B({})), true);
});

test('Terrain payé par acte (verdict « a-prouver », paiement-terrain-non-juge)', () => {
  assert.equal(lignePrise([A({ compte: '211000', terrain: true, verdict_paiement: { statut: 'a-prouver', raisons: ['paiement-terrain-non-juge'], reserves: [] } })], B({ pcg: '211000' })), false);
});

test('Effet sur la comparaison au FEC : achats lus, dotationsManquantes rend une liste au lieu de null', () => {
  const t = { an: 2025, lignes: [], anomalies: [] };
  assert.equal(dotationsManquantes({ an: 2025, tableau: t, achatsLus: false, ecartees: [], refusees: [] }), null);
  assert.deepEqual(dotationsManquantes({ an: 2025, tableau: t, achatsLus: acquisitionsLues({ ...R0, controle: c2(R0, { lignes: SANS_BIEN }), gerants_sans_jeu: [] }, 2025), ecartees: [], refusees: [] }), []);
});
