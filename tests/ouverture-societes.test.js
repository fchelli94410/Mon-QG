// Lot ouverture-societes-1 (étape 66c, morceau 1) : journal d'une société ouvert par la clé rangée en base, plus par le FEC de N-1.
// Un test au moins par cas et par panne de docs/lancements/LOT-ouverture-societes-1.json. Sociétés, tiers et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { fusionnerLectures } from '../compta/faits/fait-enregistre.js';
import { empreinteOuverture, REGLAGES } from '../compta/preuves/ouverture-lue.js';
import { VERSION_OUVERTURE_ENTITE } from '../compta/preuves/ouverture-entite.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { jugerForme, attenduDe } from '../compta/preuves/forme-journaux.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const AN = 2030, RAISON = 'repris du cabinet (inventé)', DU_FEC = 'raison qui cite le FEC (inventée)';
/** ligne d'ouverture lue : solde signé */
const O = (compte, solde, aux = null) => ({ compte, aux, auxLib: null, debit: Math.max(solde, 0), credit: Math.max(-solde, 0), statut: 'a-prouver', raison: RAISON });
/** ligne du FEC de N-1 */
const F = (compte, solde, aux = null, date = `${AN - 1}-12-31`) => ({ compte_fec: compte, date, libelle_imprime: null, journal_fec: null, champs: { debit: Math.max(solde, 0), credit: Math.max(-solde, 0), aux_num: aux, aux_lib: null } });
const V = { journal: 'VE', journal_tva: 'OD', regles: ['ve'], client: '411000', tva_attente: '445863', tva_collectee: '445712', produits: { CALPHA: '706001' } };
const AFF = { benefice: '120000', perte: '129000', report: { crediteur: '110000', debiteur: '119000' }, comptes: [{ libelle: '^autres? reserves?$', compte: '106800' }], rubrique: 'aff' };
const FNP = { compte: '408100', charge: '622600', fournisseur: '401000', type_doc: 'cab', aux_factures: 'FTRUC', alias: { TRUC: 'FTRUC' } };
const CFG = { attente: '471000', comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: {}, reprise: { 503000: '512200' }, ouverture: { code: 'AN', lib: 'A-nouveaux', a_prouver: DU_FEC },
  od: { extourne: ['518800'], produit_interets: '768000', fnp: FNP } };
const lancer = (/** @type {any[] | null} */ lignes, /** @type {any} */ plus = {}, cfg = CFG) => journalEntite({ an: AN, cfg, classement: null, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, ...(lignes ? { ouverture: { lignes } } : {}), ...plus });
const od = (/** @type {any} */ r, /** @type {string} */ s) => r.journal.ecritures.filter((/** @type {any} */ x) => String(x.source).startsWith(s));
const jambes = (/** @type {any} */ x) => x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.statut]);
const statut = (/** @type {any} */ r, /** @type {RegExp} */ re) => r.statuts.filter((/** @type {any} */ s) => re.test(s.quoi));
const BASE = [O('101300', -90000), O('512001', 70000), O('512200', 30000), O('518800', 500), O('120000', -10500)];
const facture = (/** @type {any[]} */ lignes, date = `${AN}-03-01`, numero = '0001') => { const ht = lignes.reduce((s, l) => s + l[0], 0); return { factures: [{ numero, date, taux: '20,00', ht, ttc: ht * 1.2, lignes: lignes.map(([h, cloture]) => ({ libelle: 'x', ht: h, cloture })) }], a_prouver: [] }; };
const N1 = `${AN - 1}-12-31`, N = `${AN}-12-31`;
const avec408 = (/** @type {any[]} */ ...l) => [O('101300', -90000), O('512001', 90000 - l.reduce((s, x) => s + x.debit - x.credit, 0)), ...l];

test('à-nouveaux : une écriture, une ligne par ligne de l\'ouverture, au centime, « à prouver » par la seule raison du lecteur', () => {
  const r = lancer(BASE), an = r.journal.ecritures.filter((x) => x.origine === 'ouverture');
  assert.equal(an.length, 1); assert.equal(an[0].date, `${AN}-01-01`);
  assert.deepEqual(jambes(an[0]), BASE.map((l) => [l.compte, l.debit, l.credit, 'a-prouver']));
  assert.ok(an[0].lignes.every((y) => y.raison === RAISON));
  assert.ok(!JSON.stringify(r.journal).includes(DU_FEC));
  assert.equal(statut(r, /^à-nouveaux$/).length, 0, 'le FEC manquant ne met plus toute la liasse à prouver');
  assert.equal(r.journal.controles.equilibre, true);
  // une autre raison de config reste ajoutée
  const x = lancer(BASE, {}, { ...CFG, lignes_a_prouver: { 512200: 'titres non lus (inventé)' } }).journal.ecritures[0].lignes.find((y) => y.compte === '512200');
  assert.equal(x.raison, `${RAISON} ; titres non lus (inventé)`);
});

test('intérêts courus : extournés une fois, deux jambes « à prouver » ; avec le FEC, statut d\'avant', () => {
  const [x, ...autres] = od(lancer(BASE), 'extourne-');
  assert.equal(autres.length, 0); assert.equal(x.date, `${AN}-01-01`);
  assert.deepEqual(jambes(x), [['768000', 500, 0, 'a-prouver'], ['518800', 0, 500, 'a-prouver']]);
  assert.ok(x.lignes.every((y) => y.raison === `extourne : ${RAISON}`));
  const fec = [F('101300', -500), F('518800', 500)], { a_prouver: _, ...sans } = CFG.ouverture;
  assert.deepEqual(od(lancer(null, { fec }, { ...CFG, ouverture: sans }), 'extourne-')[0].lignes.map((y) => y.statut), ['prouve', 'prouve']);
  assert.ok(od(lancer(null, { fec }), 'extourne-')[0].lignes.every((y) => y.statut === 'a-prouver' && y.raison === `extourne : ${DU_FEC}`));
});

test('sans ouverture reçue : le FEC de N-1, quelle que soit l\'année ; absent = « non rangé »', () => {
  const r = lancer(null, { fec: [F('101300', -500), F('503000', 500)] }, { ...CFG, ouverture: { code: 'AN', lib: 'x' } });
  assert.deepEqual(jambes(r.journal.ecritures[0]), [['101300', 0, 500, 'prouve'], ['512200', 500, 0, 'prouve']]);
  assert.equal(statut(lancer(null), /^à-nouveaux$/).length, 1);
});

test('408 sans fournisseur : la facture de N-1 datée de N n\'est pas écrite, quel que soit le numéro 408, facture lue ou fiche', () => {
  const fiches = [{ id: 'fiche1', type_doc: 'cab', fournisseur: 'TRUC', periode: String(AN - 1), date_piece: `${AN}-03-01`, montant_centimes: 9000, source: 'contenu' }];
  for (const compte of ['408100', '408600']) for (const e of [{ fac: facture([[7500, N1]]) }, { fiches }]) {
    const r = lancer(avec408(O(compte, -8000)), e);
    assert.equal(od(r, '408-').length + od(r, 'fac-').length, 0);
    const [s] = statut(r, /^facture /);
    assert.equal(s.statut, 'a-prouver'); assert.match(s.raison, /peut-être déjà/);
    for (const c of [compte, '622600', '401000']) assert.ok(s.comptes.includes(c), c);
    assert.equal(r.journal.balance[compte].solde, -8000);
    assert.ok(!r.statuts.some((/** @type {any} */ x) => x.cas === '2-sans-408'));
  }
});

test('408 sans fournisseur : facture mêlée pas écrite du tout ; clôture de N écrite et prouvée ; ligne sans clôture écrite « à prouver »', () => {
  const l = avec408(O('408100', -8000));
  const mele = lancer(l, { fac: facture([[5000, N1], [2500, null]]) });
  assert.equal(od(mele, 'fac-').length + od(mele, '408-').length, 0); assert.equal(statut(mele, /^facture 0001/).length, 1);
  const clos = od(lancer(l, { fac: facture([[7500, N]]) }), 'fac-');
  assert.deepEqual(clos.map(jambes), [[['622600', 9000, 0, 'prouve'], ['401000', 0, 9000, 'prouve']]]);
  const nue = od(lancer(l, { fac: facture([[5000, N], [2500, null]]) }), 'fac-');
  assert.deepEqual(nue.map(jambes), [[['622600', 9000, 0, 'a-prouver'], ['401000', 0, 9000, 'a-prouver']]]);
  // facture de N+1 pour N : hors du 408 d'ouverture, inchangée
  const apres = lancer(l, { fac: facture([[7500, N]], `${AN + 1}-03-01`) });
  assert.deepEqual(jambes(od(apres, 'fnp-')[0]).map((x) => x[3]), ['prouve', 'prouve']);
  assert.equal(apres.statuts.find((/** @type {any} */ x) => x.cas === '1').statut, 'prouve');
});

test('aucun 408 à l\'ouverture : charge non provisionnée écrite, « à prouver »', () => {
  const r = lancer(BASE, { fac: facture([[7500, N1]]) });
  assert.deepEqual(od(r, '408-').map(jambes), [[['622600', 9000, 0, 'a-prouver'], ['401000', 0, 9000, 'a-prouver']]]);
  const s = r.statuts.find((/** @type {any} */ x) => x.cas === '2-sans-408');
  assert.equal(s.statut, 'a-prouver'); assert.ok(s.raison);
  assert.equal(od(lancer(BASE, { fac: facture([[7500, null]]) }), 'fac-')[0].lignes[0].statut, 'prouve');
});

test('408 reconnu (tiers de l\'ouverture, ou détail du FEC égal au centime) : soldé, écart en charge, « à prouver »', () => {
  const attendu = [['408100', 8000, 0, 'a-prouver'], ['622600', 1000, 0, 'a-prouver'], ['401000', 0, 9000, 'a-prouver']], fac = facture([[7500, N1]]);
  const a = lancer(avec408(O('408100', -8000, 'TRUC')), { fac });
  assert.deepEqual(od(a, '408-').map(jambes), [attendu]); assert.equal(a.journal.balance['408100'].solde, 0);
  const b = lancer(avec408(O('408100', -8000)), { fac, fec: [F('408100', -8000, 'TRUC')] });
  assert.deepEqual(od(b, '408-').map(jambes), [attendu]);
  assert.equal(od(b, '408-')[0].lignes[0].aux, null, '408 débité sous le tiers de l\'à-nouveau (aucun)'); assert.equal(od(a, '408-')[0].lignes[0].aux, 'TRUC');
  assert.ok(b.statuts.filter((/** @type {any} */ x) => x.quoi.startsWith('408')).every((/** @type {any} */ x) => x.statut === 'a-prouver'));
  // 408 débiteur en partie : c'est le solde qui est comparé au détail
  assert.equal(od(lancer(avec408(O('408100', -9000), O('408100', 1000)), { fac, fec: [F('408100', -8000, 'TRUC')] }), '408-').length, 1);
  // avec le seul FEC : prouvé, comme avant
  assert.equal(od(lancer(null, { fac, fec: [F('408100', -8000, 'TRUC')] }), '408-')[0].lignes[0].statut, 'prouve');
});

test('408 : détail du FEC différent d\'un centime, en partie reconnu ou sur un autre numéro : rien n\'est soldé', () => {
  const fac = facture([[7500, N1]]);
  const cas = [
    [[O('408100', -8000)], [F('408100', -8001, 'TRUC')]],
    [[O('408100', -8000)], [F('408100', -5000, 'TRUC'), F('408100', -3000, 'INCONNU')]],
    [[O('408100', -5000, 'TRUC'), O('408100', -3000)], []],
    [[O('408600', -8000, 'TRUC')], []],
    [[O('408100', -5000, 'TRUC'), O('408100', -3000, 'TRUC SA')], []], // deux tiers à l'ouverture
    [[O('408100', -5000, 'TRUC'), O('408600', -3000, 'TRUC')], [F('408100', -8000, 'TRUC')]] // même total, numéros différents
  ];
  for (const [ouv, fec] of cas) {
    const r = lancer(avec408(...ouv), { fac, fec });
    assert.equal(od(r, '408-').length, 0); assert.equal(statut(r, /^408 d'ouverture$/).length, 1);
    for (const l of ouv) assert.equal(r.journal.balance[l.compte].statut, 'a-prouver');
  }
});

test('affectation : prouvée si le PV imprime tout au centime ; euros entiers ou report à nouveau = « à prouver » ; résultat différent ou PV non lu = rien', () => {
  const cfg = { ...CFG, od: { affectation: AFF, inventaire: { journal: 'OD' } } };
  const pv = (/** @type {any} */ o = {}) => ({ pv_affectation: { date_ag: `${AN}-06-10`, clos: AN - 1, sens: 'benefice', resultat: 150000, affectations: [{ libelle: 'autres reserves', montant: 150000 }], doc: 'doc:x', fait: 'fait:x', ...o }, a_prouver: [] });
  const aff = (/** @type {any} */ jur, resultat = 150000, /** @type {any[]} */ plus = []) => { const r = lancer([O('120000', -resultat), O('512001', resultat - plus.reduce((s, x) => s + x.debit - x.credit, 0)), ...plus], { jur }, cfg); return { e: od(r, 'affectation-n1').map(jambes), s: statut(r, /^affectation/)[0], r }; };
  const ok = aff(pv());
  assert.deepEqual(ok.e, [[['120000', 150000, 0, 'prouve'], ['106800', 0, 150000, 'prouve']]]); assert.equal(ok.s.statut, 'prouve');
  assert.equal(ok.r.journal.balance['120000'].statut, 'a-prouver', 'l\'à-nouveau reste repris du cabinet');
  const euro = aff(pv({ arrondi: 'euro', resultat: 150000, affectations: [{ libelle: 'autres reserves', integrale: true, montant: 150000 }] }), 150040);
  assert.deepEqual(euro.e, [[['120000', 150040, 0, 'a-prouver'], ['106800', 0, 150040, 'a-prouver']]]); assert.equal(euro.s.statut, 'a-prouver'); assert.match(euro.s.raison, /centimes pris à l'ouverture/);
  const report = aff(pv({ affectations: [{ libelle: 'report a nouveau', montant: 150000 }] }), 150000, [O('119000', 60000)]);
  assert.deepEqual(report.e, [[['120000', 150000, 0, 'a-prouver'], ['119000', 0, 60000, 'a-prouver'], ['110000', 0, 90000, 'a-prouver']]]); assert.match(report.s.raison, /report à nouveau/);
  for (const [jur, res] of /** @type {[any, number][]} */ ([[pv(), 150100], [null, 150000]])) { const x = aff(jur, res); assert.deepEqual(x.e, []); assert.equal(x.s.statut, 'a-prouver'); assert.equal(x.r.journal.balance['120000'].solde, -res); }
});

// quote-part d'une SCI : PV inventé, lu par deux agents
const SHA = 'b'.repeat(64), JUIN = new Date('2031-06-01T12:00:00Z'), LIGNE = 'Société ENT ESSAI, titulaire de 25 parts sociales, soit 250,00 euros'; // inventé
const APPROUVE = 'approuve les comptes annuels de l\'exercice clos le 31 décembre 2029';
const lecture = (/** @type {string} */ agent) => ({ sorte: 'pv-sci', entite: 'ENT', exercice: 2029, fichier: { id: 'f', nom: 'pv.pdf', empreinte: SHA }, page: 2, lu_par: { agent, date: '2031-05-30T10:00:00Z' },
  valeurs: { denomination: 'SCI DES ESSAIS', siren: '123456789', exercice_au: '2029-12-31', resultat_net: 100000, date_decision: '2030-05-15', decision: 'approuve', associe: 'Société ENT ESSAI', parts: 25, quote_part: 25000, attribution: 'associes' },
  citations: [['denomination', 'SCI DES ESSAIS'], ['siren', '123 456 789 RCS PARIS', '123 456 789'], ['exercice_au', APPROUVE, '31 décembre 2029'], ['resultat_net', 'les comptes font apparaître un bénéfice de 1 000,00 euros', '1 000,00'], // inventé
    ['date_decision', 'ASSEMBLÉE GÉNÉRALE ORDINAIRE ANNUELLE DU 15 MAI 2030', '15 MAI 2030'], ['decision', APPROUVE], ['associe', LIGNE], ['parts', 'Société ENT ESSAI, titulaire de 25 parts sociales', '25'], ['quote_part', LIGNE, '250,00'],
    ['attribution', 'Les sommes ainsi attribuées aux associés seront portées au crédit des comptes courants. Cette résolution est adoptée à l\'unanimité.']].map(([champ, phrase, imprime]) => ({ champ, page: 2, phrase, ...(imprime ? { imprime } : {}) })) });
const quotePart = (/** @type {any[] | null} */ lignes, /** @type {any[]} */ fec, tv = true) => {
  const f = /** @type {any} */ (fusionnerLectures(lecture('un'), lecture('deux'), JUIN)); assert.equal(f.ok, true, f.raison);
  const liste = [{ id: 's1', compte_courant: '455010', siren: '123456789', statuts: { lus: true, clause_cloture: false, date: '2020-01-01', source: 'inventé' }, pv: { 2029: [{ sha256: SHA, page: 3, date_vue: '2031-05-31', source: 'inventé' }] } }];
  return lancer(lignes, { fec, entite: 'ENT', maintenant: JUIN, pvSci: [{ cle: f.cle, valeur: { ...f.fait, texte_verifie: tv } }], sci: { sci: [{ id: 's1', fait: 'x', exercice: '2030-12-31', resultat_n1: 100000, ir: true, parts: 25, parts_total: 100, affectation_lue: true }], a_prouver: [] } },
    { ...CFG, od: { sci: { produit: '761000', charge: '655000', rattachement: 'decision-ag', liste } } });
};

test('quote-part d\'une SCI : doublon contrôlé sur le FEC de N-1 seulement s\'il est celui de l\'ouverture ; sinon aucune écriture', () => {
  const fec = [F('101300', -90000), F('503000', 102345), F('761000', -12345)], ouv = [O('101300', -90000), O('512200', 102345), O('120000', -12345)]; // inventé
  const bon = quotePart(ouv, fec);
  assert.deepEqual(od(bon, 'qp-').map(jambes), [[['455010', 25000, 0, 'a-prouver'], ['761000', 0, 25000, 'prouve']]]);
  const non = (/** @type {any} */ r, /** @type {RegExp} */ re) => { assert.equal(od(r, 'qp-').length, 0); const [s] = statut(r, /^quote-part/); assert.equal(s.statut, 'a-prouver'); assert.match(s.raison, re); assert.match(s.raison, /doublon non exclu/); };
  non(quotePart(ouv, []), /FEC N-1 absent/);
  non(quotePart(ouv, [F('101300', -90000), F('503000', 90000)]), /différent de l'ouverture/); // provisoire, sans produit
  non(quotePart(ouv, [F('101300', -90001), F('503000', 102346), F('761000', -12345)]), /différent de l'ouverture/); // un centime
  non(quotePart(ouv, [...fec, F('411000', 700), F('401000', -700)]), /différent de l'ouverture/); // comptes en plus au FEC
  non(quotePart(ouv, [...fec, F('x', 0)]), /différent de l'ouverture/); // compte illisible : jamais une exception
  assert.equal(od(quotePart(null, fec), 'qp-').length, 1, 'sans ouverture lue, comme avant');
});

test('avoir à établir (419) : repris tel quel, produits et 419 « à prouver » ; TVA : plus « à-nouveaux inconnus »', () => {
  const cfg = { ...CFG, contreparties: { ve: '411000' }, ventes: V, aux_libelle: { regles: ['ve'], obligatoire: true, alias: { ALPHA: 'CALPHA' } } };
  const gl = { totaux: { 706001: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS ALPHA' } }, a_prouver: [] }, ventes = { lu: true, factures: [], manques: [] };
  const r = lancer([O('411000', 5000), O('419000', -2000), O('512001', -3000)], { gl, ventes }, cfg);
  assert.equal(r.journal.balance['419000'].solde, -2000); assert.equal(r.journal.balance['411000'].solde, 5000);
  const s = r.statuts.find((/** @type {any} */ x) => /419/.test(x.raison)); assert.deepEqual(s.comptes, ['419000', '706001']);
  assert.ok(!r.statuts.some((/** @type {any} */ x) => /à-nouveaux inconnus/.test(x.raison)));
  assert.ok(lancer(null, { gl, ventes }, cfg).statuts.some((/** @type {any} */ x) => /à-nouveaux inconnus/.test(x.raison)));
  assert.ok(!lancer(null, { gl, ventes, fec: [F('419000', -2000), F('411000', 2000)] }, cfg).statuts.some((/** @type {any} */ x) => /419/.test(x.raison)), 'FEC : inchangé');
});

test('aucun grand livre du cabinet pour N : journal rendu, comparaison absente, comptes hors plan « à prouver »', () => {
  const lignes = [['l1', 'b', `${AN}-02-01`, -700, 'x', 'r', null, null, 'reliee', null, null]], colonnes = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
  const r = lancer(BASE, { classement: { colonnes, compteurs: { lignes: 1 }, lignes } }, { ...CFG, plan_comptes: true, contreparties: { r: '626000' } });
  assert.equal(r.comparaison.absent, true);
  const y = r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'l1').lignes[1];
  assert.equal(y.compte, '626000'); assert.equal(y.statut, 'a-prouver'); assert.match(y.raison, /absent du plan de comptes/);
});

// --- serveur : choix de la source ---
/** clé d'ouverture inventée d'une société, empreinte juste */
const cle = (/** @type {number} */ an, /** @type {string} */ entite, /** @type {any} */ o = {}) => {
  const lignes = [['101300', -90000], ['518000', 500], ['503000', 89500]].map(([compte, s]) => ({ compte: String(compte), tiers: null, debit: Math.max(Number(s), 0), credit: Math.max(-Number(s), 0), date: `${an}-01-01` })); // inventé
  const v = { an, exercice_clos: an - 1, maj: 'x', entite, sources: {}, ouverture: { version: VERSION_OUVERTURE_ENTITE, exercice_clos: an - 1, date: `${an}-01-01`, statut: 'repris-egal', raisons: [], dits: ['dit'], lignes, total_debit: 90000, total_credit: 90000, compteurs: { lignes: 3 }, ...o } };
  return { ...v, calcul: empreinteOuverture(v) };
};
const ranger = async (/** @type {number} */ an, /** @type {any} */ d, entite = 'CHELSY') => {
  const faits = creerFaits(stockageMemoire()), m = new Date('2026-01-01T00:00:00Z'), CL = { colonnes: ['id'], compteurs: { lignes: 0 }, lignes: [] }, k = cleJeu(`classement-${entite.toLowerCase()}`, an, CL);
  await faits.ajouter([[k, CL], [cleFin(`classement-${entite.toLowerCase()}`, an, m), { jeu: k }]]);
  /** @type {string[]} */ const lues = [];
  const r = await rangerJournalEntite(an, entite, { faits, base: async () => [], maintenant: m, ...d, ...(d.lireCle ? { lireCle: async (/** @type {string} */ c) => { lues.push(c); return d.lireCle(c); } } : {}) });
  const j = await faits.jeuActif(`journal-${entite.toLowerCase()}`, an);
  return { r, lues, j: j && j.valeur };
};

test('serveur : 2026 prend la clé, sans réglage donné ; texte et sources la citent ; 2025 ne lit pas la clé et garde son texte', async () => {
  const v = cle(2026, 'CHELSY'), a = await ranger(2026, { lireCle: async () => v });
  assert.equal(a.r.ok, true); assert.deepEqual(a.lues, ['base-ouverture-chelsy:2026']);
  assert.deepEqual(a.j.ecritures[0].lignes.map((/** @type {any} */ y) => y.compte), ['101300', '518800', '512200']);
  assert.match(a.j.regle, /à-nouveaux = ouverture rangée en base,/);
  const forme = jugerForme(a.j, 'societe', { ...attenduDe('CHELSY', 2026, JSON.parse(readFileSync('config/journal-entites.json', 'utf8'))), a_jour: true });
  assert.deepEqual(forme.inconnus.filter((/** @type {string} */ x) => x.startsWith('.sources')), []);
  assert.deepEqual(a.j.sources.ouverture, { cle: 'base-ouverture-chelsy:2026', calcul: v.calcul, statut: 'repris-egal', raisons: [], dits: ['dit'] });
  const b = await ranger(2025, { lireCle: async () => v });
  assert.equal(b.r.ok, true); assert.deepEqual(b.lues, []); assert.equal('ouverture' in b.j.sources, false);
  // texte mot pour mot : il entre dans l'empreinte des jeux déjà rangés
  assert.equal(b.j.regle, 'journal en partie double de l\'entité : lignes de banque du jeu de classement (une écriture chacune), à-nouveaux = clôture du FEC de N-1, OD de fin d\'exercice sur valeurs lues, comparaison au grand livre du cabinet (à comparer, jamais juge)');
  assert.equal(statut({ statuts: b.j.statuts }, /^à-nouveaux$/).length, 1);
});

test('serveur : un doute sur l\'ouverture = rien de rangé, code dit, jamais de retour au FEC', async () => {
  const pannes = /** @type {[any, string][]} */ ([
    [{ lireCle: async () => null }, 'ouverture-absente'], [{ lireCle: async () => { throw new Error('saturé'); } }, 'lecture-ratee'], [{ lireCle: async () => ({}) }, 'ouverture-illisible'],
    [{ lireCle: async () => ({ ...cle(2026, 'CHELSY'), calcul: 'x' }) }, 'ouverture-retouchee'], [{ lireCle: async () => cle(2026, 'FCI') }, 'ouverture-autre-societe'], [{ lireCle: async () => cle(2027, 'CHELSY') }, 'ouverture-autre-annee'],
    [{ lireCle: async () => cle(2026, 'CHELSY', { statut: 'ecart' }) }, 'ouverture-ecart'], [{ lireCle: async () => null, premiereAnnee: null }, 'reglage-illisible']]);
  for (const [d, code] of pannes) { const { r, j } = await ranger(2026, d); assert.deepEqual(r, { ok: false, erreur: `ouverture : ${code}` }); assert.equal(j, null); }
});

test('dette 401 d\'ouverture payée en banque : pas reliée ; compte de banque absent de l\'ouverture : contrôle du solde faux', () => {
  const colonnes = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'], cfg = { ...CFG, contreparties: { fr: '401000' }, reglements: { comptes: ['401000'] } };
  const classement = { colonnes, compteurs: { lignes: 1 }, lignes: [['l1', 'b', `${AN}-02-01`, -1200, 'x', 'fr', null, null, 'a-prouver', 'r', null]] };
  const releves = { comptes: [{ compte: 'b', releves: [{ au: N, nouveau: 68800 }], solde_31_12: 68800 }] }; // inventé
  const paye = (/** @type {any} */ r) => r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'l1').lignes[1].statut;
  const r = lancer([O('101300', -68800), O('401000', -1200), O('512001', 70000)], { classement, releves }, cfg); // inventé
  assert.equal(paye(r), 'a-prouver'); assert.equal(r.journal.controles.soldes_banque[0].egal, true);
  assert.equal(paye(lancer(null, { classement, releves, fec: [F('101300', -68800), F('401000', -1200), F('512001', 70000)] }, { ...cfg, ouverture: { code: 'AN' } })), 'reliee', 'avec le FEC, comme avant'); // inventé
  const sans = lancer([O('101300', -70000), O('512200', 70000)], { classement, releves }, cfg);
  assert.equal(sans.journal.controles.soldes_banque[0].egal, false); assert.equal(sans.journal.balance['512001'].solde, -1200);
});

test('paiement : relié à une facture seulement si aucune autre dette du même tiers ne peut être celle payée', () => {
  const colonnes = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
  const cfg = { ...CFG, contreparties: { fr: '401000' }, aux_libelle: { regles: ['fr'], alias: { TRUC: 'FTRUC' } }, reglements: { comptes: ['401000'], aux_obligatoire: ['401000'] } };
  const classement = { colonnes, compteurs: { lignes: 1 }, lignes: [['l1', 'b', `${AN}-07-01`, -9000, 'VIR TRUC', 'fr', null, null, 'a-prouver', 'r', null]] };
  const deux = (/** @type {any[]} */ ...l) => ({ factures: [...facture(l).factures, ...facture([[7500, N]], `${AN}-06-01`, '0002').factures], a_prouver: [] });
  const paye = (/** @type {any[]} */ ouv, /** @type {any} */ e) => lancer(ouv, { classement, ...e }, cfg).journal.ecritures.find((/** @type {any} */ x) => x.source === 'l1').lignes[1];
  const seule = paye(avec408(O('408100', -8000)), { fac: facture([[7500, N]]) });
  assert.equal(seule.aux, 'FTRUC'); assert.equal(seule.statut, 'reliee');
  const doute = (/** @type {any} */ y) => { assert.equal(y.statut, 'a-prouver'); assert.match(y.raison, /autre dette possible/); };
  doute(paye(avec408(O('408100', -8000)), { fac: deux([7500, N1]) })); // facture de N-1 non écrite, même montant
  doute(paye(avec408(O('408100', -8000)), { fac: deux([5000, N1], [2500, null]) }));
  doute(paye(avec408(O('408100', -8000)), { fac: deux([7500, `${AN - 2}-12-31`]) })); // facture refusée : clôture hors règles
  assert.equal(paye(avec408(O('408100', -8000)), { fac: deux([7400, N1]) }).statut, 'reliee', 'autre montant : aucun doute');
  // dette d'ouverture du même tiers (ou sans tiers) au moins aussi grande ; plus petite ou d'un autre tiers : aucun doute
  const l = (/** @type {number} */ m, /** @type {any} */ aux) => paye([O('101300', -90000), O('512001', 90000 + m), O('401000', -m, aux)], { fac: facture([[7500, N]]) });
  doute(l(20000, 'FTRUC')); doute(l(20000, null));
  assert.equal(l(100, 'FTRUC').statut, 'reliee'); assert.equal(l(20000, 'FAUTRE').statut, 'reliee');
});

test('compte nul à l\'ouverture expliqué par le FEC de N-1 seulement s\'il est celui de l\'ouverture', () => {
  const cfg = { ...CFG, reprise: {}, ouverture: { ...CFG.ouverture, an_solde_nul: true } }, gl = { totaux: { 467000: { debit: 500, credit: 500, solde: 0, lib: 'x' } }, ecritures: { egaux: ['467000'] }, a_prouver: [] };
  const ecrituresGl = [{ compte: '467000', journal: 'AN', date: `${AN}-01-01`, debit: 500, credit: 0 }, { compte: '467000', journal: 'AN', date: `${AN}-01-01`, debit: 0, credit: 500 }];
  const cause = (/** @type {any[]} */ fec) => lancer([O('101300', -900), O('512001', 900)], { fec, gl, ecrituresGl }, cfg).comparaison.lignes.find((/** @type {any} */ x) => x.gl === '467000').cause;
  assert.equal(cause([F('101300', -900), F('512001', 900)]), 'an-solde-nul');
  assert.notEqual(cause([F('101300', -900), F('512001', 200), F('467000', 700)]), 'an-solde-nul');
});

test('serveur : même demande deux fois = déjà rangé ; clé recalculée = autre jeu ; ouverture incomplète = raison dite', async () => {
  let jour = 1; const faits = creerFaits(stockageMemoire()), demander = (/** @type {any} */ v) => rangerJournalEntite(2026, 'FCI', { faits, base: async () => [], maintenant: new Date(`2026-01-0${jour++}T00:00:00Z`), lireCle: async () => v });
  const v = cle(2026, 'FCI', { statut: 'repris-incomplet', raisons: ['case-non-lue'] });
  const un = await demander(v), k = await faits.jeuActif('journal-fci', 2026), deux = await demander(v);
  assert.ok(un.ecrites > 0); assert.equal(deux.deja, true); assert.equal(deux.ecrites, 0);
  assert.ok(k.valeur.ecritures[0].lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver' && /incomplète \(case-non-lue\)/.test(y.raison)));
  const w = cle(2026, 'FCI', { statut: 'repris-incomplet', raisons: ['case-non-lue'], dits: ['autre'] });
  assert.equal((await demander(w)).deja, false);
  assert.equal((await faits.jeuActif('journal-fci', 2026)).valeur.sources.ouverture.calcul, w.calcul);
});

test('réglages : chaque société qui a un journal est connue du lecteur d\'ouverture', () => {
  for (const e of Object.keys(JSON.parse(readFileSync('config/journal-entites.json', 'utf8')).entites)) assert.ok(Object.hasOwn(REGLAGES.tiers, e), e);
});

// Lot FCI-71i : date de pièce = date de décision du PV lu à deux (citation contrôlée sur le texte du PDF) ; date de l'AG lue sur le PV
test('71i-3 : quote-part de SCI datée du PV lu (date de l\'écriture) ; texte du PDF non vérifié : ni écriture ni date ; affectation datée de l\'AG lue', () => {
  const fec = [F('101300', -90000), F('503000', 102345), F('761000', -12345)], ouv = [O('101300', -90000), O('512200', 102345), O('120000', -12345)]; // inventé
  const [q] = od(quotePart(ouv, fec), 'qp-');
  assert.ok(q && /^\d{4}-\d{2}-\d{2}$/.test(q.date));
  assert.equal(q.pieceDate, q.date);
  assert.equal(od(quotePart(ouv, fec, false), 'qp-').length, 0);
  const cfg = { ...CFG, od: { affectation: AFF, inventaire: { journal: 'OD' } } };
  const jur = { pv_affectation: { date_ag: `${AN}-06-10`, clos: AN - 1, sens: 'benefice', resultat: 150000, affectations: [{ libelle: 'autres reserves', montant: 150000 }], doc: 'doc:x', fait: 'fait:x' }, a_prouver: [] }; // inventé
  const [a] = od(lancer([O('120000', -150000), O('512001', 150000)], { jur }, cfg), 'affectation-n1');
  assert.equal(a.pieceDate, `${AN}-06-10`);
  const [sansDate] = od(lancer([O('120000', -150000), O('512001', 150000)], { jur: { ...jur, pv_affectation: { ...jur.pv_affectation, date_ag: `${AN}-02-30` } } }, cfg), 'affectation-n1');
  assert.ok(!sansDate || !sansDate.pieceDate, 'date de l\'AG impossible : aucune date de pièce');
});
