// Lot is-cadre-c-1 : cadre C de la 2065 (23 cases) et impôt sur ce qui est lu (compta/faits/cadre-c.js, choix is-cadre-c).
// Données inventées : aucun montant, nom ni compte réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { cadreC, plafondReduit, PHRASE_PARTIEL } from '../compta/faits/cadre-c.js';
import { casesEntite, statutImpot } from '../compta/faits/liasse-entite.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { estCalculComptable } from '../scripts/controle-lot.mjs';
import { casesSansCompte } from '../api/_compta_cases_prouvees.js';
import { impotSocietes } from '../api/_societe_commun.js';
import { FISCALITE, LIASSE_IS } from '../api/_config.js';

const req = createRequire(import.meta.url), CC = req('../config/liasse-cadre-c.json'), RF = req('../config/liasse-dependances.json').resultat_fiscal['2033-B|352'];
const AN = 2025, P = FISCALITE.impotSocietes.plafondTauxReduit, DOUZE = { mois: 12 };
const CODES = LIASSE_CASES.cases.filter((c) => c.formulaire === '2065').map((c) => c.case);
const ORIGINES = [...new Set([...RF.plus, ...RF.moins, '2033-B|352', '2033-B|354', '2033-B|360', '2033-B|370', '2033-B|372', '2033-B|344',
  ...Object.values(CC.cases).flatMap((/** @type {any} */ d) => [d.de, d.montant_de, ...(d.zero_de || [])]).filter(Boolean)])];
/** toutes les origines justes à 0, cadre C lu à 0 ; o = surcharges { id: montant, null (à prouver) ou champs } */
const jeu = (/** @type {Record<string, any>} */ o = {}) => {
  /** @type {Record<string, any>} */ const c = {};
  for (const id of ORIGINES) c[id] = { appli: 0, statut: 'juste', imprime: 0, raison: null, cause: null };
  for (const k of CODES) c[`2065|${k}`] = { appli: null, statut: 'a-prouver', imprime: 0, raison: 'hors calcul', cause: null };
  for (const [id, x] of Object.entries(o)) c[id] = { ...c[id], ...(x === null ? { appli: null, statut: 'a-prouver', raison: `${id} non lue` } : typeof x === 'number' ? { appli: x } : x) };
  return c;
};
const K = (/** @type {string} */ statut, raison = /** @type {string | null} */ (null)) => ({ statut, raison, source: 's' });
const pme = (/** @type {Record<string, any>} */ o = {}) => ({ statut: 'x', conditions: { ca: K('lue'), groupe: K('lue'), libere: K('lue'), detention: K('lue'), ...o } });
const INCONNU = pme({ detention: K('a-prouver', 'attestation de détention non lue') });
const run = (/** @type {Record<string, any>} */ o = {}, /** @type {any} */ e = {}) => cadreC({ an: AN, cases: jeu(o), global: [], pme: pme(), duree: DOUZE, ...e });
const val = (/** @type {any} */ r, /** @type {string} */ k) => [r.cases[`2065|${k}`].appli, r.cases[`2065|${k}`].statut];
const raison = (/** @type {any} */ r, /** @type {string} */ k) => r.cases[`2065|${k}`].raison;

test('cadre-c-1 : les 23 cases du cadre C sont toutes réglées, et aucune autre ; chaque origine existe dans la liste des cases', () => {
  assert.equal(CODES.length, 23);
  assert.deepEqual(Object.keys(CC.cases).sort(), [...CODES].sort());
  const ids = new Set(LIASSE_CASES.cases.map((c) => `${c.formulaire}|${c.case}`));
  for (const id of ORIGINES) assert.ok(ids.has(id), id);
});

test('cadre-c-2 : ventilation : sous le plafond, au plafond, un euro au-dessus ; déficit = 372', () => {
  for (const [b, reduit, normal] of [[1000, 1000, 0], [P, P, 0], [P + 1, P, 1]]) {
    const r = run({ '2033-B|370': b, '2065|C1-15': { imprime: reduit }, '2065|C1-normal': { imprime: normal } });
    assert.deepEqual([val(r, 'C1-15'), val(r, 'C1-normal')], [[reduit, 'juste'], [normal, 'juste']]);
  }
  assert.deepEqual(val(run({ '2033-B|372': 700, '2065|C1-deficit': { imprime: 700 } }), 'C1-deficit'), [700, 'juste']);
  assert.deepEqual(val(run({ '2033-B|372': null }), 'C1-deficit'), [null, 'a-prouver']);
});

test('cadre-c-3 : bénéfice 370 juste à 0 → 0 et 0, justes, sans condition à lire', () => {
  const r = run({}, { pme: INCONNU, duree: null });
  assert.deepEqual([val(r, 'C1-15'), val(r, 'C1-normal')], [[0, 'juste'], [0, 'juste']]);
});

test('cadre-c-4 : condition inconnue → cases sans montant, pièce nommée, deux montants d\'impôt, jamais le taux normal par défaut', () => {
  const r = run({ '2033-B|370': P + 1000 }, { pme: INCONNU });
  assert.deepEqual([val(r, 'C1-15'), val(r, 'C1-normal')], [[null, 'a-prouver'], [null, 'a-prouver']]);
  assert.match(raison(r, 'C1-15'), /attestation de détention non lue/); assert.match(raison(r, 'C1-normal'), /attestation de détention non lue/);
  assert.deepEqual([r.montants.taux_reduit, r.montants.taux_normal, r.montants.statut], [impotSocietes(P + 1000), Math.round((P + 1000) * FISCALITE.impotSocietes.tauxNormal), 'a-prouver']);
  assert.deepEqual(r.montants.reserves, []);
  assert.equal(val(run({ '2033-B|370': 1000 }, { pme: null }), 'C1-15')[0], null, 'conditions non jugées = à prouver');
});

test('cadre-c-5 : une condition non remplie, même avec une autre inconnue → tout au taux normal, un seul montant', () => {
  const r = run({ '2033-B|370': 1000, '2065|C1-normal': { imprime: 1000 } }, { pme: pme({ libere: K('non-remplie'), ca: K('a-prouver', 'x') }), duree: null });
  assert.deepEqual([val(r, 'C1-15'), val(r, 'C1-normal')], [[0, 'juste'], [1000, 'juste']]);
  assert.deepEqual([r.montants.taux_normal, 'taux_reduit' in r.montants], [1000 * FISCALITE.impotSocietes.tauxNormal, false]);
});

test('cadre-c-6 : durée : non lue → sans montant et réserve écrite ; huit mois et demi → prorata arrondi ; plus de douze mois → non géré', () => {
  const r = run({ '2033-B|370': 1000 }, { duree: null });
  assert.deepEqual(val(r, 'C1-15'), [null, 'a-prouver']); assert.match(raison(r, 'C1-15'), /durée de l'exercice non lue/);
  assert.match(r.montants.reserves.join(), /exercice de 12 mois/); assert.ok(!('taux_normal' in r.montants));
  const court = { mois: 8, jours: 15 }, p = Math.round(P * 8.5 / 12);
  assert.equal(plafondReduit(court), p);
  assert.deepEqual([val(run({ '2033-B|370': P }, { duree: court }), 'C1-15')[0], val(run({ '2033-B|370': P }, { duree: court }), 'C1-normal')[0]], [p, P - p]);
  const c = run({ '2033-B|370': P }, { duree: court });
  assert.equal(c.montants.taux_reduit, Math.round(p * FISCALITE.impotSocietes.tauxReduit + (P - p) * FISCALITE.impotSocietes.tauxNormal));
  const long = run({ '2033-B|370': 1000 }, { duree: { mois: 12, jours: 1 } });
  assert.deepEqual([val(long, 'C1-15')[0], val(long, 'C1-normal')[0], long.montants], [null, null, null]); assert.match(raison(long, 'C1-15'), /non géré/); assert.match(String(long.raison), /non géré/);
});

test('cadre-c-7 : groupe : intégration lue → sans montant, non géré ; non lu → réserve écrite, même au taux normal', () => {
  const r = run({ '2033-B|370': 1000 }, { pme: pme({ groupe: K('non-remplie'), libere: K('non-remplie') }) });
  assert.deepEqual([val(r, 'C1-15')[0], val(r, 'C1-normal')[0], r.montants], [null, null, null]); assert.match(raison(r, 'C1-15'), /groupe non géré/);
  const s = run({ '2033-B|370': 1000 }, { pme: pme({ groupe: K('a-prouver', 'x'), libere: K('non-remplie') }) });
  assert.match(s.montants.reserves.join(), /intégration fiscale/);
  assert.deepEqual(val(s, 'C1-normal'), [1000, 'a-prouver']); assert.match(raison(s, 'C1-normal'), /absence d'intégration fiscale/);
});

test('cadre-c-8 : borne établie : 370 sans montant → 0 et 0 à prouver, soldes repris dits, déficit sans montant, pas de partiel ; 370 positive → contradiction', () => {
  const borne = { borne: -50, etabli: true, raison: null, detail: null, appui: 'appuyée sur des soldes repris' };
  const r = run({ '2033-B|370': null, '2033-B|372': null }, { borne });
  assert.deepEqual([val(r, 'C1-15'), val(r, 'C1-normal'), val(r, 'C1-deficit')], [[0, 'a-prouver'], [0, 'a-prouver'], [null, 'a-prouver']]);
  assert.match(raison(r, 'C1-15'), /borne haute.*soldes repris/); assert.equal(r.partiel, null);
  const x = run({ '2033-B|370': 10 }, { borne });
  assert.deepEqual([val(x, 'C1-15')[0], val(x, 'C1-normal')[0], x.montants], [null, null, null]); assert.match(String(x.refus), /contradiction/);
  const i = statutImpot(jeu(), {}, null, pme(), borne, x);
  assert.deepEqual([i.centimes, i.statut], [null, 'a-prouver']); assert.match(i.raison, /contradiction/);
  assert.deepEqual([statutImpot(jeu(), {}, null, pme(), borne, r).centimes, statutImpot(jeu(), {}, null, pme(), borne, r).statut], [0, 'etabli']);
});

test('cadre-c-9 : cause globale ou origine à prouver → montant gardé, jamais juste ; solde repris → jamais juste', () => {
  const g = run({ '2033-B|370': 1000, '2065|C1-15': { imprime: 1000 } }, { global: ['compte d\'attente non soldé'] });
  for (const k of CODES) assert.notEqual(val(g, k)[1], 'juste', k);
  assert.equal(val(g, 'C1-15')[0], 1000);
  const d = run({ '2033-B|370': { appli: 1000, statut: 'a-prouver' }, '2065|C1-15': { imprime: 1000 } });
  assert.deepEqual(val(d, 'C1-15'), [1000, 'a-prouver']); assert.match(raison(d, 'C1-15'), /dépend de 2033-B\|370/); assert.equal(d.montants.taux_reduit, impotSocietes(1000));
  assert.equal(val(run({ '2033-B|370': { statut: 'repris-n-1' } }), 'C1-15')[1], 'repris-n-1');
});

test('cadre-c-10 : plaquette illisible ou différente : illisible ou écart, jamais juste', () => {
  assert.equal(val(run({ '2065|C1-15': { imprime: null } }), 'C1-15')[1], 'illisible');
  assert.equal(val(run({ '2065|C1-15': { imprime: 5 } }), 'C1-15')[1], 'ecart');
});

test('cadre-c-11 : plus-values : 0 seulement si l\'origine est juste à 0 ; les deux totaux pour les exonérées ; 579 reprise à prouver', () => {
  const z = run();
  for (const k of ['C2-lt15', 'C2-lt19', 'C2-lt0', 'C2-exo']) assert.deepEqual(val(z, k), [0, 'juste'], k);
  for (const [k, id] of [['C2-lt15', '597'], ['C2-lt19', '585'], ['C2-lt0', '599'], ['C2-exo', '578'], ['C2-exo', '584']]) for (const v of [300, null, { statut: 'a-prouver' }]) assert.deepEqual(val(run({ [`2033-C|${id}`]: v }), k), [null, 'a-prouver'], `${k} ${id}`);
  assert.match(raison(run({ '2033-C|597': 300 }), 'C2-lt15'), /après les éventuelles imputations/);
  assert.deepEqual([val(z, 'C2-autres19'), val(run({ '2033-C|579': null }), 'C2-autres19'), val(run({ '2033-C|579': 300, '2065|C2-autres19': { imprime: 300 } }), 'C2-autres19')], [[null, 'a-prouver'], [null, 'a-prouver'], [300, 'a-prouver']]);
});

test('cadre-c-12 : exonérations : montant et statut repris, sans montant dit ; 342 inférieure à la somme → rien de juste ; outre-mer cité', () => {
  const r = run({ '2033-B|989': 40, '2033-B|342': 40, '2065|C3-jei': { imprime: 40 }, '2033-B|987': null });
  assert.deepEqual([val(r, 'C3-jei'), val(r, 'C3-zfu'), val(r, 'C3-ber')], [[40, 'juste'], [null, 'a-prouver'], [0, 'juste']]); assert.match(raison(r, 'C3-zfu'), /2033-B\|987/);
  assert.deepEqual(val(r, 'C3-autres'), [null, 'a-prouver']); assert.match(raison(r, 'C3-autres'), /344/);
  assert.deepEqual(val(run(), 'C3-autres'), [0, 'juste']);
  const x = run({ '2033-B|989': 40, '2033-B|342': 30, '2065|C3-jei': { imprime: 40 } });
  for (const k of CODES.filter((c) => c.startsWith('C3-'))) assert.equal(val(x, k)[1], 'a-prouver', k);
  assert.match(raison(x, 'C3-jei'), /incohérent/); assert.equal(val(x, 'C1-15')[1], 'juste');
  assert.equal(val(run({ '2033-B|989': 40, '2033-B|342': 0 }), 'C3-autres')[1], 'a-prouver');
});

test('cadre-c-13 : options (brevets, sociétés immobilières cotées, outre-mer) jamais déduites, chacune sa pièce', () => {
  const r = run();
  for (const k of ['C1-brevets', 'C3-siic-resultat', 'C3-siic-pv', 'C4-outremer']) { assert.deepEqual(val(r, k), [null, 'a-prouver'], k); assert.match(raison(r, k), /à lire :/); }
});

const partiel = (/** @type {Record<string, any>} */ o, /** @type {number | null} */ comptable, /** @type {any} */ e = {}) => run({ ...manque, ...o }, { resultatComptable: comptable, ...e });
const manque = { '2033-B|312': null, '2033-B|314': null, '2033-B|370': null, '2033-B|352': null, '2033-B|354': null, '2033-B|316': null, '2033-B|350': null };
test('cadre-c-14 : partiel : ce qui est lu, liste de ce qui manque, deux montants, jamais dans une case', () => {
  const r = partiel({ '2033-B|330': 200, '2033-B|997': 100, '2033-B|360': null }, 900, { pme: INCONNU, global: ['cause'] });
  assert.equal(r.partiel.resultat_comptable, 900);
  assert.deepEqual([r.partiel.resultat, r.partiel.statut, r.partiel.phrase, r.partiel.causes], [1000, 'a-prouver', PHRASE_PARTIEL, ['cause']]);
  assert.deepEqual(r.partiel.manquent, { reintegrations: ['2033-B|316'], deductions: ['2033-B|350'], deficits_anterieurs: ['2033-B|360'] });
  assert.deepEqual([r.partiel.montants.taux_reduit, r.partiel.montants.taux_normal], [impotSocietes(1000), 1000 * FISCALITE.impotSocietes.tauxNormal]);
  assert.match(r.partiel.raison, /peut monter ou baisser : 1 réintégration\(s\) et 1 déduction\(s\).*impôt avant déficits, peut-être trop haut/); assert.doesNotMatch(r.partiel.raison, /324/);
  assert.match(partiel({ '2033-B|324': null }, 900).partiel.raison, /case 324 sans montant/); assert.match(r.partiel.montants.hors, /plus-values/); assert.match(r.partiel.depart, /comptes à prouver compris/);
  assert.equal(r.montants, null); assert.equal(val(r, 'C1-15')[0], null); assert.equal(val(r, 'C1-normal')[0], null);
});

test('cadre-c-15 : partiel nul ou négatif → impôt sans montant, jamais 0 ; déficits antérieurs limités ; refusé sans résultat comptable', () => {
  for (const v of [-500, 0]) { const r = partiel({}, v); assert.equal(r.partiel.montants, null); assert.match(r.partiel.raison, /aucun bénéfice.*non établi/); }
  const abs = partiel({ '2033-B|360': 5000 }, 900).partiel;
  assert.deepEqual([abs.resultat, abs.montants], [0, null]); assert.match(abs.raison, /absorbé.*non établi/);
  assert.equal(partiel({ '2033-B|360': 100 }, 900).partiel.resultat, 800);
  const f = FISCALITE.reportDeficitsIS.franchise;
  assert.equal(partiel({ '2033-B|360': f + 1000 }, f + 1000).partiel.resultat, 1000 - 1000 * FISCALITE.reportDeficitsIS.tauxAuDela);
  assert.equal(partiel({}, null).partiel, null);
});

test('cadre-c-16 : année hors réglage : C1 sans montant, raison qui nomme la règle ; case absente de la liste : ignorée', () => {
  const r = run({ '2033-B|370': 1000 }, { an: 1999 });
  assert.deepEqual([val(r, 'C1-15')[0], r.montants], [null, null]); assert.match(raison(r, 'C1-15'), /impotSocietes\.annees/);
  const c = jeu(); delete c['2065|C1-15']; delete c['2065|C3-jei'];
  const s = cadreC({ an: AN, cases: c, global: [], pme: pme(), duree: DOUZE });
  assert.ok(!('2065|C1-15' in s.cases) && !('2065|C3-jei' in s.cases));
});

test('cadre-c-17 : taux absent du réglage : erreur qui nomme la règle, jamais un impôt faux', () => {
  const t = /** @type {any} */ (FISCALITE.impotSocietes), v = t.tauxNormal;
  try { delete t.tauxNormal; assert.throws(() => run(), /impotSocietes\.tauxNormal/); } finally { t.tauxNormal = v; }
  const d = /** @type {any} */ (FISCALITE.reportDeficitsIS);
  for (const k of ['franchise', 'tauxAuDela']) { const w = d[k]; try { delete d[k]; assert.throws(() => run(), new RegExp(`reportDeficitsIS\\.${k}`)); } finally { d[k] = w; } }
  assert.throws(() => plafondReduit({ mois: 0 }), /durée de l'exercice illisible/); assert.throws(() => plafondReduit({ mois: NaN }), /illisible/);
});

test('cadre-c-18 : impotSocietes : appels actuels inchangés ; plafond 0 = tout au taux normal', () => {
  assert.equal(impotSocietes(P + 100), Math.round(P * FISCALITE.impotSocietes.tauxReduit + 100 * FISCALITE.impotSocietes.tauxNormal));
  assert.equal(impotSocietes(P + 100, { plafond: 0 }), Math.round((P + 100) * FISCALITE.impotSocietes.tauxNormal)); assert.equal(impotSocietes(-5), 0);
});

test('cadre-c-20 : refus (année hors réglage, intégration fiscale, contradiction) : jamais d\'impôt « établi » à 0, même borne établie', () => {
  const borne = { borne: -50, etabli: true, raison: null, detail: null };
  for (const [o, e, quoi] of /** @type {[any, any, RegExp][]} */ ([[{ '2033-B|370': null }, { an: 1999 }, /annees/], [{ '2033-B|370': 10 }, { an: 1999 }, /contradiction/], [{ '2033-B|370': null }, { pme: pme({ groupe: K('non-remplie') }) }, /groupe non géré/]])) {
    const r = run(o, { borne, ...e }), i = statutImpot(jeu(), {}, null, pme(), borne, r);
    assert.deepEqual([i.centimes, i.statut, i.montants, i.partiel], [null, 'a-prouver', null, null]); assert.match(i.raison, quoi); assert.equal(val(r, 'C1-15')[0], null);
  }
});

test('cadre-c-21 : la carte des cases sait que le cadre C ne vient d\'aucun compte', () => {
  for (const k of CODES) assert.ok(casesSansCompte().has(`2065|${k}`), k);
});

test('cadre-c-22 : la table du cadre C est un fichier de calcul : une règle comptable est exigée pour la changer', () => {
  assert.equal(estCalculComptable('config/liasse-cadre-c.json'), true); assert.equal(estCalculComptable('compta/faits/cadre-c.js'), true);
});

test('cadre-c-19 : dans la liasse d\'une entité : chaque case du cadre C a sa raison propre, l\'impôt porte montants et partiel, à prouver', () => {
  const b = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit, statut: 'prouve' });
  const journal = { balance: { '512000': b(300000, 0), '706000': b(0, 300000) }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'x', date: `${AN}-12-31`, egal: true }] } };
  const r = casesEntite({ an: AN, cfg: { comptes: { x: '512000' }, od: {} }, journal, liasse: null, regles: LIASSE_IS });
  for (const k of CODES) { assert.ok(raison(r, k), k); assert.doesNotMatch(raison(r, k), /lot C2-3$/, k); assert.equal(val(r, k)[1], 'a-prouver', k); }
  assert.deepEqual([r.impot.centimes, r.impot.statut, r.impot.montants], [null, 'a-prouver', null]);
  assert.equal(r.impot.partiel.resultat, 3000); assert.ok(r.impot.partiel.manquent.reintegrations.includes('2033-B|316'));
  const borne = { borne: -5, etabli: true, raison: null, detail: null }; // borne transmise au cadre C par la liasse
  const e = casesEntite({ an: AN, cfg: { comptes: { x: '512000' }, od: {} }, journal, liasse: null, regles: LIASSE_IS, borne });
  assert.deepEqual([e.impot.statut, e.impot.centimes, val(e, 'C1-15'), val(e, 'C1-normal'), val(e, 'C1-deficit')[0]], ['etabli', 0, [0, 'a-prouver'], [0, 'a-prouver'], null]); assert.match(raison(e, 'C1-15'), /borne haute/);
  const bal = { ...journal.balance, '695000': b(1000, 0), '444000': b(0, 1000) }; // impôt comptabilisé : retiré du résultat comptable, rendu par 324
  assert.equal(casesEntite({ an: AN, cfg: { comptes: { x: '512000' }, od: {} }, journal: { ...journal, balance: bal }, liasse: null, regles: LIASSE_IS }).impot.partiel.resultat_comptable, 2990);
  assert.equal(casesEntite({ an: AN, cfg: { comptes: { x: '512000' }, od: {} }, journal: { ...journal, balance: { '706000': b(0, 300000) } }, liasse: null, regles: LIASSE_IS }).impot.partiel, null, 'journal déséquilibré');
  assert.equal(casesEntite({ an: AN, cfg: { comptes: {} }, journal: null, liasse: null, regles: LIASSE_IS }).impot.partiel, null);
});
