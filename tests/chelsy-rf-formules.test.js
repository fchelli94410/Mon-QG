// Lot chelsy-rf-formules : résultat fiscal du 2033-B cadre B (312, 314, 352, 354, 370, 372) calculé par l'appli à partir des cases
// d'entrée (config/liasse-dependances.json › resultat_fiscal). Données inventées (montants).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resultatFiscal } from '../compta/faits/liasse-entite.js';

const RF = createRequire(import.meta.url)('../config/liasse-dependances.json').resultat_fiscal;
const ENTREES = [...new Set(Object.entries(RF).filter(([k]) => !k.startsWith('_')).flatMap(([, d]) => [...(d.plus || []), ...(d.moins || [])]))];
const SORTIES = ['312', '314', '352', '354', '370', '372'].map((k) => `2033-B|${k}`);
/** toutes les entrées justes à 0, plaquette lue à 0 ; o = surcharges { id: champs } */
const jeu = (/** @type {Record<string, any>} */ o = {}) => {
  /** @type {Record<string, any>} */ const c = {};
  for (const id of [...ENTREES, ...SORTIES]) c[id] = { appli: 0, statut: 'juste', imprime: 0, raison: null, cause: null, juge: 'a-verifier' };
  for (const id of SORTIES) c[id] = { appli: null, statut: 'a-prouver', imprime: 0, raison: 'hors calcul', cause: null, juge: 'a-verifier' };
  for (const [id, x] of Object.entries(o)) c[id] = { ...c[id], ...x };
  return c;
};

test('rf-formules-1 : bénéfice → 352, déficit → 354, l\'autre à 0 ; somme nulle → 0 et 0', () => {
  let r = resultatFiscal(jeu({ '2033-B|310': { appli: 1000 }, '2033-B|330': { appli: 200 }, '2033-B|350': { appli: 300 } }), []); // inventé
  assert.deepEqual(SORTIES.map((id) => r[id].appli), [1000, 0, 900, 0, 900, 0]);
  r = resultatFiscal(jeu({ '2033-B|310': { appli: -500 }, '2033-B|997': { appli: 100 } }), []); // inventé
  assert.deepEqual(SORTIES.map((id) => r[id].appli), [0, 500, 0, 600, 0, 600]);
  r = resultatFiscal(jeu({ '2033-B|310': { appli: 100 }, '2033-B|350': { appli: 100 } }), []); // inventé
  assert.deepEqual(SORTIES.map((id) => r[id].appli), [100, 0, 0, 0, 0, 0]);
});

test('rf-formules-2 : réintégrations et déductions de l\'imprimé comptées une fois (251, 998, 999, 997, 342) ; « dont » de 330, 251, 342 et 350 jamais', () => {
  const plus = ['316', '318', '322', '324', '330', '251', '998', '999'], moins = ['997', '342', '350'];
  for (const k of plus) assert.equal(resultatFiscal(jeu({ [`2033-B|${k}`]: { appli: 7 } }), [])['2033-B|352'].appli, 7, k);
  for (const k of moins) assert.equal(resultatFiscal(jeu({ [`2033-B|${k}`]: { appli: 7 } }), [])['2033-B|354'].appli, 7, k);
  for (const k of ['249', '247', '248', '986', '138', '346', '655', '641', '643', '645', '647', '648', '649', '990']) assert.ok(!ENTREES.includes(`2033-B|${k}`), `${k} = détail, non compté`);
});

test('rf-formules-3 : entrée à prouver chiffrée → montant calculé, statut à prouver, raison qui la nomme', () => {
  const r = resultatFiscal(jeu({ '2033-B|310': { appli: 1000, statut: 'a-prouver' } }), []); // inventé
  assert.equal(r['2033-B|352'].appli, 1000); assert.equal(r['2033-B|352'].statut, 'a-prouver');
  assert.match(r['2033-B|352'].raison, /dépend de 2033-B\|312 à prouver/);
  assert.match(r['2033-B|312'].raison, /dépend de 2033-B\|310 à prouver/);
});

test('rf-formules-4 : entrée null (non calculée) → case null, jamais 0 ; 360 ou 356 sans source → 370 / 372 null', () => {
  const r = resultatFiscal(jeu({ '2033-B|316': { appli: null, statut: 'a-prouver' }, '2033-B|360': { appli: null, statut: 'a-prouver' } }), []);
  for (const k of ['352', '354', '370', '372']) { assert.equal(r[`2033-B|${k}`].appli, null, k); assert.equal(r[`2033-B|${k}`].statut, 'a-prouver', k); }
  assert.equal(r['2033-B|312'].appli, 0);
  const s = resultatFiscal(jeu({ '2033-B|356': { appli: null, statut: 'a-prouver' } }), []);
  assert.equal(s['2033-B|372'].appli, null); assert.match(s['2033-B|372'].raison, /2033-B\|356/);
  assert.equal(s['2033-B|370'].appli, 0);
});

test('rf-formules-5 : entrée absente de la liste → case null à prouver', () => {
  const c = jeu(); delete c['2033-B|342'];
  const r = resultatFiscal(c, []);
  assert.equal(r['2033-B|352'].appli, null); assert.match(r['2033-B|352'].raison, /2033-B\|342 absente/);
});

test('rf-formules-6 : tout juste → comparé à la plaquette : juste, écart, illisible ; cause globale → à prouver', () => {
  let r = resultatFiscal(jeu({ '2033-B|310': { appli: 50 }, '2033-B|312': { imprime: 50 }, '2033-B|352': { imprime: 49 }, '2033-B|370': { imprime: null } }), []); // inventé
  assert.equal(r['2033-B|312'].statut, 'juste'); assert.equal(r['2033-B|312'].raison, null);
  assert.equal(r['2033-B|352'].statut, 'ecart'); assert.match(r['2033-B|352'].raison, /appli 50 €, plaquette 49 €/);
  assert.equal(r['2033-B|370'].statut, 'a-prouver'); // dépend de 352 en écart
  r = resultatFiscal(jeu({ '2033-B|370': { imprime: null } }), []);
  assert.equal(r['2033-B|370'].statut, 'illisible');
  r = resultatFiscal(jeu(), ['cause globale inventée']);
  assert.ok(SORTIES.every((id) => r[id].statut === 'a-prouver' && /cause globale inventée/.test(r[id].raison)));
});

test('rf-formules-7 : 360 supérieure à 352 → 370 null et incohérence dite, jamais négative', () => {
  const r = resultatFiscal(jeu({ '2033-B|310': { appli: 100 }, '2033-B|360': { appli: 300 } }), []); // inventé
  assert.equal(r['2033-B|370'].appli, null); assert.equal(r['2033-B|370'].statut, 'a-prouver'); assert.match(r['2033-B|370'].raison, /négati/);
});

test('rf-formules-8 : champs de la case gardés (imprime, comptes, repris_depose) ; cases hors liasse ignorées', () => {
  const c = jeu({ '2033-B|352': { comptes: ['x'], repris_depose: { euros: 0 } } }); delete c['2033-B|372'];
  const r = resultatFiscal(c, []);
  assert.deepEqual(r['2033-B|352'].comptes, ['x']); assert.deepEqual(r['2033-B|352'].repris_depose, { euros: 0 });
  assert.ok(!('2033-B|372' in r));
});

test('rf-formules-9 : chaque case du cadre B de la 2033-B est classée (imprimé 2033-SD 2026) et le classement suit les formules', () => {
  const req = createRequire(import.meta.url);
  const CL = Object.fromEntries(Object.entries(req('../config/liasse-dependances.json').resultat_fiscal_classement).filter(([k]) => !k.startsWith('_')));
  const cadreB = req('../config/liasse-cases.json').cases.filter((/** @type {any} */ x) => x.formulaire === '2033-B' && x.cadre.startsWith('B')).map((/** @type {any} */ x) => `2033-B|${x.case}`);
  for (const id of cadreB) assert.ok(id in CL, `${id} non classée`);
  for (const id of Object.keys(CL)) assert.ok(cadreB.includes(id), `${id} classée mais absente du cadre B`);
  const plus = RF['2033-B|352'].plus, moins = RF['2033-B|352'].moins;
  for (const [id, cl] of Object.entries(CL)) {
    if (cl === 'reintegration') assert.ok(plus.includes(id), id);
    else if (cl === 'deduction') assert.ok(moins.includes(id), id);
    else if (cl === 'sortie') assert.ok(id in RF, id);
    else if (cl === 'imputation') assert.ok(RF['2033-B|370'].moins.includes(id) || RF['2033-B|372'].moins.includes(id), id);
    else { assert.match(cl, /^dont 2033-B\|\d+$/, id); assert.ok(!ENTREES.includes(id), `${id} détail compté à part`); assert.ok(cl.slice(5) in CL, id); }
  }
  for (const id of [...plus, ...moins]) assert.ok(['reintegration', 'deduction', 'sortie'].includes(CL[id]) || id === '2033-B|310', id);
});
