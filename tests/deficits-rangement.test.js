// Lot deficits-is-1 : la plaquette de l'exercice précédent (jeu liasse-<e> de l'année d'avant) nourrit la 982 ; sa clé est gardée
// dans les sources et la rend périmée si elle est rangée à nouveau. Valeurs inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { rangerLiasseEntite, chercherLiasseEntite } from '../api/_compta_liasse_entite.js';
import { REPRIS } from '../compta/preuves/reprise-n1.js';

const AN = 2025;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const b = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit, statut: 'prouve' });
const journal = { balance: { '101300': b(0, 1000), '512000': b(1000, 0) }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } }; // inventé
const plaquette = (/** @type {Record<string, number>} */ m, nb = 1, ap = /** @type {string[]} */ ([])) => ({ docs: Array.from({ length: nb }, (_, i) => `doc:${'b'.repeat(63)}${i}:v`), cases: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { etat: 'imprime', centimes: v * 100 }])), a_prouver: nb === 1 ? ap : ['deux plaquettes rangées'] });
async function base(/** @type {any} */ n1) {
  const faits = creerFaits(stockageMemoire());
  /** @type {[string, any][]} */ const p = [];
  const jeu = (/** @type {string} */ mot, /** @type {number} */ an, /** @type {any} */ c, /** @type {string} */ t) => { const k = cleJeu(mot, an, c); p.push([k, c], [cleFin(mot, an, new Date(t)), { jeu: k }]); };
  jeu('journal-chelsy', AN, journal, '2026-01-02T00:00:00Z');
  jeu('liasse-chelsy', AN, plaquette({ '2033-A|084': 1 }), '2026-01-02T00:00:00Z');
  if (n1) jeu('liasse-chelsy', AN - 1, n1, '2025-01-02T00:00:00Z');
  await faits.ajouter(p);
  return faits;
}
const run = (/** @type {any} */ faits, t = '2026-01-03T00:00:00Z') => rangerLiasseEntite(AN, 'CHELSY', { faits, cfg: CFG, maintenant: new Date(t) });

test('deficits-rangement-1 : 870 de la plaquette précédente lue → 982 repris ; clé gardée ; plaquette précédente rangée à nouveau → périmé', async () => {
  const faits = await base(plaquette({ '2033-D|870': 4000 }, 1, ['totaux du compte de résultat non lus'])); // inventé ; une raison de la plaquette lue ne bloque pas la 870 lue (cas réel FCI 2024)
  await run(faits);
  const v = (await faits.jeuActif('liasse-appli-chelsy', AN)).valeur;
  assert.equal(v.cases['2033-D|982'].appli, 4000); assert.equal(v.cases['2033-D|982'].statut, REPRIS);
  assert.ok(String(v.sources.liasse_n1).startsWith(`jeu:liasse-chelsy:${AN - 1}:`));
  const c = await chercherLiasseEntite(AN, 'CHELSY', {}, '', faits);
  assert.equal(c.enPlus.a_jour, true);
  const k = cleJeu('liasse-chelsy', AN - 1, plaquette({ '2033-D|870': 4100 }));
  await faits.ajouter([[k, plaquette({ '2033-D|870': 4100 })], [cleFin('liasse-chelsy', AN - 1, new Date('2026-01-05T00:00:00Z')), { jeu: k }]]);
  const c2 = await chercherLiasseEntite(AN, 'CHELSY', {}, '', faits);
  assert.equal(c2.enPlus.a_jour, false); assert.ok(c2.enPlus.raisons_perime.some((/** @type {string} */ r) => /exercice précédent/.test(r)));
});

test('deficits-rangement-2 : plaquette précédente absente ou deux plaquettes → 982 sans montant, raison nommée ; jamais une autre année', async () => {
  for (const [n1, re] of [[null, /non rangée/], [plaquette({ '2033-D|870': 4000 }, 2), /deux plaquettes/]]) {
    const faits = await base(n1);
    await run(faits);
    const v = (await faits.jeuActif('liasse-appli-chelsy', AN)).valeur;
    assert.equal(v.cases['2033-D|982'].appli, null); assert.match(v.cases['2033-D|982'].raison, /** @type {RegExp} */ (re));
  }
});
