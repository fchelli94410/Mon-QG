// Lot A59 (action 59 : article 39 C, limite de déduction et amortissements reportés). Tests écrits AVANT le code. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { limite39c, limite39cSur, VERSION_LIMITE_39C } from '../compta/preuves/limite-39c.js';
import { signatureFinLmnp, finLmnpBase } from '../compta/preuves/fin-lmnp.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json').limite_39c;
const JEU = 'jeu:fec:2025:test';
let n = 0;
/** une ligne : montant positif = débit, négatif = crédit (centimes) */
const E = (/** @type {string} */ compte, /** @type {number} */ m, /** @type {any} */ x = {}) => ({ cle: `f${++n}`, journal: 'OD', date: '2025-06-15', compte, libelle: 'Zorglub', debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, ...x });
const DECL = { 2025: [{ compte: '622600', fec_jeu: JEU, lignes: 3, source: 'lu ligne par ligne' }] };
/** loyers 1000,00 ; gestion 200,00 ; comptabilité 100,00 en trois lignes ; CFE 30,00 ; arrondi 0,08 en produit ; dotation variable */ // inventé
const base = (/** @type {number} */ dot = 80000) => [E('706100', -100000), E('622620', 20000), E('622600', -9000), E('622600', 9000), E('622600', 10000), E('635100', 3000), E('758000', -8), ...(dot ? [E('681120', dot)] : [])];
// dépôt : 100000 + 8 − 33000 = 67008 ; texte : 100000 − 23000 = 77000
const cases = (/** @type {Record<string, any>} */ j = {}, /** @type {any} */ report = 500) => ['318', '350'].map((k) => ({ formulaire: '2033-B', case: k, cabinet: 0, juge: j[k] ?? null }))
  .concat(['B', 'C', 'D', 'G', 'H'].map((k) => ({ formulaire: '39C', case: `39C-${k}`, cabinet: k === 'B' ? report : 0, juge: k === 'B' ? (j.B === undefined ? report : j.B) : j[k] ?? null })));
const L = (/** @type {any} */ x = {}) => limite39c({ an: 2025, fec: base(), fecJeu: JEU, journauxOuverture: ['AN'], cases: cases(), declarations: DECL, ...x });
const T = (/** @type {any} */ r) => [r.texte.limite, r.texte.deduite, r.texte.ecartee, r.texte.imputee, r.texte.report_fin, r.texte.resultat];
const cause = (/** @type {any} */ r, /** @type {string} */ c) => r.causes.find((/** @type {any} */ x) => x.cause === c)?.montant;

test('A59-1 : limite du dépôt = tous produits − toutes charges hors dotations ; égale aux cases déposées', () => {
  const r = L({ cases: cases({ 318: 130, 350: 0, C: 130, D: 630, G: 0, H: 630 }) });
  assert.deepEqual(r.depot, { limite: 67008, deduite: 67008, ecartee: 12992, imputee: 0, report_fin: 62992, resultat: 0 });
  assert.ok(r.cases.every((/** @type {any} */ x) => x.controle === 'egal'), JSON.stringify(r.cases));
  assert.deepEqual(r.cases.map((/** @type {any} */ x) => x.case), ['318', '350', '39C-C', '39C-D', '39C-G', '39C-H']);
});

test('A59-2 : limite du texte = loyers − charges des biens ; frais de comptabilité déclarés exclus, CFE et gestion retranchées', () => {
  const r = L();
  assert.deepEqual(T(r), [77000, 77000, 3000, 0, 53000, 67008 - 77000]);
  assert.deepEqual(r.frais_activite, [{ compte: '622600', montant: 10000, lignes: 3 }]);
  assert.deepEqual(r.a_trancher, [{ compte: '635100', montant: 3000, nature: 'charge-retranchee' }, { compte: '758000', montant: 8, nature: 'produit-hors-limite' }]);
  assert.deepEqual(r.loyers, [{ compte: '706100', montant: 100000, a_confirmer: false }]);
});

test('A59-3 : somme des causes = écart des deux limites, au centime, dans les deux sens', () => {
  const r = L();
  assert.equal(cause(r, 'frais-activite'), 10000); assert.equal(cause(r, 'produits-hors-loyers'), -8);
  assert.equal(r.texte.limite - r.depot.limite, 9992); assert.equal(r.controles.causes, true);
  // produits hors loyers plus grands que les frais : la limite du texte est plus basse
  const p = L({ fec: [...base(), E('758000', -50000)] });
  assert.equal(p.texte.limite - p.depot.limite, 10000 - 50008); assert.equal(p.controles.causes, true);
  assert.equal(p.texte.resultat, 117008 - 77000);
});

test('A59-4 : déclaration non appliquée si FEC, nombre de lignes, exercice, source ou compte diffèrent ; jamais de libellé', () => {
  const sans = (/** @type {any} */ x, /** @type {string} */ raison) => {
    const r = L(x); assert.deepEqual(r.frais_activite, []); assert.ok(r.raisons.includes(raison), `${raison} : ${r.raisons}`); assert.equal(r.controles.causes, true); return r;
  };
  assert.equal(sans({ fecJeu: 'jeu:fec:2025:autre' }, 'declaration-perimee').texte.limite, 67000);
  assert.equal(sans({ fec: [...base(), E('622600', 700, { libelle: 'FNP BILAN 2025' })] }, 'declaration-perimee').texte.limite, 66300);
  sans({ declarations: {} }, 'declaration-absente'); sans({ declarations: { 2024: DECL[2025] } }, 'declaration-absente'); sans({ declarations: null }, 'declaration-absente');
  const d = DECL[2025][0];
  for (const m of [{ ...d, source: '' }, { ...d, compte: '6226' }, { ...d, compte: '706100', lignes: 1 }, { ...d, compte: '681120', lignes: 1 }, { ...d, fec_jeu: undefined }, null]) sans({ declarations: { 2025: [m] } }, 'declaration-perimee');
  sans({ fecJeu: undefined, declarations: { 2025: [{ ...d, fec_jeu: undefined }] } }, 'declaration-perimee');
  // deux fois le même compte : jamais compté deux fois
  assert.equal(L({ declarations: { 2025: [d, d] } }).texte.limite, 67000);
});

test('A59-5 : compte voisin (gestion) et compte jamais vu retranchés ; provision 6815 retranchée', () => {
  assert.equal(L({ fec: [...base(), E('622610', 100), E('628999', 200), E('681500', 300)] }).texte.limite, 76400);
});

test('A59-6 : compte 708 compté comme loyer mais « nature à confirmer »', () => {
  const r = L({ fec: [...base(), E('708800', -500)] });
  assert.equal(r.texte.limite, 77500);
  assert.deepEqual(r.loyers[1], { compte: '708800', montant: 500, a_confirmer: true });
});

test('A59-6 bis : chaque compte 704 à 709 est un loyer ; 703, 740, 751 et 791 n\'en sont pas', () => {
  for (const [compte, limite] of /** @type {[string, number][]} */ ([['704000', 77500], ['705000', 77500], ['706000', 77500], ['707000', 77500], ['708000', 77500], ['709000', 77500], ['703000', 77000], ['740000', 77000], ['751000', 77000], ['791000', 77000]])) {
    assert.equal(L({ fec: [...base(), E(compte, -500)] }).texte.limite, limite, compte);
  }
  assert.equal(L({ fec: [...base(), E('709000', 300)] }).texte.limite, 76700, 'un rabais accordé (709 au débit) réduit les loyers');
});

test('A59-7 : dotation d’abord, report ensuite, même limite ; report de fin exact à chaque seuil', () => {
  // limite du texte 77000 ; report d'ouverture 500 € = 50000
  const t = (/** @type {number} */ dot) => T(L({ fec: base(dot) })).slice(1, 5);
  assert.deepEqual(t(77000), [77000, 0, 0, 50000]); // égalité
  assert.deepEqual(t(60000), [60000, 0, 17000, 33000]); // entre dotation et dotation + report
  assert.deepEqual(t(27000), [27000, 0, 50000, 0]); // dotation + report exactement
  assert.deepEqual(t(10000), [10000, 0, 50000, 0]); // au-delà : jamais négatif
  assert.deepEqual(t(0), [0, 0, 50000, 0]);
  for (const dot of [0, 10000, 27000, 60000, 77000, 90000]) assert.deepEqual(L({ fec: base(dot) }).controles, { plafond: true, report: true, causes: true });
});

test('A59-8 : limite nulle ou négative : rien de déduit ni d’imputé, tout au report ; résultat tel quel', () => {
  const r = L({ fec: [...base(), E('615200', 90000)] });
  assert.deepEqual(T(r), [-13000, 0, 80000, 0, 130000, 67008 - 90000]);
  assert.deepEqual(T(L({ fec: [...base(), E('615200', 77000)] })).slice(0, 5), [0, 0, 80000, 0, 130000]);
  // charges au-dessus des loyers mais autre produit plus grand : bénéfice, sans amortissement
  assert.equal(L({ fec: [...base(), E('615200', 90000), E('758000', -60000)] }).texte.resultat, 67008 - 30000);
});

test('A59-9 : report d’ouverture non lu, ou ligne B ≠ ligne H : null, jamais 0 ; part écartée gardée, même limite négative', () => {
  const v = (/** @type {any} */ c, /** @type {string} */ raison, /** @type {any} */ x = {}) => {
    const r = L({ cases: c, ...x }); assert.ok(r.raisons.includes(raison)); assert.equal(r.report_ouverture, null);
    for (const k of ['depot', 'texte']) { assert.equal(r[k].imputee, null); assert.equal(r[k].report_fin, null); assert.equal(r[k].resultat, null); assert.ok(Number.isInteger(r[k].ecartee)); }
    assert.equal(r.controles.report, null); return r;
  };
  assert.equal(v(cases({}, null), 'report-non-lu').texte.ecartee, 3000);
  v(cases({ B: 501 }), 'report-different'); v([], 'report-non-lu'); v(null, 'report-non-lu');
  v(cases({}, -5), 'report-non-lu'); v(cases({}, 1.5), 'report-non-lu');
  v(cases({}, null), 'report-non-lu', { fec: [...base(), E('615200', 90000)] });
  const nul = cases(); assert.equal(L({ cases: nul.map((x) => (x.case === '39C-B' ? { ...x, juge: null } : x)) }).report_ouverture, 50000); // B non lue : H fait foi
});

test('A59-10 : sortie possible, amortissement exceptionnel, impôt sur les bénéfices : calcul du texte refusé, dépôt gardé', () => {
  for (const [raison, l] of /** @type {[string, any][]} */ ([['sortie-possible', E('218400', -100)], ['sortie-possible', E('775000', -100)], ['sortie-possible', E('675000', 100)], ['sortie-possible', E('462000', 100)], ['sortie-possible', E('757000', -100)],
    ['amortissement-exceptionnel', E('687100', 100)], ['amortissement-exceptionnel', E('687250', 100)], ['impot-benefices', E('695000', 100)]])) {
    const r = L({ fec: [...base(), l] });
    assert.ok(r.raisons.includes(raison), l.compte); assert.ok(T(r).every((x) => x === null)); assert.deepEqual(r.causes, []); assert.equal(r.controles.causes, null);
    assert.ok(Number.isInteger(r.depot.limite)); assert.ok(r.cases.every((/** @type {any} */ x) => x.selon_texte === null));
  }
  // achat (débit) et à-nouveau : pas une sortie
  assert.equal(L({ fec: [...base(), E('218400', 100), E('213000', -100, { journal: 'AN', date: '2025-01-01' }), E('281840', -80000)] }).texte.limite, 77000);
});

test('A59-11 : écritures d’ouverture ou d’un autre exercice jamais comptées ; journal d’ouverture sans la casse', () => {
  assert.deepEqual(T(L({ fec: [...base(), E('706100', -999, { date: '2024-12-31' }), E('706100', -999, { journal: 'an', date: '2025-01-01' })] })), T(L()));
});

test('A59-12 : cases : inexpliqué, arrondi d’un euro démontré, non lu ; écart du texte avec ses causes seulement si le dépôt est refait', () => {
  const de = (/** @type {any} */ r, /** @type {string} */ k) => r.cases.find((/** @type {any} */ x) => x.case === k);
  const r = L({ cases: cases({ 318: 130, 350: 0, C: 129, D: 630, G: 0, H: 700 }) });
  assert.deepEqual(de(r, '318'), { case: '318', depose: 130, methode_du_depot: 130, controle: 'egal', selon_texte: 30, ecart: -100, causes: ['frais-activite', 'produits-hors-loyers'] });
  assert.equal(de(r, '39C-H').controle, 'inexplique'); assert.equal(de(r, '39C-H').causes, 'inexplique');
  assert.equal(de(r, '39C-C').controle, 'inexplique', 'un euro sans démonstration'); assert.equal(de(r, '39C-C').depose, 129, 'case déposée rendue telle quelle');
  assert.equal(de(r, '350').ecart, 0); assert.equal(de(r, '350').causes, null);
  const nl = L({ cases: cases({ 318: 130 }) }); assert.equal(de(nl, '39C-H').controle, 'non-lu'); assert.equal(de(nl, '39C-H').ecart, null);
  // arrondi : dotation 800,50 et limite du dépôt 670,49 : écarté 130,01 → 130 ; euros du dépôt 801 − 670 = 131
  const a = L({ fec: [...base(80050), E('758000', 0), E('615200', -41)], cases: cases({ 318: 131, 350: 0, C: 131, D: 631, G: 0, H: 631 }) });
  assert.equal(a.depot.limite, 67049); assert.ok(['318', '39C-C', '39C-D', '39C-H'].every((k) => de(a, k).controle === 'arrondi'), JSON.stringify(a.cases));
});

test('A59-13 : FEC absent, vide, sans résultat, ligne illisible, dotation créditrice : aucun montant', () => {
  for (const [fec, raison] of /** @type {[any, string][]} */ ([[null, 'fec-absent'], [[], 'fec-absent'], [[E('512000', 5)], 'fec-sans-resultat'], [[...base(), null], 'fec-ligne-illisible'], [[...base(), E('706100', -1, { date: 'x' })], 'fec-ligne-illisible'],
    [[...base(), E('7x', -1)], 'fec-ligne-illisible'], [[...base(), E('706100', -1, { credit: 1.5 })], 'fec-ligne-illisible'], [[...base(), E('706100', -1, { journal: null })], 'fec-ligne-illisible'], [base(-10), 'dotation-crediteur']])) {
    const r = L({ fec }); assert.ok(r.raisons.includes(raison), raison); assert.ok(T(r).every((x) => x === null)); assert.ok(Object.values(r.depot).every((x) => x === null)); assert.deepEqual(r.cases, []);
    assert.deepEqual(r.controles, { plafond: null, report: null, causes: null });
  }
});

test('A59-14 : toujours « à prouver » ; entrées non modifiées ; deux passages identiques ; panne à part', () => {
  const e = { an: 2025, fec: base(), fecJeu: JEU, journauxOuverture: ['AN'], cases: cases({ 318: 130 }), declarations: DECL }, avant = JSON.stringify(e);
  const r = limite39c(e); assert.deepEqual(limite39c(e), r); assert.equal(JSON.stringify(e), avant);
  assert.equal(r.statut, 'a-prouver'); assert.ok(r.raisons.includes('base-a-prouver')); assert.equal(r.version, VERSION_LIMITE_39C);
  const p = limite39cSur({ ...e, get fec() { throw new Error('cassé'); } }); assert.match(p.erreur, /cassé/); assert.equal(p.version, VERSION_LIMITE_39C);
  assert.ok(limite39cSur(null).erreur);
});

test('A59-15 : listes fermées config ↔ code, déclaration réelle complète, règle « pro », aucune seconde fonction de calcul', () => {
  const src = fs.readFileSync(new URL('../compta/preuves/limite-39c.js', import.meta.url), 'utf8');
  const code = new Set([...src.matchAll(/R\('([^']+)'\)/g)].map((m) => m[1]));
  assert.deepEqual([...code].sort(), Object.keys(CFG.raisons).sort());
  assert.equal(CFG.version, VERSION_LIMITE_39C); assert.match(src, /fiscalite\(/);
  for (const [an, ds] of Object.entries(CFG.frais_activite)) for (const d of /** @type {any[]} */ (ds)) { assert.match(d.fec_jeu, new RegExp(`^jeu:fec:${an}:[0-9a-f]{64}$`)); assert.ok(d.lignes > 0 && d.source && /^6\d{5}$/.test(d.compte)); }
  const c = req('../config/decisions-compta.json').choix.find((/** @type {any} */ x) => x.id === 'lmnp-limite-39c'); assert.equal(c.verdict, 'pro');
});

test('A59-16 : version suivie par la fraîcheur de la fin d’année ; rangée avec la liasse et rendue par la table liasse', async () => {
  const r = await finLmnpBase({ fx: null, an: 2025, fec: [], lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [] });
  assert.ok(r.sources.versions.includes(VERSION_LIMITE_39C)); assert.equal(await signatureFinLmnp({ fx: null, an: 2025, precA: null }), r.sources_sha);
  const b = fs.readFileSync(new URL('../api/_compta_base.js', import.meta.url), 'utf8');
  assert.match(b, /l\.limite_39c = /); assert.match(b, /limite_39c: l\.limite_39c \|\| null/);
});
