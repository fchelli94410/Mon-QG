// Lot liasse-attente-cases-1 (28/12/2026) : le compteur de l'étape 38 connaît les papiers nommés par les cases 374, 378, 397, 398, 399,
// 690 à 693 et 780 du 2033-D. Raisons lues dans le vrai réglage et rendues par la vraie fonction, jamais recopiées. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { compterEtape38, decouperRaison, verifierAttente, LIASSE_ATTENTE } from '../compta/faits/liasse-etape38.js';
import { SANS_REGLE, raisonsCredits } from '../compta/faits/cases-sans-regle.js';
const req = createRequire(import.meta.url);

const D = (/** @type {string} */ k) => `2033-D|${k}`;
const PAPIER = { '374': 'P-TVA-DECL', '378': 'P-TVA-DECL', '398': 'P-AIDES-238BIS', '399': 'P-PRELEVEMENTS', '690': 'P-OPTION-IS', '691': 'P-OPTION-IS', '692': 'P-OPTION-IS', '693': 'P-OPTION-IS', '780': 'P-PROVISIONS-ND' };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte, debit, credit, statut: 'prouve' });
const od = (/** @type {any[]} */ ...lignes) => ({ source: 'od-x', origine: 'od', lignes });
const FRAIS = od(L('613200', 900, 0), L('512000', 0, 900)); // inventé
const compter = (/** @type {string} */ k, /** @type {string} */ raison) => compterEtape38({ [D(k)]: { statut: 'a-prouver', raison } }, { cases: [{ formulaire: '2033-D', case: k }] });
const raison397 = (/** @type {any} */ e) => { const r = raisonsCredits(e).filter((x) => x.id === D('397')); assert.equal(r.length, 1); return r[0].raison; };

test('la-0 : la vraie liste se charge (motifs compatibles avec le drapeau u), version 4 (lot liasse-attente-cases-2), papiers ajoutés sans changer les anciens', () => {
  const brut = req('../config/liasse-attente.json');
  assert.doesNotThrow(() => verifierAttente(brut));
  assert.equal(LIASSE_ATTENTE.version, 'liasse-attente-10');
  for (const id of [...new Set(Object.values(PAPIER)), 'P-SOUSCRIPTION']) assert.ok(LIASSE_ATTENTE.papiers.some((p) => p.id === id), id);
});
test('la-1 : chaque raison du réglage : deux segments, le second « à lire : » ; seule à prouver = en attente de son papier', () => {
  for (const [k, id] of Object.entries(PAPIER)) {
    const r = SANS_REGLE.raisons[D(k)];
    const s = decouperRaison(r);
    assert.equal(s && s.length, 2, k); assert.ok(s && s[1].startsWith('à lire : '), k);
    const e = compter(k, r);
    assert.deepEqual([e.en_attente, e.bloquantes, e.papiers.map((p) => p.id)], [1, 0, [id]], k);
  }
});
test('la-2 : 397 créditée dans l\'exercice (un ou plusieurs comptes), ou compte seulement cité par un statut (choix assumé) : en attente des bulletins', () => {
  for (const e of [{ ecritures: [FRAIS, od(L('512000', 5000, 0), L('101300', 0, 5000))], cites: [] }, { ecritures: [FRAIS, od(L('512000', 5000, 0), L('101300', 0, 4000), L('456200', 0, 1000))], cites: [] }, { ecritures: [FRAIS], cites: ['456100'] }]) { // inventé
    const c = compter('397', raison397(e));
    assert.deepEqual([c.en_attente, c.papiers.map((p) => p.id)], [1, ['P-SOUSCRIPTION']]);
  }
});
test('la-3 : 397 sans écriture de l\'exercice ou avec une ligne illisible : bloquante', () => {
  assert.equal(compter('397', raison397({ ecritures: [{ ...FRAIS, origine: 'ouverture' }], cites: [] })).bloquantes, 1);
  assert.equal(compter('397', raison397({ ecritures: [od(L('613200', 10, 0), { compte: '512000', debit: 0, credit: 10.5 })], cites: [] })).bloquantes, 1); // inventé
});
test('la-4 : raison changée d\'un mot, cause générale ajoutée, ou pièce d\'une autre case : bloquante', () => {
  const r = SANS_REGLE.raisons[D('374')];
  assert.equal(compter('374', r.replace('collectée', 'perçue')).bloquantes, 1);
  assert.equal(compter('374', `banque reprise du cabinet : sans relevé ; ${r}`).bloquantes, 1);
  assert.equal(compter('398', `${decouperRaison(SANS_REGLE.raisons[D('398')])?.[0]} ; à lire : relevés bancaires`).bloquantes, 1);
});
