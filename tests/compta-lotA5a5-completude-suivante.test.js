// Lot A-5a-5 (22/12/2026, action 23 : acquisitions LMNP) : complétude des relevés et des comptes rendus prouvée aussi par les jeux de
// l'exercice SUIVANT (N+1), même chaînage, mêmes preuves, même module (compta/preuves/completude.js), pour couvrir le 31/12 + fenetre_jours ;
// jeu N+1 absent, non chaîné ou à prouver = la date reste celle de l'exercice. Les lignes de banque et les faits des gérants de N+1 ainsi
// prouvés sont lus par la règle de prudence (mouvementsInverses) : jamais une date prouvée sans ses mouvements lus.
// Relevés de l'exercice seul : date plafonnée au 31/12 (les lignes de banque classées de l'exercice s'arrêtent au 31/12, règle 7).
// Données inventées : aucun montant, nom ni compte réel (dépôt public) ; chaque montant porte la marque « inventé ». Tests vus en échec
// avant le code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relevesJusquau, comptesRendusJusquau, VERSION_COMPLETUDE } from '../compta/preuves/completude.js';
import { acquisitionsLmnp, controlerAcquisitions, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';
import { fec, lignes, pieces, liens, biens, par } from './aide-acquisitions.js';

const CFG = JSON.parse(readFileSync(new URL('../config/fin-lmnp.json', import.meta.url), 'utf8')).acquisitions;
const AN = 2025;
const suivis = [{ id: 'cx', banque: 'BX', debut: '2025-01-01', fin: null, entites: ['LMNP'] }, { id: 'cy', banque: 'BY', debut: '2025-01-01', fin: null, entites: ['LMNP'] }];
// lot A-5a-5b (F2) : relevés de N avec leur document et leurs soldes (jonction N → N+1 contrôlée : nouveau du dernier = ancien du premier de N+1)
const cpt = (/** @type {string} */ compte, /** @type {string[]} */ aus, /** @type {any} */ o = {}) => ({ compte, chaine: true, debut_couvert: true, fin_couverte: true,
  releves: aus.map((au, i) => ({ doc: `doc:n-${compte}-${i}:releves-2`, au, ancien: 0, nouveau: 0 })), ...o }); // inventé
const jeuN = { complet: true, comptes: [cpt('cx', ['2025-06-30', '2026-01-05']), cpt('cy', ['2026-01-31', '2025-12-02'])] };
/** relevé N+1 inventé @param {string} sha @param {string} du @param {string} au @param {number} operations */
const rel = (sha, du, au, operations, o = {}) => ({ doc: `doc:${sha}:releves-2`, du, au, ancien: 0, nouveau: 0, equilibre: true, operations, ...o });
const c1 = (/** @type {string} */ compte, /** @type {any[]} */ releves, /** @type {any} */ o = {}) => ({ compte, chaine: true, debut_couvert: true, fin_couverte: false, releves, cartes: [], ...o });
const FIN = 'fin d\'année non couverte';
const suivantOk = () => ({
  jeu: { complet: false, docs_sans_fait: 0, comptes: [c1('cx', [rel('ax', '2025-12-06', '2026-01-05', 2), rel('bx', '2026-01-06', '2026-03-05', 1)]), c1('cy', [rel('ay', '2026-01-01', '2026-03-10', 1)])],
    a_prouver: [{ compte: 'cx', doc: null, raison: FIN }, { compte: 'cy', doc: null, raison: FIN }] },
  journal: {
    ax: [{ rang: 1, date_op: '2025-12-20', montant: -500, libelle: 'ACHAT A' }, { rang: 2, date_op: '2026-01-03', montant: 700, libelle: 'VIR B' }], // inventé
    bx: [{ rang: 1, date_op: '2026-02-10', montant: 900, libelle: 'VIR C' }], // inventé
    ay: [{ rang: 1, date_op: '2026-01-15', montant: -40, libelle: 'CB D' }], // inventé
  },
});

test('A-5a-5 : versions', () => {
  assert.equal(VERSION_COMPLETUDE, 'completude-4'); // lot A-5a-5b
  assert.equal(VERSION_ACQUISITIONS, 'acquisitions-16');
  assert.ok(Array.isArray(CFG.completude.releves.suivant.raisons_permises) && CFG.completude.releves.suivant.raisons_permises.includes(FIN));
  assert.ok(typeof CFG.completude.comptes_rendus.suivant.regle === 'string');
});

test('A-5a-5 : relevés de l\'exercice seul = plafonnés au 31/12 (lignes de banque de l\'exercice seulement)', () => {
  const x = relevesJusquau(jeuN, AN, suivis);
  assert.equal(x.date, '2025-12-31');
  assert.deepEqual(x.par_compte, { cx: '2025-12-31', cy: '2025-12-31' });
  assert.deepEqual(x.lignes_suivantes, []);
  assert.equal(relevesJusquau(jeuN, AN, suivis, null).date, '2025-12-31');
});

test('A-5a-5 : jeu N+1 chaîné, lignes complètes = relevés prouvés jusqu\'à la plus petite fin, lignes après le 31/12 rendues', () => {
  const x = relevesJusquau(jeuN, AN, suivis, suivantOk());
  assert.equal(x.date, '2026-03-05', x.raison);
  assert.deepEqual(x.par_compte, { cx: '2026-03-05', cy: '2026-03-10' });
  assert.deepEqual(x.lignes_suivantes.map((/** @type {any} */ l) => l.id).sort(), ['cx|ax|2', 'cx|bx|1', 'cy|ay|1']);
  const l = x.lignes_suivantes.find((/** @type {any} */ y) => y.id === 'cx|bx|1');
  assert.deepEqual(l, { id: 'cx|bx|1', compte: 'cx', date: '2026-02-10', montant: 900, libelle: 'VIR C' }); // inventé
});

test('A-5a-5 : jeu N+1 non prouvé = date de l\'exercice (31/12), aucune ligne N+1 rendue', () => {
  const casse = (/** @type {(s: any) => void} */ f) => { const s = suivantOk(); f(s); return s; };
  const cas = {
    'jeu N+1 absent': { jeu: null, journal: {} },
    'chaîne rompue': casse((s) => { s.jeu.comptes[0].chaine = false; }),
    'début non couvert': casse((s) => { s.jeu.comptes[1].debut_couvert = false; }),
    'relevé non équilibré': casse((s) => { s.jeu.comptes[0].releves[1].equilibre = null; }),
    'relevé absent du journal': casse((s) => { delete s.journal.bx; }),
    'lignes incomplètes': casse((s) => { s.jeu.comptes[0].releves[1].operations = 2; }),
    'à prouver sur un relevé': casse((s) => { s.jeu.a_prouver.push({ compte: 'cx', doc: 'doc:bx:releves-2', raison: 'soldes imprimés incohérents' }); }),
    'relevé non envoyé': casse((s) => { s.jeu.a_prouver.push({ compte: 'cy', doc: null, raison: 'relevé de l\'exercice non envoyé par le robot (x)' }); }),
    'à prouver sans compte': casse((s) => { s.jeu.a_prouver.push({ doc: null, raison: FIN }); }),
    'document sans fait': casse((s) => { s.jeu.docs_sans_fait = 1; }),
    'compte absent': casse((s) => { s.jeu.comptes.pop(); }),
    'compte en double': casse((s) => { s.jeu.comptes.push(s.jeu.comptes[1]); }),
    'date de ligne illisible': casse((s) => { s.journal.ay[0].date_op = '2026-02-30'; }),
    'montant non entier': casse((s) => { s.journal.ay[0].montant = 1.5; }), // inventé
    'date de relevé illisible': casse((s) => { s.jeu.comptes[1].releves[0].au = '2026-13-01'; }),
    'aucun relevé': casse((s) => { s.jeu.comptes[1].releves = []; }),
    'journal non objet': casse((s) => { s.journal = null; }),
  };
  for (const [nom, s] of Object.entries(cas)) {
    const x = relevesJusquau(jeuN, AN, suivis, /** @type {any} */ (s));
    assert.equal(x.date, '2025-12-31', nom);
    assert.deepEqual(x.lignes_suivantes, [], nom);
  }
  // exercice non prouvé : le jeu N+1 ne le remplace jamais
  assert.equal(relevesJusquau({ ...jeuN, complet: false }, AN, suivis, suivantOk()).date, null);
  // compte suivi ouvert en N+1 (actif en N+1 seulement) absent du jeu N+1 : extension refusée
  const s2 = [...suivis, { id: 'cw', banque: 'BW', debut: '2026-01-15', fin: null, entites: ['LMNP'] }];
  assert.equal(relevesJusquau(jeuN, AN, s2, suivantOk()).date, '2025-12-31');
});

// ---------- comptes rendus ----------
const srcG = [{ id: 'gp', faits: { bien: 'bx', type: 'gerant', frequence: 'mensuelle', ouverture: '^Report' } }, { id: 'gb', faits: { bien: 'by', type: 'gerant', frequence: 'mensuelle' } },
  { id: 'fa', faits: { bien: 'bx', type: 'facture', frequence: 'annuelle' } }];
const mois = (/** @type {number} */ an, /** @type {number} */ m) => `${an}-${String(m).padStart(2, '0')}`;
/** jeu à reports chaînés de l'exercice an, mois 1..n ; solde(m) = base + m (inventé) @param {number} an @param {number} n @param {number} [reportJanvier] */
const jeuP = (an, n, reportJanvier) => ({ a_prouver: Array.from({ length: 12 - n }, (_, i) => ({ doc: null, periode: mois(an, n + i + 1), raison: 'mois absent' })), hors_section: 0, sans_sens: 0, hors_colonne: 0,
  lignes: Array.from({ length: n }, (_, i) => i + 1).flatMap((m) => [
    ...(m > 1 ? [{ periode: mois(an, m), classe: 'report', sens: 'credit', montant: 1000 + m - 1 }] : reportJanvier != null ? [{ periode: mois(an, 1), classe: 'report', sens: 'credit', montant: reportJanvier }] : []), // inventé
    { periode: mois(an, m), classe: 'solde', sens: 'credit', montant: 1000 + m }, { fait: `g${an}-${m}`, periode: mois(an, m), classe: 'recette', sens: 'credit', montant: 30, libelle: 'LOYER', date: `${mois(an, m)}-10` }]) }); // inventé
/** jeu sans report imprimé, mois 1..n @param {number} an @param {number} n */
const jeuB = (an, n) => ({ a_prouver: Array.from({ length: 12 - n }, (_, i) => ({ doc: null, periode: mois(an, n + i + 1), raison: 'mois absent' })), hors_section: 0, sans_sens: 0, hors_colonne: 0,
  lignes: Array.from({ length: n }, (_, i) => ({ fait: `b${an}-${i + 1}`, periode: mois(an, i + 1), classe: 'solde', sens: 'credit', montant: 5 })) }); // inventé
const jeuF = () => ({ a_prouver: [], lignes: [{ periode: String(AN), montant: 5 }] }); // inventé
const N = { gp: jeuP(AN, 12), gb: jeuB(AN, 12), fa: jeuF() };
const couvSansAnnuel = { biens: ['bx', 'by'], declarations: { bx: { sources: ['gp'] }, by: { sources: ['gb'] } } };
const srcM = srcG.slice(0, 2); // sources mensuelles seulement (toute source de la config est exigée)
const couv = { biens: ['bx', 'by'], declarations: { bx: { sources: ['gp', 'fa'] }, by: { sources: ['gb'] } } };

test('A-5a-5 : comptes rendus N+1 chaînés depuis décembre = prouvés jusqu\'au dernier mois chaîné, la plus petite des sources', () => {
  assert.equal(comptesRendusJusquau(N, srcM, AN, couvSansAnnuel).date, '2025-12-31', 'sans jeu N+1');
  const s = { gp: jeuP(AN + 1, 2, 1012), gb: jeuB(AN + 1, 3) }; // report de janvier = solde de décembre (1000 + 12, inventé)
  const x = comptesRendusJusquau(N, srcM, AN, couvSansAnnuel, s);
  assert.equal(x.date, '2026-02-28', x.raison);
  assert.deepEqual(x.par_source, { gp: '2026-02-28', gb: '2026-03-31' });
  assert.deepEqual(x.lignes_suivantes.map((/** @type {any} */ l) => l.fait).filter(Boolean).sort(), ['b2026-1', 'b2026-2', 'b2026-3', 'g2026-1', 'g2026-2']);
  // facture annuelle : jamais prolongée par un jeu partiel de N+1
  assert.equal(comptesRendusJusquau(N, srcG, AN, couv, { ...s, fa: jeuF() }).date, '2025-12-31');
});

test('A-5a-5 : comptes rendus N+1 non prouvés = date de l\'exercice', () => {
  const cas = {
    'report de janvier ≠ solde de décembre': [{ gp: jeuP(AN + 1, 2, 7), gb: jeuB(AN + 1, 3) }, 'gp', '2025-12-31'], // inventé
    'report de janvier absent': [{ gp: jeuP(AN + 1, 2), gb: jeuB(AN + 1, 3) }, 'gp', '2025-12-31'],
    'à prouver sans période': [{ gp: jeuP(AN + 1, 2, 1012), gb: { ...jeuB(AN + 1, 3), a_prouver: [{ doc: 'd', periode: null, raison: 'période illisible' }] } }, 'gb', '2025-12-31'],
    'doublon en février': [{ gp: jeuP(AN + 1, 2, 1012), gb: { ...jeuB(AN + 1, 3), a_prouver: [{ doc: 'd', periode: '2026-02', raison: 'deux comptes rendus' }] } }, 'gb', '2026-01-31'],
    'hors colonne': [{ gp: jeuP(AN + 1, 2, 1012), gb: { ...jeuB(AN + 1, 3), hors_colonne: 1 } }, 'gb', '2025-12-31'],
    'mois sans ligne': [{ gp: jeuP(AN + 1, 2, 1012), gb: { ...jeuB(AN + 1, 3), lignes: jeuB(AN + 1, 3).lignes.filter((l) => l.periode !== '2026-01') } }, 'gb', '2025-12-31'],
    'jeu N+1 absent': [{ gp: jeuP(AN + 1, 2, 1012) }, 'gb', '2025-12-31'],
  };
  for (const [nom, [s, src, d]] of Object.entries(cas)) {
    const x = comptesRendusJusquau(N, srcM, AN, couvSansAnnuel, /** @type {any} */ (s));
    assert.equal(x.par_source[/** @type {string} */ (src)], d, nom);
  }
  // exercice non prouvé : N+1 ne le remplace jamais
  assert.equal(comptesRendusJusquau({ ...N, gb: null }, srcM, AN, couvSansAnnuel, { gp: jeuP(AN + 1, 2, 1012), gb: jeuB(AN + 1, 3) }).date, null);
  // lignes N+1 rendues seulement pour les mois prouvés
  const x = comptesRendusJusquau(N, srcM, AN, couvSansAnnuel, { gp: jeuP(AN + 1, 2, 1012), gb: { ...jeuB(AN + 1, 3), a_prouver: [{ doc: 'd', periode: '2026-02', raison: 'deux comptes rendus' }] } });
  assert.deepEqual(x.lignes_suivantes.map((/** @type {any} */ l) => l.fait).filter(Boolean).sort(), ['b2026-1', 'g2026-1', 'g2026-2']);
});

// ---------- acquisitions : les mouvements de N+1 prouvés sont lus par la règle de prudence ----------
// b2 inventé (aide-acquisitions.js) : achat f1 « ZORGLUB RENO VILLEQRS », facture p1, paiement L1 ; complétude par les preuves
const sansGerant = { biens: ['bx'], declarations: { bx: { sans_gerant: { source: 'pièce inventée', lu_le: '2026-12-22' } } } };
const preuves = (/** @type {any} */ suivant, /** @type {any} */ o = {}) => ({ releves: jeuN, suivis, relevesSuivant: suivant, gerants: {}, sources: [], ...sansGerant, ouverture: {}, ...o });
const e0 = { an: AN, fec, journauxOuverture: ['AN'], biens, quotePart: [], actes: [], fecComplet: true, lignes, pieces, liens, lignesGerant: [] };

test('A-5a-5 : acquisitions — relevés N+1 prouvés au-delà du 31/12 + délai = plus de releves-incomplets ; sans N+1 = toujours incomplets', () => {
  const r0 = acquisitionsLmnp({ ...e0, preuves: preuves(null) });
  assert.ok(r0.raisons.includes('releves-incomplets'), 'N seul : plafonné au 31/12');
  assert.equal(r0.completude.releves, '2025-12-31');
  const s = suivantOk(); s.jeu.comptes[0].releves[1].au = '2026-03-05'; s.jeu.comptes[1].releves[0].au = '2026-03-10';
  const r = acquisitionsLmnp({ ...e0, preuves: preuves(s) });
  assert.ok(!r.raisons.includes('releves-incomplets'), r.raisons.join());
  assert.deepEqual(controlerAcquisitions(r, { ...e0, preuves: preuves(s) }), []);
});

test('A-5a-5 : acquisitions — un crédit de N+1 (prouvé par le jeu N+1) au nom du vendeur bloque toujours (remboursement-possible)', () => {
  const s = suivantOk();
  s.journal.ax[1].montant = -700; s.journal.bx[0].montant = -900; // inventé : aucun crédit en N+1
  const sans = acquisitionsLmnp({ ...e0, preuves: preuves(s) });
  assert.equal(par(sans, 'f1').statut, 'prouvee', par(sans, 'f1').raisons.join());
  s.journal.bx = [{ rang: 1, date_op: '2026-02-10', montant: 123456, libelle: 'REMB ZORGLUB' }]; // inventé
  const r = acquisitionsLmnp({ ...e0, preuves: preuves(s) });
  assert.equal(par(r, 'f1').statut, 'a-prouver');
  assert.ok(par(r, 'f1').raisons.includes('remboursement-possible'), par(r, 'f1').raisons.join());
  // même sans mot du vendeur : une ligne N+1 n'a ni bien ni classement, elle n'est jamais écartée
  s.journal.bx = [{ rang: 1, date_op: '2026-02-10', montant: 1, libelle: 'VIR' }]; // inventé
  assert.ok(par(acquisitionsLmnp({ ...e0, preuves: preuves(s) }), 'f1').raisons.includes('remboursement-possible'));
  // contrôle : recalcul sur les mêmes preuves = conforme ; sans le jeu N+1 = manquement
  assert.deepEqual(controlerAcquisitions(r, { ...e0, preuves: preuves(s) }), []);
  assert.ok(controlerAcquisitions(r, { ...e0, preuves: preuves(null) }).length > 0, 'contrôle sans le jeu N+1 = manquement');
});

test('A-5a-5 : acquisitions — un fait de gérant de N+1 au crédit (mois prouvé) bloque (remboursement-gerant-possible)', () => {
  const s = suivantOk();
  const src = [{ id: 'gb', faits: { bien: 'bx', type: 'gerant', frequence: 'mensuelle' } }];
  const o = { sources: src, gerants: { gb: jeuB(AN, 12) }, gerantsSuivants: { gb: { ...jeuB(AN + 1, 3), lignes: [...jeuB(AN + 1, 3).lignes, { fait: 'gx', periode: '2026-02', classe: 'depense', sens: 'credit', montant: 50, libelle: 'AVOIR', date: '2026-02-12' }] } }, biens: ['bx'], declarations: { bx: { sources: ['gb'] } } }; // inventé
  const r = acquisitionsLmnp({ ...e0, preuves: preuves(s, o) });
  assert.ok(par(r, 'f1').raisons.includes('remboursement-gerant-possible'), par(r, 'f1').raisons.join());
  assert.equal(r.completude.comptes_rendus, '2026-03-31');
  // le même jeu N+1 sans le fait au crédit : aucun mouvement inverse de gérant
  const r1 = acquisitionsLmnp({ ...e0, preuves: preuves(s, { ...o, gerantsSuivants: { gb: jeuB(AN + 1, 3) } }) });
  assert.ok(!par(r1, 'f1').raisons.includes('remboursement-gerant-possible'), par(r1, 'f1').raisons.join());
  assert.deepEqual(controlerAcquisitions(r, { ...e0, preuves: preuves(s, o) }), []);
  // sans jeu N+1 du gérant : aucun fait N+1 lu, comptes rendus au 31/12
  const r2 = acquisitionsLmnp({ ...e0, preuves: preuves(s, { ...o, gerantsSuivants: {} }) });
  assert.equal(r2.completude.comptes_rendus, '2025-12-31');
  assert.ok(r2.raisons.includes('comptes-rendus-incomplets'));
});

// ---------- branchement : fin-lmnp lit les jeux N+1 ----------
test('A-5a-5 : finLmnpBase lit le jeu « releves » et les jeux des gérants de N+1 ; journal lu seulement si le jeu N+1 existe', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const INTER = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8'));
  const SUIVIS = JSON.parse(readFileSync(new URL('../config/comptes-suivis.json', import.meta.url), 'utf8')).comptes.filter((/** @type {any} */ c) => (c.entites || []).includes('LMNP'));
  const G = INTER.sources.filter((/** @type {any} */ s) => s.faits && s.faits.bien);
  const jN = { complet: true, comptes: SUIVIS.map((/** @type {any} */ c) => cpt(c.id, ['2026-01-02'])) };
  const jS = { complet: false, docs_sans_fait: 0, comptes: SUIVIS.map((/** @type {any} */ c, i) => c1(c.id, [rel(`s${i}`, '2026-01-01', '2026-03-20', 1)])), a_prouver: SUIVIS.map((/** @type {any} */ c) => ({ compte: c.id, doc: null, raison: FIN })) };
  const journal = Object.fromEntries(SUIVIS.map((/** @type {any} */ _c, i) => [`s${i}`, [{ rang: 1, date_op: '2026-01-10', montant: -3, libelle: 'CB' }]])); // inventé
  let appels = 0;
  /** @param {string[]} shas */
  const lireJournal = async (shas) => { appels++; return new Map(shas.map((sha) => [sha, { releve: { operations: 1 }, lignes: journal[sha] || [] }])); };
  const mk = (/** @type {boolean} */ avecSuivant) => ({ jeuActif: async (/** @type {string} */ robot, /** @type {number} */ an) => (robot === 'releves' && an === AN ? { cle: 'jr', valeur: jN }
    : robot === 'releves' && an === AN + 1 && avecSuivant ? { cle: 'jr1', valeur: jS }
    : an === AN && G.some((/** @type {any} */ s) => s.id === robot) ? { cle: `j-${robot}`, valeur: { a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, lignes: [{ periode: `${AN}-12`, classe: 'solde', sens: 'credit', montant: 5 }] } } : null), faitsDuDoc: async () => [] }); // inventé
  const declarationsGerants = { bx: { sources: G.map((/** @type {any} */ s) => s.id) } };
  const base = { an: AN, fec, lignes, pieces, liens, precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: biens, quotePartLmnp: [], declarationsGerants, lireJournal };
  const sans = /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ ...base, fx: mk(false) })));
  assert.equal(appels, 0, 'aucun jeu N+1 : journal jamais lu');
  assert.equal(sans.acquisitions.completude.releves, '2025-12-31');
  assert.equal(sans.sources.releves_suivant_jeu, null);
  const avec = /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ ...base, fx: mk(true) })));
  assert.ok(!avec.acquisitions.erreur, avec.acquisitions.erreur);
  assert.equal(appels, 1);
  assert.equal(avec.acquisitions.completude.releves, '2026-03-20');
  assert.equal(avec.sources.releves_suivant_jeu, 'jr1', 'jeu N+1 dans l\'empreinte des sources (fraîcheur)');
  assert.ok(avec.sources_sha !== sans.sources_sha);
  assert.deepEqual(avec.acquisitions.controle, []);
});
