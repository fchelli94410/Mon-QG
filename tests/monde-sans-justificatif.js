// Monde d'essai des lots SJ-2c et SJ-2d : banque, classement, verdicts, relevés, FEC et liasse inventés, sur une base en mémoire ; le
// journal est celui du vrai calcul (rangerJournalLmnp). Aucun test ici.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { opSansJustificatif } from '../api/_compta_sans_justificatif.js';
import { CLE_DECISIONS, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { CLE_RECHERCHE } from '../api/_compta_recherche.js';
import { creerFaits, stockageMemoire, cleDoc, cleFait, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { VERSION_IMMEUBLES } from '../compta/preuves/immeubles-cedes.js';
import { signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { cleLigne } from '../compta/preuves/recherche-papier.js';
import { VERSION_DECISIONS } from '../compta/preuves/sans-justificatif.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';

const req = createRequire(import.meta.url);
export const CFG0 = req('../config/journal-entites.json').lmnp, JUGE = req('../config/pieces-juge.json');
export const AN = 2031, MAJ = '2031-12-31T01:00:00.000Z', LE = '2031-12-31T02:00:00.000Z', S1 = 'a'.repeat(64), PLAFOND = CFG0.comptes_pieces.plafond_consommable, IMPOT = CFG0.sans_justificatif.regles_refusees[0];
export const CFG = { ...CFG0, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: {} };
export const CFGC = { prets: [], quotesParts: {}, regles: [...['piece', IMPOT].map((id) => ({ id, sens: 'debit', categorie: { type: 'piece' } })), { id: 'recette', sens: 'credit', categorie: { type: 'perso' } }] };
export const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }, { id: 'commun', nom: 'Commun', type: 'commun' }];
export const TOUTES = ['fournitures', 'reparation', 'energie-eau', 'internet', 'assurance-logement'], SANS_PLAFOND = ['energie-eau', 'internet', 'assurance-logement'];
export const idDe = (/** @type {number} */ rang) => `A|${S1}|${rang}#0`;
/** contrôle des immeubles rangé, inventé : tout prouvé, sauf ce que le test donne (lot A58q) */
export const immeubles = (o = {}) => ({ version: VERSION_IMMEUBLES, an: AN, immeubles: ['b1', 'b2'].map((bien) => ({ bien, statut: 'non-cede', raisons: [], preuves: {} })), meubles: { statut: 'non-cede', raison: null }, ...o });
/** dépense inventée : { rang, montant, ... } */
export const P = (/** @type {number} */ rang, /** @type {number} */ montant, o = {}) => ({ rang, montant, date: '2031-03-10', regle: 'piece', libelle: `ZORGLUB ${rang}`, verdict: {}, ...o });

/** monde complet : banque, classement, verdicts, relevés, FEC de l'an dernier et liasse à jour ; o.lignes, o.decisions, o.recherche, o.sans (entrées retirées) */
export async function monde(o = {}) {
  const ps = o.lignes || [P(1, -3490)], sans = new Set(o.sans || []), cfgC = o.cfgClassement || CFGC, depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  const imprimees = ps.map((/** @type {any} */ p) => ({ compte: 'A', releve: S1, rang: p.rang, date: p.date, montant: p.montant, libelle: p.libelle }));
  const us = ps.map((/** @type {any} */ p) => ({ id: idDe(p.rang), compte: 'A', date: p.date, date_achat: null, montant: p.montant, regle: p.regle, type: p.regle === 'recette' ? 'perso' : 'piece', pcg: null, bien: p.bien ?? null, statut: p.regle === 'recette' ? 'perso' : 'piece-attendue', raison: 'pièce attendue : aucune', journal_ok: true, pieces: [] }));
  const vs = ps.filter((/** @type {any} */ p) => p.verdict).map((/** @type {any} */ p) => ({ ligne: idDe(p.rang), verdict: 'a-prouver', raison: 'aucune pièce', pieces: [], ...p.verdict }));
  const jeu = async (/** @type {string} */ mot, /** @type {number} */ an, /** @type {any} */ valeur, jour = '2026-01-02') => { const c = cleJeu(mot, an, valeur); await faits.ajouter([[c, valeur], [cleFin(mot, an, new Date(`${jour}T01:00:00.000Z`)), { jeu: c, version_code: 'x' }]]); return c; };
  const ranger = async (/** @type {string} */ maj, enBanque = ps) => {
    await depot.etatEcrire(`base-banque:${AN}`, { maj, lignes: enBanque.map((/** @type {any} */ p) => ({ id: idDe(p.rang), compte: 'A', date: p.date, montant: p.montant, libelle: p.libelle })) }); await depot.etatEcrire(`base-liens:${AN}`, { maj, liens: [] });
    if (!sans.has('verdicts')) await depot.etatEcrire(`base-verdicts:${AN}`, { maj, banque_maj: maj, version: VERSION_VERDICTS, verdicts: vs });
  };
  await ranger(MAJ);
  await jeu('classement', AN, { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(cfgC), verdicts_sha: sans.has('verdicts') ? null : empreinteVerdicts(vs), lignes: us });
  const fin = 9000000 + ps.reduce((/** @type {number} */ s, /** @type {any} */ p) => s + p.montant, 0) + (o.ecartBanque || 0);
  await jeu('releves', AN, { complet: true, comptes: [{ compte: 'a-courant', banque: 'A', solde_ouverture: 9000000, solde_31_12: fin, releves: [{ doc: `doc:${S1}:releves-faits-v9`, du: '2031-01-01', au: '2031-12-31', ancien: 9000000, nouveau: fin }] }] });
  const F = (/** @type {number} */ an, /** @type {string} */ compte, /** @type {number} */ m) => ({ journal_fec: 'OD', date: `${an}-12-31`, compte_fec: compte, reference: null, libelle_imprime: 'ZORGLUB', montant: Math.abs(m), sens_fec: m > 0 ? 'D' : 'C', champs: { ecriture_num: '1', piece_date: null, debit: Math.max(m, 0), credit: Math.max(-m, 0) } });
  const fec = async (/** @type {number} */ an, /** @type {string} */ sha) => {
    const doc = cleDoc(sha, 'fec-1'); await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }], ...[F(an, '213000', 9000), F(an, '101000', -9000)].map((v, i) => /** @type {[string, any]} */ ([cleFait({ type: 'fec', sha, position: 10 + i, version: 'fec-1' }), { ...v, texte_sha: sha }]))]);
    return jeu('fec', an, { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: 2, totaux: {}, docs_sans_fait: 0 });
  };
  if (!sans.has('ouverture')) await fec(AN - 1, 'd'.repeat(64));
  const cleFec = await fec(AN, 'e'.repeat(64));
  if (!sans.has('liasse')) await depot.etatEcrire(`base-liasse:${AN}`, { an: AN, version: VERSION_LIASSE, maj: MAJ, banque_maj: MAJ, fec_jeu: cleFec, cases: [], juge: null, juge_sha: null, prec_sha: null, accuse_sha: null, prets_sig: null, f2031_jeu: null,
    interets_courus: { an: AN, statut: 'prouve', complet: true, od: [], total_lu: 0, prets: [], manquants: [], causes: [] }, fin_lmnp: { sources_sha: await signatureFinLmnp({ fx: faits, an: AN, precA: null }), acquisitions: { an: AN, controle: [], raisons: [], gerants_sans_jeu: [], acquisitions: [] }, ouverture: { statut: 'lu-cabinet', compteurs: { ecarts: 0 } }, ...(o.immeubles === null ? {} : { immeubles: o.immeubles || immeubles() }) } });
  if (o.decisions) await decider(depot, o.decisions);
  if (o.recherche !== null) await depot.etatEcrire(CLE_RECHERCHE + AN, fouille(ps, o.recherche));
  const reglages = { cfgClassement: cfgC, cfg: CFG, biensConnus: BIENS };
  const calculer = (x = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: imprimees }), porte: async () => {}, maintenant: () => MAJ, ...reglages, ...x });
  if (!o.sansCalcul) { const r = await calculer(); if (!o.arret) assert.equal(r.ok, true, r.code); }
  const appel = async (/** @type {any} */ requete = {}, /** @type {any} */ x = {}) => { /** @type {any} */ let r; const dit = /** @type {string[]} */ ([]), garde = [console.log, console.warn]; console.log = console.warn = (...a) => { dit.push(a.join(' ')); };
    try { await opSansJustificatif({ url: `/api/home?op=sans-justificatif&an=${AN}`, method: 'GET', headers: {}, ...requete }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c: JSON.parse(JSON.stringify(c)), dit: dit.join('\n') }; }, guard: () => true, depot, faits, ...reglages, ...x }); } finally { [console.log, console.warn] = garde; }
    if (r) r.dit = dit.join('\n'); return r; };
  const vue = async (/** @type {any} */ x = {}) => { const r = await appel({}, x); assert.equal(r.s, 200); return r.c; };
  return { depot, faits, jeu, us, vs, ranger, calculer, appel, vue };
}
export const D = (/** @type {any} */ p, o = {}) => ({ compte: 'A', date: p.date, date_achat: null, montant: p.montant, libelle: p.libelle, choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN, le: '2032-01-02T10:00:00.000Z', ...o });
export const decider = (/** @type {any} */ depot, /** @type {Record<string, any>} */ decisions) => depot.etatEcrire(CLE_DECISIONS(AN), { version: VERSION_DECISIONS, decisions });
/** résultat du robot ; o : { dossiers, pages_blanches, <rang>: { etat, complet, close, avec, ligne } } */
export const fouille = (/** @type {any[]} */ ps, /** @type {any} */ o = {}) => ({ v: 1, requetes: 'req-1', dossiers: o.dossiers ?? true, pages_blanches: o.pages_blanches ?? false, le: LE, lignes: ps.filter((p) => p.regle !== 'recette').map((p) => ({ id: idDe(p.rang), ligne: cleLigne({ id: idDe(p.rang), date: p.date, montant: p.montant, libelle: p.libelle }), etat: 'aucune-piece', complet: true, close: true, avec: 0, ...(o[p.rang] || {}) })) });
