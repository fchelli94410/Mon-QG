// Lot FCI-78-achats-1 (29/12/2026, fiche docs/lancements/LOT-FCI-78-achats-1.json, avis avant code « pro » : M1 à M6, F1) : journal
// des achats (AC) d'une société depuis les factures d'achat lues en base (compta/faits/achats-journal.js, chargeur
// api/_compta_achats_journal.js), branché dans compta/faits/journal-entite.js (journal-9 ; lot FCI-78-achats-2 : journal-14, fiche
// docs/lancements/LOT-FCI-78-achats-2.json : 401 et TVA en attente « prouvé » seulement si la facture est payée ET reliée au centime). Un test par cas de la fiche et par panne.
// Données INVENTÉES (aucun nom, n° ni montant réel) : chaque valeur ci-dessous est // inventé, sauf la config réelle lue telle quelle.
// Rouge test par test : les nouveaux exports sont lus par leur présence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import * as M from '../compta/faits/achats-journal.js';
import * as CA3 from '../compta/faits/ca3-entite.js';
import * as JE from '../compta/faits/journal-entite.js';
import * as API from '../api/_compta_achats_journal.js';
import { VERSION_JOURNAL } from '../compta/faits/journal.js';
import { empreinteTva } from '../compta/faits/achats-entite.js';

const req = createRequire(import.meta.url);
const fn = (/** @type {any} */ m, /** @type {string} */ n) => { assert.equal(typeof m[n], 'function', `export ${n} absent`); return m[n]; };
const cst = (/** @type {any} */ m, /** @type {string} */ n) => { assert.ok(m[n] !== undefined, `export ${n} absent`); return m[n]; };

const AN = 2030; // inventé
const TVA1 = 'FR00999999991', TVA2 = 'FR00999999992', TVA3 = 'FR00999999993'; // inventé
const FOURNISSEURS = [{ id: 'f-conseil', tva_sha256: empreinteTva(TVA1), nature: 'services', nature_source: `doc:${'1'.repeat(64)}:v page 1` }, // inventé
  { id: 'f-portage', tva_sha256: empreinteTva(TVA2), nature: 'services', nature_source: `doc:${'2'.repeat(64)}:v page 1` }]; // inventé
const A = { journal: 'AC', journal_tva: 'OD', fournisseur: '401000', tva_attente: '445880', tva_deductible: '445660', regle: 'regle-achats-inventee', // inventé
  tiers: { 'f-conseil': { alias: 'ALPHA', charges: { '\\bconseil\\b': '622600', '\\bgreffe\\b': '622700' } }, 'f-portage': { alias: 'BETA', charges: { '\\bportage\\b': '604000' } } } }; // inventé
const ALIAS = { ALPHA: 'FALPHA', BETA: 'FBETA' }; // inventé
const PRO = [{ id: 'regle-achats-inventee', verdict: 'pro' }]; // inventé
let n = 0;
/** facture lue (forme du chargeur) */
const fac = (/** @type {any} */ o = {}) => { n++; const cle = o.cle || `fait:facture-recue:${String(n).padStart(64, 'a')}:o0:facture-recue-v1`; // inventé
  return { cle, doc: `doc:${String(n).padStart(64, 'a')}:facture-recue-v1`, numero: `X${100000 + n}`, date: `${AN}-03-10`, fournisseurTva: TVA1, ht: 10000, tva: 2000, ttc: 12000, etiquette: 'facture', mention: 'encaissements',
    raisons: [], copie: false, autreExercice: false, lignes: [{ libelle: 'Mission de conseil', ht: 10000, au: null }], ...o }; }; // inventé
const jeu = (/** @type {any[]} */ factures, o = {}) => ({ lu: true, complet: true, raison: null, cle: `jeu:documents-x-achats:${AN}:${'c'.repeat(64)}`, familles: [15], fournisseurs: FOURNISSEURS, factures, ...o }); // inventé
/** ligne de banque d'un débit fournisseur (forme du journal, après options), gardée par la garde à la source */
const ligne = (/** @type {string} */ id, /** @type {any[]} */ fs, o = {}) => ({ id, compte: 'k0', date: `${AN}-04-15`, montant: -fs.reduce((s, f) => s + f.ttc, 0), libelle: 'VIR ALPHA', regle: 'r-fourn', famille: 15, // inventé
  statut: 'a-prouver', raison: JE.RAISON_ACHAT_SANS_AC, preuve: fs.map((f) => f.cle).join(' '), aux: 'FALPHA', ...o });
const garde = (/** @type {any[]} */ ls) => new Map(ls.filter((l) => l.raison === JE.RAISON_ACHAT_SANS_AC).map((l) => [String(l.id), { statut: 'reliee', raison: 'raison du classement inventée' }])); // inventé
const run = (/** @type {any} */ o) => fn(M, 'ecrituresAchats')({ an: AN, A, alias: ALIAS, choix: PRO, od: [], aDeduire: CA3.achatRefus, gardees: garde(o.lignes || []), lignes: [], raisonGarde: JE.RAISON_ACHAT_SANS_AC,
  contre: (/** @type {any} */ l) => (l.regle === 'r-fourn' ? '401000' : '471000'), ...o });
/** écriture du chemin fnp-tva (forme de compta/faits/fnp-tva.js) : 408 soldé, TVA au compte d'attente du 408, 401 du fournisseur au TTC */
const fnp = (/** @type {any} */ f, o = {}) => ({ journal: 'AC', date: f.date, piece: f.numero, source: `fnp-tva-${f.numero}`, statut: 'a-prouver', // inventé
  lignes: [{ compte: '408100', debit: f.ttc - 1500, credit: 0 }, { compte: '445860', debit: 1500, credit: 0 }, { compte: '401000', aux: 'FALPHA', debit: 0, credit: f.ttc, lettrage: f.numero }], ...o }); // inventé
const ac = (/** @type {any} */ r) => r.od.filter((/** @type {any} */ x) => x.journal === 'AC');
const tv = (/** @type {any} */ r) => r.od.filter((/** @type {any} */ x) => x.journal === 'OD');
const eq = (/** @type {any} */ x) => { const d = x.lignes.reduce((s, /** @type {any} */ y) => s + (y.debit || 0), 0), c = x.lignes.reduce((s, /** @type {any} */ y) => s + (y.credit || 0), 0); return d === c; };

test('78A-0 exports, version journal-14, règle de déduction exportée', () => {
  fn(M, 'ecrituresAchats'); fn(M, 'controlerReglageAchats'); cst(M, 'RAISONS_AC'); fn(CA3, 'achatRefus'); fn(API, 'achatsJournal');
  fn(M, 'raisonNonLevee'); fn(M, 'raisonPlusieurs'); cst(M, 'SOURCE_AC'); fn(JE, 'achatsPayes'); // lot FCI-78-achats-2
  assert.ok(['journal-14', 'journal-15', 'journal-16', 'journal-17'].includes(VERSION_JOURNAL)); // lot FCI-78-ca3od-2 : journal-15 ; lot FCI-164-controle-1 : journal-16 ; lot FCI-78-titres-garde-1 : journal-17
});

test('78A-1 facture de services payée plus tard par un seul virement du même montant, relié au classement : 401 et TVA en attente « prouvé » parce que la facture est payée et reliée au centime', () => {
  const f = fac(), l = ligne('b1', [f]);
  const r = run({ achats: jeu([f]), lignes: [l] });
  const [x] = ac(r);
  assert.equal(ac(r).length, 1);
  assert.equal(x.date, f.date); assert.equal(x.pieceDate, f.date); assert.equal(x.piece, f.numero); assert.ok(eq(x));
  assert.deepEqual(x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.aux || null]), [['622600', 10000, 0, null], ['445880', 2000, 0, null], ['401000', 0, 12000, 'FALPHA']]);
  const charge = x.lignes.find((/** @type {any} */ y) => y.compte === '622600'), tva = x.lignes.find((/** @type {any} */ y) => y.compte === '445880'), four = x.lignes.find((/** @type {any} */ y) => y.compte === '401000');
  assert.deepEqual([charge.debit, tva.debit, four.credit, four.aux], [10000, 2000, 12000, 'FALPHA']);
  assert.equal(charge.statut, 'a-prouver'); assert.equal(charge.raison, M.RAISONS_AC.charge);
  assert.equal(charge.raison, 'à prouver : compte choisi comme le cabinet, règle de classement non jugée');
  assert.equal(tva.statut, 'prouve'); assert.equal(four.statut, 'prouve'); assert.equal(four.preuve, f.cle);
  assert.equal(tva.raison, null); assert.equal(four.raison, null); // lot FCI-78-achats-2 : statut posé après la boucle des lignes de banque, facture seule payée par la ligne levée
  assert.ok(r.levees.has('b1'));
  const [o] = tv(r);
  assert.equal(tv(r).length, 1); assert.equal(o.date, l.date); assert.ok(eq(o));
  assert.deepEqual(o.lignes.map((/** @type {any} */ y) => [y.compte, y.debit || 0, y.credit || 0]), [['445660', 2000, 0], ['445880', 0, 2000]]);
  assert.ok(o.lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver' && y.raison === M.RAISONS_AC.cgi));
  assert.equal(r.controle.reglees, 1); assert.equal(r.controle.tva_viree, 1); assert.equal(r.controle.ecrites, 1);
});

test('78A-1b règle comptable sans verdict « pro » : TVA en attente et 401 « à prouver » avec la raison de la règle', () => {
  const f = fac(), r = run({ achats: jeu([f]), lignes: [ligne('b1', [f])], choix: [{ id: 'regle-achats-inventee', verdict: '' }] });
  const [x] = ac(r);
  for (const c of ['445880', '401000']) { const y = x.lignes.find((/** @type {any} */ z) => z.compte === c); assert.equal(y.statut, 'a-prouver'); assert.match(y.raison, /regle-achats-inventee en attente/); }
  assert.ok(r.levees.has('b1'), 'la ligne de banque est levée : la facture est écrite');
});

test('78A-2 un seul virement qui paie plusieurs factures : une AC par facture, ligne levée seulement si toutes sont écrites, une TVA virée par facture', () => {
  const f1 = fac({ date: `${AN}-01-10` }), f2 = fac({ date: `${AN}-02-10`, ht: 5000, tva: 1000, ttc: 6000, lignes: [{ libelle: 'Mission de conseil', ht: 5000, au: null }] }); // inventé
  const r = run({ achats: jeu([f1, f2]), lignes: [ligne('b2', [f1, f2])] });
  assert.equal(ac(r).length, 2); assert.deepEqual(ac(r).map((/** @type {any} */ x) => x.date).sort(), [f1.date, f2.date]);
  assert.ok(r.levees.has('b2')); assert.equal(tv(r).length, 2); assert.ok(tv(r).every((/** @type {any} */ x) => x.date === `${AN}-04-15`));
  // lot FCI-78-achats-2 : une ligne pour plusieurs factures ne prouve aucune d'elles seule au centime (condition d'entite-achat-paye-1)
  for (const x of ac(r)) for (const c of ['445880', '401000']) { const y = x.lignes.find((/** @type {any} */ z) => z.compte === c); assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, M.raisonPlusieurs('b2')); }
  assert.equal(M.raisonPlusieurs('b2'), 'paiement relié par la ligne de banque b2 pour plusieurs factures : aucun paiement de cette seule facture au centime');
  const f3 = fac(), f4 = fac({ raisons: ['facture reçue : taux de TVA absent'] }); // inventé
  const r2 = run({ achats: jeu([f3, f4]), lignes: [ligne('b3', [f3, f4])] });
  assert.equal(ac(r2).length, 1); assert.ok(!r2.levees.has('b3')); assert.equal(tv(r2).length, 0);
  for (const c of ['445880', '401000']) { const y = ac(r2)[0].lignes.find((/** @type {any} */ z) => z.compte === c); assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, M.raisonNonLevee('b3')); } // lot FCI-78-achats-2 (M3)
});

test('78A-3 facture à plusieurs lignes imprimées vers des comptes différents ; ligne sans motif ou à deux motifs : aucune écriture', () => {
  const f = fac({ lignes: [{ libelle: 'Mission de conseil', ht: 7000, au: null }, { libelle: 'Frais de greffe', ht: 3000, au: null }] }); // inventé
  const r = run({ achats: jeu([f]) });
  const ch = ac(r)[0].lignes.filter((/** @type {any} */ y) => y.compte.startsWith('6'));
  assert.deepEqual(ch.map((/** @type {any} */ y) => [y.compte, y.debit, y.statut]), [['622600', 7000, 'a-prouver'], ['622700', 3000, 'a-prouver']]);
  for (const lib of ['Autre chose', 'Conseil et greffe']) { // inventé
    const g = fac({ lignes: [{ libelle: lib, ht: 10000, au: null }] }), x = run({ achats: jeu([g]) });
    assert.equal(ac(x).length, 0); assert.ok(x.statuts.some((/** @type {any} */ s) => s.statut === 'a-prouver' && s.raison.includes(M.RAISONS_AC.motif)));
  }
});

test('78A-4 facture d\'une facture à recevoir de l\'ouverture extournée : écrite en entier, charge « à prouver » ; déjà écrite par fnp-tva : sautée', () => {
  const f = fac({ lignes: [{ libelle: 'Mission de conseil clôturant au 31/12', ht: 10000, au: `${AN - 1}-12-31` }] }); // inventé
  const r = run({ achats: jeu([f]) });
  const ch = ac(r)[0].lignes.find((/** @type {any} */ y) => y.compte === '622600');
  assert.equal(ch.statut, 'a-prouver'); assert.ok(ch.raison.includes(M.RAISONS_AC.avant), ch.raison);
  const l = ligne('b4', [f]);
  const r2 = run({ achats: jeu([f]), lignes: [l], od: [fnp(f)] });
  assert.equal(ac(r2).length, 0, 'jamais deux écritures'); assert.ok(r2.levees.has('b4'), 'facture écrite par le chemin fnp-tva : ligne levée');
});

test('78A-5 virement dont le libellé cite une autre facture : factures écrites, ligne à prouver, TVA en attente', () => {
  const f1 = fac(), f2 = fac(); // inventé
  const l = { ...ligne('b5', [f1]), statut: 'a-prouver', raison: 'achat : n° cité différent (inventé)', preuve: null };
  const r = run({ achats: jeu([f1, f2]), lignes: [l] });
  assert.equal(ac(r).length, 2); assert.ok(!r.levees.has('b5')); assert.equal(tv(r).length, 0);
  assert.ok(r.statuts.some((/** @type {any} */ s) => s.raison === M.RAISONS_AC.tvaAttente));
  for (const x of ac(r)) for (const c of ['445880', '401000']) { const y = x.lignes.find((/** @type {any} */ z) => z.compte === c); assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, M.RAISONS_AC.sansPaiement); } // lot FCI-78-achats-2
});

test('78A-6 facture de fin d\'année payée l\'année suivante : écrite, 401 créditeur, dette à prouver si un débit du même fournisseur reste à prouver', () => {
  const f = fac({ date: `${AN}-12-09` }); // inventé
  const autre = { ...ligne('b6', [f]), statut: 'a-prouver', raison: 'achat : aucune facture candidate (inventé)', preuve: null, date: `${AN}-01-20` };
  const r = run({ achats: jeu([f]), lignes: [autre] });
  assert.equal(ac(r).length, 1); assert.equal(r.controle.dettes, 1);
  for (const c of ['445880', '401000']) { const y = ac(r)[0].lignes.find((/** @type {any} */ z) => z.compte === c); assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, 'aucun paiement relié dans l\'exercice'); } // lot FCI-78-achats-2 : jamais « non payée »
  assert.ok(r.statuts.some((/** @type {any} */ s) => s.raison === M.RAISONS_AC.dette && s.comptes.includes('401000')));
  assert.ok(r.statuts.some((/** @type {any} */ s) => s.raison === M.RAISONS_AC.tvaAttente));
  const r2 = run({ achats: jeu([fac({ date: `${AN}-12-09` })]), lignes: [] });
  assert.equal(r2.controle.dettes, 1); assert.ok(!r2.statuts.some((/** @type {any} */ s) => s.raison === M.RAISONS_AC.dette));
});

test('78A-7 facture de l\'exercice précédent payée dans l\'exercice : aucune AC, ligne à prouver', () => {
  const f = fac({ date: `${AN - 1}-11-20` }), l = { ...ligne('b7', [f]), statut: 'a-prouver', raison: 'achat : aucune facture candidate (inventé)', preuve: null }; // inventé
  const r = run({ achats: jeu([f]), lignes: [l] });
  assert.equal(ac(r).length, 0); assert.ok(!r.levees.has('b7'));
});

test('78A-8 avoir rangé avec les factures : aucune écriture pour l\'avoir, la facture du même fournisseur et du même total devient à prouver', () => {
  const f = fac(), av = fac({ etiquette: 'avoir', ht: -10000, tva: -2000, ttc: -12000, raisons: ['facture reçue : avoir ou montant négatif (écriture non prévue)'], lignes: [{ libelle: 'Mission de conseil', ht: -10000, au: null }] }); // inventé
  const r = run({ achats: jeu([f, av]), lignes: [ligne('b8', [f])] });
  assert.equal(ac(r).length, 1); assert.equal(ac(r)[0].piece, f.numero);
  assert.ok(ac(r)[0].lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver'));
  assert.ok(!r.levees.has('b8'), 'facture peut-être annulée : la ligne reste gardée');
  assert.ok(r.statuts.some((/** @type {any} */ s) => s.raison.includes(M.RAISONS_AC.avoir)));
});

test('78A-9 facture sans TVA : écriture sans jambe de TVA, rien à virer', () => {
  const f = fac({ tva: 0, ttc: 10000 }), r = run({ achats: jeu([f]), lignes: [ligne('b9', [f])] }); // inventé
  assert.ok(!ac(r)[0].lignes.some((/** @type {any} */ y) => y.compte === '445880')); assert.ok(eq(ac(r)[0]));
  assert.ok(r.levees.has('b9')); assert.equal(tv(r).length, 0);
});

test('78A-10 fournisseur non reconnu : aucune écriture, statut qui nomme le réglage manquant', () => {
  const f = fac({ fournisseurTva: TVA3 }), r = run({ achats: jeu([f]), lignes: [ligne('b10', [f])] }); // inventé
  assert.equal(ac(r).length, 0); assert.ok(!r.levees.has('b10'));
  assert.ok(r.statuts.some((/** @type {any} */ s) => s.raison.includes('achats.tiers')));
  const sansAlias = run({ achats: jeu([fac()]), alias: { BETA: 'FBETA' } });
  assert.equal(ac(sansAlias).length, 0); assert.ok(sansAlias.statuts.some((/** @type {any} */ s) => s.raison.includes('aux_libelle')));
});

test('78A-11 facture datée d\'un autre exercice rangée dans le dossier : aucune écriture', () => {
  for (const f of [fac({ autreExercice: true }), fac({ date: `${AN + 1}-01-05` })]) { // inventé
    const r = run({ achats: jeu([f]) }); assert.equal(ac(r).length, 0); assert.ok(r.statuts.some((/** @type {any} */ s) => s.raison.includes(M.RAISONS_AC.exercice)));
  }
});

test('78A-12 deux factures du même fournisseur, même montant, n° et dates différents : deux écritures', () => {
  const r = run({ achats: jeu([fac({ date: `${AN}-03-07` }), fac({ date: `${AN}-06-05` })]) }); // inventé
  assert.equal(ac(r).length, 2);
});

test('78A-13 ligne imprimée d\'une période finissant après la clôture : écriture passée, charge à prouver (charge constatée d\'avance possible)', () => {
  const f = fac({ lignes: [{ libelle: 'Mission de conseil', ht: 10000, au: `${AN + 1}-03-31` }] }), r = run({ achats: jeu([f]) }); // inventé
  assert.ok(ac(r)[0].lignes.find((/** @type {any} */ y) => y.compte === '622600').raison.includes(M.RAISONS_AC.apres));
});

test('78A-14 relance qui liste plusieurs n° (F1) : jamais une facture, aucune écriture, aucune ligne levée', () => {
  const f = fac({ numero: null, raisons: ['facture reçue : n° de facture non lu (ou lu plusieurs fois)'] }), r = run({ achats: jeu([f]), lignes: [ligne('b14', [f])] }); // inventé
  assert.equal(ac(r).length, 0); assert.ok(!r.levees.has('b14'));
});

// ---------- lot FCI-78-achats-2 : « prouvé » seulement si la facture est payée ET reliée au paiement au centime (règle 2) ----------
const jambes = (/** @type {any} */ x) => ['445880', '401000'].map((c) => x.lignes.find((/** @type {any} */ y) => y.compte === c));
test('78A-P1 facture sans paiement relié, règle au verdict « pro » : 401 et TVA en attente « à prouver », raison « aucun paiement relié dans l\'exercice »', () => {
  const f = fac(), r = run({ achats: jeu([f]), lignes: [] }); // inventé
  assert.equal(ac(r).length, 1);
  for (const y of jambes(ac(r)[0])) { assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, 'aucun paiement relié dans l\'exercice'); }
  assert.equal(M.RAISONS_AC.sansPaiement, 'aucun paiement relié dans l\'exercice');
  assert.ok(!JSON.stringify(r).includes('non payée'), 'jamais « non payée », que le code ne sait pas');
});

test('78A-P2 facture payée dont la ligne de banque gardée n\'est pas levée (auxiliaire différent), règle « pro » : 401 et TVA en attente « à prouver », raison « paiement non relié : ligne de banque <id> non levée »', () => {
  const f = fac(), l = ligne('b51', [f], { aux: 'FBETA' }); // inventé
  const r = run({ achats: jeu([f]), lignes: [l] });
  assert.ok(!r.levees.has('b51')); assert.equal(tv(r).length, 0);
  for (const y of jambes(ac(r)[0])) { assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, 'paiement non relié : ligne de banque b51 non levée'); }
});

test('78A-P3 ligne gardée qui porte une facture écrite au même auxiliaire, montant différent du TTC : ligne non levée, jambes « à prouver » (non levée), aucune TVA virée', () => {
  const f = fac(), l = ligne('b52', [f], { montant: -(f.ttc - 1) }); // inventé : un centime d'écart
  const r = run({ achats: jeu([f]), lignes: [l] });
  assert.ok(!r.levees.has('b52')); assert.equal(tv(r).length, 0); assert.equal(r.controle.reglees, 0);
  for (const y of jambes(ac(r)[0])) { assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, M.raisonNonLevee('b52')); }
});

test('78A-P4 un seul virement pour deux factures, l\'une écrite, l\'autre non (motif inconnu) : ligne non levée, jambes de la facture écrite « à prouver » (non levée), aucune TVA virée', () => {
  const f = fac(), g = fac({ lignes: [{ libelle: 'Autre chose', ht: 10000, au: null }] }); // inventé
  const r = run({ achats: jeu([f, g]), lignes: [ligne('b53', [f, g])] });
  assert.equal(ac(r).length, 1); assert.ok(!r.levees.has('b53')); assert.equal(tv(r).length, 0);
  for (const y of jambes(ac(r)[0])) { assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, M.raisonNonLevee('b53')); }
});

test('78A-P5 facture payée en deux virements (acompte puis solde), aucune ligne reliée par le classement : AC passée, jambes « à prouver : aucun paiement relié dans l\'exercice », lignes de banque à prouver', () => {
  const f = fac(), a = { ...ligne('b54', [f]), montant: -5000, statut: 'a-prouver', raison: 'achat : aucune somme de TTC égale (inventé)', preuve: null }, // inventé
    b = { ...ligne('b55', [f]), montant: -7000, statut: 'a-prouver', raison: 'achat : aucune somme de TTC égale (inventé)', preuve: null }; // inventé
  const r = run({ achats: jeu([f]), lignes: [a, b] });
  assert.equal(ac(r).length, 1); assert.equal(r.levees.size, 0); assert.equal(tv(r).length, 0);
  for (const y of jambes(ac(r)[0])) { assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, M.RAISONS_AC.sansPaiement); }
});

test('78A-P6 facture sans TVA payée et reliée : seule la jambe 401 « prouvé » ; non payée : 401 « à prouver »', () => {
  const f = fac({ tva: 0, ttc: 10000 }), r = run({ achats: jeu([f]), lignes: [ligne('b56', [f])] }); // inventé
  const four = ac(r)[0].lignes.find((/** @type {any} */ y) => y.compte === '401000');
  assert.equal(four.statut, 'prouve'); assert.equal(ac(r)[0].lignes.filter((/** @type {any} */ y) => y.statut === 'prouve').length, 1);
  const r2 = run({ achats: jeu([fac({ tva: 0, ttc: 10000 })]) }); // inventé
  assert.equal(ac(r2)[0].lignes.find((/** @type {any} */ y) => y.compte === '401000').raison, M.RAISONS_AC.sansPaiement);
});

test('78A-panne réponse illisible : facture sans montant ou sans lignes, ou lignes ≠ HT : aucune écriture, statut qui nomme le manque ; jeu incomplet : rien, garde maintenue', () => {
  for (const f of [fac({ ht: null }), fac({ lignes: [] }), fac({ lignes: [{ libelle: 'Mission de conseil', ht: 9000, au: null }] }), fac({ ttc: 99999 })]) { // inventé
    const r = run({ achats: jeu([f]), lignes: [ligne('p1', [f])] });
    assert.equal(ac(r).length, 0); assert.ok(!r.levees.has('p1')); assert.ok(r.statuts.length >= 1);
  }
  const f = fac(), r = run({ achats: jeu([f], { complet: false, raison: '1 fichier(s) non lu(s)' }), lignes: [ligne('p2', [f])] }); // inventé
  assert.equal(r.od.length, 0); assert.equal(r.levees.size, 0); assert.ok(r.statuts.some((/** @type {any} */ s) => s.raison.includes('1 fichier(s) non lu(s)')));
  assert.equal(r.controle.lu, true); assert.equal(r.controle.ecrites, 0);
});

test('78A-panne donnée absente : jeu des achats absent ou non lu = « factures d\'achat non lues », aucune écriture, lignes gardées', () => {
  for (const achats of [null, { lu: false, complet: false, raison: null, factures: [], familles: [15], fournisseurs: [] }]) {
    const f = fac(), r = run({ achats, lignes: [ligne('p3', [f])] });
    assert.equal(r.od.length, 0); assert.equal(r.levees.size, 0); assert.ok(r.statuts.some((/** @type {any} */ s) => s.raison === M.RAISONS_AC.nonLus)); assert.equal(r.controle.lu, false);
  }
});

test('78A-M2 règle de déduction pure : même résultat que l\'ancienne fermeture, ensemble « comptées » passé par l\'appelant', () => {
  const ar = fn(CA3, 'achatRefus'), f = fac(), comptees = new Set();
  assert.equal(ar([f], [f.cle], { fournisseurs: FOURNISSEURS, comptees }), null);
  comptees.add(f.cle); assert.equal(ar([f], [f.cle], { fournisseurs: FOURNISSEURS, comptees }), CA3.RAISONS_CA3.achatDouble);
  assert.equal(ar([fac({ mention: 'debits' })], ['k'], { fournisseurs: FOURNISSEURS, comptees: new Set() }), CA3.RAISONS_CA3.achatMention);
  assert.equal(ar([fac({ fournisseurTva: TVA3 })], ['k'], { fournisseurs: FOURNISSEURS, comptees: new Set() }), CA3.RAISONS_CA3.achatNature);
  assert.equal(ar([undefined], ['k'], { fournisseurs: FOURNISSEURS, comptees: new Set() }), CA3.RAISONS_CA3.achatInconnu);
});

// jeu TVA sur données inventées : empreinte prise sur le code d'avant le lot (base 5b0848a1), identique après
const LIGNES_TVA = (/** @type {any[]} */ fs) => fs.map((f, i) => ({ id: `t${i}`, compte: 'k0', date: `${AN}-0${4 + i}-15`, montant: -f.ttc, libelle: 'VIR ALPHA', regle: 'r-fourn', famille: 15, statut: 'reliee', raison: null, preuve: f.cle })); // inventé
test('78A-M2b jeu TVA identique à l\'octet avant / après l\'export, et TVA virée par le module = part achats de la case déductible par trimestre', () => {
  n = 1000; // clés fixes pour l'empreinte
  const fs = [fac({ date: `${AN}-01-10` }), fac({ date: `${AN}-02-10`, ht: 5000, tva: 1000, ttc: 6000, lignes: [{ libelle: 'Mission de conseil', ht: 5000, au: null }] }), fac({ date: `${AN}-05-02` })]; // inventé
  const lignes = LIGNES_TVA(fs);
  const e = { an: AN, lignes, ventes: [], factures: [], societe: { fec: { premierExercice: AN + 1 }, ventes: { exigibilite: 'encaissements', exigibiliteSource: 'source inventée' } }, // inventé
    tvaCfg: { collectee: [12], deductible: [15], bloquentCollectee: [], bloquentDeductible: ['sans-regle'], motifPaiement: 'TVA1-(\\d\\d)(\\d{4})-3310CA3', arrondi: null }, relevesComplet: true, // inventé
    achats: { familles: [15], factures: fs, fournisseurs: FOURNISSEURS } };
  const t = CA3.calculerCa3(/** @type {any} */ (e));
  // lot FCI-32-frais-1 (ca3-entite-10) : seule la version change ; empreinte prise avec la version de la base, toujours égale
  assert.equal(t.version, CA3.VERSION_CA3);
  assert.equal(createHash('sha256').update(JSON.stringify({ ...t, version: 'ca3-entite-9' })).digest('hex').slice(0, 16), EMPREINTE_TVA, 'jeu TVA changé par l\'export de la règle');
  const r = run({ achats: jeu(fs), lignes: lignes.map((l) => ({ ...l, statut: 'a-prouver', raison: JE.RAISON_ACHAT_SANS_AC, aux: 'FALPHA' })) });
  assert.equal(t.trimestres.length, 4);
  for (const q of t.trimestres) {
    const module = tv(r).filter((/** @type {any} */ x) => x.date >= q.du && x.date <= q.au).reduce((s, /** @type {any} */ x) => s + x.lignes[0].debit, 0);
    assert.equal(module, q.cases.deductible.valeur, `trimestre ${q.t}`);
  }
  assert.ok(tv(r).length === 3);
});
const EMPREINTE_TVA = 'afcc77a43cfe4d6d'; // calculée sur la base cc71a5cd (avant le lot, code de la base)

// ---------- branchement (journal-entite.js) ----------
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { k0: '512000' }, journaux: { k0: { code: 'BQ' } }, // inventé
  contreparties: { 'r-fourn': '401000', 'r-autre': '627000' }, aux_libelle: { regles: ['r-fourn'], alias: ALIAS }, od: {} }; // inventé
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const cl = (/** @type {any[]} */ ls) => ({ colonnes: COL, compteurs: { lignes: ls.length }, lignes: ls.map((l) => COL.map((c) => l[c] ?? null)) });
const journal = (/** @type {any} */ cfg, /** @type {any[]} */ ls, /** @type {any} */ achatsJournal) => JE.journalEntite(/** @type {any} */ ({ an: AN, cfg, entite: 'X', classement: cl(ls), fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, achatsJournal, choix: PRO }));
const BANQUE = (/** @type {any} */ f, o = {}) => [{ id: 'k0|j|1', compte: 'k0', date: `${AN}-04-15`, montant: -f.ttc, libelle: 'VIR ALPHA', regle: 'r-fourn', type: 'x', famille: 15, statut: 'reliee', raison: 'raison du classement inventée', preuve: f.cle, ...o }, // inventé
  { id: 'k0|j|2', compte: 'k0', date: `${AN}-05-15`, montant: -500, libelle: 'FRAIS', regle: 'r-autre', type: 'x', famille: 3, statut: 'reliee', raison: null, preuve: null }]; // inventé

test('78A-branchement réglage « achats » absent : journal identique à celui d\'avant le lot (empreinte prise sur la base)', () => {
  n = 2000; const f = fac();
  const r = journal(CFG, BANQUE(f), jeu([f]));
  assert.equal(createHash('sha256').update(JSON.stringify({ ...r, journal: { ...r.journal, version: null } })).digest('hex').slice(0, 16), EMPREINTE_JOURNAL, 'journal sans réglage achats changé');
  const y = r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'k0|j|1').lignes.find((/** @type {any} */ z) => z.compte === '401000');
  assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, JE.RAISON_ACHAT_SANS_AC);
});
const EMPREINTE_JOURNAL = '363cd7c01f5ffae4'; // calculée sur la base 5b0848a1 et revérifiée égale sur la base cc71a5cd (avant le lot), version du journal mise à null

test('78A-branchement M1 : facture écrite au même auxiliaire = ligne levée avec le statut et la raison du classement ; AC et OD dans le journal, contrôle rangé', () => {
  n = 2100; const f = fac();
  const r = journal({ ...CFG, achats: A }, BANQUE(f), jeu([f]));
  const x = r.journal.ecritures.find((/** @type {any} */ e) => e.source === 'k0|j|1'), y = x.lignes.find((/** @type {any} */ z) => z.compte === '401000');
  assert.equal(y.statut, 'reliee'); assert.equal(y.aux, 'FALPHA');
  assert.ok(r.journal.ecritures.some((/** @type {any} */ e) => e.journal === 'AC' && e.piece === f.numero));
  assert.ok(r.journal.ecritures.some((/** @type {any} */ e) => e.journal === 'OD' && String(e.source).startsWith('achat-tva-')));
  assert.equal(r.journal.controles.equilibre, true);
  assert.deepEqual(Object.keys(r.journal.controles.achats).sort(), ['a_prouver', 'dettes', 'ecrites', 'exercice', 'factures', 'lu', 'reglees', 'tva_viree']);
  assert.equal(r.journal.auxiliaires['401000'].FALPHA.solde, 0, '401 du fournisseur soldé : facture et paiement');
  // lot FCI-78-achats-2 : condition d'entite-achat-paye-1 reprise (achatsPayes, après relierReglements) : facture seule payée par sa ligne reliée, débit = crédit au centime : reste « prouvé »
  const e = r.journal.ecritures.find((/** @type {any} */ z) => z.journal === 'AC' && z.piece === f.numero);
  assert.deepEqual(jambes(e).map((/** @type {any} */ z) => z.statut), ['prouve', 'prouve']); assert.ok(!e.pieceManque);
  const avant = journal(CFG, BANQUE(f), jeu([f])).journal.ecritures.find((/** @type {any} */ e) => e.source === 'k0|j|2');
  assert.deepEqual(r.journal.ecritures.find((/** @type {any} */ e) => e.source === 'k0|j|2').lignes, avant.lignes, 'aucune autre ligne ne change');
});

test('78A-branchement M1 : ligne reliée non levée (auxiliaire différent, ou facture non écrite) : garde exactement la raison de la garde', () => {
  n = 2200; const f = fac();
  for (const [ls, achats] of [[BANQUE(f, { libelle: 'VIR BETA' }), jeu([f])], [BANQUE(f), jeu([{ ...f, raisons: ['facture reçue : n° en double (inventé)'] }])], [BANQUE(f), null]]) {
    const r = journal({ ...CFG, achats: A }, /** @type {any[]} */ (ls), achats);
    const y = r.journal.ecritures.find((/** @type {any} */ e) => e.source === 'k0|j|1').lignes.find((/** @type {any} */ z) => z.compte === '401000');
    assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, JE.RAISON_ACHAT_SANS_AC);
  }
});

test('78A-P7 condition d\'entite-achat-paye-1 reprise : une écriture du journal des achats « prouvé » dont la ligne de banque n\'est plus reliée est remise « à prouver » par achatsPayes, jamais l\'inverse', () => {
  n = 2300; const f = fac();
  const sans = journal({ ...CFG, achats: A }, BANQUE(f), jeu([f]));
  const x = sans.journal.ecritures.find((/** @type {any} */ e) => e.journal === 'AC'), b = sans.journal.ecritures.find((/** @type {any} */ e) => e.source === 'k0|j|1');
  assert.ok(String(x.source).startsWith(M.SOURCE_AC));
  const j = JSON.parse(JSON.stringify(sans.journal)), st = /** @type {any[]} */ ([]);
  const bj = j.ecritures.find((/** @type {any} */ e) => e.source === 'k0|j|1').lignes[1];
  bj.statut = 'a-prouver'; bj.raison = 'à prouver (inventé)';
  JE.achatsPayes(j, st, '401000');
  const xj = j.ecritures.find((/** @type {any} */ e) => e.journal === 'AC');
  assert.deepEqual(jambes(xj).map((/** @type {any} */ z) => [z.statut, z.raison]), [['a-prouver', JE.RAISON_AC_NON_RELIEE], ['a-prouver', JE.RAISON_AC_NON_RELIEE]]);
  // auxiliaire de la ligne différent : jamais reconnue
  const j2 = JSON.parse(JSON.stringify(sans.journal)); j2.ecritures.find((/** @type {any} */ e) => e.source === 'k0|j|1').lignes[1].aux = 'FBETA';
  JE.achatsPayes(j2, [], '401000');
  assert.equal(jambes(j2.ecritures.find((/** @type {any} */ e) => e.journal === 'AC'))[1].statut, 'a-prouver');
  // jamais l'inverse : une jambe « à prouver » ne devient jamais « prouvé »
  const j3 = JSON.parse(JSON.stringify(sans.journal)); for (const y of jambes(j3.ecritures.find((/** @type {any} */ e) => e.journal === 'AC'))) { y.statut = 'a-prouver'; y.raison = 'x (inventé)'; }
  JE.achatsPayes(j3, [], '401000');
  assert.ok(jambes(j3.ecritures.find((/** @type {any} */ e) => e.journal === 'AC')).every((/** @type {any} */ y) => y.statut === 'a-prouver'));
  assert.equal(b.lignes[1].statut, 'reliee');
});

test('78A-P8 journal complet, facture sans paiement relié : jambes « à prouver » avec la raison du module (achatsPayes ne l\'écrase pas) ; CHELSY et autres écritures inchangées', () => {
  n = 2400; const f = fac(), g = fac();
  const r = journal({ ...CFG, achats: A }, BANQUE(f), jeu([f, g]));
  const xg = r.journal.ecritures.find((/** @type {any} */ e) => e.journal === 'AC' && e.piece === g.numero);
  assert.deepEqual(jambes(xg).map((/** @type {any} */ z) => [z.statut, z.raison]), [['a-prouver', M.RAISONS_AC.sansPaiement], ['a-prouver', M.RAISONS_AC.sansPaiement]]);
  const xf = r.journal.ecritures.find((/** @type {any} */ e) => e.journal === 'AC' && e.piece === f.numero);
  assert.deepEqual(jambes(xf).map((/** @type {any} */ z) => z.statut), ['prouve', 'prouve']);
});

test('78A-branchement facture déjà écrite par fnp-tva (source fnp-tva-<n°>) : sautée par le module', () => {
  const f = fac({ numero: 'X1' }); // inventé
  assert.equal(ac(run({ achats: jeu([f]), od: [fnp(f)] })).length, 0);
});

test('78A-G1 facture écrite par fnp-tva puis payée : aucune TVA virée depuis l\'attente des achats (sa TVA est au compte d\'attente du 408), jamais deux fois, attente des achats jamais créditrice', () => {
  const f = fac(), g = fac(), l = ligne('b40', [f]), m = ligne('b41', [g]); // inventé
  const r = run({ achats: jeu([f, g]), lignes: [l, m], od: [fnp(f)] });
  assert.equal(ac(r).length, 1, 'seule g est écrite ici'); assert.ok(r.levees.has('b40')); assert.ok(r.levees.has('b41'));
  assert.ok(!tv(r).some((/** @type {any} */ x) => x.piece === f.numero), 'aucune OD de TVA pour la facture écrite par fnp-tva');
  assert.equal(tv(r).length, 1); assert.equal(r.controle.tva_viree, 1);
  const solde = r.od.flatMap((/** @type {any} */ x) => x.lignes).filter((/** @type {any} */ y) => y.compte === '445880').reduce((s, /** @type {any} */ y) => s + (y.debit || 0) - (y.credit || 0), 0);
  assert.equal(solde, 0, 'attente des achats : débit de g viré, rien d\'autre');
  const s = r.statuts.find((/** @type {any} */ x) => x.raison === M.RAISONS_AC.fnp);
  assert.ok(s, 'statut qui dit où est restée la TVA'); assert.equal(s.statut, 'a-prouver'); assert.ok(s.quoi.includes(f.numero));
});

test('78A-G1b lien avec fnp-tva par n° ET fournisseur : même n° chez un autre fournisseur = facture écrite ici, ligne levée seulement par son écriture', () => {
  const f = fac({ numero: 'X7', fournisseurTva: TVA2, lignes: [{ libelle: 'Portage du mois', ht: 10000, au: null }] }); // inventé
  const l = ligne('b42', [f], { aux: 'FBETA' });
  const r = run({ achats: jeu([f]), lignes: [l], od: [fnp(fac({ numero: 'X7' }))] }); // fnp-tva : même n°, fournisseur FALPHA
  assert.equal(ac(r).length, 1, 'écrite ici : l\'écriture fnp-tva est celle d\'un autre fournisseur');
  assert.ok(r.levees.has('b42')); assert.equal(tv(r).length, 1);
  const r2 = run({ achats: jeu([fac({ numero: 'X8' })]), od: [fnp(fac({ numero: 'X8' }), { lignes: [{ compte: '401000', aux: 'FALPHA', debit: 0, credit: 999 }] })] }); // inventé : TTC différent
  assert.equal(ac(r2).length, 1, 'même n° et fournisseur, autre TTC : pas la même facture');
});

// ---------- pannes en mémoire (tests/panne-chargee.mjs, jamais écrites) : M4 de l'avis avant code d'achats-2 ----------
test('78A-pannes en mémoire : condition de paiement retirée → 78A-P2 rouge ; TVA de l\'AC au compte déductible (panne d\'achats-1) → 78A-1 rouge', { timeout: 180000 }, async () => {
  const { lancer } = await import('./aide-pannes.js');
  const F = 'tests/fci-78-achats.test.js';
  const titre2 = '78A-P2 facture payée dont la ligne de banque gardée n\'est pas levée (auxiliaire différent), règle « pro » : 401 et TVA en attente « à prouver », raison « paiement non relié : ligne de banque <id> non levée »';
  const titre1 = '78A-1 facture de services payée plus tard par un seul virement du même montant, relié au classement : 401 et TVA en attente « prouvé » parce que la facture est payée et reliée au centime';
  const paiement = { fichier: 'compta/faits/achats-journal.js', de: PANNE_PAIEMENT.de, par: PANNE_PAIEMENT.par };
  const tva = { fichier: 'compta/faits/achats-journal.js', de: 'const y = { compte: String(A.tva_attente), debit: f.tva', par: 'const y = { compte: String(A.tva_deductible), debit: f.tva' };
  assert.equal((await lancer(F, titre2)).etat, 'ok');
  assert.deepEqual(await lancer(F, titre2, paiement), { etat: 'rouge', posee: true });
  assert.equal((await lancer(F, titre1)).etat, 'ok');
  assert.deepEqual(await lancer(F, titre1, tva), { etat: 'rouge', posee: true });
  const { refusPanne } = await import('./aide-pannes.js');
  assert.equal(refusPanne(paiement), null); assert.equal(refusPanne(tva), null); // chaque morceau vu une seule fois dans le code
});
const PANNE_PAIEMENT = { de: 'const raison = paye && paye.factures === 1 ? null', par: 'const raison = true ? null' };

// ---------- réglage réel (config) ----------
test('78A-M5 réglage réel : chaque fournisseur du réglage achats a son code dans la table aux_libelle, réglage bien formé, compte d\'attente sous 4458', () => {
  const J = req('../config/journal-entites.json'), C = req('../config/classement-entites.json');
  for (const [E, cfg] of Object.entries(/** @type {Record<string, any>} */ (J.entites))) {
    if (!cfg.achats) continue;
    const fs = (C.entites[E].documents || []).find((/** @type {any} */ d) => d.lecteur === 'facture-recue' && (d.familles || []).length).fournisseurs;
    assert.deepEqual(fn(M, 'controlerReglageAchats')(cfg.achats, cfg.aux_libelle, fs), [], E);
    for (const t of Object.values(/** @type {Record<string, any>} */ (cfg.achats.tiers))) assert.ok(Object.hasOwn(cfg.aux_libelle.alias, t.alias), `${E} : ${t.alias} absent de aux_libelle`);
    assert.match(cfg.achats.tva_attente, /^4458\d{2}$/); assert.ok(!['445860', '445863'].includes(cfg.achats.tva_attente));
    assert.ok(!(cfg.od.a_prouver || []).some((/** @type {any} */ s) => /achats non écrits/.test(s.quoi)), 'entrée « achats non écrits » retirée avec le branchement');
  }
  assert.ok(Object.values(/** @type {Record<string, any>} */ (J.entites)).some((c) => c.achats), 'au moins une société a le réglage');
  const ko = M.controlerReglageAchats({ ...A, tiers: { 'f-conseil': { alias: 'GAMMA', charges: {} } } }, { alias: ALIAS }, FOURNISSEURS);
  assert.ok(ko.length >= 2, 'alias absent et table de charges vide refusés');
});

test('78A-chargeur : lignes imprimées ajoutées depuis les faits déjà lus (une seule lecture par document), clé du jeu, fournisseurs de l\'entrée', async () => {
  const sha = 'e'.repeat(64), ts = 'f'.repeat(64), cle = `fait:facture-recue:${sha}:o0:facture-recue-v1`; // inventé
  const rows = [[cle, { montant: 12000, date: `${AN}-03-10`, texte_sha: ts, champs: { etiquette: 'facture', modele: 'tableau', numero: 'X9', ht: 10000, tva: 2000, taux_centiemes: 2000, fournisseur_tva: TVA1, mention_tva: 'encaissements' } }], // inventé
    [`fait:facture-recue:${sha}:o1:facture-recue-v1`, { libelle_imprime: 'Mission de conseil', montant: 10000, texte_sha: ts, champs: { etiquette: 'ligne', au_imprime: `${AN}-03-31` } }]]; // inventé
  let lectures = 0;
  const faits = { jeuActif: async () => ({ cle: `jeu:documents-fci-achats:${AN}:${'d'.repeat(64)}`, valeur: { version_code: 'facture-recue-v1', docs: [{ doc: `doc:${sha}:facture-recue-v1`, texte_sha: ts, a_prouver: [] }], manquants: [], non_lus: [], hors_motif: [], introuvables: [] } }), // inventé
    faitsDuDoc: async () => { lectures++; return rows; } };
  const r = await API.achatsJournal(AN, 'FCI', faits);
  assert.equal(lectures, 1); assert.equal(r.cle, `jeu:documents-fci-achats:${AN}:${'d'.repeat(64)}`);
  assert.deepEqual(r.factures[0].lignes, [{ libelle: 'Mission de conseil', ht: 10000, au: `${AN}-03-31` }]);
  assert.ok(Array.isArray(r.fournisseurs) && r.fournisseurs.length);
  assert.equal(await API.achatsJournal(AN, 'ENTITE-SANS-ACHATS', faits), null);
});
