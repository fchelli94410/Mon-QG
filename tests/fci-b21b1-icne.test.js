// Lot FCI-B2-1b-1 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-1.md B2-1b-1 v2, relu « pro ») : pièce de clôture des
// intérêts courus prouvée par les ICNE imprimés au 31/12 des relevés annuels contrôlés (preuve de la pièce, jamais ligne ↔ contrat).
// Données inventées, montants en centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { inventaireEntite, RAISONS_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { lectureDat, VERSION_DAT } from '../compta/faits/releve-dat.js';
import { lectureEpargne, VERSION_EPARGNE } from '../compta/faits/releve-epargne-pro.js';

const ic = { id: 'ic', objet: 'o', comptes: ['511111'], regle: 'x', source: 'S', piece: 'pi', preuve: { type: 'icne', entrees: ['a', 'b'], contrepartie: '766666' } };
const cfg = { journaux: ['IN', 'OD'], rubriques: [ic, { id: 'r2', objet: 'o2', comptes: ['222222'], regle: 'x', source: 'S', piece: 'p2' }] };
const e = (compte, piece, date, debit, credit, journal = 'OD') => ({ compte, piece, date, journal, libelle: 'L', debit, credit });
const piece = (vals, date = '2030-12-31', p = 'P', j = 'OD') => vals.flatMap((v) => [e('511111', p, date, v, 0, j), e('766666', p, date, 0, v, j)]);
const lu = ['511111', '766666', '222222', '999999'];
const run = (ecritures, icne, plus = {}) => inventaireEntite({ an: 2030, ecritures, refus: 0, comptesTotalLu: lu, ecartsGl: 0, cfg, icne, ...plus });
const icne = (valeurs, manquantes = []) => ({ valeurs, docs: ['doc:a', 'doc:b'], manquantes });
const sur = (r, p = 'P') => r.pieces.find((x) => x.piece === p);

test('B22-1 : ensembles égaux (ordre indifférent) → prouvée, preuves = documents, compteur prouvées', () => {
  const r = run(piece([30, 10, 20]), icne([20, 30, 10]));
  assert.deepEqual(r.erreurs.filter((x) => !/journal\(aux\) du cabinet sans pièce/.test(x)), []);
  assert.equal(sur(r).statut, 'prouvee'); assert.deepEqual(sur(r).raisons, []); assert.deepEqual(sur(r).preuves, ['doc:a', 'doc:b']);
  assert.equal(r.compteurs.prouvees, 1); assert.equal(r.compteurs.aProuver, 0); assert.equal(r.compteurs.sansStatut, 0);
});

test('B22-2 : valeur différente, ICNE en trop, ICNE manquant → à prouver « ICNE ≠ écritures »', () => {
  for (const v of [[10, 21], [10, 20, 5], [10]]) {
    const r = run(piece([10, 20]), icne(v));
    assert.equal(sur(r).statut, 'a-prouver', String(v)); assert.ok(sur(r).raisons.includes(RAISONS_INVENTAIRE.icneEcart));
    assert.ok(sur(r).raisons.includes(RAISONS_INVENTAIRE.pieceNonLue('pi')));
  }
});

test('B22-3 : entrée manquante (relevé non lu, contrat sans ICNE) → à prouver avec la raison de l\'entrée', () => {
  const r = run(piece([10]), icne([10], ['relevé « a » de l\'exercice non lu ou à prouver']));
  assert.equal(sur(r).statut, 'a-prouver'); assert.ok(sur(r).raisons.includes('relevé « a » de l\'exercice non lu ou à prouver'));
});

test('B22-4 : forme : 3e ligne hors comptes, crédit sur le compte de la rubrique, débit sur la contrepartie → à prouver', () => {
  const a = run([...piece([10]), e('999999', 'P', '2030-12-31', 1, 0), e('766666', 'P', '2030-12-31', 0, 1)], icne([10]));
  assert.ok(sur(a).raisons.includes(RAISONS_INVENTAIRE.icneForme));
  const b = run([e('511111', 'P', '2030-12-31', 10, 0), e('511111', 'P', '2030-12-31', 0, 3), e('766666', 'P', '2030-12-31', 0, 7)], icne([10]));
  assert.equal(sur(b).statut, 'a-prouver'); assert.ok(sur(b).raisons.includes(RAISONS_INVENTAIRE.icneForme));
});

test('B22-5 : autre débit du compte dans l\'exercice (autre pièce, même hors journaux listés) → aucune prouvée', () => {
  const a = run([...piece([10]), ...piece([10], '2030-12-31', 'Q', 'IN')], icne([10]));
  assert.equal(a.compteurs.prouvees, 0); assert.ok(sur(a).raisons.includes(RAISONS_INVENTAIRE.icnePlusieurs));
  const b = run([...piece([10]), e('511111', 'BQ1', '2030-06-30', 4, 0, 'BQ'), e('512000', 'BQ1', '2030-06-30', 0, 4, 'BQ')], icne([10]));
  assert.equal(sur(b).statut, 'a-prouver');
  const c = run([...piece([10]), ...piece([7], '2030-01-01', 'X', 'OD').map((l) => ({ ...l, debit: l.credit, credit: l.debit }))], icne([10]));
  assert.equal(sur(c).statut, 'prouvee', 'l\'extourne d\'ouverture ne compte pas');
  assert.equal(sur(c, 'X').statut, 'a-prouver', 'pièce d\'ouverture jamais prouvée');
});

test('B22-6 : pièce non datée du 31/12, total refusé (contrepartie comprise), rubrique sans preuve, sans ICNE → à prouver', () => {
  assert.equal(sur(run(piece([10], '2030-12-30'), icne([10]))).statut, 'a-prouver');
  const t = run(piece([10]), icne([10]), { comptesTotalLu: ['511111'] });
  assert.equal(sur(t).statut, 'a-prouver'); assert.ok(sur(t).raisons.includes(RAISONS_INVENTAIRE.totalRefuse));
  assert.equal(sur(run(piece([10]), null)).statut, 'a-prouver');
  const r2 = run([e('222222', 'Z', '2030-12-31', 10, 0), e('999999', 'Z', '2030-12-31', 0, 10)], icne([10]));
  assert.equal(sur(r2, 'Z').statut, 'a-prouver');
});

test('B22-7 : lecteurs : ICNE et date de fin tirés des faits (DAT par contrat, épargne)', () => {
  const d = lectureDat([['k1', { libelle_imprime: 'C', periode_imprimee: 'du 01.01.2030 au 31.12.2030', montant: 1, champs: { etiquette: 'contrat', souscrit: '01.01.2029', bruts: 1, icne: 12, icne_du: '12.12.2030 au 31.12.2030' } }],
    ['k2', { libelle_imprime: 'D', periode_imprimee: 'du 01.01.2030 au 31.12.2030', montant: 1, champs: { etiquette: 'contrat', souscrit: '01.01.2029', bruts: 1, icne: null, icne_du: null } }]]);
  assert.deepEqual(d.contrats.map((c) => [c.icne, c.icneAu]), [[12, '2030-12-31'], [null, null]]);
  const p = lectureEpargne([['k', { montant: 5, champs: { etiquette: 'interets', icne: 3, icne_au: '31.12.2030' } }]]);
  assert.equal(p.interets.icne, 3); assert.equal(p.interets.icneAu, '2030-12-31');
});

// ---------- serveur : ICNE lus dans les documents annuels contrôlés (annuelsControles) ----------
const C = createRequire(import.meta.url)('../config/classement-entites.json');
const R = C.entites.FCI.inventaire.rubriques.find((x) => x.preuve && x.preuve.type === 'icne');
const contrat = (icneV, au = '31.12.2030') => ({ libelle_imprime: 'C', periode_imprimee: 'du 01.01.2030 au 31.12.2030', montant: 1, texte_sha: 't', champs: { etiquette: 'contrat', souscrit: '01.01.2029', bruts: 1, icne: icneV, icne_du: icneV === null ? null : `01.12.2030 au ${au}` } });
const epa = (icneV) => ({ montant: 5, texte_sha: 't', champs: { etiquette: 'interets', icne: icneV, icne_au: '31.12.2030' } });
/** @type {any[]} */ const ranges = []; // lot 78a-2b-1 : contenus des jeux rangés (test du jeu d'inventaire)
const serveur = (dat, ep, nDocs = 1) => {
  /** @type {any} */ let actif = null;
  const jeu = (v) => ({ cle: 'j', valeur: { version_code: v, docs: Array.from({ length: nDocs }, (_, i) => ({ doc: `doc:${v}:${i}`, a_prouver: [], annee: '2030', texte_sha: 't' })) } });
  return { jeuActif: async (nom) => (nom === 'fec-fci' ? { cle: 'jeu:fec0', valeur: { doc: `doc:${'b'.repeat(64)}:v`, lignes: 2 } } : nom === 'documents-fci-dat' ? jeu(VERSION_DAT) : nom === 'documents-fci-epargne' ? jeu(VERSION_EPARGNE) : /^inventaire-/.test(nom) ? actif : null),
    faitsDuDoc: async (type) => (type === 'fec' ? [['fait:fec:x:1:v', { journal_fec: 'OD', date: '2029-12-31', compte_fec: '606000', champs: { ecriture_num: '1', debit: 1, credit: 0 } }], ['fait:fec:x:2:v', { journal_fec: 'OD', date: '2029-12-31', compte_fec: '706000', champs: { ecriture_num: '1', debit: 0, credit: 1 } }]] : type === 'releve-dat' ? dat.map((v, i) => [`f${i}`, v]) : type === 'releve-epargne' ? [['e', ep]] : []),
    ajouter: async (x) => { for (const [k, v] of x) if (!/fin/.test(k)) { actif = { cle: k }; ranges.push(v); } return { ecrites: x.length }; },
    get actif() { return actif; } };
};
const lus = (vals) => [{ faits: vals.flatMap((v, i) => [[`a${i}`, { reference: R.comptes[0], date: '2030-12-31', libelle_imprime: 'L', champs: { etiquette: 'ecriture', piece: 'P', journal: 'OD', debit: v, credit: 0 } }],
  [`b${i}`, { reference: R.preuve.contrepartie, date: '2030-12-31', libelle_imprime: 'L', champs: { etiquette: 'ecriture', piece: 'P', journal: 'OD', debit: 0, credit: v } }]]).concat(
  C.entites.FCI.inventaire.journaux.filter((j) => j !== 'OD').flatMap((j) => [[`d${j}`, { reference: R.preuve.contrepartie, date: '2030-12-31', libelle_imprime: 'L', champs: { etiquette: 'ecriture', piece: 'D', journal: j, debit: 1, credit: 0 } }],
    [`c${j}`, { reference: R.preuve.contrepartie, date: '2030-12-31', libelle_imprime: 'L', champs: { etiquette: 'ecriture', piece: 'D', journal: j, debit: 0, credit: 1 } }]])) }];
const gl = { totaux: { [R.comptes[0]]: {}, [R.preuve.contrepartie]: {} }, ecritures: { a_prouver: [] } };

test('B22-8 : serveur : DAT (ICNE 0 exclu) + épargne = écritures → 1 prouvée ; contrat sans ICNE, fin ≠ 31/12, deux relevés → à prouver', async () => {
  const { rangerInventaireEntite } = await import('../api/_compta_faits_inventaire.js');
  assert.deepEqual(R.preuve.entrees, ['dat', 'epargne']);
  const ok = await rangerInventaireEntite(2030, 'FCI', { faits: serveur([contrat(7), contrat(9), contrat(0)], epa(4)), lus: lus([9, 4, 7]), gl });
  assert.equal(ok.ok, true); assert.equal(ok.compteurs.prouvees, 1);
  for (const [nom, s] of [['sans ICNE', serveur([contrat(7), contrat(null)], epa(4))], ['fin ≠ 31/12', serveur([contrat(7, '30.12.2030')], epa(4))], ['deux relevés', serveur([contrat(7)], epa(4), 2)]]) {
    const r = await rangerInventaireEntite(2030, 'FCI', { faits: s, lus: lus([7, 4]), gl });
    assert.equal(r.compteurs.prouvees, 0, nom);
  }
});

test('78a-2b-1 serveur : le jeu rangé porte les clés des faits ICNE dans l\'appli et le résultat des frais sur titres (titresAppli)', async () => {
  const { rangerInventaireEntite } = await import('../api/_compta_faits_inventaire.js');
  ranges.length = 0;
  const ok = await rangerInventaireEntite(2030, 'FCI', { faits: serveur([contrat(7), contrat(9), contrat(0)], epa(4)), lus: lus([9, 4, 7]), gl });
  assert.equal(ok.ok, true);
  const jeu = ranges[ranges.length - 1];
  const p = jeu.pieces.find((x) => x.appli);
  assert.ok(p, 'pièce ICNE avec appli');
  assert.equal(p.appli.preuves.length, 3);
  assert.ok(p.appli.preuves.every((k) => !/#/.test(k)), `clés des faits, pas jeu#doc : ${p.appli.preuves}`);
  assert.equal(jeu.titresAppli.lu, false, 'historique du compte-titres absent du serveur inventé : lu false, rangé dans le jeu');
  // lot 78a-2b-2 : plus-value de l'appli rangée dans le jeu (documents absents du serveur inventé : lu false)
  assert.deepEqual(jeu.plusValueAppli, { lu: false, raison: (await import('../compta/faits/inventaire-entite.js')).RAISONS_INVENTAIRE.plusValueDocs });
});
