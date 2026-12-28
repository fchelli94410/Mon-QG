// Lot C2-2b3b-1 : lignes du don (330), de la réduction mécénat et des produits d'impôt (350), plan refaire-zero/chelsy/plan-c2-2b3b1.md
// relu « pro ». Données inventées.
import { CADRE_B } from '../compta/faits/lignes-cadre-b.js';
const CB = new Set(CADRE_B.cases.flatMap((/** @type {any} */ c) => [...c.regles.map((/** @type {any} */ r) => r.motif), ...(c.toujours ? [c.toujours.motif] : [])])); // lot rf-lignes-2 : ligne « toujours » (somptuaires)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { correctionsFiscales } from '../compta/faits/corrections-fiscales.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { rangerLiasseEntite, chercherLiasseEntite } from '../api/_compta_liasse_entite.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { LIASSE_IS } from '../api/_config.js';

const DEP = createRequire(import.meta.url)('../config/liasse-dependances.json');
const AN = 2029;
const DON = { type_doc: 'comptes|recudon', charge: '623800', dette: '401000', aux: 'FDON', libelle: 'ch[eè]que' };
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, od: { don: DON } };
const b = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit, statut: 'prouve' });
const odDon = (/** @type {any[]} */ lignes) => ({ source: 'don-r1', lignes });
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte, debit, credit, raison: 'fiche du reçu remplie par IA' });
const J = (/** @type {any} */ o = {}) => ({ balance: { '623800': b(30000, 0) }, statuts: [{ quoi: 'don', statut: 'a-prouver', raison: 'fiche IA' }], ecritures: [odDon([L('623800', 30000, 0), L('401000', 0, 30000)])], ...o });
const run = (/** @type {any} */ journal, cfg = CFG) => correctionsFiscales({ an: AN, cfg, journal, sci: null, sciCle: null }).lignes;
const m = (/** @type {any[]} */ ls, /** @type {string} */ k) => ls.filter((l) => l.motif === k);

test('C2-2b3b1-1 : don relié : 330 chiffrée (débit de la charge), raison 238 bis ; réduction mécénat 350 à 0 lu (C2-3a1) ; aucune ligne sans case ni champ sci', () => {
  const ls = run(J());
  assert.deepEqual(m(ls, 'don').map((l) => [l.case, l.centimes]), [['330', 30000]]);
  assert.match(m(ls, 'don')[0].raison, /fiche du reçu remplie par IA ; .*238 bis, 8.*39-1-7°/);
  assert.deepEqual(m(ls, 'reduction-mecenat').map((l) => [l.case, l.centimes]), [['350', 0]]); // C2-3a1 : 0 lu (aucun 695 / 699)
  assert.ok(ls.every((l) => l.case && !('sci' in l)));
  for (const l of ls) assert.ok(DEP.corrections[`2033-B|${l.case}`].includes(l.motif));
});

test('C2-2b3b1-2 : don null raisonné : journal absent, plusieurs reçus (sortie réelle du journal), aucun reçu, aucun statut, aucune OD, plusieurs OD, débit non unique ; sans od.don rien', () => {
  const nul = (/** @type {any} */ j, /** @type {RegExp} */ re) => { const d = m(run(j), 'don'); assert.equal(d.length, 1); assert.equal(d[0].centimes, null); assert.equal(d[0].case, '330'); assert.match(d[0].raison, re); };
  nul(null, /journal absent/);
  const fiche = (/** @type {string} */ id) => ({ id, type_doc: DON.type_doc, fournisseur: null, periode: String(AN), date_piece: `${AN}-12-20`, montant_centimes: 10000, source: 'contenu' });
  const reel = journalEntite({ an: AN, cfg: journalDe('CHELSY'), classement: null, fec: [], releves: null, suivants: [], fiches: [fiche('r1'), fiche('r2')], dat: null, gl: null }).journal;
  const jr = journalEntite({ an: AN, cfg: journalDe('CHELSY'), classement: null, fec: [], releves: null, suivants: [], fiches: [fiche('r1'), fiche('r2')], dat: null, gl: null });
  assert.ok(reel.ecritures.some((/** @type {any} */ e) => String(e.source).startsWith('don-')), 'le journal passe l\'OD du 1er reçu');
  nul({ ...reel, statuts: jr.statuts }, /plusieurs reçus/);
  const aucun = journalEntite({ an: AN, cfg: journalDe('CHELSY'), classement: null, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null });
  nul({ ...aucun.journal, statuts: aucun.statuts }, /aucun reçu/);
  nul(J({ statuts: [] }), /non calculé/);
  nul(J({ ecritures: [] }), /aucune OD de don/);
  nul(J({ ecritures: [odDon([L('623800', 1, 0), L('401000', 0, 1)]), odDon([L('623800', 1, 0), L('401000', 0, 1)])] }), /plusieurs écritures/);
  nul(J({ ecritures: [odDon([L('401000', 0, 5), L('512000', 5, 0)])] }), /débit unique/);
  nul(J({ ecritures: [odDon([L('623800', 0, 5), L('401000', 5, 0)])] }), /débit unique/);
  nul(J({ statuts: [{ quoi: 'don', statut: 'a-prouver', raison: 'r', cas: 'plusieurs-recus' }] }), /plusieurs reçus/);
  nul(J({ statuts: [{ quoi: 'don', statut: 'a-prouver', raison: 'r' }, { quoi: 'don', statut: 'a-prouver', raison: 'r' }] }), /plusieurs reçus/);
  assert.deepEqual(run(J(), { ...CFG, od: {} }), []);
});

test('C2-2b3b1-3 : produit d\'impôt : une ligne null par compte 695… / 699… créditeur (numéro dans la raison) ; supprime la ligne réduction', () => {
  const ls = run(J({ balance: { '623800': b(30000, 0), '695000': b(0, 100), '699000': b(0, 50), '695100': b(100, 0) } }));
  assert.deepEqual(m(ls, 'produit-impot').map((l) => [l.case, l.centimes]), [['350', null], ['350', null]]);
  assert.match(m(ls, 'produit-impot')[0].raison, /695000, nature non lue/); assert.match(m(ls, 'produit-impot')[1].raison, /699000/);
  assert.equal(m(ls, 'reduction-mecenat').length, 0);
  // entité sans SCI ni don : seulement les produits d'impôt
  assert.deepEqual(run(J({ balance: { '699000': b(0, 50) } }), { ...CFG, od: {} }).map((l) => l.motif), ['produit-impot']);
});

const JOURNAL = { balance: { '101300': b(0, 100000), '512000': b(100000, 0) }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
test('C2-2b3b1-4 : cases : ligne don null ne vide que 330 (raison), 350 garde ses raisons ; motif non permis signalé ; cases sans montant (2b3b-2)', () => {
  const r = casesEntite({ an: AN, cfg: CFG, journal: JOURNAL, liasse: null, regles: LIASSE_IS, corrections: { lignes: [{ motif: 'don', case: '330', centimes: null, raison: 'X1' }, { motif: 'autre', case: '350', centimes: 5, raison: 'X2' }] } });
  assert.match(r.cases['2033-B|330'].raison, /don : X1/); assert.doesNotMatch(r.cases['2033-B|350'].raison, /X1/);
  assert.match(r.cases['2033-B|350'].raison, /motif autre non permis/);
  for (const id of ['2033-B|330', '2033-B|350']) { assert.equal(r.cases[id].appli, null); assert.equal(r.cases[id].statut, 'a-prouver'); assert.match(r.cases[id].raison, /montant de la case : /); }
  const g = casesEntite({ an: AN, cfg: CFG, journal: { ...JOURNAL, controles: { ...JOURNAL.controles, ok: false } }, liasse: null, regles: LIASSE_IS, corrections: { lignes: [] } });
  assert.match(g.cases['2033-B|330'].raison, /contrôles du journal faux/);
});

test('C2-2b3b1-5 : serveur : entité avec don sans SCI = lignes rangées et rendues (sans sci, 0 rendu 0) ; sans SCI ni don ni produit = aucune clé corrections', async () => {
  const faits = creerFaits(stockageMemoire()), t = new Date('2026-01-02T00:00:00Z');
  const jr = { ...JOURNAL, ...J({ balance: { ...JOURNAL.balance, '623800': b(30000, 0) } }) }, kj = cleJeu('journal-chelsy', AN, jr);
  await faits.ajouter([[kj, jr], [cleFin('journal-chelsy', AN, t), { jeu: kj }]]);
  const r = await rangerLiasseEntite(AN, 'CHELSY', { faits, cfg: CFG, maintenant: new Date('2026-01-03T00:00:00Z') });
  assert.equal(r.ok, true);
  const jeu = await faits.jeuActif('liasse-appli-chelsy', AN);
  assert.ok(jeu && !('sci' in jeu.valeur.sources));
  const c = await chercherLiasseEntite(AN, 'CHELSY', {}, '', faits);
  assert.deepEqual(c.enPlus.corrections.filter((/** @type {any} */ l) => !String(l.motif).match(/^(cadre-b|regime-)/) && !CB.has(l.motif)).map((/** @type {any} */ l) => [l.motif, l.case, l.appli, 'sci' in l]), [['don', '330', 300, false], ['reduction-mecenat', '350', 0, false]]);
  const f2 = creerFaits(stockageMemoire());
  await f2.ajouter([[kj, jr], [cleFin('journal-chelsy', AN, t), { jeu: kj }]]);
  await rangerLiasseEntite(AN, 'CHELSY', { faits: f2, cfg: { ...CFG, od: {} }, maintenant: new Date('2026-01-03T00:00:00Z') });
  const j2 = await f2.jeuActif('liasse-appli-chelsy', AN);
  assert.ok(j2 && j2.valeur.corrections.filter((/** @type {any} */ l) => !String(l.motif).match(/^(cadre-b|regime-)/) && !CB.has(l.motif)).length === 0); // lot rf-lignes-1 : seules les lignes du cadre B
  // entité sans SCI ni don mais avec un produit d'impôt au journal : lignes rangées
  const f3 = creerFaits(stockageMemoire()), j3 = { ...jr, balance: { ...jr.balance, '699000': b(0, 50) } }, k3 = cleJeu('journal-chelsy', AN, j3);
  await f3.ajouter([[k3, j3], [cleFin('journal-chelsy', AN, t), { jeu: k3 }]]);
  await rangerLiasseEntite(AN, 'CHELSY', { faits: f3, cfg: { ...CFG, od: {} }, maintenant: new Date('2026-01-03T00:00:00Z') });
  const g3 = await f3.jeuActif('liasse-appli-chelsy', AN);
  assert.deepEqual(g3 && g3.valeur.corrections.filter((/** @type {any} */ l) => !String(l.motif).match(/^(cadre-b|regime-)/) && !CB.has(l.motif)).map((/** @type {any} */ l) => l.motif), ['produit-impot']);
});
