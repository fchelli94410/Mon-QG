// DRI (revenus des indépendants) et 3916 (comptes à l'étranger) du foyer (05/12, faille A07) : contrôlés sur la déclaration 2025
// déposée, et un compte ouvert dans l'année ressort pour la déclaration suivante.
import test from 'node:test';
import assert from 'node:assert/strict';
import { etatDri3916, comptes3916, caseDRI } from '../api/_dri3916.js';
import { PERSO, FCI } from '../api/_config.js';
import { testVraisTous, testVraisPerso } from './aide-reglages-prives.js';

testVraisTous('2025 : DRI (DSAE, DSEC 61 650 €, DSAA 0) et 3916 (Binance, case 8UU) = déclaration déposée ; DSEC rejouée sur les comptes FCI', () => {
  const x = etatDri3916(PERSO).find((y) => y.annee === 2025);
  assert.deepEqual(x.dri.cases, { DSAE: true, DSEC: 61650, DSAA: 0 });
  // 08/12 (P4, rejeu 2025) : grand livre FCI 2025 (Fideliance) : 644 2 757 + 6461 13 569 + 63718 2 928 = 20 238 € ;
  // contrats facultatifs 6462x (8 779 €) douteux : fourchette 20 238 € à 29 017 € ; règle pas validée
  const c = x.dri.dsecCalculee;
  assert.deepEqual([c.bas, c.haut, c.validee], [20238, 29017, false]);
  assert.deepEqual(c.lignes.map((l) => l.compte).sort(), ['637180', '644000', '646100']);
  assert.deepEqual(c.douteux.map((l) => l.compte), ['646200', '646210', '646220']);
  // garde-fou minimal seulement (le haut n'est pas sous 1GB) : il ne prouve pas que la règle est complète (règle pas validée)
  assert.ok(!x.dri.points.some((p) => /règle de calcul de la DSEC à revoir/.test(p.titre)));
  // 08/12 (P4) : DSEC = une seule case pour toutes les gérances. Altedis 2025 : 22 500 € (mail Fideliance 08/01/2026), cotisations
  // inconnues : « incomplet », pas rouge ; reste 61 650 − (29 017 + 22 500) = 10 133 € à 61 650 − (20 238 + 22 500) = 18 912 €
  assert.deepEqual([...x.dri.controles, ...x.d3916.controles].filter((k) => !k.ok).map((k) => k.nom), []);
  assert.deepEqual([x.dri.dsecTotal.bas, x.dri.dsecTotal.haut], [42738, null]);
  assert.ok(x.dri.points.some((p) => p.titre === 'DRI : DSEC incomplète' && /entre 10133 € et 18912 €/.test(p.detail) && /Altedis/.test(p.detail) && /RE: Ursaff/.test(p.detail)));
  assert.ok(!x.dri.points.some((p) => p.titre === 'DRI : DSEC à vérifier'));
  assert.deepEqual(x.d3916.comptes.map((c) => c.nom), ['Binance']);
  assert.equal(x.d3916.case8UU, true);
});

testVraisPerso('2026 : bunq (ouvert en 2026) et Binance à déclarer ; Trade Republic (IBAN français) non ; DRI à remplir signalée', () => {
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
  assert.ok(caseDRI({ DSAE: true, DSEC: 1000, DSAA: 0 }, { revenuGerant1GB: 28765 }).controles.some((c) => !c.ok));
  assert.ok(caseDRI({ DSAE: true, DSEC: 30000, DSAA: 500 }, { distributions: 0 }).controles.some((c) => !c.ok));
  assert.ok(caseDRI({ DSAE: true, DSEC: null }).points.some((p) => /DSEC/.test(p.titre)));
});

test('DSEC calculée : règle sans source, sans balance, balance vide ou sans ses comptes = rien supposé ; jamais « à reporter » sans règle validée', async () => {
  const { dsecCalculee } = await import('../api/_dri3916.js');
  const R = FCI.regleDSEC;
  const b = [{ num: '644000', solde: 1000 }, { num: '646100', solde: 500 }, { num: '646200', solde: 300 }];
  assert.equal(dsecCalculee(b, { inclus: ['644', '6461'], douteux: ['6462'] }), null, 'sans source');
  assert.equal(dsecCalculee(b, { ...R, inclus: [] }), null, 'inclus vide');
  assert.equal(dsecCalculee(null, R), null);
  assert.equal(dsecCalculee([], R), null);
  assert.equal(dsecCalculee([{ num: '606000', solde: 50 }], R), null, 'aucun compte de la règle : null, jamais 0');
  assert.deepEqual([dsecCalculee(b, R).bas, dsecCalculee(b, R).haut], [1500, 1800]);
  assert.deepEqual(dsecCalculee([...b, { num: '646100', solde: -200 }], R).negatifs, ['646100'], 'remboursement : dit');
  const r = caseDRI(undefined, { calcul: dsecCalculee(b, R) });
  assert.equal(r.cases.DSEC, null, 'jamais rempli à la place de Franck');
  assert.ok(r.points.some((p) => p.titre === 'DRI : DSEC à vérifier' && /entre 1500 € et 1800 €/.test(p.detail) && /pas un chiffre à déclarer/.test(p.detail) && !/À reporter/.test(p.detail)));
  assert.ok(caseDRI(undefined, { calcul: dsecCalculee(b, { ...R, validee: true }) }).points.some((p) => p.titre === 'DRI : DSEC calculée' && /À reporter/.test(p.detail)));
  assert.ok(caseDRI({ DSAE: true, DSEC: 1600, DSAA: 0 }, { calcul: dsecCalculee(b, R) }).controles.every((k) => k.ok), 'dans la fourchette : pas rouge');
  assert.ok(caseDRI({ DSAE: true, DSEC: 1600, DSAA: 0 }, { calcul: dsecCalculee(b, R), revenuGerant1GB: 2000 }).points.some((p) => /règle de calcul de la DSEC à revoir/.test(p.titre)), 'calcul sous 1GB : règle à revoir');
});

test('DSEC : autres gérances ajoutées (sources écrites) ; cotisations inconnues = incomplet ; sous la part connue = rouge ; entrée sans source ignorée et dite', async () => {
  const { dsecCalculee } = await import('../api/_dri3916.js');
  const R = FCI.regleDSEC, b = [{ num: '644000', solde: 1000 }, { num: '646100', solde: 500 }, { num: '646200', solde: 300 }];
  const c = dsecCalculee(b, R);
  const A = (o) => ({ societe: 'Autre', remuneration: 1000, cotisations: null, source: 'mail X', ...o });
  const inc = caseDRI({ DSAE: true, DSEC: 3000, DSAA: 0, autresGerances: [A()] }, { calcul: c });
  assert.ok(inc.controles.every((k) => k.ok) && inc.points.some((p) => p.titre === 'DRI : DSEC incomplète' && /entre 200 € et 500 €/.test(p.detail)));
  const sous = caseDRI({ DSAE: true, DSEC: 2000, DSAA: 0, autresGerances: [A()] }, { calcul: c });
  assert.ok(sous.controles.some((k) => !k.ok && /part connue \(2500 €/.test(k.nom)));
  const complet = caseDRI({ DSAE: true, DSEC: 3000, DSAA: 0, autresGerances: [A({ cotisations: 400, sourceCotisations: 'attestation Y' })] }, { calcul: c });
  assert.deepEqual([complet.dsecTotal.bas, complet.dsecTotal.haut], [2900, 3200]);
  assert.ok(complet.controles.some((k) => k.ok && /comptes .* \+ Autre \(entre 2900 € et 3200 €\)/.test(k.nom)));
  assert.ok(caseDRI({ DSAE: true, DSEC: 5000, DSAA: 0, autresGerances: [A({ cotisations: 400, sourceCotisations: 'attestation Y' })] }, { calcul: c }).controles.some((k) => !k.ok));
  const sansSource = caseDRI({ DSAE: true, DSEC: 1600, DSAA: 0, autresGerances: [A({ source: '' })] }, { calcul: c });
  assert.equal(sansSource.dsecTotal, null);
  assert.ok(sansSource.points.some((p) => p.titre === 'DRI : autre gérance ignorée'));
  assert.ok(sansSource.controles.every((k) => k.ok), 'sans source : comparé aux seuls comptes de la société');
});

test('DSEC autres gérances (relecture) : cotisations sans leur source, rémunération négative = ignorées ; reste jamais négatif ; sans balance, dit', async () => {
  const { dsecCalculee } = await import('../api/_dri3916.js');
  const c = dsecCalculee([{ num: '644000', solde: 1000 }], FCI.regleDSEC);
  const A = (o) => ({ societe: 'Autre', remuneration: 100, cotisations: null, source: 'mail X', ...o });
  for (const o of [{ cotisations: 0 }, { remuneration: -5000 }]) assert.equal(caseDRI({ DSAE: true, DSEC: 1000, DSAA: 0, autresGerances: [A(o)] }, { calcul: c }).dsecTotal, null);
  const r = caseDRI({ DSAE: true, DSEC: 1099.5, DSAA: 0, autresGerances: [A()] }, { calcul: c });
  assert.ok(r.points.some((p) => p.titre === 'DRI : DSEC incomplète' && /Reste 0 €/.test(p.detail) && !/-/.test(p.detail.match(/Reste[^:]*/)[0])));
  assert.ok(caseDRI({ DSAE: true, DSEC: 1000, DSAA: 0, autresGerances: [A()] }, { calcul: null }).points.some((p) => /Autre non comptés/.test(p.detail)));
});
