// Lot 28 (étape 6 « fin d'année » : liasse 2033-B depuis le journal ; demande du coordinateur du 21/12/2026). Données fictives
// (aucun montant réel : dépôt public). Méthode relue « pro » (3e relecture), écrite dans compta/preuves/liasse.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { lireCases2033B, liasse2033B, arrondiEuro, VERSION_LIASSE, ORDRE_STATUTS, HORS_LOT_LIASSE } from '../compta/preuves/liasse.js';
const REGLES = createRequire(import.meta.url)('../config/liasse_is.json').resultat;

const pad = (/** @type {string} */ s, /** @type {number} */ n) => s.padEnd(n);
// page fictive au format de la plaquette : libellé + code à gauche, colonne N (finit avant l'en-tête N-1), colonne N-1
const L = (/** @type {string} */ lib, /** @type {string} */ n, /** @type {string} */ n1) => `${pad(lib, 60)}${n.padStart(18)}${n1.padStart(22)}`;
const PAGE = (/** @type {string[]} */ corps) => [
  `${pad('', 40)}COMPTE DE RESULTAT SIMPLIFIE            DGFiP N° 2033-B-SD2026`,
  `${pad('', 64)}Exercice N clos le     Exercice N-1 clos le`,
  ...corps].join('\n');
const BASE = [
  L('      Production vendue services 218', '1 000', '900'),
  L('      Total des produits d\'exploitation (I) 232', '1 000', '900'),
  L('      Autres charges externes 242', '600', '500'),
  L('      Impôts, taxes 244', '100', '90'),
  L('      Dotations aux amortissements 254', '700', '600'),
  L('      Total des charges d\'exploitation (II) 264', '1 400', '1 190'),
  L('      1 - RÉSULTAT D\'EXPLOITATION (I - II) 270', '(400)', '(290)'),
  L('      Charges financières (V) 294', '100', '80'),
  L('      BÉNÉFICE OU PERTE 310', '(500)', '(370)'),
  `${pad('      Reporter le bénéfice col. 1, le déficit col. 2 312', 70)}314${'500'.padStart(26)}`,
  L('      Amortissements non déductibles 318', '500', ''),
  L('      Résultat fiscal 352', '', '12'),
];

test('version et ordre des statuts (le pire d\'abord)', () => {
  assert.equal(VERSION_LIASSE, 'liasse-10'); // lot AOUV (liasse-7 : lot A-19b ; liasse-6 : action 27 ; liasse-5 : lot A-4c ; liasse-4 : lot A-4b)
  assert.deepEqual(ORDRE_STATUTS.slice(-1), ['prouvee']);
  assert.ok(ORDRE_STATUTS.indexOf('a-prouver') < ORDRE_STATUTS.indexOf('lu-cabinet') && ORDRE_STATUTS.indexOf('lu-cabinet') < ORDRE_STATUTS.indexOf('a-corriger'));
  assert.ok(HORS_LOT_LIASSE.some((x) => /2033-A/.test(x)) && HORS_LOT_LIASSE.some((x) => /39 C/.test(x)));
});

test('arrondi à l\'euro : demi-euro loin de zéro, négatifs compris', () => {
  assert.equal(arrondiEuro(150), 2); assert.equal(arrondiEuro(-150), -2); assert.equal(arrondiEuro(149), 1); assert.equal(arrondiEuro(-149), -1); assert.equal(arrondiEuro(-50), -1);
});

test('lecture : colonne N seule, parenthèses = négatif, code de 2e colonne, case vide = 0, N-1 ignorée', () => {
  const r = lireCases2033B(PAGE(BASE));
  assert.equal(r.erreur, undefined);
  assert.equal(r.cases['218'], 1000); assert.equal(r.cases['270'], -400); assert.equal(r.cases['310'], -500);
  assert.equal(r.cases['314'], 500); assert.equal(r.cases['312'], 0); assert.equal(r.cases['318'], 500);
  assert.equal(r.cases['352'], 0, 'seule la colonne N-1 porte un nombre : N vide');
  assert.ok(r.vides.includes('352') && r.vides.includes('312'));
  assert.deepEqual(r.illisibles, []);
});

test('lecture : deux nombres en colonne N pour une case = illisible ; total lu ≠ somme des cases = illisible', () => {
  const deux = BASE.map((l) => (/ 242/.test(l) ? L('      Autres charges externes 242', '5 600 1', '500') : l));
  assert.ok(lireCases2033B(PAGE(deux)).illisibles.includes('242'));
  const faux = BASE.map((l) => (/ 264/.test(l) ? L('      Total des charges (II) 264', '1 500', '1 190') : l));
  const r = lireCases2033B(PAGE(faux));
  assert.ok(r.illisibles.includes('264')); assert.equal(r.cases['264'], undefined);
});

test('lecture : nombre égal à un code de 2e colonne au bord de la colonne N = montant ; grand nombre qui déborde à gauche de l\'en-tête N = lu', () => {
  const r = lireCases2033B(PAGE(BASE.map((l) => (/ 244/.test(l) ? L('      Impôts, taxes 244', '350', '90') : / 254/.test(l) ? L('      Dotations aux amortissements 254', '450', '600') : l))));
  assert.equal(r.cases['244'], 350); assert.equal(r.cases['254'], 450); assert.deepEqual(r.illisibles, []);
  const g = BASE.map((l) => (/ 218/.test(l) ? `${pad('      Production vendue services 218', 60)}${'1 000 000 000 000'.padStart(18)}${'900'.padStart(22)}` : l));
  const lu = lireCases2033B(PAGE(g));
  assert.equal(lu.cases['218'], 1000000000000);
});

test('lecture : page sans 2033-B ou sans en-têtes N / N-1 = erreur, aucune case', () => {
  assert.match(lireCases2033B('autre page').erreur, /introuvable/);
  assert.match(lireCases2033B('DGFiP N° 2033-B-SD2026\n218  1 000').erreur, /en-têtes/);
});

// FEC fictif : produits 706 (1 000), charges 606 (600), 635 (100), 6811 (700), 661 (100)
const E = (/** @type {string} */ cle, /** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD') => ({ cle, compte, journal, date: '2025-06-30', debit, credit, libelle: cle });
const FEC = [E('v', '706000', 0, 100000), E('a', '606000', 60000, 0), E('t', '635100', 10000, 0), E('d', '681100', 70000, 0), E('i', '661100', 10000, 0), E('ouv', '606000', 99900, 0, 'AN')];
const ECARTS = {
  comptes: [
    { compte: '606000', egal: 60000, rapprochees: [{ ligne: 'b1', montant: 60000 }], pieces: [] },
    { compte: '635100', egal: 10000, rapprochees: [], pieces: [{ piece: 'p1', montant: 10000 }] },
    { compte: '661100', egal: 10000, rapprochees: [{ ligne: 'b2', montant: 10000 }], pieces: [] },
  ],
  ecarts: [
    { cle: 'v', sens: 'fec', compte: '706000', montant: -100000, statut: 'autre-etape', source: 'src', cause: 'étape 3' },
    { cle: 'd', sens: 'fec', compte: '681100', montant: 70000, statut: 'autre-etape', cause: 'dotation' },
  ],
};
const JUGE = { texte: PAGE(BASE), fichier: 'x.pdf', sha256: 'f'.repeat(64), accuse: 'accusé fictif' };
const base = (/** @type {any} */ o = {}) => liasse2033B({ an: 2025, fec: FEC, ecarts: ECARTS, verdicts: [{ ligne: 'b1', verdict: 'reliee', montant_ocr: false }, { ligne: 'b2', verdict: 'reliee', montant_ocr: false }],
  lignes: [{ id: 'b1', bien: 'b' }, { id: 'b2', bien: 'b' }], pieces: [{ cle: 'p1', bien: 'b' }], acceptes: [], juge: JUGE, journauxOuverture: ['AN'], regles: REGLES, sources: { src: { prouvee: true, raison: '' } }, ...o });
const cas = (/** @type {any} */ r, /** @type {string} */ k) => r.cases.find((/** @type {any} */ x) => x.case === k);

test('case prouvée : banque reliée à sa pièce, pièce reliée, source sans écart à prouver ; à-nouveaux exclus', () => {
  const r = base();
  assert.equal(cas(r, '242').statut, 'prouvee'); assert.equal(cas(r, '242').cabinet, 600); assert.equal(cas(r, '242').prouve_centimes, 60000);
  assert.equal(cas(r, '244').statut, 'prouvee'); assert.equal(cas(r, '294').statut, 'prouvee'); assert.equal(cas(r, '218').statut, 'prouvee');
  assert.equal(cas(r, '254').statut, 'lu-cabinet', 'dotations : tableau du cabinet, pas prouvé par pièces');
  assert.equal(cas(r, '232').statut, 'lu-cabinet', 'lot A22a : composantes 209, 210… sans compte au FEC'); assert.equal(cas(r, '264').statut, 'lu-cabinet', 'le total hérite du pire');
  assert.equal(cas(r, '310').cabinet, -500); assert.equal(cas(r, '318').cabinet, 500, 'CGI 39 C II : dotation non déductible = 700 − 200');
  assert.equal(cas(r, '314').cabinet, 500); assert.equal(cas(r, '318').statut, 'lu-cabinet');
  // lot 29 : corrections fiscales calculées ; sans régime lu sur un accusé, 360 reste à prouver
  assert.equal(cas(r, '350').cabinet, 0); assert.match(cas(r, '360').causes[0].cause, /non lu/);
  assert.match(r.juge.depot, /accusé de dépôt lu/);
  const sans = base({ juge: { ...JUGE, accuse: null } });
  assert.equal(cas(sans, '242').statut, 'juge-a-verifier'); assert.match(sans.juge.depot, /à vérifier/);
});

test('ligne de banque rapprochée sans pièce reliée = a-prouver, montant hors du prouvé', () => {
  const r = base({ verdicts: [{ ligne: 'b1', verdict: 'a-prouver' }, { ligne: 'b2', verdict: 'reliee', montant_ocr: false }] });
  assert.equal(cas(r, '242').statut, 'a-prouver'); assert.equal(cas(r, '242').prouve_centimes, 0);
  assert.match(cas(r, '242').causes[0].cause, /sans pièce reliée/);
  assert.equal(cas(r, '232').statut, 'lu-cabinet', 'lot A22a : composantes sans compte au FEC');
});

test('source de l\'étape 3 avec un écart « a-prouver » inscrit : ses écritures restent à prouver', () => {
  const r = base({ acceptes: [{ source: 'src', statut: 'a-prouver' }, { source: 'autre', statut: 'accepte' }] });
  assert.equal(cas(r, '218').statut, 'a-prouver'); assert.equal(cas(r, '218').prouve_centimes, 0);
  assert.equal(cas(r, '310').statut, 'a-prouver');
});

test('source de l\'étape 3 sans jeu complet égal au FEC : à prouver avec la raison', () => {
  const r = base({ sources: { src: { prouvee: false, raison: 'jeu incomplet' } } });
  assert.equal(cas(r, '218').statut, 'a-prouver'); assert.match(cas(r, '218').causes[0].cause, /jeu incomplet/);
  assert.equal(cas(base({ sources: {} }), '218').statut, 'a-prouver');
});

test('318 à prouver si le résultat avant amortissements dépasse la dotation sans stock 39 C de l\'an dernier lu (lot 29)', () => {
  const fec = FEC.map((l) => (l.cle === 'v' ? E('v', '706000', 0, 300000) : l));
  const ec = { ...ECARTS, ecarts: ECARTS.ecarts.map((x) => (x.cle === 'v' ? { ...x, montant: -300000 } : x)) };
  const r = base({ fec, ecarts: ec });
  assert.ok(['a-prouver', 'correspondance-a-verifier'].includes(cas(r, '318').statut)); assert.match(cas(r, '318').causes[0].cause, /39 C N-1/);
});

test('rapprochement sans ligne ni pièce gardée (reste d\'egal non nul) : à prouver', () => {
  const ec = { ...ECARTS, comptes: ECARTS.comptes.map((c) => (c.compte === '606000' ? { ...c, rapprochees: [{ ligne: 'b1', montant: 50000 }] } : c)) };
  assert.equal(cas(base({ ecarts: ec }), '242').statut, 'a-prouver');
});

test('compte du FEC non classé : totaux en correspondance-a-verifier', () => {
  const r = base({ fec: [...FEC, E('z', '609999', 100, 0)], regles: REGLES.map((x) => ({ ...x, p: x.p.filter((y) => !'609999'.startsWith(y)) })) });
  assert.deepEqual(r.non_classes, ['609999']); assert.equal(cas(r, '264').statut, 'correspondance-a-verifier');
});

test('quote-part non prouvée : banque ou pièce du bien = a-prouver', () => {
  const r = base({ biensQuotePart: ['b'] });
  assert.equal(cas(r, '242').statut, 'a-prouver'); assert.equal(cas(r, '244').statut, 'a-prouver');
});

test('écarts du lot 22-24 : explique et a-corriger gardent leur statut ; somme non expliquée = a-prouver', () => {
  const ec = { ...ECARTS, comptes: ECARTS.comptes.filter((c) => c.compte !== '635100'), ecarts: [...ECARTS.ecarts, { cle: 't', sens: 'fec', compte: '635100', montant: 10000, statut: 'explique', cause: 'décision' }] };
  assert.equal(cas(base({ ecarts: ec }), '244').statut, 'explique');
  const ac = { ...ec, ecarts: ec.ecarts.map((x) => (x.cle === 't' ? { ...x, statut: 'a-corriger' } : x)) };
  assert.equal(cas(base({ ecarts: ac }), '244').statut, 'a-corriger');
  const rien = { ...ECARTS, comptes: ECARTS.comptes.filter((c) => c.compte !== '635100') };
  const r = base({ ecarts: rien });
  assert.equal(cas(r, '244').statut, 'a-prouver'); assert.match(cas(r, '244').causes[0].cause, /non expliquée/);
});

test('ligne de banque classée sans écriture du cabinet : le compte n\'est pas prouvé en entier', () => {
  const ec = { ...ECARTS, ecarts: [...ECARTS.ecarts, { cle: 'b9', sens: 'banque', compte: '606000', montant: 500, statut: 'a-prouver', cause: 'sans écriture' }] };
  assert.equal(cas(base({ ecarts: ec }), '242').statut, 'a-prouver');
});

test('correspondance : case du FEC arrondie ≠ case déposée = correspondance-a-verifier ; juge absent = illisible', () => {
  const juge = { ...JUGE, texte: PAGE(BASE.map((l) => (/ 244/.test(l) ? L('      Impôts, taxes 244', '101', '90') : / 264/.test(l) ? L('      Total des charges (II) 264', '1 401', '1 190') : l))) };
  assert.equal(cas(base({ juge }), '244').statut, 'correspondance-a-verifier');
  const r = base({ juge: null });
  assert.equal(cas(r, '242').statut, 'illisible'); assert.equal(r.juge, null);
});

test('liasse.js ne lit jamais le registre ni l\'ancienne liasse ni la répartition au prorata', () => {
  const src = readFileSync(new URL('../compta/preuves/liasse.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /_lmnp_liasse|_lmnp\.js|registre39c|etat39C|repartirProrata|plaquettesCorrigees/);
});

test('plaquette plus récente du même exercice dans le dossier : juge-a-verifier', () => {
  assert.equal(cas(base({ juge: { ...JUGE, plus_recentes: ['2099-01-01 - plaquette'] } }), '242').statut, 'juge-a-verifier');
});

import { chercherBase, rangerBanque } from '../api/_compta_base.js';
import { VERSIONS, empreinte } from '../api/_compta_journal_lmnp.js';
import { VERSION_CASES_LMNP } from '../compta/preuves/cases-lmnp.js';
import { depotMemoire } from '../api/_pieces.js';
import { accuseFictif } from './aide-liasse.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { rangerJugeLiasse, plusRecentes } from '../api/_compta_liasse_juge.js';
import { ecartsFec } from '../compta/preuves/ecarts.js';

test('ecarts-4 garde ce qui fait « egal » : lignes rapprochées, pièces, source de l\'étape 3', () => {
  const r = ecartsFec({ an: 2025, cfg: { fenetreJours: 10 }, fec: [{ cle: 'e1', journal: 'OD', date: '2025-03-03', compte: '606000', debit: 4321, credit: 0, libelle: 'X' }],
    lignes: [{ id: 'l1', type: 'lmnp', pcg: '606000', date: '2025-03-04', montant: -4321 }], pieces: [], liens: [] });
  const c = r.comptes.find((x) => x.compte === '606000');
  assert.deepEqual(c.rapprochees, [{ ligne: 'l1', montant: 4321 }]); assert.deepEqual(c.pieces, []);
});

test('plaquette plus récente : même exercice, date du nom postérieure', () => {
  const cfg = { fichier: 'd/2026-12-02 - plaquette du X.pdf', motif: 'plaquette du x' };
  assert.deepEqual(plusRecentes(['2026-12-02 - plaquette du X.pdf', '2026-11-25 - plaquette du X.pdf', '2027-01-05 - plaquette du X.pdf', '2027-02-01 - autre.pdf'], cfg), ['2027-01-05 - plaquette du X.pdf']);
});

test('juge : empreinte renvoyée par le robot fausse = refusé ; page rangée sinon ; 2e passage = rien relu', async () => {
  const octets = Buffer.from('%PDF fictif'), sha = (await import('node:crypto')).createHash('sha256').update(octets).digest('hex');
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ u) => (u.includes(':/children') ? { ok: true, json: async () => ({ value: [{ name: 'x' }] }) } : { ok: true, status: 200, arrayBuffer: async () => octets }));
  try {
    const d = depotMemoire([]);
    const a = await rangerJugeLiasse('jeton', 2025, {}, d);
    assert.equal(a.deja, false); assert.equal(a.empreinte, sha);
    assert.equal((await rangerJugeLiasse('jeton', 2025, { octetsSha: 'a'.repeat(64), page: 'DGFiP N° 2033-B-SD' }, d)).ok, false);
    assert.equal((await rangerJugeLiasse('jeton', 2025, { octetsSha: sha, page: 'DGFiP N° 2033-B-SD' }, d)).rangee, true);
    assert.equal(d.etat.get('base-juge-liasse:2025').sha256, sha);
    assert.equal((await rangerJugeLiasse('jeton', 2025, {}, d)).deja, true);
    // plaquette plus récente ajoutée après le rangement : vue au passage suivant, sans relire le PDF
    const nom = String(createRequire(import.meta.url)('../config/liasses-deposees.json').lmnp['2025'].motif);
    globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ u) => (u.includes(':/children') ? { ok: true, json: async () => ({ value: [{ name: `2099-01-01 - ${nom}.pdf` }] }) } : { ok: true, status: 200, arrayBuffer: async () => octets }));
    assert.equal((await rangerJugeLiasse('jeton', 2025, {}, d)).plus_recentes, 1);
    assert.equal(d.etat.get('base-juge-liasse:2025').plus_recentes.length, 1);
    assert.equal((await rangerJugeLiasse('jeton', 1999, {}, d)).absent, true);
  } finally { globalThis.fetch = avant; }
});

test('câblage : robot → base-liasse → chercher_base table liasse (périmée si nouvelle ligne)', async () => {
  const an = 2025, d = depotMemoire([]), faits = creerFaits(stockageMemoire());
  d.faits = faits;
  const sha = 'c'.repeat(64), doc = cleDoc(sha, 'fec-1');
  const f1 = cleFait({ type: 'fec', sha, position: 10, version: 'fec-1' });
  const v = { journal_fec: 'OD', date: `${an}-03-03`, compte_fec: '606000', reference: null, libelle_imprime: 'ACHAT', montant: 5000, sens_fec: 'D', champs: { ecriture_num: '1', piece_date: null, debit: 5000, credit: 0 }, texte_sha: sha };
  const jeuV = { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: 1, totaux: {}, docs_sans_fait: 0 };
  const jeu = cleJeu('fec', an, jeuV);
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }],
    [f1, v], [jeu, jeuV], [cleFin('fec', an, new Date(`${an}-12-31T10:00:00Z`)), { jeu, version_code: 'fec-1', lignes: 1 }]]);
  d.etat.set(`base-juge-liasse:${an}`, { fichier: `x/${an + 1}-12-02 - plaquette.pdf`, sha256: 'f'.repeat(64), plus_recentes: [], page: PAGE(BASE) });
  // lot 29 : accusé de dépôt fictif lu (date de dépôt = date du nom de la plaquette)
  d.etat.set(`base-juge-accuse:${an}`, { fichier: 'x/ar.pdf', sha256: 'a'.repeat(64), texte: accuseFictif(an, `02/12/${an + 1}`) });
  const r = await rangerBanque({ an, lignes: [{ id: 'b1', compte: 'banque1', date: `${an}-03-04`, montant: -5000, libelle: 'ACHAT', regle: 'r', type: 'lmnp', pcg: '606000' }] },
    { depot: d, porte: async () => {}, maintenant: () => `${an}-12-20T10:00:00.000Z` });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.erreur_liasse, undefined);
  const l = d.etat.get(`base-liasse:${an}`);
  // lot A24a1 : intérêts courus rangés avec la liasse et rendus par chercher_base ; tableaux non lus : aucun montant, jamais 0
  assert.equal(l.interets_courus.compte, '1648', JSON.stringify(l.interets_courus)); assert.ok(l.interets_courus.prets.every((/** @type {any} */ x) => x.montant === null));
  assert.deepEqual((await chercherBase({ table: 'liasse', an }, { depot: d })).interets_courus.compte, '1648');
  assert.equal(l.version, VERSION_LIASSE); assert.equal(l.fec_jeu, jeu); assert.equal(l.ecarts_version, 'ecarts-4');
  const c242 = l.cases.find((/** @type {any} */ x) => x.case === '242');
  assert.equal(c242.cabinet, 50); assert.equal(c242.statut, 'correspondance-a-verifier', 'juge fictif : 600'); assert.match(c242.causes[0].cause, /sans pièce reliée/);
  const c = await chercherBase({ table: 'liasse', an }, { depot: d });
  assert.equal(c.nombre, l.cases.length); assert.ok(c.hors_lot.length >= 4);
  assert.ok(c.lignes.every((/** @type {any} */ x) => x.statut === 'prouvee' || x.montant === null), 'aucun montant non prouvé rendu');
  assert.equal((await chercherBase({ table: 'liasse', an, statut: 'a-prouver' }, { depot: d })).lignes.every((/** @type {any} */ x) => x.statut === 'a-prouver'), true);
  assert.ok(c.lignes.every((/** @type {any} */ x) => !('prouve_centimes' in x)), 'montant prouvé rendu seulement pour une case prouvée');
  // lot A26j-1 : cases du journal montrées à côté, statut et montant de la liasse inchangés ; à refaire = aucun montant
  assert.deepEqual(c.cases_journal, { etat: 'pas-calcule' });
  const J242 = { total: 90, prouve: 40, a_prouver: [{ raison: 'x', nombre: 1, montant: 50 }], lignes: 2 }, rangee = { maj: 'm', version: VERSION_CASES_LMNP, liasse_maj: l.maj, sources: { versions: VERSIONS, decisions_sha: empreinte(null) }, cases: { 242: J242 }, non_rendues: [], sans_case: [], manques: [] };
  d.etat.set(`base-cases-lmnp:${an}`, rangee); const cj = await chercherBase({ table: 'liasse', an }, { depot: d });
  assert.deepEqual(cj.cases_journal, { etat: 'a-jour', maj: 'm', non_rendues: [], sans_case: [], manques: [] }); assert.equal(cj.somme_centimes, c.somme_centimes);
  assert.deepEqual(cj.lignes, c.lignes.map((/** @type {any} */ x) => (x.formulaire === '2033-B' && x.case === '242' ? { ...x, journal: J242 } : x)));
  d.etat.set(`base-cases-lmnp:${an}`, { ...rangee, liasse_maj: 'autre' }); const cp = await chercherBase({ table: 'liasse', an }, { depot: d }); assert.equal(cp.cases_journal.etat, 'a-recalculer'); assert.deepEqual(cp.lignes, c.lignes);
  const jg = d.etat.get(`base-juge-liasse:${an}`); d.etat.set(`base-juge-liasse:${an}`, { ...jg, sha256: 'e'.repeat(64) });
  assert.match((await chercherBase({ table: 'liasse', an }, { depot: d })).erreur, /liasse déposée/);
  d.etat.set(`base-juge-liasse:${an}`, jg);
  const b = d.etat.get(`base-banque:${an}`); d.etat.set(`base-banque:${an}`, { ...b, maj: 'autre' });
  assert.match((await chercherBase({ table: 'liasse', an }, { depot: d })).erreur, /à vérifier/);
});
