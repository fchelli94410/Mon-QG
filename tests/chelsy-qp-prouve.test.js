// Lot chelsy-qp-prouve-1 (fiche docs/lancements/LOT-chelsy-qp-prouve-1.json, avis avant code M1 à M3) : règle chelsy-qp-sci-cc-releve
// (oui de Franck du 29/12/2026, expert-comptable « pro ») : la jambe du compte courant d'une quote-part de BÉNÉFICE de SCI, et donc son
// écriture, est prouvée par le PV de l'AG (OD prouvée par preuvePvSci) ET par le relevé du compte courant de la société chez la SCI
// (rapprocherCc « lu » : date de l'AG, sens opposé, identité), si le montant LU au relevé = quote-part IMPRIMÉE du PV, au centime.
// Test écrit avant le code. Noms, SIREN, comptes, pièces, montants et dates inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rapprocherCc, segmentReleveCc, raisonFamille10Lue, PLUSIEURS_CC } from '../compta/faits/cc-sci.js';
import { jeuPieces, faitsPiece } from '../compta/faits/pieces-entite.js';
import { fusionnerLectures } from '../compta/faits/fait-enregistre.js';
import { quotesPartsLues, RAISON_QP_CONTREPARTIE, contrepartieQpProuvee, segmentQpProuvee } from '../compta/faits/od-fin.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { RAISONS } from '../compta/faits/banque-entite.js';
import { RECONNAISSEURS } from '../compta/faits/liasse-etape38.js';

const pad = (/** @type {string} */ s, /** @type {number} */ n) => String(s).padStart(n);
const ligne = (/** @type {string[]} */ ...[date, piece, jnl, lib, debit, credit, solde]) => `${date} ${piece.padEnd(16)} ${jnl.padEnd(5)} ${lib.padEnd(44)}${pad(debit, 12)}${pad('', 6)}${pad(credit, 12)}${pad(solde, 14)}`;
const total = (/** @type {string} */ d, /** @type {string} */ c, /** @type {string} */ s) => `${pad('', 50)}Total${pad(d, 30)}${pad('', 6)}${pad(c, 12)}${pad(s, 14)}`;
const ENTETE = (/** @type {string} */ nom, periode = 'Période du 01/01/2030 au 31/12/2030') => [`${nom}                         Grand-livre                         Page 1`, `                          ${periode}`,
  'Date       Pièce             Jnl   Libellé                                           Débit       Let.      Crédit         Solde'];
const LIGNES = [
  ligne('01/01/2030', '3001-AN-000001', 'AN', 'Solde à nouveau', '400,00', '', '400,00'), // inventé
  ligne('15/05/2030', '3005-RA-000001', 'OD', 'Affectation résultat (bénéfice)', '', '250,00', '150,00'), // inventé
  ligne('20/11/2030', '3011-BR-000008', 'BR', 'C/C SOCIETE ENT ESSAI', '30,00', '', '180,00'), // inventé
];
const releve = (/** @type {any} */ o = {}) => [...ENTETE(o.nom || 'SCI DES ESSAIS', o.periode), `Compte ${o.compte || '455009'}                C/C SOCIETE ENT ESSAI`, ...(o.lignes || LIGNES), o.total || total('430,00', '250,00', '180,00')].join('\n'); // inventé
const MAINTENANT = new Date('2031-06-01T12:00:00Z'), SHA = 'b'.repeat(64), SHA2 = 'e'.repeat(64);
const lec = (/** @type {string} */ agent, /** @type {any} */ o = {}) => ({ sorte: 'pv-sci', entite: 'ENT', exercice: 2029, fichier: { id: 'f', nom: 'pv.pdf', empreinte: o.sha || SHA }, page: 2, lu_par: { agent, date: '2031-05-30T10:00:00Z' },
  valeurs: { denomination: 'SCI DES ESSAIS', siren: '123456789', exercice_au: '2029-12-31', resultat_net: o.resultat || 100000, date_decision: '2030-05-15', decision: 'approuve', associe: 'Société ENT ESSAI', parts: 25, quote_part: o.qp || 25000, attribution: 'associes' }, // inventé
  citations: ['denomination', 'siren', 'exercice_au', 'resultat_net', 'date_decision', 'decision', 'associe', 'parts', 'quote_part', 'attribution'].map((champ) => ({ champ, page: 2, phrase: `phrase ${champ} (inventé)` })) });
const fait = (/** @type {any} */ o = {}) => { const f = /** @type {any} */ (fusionnerLectures(lec('un', o), lec('deux', o), MAINTENANT)); assert.ok(f.ok, f.raison); return { cle: f.cle, valeur: { ...f.fait, texte_verifie: true } }; };
const PV = { 2029: [{ sha256: SHA, page: 3, date_vue: '2031-05-31', source: 'signatures vues (inventé)' }] };
const STATUTS = { lus: true, clause_cloture: false, date: '2020-01-01', source: 'statuts inventés lus, art. 9' };
const S1 = { id: 's1', compte_courant: '468010', siren: '123456789', pv: PV, statuts: STATUTS, sous_comptes: { 467: '467010', 468: '468010' }, compte_cabinet: '455010', decide: true }; // inventé
const jeuCc = (/** @type {any} */ o = {}) => jeuPieces('cc', 'ENT', 2030, [faitsPiece('cc', { texte: o.texte || releve(o), nom: 'r.pdf', id: 'r', empreinte: 'a'.repeat(64), cc: { id: 's1', an: 2030, compte: '455009' } })], MAINTENANT, ['s1']).jeu[1]; // inventé
const REGLAGE = { ecart_jours: 3, journaux_a_nouveau: ['AN'] };
const LU = { id: 's1', fait: 'fait:x', exercice: '2030-12-31', resultat_n1: 100000, ir: true, parts: 25, parts_total: 100, affectation_lue: true }; // inventé
const FEC = [{ compte_fec: '761000', champs: { debit: 0, credit: 12345 } }]; // inventé
const q = (/** @type {any} */ o = {}) => quotesPartsLues({ an: 2030, comptes: { produit: '761000', charge: '655000' }, sci: [{ ...S1, ...(o.s || {}) }], jeu: { sci: [{ ...LU, ...(o.lu || {}) }], a_prouver: [] }, rattachement: 'decision-ag',
  pvSci: o.pvSci || [fait()], entite: 'ENT', fecN1: FEC, alternatives: {}, raisonCompte: {}, maintenant: MAINTENANT, ...('cc' in o ? { cc: o.cc } : { cc: { releves: o.releves || jeuCc(o), reglage: REGLAGE } }) });
const PIECE = '3005-RA-000001', DATE = '2030-05-15'; // inventé
/** tout ce qui n'est pas la raison : statuts, montants, comptes, dates */
const forme = (/** @type {any} */ r) => ({ statuts: r.statuts.map((/** @type {any} */ s) => [s.sci, s.statut, s.comptes]), od: r.od.map((/** @type {any} */ x) => [x.date, x.piece, x.statut, x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.statut])]) });

test('qpp-1 : tout lu → prouvé : PV prouvé, compte courant décidé, inscription lue au relevé à la date de l\'AG, montant lu = quote-part imprimée du PV ; sinon (garde de montant ou de date) « a-prouver »', () => {
  const avant = q({ cc: null }), r = q();
  const o = r.od[0], preuvePv = avant.od[0].lignes[1].raison;
  assert.equal(o.statut, 'prouve');
  assert.deepEqual(o.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.statut]), [['468010', 25000, 0, 'prouve'], ['761000', 0, 25000, 'prouve']]); // inventé
  assert.equal(o.lignes[0].raison, segmentQpProuvee(DATE, PIECE));
  assert.equal(o.raison, `${preuvePv} ; ${segmentQpProuvee(DATE, PIECE)}`);
  assert.equal(o.lignes[1].raison, preuvePv, 'ligne de produit inchangée');
  assert.ok(segmentQpProuvee(DATE, PIECE).startsWith(segmentReleveCc(DATE, PIECE)));
  assert.match(segmentQpProuvee(DATE, PIECE), /quote-part imprimée du PV/);
  assert.match(segmentQpProuvee(DATE, PIECE), /règle chelsy-qp-sci-cc-releve/);
  assert.deepEqual(r.statuts, [{ sci: 's1', statut: 'prouve', raison: `${preuvePv} ; ${segmentQpProuvee(DATE, PIECE)}`, comptes: ['761000', '468010'] }]);
  assert.deepEqual(r.cc.prises, [jeuCc().releves[0].ecritures[1].fait]);
  // montants, dates, pièces et nombre d'écritures inchangés
  assert.deepEqual(r.od.map((/** @type {any} */ x) => [x.date, x.piece, x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit])]), avant.od.map((/** @type {any} */ x) => [x.date, x.piece, x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit])]));
  // seule décision : garde de montant (montant LU du relevé = quote-part IMPRIMÉE du PV) et de date (date de l'AG)
  const z = { etat: 'lu', date: DATE, piece: PIECE, ecriture: 'fait:cc:x', montant: 25000 }; // inventé
  assert.equal(contrepartieQpProuvee(z, { date: DATE, quotePart: 25000 }), true);
  assert.equal(contrepartieQpProuvee({ ...z, montant: 25001 }, { date: DATE, quotePart: 25000 }), false, 'un centime d\'écart'); // inventé
  assert.equal(contrepartieQpProuvee({ ...z, montant: undefined }, { date: DATE, quotePart: 25000 }), false, 'montant lu absent');
  assert.equal(contrepartieQpProuvee(z, { date: DATE, quotePart: undefined }), false, 'quote-part imprimée absente');
  assert.equal(contrepartieQpProuvee({ ...z, date: '2030-05-16' }, { date: DATE, quotePart: 25000 }), false, 'autre date');
  assert.equal(contrepartieQpProuvee({ etat: 'ambigu' }, { date: DATE, quotePart: 25000 }), false);
  assert.equal(contrepartieQpProuvee(null, { date: DATE, quotePart: 25000 }), false);
});

test('qpp-2 : rapprocherCc rend le montant LU de l\'écriture du relevé (valeur imprimée, jamais recalculée)', () => {
  const r = rapprocherCc({ an: 2030, releves: jeuCc(), sci: [S1], pvSci: [fait()], entite: 'ENT', maintenant: MAINTENANT, reglage: REGLAGE,
    candidats: [{ cle: 'qp-s1', sorte: 'qp', compte: '468010', date: DATE, debit: 25000, credit: 0 }] }); // inventé
  assert.deepEqual(r.resultats['qp-s1'], { etat: 'lu', date: DATE, piece: PIECE, ecriture: jeuCc().releves[0].ecritures[1].fait, montant: jeuCc().releves[0].ecritures[1].credit });
});

test('qpp-3 : relevé absent, refusé, autre date, montant différent, même sens, identité refusée, autre année : « a-prouver », raison d\'avant à l\'octet', () => {
  const avant = q({ cc: null }), ref = { statuts: avant.statuts, od: avant.od };
  const pareil = (/** @type {any} */ r, /** @type {string} */ m) => { assert.deepEqual({ statuts: r.statuts, od: r.od }, ref, m); assert.deepEqual(r.cc.prises, [], m); };
  assert.ok(avant.od[0].raison.startsWith(RAISON_QP_CONTREPARTIE));
  pareil(q({ cc: { releves: null, reglage: REGLAGE } }), 'relevé absent');
  pareil(q({ periode: 'Période du 01/01/2029 au 31/12/2029' }), 'relevé d\'une autre année'); // inventé
  pareil(q({ total: total('440,00', '260,00', '180,00') }), 'Total ≠ somme des lignes'); // inventé
  pareil(q({ nom: 'AUTRE NOM' }), 'dénomination ≠ PV'); // inventé
  pareil(q({ lignes: [LIGNES[0], ligne('16/05/2030', PIECE, 'OD', 'Affectation', '', '250,00', '150,00'), LIGNES[2]] }), 'autre date'); // inventé
  pareil(q({ lignes: [LIGNES[0], ligne('15/05/2030', PIECE, 'OD', 'Affectation', '', '249,99', '150,01'), ligne('20/11/2030', '3011-BR-000008', 'BR', 'C/C', '30,00', '', '180,01')], total: total('430,00', '249,99', '180,01') }), 'un centime d\'écart'); // inventé
  pareil(q({ lignes: [LIGNES[0], ligne('15/05/2030', PIECE, 'OD', 'Affectation', '250,00', '', '650,00'), ligne('20/11/2030', '3011-BR-000008', 'BR', 'C/C', '30,00', '', '680,00')], total: total('680,00', '', '680,00') }), 'même sens'); // inventé
});

test('qpp-4 : pièce vide au relevé (rapprocherCc « lu », piece null) : « a-prouver », raison d\'avant ; segmentReleveCc jamais appelé avec null', () => {
  const avant = q({ cc: null }), j = jeuCc();
  j.releves[0].ecritures[1].piece = null;
  const r = q({ releves: j });
  assert.deepEqual({ statuts: r.statuts, od: r.od }, { statuts: avant.statuts, od: avant.od });
  assert.deepEqual(r.cc.prises, []);
  assert.doesNotMatch(JSON.stringify(r), /pièce « null »/);
  assert.equal(contrepartieQpProuvee({ etat: 'lu', date: DATE, piece: null, ecriture: 'x', montant: 25000 }, { date: DATE, quotePart: 25000 }), false); // inventé
});

test('qpp-5 : ambigu (deux écritures du même montant à la date de l\'AG) : « a-prouver », raison d\'avant + « plusieurs »', () => {
  const avant = q({ cc: null });
  const deux = q({ lignes: [...LIGNES, ligne('15/05/2030', '3005-RA-000002', 'OD', 'Bis', '', '250,00', '-70,00')], total: total('430,00', '500,00', '-70,00') }); // inventé
  assert.deepEqual(forme(deux), forme(avant));
  assert.equal(deux.od[0].raison, avant.od[0].raison.replace(RAISON_QP_CONTREPARTIE, `${RAISON_QP_CONTREPARTIE} ; ${PLUSIEURS_CC}`));
});

test('qpp-6 : hors règle : compte non décidé, perte, aucun PV, deux PV, fait absent : rien ne change à l\'octet', () => {
  const pareil = (/** @type {any} */ o, /** @type {string} */ m) => { const a = q({ ...o, cc: null }), b = q(o); assert.deepEqual({ statuts: b.statuts, od: b.od }, { statuts: a.statuts, od: a.od }, m); assert.ok(!b.statuts.some((/** @type {any} */ s) => s.statut === 'prouve' && s.comptes.includes('468010')), m); };
  pareil({ s: { decide: false } }, 'compte non décidé');
  pareil({ lu: { resultat_n1: -100000 }, pvSci: [fait({ resultat: -100000, qp: -25000 })] }, 'perte'); // inventé
  pareil({ s: { pv: {} } }, 'aucun PV listé');
  pareil({ s: { pv: { 2029: [PV[2029][0], { ...PV[2029][0], sha256: SHA2 }] } } }, 'deux PV listés');
  pareil({ pvSci: [] }, 'fait pv-sci absent');
  assert.equal(q({ s: { decide: false } }).od[0].statut, 'a-prouver');
});

// --- journal de l'entité : statut de la SCI, comptes à prouver, ligne de banque famille 10 (hors lot) ---
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const R10 = `${RAISONS[10]} ; aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)`;
const cfgJ = () => ({ attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512000' }, journaux: { b: { code: 'BQ' } }, contreparties: { r: '468010' }, // inventé
  od: { sci: { produit: '761000', charge: '655000', rattachement: 'decision-ag', liste: [S1], cc: REGLAGE } } });
const runJ = (/** @type {any[]} */ lignes, /** @type {any} */ o = {}) => journalEntite({ an: 2030, cfg: cfgJ(), classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: FEC, releves: null, suivants: [], fiches: [], dat: null, gl: null,
  entite: 'ENT', pvSci: [fait()], sci: { sci: [LU], a_prouver: [] }, maintenant: MAINTENANT, ...('cc' in o ? { cc: o.cc } : { cc: jeuCc() }) });

test('qpp-7 : journal : statut « quote-part SCI » prouvé (produit et compte courant) ; ligne famille 10 du même compte inchangée (hors lot), donc compte courant encore « à prouver » par elle', () => {
  const lignes = [['l1', 'b', '2030-11-21', 3000, 'Virement SCI', 'r', null, 10, 'a-prouver', R10, null]]; // inventé
  const avant = runJ(lignes, { cc: null }), apres = runJ(lignes);
  const st = (/** @type {any} */ r) => r.statuts.find((/** @type {any} */ s) => s.quoi === 'quote-part SCI s1');
  assert.equal(st(avant).statut, 'prouve'); assert.deepEqual(st(avant).comptes, ['761000']);
  assert.equal(st(apres).statut, 'prouve'); assert.deepEqual(st(apres).comptes, ['761000', '468010']);
  const qp = apres.journal.ecritures.find((/** @type {any} */ e) => e.source === 'qp-s1');
  assert.deepEqual(qp.lignes.map((/** @type {any} */ y) => y.statut), ['prouve', 'prouve']);
  const bq = (/** @type {any} */ r) => r.journal.ecritures.find((/** @type {any} */ e) => e.source === 'l1');
  assert.equal(bq(apres).lignes[1].statut, 'a-prouver');
  assert.equal(bq(apres).lignes[1].raison, raisonFamille10Lue('2030-11-20', '3011-BR-000008'));
  assert.equal(apres.journal.balance['468010'].statut, 'a-prouver');
  // toute autre écriture identique
  const autres = (/** @type {any} */ r) => r.journal.ecritures.filter((/** @type {any} */ e) => e.source !== 'qp-s1' && e.source !== 'l1');
  assert.deepEqual(autres(apres), autres(avant));
});

test('qpp-8 : code mort retiré (raisonQpReleve, PAPIER_QP_PAIEMENT, P-QP-PAIEMENT, C-QP-RELEVE-CC, reconnaisseur « releve-cc-sci ») ; une seule décision', () => {
  const src = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  for (const m of ['raisonQpReleve', 'PAPIER_QP_PAIEMENT']) assert.doesNotMatch(src('compta/faits/od-fin.js'), new RegExp(`\\b${m}\\b`), m);
  const att = JSON.parse(src('config/liasse-attente.json'));
  assert.equal(att.version, 'liasse-attente-11');
  assert.deepEqual([...att.papiers, ...att.contextes].map((/** @type {any} */ x) => x.id).filter((/** @type {string} */ id) => /P-QP-PAIEMENT|C-QP-RELEVE-CC/.test(id)), []);
  for (const id of ['C-QP-CONTREPARTIE', 'C-QP-PREUVE-PV']) assert.deepEqual(att.contextes.find((/** @type {any} */ c) => c.id === id).papiers, ['P-QP-CONTREPARTIE'], id);
  assert.deepEqual(Object.keys(RECONNAISSEURS), ['preuve-pv-sci']);
  assert.equal((src('compta/faits/od-fin.js').match(/contrepartieQpProuvee\(/g) || []).length, 2, 'définie une fois, appelée une fois');
});
