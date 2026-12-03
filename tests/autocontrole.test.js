import test from 'node:test';
import assert from 'node:assert/strict';
import { autocontroleEtat, sommeExacte } from '../api/_autocontrole.js';

const base = () => ({
  total: { ok: 1, manque: 1, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 1 },
  biens: [{ nom: 'Arles', compte: { ok: 1, manque: 1, a_verifier: 0, a_venir: 0, introuvable: 0 }, aClasser: [{ nom: 'x.pdf' }],
    docs: [{ nom: 'Loyer', cases: [{ periode: '2025-01', etat: 'ok', fichiers: [{ nom: '2025-01-05 - Loyer.pdf', lien: 'u' }] }, { periode: '2025-02', etat: 'manque' }] }] }],
});

test('écran cohérent : aucune anomalie', () => assert.deepEqual(autocontroleEtat(base()).anomalies, []));
test('« reçu » sans fichier ni décision = anomalie', () => {
  const d = base(); delete d.biens[0].docs[0].cases[0].fichiers;
  assert.equal(autocontroleEtat(d).anomalies[0].code, 'recu_sans_preuve');
});
test('« reçu » par décision écrite = accepté', () => {
  const d = base(); d.biens[0].docs[0].cases[0] = { periode: '2025-01', etat: 'ok', decision: 'sansobjet' };
  assert.equal(autocontroleEtat(d).ok, true);
});
test('total affiché faux = anomalie', () => {
  const d = base(); d.total.manque = 5;
  assert.ok(autocontroleEtat(d).anomalies.some((a) => a.code === 'total_faux'));
});
test('compteur de bien faux = anomalie', () => {
  const d = base(); d.biens[0].compte.ok = 9;
  assert.ok(autocontroleEtat(d).anomalies.some((a) => a.code === 'compteur_bien_faux'));
});
test('lecture OneDrive en échec = anomalie', () => {
  const d = base(); d.erreursLecture = ['décisions : 500'];
  assert.ok(autocontroleEtat(d).anomalies.some((a) => a.code === 'lecture_incomplete'));
});
test('état inconnu et « manque » avec fichier = anomalies', () => {
  const d = base(); d.biens[0].docs[0].cases[1] = { periode: '2025-02', etat: 'manque', fichiers: [{ nom: 'a' }] };
  d.biens[0].docs[0].cases.push({ periode: '2025-03', etat: 'peut-etre' });
  const codes = autocontroleEtat(d).anomalies.map((a) => a.code);
  assert.ok(codes.includes('manque_avec_fichier') && codes.includes('etat_inconnu'));
});
test('somme en centimes : écart zéro exigé', () => {
  assert.equal(sommeExacte([100, 250, 1], 351, 'charges'), null);
  assert.equal(sommeExacte([100, 250, 1], 350, 'charges').code, 'ecart_somme');
  assert.equal(sommeExacte([100.5], 100, 'x').code, 'centimes_non_entiers');
});

import { readFileSync } from 'node:fs';
import { autocontroleChiffres } from '../api/_autocontrole.js';
const { calculerChiffres } = await import('../api/_lmnp.js');
const reg = JSON.parse(readFileSync(new URL('./registre-2026.json', import.meta.url)));
const obj = (v) => { const [h, ...l] = v; return l.map((r) => Object.fromEntries(h.map((c, i) => [c, r[i]]))); };
const calc = () => calculerChiffres({ charges: obj(reg.Charges), recettes: obj(reg.Recettes), amortissements: obj(reg.Amortissements), reports: obj(reg.Reports), an: 2026 });

test('chiffres du registre 2026 : tous les invariants tiennent (écart zéro)', () => {
  const r = autocontroleChiffres(calc());
  assert.deepEqual(r.anomalies, []);
});
test('chiffres : un total trafiqué est détecté', () => {
  const ch = calc(); ch.total.charges += 1;
  assert.ok(autocontroleChiffres(ch).anomalies.some((a) => /charges/.test(a.detail)));
});
test('chiffres : un montant non entier est détecté', () => {
  const ch = calc(); ch.total.recettes += 0.5;
  assert.ok(autocontroleChiffres(ch).anomalies.some((a) => a.code === 'centimes_non_entiers'));
});
