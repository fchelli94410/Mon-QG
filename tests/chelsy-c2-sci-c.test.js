// Lot C2-SCI-C : quotes-parts des SCI au journal d'une entité depuis leurs comptes annuels lus par programme (jeu « sci-<e> »,
// compta/faits/od-fin.js › quotesPartsLues) ; aucune écriture sans affectation lue. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quotesPartsLues, quotePartSci } from '../compta/faits/od-fin.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const C = { produit: '761000', charge: '655000' };
const S = [{ id: 's1', compte_courant: '455010' }, { id: 's2', compte_courant: '455020' }];
const lu = (/** @type {any} */ o = {}) => ({ id: 's1', doc: 'doc:x', fait: 'fait:x', exercice: '2029-12-31', resultat_n: 100, resultat_n1: 1000005, ir: true, parts: 1, parts_total: 2, affectation_lue: true, raison_affectation: null, ...o });

test('C2-SCI-C-1 : sans PV d\'attribution prouvé (lot chelsy-qp-ag2) : aucune écriture, bénéfice comme perte ; statut « a-prouver » sur les comptes du sens, raison et pièces à fournir ; quote-part nulle : rien', () => {
  const r = quotesPartsLues({ an: 2029, comptes: C, sci: S, jeu: { sci: [lu(), lu({ id: 's2', resultat_n1: -1000005 })], a_prouver: [] } });
  assert.equal(r.od.length, 0);
  assert.deepEqual(r.statuts.map((s) => [s.sci, s.statut, s.comptes]), [['s1', 'a-prouver', ['455010', '761000']], ['s2', 'a-prouver', ['455020', '655000']]]);
  for (const s of r.statuts) assert.match(String(s.raison), /^aucune écriture \(sans PV d'attribution lu et prouvé\) : exercice de rattachement à prouver .* ; à fournir : PV d'attribution de l'AG 2029 sur les comptes 2028, statuts de la SCI$/);
  // demi-centime éloigné de zéro, des deux côtés (montant de la quote-part, comparé au PV quand il est lu)
  assert.equal(quotePartSci(lu(), 'resultat_n1').centimes, 500003); assert.equal(quotePartSci(lu({ resultat_n1: -1000005 }), 'resultat_n1').centimes, -500003);
  const nul = quotesPartsLues({ an: 2029, comptes: C, sci: [S[0]], jeu: { sci: [lu({ resultat_n1: 0 })], a_prouver: [] } });
  assert.equal(nul.od.length, 0); assert.deepEqual(nul.statuts[0].comptes, ['455010', '761000', '655000']);
});

test('C2-SCI-C-2 : aucune écriture et « à prouver » : jeu absent, SCI absente (raison du jeu reprise), autre exercice, pas de 2072, parts illisibles, affectation non lue', () => {
  const q = (/** @type {any} */ jeu) => quotesPartsLues({ an: 2029, comptes: C, sci: [S[0]], jeu });
  const pas = (/** @type {any} */ jeu, /** @type {RegExp} */ re) => { const r = q(jeu); assert.equal(r.od.length, 0); assert.equal(r.statuts[0].statut, 'a-prouver'); assert.equal(String(r.statuts[0].raison).startsWith('aucune écriture'), false, 'arrêt avant toute recherche de PV'); assert.match(r.statuts[0].raison, re); };
  pas(null, /non rangés/);
  pas({ sci: [], a_prouver: ['SCI s1 : n° SIRET imprimé différent', 'SCI s10 : autre'] }, /^SCI s1 : n° SIRET imprimé différent$/);
  pas({ sci: [], a_prouver: [] }, /non lus/);
  pas({ sci: [lu(), lu()], a_prouver: [] }, /non lus/);
  pas({ sci: [lu({ exercice: '2028-12-31' })], a_prouver: [] }, /autre exercice/);
  pas({ sci: [lu({ ir: false })], a_prouver: [] }, /2072/);
  for (const o of [{ parts: 0 }, { parts: 3 }, { parts_total: null }, { resultat_n1: null }]) pas({ sci: [lu(o)], a_prouver: [] }, /illisibles/);
  pas({ sci: [lu({ affectation_lue: false, raison_affectation: 'report à nouveau' })], a_prouver: [] }, /affectation .* report à nouveau/);
});

const CFG = journalDe('CHELSY');
test('C2-SCI-C-3 : journal de l\'entité : sans PV prouvé, aucune OD de quote-part (lot chelsy-qp-ag2), statuts « a-prouver » sur les comptes du sens ; comptes courants des SCI en comptes à prouver (455 ou 267)', () => {
  const ids = CFG.od.sci.liste.map((/** @type {any} */ x) => x.id);
  const jeu = { sci: ids.map((/** @type {string} */ id, /** @type {number} */ i) => lu({ id, resultat_n1: i === 1 ? -20000 : 30000 })), a_prouver: [] };
  const r = journalEntite({ an: 2029, cfg: CFG, classement: null, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, sci: jeu });
  const qp = r.journal.ecritures.filter((e) => String(e.source).startsWith('qp-'));
  assert.equal(qp.length, 0);
  // comptes écrits en toutes lettres (lot 51j) : bénéfice au 761, perte au 655 (comptes du statut)
  assert.equal(CFG.od.sci.produit, '761000'); assert.equal(CFG.od.sci.charge, '655000');
  const st = r.statuts.filter((s) => s.quoi.startsWith('quote-part'));
  assert.ok(st.length === 3 && st.every((s) => s.statut === 'a-prouver' && /^aucune écriture/.test(String(s.raison))));
  // lot chelsy-qp-ag : le statut ne marque que les comptes du sens de l'écriture (bénéfice : produit ; perte : charge)
  for (const s of st) { const i = CFG.od.sci.liste.findIndex((/** @type {any} */ y) => s.quoi.endsWith(y.id)), x = CFG.od.sci.liste[i]; assert.deepEqual(s.comptes, [x.compte_courant, i === 1 ? CFG.od.sci.charge : CFG.od.sci.produit]); }
  // compte de charge du statut rattaché à la case du compte de perte du cabinet par l'alternative (liasse) et la correspondance (grand livre)
  assert.equal(CFG.correspondance[CFG.od.sci.charge], '661000');
  assert.ok(CFG.comptes_a_prouver[CFG.od.sci.charge]); assert.ok(CFG.alternatives[CFG.od.sci.charge].includes('661000'));
  // un compte courant par SCI, les mêmes que la table des noms de tiers (lot SCI-B)
  assert.equal(new Set(CFG.od.sci.liste.map((/** @type {any} */ x) => x.compte_courant)).size, CFG.od.sci.liste.length);
  assert.deepEqual([...new Set(Object.values(CFG.compte_libelle.noms))].sort(), CFG.od.sci.liste.map((/** @type {any} */ x) => x.compte_courant).sort());
  for (const x of CFG.od.sci.liste) { assert.ok(CFG.comptes_a_prouver[x.compte_courant], x.compte_courant); assert.deepEqual(CFG.alternatives[x.compte_courant], ['267000']); }
  const sans = journalEntite({ an: 2029, cfg: CFG, classement: null, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null });
  assert.equal(sans.journal.ecritures.filter((e) => String(e.source).startsWith('qp-')).length, 0);
});

test('C2-SCI-C-4 : serveur : le journal lit le jeu « sci-<e> » actif et le cite dans ses sources', async () => {
  const faits = creerFaits(stockageMemoire()), m = new Date('2026-01-01T00:00:00Z');
  const V = { regle: 'x', version_code: 'v', docs: [], sci: CFG.od.sci.liste.map((/** @type {any} */ x) => lu({ id: x.id })), a_prouver: [] };
  const k = cleJeu('sci-chelsy', 2029, V);
  await faits.ajouter([[k, V], [cleFin('sci-chelsy', 2029, m), { jeu: k }]]);
  const r = await rangerJournalEntite(2029, 'CHELSY', { premiereAnnee: 2040, faits, base: async () => [], maintenant: m });
  assert.equal(r.ok, true);
  const j = await faits.jeuActif('journal-chelsy', 2029);
  assert.ok(j); assert.equal(j.valeur.sources.sci, k);
  assert.equal(j.valeur.ecritures.filter((/** @type {any} */ e) => String(e.source).startsWith('qp-')).length, 0);
  assert.equal(j.valeur.statuts.filter((/** @type {any} */ x) => String(x.quoi).startsWith('quote-part SCI') && /^aucune écriture/.test(x.raison)).length, 3);
});
