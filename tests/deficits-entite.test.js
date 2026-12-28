// Lot deficits-is-1 (28/12/2026, étape 34, lot 2 ; fiche docs/lancements/LOT-deficits-is-1.json) : déficits de la 2033-D cadre II
// et cases 346, 356, 360 de la 2033-B. Valeurs inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deficitsEntite, finCadreII } from '../compta/faits/deficits-entite.js';
import { REPRIS } from '../compta/preuves/reprise-n1.js';

const FISC = { franchise: 1000000, tauxAuDela: 0.5, annees: [2025, 2026] };
const D = (k) => `2033-D|${k}`, B = (k) => `2033-B|${k}`;
const IDS = [D('982'), D('982 bis'), D('982 ter'), D('983'), D('984'), D('860'), D('870'), B('346'), B('356'), B('360'), B('352'), B('354'), B('370'), B('372')];
/** cases de l'exercice : 352 / 354 donnés, le reste « lot suivant » ; imprimé de la plaquette de l'exercice en option */
function cases({ r352 = 0, s352 = 'juste', r354 = 0, s354 = 'juste', imprime = {} } = {}) {
  const c = {};
  for (const id of IDS) c[id] = { imprime: id in imprime ? imprime[id] : null, appli: null, statut: 'a-prouver', raison: 'lot suivant', cause: null };
  Object.assign(c[B('352')], { appli: r352, statut: r352 === null ? 'a-prouver' : s352, raison: null });
  Object.assign(c[B('354')], { appli: r354, statut: r354 === null ? 'a-prouver' : s354, raison: null });
  return c;
}
const lu = (euros) => ({ etat: 'imprime', type: 'montant', centimes: euros * 100 });
/** plaquette de l'exercice précédent (jeu liasse-<e> de l'année d'avant) */
const n1 = (m = {}) => ({ cases: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v && typeof v === 'object' ? v : lu(v)])), a_prouver: [] });
const run = (o = {}) => deficitsEntite({ an: 2025, cases: cases(o.c), n1: o.n1 === undefined ? n1({ [D('870')]: 7000, [B('352')]: 0, [B('370')]: 0 }) : o.n1, journal: o.journal || { balance: {} }, fisc: o.fisc === undefined ? FISC : o.fisc, global: o.global || [], reprisAnnees: [2025], transferts: o.transferts || null, ...(o.an ? { an: o.an } : {}) });

test('deficits-1 : 870 précédente lue → 982 repris, jamais juste ; égal à la 982 imprimée : repris ; différent : écart avec les deux montants', () => {
  const a = run({ c: { imprime: { [D('982')]: 7000 } } });
  assert.equal(a[D('982')].appli, 7000); assert.equal(a[D('982')].statut, REPRIS);
  assert.match(a[D('982')].raison, /ligne 870 de la 2033-D de l'exercice précédent/); assert.match(a[D('982')].raison, /suite des exercices supposée/); assert.match(a[D('982')].raison, /221, 5/);
  const b = run({ c: { imprime: { [D('982')]: 6000 } } });
  assert.equal(b[D('982')].appli, 7000); assert.equal(b[D('982')].statut, 'ecart'); assert.match(b[D('982')].raison, /7000/); assert.match(b[D('982')].raison, /6000/);
});

test('deficits-2 : 982 imprimée de l\'exercice illisible → 982 repris, « non comparée », la suite part de la 870 précédente', () => {
  const a = run({ c: { r352: 3000 } });
  assert.equal(a[D('982')].appli, 7000); assert.equal(a[D('982')].statut, REPRIS); assert.match(a[D('982')].raison, /non comparée/);
  assert.equal(a[B('360')].appli, 3000);
});

test('deficits-3 : 870 précédente non lue, illisible, négative ou plaquette absente → 982 sans montant, à prouver, papier nommé ; jamais 0', () => {
  for (const p of [n1({ [D('870')]: { etat: 'illisible', type: 'montant' } }), n1({ [D('870')]: { etat: 'imprime', centimes: 12345 } }), n1({ [D('870')]: -5 }), n1({})]) {
    const a = run({ n1: p });
    assert.equal(a[D('982')].appli, null); assert.equal(a[D('982')].statut, 'a-prouver'); assert.match(a[D('982')].raison, /ligne 870/);
  }
  const b = run({ n1: null });
  assert.equal(b[D('982')].appli, null); assert.match(b[D('982')].raison, /plaquette de l'exercice précédent non rangée/); assert.match(b[D('982')].raison, /premier exercice/); assert.match(b[D('982')].raison, /2058-B/);
  const c = run({ n1: { ...n1({ [D('870')]: 7000 }), a_prouver: ['deux plaquettes rangées pour l\'exercice'] } });
  assert.equal(c[D('982')].appli, null); assert.match(c[D('982')].raison, /deux plaquettes/);
  const d = run({ n1: n1({ [D('870')]: { etat: 'illisible' }, [D('982')]: 500, [D('984')]: 400 }) });
  assert.equal(d[D('982')].appli, null); assert.match(d[D('982')].raison, /jamais prises comme montant/);
});

test('deficits-4 : ligne 870 vide sur une 2033-D lue → 982 = 0, repris', () => {
  const a = run({ n1: n1({ [D('870')]: { etat: 'vide-ancre', type: 'montant', centimes: 0 } }) });
  assert.equal(a[D('982')].appli, 0); assert.notEqual(a[D('982')].statut, 'juste'); assert.match(a[D('982')].raison, /vide/);
});

test('deficits-5 : 982 bis et 982 ter toujours à prouver (aucun écrit lu), papier nommé ; montant imprimé montré, jamais pris', () => {
  const a = run({ c: { imprime: { [D('982 bis')]: 1000, [D('982 ter')]: 1 } } });
  for (const k of ['982 bis', '982 ter']) { assert.equal(a[D(k)].appli, null); assert.equal(a[D(k)].statut, 'a-prouver'); assert.match(a[D(k)].raison, /K-bis|BODACC/); assert.match(a[D(k)].raison, /209, II/); }
  assert.match(a[D('982 bis')].raison, /1000/);
  assert.equal(a[D('984')].appli, null); assert.match(a[D('984')].raison, /982 bis/);
});

test('deficits-6 : 352 < 982 → 360 = 983 = 352 même avec 982 bis à prouver ; 984 sans montant', () => {
  const a = run({ c: { r352: 3000 } });
  assert.equal(a[B('360')].appli, 3000); assert.equal(a[D('983')].appli, 3000); assert.equal(a[D('984')].appli, null);
});

test('deficits-7 : au-delà de la franchise : 1 000 000 + 50 % (arrondi à l\'euro inférieur) ; limites nommées', () => {
  const a = run({ c: { r352: 1500000 }, n1: n1({ [D('870')]: 1400000 }) });
  assert.equal(a[B('360')].appli, 1250000); assert.match(a[B('360')].raison || '', /procédure collective/);
  const b = run({ c: { r352: 1000001 }, n1: n1({ [D('870')]: 2000000 }) });
  assert.equal(b[B('360')].appli, 1000000);
  const c = run({ c: { r352: 1500000, imprime: { [B('360')]: 1250001 } }, n1: n1({ [D('870')]: 1400000 }) });
  assert.equal(c[B('360')].statut, 'ecart'); assert.match(c[B('360')].raison, /arrondi/);
});

test('deficits-8 : 982 < min(352, plafond) et 982 bis à prouver → 360 sans montant, « au moins égal à 982 » ; jamais 0 (piège)', () => {
  for (const s of [0, 2000]) {
    const a = run({ c: { r352: 5000 }, n1: n1({ [D('870')]: s }) });
    assert.equal(a[B('360')].appli, null); assert.equal(a[B('360')].statut, 'a-prouver'); assert.match(a[B('360')].raison, /982 bis/); assert.match(a[B('360')].raison, /au moins/);
    assert.equal(a[D('983')].appli, null);
  }
});

test('deficits-9 : 352 = 0 juste → 360 = 983 = 0 même si 982 est à prouver', () => {
  const a = run({ c: { r352: 0 }, n1: null });
  assert.equal(a[B('360')].appli, 0); assert.equal(a[D('983')].appli, 0);
});

test('deficits-10 : 352 sans montant → 360 et 983 sans montant, « dépend de 352 » ; 352 chiffré mais à prouver → 360 chiffré, à prouver', () => {
  const a = run({ c: { r352: null } });
  assert.equal(a[B('360')].appli, null); assert.match(a[B('360')].raison, /352/);
  assert.equal(a[D('982')].appli, 7000);
  const b = run({ c: { r352: 3000, s352: 'a-prouver' } });
  assert.equal(b[B('360')].appli, 3000); assert.equal(b[B('360')].statut, 'a-prouver'); assert.match(b[B('360')].raison, /352/);
});

test('deficits-11 : 360 repris quand il dépend de 982 repris : égal à la plaquette → repris-n-1, jamais juste', () => {
  const a = run({ c: { r352: 3000, imprime: { [B('360')]: 3000, [D('983')]: 3000 } } });
  assert.equal(a[B('360')].statut, REPRIS); assert.match(a[B('360')].raison, /982/);
  assert.equal(a[D('983')].statut, REPRIS);
});

test('deficits-12 : seuil absent, illisible ou année non couverte → 360 sans montant, raison de config', () => {
  for (const f of [null, { franchise: 'x', tauxAuDela: 0.5, annees: [2025] }, { ...FISC, annees: [2024] }]) {
    const a = run({ c: { r352: 3000 }, fisc: f });
    assert.equal(a[B('360')].appli, null); assert.match(a[B('360')].raison, /reportDeficitsIS/);
  }
});

test('deficits-13 : bénéfice (354 = 0 juste) → 356 = 0 et 346 = 0', () => {
  const a = run({ c: { r352: 4000, r354: 0 } });
  assert.equal(a[B('356')].appli, 0); assert.equal(a[B('346')].appli, 0);
});

test('deficits-14 : déficit et bénéfice précédent nul (352 ou 370 précédents à 0) → 356 = 0 repris ; bénéfice précédent imposé → 356 à prouver avec le papier de l\'option', () => {
  const a = run({ c: { r352: 0, r354: 2000 }, n1: n1({ [D('870')]: 7000, [B('352')]: 0 }) });
  assert.equal(a[B('356')].appli, 0); assert.equal(a[B('356')].statut, REPRIS); assert.equal(a[B('346')].appli, 0);
  const b = run({ c: { r352: 0, r354: 2000 }, n1: n1({ [D('870')]: 7000, [B('352')]: 900, [B('370')]: 0 }) });
  assert.equal(b[B('356')].appli, 0); assert.match(b[B('356')].raison, /entièrement effacé/);
  const c = run({ c: { r352: 0, r354: 2000 }, n1: n1({ [D('870')]: 7000, [B('352')]: 900, [B('370')]: 900 }) });
  assert.equal(c[B('356')].appli, null); assert.match(c[B('356')].raison, /2039-SD/); assert.match(c[B('356')].raison, /ligne 356/);
  assert.equal(c[B('346')].appli, null);
  const d = run({ c: { r352: 0, r354: 2000 }, n1: n1({ [D('870')]: 7000 }) });
  assert.equal(d[B('356')].appli, null); assert.match(d[B('356')].raison, /lignes 352 et 370/);
});

test('deficits-15 : 354 sans montant ou 354 = 0 à prouver → 356 et 346 sans montant, « dépend de 354 »', () => {
  for (const c of [{ r354: null }, { r354: 0, s354: 'a-prouver' }]) {
    const a = run({ c });
    assert.equal(a[B('356')].appli, null); assert.match(a[B('356')].raison, /354/); assert.equal(a[B('346')].appli, null);
  }
});

test('deficits-16 : crédit au 699 (journal ou cabinet) → 356 et 346 à prouver ; 356 imprimée > 0 → montrée, jamais prise', () => {
  const a = run({ c: { r354: 0 }, journal: { balance: { 6990: { debit: 0, credit: 300 } } } });
  assert.equal(a[B('356')].appli, null); assert.match(a[B('356')].raison, /699/); assert.equal(a[B('346')].appli, null);
  const b = run({ c: { r354: 0 }, journal: { balance: {}, comparaison: { lignes: [{ gl: '699000', gl_debit: 0, gl_credit: 300, appli: [] }] } } });
  assert.equal(b[B('356')].appli, null);
  const c = run({ c: { r354: 2000, r352: 0, imprime: { [B('356')]: 500 } }, n1: n1({ [D('870')]: 7000, [B('352')]: 0 }) });
  assert.equal(c[B('356')].appli, null); assert.match(c[B('356')].raison, /500/);
});

test('deficits-17 : 2026 : la plaquette du cabinet de l\'année d\'avant n\'est pas reprise (982, 356, 346 à prouver) ; année en paramètre', () => {
  const a = deficitsEntite({ an: 2026, cases: cases({ r352: 0, r354: 2000 }), n1: n1({ [D('870')]: 7000, [B('352')]: 0 }), journal: { balance: {} }, fisc: FISC, global: [], reprisAnnees: [2025], transferts: null });
  assert.equal(a[D('982')].appli, null); assert.match(a[D('982')].raison, /ouverture 2025/);
  assert.equal(a[B('356')].appli, null); assert.match(a[B('356')].raison, /ouverture 2025/);
  const b = deficitsEntite({ an: 2031, cases: cases(), n1: n1({ [D('870')]: 7000 }), journal: { balance: {} }, fisc: { ...FISC, annees: [2031] }, global: [], reprisAnnees: [2031], transferts: null });
  assert.equal(b[D('982')].appli, 7000);
});

test('deficits-18 : transferts lus (entrée prévue) : 984 = 982 + 982 bis − 983 ; 982 ter (nombre) hors des sommes ; 984 négatif → sans montant', () => {
  const a = run({ c: { r352: 3000 }, transferts: { montant: 1000, nombre: 2 } });
  assert.equal(a[D('982 bis')].appli, 1000); assert.equal(a[D('982 ter')].appli, 2);
  assert.equal(a[B('360')].appli, 3000); assert.equal(a[D('984')].appli, 5000);
  const b = run({ c: { r352: 0 }, n1: n1({ [D('870')]: 0 }), transferts: { montant: 0, nombre: 0 } });
  assert.equal(b[D('984')].appli, 0);
  const z = finCadreII({ ...a, [B('372')]: { appli: 0, statut: 'juste', imprime: null } }, []);
  assert.equal(z[D('860')].appli, 0); assert.equal(z[D('870')].appli, 5000);
});

test('deficits-19 : 860 = 372, 870 = 984 + 860 ; 984 sans montant → 870 sans montant ; 372 sans montant → 860 sans montant', () => {
  const a = run({ c: { r352: 3000 } });
  const z = finCadreII({ ...a, [B('372')]: { appli: 2000, statut: 'juste', imprime: null } }, []);
  assert.equal(z[D('860')].appli, 2000); assert.equal(z[D('870')].appli, null); assert.match(z[D('870')].raison, /984/);
  const y = finCadreII({ ...a, [B('372')]: { appli: null, statut: 'a-prouver', imprime: null } }, []);
  assert.equal(y[D('860')].appli, null); assert.match(y[D('860')].raison, /372/);
});

test('deficits-20 : causes globales → à prouver, montants gardés ; aucune autre case touchée ; aucune exception', () => {
  const a = run({ c: { r352: 3000 }, global: ['journal incomplet'] });
  assert.equal(a[B('360')].statut, 'a-prouver'); assert.match(a[B('360')].raison, /journal incomplet/);
  const c = cases(); c['2033-A|010'] = { appli: 5, statut: 'juste' };
  const b = deficitsEntite({ an: 2025, cases: c, n1: 'x', journal: null, fisc: FISC, global: [], reprisAnnees: [2025], transferts: null });
  assert.deepEqual(b['2033-A|010'], { appli: 5, statut: 'juste' });
  assert.equal(b[D('982')].appli, null);
});
