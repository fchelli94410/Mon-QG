// Lot grand-livre-champs-1 (28/12/2026, fiche docs/lancements/LOT-grand-livre-champs-1.json) : ce que l'écran « Le grand livre » lit en plus
// dans la réponse des deux routes : nombre de lignes de chaque compte, ligne de relevé de chaque écriture de banque. Montants inventés, en centimes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grandLivre, grandLivreEntite } from '../compta/faits/grand-livre.js';
import { cleJeu } from '../api/_faits.js';
import { AN, jeuSociete, journalLmnp } from './aide-calcul/grand-livre-journaux.mjs';

const CFG = { comptes: { ZED: '512010', DEUX: '512020' }, journaux: { ZED: { code: 'BQ1', lib: 'Banque' }, DEUX: { code: 'BQ2', lib: 'Banque deux' } } };
const lmnp = (/** @type {any} */ v = journalLmnp(), cfg = CFG) => grandLivre(v, AN, { cfg });
const societe = (/** @type {any} */ v = jeuSociete(), cfg = CFG, e = 'zeta', an = AN) => grandLivreEntite({ cle: cleJeu(`journal-${e}`, an, v), valeur: v, le: '2032-01-05T10:00:00Z' }, an, e.toUpperCase(), { cfg, gel: { etat: 'absente' } });
const ecrituresDe = (/** @type {any} */ v) => (v.journal || v).ecritures;
/** les deux routes, même contrôle */
const DEUX = /** @type {[string, () => any, (v?: any, cfg?: any) => any][]} */ ([['location meublée', journalLmnp, lmnp], ['société', jeuSociete, societe]]);

for (const [nom, journal, gl] of DEUX) {
  test(`glc-1 ${nom} : chaque écriture de banque rend sa ligne de relevé, une fois, recopiée ; les autres origines aucune, même sur un compte bancaire`, () => {
    const v = journal(), g = gl(v), banques = ecrituresDe(v).filter((/** @type {any} */ e) => e.origine === 'banque');
    assert.ok(banques.length >= 2);
    assert.deepEqual(g.releves, Object.fromEntries(banques.map((/** @type {any} */ e) => [e.num, { date: e.date, compte: '512010', debit: e.lignes[0].debit, credit: e.lignes[0].credit }])));
    assert.equal(g.releves_illisibles, 0);
    const autres = ecrituresDe(v).filter((/** @type {any} */ e) => e.origine !== 'banque');
    if (nom !== 'société') assert.ok(autres.some((/** @type {any} */ e) => e.origine === 'od' && e.lignes.some((/** @type {any} */ l) => l.compte === '512010')), 'compte suivi ouvert : touche la banque sans venir d’un relevé');
    for (const e of autres) assert.equal(Object.hasOwn(g.releves, e.num), false, e.num);
  });

  test(`glc-2 ${nom} : première ligne d'un autre compte, compte bancaire d'un autre journal, ou deux comptes bancaires : rien de rendu, écriture comptée, grand livre intact`, () => {
    /** réécrit une écriture de banque et la balance, comme un journal rangé */
    const change = (/** @type {(e: any) => void} */ f) => {
      const v = journal(), e = ecrituresDe(v).find((/** @type {any} */ x) => x.origine === 'banque'), j = v.journal || v; f(e);
      return { v, num: e.num, j };
    };
    const retourne = change((e) => { e.lignes.reverse(); });
    const autreJournal = change((e) => { e.journal = 'BQ2'; });
    for (const { v, num } of [retourne, autreJournal]) {
      const g = gl(v);
      assert.equal(g.code, null); assert.equal(g.releves_illisibles, 1); assert.equal(Object.hasOwn(g.releves, num), false);
      assert.equal(g.complet, gl(journal()).complet); assert.equal(g.lignes, gl(journal()).lignes);
    }
    // deux fois le même compte bancaire dans une écriture : le montant de la ligne de relevé n'est plus sûr (relecture du lot champs-1)
    const double = change((e) => { const [l] = e.lignes, part = (/** @type {number} */ x) => ({ debit: l.debit ? x : 0, credit: l.credit ? x : 0 }); e.lignes.splice(0, 1, { ...l, ...part(1) }, { ...l, ...part((l.debit || l.credit) - 1) }); });
    const d = gl(double.v); assert.deepEqual([d.code, d.releves_illisibles, Object.hasOwn(d.releves, double.num)], [null, 1, false]);
    // la contrepartie est un compte bancaire des réglages : le même code, avec ce compte ajouté aux réglages
    const v = journal(), e = ecrituresDe(v).find((/** @type {any} */ x) => x.origine === 'banque');
    const g = gl(v, { comptes: { ...CFG.comptes, TROIS: e.lignes[1].compte }, journaux: CFG.journaux });
    assert.equal(g.code, null); assert.equal(Object.hasOwn(g.releves, e.num), false); assert.ok(g.releves_illisibles >= 1);
    for (const cfg of [{}, { comptes: {} }, { comptes: CFG.comptes }]) { // réglages sans compte bancaire, ou sans journal
      const s = gl(journal(), cfg);
      assert.deepEqual([s.code, s.releves, s.releves_illisibles], [null, {}, ecrituresDe(journal()).filter((/** @type {any} */ x) => x.origine === 'banque').length]);
    }
  });

  test(`glc-3 ${nom} : nombre de lignes de chaque compte = lignes rendues ; leur somme = lignes de la réponse`, () => {
    const g = gl();
    for (const c of g.comptes) assert.equal(c.nb_lignes, c.lignes.length, c.compte);
    assert.equal(g.comptes.reduce((/** @type {number} */ s, /** @type {any} */ c) => s + c.nb_lignes, 0), g.lignes);
    assert.ok(g.comptes.some((/** @type {any} */ c) => c.nb_lignes === 1) && g.comptes.some((/** @type {any} */ c) => c.nb_lignes > 1));
  });
}

test('glc-4 : refus sans montant inchangé, aucun champ nouveau ; réglages en ligne par défaut pour la location meublée ; autre entité, autre année', () => {
  const faux = journalLmnp(); faux.journal.balance['706100'].solde += 1;
  assert.deepEqual([lmnp(null), lmnp({ erreur: 'x' }), lmnp(faux)], [{ code: 'pas-calcule' }, { code: 'journal-en-erreur' }, { code: 'grand-livre-different' }]);
  assert.deepEqual(grandLivre(journalLmnp(), AN).releves, lmnp().releves);
  const g = societe(jeuSociete('AUTRE', 2025), CFG, 'autre', 2025);
  assert.deepEqual([g.code, g.an, g.releves_illisibles, Object.keys(g.releves).length], [null, 2025, 0, 2]);
});
