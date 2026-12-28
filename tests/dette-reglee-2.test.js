// Lot dette-reglee-2 (28/12/2026), étape 77 : la dette fournisseur écrite au 401 en N est soldée en N+1 par son paiement, jamais une seconde charge.
// Un essai au moins par cas et par panne de docs/lancements/LOT-dette-reglee-2.json. Montants, dates et libellés inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CLES, VERSIONS, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { ecrituresConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { cleOuverture, empreinteOuverture } from '../compta/preuves/ouverture-lue.js';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';
import { BIENS, GERANT } from './aide-gerant-solde.js';
import { extournesOuverture } from '../compta/preuves/extournes-ouverture.js';
import { VERSION_DETTES_REGLEES, dettesEcrites, dettesReglees, listeDAvant } from '../compta/preuves/dettes-reglees.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, T = LMNP.dettes_reglees, JO = req('../config/liasse_is.json').journauxOuverture;
const N = 2030, AN = 2031, JAN = `${AN}-01-19`, HON = '622620', FRS = '401000', ATT = LMNP.attente, C467 = '467010', M = 7000; // inventé
const CFG = { ...LMNP, comptes: { SG: '512910', CA: '512920' }, journaux: { SG: { code: 'BA', lib: 'Banque A' }, CA: { code: 'BB', lib: 'Banque B' } }, intermediaires: { concierge: C467 } };
const REGLES = [{ id: 'inter', sens: 'debit', categorie: { type: 'intermediaire', source: 'concierge' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000' } }, { id: 'perso', sens: 'debit', categorie: { type: 'perso' } }, { id: 'recu', sens: 'credit', categorie: { type: 'lmnp', compte: '614000' } }];
const CFGC = { regles: REGLES, prets: [], quotesParts: {} };

const L = (compte, rang, date, montant) => ({ compte, releve: 'r', rang, date, montant, libelle: `ZORGLUB ${rang}` });
const C = (l, regle, x = {}) => { const k = REGLES.find((r) => r.id === regle).categorie; return { id: `${l.compte}|${l.releve}|${l.rang}#0`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle, type: k.type, pcg: k.compte ?? null, bien: null, statut: 'classee', raison: null, journal_ok: true, ...x }; };
const dette = (x = {}) => ({ source: `dette-${N}-f1#1`, cle: 'f1#1', compte: FRS, charge: HON, montant: M, paiement: { date: JAN, compte: 'sg-courant' }, ...x });
const lue = (dettes) => listeDAvant({ calcul: 'x', dettes_fin: dettes });
const O = (compte, credit) => ({ compte, aux: null, auxLib: null, debit: credit < 0 ? -credit : 0, credit: credit > 0 ? credit : 0, statut: 'prouve' });
const OUV = [O('213000', -M), O(FRS, M)];
const FAIT = (num, compte, m) => ({ journal_fec: 'OD', date: `${N}-12-31`, compte_fec: compte, reference: null, libelle_imprime: 'ZORGLUB', montant: Math.abs(m), sens_fec: m > 0 ? 'D' : 'C', champs: { ecriture_num: num, piece_date: null, debit: Math.max(m, 0), credit: Math.max(-m, 0) } });
/** charges à payer (408) du cabinet : [compte de charge, montant] ; une écriture chacune */
const fnp = (l) => l.flatMap(([c, m], i) => [FAIT(String(i + 1), c, m), FAIT(String(i + 1), '408100', -m)]).map((f, i) => [cleFait({ type: 'fec', sha: 'd'.repeat(64), position: 10 + i, version: 'fec-1' }), f]);
/** exercice N+1 : lignes = [compte, date, montant, règle, reste] */
function monde({ dettes = [dette()], avant = lue(dettes), lignes = [['SG', JAN, -M, 'inter']], a408 = [], extourne = true, ouv = OUV, pieces = {}, verdicts = undefined, ...e } = {}) {
  const banque = lignes.map(([c, d, m], i) => L(c, i + 1, d, m)), classement = lignes.map(([, , , regle, x], i) => C(banque[i], regle, x));
  const ouvertures = [...ouv, ...(a408.length ? [O('213000', -a408.reduce((s, x) => s + x[1], 0)), O('408100', a408.reduce((s, x) => s + x[1], 0))] : [])];
  const extournes = extournesOuverture({ an: AN, faits: extourne ? fnp(a408) : null, ouvertures, journauxOuverture: JO });
  if (verdicts === undefined) verdicts = { ok: true, parLigne: new Map(Object.entries(pieces).map(([i, p]) => [classement[i].id, [{ ligne: classement[i].id, verdict: 'reliee', pieces: p }]])) };
  const r = dettesReglees({ an: AN, avant, banque, classement, verdicts, ouvertures, extournes, regles: REGLES });
  const j = journalLmnp({ an: AN, banque, classement, cfgClassement: CFGC, cfg: CFG, verdicts, od: [], odExtournes: extournes.od, ouvertures, biensQuotePart: [], pieces: [], biensConnus: [], dettesAvant: avant.etat === 'aucune' ? null : r, ...e });
  assert.equal(j.erreur, undefined);
  const contre = (i) => { const x = j.ecritures.find((y) => y.source === `${banque[i].compte}|r|${i + 1}` || y.source === classement[i].id || String(y.piece) === classement[i].id); assert.ok(x, `écriture de la ligne ${i}`); return x.lignes.find((y) => !/^512/.test(y.compte)); };
  return { r, j, contre, solde: (c) => (j.balance[c] || { solde: 0 }).solde };
}
const attente = (m, i, raison) => { const c = m.contre(i); assert.equal(c.compte, ATT); assert.equal(c.statut, 'a-prouver'); assert.ok(c.raison.includes(raison), c.raison); };

test('cas 1 : ligne unique au jour, au montant et au compte : débit du 401, à prouver, quel que soit son classement', () => {
  for (const [regle, x] of [['inter', {}], ['charge', {}], ['perso', {}], ['charge', { statut: 'a-prouver', raison: 'pièce attendue' }], ['charge', { statut: 'piece-reliee', pieces: ['f1#1'] }]]) {
    const m = monde({ lignes: [['SG', JAN, -M, regle, x]] }), c = m.contre(0);
    assert.deepEqual([c.compte, c.debit, c.credit, c.statut], [FRS, M, 0, 'a-prouver']); assert.ok(c.raison.startsWith(T.reglee));
    assert.deepEqual(['614000', C467, ATT, FRS].map(m.solde), [0, 0, 0, 0]); assert.equal(m.r.dettes[0].sort, 'reglee');
  }
});

test('cas 2 : deux années à la suite : la charge compte une fois, le 401 finit à zéro, aucune extourne du 401', () => {
  const od = [{ journal: 'OD', journalLib: LMNP.journaux_communs ? undefined : 'OD', date: `${N}-12-31`, source: `dette-${N}-f1#1`, piece: 'f1#1', lib: 'Dette', statut: 'a-prouver', lignes: [{ compte: HON, debit: M, credit: 0, statut: 'a-prouver', raison: 'x' }, { compte: FRS, debit: 0, credit: M, statut: 'a-prouver', raison: 'x' }] }];
  const n = journalLmnp({ an: N, banque: [], classement: [], cfgClassement: CFGC, cfg: CFG, verdicts: { ok: true, parLigne: new Map() }, od, ouvertures: [O('213000', -100), O('101000', 100)], biensQuotePart: [], pieces: [], biensConnus: [] });
  assert.equal(n.balance[HON].solde, M); assert.equal(n.balance[FRS].solde, -M);
  const dettes = dettesEcrites({ an: N, ecritures: n.ecritures, dettes: [{ cle: 'f1#1', paiement: { ligne: '9', compte: 'sg-courant', date: JAN, nom_prouve_par: 'x' } }] });
  assert.deepEqual(dettes, [dette()]); // sans le nom du vendeur ni la ligne d'une autre source
  const ouv = Object.entries(n.balance).filter(([c]) => /^[1-5]/.test(c)).map(([c, x]) => O(c, -x.solde)).concat(O('120000', -M)), m = monde({ dettes, ouv });
  assert.equal(m.solde(FRS), 0); assert.equal(m.solde(HON), 0); assert.equal(m.j.ecritures.filter((x) => x.date === `${AN}-01-01` && x.journal === 'OD').length, 0);
  assert.ok(m.contre(0).raison.includes(T.ouverture_a_lettrer));
});

test('cas 3 : 401 absent ou trop petit dans l\'ouverture reprise : débit du 401 quand même, raison propre', () => {
  for (const ouv of [[O('213000', -M), O('101000', M)], [O('213000', -100), O(FRS, 100)]]) {
    const m = monde({ ouv }), c = m.contre(0); assert.equal(c.compte, FRS); assert.ok(c.raison.includes(T.ouverture_sans)); assert.ok(m.r.dettes[0].raison.includes(T.ouverture_sans)); assert.equal(m.solde(C467), 0);
  }
  assert.ok(monde().contre(0).raison.includes(T.ouverture_a_lettrer)); assert.ok(monde({ ouv: [O('213000', -M), O('4010000', M)] }).contre(0).raison.includes(T.ouverture_a_lettrer)); // compte du cabinet à sept chiffres
});

test('cas 4 et 15 : dette écartée, mise à part ou jamais écrite : rien dans la liste, la ligne garde son sort', () => {
  assert.deepEqual(dettesEcrites({ an: N, ecritures: [{ source: 'autre', lignes: [] }], dettes: [{ cle: 'f1#1', paiement: null }] }), []);
  const m = monde({ dettes: [] }), sans = monde({ avant: listeDAvant(null) }); assert.equal(m.contre(0).compte, C467); assert.deepEqual(m.j.ecritures, sans.j.ecritures); assert.deepEqual(m.j.listes.dettes_avant.dettes, []);
});

test('cas 5 : deux débits le même jour, ou deux dettes pour une ligne : jamais au 401, jamais une charge du 1er janvier au 31 mars', () => {
  const m = monde({ lignes: [['SG', JAN, -M, 'charge'], ['SG', JAN, -M, 'inter'], ['CA', `${AN}-03-31`, -M, 'charge'], ['CA', `${AN}-04-01`, -M, 'charge'], ['CA', `${AN}-02-01`, -M - 1, 'charge']] });
  attente(m, 0, T.plusieurs); assert.equal(m.contre(1).compte, C467); attente(m, 2, T.plusieurs); assert.equal(m.contre(3).compte, '614000'); assert.equal(m.contre(4).compte, '614000'); assert.equal(m.solde(FRS), -M);
  const deux = monde({ dettes: [dette(), dette({ source: `dette-${N}-f2#1`, cle: 'f2#1' })], lignes: [['SG', JAN, -M, 'charge']] }); attente(deux, 0, T.partage); assert.deepEqual(deux.r.dettes.map((d) => d.sort), ['non-reglee', 'non-reglee']);
});

test('cas 6 : paiement rejeté : paiement, rejet et représentation hors des charges, jusqu\'à 90 jours après le rejet', () => {
  const m = monde({ lignes: [['SG', JAN, -M, 'charge'], ['SG', `${AN}-01-22`, M, 'recu'], ['SG', `${AN}-04-22`, -M, 'charge'], ['SG', `${AN}-04-23`, -M, 'charge']] });
  attente(m, 0, T.rejet); attente(m, 1, T.rejet); attente(m, 2, T.rejet); assert.equal(m.contre(3).compte, '614000');
  const annulee = monde({ lignes: [['SG', JAN, -M, 'charge', { statut: 'annulee' }]] }); assert.equal(annulee.contre(0).compte, ATT); assert.equal(annulee.r.dettes[0].sort, 'non-reglee');
  const flou = monde({ lignes: [['SG', JAN, -M, 'charge'], ['SG', JAN, -M, 'inter'], ['SG', `${AN}-01-22`, M, 'recu'], ['SG', `${AN}-04-10`, -M, 'charge']] }); attente(flou, 3, T.plusieurs); // rejet suivi même quand deux débits se ressemblent
  const tard = monde({ lignes: [['SG', JAN, -M, 'charge'], ['SG', `${AN}-02-24`, M, 'recu']] }); assert.equal(tard.contre(0).compte, FRS); // 36 jours
  const ailleurs = monde({ lignes: [['SG', JAN, -M, 'charge'], ['CA', `${AN}-01-22`, M, 'recu']] }); assert.equal(ailleurs.contre(0).compte, FRS);
});

test('cas 7 : ligne reliée à une autre pièce (abonnement au même prix) : compte d\'attente ; reliée à la facture de la dette : 401', () => {
  const m = monde({ lignes: [['SG', JAN, -M, 'charge']], pieces: { 0: ['f9#1'] } }); attente(m, 0, T.autre_piece); assert.equal(m.solde(FRS), -M);
  for (const verdicts of [null, { ok: false }]) attente(monde({ lignes: [['SG', JAN, -M, 'charge']], verdicts }), 0, T.pieces_non_lues);
  const carte = monde({ lignes: [['SG', JAN, -M, 'charge', { statut: 'piece-reliee', pieces: ['f9#1'] }]] }); assert.equal(carte.contre(0).compte, ATT); assert.ok(carte.r.dettes[0].raison.includes(T.autre_piece)); // pièce dite par le classement seul
  assert.equal(monde({ lignes: [['SG', JAN, -M, 'charge']], pieces: { 0: ['f1#1'] } }).contre(0).compte, FRS);
});

test('cas 8 : 408 d\'ouverture qui peut contenir la facture : le paiement débite la charge, qui répond à l\'extourne', () => {
  for (const a408 of [[[HON, M]], [['622600', 3000], ['614000', 4000]], [['622600', M + 5000]]]) {
    const m = monde({ a408 }), c = m.contre(0); assert.deepEqual([c.compte, c.statut, c.raison], [HON, 'a-prouver', `${T.departager} ; ${T.aussi_au_401}`]); assert.equal(m.solde(C467), 0); assert.equal(m.r.dettes[0].sort, 'a-departager');
  }
  assert.equal(monde({ a408: [[HON, M]] }).solde(HON), 0); // extourne et paiement : la charge reste en N
  const flou = monde({ a408: [[HON, M]], lignes: [['SG', JAN, -M, 'charge'], ['SG', JAN, -M, 'inter']] });
  assert.equal(flou.contre(0).compte, '614000'); assert.equal(flou.contre(1).compte, C467); for (const i of [0, 1]) { assert.equal(flou.contre(i).statut, 'a-prouver'); assert.ok(flou.contre(i).raison.includes(T.departager)); }
  const absent = monde({ a408: [[HON, M]], lignes: [['SG', `${AN}-01-20`, -M, 'charge']] }); assert.equal(absent.contre(0).compte, '614000'); assert.ok(absent.contre(0).raison.includes(T.departager));
  assert.equal(monde({ a408: [[HON, M]], ouv: [] }).contre(0).raison, T.departager); // pas de 401 à l'ouverture : la charge n'est pas en trop
  const garde = monde({ a408: [[HON, M]], extourne: false, lignes: [['SG', JAN, -M, 'charge']] }); attente(garde, 0, T.ouvert_408);
});

test('cas 9 : 408 prouvé être une autre facture, ou plus petit que la dette : débit du 401', () => {
  const a408 = [['622600', 9000]], avec = (x) => monde({ a408, lignes: [['SG', JAN, -M, 'inter'], ...x] });
  const vu = avec([['CA', `${AN}-04-20`, -9000, 'charge']]).contre(0); assert.equal(vu.compte, FRS); assert.ok(vu.raison.includes(`${T.ecarte} (CA|r|2#0)`)); assert.ok(!monde().contre(0).raison.includes(T.ecarte));
  for (const x of [[], [['CA', `${AN}-04-20`, -9000, 'perso']], [['CA', `${AN}-04-20`, -9000, 'inter']], [['CA', `${AN}-04-20`, -9000, 'charge'], ['CA', `${AN}-05-20`, -9000, 'charge']]]) assert.equal(avec(x).contre(0).compte, HON);
  // relecture : un débit au compte d'attente ou rendu par la banque n'est pas le paiement d'une charge
  for (const x of [{ statut: 'a-prouver', raison: 'exception' }, { journal_ok: false }]) assert.equal(avec([['CA', `${AN}-04-20`, -9000, 'charge', x]]).contre(0).compte, HON);
  assert.equal(avec([['CA', `${AN}-04-20`, -9000, 'charge'], ['CA', `${AN}-04-22`, 9000, 'recu']]).contre(0).compte, HON);
  // seconde relecture : facture reportée d'un autre exercice, achat de carte de l'année d'avant, ligne reliée à une pièce : rien n'est prouvé
  for (const x of [{ date_achat: `${N}-12-20` }, { statut: 'piece-reliee', pieces: ['f8#1'] }]) assert.equal(avec([['CA', `${AN}-01-31`, -9000, 'charge', x]]).contre(0).compte, HON);
  assert.equal(monde({ a408, lignes: [['SG', JAN, -M, 'inter'], ['CA', `${AN}-04-20`, -9000, 'charge']], verdicts: { ok: true, parLigne: new Map([['CA|r|2#0', [{ ligne: 'CA|r|2#0', verdict: 'reliee', pieces: [], reportees: ['f8#1'] }]]]) } }).r.dettes[0].sort, 'a-departager');
  const deux = monde({ a408: [['622600', 9000], ['614000', 9000]], lignes: [['SG', JAN, -M, 'inter'], ['CA', `${AN}-04-20`, -9000, 'charge']] }); assert.equal(deux.contre(0).compte, HON); // un débit ne prouve qu'une écriture
  const petit = monde({ a408: [['622600', 2000]] }).contre(0); assert.equal(petit.compte, FRS); assert.ok(petit.raison.includes(T.estime));
  const autre = monde({ a408: [['614000', 2000]] }).contre(0); assert.equal(autre.compte, FRS); assert.ok(!autre.raison.includes(T.estime));
});

test('seconde relecture : un 408 ne répond qu\'une fois, quel que soit le nombre de dettes ; un 408 prouvé ne compte plus', () => {
  const d2 = (montant) => dette({ source: `dette-${N}-f2#1`, cle: 'f2#1', montant, paiement: { date: `${AN}-01-25`, compte: 'sg-courant' } });
  for (const [m2, a408, sorts] of [[M, [[HON, M]], ['a-departager', 'reglee']], [3000, [[HON, M]], ['a-departager', 'reglee']], [3000, [[HON, 3000]], ['reglee', 'a-departager']], [M + 2000, [[HON, M]], ['a-departager', 'reglee']], [3000, [[HON, M + 3000]], ['a-departager', 'a-departager']]]) {
    const m = monde({ dettes: [dette(), d2(m2)], a408, ouv: [O('213000', -M - m2), O(FRS, M + m2)], lignes: [['SG', JAN, -M, 'inter'], ['SG', `${AN}-01-25`, -m2, 'inter']] });
    assert.deepEqual(m.r.dettes.map((x) => x.sort), sorts); assert.equal(m.solde(HON), 0); assert.equal(m.r.dettes[0].source, `dette-${N}-f1#1`); // charge de N+1 nulle
  }
  const m = monde({ a408: [['622600', 9000], [HON, 500]], lignes: [['SG', JAN, -M, 'inter'], ['CA', `${AN}-04-20`, -9000, 'charge']] }); assert.equal(m.contre(0).compte, FRS); assert.ok(m.contre(0).raison.includes(T.estime));
});

test('troisième relecture : une dette au paiement non sûr ne prend jamais la place d\'une dette payée : aucune charge ne disparaît', () => {
  const f2 = (montant) => dette({ source: `dette-${N}-f2#1`, cle: 'f2#1', montant, paiement: { date: `${AN}-01-25`, compte: 'sg-courant' } }), B = [HON, 9000], sort = (m) => m.r.dettes.map((x) => x.sort);
  const joue = (d1, a408, x, m2 = M) => monde({ dettes: [dette({ montant: d1 }), f2(m2)], a408, lignes: [['SG', `${AN}-01-25`, -m2, 'inter'], ...x] }), classe6 = (m) => Object.entries(m.j.balance).reduce((s, [c, y]) => s + (/^6/.test(c) ? y.solde : 0), 0);
  // paiement non retrouvé, rejeté, double : la dette payée répond à l'extourne
  for (const x of [[], [['SG', JAN, -8000, 'charge'], ['SG', `${AN}-01-21`, 8000, 'recu']], [['SG', JAN, -8000, 'inter'], ['SG', JAN, -8000, 'inter']]]) { const m = joue(8000, [B], x); assert.deepEqual(sort(m), ['non-reglee', 'a-departager']); assert.equal(classe6(m), M - 9000); }
  const c = joue(M, [[HON, M]], []); assert.deepEqual(sort(c), ['non-reglee', 'a-departager']); assert.equal(classe6(c), 0);
  // deux dettes au paiement non sûr pour un seul 408 : le surplus au compte d'attente, jamais deux charges
  const e = monde({ dettes: [dette({ montant: 8000 }), f2(3000)], a408: [B], lignes: [['CA', `${AN}-02-10`, -8000, 'charge'], ['CA', `${AN}-02-11`, -3000, 'charge']] }); assert.deepEqual(sort(e), ['a-departager', 'non-reglee']); assert.deepEqual([e.contre(0).compte, e.contre(1).compte], ['614000', ATT]);
  // deux 408, chacun au centime d'une dette ; l'une payée un autre jour que lu
  const a = joue(9000, [B, [HON, 3000]], [['SG', `${AN}-01-28`, -9000, 'charge']], 3000); assert.deepEqual(sort(a), ['a-departager', 'a-departager']); assert.equal(classe6(a), 0);
});

test('cas 10 : compte de banque nommé autrement reconnu ; ligne absente ou autre compte : paiement non retrouvé', () => {
  assert.equal(monde({ dettes: [dette({ paiement: { date: JAN, compte: 'SG' } })] }).contre(0).compte, FRS);
  for (const [lignes, dettes] of [[[['CA', JAN, -M, 'charge']], [dette()]], [[['SG', `${AN}-01-20`, -M, 'charge']], [dette()]], [[['SG', JAN, -M, 'charge']], [dette({ paiement: null })]]]) { const m = monde({ lignes, dettes }); attente(m, 0, T.introuvable); assert.equal(m.solde(FRS), -M); }
  const detail = monde({ lignes: [['SG', JAN, -M, 'charge']], dettes: [dette()] }), vide = dettesReglees({ an: AN, avant: lue([dette()]), banque: [L('SG', 1, JAN, -M)], classement: [], verdicts: { ok: true, parLigne: new Map() }, ouvertures: OUV, extournes: { od: [], comptes: [] }, regles: REGLES });
  assert.equal(detail.r.dettes[0].sort, 'reglee'); assert.ok(vide.dettes[0].raison.includes(T.detail));
});

test('cas 11 : conciergerie : la ligne de la dette n\'est jamais le paiement de la facture de janvier au même prix', () => {
  const ID = 'cleerz-courbevoie', doc = `doc:${'1'.repeat(64)}:cleerz-v1`, date = `${AN}-01-18`, ls = [['SG', JAN, -M], ['SG', `${AN}-02-05`, -M]];
  const banque = ls.map(([c, d, m], i) => ({ ...L(c, i + 1, d, m), libelle: 'VIR CLEERZ' })), joue = (dettesAvant, y = {}) => {
    const classement = banque.map((l) => ({ id: `SG|r|${l.rang}#0`, date: l.date, montant: l.montant, type: 'intermediaire', statut: 'classee', regle: 'cleerz', pcg: null, bien: null, ...y }));
    const lignes = [{ doc, faits: [], bien: 'courbevoie', periode: `${AN}-01`, date, montants: { ttc: M }, montant: M }], piece = { cle: 'g1#1', empreinte_fichier: '1'.repeat(64), domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: 'courbevoie', bien_du_dossier: 'courbevoie', vendeur: 'CLEERZ', nom: 'x.pdf', remarque: 'conciergerie', date, montant: M, montant_verifie: true, devise: null, periode_du: null, periode_au: null };
    return ecrituresConciergerie({ an: AN, comptes: { [ID]: C467 }, comptesPieces: LMNP.comptes_pieces, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], biensQuotePart: [], jeux: { [ID]: { cle: 'k', valeur: { version_code: 'cleerz-v1', lignes, docs: [{ id: 'g1', doc }], a_prouver: [] } } }, od: [], classement, banque, pieces: [piece], piecesReliees: [], ouvertures: OUV, dettesAvant }).familles[0];
  };
  const classement = banque.map((l) => ({ id: `SG|r|${l.rang}#0`, compte: 'SG', date: l.date, montant: l.montant, pcg: null, statut: 'classee', journal_ok: true })), regle = (dettes, a408 = []) => dettesReglees({ an: AN, avant: lue(dettes), banque, classement, verdicts: { ok: true, parLigne: new Map() }, ouvertures: [...OUV, ...a408], extournes: { od: a408.length ? [{ source: 'x', lignes: [{ compte: '408100', debit: M, credit: 0 }, { compte: HON, debit: 0, credit: M }] }] : [], comptes: [] }, regles: REGLES });
  assert.equal(joue(null).factures_sans_paiement.length, 1); // deux débits possibles : ambigu sans ce lot
  const f = joue(regle([dette()])); assert.deepEqual([f.factures_sans_paiement.length, f.paiements_sans_facture.length, f.attendu], [0, 0, 0]);
  // au compte de charge (408 à départager), classée en charge : la famille reste ouverte
  const h = joue({ ...regle([dette()], [O('408100', M)]) }); assert.equal(h.factures_sans_paiement.length, 0);
  assert.equal(joue(null, { pcg: HON, type: 'lmnp' }).etat, 'refusee');
  // dette non réglée : candidates jamais rapprochées, listées
  const g = joue(regle([dette({ paiement: null })])); assert.equal(g.factures_sans_paiement.length, 1); assert.equal(g.paiements_sans_facture.length, 2);
  // un seul débit possible, candidat d'une dette non réglée : rapproché sans ce lot, jamais avec lui
  banque.pop(); classement.pop(); assert.equal(joue(null).factures_sans_paiement.length, 0); const seul = joue(regle([dette({ paiement: null })])); assert.equal(seul.factures_sans_paiement.length, 1); assert.equal(seul.paiements_sans_facture.length, 1);
});

test('cas 12 : choix « sans justificatif » refusé sur la ligne de la dette, et sur une candidate non réglée', () => {
  const x = { statut: 'piece-attendue', raison: 'pièce attendue', type: 'piece' }, id = 'SG|r|1#0', d = { compte: 'SG', date: JAN, date_achat: null, montant: -M, libelle: 'ZORGLUB', choix: 'compter', bien: 'b1', nature: 'fournitures', annee_charge: AN, le: '2032-01-02T10:00:00.000Z' };
  const joue = (choix, o = {}) => monde({ ouv: [O('213000', -M), O('101000', M)], lignes: [['SG', JAN, -M, 'perso', x]], decisions: { [id]: { ...d, choix } }, libelles: { [id]: 'ZORGLUB' }, biensConnus: [{ id: 'b1', nom: 'Bien Un', type: 'bien' }], verdicts: { ok: true, parLigne: new Map([[id, [{ ligne: id, verdict: 'a-prouver', pieces: [] }]]]) }, ...o });
  assert.equal(joue('compter', { avant: listeDAvant(null) }).contre(0).compte, '606300'); // sans dette, le choix est suivi
  for (const choix of ['compter', 'ne-pas-compter']) { const m = joue(choix); assert.equal(m.contre(0).compte, FRS); assert.deepEqual(m.j.sans_justificatif.refusees, [{ ligne: id, code: 'deja-en-charge-possible' }]); assert.deepEqual([m.j.sans_justificatif.total, m.j.sans_justificatif.non_comptees], [0, []]); }
  const m = joue('compter', { dettes: [dette({ paiement: null })] }); assert.equal(m.contre(0).compte, ATT); assert.equal(m.j.sans_justificatif.refusees[0].code, 'deja-en-charge-possible');
});

test('cas 13 et panne « aucun calcul de N » : première année tenue : journal identique, aucune rubrique ajoutée', () => {
  assert.deepEqual(listeDAvant(null), { etat: 'aucune', dettes: [], sha: null });
  const m = monde({ avant: listeDAvant(null) }); assert.equal('dettes_avant' in m.j.listes, false); assert.equal(m.contre(0).compte, C467);
});

const F2 = (montant, x = {}) => dette({ source: `dette-${N}-f2#1`, cle: 'f2#1', montant, paiement: { date: `${AN}-01-25`, compte: 'sg-courant' }, ...x }), SORTS = (m) => m.r.dettes.map((x) => x.sort);
test('cas 18 : deux dettes de même montant au paiement non sûr, un 408 pour une seule : aucune ligne en charge, toutes deux non réglées', () => {
  const lignes = [['CA', `${AN}-02-10`, -M, 'charge'], ['CA', `${AN}-02-11`, -M, 'charge']], m = monde({ dettes: [dette(), F2(M)], a408: [[HON, M]], lignes });
  assert.deepEqual(SORTS(m), ['non-reglee', 'non-reglee']); for (const i of [0, 1]) { attente(m, i, T.introuvable); attente(m, i, T.departager); assert.deepEqual(m.r.dettes[i].candidates, ['CA|r|1#0', 'CA|r|2#0']); assert.ok(m.r.dettes[i].raison.startsWith(T.non_reglee)); }
  const assez = monde({ dettes: [dette(), F2(M)], a408: [[HON, M], ['614000', M]], lignes }); assert.deepEqual(SORTS(assez), ['a-departager', 'a-departager']); assert.equal(assez.contre(0).compte, '614000');
  const autre = monde({ dettes: [dette(), F2(3000)], a408: [[HON, M]], lignes: [lignes[0], ['CA', `${AN}-02-11`, -3000, 'charge']] }); assert.deepEqual(SORTS(autre), ['a-departager', 'non-reglee']); // montants différents : la première garde sa charge
});

test('cas 19 : le journal n\'écrit pas les extournes reçues : aucune ligne d\'une dette à départager ne reste en charge', () => {
  const lignes = [['CA', `${AN}-02-10`, -M, 'charge'], ['CA', `${AN}-02-11`, -M, 'inter']], casse = { odExtournes: [{ date: 'x', source: 'y', lignes: [] }] };
  const m = monde({ a408: [[HON, M]], lignes, ...casse }); attente(m, 0, T.departager); assert.equal(m.contre(1).compte, C467); assert.equal(monde({ a408: [[HON, M]], lignes }).contre(0).compte, '614000');
  attente(monde({ a408: [[HON, M]], ...casse }), 0, T.departager); // paiement sûr
});

test('cas 20 : ligne de banque imprimée deux fois avec deux contenus, ou dite illisible : ne règle rien, ne prouve aucun 408', () => {
  const l = L('SG', 1, JAN, -M), g = (banque, a408 = [], x = {}, plus = []) => dettesReglees({ an: AN, avant: lue([dette()]), banque, classement: [C(l, 'inter', x), ...plus], verdicts: { ok: true, parLigne: new Map() }, ouvertures: [...OUV, ...a408.map((a) => O('408100', a[1]))], extournes: extournesOuverture({ an: AN, faits: fnp(a408), ouvertures: a408.map((a) => O('408100', a[1])), journauxOuverture: JO }), regles: REGLES });
  assert.equal(g([l]).dettes[0].sort, 'reglee');
  for (const d of [g([l, { ...l, montant: -1 }]), g([l], [], { journal_ok: false }), g([l], [], { montant: -M + 1 }), g([l], [], { date: `${AN}-01-20` }), g([l], [], { compte: 'CA' }), g([l], [], { journal_ok: undefined })]) { assert.equal(d.dettes[0].sort, 'non-reglee'); assert.ok(d.dettes[0].raison.includes(T.detail)); assert.equal(d.lignes.size, 0); }
  const h = L('CA', 2, `${AN}-04-20`, -9000), a = [['622600', 9000]], paie = [C(h, 'charge')]; assert.equal(g([l, h], a, {}, paie).dettes[0].sort, 'reglee'); assert.equal(g([l, h, { ...h, montant: -5 }], a, {}, paie).dettes[0].sort, 'a-departager');
  for (const x of [{ date: `${AN}-04-21` }, { regle: 'perso' }, { pcg: '622600' }]) assert.equal(g([l, h], a, {}, [C(h, 'charge', x)]).dettes[0].sort, 'a-departager'); // le journal mettrait cette ligne au compte d'attente
  assert.equal(g([l, { ...l }]).dettes[0].sort, 'reglee'); // imprimée deux fois à l'identique : une seule ligne
  const nue = dettesReglees({ an: AN, avant: lue([dette()]), banque: [l], classement: [C(l, 'inter')], verdicts: { ok: true, parLigne: new Map() }, ouvertures: null, extournes: { od: [], comptes: [] }, regles: REGLES }).dettes[0]; assert.ok(nue.raison.includes(T.ouverture_non_lue)); assert.ok(!nue.raison.includes(T.ouverture_sans));
});

test('garde-fous : le 408 au montant exact va à sa dette ; le paiement d\'une dette ne prouve pas un 408 ; une ligne réglée n\'est jamais remise en attente', () => {
  const m = monde({ dettes: [dette({ montant: 8000 }), F2(3000)], a408: [[HON, 3000], ['614000', 5000]], lignes: [['SG', JAN, -8000, 'inter'], ['SG', `${AN}-01-25`, -3000, 'inter']] }); assert.deepEqual(SORTS(m), ['reglee', 'a-departager']); // la plus grande n'aurait laissé aucun 408
  const g = monde({ dettes: [dette({ montant: 3000 }), F2(M)], a408: [[HON, M + 1000]], lignes: [['SG', JAN, -3000, 'inter'], ['SG', `${AN}-01-25`, -M, 'inter']] }); assert.deepEqual(SORTS(g), ['reglee', 'a-departager']); // sans montant égal : la plus grande d'abord
  // part d'un prélèvement de carte, candidate d'une dette non réglée : compte d'attente, comme une ligne entière
  const c = monde({ dettes: [dette({ paiement: null })], lignes: [['CA', `${AN}-02-10`, -M, 'charge', { id: 'CA|r|1#1', date_achat: `${AN}-02-01` }]] }), part = c.j.ecritures.find((x) => x.source === 'CA|r|1#1').lignes[1]; assert.equal(part.compte, ATT); assert.ok(part.raison.includes(T.non_reglee));
  const p = monde({ dettes: [dette(), F2(9000)], a408: [['622600', 9000]], lignes: [['SG', JAN, -M, 'inter'], ['SG', `${AN}-01-25`, -9000, 'charge']] }); assert.deepEqual(SORTS(p), ['reglee', 'a-departager']); assert.ok(!p.r.dettes[0].raison.includes(T.ecarte)); assert.ok(p.r.dettes[0].raison.includes(T.departager));
  const r = monde({ dettes: [dette(), F2(M, { paiement: null })], lignes: [['SG', JAN, -M, 'charge']] }); assert.deepEqual(SORTS(r), ['reglee', 'non-reglee']); assert.equal(r.contre(0).compte, FRS); assert.equal(r.r.attente.size, 0);
});

test('causes rangées : chaque ligne à prouver par une dette d\'avant porte sa cause, sans perdre celles d\'avant', () => {
  const codes = (m, i = 0) => { const c = m.contre(i); assert.equal(c.statut, 'a-prouver'); return (c.causes || []).map((x) => x.code); }, POSSIBLE = 'double-possible';
  assert.deepEqual(codes(monde()), ['ouverture-non-soldee']); assert.deepEqual(codes(monde({ a408: [[HON, M]] })), [POSSIBLE]); // réglée ; à départager
  const seule = [['CA', `${AN}-02-10`, -M, 'charge']], inter = [['CA', `${AN}-02-10`, -M, 'inter']];
  assert.deepEqual(codes(monde({ lignes: seule })), [POSSIBLE]); // non réglée : compte d'attente
  assert.deepEqual(codes(monde({ a408: [[HON, M]], lignes: inter })), ['controle-non-fait', POSSIBLE]); // garde son sort et sa cause
  for (const lignes of [seule, [['SG', JAN, -M, 'inter']]]) assert.deepEqual(codes(monde({ a408: [[HON, M]], lignes, odExtournes: [{ date: 'x', source: 'y', lignes: [] }] })), [POSSIBLE]); // extournes refusées
  assert.ok(codes(monde({ avant: listeDAvant({ calcul: 'x' }, true), lignes: seule })).includes('controle-non-fait')); // dettes non lues
});

test('pannes : liste illisible, « à recalculer » ou d\'avant ce lot : rien au 401, charges payées avant le 31 mars à prouver, comptées', () => {
  assert.equal(listeDAvant(null, true).etat, 'non-lue'); assert.equal(listeDAvant(undefined).etat, 'aucune'); assert.equal(listeDAvant({ calcul: 'x' }).etat, 'aucune'); // calcul absent : panne si l'année est tenue par l'appli
  for (const cases of [{ calcul: null }, { calcul: 'x' }, { calcul: 'x', dettes_fin: 'x' }, { calcul: 'x', dettes_fin: [{ ...dette(), montant: 1.5 }] }, { calcul: 'x', dettes_fin: [dette(), dette()] }, { calcul: null, dettes_fin: [dette()] }]) {
    const avant = listeDAvant(cases, true); assert.equal(avant.etat, 'non-lue');
    const m = monde({ avant, lignes: [['SG', JAN, -M, 'charge'], ['SG', `${AN}-04-01`, -M, 'charge'], ['SG', `${AN}-02-01`, -M, 'inter']] });
    assert.equal(m.contre(0).compte, '614000'); assert.equal(m.contre(0).statut, 'a-prouver'); assert.ok(m.contre(0).raison.includes(T.non_lues)); assert.ok(!String(m.contre(1).raison).includes(T.non_lues)); assert.equal(m.contre(2).compte, C467); assert.equal(m.solde(FRS), -M);
    assert.deepEqual(m.j.listes.dettes_avant, { etat: 'non-lue', non_lues: 1, dettes: [] });
  }
});

// ---------- branchement : passage du journal, base en mémoire ----------
const MAJ = '2031-12-31T01:00:00.000Z', S1 = 'a'.repeat(64), PRC = [FAIT('1', '213000', M), FAIT('1', FRS, -M)], JEUX = [L('SG', 1, JAN, -M), L('SG', 2, `${AN}-06-01`, -300)].map((l) => ({ ...l, releve: S1 }));
const SEULE = [{ ...L('SG', 1, `${N}-06-01`, -300), releve: S1 }];
async function jeu(faits, mot, an, valeur) { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, new Date('2026-01-02T01:00:00.000Z')), { jeu: cle, version_code: 'x' }]]); return cle; }
async function fec(faits, an, lignes, sha) {
  const doc = cleDoc(sha, 'fec-1');
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }], ...lignes.map((v, i) => [cleFait({ type: 'fec', sha, position: 10 + i, version: 'fec-1' }), { ...v, texte_sha: sha }])]);
  return jeu(faits, 'fec', an, { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: lignes.length, totaux: {}, docs_sans_fait: 0 });
}
async function base({ an = AN, dettes_cloture = null } = {}) {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits; const verdicts = [], ls = an === AN ? JEUX : SEULE;
  await depot.etatEcrire(`base-banque:${an}`, { maj: MAJ, lignes: [] }); await depot.etatEcrire(`base-liens:${an}`, { maj: MAJ, liens: [] }); await depot.etatEcrire(`base-verdicts:${an}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts });
  await jeu(faits, 'classement', an, { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts(verdicts), lignes: ls.map((l, i) => C(l, i ? 'charge' : 'inter')) });
  await jeu(faits, 'releves', an, { complet: true, comptes: [{ compte: 'sg-courant', banque: 'SG', solde_ouverture: 10000, solde_31_12: 10000 + ls.reduce((s, l) => s + l.montant, 0), releves: [{ doc: `doc:${S1}:releves-faits-v9`, du: `${an}-01-01`, au: `${an}-12-31`, ancien: 10000, nouveau: 10000 + ls.reduce((s, l) => s + l.montant, 0) }] }] });
  await fec(faits, an - 1, PRC.map((f) => ({ ...f, date: `${an - 1}-12-31` })), 'd'.repeat(64));
  if (dettes_cloture) {
    const cle = await fec(faits, an, PRC.map((f) => ({ ...f, date: `${an}-12-31` })), 'e'.repeat(64));
    await depot.etatEcrire(`base-liasse:${an}`, { an, version: VERSION_LIASSE, maj: MAJ, banque_maj: MAJ, fec_jeu: cle, cases: [], juge: null, juge_sha: null, prec_sha: null, accuse_sha: null, prets_sig: null, f2031_jeu: null, interets_courus: { an, statut: 'prouve', complet: true, od: [], total_lu: 0, prets: [], manquants: [], causes: [] },
      fin_lmnp: { sources_sha: await signatureFinLmnp({ fx: faits, an, precA: null }), acquisitions: { an, controle: [], raisons: [], gerants_sans_jeu: [], acquisitions: [{ source: 'fec' }] }, ouverture: { statut: 'lu-cabinet', compteurs: { ecarts: 0 } }, dettes_cloture } });
    const piece = { rang: 1, type: 'facture', theme: 'conciergerie', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'ZORGLUB', remarque: 'lessive', date: `${an}-12-30`, montant: M, devise: 'EUR', montant_verifie: true, montant_ocr: false };
    await depot.etatEcrire(`base-pieces:lmnp:${an}:f1`, { fichier: 'f1', nom: 'f1.pdf', pieces: [piece] }); await depot.etatEcrire(`base-pieces-index:lmnp:${an}`, { ids: ['f1'], nb: { f1: 1 }, maj: MAJ });
  }
  return { depot, faits, an };
}
const lancer = (b, o = {}) => rangerJournalLmnp(b.an, { premiereAnnee: 9999, depot: b.depot, faits: b.faits, banque: async () => ({ ok: true, lignes: b.an === AN ? JEUX : SEULE }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: { ...CFG, comptes: { SG: '512910' }, journaux: { SG: CFG.journaux.SG } }, biensConnus: [{ id: 'b1', nom: 'Bien', type: 'bien' }], ...o });
const lu = (b) => Promise.all(CLES(b.an).map((c) => b.depot.etatLire(c))), ranger = (b, dettes) => b.depot.etatEcrire(CLES(N)[2], { an: N, calcul: 'x', dettes_fin: dettes });
const contreDe = (j) => j.journal.ecritures.find((x) => String(x.source) === `SG|${S1}|1`).lignes.find((y) => !/^512/.test(y.compte));

test('cas 13 branché : la dette écrite en N est rangée avec ses cases, sous la même empreinte, sans nom de vendeur', async () => {
  const d = { cle: 'f1#1', vendeur: 'ZORGLUB', type: 'facture', date: `${N}-12-30`, bien: 'b1', montant: M, compte: '401', statut: 'prouvee-par-le-paiement', paiement: { ligne: 'x', compte: 'sg-courant', date: JAN } };
  const b = await base({ an: N, dettes_cloture: { an: N, statut: 'a-prouver', dettes: [d], a_part: [], annee_suivante: [], anterieures: { nb: 0, total: 0 }, comptes: [{ compte: '401', calcul: M, fec: 0 }] } });
  const r = await lancer(b), [j, , c] = await lu(b); assert.equal(r.ok, true); assert.equal(j.erreur, undefined); assert.equal(j.journal.balance[FRS].solde, -M - M); // ouverture et dette
  assert.deepEqual(c.dettes_fin, [dette()]); assert.equal(c.calcul, j.calcul); assert.equal('dettes_avant' in j.journal.listes, false); assert.equal('dettes_avant_sha' in j.sources, false);
  assert.equal(listeDAvant(c).etat, 'lue'); assert.equal((await lancer(b)).deja, true);
});

test('cas 1 et 14 branchés : 401 débité en N+1 ; liste changée : journal refait ; changée pendant le calcul : rien n\'est écrit', async () => {
  const b = await base(); await ranger(b, [dette()]); assert.equal((await lancer(b)).ok, true); const [j] = await lu(b); assert.equal(contreDe(j).compte, FRS); assert.equal(j.journal.listes.dettes_avant.dettes[0].sort, 'reglee'); assert.equal(j.sources.dettes_avant_sha, lue([dette()]).sha); assert.equal((await lancer(b)).deja, true);
  await ranger(b, []); assert.equal((await lancer(b)).deja, false); assert.equal(contreDe((await lu(b))[0]).compte, C467);
  const c = await base(); await ranger(c, [dette()]); assert.deepEqual(await lancer(c, { porte: () => ranger(c, []) }), { ok: false, code: 'entrees-changees' }); assert.deepEqual(await lu(c), [null, null, null]);
});

test('relecture : le règlement de la dette est retiré du 467 d\'un gérant, pas de celui des autres modules', async () => {
  const vus = [], modules = { ecrituresGerants: (e) => { vus.push(e.classement); return { od: [], familles: [], ecartees: [], attente: [] }; } };
  for (const d of [[dette()], []]) { const b = await base(); await ranger(b, d); await lancer(b, { modules }); }
  const [regle] = vus[0]; assert.deepEqual(vus[0].slice(1), vus.at(-1).slice(1)); assert.deepEqual([regle.type, regle.statut, regle.regle, regle.pcg, regle.dette], ['dette', 'classee', null, HON, true]); assert.equal(vus.at(-1)[0].type, 'intermediaire');
});

test('relecture : la dépense du compte rendu du gérant égale à la dette réglée reste au compte d\'attente : double compte possible', () => {
  const quoi = 'Assurance loyers impayés', lignes = [['recette', 0, 'Total période', 'credit'], ['depense', M, quoi, 'debit']].map(([classe, montant, libelle, sens], i) => ({ fait: `f${i}`, bien: 'le-havre', classe, sens, montant, libelle, date: null, controlee: true, periode: `${AN}-01` }));
  const u = { id: 'SG|r|1#0', compte: 'SG', date: JAN, montant: -M, bien: 'lehavre', statut: 'classee', journal_ok: true }, joue = (classement) => ecrituresGerants({ an: AN, comptes: LMNP.intermediaires, biensConnus: BIENS, biensQuotePart: [], jeux: { [GERANT]: { cle: 'j', valeur: { version_code: VERSION_GERANT, lignes, a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0 } } }, od: [], classement, banque: [], lignesAvecPiece: [], ouvertures: [], attente: ATT }).od.flatMap((o) => o.lignes).filter((l) => l.debit === M);
  const [seule] = joue([]), [avec] = joue([{ ...u, type: 'dette', regle: null, pcg: HON, dette: true }]); assert.match(seule.compte, /^6/); assert.equal(avec.compte, ATT); assert.match(avec.raison, /double compte/);
});

test('pannes branchées : lecture de la liste en échec = journal pas écrit ; aucun calcul de N = journal d\'avant', async () => {
  const b = await base(), vrai = b.depot.etatLire; b.depot.etatLire = async (k, ...y) => { if (k === CLES(N)[2]) throw new Error('coupure'); return vrai.call(b.depot, k, ...y); };
  assert.equal((await lancer(b)).ok, false); b.depot.etatLire = vrai; assert.deepEqual(await lu(b), [null, null, null]);
  await lancer(b); const [j] = await lu(b); assert.equal(contreDe(j).compte, C467); assert.equal('dettes_avant' in j.journal.listes, false); assert.ok(VERSIONS.includes(VERSION_DETTES_REGLEES));
  const jour = `${AN}-01-01`, o = { version: 'ouverture-suivante-test', exercice_clos: N, date: jour, statut: 'egal-depose', raisons: [], dits: [], lignes: [['213000', M, 0], [FRS, 0, M]].map(([c, debit, credit]) => ({ compte: c, date: jour, tiers: null, debit, credit })), compteurs: { lignes: 2 }, total_debit: M, total_credit: M }, v = { an: AN, exercice_clos: N, sources: {}, ouverture: o };
  await b.depot.etatEcrire(cleOuverture('LMNP', AN), { ...v, calcul: empreinteOuverture(v) });
  await lancer(b, { premiereAnnee: AN }); const [t] = await lu(b); assert.equal(t.journal.listes.dettes_avant.etat, 'non-lue'); // N tenu par l'appli : son absence est une panne
});
