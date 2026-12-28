// Lot rf-lignes-1 (28/12/2026, fiche docs/lancements/LOT-rf-lignes-1.json) : lignes des corrections fiscales du cadre B du 2033-B
// tirées des comptes du journal de l'appli et du grand livre du cabinet (compta/faits/lignes-cadre-b.js, config/liasse_is.json ›
// cadre_b), puis cases de la liasse d'entité (boucle des corrections de compta/faits/liasse-entite.js). Tests écrits AVANT le code.
// Données inventées (comptes courts, montants inventés ; aucun montant, nom ni compte réel : dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lignesCadreB, verifierCadreB, motifsCadreB, CADRE_B } from '../compta/faits/lignes-cadre-b.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { correctionsFiscales } from '../compta/faits/corrections-fiscales.js';

const req = createRequire(import.meta.url);
const LIASSE_IS = req('../config/liasse_is.json');

/** journal inventé : balance { compte: [débit, crédit] }, grand livre du cabinet { compte: [débit, crédit] }, écritures */
const jr = (/** @type {Record<string, [number, number]>} */ bal = {}, /** @type {Record<string, [number, number]> | null} */ gl = { 1010: [0, 100] }, /** @type {any[]} */ ecritures = []) => ({
  balance: Object.fromEntries(Object.entries(bal).map(([n, [d, c]]) => [n, { debit: d, credit: c, solde: d - c, statut: 'a-prouver' }])),
  ecritures,
  ...(gl ? { comparaison: { lignes: Object.entries(gl).map(([n, [d, c]]) => ({ gl: n, gl_debit: d, gl_credit: c })) } } : {}),
  statuts: [], controles: { ok: true }
});
const de = (/** @type {any[]} */ l, /** @type {string} */ k, /** @type {string | undefined} */ dont = undefined) => l.filter((x) => x.case === k && (dont === undefined ? !x.dont : x.dont === dont));

test('cadre-b-1 : journal absent → chaque case du réglage a une ligne sans montant qui le dit, aucun 0', () => {
  const l = lignesCadreB({ journal: null });
  for (const c of CADRE_B.cases) assert.ok(l.some((x) => x.case === c.case), c.case);
  assert.ok(l.every((x) => x.centimes === null));
  assert.ok(de(l, '318').every((x) => /journal de l'exercice absent/.test(x.raison)));
});

test('cadre-b-2 : grand livre du cabinet non lu → aucune ligne à 0 (absence non prouvée)', () => {
  const l = lignesCadreB({ journal: jr({}, null) });
  assert.ok(l.every((x) => x.centimes === null));
  assert.match(de(l, '322')[0].raison, /grand livre du cabinet non lu/);
});

test('cadre-b-3 : deux sources lues, aucun compte → 0 prouvé pour 318, 322, 324, 251, 249, 247, 248 ; sans montant pour 316, 330, 350, tonnage, régimes et les « dont » de 39 decies (jamais 0 déduit de l’absence d’un compte 21)', () => {
  const l = lignesCadreB({ journal: jr() });
  for (const k of ['318', '322', '324', '251']) { const x = de(l, k); assert.equal(x.length, 1, k); assert.equal(x[0].centimes, 0, k); assert.match(x[0].raison, /aucun compte .* au journal de l'appli ni au grand livre du cabinet/, k); }
  for (const [m, d] of [['251', '249'], ['330', '247'], ['330', '248']]) assert.equal(de(l, m, d)[0].centimes, 0, d);
  for (const d of ['655', '643', '645', '647', '648', '641', '990', '649']) { const x = de(l, '350', d); assert.equal(x.length, 1, d); assert.equal(x[0].centimes, null, d); assert.match(x[0].raison, /crédit-bail/, d); }
  for (const k of ['316', '330', '350', '997', '998', '999']) assert.ok(de(l, k).length === 1 && de(l, k)[0].centimes === null, k);
  for (const d of ['986', '987', '989', '127', '138', '991', '181', '345', '344', '992', '993']) { const x = de(l, '342', d); assert.equal(x.length, 1, d); assert.equal(x[0].centimes, null); assert.match(x[0].raison, /CGI art\./); }
});

test('cadre-b-4 : compte vu au seul grand livre du cabinet → ligne sans montant qui le dit, jamais 0 (322 avec 6866, 2961)', () => {
  const l = lignesCadreB({ journal: jr({}, { 6866: [50, 0], 2961: [0, 50] }) }); // inventé
  const x = de(l, '322');
  assert.equal(x.length, 2); assert.ok(x.every((y) => y.centimes === null));
  assert.match(x[0].raison, /grand livre du cabinet seulement/); assert.match(x[0].raison, /219 I a quinquies/);
});

test('cadre-b-5 : 318 couvre aussi les autres amortissements : 6811 ou 28 seuls empêchent le 0 ; 2182 → véhicule', () => {
  let l = lignesCadreB({ journal: jr({ 6811: [10, 0] }) });
  assert.equal(de(l, '318')[0].centimes, null); assert.equal(de(l, '318')[0].motif, 'amortissement-autre');
  l = lignesCadreB({ journal: jr({ 2182: [10, 0] }) });
  assert.equal(de(l, '318')[0].motif, 'amortissement-vehicule'); assert.match(de(l, '318')[0].raison, /39-4/);
});

test('cadre-b-6 : loyer de véhicule (6135) → 330, jamais 318', () => {
  const l = lignesCadreB({ journal: jr({ 6135: [10, 0] }) });
  assert.ok(de(l, '330').some((x) => x.motif === 'loyer-vehicule'));
  assert.equal(de(l, '318')[0].centimes, 0);
});

test('cadre-b-7 : 6712 et 63514 chiffrés au débit du journal ; un crédit sur le compte → sans montant ; vu au cabinet seul → sans montant', () => {
  let l = lignesCadreB({ journal: jr({ 6712: [300, 0], 63514: [200, 0] }, { 6712: [300, 0] }) }); // inventé
  assert.equal(de(l, '330').find((x) => x.motif === 'amende').centimes, 300);
  assert.equal(de(l, '324').find((x) => x.motif === 'taxe-vehicules').centimes, 200);
  l = lignesCadreB({ journal: jr({ 6712: [300, 300] }) }); // inventé
  const a = de(l, '330').find((x) => x.motif === 'amende'); assert.equal(a.centimes, null); assert.match(a.raison, /crédit sur le compte/);
  l = lignesCadreB({ journal: jr({}, { 6712: [300, 0] }) }); // inventé
  assert.equal(de(l, '330').find((x) => x.motif === 'amende').centimes, null);
});

test('cadre-b-8 : 324 : CFE (63511) déductible n\'ouvre rien ; 6358 ou 637 → nature à lire ; 695 débiteur chiffré ; 695 créditeur → aucun montant ni seconde ligne d\'IS', () => {
  let l = lignesCadreB({ journal: jr({ 63511: [40, 0] }) }); // inventé
  assert.equal(de(l, '324').length, 1); assert.equal(de(l, '324')[0].centimes, 0);
  l = lignesCadreB({ journal: jr({ 6358: [40, 0], 6371: [5, 0] }) }); // inventé
  assert.equal(de(l, '324').filter((x) => x.motif === 'impot-nature').length, 2);
  l = lignesCadreB({ journal: jr({ 695: [70, 0] }) }); // inventé
  assert.equal(de(l, '324').find((x) => x.motif === 'impot-societes').centimes, 70);
  l = lignesCadreB({ journal: jr({ 695: [0, 70] }) }); // inventé
  const x = de(l, '324'); assert.equal(x.length, 1); assert.equal(x[0].centimes, null); assert.match(x[0].raison, /produit d'impôt/);
});

test('cadre-b-9 : intérêts (661) → ligne de 330 « dont 247 » sans montant ; 6616 seul ne l\'ouvre pas', () => {
  let l = lignesCadreB({ journal: jr({ 6615: [10, 0] }) });
  const x = de(l, '330', '247'); assert.equal(x.length, 1); assert.equal(x[0].centimes, null); assert.match(x[0].raison, /39-1-3°/); assert.match(x[0].raison, /212/);
  l = lignesCadreB({ journal: jr({ 6616: [10, 0] }) });
  assert.equal(de(l, '330', '247')[0].centimes, 0);
});

test('cadre-b-10 : dividendes (761) → 350 et 330 sans montant ; cession (775, 675) → 330 et 350', () => {
  const l = lignesCadreB({ journal: jr({}, { 761: [0, 10], 775: [0, 10] }) }); // inventé
  assert.ok(de(l, '350').some((x) => x.motif === 'dividendes-meres')); assert.ok(de(l, '330').some((x) => x.motif === 'quote-part-dividendes'));
  assert.ok(de(l, '350').some((x) => x.motif === 'plus-value-long-terme')); assert.ok(de(l, '330').some((x) => x.motif === 'cession-titres'));
});

test('cadre-b-11 : 251 / 249 : un débit de compte 21 au cabinet ou hors à-nouveaux au journal empêche le 0 ; un débit d\'à-nouveau seul non', () => {
  let l = lignesCadreB({ journal: jr({}, { 2131: [10, 0] }) });
  assert.equal(de(l, '251')[0].centimes, null); assert.equal(de(l, '251')[0].motif, 'entree-immeuble');
  const ouv = [{ origine: 'ouverture', source: 'an', lignes: [{ compte: '2131', debit: 10, credit: 0 }] }];
  l = lignesCadreB({ journal: jr({ 2131: [10, 0] }, { 1010: [0, 1] }, ouv) });
  assert.equal(de(l, '251')[0].centimes, 0);
  const achat = [{ origine: 'banque', source: 'x', lignes: [{ compte: '2131', debit: 10, credit: 0 }] }];
  l = lignesCadreB({ journal: jr({ 2131: [10, 0] }, { 1010: [0, 1] }, achat) });
  assert.equal(de(l, '251')[0].centimes, null);
  l = lignesCadreB({ journal: jr({ 6125: [10, 0] }) });
  assert.equal(de(l, '251', '249')[0].centimes, null);
});

test('cadre-b-12 : écritures prises par un motif existant (notaire, don, quote-part) → aucune nouvelle ligne ; case avec ligne existante → pas de ligne de case vide', () => {
  const ec = [{ origine: 'od', source: 'notaire-correction', lignes: [{ compte: '678', debit: 10, credit: 0 }] }];
  const l = lignesCadreB({ journal: jr({ 678: [10, 0] }, { 678: [10, 0] }, ec), existantes: [{ motif: 'notaire', case: '330' }] });
  assert.equal(de(l, '330').filter((x) => !x.dont).length, 0);
  const m = lignesCadreB({ journal: jr({ 678: [10, 0] }, { 1010: [0, 1] }, ec) });
  assert.equal(de(m, '330').filter((x) => !x.dont).length, 1); assert.match(de(m, '330').filter((x) => !x.dont)[0].raison, /pris par des lignes existantes/);
});

test('cadre-b-13 : réglage illisible → erreur au chargement', () => {
  const cb = structuredClone(LIASSE_IS.cadre_b);
  assert.throws(() => verifierCadreB({ ...cb, cases: [] }), /cases absentes/);
  const a = structuredClone(cb); a.cases[1].regles[0].prefixes = ['']; assert.throws(() => verifierCadreB(a), /préfixe/);
  const b = structuredClone(cb); b.cases.push(structuredClone(b.cases[0])); assert.throws(() => verifierCadreB(b), /en double/);
  const c = structuredClone(cb); c.cases[2].regles.push(structuredClone(c.cases[1].regles[0])); assert.throws(() => verifierCadreB(c), /motif en double/);
});

test('cadre-b-14 : chaque case d\'entrée du cadre B (hors 346, 356, 360 et sorties) est couverte par le réglage, chaque « dont » aussi', () => {
  const cl = req('../config/liasse-dependances.json').resultat_fiscal_classement;
  const m = motifsCadreB();
  for (const [id, t] of Object.entries(cl)) {
    if (id.startsWith('_') || t === 'sortie' || t === 'imputation' || id === '2033-B|346') continue;
    assert.ok(m[id] && m[id].length, `${id} sans motif`);
  }
});

// cfg et journal minimaux pour casesEntite (balance équilibrée, aucune banque en réglage → cause globale, attendue)
const cfgE = { comptes: {}, od: {} };
test('cadre-b-15 : liasse d\'entité : plus aucune raison « lot 2b3 » ni « lot C2-3 » au cadre B hors 346, 356, 360 ; « dont » = somme de ses lignes, mère jamais doublée ; tout reste à prouver', () => {
  const journal = jr({ 6712: [300, 0], 1010: [0, 300] }, { 6712: [300, 0], 1010: [0, 300] }); // inventé
  const corr = correctionsFiscales({ an: 2025, cfg: cfgE, journal, sci: null, sciCle: null });
  const r = casesEntite({ an: 2025, cfg: cfgE, journal, liasse: null, regles: LIASSE_IS, corrections: { lignes: [...corr.lignes, ...lignesCadreB({ journal, existantes: corr.lignes })] } });
  const cl = req('../config/liasse-dependances.json').resultat_fiscal_classement;
  const ids = Object.keys(cl).filter((id) => !id.startsWith('_') && !['sortie', 'imputation'].includes(cl[id]) && id !== '2033-B|346');
  for (const id of ids) assert.doesNotMatch(String(r.cases[id].raison), /lot 2b3|lot C2-3\)/, id);
  assert.equal(r.cases['2033-B|330'].statut, 'a-prouver');
  assert.equal(r.cases['2033-B|247'].appli, 0); assert.equal(r.cases['2033-B|248'].appli, 0);
  assert.equal(r.cases['2033-B|330'].appli, 3); // amende seule, chiffrée (300 centimes inventés)
  assert.equal(r.cases['2033-B|318'].appli, 0); assert.equal(r.cases['2033-B|318'].statut, 'a-prouver');
  assert.equal(r.cases['2033-B|342'].appli, null);
});

test('cadre-b-16 : une ligne sans case (journal des SCI absent) ne touche que 330 et 350, jamais les nouvelles cases', () => {
  const journal = jr({ 1010: [0, 0] });
  const corr = { lignes: [{ motif: 'journal', case: null, centimes: null, raison: 'journal de l\'exercice absent' }, ...lignesCadreB({ journal })] };
  const r = casesEntite({ an: 2025, cfg: cfgE, journal, liasse: null, regles: LIASSE_IS, corrections: corr });
  assert.doesNotMatch(r.cases['2033-B|318'].raison, /ligne de case inconnue|journal de l'exercice absent/);
  assert.equal(r.cases['2033-B|318'].appli, 0);
  assert.match(r.cases['2033-B|330'].raison, /journal : journal de l'exercice absent/); assert.equal(r.cases['2033-B|330'].appli, null);
});

test('cadre-b-17 : produit d\'impôt vu au seul cabinet (699 crédité) → ligne sans montant en 350, jamais en 324 ; 699 créditeur au journal → aucune seconde ligne en 350', () => {
  let l = lignesCadreB({ journal: jr({}, { 699: [0, 10] }) });
  assert.ok(de(l, '350').some((x) => x.motif === 'produit-impot-cabinet' && x.centimes === null)); assert.equal(de(l, '324')[0].centimes, 0);
  l = lignesCadreB({ journal: jr({ 699: [0, 10] }) });
  assert.ok(!de(l, '350').some((x) => x.motif === 'produit-impot-cabinet'));
  l = lignesCadreB({ journal: jr({ 695: [10, 0] }) });
  assert.ok(!de(l, '350').some((x) => x.motif === 'produit-impot-cabinet'));
});

test('cadre-b-18 : 251 et 39 decies : tout compte 21 débité (2181 compris) empêche le 0 ; 324 : 696 ou 698 débité → nature à lire ; 695 crédité au seul cabinet → sa seule ligne en 350, 324 sans montant (compte vu)', () => {
  let l = lignesCadreB({ journal: jr({}, { 2181: [10, 0] }) });
  assert.equal(de(l, '251')[0].centimes, null); assert.equal(de(l, '350', '655')[0].centimes, null);
  l = lignesCadreB({ journal: jr({}, { 696: [10, 0] }) });
  assert.equal(de(l, '324')[0].motif, 'impot-nature'); assert.equal(de(l, '324')[0].centimes, null);
  l = lignesCadreB({ journal: jr({}, { 695: [0, 10] }) });
  const a = de(l, '324'); assert.equal(a.length, 1); assert.equal(a[0].centimes, null); assert.match(a[0].raison, /produit d'impôt en 350/);
  assert.equal(de(l, '350').filter((x) => x.comptes && x.comptes.includes('695')).length, 1);
});

test('cadre-b-19 : reprise de provision (781) → 350 sans montant ; moins-value de cession (675) → 330 sans montant', () => {
  const l = lignesCadreB({ journal: jr({ 781: [0, 10] }, { 675: [10, 0] }) }); // inventé
  assert.ok(de(l, '350').some((x) => x.motif === 'reprise-provision' && x.centimes === null));
  assert.ok(de(l, '330').some((x) => x.motif === 'cession-titres' && x.centimes === null));
});

test('cadre-b-20 : correspondance du cabinet (champ appli) : un compte du cabinet rangé sous un compte de l\'appli déjà pris ne rouvre rien ; rangé sous un autre compte → ligne qui le dit ; écart calculé sur les lignes rangées', () => {
  const ec = [{ origine: 'od', source: 'qp-x', lignes: [{ compte: '655', debit: 10, credit: 0 }] }]; // inventé
  const j = jr({ 655: [10, 0] }, {}, ec); j.comparaison.lignes = [{ gl: '1010', gl_debit: 0, gl_credit: 1 }, { gl: '661', gl_debit: 10, gl_credit: 0, appli: ['655'] }];
  let l = lignesCadreB({ journal: j });
  assert.equal(de(l, '330', '247').length, 1); assert.equal(de(l, '330', '247')[0].centimes, null); assert.match(de(l, '330', '247')[0].raison, /tous pris/);
  const k = jr({ 512: [10, 0] }); k.comparaison.lignes = [{ gl: '1010', gl_debit: 0, gl_credit: 1 }, { gl: '503', gl_debit: 10, gl_credit: 0, appli: ['512'] }];
  l = lignesCadreB({ journal: k });
  const x = de(l, '330', '248'); assert.equal(x.length, 1); assert.equal(x[0].centimes, null); assert.match(x[0].raison, /rangé en 512 au journal de l'appli/);
  const m = jr({ 6712: [10, 0] }); m.comparaison.lignes = [{ gl: '1010', gl_debit: 0, gl_credit: 1 }, { gl: '671', gl_debit: 10, gl_credit: 0, appli: ['6712'] }];
  l = lignesCadreB({ journal: m });
  const y = de(l, '330').filter((z) => z.motif === 'amende'); assert.equal(y.length, 1); assert.equal(y[0].centimes, 10); assert.doesNotMatch(y[0].raison, /montants différents/); assert.match(y[0].raison, /journal de l'appli et grand livre du cabinet/);
});

test('cadre-b-21 : un compte 695 débité et crédité au journal → une seule ligne (350), aucune en 324 ; 695 seulement débité → seulement 324 chiffré', () => {
  let l = lignesCadreB({ journal: jr({ 695: [30, 10] }) }); // inventé
  const tous = l.filter((x) => (x.comptes || []).includes('695')); assert.equal(tous.length, 1); assert.equal(tous[0].case, '350');
  l = lignesCadreB({ journal: jr({ 695: [30, 0] }) });
  const d = l.filter((x) => (x.comptes || []).includes('695')); assert.equal(d.length, 1); assert.equal(d[0].case, '324'); assert.equal(d[0].centimes, 30);
});

test('cadre-b-22 : 0 de 324 avec la seule CFE : la raison dit que seuls des comptes admis sont vus ; 78 seul empêche le 0 de 322 ; titres immobilisés (27) → 248 ; 668 → 247', () => {
  let l = lignesCadreB({ journal: jr({ 63511: [10, 0] }) }); // inventé
  assert.equal(de(l, '324')[0].centimes, 0); assert.match(de(l, '324')[0].raison, /seuls des comptes admis par la règle : 63511/);
  l = lignesCadreB({ journal: jr({}, { 1010: [0, 1], 7815: [0, 10] }) });
  assert.equal(de(l, '322').length, 1); assert.equal(de(l, '322')[0].centimes, null); assert.match(de(l, '322')[0].raison, /7815/);
  l = lignesCadreB({ journal: jr({ 2721: [10, 0] }) });
  assert.equal(de(l, '330', '248')[0].motif, 'ecart-opc'); assert.equal(de(l, '330', '248')[0].centimes, null);
  l = lignesCadreB({ journal: jr({ 6688: [10, 0] }) });
  assert.equal(de(l, '330', '247')[0].motif, 'interets-autres'); assert.equal(de(l, '330', '247')[0].centimes, null);
});
