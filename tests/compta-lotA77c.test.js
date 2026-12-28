// Lot A77c (action 77, 23/12/2026) : écritures de fin d'année du journal LMNP, reprises des modules qui les calculent, jamais recalculées.
// Écrit avant le code ; un test au moins par cas de docs/lancements/LOT-A77c.json. Chiffres, biens et comptes rendus inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ecrituresFinAnnee, VERSION_FIN_ANNEE } from '../compta/preuves/journal-fin-annee.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { dotationsJours } from '../compta/preuves/dotations-jours.js';
import { interetsCourus } from '../compta/preuves/interets-courus.js';
import { sejoursARecevoir } from '../compta/preuves/sejours-a-recevoir.js';
// lot A77-b11 : tous les comptes 21 du plan ouverts à l'à-nouveau (les dotations de ces essais ont leur immobilisation au journal)
const IMM = (() => { const P = createRequire(import.meta.url)('../config/plan-comptable-lmnp.json'); const cs = Object.values(P.immobilisations).filter((c) => c && typeof c === 'object').flatMap((c) => Object.values(c)).filter((x) => x && x.compte).map((x) => String(x.compte)); return { achatsEcrits: new Map(), ouvertures: new Set(cs), ouverturesLues: true }; })();
const PLAN = createRequire(import.meta.url)('../config/plan-comptable-lmnp.json');
const bienDu = (compte) => Object.values(PLAN.immobilisations).flatMap((c) => Object.entries(c)).find(([, x]) => x.compte === compte)?.[0] ?? 'b1';

// dotations : lignes du module d'origine (dotations-jours.js)
const D = (x = {}) => ({ numero: 'A1', compte: '213100', bien: bienDu(x.compte || '213100'), designation: 'Zorglub', dotation: 10000, statut: 'egal-cabinet', raisons: [], ...x });
const somme = (l) => l.reduce((s, x) => (s === null || x.dotation === null ? null : s + x.dotation), 0);
const dot = (lignes, x = {}) => { const de = (s) => somme(lignes.filter((l) => l.statut === s)); return { an: 2031, raisons: [], lignes, anomalies: [], sommes: { prouve: de('prouvee'), egal_cabinet: de('egal-cabinet'), a_prouver: de('a-prouver'), total: somme(lignes) }, ...x }; };
// écritures reprises (regularisation.js)
const J = (compte, debit, credit, x = {}) => ({ compte, debit, credit, statut: 'a-prouver', raison: 'prorata-source-non-lue', ...x });
const O = (source, lignes, x = {}) => ({ journal: 'OD', date: '2031-12-31', piece: source, lib: 'inventé', source, lignes, ...x });
const oi = (s, m, x = {}) => O(`regul-1648-${s}`, [J('164800', 0, m), J('661100', m, 0)], x);
const os = (s, net, com, x = {}) => O(`regul-418-${s}`, [J('418100', net, 0), ...(com ? [J('622000', com, 0)] : []), J('706000', 0, net + com)], x);
const int = (od, x = {}) => ({ an: 2031, od, total_lu: od.reduce((s, o) => s + (o.lignes?.[0]?.credit ?? 0), 0), complet: true, statut: 'a-prouver', ...x });
const sej = (od, x = {}) => ({ an: 2031, od, total_lu: od.reduce((s, o) => s + o.lignes[0].debit, 0), complet: true, statut: 'a-prouver', causes: [], en_transit: [], ...x });
const av = (retenues = [], x = {}) => ({ an: 2031, retenues, a_part: [], total: retenues.reduce((s, r) => s + r.avance, 0), ...x });
const F = (x = {}) => ecrituresFinAnnee({ an: 2031, dotations: dot([]), interetsCourus: int([]), sejours: sej([]), chargesAvance: av(), biensQuotePart: ['mixte'], acquisitionsLues: true, immobilisations: IMM, ...x });
const fam = (r, f) => { const l = r.familles.filter((x) => x.famille === f); assert.equal(l.length, 1, f); return l[0]; };
const dits = (r, f) => r.ecartees.filter((x) => x.famille === f).map((x) => `${x.source} : ${x.raison}`).join(' | ');
const montants = (r) => r.od.map((o) => [o.source, ...o.lignes.map((l) => [l.compte, l.debit, l.credit])]);

test('dotation : débit 681120, crédit du compte 28 du plan, au 31 décembre, montant du module d\'origine jamais celui du cabinet', () => {
  const r = F({ dotations: dot([D({ cabinet: 9000 }), D({ numero: 'A2', compte: '218410', dotation: 333 })]) });
  assert.equal(r.version, VERSION_FIN_ANNEE);
  assert.deepEqual(montants(r), [['dotation-2031-A1', [PLAN.dotations.compte, 10000, 0], ['281310', 0, 10000]], ['dotation-2031-A2', ['681120', 333, 0], ['281841', 0, 333]]]);
  assert.ok(r.od.every((o) => o.date === '2031-12-31' && o.journal === 'OD' && o.piece));
  const f = fam(r, 'dotations'); assert.deepEqual([f.etat, f.total, f.ecrit, f.ecarte], ['complete', 10333, 10333, 0]);
});

test('dotation prouvée seulement si « prouvee » sans raison ; reprise du cabinet ou à prouver : à prouver avec sa raison', () => {
  const r = F({ dotations: dot([D({ statut: 'prouvee' }), D({ numero: 'A2' }), D({ numero: 'A3', statut: 'a-prouver', raisons: ['duree-non-sourcee', 'raison-inconnue'] }), D({ numero: 'A4', statut: 'prouvee', raisons: ['achat-non-prouve'] })]) });
  const st = r.od.map((o) => o.lignes.map((l) => l.statut)); assert.deepEqual(st, [['prouve', 'prouve'], ['a-prouver', 'a-prouver'], ['a-prouver', 'a-prouver'], ['a-prouver', 'a-prouver']]);
  assert.equal(r.od[0].lignes[0].raison, null);
  assert.equal(r.od[1].lignes[1].raison, 'base reprise du cabinet, non prouvée par ses pièces');
  assert.match(r.od[2].lignes[0].raison, /durée d'amortissement sans source lue.*raison-inconnue/); assert.match(r.od[3].lignes[0].raison, /achat relié mais pas prouvé/);
  assert.equal(r.od[1].statut, 'a-prouver'); assert.equal(r.od[0].statut, 'prouve');
});

test('dotation sans montant : rien d\'écrit pour elle, listée, famille incomplète, les autres écrites si les sommes par statut sont justes', () => {
  const l = [D(), D({ numero: 'A2', dotation: null, statut: 'a-prouver', raisons: ['ligne-illisible'] })], r = F({ dotations: dot(l) });
  assert.deepEqual(r.od.map((o) => o.source), ['dotation-2031-A1']); assert.match(dits(r, 'dotations'), /A2 : valeur, durée/);
  const f = fam(r, 'dotations'); assert.deepEqual([f.etat, f.total, f.ecrit], ['incomplete', null, 10000]);
  const faux = F({ dotations: dot(l, { sommes: { prouve: 0, egal_cabinet: 9999, a_prouver: null, total: null } }) });
  assert.deepEqual([faux.od, fam(faux, 'dotations').etat], [[], 'refusee']);
  const nul = F({ dotations: dot([D()], { sommes: { prouve: 0, egal_cabinet: 10000, a_prouver: 0, total: null } }) });
  assert.equal(fam(nul, 'dotations').etat, 'refusee', 'total absent sans ligne sans montant');
  const sansNumero = F({ dotations: dot([D(), D({ numero: null, dotation: null, statut: 'a-prouver', raisons: ['numero-absent-ou-double'] })]) });
  assert.equal(sansNumero.od.length, 1); assert.equal(sansNumero.ecartees.length, 1);
});

test('dotation à zéro : aucune écriture, comptée, famille complète ; avec une raison : listée', () => {
  const r = F({ dotations: dot([D({ dotation: 0 })]) }), f = fam(r, 'dotations');
  assert.deepEqual([r.od, f.etat, f.zeros, f.total, r.ecartees], [[], 'complete', 1, 0, []]);
  const x = F({ dotations: dot([D({ dotation: 0, statut: 'a-prouver', raisons: ['ecart-inexplique'] })]) });
  assert.equal(x.od.length, 0); assert.match(dits(x, 'dotations'), /écart avec le cabinet/); assert.equal(fam(x, 'dotations').etat, 'incomplete');
});

test('achat sans ligne ou ligne sans achat : anomalies comptées, famille incomplète ; acquisitions non lues : dit', () => {
  const r = F({ dotations: dot([D()], { anomalies: [{ raison: 'achat-sans-ligne', cle: 'f9', compte: '218400' }] }) }), f = fam(r, 'dotations');
  assert.equal(f.etat, 'incomplete'); assert.match(f.raisons.join(' ; '), /achat au grand livre sans ligne/); assert.equal(r.od.length, 1);
  for (const acquisitionsLues of [undefined, false, 'oui']) {
    const y = fam(F({ dotations: dot([D()]), acquisitionsLues }), 'dotations');
    assert.equal(y.etat, 'incomplete'); assert.ok(y.raisons.includes('achats de l\'exercice non comparés au tableau'));
  }
  assert.equal(fam(F({ dotations: dot([D()], { anomalies: undefined }) }), 'dotations').etat, 'incomplete');
});

test('terrain ou compte absent du plan : aucune dotation écrite, listée, montant écarté affiché, les autres restent', () => {
  const r = F({ dotations: dot([D(), D({ numero: 'T1', compte: '211100', dotation: 50 }), D({ numero: 'X1', compte: '215000', dotation: 7 }), D({ numero: 'X2', compte: null, dotation: 1 })]) }), f = fam(r, 'dotations');
  assert.deepEqual(r.od.map((o) => o.source), ['dotation-2031-A1']); assert.deepEqual([f.etat, f.total, f.ecrit, f.ecarte], ['incomplete', 10058, 10000, 58]);
  assert.match(dits(r, 'dotations'), /T1 : compte sans amortissement/); assert.equal(r.ecartees.length, 3);
});

test('bien à quote-part non prouvée : dotation à prouver, part privée à répartir ; liste non fournie ou bien non lu : aucune prouvée', () => {
  const p = (x, o) => F({ dotations: dot([D({ statut: 'prouvee', ...x })]), ...o }).od[0].lignes[0];
  assert.deepEqual([p({ bien: 'Mixte' }).statut, p({ bien: 'Mixte' }).raison], ['a-prouver', 'part privée à répartir ; bien de la ligne différent de celui de son compte']);
  const b = bienDu('213100'); assert.deepEqual([p({}, { biensQuotePart: [b.toUpperCase()] }).statut, p({}, { biensQuotePart: [b.toUpperCase()] }).raison], ['a-prouver', 'part privée à répartir']);
  assert.match(p({ bien: 'autre' }, { biensQuotePart: [b] }).raison, /part privée/, 'quote-part vue par le compte de la ligne'); assert.match(p({ bien: 'autre' }, { biensQuotePart: [] }).raison, /différent/);
  assert.equal(p({}, { biensQuotePart: undefined }).statut, 'a-prouver'); assert.equal(p({ bien: null }).statut, 'a-prouver');
  assert.equal(p({}, { biensQuotePart: [] }).statut, 'prouve');
});

test('tableau absent ou d\'un autre exercice : famille absente avec sa raison, jamais complète ni zéro', () => {
  for (const [immos, re] of [[null, /absent ou sans ligne/], [{ au: '2030-12-31', lignes: [{ numero: 'A' }] }, /autre exercice/]]) {
    const r = F({ dotations: dotationsJours({ an: 2031, immos, acquisitions: { acquisitions: [], controle: [] }, misesEnService: [] }) }), f = fam(r, 'dotations');
    assert.deepEqual([f.etat, f.total], ['absente', null]); assert.match(f.raisons.join(), re);
  }
});

test('intérêts courus : écriture reprise telle quelle, 164800 ou 168840 selon l\'exercice', () => {
  const r = F({ interetsCourus: int([oi('p1', 2600), oi('p2', 45)]) }), f = fam(r, 'interets-courus');
  assert.deepEqual(montants(r), [['regul-1648-p1', ['164800', 0, 2600], ['661100', 2600, 0]], ['regul-1648-p2', ['164800', 0, 45], ['661100', 45, 0]]]);
  assert.deepEqual([f.etat, f.total, f.ecrit], ['complete', 2645, 2645]);
  const vieux = (compte) => ecrituresFinAnnee({ an: 2024, interetsCourus: { ...int([]), an: 2024, total_lu: 5, od: [O('regul-1648-v', [J(compte, 0, 5), J('661100', 5, 0)], { date: '2024-12-31' })] } });
  assert.equal(vieux('168840').od.length, 1); assert.equal(vieux('164800').od.length, 0);
});

test('séjours à recevoir : net au 418, commission en charge, brut en produit ; commission nulle : deux lignes', () => {
  const r = F({ sejours: sej([os('s1', 24000, 6000), os('s2', 500, 0)]) });
  assert.deepEqual(montants(r), [['regul-418-s1', ['418100', 24000, 0], ['622620', 6000, 0], ['706000', 0, 30000]], ['regul-418-s2', ['418100', 500, 0], ['706000', 0, 500]]]);
  assert.deepEqual([fam(r, 'sejours-a-recevoir').etat, fam(r, 'sejours-a-recevoir').total], ['complete', 24500]);
});

test('jamais plus prouvé que son origine : une ligne « prouve » d\'un résultat « a-prouver » devient à prouver, avec une raison', () => {
  const l = [J('164800', 0, 9, { statut: 'prouve', raison: null }), J('661100', 9, 0, { statut: 'prouve', raison: null })];
  const r = F({ interetsCourus: int([O('regul-1648-a', l)]) }); assert.ok(r.od[0].lignes.every((x) => x.statut === 'a-prouver' && x.raison.length > 10));
  const p = F({ interetsCourus: int([O('regul-1648-a', l)], { statut: 'prouve' }) }); assert.ok(p.od[0].lignes.every((x) => x.statut === 'prouve' && x.raison === null));
  const moitie = F({ interetsCourus: int([O('regul-1648-a', [l[0], { ...l[1], statut: 'a-prouver', raison: 'prorata-source-non-lue' }])], { statut: 'prouve' }) });
  assert.ok(moitie.od[0].lignes.every((x) => x.statut === 'a-prouver')); assert.doesNotMatch(moitie.od[0].lignes[0].raison, /^prorata-source-non-lue$/, 'raison en clair');
});

test('total du module incomplet : écritures connues écrites, famille incomplète', () => {
  const r = F({ interetsCourus: int([oi('p1', 2600)], { complet: false }), sejours: sej([os('s1', 10, 0)], { complet: undefined }) });
  assert.equal(r.od.length, 2); assert.equal(fam(r, 'interets-courus').etat, 'incomplete'); assert.equal(fam(r, 'sejours-a-recevoir').etat, 'incomplete');
});

test('somme différente du total, ou total absent avec des écritures : famille refusée en entier, chaque écriture listée', () => {
  for (const total_lu of [2601, null, undefined, '2600']) {
    const r = F({ interetsCourus: int([oi('p1', 2600)], { total_lu }), sejours: sej([os('s1', 10, 0)]) });
    assert.deepEqual(r.od.map((o) => o.source), ['regul-418-s1']); assert.equal(fam(r, 'interets-courus').etat, 'refusee'); assert.match(dits(r, 'interets-courus'), /p1 : total différent/);
  }
  const d = dot([D()]); d.sommes.total = 9; assert.deepEqual([F({ dotations: d }).od, fam(F({ dotations: d }), 'dotations').etat], [[], 'refusee']);
  const s = dot([D()]); s.sommes.prouve = 10000; s.sommes.egal_cabinet = 0; assert.equal(fam(F({ dotations: s }), 'dotations').etat, 'refusee', 'somme prouvée fausse');
});

test('charge payée d\'avance : jamais écrite sans compte de charge, chaque pièce listée, pièces à part comprises ; toujours incomplète', () => {
  const r = F({ chargesAvance: av([{ cle: 'k1', avance: 700 }], { a_part: [{ cle: 'k2', raisons: ['période absente', 'double possible'] }] }) }), f = fam(r, 'charges-d-avance');
  assert.equal(r.od.length, 0); assert.deepEqual([f.etat, f.total, f.ecrit, f.ecarte], ['incomplete', 700, 0, 700]);
  assert.match(dits(r, 'charges-d-avance'), /k1 : compte de charge de la pièce non lu/); assert.match(dits(r, 'charges-d-avance'), /k2 : période absente ; double possible/);
  assert.equal(fam(F(), 'charges-d-avance').etat, 'incomplete');
});

test('compte d\'attente, de banque ou hors liste : écriture écartée, les autres restent, écrit + écarté = total', () => {
  for (const c of ['471000', '512010', '580000', '661200', '706000', undefined]) {
    const r = F({ interetsCourus: int([oi('p1', 2600), O('regul-1648-p2', [J('164800', 0, 40), J(c, 40, 0)])]) }), f = fam(r, 'interets-courus');
    assert.deepEqual(r.od.map((o) => o.source), ['regul-1648-p1'], String(c)); assert.deepEqual([f.etat, f.total, f.ecrit, f.ecarte], ['incomplete', 2640, 2600, 40]);
  }
  const s = F({ sejours: sej([O('regul-418-x', [J('418100', 5, 0), J('661100', 0, 5)])]) }); assert.equal(s.od.length, 0); assert.equal(s.ecartees.length, 1);
});

test('écriture déséquilibrée, montant illisible, négatif ou nul, sens inversé, débit et crédit, autre date ou journal : jamais écrite, listée', () => {
  const cas = { desequilibre: [J('164800', 0, 40), J('661100', 41, 0)], inverse: [J('164800', 40, 0), J('661100', 0, 40)], deux: [J('164800', 40, 40), J('661100', 40, 40)], decimal: [J('164800', 0, 40.5), J('661100', 40.5, 0)], // inventé
    negatif: [J('164800', 0, -40), J('661100', -40, 0)], nul: [J('164800', 0, 0), J('661100', 0, 0)], texte: [J('164800', 0, '40'), J('661100', '40', 0)], seule: [J('164800', 0, 40)], vide: [], repete: [J('164800', 0, 20), J('164800', 0, 20), J('661100', 40, 0)] };
  for (const [nom, lignes] of Object.entries(cas)) for (const total_lu of [2600, 2640]) {
    const r = F({ interetsCourus: int([oi('p1', 2600), O('regul-1648-x', lignes)], { total_lu }) });
    assert.ok(!r.od.some((o) => o.source === 'regul-1648-x'), nom); assert.match(dits(r, 'interets-courus'), /regul-1648-x : /, nom); assert.notEqual(fam(r, 'interets-courus').etat, 'complete', nom);
  }
  for (const x of [{ date: '2031-12-30' }, { date: '2032-12-31' }, { date: null }, { journal: 'BQ' }, { source: '' }, { source: 5 }, { lignes: null }]) {
    const r = F({ interetsCourus: int([oi('p1', 2600), oi('x', 40, x.lignes === null ? {} : x)].map((o, i) => (i && x.lignes === null ? { ...o, lignes: null } : o)), { total_lu: x.lignes === null ? 2600 : 2640 }) });
    assert.deepEqual(r.od.map((o) => o.source), ['regul-1648-p1'], JSON.stringify(x)); assert.equal(r.ecartees.length, 1);
  }
});

test('même source deux fois, dans une famille ou entre deux : aucune des deux, les deux listées', () => {
  const r = F({ interetsCourus: int([oi('p1', 5), oi('p1', 6), oi('p2', 7)]) }); assert.deepEqual(r.od.map((o) => o.source), ['regul-1648-p2']); assert.equal(r.ecartees.length, 2); assert.equal(fam(r, 'interets-courus').ecarte, 11);
  const s = F({ interetsCourus: int([oi('p1', 5, { source: 'dotation-2031-A1' })]), dotations: dot([D()]) });
  assert.equal(s.od.length, 0); assert.equal(s.ecartees.length, 2); assert.deepEqual(['dotations', 'interets-courus'].map((f) => fam(s, f).etat), ['incomplete', 'incomplete']);
  const t = F({ interetsCourus: int([oi('p1', 5), oi('p1', 6, { date: '2031-01-01' })]) }); assert.equal(t.od.length, 0, 'double dont une seule est valable');
});

test('résultat d\'un autre exercice : famille refusée en entier', () => {
  const r = F({ interetsCourus: int([oi('p1', 5)], { an: 2030 }), dotations: dot([D()], { an: undefined }), sejours: sej([os('s', 5, 0)], { an: '2031' }), chargesAvance: av([{ cle: 'k', avance: 5 }], { an: 2032 }) });
  assert.deepEqual(r.od, []); assert.deepEqual(r.familles.map((f) => f.etat), ['refusee', 'refusee', 'refusee', 'refusee', 'absente', 'absente', 'refusee', 'refusee']); /* lot A77-b12 : + famille sorties, sans entrée ; lot b9-transit-avance-1 : + 2 familles des séjours */ assert.match(r.familles[0].raisons.join(), /autre exercice/);
});

test('ce que ce lot ne calcule pas est toujours dit, limite 39 C comprise ; la dotation entière est écrite', () => {
  // lot listes-fixes-1 : liste vide ; chaque sujet dit par sa famille ou sa raison (tests/listes-fixes-1.test.js : part privée, gérants 411/487, 487 d'ouverture, échéances de prêt)
  for (const r of [F(), F({ dotations: dot([D()]) })]) { assert.deepEqual(r.non_calculees, []); assert.ok(r.familles.find((f) => f.famille === 'dettes-fournisseurs').raisons.includes('factures-non-parvenues-408-non-calculees'), '408'); assert.ok(r.familles.find((f) => f.famille === 'produits-constates-avance').raisons.includes('avances-locations-directes-non-controlees'), '487 des locations directes'); }
  for (const r of [F(), F({ dotations: dot([D()]) })]) for (const f of ['produits-constates-avance', 'versements-en-transit']) assert.notEqual(fam(r, f).etat, 'complete', `lot b9-transit-avance-1 : ${f} dit par sa famille`);
  for (const r of [F(), F({ dotations: dot([D()]) })]) { assert.ok(!r.non_calculees.some((x) => /sorties de biens/.test(x)), 'lot A77-b12 : sorties dites par leur famille'); assert.notEqual(r.familles.find((f) => f.famille === 'sorties').etat, 'complete'); }
  assert.ok(!('complet' in F()), 'jamais dit complet');
});

test('passe telle quelle dans journalLmnp avec les vrais modules : aucun refus, journal équilibré, mouvements = montants écrits, à-nouveaux exclus', () => {
  const an = 2025, FEC = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
  const n = (c) => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, ' '), E = (d, k, i, crd) => `ECH ${d}   ${[k, i, 0, 0, k + i, crd, 0, crd].map(n).join('     ')}`;
  const texte = [E('05/11/2025', 10000, 3300, 990000), E('05/12/2025', 10000, 3200, 980000), E('05/01/2026', 10000, 3100, 970000)].join('\n');
  const interets = interetsCourus({ an, fec: FEC, journauxOuverture: ['AN'], prets: [{ id: 'a', bien: 'bx' }], tableaux: [{ pret: 'a', lecteur: 'lcl', fichier: 'f' }], lus: { a: { texte, fichier: 'f', sha256: 's' } }, quotesParts: {} });
  const SHA = 'a'.repeat(64), k = (i) => `fait:airbnb:${SHA}:o${i}:airbnb-v2`;
  const airbnb = [[k(1), { date: '2026-01-01', devise: 'EUR', reference: null, champs: { type: 'Payout', verse: 24000 } }],
    [k(2), { date: '2026-01-01', devise: 'EUR', reference: 'H1', champs: { type: 'Réservation', debut: '2025-12-30', fin: '2026-01-01', revenus_bruts: 30000, frais_service: 6000, montant_ligne: 24000 } }]];
  const nuits = { biens: [{ bien: 'bx', plateformes: ['airbnb'], nuits_a_prouver: 0, preuves_annuelles: [{ plateforme: 'airbnb', prouvee: true }], mois: [{ reservations: [{ plateforme: 'airbnb', code: 'H1', arrivee: '2025-12-30', depart: '2026-01-01', douteux: false, sources: [k(1)] }] }] }], a_prouver: [], couverture: { airbnb: { export_le: '2026-12-08', marge: 6 } } };
  const sejours = sejoursARecevoir({ an, fec: FEC, journauxOuverture: ['AN'], nuits, faits: { airbnb: [airbnb], abritel: [] }, lignes: [], banqueComplete: true });
  const dotations = dotationsJours({ an, immos: { au: '2025-12-31', lignes: [{ numero: 'A1', compte: '213100', bien: 'bx', debut: '2020-01-01', valeur: 1000, duree: 10, amortDebut: 500, dotation: 100 }] }, acquisitions: { acquisitions: [], controle: [] }, misesEnService: [] });
  const r = ecrituresFinAnnee({ an, dotations, interetsCourus: interets, sejours, chargesAvance: null, biensQuotePart: [], acquisitionsLues: true, immobilisations: IMM });
  assert.equal(r.od.length, 3, JSON.stringify(r)); assert.deepEqual(['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance'].map((f) => fam(r, f).etat), ['complete', 'complete', 'complete', 'absente']);
  assert.deepEqual(['interets-courus', 'sejours-a-recevoir'].map((f) => fam(r, f).non_comptes), [[], []], 'un montant écrit n\'est jamais dit non compté');
  const j = journalLmnp({ an, banque: [], cfgClassement: { regles: [] }, od: r.od, ouvertures: [{ compte: '281310', debit: 0, credit: 50000 }, { compte: '213100', debit: 50000, credit: 0 }] });
  assert.equal(j.erreur, undefined); assert.deepEqual(j.listes.refusees, []); assert.equal(j.controles.equilibre, true); assert.equal(j.statut, 'brouillon');
  const mvt = (c) => j.ecritures.filter((e) => e.date === '2025-12-31').flatMap((e) => e.lignes).filter((l) => l.compte === c).reduce((s, l) => s + l.debit - l.credit, 0);
  assert.deepEqual(['281310', '418100', '164800', '681120'].map(mvt), [-10000, 24000, -2600, 10000]);
});

test('ce que le module d\'origine n\'a pas compté est repris avec sa cause, montant à part ; total incomplet : jamais prouvé', () => {
  const p = oi('p1', 9, { lignes: [J('164800', 0, 9, { statut: 'prouve', raison: null }), J('661100', 9, 0, { statut: 'prouve', raison: null })] });
  const st = (x, o = p) => F({ interetsCourus: int([o], { statut: 'prouve', ...x }) }).od[0].lignes[0].statut;
  assert.deepEqual([st({}), st({ complet: false }), st({}, { ...p, statut: 'a-prouver' }), st({}, { ...p, lignes: p.lignes.map((l) => ({ ...l, raison: 'x' })) })], ['prouve', 'a-prouver', 'a-prouver', 'a-prouver']);
  const r = F({ interetsCourus: int([oi('p1', 9)], { manquants: ['p7', 'p8'], prets: [{ pret: 'p1', montant: 9, cause: 'réserve' }, { pret: 'p8', montant: null, cause: 'tableau absent' }], causes: [{ raison: 'prorata-source-non-lue', cle: 'p1', montant: 9 }] }) });
  const i = fam(r, 'interets-courus'); assert.deepEqual([i.etat, i.non_comptes.map((x) => [x.cle, x.montant, x.raison])], ['incomplete', [['p7', null, 'montant non calculé'], ['p8', null, 'tableau absent']]]);
  const t = { plateforme: 'airbnb', codes: ['H3'], montant: 700 }, q = { plateforme: 'airbnb', bien: 'bx', codes: ['H2'] };
  const s = fam(F({ sejours: sej([os('s1', 9, 0)], { sejours: [{}], en_transit: [t], causes: [{ cause: 'mensualités', ...q, montant: 5000, incomplet: true }, { cause: 'hors du total', ...t, incomplet: false }, { cause: 'à cheval', ...q, montant: 3, incomplet: false }] }) }), 'sejours-a-recevoir');
  assert.deepEqual([s.etat, s.ecarte, s.total, s.non_comptes.map((x) => [x.cle, x.montant])], ['incomplete', 0, 9, [['airbnb H3', 700], ['airbnb bx H2', 5000], ['airbnb bx H2', 3]]]);
  assert.equal(fam(F({ sejours: sej([], { sejours: [], causes: [{ cause: 'à cheval', incomplet: false }] }) }), 'sejours-a-recevoir').etat, 'complete');
});

test('intérêts différés encore dus et versements en transit : nommés avec leur montant, même deux du même nom, ordre sans effet', () => {
  const pr = [{ pret: 'z', montant: 0, differes_dus_pret_entier: 5000 }, { pret: 'b', montant: null, cause: 'sans tableau' }, { pret: 'a', montant: null, cause: 'sans tableau' }]; // inventé
  const i = (prets) => fam(F({ interetsCourus: int([], { complet: false, prets }) }), 'interets-courus').non_comptes;
  assert.deepEqual(i(pr).map((x) => [x.cle, x.montant]), [['a', null], ['b', null], ['z', 5000]]); assert.deepEqual(i(pr), i([...pr].reverse()));
  const SHA = 'b'.repeat(64), v = (n, champs, x = {}) => [`fait:airbnb:${SHA}:o${n}:airbnb-v2`, { date: '2025-12-30', devise: 'EUR', reference: null, champs, ...x }];
  const paire = (n, devise, verse) => [v(n, { type: 'Payout', verse }, { devise }), v(n + 1, { type: 'Réservation', debut: '2025-12-20', fin: '2025-12-22', revenus_bruts: verse, frais_service: 0, montant_ligne: verse }, { devise, reference: 'H1' })];
  const nuits = { biens: [{ bien: 'bx', plateformes: ['airbnb'], nuits_a_prouver: 0, preuves_annuelles: [{ plateforme: 'airbnb', prouvee: true }], mois: [{ reservations: [] }] }], a_prouver: [], couverture: { airbnb: { export_le: '2026-12-08', marge: 6 } } };
  const s = sejoursARecevoir({ an: 2025, fec: [], journauxOuverture: ['AN'], nuits, faits: { airbnb: [[...paire(1, 'EUR', 24000), ...paire(3, 'USD', 900)]], abritel: [] }, lignes: [], banqueComplete: true });
  assert.equal(s.en_transit.length, 1); const f = fam(ecrituresFinAnnee({ an: 2025, sejours: s }), 'sejours-a-recevoir');
  assert.deepEqual(f.non_comptes.map((x) => [x.cle, x.montant]).sort(), [['airbnb H1', 900]]); // lot b9-transit-avance-1 : le transit est nommé par sa famille
  assert.deepEqual(fam(ecrituresFinAnnee({ an: 2025, sejours: s }), 'versements-en-transit').non_comptes.map((x) => [x.cle, x.montant]).sort(), [['airbnb H1', 24000], ['airbnb H1', 900]]);
});

test('anomalies comptées et nommées ; « acquisitions absentes » sur une ligne : famille incomplète même si l\'appelant dit lu', () => {
  const r = F({ dotations: dot([D()], { anomalies: [{ raison: 'achat-sans-ligne', cle: 'f9' }, { raison: 'achat-sans-ligne', cle: 'f8' }, { raison: 'ligne-sans-achat', numero: 'A1' }] }) });
  assert.match(fam(r, 'dotations').raisons.join(' | '), /terrain à part\) : 2 \(f8, f9\) \| .*sans achat au grand livre : 1 \(A1\)/);
  const immos = { au: '2025-12-31', lignes: [{ numero: 'N1', compte: '213100', bien: bienDu('213100'), debut: '2025-07-01', valeur: 100, duree: 5, amortDebut: 0, dotation: 10 }] };
  const y = ecrituresFinAnnee({ an: 2025, dotations: dotationsJours({ an: 2025, immos, acquisitions: null, misesEnService: [] }), biensQuotePart: [], acquisitionsLues: true, immobilisations: IMM });
  assert.equal(fam(y, 'dotations').etat, 'incomplete'); assert.ok(fam(y, 'dotations').raisons.includes('achats de l\'exercice non comparés au tableau'));
});

test('gardes : sommes par statut, comptes obligatoires, total sans écriture, raisons illisibles, statut inconnu', () => {
  const avec = (sommes, lignes = [D({ statut: 'prouvee' }), D({ numero: 'A2' }), D({ numero: 'A3', statut: 'a-prouver', raisons: ['duree-non-sourcee'] })]) => { const d = dot(lignes); Object.assign(d.sommes, sommes); return fam(F({ dotations: d }), 'dotations').etat; };
  assert.deepEqual([avec({}), avec({ prouve: 1 }), avec({ egal_cabinet: 1 }), avec({ a_prouver: 1 }), avec({ a_prouver: null })], ['complete', 'refusee', 'refusee', 'refusee', 'refusee']);
  const u = (lignes) => dits(F({ interetsCourus: int([O('regul-1648-x', lignes)], { total_lu: 40 }) }), 'interets-courus');
  assert.match(u([J('164800', 0, 40)]), /compte manquant/); assert.match(u([J('164800', 40, 40), J('661100', 40, 40)]), /sens inversé/); assert.match(u([J('168800', 0, 40), J('661100', 40, 0)]), /compte hors de la liste/);
  assert.equal(fam(F({ interetsCourus: int([], { total_lu: 40 }) }), 'interets-courus').etat, 'refusee');
  assert.ok(fam(F({ chargesAvance: av([{ cle: 'k', avance: 5 }], { total: 6 }) }), 'charges-d-avance').raisons.includes('total différent'));
  assert.ok(fam(F({ chargesAvance: av([], { periode_absente: { nb: 3, total: 9 } }) }), 'charges-d-avance').raisons.includes('pièces sans période lue : 3'));
  const n = F({ dotations: dot([D({ numero: null })]) }); assert.equal(n.od.length, 0); assert.match(dits(n, 'dotations'), /numéro de ligne absent/);
  for (const raisons of [undefined, 'texte']) { const r = F({ dotations: dot([D({ statut: 'prouvee', raisons })]) }); assert.equal(r.od[0].lignes[0].statut, 'a-prouver'); assert.equal(fam(F({ dotations: dot([D()], { raisons }) }), 'dotations').etat, 'absente'); }
  assert.match(F({ dotations: dot([D({ statut: 'inconnu' })]) }).od[0].lignes[0].raison, /à prouver selon son calcul/);
});

test('ordre des entrées sans effet ; entrées jamais modifiées', () => {
  const l = [D(), D({ numero: 'A2', dotation: 5 }), D({ numero: 'A3', compte: '211000', dotation: 6 }), D({ numero: 'A4', compte: '211000', dotation: 7 })], o = [oi('p2', 5), oi('p1', 6)], avant = JSON.stringify([l, o]);
  assert.deepEqual(F({ dotations: dot(l), interetsCourus: int(o) }), F({ dotations: dot([...l].reverse()), interetsCourus: int([...o].reverse()) })); assert.equal(JSON.stringify([l, o]), avant);
});

test('aucun calcul ni valeur propre à l\'utilisateur dans le module : montants repris, comptes en config', () => {
  const s = fs.readFileSync(new URL('../compta/preuves/journal-fin-annee.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(s, /dotationTheorique|construireJournal|Math\.round|Math\.floor|\b20[23]\d\b|'\d{6}'/);
  for (const b of Object.keys(PLAN.recettes)) assert.ok(!s.includes(b), 'aucun nom de bien');
});

test('exercice sans bien, sans prêt ni séjour : dotations absentes, intérêts incomplets, séjours complets seulement si le module le dit', () => {
  const dotations = dotationsJours({ an: 2031, immos: { au: '2031-12-31', lignes: [] }, acquisitions: { acquisitions: [], controle: [] }, misesEnService: [] });
  const interets = interetsCourus({ an: 2031, fec: [], journauxOuverture: ['AN'], prets: [], tableaux: [], lus: {}, quotesParts: {} });
  const r = F({ dotations, interetsCourus: interets }); assert.deepEqual([interets.complet, interets.total_lu], [false, null]);
  assert.deepEqual(r.od, []); assert.deepEqual(['dotations', 'interets-courus', 'sejours-a-recevoir'].map((f) => fam(r, f).etat), ['absente', 'incomplete', 'complete']);
});

test('résultat absent, en erreur ou de forme inattendue : famille absente, les autres écrites ; jamais une exception', () => {
  for (const x of [undefined, null, { erreur: 'panne inventée' }, 'x', 5, []]) {
    const r = F({ dotations: x, interetsCourus: int([oi('p1', 5)]) }); assert.equal(fam(r, 'dotations').etat, 'absente', JSON.stringify(x)); assert.equal(r.od.length, 1); assert.equal(fam(r, 'dotations').total, null);
    const s = F({ interetsCourus: x, sejours: x, chargesAvance: x, dotations: dot([D()]) }); assert.equal(s.od.length, 1); assert.deepEqual(s.familles.map((f) => f.etat).sort(), ['absente', 'absente', 'absente', 'absente', 'absente', 'absente', 'absente', 'complete']); /* lot A77-b12 : + famille sorties, sans entrée ; lot b9-transit-avance-1 : + 2 familles des séjours */
  }
  assert.match(fam(F({ dotations: { erreur: 'panne inventée' } }), 'dotations').raisons.join(), /panne inventée/);
  for (const x of [{ lignes: null }, { lignes: [null, 5] }, { sommes: null }]) { const r = F({ dotations: dot([D()], x) }); assert.equal(r.od.length, 0); assert.notEqual(fam(r, 'dotations').etat, 'complete'); }
  for (const od of [null, [null], ['x']]) { const r = F({ interetsCourus: { ...int([]), od } }); assert.equal(r.od.length, 0); assert.notEqual(fam(r, 'interets-courus').etat, 'complete'); }
  for (const e of [undefined, null, {}, { an: 'x' }]) { const r = ecrituresFinAnnee(e); assert.ok(r.erreur); assert.deepEqual(r.od, []); }
});
