// Lot FCI-B2-3-5b (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-5b.md v2.1, relu « pro ») : pièce des intérêts de
// comptes courants et solde du compte d'intérêts prouvés par les intérêts imprimés des rapports des conventions. Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventaireEntite } from '../compta/faits/inventaire-entite.js';
import { RAISONS_INTERETS_CC as R, NOTES_INTERETS_CC as N } from '../compta/faits/interets-entite.js';

const I = '455870', P = '763800', C1 = '455001', C2 = '455002';
const rub = { id: 'interets-cc', objet: 'o', comptes: [I, P], regle: 'x', source: 'S', piece: 'pi', preuve: { type: 'interets-conventions', compte: I, produit: P, prefixe: '^Int CC - ' } };
const soldes = { racines: ['455'], comptes: [], fouille: '', pieces: {}, preuve: { entree: 'conventions', racine: '455', titulaire: '^ENTITE$' }, interets: { compte: I } };
const cfg = { journaux: ['DK', 'OD'], rubriques: [rub], soldes, aNouveaux: undefined };
const e = (compte, piece, date, debit, credit, journal = 'DK', libelle = 'L') => ({ compte, piece, date, journal, libelle, debit, credit });
const piece = (l = [['ALPHA', 1000], ['BETA', 2000]], p = 'RICC', d = '2030-12-31', j = 'DK') => [...l.map(([n, m]) => e(I, p, d, m, 0, j, `Int CC - ${n}`)), e(P, p, d, 0, l.reduce((s, [, m]) => s + m, 0), j, 'Décompte')];
const fait = (cle, titulaire, montant, sens = 'crediteur') => ({ cle, titulaire, montant, sens, cleSolde: `s${cle}` });
const rap = (doc, denomination, interets = [], interetsAProuver = [], extra = []) => ({ doc, denomination, soldes: [{ cle: `k${doc}`, titulaire: 'ENTITE', sens: 'crediteur', montant: 50000 }, ...extra], interets, interetsAProuver });
const CONV = [rap('dA', 'ALPHA', [fait('iA', 'ENTITE', 1000), fait('iA2', 'AUTRE', 7)]), rap('dB', 'BETA', [fait('iB', 'ENTITE', 2000)])];
const tot = (ec) => { const t = {}; for (const x of ec) { const s = (t[x.compte] = t[x.compte] || { debit: 0, credit: 0, solde: 0 }); s.debit += x.debit; s.credit += x.credit; s.solde += x.debit - x.credit; } return t; };
const run = ({ ec = piece(), conv = CONV } = {}) => inventaireEntite({ an: 2030, ecritures: ec, refus: 0, comptesTotalLu: [...new Set(ec.map((x) => x.compte))], ecartsGl: 0, cfg, totauxGl: tot(ec), conventions: conv });
const pc = (r, p = 'RICC') => r.pieces.find((x) => x.piece === p);
const sol = (r) => r.soldes.find((x) => x.compte === I);

test('B35b-1 : pièce et solde prouvés (2 sociétés, solde = Σ), notes, preuves', () => {
  const r = run();
  assert.deepEqual(r.erreurs.filter((x) => !/journal/.test(x)), []);
  assert.equal(pc(r).statut, 'prouvee'); assert.deepEqual(pc(r).notes, [N.N1]); assert.deepEqual(pc(r).preuves, ['dA', 'dB', 'iA', 'iB']);
  assert.equal(sol(r).statut, 'prouvee'); assert.deepEqual(sol(r).notes, [N.N4]); assert.equal(sol(r).solde, 3000);
});

test('B35b-2 : raisons de la pièce, dans l\'ordre R1, R2, R4, R5, R8, R6, R7', () => {
  const ko = (o, raison, p = 'RICC') => { const x = pc(run(o), p); assert.equal(x.statut, 'a-prouver'); assert.ok(x.raisons.includes(raison), `${raison} / ${x.raisons}`); };
  ko({ conv: [] }, R.R1);
  ko({ conv: { horsControle: 1 } }, R.R1);
  ko({ ec: piece(undefined, 'RICC', '2030-12-30') }, R.R2);
  ko({ ec: [...piece(), e(P, 'X', '2030-06-01', 0, 5, 'BQ')] }, R.R4); // 2e crédit du produit hors journaux d'inventaire
  ko({ ec: [...piece(), e(I, 'X', '2030-06-01', 1000, 0, 'BQ', 'Int CC - ALPHA')] }, R.R4); // même ligne dans un journal de banque
  ko({ ec: [...piece(), e('761000', 'X', '2030-06-01', 0, 2000, 'BQ')] }, R.R4); // crédit 76 d'un autre compte de même montant
  ko({ ec: piece([['GAMMA', 1000], ['BETA', 2000]]) }, R.R5); // nom non lié
  ko({ conv: [...CONV, rap('dC', 'ALPHA BIS', [fait('iC', 'ENTITE', 1000)])] }, R.R5); // nom lié à 2 rapports
  ko({ ec: piece([['ALPHA', 1000], ['ALPHA', 1000], ['BETA', 2000]]) }, R.R8); // rapport désigné par 2 lignes
  ko({ ec: [...piece(), ...piece([['BETA', 2000]], 'RICC2')] }, R.R8, 'RICC2'); // même intérêt dans 2 pièces : les deux
  ko({ ec: [...piece(), ...piece([['BETA', 2000]], 'RICC2')] }, R.R8);
  ko({ conv: [rap('dA', 'ALPHA', [fait('iA', 'ENTITE', 1000, 'debiteur')]), CONV[1]] }, R.R6); // sens débiteur
  ko({ conv: [rap('dA', 'ALPHA', [], [{ cle: 'n', titulaire: 'ENTITE', raison: 'x' }]), CONV[1]] }, R.R6); // non lu pour l'entité
  ko({ conv: [rap('dA', 'ALPHA', [fait('iA', 'ENTITE', 1000)], [{ cle: 'n', titulaire: null, raison: 'x' }]), CONV[1]] }, R.R6); // sans titulaire
  ko({ conv: [rap('dA', 'ALPHA', [fait('iA', 'ENTITE', 999)]), CONV[1]] }, R.R7); // montant faux
});

test('B35b-3 : raisons du solde (S2, S3, S4, S5, S6, S7) ; pièce prouvée avec note S4 si intérêts imprimés sans ligne', () => {
  const ko = (o, raison) => { const x = sol(run(o)); assert.equal(x.statut, 'a-prouver'); assert.ok(x.raisons.includes(raison), `${raison} / ${x.raisons}`); };
  const cfgAn = { ...cfg, aNouveaux: { journal: 'AN', resultat: { benefice: '120000', perte: '129000' }, source: 's' } };
  const ec = [...piece(), e(I, 'AN1', '2030-01-01', 5, 0, 'AN'), e(C1, 'AN1', '2030-01-01', 0, 5, 'AN')];
  const x = inventaireEntite({ an: 2030, ecritures: ec, refus: 0, comptesTotalLu: [I, P, C1], ecartsGl: 0, cfg: cfgAn, totauxGl: tot(ec), conventions: CONV });
  assert.ok(sol(x).raisons.includes(R.S2));
  ko({ ec: piece([['ALPHA', 999], ['BETA', 2000]]) }, R.S3); // ligne dans une pièce non prouvée
  const sans = [...CONV, rap('dC', 'GAMMA', [fait('iC', 'ENTITE', 300)])];
  const r = run({ conv: sans });
  assert.equal(pc(r).statut, 'prouvee'); assert.ok(pc(r).notes.includes(R.S4)); assert.ok(sol(r).raisons.includes(R.S4)); assert.ok(!sol(r).raisons.includes(R.S7));
  ko({ conv: [...CONV, rap('dC', 'GAMMA', [fait('iC', 'ENTITE', 300, 'debiteur')])] }, R.S5);
  ko({ conv: [...CONV, rap('dC', 'GAMMA', [], [{ cle: 'n', titulaire: null, raison: 'x' }])] }, R.S6); // entrée sans titulaire ailleurs
  ko({ conv: [...CONV, rap('dC', 'GAMMA', [fait('iC', 'ENTITE HOLDING', 300)])] }, R.S6); // titulaire proche
  ko({ conv: [...CONV, rap('dC', 'GAMMA', [], [{ cle: 'n', titulaire: 'ENTITE HOLDING', raison: 'x' }])] }, R.S6); // entrée à prouver d'un titulaire proche
  // S7 : solde ≠ Σ (écriture d'un même rapport passée en deux pièces prouvées impossible ; ici : le cabinet a extourné une partie dans la pièce)
  const ec7 = [e(I, 'RICC', '2030-12-31', 1000, 0, 'DK', 'Int CC - ALPHA'), e(I, 'RICC', '2030-12-31', 2000, 0, 'DK', 'Int CC - BETA'), e(P, 'RICC', '2030-12-31', 0, 3000, 'DK')];
  const conv7 = [rap('dA', 'ALPHA', [fait('iA', 'ENTITE', 1000)]), rap('dB', 'BETA', [fait('iB', 'ENTITE', 2000)]), rap('dD', 'DELTA', [fait('iD', 'AUTRE', 1)])];
  assert.equal(sol(run({ ec: ec7, conv: conv7 })).statut, 'prouvee');
  const r7 = inventaireEntite({ an: 2030, ecritures: ec7, refus: 0, comptesTotalLu: [I, P], ecartsGl: 0, cfg, totauxGl: { ...tot(ec7), [I]: { debit: 3000, credit: 0, solde: 3001 } }, conventions: conv7 }); // inventé
  assert.equal(sol(r7).statut, 'a-prouver');
});

test('B35b-4 : compte d\'intérêts absent du grand livre mais intérêts imprimés : ligne ajoutée à prouver (S4) ; aucun rapport : pas de ligne', () => {
  const ec = [e(C1, 'Z', '2030-03-01', 100, 0, 'OD'), e(C2, 'Z', '2030-03-01', 0, 100, 'OD')];
  const r = inventaireEntite({ an: 2030, ecritures: ec, refus: 0, comptesTotalLu: [C1, C2], ecartsGl: 0, cfg, totauxGl: tot(ec), conventions: CONV });
  assert.equal(sol(r).statut, 'a-prouver'); assert.equal(sol(r).solde, null); assert.deepEqual(sol(r).raisons, [R.S4]);
  const r0 = inventaireEntite({ an: 2030, ecritures: ec, refus: 0, comptesTotalLu: [C1, C2], ecartsGl: 0, cfg, totauxGl: tot(ec), conventions: [] });
  assert.equal(sol(r0), undefined);
});

test('B35b-5 : non-régression : compte courant prouvé par le lien de noms inchangé, compte d\'intérêts hors du lien', () => {
  const ec = [...piece(), e(C1, 'V', '2030-03-01', 50000, 0, 'OD'), e('512000', 'V', '2030-03-01', 0, 50000, 'OD')];
  const t = { ...tot(ec), [C1]: { debit: 50000, credit: 0, solde: 50000, lib: 'C/C ALPHA' }, [I]: { ...tot(ec)[I], lib: 'Intérêts ALPHA' } };
  const r = inventaireEntite({ an: 2030, ecritures: ec, refus: 0, comptesTotalLu: [...new Set(ec.map((x) => x.compte))], ecartsGl: 0, cfg, totauxGl: t, conventions: CONV });
  assert.equal(r.soldes.find((x) => x.compte === C1).statut, 'prouvee'); assert.equal(sol(r).statut, 'prouvee');
});
