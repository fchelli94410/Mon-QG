// Lot fin-annee-familles-1 (30/12/2026) : la raison « exports-non-cites-non-lus » des familles « produits-constates-avance » et
// « versements-en-transit » ne se lève que si tous les documents des jeux d'export nommés par le jeu « nuits » sont lus et cités par ses
// séjours. Un test au moins par cas de docs/lancements/LOT-fin-annee-familles-1.json. Montants, n°, biens et clés INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sejoursARecevoir, exportsDesSejours, VERSION_SEJOURS_A_RECEVOIR } from '../compta/preuves/sejours-a-recevoir.js';
import { ecrituresFinAnnee, VERSION_FIN_ANNEE } from '../compta/preuves/journal-fin-annee.js';

const RAISON = 'exports-non-cites-non-lus';
const FEC = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
const A = 'a'.repeat(64), B = 'b'.repeat(64), C = 'c'.repeat(64);
const doc = (/** @type {string} */ sha, /** @type {string} */ type) => `doc:${sha}:${type}-v2`;
const S = (/** @type {string} */ code, plateforme = 'airbnb', sha = A, version = `${plateforme}-v2`) => ({ plateforme, code, arrivee: '2025-06-10', depart: '2025-06-12', douteux: false, sources: [`fait:${plateforme}:${sha}:o1:${version}`] });
const bien = (/** @type {any[]} */ resas, plateformes = ['airbnb', 'abritel']) => ({ bien: 'bx', plateformes, nuits_a_prouver: 0, preuves_annuelles: plateformes.map((p) => ({ plateforme: p, prouvee: true })), mois: [{ reservations: resas }] });
const ENT = { abritel: ['jeu:abritel:2025:x', 'jeu:abritel:2026:x'], airbnb: 'jeu:airbnb:2025:x' };
const nuits = (/** @type {any[]} */ resas, entrees = /** @type {any} */ (ENT), plateformes = ['airbnb', 'abritel']) => ({ biens: [bien(resas, plateformes)], a_prouver: [], entrees, couverture: { airbnb: { export_le: '2026-12-08', marge: 6 }, abritel: { paiement_max: '2026-02-01' } } });
const JEUX = { 'jeu:abritel:2025:x': { docs: [{ doc: doc(B, 'abritel') }] }, 'jeu:abritel:2026:x': { docs: [{ doc: doc(B, 'abritel') }] }, 'jeu:airbnb:2025:x': { docs: [{ doc: doc(A, 'airbnb') }] } };
const fx = (/** @type {Record<string, any>} */ jeux = JEUX) => ({ lire: async (/** @type {string[]} */ cles) => new Map(cles.filter((k) => Object.hasOwn(jeux, k)).map((k) => [k, jeux[k]])) });
const DEUX = [S('A1'), S('B1', 'abritel', B)];
const fam = (/** @type {any} */ r, /** @type {string} */ f) => { const l = r.familles.filter((/** @type {any} */ x) => x.famille === f); assert.equal(l.length, 1, f); return l[0]; };
const familles = (/** @type {any} */ exportsSejours) => {
  const s = sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: nuits([]), faits: { airbnb: [], abritel: [] }, lignes: [], banqueComplete: true, suivantes: [], exportsSejours });
  const r = ecrituresFinAnnee({ an: 2025, sejours: s, biensQuotePart: [], acquisitionsLues: true });
  return [fam(r, 'produits-constates-avance'), fam(r, 'versements-en-transit')];
};

test('versions montées', () => {
  assert.equal(VERSION_SEJOURS_A_RECEVOIR, 'sejours-a-recevoir-4'); assert.equal(VERSION_FIN_ANNEE, 'journal-fin-annee-11');
});

test('cas 1 : tous les documents des jeux cités = raison levée sur les deux familles, les autres raisons inchangées', async () => {
  const ex = await exportsDesSejours(fx(), nuits(DEUX));
  assert.deepEqual(ex, { lu: true, non_cites: [] });
  const [p, t] = familles(ex), [p0, t0] = familles(undefined);
  assert.ok(!p.raisons.includes(RAISON) && !t.raisons.includes(RAISON));
  assert.deepEqual(p.raisons, p0.raisons.filter((/** @type {string} */ x) => x !== RAISON)); assert.deepEqual(t.raisons, t0.raisons.filter((/** @type {string} */ x) => x !== RAISON));
  assert.ok(p0.raisons.includes(RAISON) && t0.raisons.includes(RAISON));
});

test('cas 2 : second export airbnb non cité = raison gardée, document nommé sans montant', async () => {
  const jeux = { ...JEUX, 'jeu:airbnb:2025:x': { docs: [{ doc: doc(A, 'airbnb') }, { doc: doc(C, 'airbnb') }] } };
  const ex = await exportsDesSejours(fx(jeux), nuits(DEUX));
  assert.deepEqual(ex, { lu: true, non_cites: [{ type: 'airbnb', doc: doc(C, 'airbnb') }] });
  for (const f of familles(ex)) {
    assert.ok(f.raisons.includes(RAISON));
    assert.deepEqual(f.non_comptes.filter((/** @type {any} */ x) => x.raison === 'export-non-cite'), [{ cle: `airbnb ${doc(C, 'airbnb')}`, montant: null, raison: 'export-non-cite', incomplet: true }]);
  }
});

test('cas 3 : jeu « nuits » sans entrees (calcul d’avant) = contrôle non fait, raison gardée', async () => {
  for (const n of [nuits(DEUX, null), { ...nuits(DEUX), entrees: undefined }, null]) {
    const ex = await exportsDesSejours(fx(), n);
    assert.equal(ex.lu, false);
    for (const f of familles(ex)) assert.ok(f.raisons.includes(RAISON));
  }
});

test('cas 4 : jeu d’export introuvable ou illisible = jamais lu comme « aucun document »', async () => {
  const { 'jeu:abritel:2026:x': _, ...sans } = JEUX;
  for (const jeux of [sans, { ...JEUX, 'jeu:airbnb:2025:x': {} }, { ...JEUX, 'jeu:airbnb:2025:x': { docs: [{}] } }, { ...JEUX, 'jeu:airbnb:2025:x': { docs: 'x' } }, { ...JEUX, 'jeu:airbnb:2025:x': null }]) {
    assert.equal((await exportsDesSejours(fx(jeux), nuits(DEUX))).lu, false);
  }
  for (const e of [{ ...ENT, abritel: 'x' }, { ...ENT, airbnb: 3 }, { ...ENT, abritel: [3] }]) assert.equal((await exportsDesSejours(fx(), nuits(DEUX, e))).lu, false);
});

test('cas 5 : même document dans le jeu abritel de l’exercice et du suivant = compté une fois, cité = levé', async () => {
  assert.deepEqual(await exportsDesSejours(fx(), nuits(DEUX)), { lu: true, non_cites: [] });
});

test('cas 6 : aucun séjour et jeux lus vides = levé ; jeu d’une plateforme des biens absent = gardé', async () => {
  const vides = { 'jeu:abritel:2025:x': { docs: [] }, 'jeu:abritel:2026:x': { docs: [] }, 'jeu:airbnb:2025:x': { docs: [] } };
  assert.deepEqual(await exportsDesSejours(fx(vides), nuits([])), { lu: true, non_cites: [] });
  assert.equal((await exportsDesSejours(fx(), nuits([], { abritel: ENT.abritel, airbnb: null }))).lu, false);
  assert.equal((await exportsDesSejours(fx(), nuits([], { abritel: [], airbnb: ENT.airbnb }))).lu, false);
  // aucune plateforme airbnb dans les biens : pas de jeu airbnb attendu
  assert.deepEqual(await exportsDesSejours(fx(), nuits([S('B1', 'abritel', B)], { abritel: ENT.abritel, airbnb: null }, ['abritel'])), { lu: true, non_cites: [] });
});

test('cas 7 : résultat des séjours sans contrôle des exports (calcul d’avant) = raison gardée', () => {
  for (const ex of [undefined, null, { lu: true }, { lu: 'oui', non_cites: [] }, { lu: false, non_cites: [] }]) for (const f of familles(ex)) assert.ok(f.raisons.includes(RAISON));
  const ancien = { b9: { avances: [], transit: [], limites: [] } };
  const r = ecrituresFinAnnee({ an: 2025, sejours: { ...sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: nuits([]), faits: { airbnb: [], abritel: [] }, lignes: [], banqueComplete: true, suivantes: [] }), ...ancien }, biensQuotePart: [], acquisitionsLues: true });
  assert.ok(fam(r, 'versements-en-transit').raisons.includes(RAISON));
});

test('cas 8 : séjour Booking sans effet ; seuls les jeux airbnb et abritel sont contrôlés', async () => {
  assert.deepEqual(await exportsDesSejours(fx(), nuits([...DEUX, S('K1', 'booking', C)])), { lu: true, non_cites: [] });
});

test('cas 9 : export abritel de l’exercice suivant distinct et non cité = raison gardée, document nommé', async () => {
  const jeux = { ...JEUX, 'jeu:abritel:2026:x': { docs: [{ doc: doc(C, 'abritel') }] } };
  assert.deepEqual(await exportsDesSejours(fx(jeux), nuits(DEUX)), { lu: true, non_cites: [{ type: 'abritel', doc: doc(C, 'abritel') }] });
});

test('cas 10 : docs vide compté « lu et vide » seulement si c’est un tableau', async () => {
  assert.equal((await exportsDesSejours(fx({ ...JEUX, 'jeu:abritel:2026:x': { docs: [] } }), nuits(DEUX))).lu, true);
  assert.equal((await exportsDesSejours(fx({ ...JEUX, 'jeu:abritel:2026:x': { docs: {} } }), nuits(DEUX))).lu, false);
});

test('cas 11 : panne de la lecture des jeux = exception (le calcul garde la raison et les séjours à recevoir)', async () => {
  await assert.rejects(exportsDesSejours({ lire: async () => { throw new Error('base en panne'); } }, nuits(DEUX)));
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const jeu = nuits([S('H1')]);
  const r = /** @type {any} */ (await finLmnpBase({ fx: { jeuActif: async (/** @type {string} */ x) => (x === 'nuits' ? { cle: 'jeu:nuits:2025:x', valeur: jeu } : null), faitsDuDoc: async () => [], lire: async () => { throw new Error('base en panne'); } },
    an: 2025, fec: FEC, lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: [], quotePartLmnp: [] }));
  assert.equal(r.sources.nuits_jeu, 'non-lu'); assert.ok(r.erreurs.includes('exports des séjours non contrôlés'));
  assert.ok(!r.sejours_a_recevoir.erreur); assert.equal(r.sejours_a_recevoir.b9.exports, null);
});

test('cas 12 : fait d’une autre version de lecteur que le document du jeu = document non cité', async () => {
  const ex = await exportsDesSejours(fx(), nuits([S('A1', 'airbnb', A, 'airbnb-v1'), S('B1', 'abritel', B)]));
  assert.deepEqual(ex, { lu: true, non_cites: [{ type: 'airbnb', doc: doc(A, 'airbnb') }] });
});
