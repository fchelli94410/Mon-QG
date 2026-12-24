// Lot FCI-72a (fiche docs/lancements/LOT-FCI-72a.json, avis « pro ») : n° de facture porté par plusieurs factures lues ; l'encaissement
// qui cite ce n°, désigne le client et égale au centime le TTC d'une seule version la désigne. Clients, n° et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerBanqueEntite, reglesDe } from '../compta/faits/banque-entite.js';
import { RAISONS_VENTES as R, versionPossible } from '../compta/faits/ventes-entite.js';
import { RAISONS_FACTURES as RF } from '../compta/faits/facture-emise.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { createHash } from 'node:crypto';
import { rangerDocuments, ventesControlees, ventesDuJeu } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { chiffresSociete } from '../api/_config.js';

const D = RF.double, DB = RF.doublon;
// ---- classement (famille 12) ----
const CFG = reglesDe('FCI');
const L = (id, date, montant, libelle) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
const V = (cle, numero, date, client, ttc, raisons = [D]) => ({ cle, numero, date, client, ttc, aProuver: raisons[0] || null, raisons });
const juge = (lignes, ventes) => { const j = jugerBanqueEntite({ an: 2025, lignes, cfg: CFG, ventes }); return { j, par: Object.fromEntries(j.lignes.map((l) => [l.id, l])) }; };

test('72a-1 : deux versions d\'un n°, la ligne cite le n°, le client et le TTC d\'une seule : reliée à celle-là, sans créance', () => {
  const v = [V('doc:806a', '806', '2025-05-06', 'CLIENT ALPHA', 90000), V('doc:806b', '806', '2025-05-06', 'CLIENT ALPHA', 80000)]; // inventé
  const { j, par } = juge([L('a', '2025-06-20', 80000, 'Virement Client Alpha | Fact 806')], v); // inventé
  assert.equal(par.a.statut, 'reliee'); assert.equal(par.a.preuve, 'doc:806b');
  assert.deepEqual(j.sansLigne, [], 'versions à prouver : jamais en reste dû');
});

test('72a-2 : refus : deux versions au même TTC, aucun TTC égal, autre raison bloquante, version datée après, aucune raison de version', () => {
  const ligne = [L('a', '2025-06-20', 80000, 'Virement Client Alpha | Fact 806')]; // inventé
  const cas = [
    [V('doc:x', '806', '2025-05-06', 'CLIENT ALPHA', 80000), V('doc:y', '806', '2025-05-07', 'CLIENT ALPHA', 80000)], // inventé
    [V('doc:x', '806', '2025-05-06', 'CLIENT ALPHA', 90000), V('doc:y', '806', '2025-05-07', 'CLIENT ALPHA', 70000)], // inventé
    [V('doc:x', '806', '2025-05-06', 'CLIENT ALPHA', 90000), V('doc:y', '806', '2025-05-07', 'CLIENT ALPHA', 80000, [D, RF.ambigue])], // inventé
    [V('doc:x', '806', '2025-05-06', 'CLIENT ALPHA', 90000), V('doc:y', '806', '2025-06-21', 'CLIENT ALPHA', 80000)], // inventé
    [V('doc:x', '806', null, 'CLIENT ALPHA', 90000, [RF.ambigue]), V('doc:y', '806', '2025-05-07', 'CLIENT ALPHA', 80000, [])] // inventé
  ];
  for (const [k, v] of cas.entries()) { const { par } = juge(ligne, v); assert.equal(par.a.raison, R.double, `cas ${k}`); assert.equal(par.a.statut, 'a-prouver'); }
});

test('72a-3 : n° porté par deux clients : chaque client juge sa version ; ligne qui imprime les deux clients : « double »', () => {
  const v = [V('doc:g', '812', '2025-04-02', 'CLIENT GAMMA', 30000), V('doc:p', '812', '2025-08-14', 'CLIENT ALPHA', 12000, [D, DB, RF.ordre].filter((r) => r !== RF.ordre)), // inventé
    V('doc:p2', '813', '2025-08-14', 'CLIENT ALPHA', 12000, [DB])]; // inventé
  const { par } = juge([L('a', '2025-11-20', 12000, 'Virement Client Alpha | Fact 812'), L('b', '2025-11-21', 30000, 'Virement Client Gamma | Fact 812'), // inventé
    L('c', '2025-11-22', 12000, 'Virement Client Alpha Client Gamma | Fact 812'), L('d', '2025-11-23', 12000, 'Virement Client Alpha | Fact 813')], v); // inventé
  assert.equal(par.a.preuve, 'doc:p'); assert.equal(par.b.preuve, 'doc:g');
  assert.equal(par.c.raison, R.double);
  assert.match(par.d.raison, new RegExp(`^${R.facture}`), 'jumeau cité seul : facture à prouver, jamais relié');
});

test('72a-4 : version payée en deux lignes du même exercice : reliée ; une partie seulement dans l\'exercice : « double »', () => {
  const v = [V('doc:x', '806', '2025-05-06', 'CLIENT ALPHA', 90000), V('doc:y', '806', '2025-05-06', 'CLIENT ALPHA', 80000)]; // inventé
  const { par } = juge([L('a', '2025-06-20', 50000, 'Virement Client Alpha | Fact 806'), L('b', '2025-07-20', 30000, 'Virement Client Alpha | Fact 806')], v); // inventé
  assert.equal(par.a.preuve, 'doc:y'); assert.equal(par.b.preuve, 'doc:y');
  const seule = juge([L('a', '2025-06-20', 50000, 'Virement Client Alpha | Fact 806')], v).par; // inventé
  assert.equal(seule.a.raison, R.double);
});

test('72a-5 : versionPossible : au moins une raison de version, aucune autre', () => {
  assert.equal(versionPossible({ raisons: [D] }), true); assert.equal(versionPossible({ raisons: [D, DB] }), true);
  assert.equal(versionPossible({ raisons: [] }), false); assert.equal(versionPossible({}), false);
  assert.equal(versionPossible({ raisons: [D, RF.nom] }), false);
});

// ---- journal (VE, TVA à l'encaissement, lettrage) ----
const AN = 2030, COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const VE = { journal: 'VE', journal_tva: 'OD', regles: ['ve'], client: '411000', tva_attente: '445863', tva_collectee: '445712', produits: { CALPHA: '706001', CBETA: '706002' } };
const JC = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { bt: '512300' }, journaux: { bt: { code: 'BQ3' } }, contreparties: { ve: '411000' },
  aux_libelle: { regles: ['ve'], obligatoire: true, alias: { 'ALPHA SOFT': 'CALPHA', 'BETA LAB': 'CBETA' } }, ventes: VE };
const GL = { totaux: { 706001: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS ALPHA SOFT' }, 706002: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS BETA LAB' } }, a_prouver: [] };
const fac = (cle, numero, ttc, raisons = [D], o = {}) => ({ cle, numero, date: `${AN}-03-31`, client: 'ALPHA SOFT SAS', ttc, ht: ttc - ttc / 6, tva: ttc / 6, aProuver: raisons[0] || null, raisons, ...o }); // inventé
const enc = (id, montant, preuve, o = {}) => ({ id, date: `${AN}-04-15`, montant, libelle: 'VIR ALPHA SOFT', statut: 'reliee', preuve, ...o }); // inventé
const ligne = (x) => [x.id, 'bt', x.date, x.montant, x.libelle, 've', 'piece', 14, x.statut, x.raison || null, null, x.preuve];
const jr = (factures, encs) => { const lignes = encs.map(ligne); return journalEntite({ an: AN, cfg: JC, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: GL, ventes: { lu: true, factures, manques: [] } }); };
const ves = (r) => r.journal.ecritures.filter((x) => String(x.source).startsWith('vente-'));
const st = (r, n) => r.statuts.filter((x) => x.quoi === `facture émise ${n}`);

test('72a-6 : journal : version payée écrite (TTC lu, TVA virée, lettrée) ; autre version à prouver « version non retenue » + statut TVA', () => {
  const r = jr([fac('doc:a', '101', 1800), fac('doc:b', '101', 1200)], [enc('l1', 1200, 'doc:b')]); // inventé
  const v = ves(r); assert.equal(v.length, 1);
  assert.equal(v[0].lignes.find((l) => l.compte === '411000').debit, 1200);
  assert.match(v[0].lignes[0].preuve, /^doc:b ; .*version désignée par l'encaissement/);
  assert.ok(r.journal.ecritures.some((x) => x.source === 'tva-enc-101-l1'), 'TVA virée à l\'encaissement');
  assert.equal(v[0].lignes.find((l) => l.compte === '411000').lettrage, '101');
  assert.equal(r.journal.ecritures.find((x) => x.source === 'l1').lignes.find((y) => y.compte === '411000').lettrage, '101', 'encaissement lettré');
  assert.match(st(r, '101')[0].raison, /^vente : version non retenue du n° 101 \(version désignée par l.encaissement : doc:b\) ; à fournir : avoir, facture rectificative/);
  assert.ok(r.statuts.some((x) => x.quoi === 'TVA collectée' && /facture 101 \(version non retenue\)/.test(x.raison)));
});

test('72a-7 : journal : jumeau « doublon possible » de la version payée : jamais écrit, « même vente … comptée une fois »', () => {
  const r = jr([fac('doc:p', '102', 1200, [D, DB]), fac('doc:t', '103', 1200, [DB]), fac('doc:g', '102', 600, [D], { client: 'BETA LAB SARL', date: `${AN}-02-01` })], [enc('l1', 1200, 'doc:p')]); // inventé
  assert.deepEqual(ves(r).map((x) => x.source), ['vente-102']);
  assert.match(st(r, '103')[0].raison, /^vente : même vente que la facture 102 payée, comptée une fois ; à fournir/);
  assert.ok(st(r, '102').some((x) => x.raison === D), 'n° porté par un autre client : raison d\'avant (lot 72b)');
});

test('72a-8 : journal : somme reliée ≠ TTC, version sans raison de version, ligne non reliée : rien écrit, raisons d\'avant', () => {
  for (const [fs, es] of [
    [[fac('doc:a', '101', 1800), fac('doc:b', '101', 1200)], [enc('l1', 1000, 'doc:b')]],
    [[fac('doc:a', '101', 1800, [RF.ambigue]), fac('doc:b', '101', 1200, [], { aProuver: D })], [enc('l1', 1200, 'doc:b')]],
    [[fac('doc:a', '101', 1800), fac('doc:b', '101', 1200)], [enc('l1', 1200, 'doc:b', { statut: 'a-prouver' })]]
  ]) {
    const r = jr(fs, es); // inventé
    assert.equal(ves(r).length, 0);
    assert.ok(st(r, '101').every((x) => !/version non retenue/.test(x.raison)));
  }
});

test('72a-9 : journal : facture sans double : inchangée', () => {
  const r = jr([fac('doc:a', '101', 1200, [])], [enc('l1', 1200, 'doc:a')]); // inventé
  assert.equal(ves(r).length, 1); assert.ok(!/version désignée/.test(ves(r)[0].lignes[0].preuve));
});

test('72a-10 : ventesControlees et ventesDuJeu rendent toutes les raisons bloquantes du lecteur (champ raisons), « ordre » exclu', async () => {
  const siren = String(chiffresSociete('fci').siren).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
  const t = (n, date, ttc, tva = '200.00') => [' EMETTEUR - 1 rue Exemple', '      CLIENT ALPHA', '      2 rue du Client', '      FACTURE', ' Date    Numéro de facture    Votre référence', ` ${date}     ${n}     REF${n}`,
    ' Base HT   Taux TVA   Montant TVA   Total HT  1,000.00 €', ` 1,000.00 €   20.00   ${tva} €   Total TVA  ${tva} €`, ` Total TTC  ${ttc}`, ` Siren ${siren} 000 17`].join('\n'); // inventé
  const textes = { a: t('904', '10/03/2025', '1,200.00 €'), b: t('904', '10/03/2025', '1,250.00 €', '250.00'), c: t('903', '20/03/2025', '1,500.00 €') }; // inventé
  const fichiers = [{ id: 'a', nom: '2025-03-10 - Facture 904 - FCI.pdf' }, { id: 'b', nom: '2025-03-10 - Facture 904 - copie 2 - FCI.pdf' }, { id: 'c', nom: '2025-03-20 - Facture 903 - FCI.pdf' }];
  const sha = (x) => createHash('sha256').update(x).digest('hex');
  const faits = creerFaits(stockageMemoire());
  const d = { faits, lister: async () => ({ ok: true, fichiers, horsMotif: [] }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') };
  const r = await rangerDocuments('at', 2025, { documents: Object.keys(textes).map((id) => ({ id, empreinte: sha(textes[id]), texte: textes[id] })) }, d, 'FCI', 'ventes');
  assert.equal(r.ok, true, r.erreur);
  for (const liste of [await ventesControlees(2025, 'FCI', faits), (await ventesDuJeu(2025, 'FCI', faits)).factures]) {
    const v904 = liste.filter((x) => x.numero === '904'), v903 = liste.find((x) => x.numero === '903');
    assert.equal(v904.length, 2);
    for (const x of v904) assert.ok(x.raisons.includes(D) && x.raisons.every((y) => y !== RF.ordre), JSON.stringify(x.raisons));
    assert.ok(v903.raisons.length >= 1 && v903.raisons.every((y) => y !== RF.ordre) && !versionPossible(v903), JSON.stringify(v903.raisons));
  }
});
