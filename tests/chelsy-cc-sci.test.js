// Lot chelsy-cc-sci-3 (fiche docs/lancements/LOT-chelsy-cc-sci-3.json, avis avant code M1 à M4) : relevé du compte courant de la société
// chez une SCI (extrait du grand livre de la SCI) rangé une fois (sorte « cc ») et rapproché au centime des lignes du journal de la même
// SCI (compta/faits/cc-sci.js › rapprocherCc, seule fonction de rapprochement). AUCUN statut ne change : raisons seules.
// Test écrit avant le code. Noms, SIREN, comptes, pièces, montants et dates inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireReleveCc, rapprocherCc, segmentReleveCc, lireSegmentReleveCc, raisonFamille10Lue, PLUSIEURS_CC } from '../compta/faits/cc-sci.js';
import { faitsPiece, jeuPieces, VERSIONS } from '../compta/faits/pieces-entite.js';
import { fusionnerLectures, nomAgent } from '../compta/faits/fait-enregistre.js';
import { quotesPartsLues, RAISON_QP_CONTREPARTIE, PAPIER_QP_PAIEMENT, raisonQpReleve } from '../compta/faits/od-fin.js';
import { decouperRaison, compterEtape38, LIASSE_ATTENTE, RECONNAISSEURS } from '../compta/faits/liasse-etape38.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { RAISONS } from '../compta/faits/banque-entite.js';
import { VERSION_JOURNAL, journalDe } from '../compta/faits/journal.js';
import { VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { SORTES } from '../compta/preuves/pieces-entite.mjs';
import { reglagesPiece } from '../api/_compta_faits_entite.js';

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
const releve = (/** @type {any} */ o = {}) => [...ENTETE(o.nom || 'SCI DES ESSAIS', o.periode), `Compte ${o.compte || '455009'}                C/C SOCIETE ENT ESSAI`, ...(o.lignes || LIGNES), o.total || total('430,00', '250,00', '180,00'), ...(o.apres || [])].join('\n'); // inventé
const REG = { an: 2030, compte: '455009' }; // inventé

test('cc-1 : relevé lu : dénomination en tête, période, compte, libellé, écritures par le solde progressif, Total lu par lireGrandLivre', () => {
  const r = lireReleveCc(releve(), REG);
  assert.deepEqual(r.refus, []);
  assert.equal(r.denomination, 'SCI DES ESSAIS');
  assert.equal(r.du, '2030-01-01'); assert.equal(r.au, '2030-12-31');
  assert.equal(r.compte, '455009'); assert.equal(r.lib, 'C/C SOCIETE ENT ESSAI');
  assert.deepEqual(r.total, { debit: 43000, credit: 25000, solde: 18000 });
  assert.deepEqual(r.ecritures.map((x) => [x.date, x.piece, x.journal, x.debit, x.credit, x.solde]),
    [['2030-01-01', '3001-AN-000001', 'AN', 40000, 0, 40000], ['2030-05-15', '3005-RA-000001', 'OD', 0, 25000, 15000], ['2030-11-20', '3011-BR-000008', 'BR', 3000, 0, 18000]]);
  // libellé recopié tel quel, aucun sens tiré du libellé
  assert.equal(r.ecritures[1].libelle, 'Affectation résultat (bénéfice)');
});

test('cc-2 : refus (code nouveau) : période absente, d\'une autre année, Total ≠ somme, solde final ≠ dernier solde progressif, ligne refusée, autre compte, bloc absent, texte vide', () => {
  const refus = (/** @type {string} */ t, reg = REG) => lireReleveCc(t, reg).refus.join(' ; ');
  assert.match(refus(releve({ periode: 'Grand-livre général' })), /période/);
  assert.match(refus(releve({ periode: 'Période du 01/01/2029 au 31/12/2029' })), /période/);
  assert.match(refus(releve({ periode: 'Période du 01/01/2030 au 31/12/2030   et du 01/01/2029 au 31/12/2029' })), /période/);
  // Total imprimé cohérent (débit − crédit = solde) mais ≠ somme des lignes
  assert.match(refus(releve({ total: total('440,00', '260,00', '180,00') })), /Total imprimé ≠ somme des lignes/); // inventé
  // ligne à montant nul et solde qui saute : sommes égales au Total, dernier solde progressif ≠ solde du Total
  assert.match(refus(releve({ lignes: [...LIGNES, ligne('31/12/2030', '3012-OD-000009', 'OD', 'Saut', '0,00', '', '999,00')] })), /dernier solde progressif/); // inventé
  assert.match(refus(releve({ lignes: [...LIGNES.slice(0, 2), ligne('20/11/2030', '3011-BR-000008', 'BR', 'X', '30,00', '', '170,00')], total: total('430,00', '250,00', '180,00') })), /solde progressif|refusée/); // inventé
  assert.match(refus(releve({ compte: '455001' })), /compte imprimé/); // inventé
  assert.match(refus(releve({ apres: ['Compte 455002                C/C AUTRE', ligne('02/02/2030', '3002-BR-000001', 'BR', 'Y', '1,00', '', '1,00'), total('1,00', '', '1,00')] })), /un seul compte/); // inventé
  assert.match(refus(ENTETE('SCI DES ESSAIS').join('\n')), /bloc|compte/);
  assert.match(refus(''), /./);
  assert.match(refus(releve(), { an: 2030, compte: '' }), /compte/);
});

test('cc-3 : faits « cc » (lu une fois) et jeu cc-<e> : un relevé par SCI ; refus gardé dans un fait ; absent ou plusieurs = à prouver', () => {
  assert.equal(VERSIONS.cc, 'cc-entite-v1');
  const p = (/** @type {string} */ t, /** @type {string} */ e) => faitsPiece('cc', { texte: t, nom: 'releve.pdf', id: `id-${e[0]}`, empreinte: e, cc: { id: 's1', an: 2030, compte: '455009' } }); // inventé
  const ok = p(releve(), 'a'.repeat(64)), ko = p(releve({ periode: 'rien' }), 'c'.repeat(64));
  assert.deepEqual(ok.refus, []);
  assert.ok(ok.faits.length === 4 && ok.faits.every(([k]) => /^fait:cc:a{64}:o\d+:cc-entite-v1$/.test(k)));
  assert.equal(ko.faits.length, 1); assert.match(String(ko.faits[0][1].champs.refus), /période/);
  const jeu = (/** @type {any[]} */ lus) => jeuPieces('cc', 'ENT', 2030, lus, new Date('2031-06-01T00:00:00Z'), ['s1', 's2']).jeu[1];
  const j = jeu([ok]);
  assert.equal(j.releves.length, 1);
  const r0 = j.releves[0];
  assert.equal(r0.sci, 's1'); assert.equal(r0.denomination, 'SCI DES ESSAIS'); assert.equal(r0.lib, 'C/C SOCIETE ENT ESSAI');
  assert.deepEqual(r0.ecritures.map((/** @type {any} */ x) => [x.date, x.piece, x.journal, x.debit, x.credit]), [['2030-01-01', '3001-AN-000001', 'AN', 40000, 0], ['2030-05-15', '3005-RA-000001', 'OD', 0, 25000], ['2030-11-20', '3011-BR-000008', 'BR', 3000, 0]]);
  assert.ok(r0.ecritures.every((/** @type {any} */ x) => /^fait:cc:/.test(x.fait)));
  assert.ok(j.a_prouver.some((/** @type {string} */ x) => /^SCI s2 : relevé du compte courant chez la SCI non rangé/.test(x)));
  assert.equal(jeu([ko]).releves.length, 0); assert.ok(jeu([ko]).a_prouver.some((/** @type {string} */ x) => /^SCI s1 : .*période/.test(x)));
  const deux = jeu([ok, p(releve(), 'd'.repeat(64))]);
  assert.equal(deux.releves.length, 0); assert.ok(deux.a_prouver.some((/** @type {string} */ x) => /^SCI s1 : plusieurs relevés/.test(x)));
});

// --- identité et rapprochement ---
const MAINTENANT = new Date('2031-06-01T12:00:00Z'), SHA = 'b'.repeat(64), SHA2 = 'e'.repeat(64);
const lec = (/** @type {string} */ agent, /** @type {any} */ o = {}) => ({ sorte: 'pv-sci', entite: 'ENT', exercice: 2029, fichier: { id: 'f', nom: 'pv.pdf', empreinte: o.sha || SHA }, page: 2, lu_par: { agent, date: '2031-05-30T10:00:00Z' },
  valeurs: { denomination: o.denomination || 'SCI DES ESSAIS', siren: o.siren || '123456789', exercice_au: '2029-12-31', resultat_net: 100000, date_decision: '2030-05-15', decision: 'approuve', associe: o.associe || 'Société ENT ESSAI', parts: 25, quote_part: 25000, attribution: 'associes' }, // inventé
  citations: ['denomination', 'siren', 'exercice_au', 'resultat_net', 'date_decision', 'decision', 'associe', 'parts', 'quote_part', 'attribution'].map((champ) => ({ champ, page: 2, phrase: `phrase ${champ} (inventé)` })) });
const fait = (/** @type {any} */ o = {}) => { const f = /** @type {any} */ (fusionnerLectures(lec('un', o), lec('deux', o), MAINTENANT)); assert.ok(f.ok, f.raison); return { cle: f.cle, valeur: { ...f.fait, texte_verifie: true } }; };
const PV = { 2029: [{ sha256: SHA, page: 3, date_vue: '2031-05-31', source: 'signatures vues (inventé)' }] };
const STATUTS = { lus: true, clause_cloture: false, date: '2020-01-01', source: 'statuts inventés lus, art. 9' };
const S1 = { id: 's1', compte_courant: '468010', siren: '123456789', pv: PV, statuts: STATUTS, sous_comptes: { 467: '467010', 468: '468010', 267: '267010' } }; // inventé
const S2 = { id: 's2', compte_courant: '468020', siren: '987654321', pv: { 2029: [{ ...PV[2029][0], sha256: SHA2 }] }, statuts: STATUTS, sous_comptes: { 468: '468020' } }; // inventé
const jeuCc = (/** @type {any} */ o = {}) => jeuPieces('cc', 'ENT', 2030, [faitsPiece('cc', { texte: o.texte || releve(), nom: 'r.pdf', id: 'r', empreinte: 'a'.repeat(64), cc: { id: 's1', an: 2030, compte: '455009' } })], MAINTENANT, ['s1']).jeu[1]; // inventé
const REGLAGE = { ecart_jours: 3, journaux_a_nouveau: ['AN'] };
const qpC = (/** @type {any} */ o = {}) => ({ cle: 'qp-s1', sorte: 'qp', compte: '468010', date: '2030-05-15', debit: 25000, credit: 0, ...o }); // inventé
const bqC = (/** @type {string} */ cle, /** @type {string} */ date, /** @type {any} */ o = {}) => ({ cle, sorte: 'banque', compte: '468010', date, debit: 0, credit: 3000, ...o }); // inventé
const rap = (/** @type {any} */ o = {}) => rapprocherCc({ an: 2030, releves: 'releves' in o ? o.releves : jeuCc(o), sci: o.sci || [S1], pvSci: o.pvSci || [fait()], entite: 'ENT', maintenant: MAINTENANT, reglage: 'reglage' in o ? o.reglage : REGLAGE, candidats: o.candidats || [qpC()], exclues: o.exclues || [] });

test('cc-4 : identité par valeurs LUES du fait pv-sci du PV listé : dénomination (espace chiffre-lettre égal), libellé avec l\'associé, SIREN ; sinon relevé refusé, rien rapproché', () => {
  const ok = rap();
  assert.equal(ok.releves.s1.etat, 'lu'); assert.equal(ok.resultats['qp-s1'].etat, 'lu');
  assert.equal(nomAgent('SCI LES 9 X'), nomAgent('SCI LES 9X')); // inventé : espace entre chiffre et lettre
  const neuf = rap({ texte: releve({ nom: 'SCI LES 9 X' }), pvSci: [fait({ denomination: 'SCI LES 9X' })] }); // inventé
  assert.equal(neuf.releves.s1.etat, 'lu');
  const refuse = (/** @type {any} */ o, /** @type {RegExp} */ re) => { const r = rap(o); assert.equal(r.releves.s1.etat, 'refuse'); assert.match(r.releves.s1.raison, /^identité de la SCI non contrôlée : /); assert.match(r.releves.s1.raison, re); assert.deepEqual(r.resultats, {}); assert.deepEqual(r.prises, []); };
  refuse({ texte: releve({ nom: 'LES 9X' }), pvSci: [fait({ denomination: 'SCI LES 9X' })] }, /dénomination/); // inventé : forme sociale d'un seul côté
  refuse({ pvSci: [] }, /fait enregistré absent/);
  refuse({ pvSci: [fait({ sha: SHA2 })] }, /fait enregistré absent|fichier changé/);
  refuse({ pvSci: [fait({ siren: '111111111' })] }, /SIREN/); // inventé
  refuse({ pvSci: [fait({ associe: 'Société AUTRE' })] }, /associé/); // inventé
  refuse({ sci: [{ ...S1, pv: { 2029: [PV[2029][0], { ...PV[2029][0], sha256: SHA2 }] } }] }, /PV/);
  refuse({ sci: [{ ...S1, pv: {} }] }, /PV/);
});

test('cc-5 : formes sans espaces des SCI de la liste distinctes, sinon erreur de config (les deux refusées) ; une autre SCI n\'est jamais égale', () => {
  const pv = [fait({ denomination: 'SCI LES 9X' }), fait({ sha: SHA2, siren: '987654321', denomination: 'SCI LES 9 X' })]; // inventé
  const r = rap({ texte: releve({ nom: 'SCI LES 9X' }), sci: [S1, S2], pvSci: pv }); // inventé
  assert.equal(r.releves.s1.etat, 'refuse'); assert.match(r.releves.s1.raison, /non distinctes/);
  const autre = rap({ sci: [S1, S2], pvSci: [fait(), fait({ sha: SHA2, siren: '987654321', denomination: 'SCI AUTRE' })] }); // inventé
  assert.equal(autre.releves.s1.etat, 'lu'); assert.equal(autre.releves.s2.etat, 'absent');
});

test('cc-6 : quote-part : date de l\'AG égale, montant au centime, sens opposé ; autre date, même sens ou autre compte : rien', () => {
  assert.deepEqual(rap().resultats['qp-s1'], { etat: 'lu', date: '2030-05-15', piece: '3005-RA-000001', ecriture: jeuCc().releves[0].ecritures[1].fait });
  assert.deepEqual(rap().prises, [jeuCc().releves[0].ecritures[1].fait]);
  assert.equal(rap({ candidats: [qpC({ date: '2030-05-16' })] }).resultats['qp-s1'], undefined);
  assert.equal(rap({ candidats: [qpC({ debit: 0, credit: 25000 })] }).resultats['qp-s1'], undefined);
  assert.equal(rap({ candidats: [qpC({ debit: 25001 })] }).resultats['qp-s1'], undefined); // inventé
  assert.equal(rap({ candidats: [qpC({ compte: '468020' })] }).resultats['qp-s1'], undefined); // inventé : compte d'une autre SCI
  assert.equal(rap({ candidats: [qpC({ compte: '467010' })] }).resultats['qp-s1'].etat, 'lu'); // sous-compte de la même SCI
  // la quote-part n'a jamais d'écart de date, même avec N en config
  assert.equal(rap({ candidats: [qpC({ date: '2030-05-14' })], reglage: { ...REGLAGE, ecart_jours: 30 } }).resultats['qp-s1'], undefined);
});

test('cc-7 : banque : écart ≤ N jours lu en config (1 et N : lu ; N+1 : rien) ; N absent ou illisible : aucune ligne rapprochée ; à-nouveau jamais rapprochable', () => {
  const b = (/** @type {string} */ d, reglage = REGLAGE) => rap({ candidats: [bqC('b1', d)], reglage }).resultats.b1;
  assert.deepEqual(b('2030-11-21'), { etat: 'lu', date: '2030-11-20', piece: '3011-BR-000008', ecriture: jeuCc().releves[0].ecritures[2].fait });
  assert.equal(b('2030-11-23').etat, 'lu'); assert.equal(b('2030-11-17').etat, 'lu');
  assert.equal(b('2030-11-24'), undefined);
  for (const reglage of [{ journaux_a_nouveau: ['AN'] }, { ...REGLAGE, ecart_jours: -1 }, { ...REGLAGE, ecart_jours: 1.5 }, { ...REGLAGE, ecart_jours: '3' }]) {
    const r = rap({ candidats: [bqC('b1', '2030-11-21'), qpC()], reglage });
    assert.equal(r.resultats.b1, undefined); assert.equal(r.resultats['qp-s1'].etat, 'lu');
    assert.ok(r.notes.some((/** @type {string} */ x) => /écart de jours/.test(x)));
  }
  // à-nouveau (journal imprimé de la liste fermée) du même montant qu'une ligne de banque : jamais rapproché
  assert.equal(rap({ candidats: [bqC('b0', '2030-01-02', { debit: 0, credit: 40000 })] }).resultats.b0, undefined); // inventé
  assert.equal(rap({ candidats: [bqC('b0', '2030-01-02', { debit: 0, credit: 40000 })], reglage: { ecart_jours: 3, journaux_a_nouveau: ['XX'] } }).resultats.b0.etat, 'lu'); // inventé : liste fermée
  // journal illisible sur une ligne du premier jour : relevé refusé
  const sansJnl = releve({ lignes: [ligne('01/01/2030', '3001-AN-000001', 'AN', 'Solde à nouveau', '400,00', '', '400,00').replace(/3001-AN-000001\s+AN\s+/, 'Solde '), ...LIGNES.slice(1)] }); // inventé
  const r = rap({ texte: sansJnl });
  assert.equal(r.releves.s1.etat, 'refuse'); assert.match(r.releves.s1.raison, /à-nouveau non identifié/); assert.deepEqual(r.resultats, {});
  // liste des journaux d'à-nouveau absente : relevé refusé
  assert.equal(rap({ reglage: { ecart_jours: 3 } }).releves.s1.etat, 'refuse');
});

test('cc-8 : unicité : deux écritures du même montant dans la fenêtre, ou deux lignes pour une écriture = ambigu ; une écriture ne sert qu\'une fois (exclues)', () => {
  const deux = releve({ lignes: [...LIGNES, ligne('22/11/2030', '3011-BR-000009', 'BR', 'C/C', '30,00', '', '210,00')], total: total('460,00', '250,00', '210,00') }); // inventé
  assert.equal(rap({ texte: deux, candidats: [bqC('b1', '2030-11-21')] }).resultats.b1.etat, 'ambigu');
  const r = rap({ candidats: [bqC('b1', '2030-11-21'), bqC('b2', '2030-11-22')] });
  assert.equal(r.resultats.b1.etat, 'ambigu'); assert.equal(r.resultats.b2.etat, 'ambigu'); assert.deepEqual(r.prises, []);
  const pris = rap().prises;
  assert.equal(rap({ candidats: [qpC()], exclues: pris }).resultats['qp-s1'], undefined);
  assert.equal(PLUSIEURS_CC, 'plusieurs écritures de même montant au relevé du compte courant chez la SCI');
});

test('cc-9 : relevé absent (sci-2 : solde seul) ou jeu absent : rien rapproché, état « absent »', () => {
  assert.equal(rap({ releves: null }).releves.s1.etat, 'absent');
  assert.deepEqual(rap({ releves: null }).resultats, {});
  const r = rap({ sci: [S2], candidats: [qpC({ cle: 'qp-s2', compte: '468020' })], pvSci: [fait({ sha: SHA2, siren: '987654321', denomination: 'SCI AUTRE' })] }); // inventé
  assert.equal(r.releves.s2.etat, 'absent'); assert.deepEqual(r.resultats, {});
});

test('cc-10 : segment du relevé (seule construction, reconnu en le reconstruisant) et raison famille 10', () => {
  const s = segmentReleveCc('2030-05-15', '3005-RA-000001'); // inventé
  assert.deepEqual(lireSegmentReleveCc(s), { date: '2030-05-15', piece: '3005-RA-000001' });
  assert.equal(lireSegmentReleveCc(s.replace('2030-05-15', '2030-02-30')), null);
  assert.equal(lireSegmentReleveCc(`${s} `), null);
  assert.equal(lireSegmentReleveCc(segmentReleveCc('2030-05-15', 'A ; B')), null);
  assert.equal(decouperRaison(s)?.length, 1);
  assert.equal(raisonFamille10Lue('2030-11-20', '3011-BR-000008'), 'mouvement lu au relevé du compte courant chez la SCI (2030-11-20, pièce 3011-BR-000008) ; à fournir : convention d\'avance en compte courant signée'); // inventé
  assert.ok(RECONNAISSEURS['releve-cc-sci'](s)); assert.ok(!RECONNAISSEURS['releve-cc-sci']('autre'));
});

// --- quote-part (od-fin) : raison seule ---
const lu = { id: 's1', fait: 'fait:x', exercice: '2030-12-31', resultat_n1: 100000, ir: true, parts: 25, parts_total: 100, affectation_lue: true }; // inventé
const FEC = [{ compte_fec: '761000', champs: { debit: 0, credit: 12345 } }]; // inventé
const q = (/** @type {any} */ o = {}) => quotesPartsLues({ an: 2030, comptes: { produit: '761000', charge: '655000' }, sci: [{ ...S1, compte_cabinet: '455010', decide: true, ...(o.s || {}) }], jeu: { sci: [lu], a_prouver: [] }, rattachement: 'decision-ag',
  pvSci: [fait()], entite: 'ENT', fecN1: FEC, alternatives: {}, raisonCompte: {}, maintenant: MAINTENANT, ...('cc' in o ? { cc: o.cc } : { cc: { releves: jeuCc(o), reglage: REGLAGE } }) });
const statutsDe = (/** @type {any} */ r) => ({ statuts: r.statuts, od: r.od.map((/** @type {any} */ x) => [x.statut, x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.statut])]) });

test('cc-11 : QP au compte courant décidé, relevé lu : statut « a-prouver » GARDÉ, raison nouvelle (relevé lu, paiement ou décision) ; sinon raison actuelle', () => {
  const avant = q({ cc: null }), apres = q();
  assert.deepEqual(statutsDe(apres), statutsDe(avant), 'aucun statut ne change');
  assert.equal(avant.od[0].raison.startsWith(RAISON_QP_CONTREPARTIE), true);
  const segs = /** @type {string[]} */ (decouperRaison(apres.od[0].raison));
  assert.deepEqual(segs.slice(0, 5), ['à prouver : contrepartie du produit au compte courant, sans paiement en banque', segmentReleveCc('2030-05-15', '3005-RA-000001'), PAPIER_QP_PAIEMENT,
    'l\'écriture reste « à prouver » tant que sa contrepartie l\'est (règle chelsy-qp-sci-decision-ag)', 'produit seul prouvé']);
  assert.equal(apres.od[0].raison, `${raisonQpReleve('2030-05-15', '3005-RA-000001')} ; ${apres.od[0].lignes[1].raison}`);
  assert.equal(apres.od[0].lignes[0].raison, apres.od[0].raison);
  // MOYEN 1 : le papier dit honnêtement que le paiement peut ne jamais exister et que ce qui manque est une décision
  assert.match(PAPIER_QP_PAIEMENT, /^à fournir : paiement en banque de la quote-part/); assert.match(PAPIER_QP_PAIEMENT, /peut ne jamais exister/); assert.match(PAPIER_QP_PAIEMENT, /décision/);
  assert.deepEqual(apres.cc.prises, [jeuCc().releves[0].ecritures[1].fait]);
  // autre date, relevé absent, identité refusée : raison actuelle
  assert.equal(q({ texte: releve({ lignes: [LIGNES[0], ligne('16/05/2030', '3005-RA-000001', 'OD', 'Affectation', '', '250,00', '150,00'), LIGNES[2]] }) }).od[0].raison, avant.od[0].raison); // inventé
  assert.equal(q({ cc: { releves: null, reglage: REGLAGE } }).od[0].raison, avant.od[0].raison);
  assert.equal(q({ texte: releve({ nom: 'AUTRE NOM' }) }).od[0].raison, avant.od[0].raison); // inventé
  // ambigu : raison actuelle + segment « plusieurs »
  const deux = releve({ lignes: [...LIGNES, ligne('15/05/2030', '3005-RA-000002', 'OD', 'Bis', '', '250,00', '-70,00')], total: total('430,00', '500,00', '-70,00') }); // inventé
  const amb = q({ texte: deux });
  assert.deepEqual(statutsDe(amb), statutsDe(avant));
  assert.equal(amb.od[0].raison, avant.od[0].raison.replace(RAISON_QP_CONTREPARTIE, `${RAISON_QP_CONTREPARTIE} ; ${PLUSIEURS_CC}`));
  // compte non décidé : aucune recherche (raison de nature inchangée)
  assert.equal(q({ s: { decide: false } }).od[0].raison, q({ s: { decide: false }, cc: null }).od[0].raison);
});

test('cc-12 : liasse : la case de la QP reste « en attente » (P-QP-PAIEMENT), jamais bloquante ; liste version liasse-attente-8 ; versions du lot', () => {
  assert.equal(LIASSE_ATTENTE.version, 'liasse-attente-8');
  assert.equal(VERSION_JOURNAL, 'journal-6'); assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-42');
  const P = LIASSE_ATTENTE.papiers.find((p) => p.id === 'P-QP-PAIEMENT');
  assert.ok(P && P.re.some((r) => r.test(PAPIER_QP_PAIEMENT)));
  const ctx = LIASSE_ATTENTE.contextes.find((c) => c.id === 'C-QP-RELEVE-CC');
  assert.deepEqual(ctx && ctx.papiers, ['P-QP-PAIEMENT']); assert.equal(ctx && ctx.reconnaisseur, 'releve-cc-sci');
  for (const id of ['C-QP-CONTREPARTIE', 'C-QP-PREUVE-PV']) assert.ok(LIASSE_ATTENTE.contextes.find((c) => c.id === id)?.papiers.includes('P-QP-PAIEMENT'));
  const raison = q().od[0].raison, id = '2033-B|242';
  const liste = { cases: [{ formulaire: '2033-B', case: '242' }] };
  const r = compterEtape38({ [id]: { statut: 'a-prouver', raison } }, liste);
  assert.equal(r.en_attente, 1, JSON.stringify(r.segments_hors_liste)); assert.equal(r.bloquantes, 0);
  assert.ok(r.papiers.some((p) => p.id === 'P-QP-PAIEMENT'));
  // segment du relevé sans le papier P-QP-PAIEMENT : bloquant ; deux segments du relevé : bloquant
  assert.equal(compterEtape38({ [id]: { statut: 'a-prouver', raison: raison.replace(` ; ${PAPIER_QP_PAIEMENT}`, '') } }, liste).bloquantes, 1);
  const s = segmentReleveCc('2030-05-15', '3005-RA-000001'); // inventé
  assert.equal(compterEtape38({ [id]: { statut: 'a-prouver', raison: raison.replace(s, `${s} ; ${s}`) } }, liste).bloquantes, 1);
  // raison famille 10 nouvelle : reste bloquante (hors liste)
  assert.equal(compterEtape38({ [id]: { statut: 'a-prouver', raison: raisonFamille10Lue('2030-11-20', 'P') } }, liste).bloquantes, 1);
});

// --- journal : ligne de banque famille 10 ---
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const R10 = `${RAISONS[10]} ; aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)`;
const cfgJ = (/** @type {any} */ cc = REGLAGE) => ({ attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512000' }, journaux: { b: { code: 'BQ' } }, contreparties: { r: '468010' }, // inventé
  od: { sci: { produit: '761000', charge: '655000', liste: [S1], ...(cc ? { cc } : {}) } } });
const lig = (/** @type {string} */ id, /** @type {string} */ date, montant = 3000, raison = R10, famille = 10) => [id, 'b', date, montant, 'Virement SCI', 'r', null, famille, 'a-prouver', raison, null]; // inventé
const runJ = (/** @type {any[]} */ lignes, /** @type {any} */ o = {}) => journalEntite({ an: 2030, cfg: o.cfg || cfgJ(), classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null,
  entite: 'ENT', pvSci: [fait()], maintenant: MAINTENANT, ...('cc' in o ? { cc: o.cc } : { cc: jeuCc(o) }) });
const statutsJ = (/** @type {any} */ r) => ({ statuts: r.statuts.map((/** @type {any} */ s) => [s.quoi, s.statut]), ec: r.journal.ecritures.map((/** @type {any} */ e) => [e.source, e.statut, e.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.statut])]) });
const raisonDe = (/** @type {any} */ r, /** @type {string} */ id) => r.journal.ecritures.find((/** @type {any} */ e) => e.source === id).lignes[1].raison;

test('cc-13 : famille 10 du même compte courant, relevé lu à N jours au plus : statut GARDÉ, raison nouvelle (convention seule) ; sinon raison actuelle', () => {
  const lignes = [lig('l1', '2030-11-21'), lig('l2', '2030-11-25'), lig('l3', '2030-11-21', -3000), lig('l4', '2030-11-21', 3000, 'autre raison'), lig('l5', '2030-11-21', 3000, R10, 6)]; // inventé
  const avant = runJ(lignes, { cc: null }), apres = runJ(lignes);
  assert.deepEqual(statutsJ(apres), statutsJ(avant), 'aucun statut ne change');
  assert.equal(raisonDe(avant, 'l1'), R10);
  assert.equal(raisonDe(apres, 'l1'), raisonFamille10Lue('2030-11-20', '3011-BR-000008'));
  for (const id of ['l2', 'l3', 'l4', 'l5']) assert.equal(raisonDe(apres, id), raisonDe(avant, id), id);
  assert.deepEqual(apres.journal.controles.releve_cc, { s1: { etat: 'lu', raison: null } });
  assert.equal(avant.journal.controles.releve_cc, undefined);
  // N absent en config : aucune ligne rapprochée, note dite
  const sansN = runJ(lignes, { cfg: cfgJ({ journaux_a_nouveau: ['AN'] }) });
  assert.equal(raisonDe(sansN, 'l1'), R10); assert.deepEqual(statutsJ(sansN), statutsJ(avant));
  // réglage cc absent : rien
  assert.equal(raisonDe(runJ(lignes, { cfg: cfgJ(null) }), 'l1'), R10);
  // deux lignes pour une écriture : ambigu, raison actuelle + « plusieurs »
  const amb = runJ([lig('l1', '2030-11-21'), lig('l6', '2030-11-19')]);
  assert.equal(raisonDe(amb, 'l1'), `${R10} ; ${PLUSIEURS_CC}`); assert.equal(raisonDe(amb, 'l6'), `${R10} ; ${PLUSIEURS_CC}`);
});

test('cc-14 : une seule fonction de rapprochement (cc-sci.js), appelée par od-fin.js et journal-entite.js ; sorte « cc » branchée (robot, réglages)', () => {
  const src = (/** @type {string} */ f) => readFileSync(new URL(`../compta/faits/${f}`, import.meta.url), 'utf8');
  for (const f of ['od-fin.js', 'journal-entite.js']) {
    assert.match(src(f), /import \{[^}]*\brapprocherCc\b[^}]*\} from '\.\/cc-sci\.js'/, f);
    assert.equal((src(f).match(/rapprocherCc\(/g) || []).length, 1, `${f} : un seul appel`);
  }
  assert.ok(SORTES.includes('cc'));
  const cfg = { pieces: { ENT: { racine: 'R', sci: { siren_entite: '1', liste: [{ id: 's1', siren: '2', chemin: 'x', motif: '^a$', cc: { racine: 'Q', dossier: 'D {an}', motif: '^{an} - releve\\.pdf$', compte: '455009' } }, { id: 's2', siren: '3', chemin: 'y', motif: '^b$' }] } } } }; // inventé
  const r = /** @type {any} */ (reglagesPiece('ENT', 2030, 'cc', cfg));
  assert.deepEqual(r.liste.map((/** @type {any} */ z) => [z.sci, z.dossier, z.compte, z.motif.test('2030 - releve.pdf')]), [['s1', 'Q/D 2030', '455009', true]]);
  assert.equal(reglagesPiece('ENT', 2030, 'cc', { pieces: { ENT: { sci: { liste: [{ id: 's2' }] } } } }), null);
});

test('51t : écart réel du relevé du compte courant chez la SCI (od.sci.cc.ecart_jours) : trois jours admis, quatre non', () => {
  const reel = /** @type {any} */ (journalDe('CHELSY')).od.sci.cc;
  assert.equal(rap({ candidats: [bqC('b1', '2030-11-23')], reglage: reel }).resultats.b1?.etat, 'lu'); // inventé : trois jours après
  assert.equal(rap({ candidats: [bqC('b1', '2030-11-24')], reglage: reel }).resultats.b1, undefined); // inventé : quatre jours après
});

// --- élargissement du 29/12/2026 : forme réelle (tête « code - forme nom », associé préfixé de sa forme), listes fermées en config ---
const FORMES = { ...REGLAGE, formes_tete: ['SCI'], formes_associe: ['Société'] }; // inventé
const LIB_SANS = (/** @type {string} */ t) => t.replace('C/C SOCIETE ENT ESSAI', 'C/C ENT ESSAI'); // inventé : libellé sans la forme

test('cc-forme-1 : forme réelle anonymisée acceptée : tête « code - SCI nom », PV « nom », associé « Société nom », libellé « C/C nom »', () => {
  const r = rap({ texte: LIB_SANS(releve({ nom: '9ABC - SCI ABC' })), pvSci: [fait({ denomination: 'ABC' })], reglage: FORMES }); // inventé
  assert.equal(r.releves.s1.etat, 'lu', r.releves.s1.raison ?? '');
  assert.equal(r.resultats['qp-s1'].etat, 'lu');
  // même forme sans listes en config : refus (rien retiré en silence)
  assert.equal(rap({ texte: LIB_SANS(releve({ nom: '9ABC - SCI ABC' })), pvSci: [fait({ denomination: 'ABC' })] }).releves.s1.etat, 'refuse'); // inventé
});

test('cc-forme-2 : forme hors liste, deux formes, autre nom après le code : refus ; associé sans préfixe : « contient » inchangé ; liste illisible : refus', () => {
  const etat = (/** @type {string} */ nom, /** @type {any} */ o = {}) => rap({ texte: LIB_SANS(releve({ nom })), pvSci: [fait({ denomination: 'ABC', ...o })], reglage: o.reglage || FORMES }).releves.s1; // inventé
  assert.match(etat('9ABC - SARL ABC').raison, /dénomination/); // inventé : forme hors liste
  assert.match(etat('9ABC - SCI SCI ABC').raison, /dénomination/); // inventé : deux formes
  assert.match(etat('9ABC - SCI ABD').raison, /dénomination/); // inventé : autre nom
  assert.equal(etat('9ABC - SCI ABC', { associe: 'ENT ESSAI' }).etat, 'lu'); // inventé : associé sans préfixe
  assert.match(etat('9ABC - SCI ABC', { associe: 'SARL ENT ESSAI' }).raison, /associé/); // inventé : préfixe hors liste
  assert.match(etat('9ABC - SCI ABC', { reglage: { ...FORMES, formes_tete: 'SCI' } }).raison, /forme/); // inventé : liste illisible
  assert.match(etat('9ABC - SCI ABC', { reglage: { ...FORMES, formes_associe: [''] } }).raison, /forme/); // inventé : liste illisible
});

test('cc-forme-3 : listes fermées lues en config réelle (od.sci.cc.formes_tete, formes_associe) ; deux SCI égales une fois la forme retirée : non distinctes', () => {
  const reel = /** @type {any} */ (journalDe('CHELSY')).od.sci.cc;
  for (const k of ['formes_tete', 'formes_associe']) assert.ok(Array.isArray(reel[k]) && reel[k].length && reel[k].every((/** @type {any} */ x) => typeof x === 'string' && x.trim()), k);
  const r = rap({ texte: LIB_SANS(releve({ nom: '9ABC - SCI ABC' })), sci: [S1, S2], pvSci: [fait({ denomination: 'ABC' }), fait({ sha: SHA2, siren: '987654321', denomination: 'SCI ABC' })], reglage: FORMES }); // inventé
  assert.match(r.releves.s1.raison, /non distinctes/);
});
