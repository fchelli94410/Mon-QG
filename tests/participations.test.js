// 26/11 (Franck) : sociétés où il a des intérêts, suivies en contrôle seulement (bilan, PV d'AG, compte courant)
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOCIETES, etatDepuisFichiers } from '../api/_gestion.js';
import { testVraisSocietes } from './aide-reglages-prives.js';

const S = SOCIETES.participations;
const AUJ = '2026-11-26';
const DOS = '01 - Immobilier/13.SCI & SAS/131.Othenys (SAS)/Administratif';
const f = (nom, dossier = DOS) => ({ id: nom, nom, dossier, lien: 'x' });

test('les 7 sociétés, 3 documents chacune, sans liste « à classer »', () => {
  assert.equal(S.groupes.length, 7);
  for (const g of S.groupes) { assert.deepEqual(g.docs.map((d) => d.id), ['bilan', 'appro', 'cc']); assert.ok(g.sansClasser); }
});

test('bilan Othenys 2025 rangé → vert ; PV et compte courant absents → rouges (exercice 2025, après juillet 2026)', () => {
  const e = etatDepuisFichiers(S, new Map([[DOS, { fichiers: [f('2026-06 - Othenys - Bilan 2025.pdf')] }]]), 2025, AUJ, {});
  const oth = e.groupes.find((g) => g.id === 'othenys');
  const etat = (id) => oth.docs.find((d) => d.id === id).cases[0].etat;
  assert.equal(etat('bilan'), 'ok');
  assert.equal(etat('appro'), 'manque');
  assert.equal(etat('cc'), 'manque');
});

test('le bilan d’une autre société ne compte pas pour Othenys', () => {
  const e = etatDepuisFichiers(S, new Map([[DOS, { fichiers: [f('2026-06 - Freeriders - Bilan 2025.pdf')] }]]), 2025, AUJ, {});
  assert.equal(e.groupes.find((g) => g.id === 'othenys').docs.find((d) => d.id === 'bilan').cases[0].etat, 'manque');
});

test('bilan des 3M rangé chez Chelsy Invest : trouvé ailleurs dans OneDrive', () => {
  const partout = [f('2026-07 - Bilan 2025 - Les 3M.pdf', '02 - Activités Professionnelles/22.Chelsy Invest/223 - Participations')];
  const e = etatDepuisFichiers(S, new Map(), 2025, AUJ, {}, partout);
  assert.equal(e.groupes.find((g) => g.id === 'les3m').docs.find((d) => d.id === 'bilan').cases[0].etat, 'ok');
});

// Exigence C3 : parts de Chelsy dans les SCI recalculées depuis leurs comptes 2025 = liasse 2025 déposée
testVraisSocietes('parts des SCI 2025 calculées depuis leurs comptes = réintégrations de la liasse Chelsy déposée', async () => {
  const { DONNEES_CLOSE, quotePartSCI } = await import('../api/_chelsy.js');
  const { CHELSY } = await import('../api/_config.js');
  const qp = DONNEES_CLOSE.quotesPartsClos;
  assert.deepEqual(qp, { les3m: 146, freeriders: 1872, trident: 1943 });
  const rein = CHELSY.liasse.annees['2025'].fiscal.reintegrations;
  const montant = (nom) => rein.find((r) => r.libelle === `Part de bénéfice ${nom} 2025`).montant;
  assert.equal(qp.les3m, montant('Les 3M'));
  assert.equal(qp.freeriders, montant('Les Freeriders'));
  assert.equal(qp.trident, montant('Le Trident'));
  // Trident à 34 % (erreur relevée par Fideliance) aurait donné un autre montant : le calcul suit bien la part détenue
  assert.equal(quotePartSCI({ resultat: 9714, parts: 34, totalParts: 100 }), 3303);
});
