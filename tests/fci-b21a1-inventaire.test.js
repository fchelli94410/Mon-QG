// Lot FCI-B2-1a-1 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-1.md v5) : pièces du journal d'inventaire du
// cabinet, chacune avec un statut ; rien de prouvé dans ce lot. Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { inventaireEntite, RAISONS_INVENTAIRE } from '../compta/faits/inventaire-entite.js';

const cfg = { journaux: ['IN'], rubriques: [
  { id: 'r1', objet: 'o1', comptes: ['111111'], regle: 'x', source: 'S', piece: 'p1' },
  { id: 'r2', objet: 'o2', comptes: ['222222'], regle: 'x', source: null, piece: 'p2' }] };
const e = (compte, piece, date, debit, credit, journal = 'IN', libelle = 'L') => ({ compte, piece, date, journal, libelle, debit, credit });
const base = (ecritures, plus = {}) => inventaireEntite({ an: 2030, ecritures, refus: 0, comptesTotalLu: ['111111', '222222', '999999'], ecartsGl: 0, cfg, ...plus });

test('B21-1 : regroupement par pièce, rubrique, contreparties rattachées, autres journaux ignorés, 0 prouvée', () => {
  const r = base([e('111111', 'A', '2030-12-31', 100, 0), e('999999', 'A', '2030-12-31', 0, 100), e('111111', 'B', '2030-06-30', 5, 0, 'OD'), e('999999', 'B', '2030-06-30', 0, 5, 'OD')]);
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.compteurs.pieces, 1); assert.equal(r.compteurs.lignes, 2);
  assert.equal(r.compteurs.prouvees, 0); assert.equal(r.compteurs.sansStatut, 0);
  assert.deepEqual(r.pieces[0].rubriques, ['r1']);
  assert.equal(r.pieces[0].statut, 'a-prouver');
  assert.ok(r.pieces[0].raisons.includes(RAISONS_INVENTAIRE.pieceNonLue('p1')));
  assert.ok(r.pieces[0].lignes.every((l) => l.valeur === 'lu-cabinet'));
});

test('B21-2 : pièce sans compte listé = hors rubrique (priorité sur l\'ouverture) ; pièce du 1er jour = extourne non vérifiée, quel que soit le libellé', () => {
  const r = base([e('999999', 'T', '2030-01-01', 3, 0), e('888888', 'T', '2030-01-01', 0, 3),
    e('111111', 'X1', '2030-01-01', 0, 2, 'IN', 'Ext.quelque chose'), e('999999', 'X1', '2030-01-01', 2, 0),
    e('222222', 'X2', '2030-01-01', 0, 4, 'IN', 'INTERETS COURUS 2029'), e('999999', 'X2', '2030-01-01', 4, 0),
    e('111111', 'X3', '2030-01-01', 0, 1, 'IN', 'ABC CCA'), e('999999', 'X3', '2030-01-01', 1, 0)]);
  const t = r.pieces.find((p) => p.piece === 'T');
  assert.deepEqual(t.raisons, [RAISONS_INVENTAIRE.horsRubrique]);
  for (const k of ['X1', 'X2', 'X3']) assert.ok(r.pieces.find((p) => p.piece === k).raisons.includes(RAISONS_INVENTAIRE.ouverture), k);
  assert.equal(r.compteurs.horsRubrique, 1); assert.equal(r.compteurs.ouverture, 3);
  assert.ok(r.pieces.find((p) => p.piece === 'X2').raisons.includes(RAISONS_INVENTAIRE.aSourcer), 'source nulle = règle à sourcer');
});

test('B21-3 : total du compte refusé au grand livre = raison en plus', () => {
  const r = inventaireEntite({ an: 2030, ecritures: [e('111111', 'A', '2030-12-31', 1, 0), e('999999', 'A', '2030-12-31', 0, 1)], refus: 0, comptesTotalLu: ['999999'], ecartsGl: 0, cfg });
  assert.ok(r.pieces[0].raisons.includes(RAISONS_INVENTAIRE.totalRefuse));
});

test('B21-4 : erreurs (robot rouge) : 0 pièce, écriture refusée, journal nul, pièce déséquilibrée, Σ ≠ total, compte dans 2 rubriques ; aucun n° de pièce ni montant dans les erreurs', () => {
  assert.ok(base([]).erreurs.some((x) => /sans pièce lue/.test(x)));
  assert.ok(base([e('111111', 'A', '2030-12-31', 1, 0), e('999999', 'A', '2030-12-31', 0, 1)], { refus: 1 }).erreurs.length);
  assert.ok(base([e('111111', 'A', '2030-12-31', 1, 0), e('999999', 'A', '2030-12-31', 0, 1), e('111111', 'Z', '2030-12-31', 1, 0, null)]).erreurs.some((x) => /sans journal/.test(x)));
  const d = base([e('111111', 'PIECE9', '2030-12-31', 7, 0), e('999999', 'PIECE9', '2030-12-31', 0, 6)]).erreurs;
  assert.ok(d.some((x) => /déséquilibrée/.test(x)) && !d.some((x) => /PIECE9|7|6/.test(x)));
  assert.ok(base([e('111111', 'A', '2030-12-31', 1, 0), e('999999', 'A', '2030-12-31', 0, 1)], { ecartsGl: 2 }).erreurs.length);
  const c2 = { ...cfg, journaux: ['IN'], rubriques: [...cfg.rubriques, { id: 'r3', objet: 'o', comptes: ['111111'], regle: 'x', source: null, piece: 'p' }] };
  assert.ok(inventaireEntite({ an: 2030, ecritures: [e('111111', 'A', '2030-12-31', 1, 0), e('999999', 'A', '2030-12-31', 0, 1)], refus: 0, comptesTotalLu: [], ecartsGl: 0, cfg: c2 }).erreurs.some((x) => /deux rubriques/.test(x)));
});

test('B21-5 : réglage FCI : journal et rubriques en comptes exacts, aucun nom de société, CHELSY sans inventaire', () => {
  const C = createRequire(import.meta.url)('../config/classement-entites.json');
  const inv = C.entites.FCI.inventaire;
  assert.ok(Array.isArray(inv.journaux) && inv.journaux.length >= 2 && !('journal' in inv));
  const tous = inv.rubriques.flatMap((r) => r.comptes);
  assert.ok(tous.every((c) => /^\d{6}$/.test(c)) && new Set(tous).size === tous.length);
  assert.ok(!/[A-Z]{4,}/.test(JSON.stringify(inv.rubriques)), 'aucun nom en capitales');
  assert.ok(!(C.entites.CHELSY || {}).inventaire);
});

const passage = async (inventaire, entite = 'FCI') => {
  const { rangerGrandLivre } = await import('../compta/preuves/charger.mjs');
  const logs = [];
  const r = { ok: true, deja: true, pieces: 1, lus: 0, faits: 9, aProuver: 0, comptes: 3, ecritures: 7, ecrituresAProuver: 0, ecrites: 0, ...(inventaire === undefined ? {} : { inventaire }) };
  return { ecarts: await rangerGrandLivre(2030, entite, async () => r, (m) => logs.push(m)), logs };
};

test('B21-6 : robot : inventaire absent, en erreur ou avec une pièce sans statut = rouge ; sinon vert et compteurs au journal', async () => {
  const k = { pieces: 3, journal_DK: 2, journal_OD: 1, lignes: 8, prouvees: 0, aProuver: 3, sansStatut: 0, horsRubrique: 1, ouverture: 1, aNouveaux: 0, aNouveauxConformes: 0, soldes: 1, soldesNonRetenus: 0, soldesSansStatut: 0 };
  assert.equal((await passage(undefined)).ecarts, 1);
  assert.equal((await passage({ ok: false, erreurs: ['aucune pièce du journal d\'inventaire lue'] })).ecarts, 1);
  assert.equal((await passage({ ok: true, erreurs: [], compteurs: { ...k, sansStatut: 1 } })).ecarts, 1);
  const v = await passage({ ok: true, erreurs: [], compteurs: k });
  assert.equal(v.ecarts, 0);
  assert.ok(v.logs.some((l) => /3 pièces du cabinet \(DK 2, OD 1\), 0 prouvées, 3 à prouver \(dont 1 hors rubrique, 1 d'ouverture\)/.test(l)));
});

test('B21-7 (relecture code 1) : rangerInventaireEntite : même jeu quel que soit l\'ordre des faits (2e passage = 0 écriture), CHELSY sans réglage = null', async () => {
  const { rangerInventaireEntite } = await import('../api/_compta_faits_inventaire.js');
  const C = createRequire(import.meta.url)('../config/classement-entites.json');
  const [j, j2] = C.entites.FCI.inventaire.journaux, [c1, c2] = C.entites.FCI.inventaire.rubriques[0].comptes.concat(['999998']);
  const f = (pos, compte, debit, credit, jr = j) => [`k${pos}`, { reference: compte, date: '2030-12-31', libelle_imprime: 'L', champs: { etiquette: 'ecriture', piece: 'P1', journal: jr, debit, credit } }];
  const faitsA = [f(2, c1, 10, 0), f(10, c2, 0, 4), f(100, c2, 0, 6), f(3, c1, 1, 0, j2), f(4, c2, 0, 1, j2)]; // inventé
  const faitsB = [...faitsA].reverse();
  /** @type {Map<string, any>} */ const base = new Map();
  let actif = null;
  const faits = { jeuActif: async (nom) => (nom === 'fec-fci' ? { cle: 'jeu:fec0', valeur: { doc: `doc:${'b'.repeat(64)}:v`, lignes: 2 } } : /^inventaire-/.test(nom) ? actif : null), faitsDuDoc: async (t) => (t === 'fec' ? [['fait:fec:x:1:v', { journal_fec: 'OD', date: '2029-12-31', compte_fec: '606000', champs: { ecriture_num: '1', debit: 1, credit: 0 } }], ['fait:fec:x:2:v', { journal_fec: 'OD', date: '2029-12-31', compte_fec: '706000', champs: { ecriture_num: '1', debit: 0, credit: 1 } }]] : []), ajouter: async (x) => { for (const [k, v] of x) { base.set(k, v); if (!/fin/.test(k)) actif = { cle: k }; } return { ecrites: x.length }; } };
  const gl = { totaux: { [c1]: {}, [c2]: {} }, ecritures: { a_prouver: [] } };
  const r1 = await rangerInventaireEntite(2030, 'FCI', { faits, lus: [{ faits: faitsA }], gl });
  assert.equal(r1.ok, true); assert.ok(r1.ecrites > 0);
  const r2 = await rangerInventaireEntite(2030, 'FCI', { faits, lus: [{ faits: faitsB }], gl });
  assert.equal(r2.ecrites, 0);
  assert.equal(await rangerInventaireEntite(2030, 'CHELSY', { faits, lus: [{ faits: faitsA }], gl }), null);
});

test('B21-8 (lot B2-1a-2) : deux journaux, un journal sans pièce = rouge, ancienne clé « journal » refusée, champ action = raison en plus sans changer le statut, pièce à 2 rubriques', () => {
  const c = { journaux: ['IN', 'OD'], rubriques: [...cfg.rubriques, { id: 'r4', objet: 'o4', comptes: ['444444'], regle: 'x', source: 'S', piece: 'p4', action: '9 ter' }] };
  const ok = inventaireEntite({ an: 2030, refus: 0, comptesTotalLu: ['111111', '444444', '999999'], ecartsGl: 0, cfg: c, ecritures: [
    e('111111', 'A', '2030-12-31', 1, 0), e('999999', 'A', '2030-12-31', 0, 1),
    e('444444', 'B', '2030-06-30', 2, 0, 'OD'), e('111111', 'B', '2030-06-30', 0, 2, 'OD')] }); // inventé
  assert.deepEqual(ok.erreurs, []);
  assert.equal(ok.compteurs.journal_IN, 1); assert.equal(ok.compteurs.journal_OD, 1);
  const b = ok.pieces.find((p) => p.piece === 'B');
  assert.deepEqual(b.rubriques.sort(), ['r1', 'r4']);
  assert.equal(b.statut, 'a-prouver');
  assert.ok(b.raisons.includes(RAISONS_INVENTAIRE.action('9 ter')));
  const vide = inventaireEntite({ an: 2030, refus: 0, comptesTotalLu: [], ecartsGl: 0, cfg: c, ecritures: [e('111111', 'A', '2030-12-31', 1, 0), e('999999', 'A', '2030-12-31', 0, 1)] });
  assert.ok(vide.erreurs.some((x) => /journal\(aux\) du cabinet sans pièce/.test(x)));
  const vieux = inventaireEntite({ an: 2030, refus: 0, comptesTotalLu: [], ecartsGl: 0, cfg: /** @type {any} */ ({ journal: 'IN', rubriques: cfg.rubriques }), ecritures: [e('111111', 'A', '2030-12-31', 1, 0), e('999999', 'A', '2030-12-31', 0, 1)] });
  assert.ok(vieux.erreurs.some((x) => /sans journaux/.test(x)));
  assert.equal(RAISONS_INVENTAIRE.horsRubrique, 'pièce hors rubrique : à classer (action 32 ter à vérifier)');
});

test('B21-9 (relecture code B2-1a-2) : avec le réglage FCI, une pièce du 1er journal sur un compte d\'une rubrique ajoutée pour les OD prend aussi cette rubrique', () => {
  const C = createRequire(import.meta.url)('../config/classement-entites.json');
  const inv = C.entites.FCI.inventaire;
  const rOd = inv.rubriques.find((r) => r.id === 'tva-od'), rDk = inv.rubriques.find((r) => r.id === 'regul-tva');
  const [j1, j2] = inv.journaux;
  const r = inventaireEntite({ an: 2030, refus: 0, comptesTotalLu: [rOd.comptes[0], rDk.comptes[0]], ecartsGl: 0, cfg: inv, fecN1: [], ecritures: [
    e(rOd.comptes[0], 'A', '2030-12-31', 3, 0, j1), e(rDk.comptes[0], 'A', '2030-12-31', 0, 3, j1),
    e(rOd.comptes[0], 'B', '2030-12-31', 1, 0, j2), e('999999', 'B', '2030-12-31', 0, 1, j2)] }); // inventé
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(r.pieces.find((p) => p.piece === 'A').rubriques.sort(), ['regul-tva', 'tva-od']);
  assert.ok(/en plus la facture/.test(inv.rubriques.find((x) => x.id === 'comptes-courants').piece));
});
