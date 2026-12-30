// Lot FCI-32-achats-2 (fiche docs/lancements/LOT-FCI-32-achats-2.json, avis « pro » avant le code) : débits fournisseurs (famille 15)
// reliés aux factures d'achat lues (compta/faits/achats-entite.js), TVA déductible (compta/faits/ca3-entite.js), garde du journal
// (compta/faits/journal-entite.js). Données inventées : fournisseurs, n° de TVA, n° de facture et montants n'existent pas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jugerAchats, empreinteTva, numerosCites, RAISONS_ACHATS } from '../compta/faits/achats-entite.js';
import { jugerBanqueEntite, reglesDe, entreeAchats, VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { calculerCa3, RAISONS_CA3, VERSION_CA3 } from '../compta/faits/ca3-entite.js';
import { journalEntite, FAMILLES_ACHATS, RAISON_ACHAT_SANS_AC } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { classerEcriture } from '../compta/preuves/preuve-case.js';
import { grandLivre } from '../compta/faits/grand-livre.js';

const AN = 2029;
const TVA_A = 'FR00000000011', TVA_B = 'FR00000000022', TVA_C = 'FR00000000033'; // inventés
const FA = { id: 'fa', motif: '\\bfournia\\b', tva_sha256: /** @type {string} */ (empreinteTva(TVA_A)), nature: 'services', nature_source: `doc:${'a'.repeat(64)}:facture-recue-v1 page 1` };
const FB = { id: 'fb', motif: '\\bfournib\\b', tva_sha256: /** @type {string} */ (empreinteTva(TVA_B)), nature: 'services', nature_source: `doc:${'b'.repeat(64)}:facture-recue-v1 page 1` };
const CFG = { fournisseurs: [FA, FB], max_factures_combinaisons: 20, max_noeuds_combinaisons: 9000 };
/** facture d'achat inventée */
const fac = (/** @type {string} */ cle, /** @type {string} */ numero, /** @type {string} */ date, /** @type {number} */ ttc, /** @type {string} */ tva = TVA_A, /** @type {any} */ x = {}) =>
  ({ cle, numero, date, fournisseurTva: tva, clientTva: 'FR00000000099', ttc, tva: Math.round(ttc / 6), etiquette: 'facture', mention: 'encaissements', raisons: [], copie: false, autreExercice: false, ...x });
/** débit inventé (montant en centimes, négatif) */
const deb = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle, famille = 15) => ({ id, compte: 'c', date, montant, libelle, famille, annee: true });
const net = (/** @type {string} */ l) => String(l).toLowerCase();
const juger = (/** @type {any[]} */ it, /** @type {any[]} */ factures, /** @type {any} */ a = {}, cfg = CFG) =>
  jugerAchats({ an: AN, it, pris: new Set(), net, achats: { familles: [15], lu: true, complet: true, raison: null, factures, ...a }, cfg });
const etat = (/** @type {any} */ r, /** @type {number} */ i) => (r.reliees.has(i) ? r.preuves.get(i) : r.raisons.get(i));

// jeu de forme réelle, montants inventés : fournisseur A (cinq factures), fournisseur B (cinq factures, la dernière de décembre)
const FACT_A = [fac('a1', 'FC000101', `${AN}-04-30`, 300000), fac('a2', 'FC000102', `${AN}-06-03`, 700000), fac('a3', 'FC000104', `${AN}-06-24`, 150000), // inventé
  fac('a4', 'FC000103', `${AN}-06-24`, 410000), fac('a5', 'FC000105', `${AN}-07-08`, 50000)]; // inventé
const FACT_B = [fac('b1', '00000201', `${AN}-03-07`, 30000, TVA_B), fac('b2', '00000202', `${AN}-06-05`, 30000, TVA_B), fac('b3', '00000203', `${AN}-06-05`, 120000, TVA_B), // inventé
  fac('b4', '00000204', `${AN}-09-05`, 30000, TVA_B), fac('b5', '00000205', `${AN}-12-09`, 30000, TVA_B)]; // inventé
const LIGNES = [deb('l01', `${AN}-01-02`, -31000, 'cheque 1234567'), deb('l02', `${AN}-01-24`, -100000, 'virement fournib facture'), // inventé
  deb('l03', `${AN}-04-28`, -18000, 'virement courtage'), deb('l04', `${AN}-06-03`, -300000, 'virement fournia'), // inventé
  deb('l05', `${AN}-06-18`, -700000, 'virement fournia facture mai'), deb('l06', `${AN}-06-24`, -410000, 'virement fournia fc000104 | fc000104'), // inventé
  deb('l07', `${AN}-07-18`, -150000, 'vir inst vers fournia'), deb('l08', `${AN}-07-21`, -50000, 'vir inst vers fournia'), // inventé
  deb('l09', `${AN}-09-16`, -210000, 'vir inst vers fournib')]; // inventé

test('achats-2 cas 1-9, 29, 30 : jeu de forme réelle, liens et raisons', () => {
  const r = juger(LIGNES, [...FACT_A, ...FACT_B]);
  assert.equal(etat(r, 3), 'a1'); // cas 1 : 03/06, seule facture de ce montant
  assert.equal(etat(r, 4), 'a2'); // cas 2 : 18/06, mois cité, seule facture de ce montant
  assert.equal(etat(r, 7), 'a5'); // cas 4 : 21/07
  assert.equal(etat(r, 8), 'b1 b2 b3 b4'); // cas 5 et 30 : quatre factures, celle de décembre reste ouverte
  assert.equal(etat(r, 5), RAISONS_ACHATS.cite); // cas 6 : n° cité ≠ facture du montant
  assert.equal(etat(r, 6), RAISONS_ACHATS.vue.replace('{n}', 'FC000104')); // cas 3 : facture citée par le 24/06 non relié, jamais par le montant seul ; lot FCI-32-8 : raison « vue en base, lien à confirmer » (plus « aucune », fausse)
  assert.equal(etat(r, 1), RAISONS_ACHATS.aucune); // cas 7 et 30 : aucune candidate (facture de l'exercice précédent)
  assert.equal(etat(r, 0), RAISONS_ACHATS.fournisseur); // cas 9 : chèque sans fournisseur reconnu
  assert.equal(etat(r, 2), RAISONS_ACHATS.fournisseur); // cas 8 : courtage, aucun fournisseur ni facture lue
  assert.equal(r.reliees.size, 4); // cas 29 : le 03/06 reste relié malgré le 24/06 à prouver (sa facture n'est dans aucun sous-ensemble égal au 24/06)
});

test('achats-2 cas 8 : fournisseur reconnu sans aucune facture lue = aucune candidate', () => {
  const r = juger([deb('x', `${AN}-04-28`, -18000, 'virement fournia')], []); // inventé
  assert.equal(etat(r, 0), RAISONS_ACHATS.aucune);
});

test('achats-2 cas 10 et 11 : plusieurs affectations = à prouver', () => {
  const deux = juger([deb('x', `${AN}-05-01`, -30000, 'fournia')], [fac('f1', 'AB000001', `${AN}-01-01`, 10000), fac('f2', 'AB000002', `${AN}-01-02`, 20000), fac('f3', 'AB000003', `${AN}-01-03`, 30000)]); // inventé
  assert.equal(etat(deux, 0), RAISONS_ACHATS.plusieurs); // {f3} ou {f1, f2}
  const memes = juger([deb('x', `${AN}-05-01`, -30000, 'fournia')], [fac('f1', 'AB000001', `${AN}-01-01`, 30000), fac('f2', 'AB000002', `${AN}-01-02`, 30000)]); // inventé
  assert.equal(etat(memes, 0), RAISONS_ACHATS.plusieurs);
});

test('achats-2 cas 12, 13, 35 : facture à prouver, avoir, autre exercice = tous les débits du fournisseur à prouver', () => {
  const it = [deb('x', `${AN}-05-01`, -30000, 'fournia'), deb('y', `${AN}-05-02`, -12000, 'fournib')]; // inventé
  const ok = [fac('f1', 'AB000001', `${AN}-01-01`, 30000), fac('g1', '00000001', `${AN}-01-01`, 12000, TVA_B)]; // inventé
  const scan = juger(it, [...ok, fac('f2', 'AB000002', `${AN}-02-01`, 5000, TVA_A, { raisons: ['facture reçue : lue sur un scan'] })]); // inventé
  assert.equal(etat(scan, 0), RAISONS_ACHATS.factureAProuver); assert.equal(etat(scan, 1), 'g1'); // l'autre fournisseur n'est pas touché
  const avoir = juger(it, [...ok, fac('f2', 'AB000002', `${AN}-02-01`, 5000, TVA_A, { etiquette: 'avoir' })]); // inventé
  assert.equal(etat(avoir, 0), RAISONS_ACHATS.factureAProuver);
  const autre = juger(it, [...ok, fac('f2', 'AB000002', `${AN - 1}-12-01`, 30000, TVA_A, { autreExercice: true })]); // inventé
  assert.equal(etat(autre, 0), RAISONS_ACHATS.autreExercice); assert.equal(etat(autre, 1), 'g1');
});

test('achats-2 cas 14, 15, 17, 18 : autre fournisseur, facture après le débit, exercice précédent, paiement partiel', () => {
  assert.equal(etat(juger([deb('x', `${AN}-05-01`, -30000, 'fournia')], [fac('c1', 'AB000001', `${AN}-01-01`, 30000, TVA_C)]), 0), RAISONS_ACHATS.aucune); // inventé
  assert.equal(etat(juger([deb('x', `${AN}-05-01`, -30000, 'fournia')], [fac('f1', 'AB000001', `${AN}-05-02`, 30000)]), 0), RAISONS_ACHATS.aucune); // inventé
  assert.equal(etat(juger([deb('x', `${AN}-05-01`, -30000, 'fournia')], [fac('f1', 'AB000001', `${AN - 1}-12-20`, 30000)]), 0), RAISONS_ACHATS.aucune); // inventé
  assert.equal(etat(juger([deb('x', `${AN}-05-01`, -10000, 'fournia')], [fac('f1', 'AB000001', `${AN}-01-01`, 30000)]), 0), RAISONS_ACHATS.aucune); // inventé
});

test('achats-2 cas 19 et 27 : jugement indépendant de l\'ordre, aucun premier servi', () => {
  const f = [fac('f1', 'AB000001', `${AN}-01-01`, 30000)]; // inventé
  const it = [deb('x', `${AN}-05-01`, -30000, 'fournia'), deb('y', `${AN}-05-02`, -30000, 'fournia')]; // inventé
  for (const l of [it, [...it].reverse()]) { const r = juger(l, f); assert.equal(r.reliees.size, 0); assert.ok([0, 1].every((i) => etat(r, i) === RAISONS_ACHATS.sansSolution)); }
  // deux débits, deux combinaisons croisées possibles : les deux à prouver, dans les deux ordres
  const g = [fac('f1', 'AB000001', `${AN}-01-01`, 10000), fac('f2', 'AB000002', `${AN}-01-01`, 20000), fac('f3', 'AB000003', `${AN}-01-01`, 30000), fac('f4', 'AB000004', `${AN}-01-01`, 30000)]; // inventé
  const it2 = [deb('x', `${AN}-05-01`, -30000, 'fournia'), deb('y', `${AN}-05-02`, -60000, 'fournia')]; // inventé
  for (const l of [it2, [...it2].reverse()]) { const r = juger(l, g); assert.equal(r.reliees.size, 0); }
  // affectation unique malgré deux débits : reliés dans les deux ordres
  const h = [fac('f1', 'AB000001', `${AN}-01-01`, 10000), fac('f2', 'AB000002', `${AN}-01-01`, 25000)]; // inventé
  const it3 = [deb('x', `${AN}-05-01`, -10000, 'fournia'), deb('y', `${AN}-05-02`, -25000, 'fournia')]; // inventé
  for (const l of [it3, [...it3].reverse()]) { const r = juger(l, h); assert.equal(r.reliees.size, 2); }
});

test('achats-2 cas 20 : paire annulée jamais reliée, passage valide jugé seul (classement réel de config)', () => {
  const cfg = /** @type {any} */ (reglesDe('FCI'));
  const ea = entreeAchats(cfg);
  assert.deepEqual(ea.familles, [15]);
  const motif = ea.fournisseurs[0].motif.replace(/\\b/g, '');
  const L = (/** @type {string} */ id, /** @type {string} */ d, /** @type {number} */ m, /** @type {string} */ lib) => ({ id, compte: 'fci-ca-courant', date: d, montant: m, libelle: lib });
  const lignes = [L('r1', `${AN}-05-02`, -30000, `02.05 Virement Web ${motif} Ref000001`), L('r2', `${AN}-05-04`, 30000, `04.05 Annul. Virement Web ${motif} Ref000001`), // inventé
    L('r3', `${AN}-05-06`, -30000, `06.05 Virement Web ${motif}`)]; // inventé
  const achats = { familles: [15], lu: true, complet: true, raison: null, factures: [fac('k1', 'AB000001', `${AN}-05-01`, 30000, 'X', { fournisseurTva: null })] }; // inventé
  // n° de TVA dont l'empreinte est celle du fournisseur réel de config : inconnu ici, on prend celle d'un faux fournisseur posé en config du test
  const cfg2 = { ...cfg, documents: cfg.documents.map((/** @type {any} */ d) => (d === ea ? { ...d, fournisseurs: [{ ...d.fournisseurs[0], tva_sha256: empreinteTva(TVA_A) }] } : d)) };
  achats.factures[0].fournisseurTva = TVA_A;
  const j = jugerBanqueEntite({ an: AN, lignes, cfg: cfg2, achats });
  const st = Object.fromEntries(j.lignes.map((l) => [l.id, l.statut]));
  assert.equal(st.r1, 'annulee'); assert.equal(st.r2, 'annulee'); assert.equal(st.r3, 'reliee');
  assert.equal(j.lignes.find((l) => l.id === 'r3')?.preuve, 'k1');
  assert.equal(j.achatsRelies, 1);
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-19');
});

test('achats-2 cas 23 et 31 : jeu incomplet, nom à voir, jeu absent = aucun lien', () => {
  const it = [deb('x', `${AN}-05-01`, -30000, 'fournia')]; // inventé
  const f = [fac('f1', 'AB000001', `${AN}-01-01`, 30000)]; // inventé
  const nav = juger(it, f, { complet: false, raison: '2 nom(s) de fichier à voir dans le dossier des frais : copie ou avoir possible' });
  assert.equal(nav.reliees.size, 0);
  assert.equal(etat(nav, 0), `${RAISONS_ACHATS.incomplet} (2 nom(s) de fichier à voir dans le dossier des frais : copie ou avoir possible)`);
  assert.equal(etat(juger(it, f, { lu: false }), 0), RAISONS_ACHATS.absent);
  assert.equal(jugerAchats({ an: AN, it, pris: new Set(), net, achats: null, cfg: CFG }).raisons.size, 0); // jeu absent de config : rien changé
});

test('achats-2 cas 24 : « aurait pu payer » seulement par un sous-ensemble de somme exacte', () => {
  // le premier débit (40 000) est à prouver (n° cité absent) ; f1 + f2 = 40 000 : f2 ne peut plus être reliée au second débit par le montant
  const f = [fac('f1', 'AB000001', `${AN}-01-01`, 15000), fac('f2', 'AB000002', `${AN}-01-02`, 25000), fac('f3', 'AB000003', `${AN}-01-03`, 12000)]; // inventé
  const r = juger([deb('x', `${AN}-03-01`, -40000, 'fournia facture ab999999'), deb('y', `${AN}-04-01`, -25000, 'fournia')], f); // inventé
  assert.equal(etat(r, 0), RAISONS_ACHATS.cite); assert.equal(etat(r, 1), RAISONS_ACHATS.auraitPu);
  // facture plus petite mais dans aucun sous-ensemble égal au débit à prouver : jugée normalement
  const r2 = juger([deb('x', `${AN}-03-01`, -40000, 'fournia facture ab999999'), deb('y', `${AN}-04-01`, -12000, 'fournia')], f); // inventé
  assert.equal(etat(r2, 1), 'f3');
});

test('achats-2 cas 32 et 37 : bornes de config (factures ouvertes, nœuds), durée bornée', () => {
  const n = (/** @type {number} */ k) => [...Array(k)].map((_, i) => fac(`f${i}`, `AB${String(100000 + i)}`, `${AN}-01-01`, 30000 + i)); // inventé
  assert.equal(etat(juger([deb('x', `${AN}-05-01`, -30000, 'fournia')], n(21)), 0), RAISONS_ACHATS.trop); // inventé
  const debut = Date.now();
  const douze = [...Array(12)].map((_, i) => fac(`f${i}`, `AB${String(100000 + i)}`, `${AN}-01-01`, 10000)); // inventé
  const r = juger([...Array(12)].map((_, i) => deb(`d${i}`, `${AN}-05-01`, -10000, 'fournia')), douze); // inventé
  assert.ok([...Array(12)].every((_, i) => etat(r, i) === RAISONS_ACHATS.long));
  assert.ok(Date.now() - debut < 5000);
});

/** 51t : réglages réels de l'entrée « achats » (config/classement-entites.json), changés en mémoire par tests/regles-reglages-valeurs.test.js */
const cfgReel = () => /** @type {any} */ (entreeAchats(reglesDe('FCI')));
const deux = (/** @type {number} */ k) => [...Array(k)].map((_, i) => fac(`f${i}`, `AB${String(100000 + i)}`, `${AN}-01-01`, 2)); // inventé

test('achats-2 51t : max_factures_combinaisons réel : vingt factures ouvertes cherchées, vingt et une non', () => {
  const c = { ...cfgReel(), fournisseurs: [FA] };
  const vingt = [...Array(20)].map((_, i) => fac(`f${i}`, `AB${String(100000 + i)}`, `${AN}-01-01`, 30000 + i)); // inventé
  const vingtEtUn = [...vingt, fac('f20', 'AB100020', `${AN}-01-01`, 30020)]; // inventé
  assert.deepEqual([etat(juger([deb('x', `${AN}-05-01`, -30000, 'fournia')], vingt, {}, c), 0), etat(juger([deb('x', `${AN}-05-01`, -30000, 'fournia')], vingtEtUn, {}, c), 0)], ['f0', RAISONS_ACHATS.trop]); // inventé
});

test('achats-2 51t : max_noeuds_combinaisons réel : 8 941 nœuds cherchés, 9 051 trop longs', () => {
  const c = { ...cfgReel(), fournisseurs: [FA] };
  const it = (/** @type {number[]} */ ms) => ms.map((m, k) => deb(`d${k}`, `${AN}-02-01`, -(2 * m + 1), 'fournia')); // inventé
  const a = juger(it([6, 6, 6, 1]), deux(11), {}, c), b = juger(it([6, 6, 6, 2]), deux(11), {}, c);
  assert.deepEqual([a.noeuds.get('fa'), etat(a, 0), etat(b, 0)], [8941, RAISONS_ACHATS.aucune, RAISONS_ACHATS.long]);
});

test('achats-2 cas 40 : une copie n\'est jamais candidate (débit de deux fois le TTC à prouver)', () => {
  const r = juger([deb('x', `${AN}-05-01`, -60000, 'fournia')], [fac('f1', 'AB000001', `${AN}-01-01`, 30000), fac('f1c', 'AB000001', `${AN}-01-01`, 30000, TVA_A, { copie: true })]); // inventé
  assert.equal(etat(r, 0), RAISONS_ACHATS.aucune);
});

test('achats-2 : n° cités (mot-clé collé, n° du fournisseur), crédit et plusieurs fournisseurs', () => {
  assert.deepEqual([...numerosCites('virement fc000104 | fc000104', ['FC000104'])], ['fc000104']);
  assert.deepEqual([...numerosCites('paiement facture n° ab1234567', [])], ['ab1234567']);
  assert.deepEqual([...numerosCites('facture mai 2029', [])], []);
  const r = juger([deb('x', `${AN}-05-01`, 30000, 'fournia'), deb('y', `${AN}-05-01`, -30000, 'fournia fournib')], []); // inventé
  assert.equal(etat(r, 0), RAISONS_ACHATS.credit); assert.equal(etat(r, 1), RAISONS_ACHATS.plusieursFournisseurs);
});

// ---------- TVA (compta/faits/ca3-entite.js) ----------
const SOC = { fec: { premierExercice: AN + 1 }, ventes: { exigibilite: 'encaissements', exigibiliteSource: 'source inventée' } };
const TVA_CFG = { collectee: [12], deductible: [2, 15], bloquentCollectee: [], bloquentDeductible: ['sans-regle'], motifPaiement: 'TVA1-(\\d\\d)(\\d{4})-3310CA3', arrondi: null };
const LC = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {number} */ famille, /** @type {string} */ statut, /** @type {string | null} */ preuve) => ({ id, date, montant, famille, statut, preuve, libelle: 'x' });
const ca3 = (/** @type {any[]} */ lignes, /** @type {any[]} */ factures, /** @type {any} */ x = {}) => calculerCa3({ an: AN, lignes, ventes: [], factures: x.frais || [], societe: SOC, tvaCfg: TVA_CFG, relevesComplet: true,
  achats: { familles: [15], factures, fournisseurs: [FA, FB] }, ...x });
const ded = (/** @type {any} */ r, /** @type {number} */ t) => r.trimestres[t - 1].cases.deductible;

test('achats-2 cas 1, 4, 5, 26, 33 : TVA de chaque facture reliée additionnée, famille 2 inchangée', () => {
  const f = [fac('a1', 'X1', `${AN}-04-30`, 300000), fac('b1', 'Y1', `${AN}-03-07`, 30000, TVA_B), fac('b2', 'Y2', `${AN}-06-05`, 120000, TVA_B)]; // inventé
  const frais = [{ cle: 'fr1', tva: 150, avoir: false }]; // inventé
  const r = ca3([LC('l1', `${AN}-06-03`, -300000, 15, 'reliee', 'a1'), LC('l2', `${AN}-09-16`, -150000, 15, 'reliee', 'b1 b2'), LC('l3', `${AN}-09-20`, -900, 2, 'reliee', 'fr1 doc:x')], f, { frais }); // inventé
  assert.equal(ded(r, 2).valeur, 50000); // TVA de a1 au T2 — inventé
  assert.equal(ded(r, 3).valeur, 5000 + 20000 + 150); // b1 + b2 + frais bancaires au T3 — inventé
  assert.deepEqual(ded(r, 2).manque, []);
  assert.equal(VERSION_CA3, 'ca3-entite-10');
});

test('achats-2 cas 16, 25, 36 : mention absente ou débits, nature non prouvée, nature biens lue : ligne reliée, TVA dans « manque »', () => {
  const l = [LC('l1', `${AN}-06-03`, -300000, 15, 'reliee', 'a1')]; // inventé
  const raison = (/** @type {any} */ f, /** @type {any} */ x = {}) => (ded(ca3(l, [f], x), 2).manque[0] || {}).raison;
  assert.equal(raison(fac('a1', 'X1', `${AN}-04-30`, 300000, TVA_A, { mention: 'aucune' })), RAISONS_CA3.achatMention); // inventé
  assert.equal(raison(fac('a1', 'X1', `${AN}-04-30`, 300000, TVA_A, { mention: 'debits' })), RAISONS_CA3.achatMention); // inventé
  assert.equal(raison(fac('a1', 'X1', `${AN}-04-30`, 300000, TVA_C)), RAISONS_CA3.achatNature); // fournisseur sans nature en config — inventé
  assert.equal(raison(fac('a1', 'X1', `${AN}-04-30`, 300000, TVA_A, { nature: 'biens' })), RAISONS_CA3.achatBiens); // inventé
  assert.equal(ded(ca3(l, [fac('a1', 'X1', `${AN}-04-30`, 300000)]), 2).valeur, 50000); // inventé
});

test('achats-2 cas 22 : seules déductible, nette due, crédits et contrôle annuel changent ; collectée, base HT et paiement non', () => {
  const lignes = [LC('v1', `${AN}-05-10`, 120000, 12, 'reliee', 'v1f'), LC('l1', `${AN}-06-03`, -300000, 15, 'reliee', 'a1'), // inventé
    { ...LC('p1', `${AN}-07-15`, -20000, 5, 'a-prouver', null), libelle: `TVA1-07${AN}-3310CA3` }]; // inventé
  const ventes = [{ cle: 'v1f', ht: 100000, tva: 20000, ttc: 120000 }]; // inventé
  const avant = calculerCa3({ an: AN, lignes: lignes.map((l) => (l.famille === 15 ? { ...l, statut: 'a-prouver', preuve: null } : l)), ventes, factures: [], societe: SOC, relevesComplet: true,
    tvaCfg: { ...TVA_CFG, deductible: [2], bloquentDeductible: [15, 'sans-regle'] } });
  const apres = ca3(lignes, [fac('a1', 'X1', `${AN}-04-30`, 300000)], { ventes }); // inventé
  const t2 = (/** @type {any} */ r) => r.trimestres[1].cases;
  for (const k of ['collectee', 'base_ht', 'paiement']) assert.equal(t2(apres)[k].valeur, t2(avant)[k].valeur, k);
  assert.equal(t2(avant).deductible.valeur, 0); assert.equal(t2(apres).deductible.valeur, 50000); // inventé
  assert.equal(t2(avant).nette_due.valeur, 20000); assert.equal(t2(apres).nette_due.valeur, 0); // inventé
  assert.equal(t2(apres).credit_a_reporter.valeur, 30000); assert.equal(apres.trimestres[2].cases.credit_reporte.valeur, 30000); // inventé
  assert.deepEqual([avant.controle_annuel.gauche, apres.controle_annuel.gauche], [20000, 0]); // contrôle annuel : gauche et écart changent — inventé
  assert.notEqual(apres.controle_annuel.ecart, avant.controle_annuel.ecart);
});

test('achats-2 : une facture d\'achat comptée une fois, preuve sans doublon', () => {
  const f = [fac('a1', 'X1', `${AN}-04-30`, 300000)]; // inventé
  const r = ca3([LC('l1', `${AN}-06-03`, -300000, 15, 'reliee', 'a1 a1'), LC('l2', `${AN}-06-04`, -300000, 15, 'reliee', 'a1')], f); // inventé
  assert.equal(ded(r, 2).valeur, 50000); // inventé
  assert.equal(ded(r, 2).manque[0].raison, RAISONS_CA3.achatDouble);
});

// ---------- journal : garde à la source (compta/faits/journal-entite.js) et lecteurs ----------
const CFGJ = { ...journalDe('CHELSY'), arretes: false };
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const cl = (/** @type {string} */ statut) => ({ colonnes: COL, compteurs: { lignes: 1 }, lignes: [
  ['a4', 'chelsy-ca-courant', `${AN}-04-05`, -1200, '05.04 Virement Web Fournia Facture', 'chelsy-fournisseurs', null, 15, statut, statut === 'reliee' ? null : 'r', null, statut === 'reliee' ? `fait:facture-recue:${'c'.repeat(64)}:o0:facture-recue-v1` : null]] }); // inventé
const fecL = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte_fec: compte, date: `${AN - 1}-12-31`, libelle_imprime: 'x', journal_fec: 'AN', champs: { debit, credit, aux_num: null, aux_lib: null } });
const FEC = [fecL('512000', 100000, 0), fecL('101300', 0, 100000)]; // inventé
const RL = { comptes: [{ compte: 'chelsy-ca-courant', releves: [{ au: `${AN}-12-31`, nouveau: 100000 - 1200 }] }] }; // inventé
const jE = (/** @type {string} */ statut) => journalEntite({ an: AN, cfg: CFGJ, classement: cl(statut), fec: FEC, releves: RL, suivants: [], fiches: [], dat: null, gl: null });

test('achats-2 cas 21, 28, 34, 38 : débit famille 15 « reliee » : 401 « à prouver » à la source, jamais compté prouvé', () => {
  assert.ok(FAMILLES_ACHATS.has(15));
  const avant = jE('a-prouver').journal, apres = jE('reliee').journal;
  const ecr = (/** @type {any} */ j) => j.ecritures.find((/** @type {any} */ e) => e.source === 'a4');
  const e = ecr(apres);
  assert.equal(e.lignes[1].statut, 'a-prouver');
  assert.equal(e.lignes[1].raison, RAISON_ACHAT_SANS_AC);
  // mêmes écritures, comptes, montants et statuts avant et après (seule la raison et la preuve de la ligne changent)
  const forme = (/** @type {any} */ j) => j.ecritures.map((/** @type {any} */ x) => x.lignes.map((/** @type {any} */ y) => [x.source, y.compte, y.debit, y.credit, y.statut]));
  assert.deepEqual(forme(apres), forme(avant));
  assert.equal(apres.balance[e.lignes[1].compte].statut, 'a-prouver');
  assert.ok(apres.ecritures.every((/** @type {any} */ x) => x.journal !== 'AC'));
  // lecteurs : preuve-case (classerEcriture), grand-livre ; journal.js, lettrage-statut, sans-justificatif, forme-fec, fec-comptes,
  // journal-validable et l'archive lisent le statut de la ligne rangée, posé « a-prouver » ici avant eux
  assert.equal(classerEcriture(e, { docs: new Set(), virement: null }).etat, 'a-prouver');
  const g = grandLivre({ an: AN, maj: `${AN + 1}-01-01`, raisons: [], journal: { ...apres, statut: 'a-prouver', raisons: [], listes: { refusees: [] } } }, AN); // forme de la base (lecteur commun)
  assert.equal(g.code, null);
  assert.equal(g.comptes.find((/** @type {any} */ c) => c.compte === e.lignes[1].compte).lignes.find((/** @type {any} */ x) => x.num === e.num).statut, 'à prouver');
});
