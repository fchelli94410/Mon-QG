// D377 (16/12/2026, coordinateur : « 4 points à vérifier » de l'Accueil) : une erreur de lecture d'un versement d'une autre année
// n'est pas redite pour l'année ; une réservation annulée déjà tranchée au registre (recette à 0 € qui nomme sa référence) non plus.
import test from 'node:test';
import assert from 'node:assert/strict';
const src = (await import('node:fs')).readFileSync(new URL('../api/_compta_cashflow.js', import.meta.url), 'utf8');
const corps = src.slice(src.indexOf('const refsTranchees'), src.indexOf('if (encaisses && erreursAn.length)'));
const filtre = new Function('biens', 'an', 'releves', `${corps}; return erreursAn;`);
const biens = [{ lignesRecettes: [{ montant: 0, objet: 'Réservation XY-AB12CD annulée, remboursée au voyageur' }, { montant: 100, objet: 'Réservation XY-ZZ99ZZ' }] }];
const E = (/** @type {string[]} */ e) => filtre(biens, 2031, { erreurs: e });

test('BLOQUANT D377 : erreurs des versements de 2029 retirées ; celles de 2031, de janvier 2032 ou sans date gardées', () => {
  assert.deepEqual(E(['f.csv : versement du 2029-04-26 : 244.80 € versés', 'f.csv : versement du 2031-03-02 : écart', 'g.csv : versement du 2032-01-05 : écart', 'h.csv : en-têtes introuvables']),
    ['f.csv : versement du 2031-03-02 : écart', 'g.csv : versement du 2032-01-05 : écart', 'h.csv : en-têtes introuvables']);
});

test('BLOQUANT D377 : réservation annulée tranchée au registre (0 €) retirée ; une autre référence (recette non nulle) gardée', () => {
  assert.deepEqual(E(['a.csv ligne 4 : réservation XY-AB12CD annulée', 'a.csv ligne 5 : réservation XY-ZZ99ZZ annulée']), ['a.csv ligne 5 : réservation XY-ZZ99ZZ annulée']);
});

test('BLOQUANT D377 (relecture) : une erreur qui cite aussi une référence non tranchée reste ; un montant vide ou sans mention d’annulation ne tranche rien', () => {
  const b2 = [{ lignesRecettes: [{ montant: 0, objet: 'Réservation XY-AB12CD annulée' }, { montant: '', objet: 'XY-VIDE01 annulée' }, { montant: 0, objet: 'XY-SANS01' }] }];
  const f = (/** @type {string[]} */ e) => filtre(b2, 2031, { erreurs: e });
  assert.equal(f(['XY-AB12CD et XY-ZZ99ZZ illisibles']).length, 1);
  assert.equal(f(['XY-VIDE01 illisible']).length, 1);
  assert.equal(f(['XY-SANS01 illisible']).length, 1);
  assert.equal(f(['XY-AB12CD illisible']).length, 0);
});
