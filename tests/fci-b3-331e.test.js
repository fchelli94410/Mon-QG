// Lot FCI-B3-33-1e (liste des cas /mnt/project-files/refaire-zero/fci/cas-B3-33-1e.md relue « pro ») : total de compte du grand livre
// à 2 montants dont les colonnes ne décident pas : lu par le SIGNE imprimé du solde, seulement si les écritures du compte lues par le
// solde progressif donnent le même total au centime. Données INVENTÉES (aucun compte, montant ni libellé réel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireGrandLivre } from '../compta/faits/pieces-entite.js';
import { VERSIONS } from '../compta/faits/pieces-entite.js';

// ligne d'écriture : date, pièce, journal, libellé, montant (débit ou crédit), solde progressif
const ecr = (d, montant, solde) => `${d} 0001-XX -000001   XX    Libelle invente                                    ${montant.padStart(12)}                    ${solde.padStart(12)}`;
// total orphelin : retrait inédit (aucun total à 3 montants de même retrait)
const orphelin = (a, b) => ' '.repeat(41) + 'Total' + ' '.repeat(30) + a.padStart(12) + ' '.repeat(30) + b.padStart(14);

test('331e-1 : total orphelin débit seul (2e montant = 1er) et crédit seul (2e = −1er) lus si les écritures concordent', () => {
  const t = ['Compte 999001                 COMPTE A', ecr('01/02/2030', '100,00', '100,00'), ecr('02/02/2030', '50,00', '150,00'), orphelin('150,00', '150,00'),
    'Compte 999002                 COMPTE B', ecr('01/03/2030', '20,00', '-20,00'), orphelin('20,00', '-20,00')].join('\n');
  const { comptes, refus } = lireGrandLivre(t);
  assert.deepEqual(refus, []);
  assert.deepEqual(comptes.map((c) => [c.compte, c.debit, c.credit, c.solde]), [['999001', 15000, 0, 15000], ['999002', 0, 2000, -2000]]);
});

test('331e-2 : refus : montants différents, 1er montant négatif, écritures ≠ total, aucune écriture', () => {
  const cas = [
    ['Compte 999003                 C', ecr('01/02/2030', '10,00', '10,00'), orphelin('10,00', '12,00')],
    ['Compte 999004                 C', ecr('01/02/2030', '10,00', '-10,00'), orphelin('-10,00', '10,00')],
    ['Compte 999005                 C', ecr('01/02/2030', '10,00', '10,00'), orphelin('15,00', '15,00')],
    ['Compte 999006                 C', orphelin('15,00', '15,00')]];
  for (const c of cas) {
    const { comptes, refus } = lireGrandLivre(c.join('\n'));
    assert.equal(comptes.length, 0, c[0]);
    assert.equal(refus.length, 1, c[0]);
    assert.match(refus[0].raison, /^total du compte 99900\d : /, 'la raison commence par « total du compte » (relue au passage suivant)');
  }
});

test('331e-3 : version du lecteur montée (relecture une fois)', () => {
  assert.equal(VERSIONS.gl, 'gl-entite-v4');
});
