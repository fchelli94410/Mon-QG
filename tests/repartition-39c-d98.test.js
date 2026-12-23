// D98 (Franck 13/12/2026 « oui » au coordinateur) : la répartition par appartement des amortissements reportés, déjà décidée
// le 07/12 (config/lmnp.json › deduitsHistorique.repartitionDecidee : stock de chaque bien au 31/12, prorata), s'applique à
// l'année suivante quand le registre 39 C de l'an dernier n'est pas gardé. Plus de « à confirmer » pour une règle décidée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { etat39C, poidsReportsDecides, sourcePoidsDecides } from '../api/_lmnp_calculs.js';
import { LMNP } from '../api/_config.js';
import { tableauAmortissements, etapesBilan } from '../api/_compta_bilan.js';
import { testVraisLmnp } from './aide-reglages-prives.js';

const biens = [{ nom: 'A', amort: 1000, recettes: 0, charges: 0 }, { nom: 'B', amort: 3000, recettes: 0, charges: 0 }];

test('D98 : poids lus pour l’année qui suit la décision, rien sinon', () => {
  const dec = { methode: 'prorata', date: '2026-12-07', differeFin2025: { A: 10.5, B: 30 } };
  assert.deepEqual(poidsReportsDecides(dec, 2026), { A: 1050, B: 3000 });
  assert.equal(poidsReportsDecides(dec, 2027), null);
  assert.equal(poidsReportsDecides(null, 2026), null);
  assert.equal(poidsReportsDecides({ differeFin2025: { A: 'x' } }, 2026), null, 'valeur illisible = rien, jamais deviné');
});

test('D98 : B réparti au prorata du stock décidé (somme = B au centime), marqué décidé', () => {
  const e = etat39C(biens, { B: 4001, C: 0, G: 0, poidsB: { A: 3000, B: 1000 } });
  assert.deepEqual(e.biens.map((b) => b.B), [3001, 1000]);
  assert.equal(e.decide, true);
  assert.match(e.sourceB, /décidée/);
});

test('D98 : reports par bien lus (onglet ou registre) passent avant la décision ; sans rien = prorata des dotations, non décidé', () => {
  const lu = etat39C(biens, { B: 400, C: 0, G: 0, ardParBien: { A: 100, B: 300 }, poidsB: { A: 1, B: 1 } });
  assert.deepEqual(lu.biens.map((b) => b.B), [100, 300]); assert.equal(lu.decide, true);
  const reg = etat39C(biens, { B: 400, C: 0, G: 0, ardParBien: { A: 100, B: 300 }, sourceArd: 'registre 39 C 2025' });
  assert.equal(reg.sourceB, 'registre 39 C 2025');
  const sans = etat39C(biens, { B: 400, C: 0, G: 0 });
  assert.deepEqual(sans.biens.map((b) => b.B), [100, 300]); assert.equal(sans.decide, false);
});

testVraisLmnp('D98 : vrais réglages : décision du 07/12 = poids 2026, somme 23 362 € (stock au centime de l’outil L6)', () => {
  const p = poidsReportsDecides(LMNP.deduitsHistorique.repartitionDecidee, 2026);
  assert.ok(p);
  assert.equal(Object.values(p).reduce((s, x) => s + x, 0), 2336200);
  const noms = LMNP.biens.filter((b) => b.nomCourt && (!b.type || b.type === 'bien')).map((b) => b.nomCourt);
  for (const n of Object.keys(p)) assert.ok(noms.includes(n), `nom de bien connu : ${n}`);
  assert.match(sourcePoidsDecides(LMNP.deduitsHistorique.repartitionDecidee), /décidée le \d{2}\/\d{2}\/\d{4}/);
});

test('D98 : bilan comptable : répartition décidée = plus de « à confirmer » ; prorata des dotations sans décision = à vérifier', () => {
  const ch = (decide) => ({ an: 2026, e39: { decide, sourceB: decide ? 'répartition décidée' : 'prorata des dotations', total: { B: 100, C: 0, G: 0, H: 100, dotations: 0 }, biens: [] }, biens: [] });
  assert.equal(tableauAmortissements(ch(true)).prorata, false);
  assert.equal(tableauAmortissements(ch(false)).prorata, true);
  const et = (decide) => etapesBilan({ an: 2026, auj: '2026-12-13', close: null, ch: { ...ch(decide), controles: {}, cumulAmortissements: {} } }).find((e) => e.id === 'amortissements');
  assert.doesNotMatch(et(true).detail, /à confirmer/);
  assert.match(et(false).detail, /à confirmer/);
});

test('D98 relecture : bien de la décision introuvable ou colonne Bien lue en partie = à vérifier, jamais décidé en silence', () => {
  const manque = etat39C(biens, { B: 400, C: 0, G: 0, poidsB: { A: 1, Z: 1 } });
  assert.equal(manque.decide, false); assert.match(manque.sourceB, /introuvable/);
  assert.equal(manque.biens.reduce((s, b) => s + b.B, 0), 400);
  const partiel = etat39C(biens, { B: 400, C: 0, G: 0, ardParBien: { A: 100 }, poidsB: { A: 1, B: 1 } });
  assert.equal(partiel.decide, false); assert.match(partiel.sourceB, /en partie/);
});
