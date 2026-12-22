// Lot A23a (22/12/2026, actions 23 et 58) : contrôle programmé que le FEC de l'exercice est complet (compta/preuves/fec-complet.js).
// Toutes les données sont inventées (dépôt public) : comptes ronds, libellés « inventé », pages de liasse fabriquées ici.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fecComplet, VERSION_FEC_COMPLET } from '../compta/preuves/fec-complet.js';
import { entreesDesPreuves, ouverturePrise } from '../compta/preuves/acquisitions-preuves.js';
import { acquisitionsLmnp, controlerAcquisitions } from '../compta/preuves/acquisitions.js';
import { comptesDuFec } from '../compta/preuves/liasse-entiere.js';
import { RANGEES_ACTIF, RANGEES_2033C, CODES_PASSIF } from '../compta/preuves/liasse-pages.js';
import { arrondiEuro, PRODUITS, CHARGES } from '../compta/preuves/liasse.js';
import { centimesIS, centimesAnnexes } from '../api/_liasse_is.js';

const req = createRequire(import.meta.url);
const REGLES = req('../config/liasse_is.json'), CFG_ALL = req('../config/fin-lmnp.json'), CFG = CFG_ALL.acquisitions;
const AN = 2025, JO = ['AN'];
/** ligne de FEC inventée @param {number} an @param {string} j @param {any} n @param {string} jour @param {string} compte @param {number} debit @param {number} credit */
const l = (an, j, n, jour, compte, debit, credit) => ({ cle: `${an}-${j}-${n}-${compte}-${debit}-${credit}`, journal: j, ecriture: String(n), date: `${an}-${jour}`, compte, libelle: 'INVENTE', debit, credit });
// exercice précédent (inventé) : apport d'un meuble, et sa dotation
const PREC = [l(AN - 1, 'OD', 1, '01-01', '218400', 1000000, 0), l(AN - 1, 'OD', 1, '01-01', '108000', 0, 1000000),
  l(AN - 1, 'OD', 2, '12-31', '681120', 100000, 0), l(AN - 1, 'OD', 2, '12-31', '281840', 0, 100000)];
// exercice (inventé) : ouverture, loyer, achat d'un meuble, charge, dotation (n° 1 à 5, uniques pour tout le fichier)
const FEC = [l(AN, 'AN', 1, '01-01', '218400', 1000000, 0), l(AN, 'AN', 1, '01-01', '281840', 0, 100000), l(AN, 'AN', 1, '01-01', '108000', 0, 1000000), l(AN, 'AN', 1, '01-01', '129000', 100000, 0),
  l(AN, 'VE', 2, '02-01', '108000', 300000, 0), l(AN, 'VE', 2, '02-01', '706000', 0, 300000),
  l(AN, 'AC', 3, '03-05', '218400', 61234, 0), l(AN, 'AC', 3, '03-05', '108000', 0, 61234),
  l(AN, 'AC', 4, '04-02', '614000', 70000, 0), l(AN, 'AC', 4, '04-02', '108000', 0, 70000),
  l(AN, 'OD', 5, '12-31', '681120', 105000, 0), l(AN, 'OD', 5, '12-31', '281840', 0, 105000)];

const nb = (/** @type {number} */ v) => { const t = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); return v < 0 ? `(${t})` : t; };
const col = (/** @type {number | null} */ v, /** @type {number} */ fin, /** @type {string} */ debut) => (v ? debut.padEnd(fin - nb(v).length) + nb(v) : debut);
/** pages de liasse inventées, imprimées depuis un FEC ; modif : { '2033-A' | '2033-B' | '2033-C': { code: euros | null (illisible) } }
 * @param {any[]} fec @param {number} an @param {any} [modif] */
function pagesDe(fec, an, modif = {}) {
  const c = comptesDuFec(/** @type {any} */ (fec), an, JO), x = centimesIS(c, REGLES), C = centimesAnnexes(c, REGLES).C;
  const v = (/** @type {string} */ f, /** @type {Record<string, number>} */ o, /** @type {string} */ k) => (modif[f] && k in modif[f] ? modif[f][k] : arrondiEuro(o[k] || 0));
  const rangee = (/** @type {string} */ f, /** @type {any} */ o) => (/** @type {string[]} */ r) => r.reduce((t, k) => { const y = v(f, o, k); return `${t}   ${k}   ${y === null ? '1?2' : y ? nb(y) : ''}`; }, 'Ligne');
  const A = [...RANGEES_ACTIF.map(rangee('2033-A', x.A)), `${''.padEnd(60)}Exercice N`.padEnd(90) + 'Exercice N-1',
    ...CODES_PASSIF.map((k) => col(v('2033-A', x.A, k), 80, `Passif   ${k}`))].join('\n');
  const B = ['N° 2033-B-SD', `${''.padEnd(50)}Exercice N clos`.padEnd(90) + 'Exercice N-1 clos',
    ...[...PRODUITS, '232', ...CHARGES, '264', '270', '280', '290', '294', '300', '306', '310'].map((k) => col(v('2033-B', x.B, k), 80, `Ligne   ${k}`))].join('\n');
  return { '2033-A': A, '2033-B': B, '2033-C': RANGEES_2033C.map(rangee('2033-C', C)).join('\n') };
}
const PAGES = pagesDe(FEC, AN);
const OUV = { an: AN, version: CFG_ALL.ouverture.version, statut: 'egal-euro', raisons: [], ecarts: [], compteurs: { a_prouver: 0, ecarts: 0, cases_a_prouver: 0, cases_ecarts: 0, juges_par_case: 0 } };
const voir = (/** @type {any} */ o = {}) => { const { ouverture = OUV, ...x } = o; return fecComplet({ an: AN, fec: FEC, journauxOuverture: JO, ouvertureProuvee: ouverturePrise(ouverture, AN, CFG).prouve, pages: PAGES, regles: REGLES, ...x }); };
const non = (/** @type {any} */ o, /** @type {string[]} */ ...raisons) => { const r = voir(o); assert.equal(r.complet, false, JSON.stringify(r)); for (const x of raisons) assert.ok(r.raisons.includes(x), `${x} attendu : ${r.raisons.join()}`); return r; };
const sauf = (/** @type {any} */ n) => FEC.filter((x) => x.ecriture !== String(n));

test('A23a-1 : FEC suivi, équilibré, ouverture prouvée, liasse égale par case = complet, avec sa limite écrite', () => {
  const r = voir();
  assert.deepEqual(r.raisons, []); assert.equal(r.complet, true);
  assert.equal(r.version, VERSION_FEC_COMPLET); assert.equal(r.version, CFG.completude.fec.version);
  assert.equal(r.numerotation, 'fichier'); assert.equal(r.compte.ecritures, 5);
  assert.ok(r.compte.cases_comparees > 100);
  assert.match(r.limite, /même case/); assert.match(r.limite, /arrondi/);
  assert.doesNotMatch(JSON.stringify(r), /compte prouvé/);
});

test('A23a-2 : suite des numéros : trou, départ à 2, numéro à deux dates ou deux journaux, numéro illisible', () => {
  assert.deepEqual(non({ fec: sauf(3) }, 'numero-manquant').numeros_manquants, ['3']);
  assert.deepEqual(voir().numeros_manquants, []);
  non({ fec: FEC.map((x) => ({ ...x, ecriture: String(Number(x.ecriture) + 1) })) }, 'numero-manquant');
  non({ fec: FEC.map((x) => (x.compte === '681120' ? { ...x, date: `${AN}-12-30` } : x)) }, 'numero-en-double');
  // deux écritures équilibrées sous le même n° 4, dans deux journaux, aucun trou dans la suite du fichier
  non({ fec: [...FEC, l(AN, 'OD', 4, '05-01', '614000', 100, 0), l(AN, 'OD', 4, '05-01', '108000', 0, 100)] }, 'numero-en-double');
  // numéro commun à deux journaux et trou ailleurs : les deux raisons
  const r = non({ fec: [...sauf(3), l(AN, 'OD', 4, '05-01', '614000', 100, 0), l(AN, 'OD', 4, '05-01', '108000', 0, 100)] }, 'numero-en-double', 'numero-manquant');
  assert.ok(r.numeros_manquants.includes('AC 1'));
  // très grand numéro : liste bornée, jamais une boucle sans fin
  assert.equal(non({ fec: FEC.map((x) => (x.ecriture === '5' ? { ...x, ecriture: '9007199254740991' } : x)) }, 'numero-manquant').numeros_manquants.length, 50);
  for (const n of [null, undefined, '', '03', '3a', ' 3', '3.0', '0', '-3', 3.5, '99999999999999999999']) non({ fec: FEC.map((x) => (x.ecriture === '3' ? { ...x, ecriture: n } : x)) }, 'numero-illisible');
});

test('A23a-3 : numérotation propre à chaque journal acceptée ; journal entier absent = refusé par la liasse', () => {
  const m = /** @type {Record<string, string>} */ ({ 1: '1', 2: '1', 3: '1', 4: '2', 5: '1' });
  const parJournal = FEC.map((x) => ({ ...x, ecriture: m[x.ecriture] }));
  const r = voir({ fec: parJournal });
  assert.deepEqual(r.raisons, []); assert.equal(r.numerotation, 'journal');
  non({ fec: parJournal.filter((x) => x.journal !== 'VE') }, 'cloture-differente');
});

test('A23a-4 : dernière écriture absente (aucun trou) = refusée par la liasse, dans chaque formulaire', () => {
  const r = non({ fec: sauf(5) }, 'cloture-differente');
  assert.ok(!r.raisons.includes('numero-manquant'));
  assert.deepEqual([...new Set(r.ecarts.map((/** @type {any} */ e) => e.formulaire))].sort(), ['2033-A', '2033-B', '2033-C']);
  // un seul formulaire différent suffit
  for (const [f, k] of [['2033-A', '156'], ['2033-B', '242'], ['2033-C', '492']]) assert.deepEqual(non({ pages: pagesDe(FEC, AN, { [f]: { [k]: 7777 } }) }, 'cloture-differente').ecarts.map((/** @type {any} */ e) => e.case), [k]);
  // égalité à l'euro, sans tolérance ; actif, passif, résultat, tableau des immobilisations
  for (const [f, k, v] of /** @type {[string, string, number][]} */ ([['2033-A', '030', 2050], ['2033-A', '028', 10612], ['2033-B', '242', 700], ['2033-C', '492', 612]])) {
    assert.equal(voir({ pages: pagesDe(FEC, AN, { [f]: { [k]: v } }) }).complet, true, `${k} : valeur du FEC`);
    for (const d of [1, -1]) non({ pages: pagesDe(FEC, AN, { [f]: { [k]: v + d } }) }, 'cloture-differente');
  }
  // dernière écriture entre deux immobilisations (même case de l'actif) : vue par la 2033-C seule
  const plus = [...FEC, l(AN, 'OD', 6, '12-31', '213500', 200000, 0), l(AN, 'OD', 6, '12-31', '218400', 0, 200000)];
  assert.deepEqual([...new Set(non({ pages: pagesDe(plus, AN) }, 'cloture-differente').ecarts.map((/** @type {any} */ e) => e.formulaire))], ['2033-C']);
  // liasse plus récente connue : l'ancienne ne juge plus
  non({ plusRecentes: ['plaquette inventée'] }, 'liasse-plus-recente'); non({ plusRecentes: 'x' }, 'liasse-plus-recente');
});

test('A23a-5 : écriture déséquilibrée refusée même si le fichier est équilibré', () => {
  const f = FEC.map((x) => (x.ecriture === '3' && x.debit ? { ...x, debit: x.debit + 1 } : x.ecriture === '4' && x.debit ? { ...x, debit: x.debit - 1 } : x));
  assert.equal(f.reduce((t, x) => t + x.debit - x.credit, 0), 0);
  non({ fec: f }, 'ecriture-desequilibree');
});

test('A23a-6 : ouverture non prouvée, ligne illisible ou hors exercice, FEC vide ou absent', () => {
  non({ ouverture: null }, 'ouverture-non-prouvee');
  for (const v of [1, 'true', null]) assert.ok(voir({ ouvertureProuvee: v }).raisons.includes('ouverture-non-prouvee'), 'seul true compte');
  non({ ouverture: { ...OUV, compteurs: { ...OUV.compteurs, juges_par_case: 1 } } }, 'ouverture-non-prouvee');
  non({ fec: [...FEC, null] }, 'ligne-illisible');
  non({ fec: FEC.map((x) => (x.compte === '614000' ? { ...x, debit: 700.5 } : x)) }, 'ligne-illisible');
  non({ fec: FEC.map((x) => (x.ecriture === '4' ? { ...x, date: `${AN + 1}-01-02` } : x)) }, 'ligne-hors-exercice');
  non({ fec: [] }, 'fec-absent'); non({ fec: null }, 'fec-absent'); non({ an: null }, 'fec-absent');
});

test('A23a-7 : liasse : page absente ou case illisible = non lue, jamais égale ; case vide imprimée = 0', () => {
  non({ pages: null }, 'cloture-non-lue');
  for (const f of ['2033-A', '2033-B', '2033-C']) non({ pages: { ...PAGES, [f]: undefined } }, 'cloture-non-lue');
  const r = non({ pages: pagesDe(FEC, AN, { '2033-C': { '494': null } }) }, 'cloture-non-lue');
  assert.ok(!r.raisons.includes('cloture-differente'));
  assert.ok(voir().complet, 'diminutions imprimées vides et 0 au FEC : égal');
});

test('A23a-8 : compte sans case, règles absentes ou entrée hostile : non complet, jamais une exception', () => {
  non({ regles: { ...REGLES, resultat: REGLES.resultat.filter((/** @type {any} */ x) => !x.p.some((/** @type {string} */ p) => '614000'.startsWith(p))) } }, 'compte-sans-case');
  const f = [...FEC, l(AN, 'OD', 6, '12-31', '218400', 100, 0), l(AN, 'OD', 6, '12-31', '389900', 0, 100)];
  assert.ok(non({ fec: f, regles: { ...REGLES, bilan: REGLES.bilan.filter((/** @type {any} */ x) => !x.p.some((/** @type {string} */ p) => '389900'.startsWith(p))) } }, 'compte-sans-case'), 'compte de bilan sans case');
  non({ regles: null }, 'controle-en-panne');
  non({ fec: new Proxy([], { get() { throw new Error('piège'); } }) }, 'controle-en-panne');
  assert.equal(fecComplet(/** @type {any} */ (null)).complet, false);
});

test('A23a-9 : raisons = liste fermée de la config ; date qui recule signalée sans bloquer', () => {
  const CR = CFG.completude.fec.raisons;
  for (const o of [{ fec: sauf(2), pages: null, ouverture: null }, { fec: null }, { regles: null }]) for (const x of voir(o).raisons) assert.ok(typeof CR[x] === 'string', x);
  const f = FEC.map((x) => (x.ecriture === '4' ? { ...x, date: `${AN}-02-15` } : x));
  const r = voir({ fec: f });
  assert.equal(r.complet, true); assert.equal(r.compte.dates_en_arriere, 1); assert.equal(voir().compte.dates_en_arriere, 0);
});

// ---------- branchement ----------
const preuves = (/** @type {any} */ o = {}) => ({ releves: null, gerants: {}, sources: [], biens: [], declarations: {}, ouverture: { reglesBilan: REGLES.bilan, fecPrec: PREC, pagePrec: pagesDe(PREC, AN - 1)['2033-A'] },
  fec: { pages: PAGES, regles: REGLES }, ...o });

test('A23a-10 : entreesDesPreuves calcule fecComplet depuis les preuves (ouverture recalculée) ; acquisitions sans « fec-non-complet »', () => {
  const e = entreesDesPreuves(preuves(), { an: AN, fec: FEC, journauxOuverture: JO });
  assert.deepEqual(e.completude.fec.raisons, []); assert.equal(e.fecComplet, true);
  const a = { an: AN, fec: FEC, journauxOuverture: JO, biens: [], quotePart: [], actes: [], lignes: [], pieces: [], liens: [], lignesGerant: [] };
  const r = acquisitionsLmnp({ ...a, preuves: preuves() });
  assert.ok(!r.raisons.includes('fec-non-complet'), r.raisons.join());
  assert.deepEqual(controlerAcquisitions(r, { ...a, preuves: preuves() }), []);
  // le contrôle recalcule : autres pages = manquement ; preuve absente = non complet
  assert.ok(controlerAcquisitions(r, { ...a, preuves: preuves({ fec: { pages: null, regles: REGLES } }) }).length > 0);
  assert.ok(acquisitionsLmnp({ ...a, preuves: preuves({ fec: undefined }) }).raisons.includes('fec-non-complet'));
  // ouverture recalculée non prouvée (aucun FEC de l'an dernier) : non complet ; accesseur piégé : non complet, jamais une exception
  const o = entreesDesPreuves(preuves({ ouverture: { reglesBilan: REGLES.bilan, fecPrec: null, pagePrec: null } }), { an: AN, fec: FEC, journauxOuverture: JO });
  assert.equal(o.fecComplet, false); assert.deepEqual(o.completude.fec.raisons, ['ouverture-non-prouvee']);
  assert.equal(entreesDesPreuves(preuves({ fec: { get pages() { throw new Error('piège'); } } }), { an: AN, fec: FEC, journauxOuverture: JO }).fecComplet, false);
  // « complet » donné par l'appelant avec des preuves qui ne le prouvent pas : jamais repris
  assert.ok(acquisitionsLmnp({ ...a, fecComplet: true, preuves: preuves({ fec: undefined }) }).raisons.includes('fec-non-complet'));
});

test('A23a-11 : finLmnpBase : même résultat pour les acquisitions et les cessions, rangé avec sa version', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const fx = { jeuActif: async (/** @type {string} */ r, /** @type {number} */ an) => (r === 'fec' && an === AN - 1 ? { cle: 'jp', valeur: { doc: 'dp', lignes: PREC.length } } : null), faitsDuDoc: async () => PREC.map((v) => [v.cle, v]) };
  const e = { fx, an: AN, fec: FEC, lignes: [], pieces: [], liens: [], precA: preuves().ouverture.pagePrec, pages: PAGES, journauxOuverture: JO, reglesBilan: REGLES.bilan, biens: {}, biensLmnp: [], quotePartLmnp: [], declarationsGerants: {} };
  const f = /** @type {any} */ (await finLmnpBase(/** @type {any} */ (e)));
  assert.equal(f.completude.fec.complet, true, JSON.stringify(f.completude.fec));
  assert.ok(!f.acquisitions.raisons.includes('fec-non-complet')); assert.ok(!f.cessions.raisons.includes('fec-non-complet'));
  assert.ok(f.sources.versions.includes(VERSION_FEC_COMPLET));
  const h = /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ ...e, plusRecentes: ['plaquette inventée'] })));
  assert.deepEqual(h.completude.fec.raisons, ['liasse-plus-recente']);
  const g = /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ ...e, pages: null, fecComplet: true })));
  assert.equal(g.completude.fec.complet, false);
  assert.ok(g.acquisitions.raisons.includes('fec-non-complet')); assert.ok(g.cessions.raisons.includes('fec-non-complet'));
});

test('A23a-13 : banque vide, partielle ou des seuls débits : jamais « complète », donc jamais « aucune cession »', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const { banqueDuJeu } = await import('../compta/preuves/completude.js');
  const jeu = { complet: true, comptes: [{ compte: 'x-courant', banque: 'X', solde_ouverture: 1000, solde_31_12: 900 }] }; // inventé
  const debit = { id: 'd', compte: 'X', date: `${AN}-02-01`, montant: -600, libelle: 'INVENTE' }, credit = { id: 'c', compte: 'X', date: `${AN}-03-01`, montant: 500, libelle: 'INVENTE' };
  assert.equal(banqueDuJeu(jeu, [debit, credit], AN), true);
  for (const ls of [[], [debit], [credit], null, [debit, { ...credit, compte: 'Y' }], [debit, credit, null], [debit, { ...credit, montant: '500' }]]) assert.equal(banqueDuJeu(jeu, ls, AN), false, JSON.stringify(ls));
  for (const v of [null, {}, { comptes: [] }, { comptes: [{ ...jeu.comptes[0], solde_31_12: null }] }, { comptes: [jeu.comptes[0], jeu.comptes[0]] }]) assert.equal(banqueDuJeu(v, [debit, credit], AN), false);
  const fx = { jeuActif: async (/** @type {string} */ r, /** @type {number} */ an) => (r === 'fec' && an === AN - 1 ? { cle: 'jp', valeur: { doc: 'dp', lignes: PREC.length } } : r === 'releves' ? { cle: 'jr', valeur: jeu } : null), faitsDuDoc: async () => PREC.map((v) => [v.cle, v]) };
  const e = { fx, an: AN, fec: FEC, pieces: [], liens: [], precA: preuves().ouverture.pagePrec, pages: PAGES, journauxOuverture: JO, reglesBilan: REGLES.bilan, biens: {}, biensLmnp: [], quotePartLmnp: [], declarationsGerants: {} };
  const f = async (/** @type {any[]} */ lignes) => /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ ...e, lignes }))).cessions;
  for (const ls of [[], [debit]]) { const c = await f(ls); assert.equal(c.statut, 'a-prouver'); assert.deepEqual(c.raisons, ['banque-non-complete']); }
  assert.deepEqual((await f([debit, credit])).raisons, []);
});

test('A23a-12 : aucun calcul de case dans le module (une seule source) et aucun montant rendu', () => {
  const src = readFileSync(new URL('../compta/preuves/fec-complet.js', import.meta.url), 'utf8');
  for (const m of ['centimesIS', 'centimesAnnexes', 'comptesDuFec', 'lireLigneFec']) assert.match(src, new RegExp(m));
  for (const e of voir({ fec: sauf(5) }).ecarts) assert.deepEqual(Object.keys(e).sort(), ['case', 'formulaire']);
});
