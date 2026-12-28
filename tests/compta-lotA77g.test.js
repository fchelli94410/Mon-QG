// Lot A77g (action 77, 23/12/2026) : dette fournisseur de clôture (401) et extournes dans les écritures de fin d'année du journal LMNP.
// Écrit avant le code ; un test au moins par cas de docs/lancements/LOT-A77g.json (branchement sur la base : tests/compta-lotA77d.test.js).
// Fournisseurs, pièces et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresFinAnnee } from '../compta/preuves/journal-fin-annee.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { comparerFec } from '../compta/preuves/fec-comptes.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, AN = 2031;
const [BIEN_IMMO, { compte: COMPTE_IMMO }] = Object.values(req('../config/plan-comptable-lmnp.json').immobilisations).flatMap((c) => Object.entries(c)).find(([, x]) => x.compte === '213100');
const BIENS = [{ id: 'b1', nom: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', type: 'bien' }];
const P = (o = {}) => ({ cle: 'f#1', domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'ZORGLUB', remarque: 'conciergerie + ménage + consommables', date: '2031-12-30', montant: 9000, devise: 'EUR', montant_verifie: true, ...o });
const T = (o = {}) => ({ cle: 'f#1', vendeur: 'ZORGLUB', type: 'facture', date: '2031-12-30', bien: 'b1', montant: 9000, compte: '401', statut: 'prouvee-par-le-paiement', paiement: { ligne: 'x', compte: 'c', date: '2032-01-19' }, ...o });
const R = (dettes, o = {}) => ({ an: AN, version: 'x', statut: 'a-prouver', dettes, a_part: [], annee_suivante: [], anterieures: { nb: 0, total: 0 },
  comptes: [{ compte: '401', calcul: dettes.filter((d) => d.compte === '401').reduce((s, d) => s + d.montant, 0), fec: 7 }, { compte: '408', calcul: 0, fec: 0 }], ...o });
const F = (r, o = {}) => ecrituresFinAnnee({ an: AN, dettes: r, pieces: [P()], biensConnus: BIENS, comptesPieces: LMNP.comptes_pieces, piecesReliees: [], biensQuotePart: ['b2'], ...o });
const fam = (r) => r.familles.find((f) => f.famille === 'dettes-fournisseurs');
const jambes = (r) => r.od.map((o) => o.lignes.map((l) => [l.compte, l.debit, l.credit]));
const refuse = (r, re) => { assert.deepEqual(r.od, []); assert.equal(r.erreur, undefined); assert.match(r.ecartees.map((x) => x.raison).join(' | '), re); assert.equal(fam(r).ecrit, 0); };
const J = (compte, debit, credit) => ({ compte, debit, credit, statut: 'a-prouver', raison: 'prorata' });
const INT = { an: AN, complet: true, statut: 'a-prouver', total_lu: 500, od: [{ journal: 'OD', date: '2031-12-31', piece: 'p', lib: 'Intérêts', source: 'regul-1648-p', lignes: [J('164800', 0, 500), J('661100', 500, 0)] }] };
const SEJ = { an: AN, complet: true, statut: 'a-prouver', total_lu: 300, causes: [], sejours: [], od: [{ journal: 'OD', date: '2031-12-31', piece: 's', lib: 'Séjour', source: 'regul-418-s', lignes: [J('418100', 300, 0), J('622000', 40, 0), J('706000', 0, 340)] }] };

test('facture de conciergerie payée en janvier : 622620 contre 401000 au 31/12, à prouver, réserves dites', () => {
  const r = F(R([T()])), o = r.od[0]; assert.deepEqual(jambes(r), [[['622620', 9000, 0], ['401000', 0, 9000]]]); assert.equal(o.date, '2031-12-31'); assert.equal(o.source, 'dette-2031-f#1');
  for (const l of o.lignes) { assert.equal(l.statut, 'a-prouver'); assert.match(l.raison, /ménage, fournitures, travaux.*avoir ou remboursement après la clôture/); }
  assert.equal(fam(r).total, 9000); assert.equal(fam(r).ecrit, 9000); assert.equal(fam(r).etat, 'incomplete');
});

test('autre nature admise : compte de la règle de la pièce ; bien à part privée : montant entier, réserve', () => {
  const r = F(R([T()]), { pieces: [P({ theme: 'assurance', remarque: 'contrat' })] }); assert.equal(r.od[0].lignes[0].compte, '616120'); assert.match(r.od[0].lignes[0].raison, /bien couvert.*période non lue/);
  const q = F(R([T()]), { pieces: [P({ bien: 'b2', bien_du_dossier: 'b2' })] }); assert.equal(q.od[0].lignes[0].debit, 9000); assert.match(q.od[0].lignes[0].raison, /part privée à retirer/);
  assert.match(F(R([T()]), { biensQuotePart: null }).od[0].lignes[0].raison, /quote-part non fournis/);
});

test('pièce introuvable, en double, d\'une autre société, mal formée, hors liste, avoir ou travaux : non écrite, listée', () => {
  refuse(F(R([T()]), { pieces: [] }), /introuvable/); refuse(F(R([T()]), { pieces: null }), /non fournies/); refuse(F(R([T()]), { pieces: [P(), P({ domaine: 'fci' })] }), /en double/); refuse(F(R([T()]), { pieces: [P({ domaine: 'fci' })] }), /autre entité/);
  refuse(F(R([T()]), { pieces: [{ cle: 'f#1' }] }), /./); refuse(F(R([T()]), { pieces: [P({ theme: 'gestion' })] }), /hors liste/); refuse(F(R([T()]), { pieces: [P({ type: 'avoir' })] }), /type.*hors liste/);
  for (const remarque of ['avoir', 'dépôt de garantie', 'caution', 'travaux de peinture', 'mobilier', 'cautions rendues', 'dépôts de garantie', 'avoirs', 'meubles', 'rénovation', 'remboursement', 'lave-linge']) refuse(F(R([T()]), { pieces: [P({ remarque })] }), /conciergerie avec/);
  refuse(F(R([T()]), { pieces: [P({ remarque: 'à vérifier' })] }), /à vérifier/); refuse(F(R([T()]), { pieces: [P({ montant_verifie: false })] }), /non vérifié/); refuse(F(R([T()]), { comptesPieces: null }), /comptes des pièces/); refuse(F(R([T()]), { biensConnus: null }), /biens non fournie/);
});

test('montant différent de la pièce, autre compte, autre statut, autre exercice, paiement avant la clôture : non écrite', () => {
  refuse(F(R([T({ montant: 8999 })])), /différent de celui de la pièce/); refuse(F(R([T({ compte: '408' })])), /autre compte/); refuse(F(R([T({ statut: 'a-prouver' })])), /non prouvée/); refuse(F(R([T({ date: '2030-12-30' })])), /autre exercice/);
  for (const paiement of [null, { date: '2031-12-20' }, { date: '2031-12-31' }, { date: 'x' }]) refuse(F(R([T({ paiement })])), /paiement absent/);
  refuse(F(R([T({ cle: '' })])), /clé/); refuse(F(R([T({ montant: 0 })]), { pieces: [P({ montant: 0 })] }), /montant/);
});

test('pièce déjà reliée à une ligne de banque, ou liste non fournie : jamais écrite une deuxième fois ; pièce en double : aucune', () => {
  refuse(F(R([T()]), { piecesReliees: ['f#1'] }), /déjà reliée/); refuse(F(R([T()]), { piecesReliees: null }), /non fournies/); refuse(F(R([T(), T()])), /source en double/);
});

test('total : ligne 401 absente, en double ou différente = refusée ; non calculé = incomplète ; jamais comparé au FEC', () => {
  const l = (calcul) => ({ compte: '401', calcul, fec: 1 });
  for (const comptes of [[], [l(9000), l(9000)], [l(8000)], [l(undefined)]]) { const r = F(R([T()], { comptes })); refuse(r, /total différent/); assert.equal(fam(r).etat, 'refusee'); }
  const n = F(R([], { comptes: [l(null)] })); assert.deepEqual(n.od, []); assert.equal(fam(n).etat, 'incomplete'); assert.equal(fam(n).total, null); assert.match(fam(n).raisons.join(), /non calculé/);
});

test('pièces à part, factures de l\'année suivante ou plus anciennes : dites, jamais écrites, jamais « aucune dette »', () => {
  const r = F(R([], { a_part: [{ cle: 'g#1', montant: 700, raisons: ['montant récurrent'] }, { cle: 'h#1', montant: null, raisons: [] }], annee_suivante: [{ cle: 'k#1', montant: 5 }], anterieures: { nb: 4, total: 9 } })), f = fam(r);
  assert.deepEqual(r.od, []); assert.equal(f.etat, 'incomplete'); assert.equal(f.total, 0); assert.deepEqual(f.non_comptes.map((x) => [x.cle, x.montant, x.raison]), [['g#1', 700, 'montant récurrent'], ['h#1', null, 'pièce mise à part']]);
  assert.match(f.raisons.join(' | '), /mises à part : 2/); assert.match(f.raisons.join(' | '), /année suivante.* : 1/); assert.match(f.raisons.join(' | '), /plus anciennes.* : 4/); assert.equal(fam(F(R([]))).etat, 'incomplete');
});

test('résultat absent, en erreur, d\'un autre exercice ou illisible : famille fermée, les autres familles restent', () => {
  for (const [r, etat] of [[undefined, 'absente'], [{ erreur: 'coupure' }, 'absente'], [R([], { an: 2030 }), 'refusee'], [R([], { dettes: [null] }), 'refusee'], [R([], { a_part: 'x' }), 'refusee'], [R([], { anterieures: null }), 'refusee'], ['x', 'absente']]) {
    const x = F(r, { interetsCourus: INT }); assert.equal(fam(x).etat, etat); assert.deepEqual(x.od.map((o) => o.source), ['regul-1648-p']);
  }
});

test('extournes : intérêts et séjours en sens inverse au 1er janvier, statut gardé ; jamais le 401 ni une écriture écartée', () => {
  const r = F(R([T()]), { interetsCourus: INT, sejours: SEJ }); assert.equal(r.od.length, 3); assert.ok(r.od.every((o) => o.date === '2031-12-31'));
  assert.deepEqual(r.extournes.map((o) => [o.source, o.date, o.lignes.map((l) => [l.compte, l.debit, l.credit])]), [['extourne-regul-1648-p', '2032-01-01', [['164800', 500, 0], ['661100', 0, 500]]], ['extourne-regul-418-s', '2032-01-01', [['418100', 0, 300], ['622620', 0, 40], ['706000', 340, 0]]]]);
  for (const o of r.extournes) for (const l of o.lignes) { assert.equal(l.statut, 'a-prouver'); assert.equal(l.raison, o.source === 'extourne-regul-418-s' ? 'prorata ; compte de loyer du logement non trouvé : compte général gardé' : 'prorata'); }
  assert.deepEqual(F(null, { interetsCourus: { ...INT, total_lu: 1000, od: [INT.od[0], INT.od[0]] } }).extournes, []); assert.deepEqual(r.non_calculees, []); // lot listes-fixes-1 : reprise des extournes dans l'exercice suivant = hors exercice (extournes-ouverture.js et dettes-ou-creances-ouvertes l'année d'après)
  const dot = { an: AN, raisons: [], anomalies: [], sommes: { prouve: 0, egal_cabinet: 100, a_prouver: 0, total: 100 }, lignes: [{ numero: 'A1', compte: COMPTE_IMMO, bien: BIEN_IMMO, designation: 'Zorglub', dotation: 100, statut: 'egal-cabinet', raisons: [] }] };
  const w = F(R([T()]), { dotations: dot, acquisitionsLues: true, immobilisations: { achatsEcrits: new Map(), ouvertures: new Set([COMPTE_IMMO]), ouverturesLues: true }, chargesAvance: { an: AN, retenues: [{ cle: 'k', avance: 50 }], a_part: [], total: 50 } }); assert.equal(w.od.length, 2, 'dotation et dette écrites'); assert.deepEqual(w.extournes, [], 'jamais la dotation, la dette ni la charge d\'avance');
});

test('journal et FEC : une écriture de plus, équilibrée, banque inchangée ; somme des écarts à 0, aucun compte prouvé en plus', () => {
  const CFG = { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'A' } }, intermediaires: {} }, l = { compte: 'A', releve: 'r1', rang: 1, date: '2031-03-10', montant: -100, libelle: 'X' };
  const cl = [{ id: 'A|r1|1#0', compte: 'A', date: l.date, date_achat: null, montant: -100, regle: 'p', type: 'perso', pcg: null, bien: null, statut: 'perso', journal_ok: true }], cg = { prets: [], quotesParts: {}, regles: [{ id: 'p', categorie: { type: 'perso' } }] };
  const jr = (od) => journalLmnp({ an: AN, banque: [l], classement: cl, cfgClassement: cg, cfg: CFG, ouvertures: null, biensQuotePart: [], od }), fec = [['622620', 9000], ['108000', -9000]].map(([compte, m]) => ({ cle: `H-${compte}`, journal: 'HA', ecriture: '1', date: '2031-12-31', compte, libelle: 'X', debit: Math.max(m, 0), credit: Math.max(-m, 0) }));
  const a = jr(F(R([T()])).od), b = jr([]); assert.equal(a.ecritures.length, b.ecritures.length + 1); assert.equal(a.controles.equilibre, true); assert.equal(a.balance['401000'].solde, -9000); assert.deepEqual(a.balance['512910'], b.balance['512910']);
  const c = (j) => comparerFec({ an: AN, cfg: CFG, journal: j, fec, causes: null, biensQuotePart: [] }), x = c(a), y = c(b); assert.equal(x.erreur, undefined); assert.equal(x.comptes.reduce((s, k) => s + k.ecart.solde, 0), 0); assert.ok(x.compteurs.prouves <= y.compteurs.prouves);
});
