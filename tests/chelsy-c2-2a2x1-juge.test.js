// Lot C2-2a2-x1 : juge de la 2033-C cadre III (plus et moins-values) et montant collé au code, sur des pages inventées
// qui reprennent la mise en page réelle (ancre « Valeur d'actif », en-têtes, détail numéroté 1 à 10, trois lignes de codes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANGEES_2033C } from '../compta/preuves/liasse-pages.js';
import { juge2033C, lireCadreIII, lireCodesIsoles, montantsApres, RANGEES_2033C_III, VERSION_JUGE_IS } from '../compta/preuves/liasse-is-pages.js';

const CODES = RANGEES_2033C_III.flat();
const fr = (/** @type {number} */ n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const rang = (/** @type {string[]} */ r, /** @type {Record<string, number>} */ v) => r.map((c) => (v[c] ? `${c}   ${fr(v[c])}` : c)).join('          ');

/** page 2033-C inventée, cadre III seul ; options pour casser une règle à la fois */
function page({ v = /** @type {Record<string, number>} */ ({}), ancre = 'Valeur d\'actif *', ancres = 1, entete = 'Court terme *', detail = /** @type {string[]|null} */ (null), apresLigne = '' } = {}) {
  const L = ['DGFiP N° 2033-C 2026', ...RANGEES_2033C.map((r) => `   Ligne d'immobilisation   ${r.join('          ')}`), '   Nature des immobilisations'];
  for (let i = 0; i < ancres; i++) L.push(`   ${ancre}       Amortissements *        Valeur résiduelle          Prix de cession *`);
  L.push(`                 ${entete}          Long terme`, `${' '.repeat(50)}1          2          3          19 %          15 % ou 12,80 %          0%`, `${' '.repeat(50)}6          7          8`);
  L.push(...(detail || Array.from({ length: 10 }, (_, i) => `   ${i + 1}`)));
  L.push(`TO TAL ${rang(RANGEES_2033C_III[0], v)}`);
  if (apresLigne) L.push(apresLigne);
  L.push(`   Plus-values taxables à 19 %          (1) ${rang(RANGEES_2033C_III[1], v)}`.replace('(1) 579          590', '(1) 579          Régularisations 590'));
  L.push(`                    TOTAL          ${rang(RANGEES_2033C_III[2], v)}`);
  return L.join('\n');
}
const etat = (/** @type {any} */ j, /** @type {string} */ k) => j.cases[`2033-C|${k}`].etat;

test('C2-2a2-x1-1 : cadre III vide ancré : 17 cases à 0, aucune faute ; version du juge', () => {
  assert.match(VERSION_JUGE_IS, /^juge-is-a[23]/);
  const r = lireCadreIII(page());
  assert.equal(r.raison, null);
  assert.deepEqual(r.illisibles, []);
  assert.equal(Object.keys(r.cases).length, 17);
  const j = juge2033C(page());
  for (const k of CODES) assert.equal(etat(j, k), 'vide-ancre', k);
});

test('C2-2a2-x1-2 : cadre III imprimé : 582 = 578 − 580 juste ; 582 faux = contrôle faux, vides illisibles', () => {
  const v = { '578': 900, '580': 300, '582': 600, '584': 1000, '586': 400 }; // inventé
  const j = juge2033C(page({ v }));
  assert.equal(j.cases['2033-C|582'].valeur, 600); // inventé
  assert.ok(j.controles.some((c) => c.nom === '582 = 578 − 580' && c.ok));
  const f = juge2033C(page({ v: { ...v, '582': 650 } })); // inventé
  assert.ok(f.controles.some((c) => c.nom === '582 = 578 − 580' && !c.ok));
  assert.equal(etat(f, '582'), 'illisible');
  assert.equal(etat(f, '596'), 'illisible');
});

test('C2-2a2-x1-3 : ancre absente, en double, ou avec apostrophe typographique', () => {
  assert.equal(lireCadreIII(page({ ancre: 'Valeur brute *' })).illisibles.length, 17);
  assert.equal(lireCadreIII(page({ ancres: 2 })).illisibles.length, 17);
  assert.deepEqual(lireCadreIII(page({ ancre: 'Valeur d’actif *' })).illisibles, []);
});

test('C2-2a2-x1-4 : en-tête : libellé fixe admis, champ inconnu = cadre illisible', () => {
  assert.deepEqual(lireCadreIII(page({ entete: 'Court terme' })).illisibles, []);
  const r = lireCadreIII(page({ entete: 'Moyen terme' }));
  assert.equal(r.illisibles.length, 17);
  assert.match(String(r.raison), /en-tête/);
});

test('C2-2a2-x1-5 : détail : montant sur une ligne, numéro 10 manquant, numéros en désordre = cadre illisible', () => {
  const avec = Array.from({ length: 10 }, (_, i) => `   ${i + 1}`); avec[2] = '   3          Terrain          1 234'; // inventé
  assert.equal(lireCadreIII(page({ detail: avec })).illisibles.length, 17);
  assert.equal(lireCadreIII(page({ detail: Array.from({ length: 9 }, (_, i) => `   ${i + 1}`) })).illisibles.length, 17);
  const desordre = Array.from({ length: 10 }, (_, i) => `   ${i + 1}`); [desordre[3], desordre[4]] = [desordre[4], desordre[3]];
  assert.equal(lireCadreIII(page({ detail: desordre })).illisibles.length, 17);
});

test('C2-2a2-x1-6 : montant hors d\'une ligne de code entre 578 et 596 = vides du cadre illisibles, imprimées gardées', () => {
  const r = lireCadreIII(page({ v: { '584': 1000 }, apresLigne: '          1 234' })); // inventé
  assert.match(String(r.raison), /hors d’une ligne de code/);
  assert.ok(r.illisibles.includes('578'));
  assert.ok(!r.illisibles.includes('584'));
  const g = lireCadreIII(page().replace('TO TAL 578', '1 234   TO TAL 578')); // inventé
  assert.ok(g.illisibles.includes('578'));
});

test('C2-2a2-x1-7 : montant collé au code : à un espace (« ) » final admis) lu, renvoi « (2) » jamais un montant, préfixe à lettre jamais', () => {
  assert.deepEqual(lireCodesIsoles('Poste   986   1 234 ) 989', ['986'], ['989']).cases, { '986': 1234 }); // inventé
  assert.deepEqual(lireCodesIsoles('Poste   986   1 234 989', ['986'], ['989']).cases, { '986': 1234 }); // inventé
  assert.deepEqual(lireCodesIsoles('Poste   986          (2) 989', ['986'], ['989']).cases, { '986': 0 });
  assert.deepEqual(lireCodesIsoles('Poste   986          (2) 989   55', ['989'], []).cases, { '989': 55 }); // inventé
  assert.deepEqual(montantsApres('dont 380   1 234 ) 252', '380', ['252']), [1234]); // inventé
  assert.deepEqual(montantsApres('dont 380          (2) 252', '380', ['252']), []);
  assert.deepEqual(montantsApres('Report col. 2 380   77', '380', []), [77]); // inventé
});

test('C2-2a2-x1-8 : gardes de l\'ancre : 2e ancre hors du bloc, 578 avant l\'ancre, 596 avant 578 = cadre illisible (raison « ancre »)', () => {
  const T = page();
  const double = lireCadreIII(`${T}\n   Valeur d'actif`);
  assert.equal(double.illisibles.length, 17);
  assert.match(String(double.raison), /ancre/);
  const lignes = T.split('\n'), iA = lignes.findIndex((l) => /Valeur d'actif/.test(l)), i578 = lignes.findIndex((l) => /TO TAL 578/.test(l));
  const apres = [...lignes.slice(0, iA), ...lignes.slice(iA + 1), lignes[iA]].join('\n');
  assert.match(String(lireCadreIII(apres).raison), /ancre/);
  const i596 = lignes.findIndex((l) => /\b596\b/.test(l));
  const inverse = [...lignes.slice(0, i578), lignes[i596], ...lignes.slice(i578, i596)].join('\n');
  const r = lireCadreIII(inverse);
  assert.equal(r.illisibles.length, 17);
  assert.match(String(r.raison), /ancre/);
});

test('C2-2a2-x1-9 : renvoi « (2) » seul entre 578 et 596 = pas un montant ; numéro de détail à droite ou 1er champ chiffré = cadre illisible', () => {
  assert.deepEqual(lireCadreIII(page({ apresLigne: '          (2)' })).illisibles, []);
  const loin = Array.from({ length: 10 }, (_, i) => `   ${i + 1}`); loin[4] = `${' '.repeat(30)}5`;
  assert.equal(lireCadreIII(page({ detail: loin })).illisibles.length, 17);
  const chiffre = Array.from({ length: 10 }, (_, i) => `   ${i + 1}`); chiffre.splice(5, 0, '   Terrain lot 7');
  assert.equal(lireCadreIII(page({ detail: chiffre })).illisibles.length, 17);
});
