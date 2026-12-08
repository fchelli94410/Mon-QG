// DRI (revenus des indépendants) et 3916 (comptes à l'étranger) du foyer (05/12, faille A07) : contrôlés sur la déclaration 2025
// déposée, et un compte ouvert dans l'année ressort pour la déclaration suivante.
import test from 'node:test';
import assert from 'node:assert/strict';
import { etatDri3916, comptes3916, caseDRI } from '../api/_dri3916.js';
import { PERSO } from '../api/_config.js';

test('2025 : DRI (DSAE, DSEC 61 650 €, DSAA 0) et 3916 (Binance, case 8UU) = déclaration déposée ; DSEC rejouée sur les comptes FCI', () => {
  const x = etatDri3916(PERSO).find((y) => y.annee === 2025);
  assert.deepEqual(x.dri.cases, { DSAE: true, DSEC: 61650, DSAA: 0 });
  // 08/12 (P4, rejeu 2025) : grand livre FCI 2025 (Fideliance) : 644 2 578 + 6461 14 559 + 63718 3 101 = 20 238 € ; Madelin (6462x) exclu
  assert.equal(x.dri.dsecCalculee.montant, 20238);
  assert.deepEqual(x.dri.dsecCalculee.lignes.map((l) => l.compte).sort(), ['637180', '644000', '646100']);
  assert.deepEqual(x.dri.dsecCalculee.exclus.map((l) => l.compte), ['646200', '646210', '646220']);
  // l'écart de 41 412 € avec la déclaration déposée est rouge et dit, jamais corrigé en silence
  assert.deepEqual([...x.dri.controles, ...x.d3916.controles].filter((c) => !c.ok).map((c) => c.nom), ['DSEC déposée (61650 €) = calcul sur les comptes FCI (20238 €)']);
  assert.ok(x.dri.points.some((p) => p.titre === 'DRI : DSEC à vérifier' && /41412 €/.test(p.detail)));
  assert.deepEqual(x.d3916.comptes.map((c) => c.nom), ['Binance']);
  assert.equal(x.d3916.case8UU, true);
});

test('2026 : bunq (ouvert en 2026) et Binance à déclarer ; Trade Republic (IBAN français) non ; DRI à remplir signalée', () => {
  const x = etatDri3916(PERSO).find((y) => y.annee === 2026);
  assert.deepEqual(x.d3916.comptes.map((c) => c.nom).sort(), ['Binance', 'bunq (Pays-Bas)']);
  assert.ok(x.dri.points.some((p) => p.titre === 'DRI'));
});

test('compte oublié, compte en trop, case 8UU vide, compte clos : signalés', () => {
  const c = [{ nom: 'bunq (Pays-Bas)', ouvert: 2026, aDeclarer: true }, { nom: 'Revolut', ouvert: 2020, clos: 2024, aDeclarer: true }];
  const r = comptes3916(c, 2026, { declares: ['N26'], '8UU': false });
  assert.deepEqual(r.controles.filter((x) => !x.ok).map((x) => x.nom), ['bunq (Pays-Bas) déclaré sur le 3916 2026', 'N26 déclaré mais absent de la liste des comptes', 'case 8UU cochée']);
  assert.deepEqual(comptes3916(c, 2024).comptes.map((x) => x.nom), ['Revolut']);
  assert.ok(comptes3916([{ nom: 'X', aDeclarer: true }], 2026).points.length === 1);
});

test('DRI : DSEC sous le revenu de gérant, dividendes déclarés alors qu’aucun n’est versé, montant absent : signalés', () => {
  assert.ok(caseDRI({ DSAE: true, DSEC: 1000, DSAA: 0 }, { revenuGerant1GB: 27655 }).controles.some((c) => !c.ok));
  assert.ok(caseDRI({ DSAE: true, DSEC: 30000, DSAA: 500 }, { distributions: 0 }).controles.some((c) => !c.ok));
  assert.ok(caseDRI({ DSAE: true, DSEC: null }).points.some((p) => /DSEC/.test(p.titre)));
});

test('DSEC calculée : règle sans source, sans balance ou balance vide = rien supposé ; DRI pas remplie = montant proposé', async () => {
  const { dsecCalculee } = await import('../api/_dri3916.js');
  const b = [{ num: '644000', solde: 1000 }, { num: '646100', solde: 500 }, { num: '646200', solde: 300 }];
  assert.equal(dsecCalculee(b, { inclus: ['644', '6461'], exclus: ['6462'] }), null, 'sans source');
  assert.equal(dsecCalculee(null, PERSO.regleDSEC), null);
  assert.equal(dsecCalculee([], PERSO.regleDSEC), null);
  assert.equal(dsecCalculee(b, PERSO.regleDSEC).montant, 1500);
  const r = caseDRI(undefined, { calcul: dsecCalculee(b, PERSO.regleDSEC) });
  assert.equal(r.cases.DSEC, null, 'jamais rempli à la place de Franck');
  assert.ok(r.points.some((p) => p.titre === 'DRI : DSEC calculée' && /1500 €/.test(p.detail)));
  assert.ok(caseDRI({ DSAE: true, DSEC: 1500, DSAA: 0 }, { calcul: dsecCalculee(b, PERSO.regleDSEC) }).controles.every((c) => c.ok));
});
