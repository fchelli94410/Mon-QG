// Lot A-5a-1 (21/12/2026, feuille de route LMNP 2025, actions 57, 58 et 25) : à-nouveaux, cessions et sorties d'actifs,
// part privée d'un bien à usage mixte. Données INVENTÉES (dépôt public) : aucun montant, nom ni compte réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { aNouveauxLmnp } from '../compta/preuves/a-nouveaux.js';
import { cessionsLmnp } from '../compta/preuves/cessions.js';
import { partPriveeLmnp } from '../compta/preuves/part-privee.js';
import { page2033A } from './aide-liasse.js';
import { RANGEES_ACTIF, CODES_PASSIF } from '../compta/preuves/liasse-pages.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json');
const REGLES = req('../config/liasse_is.json');
const AN = 2030; // année inventée : le code ne connaît aucune année
const fecL = (/** @type {string} */ journal, /** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, date = `${AN}-01-01`, libelle = '') => ({ cle: `f-${journal}-${compte}-${debit}-${credit}`, journal, date, compte, libelle, debit, credit });
// à-nouveaux inventés : immobilisation, amortissement, compte de l'exploitant, résultat, emprunt
const AN_OK = [
  fecL('AN', '213000', 100000, 0), // inventé
  fecL('AN', '281300', 0, 40000), // inventé
  fecL('AN', '108000', 0, 30000), // inventé
  fecL('AN', '120000', 5000, 0), // inventé
  fecL('AN', '164000', 0, 35000) // inventé
];
const AUTRES = [fecL('OD', '606000', 1234, 0, `${AN}-03-01`), fecL('OD', '108000', 0, 1234, `${AN}-03-01`)]; // inventé
// faits du FEC de l'an dernier (forme de compta/faits/fec.js) dont la clôture redonne AN_OK
const fait = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte_fec: compte, champs: { debit, credit } });
const FEC_PREC = [fait('213000', 100000, 0), fait('281300', 0, 40000), fait('108000', 0, 30000), fait('164000', 0, 35000), fait('606000', 5000, 0)]; // inventé
// page 2033-A de la plaquette de l'an dernier : 028 = 1 000 €, 030 = 400 €, 120 = 300 €, 136 = (50), 156 = 350 € (inventés)
const PAGE_PREC = page2033A({ brut: '1 000', amort: '400', net: '600', capital: '300', resultat: '(50)', total1: '250', emprunts: '350', fourn: '', total3: '350', total: '600' });
const base = { an: AN, journauxOuverture: REGLES.journauxOuverture, reglesBilan: REGLES.bilan };
// page 2033-A complète : un vrai formulaire imprime tous ses codes ; les lignes absentes de l'aide sont ajoutées vides
const complet = (/** @type {string} */ p) => {
  const l = p.split('\n'), i = l.findIndex((x) => /Exercice N  /.test(x) && !/clos/.test(x));
  const ac = RANGEES_ACTIF.filter((r) => !p.includes(`${r[0]}   `)).map((r) => `${'Ligne vide'.padEnd(70)}${r[0]}   ${r[1]}`);
  const pa = CODES_PASSIF.filter((c) => !new RegExp(`\\b${c}\\b`).test(p)).map((c) => `${'Ligne vide'.padEnd(150)}${c}${''.padStart(65)}`);
  l.splice(i, 0, ...ac); l.splice(l.findIndex((x) => /^Total général \(I \+ II \+ III\)/.test(x)), 0, ...pa); return l.join('\n');
};
const PAGE_COMPLETE = complet(PAGE_PREC);

test('57 : ouverture = clôture du FEC de l\'an dernier, compte par compte au centime (N/N)', () => {
  const r = aNouveauxLmnp({ ...base, fec: [...AN_OK, ...AUTRES], fecPrec: FEC_PREC, pagePrec: null });
  assert.equal(r.source, 'fec-precedent');
  assert.equal(r.compteurs.comptes, 5);
  assert.equal(r.compteurs.egaux_centime, 5, JSON.stringify(r.comptes));
  assert.equal(r.statut, 'lu-cabinet'); // lot A-57 : le FEC du cabinet seul n'est jamais une preuve
  assert.ok(r.comptes.every((/** @type {any} */ c) => c.statut === 'lu-cabinet' && c.raison === 'lu-cabinet'));
});

test('57 (bloquant) : un centime de différence = écart listé avec sa cause, jamais égal', () => {
  const fec = AN_OK.map((l) => (l.compte === '164000' ? { ...l, credit: l.credit + 1 } : l));
  const r = aNouveauxLmnp({ ...base, fec, fecPrec: FEC_PREC });
  const c = r.comptes.find((/** @type {any} */ x) => x.compte === '164000');
  assert.equal(c.statut, 'ecart'); assert.equal(c.raison, 'ecart-montant'); assert.equal(c.ecart, -1);
  assert.equal(r.statut, 'ecart'); assert.equal(r.compteurs.ecarts, 1); assert.equal(r.compteurs.egaux_centime, 4);
  assert.ok(r.ecarts.length === 1 && r.ecarts[0].cause.length > 10);
});

test('57 : compte de la clôture sans à-nouveau, et à-nouveau sans clôture = écarts listés', () => {
  const r = aNouveauxLmnp({ ...base, fec: [...AN_OK.filter((l) => l.compte !== '164000'), fecL('AN', '164000', 0, 35000), fecL('AN', '455000', 0, 700), fecL('AN', '108000', 700, 0)], fecPrec: [...FEC_PREC, fait('408000', 0, 900), fait('606000', 900, 0)] }); // inventé
  const raisons = Object.fromEntries(r.comptes.map((/** @type {any} */ c) => [c.compte, c.raison]));
  assert.equal(raisons['408000'], 'absent-ouverture');
  assert.equal(raisons['455000'], 'absent-cloture');
  assert.equal(r.statut, 'ecart');
});

test('57 : sans FEC de l\'an dernier, case par case à l\'euro sur la 2033-A de la plaquette de l\'an dernier ; le centime reste « à prouver »', () => {
  const r = aNouveauxLmnp({ ...base, fec: [...AN_OK, ...AUTRES], fecPrec: null, pagePrec: PAGE_COMPLETE });
  assert.equal(r.source, 'liasse-precedente');
  const cases = Object.fromEntries(r.cases.map((/** @type {any} */ c) => [c.case, c]));
  for (const k of ['028', '030', '120', '136', '156']) assert.equal(cases[k].statut, 'egal-euro', `${k} ${JSON.stringify(cases[k])}`);
  assert.equal(r.compteurs.egaux_euro, 5); assert.equal(r.compteurs.egaux_centime, 0);
  assert.ok(r.comptes.every((/** @type {any} */ c) => c.statut === 'egal-euro' && c.raison === 'centime-non-prouvable'));
  assert.equal(r.statut, 'egal-euro');
});

test('57 : case du bilan de l\'an dernier différente, ou non nulle sans à-nouveau = écart ; case illisible = à prouver', () => {
  const autre = page2033A({ brut: '1 000', amort: '400', net: '600', capital: '300', resultat: '(50)', total1: '250', emprunts: '351', fourn: '12', total3: '363', total: '613' });
  const r = aNouveauxLmnp({ ...base, fec: AN_OK, pagePrec: complet(autre) });
  const cases = Object.fromEntries(r.cases.map((/** @type {any} */ c) => [c.case, c]));
  assert.equal(cases['156'].statut, 'ecart'); assert.equal(cases['156'].ecart_euros, -1);
  assert.equal(cases['166'].statut, 'ecart'); assert.equal(cases['166'].raison, 'absent-ouverture');
  assert.equal(r.comptes.find((/** @type {any} */ c) => c.compte === '164000').statut, 'ecart');
  const ill = aNouveauxLmnp({ ...base, fec: AN_OK, pagePrec: PAGE_COMPLETE.replace(/028   1 000 030/, '028   1 000   x7 030') });
  assert.equal(ill.cases.find((/** @type {any} */ c) => c.case === '028').raison, 'case-illisible');
  assert.equal(ill.statut, 'a-prouver');
});

test('57 (relecture 1) : case illisible SANS compte d\'ouverture = « à prouver », raison case-illisible, jamais écartée', () => {
  const page = complet(page2033A({ brut: '1 000', amort: '400', net: '600', capital: '300', resultat: '(50)', total1: '250', emprunts: '350', fourn: 'x7', total3: '350', total: '600' })); // inventé
  const r = aNouveauxLmnp({ ...base, fec: AN_OK, pagePrec: page });
  const c = r.cases.find((/** @type {any} */ x) => x.case === '166');
  assert.ok(c, 'case 166 illisible absente du résultat'); assert.equal(c.statut, 'a-prouver'); assert.equal(c.raison, 'case-illisible');
  assert.equal(r.statut, 'a-prouver'); assert.equal(r.compteurs.cases_a_prouver, 1);
  // page de l'aide sans ses autres codes : codes non imprimés = illisibles = « à prouver »
  assert.equal(aNouveauxLmnp({ ...base, fec: AN_OK, pagePrec: PAGE_PREC }).statut, 'a-prouver');
});

test('57 (relecture 1) : tous soldes nuls = aucun compte ni case jugé = « à prouver » (raison de la liste fermée), jamais « prouvé »', () => {
  const nul = [fecL('AN', '512000', 700, 0), fecL('AN', '512000', 0, 700)]; // inventé
  const parFec = aNouveauxLmnp({ ...base, fec: nul, fecPrec: [fait('512000', 300, 300)] }); // inventé
  assert.equal(parFec.statut, 'a-prouver'); assert.deepEqual(parFec.raisons, ['aucun-solde-juge']);
  const vide = page2033A({ brut: '', amort: '', net: '', capital: '', resultat: '', total1: '', emprunts: '', fourn: '', total3: '', total: '' });
  const parLiasse = aNouveauxLmnp({ ...base, fec: nul, pagePrec: complet(vide) });
  assert.equal(parLiasse.source, 'liasse-precedente'); assert.equal(parLiasse.statut, 'a-prouver'); assert.ok(parLiasse.raisons.includes('aucun-solde-juge'));
  for (const x of [...parFec.raisons, ...parLiasse.raisons]) assert.ok(x in CFG.ouverture.raisons, x);
});

test('57 (relecture 1) : cases hors ouverture (totaux, « dont ») lues en config avec leur source, aucune liste en dur', async () => {
  const { readFileSync } = await import('node:fs');
  const h = CFG.ouverture.cases_hors_ouverture;
  assert.ok(Array.isArray(h.totaux) && h.totaux.length && h.source.length > 20);
  assert.ok(!/new Set\(\['0/.test(readFileSync('compta/preuves/a-nouveaux.js', 'utf8')));
  // un « dont » de config/liasse_is.json n'est jamais une case d'ouverture
  const r = aNouveauxLmnp({ ...base, fec: [...AN_OK, ...AUTRES], pagePrec: PAGE_COMPLETE });
  for (const k of [...h.totaux, ...REGLES.dont.map((/** @type {any} */ d) => d.case)]) assert.ok(!r.cases.some((/** @type {any} */ c) => c.case === k), k);
});

test('57 : sources absentes ou ouverture fautive = « à prouver » avec une raison de la liste fermée', () => {
  assert.equal(aNouveauxLmnp({ ...base, fec: null }).raisons[0], 'fec-exercice-absent');
  assert.equal(aNouveauxLmnp({ ...base, fec: AUTRES, fecPrec: FEC_PREC }).raisons[0], 'aucun-a-nouveau');
  const r = aNouveauxLmnp({ ...base, fec: AN_OK });
  assert.equal(r.statut, 'a-prouver'); assert.deepEqual(r.raisons, ['bilan-precedent-non-lu']);
  assert.ok(r.comptes.every((/** @type {any} */ c) => c.statut === 'a-prouver'));
  const d = aNouveauxLmnp({ ...base, fec: [...AN_OK, fecL('AN', '606000', 10, 0, `${AN}-01-02`), fecL('AN', '108000', 0, 10, `${AN}-01-02`)], fecPrec: FEC_PREC }); // inventé
  assert.ok(d.raisons.includes('a-nouveau-date')); assert.ok(d.raisons.includes('a-nouveau-classe-6-7')); assert.notEqual(d.statut, 'prouve');
});

test('57/58/25 : toute raison produite est dans la liste fermée de config/fin-lmnp.json', () => {
  const lots = [
    aNouveauxLmnp({ ...base, fec: null }), aNouveauxLmnp({ ...base, fec: AN_OK }),
    aNouveauxLmnp({ ...base, fec: [...AN_OK, fecL('AN', '606000', 10, 0, `${AN}-01-02`)], pagePrec: PAGE_PREC }), // inventé
    aNouveauxLmnp({ ...base, fec: [fecL('AN', '512000', 1, 1)], fecPrec: [fait('512000', 0, 0)] }) // inventé
  ];
  for (const r of lots) for (const x of [...r.raisons, ...r.comptes.map((/** @type {any} */ c) => c.raison), ...r.cases.map((/** @type {any} */ c) => c.raison)]) if (x !== null) assert.ok(x in CFG.ouverture.raisons, x);
});

// ---------- 58 : cessions et sorties d'actifs ----------
const ligne = (/** @type {string} */ id, /** @type {number} */ montant, /** @type {string} */ libelle, /** @type {any} */ o = {}) => ({ id, compte: 'cpt-a', date: `${AN}-06-10`, montant, libelle, regle: 'r1', type: 'perso', pcg: null, bien: null, ...o });
// lot A-5a-1c2 : un crédit rangé par une règle large (intermédiaire) compte désormais « non classé » (tests/compta-lotA5a1c2.test.js) ;
// les lignes témoin n'en portent plus
const LIGNES = [ligne('l2', -500, 'PRLV ASSURANCE')]; // inventé

test('58 (bloquant) : 0 crédit de notaire ou de vente non classé et 0 sortie au FEC = « aucune cession » prouvé par la règle', () => {
  const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: LIGNES, fec: [...AN_OK, ...AUTRES], journauxOuverture: REGLES.journauxOuverture, actes: [] });
  assert.equal(r.statut, 'aucune-cession'); assert.match(r.regle, /aucune cession/);
  assert.equal(r.compteurs.credits_notaire_vente, 0); assert.equal(r.compteurs.non_classes, 0); assert.equal(r.compteurs.sorties, 0);
});

test('58 (bloquant) : un crédit de notaire ou de vente sans règle, ou en attente de pièce = non classé, jamais « aucune cession »', () => {
  for (const o of [{ regle: null, type: null }, { type: 'piece' }]) {
    const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [...LIGNES, ligne('l3', 9000000, 'VIR OFFICE NOTARIAL DUPONT', o)], fec: AN_OK, journauxOuverture: ['AN'], actes: [] }); // inventé
    assert.equal(r.statut, 'a-prouver'); assert.equal(r.compteurs.non_classes, 1);
    assert.equal(r.credits[0].statut, 'non-classe'); assert.equal(r.credits[0].raison, 'credit-non-classe');
  }
  const classe = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('l4', 700, 'VIR VENTE MEUBLE', { regle: 'r-vente', type: 'perso' })], fec: AN_OK, journauxOuverture: ['AN'], actes: [], autorises: { types: [], regles: ['r-vente'] } }); // inventé
  assert.equal(classe.credits[0].statut, 'classe'); assert.equal(classe.statut, 'aucune-cession');
  // un débit au notaire n'est pas un produit de cession ; un crédit d'une autre année n'est pas de l'exercice
  const hors = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('l5', -700, 'PRLV NOTAIRE', { regle: null }), ligne('l6', 700, 'VIR NOTAIRE', { regle: null, date: `${AN - 1}-12-31` })], fec: AN_OK, journauxOuverture: ['AN'], actes: [] }); // inventé
  assert.equal(hors.compteurs.credits_notaire_vente, 0);
});

test('58 : écriture de sortie au FEC (675, 775, crédit d\'une immobilisation brute) = sortie qui demande son acte', () => {
  const fec = [...AN_OK, fecL('OD', '213000', 0, 100000, `${AN}-09-01`), fecL('OD', '675000', 60000, 0, `${AN}-09-01`), fecL('OD', '281300', 40000, 0, `${AN}-09-01`)]; // inventé
  const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: LIGNES, fec, journauxOuverture: ['AN'], actes: [] });
  assert.equal(r.statut, 'a-prouver'); assert.equal(r.compteurs.sorties, 2);
  assert.ok(r.sorties.every((/** @type {any} */ s) => s.raison === 'acte-absent'));
  const avecActe = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: LIGNES, fec, journauxOuverture: ['AN'], actes: [{ fichier: 'dossier/acte.pdf' }] });
  assert.ok(avecActe.sorties.every((/** @type {any} */ s) => s.raison === 'acte-non-lu')); assert.equal(avecActe.statut, 'a-prouver');
  // un amortissement (crédit 28) n'est pas une sortie ; les à-nouveaux ne comptent pas
  const amort = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: LIGNES, fec: [...AN_OK, fecL('OD', '281300', 0, 900, `${AN}-12-31`)], journauxOuverture: ['AN'], actes: [] }); // inventé
  assert.equal(amort.statut, 'aucune-cession');
});

test('58 : sources absentes = « à prouver » ; liasse déposée qui imprime une cession = comparaison qui bloque « aucune cession »', () => {
  assert.deepEqual(cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: LIGNES, fec: null, journauxOuverture: ['AN'], actes: [] }).raisons, ['fec-exercice-absent']);
  assert.deepEqual(cessionsLmnp({ an: AN, lignes: null, fec: AN_OK, fecComplet: true, journauxOuverture: ['AN'], actes: [] }).raisons, ['banque-absente']);
  const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: LIGNES, fec: AN_OK, journauxOuverture: ['AN'], actes: [], juge: { cedees: 1000, diminutions: { 404: 0 } } }); // inventé
  assert.equal(r.statut, 'a-prouver'); assert.ok(r.raisons.includes('diminution-lue-sans-sortie'));
  const ok = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: LIGNES, fec: AN_OK, journauxOuverture: ['AN'], actes: [], juge: { cedees: 0, diminutions: { 404: 0, 494: 0 } } });
  assert.equal(ok.statut, 'aucune-cession'); assert.equal(ok.juge.lu, true);
  for (const x of [...r.raisons]) assert.ok(x in CFG.cessions.raisons, x);
});

test('58 (relecture 1) : règle large (perso, interne, intermédiaire…) sur un crédit de notaire ou de vente = non classé ; seule une règle autorisée en config le classe', () => {
  const cc = CFG.cessions.classement_credit;
  assert.ok(Array.isArray(cc.types) && Array.isArray(cc.regles) && cc.source.length > 20);
  for (const t of ['perso', 'interne', 'intermediaire', 'piece']) assert.ok(!cc.types.includes(t), t);
  for (const type of ['perso', 'interne', 'intermediaire', 'lmnp', 'pret', 'societe']) {
    const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('l4', 700, 'VIR VENTE MEUBLE', { type })], fec: AN_OK, journauxOuverture: ['AN'], actes: [] }); // inventé
    assert.equal(r.credits[0].statut, 'non-classe', type); assert.equal(r.statut, 'a-prouver', type);
  }
  const autreRegle = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('l4', 700, 'VIR NOTAIRE', { regle: 'r-autre' })], fec: AN_OK, journauxOuverture: ['AN'], actes: [], autorises: { types: [], regles: ['r-vente'] } }); // inventé
  assert.equal(autreRegle.credits[0].statut, 'non-classe');
});

test('58 (relecture 1) : aucun statut « sorties » sans acte lu : toute sortie reste « à prouver »', async () => {
  const { readFileSync } = await import('node:fs');
  assert.ok(!/'sorties'/.test(readFileSync('compta/preuves/cessions.js', 'utf8')));
  const fec = [...AN_OK, fecL('OD', '775000', 0, 500, `${AN}-09-01`)]; // inventé
  assert.equal(cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: LIGNES, fec, journauxOuverture: ['AN'], actes: [{ fichier: 'acte.pdf' }] }).statut, 'a-prouver');
});

// ---------- 25 : part privée d'un bien à usage mixte (bien INVENTÉ, config injectée) ----------
const CFG_BIEN = { bien_nuits: 'bientest', motif_fec: '\\bBIEN TEST\\b', surface: { prouvee: false, raison: 'pièce à fournir' }, regle_cle: null }; // inventé
const BIENS = { 'bien-test': CFG_BIEN };
const bienNuits = (/** @type {any} */ o) => ({ bien: 'bientest', complet: false, rouge: false, total: 16, nuits_louees: 16, preuves_annuelles: [{ plateforme: 'a', prouvee: true }], aVerifier: [], aFournir: ['relevé des réservations de la plateforme B'], ...o }); // inventé
const FEC_CAB = [
  fecL('OD', '635120', 1111, 0, `${AN}-12-31`, 'TF BIEN TEST 999 0.33'), // inventé
  fecL('OD', '661100', 2222, 0, `${AN}-12-31`, 'INTERETS EMPRUNT BIEN TEST 888.88 120/365'), // inventé
  fecL('OD', '616120', 3333, 0, `${AN}-12-31`, 'ASSURANCE BIEN TEST QP 33% SUR 777.77E'), // inventé
  fecL('OD', '606100', 999, 0, `${AN}-12-31`, 'AUTRE BIEN 0.5') // inventé
];

test('25 (bloquant) : aucune clé calculée tant que les nuits de l\'exercice ne sont pas complètes', () => {
  const r = partPriveeLmnp({ an: AN, bien: 'bien-test', cfg: CFG_BIEN, nuits: { biens: [bienNuits({})] }, fec: FEC_CAB });
  assert.equal(r.statut, 'a-prouver'); assert.equal(r.cle, null);
  assert.ok(r.raisons.includes('nuits-incompletes'));
  assert.deepEqual(r.nuits.a_fournir, ['relevé des réservations de la plateforme B']);
  assert.equal(r.nuits.prouvees_plancher, 16); // affichées comme plancher, jamais divisées
  assert.ok(!('taux' in r) && !('quote_part' in r));
});

test('25 : nuits complètes mais surface non prouvée et règle de clé non écrite = toujours aucune clé', () => {
  const r = partPriveeLmnp({ an: AN, bien: 'bien-test', cfg: CFG_BIEN, nuits: { biens: [bienNuits({ complet: true, aFournir: [] })] }, fec: FEC_CAB });
  assert.equal(r.cle, null); assert.deepEqual(r.raisons, ['surface-non-prouvee', 'regle-cle-non-ecrite', 'statut-loueur-a-prouver']); // lot A25 : statut du loueur
  const cfg = { ...CFG_BIEN, surface: { prouvee: true, source: 'pièce' }, regle_cle: { source: 'texte officiel' } };
  const r2 = partPriveeLmnp({ an: AN, bien: 'bien-test', nuits: { biens: [bienNuits({ complet: true, aFournir: [] })] }, fec: FEC_CAB, cfg });
  assert.equal(r2.cle, null); assert.deepEqual(r2.raisons, ['regle-cle-non-codee', 'statut-loueur-a-prouver']);
  const sans = partPriveeLmnp({ an: AN, bien: 'bien-test', cfg: CFG_BIEN, nuits: null, fec: FEC_CAB });
  assert.ok(sans.raisons.includes('nuits-non-rangees')); assert.equal(sans.cle, null);
  const rouge = partPriveeLmnp({ an: AN, bien: 'bien-test', cfg: CFG_BIEN, nuits: { biens: [bienNuits({ complet: true, aFournir: [], rouge: true })] }, fec: FEC_CAB });
  assert.ok(rouge.raisons.includes('nuits-a-verifier'));
  for (const x of [...r.raisons, ...sans.raisons, ...rouge.raisons, ...r2.raisons]) assert.ok(x in CFG.part_privee.raisons, x);
});

test('25 : taux du cabinet LUS dans les libellés du FEC du bien, affichés en comparaison seulement (« lu-cabinet »)', () => {
  const r = partPriveeLmnp({ an: AN, bien: 'bien-test', cfg: CFG_BIEN, nuits: { biens: [bienNuits({})] }, fec: FEC_CAB });
  assert.equal(r.cabinet.statut, 'lu-cabinet'); assert.equal(r.cabinet.role, 'comparaison');
  assert.deepEqual(r.cabinet.taux_lus.sort(), ['0.33', '120/365', '33%']);
  assert.equal(r.cabinet.ecritures.length, 3); // la ligne d'un autre bien n'est pas lue
  assert.ok(r.cabinet.ecritures.every((/** @type {any} */ e) => !('libelle' in e) && !('montant' in e)));
  assert.equal(r.cle, null, 'le taux du cabinet ne devient jamais la clé');
});

// ---------- relecture 1 du lot A-5a-1a (21/12/2026) : corrections ----------
test('58 (relecture A-5a-1a, GRAVE) : chaque forme de libellé de notaire ou de vente est vue, même classée par une règle large', () => {
  const formes = ['VIR ETUDE NOTARIALE X', 'VIR SCP X', 'VIR NOTARIAT', 'VIR ME X PRIX', 'VIR VENTES IMMO', 'VIR CESSIONS', 'VIR VTE APPART', // inventés
    'VIR NOTAIRES ASSOCIES', 'VIR ÉTUDE X', 'VIR SEQUESTRE X', 'VIR SÉQUESTRE X', 'VIR ACQUEREUR X', 'VIR ACQUÉREUR X', 'VIR PRIX DE VENTE', 'VIR CESSION PARTS', 'VIR VENTE X']; // inventés
  for (const lib of formes) {
    const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('f1', 700, lib, { type: 'perso' })], fec: AN_OK, journauxOuverture: ['AN'], actes: [] }); // inventé
    assert.equal(r.compteurs.credits_notaire_vente, 1, lib); assert.equal(r.credits[0].statut, 'non-classe', lib); assert.notEqual(r.statut, 'aucune-cession', lib);
  }
});

test('58 (relecture A-5a-1a, GRAVE) : tout crédit de banque SANS règle au-dessus du seuil de config = non classé, quel que soit son libellé', () => {
  const s = CFG.cessions.seuil_credit_non_classe;
  assert.ok(Number.isInteger(s.centimes) && s.centimes >= 0 && String(s.source).length > 20);
  const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [...LIGNES, ligne('s1', s.centimes + 1, 'VIR DIVERS X', { regle: null, type: null })], fec: AN_OK, journauxOuverture: ['AN'], actes: [] }); // inventé
  assert.equal(r.statut, 'a-prouver'); assert.equal(r.compteurs.non_classes, 1);
  assert.equal(r.credits[0].raison, 'credit-non-classe'); assert.equal(r.credits[0].motif, 'seuil');
  // seuil injecté : un crédit sans règle sous le seuil n'est pas compté ; lot A-5a-1c2 : une ligne rangée par une règle large au-dessus
  // du seuil compte « non classé » (elle n'était pas comptée avant)
  const sous = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('s2', 500, 'VIR DIVERS X', { regle: null, type: null }), ligne('s3', 900000, 'VIR DIVERS Y')], fec: AN_OK, journauxOuverture: ['AN'], actes: [], seuil: 1000 }); // inventé
  assert.equal(sous.statut, 'a-prouver'); assert.equal(sous.compteurs.credits_notaire_vente, 1); assert.equal(sous.credits[0].id, 's3');
  const pj = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('s4', 2000, 'VIR DIVERS X', { type: 'piece' })], fec: AN_OK, journauxOuverture: ['AN'], actes: [], seuil: 1000 }); // inventé
  assert.equal(pj.compteurs.non_classes, 1, 'en attente de pièce = non classé');
});

test('58 (relecture A-5a-1a, MOYEN) : ligne de FEC ou de banque sans date ou mal datée = « à prouver » avec sa raison, jamais « aucune cession »', () => {
  for (const date of [undefined, '', 'x', `${AN}-13-01`, `31/12/${AN}`]) {
    const r = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: LIGNES, fec: [...AN_OK, { ...fecL('OD', '213000', 0, 900), date }], journauxOuverture: ['AN'], actes: [] }); // inventé
    assert.equal(r.statut, 'a-prouver', String(date)); assert.ok(r.raisons.includes('fec-ligne-non-datee'), String(date));
    const b = cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [...LIGNES, ligne('d1', 700, 'VIR X', { date })], fec: AN_OK, journauxOuverture: ['AN'], actes: [] }); // inventé
    assert.equal(b.statut, 'a-prouver', String(date)); assert.ok(b.raisons.includes('banque-ligne-non-datee'), String(date));
    for (const x of [...r.raisons, ...b.raisons]) assert.ok(x in CFG.cessions.raisons, x);
  }
});

test('57 (relecture A-5a-1a, MOYEN) : comptes d\'une même case qui se compensent = « jugé par la case », jamais égal au compte', () => {
  const fec = [...AN_OK.filter((l) => l.compte !== '164000'), fecL('AN', '164000', 0, 35100), fecL('AN', '168000', 100, 0)]; // inventé
  const r = aNouveauxLmnp({ ...base, fec, pagePrec: PAGE_COMPLETE });
  assert.equal(r.cases.find((/** @type {any} */ c) => c.case === '156').statut, 'egal-euro');
  for (const k of ['164000', '168000']) {
    const c = r.comptes.find((/** @type {any} */ x) => x.compte === k);
    assert.equal(c.statut, 'juge-par-case', k); assert.equal(c.raison, 'plusieurs-comptes-par-case', k); assert.equal(c.case, '156');
  }
  assert.equal(r.compteurs.egaux_euro, 4); assert.equal(r.compteurs.juges_par_case, 2);
  assert.ok(r.comptes.filter((/** @type {any} */ c) => c.case !== '156').every((/** @type {any} */ c) => c.statut === 'egal-euro'));
});

test('57 (relecture A-5a-1a, MOYEN) : comparaison par compte ET tiers quand le FEC les porte ; sinon périmètre écrit et compte de tiers « à prouver »', () => {
  const t = (/** @type {string} */ c, /** @type {string} */ aux, /** @type {number} */ d, /** @type {number} */ k) => ({ compte_fec: c, champs: { debit: d, credit: k, aux_num: aux } }); // inventé
  const prec = [...FEC_PREC, t('411000', 'C1', 500, 0), t('411000', 'C2', 0, 500)]; // inventé : deux tiers qui se compensent
  const avec = (/** @type {any} */ l, /** @type {string | null} */ aux) => ({ ...l, aux_num: aux });
  // tiers lus des deux côtés, ouverture sans les tiers (solde 0) : écarts par tiers
  const r = aNouveauxLmnp({ ...base, fec: AN_OK.map((l) => avec(l, null)), fecPrec: prec });
  assert.equal(r.perimetre, 'tiers'); assert.equal(r.statut, 'ecart');
  const e = r.comptes.filter((/** @type {any} */ c) => c.compte === '411000');
  assert.deepEqual(e.map((/** @type {any} */ c) => [c.tiers, c.raison]).sort(), [['C1', 'absent-ouverture'], ['C2', 'absent-ouverture']]);
  // tiers repris à l'identique : prouvé au centime par tiers
  const ok = aNouveauxLmnp({ ...base, fec: [...AN_OK.map((l) => avec(l, null)), avec(fecL('AN', '411000', 500, 0), 'C1'), avec(fecL('AN', '411000', 0, 500), 'C2')], fecPrec: prec }); // inventé
  assert.equal(ok.statut, 'lu-cabinet', JSON.stringify(ok.comptes)); // lot A-57
  // FEC de l'exercice sans champ tiers : périmètre « compte » écrit, le compte à tiers n'est jamais égal
  const sans = aNouveauxLmnp({ ...base, fec: AN_OK, fecPrec: prec });
  assert.equal(sans.perimetre, 'compte'); assert.equal(sans.statut, 'a-prouver');
  const c = sans.comptes.find((/** @type {any} */ x) => x.compte === '411000');
  assert.equal(c.statut, 'a-prouver'); assert.equal(c.raison, 'tiers-non-compares');
  assert.equal(sans.comptes.filter((/** @type {any} */ x) => x.statut === 'lu-cabinet').length, 5); // lot A-57
});

test('57 (relecture A-5a-1a, FAIBLE) : FEC de l\'an dernier illisible = « à prouver » avec sa raison, jamais une exception', async () => {
  const bad = [...FEC_PREC, fait('X1', 1, 0)]; // inventé
  const r = aNouveauxLmnp({ ...base, fec: AN_OK, fecPrec: bad });
  assert.equal(r.statut, 'a-prouver'); assert.ok(r.raisons.includes('fec-precedent-illisible'));
  const parLiasse = aNouveauxLmnp({ ...base, fec: AN_OK, fecPrec: bad, pagePrec: PAGE_COMPLETE });
  assert.equal(parLiasse.source, 'liasse-precedente'); assert.equal(parLiasse.statut, 'a-prouver');
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const faits = bad.map((v, i) => [`f${i}`, v]);
  const fx = { jeuActif: async (/** @type {string} */ robot) => (robot === 'fec' ? { cle: 'j', valeur: { doc: 'd', lignes: faits.length } } : null), faitsDuDoc: async () => faits };
  const b = await finLmnpBase({ fx, an: AN, fec: AN_OK, lignes: LIGNES, precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: REGLES.bilan, biens: BIENS });
  assert.ok(b.ouverture.raisons.includes('fec-precedent-illisible')); assert.equal(b.ouverture.statut, 'a-prouver');
});

test('25 (relecture A-5a-1a, FAIBLE) : taux lus seulement par les motifs du cabinet de la config ; « TVA 20 % » n\'est jamais un taux', () => {
  const m = CFG.part_privee.motifs_taux;
  assert.ok(Array.isArray(m.motifs) && m.motifs.length && String(m.source).length > 20);
  const fec = [fecL('OD', '635120', 1, 0, `${AN}-12-31`, 'TF BIEN TEST TVA 20 %'), fecL('OD', '616120', 1, 0, `${AN}-12-31`, 'BIEN TEST 20% HT 5.5 %')]; // inventé
  const r = partPriveeLmnp({ an: AN, bien: 'bien-test', cfg: CFG_BIEN, nuits: null, fec });
  assert.deepEqual(r.cabinet.taux_lus, []); assert.equal(r.cabinet.ecritures.length, 0);
});

// noms des biens réels lus en config (jamais écrits ici) : clés, noms d'écran, motifs simplifiés
const NOMS_REELS = [...new Set([...Object.keys(CFG.part_privee.biens), ...Object.values(CFG.part_privee.biens).map((/** @type {any} */ b) => b.bien_nuits),
  ...req('../config/lmnp.json').biens.flatMap((/** @type {any} */ b) => [b.id, b.nomCourt])].filter(Boolean).map((x) => String(x).toLowerCase().replace(/^(le|la|les) /, '')).filter((x) => x.length >= 5))];

test('A-5a-1 : aucune valeur propre à l\'utilisateur ni lecture de l\'ancien registre dans le code', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['compta/preuves/a-nouveaux.js', 'compta/preuves/cessions.js', 'compta/preuves/part-privee.js', 'compta/preuves/fin-lmnp.js']) {
    const s = readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/2033-[A-G]/g, 'formulaire'); // numéros de formulaire, pas des années
    assert.ok(!/_lmnp\.js|registre|\b20[2-3]\d\b/i.test(s), f);
    for (const n of NOMS_REELS) assert.ok(!s.toLowerCase().includes(n), `${f} : nom de bien de la config`);
  }
  // relecture 1 (point 5) : ce test n'écrit aucun nom de bien réel (clé inventée, config injectée)
  const t = readFileSync('tests/compta-lotA5a1.test.js', 'utf8').toLowerCase();
  for (const n of NOMS_REELS) assert.ok(!t.includes(n), 'nom de bien de la config dans le test');
  // relecture 1 (point 6) : la raison de la surface ne décrit aucun fait propre à l'utilisateur (année, conventions, loyers)
  for (const b of Object.values(CFG.part_privee.biens)) assert.ok(!/\b(19|20)\d\d\b|convention|loyer|avenant/i.test(String(/** @type {any} */ (b).surface.raison)), String(/** @type {any} */ (b).surface.raison));
});

// ---------- branchement (lot A-5a-1b) : serveur (plaquette de l'an dernier) et calcul depuis la base ----------
// ---------- branchement : serveur (plaquette de l'an dernier) et calcul depuis la base ----------
test('serveur : la page 2033-A de la plaquette de l\'an dernier est rangée avec sa 39 C ; une ancienne rangée sans elle est relue une fois', async () => {
  const { rangerJugeLiasse } = await import('../api/_compta_liasse_juge.js');
  const { depotMemoire } = await import('../api/_pieces.js');
  const { page39C } = await import('./aide-liasse.js');
  const octets = Buffer.from('%PDF fictif an dernier'), sha = (await import('node:crypto')).createHash('sha256').update(octets).digest('hex');
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async () => ({ ok: true, status: 200, arrayBuffer: async () => octets }));
  try {
    const d = depotMemoire([]);
    // rangée par une version d'avant (39 C seule) : relue
    d.etat.set('base-juge-liasse-prec:2025', { fichier: 'x', sha256: sha, page: page39C({ H: '1' }) });
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'precedente')).empreinte, sha);
    const r = await rangerJugeLiasse('j', 2025, { octetsSha: sha, page: page39C({ H: '1' }), pages: { '2033-A': PAGE_PREC } }, d, 'precedente');
    assert.equal(r.rangee, true);
    assert.equal(d.etat.get('base-juge-liasse-prec:2025').page_2033a, PAGE_PREC);
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'precedente')).deja, true);
    // page sans son repère : rangée à null (bilan de l'an dernier « non lu »), jamais une autre page
    await rangerJugeLiasse('j', 2025, { octetsSha: sha, page: page39C({ H: '1' }), pages: { '2033-A': 'autre page' } }, d, 'precedente');
    assert.equal(d.etat.get('base-juge-liasse-prec:2025').page_2033a, null);
  } finally { globalThis.fetch = avant; }
});


test('calcul depuis la base : FEC de l\'an dernier, jeu « nuits » et pages du juge lus par les faits ; rien de réel en dur', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const FAITS_PREC = FEC_PREC.map((v, i) => [`fait:fec:${'a'.repeat(64)}:o${i}:fec-v1`, v]);
  const fx = {
    /** @param {string} robot @param {number} an */
    jeuActif: async (robot, an) => (robot === 'fec' && an === AN - 1 ? { cle: 'jeu-prec', valeur: { doc: `doc:${'a'.repeat(64)}:fec-v1`, lignes: FAITS_PREC.length } }
      : robot === 'nuits' && an === AN ? { cle: 'jeu-nuits', valeur: { biens: [bienNuits({})] } } : null),
    faitsDuDoc: async () => FAITS_PREC
  };
  const r = await finLmnpBase({ fx, an: AN, fec: [...AN_OK, ...AUTRES, ...FEC_CAB], lignes: LIGNES, precA: null, pages: null, journauxOuverture: REGLES.journauxOuverture, reglesBilan: REGLES.bilan, biens: BIENS });
  assert.equal(r.ouverture.source, 'fec-precedent'); assert.equal(r.ouverture.statut, 'lu-cabinet'); // lot A-57
  // lot A-5a-1c2 (MOYEN de sa relecture) : sans indicateur de banque complète, jamais « aucune-cession »
  assert.equal(r.cessions.statut, 'a-prouver'); assert.deepEqual(r.cessions.raisons, ['fec-non-complet', 'banque-non-complete']); assert.equal(r.cessions.juge.lu, false);
  // lot A-5a-1e : banqueComplete lu dans le jeu « releves » complet ; fecComplet non prouvé ici (lot A23a : aucune page de liasse) :
  // les cessions restent « à prouver » (fec-non-complet) même avec une banque complète
  const fxRel = { ...fx, jeuActif: async (/** @type {string} */ robot, /** @type {number} */ an) => (robot === 'releves' && an === AN ? { cle: 'jeu-rel', valeur: { complet: true, comptes: [{ banque: 'X', solde_ouverture: 500, solde_31_12: 0 }] } } : fx.jeuActif(robot, an)) };
  const complete = await finLmnpBase({ fx: fxRel, an: AN, fec: [...AN_OK, ...AUTRES, ...FEC_CAB], lignes: LIGNES.map((l) => ({ ...l, compte: 'X' })), precA: null, pages: null, journauxOuverture: REGLES.journauxOuverture, reglesBilan: REGLES.bilan, biens: BIENS });
  assert.equal(complete.cessions.statut, 'a-prouver'); assert.deepEqual(complete.cessions.raisons, ['fec-non-complet']);
  assert.equal(r.part_privee['bien-test'].cle, null); assert.ok(r.part_privee['bien-test'].raisons.includes('nuits-incompletes'));
  // sans FEC de l'an dernier : la page 2033-A de la plaquette de l'an dernier
  const sans = await finLmnpBase({ fx: { jeuActif: async () => null, faitsDuDoc: async () => [] }, an: AN, fec: AN_OK, lignes: LIGNES, precA: PAGE_COMPLETE, pages: null, journauxOuverture: ['AN'], reglesBilan: REGLES.bilan, biens: BIENS });
  assert.equal(sans.ouverture.source, 'liasse-precedente'); assert.equal(sans.ouverture.statut, 'egal-euro');
  assert.ok(sans.part_privee['bien-test'].raisons.includes('nuits-non-rangees'));
  // faits du FEC de l'an dernier incomplets (nombre ≠ jeu) : jamais pris pour juge
  const coupe = await finLmnpBase({ fx: { ...fx, faitsDuDoc: async () => FAITS_PREC.slice(1) }, an: AN, fec: AN_OK, lignes: LIGNES, precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: REGLES.bilan, biens: BIENS });
  assert.equal(coupe.ouverture.source, null); assert.ok(coupe.ouverture.raisons.includes('bilan-precedent-non-lu'));
  assert.match(coupe.erreurs.join(), /FEC de l'an dernier/);
});

// relecture 2 : accord des raisons config ↔ code dans les DEUX sens (code ⊆ config et config ⊆ code), module par module
test('57/58/25 (relecture 2) : raisons de la config = raisons du code, dans les deux sens', async () => {
  const { readFileSync } = await import('node:fs');
  // valeurs de statut ou de source, qui ne sont pas des raisons (tout autre littéral à tirets du code doit être une raison de la config)
  const AUTRES = { ouverture: ['a-prouver', 'egal-centime', 'egal-euro', 'juge-par-case', 'fec-precedent', 'liasse-precedente'], cessions: ['a-prouver', 'aucune-cession', 'non-classe', 'aucun-credit-de-vente'],
    part_privee: ['a-prouver', 'lu-cabinet'] };
  for (const [cle, f] of [['ouverture', 'a-nouveaux'], ['cessions', 'cessions'], ['part_privee', 'part-privee']]) {
    // lots A-5a-1c2/c3 : un module qui lit le FEC par la lecture commune produit aussi ses raisons (compta/preuves/ligne-fec.js)
    const brut = readFileSync(`compta/preuves/${f}.js`, 'utf8'), commun = brut.includes("from './ligne-fec.js'") ? readFileSync('compta/preuves/ligne-fec.js', 'utf8') : '';
    const src = `${brut}\n${commun}`.replace(/^\s*\/\/.*$/gm, '');
    const code = new Set([...src.matchAll(/'([a-z0-9]+(?:-[a-z0-9]+)+)'/g)].map((m) => m[1]).filter((x) => !AUTRES[cle].includes(x)));
    const conf = new Set(Object.keys(CFG[cle].raisons));
    for (const x of code) assert.ok(conf.has(x), `${f}.js : raison « ${x} » absente de config/fin-lmnp.json › ${cle}.raisons`);
    for (const x of conf) assert.ok(code.has(x), `config/fin-lmnp.json › ${cle}.raisons : « ${x} » jamais produite par ${f}.js`);
  }
  // à l'exécution aussi : les raisons rendues par les cessions et la part privée sont dans la liste fermée
  const c = [cessionsLmnp({ an: AN, lignes: null, fec: null, journauxOuverture: ['AN'] }),
    cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes: [ligne('n1', 900000, 'VIR NOTAIRE VENTE')], fec: [fecL('OD', '775000', 0, 1)], journauxOuverture: ['AN'], juge: { cedees: 1, diminutions: {} } })]; // inventé
  for (const r of c) for (const x of [...r.raisons, ...r.credits.map((/** @type {any} */ y) => y.raison), ...r.sorties.map((/** @type {any} */ y) => y.raison)]) if (x !== null) assert.ok(x in CFG.cessions.raisons, x);
  const p = [partPriveeLmnp({ an: AN, bien: 'bien-test', nuits: null, fec: null, cfg: CFG_BIEN }), partPriveeLmnp({ an: AN, bien: 'bien-test', nuits: { biens: [bienNuits({ complet: true, rouge: true })] }, fec: FEC_CAB, cfg: { ...CFG_BIEN, surface: { prouvee: true }, regle_cle: 'r' } })];
  for (const r of p) for (const x of r.raisons) assert.ok(x in CFG.part_privee.raisons, x);
});

// lot A-5a-1b : réordonnancement des clés façon jsonb (Postgres range un objet jsonb clés les plus courtes d'abord, puis par ordre
// binaire) ; récursif. Toute valeur relue de qg_etat passe par là : la fraîcheur ne doit jamais dépendre de l'ordre des clés.
/** @param {any} v @returns {any} */
const jsonb = (v) => (Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).map((k) => [k, jsonb(v[k])])) : v);

test('fraîcheur (A-5a-1b, relecture 2) : liasse relue en jsonb (clés réordonnées) et sources inchangées = à jour ; une source changée ou une panne = périmée', async () => {
  const { finLmnpBase, signatureFinLmnp, empreinteCanonique } = await import('../compta/preuves/fin-lmnp.js');
  const { liasseAJour } = await import('../api/_compta_liasse_suivi.js');
  const fxDe = (/** @type {string} */ cleFec, /** @type {string} */ cleNuits) => ({
    /** @param {string} robot @param {number} an */
    jeuActif: async (robot, an) => (robot === 'fec' && an === AN - 1 ? { cle: cleFec, valeur: { doc: 'd', lignes: 1 } } : robot === 'nuits' && an === AN ? { cle: cleNuits, valeur: { biens: [bienNuits({})] } } : null),
    faitsDuDoc: async () => [['f', FEC_PREC[0]]]
  });
  const fx = fxDe('jeu-fec-a', 'jeu-nuits-a');
  const r = await finLmnpBase({ fx, an: AN, fec: AN_OK, lignes: LIGNES, precA: PAGE_COMPLETE, pages: null, journauxOuverture: ['AN'], reglesBilan: REGLES.bilan, biens: BIENS });
  // l'ordre des clés de l'objet relu diffère vraiment de celui écrit (sinon le test ne prouverait rien)
  assert.notEqual(JSON.stringify(jsonb(r.sources)), JSON.stringify(r.sources), 'réordonnancement jsonb sans effet sur les sources : test inutile');
  assert.equal(empreinteCanonique(jsonb(r.sources)), empreinteCanonique(r.sources), 'empreinte canonique indépendante de l\'ordre des clés');
  assert.equal(empreinteCanonique({ a: [1, { y: 2, x: 1 }] }), empreinteCanonique({ a: [1, { x: 1, y: 2 }] }));
  assert.notEqual(empreinteCanonique({ a: [1, 2] }), empreinteCanonique({ a: [2, 1] }), 'l\'ordre d\'un tableau compte');
  const sig = await signatureFinLmnp({ fx, an: AN, precA: PAGE_COMPLETE });
  assert.match(String(sig), /^[0-9a-f]{64}$/); assert.equal(r.sources_sha, sig, 'empreinte rangée = empreinte recalculée à la lecture');
  const ecrite = { version: 'v', maj: 'm', banque_maj: 'b', fec_jeu: 'jf', cases: [], fin_lmnp: r };
  const l = jsonb(JSON.parse(JSON.stringify(ecrite))); // écrite puis relue de qg_etat (jsonb)
  const e = { version: 'v', b: { maj: 'b' }, li: { maj: 'm' }, jeuFec: { cle: 'jf' }, jg: null, jp: null, ja: null, jr: null };
  assert.deepEqual(liasseAJour(l, { ...e, finLmnp: sig }), { ok: true }, 'liasse relue en jsonb, sources inchangées : à jour');
  const autres = [await signatureFinLmnp({ fx: fxDe('jeu-fec-b', 'jeu-nuits-a'), an: AN, precA: PAGE_COMPLETE }),
    await signatureFinLmnp({ fx: fxDe('jeu-fec-a', 'jeu-nuits-b'), an: AN, precA: PAGE_COMPLETE }),
    await signatureFinLmnp({ fx, an: AN, precA: PAGE_COMPLETE.replace('1 000', '1 001') }), await signatureFinLmnp({ fx, an: AN, precA: null })];
  for (const s of autres) assert.equal(/** @type {any} */ (liasseAJour(l, { ...e, finLmnp: s })).raison, 'perimee', String(s));
  // panne de lecture des sources = périmée, même si la liasse rangée n'a pas d'empreinte
  const panne = await signatureFinLmnp({ fx: { jeuActif: async () => { throw new Error('panne'); }, faitsDuDoc: async () => [] }, an: AN, precA: PAGE_COMPLETE });
  assert.equal(/** @type {any} */ (liasseAJour(l, { ...e, finLmnp: panne })).raison, 'perimee', 'panne de lecture');
  assert.equal(/** @type {any} */ (liasseAJour({ ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: undefined } }, { ...e, finLmnp: panne })).raison, 'perimee', 'panne, sans empreinte rangée');
  assert.equal(/** @type {any} */ (liasseAJour({ ...l, fin_lmnp: undefined }, { ...e, finLmnp: sig })).raison, 'perimee', 'liasse rangée sans fin_lmnp');
  assert.equal(/** @type {any} */ (liasseAJour({ ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: undefined } }, { ...e, finLmnp: sig })).raison, 'perimee', 'fin_lmnp sans empreinte (version d\'avant)');
  // lot A-5a-1c1 : erreur rangée sans empreinte = périmée (avant : à jour même si ses sources changeaient)
  assert.equal(/** @type {any} */ (liasseAJour({ ...l, fin_lmnp: { erreur: 'x' } }, { ...e, finLmnp: sig })).raison, 'perimee', 'erreur rangée sans empreinte');
  // une source changée DANS la valeur rangée (empreinte d'un autre état) = périmée
  assert.equal(/** @type {any} */ (liasseAJour({ ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: autres[0] } }, { ...e, finLmnp: sig })).raison, 'perimee');
  // jamais JSON.stringify d'un objet relu de jsonb pour la fraîcheur de fin_lmnp
  const { readFileSync } = await import('node:fs');
  assert.ok(!/JSON\.stringify\([^)]*fin_lmnp/.test(readFileSync('api/_compta_liasse_suivi.js', 'utf8')));
  // branchement : l'écran compare l'empreinte recalculée ; _compta_base.js reste sous 700 lignes
  const b = readFileSync('api/_compta_fin_table.js', 'utf8'); // lot A-5a-3 : fraîcheur de la liasse sortie de api/_compta_base.js
  assert.match(b, /liasseAJour\(l, \{ version: VERSION_LIASSE, b, li, jeuFec, jg, jp, ja, jr, finLmnp, f2031: j31 \? j31\.cle : null \}\)/);
  assert.match(b, /finLmnp = await \(await import\('\.\.\/compta\/preuves\/fin-lmnp\.js'\)\)\.signatureFinLmnp\(\{ fx, an, precA: jp \? jp\.page_2033a \|\| null : null \}\)/);
  const cb = readFileSync('api/_compta_base.js', 'utf8'); // lot A-5a-3 : appel allégé (finLmnpSur = finLmnpBase sans exception)
  assert.match(cb, /l\.fin_lmnp = await FL\.finLmnpSur\(/);
  assert.ok(cb.split('\n').length <= 700);
});

// lot A-5a-1c3 (21/12/2026) : par la liasse de l'an dernier, un montant illisible ne laisse ni compte ni case égal (MOYEN de la
// relecture 1 du lot A-5a-1c), même quand le compte touché a un solde nul (GRAVE de la 2e relecture : classer saute les soldes nuls)
const illisibleParLiasse = (/** @type {any[]} */ en_plus) => aNouveauxLmnp({ ...base, fec: [...AN_OK, ...en_plus], fecPrec: null, pagePrec: PAGE_COMPLETE });
test('57 (A-5a-1c3) : compte et case touchés par un montant illisible = « a-prouver » montant-illisible, hors egaux_euro', () => {
  for (const v of [NaN, null, '5']) {
    const r = illisibleParLiasse([fecL('AN', '164000', 0, /** @type {any} */ (v))]); // inventé
    const c = r.comptes.find((/** @type {any} */ x) => x.compte === '164000');
    assert.equal(c.statut, 'a-prouver', String(v)); assert.equal(c.raison, 'montant-illisible', String(v));
    const k = r.cases.find((/** @type {any} */ x) => x.case === c.case);
    assert.equal(k.statut, 'a-prouver', String(v)); assert.equal(k.raison, 'montant-illisible', String(v));
    assert.equal(r.compteurs.egaux_euro, 4, String(v)); assert.equal(r.compteurs.cases_egales, 4, String(v));
  }
});

test('57 (A-5a-1c3, GRAVE) : compte illisible de solde nul = sa case et ses comptes « a-prouver » montant-illisible (101000 dans la case 120)', () => {
  for (const [d, c] of [[NaN, 0], [0, NaN], [null, 0], [0, undefined], ['5', 0], [1.5, 0]]) {
    const r = illisibleParLiasse([fecL('AN', '101000', /** @type {any} */ (d), /** @type {any} */ (c))]), m = `${d}/${c}`; // inventé
    const k = r.cases.find((/** @type {any} */ x) => x.case === '120');
    assert.equal(k.statut, 'a-prouver', m); assert.equal(k.raison, 'montant-illisible', m);
    for (const n of ['101000', '108000']) {
      const x = r.comptes.find((/** @type {any} */ y) => y.compte === n);
      assert.ok(x, `${n} listé ${m}`); assert.equal(x.statut, 'a-prouver', `${n} ${m}`); assert.equal(x.raison, 'montant-illisible', `${n} ${m}`); assert.equal(x.case, '120', `${n} ${m}`);
    }
    assert.equal(r.compteurs.egaux_euro, 4, m); assert.equal(r.compteurs.cases_egales, 4, m); assert.notEqual(r.statut, 'egal-euro', m);
  }
});

test('57 (A-5a-1c3, GRAVE) : amortissement illisible de solde nul : 281000 dans la case 030 (avec 281300), 280000 dans la case 016', () => {
  const r = illisibleParLiasse([fecL('AN', '281000', /** @type {any} */ (NaN), 0)]); // inventé
  const k = r.cases.find((/** @type {any} */ x) => x.case === '030');
  assert.equal(k.statut, 'a-prouver'); assert.equal(k.raison, 'montant-illisible');
  for (const n of ['281000', '281300']) assert.equal(r.comptes.find((/** @type {any} */ y) => y.compte === n)?.raison, 'montant-illisible', n);
  assert.equal(r.compteurs.cases_egales, 4);
  const s = illisibleParLiasse([fecL('AN', '280000', 0, /** @type {any} */ (null))]); // inventé
  const z = s.cases.find((/** @type {any} */ x) => x.case === '016');
  assert.ok(z, 'case 016 listée'); assert.equal(z.statut, 'a-prouver'); assert.equal(z.raison, 'montant-illisible');
  assert.equal(s.comptes.find((/** @type {any} */ y) => y.compte === '280000')?.case, '016');
  assert.equal(s.compteurs.cases_egales, 5, 'les autres cases restent égales');
});

test('57 (A-5a-1c3) : compte illisible dont la case dépend du signe du solde (512) = toutes ses cases possibles « a-prouver »', () => {
  const r = illisibleParLiasse([fecL('AN', '512000', /** @type {any} */ (NaN), 0)]); // inventé
  for (const cs of ['084', '156']) {
    const k = r.cases.find((/** @type {any} */ x) => x.case === cs);
    assert.ok(k, cs); assert.equal(k.statut, 'a-prouver', cs); assert.equal(k.raison, 'montant-illisible', cs);
  }
  const c = r.comptes.find((/** @type {any} */ y) => y.compte === '512000');
  assert.equal(c?.raison, 'montant-illisible');
  // relecture du lot A-5a-1c3 (GRAVE) : plusieurs cases possibles = aucune case choisie
  assert.equal(c.case, null); assert.deepEqual(c.cases_possibles, ['084', '156']);
});

test('57 (relecture A-5a-1c3, GRAVE) : compte touché à une seule case possible = cette case, jamais tirée d\'un solde partiel', () => {
  const r = illisibleParLiasse([fecL('AN', '164000', 0, /** @type {any} */ (NaN))]); // inventé
  const c = r.comptes.find((/** @type {any} */ x) => x.compte === '164000');
  assert.equal(c.case, '156'); assert.deepEqual(c.cases_possibles, ['156']);
});

test('57 (relecture A-5a-1c3, MOYEN) : par la liasse, compte et case touchés par une ligne hors du 01/01 ou sans date = « a-prouver », hors compteurs', () => {
  for (const [date, raison] of [[`${AN}-02-01`, 'a-nouveau-date'], [null, 'fec-ligne-non-datee']]) {
    // 164000 : 35 000 au 01/01 + 0 ailleurs = égal à l'euro sans la ligne mal datée ; la ligne mal datée vaut 0, le solde reste égal
    const r = illisibleParLiasse([{ ...fecL('AN', '164000', 0, 0), date }]); // inventé
    const c = r.comptes.find((/** @type {any} */ x) => x.compte === '164000');
    assert.equal(c.statut, 'a-prouver', String(date)); assert.equal(c.raison, raison, String(date));
    const k = r.cases.find((/** @type {any} */ x) => x.case === '156');
    assert.equal(k.statut, 'a-prouver', String(date)); assert.equal(k.raison, raison, String(date));
    assert.equal(r.compteurs.egaux_euro, 4, String(date)); assert.equal(r.compteurs.cases_egales, 4, String(date)); assert.notEqual(r.statut, 'egal-euro');
  }
});

// lot A-5a-1d3 (2e relecture du lot A-5a-1c3) : par la liasse, ligne au journal illisible et compte illisible
test('57 (A-5a-1d3, GRAVE) : par la liasse, compte d\'une ligne au journal illisible = « a-prouver » journal-illisible, ses cases aussi', () => {
  for (const j of [null, '', {}]) {
    const r = illisibleParLiasse([fecL(/** @type {any} */ (j), '164000', 0, 0)]), m = JSON.stringify(j); // inventé
    const c = r.comptes.find((/** @type {any} */ x) => x.compte === '164000');
    assert.equal(c.statut, 'a-prouver', m); assert.equal(c.raison, 'journal-illisible', m);
    const k = r.cases.find((/** @type {any} */ x) => x.case === '156');
    assert.equal(k.statut, 'a-prouver', m); assert.equal(k.raison, 'journal-illisible', m);
    assert.equal(r.compteurs.cases_egales, 4, m); assert.ok(r.raisons.includes('journal-illisible'), m);
  }
});

test('57 (A-5a-1d3, FAIBLE) : par la liasse, compte illisible (« 101 000 ») = aucun compte ni aucune case égal', () => {
  const r = illisibleParLiasse([fecL('AN', '101 000', 0, 0)]); // inventé
  assert.ok(r.raisons.includes('compte-illisible'));
  assert.equal(r.compteurs.egaux_euro + r.compteurs.juges_par_case + r.compteurs.cases_egales, 0);
  assert.ok(r.comptes.length && r.comptes.every((/** @type {any} */ x) => x.statut === 'a-prouver'));
  assert.notEqual(r.statut, 'egal-euro');
});
