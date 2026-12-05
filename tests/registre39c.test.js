// L5 (étape 6, 05/12/2026) : registre 39 C par bien tenu d'une année sur l'autre ; stock = total de l'état 39 C.
import test from 'node:test';
import assert from 'node:assert/strict';
import { etat39C } from '../api/_lmnp_calculs.js';
import { registreDe, bDuRegistre } from '../api/_registre39c.js';

const biens = [{ nom: 'Arles', amort: 300000, recettes: 1000000, charges: 900000 }, { nom: 'Courbevoie', amort: 100000, recettes: 500000, charges: 450000 }];

test('L5 : stock au 31/12 = total de l’état 39 C ; date de mise en location gardée ou « à renseigner »', () => {
  const e = etat39C(biens, { B: 200000, C: 250000, G: 120000 });
  const r = registreDe(e, 2026, { Arles: '2019-02-05' });
  assert.equal(r.stock, e.total.H);
  assert.equal(r.biens.reduce((s, b) => s + b.H, 0), r.stock);
  assert.equal(r.sommeOk, true);
  assert.deepEqual(r.sansDate, ['Courbevoie']);
});

test('L5 : l’année suivante, B de chaque bien = H gardé au registre (plus de prorata)', async () => {
  const e = etat39C(biens, { B: 200000, C: 250000, G: 120000 });
  const m = new Map([['registre39c:2026', registreDe(e, 2026)]]);
  const b = await bDuRegistre(2027, async (k) => m.get(k) ?? null);
  const e2 = etat39C(biens, { B: e.total.H, C: 0, G: 0, ardParBien: b });
  assert.equal(e2.sourceB, 'onglet Reports (colonne Bien)');
  assert.deepEqual(e2.biens.map((x) => x.B), e.biens.map((x) => x.H));
  assert.deepEqual(await bDuRegistre(2026, async () => null), {});
});
