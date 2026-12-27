// Lot A-5a-5c (22/12/2026, action 23 : acquisitions LMNP) : l'extension de la complétude par les jeux de l'exercice SUIVANT (N+1, lots
// A-5a-5 et A-5a-5b) est RETIRÉE (trois relectures « non » : remboursement par carte différée N+1 invisible, carte différée connue en N
// sans activité N+1 acceptée à tort ; utilité quasi nulle : tout crédit N+1 sans bien bloquait tous les achats). Règle de prudence : on
// n'étend plus. Ces tests prouvent que :
//  - un jeu N+1 présent (relevés chaînés jusqu'au 05/03, comptes rendus N+1 chaînés) ne change rien : date au 31/12, achat non prouvé,
//    releves-incomplets / comptes-rendus-incomplets toujours posés ;
//  - fin-lmnp ne lit même pas les jeux N+1 (compte des lectures) ni le journal de banque N+1, et l'empreinte des sources n'a plus de clé N+1 ;
//  - le plafond au 31/12 des relevés tient (plus prudent que la base, qui annonçait le 02/01 sans lire janvier).
// Données inventées : aucun montant, nom ni compte réel (dépôt public) ; chaque montant porte la marque « inventé ». Tests vus en échec
// avant le code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relevesJusquau, comptesRendusJusquau, VERSION_COMPLETUDE } from '../compta/preuves/completude.js';
import { entreesDesPreuves } from '../compta/preuves/acquisitions-preuves.js';
import { acquisitionsLmnp, controlerAcquisitions, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';
import { fec, lignes, pieces, liens, biens, par } from './aide-acquisitions.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const CFG = JSON.parse(lire('../config/fin-lmnp.json')).acquisitions;
const AN = 2025;
const FIN = 'fin d\'année non couverte';
const suivis = [{ id: 'cx', banque: 'BX', debut: '2025-01-01', fin: null, entites: ['LMNP'] }, { id: 'cy', banque: 'BY', debut: '2025-01-01', fin: null, entites: ['LMNP'] }];
const cpt = (/** @type {string} */ compte, /** @type {string[]} */ aus) => ({ compte, chaine: true, debut_couvert: true, fin_couverte: true,
  releves: aus.map((au, i) => ({ doc: `doc:n-${compte}-${i}:releves-2`, du: null, au, ancien: 0, nouveau: 0 })) }); // inventé
// jeu de l'exercice : dernier relevé de cx au 05/01 et de cy au 31/01 de N+1 (relevés à cheval) : la base annonçait le 05/01
const jeuN = { complet: true, comptes: [cpt('cx', ['2025-06-30', '2026-01-05']), cpt('cy', ['2026-01-31', '2025-12-02'])] };
const rel = (/** @type {string} */ sha, /** @type {string} */ du, /** @type {string} */ au) => ({ doc: `doc:${sha}:releves-2`, du, au, ancien: 0, nouveau: 0, equilibre: true, operations: 1 }); // inventé
const c1 = (/** @type {string} */ compte, /** @type {any[]} */ releves) => ({ compte, chaine: true, debut_couvert: true, fin_couverte: false, releves, cartes: [] });
/** jeu « releves » de N+1 chaîné jusqu'au 05/03 (cx) et 10/03 (cy), avec les lignes de son journal (forme des lots A-5a-5 / A-5a-5b) */
const suivant = () => ({
  jeu: { complet: false, docs_sans_fait: 0, comptes: [c1('cx', [rel('ax', '2026-01-06', '2026-01-31'), rel('bx', '2026-02-01', '2026-03-05')]), c1('cy', [rel('ay', '2026-02-01', '2026-03-10')])],
    a_prouver: [{ compte: 'cx', doc: null, raison: FIN }, { compte: 'cy', doc: null, raison: FIN }] },
  journal: {
    ax: [{ rang: 1, date_op: '2026-01-10', montant: -700, libelle: 'VIR B' }], // inventé
    bx: [{ rang: 1, date_op: '2026-02-10', montant: 123456, libelle: 'REMB ZORGLUB' }], // inventé
    ay: [{ rang: 1, date_op: '2026-02-15', montant: -40, libelle: 'CB D' }], // inventé
  },
});
const mois = (/** @type {number} */ an, /** @type {number} */ m) => `${an}-${String(m).padStart(2, '0')}`;
/** compte rendu sans report imprimé, mois 1..n de l'année an @param {number} an @param {number} n */
const jeuB = (an, n) => ({ a_prouver: Array.from({ length: 12 - n }, (_, i) => ({ doc: null, periode: mois(an, n + i + 1), raison: 'mois absent' })), hors_section: 0, sans_sens: 0, hors_colonne: 0,
  lignes: Array.from({ length: n }, (_, i) => ({ fait: `b${an}-${i + 1}`, periode: mois(an, i + 1), classe: 'solde', sens: 'credit', montant: 5 })) }); // inventé
const srcB = [{ id: 'gb', faits: { bien: 'bx', type: 'gerant', frequence: 'mensuelle' } }];
const couvB = { biens: ['bx'], declarations: { bx: { sources: ['gb'] } } };
// N+1 de gb : 3 mois prouvables et un fait au crédit (avoir) en février (inventé)
const gbSuivant = () => ({ ...jeuB(AN + 1, 3), lignes: [...jeuB(AN + 1, 3).lignes, { fait: 'gx', periode: '2026-02', classe: 'depense', sens: 'credit', montant: 50, libelle: 'AVOIR', date: '2026-02-12', bien: 'bx' }] }); // inventé

test('A-5a-5c : versions suivantes et config sans aucun bloc N+1', () => {
  assert.equal(VERSION_COMPLETUDE, 'completude-5');
  assert.equal(CFG.completude.version, 'completude-5');
  assert.equal(VERSION_ACQUISITIONS, 'acquisitions-23'); // lot A-5a-6
  assert.equal(CFG.version, 'acquisitions-23'); // lot A-5a-6
  assert.equal(CFG.completude.releves.suivant, undefined, 'bloc suivant des relevés retiré');
  assert.equal(CFG.completude.comptes_rendus.suivant, undefined, 'bloc suivant des comptes rendus retiré');
  assert.doesNotMatch(JSON.stringify(CFG.completude), /motif_ligne_carte|raisons_permises/);
  // règle écrite : complétude au 31/12 + fenetre_jours non prouvable aujourd'hui, incomplets posés (voulu), extension future = lot futur
  const r = CFG.completude.releves.regle;
  assert.match(r, /31\/12/);
  assert.match(r, /PAS prouvable/);
  assert.match(r, /releves-incomplets/);
  assert.match(r, /lot futur/);
  assert.match(CFG.completude.comptes_rendus.regle, /comptes-rendus-incomplets/);
});

test('A-5a-5c : aucun code N+1 dans les modules (lecture, jonction, motif de carte, raison_suivant, mouvements N+1)', () => {
  for (const f of ['../compta/preuves/completude.js', '../compta/preuves/acquisitions-preuves.js', '../compta/preuves/acquisitions.js', '../compta/preuves/fin-lmnp.js']) {
    const code = lire(f).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l) // hors commentaires
      // lot A24g : seules les lignes qui lisent la banque d'après la clôture pour les dettes fournisseurs ; sans effet sur le reste : tests/compta-lotA24g.test.js ;
      // lot A58d : la même banque, passée aux immeubles non cédés (information seule) ; lot A77s : passée aux séjours à recevoir (contrôle seul,
      // tests/compta-lotA77s.test.js) ; lot A77g6a-1 : pièces et listes de l'année d'après, pour la recherche des dettes (contrôle seul,
      // tests/g6a-recherche-dettes-1.test.js)
      && !(f.endsWith('fin-lmnp.js') && /\blireSuivantes\b|\bsuivantesEnPanne\b|\bimmeublesSur\(|\bsejoursARecevoirSur\(|\blireSuite\b|\btextesSuite\b|\brechercheDettesSur\(/.test(l))).join('\n');
    for (const mot of ['suivant', 'Suivant', 'lignes_suivantes', 'raison_suivant', 'MOTIF_CARTE', 'motif_ligne_carte', 'suivantes', 'lireJournal', 'journalParDefaut', 'an + 1']) {
      assert.ok(!code.includes(mot), `${f} : « ${mot} » encore dans le code`);
    }
  }
});

test('A-5a-5c : plafond au 31/12 des relevés (la base annonçait la date du dernier relevé de N, à cheval sur N+1)', () => {
  const x = relevesJusquau(jeuN, AN, suivis);
  assert.equal(x.date, '2025-12-31');
  assert.deepEqual(x.par_compte, { cx: '2025-12-31', cy: '2025-12-31' });
  assert.deepEqual(Object.keys(x).sort(), ['date', 'par_compte', 'raison'], 'aucun champ N+1 rendu');
  // jamais plus permissif : compte non chaîné jusqu'au 31/12 = null, comme la base
  assert.equal(relevesJusquau({ complet: true, comptes: [cpt('cx', ['2025-12-30']), cpt('cy', ['2026-01-31'])] }, AN, suivis).date, null);
});

test('A-5a-5c : relevés — un jeu N+1 chaîné jusqu\'au 05/03 passé en plus ne change rien (31/12)', () => {
  const x = relevesJusquau(jeuN, AN, suivis, /** @type {any} */ (suivant()));
  assert.equal(x.date, '2025-12-31');
  assert.deepEqual(x.par_compte, { cx: '2025-12-31', cy: '2025-12-31' });
  assert.deepEqual(Object.keys(x).sort(), ['date', 'par_compte', 'raison']);
});

test('A-5a-5c : comptes rendus — un jeu N+1 chaîné passé en plus ne change rien (31/12)', () => {
  const sans = comptesRendusJusquau({ gb: jeuB(AN, 12) }, srcB, AN, couvB);
  const avec = comptesRendusJusquau({ gb: jeuB(AN, 12) }, srcB, AN, couvB, /** @type {any} */ ({ gb: gbSuivant() }));
  assert.equal(sans.date, '2025-12-31');
  assert.deepEqual(avec, sans);
  assert.ok(!('lignes_suivantes' in avec));
});

// b2 inventé (aide-acquisitions.js) : achat f1 « ZORGLUB RENO VILLEQRS », facture p1, paiement L1 ; complétude par les preuves
const sansGerant = { biens: ['bx'], declarations: { bx: { sans_gerant: { source: 'pièce inventée', lu_le: '2026-12-22', exercice: AN } } } };
const preuves = (/** @type {any} */ o = {}) => ({ releves: jeuN, suivis, gerants: {}, sources: [], ...sansGerant, ouverture: {}, ...o });
const e0 = { an: AN, fec, journauxOuverture: ['AN'], biens, quotePart: [], actes: [], fecComplet: true, lignes, pieces, liens, lignesGerant: [] };
const n1 = { relevesSuivant: suivant(), gerantsSuivants: { gb: gbSuivant() } };

test('A-5a-5c : preuves — jeux N+1 ignorés par entreesDesPreuves (même résultat, aucun mouvement N+1 rendu)', () => {
  const ent = { an: AN, fec, journauxOuverture: ['AN'] };
  const sans = entreesDesPreuves(preuves(), ent), avec = entreesDesPreuves(preuves(n1), ent);
  assert.deepEqual(avec, sans);
  assert.equal(avec.relevesCompletsJusquau, '2025-12-31');
  assert.ok(!('suivantes' in avec));
  const g = { sources: srcB, gerants: { gb: jeuB(AN, 12) }, ...couvB };
  assert.deepEqual(entreesDesPreuves(preuves({ ...g, ...n1 }), ent), entreesDesPreuves(preuves(g), ent));
  assert.equal(entreesDesPreuves(preuves({ ...g, ...n1 }), ent).comptesRendusCompletsJusquau, '2025-12-31');
});

test('A-5a-5c (lot A23c : exigé au 31/12) : acquisitions — jeux N+1 présents sans effet, relevés et comptes rendus au 31/12 suffisent', () => {
  const g = { sources: srcB, gerants: { gb: jeuB(AN, 12) }, ...couvB };
  const sans = acquisitionsLmnp({ ...e0, preuves: preuves(g) });
  const avec = acquisitionsLmnp({ ...e0, preuves: preuves({ ...g, ...n1 }) });
  assert.deepEqual(avec, sans, 'les jeux N+1 ne changent rien');
  assert.equal(avec.completude.releves, '2025-12-31');
  assert.equal(avec.completude.comptes_rendus, '2025-12-31');
  // lot A23c : complétude exigée au 31/12 (la fenêtre de chaque achat est jugée à part, acquisitions-fenetre.js)
  for (const r of ['releves-incomplets', 'comptes-rendus-incomplets']) assert.ok(!avec.raisons.includes(r), r);
  assert.equal(avec.completude.exigee, '2025-12-31');
  // contrôle : recalcul sur les mêmes preuves (avec ou sans N+1) = conforme
  assert.deepEqual(controlerAcquisitions(avec, { ...e0, preuves: preuves({ ...g, ...n1 }) }), []);
  assert.deepEqual(controlerAcquisitions(avec, { ...e0, preuves: preuves(g) }), []);
});

// ---------- branchement : fin-lmnp ne lit jamais les jeux de N+1 ----------
test('A-5a-5c : finLmnpBase et signatureFinLmnp ne lisent aucun jeu de N+1 ni le journal de banque ; empreinte sans clé N+1', async () => {
  const { finLmnpBase, signatureFinLmnp } = await import('../compta/preuves/fin-lmnp.js');
  const INTER = JSON.parse(lire('../config/intermediaires.json'));
  const SUIVIS = JSON.parse(lire('../config/comptes-suivis.json')).comptes.filter((/** @type {any} */ c) => (c.entites || []).includes('LMNP'));
  const G = INTER.sources.filter((/** @type {any} */ s) => s.faits && s.faits.bien);
  const jN = { complet: true, comptes: SUIVIS.map((/** @type {any} */ c) => cpt(c.id, ['2026-01-02'])) };
  const jS = { complet: false, docs_sans_fait: 0, comptes: SUIVIS.map((/** @type {any} */ c, /** @type {number} */ i) => c1(c.id, [rel(`s${i}`, '2026-01-01', '2026-03-20')])), a_prouver: SUIVIS.map((/** @type {any} */ c) => ({ compte: c.id, doc: null, raison: FIN })) };
  const vG = (/** @type {number} */ an) => ({ a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, lignes: [{ periode: `${an}-12`, classe: 'solde', sens: 'credit', montant: 5 }] }); // inventé
  /** @type {string[]} */ let lus = [];
  const mk = (/** @type {boolean} */ avecSuivant) => ({ jeuActif: async (/** @type {string} */ robot, /** @type {number} */ an) => { lus.push(`${robot}|${an}`);
    if (an === AN + 1 && !avecSuivant) return null;
    if (robot === 'releves' && (an === AN || an === AN + 1)) return an === AN ? { cle: 'jr', valeur: jN } : { cle: 'jr1', valeur: jS };
    if ((an === AN || an === AN + 1) && G.some((/** @type {any} */ s) => s.id === robot)) return { cle: `j-${robot}-${an}`, valeur: vG(an) };
    return null; }, faitsDuDoc: async () => [] });
  let journal = 0;
  const lireJournal = async () => { journal++; return new Map(); };
  const declarationsGerants = { bx: { sources: G.map((/** @type {any} */ s) => s.id) } };
  const base = { an: AN, fec, lignes, pieces, liens, precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: biens, quotePartLmnp: [], declarationsGerants, lireJournal };
  const sans = /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ ...base, fx: mk(false) })));
  lus = [];
  const avec = /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ ...base, fx: mk(true) })));
  assert.ok(!avec.acquisitions.erreur, avec.acquisitions.erreur);
  assert.deepEqual(lus.filter((x) => x.endsWith(`|${AN + 1}`)), [], `jeux de N+1 lus : ${lus.join(', ')}`);
  for (const s of G) assert.equal(lus.filter((x) => x === `${s.id}|${AN}`).length, 1, `jeu ${s.id} lu une fois`);
  assert.equal(journal, 0, 'journal de banque N+1 jamais lu');
  assert.equal(avec.acquisitions.completude.releves, '2025-12-31');
  assert.ok(!avec.acquisitions.raisons.includes('releves-incomplets'), 'lot A23c : relevés au 31/12 suffisent');
  for (const k of ['releves_suivant_jeu', 'gerants_suivants']) assert.ok(!(k in avec.sources), `clé ${k} dans l'empreinte`);
  assert.equal(avec.sources_sha, sans.sources_sha, 'empreinte identique avec ou sans jeux N+1');
  assert.ok(!(avec.erreurs || []).some((/** @type {string} */ e) => /exercice suivant/.test(e)));
  assert.deepEqual(avec.acquisitions.controle, []);
  lus = [];
  const s1 = await signatureFinLmnp({ fx: mk(true), an: AN, precA: null });
  assert.deepEqual(lus.filter((x) => x.endsWith(`|${AN + 1}`)), [], 'signature : aucun jeu N+1 lu');
  assert.equal(s1, await signatureFinLmnp({ fx: mk(false), an: AN, precA: null }));
});
