// Lot A-57 (22/12/2026, feuille de route LMNP 2025, action 57 : à-nouveaux au 01/01) : le FEC de l'an dernier du cabinet est
// « lu-cabinet », comparé au centime, jamais une preuve à lui seul (REFERENCE règles 4 à 7) ; la page 2033-A de la plaquette de
// l'an dernier (bilan déposé) est comparée case par case à l'euro AUSSI quand ce FEC est rangé ; un compte de trésorerie (classe 5)
// a pour juge la banque, non codé : « à prouver » avec sa raison. Données INVENTÉES (dépôt public) : aucun montant, nom ni compte réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { aNouveauxLmnp } from '../compta/preuves/a-nouveaux.js';
import { ouverturePrise } from '../compta/preuves/acquisitions-preuves.js';
import { page2033A } from './aide-liasse.js';
import { RANGEES_ACTIF, CODES_PASSIF } from '../compta/preuves/liasse-pages.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json');
const REGLES = req('../config/liasse_is.json');
const AN = 2031; // année inventée
const fecL = (/** @type {string} */ journal, /** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ cle: `f-${journal}-${compte}-${debit}-${credit}`, journal, date: `${AN}-01-01`, compte, libelle: '', debit, credit });
const fait = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte_fec: compte, champs: { debit, credit } });
const AN_OK = [fecL('AN', '213000', 100000, 0), fecL('AN', '281300', 0, 40000), fecL('AN', '108000', 0, 30000), fecL('AN', '120000', 5000, 0), fecL('AN', '164000', 0, 35000)]; // inventé
const FEC_PREC = [fait('213000', 100000, 0), fait('281300', 0, 40000), fait('108000', 0, 30000), fait('164000', 0, 35000), fait('606000', 5000, 0)]; // inventé
const complet = (/** @type {string} */ p) => {
  const l = p.split('\n'), i = l.findIndex((x) => /Exercice N  /.test(x) && !/clos/.test(x));
  const ac = RANGEES_ACTIF.filter((r) => !p.includes(`${r[0]}   `)).map((r) => `${'Ligne vide'.padEnd(70)}${r[0]}   ${r[1]}`);
  const pa = CODES_PASSIF.filter((c) => !new RegExp(`\\b${c}\\b`).test(p)).map((c) => `${'Ligne vide'.padEnd(150)}${c}${''.padStart(65)}`);
  l.splice(i, 0, ...ac); l.splice(l.findIndex((x) => /^Total général \(I \+ II \+ III\)/.test(x)), 0, ...pa); return l.join('\n');
};
// 028 = 1 000 €, 030 = 400 €, 120 = 300 €, 136 = (50), 156 = 350 € (inventés)
const PAGE = complet(page2033A({ brut: '1 000', amort: '400', net: '600', capital: '300', resultat: '(50)', total1: '250', emprunts: '350', fourn: '', total3: '350', total: '600' }));
const base = { an: AN, journauxOuverture: REGLES.journauxOuverture, reglesBilan: REGLES.bilan };

test('A-57 : FEC de l\'an dernier égal au centime = « lu-cabinet », jamais « prouve » ; 0 prouvé sur N', () => {
  const r = aNouveauxLmnp({ ...base, fec: AN_OK, fecPrec: FEC_PREC, pagePrec: null });
  assert.equal(r.source, 'fec-precedent'); assert.deepEqual(r.juges, ['fec-precedent']);
  assert.equal(r.statut, 'lu-cabinet');
  assert.ok(r.comptes.length === 5 && r.comptes.every((/** @type {any} */ c) => c.statut === 'lu-cabinet' && c.raison === 'lu-cabinet'), JSON.stringify(r.comptes));
  assert.equal(r.compteurs.egaux_centime, 5); assert.equal(r.compteurs.prouves, 0); assert.equal(r.compteurs.a_prouver, 0);
  assert.ok(!r.comptes.some((/** @type {any} */ c) => c.statut === 'prouve' || c.statut === 'egal-centime'));
  assert.ok(CFG.ouverture.raisons['lu-cabinet'].length > 20);
});

test('A-57 : FEC et bilan déposé de l\'an dernier lus tous les deux : comptes au centime ET cases à l\'euro', () => {
  const r = aNouveauxLmnp({ ...base, fec: AN_OK, fecPrec: FEC_PREC, pagePrec: PAGE });
  assert.equal(r.source, 'fec-precedent'); assert.deepEqual(r.juges, ['fec-precedent', 'liasse-precedente']);
  const cs = Object.fromEntries(r.cases.map((/** @type {any} */ c) => [c.case, c]));
  for (const k of ['028', '030', '120', '136', '156']) assert.deepEqual([cs[k].statut, cs[k].raison], ['egal-euro', 'lu-cabinet'], k);
  assert.equal(r.compteurs.cases_egales, 5); assert.equal(r.compteurs.juges_par_case, 0);
  assert.ok(r.comptes.every((/** @type {any} */ c) => c.statut === 'lu-cabinet'));
  assert.equal(r.statut, 'lu-cabinet', 'cases égales à l\'euro : le centime du FEC garde « lu-cabinet »');
  assert.equal(ouverturePrise(r, AN, CFG.acquisitions).prouve, true); assert.equal(ouverturePrise(r, AN, CFG.acquisitions).tolerance, 0);
});

test('A-57 (bloquant) : FEC de l\'an dernier égal mais case du bilan déposé différente = écart listé', () => {
  const autre = complet(page2033A({ brut: '1 000', amort: '400', net: '600', capital: '300', resultat: '(50)', total1: '250', emprunts: '351', fourn: '', total3: '351', total: '601' })); // inventé
  const r = aNouveauxLmnp({ ...base, fec: AN_OK, fecPrec: FEC_PREC, pagePrec: autre });
  const c = r.cases.find((/** @type {any} */ x) => x.case === '156');
  assert.equal(c.statut, 'ecart'); assert.equal(c.raison, 'ecart-montant');
  assert.equal(r.statut, 'ecart'); assert.ok(r.ecarts.some((/** @type {any} */ e) => e.case === '156'));
  assert.equal(ouverturePrise(r, AN, CFG.acquisitions).prouve, false);
});

test('A-57 : compte de trésorerie (classe 5) égal au FEC du cabinet = « à prouver » (juge = banque, non codé) ; différent = écart', () => {
  const fec = [...AN_OK.filter((l) => l.compte !== '108000'), fecL('AN', '512000', 700, 0), fecL('AN', '108000', 0, 30700)]; // inventé
  const prec = [...FEC_PREC.filter((f) => f.compte_fec !== '108000'), fait('512000', 700, 0), fait('108000', 0, 30700)]; // inventé
  const r = aNouveauxLmnp({ ...base, fec, fecPrec: prec });
  const t = r.comptes.find((/** @type {any} */ x) => x.compte === '512000');
  assert.deepEqual([t.statut, t.raison], ['a-prouver', 'tresorerie-sans-banque']);
  assert.equal(r.statut, 'a-prouver'); assert.equal(r.compteurs.a_prouver, 1); assert.equal(r.compteurs.egaux_centime, 5);
  const e = aNouveauxLmnp({ ...base, fec, fecPrec: prec.map((f) => (f.compte_fec === '512000' ? fait('512000', 701, 0) : f.compte_fec === '108000' ? fait('108000', 0, 30701) : f)) }); // inventé
  assert.equal(e.comptes.find((/** @type {any} */ x) => x.compte === '512000').statut, 'ecart');
  // sans juge du tout : toujours à prouver, raison bilan-precedent-non-lu
  const s = aNouveauxLmnp({ ...base, fec, fecPrec: null, pagePrec: null });
  assert.ok(s.comptes.every((/** @type {any} */ x) => x.statut === 'a-prouver'));
});

test('A-57 : sans FEC de l\'an dernier, la liasse seule reste « egal-euro » (cases raison « lu-cabinet », comptes centime-non-prouvable)', () => {
  const r = aNouveauxLmnp({ ...base, fec: AN_OK, fecPrec: null, pagePrec: PAGE });
  assert.equal(r.source, 'liasse-precedente'); assert.deepEqual(r.juges, ['liasse-precedente']);
  assert.equal(r.statut, 'egal-euro');
  assert.ok(r.cases.every((/** @type {any} */ c) => c.statut === 'egal-euro' && c.raison === 'lu-cabinet'));
  assert.ok(r.comptes.every((/** @type {any} */ c) => c.statut === 'egal-euro' && c.raison === 'centime-non-prouvable'));
  assert.equal(ouverturePrise(r, AN, CFG.acquisitions).tolerance, 100);
});

test('A-57 : config : « lu-cabinet » remplace « prouve » dans les statuts acceptés par les acquisitions ; version ouverture-8', () => {
  assert.equal(CFG.ouverture.version, 'ouverture-8');
  assert.deepEqual(CFG.acquisitions.ouverture_prouvee.statuts, { 'lu-cabinet': 0, 'egal-euro': 100 });
  assert.ok(CFG.ouverture.raisons['tresorerie-sans-banque'].length > 20);
  const src = readFileSync('compta/preuves/a-nouveaux.js', 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/'prouve'|'egal-centime'/.test(src), 'aucun statut « prouve » ni « egal-centime » produit par le FEC du cabinet');
});

// écrit APRÈS le code (branche liasse seule de la trésorerie, couverte en plus) : vu vert seulement
test('A-57 : liasse seule : compte de classe 5 dans une case égale = « à prouver » (tresorerie-sans-banque), jamais « egal-euro »', () => {
  const fec = [...AN_OK.filter((l) => l.compte !== '108000'), fecL('AN', '512000', 700, 0), fecL('AN', '108000', 0, 30700)]; // inventé
  const page = complet(page2033A({ brut: '1 000', amort: '400', net: '600', capital: '307', resultat: '(50)', total1: '257', emprunts: '350', fourn: '', total3: '350', total: '607', dispo: '7' })); // inventé
  const r = aNouveauxLmnp({ ...base, fec, fecPrec: null, pagePrec: page });
  const t = r.comptes.find((/** @type {any} */ x) => x.compte === '512000');
  assert.deepEqual([t.statut, t.raison, t.case], ['a-prouver', 'tresorerie-sans-banque', '084'], JSON.stringify(r.cases));
  assert.notEqual(r.statut, 'egal-euro');
});
