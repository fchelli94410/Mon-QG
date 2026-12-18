// D475 (lot 3 de l'audit « outil pro », écart A17) : note de frais contrôlée des deux côtés. Côté société, chaque virement au gérant
// passé au compte « note de frais » (config › releves.regles, libellé « note de frais ») doit être le remboursement d'une note de
// frais lue (même date et même montant au centime que le remboursement trouvé par le robot) ; sinon révision « à vérifier ».
// Côté Franck, une note de frais de plus de 60 jours jamais remboursée est dite (dette de la société envers lui).
import test from 'node:test';
import assert from 'node:assert/strict';
import { controleNotesDeFrais, compteNoteDeFrais } from '../api/_revision_ndf.js';

const pay = (date, euros) => ({ journal: 'BQ', date: date.replace(/-/g, ''), compte: '625700', lib: 'Vir Inst vers chelli Sg', debit: Math.round(euros * 100), credit: 0 });
const ndf = (mois, total, rembourse = null, etat = rembourse ? 'remboursée' : 'définitive') => ({ numero: `NDF FCI ${mois}`, societe: 'FCI', mois, total, items: [{}], rembourse, etat });

test('BLOQUANT D475 : virement au gérant = remboursement d’une note lue (date et centime) ; sinon révision', () => {
  const lignes = [pay('2026-03-05', 112.4), pay('2026-05-02', 300)];
  const r = controleNotesDeFrais({ an: 2026, lignes, ndf: [ndf('2026-02', 112.4, { date: '2026-03-05', montant: 112.4, ecart: 0 })], compte: '625700', societe: 'fci', aujourdhui: '2026-12-18' });
  assert.equal(r.length, 1);
  assert.equal(r[0].code, 'ndf-sans-note');
  assert.match(r[0].texte, /02\/05\/2026/);
});

test('BLOQUANT D475 : note de plus de 60 jours jamais remboursée = dite ; récente ou « rien » = rien', () => {
  const n = [ndf('2026-08', 50), ndf('2026-11', 20), { ...ndf('2026-04', 0), etat: 'rien', items: [] }];
  const r = controleNotesDeFrais({ an: 2026, lignes: [], ndf: n, compte: '625700', societe: 'fci', aujourdhui: '2026-12-18' });
  assert.deepEqual(r.map((x) => x.code), ['ndf-due']);
  assert.match(r[0].texte, /NDF FCI 2026-08/);
});

test('D475 : notes d’une autre société ignorées ; débit d’un autre compte ignoré ; compte « note de frais » lu dans les règles', () => {
  const r = controleNotesDeFrais({ an: 2026, lignes: [{ ...pay('2026-03-05', 10), compte: '626000' }], ndf: [{ ...ndf('2026-01', 99), societe: 'Chelsy' }], compte: '625700', societe: 'fci', aujourdhui: '2026-12-18' });
  assert.deepEqual(r, []);
  assert.equal(compteNoteDeFrais({ releves: { regles: [{ re: 'x', compte: '626000', lib: 'Téléphone' }, { re: 'y', compte: '625700', lib: 'Frais du gérant (note de frais)' }] } }), '625700');
  assert.equal(compteNoteDeFrais({ releves: { regles: [] } }), null);
});

test('D475 : remboursement avec un écart = dit', () => {
  const r = controleNotesDeFrais({ an: 2026, lignes: [pay('2026-03-05', 110)], ndf: [ndf('2026-02', 112.4, { date: '2026-03-05', montant: 110, ecart: -2.4 }, 'remboursée avec un écart')], compte: '625700', societe: 'fci', aujourdhui: '2026-12-18' });
  assert.deepEqual(r.map((x) => x.code), ['ndf-ecart']);
});
