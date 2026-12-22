// Lot A-5a-2b2, action 24 (feuille de route LMNP 2025 : clôture), 2e moitié du lot A-5a-2b découpé : 401, 408 et 486 depuis les
// pièces rangées. Tests écrits AVANT le code (compta/preuves/regularisation.js). Données inventées (dépôt public).
// Ferme les GRAVE et MOYEN de la 2e relecture du lot A-5a-2b : (G1) paiement d'un gérant daté seulement par sa ligne lue ;
// (G2) paiement illisible ≠ « rien payé » ; (G3) tous les types de pièce rangés (api/_compta_base.js › TYPES_PIECE) traités ou
// à prouver ; (M) facture sans période = 486 possible ; 401 comparé sur le solde ; (FAIBLE) clé en double, immobilisation impayée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { regularisationLmnp, controlerRegularisation } from '../compta/preuves/regularisation.js';
import { construireJournal } from '../compta/faits/journal.js';

const CFG = createRequire(import.meta.url)('../config/fin-lmnp.json').regularisation;
const LU = { ...CFG, comptes_source_lue: true };
const fec = [
  { cle: 'a3', journal: 'DK', date: '2025-12-31', compte: '408100', libelle: 'FNP ZORGLUB BILAN', debit: 0, credit: 12000 }, // inventé
  { cle: 'a4', journal: 'DK', date: '2025-12-31', compte: '622600', libelle: 'FNP ZORGLUB BILAN', debit: 12000, credit: 0 }, // inventé
];
const F = { domaine: 'lmnp', type: 'facture', vendeur: 'TRUCMUCHE', montant_verifie: true, bien_du_dossier: 'bxvilla' };
const pieces = [
  // service de l'exercice, facture parvenue et payée en janvier suivant : 408 prouvé
  { ...F, cle: 'p1', vendeur: 'ZORGLUB CONSEIL', date: '2026-01-15', periode_du: '2025-01-01', periode_au: '2025-12-31', montant: 12000 }, // inventé
  // payée en décembre pour l'année suivante entière : 486 au montant entier
  { ...F, cle: 'p2', vendeur: 'ASSURTRUC', date: '2025-12-10', periode_du: '2026-01-01', periode_au: '2026-12-31', montant: 36500 }, // inventé
];
const lignes = [{ id: 'B1', date: '2026-01-20', montant: -12000 }, { id: 'B2', date: '2025-12-12', montant: -36500 }]; // inventé
const liens = [{ piece: 'p1', ligne: 'B1' }, { piece: 'p2', ligne: 'B2' }];
const base = { an: 2025, fec, fecComplet: true, sejoursComplets: true, echeancesCompletes: true, journauxOuverture: ['AN'], pieces, piecesCompletes: true, lignes, liens, paiementsComplets: true, faitsGerant: [], immobilisations: [], sejours: [], echeances: [], prets: [], biens: [{ id: 'bxvilla' }], quotePart: [], cfg: LU };
const cpt = (/** @type {any} */ r, /** @type {string} */ c) => r.comptes.find((/** @type {any} */ x) => x.compte === c);
const rs = (/** @type {any} */ c) => c.causes.map((/** @type {any} */ x) => x.raison);
const el = (/** @type {any} */ r, /** @type {string} */ c, /** @type {string} */ k) => cpt(r, c).elements.find((/** @type {any} */ e) => e.cle === k);
const avecCause = (/** @type {any} */ c, /** @type {string} */ r, /** @type {any} */ x = {}) => c.causes.some((/** @type {any} */ y) => y.raison === r && Object.entries(x).every(([k, v]) => y[k] === v));
const avec = (/** @type {any[]} */ ps, /** @type {any[]} */ ls, /** @type {any[]} */ lk, /** @type {any} */ o = {}) => regularisationLmnp({ ...base, pieces: ps, lignes: ls, liens: lk, ...o });
const G = (/** @type {string[]} */ faits, part = null) => ({ source: 'g', faits, part });

test('A-5a-2b2 : les cinq comptes sont traités ; 408 égal au FEC au centime (mot du vendeur) ; 486 entier prouvé', () => {
  assert.deepEqual(CFG.comptes_traites, ['401', '408', '418', '486', '1648']);
  const r = regularisationLmnp(base);
  const c = cpt(r, '408');
  assert.equal(c.fec, 12000); assert.equal(c.appli, 12000); assert.equal(c.statut, 'egal');
  assert.deepEqual(c.elements.map((/** @type {any} */ e) => [e.cle, e.statut, e.ecriture]), [['p1', 'prouve', 'a3']]);
  const p2 = el(r, '486', 'p2');
  assert.equal(p2.montant, 36500); assert.equal(p2.statut, 'prouve');
  assert.equal(cpt(r, '401').statut, 'egal');
  assert.deepEqual(controlerRegularisation(r, base), []);
});

test('A-5a-2b2 : 408 jamais apparié par le montant seul ; définition non lue (config réelle) : à prouver', () => {
  const r = regularisationLmnp({ ...base, fec: fec.map((l) => (l.cle === 'a3' ? { ...l, libelle: 'FNP DIVERS' } : l)) });
  assert.ok(rs(cpt(r, '408')).includes('ecriture-cabinet-sans-piece')); assert.ok(rs(cpt(r, '408')).includes('piece-sans-ecriture-cabinet'));
  const d = regularisationLmnp({ ...base, cfg: CFG });
  assert.ok(el(d, '408', 'p1').raisons.includes('definition-source-non-lue'));
});

test('G1 : gérant : date lue sur sa ligne ; non lue = paiement-gerant-non-date sur 401, 408 et 486, élément à prouver', () => {
  const p401 = { ...F, cle: 'g1', date: '2025-11-10', montant: 5000 }; // inventé
  const p408 = { ...F, cle: 'g2', date: '2026-01-15', periode_du: '2025-01-01', periode_au: '2025-12-31', montant: 7000 }; // inventé
  const p486 = { ...F, cle: 'g3', date: '2025-12-01', periode_du: '2026-01-01', periode_au: '2026-06-30', montant: 9000 }; // inventé
  const lk = [{ piece: 'g1', ligne: null, gerant: G(['f1']) }, { piece: 'g2', ligne: null, gerant: G(['f2']) }, { piece: 'g3', ligne: null, gerant: G(['f3']) }];
  for (const fg of [undefined, null, [], [{ fait: 'f1', periode: '2025-11' }, { fait: 'f2', date: 'x' }, { fait: 'f3', date: '2025-12-05' }]]) {
    const r = avec([p401, p408, p486], [], lk, { faitsGerant: fg });
    for (const [c, k] of [['401', 'g1'], ['408', 'g2']]) {
      const e = el(r, c, k);
      assert.ok(e, `${c} ${k} ${JSON.stringify(fg)}`); assert.equal(e.statut, 'a-prouver'); assert.ok(e.raisons.includes('paiement-gerant-non-date'));
      assert.ok(avecCause(cpt(r, c), 'paiement-gerant-non-date', { cle: k }));
    }
    if (!Array.isArray(fg) || !fg.length) assert.ok(el(r, '486', 'g3').raisons.includes('paiement-gerant-non-date'));
  }
  // dates lues : 401 payé avant le 31/12 = pas de dette ; 408 payé après = 408 prouvé (même payé par le gérant) ; 486 payé dans l'exercice = prouvé
  const fg = [{ fait: 'f1', date: '2025-11-20', montant: 5000 }, { fait: 'f2', date: '2026-01-20', montant: 7000 }, { fait: 'f3', date: '2025-12-05', montant: 9000 }]; // inventé
  const r = avec([p401, p408, p486], [], lk, { faitsGerant: fg });
  assert.equal(cpt(r, '401').elements.length, 0);
  assert.deepEqual([el(r, '408', 'g2').statut, el(r, '408', 'g2').montant], ['prouve', 7000]);
  assert.equal(el(r, '486', 'g3').statut, 'prouve');
  // 401 payé par le gérant après le 31/12 : dette au 31/12, prouvée
  const apres = avec([p401], [], [lk[0]], { faitsGerant: [{ fait: 'f1', date: '2026-01-05', montant: 5000 }] }); // inventé
  assert.deepEqual([el(apres, '401', 'g1').statut, el(apres, '401', 'g1').montant], ['prouve', 5000]);
  // 408 payé par le gérant avant le 31/12 (avant la facture) : à prouver
  const avant = avec([p408], [], [lk[1]], { faitsGerant: [{ fait: 'f2', date: '2025-12-20', montant: 7000 }] }); // inventé
  assert.ok(el(avant, '408', 'g2').raisons.includes('paiement-avant-facture'));
  // gérant partiel : à prouver
  const part = avec([p408], [], [{ piece: 'g2', ligne: null, gerant: G(['f2'], /** @type {any} */ (3500)) }], { faitsGerant: fg }); // inventé
  assert.ok(el(part, '408', 'g2').raisons.includes('paiement-gerant-partiel'));
});

test('G2 : paiement illisible, non daté ou ligne introuvable ≠ « rien payé au 31/12 » : cause, jamais écarté', () => {
  // facture N+1 pour un service N+1 : écartée sans cause seulement si le paiement est lu et rien n'est payé au 31/12
  const n1 = { ...F, cle: 'n1', date: '2026-02-01', periode_du: '2026-02-01', periode_au: '2026-02-28', montant: 100 }; // inventé
  for (const [ls, lk] of /** @type {any[]} */ ([[[], [{ piece: 'n1', ligne: 'X9' }]], [[{ id: 'X9', date: 'x', montant: -100 }], [{ piece: 'n1', ligne: 'X9' }]], [[{ id: 'X9', date: '2026-02-03', montant: '-1,00' }], [{ piece: 'n1', ligne: 'X9' }]]])) {
    const r = avec([n1], ls, lk);
    assert.ok(avecCause(cpt(r, '408'), 'paiement-illisible', { cle: 'n1' }), JSON.stringify(ls)); assert.equal(cpt(r, '408').statut, 'ecart');
  }
  const gn = avec([n1], [], [{ piece: 'n1', ligne: null, gerant: G(['f9']) }], { faitsGerant: [] });
  assert.ok(avecCause(cpt(gn, '408'), 'paiement-gerant-non-date', { cle: 'n1' }));
  // payé lu après le 31/12, ou sans paiement : prévu, sans cause
  const fec0 = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
  assert.equal(cpt(avec([n1], [{ id: 'X9', date: '2026-02-03', montant: -100 }], [{ piece: 'n1', ligne: 'X9' }], { fec: fec0 }), '408').statut, 'egal'); // inventé
  // sans paiement lu : jamais écartée en silence (relecture 1 du lot A-5a-2b2, MOYEN)
  assert.ok(avecCause(cpt(avec([n1], [], [], { fec: fec0 }), '408'), 'paiement-illisible', { cle: 'n1' }));
  // 401 : ligne introuvable = élément à prouver (montant entier), jamais « payée »
  const d = { ...F, cle: 'd9', date: '2025-11-10', montant: 4000 }; // inventé
  const r = avec([d], [], [{ piece: 'd9', ligne: 'X8' }]);
  assert.equal(el(r, '401', 'd9').statut, 'a-prouver'); assert.ok(el(r, '401', 'd9').raisons.includes('paiement-illisible'));
});

test('G3 : liste des types de la config = types rangés par le code (api/_compta_base.js › TYPES_PIECE), dans les deux sens', () => {
  const src = readFileSync(new URL('../api/_compta_base.js', import.meta.url), 'utf8');
  const m = /export const TYPES_PIECE = \[([^\]]*)\]/.exec(src);
  assert.ok(m);
  const code = [...(/** @type {string} */ (m && m[1])).matchAll(/'([^']+)'/g)].map((x) => x[1]).sort();
  assert.deepEqual(Object.keys(CFG.types_pieces).sort(), code);
  for (const v of Object.values(CFG.types_pieces)) assert.ok(['depense', 'sans-effet', 'a-prouver'].includes(/** @type {string} */ (v)));
});

test('G3 : types autres que facture : traités (dépense) ou à prouver avec cause, jamais écartés en silence', () => {
  for (const [type, effet] of Object.entries(CFG.types_pieces)) {
    const p = { ...F, cle: 't1', type, date: '2025-11-10', montant: type === 'avoir' ? -3000 : 3000 }; // inventé
    const r = avec([p], [], []);
    const c = cpt(r, '401');
    if (effet === 'depense') assert.ok(el(r, '401', 't1').raisons.includes('pieces-sans-paiement'), type);
    else if (effet === 'a-prouver') assert.ok(avecCause(c, 'type-non-traite', { cle: 't1' }), type);
    else {
      assert.equal(c.statut, 'egal', type); assert.ok(r.pieces_sans_effet.includes('t1'), type);
      // payée (reliée à une ligne ou à un gérant) : à prouver
      const q = avec([p], [{ id: 'Z1', date: '2025-11-20', montant: -3000 }], [{ piece: 't1', ligne: 'Z1' }]); // inventé
      assert.ok(avecCause(cpt(q, '401'), 'type-non-traite', { cle: 't1' }), type);
    }
  }
  // type inconnu : à prouver
  const x = avec([{ ...F, cle: 't2', type: 'bon', date: '2025-11-10', montant: 1 }], [], []);
  assert.ok(avecCause(cpt(x, '401'), 'type-non-traite', { cle: 't2' }));
  // pièce sans clé, sans domaine ou non objet : piece-illisible
  for (const p of [null, { ...F, date: '2025-11-10', montant: 1 }, { ...F, cle: 't3', domaine: undefined, date: '2025-11-10', montant: 1 }]) {
    assert.ok(rs(cpt(avec([p], [], []), '401')).includes('piece-illisible'), JSON.stringify(p));
  }
  // autre entité : hors champ prévu
  assert.equal(cpt(avec([{ ...F, cle: 't4', domaine: 'fci', date: '2025-11-10', montant: 1 }], [], []), '401').statut, 'egal');
});

test('M : facture reçue sans période imprimée = cause periode-absente sur 486 (charge constatée d\'avance possible)', () => {
  const p = { ...F, cle: 'q1', date: '2025-12-20', montant: 5000 }; // inventé
  const r = avec([p], [{ id: 'L1', date: '2025-12-22', montant: -5000 }], [{ piece: 'q1', ligne: 'L1' }]); // inventé
  assert.ok(avecCause(cpt(r, '486'), 'periode-absente', { cle: 'q1' })); assert.equal(cpt(r, '486').statut, 'ecart');
  assert.equal(cpt(r, '408').elements.length, 0, 'jamais de 408 déduit de la date de facture');
  assert.equal(cpt(r, '401').statut, 'egal');
  // datée N+1 sans période : 408 possible
  const n = avec([{ ...p, date: '2026-01-10' }], [{ id: 'L2', date: '2026-01-20', montant: -5000 }], [{ piece: 'q1', ligne: 'L2' }]); // inventé
  assert.ok(avecCause(cpt(n, '408'), 'periode-absente', { cle: 'q1' }));
  // période à moitié écrite ou illisible
  assert.ok(avecCause(cpt(avec([{ ...p, periode_du: '2026-01-01' }], [], []), '486'), 'periode-illisible', { cle: 'q1' }));
  assert.ok(avecCause(cpt(avec([{ ...pieces[0], periode_au: '2025-13-01' }], lignes, liens), '408'), 'periode-illisible', { cle: 'p1' }));
});

test('401 comparé sur le SOLDE au 31/12 du compte (toutes lignes, pas seulement le 31/12)', () => {
  const p = { ...F, cle: 'd1', vendeur: 'ZORGLUB', date: '2025-11-10', montant: 8000 }; // inventé
  const ls = [{ id: 'L6', date: '2026-01-05', montant: -8000 }]; // inventé
  const f401 = [
    { cle: 'h1', journal: 'HA', date: '2025-11-10', compte: '401000', libelle: 'FACT ZORGLUB', debit: 0, credit: 8000 }, // inventé
    { cle: 'h2', journal: 'HA', date: '2025-11-10', compte: '615000', libelle: 'FACT ZORGLUB', debit: 8000, credit: 0 }, // inventé
  ];
  const r = avec([p], ls, [{ piece: 'd1', ligne: 'L6' }], { fec: f401 });
  const c = cpt(r, '401');
  assert.equal(c.fec, 8000); assert.equal(c.appli, 8000); assert.equal(c.statut, 'egal');
  // solde différent (une autre dette au FEC) : écart avec cause
  const autre = avec([p], ls, [{ piece: 'd1', ligne: 'L6' }], { fec: [...f401, { cle: 'h3', journal: 'HA', date: '2025-12-01', compte: '401000', libelle: 'FACT AUTRE', debit: 0, credit: 100 }, { cle: 'h4', journal: 'HA', date: '2025-12-01', compte: '615000', libelle: 'FACT AUTRE', debit: 100, credit: 0 }] }); // inventé
  assert.equal(cpt(autre, '401').statut, 'ecart'); assert.ok(rs(cpt(autre, '401')).includes('ecart-montant'));
});

test('401 : sans paiement, partiel, crédit au lieu d\'un débit, ligne partagée : à prouver avec cause', () => {
  const p = { ...F, cle: 'd1', date: '2025-11-10', montant: 100000 }; // inventé
  const sans = avec([p], [], []);
  assert.equal(el(sans, '401', 'd1').statut, 'a-prouver'); assert.ok(el(sans, '401', 'd1').raisons.includes('pieces-sans-paiement'));
  const part = avec([p], [{ id: 'L6', date: '2025-12-01', montant: -50000 }], [{ piece: 'd1', ligne: 'L6' }]); // inventé
  assert.deepEqual([el(part, '401', 'd1').montant, el(part, '401', 'd1').raisons], [50000, ['paiement-partiel']]);
  const entier = avec([p], [{ id: 'L8', date: '2025-12-01', montant: -100000 }], [{ piece: 'd1', ligne: 'L8' }]); // inventé
  assert.equal(cpt(entier, '401').elements.length, 0);
  const credit = avec([p], [{ id: 'C1', date: '2026-01-10', montant: 100000 }], [{ piece: 'd1', ligne: 'C1' }]); // inventé
  assert.ok(el(credit, '401', 'd1').raisons.includes('paiement-non-debit'));
  const p4 = { ...p, cle: 'd4', vendeur: 'AUTRUC' };
  const dbl = avec([p, p4], [{ id: 'L8', date: '2026-01-02', montant: -100000 }], [{ piece: 'd1', ligne: 'L8' }, { piece: 'd4', ligne: 'L8' }]); // inventé
  assert.ok(el(dbl, '401', 'd1').raisons.includes('ligne-partagee')); assert.equal(cpt(dbl, '401').appli, 0);
  const trop = avec([p], [{ id: 'L9', date: '2026-01-02', montant: -100001 }], [{ piece: 'd1', ligne: 'L9' }]); // inventé
  assert.ok(el(trop, '401', 'd1').raisons.includes('paiement-different'));
});

test('FAIBLE : deux pièces de même clé = à prouver ; facture d\'immobilisation impayée = cause (404 non traité)', () => {
  const p = { ...F, cle: 'k1', date: '2025-11-10', montant: 1000 }; // inventé
  const r = avec([p, { ...p, montant: 2000 }], [], []);
  assert.ok(avecCause(cpt(r, '401'), 'cle-en-double', { cle: 'k1' })); assert.equal(cpt(r, '401').elements.length, 0);
  const im = avec([p], [], [], { immobilisations: ['k1'] });
  assert.ok(avecCause(cpt(im, '401'), 'facture-immobilisation', { cle: 'k1' })); assert.equal(cpt(im, '401').elements.length, 0);
  // payée entièrement au 31/12 : rien
  assert.equal(cpt(avec([p], [{ id: 'I1', date: '2025-11-20', montant: -1000 }], [{ piece: 'k1', ligne: 'I1' }], { immobilisations: ['k1'] }), '401').statut, 'egal'); // inventé
  for (const v of [undefined, null]) assert.ok(rs(cpt(avec([p], [], [], { immobilisations: v }), '401')).includes('source-non-fournie'));
});

test('A-5a-2b2 : 408 à cheval = prorata à prouver ; 486 : paiement avant l\'exercice, quote-part, date et montant illisibles', () => {
  const c1 = { ...F, cle: 'c1', date: '2026-01-31', periode_du: '2025-12-01', periode_au: '2026-01-30', montant: 6000 }; // inventé
  const e = el(avec([c1], [{ id: 'L3', date: '2026-02-05', montant: -6000 }], [{ piece: 'c1', ligne: 'L3' }]), '408', 'c1'); // inventé
  // 31 jours sur 61 : 6000 × 31 / 61 = 3049
  assert.equal(e.montant, 3049); assert.ok(e.raisons.includes('prorata-source-non-lue'));
  const av = avec([pieces[1]], [{ id: 'B2', date: '2024-12-12', montant: -36500 }], [{ piece: 'p2', ligne: 'B2' }]); // inventé
  assert.ok(el(av, '486', 'p2').raisons.includes('paiement-avant-exercice'));
  const qp = regularisationLmnp({ ...base, pieces: [{ ...pieces[0], bien: 'Bien Y' }], biens: [{ id: 'by', nom: 'Bien Y' }], quotePart: ['by'] });
  assert.ok(el(qp, '408', 'p1').raisons.includes('quote-part-a-prouver'));
  const sd = avec([{ ...F, cle: 'm1', montant: 100 }], [], []);
  for (const c of ['401', '408', '486']) assert.ok(avecCause(cpt(sd, c), 'date-illisible', { cle: 'm1' }), c);
  assert.ok(avecCause(cpt(avec([{ ...F, cle: 'm2', date: '2025-12-01', montant: '1,00' }], [], []), '401'), 'montant-illisible', { cle: 'm2' }));
  const nv = avec([{ ...pieces[0], montant_verifie: false }], lignes, liens);
  assert.ok(el(nv, '408', 'p1').raisons.includes('montant-non-verifie'));
});

test('A-5a-2b2 : sources omises (undefined ET null) : source-non-fournie sur 401, 408, 486', () => {
  for (const v of [undefined, null]) for (const k of ['pieces', 'lignes', 'liens']) {
    const r = regularisationLmnp({ ...base, [k]: v });
    for (const c of ['401', '408', '486']) assert.ok(rs(cpt(r, c)).includes('source-non-fournie'), `${k}=${v} ${c}`);
  }
});

test('A-5a-2b2 : écritures au moteur commun (équilibrées, aucune refusée) ; test bloquant et raisons config ↔ code', () => {
  const r = regularisationLmnp(base);
  const cfg = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: {}, journaux: {}, contreparties: {} };
  const j = construireJournal({ an: 2025, cfg, od: r.od });
  assert.equal(j.controles.refusees.length, 0); assert.equal(j.controles.equilibre, true);
  assert.equal(j.balance['408100'].solde, -12000); assert.equal(j.balance['486000'].solde, 36500);
  assert.deepEqual(controlerRegularisation(r, base), []);
  const src = readFileSync(new URL('../compta/preuves/regularisation.js', import.meta.url), 'utf8');
  const code = new Set([...src.matchAll(/\bR\('([a-z0-9-]+)'\)/g)].map((m) => m[1]));
  const conf = new Set(Object.keys(CFG.raisons));
  for (const k of conf) assert.ok(code.has(k), `raison de la config jamais produite : ${k}`);
  for (const k of code) assert.ok(conf.has(k), `raison produite hors config : ${k}`);
  assert.ok(src.split('\n').length <= 700);
});

// ——— 1re relecture du lot A-5a-2b2 (« non ») : chaque point devient un test inventé, vu en échec avant le code ———
const p401 = { ...F, cle: 'd1', vendeur: 'ZORGLUB', date: '2025-11-10', montant: 5000 }; // inventé

test('2b2 relecture G1 : gérant : montant du fait lu (entier > 0), sinon paiement illisible avec cause', () => {
  for (const montant of [undefined, null, 0, -5000, '50,00', 50.5]) { // inventé
    const r = avec([p401], [], [{ piece: 'd1', ligne: null, gerant: G(['f1']) }], { faitsGerant: [{ fait: 'f1', date: '2025-11-20', montant }] });
    const e = el(r, '401', 'd1');
    assert.ok(e, String(montant)); assert.equal(e.statut, 'a-prouver'); assert.ok(e.raisons.includes('paiement-illisible'), String(montant));
  }
});

test('2b2 relecture G2 : même ligne ou même fait répété dans un lien = cause, jamais compté deux fois', () => {
  const b = avec([p401], [{ id: 'L1', date: '2025-11-20', montant: -2500 }], [{ piece: 'd1', lignes: ['L1', 'L1'] }]); // inventé
  assert.ok(avecCause(cpt(b, '401'), 'paiement-repete', { cle: 'd1' })); assert.equal(el(b, '401', 'd1').statut, 'a-prouver');
  const g = avec([p401], [], [{ piece: 'd1', ligne: null, gerant: G(['f1', 'f1']) }], { faitsGerant: [{ fait: 'f1', date: '2025-11-20', montant: 2500 }] }); // inventé
  assert.ok(avecCause(cpt(g, '401'), 'paiement-repete', { cle: 'd1' })); assert.equal(el(g, '401', 'd1').statut, 'a-prouver');
});

test('2b2 relecture G3 : un fait du gérant ne paie qu\'une pièce, sauf règle gerant-1:fichier à la somme exacte', () => {
  const p2 = { ...p401, cle: 'd2', montant: 3000 }; // inventé
  const lk = (/** @type {string} */ regle) => [{ piece: 'd1', ligne: null, gerant: G(['f1']), regle }, { piece: 'd2', ligne: null, gerant: G(['f1']), regle }];
  const fg = (/** @type {number} */ m) => ({ faitsGerant: [{ fait: 'f1', date: '2025-11-20', montant: m }] });
  const autre = avec([p401, p2], [], lk('gerant-1:ligne'), fg(8000)); // inventé
  for (const k of ['d1', 'd2']) assert.ok(avecCause(cpt(autre, '401'), 'fait-partage', { cle: k }), k);
  const fichier = avec([p401, p2], [], lk('gerant-1:fichier'), fg(8000)); // inventé
  assert.equal(cpt(fichier, '401').elements.length, 0); assert.ok(!rs(cpt(fichier, '401')).includes('fait-partage'));
  const faux = avec([p401, p2], [], lk('gerant-1:fichier'), fg(7999)); // inventé
  for (const k of ['d1', 'd2']) assert.ok(avecCause(cpt(faux, '401'), 'fait-partage', { cle: k }), k);
});

test('2b2 relecture G4 : 486 examiné aussi pour une pièce datée après le 31/12 payée dans l\'exercice', () => {
  const av = { ...F, cle: 'v1', date: '2026-01-10', periode_du: '2026-01-01', periode_au: '2026-12-31', montant: 36500 }; // inventé
  const r = avec([av], [{ id: 'V1', date: '2025-12-20', montant: -36500 }], [{ piece: 'v1', ligne: 'V1' }]); // inventé
  const e = el(r, '486', 'v1');
  assert.ok(e); assert.equal(e.montant, 36500); assert.equal(e.statut, 'a-prouver'); assert.ok(e.raisons.includes('paiement-avant-facture'));
  // à cheval, payée en N : 408 pour la part de N, 486 pour la part après le 31/12
  const ch = { ...av, cle: 'v2', periode_du: '2025-12-01', periode_au: '2026-01-30', montant: 6100 }; // inventé
  const c = avec([ch], [{ id: 'V2', date: '2025-12-15', montant: -6100 }], [{ piece: 'v2', ligne: 'V2' }]); // inventé
  assert.equal(el(c, '408', 'v2').montant, 3100); assert.equal(el(c, '486', 'v2').montant, 3000);
  // sans période, payée en N : cause sur le 486
  const sp = avec([{ ...av, cle: 'v3', periode_du: undefined, periode_au: undefined }], [{ id: 'V3', date: '2025-12-20', montant: -36500 }], [{ piece: 'v3', ligne: 'V3' }]); // inventé
  assert.ok(avecCause(cpt(sp, '486'), 'periode-absente', { cle: 'v3' }));
  // paiement non lu : le 486 est concerné aussi
  assert.ok(avecCause(cpt(avec([av], [], [{ piece: 'v1', ligne: 'X0' }]), '486'), 'paiement-illisible', { cle: 'v1' }));
});

test('2b2 relecture G5 : liste des immobilisations absente = cause sur 401, 408 et 486, rien « prouve »', () => {
  for (const v of [undefined, null]) {
    const r = regularisationLmnp({ ...base, immobilisations: v });
    for (const c of ['401', '408', '486']) assert.ok(avecCause(cpt(r, c), 'source-non-fournie', { champ: 'immobilisations' }), `${c} ${v}`);
    for (const c of ['401', '408', '486']) assert.ok(cpt(r, c).elements.every((/** @type {any} */ x) => x.statut !== 'prouve'), c);
  }
});

test('2b2 relecture MOYEN : gérant sans faits = paiement illisible ; complétude des pièces et des paiements', () => {
  const n1 = { ...F, cle: 'n1', date: '2026-02-01', periode_du: '2026-02-01', periode_au: '2026-02-28', montant: 100 }; // inventé
  assert.ok(avecCause(cpt(avec([n1], [], [{ piece: 'n1', ligne: null, gerant: G([]) }]), '408'), 'paiement-illisible', { cle: 'n1' }));
  assert.ok(el(avec([p401], [], [{ piece: 'd1', ligne: null, gerant: G([]) }]), '401', 'd1').raisons.includes('paiement-illisible'));
  for (const [k, r] of [['piecesCompletes', 'pieces-non-completes'], ['paiementsComplets', 'paiements-non-complets']]) {
    const x = regularisationLmnp({ ...base, [k]: undefined });
    for (const c of ['401', '408', '486']) { assert.ok(avecCause(cpt(x, c), r), `${c} ${k}`); assert.equal(cpt(x, c).statut, 'ecart'); }
  }
  // listes vides sans complétude : jamais égal
  const v = regularisationLmnp({ ...base, pieces: [], lignes: [], liens: [], piecesCompletes: false });
  assert.ok(['401', '408', '486'].every((c) => cpt(v, c).statut === 'ecart'));
});

test('2b2 relecture FAIBLE : deux liens d\'une pièce, deux lignes de même id, part arrondie à 0, montant non vérifié, getters', () => {
  const dl = avec([p401], [{ id: 'L1', date: '2025-11-20', montant: -5000 }], [{ piece: 'd1', ligne: 'L1' }, { piece: 'd1', ligne: 'L1' }]); // inventé
  assert.ok(avecCause(cpt(dl, '401'), 'lien-en-double', { cle: 'd1' }));
  const dlg = avec([p401], [{ id: 'L1', date: '2025-11-20', montant: -5000 }, { id: 'L1', date: '2025-11-21', montant: -5000 }], [{ piece: 'd1', ligne: 'L1' }]); // inventé
  assert.ok(avecCause(cpt(dlg, '401'), 'ligne-en-double', { id: 'L1' })); assert.ok(el(dlg, '401', 'd1').raisons.includes('paiement-illisible'));
  const z = { ...F, cle: 'z1', date: '2026-01-10', periode_du: '2025-12-31', periode_au: '2026-12-31', montant: 100 }; // inventé
  const rz = avec([z], [{ id: 'Z1', date: '2026-01-20', montant: -100 }], [{ piece: 'z1', ligne: 'Z1' }]); // inventé
  assert.ok(avecCause(cpt(rz, '408'), 'part-nulle', { cle: 'z1' }));
  const nv = avec([{ ...p401, montant_verifie: false }], [{ id: 'L1', date: '2025-11-20', montant: -5000 }], [{ piece: 'd1', ligne: 'L1' }]); // inventé
  assert.ok(avecCause(cpt(nv, '401'), 'montant-non-verifie', { cle: 'd1' })); assert.equal(cpt(nv, '401').statut, 'ecart');
  const gp = avec([{ ...p401, get montant() { throw new Error('x'); } }], [], []);
  assert.ok(rs(cpt(gp, '401')).includes('piece-illisible'));
  const gl = avec([p401], [{ id: 'L1', date: '2025-11-20', get montant() { throw new Error('x'); } }], [{ piece: 'd1', ligne: 'L1' }]);
  assert.ok(el(gl, '401', 'd1').raisons.includes('paiement-illisible'));
  assert.ok(avecCause(cpt(regularisationLmnp({ ...base, liens: new Proxy(liens, {}) }), '401'), 'entree-illisible', { champ: 'liens' }));
  const gk = avec([p401], [], [{ piece: 'd1', ligne: null, gerant: { source: 'g', get faits() { throw new Error('x'); } } }]);
  assert.ok(el(gk, '401', 'd1').raisons.includes('paiement-illisible'));
});

test('2b2 relecture (b) : contrôle recalculé sur les pièces', () => {
  const r = regularisationLmnp(base);
  assert.deepEqual(controlerRegularisation(r, base), []);
  const x = structuredClone(r); el(x, '408', 'p1').ecriture = null;
  assert.ok(controlerRegularisation(x, base).length > 0);
  assert.ok(controlerRegularisation(r, { ...base, lignes: [] }).length > 0);
});
