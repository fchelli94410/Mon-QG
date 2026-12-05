// 05/12 (COL12) : le compte-titres FCI n'a pas été téléchargé, les cases orange « à vérifier » étaient devinées.
// La banque juge : un coupon sur le relevé exige l'avis ; un mois couvert sans mouvement est sans objet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerParBanque, relevesPourBanque, SOCIETES } from '../api/_gestion.js';

const coupons = { id: 'coupons', banque: { releve: /esp[èe]ces titres/i, op: /^(coupons?|dividendes?)\b/i } };
const especes = { id: 'especes', banque: { releve: /esp[èe]ces titres/i } };
const octobre = { nom: '2026-10 - Releve CA Especes titres - FCI.pdf', du: '2026-07-31', au: '2026-10-31',
  operations: [{ date: '2026-10-02', libelle: 'Coupons Stmicroelectron', montant: 8.07, sens: 'credit' }] };
const cs = ['2026-08', '2026-09', '2026-10', '2026-11'].map((periode) => ({ periode, etat: 'a_verifier' }));

test('coupon sur le relevé : avis exigé ; août et septembre couverts sans coupon : sans objet ; novembre non couvert : à vérifier', () => {
  const r = jugerParBanque(coupons, cs, [octobre]);
  assert.deepEqual(r.map((c) => c.etat), ['ok', 'ok', 'manque', 'a_verifier']);
  assert.equal(r[0].decision, 'sansobjet');
  assert.match(r[0].motif, /31\/07\/2026 au 31\/10\/2026/);
  assert.match(r[2].motif, /Coupons Stmicroelectron 8,07 € le 02\/10\/2026/);
});

test('relevé espèces : un mois couvert est ok par ce relevé, jamais deviné ; sans relevé rien ne change', () => {
  const r = jugerParBanque(especes, cs, [octobre]);
  assert.deepEqual(r.map((c) => c.etat), ['ok', 'ok', 'ok', 'a_verifier']);
  assert.equal(r[1].fichiers[0].nom, octobre.nom);
  assert.deepEqual(jugerParBanque(especes, cs, []), cs);
  assert.deepEqual(jugerParBanque({ id: 'x' }, cs, [octobre]), cs);
});

test('une case déjà tranchée ou manquante n’est pas touchée', () => {
  const r = jugerParBanque(coupons, [{ periode: '2026-08', etat: 'manque' }, { periode: '2026-09', etat: 'ok' }], [octobre]);
  assert.deepEqual(r.map((c) => c.etat), ['manque', 'ok']);
});

test('relevés lus parmi les fichiers déjà listés ; relevé illisible dit, jamais tu', async () => {
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci');
  const lus = new Map([['x', { fichiers: [{ id: 'a', nom: '2026-10 - Releve CA Especes titres - FCI.pdf' }, { id: 'b', nom: '2026-04 - Releve CA Especes titres - FCI.pdf' }, { id: 'c', nom: '2026-10 - autre.pdf' }] }]]);
  const textes = { a: 'Ancien solde créditeur au 31.07.2026 100,00\n02.10 23.09 Coupons Stmicroelectron 8,07 ¨\nTotal des opérations 8,07\nNouveau solde créditeur au 31.10.2026 108,07', b: 'rien' };
  const { banque, erreurs } = await relevesPourBanque('t', fci, 2026, lus, async (at, f) => textes[f.id]);
  const l = banque.get('coupons');
  assert.equal(l.length, 1);
  assert.equal(l[0].du, '2026-07-31');
  assert.equal(l[0].operations[0].montant, 8.07);
  assert.equal(erreurs.length, 1);
  assert.match(erreurs[0], /2026-04 .*illisible/);
});
