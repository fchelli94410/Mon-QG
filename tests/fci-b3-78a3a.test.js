// Lot FCI-B3-78a-3a (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a3.md v2 § 6) : écritures de ventes de l'appli
// (journal VE) depuis les factures émises lues et contrôlées ; TVA en compte d'attente ; tout manque = statut « à prouver ».
// Données inventées (noms de clients et montants fictifs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite, aliasTrouves, controlerVentes } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { ventesDuJeu } from '../api/_compta_faits_documents.js';
import { VERSION_FACTURE_EMISE } from '../compta/faits/facture-emise.js';

const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const V = { journal: 'VE', journal_tva: 'OD', regles: ['ve'], client: '411000', tva_attente: '445863', tva_collectee: '445712', produits: { CALPHA: '706001', CBETA: '706002' } };
const BASE = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { ve: '411000', fr: '401000' },
  aux_libelle: { regles: ['ve', 'fr'], obligatoire: true, alias: { 'ALPHA SOFT': 'CALPHA', BETA: 'CBETA', GAMMA: 'FGAMMA' } } };
const CFG = { ...BASE, ventes: V };
const GL = { totaux: { 706001: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS ALPHA SOFT 20%' }, 706002: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS AUTRE' }, 445863: { debit: 0, credit: 0, solde: 0, lib: 'TVA A REGULARISER' } }, a_prouver: [] };
const fac = (/** @type {string} */ numero, o = {}) => ({ cle: `doc:${numero}`, numero, date: '2029-03-31', client: 'ALPHA SOFT SAS', ttc: 1200, ht: 1000, tva: 200, aProuver: null, ...o });
const run = (/** @type {any} */ ventes, cfg = CFG, /** @type {any[]} */ lignes = []) => journalEntite({ an: 2029, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: GL, ventes });
const ve = (/** @type {any} */ r) => r.journal.ecritures.filter((/** @type {any} */ e) => e.journal === 'VE');
const st = (/** @type {any} */ r, /** @type {RegExp} */ re) => r.statuts.filter((/** @type {any} */ s) => re.test(String(s.raison)));

test('78a-3a-1 : facture saine → écriture VE équilibrée (411 aux TTC / 706 HT / 445863 TVA), montants imprimés, prouvée ; encaissement relié solde le 411 aux', () => {
  const lignes = [['b|H1|1', 'b', '2029-04-10', 1200, 'VIR ALPHA SOFT FACT 101', 've', null, null, 'reliee', null, null, 'doc:101']];
  const r = run({ lu: true, factures: [fac('101')], manques: [] }, CFG, lignes);
  const [e] = ve(r);
  assert.equal(e.date, '2029-03-31'); assert.equal(e.piece, '101');
  assert.deepEqual(e.lignes.map((/** @type {any} */ y) => [y.compte, y.aux || null, y.debit, y.credit, y.statut]), [['411000', 'CALPHA', 1200, 0, 'prouve'], ['706001', null, 0, 1000, 'prouve'], ['445863', null, 0, 200, 'prouve']]);
  assert.equal(r.journal.auxiliaires['411000'].CALPHA.solde, 0, 'même auxiliaire que la ligne de banque');
  assert.equal(st(r, /pièce non lue/).length, 0);
});

test('78a-3a-2 : deux versions d\'un même n° → aucune écriture, un statut chacune ; facture avec aProuver (avoir) → statut', () => {
  const r = run({ lu: true, factures: [fac('102', { aProuver: 'facture émise : n° en double (contenus différents)' }), fac('102', { cle: 'doc:102b', ttc: 600, ht: 500, tva: 100, aProuver: 'facture émise : n° en double (contenus différents)' }), fac('103', { aProuver: 'facture émise : avoir ou montant négatif imprimé (pas une facture de vente)' })], manques: [] });
  assert.equal(ve(r).length, 0);
  assert.equal(st(r, /n° en double/).length, 2);
  assert.equal(st(r, /avoir/).length, 1);
  assert.ok(st(r, /n° en double/)[0].comptes.includes('411000') && st(r, /n° en double/)[0].comptes.includes('445863'));
});

test('78a-3a-3 : client sans alias, alias fournisseur seulement, deux alias → statut, aucune écriture, tous les 706', () => {
  const r = run({ lu: true, factures: [fac('104', { client: 'DELTA' }), fac('105', { client: 'GAMMA SARL' }), fac('106', { client: 'ALPHA SOFT ET BETA' })], manques: [] });
  assert.equal(ve(r).length, 0);
  const s = st(r, /client non relié/);
  assert.equal(s.length, 3);
  for (const x of s) assert.ok(x.comptes.includes('706001') && x.comptes.includes('706002'));
});

test('78a-3a-4 : libellé du 706 au grand livre sans le nom du client → jambe 706 « à prouver »', () => {
  const r = run({ lu: true, factures: [fac('107', { client: 'BETA' })], manques: [] });
  const y = ve(r)[0].lignes.find((/** @type {any} */ x) => x.compte === '706002');
  assert.equal(y.statut, 'a-prouver'); assert.match(y.raison, /libellé du compte au grand livre/);
});

test('78a-3a-5 : TVA nulle → deux jambes, aucune à zéro ; facture N-1 et N+1 ignorées (même marquée « autre exercice »)', () => {
  const r = run({ lu: true, factures: [fac('108', { ttc: 1000, ht: 1000, tva: 0 }), fac('90', { date: '2028-12-31', aProuver: 'facture émise : facture d\'un autre exercice que le dossier lu' }), fac('120', { date: '2030-01-05' })], manques: [] });
  assert.equal(ve(r).length, 1);
  assert.equal(ve(r)[0].lignes.length, 2);
  assert.equal(st(r, /autre exercice/).length, 0);
});

test('78a-3a-6 : jeu absent, manques du jeu, jeu sans facture de l\'exercice → statut chacun sur 411, 706, 445863', () => {
  const a = run(null);
  assert.equal(st(a, /factures émises de l'exercice non lues/).length, 1);
  const m = run({ lu: true, factures: [fac('109')], manques: ['2 fichier(s) du dossier non envoyé(s) au rangement', 'n° manquants dans la séquence : 2'] });
  assert.equal(st(m, /non envoyé|n° manquants/).length, 2);
  assert.deepEqual(st(m, /non envoyé/)[0].comptes.sort(), ['411000', '445712', '445863', '706001', '706002']);
  assert.equal(st(run({ lu: true, factures: [], manques: [] }), /aucune facture émise lue pour l'exercice/).length, 1);
});

test('78a-3a-7 : facture non encaissée → statut TVA (d) sur l\'attente et la TVA collectée ; option absente → aucune écriture VE ni statut', () => {
  const r = run({ lu: true, factures: [fac('110')], manques: [] });
  const s = st(r, /non soldée par des lignes reliées/);
  assert.equal(s.length, 1); assert.ok(s[0].comptes.includes('445863') && s[0].comptes.includes('445712'));
  const sans = run({ lu: true, factures: [fac('110')], manques: [] }, BASE);
  assert.equal(ve(sans).length, 0); assert.equal(st(sans, /vente|factures émises|TVA collectée/).length, 0);
});

test('78a-3a-8 : aliasTrouves = règle de la banque (sous-chaîne en majuscules) ; config ventes contrôlée ; FCI réglée', () => {
  assert.deepEqual(aliasTrouves('vir alpha soft', BASE.aux_libelle.alias), ['ALPHA SOFT']);
  assert.deepEqual(controlerVentes(CFG), []);
  assert.match(controlerVentes({ ...CFG, ventes: { ...V, produits: { CZZZ: '706009' } } }).join(), /CZZZ/);
  assert.match(controlerVentes({ ...CFG, ventes: { ...V, tva_attente: 'x' } }).join(), /tva_attente/);
  const F = journalDe('FCI');
  assert.deepEqual(controlerVentes(F), []);
  assert.equal(F.ventes.tva_attente, '445863');
  assert.equal(journalDe('CHELSY').ventes, undefined);
});

test('78a-3a-10 : à-nouveau 418 → statut sur 418 et tous les 706', () => {
  const fec = [{ compte_fec: '418100', date: '2028-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit: 500, credit: 0 } }, { compte_fec: '101000', date: '2028-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit: 0, credit: 500 } }];
  const r = journalEntite({ an: 2029, cfg: CFG, classement: { colonnes: COL, compteurs: { lignes: 0 }, lignes: [] }, fec, releves: null, suivants: [], fiches: [], dat: null, gl: GL, ventes: { lu: true, factures: [fac('111')], manques: [] } });
  const s = st(r, /factures à établir d'ouverture/);
  assert.equal(s.length, 1); assert.deepEqual(s[0].comptes, ['418100', '706001', '706002']);
  assert.equal(r.journal.balance['706001'].statut, 'a-prouver');
  assert.equal(st(run({ lu: true, factures: [fac('111')], manques: [] }), /factures à établir/).length, 0);
});

test('78a-3a-9 : ventesDuJeu : jeu absent, autre version, manques listés, copie écartée, doc sans n° ou sans date', async () => {
  const faits = (/** @type {any} */ actif, /** @type {Record<string, any[]>} */ parDoc = {}) => ({ jeuActif: async () => actif, faitsDuDoc: async (/** @type {string} */ _t, /** @type {string} */ d) => parDoc[d] || [] });
  assert.deepEqual(await ventesDuJeu(2029, 'FCI', /** @type {any} */ (faits(null))), { lu: false, factures: [], manques: [] });
  assert.equal((await ventesDuJeu(2029, 'FCI', /** @type {any} */ (faits({ valeur: { version_code: 'autre', docs: [] } })))).lu, false);
  const fait = (/** @type {string} */ numero, /** @type {string | null} */ date) => [[`f:${numero}`, { montant: 1200, ...(date ? { date } : {}), tiers_imprime: 'ALPHA SOFT', texte_sha: 't', champs: { etiquette: 'facture', numero, ht: 1000, tva: 200 } }]];
  const v = { version_code: VERSION_FACTURE_EMISE, docs: [{ doc: 'd1', texte_sha: 't', a_prouver: [] }, { doc: 'd2', texte_sha: 't', a_prouver: [], copie: true }, { doc: 'd3', texte_sha: 't', a_prouver: ['facture émise : date ambiguë (jour et mois sans deux chiffres)'] }, { doc: 'd4', texte_sha: 't', a_prouver: ['facture émise : n° plus petit qu\'une facture plus ancienne (séquence non chronologique)'] }],
    manquants: [{ id: 'a', nom: 'x' }], non_lus: [{ id: 'b' }], hors_motif: [{ id: 'c' }], numeros_manquants: ['7'] };
  const r = await ventesDuJeu(2029, 'FCI', /** @type {any} */ (faits({ valeur: v }, { d1: fait('101', '2029-01-31'), d2: fait('101', '2029-01-31'), d3: fait('102', null), d4: fait('100', '2029-02-28') })));
  assert.equal(r.lu, true);
  assert.deepEqual(r.factures.map((f) => [f.numero, f.aProuver]), [['101', null], ['100', null]], 'copie écartée ; « ordre » non bloquant');
  assert.equal(r.manques.length, 5);
  assert.deepEqual([r.copies, r.sansNumeroDate], [1, 1], 'lot 78a-3c : copies et documents sans date comptés');
  assert.match(r.manques.join('|'), /sans n° ou sans date lue \(facture émise : date ambiguë/);
  // version sans date d'un n° qui a une autre version datée : la version datée est bloquée (lot FCI-72b : raison distincte « sans date certaine »)
  const r2 = await ventesDuJeu(2029, 'FCI', /** @type {any} */ (faits({ valeur: { ...v, docs: [v.docs[0], { doc: 'd5', texte_sha: 't', a_prouver: [] }] } }, { d1: fait('101', '2029-01-31'), d5: fait('101', null) })));
  assert.match(String(r2.factures[0].aProuver), /autre version du même n° sans date certaine/);
});

test('ventes-portee-1 : document sans date certaine mais d\'année certaine → comptes de son client seulement ; sinon tous les comptes', async () => {
  const TOUS = ['411000', '445712', '445863', '706001', '706002'], AMB = 'facture émise : date ambiguë (jour et mois sans deux chiffres)';
  const jeu = async (/** @type {Record<string, any>} */ docs) => ventesDuJeu(2029, 'FCI', /** @type {any} */ ({
    jeuActif: async () => ({ valeur: { version_code: VERSION_FACTURE_EMISE, docs: Object.entries(docs).map(([doc, o]) => ({ doc, texte_sha: 't', a_prouver: o.ap ?? (o.date ? [] : [AMB]) })) } }),
    faitsDuDoc: async (/** @type {string} */ _t, /** @type {string} */ d) => { const o = docs[d]; return [[`f:${d}`, { montant: 1200, ...(o.date ? { date: o.date } : {}), ...(o.client === null ? {} : { tiers_imprime: o.client || 'ALPHA SOFT' }), texte_sha: 't', champs: { etiquette: 'facture', ...(o.n ? { numero: o.n } : {}), ht: 1000, tva: 200, ...(o.imprimee ? { date_imprimee: o.imprimee } : {}) } }]]; } }));
  const saine = { n: '101', date: '2029-01-31', client: 'BETA' };
  const v = await jeu({ a: saine, b: { n: '102', imprimee: '2/3/2029' } });
  assert.deepEqual(v.manques, []); assert.equal(v.sansNumeroDate, 0);
  assert.deepEqual(v.factures.map((f) => [f.numero, f.date, f.annee, f.aProuver]), [['101', '2029-01-31', undefined, null], ['102', null, '2029', AMB]]);
  const r = run(v);
  assert.equal(ve(r).length, 1); assert.equal(ve(r)[0].piece, '101');
  assert.deepEqual([...st(r, /date ambiguë/)[0].comptes].sort(), ['411000', '445712', '445863', '706001'], 'le compte de l\'autre client n\'est pas touché');
  const c = r.journal.controles.ventes;
  assert.deepEqual([c.documents, c.sans_numero_date, c.factures, c.exercice, c.ecrites, c.a_prouver], [2, 0, 2, 2, 1, 1]);
  // sans raison dans le jeu : jamais null
  assert.match(String((await jeu({ b: { n: '102', imprimee: '2/3/2029', ap: [] } })).factures[0].aProuver), /date de la facture non lue/);
  assert.equal(ve(run({ lu: true, factures: [fac('102', { date: null, annee: '2029' })], manques: [] })).length, 0, 'jamais d\'écriture sans date');
  // client absent, ou deux clients cités : tous les comptes
  for (const client of [null, 'ALPHA SOFT ET BETA']) assert.deepEqual([...st(run(await jeu({ a: saine, b: { n: '102', imprimee: '2/3/2029', client } })), /date ambiguë/)[0].comptes].sort(), TOUS);
  // date impossible, lue deux fois, autre année, ou n° non lu : manque du jeu, comme avant
  for (const o of [{ n: '102', imprimee: '31/02/2029' }, { n: '102' }, { n: '102', imprimee: '2/3/2028' }, { imprimee: '2/3/2029' }]) {
    const m = await jeu({ a: saine, b: o });
    assert.equal(m.manques.length, 1); assert.equal(m.sansNumeroDate, 1); assert.equal(m.factures.length, 1);
    assert.deepEqual([...st(run(m), /sans n° ou sans date/)[0].comptes].sort(), TOUS);
  }
  // version datée et version sans date du même n° : rien n'est écrit
  const d = await jeu({ a: { ...saine, client: 'ALPHA SOFT' }, b: { n: '101', imprimee: '2/3/2029' } });
  assert.match(String(d.factures[0].aProuver), /autre version du même n° sans date certaine/); assert.equal(ve(run(d)).length, 0); // lot FCI-72b
  // aucun document daté : « aucune facture émise lue » sur tous les comptes
  assert.deepEqual([...st(run(await jeu({ b: { n: '102', imprimee: '2/3/2029' } })), /aucune facture émise lue/)[0].comptes].sort(), TOUS);
});

test('ventes-tup-1 : facture au nom d\'une société absorbée par un client → écriture chez ce client ; ventes seulement, à partir de la date écrite', () => {
  const TOUS = ['411000', '445712', '445863', '706001', '706002'], C = { ...CFG, ventes: { ...V, clients_repris: { OMEGA: { code: 'CALPHA', depuis: '2029-01-01' } } } };
  const jeu = (/** @type {any[]} */ ...factures) => ({ lu: true, factures, manques: [] });
  const jambes = (/** @type {any} */ e) => e.lignes.map((/** @type {any} */ y) => [y.compte, y.aux || null, y.statut]);
  const r = run(jeu(fac('101', { client: 'OMEGA' }), fac('102'), fac('103', { client: 'BETA' })), C);
  assert.equal(ve(r).length, 3); assert.equal(st(r, /client non relié/).length, 0);
  assert.deepEqual(jambes(ve(r)[0]), [['411000', 'CALPHA', 'prouve'], ['706001', null, 'a-prouver'], ['445863', null, 'prouve']], 'produit à prouver : nom absorbé absent du libellé du compte');
  assert.equal(r.journal.auxiliaires['411000'].CALPHA.solde, 2400, 'un seul auxiliaire');
  assert.equal(r.journal.auxiliaires['411000'].CALPHA.lib, 'ALPHA SOFT', 'libellé du client, jamais celui de la société absorbée');
  // un seul virement pour les deux factures, relevé absent : non soldées
  assert.equal(st(r, /facture 10[12] non soldée/).length, 2);
  // les deux noms = un client ; avec un autre client = tous les comptes ; avant la date = non relié
  assert.equal(ve(run(jeu(fac('101', { client: 'OMEGA ET ALPHA SOFT' })), C)).length, 1);
  for (const f of [fac('101', { client: 'OMEGA ET BETA' })]) { const x = run(jeu(f), C); assert.equal(ve(x).length, 0); assert.deepEqual([...st(x, /plusieurs clients/)[0].comptes].sort(), TOUS); }
  const tard = run(jeu(fac('101', { client: 'OMEGA' })), { ...C, ventes: { ...C.ventes, clients_repris: { OMEGA: { code: 'CALPHA', depuis: '2029-04-01' } } } });
  assert.equal(ve(tard).length, 0); assert.deepEqual([...st(tard, /aucun client/)[0].comptes].sort(), TOUS);
  // avoir, ou sans date certaine : rien d'écrit, comptes du client seulement
  for (const o of [{ aProuver: 'avoir' }, { date: null, annee: '2029', aProuver: 'date ambiguë' }]) {
    const x = run(jeu(fac('101', { client: 'OMEGA', ...o })), C);
    assert.equal(ve(x).length, 0); assert.deepEqual([...st(x, /avoir|date ambiguë/)[0].comptes].sort(), ['411000', '445712', '445863', '706001']);
  }
  // banque et fournisseurs au nom absorbé : inchangés (auxiliaire non lu, à prouver)
  const lignes = [['b|H1|1', 'b', '2029-04-10', 1200, 'VIR OMEGA FACT 101', 've', null, null, 'reliee', null, null, 'doc:101'], ['b|H1|2', 'b', '2029-04-11', -500, 'VIR OMEGA', 'fr', null, null, 'reliee', null, null, 'x']];
  const ban = (/** @type {any} */ cfg) => run(jeu(fac('101', { client: 'OMEGA' })), cfg, lignes).journal.ecritures.filter((/** @type {any} */ e) => e.origine === 'banque').map((/** @type {any} */ e) => e.lignes);
  assert.deepEqual(ban(C), ban(CFG)); assert.ok(ban(C).flat().some((/** @type {any} */ y) => /auxiliaire du tiers non lu/.test(String(y.raison))));
  // option mal écrite : refusée, tous les comptes
  for (const x of [{ OMEGA: { code: 'CZZZ', depuis: '2029-01-01' } }, { OMEGA: { code: 'CALPHA', depuis: '2029-02-31' } }, { OMEGA: { code: 'CALPHA' } }, { BETA: { code: 'CALPHA', depuis: '2029-01-01' } }, { omega: { code: 'CALPHA', depuis: '2029-01-01' } }]) {
    const cfg = { ...CFG, ventes: { ...V, clients_repris: x } };
    assert.match(controlerVentes(cfg).join(), /clients_repris/); assert.equal(ve(run(jeu(fac('102')), cfg)).length, 0);
  }
  assert.deepEqual(controlerVentes(journalDe('FCI')), []);
});
