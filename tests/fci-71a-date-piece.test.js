// Lot FCI-71a (étape 71, 24/12/2026) : date de pièce LUE des ventes (facture émise), des frais sur titres (ligne de l'historique du
// compte-titres) et des plus-values (relevé des cessions), gardée au rangement du jeu journal-<e> et comptée par la forme du FEC.
// Un test au moins par cas et par panne de docs/lancements/LOT-FCI-71a.json. Données inventées (clients, comptes, montants, dates).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { ecrituresRangees } from '../api/_compta_journal_entite.js';
import { formeFec } from '../compta/preuves/forme-fec.js';
import { VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';

const AN = 2030, COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const T = '511111', FA = '627100', PA = '767999';
const V = { journal: 'VE', journal_tva: 'OD', regles: ['ve'], client: '411000', tva_attente: '445863', tva_collectee: '445712', produits: { CALPHA: '706001' } };
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { bt: '512300' }, journaux: { bt: { code: 'BQ3' } }, contreparties: { tit: T, ve: '411000' },
  aux_libelle: { regles: ['ve'], obligatoire: true, alias: { 'ALPHA SOFT': 'CALPHA' } }, ventes: V,
  od: { inventaire: { journal: 'OD', titres: { compte: T, frais: FA, banque: 'bt', plusValue: PA } } } };
const GL = { totaux: { 706001: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS ALPHA SOFT' } }, a_prouver: [] };
const fac = (numero, o = {}) => ({ cle: `doc:${numero}`, numero, date: `${AN}-03-31`, client: 'ALPHA SOFT SAS', ttc: 1200, ht: 1000, tva: 200, aProuver: null, ...o }); // inventé
const ligne = (id, date, montant, preuve, regle = 'tit') => [id, 'bt', date, montant, 'L', regle, 'piece', 14, 'reliee', null, null, preuve];
const BQ = [ligne('l1', `${AN}-03-02`, -100200, 'o1 doc:t'), ligne('l2', `${AN}-04-02`, 109700, 'o2 doc:t')]; // inventé
const TA = { lu: true, cles: ['o1', 'o2'], autresFrais: 0, operations: [{ cle: 'o1', date: `${AN}-03-02`, frais: 200 }, { cle: 'o2', date: `${AN}-04-02`, frais: 300 }] }; // inventé
const PAIRE = { date: `${AN}-04-02`, cession: 'c1', vente: 'o2', achat: 'o1', montant: 10000 }; // inventé
const inv = (ta = TA, paires = [PAIRE]) => ({ version_code: VERSION_INVENTAIRE, pieces: [], titresAppli: ta, plusValueAppli: { lu: true, paires } });
const jr = ({ factures = [fac('101')], ta = TA, paires = [PAIRE], lignes = BQ } = {}) => journalEntite({ an: AN, cfg: CFG, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null,
  suivants: [], fiches: [], dat: null, gl: GL, ventes: { lu: true, factures, manques: [] }, inventaire: inv(ta, paires) });
const de = (r, debut) => r.journal.ecritures.filter((x) => String(x.source).startsWith(debut));
const forme = (ecritures) => formeFec({ an: AN, journal: { ecritures }, cfg: CFG, communs: {}, fecAvant: [], siren: '000000000' });
const n = (es) => es.reduce((s, x) => s + x.lignes.length, 0);

test('cas 1, 2 et 3 : vente, frais sur titres et plus-value portent la date LUE de leur pièce, gardée au rangement', () => {
  const r = jr(), ve = de(r, 'vente-'), ti = de(r, 'titres-'), pv = de(r, 'plus-value-');
  assert.deepEqual(ve.map((x) => x.pieceDate), [`${AN}-03-31`]);
  assert.deepEqual(ti.map((x) => x.pieceDate), [`${AN}-03-02`, `${AN}-04-02`]);
  assert.deepEqual(pv.map((x) => x.pieceDate), [`${AN}-04-02`]);
  const rangees = ecrituresRangees(r.journal.ecritures);
  for (const x of rangees.filter((y) => /^(vente|titres|plus-value)-/.test(String(y.source)))) assert.equal(x.pieceDate, x.date, x.source);
});

test('chaîne complète : journal → rangement → forme : ces trois sources en « date-piece-lue », les autres restent « date-piece-non-rangee »', () => {
  const r = jr(), rangees = ecrituresRangees(r.journal.ecritures), f = forme(rangees);
  const lues = n(rangees.filter((y) => /^(vente|titres|plus-value)-/.test(String(y.source))));
  const autres = n(rangees.filter((y) => y.origine !== 'banque' && y.origine !== 'ouverture' && !/^(vente|titres|plus-value)-/.test(String(y.source))));
  assert.ok(lues >= 9, String(lues));
  assert.equal(f.dits['date-piece-lue'], lues);
  assert.equal(f.erreurs['date-piece-non-rangee'] || 0, autres);
});

test('cas 4 : facture sans date certaine ou à prouver : aucune écriture, aucune date de pièce inventée', () => {
  const r = jr({ factures: [fac('102', { date: null, annee: AN }), fac('103', { aProuver: 'facture émise : avoir (inventé)' })] });
  assert.equal(de(r, 'vente-').length, 0);
});

test('cas 5 : opération de titres ou cession hors de l\'exercice : écartée avant la forme, aucune date de pièce', () => {
  const ta = { ...TA, operations: [{ cle: 'o1', date: `${AN - 1}-12-30`, frais: 200 }] }, paires = [{ ...PAIRE, date: `${AN + 1}-01-02` }]; // inventé
  const r = jr({ ta, paires });
  assert.ok(!r.journal.ecritures.some((x) => x.pieceDate && !String(x.pieceDate).startsWith(String(AN))));
  assert.equal(de(r, 'titres-').length + de(r, 'plus-value-').length, 0);
});

test('cas 6 : écriture sans date de pièce rangée SANS le champ (jamais pieceDate: null) : contenu inchangé', () => {
  const sans = { journal: 'OD', num: 'OD-000001', date: `${AN}-12-31`, piece: 'X', lib: 'L', source: 'extourne-x', origine: 'od', lignes: [{ compte: '627000', aux: null, debit: 5, credit: 0, statut: 'prouve' }] }; // inventé
  const [x] = ecrituresRangees([sans]);
  assert.equal(Object.hasOwn(x, 'pieceDate'), false);
  assert.deepEqual(Object.keys(x), ['journal', 'num', 'date', 'piece', 'lib', 'source', 'origine', 'lignes']);
  assert.equal(forme([x]).erreurs['date-piece-non-rangee'], 1);
});

test('cas 7 : date de pièce au format invalide : alerte « date-piece-illisible », jamais réparée', () => {
  const e = { journal: 'VE', num: 'VE-000001', date: `${AN}-02-28`, pieceDate: `${AN}-02-30`, piece: '1', lib: 'L', source: 'vente-1', origine: 'od', lignes: [{ compte: '411000', aux: null, debit: 5, credit: 0, statut: 'prouve' }, { compte: '706001', aux: null, debit: 0, credit: 5, statut: 'prouve' }] }; // inventé
  const [x] = ecrituresRangees([e]);
  assert.equal(x.pieceDate, `${AN}-02-30`);
  assert.equal(forme([x]).alertes['date-piece-illisible'], 2);
});

// Lot FCI-71j : pieceManque gardé dans le jeu seulement s'il est rempli (jamais « pieceManque: null »)
test('71j-7 : ecrituresRangees garde pieceManque rempli, n\'ajoute rien sinon', () => {
  const x = { journal: 'OD', num: 'OD-0001', date: '2029-01-05', piece: 'P', lib: 'L', source: 's', origine: 'od', lignes: [{ compte: '512000', aux: null, debit: 1, credit: 0, statut: 'prouve' }] }; // inventé
  const [a, b] = ecrituresRangees([x, { ...x, pieceManque: { cas: 'lecture-ia', papier: 'p' } }]);
  assert.ok(!('pieceManque' in a)); assert.deepEqual(b.pieceManque, { cas: 'lecture-ia', papier: 'p' });
});
