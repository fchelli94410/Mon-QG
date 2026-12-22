// Lot FCI-B3-78a-2a-1 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a2.md § 6-7) : écritures d'inventaire de l'appli
// construites depuis les ICNE imprimés lus et la config, JAMAIS depuis les lignes du cabinet ; option od.inventaire du moteur commun ;
// extourne d'ouverture « à prouver ». Données inventées, montants en centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventaireEntite, VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';

const ic = { id: 'ic', objet: 'o', comptes: ['511111'], regle: 'x', source: 'S', piece: 'pi', preuve: { type: 'icne', entrees: ['a', 'b'], contrepartie: '766666' } };
const cfgInv = { journaux: ['OD'], rubriques: [ic, { id: 'r2', objet: 'o2', comptes: ['222222'], regle: 'x', source: 'S', piece: 'p2' }] };
const e = (compte, piece, date, debit, credit) => ({ compte, piece, date, journal: 'OD', libelle: 'L', debit, credit });
const piece = (vals, p = 'P') => vals.flatMap((v) => [e('511111', p, '2030-12-31', v, 0), e('766666', p, '2030-12-31', 0, v)]);
const inv = (ecritures, valeurs, cfg = cfgInv) => inventaireEntite({ an: 2030, ecritures, refus: 0, comptesTotalLu: ['511111', '766666', '222222'], ecartsGl: 0, cfg, icne: { valeurs, docs: ['doc:a'], cles: ['jeu-a#doc:a'], manquantes: [] } });
const sur = (r, p = 'P') => r.pieces.find((x) => x.piece === p);

test('78a-2a-1-1 : ICNE prouvé → appli = une paire par ICNE imprimé, compte de la rubrique / contrepartie, au 31/12, preuves = clés des faits', () => {
  const p = sur(inv(piece([300, 100]), [100, 300]));
  assert.equal(p.statut, 'prouvee');
  assert.deepEqual(p.appli, { date: '2030-12-31', preuves: ['jeu-a#doc:a'], lignes: [
    { compte: '511111', debit: 100, credit: 0 }, { compte: '766666', debit: 0, credit: 100 }, { compte: '511111', debit: 300, credit: 0 }, { compte: '766666', debit: 0, credit: 300 }] });
  assert.ok(p.lignes.every((l) => l.valeur === 'lu-cabinet'), 'les lignes du cabinet restent pour la comparaison');
});

test('78a-2a-1-2 : un montant du cabinet modifié ne change jamais l\'écriture de l\'appli (au pire la pièce redevient à prouver, sans appli)', () => {
  const p = sur(inv(piece([300, 101]), [100, 300]));
  assert.equal(p.statut, 'a-prouver'); assert.equal(p.appli, undefined);
  const q = sur(inv([...piece([100]), e('511111', 'P', '2030-12-31', 0, 0)], [100]));
  if (q.appli) assert.deepEqual(q.appli.lignes.map((l) => l.debit + l.credit), [100, 100]);
});

test('78a-2a-1-3 : rubrique à 2 comptes, pièce à prouver, autre rubrique : aucune appli', () => {
  const deux = { ...cfgInv, rubriques: [{ ...ic, comptes: ['511111', '511112'] }] };
  assert.equal(sur(inv(piece([100]), [100], deux)).appli, undefined);
  const r = inv([...piece([100]), e('222222', 'Q', '2030-12-31', 50, 0), e('766666', 'Q', '2030-12-31', 0, 50)], [100]);
  assert.equal(sur(r, 'Q').appli, undefined);
  assert.equal(VERSION_INVENTAIRE, 'inventaire-entite-13');
});

// journal : option od.inventaire
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const BASE = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { it: '768000' } };
const jr = (cfg, x = {}) => journalEntite({ an: 2030, cfg, classement: { colonnes: COL, compteurs: { lignes: 0 }, lignes: [] }, fec: x.fec || [], releves: null, suivants: [], fiches: [], dat: null, gl: null, inventaire: x.inventaire });
const jeu = (pieces, version = VERSION_INVENTAIRE) => ({ version_code: version, pieces });
const pProuvee = { journal: 'OD', piece: 'P', date: '2030-12-31', statut: 'prouvee', raisons: [], lignes: [{ compte: '511111' }, { compte: '766666' }], appli: { date: '2030-12-31', preuves: ['jeu-a#doc:a'], lignes: [{ compte: '511111', debit: 100, credit: 0 }, { compte: '766666', debit: 0, credit: 100 }] } };
const pSans = { journal: 'OD', piece: 'T', date: '2030-12-31', statut: 'prouvee', raisons: [], lignes: [{ compte: '503000' }, { compte: '627000' }] };
const pAP = { journal: 'OD', piece: 'Q', date: '2030-12-31', statut: 'a-prouver', raisons: ['pièce non lue (inventée)'], lignes: [{ compte: '222222' }, { compte: '766666' }] };

test('78a-2a-1-4 : od.inventaire : pièce avec appli = écriture OD prouvée ; sans appli ou à prouver = statut à prouver avec ses comptes', () => {
  const r = jr({ ...BASE, od: { inventaire: { journal: 'OD' } } }, { inventaire: jeu([pProuvee, pSans, pAP]) });
  const ecr = r.journal.ecritures.filter((x) => String(x.source).startsWith('inv-'));
  assert.equal(ecr.length, 1);
  assert.deepEqual(ecr[0].lignes.map((y) => [y.compte, y.debit, y.credit, y.statut, y.preuve]), [['511111', 100, 0, 'prouve', 'jeu-a#doc:a'], ['766666', 0, 100, 'prouve', 'jeu-a#doc:a']]);
  const st = r.journal.statuts || r.statuts;
  const t = st.find((s) => /T$/.test(s.quoi)); const q = st.find((s) => /Q$/.test(s.quoi));
  assert.match(t.raison, /non construite/); assert.deepEqual(t.comptes, ['503000', '627000']);
  assert.match(q.raison, /pièce non lue/); assert.deepEqual(q.comptes, ['222222', '766666']);
});

test('78a-2a-1-5 : jeu absent ou d\'une autre version : statut à prouver, aucune OD ; sans option : rien (Chelsy)', () => {
  for (const x of [undefined, jeu([pProuvee], 'inventaire-entite-1')]) {
    const r = jr({ ...BASE, od: { inventaire: { journal: 'OD' } } }, { inventaire: x });
    assert.equal(r.journal.ecritures.filter((y) => String(y.source).startsWith('inv-')).length, 0);
    assert.ok((r.journal.statuts || r.statuts).some((s) => s.quoi === 'écritures d\'inventaire' && s.statut === 'a-prouver'));
  }
  const r = jr({ ...BASE }, { inventaire: jeu([pProuvee]) });
  assert.equal(r.journal.ecritures.filter((y) => String(y.source).startsWith('inv-')).length, 0);
  assert.equal(journalDe('CHELSY').od && journalDe('CHELSY').od.inventaire, undefined);
});

test('78a-2a-1-6 : extourne d\'ouverture : ses deux jambes à prouver quand ouverture.a_prouver est réglé ; solde 768000', () => {
  const fecL = (compte, debit = 0, credit = 0) => ({ compte_fec: compte, date: '2029-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit, credit } });
  const fec = [fecL('518000', 120, 0), fecL('512001', 5000, 0), fecL('101000', 0, 5120)]; // inventé
  const cfg = { ...BASE, od: { produit_interets: '768000', extourne: ['518000'] }, ouverture: { code: 'AN', a_prouver: 'à-nouveau inventé à prouver' } };
  const j = jr(cfg, { fec }).journal;
  const ext = j.ecritures.find((x) => String(x.source).startsWith('extourne-'));
  assert.ok(ext.lignes.every((y) => y.statut === 'a-prouver' && /extourne/.test(y.raison)));
  assert.equal(j.balance['768000'].solde, 120); assert.equal(j.balance['768000'].statut, 'a-prouver');
  const j0 = jr({ ...cfg, ouverture: { code: 'AN' } }, { fec }).journal;
  assert.ok(j0.ecritures.find((x) => String(x.source).startsWith('extourne-')).lignes.every((y) => y.statut === 'prouve'), 'sans option : comme avant');
});
