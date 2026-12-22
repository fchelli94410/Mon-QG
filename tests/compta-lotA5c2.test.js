// Lot A-5c-2 (22/12/2026, action 62) : cases de la 2031 déposée dans la liste de la liasse, et fraîcheur. Données INVENTÉES.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brancher2031, casesF2031 } from '../compta/faits/f2031.js';
import { fusionnerLiasse } from '../compta/preuves/liasse-entiere.js';
import { HORS_LOT_LIASSE } from '../compta/preuves/liasse.js';
import { liasseAJour, contenuLiasse } from '../api/_compta_liasse_suivi.js';
import { liasseFraiche } from '../api/_compta_fin_table.js';

const AN = 2025, SHA = 'a'.repeat(64), CLE = `jeu:f2031:${AN}:${'c'.repeat(64)}`;
const E = { b: [{ case: '370', cabinet: 0, statut: 'a-prouver' }, { case: '372', cabinet: 0, statut: 'a-prouver' }], accuse: { ok: true }, plusRecentes: [], jugeSha: SHA };
const NB = casesF2031({ an: AN, jeu: null, ...E }).length;
const vide = () => /** @type {{ cases: any[], compte: Record<string, number> }} */ ({ cases: [{ formulaire: '2033-A', case: '010', statut: 'prouvee' }], compte: { prouvee: 1 } });

test('62 : branchement : cases ajoutées, clé du jeu rendue, compteurs de la liasse entière justes', async () => {
  const ent = vide(), fx = { jeuActif: async (/** @type {string} */ n, /** @type {number} */ an) => (n === 'f2031' && an === AN ? { cle: CLE, valeur: { docs: [], cases: [] } } : null) };
  assert.equal(await brancher2031(fx, AN, ent, E), CLE);
  const l = fusionnerLiasse({ cases: [{ formulaire: '2033-B', case: '370', statut: 'a-prouver' }], compte: { 'a-prouver': 1 } }, ent, { ok: true });
  assert.equal(l.cases.length, NB + 2);
  assert.equal(Object.values(l.compte).reduce((/** @type {number} */ s, /** @type {any} */ n) => s + n, 0), l.cases.length);
  assert.ok(l.cases.every((/** @type {any} */ x) => x.statut), 'aucune case sans statut');
});

test('62 : aucun jeu ou panne de lecture : cases « illisible », clé null, jamais une case dite lue', async () => {
  for (const fx of [null, { jeuActif: async () => null }, { jeuActif: async () => { throw new Error('panne'); } }]) {
    const ent = vide(); assert.equal(await brancher2031(fx, AN, ent, E), null);
    assert.equal(ent.cases.slice(1).length, NB); assert.ok(ent.cases.slice(1).every((x) => x.statut === 'illisible'));
  }
});

test('62 : fraîcheur : 2031 relue, nouvelle ou disparue depuis le calcul = liasse périmée', () => {
  const l = { version: 'v', maj: 'm', banque_maj: 'b', fec_jeu: 'f', cases: [], f2031_jeu: CLE }, e = { version: 'v', b: { maj: 'b' }, li: { maj: 'm' }, jeuFec: { cle: 'f' }, jg: null, jp: null, ja: null, jr: null };
  assert.deepEqual(liasseAJour(l, { ...e, f2031: CLE }), { ok: true });
  assert.deepEqual(liasseAJour({ ...l, f2031_jeu: undefined }, { ...e, f2031: null }), { ok: true }); // exercice sans 2031 lue
  for (const [range, actif] of [[CLE, CLE + 'x'], [CLE, null], [null, CLE], [undefined, CLE]]) assert.deepEqual(liasseAJour({ ...l, f2031_jeu: range }, { ...e, f2031: actif }), { ok: false, raison: 'perimee' });
});

test('62 : liasseFraiche lit le jeu actif de la 2031 ; le recalcul range sa clé avant la fusion', async () => {
  const lus = /** @type {string[]} */ ([]);
  await liasseFraiche({ etatLire: async () => null }, AN, () => ({ jeuActif: async (/** @type {string} */ n) => { lus.push(n); return null; } }));
  assert.ok(lus.includes('f2031'));
  assert.match(readFileSync('api/_compta_base.js', 'utf8'), /l\.f2031_jeu = await brancher2031\(faitsDe\(depot\), an, ent, .*jugeSha: jg \? jg\.sha256 : null \}\); fusionnerLiasse\(l, ent, acc\);/);
  assert.ok(!HORS_LOT_LIASSE.some((x) => /\b2031\b/.test(x)), 'la 2031 n\'est plus dite hors lot');
});

test('62 : case reportée : la preuve au journal suit (jamais rangée « sans écriture » à tort)', () => {
  const lue = casesF2031({ an: AN, jeu: null, ...E }).map((x) => ({ formulaire: x.formulaire, case: x.case, libelle: x.libelle, type: 'montant', vide: true }));
  const jeu = { docs: [{ doc: `doc:${SHA}` }], cases: lue }, b = (/** @type {any} */ p) => [{ case: '370', cabinet: 0, statut: 'prouvee', prouve_centimes: p }, { case: '372', cabinet: 0, statut: 'prouvee', prouve_centimes: p }];
  const l = casesF2031({ ...E, an: AN, jeu, b: b(0) }).filter((x) => x.statut === 'prouvee');
  assert.ok(l.length > 0); assert.ok(l.every((x) => x.prouve_centimes === 0));
  assert.deepEqual([contenuLiasse({ cases: l }).compteurs.prouvees_journal, contenuLiasse({ cases: l }).compteurs.prouvees_sans_ecriture], [l.length, 0]);
  const s = casesF2031({ ...E, an: AN, jeu, b: b(null) }).filter((x) => x.statut === 'prouvee');
  assert.equal(s.length, l.length); assert.ok(s.every((x) => !Number.isInteger(x.prouve_centimes))); // 370 et 372 elles-mêmes sans écriture
});

test('62 : panne de lecture : la raison dit la panne, pas « pas encore lue »', async () => {
  const ent = vide(); await brancher2031({ jeuActif: async () => { throw new Error('panne'); } }, AN, ent, E);
  assert.match(ent.cases.at(-1)?.causes?.at(-1)?.cause || '', /panne/);
  const abs = vide(); await brancher2031({ jeuActif: async () => null }, AN, abs, E);
  assert.match(abs.cases.at(-1)?.causes?.at(-1)?.cause || '', /pas encore lue/);
});
