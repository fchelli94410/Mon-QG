// Lot FCI-B2-3-2 (découpage après la relecture 2) : robot (compta/preuves/charger.mjs) et jeu rangé (api/_compta_faits_inventaire.js)
// pour les soldes de l'exigence 32 quater. Données inventées, montants en centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

test('B26-4 : robot : soldes absents, aucun compte ou un solde sans statut = rouge ; sinon vert et compteurs au journal', async () => {
  const { rangerGrandLivre } = await import('../compta/preuves/charger.mjs');
  const k = { pieces: 1, lignes: 2, prouvees: 0, aProuver: 1, sansStatut: 0, horsRubrique: 0, ouverture: 0, aNouveaux: 0, aNouveauxConformes: 0 };
  const passage = async (plus) => {
    const logs = [];
    const r = { ok: true, deja: true, pieces: 1, lus: 0, faits: 9, aProuver: 0, comptes: 3, ecritures: 7, ecrituresAProuver: 0, ecrites: 0, inventaire: { ok: true, erreurs: [], compteurs: { ...k, ...plus } } };
    const appel = async (q) => (/op=fecfaits/.test(q) ? { ok: true, deja: true, lignes: 9 } : r);
    return { ecarts: await rangerGrandLivre(2030, 'FCI', appel, (m) => logs.push(m)), logs };
  };
  assert.equal((await passage({})).ecarts, 1);
  assert.equal((await passage({ soldes: 0, soldesNonRetenus: 0, soldesSansStatut: 0 })).ecarts, 1);
  assert.equal((await passage({ soldes: 3, soldesNonRetenus: 0, soldesSansStatut: 1 })).ecarts, 1);
  const v = await passage({ soldes: 3, soldesNonRetenus: 1, soldesSansStatut: 0 });
  assert.equal(v.ecarts, 0); assert.ok(v.logs.some((l) => /soldes FCI 2030 : 3 comptes .*1 sans solde retenu, 0 sans statut/.test(l)));
});

test('B26-5 : jeu rangé : champ soldes (compte, solde, statut, raisons) en plus des compteurs', async () => {
  const { rangerInventaireEntite } = await import('../api/_compta_faits_inventaire.js');
  const C = createRequire(import.meta.url)('../config/classement-entites.json');
  const inv = C.entites.FCI.inventaire, [j, j2] = inv.journaux, cc = `${inv.soldes.racines[0]}999`;
  const f = (pos, compte, debit, credit, jr = j) => [`k${pos}`, { reference: compte, date: '2030-06-30', libelle_imprime: 'L', champs: { etiquette: 'ecriture', piece: `P${jr}`, journal: jr, debit, credit } }];
  /** @type {Map<string, any>} */ const base = new Map();
  const faits = { jeuActif: async (nom) => (nom === 'fec-fci' ? { cle: 'jeu:fec0', valeur: { doc: `doc:${'b'.repeat(64)}:v`, lignes: 2 } } : null),
    faitsDuDoc: async (t) => (t === 'fec' ? [['fait:fec:x:1:v', { journal_fec: 'OD', date: '2029-12-31', compte_fec: '606000', champs: { ecriture_num: '1', debit: 1, credit: 0 } }], ['fait:fec:x:2:v', { journal_fec: 'OD', date: '2029-12-31', compte_fec: '706000', champs: { ecriture_num: '1', debit: 0, credit: 1 } }]] : []),
    ajouter: async (x) => { for (const [k, v] of x) base.set(k, v); return { ecrites: x.length }; } };
  const gl = { totaux: { [cc]: { debit: 7, credit: 0, solde: 7 }, 999998: { debit: 1, credit: 8, solde: -7 } }, ecritures: { a_prouver: [] } }; // inventé
  const r = await rangerInventaireEntite(2030, 'FCI', { faits, lus: [{ faits: [f(1, cc, 7, 0), f(2, '999998', 0, 7), f(3, '999998', 1, 0, j2), f(4, '999998', 0, 1, j2)] }], gl }); // inventé
  assert.equal(r.ok, true, JSON.stringify(r.erreurs));
  const jeu = [...base.entries()].find(([k, v]) => !/fin/.test(k) && v.pieces)[1];
  assert.deepEqual(jeu.soldes.map((x) => [x.compte, x.solde, x.statut]), [[cc, 7, 'a-prouver']]); // inventé
  assert.ok(jeu.soldes[0].raisons.includes('compte sans pièce configurée (à chercher, action 32 quater)'));
  assert.equal(jeu.compteurs.soldes, 1);
});
