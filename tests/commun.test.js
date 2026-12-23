// 20/11 : base commune des 4 outils — un chiffre corrigé une fois change tous les calculs qui l'utilisent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testVraisLmnp } from './aide-reglages-prives.js';
import { registreEssai, essaiVraiRegistre } from './aide-registre.js';
const { BASE, part, repartir, fusion, cheminValide, vueCommun } = await import('../api/_commun.js');
const { etatPerso, loyersFonciers } = await import('../api/_perso.js');

testVraisLmnp('Montévrain : clé du prêt = prix d’achat (parts du studio, du F2 et du parking)', () => {
  assert.equal(Math.round(part(BASE, 'montevrain_pret', 'studio') * 10000), 2794);
  assert.equal(Math.round(part(BASE, 'montevrain_pret', 'f2') * 10000), 6889);
  assert.equal(Math.round(part(BASE, 'montevrain_pret', 'parking') * 10000), 317);
});

testVraisLmnp('intérêts LCL 2025 partagés comme dans la déclaration (F2 et studio)', () => {
  const r = repartir(BASE, 'lcl_montevrain_interets', 2025);
  assert.equal(r.f2, 5226.03);
  assert.equal(r.studio, 2119.31);
});

testVraisLmnp('copropriété Montévrain 2025 partagée au centime entre studio, F2 et parkings', () => {
  const ids = ['copro_montevrain_generales', 'copro_montevrain_batiment', 'copro_montevrain_parking'];
  const t = { studio: 0, f2: 0, parking: 0 };
  for (const id of ids) for (const [q, v] of Object.entries(repartir(BASE, id, 2025))) t[q] += v;
  assert.equal(Math.round((t.studio + t.f2 + t.parking) * 100) / 100, 3508.5);
  assert.equal(Math.round(t.f2), 2241);
  assert.equal(Math.round(t.studio), 917);
  assert.equal(Math.round(t.parking), 351);
});

essaiVraiRegistre(testVraisLmnp)('registre LMNP 2026 comparé à la base : loyers du bureau et prêt LCL (part studio) OK', async () => {
  const { calculerChiffres } = await import('../api/_lmnp.js');
  const { controleCommun } = await import('../api/_commun.js');
  const fs = await import('node:fs');
  const j = registreEssai();
  const obj = (v) => { const [h, ...l] = v; return l.map((r) => Object.fromEntries(h.map((c, i) => [c, r[i]]))); };
  const ch = calculerChiffres({ charges: obj(j.Charges), recettes: obj(j.Recettes), amortissements: obj(j.Amortissements), reports: obj(j.Reports), an: 2026 });
  const r = Object.fromEntries(controleCommun(ch, BASE, 2026).map((x) => [x.libelle, x]));
  assert.ok(r['Loyer du bureau payé par FCI'].ok);
  assert.ok(r['Loyer du bureau payé par Chelsy Invest'].ok);
  // 05/12 (faille A13) : copie remise à jour ; la ligne ajoutée le 20/11 (+ arrondi 0,01 €) donne les 296,12 € attendus
  assert.equal(r['Assurance du prêt LCL (part du studio)'].attendu, 29612);
  assert.equal(r['Assurance du prêt LCL (part du studio)'].registre, 29612);
  assert.ok(r['Intérêts du prêt LCL (part du studio)'].ok);
});

test('ligne de dépense LMNP : vérifiée avant d’être écrite', async () => {
  const { ligneChargeValide } = await import('../api/_lmnp.js');
  const ok = ligneChargeValide({ date: '2026-12', bien: 'Montévrain', categorie: 'Prêt', fournisseur: 'LCL', objet: 'Assurance prêt part studio', montant: 1109.96, deductible: 310.12 }); // inventé
  assert.equal(ok.valeurs[6], 310.12);
  assert.ok(ligneChargeValide({ date: '2026-12', bien: 'Paris', fournisseur: 'x', objet: 'y', montant: 1 }).erreur);
  assert.ok(ligneChargeValide({ date: '2026-12', bien: 'Arles', fournisseur: 'x', objet: 'y', montant: 1, deductible: 5 }).erreur);
});

testVraisLmnp('une correction dans la base change l’impôt perso estimé', () => {
  const avant = etatPerso(BASE).anEstime.connus[1].montant;
  const b = fusion(BASE, { 'flux.lcl_montevrain_interets.annees.2026': { valeur: 4000 } });
  const apres = etatPerso(b).anEstime.connus[1].montant;
  assert.equal(avant, loyersFonciers(BASE, 2026));
  // (4 000 - 354,53) × (68,89 % + 3,17 %) ≈ 2 627 € de frais en plus pour le F2 et le parking
  assert.equal(avant - apres, 2627, `loyers nets ${avant} -> ${apres}`);
});

test('seuls des chiffres existants peuvent être corrigés', () => {
  assert.ok(cheminValide('flux.per_ag2r.annees.2027'.split('.')));
  assert.ok(!cheminValide('flux.inconnu.annees.2026'.split('.')));
  assert.ok(!cheminValide('cles.montevrain_pret.parts.cave.poids'.split('.')));
  assert.deepEqual(fusion(BASE, { 'flux.x.y': 3 }), BASE);
});

test('vue de l’écran : chaque chiffre dit quels outils l’utilisent', () => {
  const v = vueCommun(BASE);
  const sm = v.flux.find((f) => f.id === 'loyer_bureau_sm_fci');
  assert.deepEqual(sm.outils, ['lmnp', 'fci']);
  assert.equal(v.cles[0].parts.length, 3);
});
