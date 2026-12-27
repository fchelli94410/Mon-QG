// Lot C2-2b2 : cases de la liasse IS de l'appli rangées en jeu « liasse-appli-<e> » et ligne du robot (plan-c2-2b2.md v2 relu « pro »).
// Journal, plaquette et réglages inventés (montants inventés, en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { rangerLiasseEntite } from '../api/_compta_liasse_entite.js';
import { journalEntite } from '../compta/preuves/pieces-entite.mjs';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2025;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const b = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit, statut: 'prouve' });
const journal = (/** @type {number} */ an, /** @type {number} */ capital = 100000) => ({
  balance: { '101300': b(0, capital), '512000': b(capital + 90000, 30000), '706000': b(0, 90000), '613200': b(30000, 0) },
  statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${an}-12-31`, egal: true }] },
});
/** plaquette : 084 = 1 600 juste, 218 imprimé 901 (écart), le reste vide ancré à 0 */
function plaquette(/** @type {number} */ nb = 1) {
  /** @type {Record<string, any>} */ const cases = {};
  if (nb === 1) for (const c of LIASSE_CASES.cases) cases[`${c.formulaire}|${c.case}`] = { etat: 'vide-ancre', centimes: 0 };
  if (nb === 1) { cases['2033-A|084'] = { etat: 'imprime', centimes: 160000 }; cases['2033-B|218'] = { etat: 'imprime', centimes: 90100 }; } // inventé
  return { docs: Array.from({ length: nb }, (_, i) => `doc:${'a'.repeat(63)}${i}:v`), cases, a_prouver: nb === 1 ? [] : [nb ? 'deux plaquettes rangées : laquelle fait foi n\'est pas sourcé' : 'plaquette de l\'exercice absente'] };
}
async function base(/** @type {{ j?: any, l?: any, jN1?: boolean }} */ o) {
  const faits = creerFaits(stockageMemoire());
  /** @type {[string, any][]} */ const p = [];
  const jeu = (/** @type {string} */ mot, /** @type {number} */ an, /** @type {any} */ c, /** @type {string} */ t) => { const k = cleJeu(mot, an, c); p.push([k, c], [cleFin(mot, an, new Date(t)), { jeu: k }]); };
  if (o.jN1) jeu('journal-chelsy', AN - 1, journal(AN - 1, 999900), '2025-01-02T00:00:00Z'); // inventé
  if (o.j) jeu('journal-chelsy', AN, o.j, '2026-01-02T00:00:00Z');
  if (o.l) jeu('liasse-chelsy', AN, o.l, '2026-01-02T00:00:00Z');
  if (p.length) await faits.ajouter(p);
  return faits;
}
const CLES = ['ok', 'deja', 'total', 'justes', 'a_prouver', 'repris', 'ecarts', 'illisibles', 'sans_cause', 'causes_globales', 'journal', 'plaquette', 'ecrites', 'format'];
const run = (/** @type {any} */ faits, /** @type {any} */ cfg = CFG, t = '2026-01-03T00:00:00Z') => rangerLiasseEntite(AN, 'CHELSY', { faits, cfg, maintenant: new Date(t) });

test('C2-2b2-1 : jeu écrit, statuts exacts, réponse sans montant, journal N-1 ignoré', async () => {
  const faits = await base({ j: journal(AN), l: plaquette(1), jN1: true });
  const r = await run(faits);
  assert.deepEqual(Object.keys(r).sort(), [...CLES].sort());
  for (const k of CLES) if (k !== 'ok' && k !== 'format') assert.ok(['number', 'boolean'].includes(typeof r[k]), k);
  assert.equal(r.ok, true); assert.equal(r.deja, false); assert.equal(r.journal, true); assert.equal(r.plaquette, true);
  assert.equal(r.total, LIASSE_CASES.cases.length);
  const actif = await faits.jeuActif('liasse-appli-chelsy', AN);
  const c = actif.valeur;
  assert.equal(c.cases['2033-A|084'].statut, 'juste'); assert.equal(c.cases['2033-A|084'].appli, 1600); // inventé
  assert.equal(c.cases['2033-B|218'].statut, 'ecart');
  assert.equal(r.justes, c.compteur.justes); assert.equal(r.ecarts, c.compteur.par_statut.ecart); assert.equal(r.sans_cause, c.compteur.sans_cause);
  assert.equal(r.a_prouver, c.compteur.par_statut['a-prouver']); assert.equal(r.illisibles, c.compteur.par_statut.illisible);
  assert.equal(r.justes + r.a_prouver + r.repris + r.ecarts + r.illisibles, r.total);
  assert.ok(c.sources.journal.startsWith(`jeu:journal-chelsy:${AN}:`));
  assert.ok(c.sources.liasse.startsWith(`jeu:liasse-chelsy:${AN}:`));
});

test('C2-2b2-2 : 2e appel identique = déjà, rien écrit ; journal changé = nouveau jeu', async () => {
  const faits = await base({ j: journal(AN), l: plaquette(1) });
  const a = await run(faits);
  const b2 = await run(faits, CFG, '2026-01-04T00:00:00Z');
  assert.equal(b2.deja, true); assert.equal(b2.ecrites, 0);
  const k1 = (await faits.jeuActif('liasse-appli-chelsy', AN)).cle;
  const j2 = journal(AN, 110000); // inventé
  const kj = cleJeu('journal-chelsy', AN, j2);
  await faits.ajouter([[kj, j2], [cleFin('journal-chelsy', AN, new Date('2026-01-05T00:00:00Z')), { jeu: kj }]]);
  const c = await run(faits, CFG, '2026-01-06T00:00:00Z');
  assert.equal(c.deja, false); assert.ok(c.ecrites > 0);
  assert.notEqual((await faits.jeuActif('liasse-appli-chelsy', AN)).cle, k1);
  assert.ok(a.ecrites > 0);
});

test('C2-2b2-3 : journal absent ; plaquette absente, à 0 ou 2 documents = non lue, aucune case juste, raisons gardées', async () => {
  const sansJ = await run(await base({ l: plaquette(1) }));
  assert.equal(sansJ.ok, true); assert.equal(sansJ.journal, false); assert.equal(sansJ.justes, 0);
  for (const l of [undefined, plaquette(0), plaquette(2)]) {
    const faits = await base({ j: journal(AN), l });
    const r = await run(faits);
    assert.equal(r.plaquette, false); assert.equal(r.justes, 0);
    const c = (await faits.jeuActif('liasse-appli-chelsy', AN)).valeur;
    if (l) assert.deepEqual(c.a_prouver_plaquette, l.a_prouver);
    else assert.deepEqual(c.a_prouver_plaquette, ['plaquette de l\'exercice absente']);
  }
});

test('C2-2b2-4 : entité illisible ou sans réglage, année illisible = refus, rien écrit', async () => {
  const faits = await base({ j: journal(AN), l: plaquette(1) });
  assert.equal((await rangerLiasseEntite(AN, 'x y', { faits })).ok, false);
  assert.equal((await rangerLiasseEntite(AN, 'INCONNUE', { faits })).ok, false);
  await assert.rejects(() => rangerLiasseEntite(Number.NaN, 'CHELSY', { faits }));
  assert.equal(await faits.jeuActif('liasse-appli-chelsy', AN), null);
});

/** appel simulé de l'appli ; journal et liasse configurables */
function appel(/** @type {string[]} */ vus, o = /** @type {{ journal?: any, liasse?: any }} */ ({})) {
  return async (/** @type {string} */ q) => {
    vus.push(q);
    if (q.startsWith('op=fecfaits')) return { ok: true, lignes: 1 };
    if (q.startsWith('op=piecesentite')) return { ok: true, pieces: 1, faits: 1, aProuver: 0, deja: true };
    if (q.startsWith('op=liasseentite')) return o.liasse || { ok: true, deja: false, total: 360, justes: 48, a_prouver: 311, ecarts: 1, illisibles: 0, sans_cause: 1, causes_globales: 0, journal: true, plaquette: true, ecrites: 2 };
    if (q.startsWith('op=ouvertureentite')) return { ok: true, deja: true, statut: 'repris-egal', depot: 'non-prouve', raisons: [], dits: [], compteurs: { lignes: 2, egales: 2, zero: 0, ecarts: 0, non_lues: 0, non_comparees: 0 } }; // lot ouverture-entites-2026-1
    if (q.startsWith('op=formefec')) return { ok: true, statut: 'forme-en-erreur', ecritures: 1, lignes: 2, erreurs: { 'libelle-ambigu': 1 }, alertes: {}, dits: {} }; // étape 71 : jamais bloquante
    return o.journal || { ok: true, ecritures: 1, lignesBanque: 1, lignesAttendues: 1, equilibre: true, soldesEgaux: 1, soldes: 1, refusees: 0, aProuver: 0, comptes: 1, egaux: 1, ecarts: 0, sansCause: 0, controlesOk: true };
  };
}
const JCFG = JSON.parse(readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8'));

test('C2-2b2-5 : robot : ordre pièces → journal → liasse, ligne exacte, codes de sortie', async () => {
  /** @type {string[]} */ let vus = [], log = [];
  assert.equal(await journalEntite(AN, 'CHELSY', appel(vus), (m) => log.push(m), JCFG), 0);
  const iJ = vus.findIndex((q) => q.startsWith('op=journalentite')), iL = vus.findIndex((q) => q.startsWith('op=liasseentite'));
  assert.ok(iJ > 0 && iL === iJ + 2 && vus[iJ + 1].startsWith('op=formefec') && vus.slice(0, iJ).every((q) => !q.startsWith('op=liasseentite')));
  assert.equal(vus[iL], `op=liasseentite&an=${AN}&entite=CHELSY`);
  assert.ok(log.includes(`liasse appli CHELSY ${AN} : 48 justes sur 360, 311 à prouver, 1 écart(s) (1 sans cause), 0 illisible(s), 0 cause(s) globale(s), journal oui, plaquette oui`), log.join('\n'));
  // sans réglage liasse : sautée, aucun appel
  const sans = { ...JCFG, pieces: { ...JCFG.pieces, CHELSY: Object.fromEntries(Object.entries(JCFG.pieces.CHELSY).filter(([k]) => k !== 'liasse')) } };
  vus = []; log = [];
  assert.equal(await journalEntite(AN, 'CHELSY', appel(vus), (m) => log.push(m), sans), 0);
  assert.ok(!vus.some((q) => q.startsWith('op=liasseentite')));
  assert.ok(log.includes(`liasse appli CHELSY ${AN} : aucun réglage, sautée`));
  // op liasse en erreur = code 1
  assert.equal(await journalEntite(AN, 'CHELSY', appel([], { liasse: { ok: false, erreur: 'x' } }), () => {}, JCFG), 1);
  // journal refusé : liasse non appelée, code 1
  vus = [];
  assert.equal(await journalEntite(AN, 'CHELSY', appel(vus, { journal: { ok: false, erreur: 'x' } }), () => {}, JCFG), 1);
  assert.ok(!vus.some((q) => q.startsWith('op=liasseentite')));
  // contrôles du journal faux : liasse appelée quand même, code 1
  vus = [];
  const faux = { ok: true, ecritures: 1, lignesBanque: 1, lignesAttendues: 1, equilibre: true, soldesEgaux: 0, soldes: 1, refusees: 0, aProuver: 0, comptes: 1, egaux: 1, ecarts: 0, sansCause: 0, controlesOk: false };
  assert.equal(await journalEntite(AN, 'CHELSY', appel(vus, { journal: faux }), () => {}, JCFG), 1);
  assert.ok(vus.some((q) => q.startsWith('op=liasseentite')));
});

test('C2-2b2-6 : accès réservé au robot du journal, route POST vers rangerLiasseEntite', () => {
  const route = readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8');
  assert.match(route, /op === 'liasseentite' && req\.method === 'POST'\) return send\(res, 200, await \(await import\('\.\/_compta_liasse_entite\.js'\)\)\.rangerLiasseEntite\(Number\(u\.get\('an'\)\), String\(u\.get\('entite'\) \|\| ''\)\)\)/);
  assert.match(route, /'journalentite', 'liasseentite',/);
  const acces = readFileSync(new URL('../api/_compta_acces.js', import.meta.url), 'utf8');
  assert.match(acces, /liasseentite: JOURNAL/);
});

test('C2-2b2-7 (relecture code) : chaque compteur de la réponse et de la ligne du robot vient du bon champ ; plaquette à 2 documents même remplie = non lue ; année < 2000 refusée', async () => {
  // journal avec un statut sans compte (cause globale), plaquette avec une case illisible et un écart
  const j = { ...journal(AN), statuts: [{ quoi: 'courus', statut: 'a-prouver', raison: 'x' }] };
  const l = plaquette(1); l.cases['2033-A|010'] = { etat: 'illisible', raison: 'x' };
  const faits = await base({ j: journal(AN), l });
  const r = await run(faits);
  const c = (await faits.jeuActif('liasse-appli-chelsy', AN)).valeur;
  assert.ok(r.illisibles > 0 && r.illisibles === c.compteur.par_statut.illisible);
  assert.equal(r.causes_globales, 0);
  const f2 = await base({ j, l });
  const r2 = await run(f2);
  const c2 = (await f2.jeuActif('liasse-appli-chelsy', AN)).valeur;
  assert.ok(r2.causes_globales > 0); assert.equal(r2.causes_globales, c2.causes_globales.length);
  assert.equal(r2.sans_cause, c2.compteur.sans_cause);
  // deux documents avec cases remplies : non lue
  const deux = plaquette(1); deux.docs = [...deux.docs, `doc:${'b'.repeat(64)}:v`];
  const r3 = await run(await base({ j: journal(AN), l: deux }));
  assert.equal(r3.plaquette, false); assert.equal(r3.justes, 0);
  await assert.rejects(() => rangerLiasseEntite(1999, 'CHELSY', { faits }));
  // ligne du robot : champs différents et non nuls, oui/non croisés
  for (const [jr, pl] of [[true, false], [false, true]]) {
    /** @type {string[]} */ const log = [];
    const rep = { ok: true, deja: true, total: 9, justes: 1, a_prouver: 2, ecarts: 3, illisibles: 4, sans_cause: 5, causes_globales: 6, journal: jr, plaquette: pl, ecrites: 0 };
    assert.equal(await journalEntite(AN, 'CHELSY', appel([], { liasse: rep }), (m) => log.push(m), JCFG), 0);
    assert.ok(log.includes(`liasse appli CHELSY ${AN} : 1 justes sur 9, 2 à prouver, 3 écart(s) (5 sans cause), 4 illisible(s), 6 cause(s) globale(s), journal ${jr ? 'oui' : 'non'}, plaquette ${pl ? 'oui' : 'non'} (inchangé)`), log.join('\n'));
  }
  // plaquette en erreur à ce passage : liasse appli non appelée, code 1
  /** @type {string[]} */ const vus = [];
  const err = async (/** @type {string} */ q) => (/sorte=liasse/.test(q) ? { ok: false, erreur: 'PDF trop gros' } : appel(vus)(q));
  assert.equal(await journalEntite(AN, 'CHELSY', err, () => {}, JCFG), 1);
  assert.ok(!vus.some((q) => q.startsWith('op=liasseentite')));
});

test('C2-2b2-8 (relecture code 2) : erreur d\'une autre pièce = liasse appelée et code 1 ; erreur de la liasse en « ::error:: » sans chiffre ; plaquette à 1 document sans cases = non lue', async () => {
  for (const s of ['gl', 'dat', 'fac', 'not']) {
    /** @type {string[]} */ const vus = [];
    const err = async (/** @type {string} */ q) => (new RegExp(`sorte=${s}$`).test(q) ? { ok: false, erreur: 'x' } : appel(vus)(q));
    assert.equal(await journalEntite(AN, 'CHELSY', err, () => {}, JCFG), 1, s);
    assert.ok(vus.some((q) => q.startsWith('op=liasseentite')), s);
  }
  /** @type {string[]} */ const log = [];
  assert.equal(await journalEntite(AN, 'CHELSY', appel([], { liasse: { ok: false, erreur: 'case lue 1 234,56 et 123456' } }), (m) => log.push(m), JCFG), 1); // inventé
  const l = log.find((m) => m.includes('liasse appli'));
  assert.ok(l && l.startsWith('::error::liasse appli CHELSY'), l); assert.ok(!/234,56|123456/.test(l), l); // inventé
  const vide = plaquette(1); vide.cases = {};
  const r = await run(await base({ j: journal(AN), l: vide }));
  assert.equal(r.plaquette, false); assert.equal(r.justes, 0);
});
