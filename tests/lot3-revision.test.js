// Lot 3 de l'audit « outil pro » (17/12/2026, écarts A14 et A15, D422) : révision comme un expert-comptable, écrite AVANT le code (D65).
// Règles (PCG, art. 112-1 et liste des comptes ; CGI ann. II art. 242 nonies A pour la numérotation des factures) :
// - comptes d'attente (471 à 475) : soldés, sinon l'opération n'est pas classée ;
// - sens anormal : fournisseur (40) débiteur, client (41) créditeur, charge (6) créditrice, produit (7) débiteur, amortissement ou
//   dépréciation (28, 29, 39, 49) débiteur, caisse (53) créditrice ; sauf comptes à sens inversé par nature (609, 619, 629, 709,
//   603, 713) ;
// - factures émises : numérotation continue, sans trou ni doublon (un trou = vente peut-être oubliée).
// Toute anomalie = « à vérifier » dite ; le résultat de la société n'est alors jamais « sûr » (D420 : état « incomplet »).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { revisionSociete } from '../api/_revision.js';
import { comptaTenue } from '../api/_ecritures.js';
import { etatPhoto } from '../api/_chiffres_prets.js';
import { donnee, nomsDonnees, testDonnees } from './donnees-lues.js';
const testD = testDonnees('releves-fci-2026/');

const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit = 0) => ({ compte, debit, credit, journal: 'BQ' });
const codes = (/** @type {any} */ r) => r.map((x) => x.code).sort();

test('D422 : compte d’attente 471 non soldé = anomalie ; soldé = rien', () => {
  assert.deepEqual(codes(revisionSociete({ an: 2026, lignes: [L('471000', 5000), L('512001', 0, 5000)] })), ['attente']);
  assert.deepEqual(revisionSociete({ an: 2026, lignes: [L('471000', 5000), L('471000', 0, 5000)] }), []);
});

test('D422 : sens anormal (40 débiteur, 41 créditeur, 6 créditeur, 7 débiteur, 28 débiteur, 53 créditeur) ; sens inversé par nature ignoré', () => {
  const r = revisionSociete({ an: 2026, lignes: [L('401000', 300), L('411000', 0, 200), L('622600', 0, 100), L('706000', 50), L('281830', 10), L('530000', 0, 5), L('512001', 0, 0)] });
  assert.deepEqual(r.filter((x) => x.code === 'sens').map((x) => x.compte).sort(), ['281830', '401000', '411000', '530000', '622600', '706000']);
  assert.deepEqual(revisionSociete({ an: 2026, lignes: [L('609000', 0, 100), L('709000', 100), L('603000', 0, 40), L('713000', 40), L('401000', 0, 300), L('411000', 200), L('622600', 100), L('706000', 0, 50)] }), []);
  assert.ok(r.every((x) => x.texte && x.detail && !/\d+,\d{2}/.test(x.texte)), 'texte sans montant ; montant seulement dans le détail');
});

test('D422 : estimations de l’appli (journal EST) hors révision, comme hors résultat', () => {
  assert.deepEqual(revisionSociete({ an: 2026, lignes: [{ compte: '471000', debit: 100, credit: 0, journal: 'EST' }] }), []);
});

test('D422 : factures émises : trou ou doublon dans la suite = anomalie ; suite continue = rien', () => {
  const v = (/** @type {string[]} */ n) => n.map((numero, i) => ({ numero, date: `2026-0${i + 1}-10` }));
  assert.deepEqual(revisionSociete({ an: 2026, lignes: [], ventes: v(['268', '269', '270']) }), []);
  const trou = revisionSociete({ an: 2026, lignes: [], ventes: v(['268', '270']) });
  assert.deepEqual(codes(trou), ['suite']); assert.match(trou[0].texte, /269/);
  assert.deepEqual(codes(revisionSociete({ an: 2026, lignes: [], ventes: v(['268', '268']) })), ['doublon']);
  assert.deepEqual(codes(revisionSociete({ an: 2026, lignes: [], ventes: [{ numero: 'sans numéro', date: '2026-01-01' }] })), ['numero']);
});

test('D422 : anomalie de révision = résultat de la société « incomplet » (jamais sûr ni seulement provisoire)', () => {
  const base = { type: 'societeIS', an: 2026, close: false, tresorerie: { total: { complet: true }, alertes: [], controle: { egal: true } }, resultat: { resultat: 5, aVerifier: [] } };
  assert.equal(etatPhoto('fci', base).etats.resultat, 'provisoire');
  const r = etatPhoto('fci', { ...base, revision: [{ code: 'attente', compte: '471000', texte: 'Compte d’attente 471000 non soldé', detail: 'x' }] });
  assert.equal(r.etats.resultat, 'incomplet');
  assert.ok(r.raisons.some((x) => /471000/.test(x)));
  assert.equal(etatPhoto('fci', { ...base, close: true, revision: [{ code: 'sens', compte: '401000', texte: 'x', detail: 'y' }] }).etats.resultat, 'incomplet');
});

testD('D422 : comptaTenue rend les factures émises lues de l’année (numéro, date) pour la révision', async () => {
  const DOS = 'releves-fci-2026/';
  const lit = (/** @type {RegExp} */ re) => nomsDonnees(DOS).filter((n) => re.test(n)).sort().map((n) => ({ nom: n, texte: donnee(DOS + n, 'utf8') }));
  const t = await comptaTenue('fci', 2026, { releves: { '512001': lit(/^2026-/) } });
  assert.ok(Array.isArray(t.ventesEmises), 'liste rendue (vide sans pièces lues)');
});

test('D422 : compte touché seulement par l’extourne de l’an dernier : dit comme tel (facture attendue non lue)', () => {
  const r = revisionSociete({ an: 2026, lignes: [{ compte: '622601', debit: 0, credit: 105700, journal: 'EXT' }] });
  assert.equal(r.length, 1); assert.match(r[0].detail, /extourne/);
});

testD('D422 : vrais relevés FCI 2026 : révision figée (3 comptes touchés seulement par l’extourne 2025) ; tout changement = rouge', async () => {
  const { parseFEC } = await import('../api/_fec.js');
  const DOS = 'releves-fci-2026/';
  const lit = (/** @type {RegExp} */ re) => nomsDonnees(DOS).filter((n) => re.test(n)).sort().map((n) => ({ nom: n, texte: donnee(DOS + n, 'utf8') }));
  const t = await comptaTenue('fci', 2026, { releves: { '512001': lit(/^2026-/), '512200': lit(/^excedent-/), '512300': lit(/^titres-/) } });
  const r = revisionSociete({ an: 2026, lignes: parseFEC(t.texte, { details: true }).detail || [], ventes: t.ventesEmises });
  // relevé le 17/12/2026 : FNP 2025 (honoraires 622601, greffe 622700) et intérêts de comptes courants à recevoir (763800) extournés
  // au 01/01/2026, sans facture ni encaissement lu ensuite sur ces comptes
  assert.deepEqual(r.map((x) => `${x.code}:${x.compte}`), ['sens:622601', 'sens:622700', 'sens:763800']);
  assert.ok(r.every((x) => /extourne/.test(x.detail)));
});

test('D422 relecture : 409 (avances), 419 (avoirs à établir) et 699 jamais « sens anormal »', () => {
  assert.deepEqual(revisionSociete({ an: 2026, lignes: [L('409100', 500), L('419800', 0, 172800), L('699500', 0, 100)] }), []);
});

test('D422 relecture : le journal public du robot ne porte ni texte de raison ni corps de réponse (D104)', () => {
  const y = readFileSync(new URL('../.github/workflows/chiffres-prets.yml', import.meta.url), 'utf8');
  assert.ok(!/raisons\[\]/.test(y), 'texte des raisons jamais imprimé');
  assert.ok(!/head -c/.test(y), 'corps de réponse jamais imprimé');
});
