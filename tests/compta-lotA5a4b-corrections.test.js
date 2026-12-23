// Lot A-5a-4, correction de la 1re relecture indépendante « non » (22/12/2026) : tests écrits AVANT le code, vus en échec.
//  G1 : contrepartie 108 d'une IMMOBILISATION citée exactement (page « compte 108 » de l-expert-comptable.com : achat d'un ordinateur
//       réglé personnellement = débit 2183, crédit 108) ; règle limitée aux comptes couverts par cette source (21) ; comptes 20 = règle
//       ancienne (apport-exploitant) ; cohérence avec la règle 1 et l'étape 5 du plan écrite ;
//  M1 : « sans gérant » jamais déduit d'une absence : déclaration positive par bien (config, source citée) ;
//  M2 : un jeu de comptes rendus vide n'est jamais complet ;
//  M3 : ouverture « egal-euro » avec des comptes jugés par case = journal d'ouverture non prouvé ;
//  M4 : complétude et ouverture recalculées depuis les PREUVES par le calcul et par le contrôle, jamais reçues toutes faites ;
//  FAIBLE : § du BOFiP (introduction) ; compte suivi = id du compte de l'entité (jamais le nom de banque, « CA » partagé) ; une seule
//       définition du filtre des comptes de l'entité ; jeu de gérant lu une seule fois ; aucun volume réel en config.
// Données inventées : aucun montant, nom ni compte réel (dépôt public) ; chaque montant porte la marque « inventé ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, controlerAcquisitions, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';
import { b2, fec, par, lignes, pieces, liens, biens, complets } from './aide-acquisitions.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const CFG0 = JSON.parse(lire('../config/fin-lmnp.json'));
const CFG = CFG0.acquisitions;
const SUIVIS = JSON.parse(lire('../config/comptes-suivis.json')).comptes;
const AN = 2025;
const ID_LMNP = SUIVIS.find((/** @type {any} */ c) => (c.entites || []).includes('LMNP')).id;
const AUTRE = SUIVIS.find((/** @type {any} */ c) => !(c.entites || []).includes('LMNP'));
const f108 = [{ ...fec[0] }, { ...fec[1], compte: '108000' }, ...fec.slice(2)];
const L1s = [{ ...lignes[0], compte: ID_LMNP }];
const e108 = { ...b2, fec: f108, lignes: L1s };

// ---------- G1 ----------
test('G1 : source de l\'immobilisation payée par l\'exploitant citée exactement, règle limitée aux comptes couverts', () => {
  assert.equal(VERSION_ACQUISITIONS, 'acquisitions-20'); // lot A-5a-6 : version suivante (bien lu dans l'écriture, St/Ste)
  const c = CFG.contrepartie_exploitant;
  const immo = c.sources.find((/** @type {any} */ s) => s.url === 'https://l-expert-comptable.com/plan-comptable/compte-108-compte-de-l-exploitant');
  assert.ok(immo && /2183/.test(immo.dit) && /108/.test(immo.dit) && /réglé personnellement/.test(immo.dit) && immo.lu_le === '2026-12-22', 'source de l\'immobilisation');
  const charge = c.sources.find((/** @type {any} */ s) => /virement-compte-perso/.test(s.url));
  assert.ok(charge && /compte de charge/.test(charge.dit), 'la page sur la carte personnelle dit « compte de charge »');
  assert.deepEqual(c.comptes_couverts, ['21']);
  assert.doesNotMatch(c.regle, /compte de l'achat/, 'jamais « compte de l\'achat » sans source');
  assert.ok(typeof c.coherence_plan === 'string' && /règle 1/.test(c.coherence_plan) && /étape 5/.test(c.coherence_plan) && /non suivi/.test(c.coherence_plan));
  // BOFiP : § 1 = introduction (avant le I), § 20 = II
  const bofip = c.sources.find((/** @type {any} */ s) => /bofip/.test(s.url));
  assert.match(bofip.dit, /introduction/); assert.doesNotMatch(bofip.dit, /\(§ 1 :/);
});

test('G1 : écriture 108 dont le débit est un compte 20 (non couvert par la source) = apport-exploitant, même payée par la banque', () => {
  const f20 = [{ ...f108[0], compte: '205000' }, ...f108.slice(1)];
  const a = par(acquisitionsLmnp({ ...e108, fec: f20 }), 'f1');
  assert.ok(a.raisons.includes('apport-exploitant'), a.raisons.join());
  assert.ok(!a.raisons.includes('apport-paiement-a-prouver'));
  // compte 21 couvert : payé par un compte suivi de l'entité, prouvée
  assert.equal(par(acquisitionsLmnp(e108), 'f1').statut, 'prouvee');
});

// ---------- FAIBLE : compte suivi par entité et par id ----------
test('compte suivi = id d\'un compte de l\'entité, jamais le nom de banque partagé avec une autre entité', () => {
  assert.ok(AUTRE, 'la config a un compte d\'une autre entité');
  for (const compte of [AUTRE.id, AUTRE.banque, SUIVIS.find((/** @type {any} */ c) => c.id === ID_LMNP).banque]) {
    const a = par(acquisitionsLmnp({ ...e108, lignes: [{ ...L1s[0], compte }] }), 'f1');
    assert.equal(a.statut, 'a-prouver', compte); assert.ok(a.raisons.includes('apport-paiement-a-prouver'), compte);
  }
});

test('une seule définition du filtre des comptes suivis de l\'entité (completude.js), reprise par acquisitions.js', async () => {
  const { comptesSuivisEntite } = await import('../compta/preuves/completude.js');
  const ids = comptesSuivisEntite(SUIVIS, 'LMNP', AN).map((/** @type {any} */ c) => c.id);
  assert.ok(ids.includes(ID_LMNP) && !ids.includes(AUTRE.id));
  assert.deepEqual(comptesSuivisEntite([{ id: 'v', entites: ['LMNP'], debut: '2020-01-01', fin: '2024-12-31' }], 'LMNP', AN), [], 'fermé avant l\'exercice');
  for (const f of ['../compta/preuves/acquisitions.js', '../compta/preuves/completude.js']) {
    assert.equal((lire(f).match(/entites\.includes/g) || []).length, f.endsWith('completude.js') ? 1 : 0, f);
  }
});

// ---------- M2 ----------
test('M2 : un jeu de comptes rendus vide n\'est jamais complet (fréquence annuelle ou mensuelle)', async () => {
  const { comptesRendusJusquau } = await import('../compta/preuves/completude.js');
  const vide = { a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, lignes: [] };
  for (const [type, frequence] of [['facture', 'annuelle'], ['gerant', 'annuelle'], ['gerant', 'mensuelle'], ['facture', 'mensuelle']]) {
    const x = comptesRendusJusquau({ s: vide }, [{ id: 's', faits: { bien: 'bx', type, frequence } }], AN, { biens: ['bx'], declarations: { bx: { sources: ['s'] } } });
    assert.equal(x.date, null, `${type} ${frequence}`); assert.ok(x.raison);
  }
});

// ---------- M1 ----------
test('M1 : bien sans déclaration ou source déclarée absente = comptes rendus à prouver', async () => {
  const { comptesRendusJusquau } = await import('../compta/preuves/completude.js');
  const jeu = { a_prouver: [], lignes: [{ periode: `${AN}-12`, montant: 5 }] }; // inventé
  const src = [{ id: 's', faits: { bien: 'bx', type: 'facture', frequence: 'mensuelle' } }];
  assert.equal(comptesRendusJusquau({ s: jeu }, src, AN, { biens: ['bx'], declarations: { bx: { sources: ['s'] } } }).date, `${AN}-12-31`);
  const nuls = { 'bien non déclaré': { biens: ['bx', 'bz'], declarations: { bx: { sources: ['s'] } } },
    'source déclarée absente': { biens: ['bx'], declarations: { bx: { sources: ['s', 'inconnue'] } } },
    'sans gérant sans date de lecture': { biens: ['bx', 'bz'], declarations: { bx: { sources: ['s'] }, bz: { sans_gerant: { source: 'x' } } } } };
  for (const [nom, c] of Object.entries(nuls)) { const x = comptesRendusJusquau({ s: jeu }, src, AN, c); assert.equal(x.date, null, nom); assert.equal(x.sans_gerant, false, nom); assert.ok(x.raison, nom); }
  // déclaré sans gérant avec sa source : le bien n'exige rien, les autres biens gardent leurs sources
  assert.equal(comptesRendusJusquau({ s: jeu }, src, AN, { biens: ['bx', 'bz'], declarations: { bx: { sources: ['s'] }, bz: { sans_gerant: { source: 'pièce inventée', lu_le: '2026-12-22', exercice: AN } } } }).date, `${AN}-12-31`);
  // config : déclarations par bien, sources citées ; aucun bien « sans gérant » sans source
  const cr = CFG.completude.comptes_rendus;
  assert.ok(cr.biens && typeof cr.biens === 'object' && Array.isArray(cr.types_exclus));
  for (const [b, d] of Object.entries(/** @type {Record<string, any>} */ (cr.biens))) {
    assert.ok((Array.isArray(d.sources) && d.sources.length) || (d.sans_gerant && d.sans_gerant.source && d.sans_gerant.lu_le), b);
  }
});

// ---------- M3 ----------
test('M3 : ouverture « egal-euro » avec des comptes jugés par case (ou compteur absent) = journal d\'ouverture non prouvé', () => {
  const o = (/** @type {any} */ c) => ({ an: AN, version: CFG0.ouverture.version, statut: 'egal-euro', raisons: [], ecarts: [], compteurs: { a_prouver: 0, ecarts: 0, cases_a_prouver: 0, cases_ecarts: 0, ...c } });
  const jo = ['AN', 'RAN'];
  assert.ok(!acquisitionsLmnp({ ...b2, journauxOuverture: jo, ouverture: o({ juges_par_case: 0 }) }).raisons.includes('journal-ouverture-absent'));
  for (const c of [{ juges_par_case: 1 }, {}]) {
    const r = acquisitionsLmnp({ ...b2, journauxOuverture: jo, ouverture: o(c) });
    assert.ok(r.raisons.includes('journal-ouverture-absent'), JSON.stringify(c)); assert.equal(r.journal_ouverture.prouve, false);
  }
  assert.match(CFG.ouverture_prouvee.regle, /juges_par_case/);
  assert.doesNotMatch(CFG.ouverture_prouvee.regle, /\d+ lignes/, 'aucun volume réel en config');
});

// ---------- M4 ----------
const jeuR = (/** @type {string} */ au) => ({ complet: true, comptes: SUIVIS.filter((/** @type {any} */ c) => (c.entites || []).includes('LMNP')).map((/** @type {any} */ c) => ({ compte: c.id, chaine: true, debut_couvert: true, fin_couverte: true, releves: [{ au }] })) });
const preuves = (/** @type {string} */ au) => ({ releves: jeuR(au), gerants: {}, sources: [], biens: ['bx'], declarations: { bx: { sans_gerant: { source: 'pièce inventée', lu_le: '2026-12-22', exercice: AN } } },
  ouverture: { reglesBilan: [], fecPrec: null, pagePrec: null } });
const sansCompletude = (() => { const { relevesCompletsJusquau: _a, comptesRendusCompletsJusquau: _b, ...x } = b2; return x; })();

test('M4 : acquisitions lues sur les preuves (complétude et ouverture recalculées), jamais reçues avec elles', () => {
  const r = acquisitionsLmnp({ ...sansCompletude, preuves: preuves('2026-03-05') });
  assert.equal(r.completude.releves, '2025-12-31', 'lots A-5a-5 et A-5a-5c : plafonné au 31/12 (aucun jeu N+1 lu)');
  assert.equal(r.completude.comptes_rendus, 'sans-gerant');
  assert.equal(r.journal_ouverture.prouve, false, 'ouverture recalculée par a-nouveaux.js (aucun juge : à prouver)');
  // preuves ET entrées toutes faites : ambigu, entree-illisible
  assert.ok(acquisitionsLmnp({ ...b2, preuves: preuves('2026-03-05') }).raisons.includes('entree-illisible'));
});

test('M4 : le contrôle recalcule depuis les preuves, jamais depuis les entrées du résultat', () => {
  const e = { ...sansCompletude, preuves: preuves('2026-03-05') };
  const r = acquisitionsLmnp(e);
  const o = { an: AN, fec, journauxOuverture: ['AN'], biens, quotePart: [], actes: [], fecComplet: true, pieces, lignes, liens, lignesGerant: [] };
  assert.deepEqual(controlerAcquisitions(r, { ...o, preuves: preuves('2026-03-05') }), []);
  // preuves différentes de celles du calcul (relevés plus courts ; lots A-5a-5 et A-5a-5c : avant le 31/12, car au-delà tout est plafonné au 31/12) : manquement
  assert.ok(controlerAcquisitions(r, { ...o, preuves: preuves('2025-12-30') }).length > 0);
  // entrées toutes faites qui contredisent les preuves : manquement
  assert.ok(controlerAcquisitions(r, { ...o, ...complets, preuves: preuves('2026-03-05') }).length > 0);
});

test('M4 + FAIBLE : fin-lmnp passe les preuves (jamais les dates) et lit chaque jeu de gérant une seule fois', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const INTER = JSON.parse(lire('../config/intermediaires.json'));
  const G = INTER.sources.filter((/** @type {any} */ s) => s.faits && s.faits.bien);
  /** @type {Record<string, number>} */ const lus = {};
  // comptes rendus de janvier à décembre, report de chaque mois = solde du mois d'avant (sources à solde reporté) (inventé)
  const chaine = Array.from({ length: 12 }, (_, i) => `${AN}-${String(i + 1).padStart(2, '0')}`).flatMap((periode, i) => [
    { periode, classe: 'solde', sens: 'credit', montant: 5 }, ...(i ? [{ periode, classe: 'report', sens: 'credit', montant: 5 }] : [])]); // inventé
  const fx = { jeuActif: async (/** @type {string} */ robot, /** @type {number} */ an) => { lus[robot] = (lus[robot] || 0) + 1; // lot A-5a-5c : toutes les lectures comptées (aucun jeu N+1 lu)
    return an !== AN ? null : robot === 'releves' ? { cle: 'jr', valeur: jeuR('2026-01-20') }
      : G.some((/** @type {any} */ s) => s.id === robot) ? { cle: `j-${robot}`, valeur: { a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, lignes: chaine } } : null; },
  faitsDuDoc: async () => [] };
  /** @type {any[]} */ const vus = [];
  const declarationsGerants = { bx: { sources: G.map((/** @type {any} */ s) => s.id) }, by: { sans_gerant: { source: 'pièce inventée', lu_le: '2026-12-22', exercice: AN } } };
  const f = /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ fx, an: AN, fec, lignes, pieces, liens, precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {},
    biensLmnp: biens, quotePartLmnp: [], declarationsGerants, controler: (/** @type {any} */ r, /** @type {any} */ e) => { vus.push(e); return controlerAcquisitions(r, e); } })));
  assert.ok(!f.acquisitions.erreur, f.acquisitions.erreur);
  assert.equal(vus.length, 1);
  assert.ok(vus[0].preuves && typeof vus[0].preuves === 'object', 'preuves passées au contrôle');
  for (const k of ['relevesCompletsJusquau', 'comptesRendusCompletsJusquau', 'sansGerant', 'ouverture']) assert.equal(vus[0][k], undefined, k);
  assert.equal(f.acquisitions.completude.releves, '2025-12-31', 'lots A-5a-5 et A-5a-5c : plafonné au 31/12 (aucun jeu N+1 lu)');
  assert.equal(f.completude.comptes_rendus.date, `${AN}-12-31`);
  for (const s of G) assert.equal(lus[s.id], 1, `jeu ${s.id} lu ${lus[s.id]} fois`);
});
