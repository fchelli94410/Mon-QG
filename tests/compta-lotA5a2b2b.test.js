// Lot A-5a-2b2b, action 24 (feuille de route LMNP 2025 : clôture) : le lot A-5a-2b2, refusé par sa 2e relecture, est découpé ;
// ce lot ferme la correction ciblée de compta/preuves/regularisation.js. Tests écrits AVANT le code, vus en échec. Données
// inventées (dépôt public). Règle « Rien n'est deviné » : aucune pièce fournie ne disparaît sans cause.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { regularisationLmnp, controlerRegularisation } from '../compta/preuves/regularisation.js';
import { DOMAINES } from '../api/_pieces_taux.js';

const CFG = createRequire(import.meta.url)('../config/fin-lmnp.json').regularisation;
const LU = { ...CFG, comptes_source_lue: true };
const F = { domaine: 'lmnp', type: 'facture', vendeur: 'ZORGLUB CONSEIL', montant_verifie: true, bien_du_dossier: 'bxvilla' };
const base = { an: 2025, fec: [], fecComplet: true, sejoursComplets: true, echeancesCompletes: true, journauxOuverture: ['AN'], pieces: [], piecesCompletes: true,
  lignes: [], liens: [], paiementsComplets: true, faitsGerant: [], immobilisations: [], sejours: [], echeances: [], prets: [], biens: [{ id: 'bxvilla' }], quotePart: [], cfg: LU };
const cpt = (/** @type {any} */ r, /** @type {string} */ c) => r.comptes.find((/** @type {any} */ x) => x.compte === c);
const rs = (/** @type {any} */ c) => c.causes.map((/** @type {any} */ x) => x.raison);
const el = (/** @type {any} */ r, /** @type {string} */ c, /** @type {string} */ k) => cpt(r, c).elements.find((/** @type {any} */ e) => e.cle === k);
const avecCause = (/** @type {any} */ c, /** @type {string} */ r, /** @type {any} */ x = {}) => c.causes.some((/** @type {any} */ y) => y.raison === r && Object.entries(x).every(([k, v]) => y[k] === v));
/** une pièce citée quelque part (élément ou cause) sur ce compte @param {any} r @param {string} c @param {string} k */
const vue = (r, c, k) => !!el(r, c, k) || cpt(r, c).causes.some((/** @type {any} */ y) => y.cle === k);
// forme EXACTE rendue par compta/preuves/joindre.js pour une pièce non reliée (fonction sans() : ligne null, regle null, raison texte)
const NON_RELIE = (/** @type {string} */ k, raison = 'aucune ligne au même montant') => ({ piece: k, ligne: null, regle: null, raison });
// deux débits candidats en décembre (inventés), qu'aucun lien ne relie à la pièce
const DEBITS = [{ id: 'B1', date: '2025-12-15', montant: -24000 }, { id: 'B2', date: '2025-12-20', montant: -24000 }]; // inventé

test('GRAVE : lien sans paiement (forme de joindre) = « aucun », jamais « payé » à 0 ; facture du 10/01 N+1, période N+1', () => {
  const p = { ...F, cle: 'q1', date: '2026-01-10', periode_du: '2026-01-01', periode_au: '2026-12-31', montant: 24000 }; // inventé
  const r = regularisationLmnp({ ...base, pieces: [p], lignes: DEBITS, liens: [NON_RELIE('q1')] });
  // payée au 31/12 ou non ? inconnu : la pièce ne disparaît pas (486 possible si un des débits de décembre la paie)
  assert.ok(avecCause(cpt(r, '486'), 'paiement-illisible', { cle: 'q1' }), JSON.stringify(cpt(r, '486').causes));
  assert.ok(vue(r, '408', 'q1'));
  assert.deepEqual(controlerRegularisation(r, { ...base, pieces: [p], lignes: DEBITS, liens: [NON_RELIE('q1')] }), []);
  // variante sans période : 408 et 486 periode-absente
  const s = regularisationLmnp({ ...base, pieces: [{ ...p, periode_du: undefined, periode_au: undefined }], lignes: DEBITS, liens: [NON_RELIE('q1')] });
  for (const c of ['408', '486']) assert.ok(avecCause(cpt(s, c), 'periode-absente', { cle: 'q1' }), c);
  // variante montant non vérifié (raison de joindre) : cause montant-non-verifie et paiement-illisible, jamais disparue
  const pn = { ...p, montant_verifie: false };
  const n = regularisationLmnp({ ...base, pieces: [pn], lignes: DEBITS, liens: [NON_RELIE('q1', 'montant non vérifié sur le texte')] });
  assert.ok(avecCause(cpt(n, '408'), 'montant-non-verifie', { cle: 'q1' }));
  assert.ok(avecCause(cpt(n, '486'), 'paiement-illisible', { cle: 'q1' }));
  // même forme avec lignes: [] (liste vide) : aucun paiement
  const v = regularisationLmnp({ ...base, pieces: [p], lignes: DEBITS, liens: [{ ...NON_RELIE('q1'), lignes: [] }] });
  assert.ok(avecCause(cpt(v, '486'), 'paiement-illisible', { cle: 'q1' }));
});

test('GRAVE : pièce reçue en N, lien sans paiement : 401 pieces-sans-paiement (jamais paiement-partiel), 486 aussi', () => {
  const p = { ...F, cle: 'q2', date: '2025-12-01', periode_du: '2026-01-01', periode_au: '2026-12-31', montant: 24000 }; // inventé
  const r = regularisationLmnp({ ...base, pieces: [p], lignes: DEBITS, liens: [NON_RELIE('q2')] });
  const e = el(r, '401', 'q2');
  assert.ok(e); assert.equal(e.montant, 24000);
  assert.ok(e.raisons.includes('pieces-sans-paiement')); assert.ok(!e.raisons.includes('paiement-partiel'));
  const e486 = el(r, '486', 'q2');
  assert.ok(e486.raisons.includes('pieces-sans-paiement')); assert.ok(!e486.raisons.includes('paiement-partiel'));
});

test('MOYEN : pièce de la liste immobilisations : jamais au 486 (cause)', () => {
  const p = { ...F, cle: 'im', date: '2025-12-01', periode_du: '2026-01-01', periode_au: '2026-12-31', montant: 24000 }; // inventé
  const ls = [{ id: 'B3', date: '2025-12-02', montant: -24000 }]; // inventé
  const r = regularisationLmnp({ ...base, pieces: [p], lignes: ls, liens: [{ piece: 'im', ligne: 'B3' }], immobilisations: ['im'] });
  assert.equal(el(r, '486', 'im'), undefined);
  assert.ok(avecCause(cpt(r, '486'), 'immobilisation-hors-486', { cle: 'im' }));
  // datée après le 31/12 et payée dans l'exercice (avance) : idem
  const q = { ...p, date: '2026-01-05' };
  const s = regularisationLmnp({ ...base, pieces: [q], lignes: ls, liens: [{ piece: 'im', ligne: 'B3' }], immobilisations: ['im'] });
  assert.equal(el(s, '486', 'im'), undefined); assert.ok(avecCause(cpt(s, '486'), 'immobilisation-hors-486', { cle: 'im' }));
});

test('FAIBLE : domaine inconnu (hors DOMAINES de api/_pieces_taux.js) = cause ; autre entité connue = hors champ', () => {
  const p = { ...F, cle: 'd1', domaine: 'zzinconnu', date: '2025-12-01', montant: 1000 }; // inventé
  assert.ok(!DOMAINES.includes('zzinconnu'));
  const r = regularisationLmnp({ ...base, pieces: [p] });
  for (const c of ['401', '408', '486']) assert.ok(avecCause(cpt(r, c), 'domaine-inconnu', { cle: 'd1' }), c);
  const autre = DOMAINES.find((d) => d !== 'lmnp');
  const s = regularisationLmnp({ ...base, pieces: [{ ...p, domaine: autre }] });
  for (const c of ['401', '408', '486']) assert.ok(!vue(s, c, 'd1'), c);
});

test('FAIBLE : bien non vide inconnu de la liste des biens = à prouver (pièce, séjour, échéance) ; quote-part sans bien = cause', () => {
  const p = { ...F, cle: 'b1', date: '2025-12-01', bien_du_dossier: 'inconnu', montant: 1000 }; // inventé
  const r = regularisationLmnp({ ...base, pieces: [p], liens: [NON_RELIE('b1')] });
  assert.ok(el(r, '401', 'b1').raisons.includes('bien-inconnu'));
  const s = { cle: 's1', bien: 'inconnu', plateforme: 'nuitee', fin: '2025-12-30', net: 4000, verse_le: '2026-01-02', lu: true }; // inventé
  const x = { cle: 'e1', pret: 'px', ref: 'REFZ', bien: 'inconnu', du: '2025-12-05', au: '2026-01-05', interets: 3100 }; // inventé
  const t = regularisationLmnp({ ...base, sejours: [s], echeances: [x], prets: ['px'] });
  assert.ok(el(t, '418', 's1').raisons.includes('bien-inconnu'));
  assert.ok(el(t, '1648', 'e1').raisons.includes('bien-inconnu'));
  // bien connu par son nom : pas de cause
  const u = regularisationLmnp({ ...base, biens: [{ id: 'bxvilla', nom: 'Villa Test' }], sejours: [{ ...s, bien: 'Villa Test' }] });
  assert.ok(!el(u, '418', 's1').raisons.includes('bien-inconnu'));
  // entrée de quotePart sans bien correspondant : cause sur chaque compte
  const q = regularisationLmnp({ ...base, quotePart: ['Bien Fantome'] });
  for (const c of ['401', '408', '418', '486', '1648']) assert.ok(rs(cpt(q, c)).includes('quote-part-bien-inconnu'), c);
});

test('FAIBLE : lien dont `ligne` et `lignes` divergent = paiement illisible', () => {
  const p = { ...F, cle: 'l1', date: '2025-12-01', montant: 24000 }; // inventé
  const ls = [{ id: 'B1', date: '2025-12-02', montant: -24000 }, { id: 'B9', date: '2025-12-03', montant: -100 }]; // inventé
  const r = regularisationLmnp({ ...base, pieces: [p], lignes: ls, liens: [{ piece: 'l1', ligne: 'B9', lignes: ['B1'], regle: 'x', raison: null }] });
  assert.ok(el(r, '401', 'l1').raisons.includes('paiement-illisible'));
});

test('FAIBLE : faits d\'un lien illisible (ou en double) comptent pour fait-partage', () => {
  const p1 = { ...F, cle: 'f1', date: '2025-11-10', montant: 5000 }; // inventé
  const p2 = { ...F, cle: 'f2', date: '2025-11-10', montant: 5000 }; // inventé
  const fg = [{ fait: 'g1', date: '2025-11-20', montant: 5000 }]; // inventé
  // lien de f2 illisible (lignes non liste) mais qui cite le même fait g1
  const lk = [{ piece: 'f1', ligne: null, gerant: { source: 'g', faits: ['g1'], part: null } }, { piece: 'f2', ligne: null, lignes: 12, gerant: { source: 'g', faits: ['g1'], part: null } }];
  const r = regularisationLmnp({ ...base, pieces: [p1, p2], liens: lk, faitsGerant: fg });
  assert.ok(el(r, '401', 'f1'), 'f1 ne doit pas être dite payée : son fait est aussi cité par un autre lien');
  assert.ok(el(r, '401', 'f1').raisons.includes('fait-partage'));
  // lien en double de f2 : ses faits comptent aussi
  const lk2 = [lk[0], { piece: 'f2', ligne: null, gerant: { source: 'g', faits: ['g1'], part: null } }, { piece: 'f2', ligne: null, gerant: { source: 'g', faits: ['g9'], part: null } }];
  const s = regularisationLmnp({ ...base, pieces: [p1, p2], liens: lk2, faitsGerant: fg });
  assert.ok(el(s, '401', 'f1') && el(s, '401', 'f1').raisons.includes('fait-partage'));
});

test('2b1 MOYEN : tableau de prêt contradictoire (crd 0 puis échéance qui couvre le 31/12) = cause', () => {
  const es = [
    { cle: 'e0', pret: 'px', ref: 'REFZ', bien: 'bxvilla', du: '2025-10-05', au: '2025-11-05', interets: 3200, crd: 0 }, // inventé
    { cle: 'e1', pret: 'px', ref: 'REFZ', bien: 'bxvilla', du: '2025-12-05', au: '2026-01-05', interets: 3100 }, // inventé
  ];
  const r = regularisationLmnp({ ...base, echeances: es, prets: ['px'] });
  assert.ok(avecCause(cpt(r, '1648'), 'tableau-pret-contradictoire', { pret: 'px' }));
  assert.equal(el(r, '1648', 'e1'), undefined);
});

test('2b1 MOYEN : 418 : mots non distinctifs (studio, plateforme, mot commun à deux biens) jamais pris pour apparier', () => {
  const biens = [{ id: 'studio-zorvan-nuitee' }, { id: 'loft-zorvan' }];
  const s = { cle: 's1', bien: 'studio-zorvan-nuitee', plateforme: 'nuitee', fin: '2025-12-30', net: 4000, verse_le: '2026-01-02', lu: true }; // inventé
  const fec = [
    { cle: 'a1', journal: 'OD', date: '2025-12-31', compte: '418100', libelle: 'PAR STUDIO ZORVAN NUITEE', debit: 4000, credit: 0 }, // inventé
    { cle: 'a2', journal: 'OD', date: '2025-12-31', compte: '706000', libelle: 'PAR STUDIO ZORVAN NUITEE', debit: 0, credit: 4000 }, // inventé
  ];
  const r = regularisationLmnp({ ...base, fec, biens, sejours: [s] });
  assert.equal(el(r, '418', 's1').ecriture, null);
  assert.ok(rs(cpt(r, '418')).includes('piece-sans-ecriture-cabinet'));
});

test('2b1 MOYEN : controlerRegularisation(null | undefined | { comptes: [null] }) = manquement, jamais une exception', () => {
  for (const r of [null, undefined, { comptes: [null] }, { comptes: [{ compte: '401', elements: [null], causes: [null] }], od: [null, { lignes: [null] }] }]) {
    let err = null;
    assert.doesNotThrow(() => { err = controlerRegularisation(r, base); }, JSON.stringify(r));
    assert.ok(Array.isArray(err) && /** @type {any} */ (err).length > 0);
  }
});
