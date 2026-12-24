// Lot C2-2c5 (22/12/2026, règle 11 de l'utilisateur : une attestation ou un relevé annuel vaut pièce) : intérêts courus non échus au
// 31/12 du compte rémunéré lus sur son relevé annuel CONTRÔLÉ (entrée de documents « epargne ») ; la part de l'exercice est alors
// prouvée au centime au lieu d'être déduite du mot « trimestre ». Lecteur commun v2 : nom de produit suivi d'un chiffre accepté.
// Données inventées : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireReleveEpargne, VERSION_EPARGNE } from '../compta/faits/releve-epargne-pro.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { entreesDe, nomJeuDocuments } from '../api/_compta_faits_documents.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';

const TXT = (produit, numeros = ['00000000001']) => ['RELEVE ANNUEL', 'EPARGNE PROFESSIONNELLE', 'SITUATION AU 31.12.2030',
  ...numeros.flatMap((n) => [`        ${produit}`, `        n° ${n}`]), '        Souscrit le 01.01.2029',
  'VALORISATION EN CAPITAL DE VOTRE COMPTE', 'PROFESSIONNEL AU 31.12.2029 100,00', // inventé
  'Total des mouvements créditeurs de l\'année +50,00', 'Total des mouvements débiteurs de l\'année -20,00', // inventé
  'VALORISATION EN CAPITAL DE VOTRE COMPTE', 'PROFESSIONNEL AU 31.12.2030 130,00', // inventé
  'Intérêts bruts versés sur le compte pour cette période 3,00', 'Intérêts courus non échus au 31.12.2030 (1) 1,23'].join('\n'); // inventé

test('2c5-1 : lecteur v2 : produit suivi d\'un chiffre = un seul compte ; deux n° = à prouver ; ICNE lus', () => {
  assert.equal(VERSION_EPARGNE, 'releve-epargne-pro-ca-v2');
  const r = lireReleveEpargne(TXT('COMPTE EXCEDENT PROFESSIONNEL 2'));
  assert.deepEqual(r.aProuver, []);
  assert.deepEqual([r.interets && r.interets.icne, r.interets && r.interets.icne_au], [123, '31.12.2030']);
  assert.deepEqual(lireReleveEpargne(TXT('COMPTE EXCEDENT PROFESSIONNEL')).aProuver, [], 'forme sans chiffre inchangée');
  assert.ok(lireReleveEpargne(TXT('COMPTE EXCEDENT PROFESSIONNEL 2', ['00000000001', '00000000002'])).aProuver.includes('plusieurs comptes imprimés, ou compte introuvable'));
});

test('2c5-2 : config : entrée « factures » inchangée (même jeu), entrée « epargne » annuelle, famille 13 (lot chelsy-i13), reliée au journal', () => {
  const es = entreesDe('CHELSY');
  assert.deepEqual(es.map((x) => x.id), ['factures', 'epargne', 'loyer', 'dat']); // lot C2-2c7 : entrée « loyer » ; lot chelsy-dat : entrée « dat »
  const f = es[0];
  assert.deepEqual([f.lecteur, f.couverture, f.familles, f.compte], ['releve-factures-ca', 'mensuelle', [2], 'chelsy-ca-courant']);
  assert.equal(nomJeuDocuments('CHELSY', 'factures'), 'documents-chelsy');
  const e = es[1];
  assert.deepEqual([e.lecteur, e.couverture, e.familles], ['releve-epargne-pro-ca', 'annuelle', [13]]);
  assert.ok(new RegExp(e.motif).test('2030 - Relevé annuel épargne professionnelle - Chelsy Invest.pdf'));
  assert.equal(journalDe('CHELSY').od.interets_suivants.annuel, 'epargne');
  assert.equal(journalDe('CHELSY').od.interets_suivants.compte, e.compte);
});

// journal (données inventées, formes du test C1-J-1)
const CFG = journalDe('CHELSY');
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const CL = { colonnes: COL, compteurs: { lignes: 1 }, lignes: [['a5', 'chelsy-ca-excedent', '2029-05-01', 300, '01.05 Intérêts Du Trimestre 1', 'chelsy-interets', null, null, 'a-prouver', 'r', null]] };
const RL = { comptes: [{ compte: 'chelsy-ca-excedent', releves: [{ au: '2029-12-31', nouveau: 300 }] }] };
const SUIV = [{ id: 's2', compte: 'chelsy-ca-excedent', date: '2030-02-05', montant: 9200, libelle: '01.02 Intérêts Du Trimestre 1' }];
const args = { an: 2029, cfg: CFG, classement: CL, fec: [], releves: RL, suivants: SUIV, fiches: [], dat: null, gl: null };
const rem = (r) => r.statuts.filter((s) => s.quoi === 'intérêts du compte rémunéré payés en N+1');

test('2c5-3 : ICNE imprimé au 31/12 = OD prouvée au centime, aucune part déduite ni statut « à prouver »', () => {
  const r = journalEntite({ ...args, epargne: { doc: 'doc:x', icne: 4321, icneAu: '2029-12-31' } });
  const od = r.journal.ecritures.filter((e) => String(e.source).startsWith('courus-n1-'));
  assert.equal(od.length, 1);
  assert.equal(od[0].source, 'courus-n1-epargne');
  assert.deepEqual(od[0].lignes.map((l) => [l.compte, l.debit, l.credit, l.statut]), [[CFG.od.courus_compte, 4321, 0, 'prouve'], [CFG.od.produit_interets, 0, 4321, 'prouve']]);
  assert.deepEqual(rem(r), []);
  // ICNE imprimé à 0 : rien à courir, rien à prouver
  const z = journalEntite({ ...args, epargne: { doc: 'doc:x', icne: 0, icneAu: '2029-12-31' } });
  assert.equal(z.journal.ecritures.filter((e) => String(e.source).startsWith('courus-n1-')).length, 0);
  assert.deepEqual(rem(z), []);
});

test('2c5-4 : sans relevé contrôlé, ICNE d\'une autre date ou illisible : part déduite du trimestre, « à prouver » (inchangé)', () => {
  for (const ep of [null, { doc: null, icne: null, icneAu: null }, { doc: 'doc:x', icne: 4321, icneAu: '2029-11-30' }, { doc: 'doc:x', icne: null, icneAu: '2029-12-31' }, { doc: 'doc:x', icne: -1, icneAu: '2029-12-31' }]) {
    const r = journalEntite({ ...args, epargne: ep });
    const od = r.journal.ecritures.filter((e) => String(e.source).startsWith('courus-n1-'));
    assert.equal(od.length, 1, JSON.stringify(ep));
    assert.equal(od[0].source, 'courus-n1-s2');
    assert.ok(od[0].lignes.every((l) => l.statut === 'a-prouver'));
    assert.equal(rem(r).length, 1);
    assert.equal(rem(r)[0].statut, 'a-prouver');
  }
});

test('2c5-5 : serveur : relevé annuel contrôlé lu dans le jeu documents-chelsy-epargne (faits rangés, aucune relecture)', async () => {
  const jeuDoc = { cle: 'jeu:documents-chelsy-epargne:2029:x', valeur: { version_code: VERSION_EPARGNE, docs: [{ doc: 'doc:e', a_prouver: [], annee: '2029', texte_sha: 't' }] } };
  /** @type {any[]} */ const ranges = [];
  const faits = (icneAu) => ({
    jeuActif: async (/** @type {string} */ nom) => (nom === 'classement-chelsy' ? { cle: 'jeu:cl', valeur: CL } : nom === 'releves-chelsy' ? { cle: 'jeu:rl', valeur: RL } : nom === 'documents-chelsy-epargne' ? jeuDoc : null),
    faitsDuDoc: async (/** @type {string} */ type) => (type === 'releve-epargne' ? [['fait:e', { montant: 5, texte_sha: 't', champs: { etiquette: 'interets', icne: 77, icne_au: icneAu } }]] : []),
    lire: async () => new Map(), // lot journal-fige-1 : fiche de validation absente
    ajouter: async (/** @type {any[]} */ x) => { ranges.push(...x); return { ecrites: x.length }; }
  });
  const base = async (/** @type {string} */ c) => (c.startsWith('compta_lignes') ? SUIV.map((s) => ({ id: s.id, compte: s.compte, date_op: s.date, montant: s.montant, libelle: s.libelle })) : []);
  const r = await rangerJournalEntite(2029, 'CHELSY', { premiereAnnee: 2040, faits: /** @type {any} */ (faits('31.12.2029')), base, maintenant: new Date('2026-01-01T00:00:00Z') });
  assert.equal(r.ok, true);
  const jeu = ranges.find(([k]) => k.startsWith('jeu:journal-chelsy:'))[1];
  assert.equal(jeu.sources.epargne, jeuDoc.cle);
  const od = jeu.ecritures.find((e) => e.source === 'courus-n1-epargne');
  assert.deepEqual(od.lignes.map((l) => [l.debit, l.credit, l.statut]), [[77, 0, 'prouve'], [0, 77, 'prouve']]);
  ranges.length = 0;
  await rangerJournalEntite(2029, 'CHELSY', { premiereAnnee: 2040, faits: /** @type {any} */ (faits('30.11.2029')), base, maintenant: new Date('2026-01-01T00:00:00Z') });
  const jeu2 = ranges.find(([k]) => k.startsWith('jeu:journal-chelsy:'))[1];
  assert.ok(!jeu2.ecritures.some((e) => e.source === 'courus-n1-epargne'));
  assert.ok(jeu2.ecritures.some((e) => e.source === 'courus-n1-s2'));
});

test('2c5-6 : courus du DAT non imprimés : 518800 et 768000 restent « à prouver » même avec l\'ICNE du compte rémunéré prouvé', () => {
  const r = journalEntite({ ...args, dat: null, epargne: { doc: 'doc:x', icne: 4321, icneAu: '2029-12-31' } });
  const s = r.statuts.find((x) => x.quoi === 'intérêts courus du DAT');
  assert.deepEqual(s && s.comptes, [CFG.od.courus_dat, CFG.od.produit_interets]);
  assert.equal(r.journal.balance[CFG.od.courus_compte].statut, 'a-prouver');
  assert.equal(r.journal.balance[CFG.od.produit_interets].statut, 'a-prouver');
  const ok = journalEntite({ ...args, dat: { courus: { montant: 700, du: '2029-11-24', au: '2029-12-31' } }, epargne: { doc: 'doc:x', icne: 4321, icneAu: '2029-12-31' } });
  assert.ok(!ok.statuts.some((x) => x.quoi === 'intérêts courus du DAT'));
});

// Lot FCI-71i : ICNE imprimé = date de pièce lue (arrêté du relevé annuel) ; part déduite du trimestre = aucune date de pièce
test('71i-6 : courus-n1-epargne daté de l\'arrêté imprimé ; courus-n1-<id> (part déduite) sans date de pièce', () => {
  const r = journalEntite({ ...args, epargne: { doc: 'doc:x', icne: 4321, icneAu: '2029-12-31' } });
  assert.equal(r.journal.ecritures.find((e) => e.source === 'courus-n1-epargne').pieceDate, '2029-12-31');
  const d = journalEntite({ ...args, epargne: null });
  const x = d.journal.ecritures.find((e) => String(e.source).startsWith('courus-n1-'));
  assert.ok(x && x.source !== 'courus-n1-epargne' && !x.pieceDate);
});
