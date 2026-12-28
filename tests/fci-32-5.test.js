// Lot FCI-32-5 (fiche docs/lancements/LOT-FCI-32-5.json, avis « pro » avant le code) : liasse passée à la TVA par la fonction
// partagée « liasse lue », raisons « OD du cabinet » sans cause retirées, noms à voir des achats jugés tiers par tiers, étape C du lien
// encaissement-facture. Tests écrits avant le code. Données inventées : clients, tiers, n°, comptes et montants n'existent pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerCa3, VERSION_CA3, RAISONS_CA3, textesOdTrimestre, TEXTES_OD_DEFAUT } from '../compta/faits/ca3-entite.js';
import { liasseLue } from '../api/_compta_liasse_entite.js';
import { liasseTva, rangerTvaEntite } from '../api/_compta_faits_tva.js';
import { reglesDe, COLONNES } from '../compta/faits/banque-entite.js';

// ——— même entrée inventée que tests/fci-32-od-3.test.js ———
const TVA = { collectee: [12], deductible: [2], bloquentCollectee: [10, 11, 'sans-regle'], bloquentDeductible: [6, 7, 10, 11, 15, 'sans-regle'], source: 'inventé',
  motifPaiement: 'TVA1-(\\d\\d)(\\d{4})-3310CA3', odCabinetTextes: { nonLu: 'en attente : grand livre du cabinet non lu' }, pieceLiquidation: 'RTVA', comptesCabinet: ['44566', '44571'] };
const SOC = { ventes: { exigibilite: 'encaissements', exigibiliteSource: 'inventé' }, tva: { periodiciteLue: {} }, fec: { premierExercice: 2026 } };
const L = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {number} */ famille, statut = 'reliee', /** @type {any} */ preuve = null, libelle = '') => ({ id, compte: 'c', date, montant, famille, statut, preuve, libelle, regle: `r${famille}` });
const P = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ mm) => L(id, date, montant, 5, 'a-prouver', null, `Prlv TVA1-${mm}-3310CA3`);
const LIGNES = [P('p0', '2025-01-23', -900, '012025'), P('p1', '2025-04-25', -1700, '042025'), P('p2', '2025-07-24', -1900, '072025'), // inventé
  L('a', '2025-02-10', 120000, 12, 'reliee', 'fa'), L('d', '2025-02-03', -300, 2, 'reliee', 'k1 doc1'), L('b', '2025-08-10', 6000, 12, 'reliee', 'fb')]; // inventé
const base = (/** @type {any} */ o = {}) => ({ an: 2025, lignes: LIGNES, ventes: [{ cle: 'fa', ht: 100000, tva: 20000, ttc: 120000 }, { cle: 'fb', ht: 5000, tva: 1000, ttc: 6000 }], // inventé
  factures: [{ cle: 'k1', tva: 50, ht: 250, avoir: false }], societe: SOC, tvaCfg: TVA, horsSuivi: [], relevesComplet: true, // inventé
  suivant: { cle: 's', lignes: [P('s1', '2026-01-22', -300, '012026')], couvertJusqu: '2026-11-30' }, ...o }); // inventé
const E = (/** @type {string} */ compte, /** @type {string} */ journal, /** @type {string} */ date, /** @type {number} */ debit, /** @type {number} */ credit, /** @type {string} */ piece) => ({ compte, journal, date, debit, credit, piece });
const GL = [E('445710', 'OD', '2025-03-31', 2000, 0, '2503-RTVA-000001'), E('445660', 'OD', '2025-03-31', 0, 2000, '2503-RTVA-000001'), // inventé
  E('445660', 'OD', '2025-10-31', 25, 0, 'OD-1'), E('445710', 'VE', '2025-02-10', 0, 2000, 'VE-01')]; // inventé
const LU = { etat: 'lu', ecritures: GL, egaux: ['445660', '445710'] };
const CASE = (/** @type {any} */ x) => ({ etat: 'imprime', type: 'montant', raison: null, fait: 'fait:inventé', ...x });
/** jeu liasse inventé : un document, cases 374 (collectée) et 378 (déductible) */
const JEU_LIASSE = (/** @type {any} */ cases = {}, /** @type {any} */ x = {}) => ({ cle: 'jeu:liasse-fci:2025:inventé', valeur: { docs: ['doc:inventé'], nb_erreurs: 0, a_prouver: [],
  cases: { '2033-D|374': CASE({ centimes: 100000 }), '2033-D|378': CASE({ centimes: 32000 }), ...cases }, ...x } }); // inventé

test('32-5 L1 : liasseLue, une seule règle pour lue (exercice) et lue1 (précédent) : mêmes réponses que les deux copies d’avant', () => {
  const avant = (/** @type {any} */ v) => !!v && Array.isArray(v.docs) && v.docs.length === 1 && !!v.cases && Object.keys(v.cases).length > 0; // copie des l. 57 et 62 d'avant ce lot
  const jeux = [null, undefined, {}, { docs: [] }, { docs: ['a'] }, { docs: ['a'], cases: {} }, { docs: ['a'], cases: { x: 1 } }, { docs: ['a', 'b'], cases: { x: 1 } }, { docs: 'a', cases: { x: 1 } }];
  for (const v of jeux) assert.equal(liasseLue(v).lue, avant(v), JSON.stringify(v));
  assert.match(String(liasseLue({ docs: ['a', 'b'], cases: { x: 1 } }).raison), /plusieurs liasses rangées/);
  assert.match(String(liasseLue({ docs: ['a'], cases: {} }).raison), /aucune case lue/);
  assert.match(String(liasseLue(null).raison), /jeu liasse-<entité> de l'exercice absent/);
  assert.equal(liasseLue({ docs: ['a'], cases: { x: 1 } }).raison, null);
});

test('32-5 L2 : liasseTva : cases 374 et 378 lues = { valeur, source, case } ; jamais la liasse de l’exercice précédent', () => {
  const r = liasseTva(JEU_LIASSE());
  assert.deepEqual(r.collectee, { valeur: 100000, source: 'jeu:liasse-fci:2025:inventé', case: '2033-D|374' }); // inventé
  assert.deepEqual(r.deductible, { valeur: 32000, source: 'jeu:liasse-fci:2025:inventé', case: '2033-D|378' }); // inventé
  const abs = liasseTva(null);
  for (const c of ['collectee', 'deductible']) { assert.equal(/** @type {any} */ (abs)[c].valeur, undefined); assert.match(/** @type {any} */ (abs)[c].raison, /^à comparer : jeu liasse-<entité> de l'exercice absent/); }
});

test('32-5 L3 : case illisible, vide-ancre ou sans centimes = « case non lisible », jamais 0 ; l’autre case reste lue', () => {
  for (const c378 of [CASE({ etat: 'illisible', raison: 'trait inventé', centimes: null }), CASE({ etat: 'vide-ancre', centimes: 0 }), CASE({ centimes: null }), undefined]) {
    const r = liasseTva(JEU_LIASSE({ '2033-D|378': c378 }));
    assert.equal(r.collectee.valeur, 100000); // inventé
    assert.equal(r.deductible.valeur, undefined);
    assert.match(r.deductible.raison, /^à comparer : case 378 de la liasse lue non lisible \(/);
  }
});

test('32-5 L4 : deux liasses ou aucune case : la vraie cause, aucune case choisie', () => {
  assert.match(liasseTva(JEU_LIASSE({}, { docs: ['d1', 'd2'] })).collectee.raison, /liasse non lue \(plusieurs liasses rangées\)/);
  assert.match(liasseTva({ cle: 'j', valeur: { docs: ['d1'], cases: {} } }).deductible.raison, /liasse non lue \(aucune case lue\)/);
});

test('32-5 L5 : contrôles faux sur d’autres pages : dits pour information, sans bloquer la comparaison', () => {
  const r = liasseTva(JEU_LIASSE({}, { nb_erreurs: 2, a_prouver: ['inventé'] }));
  assert.equal(r.collectee.valeur, 100000); // inventé
  assert.match(String(r.collectee.info), /contrôles faux sur d'autres pages de la liasse/);
});

test('32-5 L6 : calculerCa3 compare chaque total à la liasse : écart = appli − liasse, statut jamais relevé, causes sans montant', () => {
  const sans = calculerCa3(base({ cabinet: LU }));
  const avec = calculerCa3(base({ cabinet: LU, liasse: liasseTva(JEU_LIASSE()) }));
  const c = /** @type {any} */ (avec.totaux.collectee.comparaison), d = /** @type {any} */ (avec.totaux.deductible.comparaison);
  assert.equal(c.liasse, 100000); assert.equal(c.case, '2033-D|374'); assert.equal(c.source, 'jeu:liasse-fci:2025:inventé'); // inventé
  assert.equal(c.ecart, /** @type {number} */ (avec.totaux.collectee.valeur) - 100000);
  assert.equal(d.ecart, /** @type {number} */ (avec.totaux.deductible.valeur) - 32000);
  assert.ok(c.causes_possibles.some((/** @type {string} */ x) => /TVA collectée comptabilisée/.test(x) && /269-2-c/.test(x)));
  assert.ok(d.causes_possibles.some((/** @type {string} */ x) => /immobilisations exclues/.test(x)));
  assert.equal(avec.totaux.collectee.statut, sans.totaux.collectee.statut);
  assert.equal(avec.totaux.deductible.statut, sans.totaux.deductible.statut);
  assert.deepEqual(avec.trimestres.map((q) => q.cases), sans.trimestres.map((q) => q.cases));
  assert.ok(!JSON.stringify(avec.totaux).includes('jeu liasse-<entité> absent'));
  // case non lisible : aucune valeur, aucun écart
  const nl = calculerCa3(base({ cabinet: LU, liasse: liasseTva(JEU_LIASSE({ '2033-D|378': CASE({ etat: 'illisible', centimes: null }) })) }));
  assert.equal(/** @type {any} */ (nl.totaux.deductible.comparaison).ecart, undefined);
  assert.match(/** @type {any} */ (nl.totaux.deductible.comparaison).raison, /case 378 de la liasse lue non lisible/);
});

test('32-5 OD1 : grand livre lu sans OD hors liquidation : aucune raison « OD du cabinet » (ce n’était pas une cause) ; statut au plus « a-comparer »', () => {
  const lu = { ...LU, ecritures: GL.filter((x) => x.piece !== 'OD-1') };
  assert.deepEqual(textesOdTrimestre({ etat: 'lu', regs: { 1: [], 2: [], 3: [], 4: [] } }, TVA, 1), []);
  const r = calculerCa3(base({ cabinet: lu }));
  const tout = JSON.stringify(r);
  assert.ok(!/lot suivant|décision|aucune OD de TVA hors liquidation/.test(tout), 'raison sans cause retirée');
  for (const q of r.trimestres) assert.ok(['a-comparer', 'a-prouver'].includes(q.cases.deductible.statut));
  assert.ok(r.trimestres.every((q) => q.cases.deductible.statut !== 'prouvee'));
  assert.ok(r.trimestres.some((q) => q.cases.deductible.statut === 'a-comparer'), 'trimestre sans autre manque : a-comparer, plus à prouver');
});

test('32-5 OD2 : OD hors liquidation : raison vraie avec date et pièce, sans « lot suivant », statut à prouver', () => {
  const r = calculerCa3(base({ cabinet: LU }));
  const d4 = r.trimestres[3].cases.deductible;
  assert.equal(d4.statut, 'a-prouver');
  assert.ok(d4.raisons.includes('OD de TVA du cabinet du 2025-10-31, pièce OD-1 : correction du cabinet hors liquidation, sans pièce lue par l\'appli qui l\'explique'));
  assert.ok(!JSON.stringify(TEXTES_OD_DEFAUT).match(/lot suivant|décision/));
});

test('32-5 OD3 : config FCI : textes sans « lot suivant » ni « décision » ; version de la TVA montée', () => {
  const t = reglesDe('FCI').tva;
  assert.deepEqual(Object.keys(t.odCabinetTextes).sort(), ['nonLu', 'regul']);
  assert.ok(!JSON.stringify(t.odCabinetTextes).match(/lot suivant|décision/));
  assert.equal(VERSION_CA3, 'ca3-entite-7');
  assert.ok(RAISONS_CA3.liasse.length > 10);
});

test('32-5 OD4 : rangerTvaEntite lit le jeu liasse de l’exercice et le passe au calcul ; règle du jeu sans « aucune OD hors liquidation »', async () => {
  const enLigne = (/** @type {any} */ l) => COLONNES.map((k) => (k in l ? l[k] : null));
  const classement = /** @type {[string, any]} */ (['jeu:classement-fci:2025:inventé', { lignes: LIGNES.map(enLigne) }]);
  const essai = async (/** @type {any} */ jeux) => {
    /** @type {any[]} */ const ecrits = []; /** @type {any[]} */ const demandes = [];
    const faits = { jeuActif: async (/** @type {string} */ n, /** @type {number} */ an) => { demandes.push(`${n}:${an}`); return jeux[`${n}:${an}`] || null; }, ajouter: async (/** @type {any[]} */ js) => { ecrits.push(...js); return { ecrites: js.length }; },
      lire: async () => new Map(), faitsDuDoc: async () => [] };
    await rangerTvaEntite(2025, 'FCI', { faits, classement, ventes: base().ventes, factures: base().factures });
    return { jeu: ecrits[0][1], demandes };
  };
  const avec = await essai({ 'liasse-fci:2025': JEU_LIASSE() });
  assert.equal(avec.jeu.totaux.collectee.comparaison.liasse, 100000); // inventé
  assert.equal(avec.jeu.version_code, 'ca3-entite-7');
  assert.ok(!/aucune OD hors liquidation|lot suivant|décision/.test(avec.jeu.regle));
  const sans = await essai({ 'liasse-fci:2024': JEU_LIASSE() });
  assert.match(sans.jeu.totaux.collectee.comparaison.raison, /jeu liasse-<entité> de l'exercice absent/);
  assert.equal(sans.jeu.totaux.collectee.comparaison.liasse, undefined);
  assert.ok(!sans.demandes.includes('liasse-fci:2024'), 'jamais la liasse de l’exercice précédent');
  assert.notEqual(avec.jeu.config_sha, undefined);
});
