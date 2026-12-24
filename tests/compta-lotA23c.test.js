// Lot A23c (action 23) : complétude au 31/12, fenêtre de chaque achat et cartes à débit différé (compta/preuves/acquisitions-fenetre.js).
// Un test par cas de la fiche docs/lancements/LOT-A23c.json. Données inventées (tests/aide-acquisitions.js) : aucun montant, nom ni
// compte réel (dépôt public) ; chaque montant porte la marque « inventé ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, controlerAcquisitions } from '../compta/preuves/acquisitions.js';
import { paiementAchat } from '../compta/preuves/acquisitions-paiement.js';
import { comptesRendusJusquau } from '../compta/preuves/completude.js';
import { fenetreAchat } from '../compta/preuves/acquisitions-fenetre.js';
import { MOTIF_CARTE_DIFFEREE, jugerCartesDifferees } from '../compta/preuves/releves.js';
import { SUIVI, b2, par, lignes, pieces, gf, unG } from './aide-acquisitions.js';

const lire = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const CFG = lire('config/fin-lmnp.json').acquisitions;
// deuxième compte suivi de l'entité, lu en config, jamais écrit ici
const SUIVI2 = lire('config/comptes-suivis.json').comptes.filter((/** @type {any} */ c) => (c.entites || []).includes('LMNP')).map((/** @type {any} */ c) => c.id).find((/** @type {string} */ i) => i !== SUIVI);
const L1 = lignes[0], P1 = pieces[0];
const au31 = { relevesCompletsJusquau: '2025-12-31', comptesRendusCompletsJusquau: '2025-12-31' };
const calc = (/** @type {any} */ o = {}) => acquisitionsLmnp({ ...b2, ...au31, ...o });
const f1 = (/** @type {any} */ o = {}) => par(calc(o), 'f1');
const RI = 'releves-incomplets', CRI = 'comptes-rendus-incomplets';
/** l'achat f1 est bloqué par la fenêtre (raison releves-incomplets), paiement jamais prouvé, contrôle conforme */
const bloque = (/** @type {any} */ o, /** @type {string} */ msg) => {
  const r = calc(o), a = par(r, 'f1');
  assert.ok(a.fenetre && typeof a.fenetre.raison === 'string' && a.fenetre.raison, `${msg} : fenêtre ${JSON.stringify(a.fenetre)}`);
  assert.ok(a.raisons.includes(RI), msg); assert.equal(a.statut, 'a-prouver', msg);
  assert.equal(a.verdict_paiement.statut, 'a-prouver', msg); assert.ok(a.verdict_paiement.raisons.includes(RI), msg);
  assert.deepEqual(controlerAcquisitions(r, { ...b2, ...au31, ...o }), [], msg);
  return a;
};
const libre = (/** @type {any} */ o, /** @type {string} */ msg) => { const a = f1(o); assert.equal(a.fenetre.raison, null, msg); assert.ok(!a.raisons.includes(RI), `${msg} : ${a.raisons}`); return a; };
/** part de carte ventilée (inventée) d'un compte suivi */
const part = (/** @type {string} */ id, /** @type {string} */ date, /** @type {any} */ date_achat, compte = SUIVI, montant = -1000) => ({ id, date, date_achat, montant, pcg: null, type: 'piece', bien: null, libelle: 'MAGASIN QUELCONQUE', compte }); // inventé
const avec = (/** @type {any[]} */ xs) => ({ lignes: [L1, ...xs] });

test('A23c : complétude exigée au 31/12 ; relevés et comptes rendus au 31/12 + fenêtre close = raisons communes levées, paiement prouvé', () => {
  const r = calc(), a = par(r, 'f1');
  assert.equal(r.completude.exigee, '2025-12-31');
  assert.deepEqual(a.fenetre, { debut: '2025-01-04', fin: '2025-06-08', raison: null });
  assert.ok(!a.raisons.includes(RI) && !a.raisons.includes(CRI), a.raisons.join());
  assert.equal(a.verdict_paiement.statut, 'prouve-banque', a.verdict_paiement.raisons.join());
  for (const d of ['2025-12-30', null, 'illisible']) assert.ok(f1({ relevesCompletsJusquau: d }).raisons.includes(RI), String(d));
});

test('A23c : comptes rendus d\'un gérant manquants après la fenêtre (novembre) : comptes-rendus-incomplets, paiement à prouver', () => {
  const a = f1({ comptesRendusCompletsJusquau: '2025-11-30' });
  assert.ok(a.raisons.includes(CRI)); assert.equal(a.verdict_paiement.statut, 'a-prouver'); assert.ok(a.verdict_paiement.raisons.includes(CRI));
});

test('A23c : gérant d\'un autre bien incomplet = date globale nulle : paiement en banque jamais prouvé', () => {
  const jeu = null, src = [{ id: 'g', faits: { bien: 'bx', type: 'compte-rendu', frequence: 'mensuelle' } }, { id: 'h', faits: { bien: 'by', type: 'compte-rendu', frequence: 'mensuelle' } }];
  const cr = comptesRendusJusquau({ g: jeu, h: jeu }, src, 2025, { biens: ['bx', 'by'], declarations: { bx: { sources: ['g'] }, by: { sources: ['h'] } } });
  assert.equal(cr.date, null);
  const o = { net: String, dateOk: (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(d), ecartJ: () => 0, commence: () => false, montantLu: (/** @type {any} */ x) => x, motsVendeur: () => [], vendeurColleDans: () => false, motsDoublePassage: () => [], bienPiece: () => 'by' };
  const c = { an: 2025, cfg: CFG, F: { exercice: [] }, B: { idDe: (/** @type {any} */ x) => x, developpe: String }, BANQUES: new Set([SUIVI]), pieceDe: new Map([['p1', P1]]), ligneDe: new Map([['L1', L1]]), lignes: [L1], lignesGerant: [], pieces: [], illisible: false,
    relevesJusquau: '2025-12-31', crJusquau: cr.date, o };
  const a = { source: 'fec', montant: P1.montant, terrain: false, piece: 'p1', bien: 'bx', raisons: [], fenetre: { debut: '2025-01-04', fin: '2025-06-08', raison: null }, paiement: { lignes: ['L1'], gerant: null } };
  const v = /** @type {any} */ (paiementAchat(a, c));
  assert.equal(v.statut, 'a-prouver'); assert.ok(v.raisons.includes(CRI));
  assert.equal(/** @type {any} */ (paiementAchat({ ...a, raisons: [] }, { ...c, crJusquau: '2025-12-31' })).statut, 'prouve-banque');
  // fenêtre absente ou bloquée : jamais prouvé
  for (const fenetre of [undefined, { debut: null, fin: null, raison: 'x' }]) assert.ok(/** @type {any} */ (paiementAchat({ ...a, raisons: [], fenetre }, { ...c, crJusquau: '2025-12-31' })).raisons.includes(RI));
});

test('A23c : fin de fenêtre au 31/12 passe, au 01/01 bloquée (achat de décembre compris)', () => {
  libre({ lignes: [{ ...L1, date: '2025-11-01' }] }, 'E = 31/12');
  const a = f1({ lignes: [{ ...L1, date: '2025-11-02' }] });
  assert.equal(a.fenetre.fin, '2026-01-01'); assert.ok(a.fenetre.raison && a.raisons.includes(RI));
  assert.equal(a.verdict_paiement.statut, 'a-prouver');
});

test('A23c : carte ventilée dont la plus tardive date d\'achat lue est avant E : bloquée ; ≥ E : levée', () => {
  bloque(avec([part('C1#1', '2025-10-05', '2025-05-01')]), 'date d\'achat avant E');
  libre(avec([part('C1#1', '2025-10-05', '2025-06-08')]), 'date d\'achat = E');
  bloque(avec([part('C1#1', '2025-10-05', '2025-05-01'), part('C2#1', '2026-01-05', '2025-07-01')]), 'prélèvement suivant seulement en N+1');
  bloque(avec([part('C1#1', '2025-10-05', '2025-05-01'), { ...part('C1#2', '2025-12-20', null), date_achat: undefined }]), 'part sans date d\'achat : ne compte pas');
  bloque(avec([part('C1#1', '2025-10-05', 'illisible')]), 'date d\'achat illisible : ne compte pas');
});

test('A23c : deux comptes à carte, un seul couvert : bloquée', () => {
  assert.ok(SUIVI2, 'deuxième compte suivi LMNP en config');
  bloque(avec([part('C1#1', '2025-10-05', '2025-07-01'), part('D1#1', '2025-10-05', '2025-05-01', SUIVI2)]), 'second compte non couvert');
  libre(avec([part('C1#1', '2025-10-05', '2025-07-01'), part('D1#1', '2025-10-05', '2025-07-01', SUIVI2)]), 'deux comptes couverts');
  libre(avec([part('C1#1', '2025-10-05', '2025-07-01'), part('X1#1', '2025-10-05', '2025-05-01', 'compte-non-suivi')]), 'compte non suivi : pas de couverture exigée');
});

test('A23c : ligne de carte sans détail (somme des parts fausse = ligne entière) dans la fenêtre : bloquée ; avant la fenêtre ou motif large : sans effet', () => {
  const carte = (/** @type {string} */ date, /** @type {string} */ libelle) => ({ id: 'K1', date, montant: -2000, pcg: null, type: 'piece', bien: null, libelle, compte: SUIVI }); // inventé
  const a = bloque(avec([carte('2025-05-31', 'Dépenses Carte X9999 MAI')]), 'carte sans détail dans la fenêtre');
  assert.match(a.fenetre.raison, /carte/);
  bloque(avec([carte('2025-12-31', 'Virement Carte X9999')]), 'virement carte au 31/12');
  bloque(avec([carte('illisible', 'Dépenses Carte X9999')]), 'carte sans détail non datée');
  libre(avec([carte('2025-01-03', 'Virement Carte X9999'), part('C1#1', '2025-10-05', '2025-07-01')]), 'avant le début de la fenêtre, compte couvert par ses parts');
  // relecture 1 (GRAVE) : compte à carte sans aucune date d'achat lue = jamais couvert
  bloque(avec([carte('2025-01-03', 'Virement Carte X9999')]), 'compte à carte sans part lue');
  bloque(avec([{ ...part('C1#1', '2025-01-05', null), date_achat: undefined }]), 'part sans date d\'achat (id « #n ») seule');
  // relecture 2 (GRAVE) : ids de la base, « …#0 » = ligne entière (jamais une part) ; virement sur un compte sans carte : levé
  const prod = (/** @type {string} */ id) => ({ ...b2, ...au31, lignes: [{ ...L1, id }], liens: [{ piece: 'p1', ligne: id }] });
  const v = par(acquisitionsLmnp(prod(`${SUIVI}|r1|3#0`)), 'f1');
  assert.equal(v.fenetre.raison, null); assert.equal(v.statut, 'prouvee', v.raisons.join());
  const k = { ...b2, ...au31, lignes: [L1, { id: `${SUIVI}|r1|9#0`, date: '2025-01-03', montant: -2000, pcg: null, type: 'piece', bien: null, libelle: 'Virement Carte X9999', compte: SUIVI }] }; // inventé
  assert.ok(par(acquisitionsLmnp(k), 'f1').fenetre.raison, 'ligne entière au motif strict, aucune part lue : compte à carte non couvert');
  libre(avec([part('C1#1', 'illisible', '2025-07-01')]), 'part au prélèvement illisible : comptée, sa date d\'achat lue couvre E');
  bloque(avec([part('C1#1', 'illisible', '2025-05-01')]), 'part au prélèvement illisible : comptée, ne couvre pas E');
  libre(avec([carte('2025-05-31', 'PAIEMENT Carte X9999 MAGASIN')]), 'motif large seul');
});

test('A23c : part de carte créditée dont la date d\'achat est dans la fenêtre : mouvement inverse bloquant', () => {
  const credit = { ...part('C1#3', '2025-10-05', '2025-05-02'), montant: 1500, libelle: 'AVOIR MAGASIN' }; // inventé
  assert.ok(f1(avec([part('C1#1', '2025-10-05', '2025-07-01'), credit])).raisons.includes('remboursement-possible'));
  // date de prélèvement hors fenêtre, date d'achat illisible : comptée dans la fenêtre (prudence)
  const vieux = { ...credit, date: '2025-01-02', date_achat: 'illisible' };
  assert.ok(f1(avec([vieux])).raisons.includes('remboursement-possible'));
  assert.ok(!f1(avec([{ ...vieux, date_achat: undefined }])).raisons.includes('remboursement-possible'), 'sans date d\'achat : date du prélèvement seule');
});

test('A23c : date de facture illisible, ou date du fait de gérant illisible : fenêtre illisible, raison gardée', () => {
  // facture au jour illisible : jamais retenue (facture absente), l'achat reste à prouver ; retenue, sa date illisible ferme la fenêtre
  const a = f1({ pieces: [{ ...P1, date: 'n/a' }, pieces[1]] });
  assert.equal(a.statut, 'a-prouver'); assert.notEqual(a.verdict_paiement && a.verdict_paiement.statut, 'prouve-banque');
  const c = { an: 2025, cfg: CFG, lignes: [], lignesGerant: [], BANQUES: new Set([SUIVI]), releves: null, pieceDe: new Map([['p1', { ...P1, date: 'n/a' }]]), ligneDe: new Map([['L1', L1]]), o: { dateOk: (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(d) } };
  const x = { date: '2025-03-05', piece: 'p1', paiement: { lignes: ['L1'], gerant: null } };
  assert.match(String(fenetreAchat(x, c).raison), /illisible/);
  assert.equal(fenetreAchat({ ...x, piece: 'p9' }, c).raison !== null, true, 'facture introuvable');
  assert.equal(fenetreAchat({ ...x, paiement: { lignes: ['LX'], gerant: null } }, { ...c, pieceDe: new Map([['p1', P1]]) }).raison !== null, true, 'ligne de paiement introuvable');
  assert.deepEqual(fenetreAchat(x, { ...c, pieceDe: new Map([['p1', P1]]) }), { debut: '2025-01-04', fin: '2025-06-08', raison: null });
  const g = par(acquisitionsLmnp({ ...unG, ...au31, lignesGerant: [{ ...gf('k1', P1.montant), date: null }] }), 'f1');
  assert.ok(g.fenetre.raison && g.raisons.includes(RI)); assert.equal(g.verdict_paiement.statut, 'a-prouver');
  const ok = par(acquisitionsLmnp({ ...unG, ...au31 }), 'f1');
  assert.equal(ok.fenetre.raison, null); assert.equal(ok.verdict_paiement.statut, 'prouve-gerant', ok.verdict_paiement.raisons.join());
});

test('A23c : déclaration « sans gérant » limitée à son exercice ; sans source ou sans date de lecture = non déclaré', () => {
  const decl = (/** @type {any} */ s) => ({ biens: ['bz'], declarations: { bz: { sans_gerant: s } } });
  const s = { source: 'pièce inventée', lu_le: '2026-12-23', exercice: 2025 };
  assert.equal(comptesRendusJusquau({}, [], 2025, decl(s)).sans_gerant, true);
  for (const an of [2024, 2026]) { const x = comptesRendusJusquau({}, [], an, decl(s)); assert.equal(x.sans_gerant, false, String(an)); assert.equal(x.date, null); assert.ok(x.raison); }
  for (const t of [{ ...s, exercice: undefined }, { ...s, source: '' }, { ...s, lu_le: undefined }, { ...s, exercice: '2025' }]) assert.equal(comptesRendusJusquau({}, [], 2025, decl(t)).sans_gerant, false, JSON.stringify(t));
});

test('A23c : config : chaque bien de l\'entité déclaré ; le bien sans gérant porte source, date de lecture, exercice et limite', () => {
  const cr = CFG.completude.comptes_rendus, biens = cr.biens;
  const sans = Object.entries(biens).filter(([, d]) => /** @type {any} */ (d).sans_gerant);
  assert.equal(sans.length, 1);
  const s = /** @type {any} */ (sans[0][1]).sans_gerant;
  assert.ok(s.source.length > 40 && /DAC7/.test(s.source)); assert.equal(s.lu_le, '2026-12-23'); assert.equal(s.exercice, 2025); assert.ok(/pas une preuve d'absence/.test(s.limite));
  assert.ok(!/aucune source de gérant et aucune pièce/.test(cr.biens_source), 'biens_source réécrit');
});

test('A23c : motif strict de la carte à débit différé lu une seule fois (releves.js), réutilisé par le juge des relevés', () => {
  assert.ok(MOTIF_CARTE_DIFFEREE.test('Dépenses Carte X1234') && MOTIF_CARTE_DIFFEREE.test('Virement Carte X1234') && !MOTIF_CARTE_DIFFEREE.test('PAIEMENT Carte X1234'));
  const j = jugerCartesDifferees([], [{ date: '2025-05-31', montant: -2000, libelle: 'Dépenses Carte X1234', rang: 1 }]); // inventé
  assert.deepEqual(j.ecarts, ['ligne 1 : carte à débit différé sans détail lu']);
  assert.match(readFileSync(new URL('../compta/preuves/acquisitions-fenetre.js', import.meta.url), 'utf8'), /MOTIF_CARTE_DIFFEREE/);
});

test('A23c fusion A23d : fait de gérant daté par son seul mois = premier et dernier jour du mois ; mois illisible = fenêtre illisible', () => {
  const o = { dateOk: (/** @type {string} */ d) => /^\d{4}-\d{2}-\d{2}$/.test(d) };
  const base = { an: 2025, cfg: { fenetre_jours: 60 }, lignes: [], BANQUES: new Set(), pieceDe: new Map(), ligneDe: new Map(), o };
  const a = (/** @type {string} */ _m) => ({ date: '2025-03-05', piece: null, paiement: { lignes: [], gerant: 'g', faits: ['k'] } });
  const g = (/** @type {any} */ periode) => [{ fait: 'k', date: null, periode, source: 'g' }];
  assert.deepEqual(fenetreAchat(a('m'), { ...base, lignesGerant: g('2025-03') }), { debut: '2024-12-31', fin: '2025-05-30', raison: null });
  assert.equal(fenetreAchat(a('m'), { ...base, lignesGerant: g('2025-02') }).debut, '2024-12-03', 'premier jour du mois');
  assert.match(String(fenetreAchat(a('m'), { ...base, lignesGerant: g('2025-11') }).raison), /finit après le 31\/12/, 'dernier jour de novembre + 60 j');
  for (const p of [null, '2025-13', '2025-3', 'mars']) assert.match(String(fenetreAchat(a('m'), { ...base, lignesGerant: g(p) }).raison), /illisible/, String(p));
});

test('A23c relecture 1 (GRAVE) : lignes reçues différentes du jeu « releves » = fenêtre non vérifiable (gérant payeur, lignes vides ou partielles)', () => {
  const o = { dateOk: (/** @type {string} */ d) => /^\d{4}-\d{2}-\d{2}$/.test(d) };
  const a = { date: '2025-03-05', piece: null, paiement: { lignes: [], gerant: 'g', faits: ['k'] } };
  const lg = [{ fait: 'k', date: '2025-03-06', source: 'g' }];
  const debit = { id: 'X|a|1#0', compte: 'BANQX', date: '2025-02-01', montant: -300, libelle: 'QUELCONQUE' }; // inventé
  const credit = { id: 'X|a|2#0', compte: 'BANQX', date: '2025-05-01', montant: 200, libelle: 'QUELCONQUE' }; // inventé
  const jeu = { complet: true, comptes: [{ compte: 'x-courant', banque: 'BANQX', solde_ouverture: 1000, solde_31_12: 900 }] }; // inventé
  const c = (/** @type {any[]} */ lignes) => ({ an: 2025, cfg: { fenetre_jours: 60 }, lignes, lignesGerant: lg, BANQUES: new Set(), releves: jeu, pieceDe: new Map(), ligneDe: new Map(), o });
  assert.match(String(fenetreAchat(a, c([])).raison), /différentes du jeu/, 'lignes vides');
  assert.match(String(fenetreAchat(a, c([debit])).raison), /différentes du jeu/, 'lignes partielles');
  assert.equal(fenetreAchat(a, c([debit, credit])).raison, null, 'lignes du jeu');
  assert.match(String(fenetreAchat(a, c([debit, credit, { ...credit, id: 'Y|b|1#0', compte: 'AUTRE' }])).raison), /différentes du jeu/, 'banque hors du jeu');
  assert.equal(fenetreAchat(a, { ...c([]), releves: null }).raison, null, 'sans jeu : relevés déjà « à prouver » par relevesJusquau');
});
