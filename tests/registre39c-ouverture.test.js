// L6 (06/12/2026) : cumul d'ouverture au 31/12/2025 des amortissements réellement déduits, par bien (config/lmnp.json › cumulOuverture),
// branché comme « prec » de 2026. Ouverture connue + 2026 = cumul ; ouverture inconnue = cumul inconnu ; ouverture partielle = jamais « complet ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { etat39C } from '../api/_lmnp_calculs.js';
import { configLue, testVraisLmnp } from './aide-reglages-prives.js';
import { registreDe, cumulAmortissements, cumulDuRegistre, cumulAvecAnnee, ouvertureDe } from '../api/_registre39c.js';

const biens = [{ nom: 'Arles', amort: 300000, recettes: 1000000, charges: 900000 }, { nom: 'Courbevoie', amort: 100000, recettes: 500000, charges: 450000 }];
const e = etat39C(biens, { B: 0, C: 0, G: 0 });
const rien = async () => null;
const ouv = (arles) => ({ an: 2025, parBien: { Arles: arles } });

test('L6 ouverture : ouverture connue depuis la mise en location + 2026 = cumul complet', async () => {
  const o = ouv({ cumul: 1000000, complet: true, depuis: 2019 });
  const prec = await cumulDuRegistre(2026, rien, o);
  assert.deepEqual(prec.Arles, { cumul: 1000000, complet: true, depuis: 2019 });
  const r = registreDe(e, 2026, {}, prec);
  const a = r.biens.find((b) => b.nom === 'Arles');
  assert.equal(a.cumulDeduit, 1000000 + a.deduit); assert.equal(a.cumulComplet, true); assert.equal(a.cumulDepuis, 2019);
  const c = cumulAmortissements([r], o);
  assert.deepEqual(c.constats, []);
  assert.equal(c.parBien.Arles.cumul, 1000000 + a.deduit); assert.equal(c.parBien.Arles.complet, true); assert.equal(c.parBien.Arles.depuis, 2019);
  assert.equal(c.parBien.Arles.ouverture, 1000000);
  // Courbevoie absent de l'ouverture : cumul de 2026 seul, partiel
  assert.equal(c.parBien.Courbevoie.cumul, r.biens.find((b) => b.nom === 'Courbevoie').deduit); assert.equal(c.parBien.Courbevoie.complet, false);
  const x = await cumulAvecAnnee(2026, e, rien, o);
  assert.equal(x.parBien.Arles.cumul, 1000000 + a.deduit); assert.equal(x.parBien.Arles.complet, true);
});

test('L6 ouverture : ouverture inconnue = cumul inconnu (à reprendre), jamais complet', async () => {
  const o = ouv({ cumul: null, complet: false, depuis: null });
  const r = registreDe(e, 2026, {}, await cumulDuRegistre(2026, rien, o));
  const a = r.biens.find((b) => b.nom === 'Arles');
  assert.equal(a.cumulDeduit, null); assert.equal(a.cumulComplet, false);
  const c = cumulAmortissements([r], o);
  assert.equal(c.parBien.Arles.cumul, null); assert.equal(c.parBien.Arles.complet, false);
  assert.ok(Number.isInteger(c.parBien.Arles.parAn[2026]));
  assert.equal((await cumulAvecAnnee(2026, e, rien, o)).parBien.Arles.cumul, null);
});

test('L6 ouverture : ouverture partielle (une année manque) = cumul « depuis » l’année de reprise, pas complet', async () => {
  const o = ouv({ cumul: 500000, complet: false, depuis: 2024 });
  const r = registreDe(e, 2026, {}, await cumulDuRegistre(2026, rien, o));
  const a = r.biens.find((b) => b.nom === 'Arles');
  assert.equal(a.cumulDeduit, 500000 + a.deduit); assert.equal(a.cumulComplet, false); assert.equal(a.cumulDepuis, 2024);
  const c = cumulAmortissements([r], o);
  assert.equal(c.parBien.Arles.cumul, 500000 + a.deduit); assert.equal(c.parBien.Arles.complet, false); assert.equal(c.parBien.Arles.depuis, 2024);
});

test('L6 ouverture : registre de 2026 absent après l’ouverture = cumul inconnu et constat ; ouverture d’une autre année ignorée', async () => {
  const o = ouv({ cumul: 1000000, complet: true, depuis: 2019 });
  const r27 = registreDe(e, 2027);
  const c = cumulAmortissements([r27], o);
  assert.equal(c.parBien.Arles.cumul, null); assert.equal(c.parBien.Arles.complet, false);
  assert.ok(c.constats.some((x) => /2026 absent/.test(x.detail)));
  assert.deepEqual(await cumulDuRegistre(2027, rien, o), {});
  assert.deepEqual(await cumulDuRegistre(2026, rien, null), {});
});

test('L6 ouverture : registre gardé plus parlant que l’ouverture inconnue ; ouverture gagne à égalité', async () => {
  const r25 = { an: 2025, biens: [{ nom: 'Arles', dotations: 100, C: 0, G: 0, H: 0, cumulDeduit: 700000, cumulComplet: false, cumulDepuis: 2023 }] };
  const lire = async (k) => (k === 'registre39c:2025' ? r25 : null);
  assert.deepEqual((await cumulDuRegistre(2026, lire, ouv({ cumul: null, complet: false, depuis: null }))).Arles, { cumul: 700000, complet: false, depuis: 2023 });
  assert.deepEqual((await cumulDuRegistre(2026, lire, ouv({ cumul: 900000, complet: true, depuis: 2019 }))).Arles, { cumul: 900000, complet: true, depuis: 2019 });
});

test('L6 ouverture : config/lmnp.json, chaque bien a sa source ; déduit inconnu tant que les différés 39 C ne sont pas ventilés par bien', () => {
  const cfg = configLue('lmnp.json');
  const co = cfg.cumulOuverture;
  assert.equal(co.au, '2025-12-31');
  const noms = Object.keys(co.parBien);
  assert.deepEqual(noms.sort(), ['Arles', 'Courbevoie', 'Le Havre', 'Montévrain', 'Saint-Maurice']);
  for (const n of noms) {
    const b = co.parBien[n];
    assert.ok(b.source && b.source.fichier && b.source.page && b.source.case, n);
    assert.equal(typeof b.comptabilise, 'number', n);
    if (b.deduit == null) assert.equal(b.complet, false, n);
  }
  // somme des biens = 2033-C (amortissements fin 2025) ; déduit total = comptabilisé − différés 39 C restants
  const somme = noms.reduce((s, n) => s + Math.round(co.parBien[n].comptabilise * 100), 0);
  assert.equal(somme, Math.round(co.total.comptabilise * 100));
  assert.equal(Math.round(co.total.comptabilise), cfg.plaquettes['2025'].c.amortFin);
  assert.equal(Math.round(co.total.deduit * 100), Math.round(co.total.comptabilise * 100) - Math.round(co.total.differes39C * 100));
  const o = ouvertureDe(co);
  assert.equal(o.an, 2025);
  for (const n of noms) {
    const p = o.parBien[n];
    if (co.parBien[n].deduit == null) assert.deepEqual(p, { cumul: null, complet: false, depuis: null }, n);
    else assert.equal(p.cumul, Math.round(co.parBien[n].deduit * 100), n);
  }
  assert.equal(o.total.deduit, Math.round(co.total.deduit * 100));
  assert.equal(ouvertureDe(null), null);
});

test('L6 ouverture (relecture) : appliquée avant le premier registre gardé ; registre 2025 compris dans l’ouverture, écart signalé', async () => {
  const o = ouv({ cumul: 1000000, complet: true, depuis: 2019 });
  const r25 = registreDe(e, 2025); // signé sans l'ouverture : cumul de 2025 seul
  const lire = async (k) => (k === 'registre39c:2025' ? r25 : null);
  const r26 = registreDe(e, 2026, {}, await cumulDuRegistre(2026, lire, o));
  const d26 = r26.biens.find((b) => b.nom === 'Arles').deduit, d25 = r25.biens.find((b) => b.nom === 'Arles').deduit;
  assert.equal(r26.biens.find((b) => b.nom === 'Arles').cumulDeduit, 1000000 + d26);
  const c = cumulAmortissements([r25, r26], o);
  assert.equal(c.parBien.Arles.cumul, 1000000 + d26); assert.equal(c.parBien.Arles.complet, true); assert.equal(c.parBien.Arles.depuis, 2019);
  assert.equal(c.parBien.Arles.parAn[2025], d25);
  const ec = c.constats.filter((x) => x.bien === 'Arles');
  assert.equal(ec.length, 1); assert.equal(ec[0].code, 'cumul_amortissements_ecart'); assert.equal(ec[0].periode, '2025');
  // Courbevoie, hors ouverture : chaîne des registres 2025 + 2026, sans écart
  assert.equal(c.parBien.Courbevoie.cumul, r25.biens.find((b) => b.nom === 'Courbevoie').deduit + r26.biens.find((b) => b.nom === 'Courbevoie').deduit);
  assert.ok(!c.constats.some((x) => x.bien === 'Courbevoie'));
  // registre 2025 signé avec le même cumul que l'ouverture : aucun écart
  const r25bon = { ...r25, biens: r25.biens.map((b) => (b.nom === 'Arles' ? { ...b, cumulDeduit: 1000000, cumulComplet: true, cumulDepuis: 2019 } : b)) };
  assert.deepEqual(cumulAmortissements([r25bon, r26], o).constats, []);
  // cumul signé en 2026 faux d'un centime : écart
  const r26faux = { ...r26, biens: r26.biens.map((b) => (b.nom === 'Arles' ? { ...b, cumulDeduit: b.cumulDeduit + 1 } : b)) };
  assert.ok(cumulAmortissements([r25bon, r26faux], o).constats.some((x) => x.bien === 'Arles' && x.periode === '2026'));
});

testVraisLmnp('L6 ouverture (chemin réel) : cumulAvecAnnee lit la config ; 5 biens à cumul inconnu, total d’ouverture au centime', async () => {
  const noms = ['Arles', 'Courbevoie', 'Le Havre', 'Montévrain', 'Saint-Maurice'];
  const e5 = etat39C(noms.map((nom) => ({ nom, amort: 100000, recettes: 1000000, charges: 500000 })), { B: 0, C: 0, G: 0 });
  const c = await cumulAvecAnnee(2026, e5, rien);
  assert.deepEqual(Object.keys(c.parBien).sort(), noms);
  for (const n of noms) { assert.equal(c.parBien[n].cumul, null, n); assert.equal(c.parBien[n].complet, false, n); assert.equal(c.parBien[n].ouverture, null, n); }
  assert.equal(c.ouverture.au, '2025-12-31');
  assert.equal(c.ouverture.total.deduit, 13519242); assert.equal(c.ouverture.total.complet, true);
});
