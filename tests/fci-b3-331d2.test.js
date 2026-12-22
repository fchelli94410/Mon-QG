// Lot FCI-B3-33-1d-2 (liste des cas /mnt/project-files/refaire-zero/fci/cas-B3-33-1d2.md relue « pro ») : compte du grand livre fait
// SEULEMENT d'à-nouveaux détaillés de solde nul, absent de l'appli (solde de clôture N-1 nul) → cause « an-solde-nul ». Données INVENTÉES.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparer } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';

const t = (d, c) => ({ debit: d, credit: c, solde: d - c });
const J = { balance: {}, ecritures: [], auxiliaires: {} };
const CFG = { ouverture: { code: 'AN', an_solde_nul: true } };
const E = (compte, journal, date, debit, credit) => ({ compte, journal, date, debit, credit });
const OK = [E('459999', 'AN', '2030-01-01', 50000, 0), E('459999', 'AN', '2030-01-01', 0, 30000), E('459999', 'AN', '2030-01-01', 0, 20000)];
const GL = (plus = {}) => ({ totaux: { 459999: t(50000, 50000), ...plus }, ecritures: { egaux: ['459999'] } });
const opts = (o = {}) => ({ an: 2030, ecrituresGl: OK, fecRange: true, anAppli: new Set(), ...o });
const cause = (r) => r.lignes.find((l) => l.gl === '459999').cause;

test('331d2-1 : toutes les conditions → « an-solde-nul »', () => {
  assert.equal(cause(comparer(J, GL(), CFG, new Set(), opts())), 'an-solde-nul');
});

test('331d2-2 : chaque condition manquante → pas de cause', () => {
  const nul = (r) => assert.equal(cause(r), null);
  nul(comparer(J, GL(), { ouverture: { code: 'AN' } }, new Set(), opts())); // option absente
  nul(comparer(J, GL(), CFG, new Set(), undefined)); // aucune donnée
  assert.equal(cause(comparer({ ...J, balance: { 459999: { debit: 100, credit: 100, solde: 0, statut: 'prouve' } } }, GL(), CFG, new Set(), opts())), 'solde-egal'); // appli avec jambe : règle existante, jamais « an-solde-nul »
  nul(comparer(J, { totaux: { 459999: t(50000, 40000) }, ecritures: { egaux: ['459999'] } }, CFG, new Set(), opts())); // solde ≠ 0
  nul(comparer(J, GL(), CFG, new Set(), opts({ ecrituresGl: [...OK.slice(0, 2), E('459999', 'OD', '2030-01-01', 0, 20000)] }))); // autre journal
  nul(comparer(J, GL(), CFG, new Set(), opts({ ecrituresGl: [...OK.slice(0, 2), E('459999', 'AN', '2030-01-02', 0, 20000)] }))); // autre date
  nul(comparer(J, GL(), CFG, new Set(), opts({ ecrituresGl: OK.slice(0, 2) }))); // Σ ≠ total
  nul(comparer(J, { totaux: GL().totaux, ecritures: { egaux: [] } }, CFG, new Set(), opts())); // écritures du compte non égales / refusées
  nul(comparer(J, GL(), CFG, new Set(), opts({ fecRange: false }))); // FEC N-1 absent
  nul(comparer(J, GL(), CFG, new Set(), opts({ anAppli: new Set(['459999']) }))); // à-nouveau de l'appli
  assert.equal(comparer(J, { totaux: { 659999: t(50000, 50000) }, ecritures: { egaux: ['659999'] } }, CFG, new Set(), opts({ ecrituresGl: OK.map((x) => ({ ...x, compte: '659999' })) })).lignes.find((l) => l.gl === '659999').cause, null); // classe 6/7 exclue
  assert.equal(comparer(J, { totaux: { 459999: t(0, 0) }, ecritures: { egaux: ['459999'] } }, CFG, new Set(), opts({ ecrituresGl: [] })).lignes.find((l) => l.gl === '459999').egal, true); // débit nul : égal, aucune cause à donner
});

test('331d2-3 : compte « à prouver » garde la cause « a-prouver »', () => {
  assert.equal(cause(comparer(J, GL(), CFG, new Set(['459999']), opts())), 'a-prouver');
});

test('331d2-4 : FCI : option réglée sur le journal d\'ouverture', () => {
  assert.equal(journalDe('FCI').ouverture.an_solde_nul, true);
});

// ---------- chargement serveur : faits « ecriture » du texte en vigueur, refus exclus ; option absente = null ----------
import { ecrituresGlDe } from '../api/_compta_journal_entite.js';
test('331d2-5 : ecrituresGlDe : texte en vigueur seul, refus exclus, option absente → null, document absent → null', async () => {
  const D = `doc:${'a'.repeat(64)}:gl-x`;
  const fv = (ts, champs, ref = '459999') => [`k${Math.random()}`, { reference: ref, date: '2030-01-01', texte_sha: ts, champs }];
  const faits = {
    lire: async (cles) => new Map(cles.filter((k) => k === D).map((k) => [k, { texte_sha: 't1' }])),
    faitsDuDoc: async () => [fv('t1', { etiquette: 'ecriture', journal: 'AN', debit: 500, credit: 0 }), fv('t0', { etiquette: 'ecriture', journal: 'AN', debit: 9, credit: 0 }),
      fv('t1', { etiquette: 'ecriture', refus: 'illisible' }), fv('t1', { debit: 1, credit: 1 })]
  };
  const r = await ecrituresGlDe(CFG, { docs: [D] }, faits);
  assert.deepEqual(r, [{ compte: '459999', journal: 'AN', date: '2030-01-01', debit: 500, credit: 0 }]);
  assert.equal(await ecrituresGlDe({ ouverture: { code: 'AN' } }, { docs: [D] }, faits), null);
  assert.equal(await ecrituresGlDe(CFG, { docs: [`doc:${'b'.repeat(64)}:gl-x`] }, faits), null);
});
