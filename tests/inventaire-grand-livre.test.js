// @ts-check
// Lot VR-1d (24/12/2026) : le journal d'une société ne reprend un inventaire que s'il vient du grand livre qu'il emploie.
// Montants et textes inventés, rangement complet en mémoire ; inventaire et journal calculés par les vraies fonctions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { rangerInventaireEntite } from '../api/_compta_faits_inventaire.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin, cleDoc, cleFait } from '../api/_faits.js';
import { VERSIONS } from '../compta/faits/pieces-entite.js';

const INV = createRequire(import.meta.url)('../config/classement-entites.json').entites.FCI.inventaire;
const AN = 2029, C1 = INV.rubriques[0].comptes[0], C2 = '999998';
const DOC = (/** @type {number} */ i, v = VERSIONS.gl) => cleDoc(String(i).repeat(64), v);
const GL = (/** @type {string[]} */ ...docs) => ({ docs, totaux: { [C1]: { debit: 1000, credit: 0, solde: 1000 }, [C2]: { debit: 0, credit: 1000, solde: -1000 } }, ecritures: { a_prouver: [] }, a_prouver: [] }); // inventé
const ligne = (/** @type {number} */ n, /** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, /** @type {string} */ journal) => /** @type {[string, any]} */ ([`k${n}${journal}`, { reference: compte, date: `${AN}-12-31`, libelle_imprime: 'L', champs: { etiquette: 'ecriture', piece: 'P1', journal, debit, credit } }]);
const LUS = [{ faits: INV.journaux.flatMap((/** @type {string} */ j) => [ligne(1, C1, 1000, 0, j), ligne(2, C2, 0, 1000, j)]) }]; // inventé
const ILLISIBLE = [{ faits: [/** @type {[string, any]} */ (['k', { reference: C1, champs: { etiquette: 'ecriture', refus: 'illisible' } }])] }];
const AUTRE = 'inventaire rangé tiré d\'un autre grand livre que celui de l\'exercice : pas repris';
const MUET = 'inventaire rangé qui ne dit pas de quel grand livre il vient : pas repris';
const SANS_GL = 'inventaire rangé sans grand livre de l\'exercice : pas repris';
const ABSENT = 'jeu d\'inventaire de l\'exercice absent';

function base(entite = 'FCI') {
  const faits = creerFaits(stockageMemoire()), e = entite.toLowerCase();
  let t = Date.parse('2026-01-01T00:00:00Z');
  const m = () => new Date(t += 60000);
  const ranger = async (/** @type {string} */ nom, /** @type {any} */ v) => { const cle = cleJeu(nom, AN, v); await faits.ajouter([[cle, v], [cleFin(nom, AN, m()), { jeu: cle }]]); return cle; };
  // FEC de l'exercice précédent (deux lignes inventées, sans solde de bilan) : sans lui, l'inventaire s'arrête
  const sha = 'f'.repeat(64), doc = cleDoc(sha, 'fec-essai');
  const pret = (async () => {
    await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['fec'], modifie: null, pages: null, origine: 'texte', version_code: 'fec-essai', texte_sha: sha }],
      ...['606000', '706000'].map((compte, i) => /** @type {[string, any]} */ ([cleFait({ type: 'fec', sha, position: i, version: 'fec-essai' }), { journal_fec: 'OD', date: `${AN - 1}-12-31`, compte_fec: compte, champs: { ecriture_num: '1', debit: i ? 0 : 100, credit: i ? 100 : 0 }, texte_sha: sha }]))]); // inventé
    const v = { doc, lignes: 2 }, cle = cleJeu(`fec-${e}`, AN - 1, v);
    await faits.ajouter([[cle, v], [cleFin(`fec-${e}`, AN - 1, m()), { jeu: cle }]]);
  })();
  return {
    faits, ranger,
    /** Rangement du grand livre puis de l'inventaire, comme le robot. @param {any} gl @param {any} lus */
    passer: async (gl, lus = LUS) => { await pret; await ranger(`gl-${e}`, gl); return /** @type {any} */ (await rangerInventaireEntite(AN, entite, { faits, lus, gl, maintenant: m() })); },
    inventaire: async () => /** @type {any} */ (await faits.jeuActif(`inventaire-${e}`, AN)),
    journal: async (plus = {}) => {
      await pret;
      const r = /** @type {any} */ (await rangerJournalEntite(AN, entite, { premiereAnnee: 2040, faits: /** @type {any} */ (faits), base: async () => [], maintenant: m(), ...plus }));
      const j = /** @type {any} */ (await faits.jeuActif(`journal-${e}`, AN));
      return { r, cle: j.cle, cite: j.valeur.sources.inventaire, statuts: j.valeur.statuts, pieces: j.valeur.statuts.filter((/** @type {any} */ s) => /^pièce d'inventaire/.test(s.quoi)).length, dit: j.valeur.statuts.filter((/** @type {any} */ s) => s.quoi === 'écritures d\'inventaire').map((/** @type {any} */ s) => s.raison) };
    },
  };
}
const refuse = (/** @type {any} */ j, /** @type {string} */ raison) => { assert.equal(j.cite, null); assert.equal(j.pieces, 0); assert.deepEqual(j.dit, [raison]); };
const repris = (/** @type {any} */ j, /** @type {any} */ inv) => { assert.equal(j.cite, inv.cle); assert.ok(j.pieces > 0); assert.deepEqual(j.dit, []); };

test('un seul grand livre : l\'inventaire dit son document et il est repris ; passage refait = mêmes clés, rien d\'écrit', async () => {
  const b = base(), un = await b.passer(GL(DOC(1)));
  assert.equal(un.ok, true, JSON.stringify(un.erreurs)); assert.ok(un.ecrites > 0);
  const inv = await b.inventaire(), j = await b.journal();
  assert.deepEqual(inv.valeur.gl_docs, [DOC(1)]); repris(j, inv);
  assert.equal((await b.passer(GL(DOC(1)))).ecrites, 0);
  const j2 = await b.journal();
  assert.equal(j2.cle, j.cle); assert.equal(j2.r.deja, true);
});

test('grand livre remplacé, nouvel inventaire en échec : l\'ancien n\'est ni repris ni cité, un seul point avec la vraie raison ; réussi ensuite : le nouveau est repris', async () => {
  const b = base();
  await b.passer(GL(DOC(1)));
  const ko = await b.passer(GL(DOC(2)), ILLISIBLE);
  assert.equal(ko.ok, false); assert.deepEqual((await b.inventaire()).valeur.gl_docs, [DOC(1)], 'l\'ancien inventaire est encore rangé');
  refuse(await b.journal(), AUTRE);
  assert.equal((await b.passer(GL(DOC(2)))).ok, true);
  const inv = await b.inventaire();
  assert.deepEqual(inv.valeur.gl_docs, [DOC(2)]); repris(await b.journal(), inv);
});

test('deux versions, puis l\'original retiré et l\'inventaire du restant en échec : jamais celui de l\'original', async () => {
  const b = base();
  await b.passer(GL(DOC(1)));
  assert.equal((await b.passer({ ...GL(DOC(1), DOC(2)), totaux: {} })).ok, false);
  const deux = await b.journal();
  refuse(deux, ABSENT); assert.equal(deux.statuts.filter((/** @type {any} */ s) => s.quoi === 'grand livre du cabinet').length, 1);
  await b.passer(GL(DOC(2)), ILLISIBLE);
  refuse(await b.journal(), AUTRE);
});

test('inventaire sans le champ, ou champ illisible : pas repris, et la raison le dit (rangement du grand livre en échec au premier passage compris)', async () => {
  const b = base();
  await b.passer(GL(DOC(1)));
  const { gl_docs: _, ...avant } = (await b.inventaire()).valeur;
  for (const champ of [undefined, null, 'x', [], [DOC(1), DOC(2)], [1], [''], { 0: DOC(1), length: 1 }]) {
    await b.ranger('inventaire-fci', champ === undefined ? avant : { ...avant, gl_docs: champ });
    refuse(await b.journal(), MUET);
  }
  assert.equal((await b.passer(GL(DOC(1)))).ok, true);
  repris(await b.journal(), await b.inventaire());
});

test('même document relu par une autre version du lecteur : pas repris tant que l\'inventaire n\'est pas refait', async () => {
  const b = base();
  await b.passer(GL(DOC(1, 'gl-entite-v3')));
  await b.passer(GL(DOC(1)), ILLISIBLE);
  refuse(await b.journal(), AUTRE);
});

test('aucun grand livre, ou grand livre sans document, avec un ancien inventaire : pas repris', async () => {
  const b = base();
  await b.passer(GL(DOC(1)));
  const inv = (await b.inventaire()).valeur, seul = base();
  await seul.ranger('inventaire-fci', inv);
  refuse(await seul.journal(), SANS_GL);
  await seul.ranger('gl-fci', GL()); refuse(await seul.journal(), SANS_GL);
  const { docs: _, ...sansListe } = GL();
  assert.equal((await seul.passer(sansListe)).ok, true);
  assert.deepEqual((await seul.inventaire()).valeur.gl_docs, []); refuse(await seul.journal(), SANS_GL);
});

test('même document, inventaire refait en échec : celui d\'avant reste repris, le robot a son erreur (comme avant ce lot)', async () => {
  const b = base();
  await b.passer(GL(DOC(1)));
  const inv = await b.inventaire();
  assert.equal((await b.passer(GL(DOC(1)), ILLISIBLE)).ok, false);
  repris(await b.journal(), inv);
});

test('même document, autre version du calcul : raison d\'avant gardée ; aucun inventaire rangé : « absent », un seul point', async () => {
  const b = base();
  await b.passer(GL(DOC(1)));
  await b.ranger('inventaire-fci', { ...(await b.inventaire()).valeur, version_code: 'inventaire-entite-1' });
  assert.deepEqual((await b.journal()).dit, ['jeu d\'inventaire d\'une autre version (inventaire-entite-1)']);
  const vide = base();
  await vide.ranger('gl-fci', GL(DOC(1)));
  refuse(await vide.journal(), ABSENT);
});

test('société sans réglage d\'inventaire : aucun inventaire, aucun point de plus', async () => {
  const b = base('CHELSY');
  assert.equal(await b.passer(GL(DOC(1))), null);
  const j = await b.journal();
  assert.equal(j.cite, null); assert.deepEqual(j.dit, []); assert.equal(j.statuts.filter((/** @type {any} */ s) => /inventaire rangé/.test(s.raison)).length, 0);
});
