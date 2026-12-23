// Tests de l'outil « Mes comptes perso » (sans réseau) : node tests/perso.mjs
import assert from 'node:assert/strict';
import { rejouerAvis, impotBareme, avecReduction, estimerAnnee, revenuPourPinel, etatPerso, donneesClose } from '../api/_perso.js';
import { jeuEmploye } from '../api/_prive.js';
// lot 72c : ces contrôles portent sur les vrais montants : lancés avec le vrai jeu (toujours en recette)
if (jeuEmploye('perso.json') !== 'vrai') {
  if (process.env.QG_CLE_DONNEES_TEST) throw new Error('clé des données de test donnée, mais jeu inventé employé');
  console.log('Sauté : vrais montants perso absents de ce poste (contrôle fait en recette)'); process.exit(0);
}
// Avis 2026 sur les revenus 2025 : revenu imposable 24 741 → barème 1 446, décote 243, impôt 1 203
assert.deepEqual(impotBareme(24741), { brut: 1446, decote: 243, net: 1203 });
assert.equal(impotBareme(10000).net, 0);
// Pinel : la réduction s'arrête à l'impôt dû
assert.deepEqual(avecReduction(1203, 4340), { utilisee: 1203, perdue: 3137, reste: 0 });
// 2026 : sans salaire, tout le Pinel est perdu ; ~35 000 € de revenu de gérant l'utilisent en entier
// (20/11 : prêt LCL sans intérêts jusqu'au 07/11/2026 -> loyers Montévrain nets 5 030 € au lieu de 15 €, part du parking déduite)
assert.equal(estimerAnnee(0).pinelPerdu, 4340);
assert.equal(revenuPourPinel(), 35000);
assert.equal(estimerAnnee(35000).revenuImposable, 37519);
const e = etatPerso(), CLOSE = donneesClose();
assert.ok(e.anClos.controleOk);
assert.equal(e.anClos.avecPinel.utilisee, 1203);
assert.equal(CLOSE.points.length, 3);
// P1 : avis 2026 rejoué depuis les cases de la 2042 déposée (1GB 27 655, 4BA 15, 6DE 163) : déduction 2 766, revenu 24 741, impôt 1 203 ;
// avec le Pinel oublié (7JW 4 340) : impôt 0 (1 203 € rendus)
const rj = rejouerAvis(CLOSE);
assert.deepEqual([rj.deduction, rj.revenuImposable, rj.brut, rj.decote, rj.impot], [2766, 24741, 1446, 243, 1203]);
assert.deepEqual(rj.ecarts, []);
const rp = rejouerAvis(CLOSE, { pinel: CLOSE.pinel });
assert.deepEqual([rp.impot, rp.pinelUtilise], [0, 1203]);
assert.match(rejouerAvis({ ...CLOSE, cases2042: { cases: { ...CLOSE.cases2042.cases, '1GB': 28655 } } }).ecarts[0], /≠ avis 24741/);
console.log('OK : Mes comptes perso');
