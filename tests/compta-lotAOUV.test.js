// Lot AOUV (fiche docs/lancements/LOT-AOUV.json) : colonne « début » de la 2033-C = fin de la 2033-C de l'an dernier déposée et
// ouverture des comptes au FEC (PCG art. 112-2). Données fictives (aucun montant réel : dépôt public) ; montants inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { RANGEES_2033C } from '../compta/preuves/liasse-pages.js';
import { liasseEntiere, fusionnerLiasse } from '../compta/preuves/liasse-entiere.js';
import { liasse2033B, ORDRE_STATUTS, VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { lirePage2033cN1, jugerOuvertureN1, finsN1, SOURCE_OUVERTURE_N1, DEBUTS_2033C, RANGEES_DES_TOTAUX } from '../compta/preuves/ouverture-n-1.js';
import { rangerJugeLiasse } from '../api/_compta_liasse_juge.js';
import { depotMemoire } from '../api/_pieces.js';
import { page39C } from './aide-liasse.js';
const CFG = createRequire(import.meta.url)('../config/liasse_is.json');

const mille = (/** @type {number} */ n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
/** valeurs cohérentes de la 2033-C : début et augmentations par rangée (code début), diminutions 0, fin calculée, totaux */
function valeurs(/** @type {Record<string, number>} */ d, /** @type {Record<string, number>} */ a = {}, /** @type {Record<string, number>} */ fin = {}) {
  /** @type {Record<string, number>} */ const v = {};
  for (const q of RANGEES_2033C) { if (q[0] === '490' || q[0] === '570') continue; v[q[0]] = d[q[0]] || 0; v[q[1]] = a[q[0]] || 0; v[q[2]] = 0; v[q[3]] = q[0] in fin ? fin[q[0]] : v[q[0]] + v[q[1]]; }
  for (const [t, rs] of Object.entries(RANGEES_DES_TOTAUX)) {
    const q = /** @type {string[]} */ (RANGEES_2033C.find((x) => x[0] === t));
    for (let i = 0; i < 4; i++) v[q[i]] = rs.reduce((s, r) => s + v[/** @type {string[]} */ (RANGEES_2033C.find((x) => x[0] === r))[i]], 0);
  }
  return v;
}
/** page 2033-C fictive @param {Record<string, number|string>} v */
const page2033C = (v, { repere = true, date = '' } = {}) => [repere ? '                    DGFiP N° 2033-C2031' : '  autre page', ...(date ? [`  Exercice clos le ${date}`] : []),
  ...RANGEES_2033C.map((q) => `  ${q[0] === '490' || q[0] === '570' ? 'TOTAL' : 'Rangée'} ${q.map((k) => `${k}${v[k] === undefined ? '' : `   ${typeof v[k] === 'number' ? mille(/** @type {number} */ (v[k])) : v[k]}`}`).join('   ')}`)].join('\n');
const p39 = (/** @type {string} */ date) => `${page39C({ H: '1' })}\n            Etat exprimé en     euros        ${date}`;

// FEC fictif (exercice 2030) : constructions 213 à l'ouverture 1 000 €, amortissements 2813 à l'ouverture 2 000 €, dotation 3 000 € (aucun montant égal à un code de la page)
const E = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD', date = '2030-06-30') => ({ compte, journal, date, debit, credit });
const FEC = [E('706000', 0, 100000), E('606000', 50000, 0), E('681100', 300000, 0), E('281300', 0, 300000), E('108000', 10000, 0), E('164000', 0, 20000), // inventé
  E('213000', 100000, 0, 'AN', '2030-01-01'), E('281300', 0, 200000, 'AN', '2030-01-01'), E('164000', 0, 50000, 'AN', '2030-01-01'), E('108000', 0, 30000, 'AN', '2030-01-01')]; // inventé
const B = (/** @type {any[]} */ fec = FEC) => liasse2033B({ an: 2030, fec, ecarts: { comptes: [], ecarts: [] }, verdicts: [], lignes: [], pieces: [], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: CFG.resultat });
const PAGE_N = page2033C(valeurs({ 430: 1000, 520: 2000 }, { 520: 3000 })); // inventé
const PREC = (/** @type {any} */ o = {}) => ({ sha256: 'x', page: p39('31/12/2029'), page_2033a: null, page_2033c: page2033C(valeurs({ 430: 1000, 520: 0 }, { 520: 2000 })), ...o }); // inventé
const run = (/** @type {any} */ precN1, { fec = FEC, pageN = PAGE_N } = {}) => liasseEntiere({ an: 2030, fec, journauxOuverture: ['AN'], regles: CFG, b: B(fec), pages: { '2033-C': pageN }, prec39c: null, accuseOk: true, precN1 });
const cas = (/** @type {any} */ r, /** @type {string} */ k) => r.cases.find((/** @type {any} */ x) => x.case === k);
const txt = (/** @type {any} */ x) => x.causes.map((/** @type {any} */ c) => c.cause).join(' | ');

test('AOUV-1 : statut « ouverture-n-1 » juste avant « prouvee » ; VERSION_LIASSE liasse-8', () => {
  assert.equal(ORDRE_STATUTS[ORDRE_STATUTS.length - 2], 'ouverture-n-1');
  assert.equal(ORDRE_STATUTS[ORDRE_STATUTS.length - 1], 'prouvee');
  assert.equal(VERSION_LIASSE, 'liasse-10');
  assert.deepEqual(DEBUTS_2033C.slice(0, 3), ['400', '410', '420']); assert.ok(DEBUTS_2033C.includes('490') && DEBUTS_2033C.includes('570') && DEBUTS_2033C.includes('495'));
});

test('AOUV-2 : lecture de la page de l\'an dernier : repère, date (page, puis 39 C de la même plaquette), rangées et totaux', () => {
  const v = valeurs({ 430: 1000 }); // inventé
  assert.match(lirePage2033cN1(null, 2030).raison, /absente/);
  assert.match(lirePage2033cN1(page2033C(v, { repere: false }), 2030, p39('31/12/2029')).raison, /repère/);
  assert.match(lirePage2033cN1(page2033C(v), 2030, null).raison, /date de clôture imprimée ni/);
  assert.match(lirePage2033cN1(page2033C(v), 2030, page39C({})).raison, /date de clôture imprimée ni/, '39 C sans date');
  assert.match(lirePage2033cN1(page2033C(v), 2030, p39('31/12/2028')).raison, /31\/12\/2028.*autre exercice/);
  assert.match(lirePage2033cN1(page2033C(v, { date: '31/12/2028' }), 2030, p39('31/12/2029')).raison, /31\/12\/2028 \(page 2033-C\)/, 'date de la page prioritaire');
  const ok = lirePage2033cN1(page2033C(v, { date: '31/12/2029' }), 2030, null);
  assert.equal(ok.ok, true); assert.equal(ok.exercice?.lu_sur, 'page 2033-C'); assert.equal(ok.fins['430'], 1000); assert.equal(ok.fins['490'], 1000);
  const par39 = lirePage2033cN1(page2033C(v), 2030, p39('31/12/2029'));
  assert.equal(par39.exercice?.lu_sur, 'état 39 C de la même plaquette'); assert.equal(par39.fins['430'], 1000);
  // rangée incohérente (début + augm − dim ≠ fin), totaux gardés justes
  const inc = lirePage2033cN1(page2033C(valeurs({ 430: 1000 }, {}, { 430: 900 })), 2030, p39('31/12/2029')); // inventé
  assert.match(inc.rejetees['430'], /incohérente/); assert.ok(!('430' in inc.fins)); assert.equal(inc.fins['490'], 900, 'total = somme des rangées lues');
  const tot = lirePage2033cN1(page2033C({ ...valeurs({ 430: 1000 }), 496: 1500 }), 2030, p39('31/12/2029')); // inventé
  assert.match(tot.rejetees['490'], /≠ somme/); assert.equal(tot.fins['430'], 1000);
  // rangée illisible : le total de ses rangées est rejeté aussi
  const ill = lirePage2033cN1(page2033C({ ...v, 432: 'x1' }), 2030, p39('31/12/2029'));
  assert.match(ill.rejetees['430'], /illisible/); assert.match(ill.rejetees['490'], /illisible/); assert.equal(ill.fins['520'], 0);
});

test('AOUV-3 : jugerOuvertureN1 (fonction partagée, seule)', () => {
  const ok = jugerOuvertureN1({ debut: 1000, ouverture: 1000, finN1: 1000 }); // inventé
  assert.equal(ok.statut, 'ouverture-n-1'); assert.equal(ok.cause.source, SOURCE_OUVERTURE_N1);
  assert.match(SOURCE_OUVERTURE_N1, /PCG art\. 112-2/); assert.ok(!/prouvé par|pièce/.test(SOURCE_OUVERTURE_N1));
  const n1 = jugerOuvertureN1({ debut: 1000, ouverture: 1000, finN1: 900 }); // inventé
  assert.equal(n1.statut, 'controle-different'); assert.equal(n1.detail.ecart_n1_euros, 100); assert.match(n1.cause.cause, /an dernier \(écart 100 €\)/);
  const fec = jugerOuvertureN1({ debut: 1000, ouverture: 990, finN1: 1000 }); // inventé
  assert.equal(fec.statut, 'controle-different'); assert.equal(fec.detail.ecart_fec_euros, 10); assert.match(fec.cause.cause, /FEC/);
  assert.equal(jugerOuvertureN1({ debut: 1000, ouverture: 1000, finN1: null }).statut, 'a-prouver');
  assert.match(jugerOuvertureN1({ debut: 1000, ouverture: 1000, finN1: 1000, raisonN1: 'page absente' }).cause.cause, /page absente/);
  assert.equal(jugerOuvertureN1({ debut: 1000, ouverture: null, finN1: 1000 }).statut, 'a-prouver', 'FEC sans ouverture');
  assert.match(jugerOuvertureN1({ debut: 1000, ouverture: 1000, finN1: 1000, raisonFec: 'hors rangée' }).cause.cause, /hors rangée/);
  // case déjà prouvée (aucune écriture) : gardée si fin N-1 égale ou non lue ; controle-different si elle diffère
  assert.equal(jugerOuvertureN1({ debut: 0, ouverture: 0, finN1: 0, statut: 'prouvee' }).statut, 'prouvee');
  assert.equal(jugerOuvertureN1({ debut: 0, ouverture: 0, finN1: null, raisonN1: 'non lue', statut: 'prouvee' }).statut, 'prouvee');
  assert.equal(jugerOuvertureN1({ debut: 0, ouverture: 0, finN1: 50, statut: 'prouvee' }).statut, 'controle-different');
  // finsN1 : non rangée, sans clé, null avec raison
  assert.match(finsN1(null, 2030).raison('430'), /plaquette de l’an dernier non rangée/);
  assert.match(finsN1({ page: 'x', page_2033a: null }, 2030).raison('430'), /page 2033-C de l’an dernier non rangée/);
  assert.match(finsN1({ page_2033c: null, raison_2033c: 'sans repère' }, 2030).raison('430'), /sans repère/);
});

test('AOUV-4 : liasse : cases début égales à la fin N-1 et au FEC = ouverture-n-1 ; augmentations, diminutions et fin inchangées', () => {
  const r = run(PREC()), avant = run(undefined);
  for (const k of ['430', '520', '490', '570']) { assert.equal(cas(r, k).statut, 'ouverture-n-1', k); assert.equal(cas(r, k).causes.at(-1).source, SOURCE_OUVERTURE_N1); /* lot A22d : après la raison tirée des écritures */ }
  assert.deepEqual(cas(r, '430').ouverture_n1, { fin_n1: 1000, ouverture_fec: 1000, ecart_n1_euros: 0, ecart_fec_euros: 0 });
  assert.equal(cas(r, '430').cabinet, 1000); assert.equal(cas(r, '430').juge, 1000);
  assert.equal(cas(r, '400').statut, 'ouverture-n-1', 'lot A22a : sans écriture = 0 du cabinet seul ; fin N-1 égale (0) = ouverture-n-1, jamais prouvée');
  // seules les cases début bougent ; compteurs recomptés
  for (const x of r.cases) {
    const y = cas(avant, x.case);
    if (x.statut !== y.statut) assert.ok(x.formulaire === '2033-C' && DEBUTS_2033C.includes(x.case), x.case);
    assert.equal(x.cabinet, y.cabinet); assert.equal(x.juge, y.juge);
  }
  assert.equal(cas(avant, '430').statut, 'a-prouver'); assert.match(txt(cas(avant, '430')), /plaquette de l’an dernier non rangée/);
  assert.equal(Object.values(r.compte).reduce((a, b) => a + b, 0), r.cases.length); assert.equal(r.compte['ouverture-n-1'], 19); // lot A22a : 4 + 15 cases début sans écriture (0 du cabinet seul) égales à la fin N-1 lue (0)
  // lot A22b : à l'assemblage, une case début au montant non nul est « a-prouver », l'ancien statut gardé à côté ; compteurs refaits sur les cases
  const f = fusionnerLiasse({ cases: [{ formulaire: '2033-B', case: '999', cabinet: 0, juge: 0, statut: 'prouvee', causes: [] }], compte: { prouvee: 1 } }, r, { ok: false });
  const debuts = f.cases.filter((/** @type {any} */ x) => x.statut_detail === 'ouverture-n-1');
  assert.equal(debuts.length + f.compte['ouverture-n-1'], 19); assert.ok(debuts.length > 0 && debuts.every((/** @type {any} */ x) => x.statut === 'a-prouver' && x.juge !== 0));
  assert.equal(f.compte.prouvee, 1 + r.compte.prouvee);
});

test('AOUV-5 : case début ≠ fin N-1 = controle-different avec l\'écart ; total jamais meilleur que la pire rangée', () => {
  // N-1 : 520 fin 1 950 et 560 fin 50 (total 576 = 2 000 égal au 570 de l'exercice) ; exercice : 520 début 2 000, 560 début 0
  const prec = PREC({ page_2033c: page2033C(valeurs({ 430: 1000 }, { 520: 1950, 560: 50 })) }); // inventé
  const r = run(prec);
  const c520 = cas(r, '520');
  assert.equal(c520.statut, 'controle-different'); assert.equal(c520.ouverture_n1.ecart_n1_euros, 50); assert.equal(c520.cabinet, 2000, 'valeur du cabinet gardée');
  assert.match(txt(c520), /écart 50 €/);
  assert.equal(cas(r, '560').statut, 'controle-different', 'déjà prouvée mais fin N-1 différente');
  assert.equal(cas(r, '570').ouverture_n1.ecart_n1_euros, 0, 'total égal');
  assert.equal(cas(r, '570').statut, 'controle-different', 'jamais meilleur que la pire rangée');
  assert.equal(cas(r, '490').statut, 'ouverture-n-1');
});

test('AOUV-6 : début égal à N-1 mais ≠ ouverture du FEC : jamais ouverture-n-1 ; compte 20-28 hors rangée : aucune ; FEC sans ouverture : a-prouver', () => {
  const pageN = page2033C(valeurs({ 430: 1100, 520: 2000 }, { 520: 3000 })); // inventé
  const prec = PREC({ page_2033c: page2033C(valeurs({ 430: 1100 }, { 520: 2000 })) }); // inventé
  const r = run(prec, { pageN });
  assert.notEqual(cas(r, '430').statut, 'ouverture-n-1'); assert.equal(cas(r, '430').ouverture_n1.ecart_fec_euros, 100);
  assert.match(txt(cas(r, '430')), /ouverture des comptes de la rangée au FEC de l’exercice \(écart 100 €\)/);
  const hors = run(PREC(), { fec: [...FEC, E('216000', 1000, 0)] }); // inventé
  assert.ok(!hors.cases.some((/** @type {any} */ x) => x.statut === 'ouverture-n-1'));
  assert.match(txt(cas(hors, '430')), /hors rangée/);
  const sansAN = run(PREC(), { fec: FEC.filter((x) => x.journal !== 'AN') });
  assert.ok(!sansAN.cases.some((/** @type {any} */ x) => x.statut === 'ouverture-n-1'));
  assert.equal(cas(sansAN, '520').statut, 'correspondance-a-verifier', 'juge lu ≠ FEC sans ouverture (prioritaire)'); assert.match(txt(cas(sansAN, '520')), /sans à-nouveaux/);
});

test('AOUV-7 : page N-1 absente, non rangée, sans repère, autre exercice, rangée incohérente = a-prouver avec la raison', () => {
  const r = (/** @type {any} */ p) => cas(run(p), '430');
  assert.match(txt(r({ sha256: 'x', page: p39('31/12/2029'), page_2033a: null })), /page 2033-C de l’an dernier non rangée/);
  assert.match(txt(r(PREC({ page_2033c: null, raison_2033c: 'page 2033-C absente de la plaquette de l’an dernier ou sans son repère' }))), /absente/);
  assert.match(txt(r(PREC({ page_2033c: page2033C(valeurs({ 430: 1000 }), { repere: false }) }))), /repère/);
  assert.match(txt(r(PREC({ page: p39('31/12/2028') }))), /autre exercice/);
  const inc = run(PREC({ page_2033c: page2033C(valeurs({ 430: 1000 }, { 520: 2000 }, { 430: 900 })) })); // inventé
  assert.equal(cas(inc, '430').statut, 'a-prouver'); assert.match(txt(cas(inc, '430')), /incohérente/);
  assert.equal(cas(inc, '490').statut, 'controle-different', '490 (1 000) ≠ 496 lu (900), et jamais meilleur que 430 a-prouver'); assert.equal(cas(inc, '520').statut, 'ouverture-n-1');
  for (const p of [null, PREC({ page_2033c: null })]) assert.equal(cas(run(p), '430').statut, 'a-prouver');
  assert.equal(cas(run(null), '400').statut, 'a-prouver', 'lot A22a : sans écriture = 0 du cabinet seul ; fin N-1 non lue = a-prouver');
});

test('AOUV-8 : illisible, juge-a-verifier et correspondance-a-verifier restent prioritaires', () => {
  const pageN = PAGE_N.replace(/ 430   1 000/, ' 430   x9');
  assert.equal(cas(run(PREC(), { pageN }), '430').statut, 'illisible');
  const sansAcc = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b: B(), pages: { '2033-C': PAGE_N }, prec39c: null, accuseOk: false, precN1: PREC() });
  assert.equal(cas(sansAcc, '430').statut, 'juge-a-verifier');
});

test('AOUV-9 : rangement de la plaquette de l\'an dernier : page_2033c rangée (ou null avec raison) ; « deja » exige la clé', async () => {
  const octets = Buffer.from('%PDF fictif N-1'), sha = createHash('sha256').update(octets).digest('hex');
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async () => ({ ok: true, status: 200, arrayBuffer: async () => octets }));
  try {
    const d = depotMemoire([]), cle = 'base-juge-liasse-prec:2025';
    d.etat.set(cle, { sha256: sha, page: page39C({}), page_2033a: null }); // rangement d'avant ce lot
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'precedente')).deja, false, 'relue une fois');
    const pageC = page2033C(valeurs({ 430: 1000 })); // inventé
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: sha, page: page39C({}), pages: { '2033-C': pageC } }, d, 'precedente')).rangee, true);
    assert.equal(d.etat.get(cle).page_2033c, pageC); assert.equal(d.etat.get(cle).page_2033a, null);
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'precedente')).deja, true);
    await rangerJugeLiasse('j', 2025, { octetsSha: sha, page: page39C({}), pages: { '2033-C': 'sans repère' } }, d, 'precedente');
    assert.equal(d.etat.get(cle).page_2033c, null); assert.match(d.etat.get(cle).raison_2033c, /repère/);
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'precedente')).deja, true);
  } finally { globalThis.fetch = avant; }
});

test('AOUV-10 : robot et serveur branchés (page 2033-C de l\'an dernier envoyée, passée à liasse-entiere sans ligne en plus)', () => {
  const robot = readFileSync('compta/preuves/classement.mjs', 'utf8');
  assert.match(robot, /doc === 'precedente'\)[^\n]*pageDe\(pp, '2033-C'\)/);
  const base = readFileSync('api/_compta_base.js', 'utf8');
  assert.match(base, /liasseEntiere\(\{[^\n]*precN1: jp\b/);
  assert.ok(base.split('\n').length <= 700);
  const outils = readFileSync('api/_outils_notes.js', 'utf8');
  assert.match(outils, /'ouverture-n-1'/);
  const juge = readFileSync('api/_compta_liasse_juge.js', 'utf8');
  assert.match(juge, /'page_2033c' in deja/);
  for (const f of ['compta/preuves/ouverture-n-1.js', 'compta/preuves/liasse-entiere.js', 'api/_compta_liasse_juge.js']) assert.ok(readFileSync(f, 'utf8').split('\n').length <= 700, f);
});
