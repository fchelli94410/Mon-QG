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

test('BLOQUANT D475 (relecture) : notes faites à la main = une ligne « à rapprocher du tableur », pas une alerte par virement', () => {
  const n = [{ numero: 'NDF FCI 2026-10', societe: 'FCI', mois: '2026-10', total: 0, items: [], etat: 'faite à la main (tableur)' }];
  const r = controleNotesDeFrais({ an: 2026, lignes: [pay('2026-03-05', 10), pay('2026-11-10', 20), pay('2026-12-20', 30)], ndf: n, compte: '625700', societe: 'fci', aujourdhui: '2026-12-18' });
  assert.deepEqual(r.map((x) => x.code), ['ndf-tableur']);
  assert.match(r[0].texte, /^3 virement/);
  const r2 = controleNotesDeFrais({ an: 2027, lignes: [pay('2027-02-10', 20)], ndf: n, compte: '625700', societe: 'fci', aujourdhui: '2027-03-01' });
  assert.deepEqual(r2.map((x) => x.code), ['ndf-sans-note'], 'après les 2 mois qui suivent le tableur : contrôlé');
});

test('BLOQUANT D475 (relecture) : note sans remboursement trouvé par le robot, payée par un virement du même total = remboursée', () => {
  const r = controleNotesDeFrais({ an: 2027, lignes: [pay('2027-01-12', 87.3)], ndf: [ndf('2026-12', 87.3)], compte: '625700', societe: 'fci', aujourdhui: '2027-03-30' });
  assert.deepEqual(r, []);
});

test('BLOQUANT D475 : branché dans la photo de la société : virement sans note = révision, résultat « à vérifier » ; notes absentes = dit', async () => {
  const { photoSociete } = await import('../api/_compta_etat.js');
  const fec = ['JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise',
    'BQ\tBanque\t1\t20260305\t625700\tFrais\t\t\tR1\t20260305\tVir Inst vers chelli Sg\t300,00\t0,00\t\t\t20260305\t\t',
    'BQ\tBanque\t1\t20260305\t512001\tBanque\t\t\tR1\t20260305\tVir Inst vers chelli Sg\t0,00\t300,00\t\t\t20260305\t\t'].join('\n');
  const cfg = { releves: { comptes: [{ compte: '512001' }], regles: [{ re: 'Vir Inst vers chelli Sg', compte: '625700', lib: 'Frais du gérant (note de frais)' }] }, liasse: { annees: {} } };
  const deps = { configSociete: cfg, at: 'x', auj: '2026-12-18', releves: async () => ({}), comptaTenue: async () => ({ texte: fec, erreurs: [] }), gestion: { premiereAnnee: 2026 } };
  const sans = await photoSociete('fci', 2026, { ...deps, ndf: async () => [] });
  assert.ok((sans.revision || []).some((x) => x.code === 'ndf-sans-note'), JSON.stringify(sans.revision));
  const absent = await photoSociete('fci', 2026, { ...deps, ndf: async () => undefined });
  assert.ok((absent.revision || []).some((x) => x.code === 'ndf-illisible'));
  const panne = await photoSociete('fci', 2026, { ...deps, ndf: async () => { throw new Error('OneDrive 500'); } });
  assert.ok((panne.revision || []).some((x) => x.code === 'ndf-illisible' && /500/.test(x.detail)));
});
