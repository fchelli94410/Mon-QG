// Lot detail-408-ouverture-1 (étape 66d, morceau 1) : détail du 408 d'ouverture pris au grand livre cité, facture par facture.
// Un test au moins par cas et par panne de docs/lancements/LOT-detail-408-ouverture-1.json. Sociétés, tiers et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journalEntite, RAISON_AC_NON_RELIEE } from '../compta/faits/journal-entite.js';
import { annuler, detailGrandLivre, rattacher408, RAISON_AVOIR_AMBIGU, RAISON_AVOIR_ANNULE, RAISON_AVOIR_SEUL, RAISON_NON_RATTACHEE, RAISON_RESTE_408 } from '../compta/faits/rattacher-408.js';
import { reglementAmbigu } from '../compta/faits/ouverture-journal.js';
import { empreinteOuverture } from '../compta/preuves/ouverture-lue.js';
import { VERSION_OUVERTURE_ENTITE } from '../compta/preuves/ouverture-entite.js';
import { attenduDe, jugerForme } from '../compta/preuves/forme-journaux.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { cleDoc, cleFait, cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { journalDe } from '../compta/faits/journal.js';

const AN = 2030, N1 = `${AN - 1}-12-31`, N = `${AN}-12-31`;
const FNP = { compte: '408100', charge: '622600', fournisseur: '401000', type_doc: 'cab', aux_factures: 'FTRUC', alias: { TRUC: 'FTRUC' } };
const CFG = { attente: '471000', comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { fr: '401000' }, reprise: {}, ouverture: { code: 'AN', lib: 'A-nouveaux' }, od: { extourne: [], fnp: FNP },
  aux_libelle: { regles: ['fr'], alias: { TRUC: 'FTRUC' } }, reglements: { comptes: ['401000'], aux_obligatoire: ['401000'] } };
const O = (compte, solde, aux = null) => ({ compte, aux, auxLib: null, debit: Math.max(solde, 0), credit: Math.max(-solde, 0), statut: 'a-prouver', raison: 'repris (inventé)' });
/** écriture 408 du grand livre de N-1 */
const G = (credit, plus = {}) => ({ compte: '408100', date: N1, debit: 0, credit, libelle: 'FNP TRUC BILAN', refus: false, ...plus });
/** facture lue par programme : [H.T., clôture] par ligne, T.V.A. 20 % */
const f = (numero, date, ...lignes) => { const ht = lignes.reduce((s, l) => s + l[0], 0); return { numero, date: `${AN}-${date}`, taux: '20,00', ht, ttc: ht * 1.2, lignes: lignes.map(([h, cloture]) => ({ libelle: 'x', ht: h, cloture })) }; };
const fiche = (id, date, montant, plus = {}) => ({ id, type_doc: 'cab', fournisseur: 'TRUC', periode: String(AN - 1), date_piece: `${AN}-${date}`, montant_centimes: montant, source: 'contenu', ...plus });
const ouvrir = (...l) => [O('101300', -90000), O('512001', 90000 - l.reduce((s, x) => s + x.debit - x.credit, 0)), ...l];
/** 408 d'ouverture en une ligne sans tiers, détail au grand livre, factures */
const lancer = (/** @type {number[]} */ dues, /** @type {any[]} */ factures, /** @type {any} */ plus = {}, cfg = CFG) => {
  const total = dues.reduce((s, x) => s + x, 0);
  return journalEntite({ an: AN, cfg, classement: null, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, gl408: dues.map((m) => G(m)), ouverture: { lignes: ouvrir(O('408100', -total)) }, fac: factures.length ? { factures, a_prouver: [] } : null, ...plus });
};
const solde = (r, c) => (r.journal.balance[c] ? r.journal.balance[c].solde : 0);
/** [408 restant, charge, dette] */
const S = (r) => ['408100', '622600', '401000'].map((c) => solde(r, c));
const od = (r, s = '408-') => r.journal.ecritures.filter((x) => String(x.source).startsWith(s));
const dits = (r, re) => r.statuts.filter((s) => re.test(s.quoi));
const RIEN = /^408 d'ouverture$/;
/** lot entite-achat-paye-1 : jambe « à prouver » par la seule règle du paiement (aucune ligne de banque dans ces essais), pas par un doute */
const sansPaiement = (/** @type {any} */ y) => y.statut === 'a-prouver' && String(y.raison).startsWith(RAISON_AC_NON_RELIEE);

test('grand livre à deux crédits au 31/12 : détail trouvé, plus de « fournisseur non reconnu », aucune écriture sans facture', () => {
  const r = lancer([900, 600], []);
  assert.equal(dits(r, RIEN).length, 0); assert.deepEqual(S(r), [-1500, 0, 0]);
  assert.deepEqual(dits(r, /^408 FTRUC/).map((s) => [s.cas, s.statut, s.raison]), [['4', 'a-prouver', RAISON_RESTE_408], ['4', 'a-prouver', RAISON_RESTE_408]]);
  const sans = lancer([900, 600], [], { gl408: undefined });
  assert.equal(dits(sans, RIEN).length, 1); assert.match(dits(sans, RIEN)[0].raison, /fournisseur non reconnu/);
});

test('deux factures, deux lignes : une écriture par facture à sa date, tiers de l\'à-nouveau au 408, tout « à prouver »', () => {
  const r = lancer([900, 600], [f('A', '03-01', [500, N1]), f('B', '09-01', [750, N1])]);
  assert.deepEqual(S(r), [0, 0, -1500]);
  assert.deepEqual(od(r).map((x) => [x.date, x.journal, x.piece]), [[`${AN}-03-01`, 'AC', `A-${AN - 1}`], [`${AN}-09-01`, 'AC', `B-${AN - 1}`]]);
  assert.ok(od(r).every((x) => x.lignes.every((y) => y.statut === 'a-prouver')));
  assert.deepEqual(od(r)[0].lignes.map((y) => [y.compte, y.aux || null, y.debit, y.credit]), [['408100', null, 600, 0], ['401000', 'FTRUC', 0, 600]]);
  assert.equal(r.journal.controles.equilibre, true); assert.ok(!r.statuts.some((s) => s.statut === 'prouve' && /^408/.test(s.quoi)));
});

test('ordre des égalités : total, une contre une, une contre plusieurs, plusieurs contre une ; au-delà de 10, égalités simples', () => {
  const R = (l, g) => rattacher408(l.map((m, i) => ({ id: `l${i}`, montant: m })), g.map((m, i) => ({ id: `f${i}`, date: `d${i}`, montant: m })));
  assert.deepEqual(R([900, 600], [700, 800]), { parts: [{ id: 'f0', solde: 700, charge: 0 }, { id: 'f1', solde: 800, charge: 0 }], pasEcrites: [], restes: [] });
  assert.deepEqual(R([900, 600], [600]), { parts: [{ id: 'f0', solde: 600, charge: 0 }], pasEcrites: [], restes: [{ id: 'l0', montant: 900 }] });
  assert.deepEqual(R([900, 600, 50], [1500]).restes, [{ id: 'l2', montant: 50 }]);
  assert.deepEqual(R([900, 600], [400, 500]).restes, [{ id: 'l1', montant: 600 }]);
  assert.deepEqual(rattacher408([{ id: 'a', montant: 500 }], [{ id: 'x', date: '2', montant: 400 }, { id: 'y', date: '1', montant: 300 }]).parts, [{ id: 'y', solde: 300, charge: 0 }, { id: 'x', solde: 200, charge: 200 }], 'ordre des dates');
  assert.deepEqual(R([100, 200, 300, 700], [1000]).restes.map((x) => x.montant), [100, 200], 'plus petit groupe');
  const onze = Array.from({ length: 11 }, (_, i) => 1000 + i);
  assert.deepEqual(R(onze, [2001]), { parts: [], pasEcrites: ['f0'], restes: R(onze, []).restes }, '11 lignes : somme de deux pas cherchée');
  assert.equal(R(onze.slice(1), [2003]).parts.length, 1, '10 lignes : cherchée'); assert.equal(R(onze, [1004]).parts.length, 1);
});

test('en cours d\'année : la seule facture arrivée ne solde que sa ligne ; égales, une seule des deux', () => {
  assert.deepEqual(S(lancer([900, 600], [f('A', '03-01', [500, N1])])), [-900, 0, -600]);
  assert.deepEqual(S(lancer([600, 600], [f('A', '03-01', [500, N1])])), [-600, 0, -600]);
});

test('facture d\'un autre montant : pas écrite, raison juste, montant retenu, 408 intact', () => {
  const r = lancer([900, 600], [f('A', '03-01', [1000, N1])]);
  assert.deepEqual(S(r), [-1500, 0, 0]);
  const [s] = dits(r, /^facture A/); assert.equal(s.statut, 'a-prouver'); assert.equal(s.raison, RAISON_NON_RATTACHEE); assert.doesNotMatch(s.raison, /sans fournisseur/);
  for (const c of ['408100', '622600', '401000']) assert.ok(s.comptes.includes(c));
  assert.deepEqual(S(lancer([900, 600], [f('A', '03-01', [2000, N1])])), [-1500, 0, 0], 'plus grande que les deux lignes : l\'autre facture peut encore arriver');
});

test('une facture pour les deux lignes ; acompte et solde d\'une ligne ; provision trop faible, trop forte ; facture en plus', () => {
  assert.deepEqual(S(lancer([900, 600], [f('A', '03-01', [1250, N1])])), [0, 0, -1500]);
  assert.deepEqual(S(lancer([900, 600], [f('A', '03-01', [300, N1]), f('B', '04-01', [450, N1])])), [-600, 0, -900], 'jamais de charge négative');
  assert.deepEqual(S(lancer([900], [f('A', '03-01', [1000, N1])])), [0, 300, -1200]);
  const r = lancer([900], [f('A', '03-01', [500, N1])]); assert.deepEqual(S(r), [-300, 0, -600]); assert.equal(dits(r, /^408 FTRUC/).at(-1).raison, RAISON_RESTE_408);
  const plus = lancer([900, 600], [f('A', '03-01', [500, N1]), f('B', '04-01', [750, N1]), f('C', '05-01', [1000, N1])]);
  assert.deepEqual(S(plus), [0, 1200, -2700], 'tout le surplus en charge');
  const seule = dits(plus, /^408 FTRUC/).filter((s) => s.cas === '2-sans-408'); assert.equal(seule.length, 1); assert.match(seule[0].raison, /charge non provisionnée/);
});

test('deux lignes sans égalité : autant de factures et total au moins égal = soldé ; total plus petit = rien d\'écrit', () => {
  assert.deepEqual(S(lancer([900, 600], [f('A', '03-01', [600, N1]), f('B', '04-01', [800, N1])])), [0, 180, -1680]);
  const r = lancer([900, 600], [f('A', '03-01', [210, N1]), f('B', '04-01', [300, N1])]);
  assert.deepEqual(S(r), [-1500, 0, 0]); assert.equal(dits(r, /^facture /).length, 2);
});

test('détail refusé : fournisseur inconnu, somme différente, débit au 31/12, autre compte, plusieurs lignes, écriture illisible', () => {
  const g = (gl408) => lancer([900, 600], [f('A', '03-01', [500, N1])], { gl408 });
  for (const [quoi, l] of Object.entries({ inconnu: [G(900), G(600, { libelle: 'FRAIS GREFFE' })], somme: [G(900)], debit: [G(900), G(600), G(0, { debit: 0 }), G(0, { debit: 5 })], compte: [G(900), G(600, { compte: '408600' })],
    refus: [G(900), G(600), G(7, { refus: true, date: `${AN - 1}-05-02` })], date: [G(900), G(600), G(7, { date: null })], montant: [G(900), G(600), G(null, { date: `${AN - 1}-05-02` })], vide: [] })) {
    const r = g(l); assert.equal(dits(r, RIEN).length, 1, quoi); assert.deepEqual(S(r), [-1500, 0, 0], quoi);
    assert.match(dits(r, /^facture A/)[0].raison, /peut-être déjà/, quoi);
  }
  for (const l of [[O('408100', -900), O('408600', -600)], [O('408100', -900, 'TRUC'), O('408100', -600, 'AUTRE')]]) assert.equal(dits(lancer([900, 600], [], { ouverture: { lignes: ouvrir(...l) } }), RIEN).length, 1);
});

test('raison dite : la vraie cause du détail absent', () => {
  const dit = (gl408, l = ouvrir(O('408100', -1500))) => dits(lancer([900, 600], [], { gl408, ouverture: { lignes: l } }), RIEN)[0].raison;
  assert.match(dit(null), /plusieurs grands livres/); assert.match(dit([]), /aucune écriture du 408/); assert.match(dit([G(900), G(600, { refus: true })]), /illisible/); assert.match(dit([G(900), G(600, { libelle: 'X' })]), /non reconnu au grand livre/);
  assert.match(dit([G(900)]), /différents du solde/); assert.match(dit([G(900), G(600)], ouvrir(O('408600', -1500))), /autre numéro de compte/); assert.match(dit([G(900), G(600, { debit: null })]), /illisible/);
});

test('à-nouveaux et extournes de N-1 : jamais comptés ; numéro du cabinet traduit par la table de reprise', () => {
  const avant = [G(400, { date: `${AN - 1}-01-01` }), G(0, { date: `${AN - 1}-01-01`, debit: 400 })];
  assert.deepEqual(S(lancer([900, 600], [f('A', '03-01', [500, N1])], { gl408: [...avant, G(900), G(600)] })), [-900, 0, -600]);
  const d = { compte: '408100', reprise: {}, an: AN, fournisseurDe: () => 'X' }; assert.equal(detailGrandLivre([G(900, { debit: 5 })], d), null, 'débit au 31/12'); assert.equal(detailGrandLivre([G(900)], d)?.length, 1);
  const o = { compte: '408100', reprise: { 408000: '408100' }, an: AN, fournisseurDe: () => 'X' };
  assert.equal(detailGrandLivre([G(900, { compte: '408000' })], o)?.length, 1); assert.equal(detailGrandLivre([G(900, { compte: '408000' })], { ...o, reprise: {} }), null);
});

test('ouverture au tiers reconnu, ou FEC de N-1 sûr : avant le grand livre ; même règle de rattachement', () => {
  const autre = [G(1000), G(500)], fac = { factures: [f('A', '03-01', [500, N1])], a_prouver: [] };
  const tiers = lancer([], [], { fac, gl408: autre, ouverture: { lignes: ouvrir(O('408100', -1500, 'TRUC')) } });
  assert.deepEqual(S(tiers), [-900, 0, -600]); assert.equal(od(tiers)[0].lignes[0].aux, 'TRUC');
  const F = (c) => ({ compte_fec: '408100', date: N1, libelle_imprime: 'FNP TRUC', champs: { debit: 0, credit: c } });
  assert.deepEqual(S(lancer([], [], { fac, gl408: autre, fec: [F(900), F(600)], ouverture: { lignes: ouvrir(O('408100', -1500)) } })), [-900, 0, -600]);
});

test('fiches lues par une IA : même règle ; montant nul ou négatif jamais rattaché ; pas écrite = dite', () => {
  const r = lancer([900, 600], [], { fiches: [fiche('x', '03-01', 600), fiche('y', '04-01', 0), fiche('z', '05-01', -600), fiche('w', '06-01', 777)] });
  assert.equal(dits(r, /^facture /).length, 4, 'l\'avoir de 600 annule x ; y, w pas écrites'); assert.deepEqual(S(r), [-1500, 0, 0]);
  const z = lancer([900], [], { fiches: [fiche('y', '04-01', 0)] }); assert.deepEqual(S(z), [-900, 0, 0]); assert.match(dits(z, /^facture y/)[0].raison, /nul ou négatif/);
  const s = lancer([900, 600], [], { fiches: [fiche('x', '03-01', 600), fiche('w', '06-01', 777)] });
  assert.deepEqual(S(s), [-1500 + 1377, 0, -1377], 'une ligne restante : 408 débité du seul montant'); assert.ok(od(s).every((x) => x.lignes.every((y) => y.statut === 'a-prouver' && /IA/.test(y.raison))));
});

test('facture mêlée : part de N-1 au 408, reste en charge « à prouver », 401 = T.T.C. ; part non rattachable = rien du tout', () => {
  const r = lancer([900, 600], [f('A', '03-01', [500, N1], [1000, null])]);
  assert.deepEqual(S(r), [-900, 1200, -1800]); assert.ok(od(r, 'fac-A').every((x) => x.lignes.every((y) => y.statut === 'a-prouver')));
  const mel = lancer([900, 600], [f('A', '03-01', [500, N1], [1000, N])]); assert.ok(od(mel, 'fac-A')[0].lignes.every((y) => y.statut === 'a-prouver'), 'partage calculé');
  const non = lancer([900, 600], [f('A', '03-01', [1000, N1], [1000, N])]); assert.deepEqual(S(non), [-1500, 0, 0]); assert.equal(od(non, 'fac-').length, 0);
});

test('un centime d\'arrondi vaut égalité, au débit ou au crédit de la charge ; deux centimes, non', () => {
  assert.deepEqual(S(lancer([899, 600], [f('A', '03-01', [1250, N1])])), [0, 1, -1500]);
  assert.deepEqual(S(lancer([901, 600], [f('A', '03-01', [1250, N1])])), [0, -1, -1500]);
  assert.deepEqual(S(lancer([902, 600], [f('A', '03-01', [1250, N1])])), [-1502, 0, 0]);
  const p = rattacher408([{ id: 'a', montant: 599 }, { id: 'b', montant: 600 }], [{ id: 'f', date: 'd', montant: 600 }]); assert.deepEqual(p.restes, [{ id: 'a', montant: 599 }], 'égalité exacte d\'abord');
});

test('avoir du même montant : facture et avoir pas écrits, la facture refaite suit la règle ; avec ou sans clôture citée', () => {
  for (const c of [N1, null]) {
    const r = lancer([900, 600], [f('A', '03-01', [500, N1]), f('AV', '03-15', [-500, c]), f('B', '04-01', [500, N1])]);
    assert.deepEqual(S(r), [-900, 0, -600]); assert.equal(dits(r, /^facture /).filter((s) => s.raison === RAISON_AVOIR_ANNULE).length, 2);
  }
  assert.deepEqual(annuler([{ id: 'x', ttc: 5, date: 'a' }], [{ id: 'y', ttc: -4, date: 'b' }]).avoirs.length, 1);
  // l'avoir d'une facture de l'exercice n'annule pas celle de la clôture d'avant ; sans clôture imprimée, le doute vaut pour les deux
  const C = f('C', '03-02', [500, N]), av = (c) => lancer([900, 600], [f('A', '03-01', [500, N1]), C, f('AV', '03-15', [-500, c])]);
  const n = av(N); assert.deepEqual(S(n), [-900, 600, -1200]); assert.match(dits(n, /^facture AV$/)[0].raison, /avoir citant une clôture/);
  assert.ok(od(n, 'fac-C')[0].lignes.every((y) => y.statut === 'a-prouver'), 'avoir de N pas écrit : C n\'est plus prouvée');
  const d = av(null); assert.deepEqual(S(d), [-1500, 600, -600]); assert.ok(od(d, 'fac-C')[0].lignes.every((y) => y.statut === 'a-prouver'));
  assert.ok(od(av(N1), 'fac-C')[0].lignes.every(sansPaiement), 'clôture d\'avant imprimée : aucun doute sur C');
});

test('avoir recopiant à l\'inverse une facture mêlée : il l\'annule ; la facture refaite solde la ligne', () => {
  const A = f('A', '03-01', [500, N1], [500, N]), B = f('B', '04-01', [500, N1], [500, N]);
  for (const c of [[[-500, N1], [-500, N]], [[-1000, null]], [[-500, N1], [-500, null]]]) {
    const AV = f('AV', '03-15', ...c); assert.deepEqual(S(lancer([600], [A, AV])), [-600, 0, 0]); assert.deepEqual(S(lancer([600], [A, AV, B])), [0, 600, -1200]);
  }
});

test('avoir en attente du même montant qu\'une facture de l\'exercice : elle n\'est plus prouvée ; avoir écrit : elle le reste', () => {
  const C = f('C', '02-01', [500, N]), AV = f('AV', '05-01', [-500, null]), st = (r) => new Set(od(r, 'fac-C')[0].lignes.map((y) => y.statut));
  assert.deepEqual(st(lancer([900, 600], [f('A', '03-01', [1000, N1]), C, AV])), new Set(['a-prouver'])); assert.ok(od(lancer([900], [f('A', '03-01', [750, N1]), C, AV]), 'fac-C')[0].lignes.every(sansPaiement));
});

test('avoirs dans tous les ordres ; plus de 10 lignes ; raison de la part de l\'exercice', () => {
  const x = (id, date, ttc, montant) => ({ id, date, ttc, montant }), F = [x('A', '1', 5, 5), x('B', '2', 5, 5)], V = [x('V', '4', -5, -5), x('U', '3', -5, -5), x('W', '5', -5, -5)];
  for (const v of [V, [...V].reverse()]) assert.deepEqual(annuler(F, v).avoirs.map((y) => y.id), ['W']);
  const dix = Array.from({ length: 11 }, () => ({ compte: '401000', aux: 'F', montant: 10 }));
  assert.equal(reglementAmbigu([], [], '401000', 'F', 105, dix), true); assert.equal(reglementAmbigu([], [], '401000', 'F', 111, dix), false); assert.equal(reglementAmbigu([], [], '401000', 'F', 105, dix.slice(1)), false);
  const r = lancer([900, 600], [f('A', '03-01', [500, N1], [1000, null])]); assert.ok(od(r, 'fac-A')[0].lignes.every((y) => /prorata/.test(y.raison)));
});

test('avoir et plusieurs factures du même T.T.C. : même résultat dans tous les ordres ; parts différentes = aucune écrite', () => {
  const A = f('A', '03-01', [500, N1]), B = f('B', '04-01', [250, N1], [250, N]), av = f('AV', '05-01', [-500, null]);
  for (const l of [[A, B, av], [B, A, av], [av, B, A]]) { const r = lancer([600], l); assert.deepEqual(S(r), [-600, 0, 0]); assert.equal(dits(r, /^facture /).filter((s) => s.raison === RAISON_AVOIR_AMBIGU).length, 3); }
  assert.deepEqual(S(lancer([600], [A, B, av, f('AW', '06-01', [-100, null])])), [-600, 0, 0], 'autre avoir : attend aussi');
  const pareil = [A, f('B', '04-01', [500, N1]), av]; for (const l of [pareil, [...pareil].reverse()]) assert.equal(od(lancer([900, 600], l))[0].date, `${AN}-04-01`, 'la plus ancienne est annulée');
});

test('sans fournisseur réglé : rien d\'écrit ; avoir de N+1 : hors de l\'exercice ; facture aux signes mêlés : l\'avoir attend', () => {
  const { aux_factures: _, ...fnp } = FNP; assert.deepEqual(S(lancer([900], [f('A', '03-01', [750, N1])], {}, /** @type {any} */ ({ ...CFG, od: { ...CFG.od, fnp } }))), [-900, 0, 0]);
  assert.deepEqual(S(lancer([600], [f('A', '03-01', [500, N1]), { ...f('AV', '03-01', [-500, null]), date: `${AN + 1}-01-15` }])), [0, 0, -600]);
  assert.deepEqual(S(lancer([600], [f('A', '03-01', [500, N1], [-100, N1]), f('AV', '05-01', [-100, null])])), [-600, 0, 0]);
});

test('avoir d\'un autre montant : pas écrit tant qu\'une facture de la clôture d\'avant ne l\'est pas ; sinon écrit « à prouver »', () => {
  const av = f('AV', '05-01', [-100, null]);
  const r = lancer([900, 600], [f('A', '03-01', [1000, N1]), av]); assert.deepEqual(S(r), [-1500, 0, 0]); assert.equal(dits(r, /^facture AV$/)[0].raison, RAISON_AVOIR_SEUL);
  const e = lancer([900, 600], [f('A', '03-01', [500, N1]), av]); assert.deepEqual(S(e), [-900, -120, -480]); assert.ok(od(e, 'fac-AV')[0].lignes.every((y) => y.statut === 'a-prouver'));
  const sans = lancer([900, 600], [f('A', '03-01', [500, N1]), av], { gl408: null }); assert.deepEqual(S(sans), [-1500, 0, 0]);
  const refusee = lancer([900, 600], [f('A', '03-01', [500, N1], [100, `${AN - 2}-12-31`]), av]); assert.deepEqual(S(refusee), [-1500, 0, 0], 'facture citant la clôture d\'avant refusée');
  assert.deepEqual(S(lancer([900], [f('A', '03-01', [500, N1]), f('AW', '03-02', [-500, N1]), av])), [-900, 0, 0], 'facture annulée : pas écrite non plus');
  assert.deepEqual(S(lancer([600], [], { fac: { factures: [f('A', '03-01', [500, N1]), av], a_prouver: ['une facture illisible'] } })), [0, 0, -600], 'facture illisible : l\'avoir attend');
  assert.match(dits(lancer([900, 600], [f('AV', '05-01', [-100, N1])]), /^facture AV$/)[0].raison, /avoir citant une clôture/);
});

test('paiement en banque : jamais relié à la facture du 408, ni à une facture prouvée si une ligne du 408 est au moins aussi grande', () => {
  const colonnes = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
  const paye = (dues, m, fac, plus = {}) => { const r = lancer(dues, fac, { classement: { colonnes, compteurs: { lignes: 1 }, lignes: [['l1', 'b', `${AN}-10-01`, -m, 'VIR TRUC', 'fr', null, null, 'a-prouver', 'r', null]] }, ...plus }); return { r, y: r.journal.ecritures.find((x) => x.source === 'l1').lignes[1] }; };
  const a = paye([900, 600], 600, [f('A', '03-01', [500, N1])]); assert.equal(a.y.statut, 'a-prouver'); assert.equal(a.y.compte, '401000'); assert.deepEqual(S(a.r), [-900, 0, 0]);
  const c = f('C', '09-01', [500, N]);
  assert.match(paye([900, 700], 600, [c]).y.raison, /autre dette possible/); assert.match(paye([600, 400], 600, [c]).y.raison, /autre dette possible/); assert.equal(paye([599, 400], 600, [c]).y.statut, 'reliee'); assert.match(paye([350, 250, 100], 600, [c]).y.raison, /autre dette possible/, 'une facture peut couvrir deux lignes');
  assert.match(paye([900, 700], 600, [c, f('A', '03-01', [500, N1]), f('AV', '03-02', [-500, N1])]).y.raison, /autre dette possible/);
  assert.match(paye([100], 600, [c, f('A', '03-01', [500, N1]), f('AV', '03-02', [-500, N1])]).y.raison, /autre dette possible/, 'facture annulée du même montant');
  assert.match(paye([900, 700], 600, [c], { gl408: null }).y.raison, /autre dette possible/, 'sans détail : la ligne de l\'ouverture');
  assert.match(paye([500, 400], 600, [c, f('A', '03-01', [500, N1])]).y.raison, /autre dette possible/, 'facture retenue du même montant');
});

test('facture de N+1 citant N-1, ou de N citant N-2, ou datée de N-1 : pas écrite, 408 intact', () => {
  const tard = { ...f('A', '03-01', [500, N1]), date: `${AN + 1}-02-01` }, vieille = f('A', '03-01', [500, `${AN - 2}-12-31`]), avant = { ...f('A', '03-01', [500, N1]), date: `${AN - 1}-11-01` };
  for (const x of [tard, vieille, avant]) assert.deepEqual(S(lancer([900, 600], [x])), [-1500, 0, 0]);
  assert.equal(dits(lancer([900, 600], [tard]), /^facture A$/).length, 1); assert.equal(dits(lancer([900, 600], [vieille]), /^facture A$/).length, 1);
  assert.deepEqual(S(lancer([900], [{ ...f('A', '03-01', [500, N]), date: `${AN + 1}-02-01` }]))[1], 600, 'provision de N : règle d\'avant');
});

test('toutes les factures arrivées : mêmes totaux dans les deux ordres ; ouverture sans 408 et société sans réglage : rien ne change', () => {
  const l = [f('A', '03-01', [500, N1]), f('B', '04-01', [800, N1])];
  assert.deepEqual(S(lancer([900, 600], l)), S(lancer([900, 600], [...l].reverse())));
  const sans = lancer([], [f('A', '03-01', [500, N1])], { gl408: null, ouverture: { lignes: ouvrir() } }); assert.deepEqual(S(sans), [0, 600, -600]);
  const { fnp: _, ...autres } = CFG.od, r = lancer([900, 600], [f('A', '03-01', [500, N1])], {}, /** @type {any} */ ({ ...CFG, od: autres }));
  assert.deepEqual(S(r), [-1500, 0, 0]); assert.equal(dits(r, /408/).length, 0);
});

test('ouverture par le FEC : regles408 d\'avant, le grand livre reçu ne change rien', () => {
  const fec = [900, 600].map((c) => ({ compte_fec: '408100', date: N1, libelle_imprime: 'FNP TRUC', champs: { debit: 0, credit: c } }));
  fec.push({ compte_fec: '512001', date: N1, libelle_imprime: 'x', champs: { debit: 1500, credit: 0 } });
  const e = { ouverture: undefined, fec }, fac = [f('A', '03-01', [500, N1])];
  assert.deepEqual(lancer([900, 600], fac, e), lancer([900, 600], fac, { ...e, gl408: null })); assert.deepEqual(S(lancer([900, 600], fac, e)), [0, -900, -600]);
});

// --- serveur : le grand livre cité par l'ouverture ---
const CONFIG = JSON.parse(readFileSync('config/journal-entites.json', 'utf8')), ALIAS = Object.keys(CONFIG.entites.CHELSY.od.fnp.alias)[0], SHA = 'a'.repeat(64), T = 'b'.repeat(64), V = 'gl-entite-v4', DOC = cleDoc(SHA, V);
const ecr = (rang, credit, plus = {}, version = V) => [cleFait({ type: 'gl', sha: SHA, page: 1, rang, version }), { reference: '408100', date: '2025-12-31', libelle_imprime: `FNP ${ALIAS} ${rang}`, texte_sha: T, ...plus, champs: { etiquette: 'ecriture', debit: 0, credit, ...(plus.champs || {}) } }];
const JEU = { docs: [DOC], version_code: V }, GL = cleJeu('gl-chelsy', 2025, JEU);
const serveur = async (/** @type {any} */ { an = 2026, entite = 'CHELSY', gl = GL, faits: plus = [ecr(1, 900), ecr(2, 600)], doc = true, jeu = true, valeur = JEU, sans408 = false, panne = false } = {}) => {
  const e = entite.toLowerCase(), faits = creerFaits(stockageMemoire()), m = new Date('2026-01-01T00:00:00Z'), CL = { colonnes: ['id'], compteurs: { lignes: 0 }, lignes: [] }, k = cleJeu(`classement-${e}`, an, CL);
  await faits.ajouter([[k, CL], [cleFin(`classement-${e}`, an, m), { jeu: k }], ...(jeu ? [[cleJeu('gl-chelsy', 2025, valeur), valeur]] : []), ...(doc ? [[DOC, { nom: 'x', sources: [], modifie: null, pages: 1, origine: 'texte', version_code: V, texte_sha: T }]] : []), ...plus]);
  const lignes = [['101300', -90000], ['512000', 88500 + (sans408 ? 1500 : 3000)], ...(sans408 ? [] : [['408100', -1500]])].map(([compte, s]) => ({ compte: String(compte), tiers: null, debit: Math.max(Number(s), 0), credit: Math.max(-Number(s), 0), date: `${an}-01-01` })); // inventé
  const total = lignes.reduce((s, l) => s + l.debit, 0), v = { an, exercice_clos: an - 1, maj: 'x', entite, sources: gl ? { gl } : {}, ouverture: { version: VERSION_OUVERTURE_ENTITE, exercice_clos: an - 1, date: `${an}-01-01`, statut: 'repris-egal', raisons: [], dits: [], lignes, total_debit: total, total_credit: total, compteurs: { lignes: lignes.length } } };
  /** @type {string[]} */ const lues = [];
  const vu = { ...faits, lire: async (/** @type {string[]} */ c) => { lues.push(...c); return faits.lire(c); }, faitsDuDoc: async (/** @type {any[]} */ ...a) => { if (panne) throw new Error('saturé'); return faits.faitsDuDoc(...a); } };
  const r = await rangerJournalEntite(an, entite, { faits: vu, base: async () => [], maintenant: m, lireCle: async () => ({ ...v, calcul: empreinteOuverture(v) }) }).catch((x) => ({ ok: false, erreur: x.message }));
  const j = await faits.jeuActif(`journal-${e}`, an);
  return { r, j: j && j.valeur, lues };
};
const detaille = (x) => !x.j.statuts.some((s) => RIEN.test(s.quoi));

test('serveur : lit le grand livre cité par sa clé exacte, une seule version du lecteur ; le cite ; forme publique acceptée', async () => {
  const a = await serveur({ faits: [ecr(1, 900), ecr(2, 600), ecr(1, 900, {}, 'gl-entite-v3'), ecr(3, 5, { reference: '401000', champs: { refus: 'x' } })] });
  assert.equal(a.r.ok, true); assert.ok(detaille(a)); assert.equal(a.j.sources.gl_ouverture, GL); assert.ok(a.lues.includes(GL));
  const forme = jugerForme(a.j, 'societe', { ...attenduDe('CHELSY', 2026, CONFIG), a_jour: true }); assert.deepEqual(forme.inconnus.filter((x) => x.startsWith('.sources')), []);
});

test('serveur : clé absente, d\'une autre société, d\'une autre année ; aucun 408 ; société sans réglage ; 2025 : rien de lu, champ absent', async () => {
  for (const gl of [null, GL.replace('chelsy', 'fci'), GL.replace('2025', '2024')]) { const x = await serveur({ gl }); assert.ok(!detaille(x)); assert.match(x.j.statuts.find((s) => RIEN.test(s.quoi)).raison, /fournisseur non reconnu/); assert.ok(!('gl_ouverture' in x.j.sources)); assert.ok(!x.lues.some((c) => c.startsWith('jeu:gl-'))); }
  const fci = /** @type {any} */ (journalDe('FCI')), tva = fci.fnp_tva; delete fci.fnp_tva; // société sans aucun réglage du 408 ; avec : tests/fnp-tva-1.test.js
  try {
    for (const o of [{ sans408: true }, { entite: 'FCI', gl: GL.replace('chelsy', 'fci') }, { an: 2025 }]) { const x = await serveur(o); assert.equal(x.r.ok, true); assert.ok(!('gl_ouverture' in x.j.sources)); assert.ok(!x.lues.some((c) => /^(jeu:gl-|doc:)/.test(c))); }
  } finally { fci.fnp_tva = tva; }
});

test('serveur, pannes : jeu ou document absent, autre texte, écriture refusée (même sans compte lu) = aucun détail ; base saturée = rien de rangé', async () => {
  for (const o of [{ jeu: false }, { doc: false }, { faits: [ecr(1, 900), ecr(2, 600, { texte_sha: 'c'.repeat(64) })] }, { faits: [ecr(1, 900), ecr(2, 600), ecr(3, 1, { date: '2025-05-02', champs: { refus: 'x' } })] }, { faits: [ecr(1, 900), ecr(2, 600), ecr(3, 1, { reference: null, date: null, champs: { refus: 'x' } })] }]) {
    const x = await serveur(o); assert.equal(x.r.ok, true, JSON.stringify(o)); assert.ok(!detaille(x), JSON.stringify(o)); assert.equal(x.j.sources.gl_ouverture, GL);
  }
  const R = Object.entries(CONFIG.entites.CHELSY.reprise).find(([, v]) => String(v).startsWith('408')); assert.equal(R, undefined, 'aucun 408 traduit aujourd\'hui : à essayer ici s\'il en vient un');
  const deux = { docs: [DOC, cleDoc('d'.repeat(64), V)], version_code: V }, m = await serveur({ valeur: deux, gl: cleJeu('gl-chelsy', 2025, deux) }); assert.ok(!detaille(m), 'un document sur deux : jamais une liste partielle');
  const D2 = cleDoc('d'.repeat(64), V), d = await serveur({ valeur: deux, gl: cleJeu('gl-chelsy', 2025, deux), faits: [ecr(1, 900), ecr(2, 600), [D2, { nom: 'y', sources: [], modifie: null, pages: 1, origine: 'texte', version_code: V, texte_sha: 'b'.repeat(64) }]] });
  assert.ok(!detaille(d), 'deux documents présents : aucun ne fait foi'); assert.match(d.j.statuts.find((/** @type {any} */ s) => RIEN.test(s.quoi)).raison, /plusieurs grands livres/); assert.ok(!d.lues.some((/** @type {string} */ c) => c.startsWith('doc:')));
  const p = await serveur({ panne: true }); assert.equal(p.r.ok, false); assert.equal(p.j, null);
});

// Lot FCI-71j : date de pièce du 408 rattaché = date de la facture lue par programme ; fiches IA = pièce à relier (lecture-ia)
test('71j-5 : 408 de l\'ouverture rangée : facture lue = date de pièce ; fiche IA = pieceManque lecture-ia sans identifiant de fiche', () => {
  const r = lancer([900, 600], [f('A', '03-01', [500, N1]), f('B', '09-01', [750, N1])]);
  assert.deepEqual(od(r).map((x) => [x.pieceDate, x.pieceManque || null]), [[`${AN}-03-01`, null], [`${AN}-09-01`, null]]);
  const ia = lancer([600], [], { fiches: [fiche('x', '03-01', 600)] });
  assert.ok(od(ia).length > 0);
  for (const x of od(ia)) { assert.ok(!x.pieceDate); assert.equal(x.pieceManque.cas, 'lecture-ia'); assert.equal(x.pieceManque.papier, 'facture du fournisseur (fiche remplie par IA, non relue par programme)'); }
});

test('71j-9 : 408 de l\'ouverture rangée : un numéro de facture porté deux fois au jeu des factures = aucune date de pièce', () => {
  for (const autre of [f('A', '04-01', [-100]), f('A', '04-01', [100])]) { // inventé : même numéro, avoir ou facture sans clôture
    const r = lancer([900], [f('A', '03-01', [750, N1]), autre]);
    assert.ok(od(r).length > 0, 'une écriture 408 reste');
    assert.ok(od(r).every((x) => !x.pieceDate), 'numéro porté deux fois : aucune date');
  }
  const d = lancer([900, 600], [f('A', '03-01', [500, N1]), f('A', '09-01', [750, N1])]);
  assert.ok(od(d).length > 0 && od(d).every((x) => !x.pieceDate), 'deux factures A : aucune date');
});
