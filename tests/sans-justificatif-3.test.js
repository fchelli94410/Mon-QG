// Lot SJ-2c (23/12/2026) : GET op=sans-justificatif, liste des dépenses à trancher pour l'écran. Le journal est celui du vrai calcul
// (rangerJournalLmnp) sur une base en mémoire ; un test au moins par cas et par panne de docs/lancements/LOT-SJ-2c.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { opSansJustificatif } from '../api/_compta_sans_justificatif.js';
import { CLES, CLE_DECISIONS, biensAPart, empreinteReglages, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { CLE_RECHERCHE } from '../api/_compta_recherche.js';
import home from '../api/home.js';
import { guard, send, setSessionCookie } from '../api/_lib.js';
import { creerFaits, stockageMemoire, cleDoc, cleFait, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';
import { RAISONS } from '../compta/preuves/journal-message.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { CONFIG_CONCIERGERIE } from '../compta/preuves/journal-conciergerie.js';
import { CONFIG_GERANTS } from '../compta/preuves/journal-gerants.js';
import { CONFIG_PLATEFORMES } from '../compta/preuves/journal-plateformes.js';
import { cleLigne } from '../compta/preuves/recherche-papier.js';
import { VERSION_DECISIONS } from '../compta/preuves/sans-justificatif.js';
import { LIMITES, TOTAUX_NON_SURS, biensProposes, depensesATrancher, etatDuJournal, recherche } from '../compta/preuves/sans-justificatif-liste.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp, JUGE = req('../config/pieces-juge.json');
const AN = 2031, MAJ = '2031-12-31T01:00:00.000Z', LE = '2031-12-31T02:00:00.000Z', S1 = 'a'.repeat(64), PLAFOND = CFG0.comptes_pieces.plafond_consommable, IMPOT = CFG0.sans_justificatif.regles_refusees[0];
const CFG = { ...CFG0, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: {} };
const CFGC = { prets: [], quotesParts: {}, regles: [...['piece', IMPOT].map((id) => ({ id, sens: 'debit', categorie: { type: 'piece' } })), { id: 'recette', sens: 'credit', categorie: { type: 'perso' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }, { id: 'commun', nom: 'Commun', type: 'commun' }];
const TOUTES = ['fournitures', 'reparation', 'energie-eau', 'internet', 'assurance-logement'], SANS_PLAFOND = ['energie-eau', 'internet', 'assurance-logement'];
const idDe = (/** @type {number} */ rang) => `A|${S1}|${rang}#0`;
/** dépense inventée : { rang, montant, ... } */
const P = (/** @type {number} */ rang, /** @type {number} */ montant, o = {}) => ({ rang, montant, date: '2031-03-10', regle: 'piece', libelle: `ZORGLUB ${rang}`, verdict: {}, ...o });

/** monde complet : banque, classement, verdicts, relevés, FEC de l'an dernier et liasse à jour ; o.lignes, o.decisions, o.recherche, o.sans (entrées retirées) */
async function monde(o = {}) {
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
    interets_courus: { an: AN, statut: 'prouve', complet: true, od: [], total_lu: 0, prets: [], manquants: [], causes: [] }, fin_lmnp: { sources_sha: await signatureFinLmnp({ fx: faits, an: AN, precA: null }), acquisitions: { an: AN, controle: [], raisons: [], gerants_sans_jeu: [], acquisitions: [] }, ouverture: { statut: 'lu-cabinet', compteurs: { ecarts: 0 } } } });
  if (o.decisions) await decider(depot, o.decisions);
  if (o.recherche !== null) await depot.etatEcrire(CLE_RECHERCHE + AN, fouille(ps, o.recherche));
  const reglages = { cfgClassement: cfgC, cfg: CFG, biensConnus: BIENS };
  const calculer = (x = {}) => rangerJournalLmnp(AN, { depot, faits, banque: async () => ({ ok: true, lignes: imprimees }), porte: async () => {}, maintenant: () => MAJ, ...reglages, ...x });
  if (!o.sansCalcul) { const r = await calculer(); if (!o.arret) assert.equal(r.ok, true, r.code); }
  const appel = async (/** @type {any} */ requete = {}, /** @type {any} */ x = {}) => { /** @type {any} */ let r; const dit = /** @type {string[]} */ ([]), garde = [console.log, console.warn]; console.log = console.warn = (...a) => { dit.push(a.join(' ')); };
    try { await opSansJustificatif({ url: `/api/home?op=sans-justificatif&an=${AN}`, method: 'GET', headers: {}, ...requete }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c: JSON.parse(JSON.stringify(c)), dit: dit.join('\n') }; }, guard: () => true, depot, faits, ...reglages, ...x }); } finally { [console.log, console.warn] = garde; }
    if (r) r.dit = dit.join('\n'); return r; };
  const vue = async (/** @type {any} */ x = {}) => { const r = await appel({}, x); assert.equal(r.s, 200); return r.c; };
  return { depot, faits, jeu, us, vs, ranger, calculer, appel, vue };
}
const D = (/** @type {any} */ p, o = {}) => ({ compte: 'A', date: p.date, date_achat: null, montant: p.montant, libelle: p.libelle, choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN, le: '2032-01-02T10:00:00.000Z', ...o });
const decider = (/** @type {any} */ depot, /** @type {Record<string, any>} */ decisions) => depot.etatEcrire(CLE_DECISIONS(AN), { version: VERSION_DECISIONS, decisions });
/** résultat du robot ; o : { dossiers, pages_blanches, <rang>: { etat, complet, close, avec, ligne } } */
const fouille = (/** @type {any[]} */ ps, /** @type {any} */ o = {}) => ({ v: 1, requetes: 'req-1', dossiers: o.dossiers ?? true, pages_blanches: o.pages_blanches ?? false, le: LE, lignes: ps.filter((p) => p.regle !== 'recette').map((p) => ({ id: idDe(p.rang), ligne: cleLigne({ id: idDe(p.rang), date: p.date, montant: p.montant, libelle: p.libelle }), etat: 'aucune-piece', complet: true, close: true, avec: 0, ...(o[p.rang] || {}) })) });
const seule = async (/** @type {any} */ o) => { const v = await (await monde(o)).vue(); assert.equal(v.depenses.length, 1); return v.depenses[0]; };
const refuse = (/** @type {any} */ v, /** @type {string} */ code) => { assert.equal(v.code, code); assert.equal(v.a_jour, false); assert.equal(v.charges, null); assert.equal(v.attente, null); };

test('tout est à jour : une dépense sans facture, recherche finie, natures permises, totaux et limites', async () => {
  const m = await monde(), v = await m.vue();
  assert.deepEqual([v.an, v.a_jour, v.code], [AN, true, null]); assert.deepEqual(v.limites, [...LIMITES]);
  assert.deepEqual(v.depenses, [{ id: idDe(1), date: '2031-03-10', date_achat: null, montant: -3490, libelle: 'ZORGLUB 1', bien: null, code: null, refus_compter: null, natures: TOUTES, recherche: { le: LE, mails: 'rien', documents: 'rien' } }]);
  assert.deepEqual(v.charges, { prouve: 0, sans_justificatif: 0, a_prouver: 0, total: 0 }); assert.equal(v.attente.examinee.total, 3490); assert.deepEqual(v.decisions, []);
  assert.deepEqual(v.biens, [{ id: 'b1', nom: 'Bien Un' }, { id: 'b2', nom: 'Bien Deux' }]); assert.deepEqual(v.natures, CFG0.sans_justificatif.natures.map((/** @type {any} */ n) => ({ id: n.id, lib: n.lib })));
  const j = await m.depot.etatLire(CLES(AN)[0]); assert.match(j.sources.reglages_sha, /^[0-9a-f]{64}$/); assert.ok(v.reserves.every((/** @type {any} */ x) => RAISONS.includes(x.code) && !TOTAUX_NON_SURS.includes(x.code)));
});

test('douze paiements pareils : douze lignes, jamais réunies ; ordre : tranchables, puis montant, puis date', async () => {
  const ps = Array.from({ length: 12 }, (_, i) => P(i + 1, -1999, { date: `2031-${String(12 - i).padStart(2, '0')}-05`, libelle: 'ABO PAREIL' }));
  const v = await (await monde({ lignes: [...ps, P(13, -5000), P(14, -90000, { verdict: { pieces: ['p'] } }), P(15, -PLAFOND - 1)] })).vue(); assert.equal(v.a_jour, true);
  assert.deepEqual(v.depenses.map((/** @type {any} */ x) => x.id), [15, 13, ...Array.from({ length: 12 }, (_, i) => 12 - i), 14].map(idDe));
});

test('mails : trouvé même si la fouille est coupée ; fenêtre ouverte ou fouille coupée = pas finie, jamais « rien »', async () => {
  const r = async (/** @type {any} */ x) => (await seule({ recherche: { 1: x } })).recherche;
  assert.deepEqual(await r({ etat: 'montant-dans-un-mail', complet: false, close: false, avec: 1 }), { le: LE, mails: 'montant-trouve', documents: 'rien' });
  assert.equal((await r({ close: false })).mails, 'pas-finie'); assert.equal((await r({ etat: 'mails-non-finis', complet: false })).mails, 'pas-finie');
});

test('documents : dossier non lu ou page blanche = pas tous lus, mails gardés à part ; même montant ailleurs = possible', async () => {
  for (const o of [{ dossiers: false, 1: { etat: 'pieces-non-toutes-lues' } }, { dossiers: false, pages_blanches: true, 1: { etat: 'pages-blanches' } }]) assert.deepEqual((await seule({ recherche: o })).recherche, { le: LE, mails: 'rien', documents: 'pas-tous-lus' });
  for (const etat of ['nom-non-date', 'montant-seul', 'plusieurs-biens', 'plusieurs-pieces', 'part-hors-bien-non-lue', 'quote-part', 'non-rapprochee', ...JUGE.regles.map((/** @type {any} */ x) => x.id)]) for (const dossiers of [true, false]) assert.equal((await seule({ recherche: { dossiers, 1: { etat } } })).recherche.documents, 'possible', etat);
});

test('chaque mot du juge des pièces est jugé : « rien » seulement pour ceux qui le disent ; un mot nouveau = pas tous lus', () => {
  const l = { id: idDe(1), date: '2031-03-10', montant: -3490, libelle: 'Z' }, verdicts = /** @type {any} */ ({ ok: true, parLigne: new Map([[l.id, [{ pieces: [] }]]]) });
  const dit = (/** @type {string} */ etat) => recherche(l, verdicts, /** @type {any} */ ({ le: LE, dossiers: true, vus: new Set(), parId: new Map([[l.id, { id: l.id, ligne: cleLigne(l), etat, complet: true, close: true, avec: 0 }]]) })).documents;
  assert.deepEqual(JUGE.raisons.map((/** @type {any} */ x) => x.id).filter((/** @type {string} */ x) => dit(x) === 'rien').sort(), ['aucune-piece', 'mails-non-finis', 'mails-non-fouilles', 'montant-dans-un-mail']); assert.equal(dit('mot-nouveau'), 'pas-tous-lus');
});

test('recherche absente, d\'une autre forme, ou ligne changée depuis : pas faite pour les deux, sans date', async () => {
  const rien = { le: null, mails: 'pas-faite', documents: 'pas-faite' };
  assert.deepEqual((await seule({ recherche: null })).recherche, rien); assert.deepEqual((await seule({ recherche: { 1: { ligne: 'b'.repeat(64) } } })).recherche, rien); assert.deepEqual((await seule({ recherche: { 1: { etat: 'inconnu' } } })).recherche, rien);
  const m = await monde(), bon = await m.depot.etatLire(CLE_RECHERCHE + AN);
  for (const x of [{ ...bon, v: 2 }, { ...bon, le: undefined }, { ...bon, le: 'hier' }, { ...bon, plus: 1 }, [], 'x', { ...bon, lignes: [] }]) { await m.depot.etatEcrire(CLE_RECHERCHE + AN, x); assert.deepEqual((await m.vue()).depenses[0].recherche, rien); }
});

test('facture d\'une société citée par le juge des pièces : possible, jamais « rien », même pour une ligne à un autre code ; verdict absent ou double = pas tous lus', async () => {
  const cite = await seule({ lignes: [P(1, -3490, { verdict: { pieces: ['p1'] } })] }); assert.equal(cite.code, 'papier-possible'); assert.deepEqual(cite.natures, []); assert.deepEqual(cite.recherche, { le: LE, mails: 'rien', documents: 'possible' });
  assert.equal((await seule({ recherche: null, lignes: [P(1, -3490, { verdict: { pieces: ['p1'] } })] })).recherche.documents, 'possible');
  const absent = await seule({ lignes: [P(1, -3490, { verdict: null })] }); assert.equal(absent.code, 'recherche-a-refaire'); assert.equal(absent.recherche.documents, 'pas-tous-lus');
  assert.equal((await seule({ lignes: [P(1, -3490, { verdict: null })], recherche: { 1: { etat: 'montant-seul' } } })).recherche.documents, 'possible');
  // part de carte achetée l'an dernier, ou à la date illisible : le code de la ligne ne cache pas le document
  for (const [date_achat, code] of [['2030-12-20', 'autre-annee'], ['illisible', 'date-achat-illisible']]) {
    const m = await monde({ sansCalcul: true }), id = `A|${S1}|1#1`, vs = [{ ligne: id, verdict: 'a-prouver', raison: 'x', pieces: ['p1'] }], u = { ...m.us[0], id, date_achat };
    await m.depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: [{ id, date: u.date, montant: u.montant, libelle: 'ZORGLUB 1' }] }); await m.depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: vs });
    await m.jeu('classement', AN, { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts(vs), lignes: [u] }, '2026-01-03'); await m.calculer();
    const [d] = (await m.vue()).depenses; assert.equal(d.code, code); assert.equal(d.date_achat, date_achat); assert.equal(d.recherche.documents, 'possible');
  }
});

test('refus : remboursement possible, impôt, logement à part privée, plafond ; aucune nature sans compte', async () => {
  const v = await (await monde({ lignes: [P(1, -3490), P(2, 3490, { date: '2031-03-20', regle: 'recette', verdict: null }), P(3, -7100, { regle: IMPOT }), P(4, -PLAFOND), P(5, -PLAFOND - 1)] })).vue(), par = (/** @type {number} */ n) => v.depenses.find((/** @type {any} */ x) => x.id === idDe(n));
  assert.deepEqual([par(1).code, par(1).natures], ['remboursement-possible', []]); assert.equal(par(2), undefined); assert.deepEqual([par(3).code, par(3).refus_compter, par(3).natures], [null, 'nature-contraire', []]);
  assert.deepEqual(par(4).natures, TOUTES); assert.deepEqual(par(5).natures, SANS_PLAFOND); assert.doesNotMatch(JSON.stringify(v.depenses), /"(meuble|autre)"/);
  // logement de la ligne rendu ; logement à part privée : refus « compter » et jamais proposé
  const cfgClassement = { ...CFGC, quotesParts: { 'Bien Deux': 1 } }, q = await monde({ lignes: [P(1, -3490, { bien: 'Bien Deux' }), P(2, -3000, { bien: 'Bien Un' })], cfgClassement }), w = await q.vue(); assert.equal(w.a_jour, true);
  assert.deepEqual(w.depenses.map((/** @type {any} */ x) => [x.bien, x.refus_compter, x.natures.length]), [['Bien Deux', 'part-privee', 0], ['Bien Un', null, 5]]); assert.deepEqual(w.biens, [{ id: 'b1', nom: 'Bien Un' }]);
  const part = biensAPart({})[0]; assert.ok(part);
  assert.deepEqual(biensProposes([...BIENS, { id: 'x', nom: 'Été-Neuf', nomCourt: 'EN', type: 'bien' }, { id: part, nom: 'Y', type: 'bien' }], [part, 'ete neuf']), [{ id: 'b1', nom: 'Bien Un' }, { id: 'b2', nom: 'Bien Deux' }]);
});

test('décision comptée, pas comptée, refusée : lue dans le journal ; sortie de la liste', async () => {
  const ps = [P(1, -3490), P(2, -4000), P(3, -5000, { verdict: { pieces: ['p'] } }), P(4, -6000)];
  const m = await monde({ lignes: ps, decisions: { [idDe(1)]: D(ps[0]), [idDe(2)]: D(ps[1], { choix: 'ne-pas-compter' }), [idDe(3)]: D(ps[2]) } }), v = await m.vue();
  assert.equal(v.a_jour, true); assert.deepEqual(v.depenses.map((/** @type {any} */ x) => x.id), [idDe(4)]); assert.deepEqual(v.decisions.map((/** @type {any} */ x) => [x.id, x.etat, x.code]), [[idDe(1), 'comptee', null], [idDe(2), 'pas-comptee', null], [idDe(3), 'refusee', 'papier-possible']]);
  assert.deepEqual(v.decisions[0], { id: idDe(1), ...D(ps[0]), etat: 'comptee', code: null }); assert.deepEqual(v.charges, { prouve: 0, sans_justificatif: 3490, a_prouver: 0, total: 3490 });
  // annulée mais pas encore recalculée : revient dans la liste, rien n'est dit « compté »
  await decider(m.depot, { [idDe(2)]: D(ps[1], { choix: 'ne-pas-compter' }) }); const a = await m.vue(); refuse(a, 'choix-a-calculer'); assert.deepEqual(a.depenses.map((/** @type {any} */ x) => x.id), [4, 1, 3].map(idDe)); assert.deepEqual(a.decisions.map((/** @type {any} */ x) => x.etat), ['pas-calculee']);
});

test('décision rangée pas encore calculée : choix-a-calculer, pas-calculee, totaux tus ; après calcul tout revient', async () => {
  const p = P(1, -3490), m = await monde({ lignes: [p] }); await decider(m.depot, { [idDe(1)]: D(p) }); const v = await m.vue(); refuse(v, 'choix-a-calculer'); assert.deepEqual(v.depenses, []); assert.deepEqual(v.decisions.map((/** @type {any} */ x) => x.etat), ['pas-calculee']);
  await m.calculer(); const w = await m.vue(); assert.equal(w.a_jour, true); assert.equal(w.charges.sans_justificatif, 3490); assert.deepEqual(w.depenses, []);
});

test('entrées refaites depuis le calcul : a-recalculer, aucune dépense ni total, décisions visibles', async () => {
  const p = P(1, -3490), decisions = { [idDe(1)]: D(p) }, neuf = async () => monde({ lignes: [p], decisions });
  const juste = (/** @type {any} */ v) => { refuse(v, 'a-recalculer'); assert.equal(v.depenses, null); assert.deepEqual(v.reserves, []); assert.deepEqual(v.decisions.map((/** @type {any} */ x) => [x.id, x.etat]), [[idDe(1), 'pas-calculee']]); };
  let m = await neuf(); await m.depot.etatEcrire(`base-liens:${AN}`, { maj: 'autre', liens: [] }); juste(await m.vue());
  m = await neuf(); await m.ranger(MAJ, [{ ...p, libelle: 'AUTRE' }]); juste(await m.vue()); m = await neuf(); await m.ranger(MAJ, []); juste(await m.vue());
  m = await neuf(); await m.jeu('classement', AN, { version_code: 'z', lignes: m.us }, '2026-02-02'); juste(await m.vue());
  m = await neuf(); await m.depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: [{ ...m.vs[0], pieces: ['p'] }] }); juste(await m.vue());
  // réglages changés sans nouvelle version du code ; même banque à une nouvelle date = toujours à jour
  m = await neuf(); for (const x of [{ cfg: { ...CFG, comptes_pieces: { ...CFG.comptes_pieces, plafond_consommable: 1 } } }, { cfgClassement: { ...CFGC, quotesParts: { 'Bien Un': 1 } } }, { biensConnus: BIENS.slice(1) }]) juste(await m.vue(x)); await m.ranger('2032-01-01T01:00:00.000Z'); assert.equal((await m.vue()).a_jour, true);
  // journal d'une autre version, d'avant SJ-2a, ou d'une autre forme
  const cle = CLES(AN)[0], bon = await m.depot.etatLire(cle), essai = async (/** @type {(x: any) => any} */ f) => { await m.depot.etatEcrire(cle, f(structuredClone(bon))); juste(await m.vue()); };
  for (const k of ['classement', 'verdicts_sha', 'lignes_sha', 'reglages_sha', 'versions']) { await essai((x) => { delete x.sources[k]; return x; }); await essai((x) => { x.sources[k] = 'autre'; return x; }); }
  assert.ok(bon.sources.versions.includes(VERSION_JEU_CLASSEMENT)); for (const i of bon.sources.versions.keys()) await essai((x) => { x.sources.versions[i] += '-ancien'; return x; });
  for (const k of ['comptees', 'non_comptees', 'refusees']) await essai((x) => { delete x.journal.sans_justificatif[k]; return x; }); await essai((x) => { delete x.journal.sans_justificatif.examinees; return x; }); await essai((x) => { delete x.raisons; return x; }); await essai((x) => { delete x.journal; return x; }); await essai(() => 'illisible'); await essai(() => []);
  assert.equal(empreinteReglages(CFGC, CFG, BIENS), empreinteConfig([CFGC, CFG, biensAPart({}), BIENS, CONFIG_PLATEFORMES, CONFIG_GERANTS, CONFIG_CONCIERGERIE]));
  // ligne examinée sans sa ligne au classement, ou en banque
  const e = { examinees: [{ ligne: 'x' }], jeu: { lignes: [{ id: 'x', montant: -1 }] }, banque: [{ id: 'x' }], verdicts: { ok: false }, decisions: {}, natures: [], recherches: null };
  assert.equal(depensesATrancher(e)?.length, 1); assert.equal(depensesATrancher({ ...e, banque: [] }), null); assert.equal(depensesATrancher({ ...e, jeu: { lignes: [] } }), null);
  await essai((x) => { x.journal.sans_justificatif.examinees.push({ ligne: idDe(99), code: null, refus_compter: null, plafond: false }); return x; });
});

test('verdicts absents au calcul et à la lecture : absent n\'est pas égal à absent', async () => { const v = await (await monde({ sans: ['verdicts'] })).vue(); refuse(v, 'a-recalculer'); assert.equal(v.depenses, null); });

test('pas de journal, journal en erreur, réglages absents : code, jamais « rien à trancher » ; décisions encore visibles', async () => {
  const p = P(1, -3490), decisions = { [idDe(1)]: D(p) }, m = await monde({ lignes: [p], decisions, sansCalcul: true });
  const vu = (/** @type {any} */ v, /** @type {string} */ code) => { refuse(v, code); assert.equal(v.depenses, null); assert.deepEqual(v.decisions.map((/** @type {any} */ x) => x.etat), ['pas-calculee']); };
  vu(await m.vue(), 'pas-calcule'); await m.depot.etatEcrire(CLES(AN)[0], { an: AN, sources: {}, erreur: 'classement-perime' }); vu(await m.vue(), 'journal-en-erreur'); await m.depot.etatEcrire(CLES(AN)[0], { an: AN, sources: {}, erreur: '' }); vu(await m.vue(), 'journal-en-erreur');
  await m.calculer(); assert.equal((await m.vue()).a_jour, true); const { sans_justificatif: _s, ...sans } = CFG; await m.calculer({ cfg: sans }); const v = await m.vue({ cfg: sans }); vu(v, 'reglages-absents'); assert.deepEqual(v.natures, []);
  const vide = await (await monde({ sansCalcul: true, recherche: null })).vue(); assert.equal(vide.depenses, null); assert.deepEqual(vide.decisions, []);
});

test('décisions illisibles : dites en premier, decisions null, jamais une liste vide', async () => {
  const m = await monde(); for (const x of [{ version: 'autre', decisions: {} }, 'x', { version: VERSION_DECISIONS, decisions: { a: { choix: '?' } } }]) { await m.depot.etatEcrire(CLE_DECISIONS(AN), x); await m.calculer(); assert.equal((await m.depot.etatLire(CLES(AN)[0])).erreur, 'decisions-illisibles'); const v = await m.vue(); refuse(v, 'decisions-illisibles'); assert.equal(v.decisions, null); assert.equal(v.depenses, null); }
});

test('rien à trancher : liste vide, à jour, totaux rendus', async () => { const v = await (await monde({ lignes: [P(1, 3490, { regle: 'recette', verdict: null })] })).vue(); assert.equal(v.a_jour, true); assert.deepEqual(v.depenses, []); assert.equal(v.charges.total, 0); });

test('totaux non sûrs : dépenses et décisions rendues avec leur état, charges et attente tues', async () => {
  const ps = [P(1, -3490), P(2, -4000)], decisions = { [idDe(1)]: D(ps[0]) };
  for (const o of [{ ecartBanque: 5 }, { sans: ['ouverture'] }, { sans: ['liasse'] }]) { const v = await (await monde({ lignes: ps, decisions, ...o })).vue(); refuse(v, 'totaux-non-surs'); assert.deepEqual([v.depenses.map((/** @type {any} */ x) => x.id), v.decisions.map((/** @type {any} */ x) => x.etat)], [[idDe(2)], ['comptee']]); }
  const m = await monde({ lignes: ps }), cle = CLES(AN)[0], bon = await m.depot.etatLire(cle), essai = async (/** @type {(x: any) => void} */ f) => { const x = structuredClone(bon); f(x); await m.depot.etatEcrire(cle, x); return m.vue(); };
  // chaque raison, dans l'une ou l'autre liste du journal
  for (const code of TOTAUX_NON_SURS) { assert.ok(RAISONS.includes(code), code); refuse(await essai((x) => { x.raisons.push({ code, nombre: 1 }); }), 'totaux-non-surs'); refuse(await essai((x) => { x.journal.raisons.push({ code }); }), 'totaux-non-surs'); }
  // réserves dites aussi sans les totaux
  for (const f of [(/** @type {any} */ x) => { x.raisons.push({ code: 'liasse-perimee' }); }, (/** @type {any} */ x) => { x.sources.decisions_sha = 'autre'; }]) assert.ok((await essai(f)).reserves.some((/** @type {any} */ r) => r.code === 'lignes-a-prouver' && r.nombre === 2));
  for (const k of ['charges', 'attente']) refuse(await essai((x) => { x.journal.sans_justificatif[k] = null; }), 'totaux-non-surs');
  // incomplet : totaux rendus, réserve à côté
  const v = await essai((x) => { x.raisons.push({ code: 'gerants-incompletes', nombre: 2 }); }); assert.equal(v.a_jour, true); assert.ok(v.charges); assert.ok(v.reserves.some((/** @type {any} */ r) => r.code === 'gerants-incompletes' && r.nombre === 2));
});

test('toute raison du journal est rangée d\'un côté : une raison nouvelle doit être jugée ici', () => {
  assert.deepEqual(RAISONS.filter((x) => !TOTAUX_NON_SURS.includes(x)), ['fin-annee-incomplete', 'fec-absent', 'fec-precedent-absent', 'fec-precedent-illisible', 'plateformes-incompletes', 'gerants-incompletes', 'gerants-solde-inattendu', 'conciergerie-incompletes', 'conciergerie-solde-inattendu',
    'attente-non-soldee', 'virements-non-soldes', 'carte-non-soldee', 'lignes-a-prouver', 'sans-justificatif', 'decisions-refusees', 'echeances-de-pret-incompletes', 'capital-restant-du-different', 'dettes-ou-creances-ouvertes', 'achats-de-decembre-non-lus', 'operations-hors-comptes-suivis-non-lues', 'validation-dans-un-autre-lot',
    'journal-brouillon', 'raisons-du-journal', 'ecarts-sans-cause', 'ecarts-a-prouver', 'causes-refusees', 'causes-non-calculees', 'annulations-refusees', 'lignes-retirees-a-prouver', 'dates-eloignees']);
  assert.equal(etatDuJournal({ journal: null, tete: {}, jeu: null, verdicts: { ok: false }, decisions: { ok: false }, reglages: false }).code, 'decisions-illisibles');
});

test('accès : non connecté 401, robot de lecture 403, autre méthode 405, année illisible 400 ; rien lu en base', async () => {
  const m = await monde(); let lus = 0; const compte = new Proxy({}, { get: () => () => { lus++; return null; } }), x = { depot: compte, faits: compte };
  const env = { ...process.env }; Object.assign(process.env, { APP_PASSWORD: 'essai-invente', NOTION_TOKEN: 'essai-invente', ROBOT_LECTURE: 'r'.repeat(40) });
  try {
    const vrai = async (/** @type {any} */ headers, method = 'GET') => { /** @type {any} */ const res = { statusCode: 0, setHeader() {}, end() {} }; await opSansJustificatif({ url: `/api/home?op=sans-justificatif&an=${AN}`, method, headers }, res, { send, guard, ...x }); return res.statusCode; };
    assert.equal(await vrai({}), 401); assert.equal(await vrai({}, 'POST'), 401); const lecture = `qg_lecture=${createHmac('sha256', 'r'.repeat(40)).update('mon-qg-lecture-v1').digest('hex')}`; assert.equal(await vrai({ cookie: lecture }), 403);
    // par l'aiguillage de /api/home, personne connectée : c'est bien cette route qui répond
    let cookie = '', corps = ''; setSessionCookie({ setHeader: (/** @type {string} */ _n, /** @type {string} */ v) => { cookie = v.split(';')[0]; } });
    const res = { statusCode: 0, setHeader() {}, end(/** @type {string} */ c) { corps = c; } }; await home({ url: '/api/home?op=sans-justificatif&an=x', method: 'GET', headers: { cookie }, query: { op: 'sans-justificatif', an: 'x' } }, res); assert.equal(res.statusCode, 400); assert.equal(JSON.parse(corps).error, 'annee');
  } finally { for (const k of ['APP_PASSWORD', 'NOTION_TOKEN', 'ROBOT_LECTURE']) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; } }
  for (const method of ['POST', 'PUT', 'DELETE', 'HEAD']) assert.equal((await m.appel({ method }, x)).s, 405);
  for (const q of ['', '&an=', '&an=31', '&an=2031x', '&an=1999', '&an=2101', '&an=2031&an=2030', '&an=+2031']) assert.equal((await m.appel({ url: `/api/home?op=sans-justificatif${q}` }, x)).s, 400, q);
  assert.equal(lus, 0);
});

test('lecture ratée, jeu « classement » compris : 503 en mots fixes ; autre erreur : 500 ; aucune écriture ; journal du serveur sans montant ni libellé', async () => {
  const m = await monde(), panne = async () => { throw new Error('secret interne'); };
  for (const x of [{ depot: { etatLire: panne } }, { depot: { etatPlusieurs: panne } }, { faits: { jeuActif: panne } }]) { const r = await m.appel({}, x); assert.equal(r.s, 503); assert.deepEqual(r.c, { error: 'base', message: 'La base ne répond pas, réessayez.' }); assert.doesNotMatch(r.dit, /secret/); }
  const r = await m.appel({}, { biensConnus: 5 }); assert.equal(r.s, 500); assert.deepEqual(Object.keys(r.c), ['error', 'message']);
  const ecrits = /** @type {string[]} */ ([]); for (const k of ['etatEcrire', 'etatEcrirePlusieurs', 'listeEcrire']) if (m.depot[k]) m.depot[k] = async () => { ecrits.push(k); }; const ok = await m.appel(); assert.equal(ok.s, 200); assert.deepEqual(ecrits, []); assert.equal(ok.dit, `sans-justificatif ${AN} a-jour 1 0`);
});
