// Lot 34 (21/12/2026, référence unique /mnt/project-files/refaire-zero/REFERENCE.md, règle 4 et 5) : une case du bilan (2033-A), du
// tableau des immobilisations (2033-C) ou des provisions (2033-D) qu'aucune écriture de l'exercice ni aucun à-nouveau ne touche est
// prouvée à 0 (bilan d'ouverture = bilan de l'an dernier déposé, PCG art. 112-2) quand le cabinet et le juge lu disent 0.
// Données fictives (aucun montant réel : dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { liasseEntiere, sansEcriture } from '../compta/preuves/liasse-entiere.js';
import { liasse2033B } from '../compta/preuves/liasse.js';
import { page2033A } from './aide-liasse.js';
const CFG = createRequire(import.meta.url)('../config/liasse_is.json');

const E = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD', date = '2030-06-30') => ({ compte, debit, credit, journal, date, libelle_compte: compte });
const FEC = [E('706000', 0, 100000), E('606000', 50000, 0), E('681100', 40000, 0), E('281300', 0, 40000), E('108000', 10000, 0), E('164000', 0, 20000),
  E('213000', 100000, 0, 'AN', '2030-01-01'), E('281300', 0, 20000, 'AN', '2030-01-01'), E('164000', 0, 50000, 'AN', '2030-01-01'), E('108000', 0, 30000, 'AN', '2030-01-01')];
const b = liasse2033B({ an: 2030, fec: FEC, ecarts: { comptes: [], ecarts: [] }, verdicts: [], lignes: [], pieces: [], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: CFG.resultat, fiscal: null });
const A1 = page2033A({ brut: '1 000', amort: '600', net: '400', capital: '200', resultat: '100', total1: '300', emprunts: '700', fourn: '', total3: '700', total: '1 000', plusUnAn: '', acquis: '' });
const run = (/** @type {any} */ fec = FEC, accuseOk = true) => liasseEntiere({ an: 2030, fec, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A1 }, prec39c: null, accuseOk }).cases;
// lot A22a : une case « sans écriture » n'est plus prouvée : « lu-cabinet » avec la cause du FEC seul (le 0 du cabinet ne suffit pas)
// (colonne début de la 2033-C : le statut vient ensuite du contrôle d'ouverture du lot AOUV, « a-prouver » sans N-1 lue)
const zero = (/** @type {any} */ x) => !!x && x.statut !== 'prouvee' && (x.formulaire === '2033-C' || x.statut === 'lu-cabinet') && x.causes.some((/** @type {any} */ c) => /cabinet seulement \(aucune écriture/.test(String(c.cause)));
const cas = (/** @type {any[]} */ r, /** @type {string} */ k) => r.find((x) => x.case === k);

test('sansEcriture : un compte du préfixe avec une écriture (même un à-nouveau) touche la case', () => {
  const c = { '213000': { debit: 1, credit: 0 }, '164000': { debit: 0, credit: 0 } };
  assert.equal(sansEcriture(c, ['21']), false);
  assert.equal(sansEcriture(c, ['16']), true, 'compte présent sans aucune écriture');
  assert.equal(sansEcriture(c, ['26', '27']), true);
});

test('51i : un compte qui n’a que des à-nouveaux (aucune écriture de l’exercice) touche sa case', () => {
  assert.equal(sansEcriture(/** @type {any} */ ({ '261000': { debit: 5, credit: 0, lignes: 1, ouverture: { debit: 5, credit: 0 } } }), ['26']), false);
  const r = run([...FEC, E('261000', 500, 0, 'AN', '2030-01-01'), E('261000', 0, 500, 'AN', '2030-01-01')]);
  assert.ok(zero(cas(run(), '040')), 'sans à-nouveau : case sans écriture');
  assert.equal(cas(r, '040').statut, 'a-prouver', 'avec des à-nouveaux, même soldés : case touchée');
});

test('2033-A : case sans écriture, 0 au cabinet et au juge = prouvée ; case touchée = à prouver ; total prouvé seulement si toutes ses composantes le sont', () => {
  const r = run();
  assert.ok(zero(cas(r, '040'))); assert.match(cas(r, '040').causes[0].cause, /112-2/);
  assert.ok(zero(cas(r, '042')));
  assert.ok(zero(cas(r, '166')), 'fournisseurs : aucun compte 40');
  assert.equal(cas(r, '028').statut, 'a-prouver', 'compte 213 avec à-nouveau');
  assert.equal(cas(r, '156').statut, 'a-prouver', 'emprunts touchés');
  assert.equal(cas(r, '120').statut, 'a-prouver', 'compte 108 touché');
  assert.ok(!zero(cas(r, '136')), 'le résultat n’est jamais une case sans écriture');
  assert.ok(!zero(cas(r, '096')), 'composantes 050 à 080 non imprimées sur la page : non lues');
  const rangs = ['050 052', '060 062', '064 066', '068 070', '072 074', '092 094', '080 082'].map((x) => `${''.padEnd(70)}${x.replace(' ', '   ')}`).join('\n');
  const A2 = A1.replace(/^(.*040\s+042.*)$/m, `$1\n${rangs}`);
  const r2 = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A2 }, prec39c: null, accuseOk: true }).cases;
  assert.ok(zero(cas(r2, '096')), 'actif circulant : toutes les composantes lues à 0, aucune touchée');
  assert.equal(cas(r, '044').statut, 'a-prouver', 'total avec une composante touchée');
});

test('2033-A : une écriture sur un compte de la case la rend à prouver, même soldée à 0', () => {
  const r = run([...FEC, E('401000', 500, 0), E('401000', 0, 500)]);
  assert.equal(cas(r, '166').statut, 'a-prouver');
  assert.ok(!zero(cas(r, '072')), 'préfixe 40 aussi dans les règles de 072');
});

test('2033-A : sans accusé de dépôt lu, une case sans écriture reste « juge à vérifier »', () => {
  assert.equal(cas(run(FEC, false), '040').statut, 'juge-a-verifier');
});

test('2033-C et 2033-D : rangée sans écriture = prouvée ; rangée touchée = lu-cabinet ; page non lue = illisible', () => {
  const r = run();
  // pages 2033-C et 2033-D non fournies : juge illisible gagne toujours
  assert.equal(cas(r, '400').statut, 'illisible'); assert.equal(cas(r, '600').statut, 'illisible');
  const pages = { '2033-A': A1, '2033-C': '', '2033-D': '' };
  const r2 = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages, prec39c: null, accuseOk: true }).cases;
  for (const k of ['400', '430', '600', '490']) assert.ok(!zero(cas(r2, k)), `${k} : page vide = rangée non lue, jamais prouvée`);
});

test('relecture lot 34 : le résultat (136) rend ses totaux (142, 180) jamais prouvés « sans écriture », même avec un résultat nul', () => {
  const P0 = page2033A({ brut: '', amort: '', net: '', capital: '', resultat: '', total1: '', emprunts: '', fourn: '', total3: '', total: '', plusUnAn: '', acquis: '' });
  const r = liasseEntiere({ an: 2030, fec: [E('606000', 10000, 0), E('706000', 0, 10000)], journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': P0 }, prec39c: null, accuseOk: true }).cases;
  assert.equal(cas(r, '142').juge, 0, 'page à 0 lue');
  for (const k of ['136', '142', '180']) assert.ok(!zero(cas(r, k)), k);
  assert.ok(zero(cas(r, '166')), 'une case vraiment sans écriture reste prouvée');
});

test('relecture lot 34 : un compte de bilan sans case au FEC empêche toute preuve à 0 sur la 2033-A', () => {
  const r = run([...FEC, E('259000', 100, 0), E('108000', 0, 100)]);
  assert.ok(!r.some((x) => x.formulaire === '2033-A' && zero(x)), r.filter((x) => zero(x)).map((x) => x.case).join(','));
});

test('relecture lot 34 : passif avec une colonne N-1 lue différente de 0 = pas prouvé', () => {
  const lignes = A1.split('\n'), i = lignes.findIndex((l) => /Fournisseurs/.test(l));
  lignes[i] = lignes[i].trimEnd() + '7'.padStart(65);
  const r = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': lignes.join('\n') }, prec39c: null, accuseOk: true }).cases;
  assert.ok(!zero(cas(r, '166')));
});

test('relecture lot 34 : juge lu différent de 0 sur une case sans écriture = correspondance à vérifier, pas prouvée', () => {
  const r = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': page2033A({ brut: '1 000', amort: '600', net: '400', capital: '200', resultat: '100', total1: '300', emprunts: '700', fourn: '9', total3: '709', total: '1 009', plusUnAn: '', acquis: '' }) }, prec39c: null, accuseOk: true }).cases;
  assert.equal(cas(r, '166').statut, 'correspondance-a-verifier');
});

test('relecture 2 : actif dont la rangée lue porte un net N-1 ≠ 0 = pas prouvé (ouverture lue, pas déduite)', () => {
  const r = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A1.replace(/^(.*040\s+042).*$/m, '$1   0   5 000') }, prec39c: null, accuseOk: true }).cases;
  assert.ok(!zero(cas(r, '040'))); assert.ok(!zero(cas(r, '042')));
  assert.ok(zero(run().find((x) => x.case === '040')), 'témoin : rangée sans montant');
});

test('relecture 2 : une ligne et sa contre-passation négative touchent la case', () => {
  assert.ok(!zero(cas(run([...FEC, E('401000', 50000, 0), E('401000', -50000, 0)]), '166')));
});

test('relecture 2 : FEC sans ligne de l’exercice ou ligne hors centimes entiers = aucune case prouvée « sans écriture »', () => {
  for (const fec of [[], FEC.map((l) => ({ ...l, date: '2029-06-30' })), [...FEC, E('623000', 12.5, 0)]]) {
    assert.ok(!run(fec).some((x) => zero(x)));
  }
});

test('relecture 2 : 2033-C et 2033-D lues à 0 avec accusé : rangée sans écriture prouvée, rangée touchée non, totaux non', async () => {
  const { RANGEES_2033C, RANGEES_2033D } = await import('../compta/preuves/liasse-pages.js');
  const page = (/** @type {string[][]} */ rg) => rg.map((q) => `     ${q.join('      ')}`).join('\n');
  const r = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A1, '2033-C': page(RANGEES_2033C), '2033-D': page(RANGEES_2033D) }, prec39c: null, accuseOk: true }).cases;
  const C = (/** @type {string} */ k) => r.find((x) => x.formulaire === '2033-C' && x.case === k), D = (/** @type {string} */ k) => r.find((x) => x.formulaire === '2033-D' && x.case === k);
  assert.equal(C('400').juge, 0, 'page 2033-C lue');
  assert.ok(zero(C('400')));
  assert.ok(['430', '490'].every((k) => !zero(C(k))), 'rangée 213 touchée et total');
  assert.equal(D('600').juge, 0); assert.ok(zero(D('600')));
});

test('relecture 3 : compte sans rangée 2033-C (216, 2816) ou compte de bilan sans case soldé à 0 (25) = pas de preuve', async () => {
  const { RANGEES_2033C, RANGEES_2033D } = await import('../compta/preuves/liasse-pages.js');
  const page = (/** @type {string[][]} */ rg) => rg.map((q) => `     ${q.join('      ')}`).join('\n');
  const pages = { '2033-A': A1, '2033-C': page(RANGEES_2033C), '2033-D': page(RANGEES_2033D) };
  const go = (/** @type {any[]} */ plus) => liasseEntiere({ an: 2030, fec: [...FEC, ...plus], journauxOuverture: ['AN'], regles: CFG, b, pages, prec39c: null, accuseOk: true }).cases;
  const C = (/** @type {any[]} */ r, /** @type {string} */ k) => r.find((x) => x.formulaire === '2033-C' && x.case === k);
  assert.ok(zero(C(go([]), '400')), 'témoin');
  for (const k of ['490', '496', '570', '576']) {
    assert.ok(!zero(C(go([E('216000', 100000, 0), E('108000', 0, 100000)]), k)), `216 ${k}`);
    assert.ok(!zero(C(go([E('281600', 0, 5000), E('681100', 5000, 0)]), k)), `2816 ${k}`);
  }
  for (const plus of [[E('216000', 100000, 0), E('108000', 0, 100000)], [E('281600', 0, 5000), E('681100', 5000, 0)]]) {
    assert.ok(!go(plus).some((x) => x.formulaire === '2033-C' && zero(x)), `rangées 2033-C ${plus[0].compte}`);
  }
  assert.ok(!go([{ ...E('401000', 100, 0), compte: 'F401' }]).some((x) => zero(x)), 'compte mal formé');
  const r25 = go([E('251000', 1000, 0), E('251000', 0, 1000)]);
  assert.ok(!r25.some((x) => zero(x)), '25 soldé');
});

test('relecture 3 : une ligne du FEC hors de l’année civile (exercice décalé) = aucune preuve « sans écriture »', () => {
  assert.ok(!run([...FEC, E('623000', 100, 0, 'OD', '2029-12-31')]).some((x) => zero(x)));
});

test('relecture 5 : un montant seul en bout de rangée (actif ou 2033-C) empêche la preuve de toute la rangée', async () => {
  const r = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A1.replace(/^(.*040\s+042).*$/m, '$1' + '5 000'.padStart(60)) }, prec39c: null, accuseOk: true }).cases;
  assert.ok(!zero(cas(r, '040')));
  const { RANGEES_2033C, RANGEES_2033D } = await import('../compta/preuves/liasse-pages.js');
  const page = (/** @type {string[][]} */ rg) => rg.map((q) => `     ${q.join('      ')}${q[0] === '400' ? '      0      5 000' : ''}`).join('\n');
  const rc = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A1, '2033-C': page(RANGEES_2033C), '2033-D': page(RANGEES_2033D) }, prec39c: null, accuseOk: true }).cases;
  assert.ok(['400', '402', '404', '406'].every((k) => !zero(rc.find((x) => x.formulaire === '2033-C' && x.case === k))));
  assert.ok(zero(rc.find((x) => x.formulaire === '2033-C' && x.case === '410')), 'témoin : autre rangée');
});

test('relecture 6 : compte au solde que les règles ne classent pas (58 créditeur) = aucune preuve, erreur rendue', () => {
  const res = liasseEntiere({ an: 2030, fec: [...FEC, E('580000', 0, 500), E('164000', 500, 0)], journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A1 }, prec39c: null, accuseOk: true });
  assert.ok(res.erreurs.length > 0, 'erreur de classement rendue');
  assert.ok(!res.cases.some((x) => zero(x)));
});

test('lot A22a : plus aucune case 2033-A, 2033-C ou 2033-D « prouvee » sur le seul FEC (les « !zero » ci-dessus ne peuvent donc pas passer par une case prouvée)', async () => {
  const { RANGEES_2033C, RANGEES_2033D } = await import('../compta/preuves/liasse-pages.js');
  const page = (/** @type {string[][]} */ rg) => rg.map((q) => `     ${q.join('      ')}`).join('\n');
  for (const r of [run(), liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A1, '2033-C': page(RANGEES_2033C), '2033-D': page(RANGEES_2033D) }, prec39c: null, accuseOk: true }).cases]) {
    assert.ok(!r.some((x) => ['2033-A', '2033-C', '2033-D'].includes(x.formulaire) && x.statut === 'prouvee'), r.filter((x) => x.statut === 'prouvee').map((x) => x.case).join(','));
  }
});
