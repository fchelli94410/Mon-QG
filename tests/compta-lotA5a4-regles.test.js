// Lot A-5a-4 (22/12/2026, action 23 : acquisitions LMNP) : trois blocages généraux remplacés par des règles fixes SOURCÉES, sans jamais
// rendre « prouvée » une acquisition sans facture + paiement bancaire au centime.
//  (1) contrepartie 108 (compte de l'exploitant) : quand le FEC n'a AUCUN compte de banque (512, config) et que la config le permet, une
//      écriture dont le crédit 108 net = les débits 20/21 nets n'est pas un apport si le paiement est prouvé par des lignes de banque
//      d'un compte suivi de l'entité, au centime, reliées à la facture ; sinon « apport-paiement-a-prouver » ; autre cas = apport-exploitant ;
//  (2) journal d'ouverture reconnu par son CONTENU : ouverture de l'exercice (lot A-5a-1, a-nouveaux.js) prouvée égale à la clôture de
//      l'an dernier (statut et tolérance en config) = aucun à-nouveau hors des journaux déclarés, plus de journal-ouverture-absent ;
//  (3) complétude lue sur les preuves rangées (compta/preuves/completude.js) : relevés = fin du dernier relevé chaîné de chaque compte
//      suivi, la plus petite ; comptes rendus = dernier compte rendu chaîné de chaque source de gérant ; aucune source de gérant =
//      aucun compte rendu exigé ; FEC : lot A23a (tests/compta-lotA23a.test.js).
// Données inventées : aucun montant, nom ni compte réel (dépôt public) ; chaque montant porte la marque « inventé ». Tests vus en échec
// avant le code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, controlerAcquisitions, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';
import { b2, c2, fec, par, lignes, pieces, liens, biens, complets } from './aide-acquisitions.js';

const CFG0 = JSON.parse(readFileSync(new URL('../config/fin-lmnp.json', import.meta.url), 'utf8'));
const CFG = CFG0.acquisitions;
const AN = 2025;

// ---------- (1) contrepartie 108 ----------
// achat f1 dont la contrepartie est 108 (au lieu de 401), payé par L1 (1er compte suivi LMNP de la config, par son id) au centime, facture p1
// correction de la 1re relecture « non » (FAIBLE) : une ligne de banque porte l'id du compte suivi (compta_lignes.compte), jamais le nom de la banque
const ID_LMNP = JSON.parse(readFileSync(new URL('../config/comptes-suivis.json', import.meta.url), 'utf8')).comptes.find((/** @type {any} */ c) => (c.entites || []).includes('LMNP')).id;
const f108 = [{ ...fec[0] }, { ...fec[1], compte: '108000' }, ...fec.slice(2)];
const L1s = [{ ...lignes[0], compte: ID_LMNP }];
const e108 = { ...b2, fec: f108, lignes: L1s };
const raisons = (/** @type {any} */ r, /** @type {string} */ cle) => par(r, cle).raisons;

test('A-5a-4 (1) : version et config sourcée de la contrepartie 108', () => {
  assert.equal(VERSION_ACQUISITIONS, 'acquisitions-20'); // lot A-5a-6 : version suivante (bien lu dans l'écriture, St/Ste)
  const c = CFG.contrepartie_exploitant;
  assert.ok(c && c.actif === true, 'règle activée en config');
  assert.deepEqual(c.comptes_banque, ['512']);
  assert.equal(c.comptes_suivis.fichier, 'config/comptes-suivis.json');
  assert.equal(c.comptes_suivis.entite, 'LMNP');
  assert.ok(Array.isArray(c.sources) && c.sources.length >= 2 && c.sources.every((/** @type {any} */ s) => /^https:\/\//.test(s.url) && /^\d{4}-\d\d-\d\d$/.test(s.lu_le) && s.dit));
  for (const k of ['apport-paiement-a-prouver', 'a-nouveau-sous-tolerance']) assert.ok(k in CFG.raisons, k);
});

test('A-5a-4 (1) : 108 sans 512 au FEC, paiement bancaire d\'un compte suivi au centime relié à la facture = plus d\'apport, prouvée', () => {
  const r = acquisitionsLmnp(e108);
  assert.equal(par(r, 'f1').statut, 'prouvee', raisons(r, 'f1').join());
  assert.deepEqual(controlerAcquisitions(r, { an: AN, fec: f108, journauxOuverture: ['AN'], biens, quotePart: [], actes: [], fecComplet: true, ...complets, pieces, lignes: L1s, liens, lignesGerant: [] }), []);
});

test('A-5a-4 (1) : un 512 au FEC = règle ancienne (apport-exploitant), jamais deviné', () => {
  const avec512 = [...f108, { cle: 'fb', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 100, credit: 0, ecriture: 'eb' }]; // inventé
  const a = par(acquisitionsLmnp({ ...e108, fec: avec512 }), 'f1');
  assert.equal(a.statut, 'a-prouver'); assert.ok(a.raisons.includes('apport-exploitant'));
  assert.ok(!a.raisons.includes('apport-paiement-a-prouver'));
  // règle coupée en config = règle ancienne
  const off = par(acquisitionsLmnp({ ...e108, cfg: { ...CFG, contrepartie_exploitant: { ...CFG.contrepartie_exploitant, actif: false } } }), 'f1');
  assert.ok(off.raisons.includes('apport-exploitant'));
});

test('A-5a-4 (1) : 108 sans paiement bancaire prouvé = apport-paiement-a-prouver (jamais prouvée)', () => {
  const cas = {
    'aucun lien': { liens: [] },
    'ligne d\'un compte non suivi': { lignes: [{ ...L1s[0], compte: 'ZZZ' }] },
    'ligne sans compte': { lignes: [{ ...L1s[0], compte: undefined }] },
    'montant différent': { lignes: [{ ...L1s[0], montant: -123455 }] }, // inventé
    'payé par un gérant': { lignes: [], liens: [{ piece: 'p1', ligne: null, gerant: { source: 'g', faits: ['k1'] } }],
      lignesGerant: [{ fait: 'k1', montant: 123456, controlee: true, classe: 'depense', sens: 'debit', bien: 'by', date: '2025-03-20' }] }, // inventé
  };
  for (const [nom, o] of Object.entries(cas)) {
    const a = par(acquisitionsLmnp({ ...e108, ...o }), 'f1');
    assert.equal(a.statut, 'a-prouver', nom); assert.ok(a.raisons.includes('apport-paiement-a-prouver'), `${nom} : ${a.raisons}`);
    assert.ok(!a.raisons.includes('apport-exploitant'), nom);
  }
});

test('A-5a-4 (1) : contrepartie mixte (108 ≠ débits 20/21 de l\'écriture) = apport-exploitant ; apport d\'un bien (terrain) sans paiement = à prouver', () => {
  const mixte = [...fec, { cle: 'fw', journal: 'AC', date: '2025-03-05', compte: '108000', libelle: 'X', debit: 0, credit: 5, ecriture: 'e1' }]; // inventé
  assert.ok(raisons(acquisitionsLmnp({ ...b2, fec: mixte, lignes: L1s }), 'f1').includes('apport-exploitant'));
  // OD e5 : 108 au crédit = terrain + structure ; aucun paiement : apport-paiement-a-prouver, jamais prouvée
  const r = acquisitionsLmnp({ ...b2, lignes: L1s });
  for (const k of ['f5', 'f6']) { assert.equal(par(r, k).statut, 'a-prouver'); assert.ok(raisons(r, k).includes('apport-paiement-a-prouver'), k); }
  // comptes suivis lus en config, jamais en dur
  const src = readFileSync(new URL('../compta/preuves/acquisitions.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /'LCL'|'BRED'|'N26'|'512'/);
});

// ---------- (2) journal d'ouverture reconnu par son contenu ----------
// FEC où le journal d'ouverture déclaré RAN est absent et où une ligne d'un autre journal est datée du 01/01 (indice d'à-nouveau)
const ouvPreuve = (/** @type {any} */ o = {}) => ({ an: AN, version: CFG0.ouverture.version, statut: 'egal-euro', raisons: [], ecarts: [], compteurs: { a_prouver: 0, ecarts: 0, cases_a_prouver: 0, cases_ecarts: 0, juges_par_case: 0 }, ...o });
const jo = ['AN', 'RAN'];

test('A-5a-4 (2) : ouverture prouvée égale à la clôture de l\'an dernier = plus de journal-ouverture-absent', () => {
  assert.ok(acquisitionsLmnp({ ...b2, journauxOuverture: jo }).raisons.includes('journal-ouverture-absent'), 'sans ouverture : règle ancienne');
  const r = acquisitionsLmnp({ ...b2, journauxOuverture: jo, ouverture: ouvPreuve() });
  assert.ok(!r.raisons.includes('journal-ouverture-absent'), r.raisons.join());
  assert.equal(par(r, 'f1').statut, 'prouvee', raisons(r, 'f1').join());
  assert.equal(r.journal_ouverture.prouve, true);
  assert.deepEqual(controlerAcquisitions(r, { an: AN, fec, journauxOuverture: jo, ouverture: ouvPreuve(), biens, quotePart: [], actes: [], fecComplet: true, ...complets, pieces, lignes, liens, lignesGerant: [] }), []);
  // statut « prouve » (au centime) aussi
  assert.ok(!acquisitionsLmnp({ ...b2, journauxOuverture: jo, ouverture: ouvPreuve({ statut: 'lu-cabinet' }) }).raisons.includes('journal-ouverture-absent'));
  assert.ok(CFG.ouverture_prouvee && typeof CFG.ouverture_prouvee.source === 'object' && /^https:\/\//.test(CFG.ouverture_prouvee.source.url));
});

test('A-5a-4 (2) : ouverture non prouvée (statut, exercice, version, raisons, écarts, à prouver) = règle ancienne', () => {
  const cas = { 'a-prouver': { statut: 'a-prouver' }, ecart: { statut: 'ecart' }, exercice: { an: AN - 1 }, version: { version: 'ouverture-0' },
    raisons: { raisons: ['fec-ligne-non-datee'] }, ecarts: { ecarts: [{ compte: '211' }] }, 'à prouver': { compteurs: { a_prouver: 1, ecarts: 0, cases_a_prouver: 0, cases_ecarts: 0 } },
    'cases à prouver': { compteurs: { a_prouver: 0, ecarts: 0, cases_a_prouver: 2, cases_ecarts: 0 } }, 'sans compteurs': { compteurs: null } };
  for (const [nom, o] of Object.entries(cas)) {
    const r = acquisitionsLmnp({ ...b2, journauxOuverture: jo, ouverture: ouvPreuve(o) });
    assert.ok(r.raisons.includes('journal-ouverture-absent'), nom); assert.equal(r.journal_ouverture.prouve, false, nom);
  }
  for (const o of [null, 'egal-euro', [], 42]) assert.ok(acquisitionsLmnp({ ...b2, journauxOuverture: jo, ouverture: o }).raisons.includes('journal-ouverture-absent'), String(o));
});

test('A-5a-4 (2) : ouverture égale à l\'euro seulement = ligne du 01/01 hors journaux d\'ouverture sous la tolérance à prouver', () => {
  assert.equal(CFG.ouverture_prouvee.statuts['egal-euro'], 100);
  assert.equal(CFG.ouverture_prouvee.statuts['lu-cabinet'], 0); // lot A-57 : « prouve » n'est plus produit par l'ouverture
  const petit = { cle: 'fp', journal: 'OD', date: '2025-01-01', compte: '218430', libelle: 'GRUMPF', debit: 99, credit: 0, ecriture: 'ep' }; // inventé
  const r = acquisitionsLmnp({ ...b2, fec: [...fec, petit], journauxOuverture: jo, ouverture: ouvPreuve() });
  assert.ok(raisons(r, 'fp').includes('a-nouveau-sous-tolerance'));
  assert.ok(!raisons(r, 'f5').includes('a-nouveau-sous-tolerance'), 'montant au-dessus de la tolérance');
  const rc = acquisitionsLmnp({ ...b2, fec: [...fec, petit], journauxOuverture: jo, ouverture: ouvPreuve({ statut: 'lu-cabinet' }) });
  assert.ok(!raisons(rc, 'fp').includes('a-nouveau-sous-tolerance'), 'au centime : aucune tolérance');
});

// ---------- (3) complétude lue sur les preuves rangées ----------
const { relevesJusquau, comptesRendusJusquau } = await import('../compta/preuves/completude.js');
const suivis = [{ id: 'cx', banque: 'BX', debut: '2025-01-01', fin: null, entites: ['LMNP'] }, { id: 'cy', banque: 'BY', debut: '2025-01-01', fin: null, entites: ['LMNP', 'perso'] },
  { id: 'cz', banque: 'BZ', debut: '2025-01-01', fin: null, entites: ['FCI'] }, { id: 'cv', banque: 'BV', debut: '2020-01-01', fin: '2024-06-30', entites: ['LMNP'] }];
const cpt = (/** @type {string} */ compte, /** @type {string[]} */ aus, /** @type {any} */ o = {}) => ({ compte, chaine: true, debut_couvert: true, fin_couverte: true, releves: aus.map((au) => ({ au })), ...o });
const jeuR = (/** @type {any[]} */ comptes, /** @type {any} */ o = {}) => ({ complet: true, comptes, ...o });

test('A-5a-4 (3) : relevés complets jusqu\'à la fin du dernier relevé chaîné, la plus petite des comptes suivis de l\'entité', () => {
  const ok = jeuR([cpt('cx', ['2025-06-30', '2026-01-05']), cpt('cy', ['2026-01-31', '2025-12-02'])]);
  // lot A-5a-5, gardé au lot A-5a-5c : plafonné au 31/12, aucun jeu N+1 lu (les lignes de banque classées de l'exercice s'arrêtent au 31/12)
  assert.equal(relevesJusquau(ok, AN, suivis).date, '2025-12-31');
  const nuls = {
    'jeu absent': null, 'jeu non complet': jeuR(ok.comptes, { complet: false }), 'compte suivi absent du jeu': jeuR([ok.comptes[0]]),
    'compte non chaîné': jeuR([ok.comptes[0], cpt('cy', ['2026-01-31'], { chaine: false })]),
    'fin non couverte': jeuR([ok.comptes[0], cpt('cy', ['2026-01-31'], { fin_couverte: false })]),
    'début non couvert': jeuR([ok.comptes[0], cpt('cy', ['2026-01-31'], { debut_couvert: false })]),
    'date illisible': jeuR([ok.comptes[0], cpt('cy', ['2026-02-30'])]), 'aucun relevé': jeuR([ok.comptes[0], cpt('cy', [])]),
    'fin avant le 31/12': jeuR([ok.comptes[0], cpt('cy', ['2025-12-30'])]),
  };
  for (const [nom, j] of Object.entries(nuls)) { const x = relevesJusquau(j, AN, suivis); assert.equal(x.date, null, nom); assert.ok(x.raison, nom); }
  // un compte d'une autre entité ou fermé avant l'exercice n'est pas exigé ; aucun compte suivi = rien de prouvé
  assert.equal(relevesJusquau(jeuR([...ok.comptes]), AN, suivis).date, '2025-12-31');
  assert.equal(relevesJusquau(ok, AN, []).date, null);
});

const srcG = [{ id: 'gp', faits: { bien: 'bx', type: 'gerant', frequence: 'mensuelle', ouverture: '^Report' } }, { id: 'gb', faits: { bien: 'by', type: 'gerant', frequence: 'mensuelle' } },
  { id: 'fa', faits: { bien: 'bx', type: 'facture', frequence: 'annuelle' } }];
const mois = (/** @type {number} */ m) => `${AN}-${String(m).padStart(2, '0')}`;
/** jeu de gérant à reports chaînés : solde(m) = 1000 + m, report(m+1) = solde(m) ; casse = mois dont le report ne suit pas (inventé) @param {number} [casse] */
const jeuP = (casse = 0) => ({ a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, lignes: Array.from({ length: 12 }, (_, i) => i + 1).flatMap((m) => [
  ...(m > 1 ? [{ periode: mois(m), classe: 'report', sens: 'credit', montant: m === casse ? 1 : 1000 + m - 1 }] : []), // inventé
  { periode: mois(m), classe: 'solde', sens: 'credit', montant: 1000 + m }, { periode: mois(m), classe: 'solde', sens: 'debit', montant: 7 }]) }); // inventé
const jeuB = () => ({ a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, lignes: [{ periode: mois(12), classe: 'solde', sens: 'credit', montant: 5 }] }); // inventé
const jeuF = () => ({ a_prouver: [], lignes: [{ periode: mois(12), montant: 5 }] }); // inventé

// correction de la 1re relecture « non » (M1) : chaque bien est couvert par une déclaration positive (sources de ses comptes rendus, ou
// « sans gérant » avec sa source), jamais déduit d'une absence
const couv = { biens: ['bx', 'by'], declarations: { bx: { sources: ['gp', 'fa'] }, by: { sources: ['gb'] } } };
test('A-5a-4 (3) : comptes rendus complets jusqu\'au dernier compte rendu chaîné, la plus petite des sources ; sans gérant = déclaré par bien', () => {
  assert.equal(comptesRendusJusquau({ gp: jeuP(), gb: jeuB(), fa: jeuF() }, srcG, AN, couv).date, `${AN}-12-31`);
  // report de juillet ≠ un solde de juin : chaîné jusqu'au 30/06
  assert.equal(comptesRendusJusquau({ gp: jeuP(7), gb: jeuB(), fa: jeuF() }, srcG, AN, couv).date, `${AN}-06-30`);
  const nuls = { 'jeu absent': { gp: jeuP(), gb: null, fa: jeuF() }, 'à prouver': { gp: jeuP(), gb: { ...jeuB(), a_prouver: [{ periode: mois(3) }] }, fa: jeuF() },
    'hors colonne': { gp: jeuP(), gb: { ...jeuB(), hors_colonne: 1 }, fa: jeuF() }, 'compteur absent': { gp: jeuP(), gb: { a_prouver: [], lignes: jeuB().lignes }, fa: jeuF() },
    'report de février cassé': { gp: jeuP(2), gb: jeuB(), fa: jeuF() } };
  for (const [nom, j] of Object.entries(nuls)) {
    const x = comptesRendusJusquau(j, srcG, AN, couv);
    assert.ok(x.date == null || x.date < `${AN}-02-01`, `${nom} : ${x.date}`); assert.equal(x.sans_gerant, false);
  }
  assert.equal(comptesRendusJusquau({ gp: jeuP(2), gb: jeuB(), fa: jeuF() }, srcG, AN, couv).date, `${AN}-01-31`);
  // fréquence absente ou inconnue : rien de prouvé
  assert.equal(comptesRendusJusquau({ x: jeuF() }, [{ id: 'x', faits: { bien: 'bx', type: 'facture' } }], AN, { biens: ['bx'], declarations: { bx: { sources: ['x'] } } }).date, null);
  // aucune source et aucune déclaration : jamais « sans gérant » (M1)
  for (const c of [undefined, { biens: ['bx'], declarations: {} }, { biens: ['bx'], declarations: { bx: { sans_gerant: { source: '' } } } }]) {
    const x = comptesRendusJusquau({}, [], AN, c); assert.equal(x.sans_gerant, false); assert.equal(x.date, null); assert.ok(x.raison);
  }
  const sans = comptesRendusJusquau({}, [], AN, { biens: ['bx'], declarations: { bx: { sans_gerant: { source: 'mandat résilié (pièce inventée)', lu_le: '2026-12-22', exercice: AN } } } });
  assert.equal(sans.sans_gerant, true); assert.equal(sans.date, null);
});

test('A-5a-4 (3) : acquisitions — aucune source de gérant = aucun compte rendu exigé (sansGerant), contrôle par recalcul', () => {
  const { comptesRendusCompletsJusquau: _c, ...sansCR } = b2;
  const r = acquisitionsLmnp({ ...sansCR, sansGerant: true });
  assert.ok(!r.raisons.includes('comptes-rendus-incomplets'), r.raisons.join());
  assert.equal(r.completude.comptes_rendus, 'sans-gerant');
  assert.ok(acquisitionsLmnp({ ...sansCR, sansGerant: 'oui' }).raisons.includes('comptes-rendus-incomplets'), 'seul true compte');
  assert.ok(c2(r, { comptesRendusCompletsJusquau: undefined }).length > 0, 'contrôle sans sansGerant = manquement');
  assert.deepEqual(c2(r, { comptesRendusCompletsJusquau: undefined, sansGerant: true }), []);
});

test('A-5a-4 (3) : FEC jamais dit complet sans preuve programmée (lot A23a : règle, source, limite et raisons écrites en config)', () => {
  const f = CFG.completude && CFG.completude.fec;
  assert.ok(f && [f.regle, f.source, f.limite].every((t) => typeof t === 'string' && t.length > 40) && Object.keys(f.raisons).length > 0);
  const src = readFileSync(new URL('../compta/preuves/fin-lmnp.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /fecComplet:\s*true/);
});

// ---------- branchement : fin-lmnp lit la complétude et l'ouverture, jamais l'appelant ----------
test('A-5a-4 : finLmnpBase lit les relevés et les comptes rendus dans les jeux actifs et passe l\'ouverture calculée', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const INTER = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8'));
  const SUIVIS = JSON.parse(readFileSync(new URL('../config/comptes-suivis.json', import.meta.url), 'utf8')).comptes.filter((/** @type {any} */ c) => (c.entites || []).includes('LMNP'));
  const G = INTER.sources.filter((/** @type {any} */ s) => s.faits && s.faits.bien);
  const releves = jeuR(SUIVIS.map((/** @type {any} */ c) => cpt(c.id, ['2026-01-20'])));
  /** jeu complet d'une source : comptes rendus sans report imprimé, ou à reports chaînés (inventés) @param {any} s */
  const jeuDe = (s) => (s.faits.ouverture ? jeuP() : s.faits.type === 'gerant' ? jeuB() : jeuF());
  const fx = { jeuActif: async (/** @type {string} */ robot, /** @type {number} */ an) => (an !== AN ? null : robot === 'releves' ? { cle: 'jr', valeur: releves }
    : G.some((/** @type {any} */ s) => s.id === robot) ? { cle: `j-${robot}`, valeur: jeuDe(G.find((/** @type {any} */ s) => s.id === robot)) } : null), faitsDuDoc: async () => [] };
  // M1 : chaque bien inventé déclaré (bx : comptes rendus des sources de la config ; by : sans gérant, source inventée)
  const declarationsGerants = { bx: { sources: G.map((/** @type {any} */ s) => s.id) }, by: { sans_gerant: { source: 'pièce inventée', lu_le: '2026-12-22', exercice: AN } } };
  const base = { fx, an: AN, fec, lignes, pieces, liens, precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: biens, quotePartLmnp: [], declarationsGerants };
  const f = /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ ...base, relevesCompletsJusquau: '2026-12-31', comptesRendusCompletsJusquau: '2026-12-31', sansGerant: true, ouverture: ouvPreuve() })));
  assert.ok(!f.acquisitions.erreur, f.acquisitions.erreur);
  // lot A-5a-5, gardé au lot A-5a-5c : plafonné au 31/12 (aucun jeu N+1 lu)
  assert.equal(f.acquisitions.completude.releves, '2025-12-31', 'lu dans le jeu « releves », jamais l\'appelant');
  assert.equal(f.acquisitions.completude.comptes_rendus, `${AN}-12-31`);
  assert.ok(!f.acquisitions.raisons.includes('releves-incomplets') && !f.acquisitions.raisons.includes('comptes-rendus-incomplets'), 'lot A23c : complets au 31/12 exigé');
  assert.ok(f.acquisitions.raisons.includes('fec-non-complet'));
  assert.equal(f.acquisitions.journal_ouverture.statut, f.ouverture.statut, 'ouverture calculée ici, jamais reçue');
  assert.deepEqual(f.acquisitions.controle, []);
});
