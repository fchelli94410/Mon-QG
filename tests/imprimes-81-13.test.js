// Lot imprimes-81-13 (28/12/2026) : « lues pareil deux fois » au lieu de « sûres », 2065 page 1 et 2561 précisés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { imprimesDuFoyer } from '../api/_feuille.js';
import { imprimesLus } from '../api/_config.js';

const lire = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));
const S = lire('imprimes-2026.json'), M = lire('mesures-2026.json');

test('IMP81-13 : écran perso : aucune case dite « sûre » sans recomptage sur le PDF ; nombres inchangés', () => {
  const p = /** @type {string[]} */ (imprimesDuFoyer(imprimesLus(S.millesime)));
  assert.ok(!p.some((t) => /sûres?/.test(t.split(' : ').slice(0, 3).join(' : '))));
  for (const [n, a, b] of [['2086', 27, 39], ['3916', 51, 21], ['3916-bis', 51, 21]]) assert.equal(p.filter((t) => t.startsWith(`${n} : liste 2026 lue : ${a} lues pareil deux fois, ${b} à relire : `)).length, 1, String(n));
  assert.ok(!p.some((t) => t.startsWith('DRI : liste')));
});

test('IMP81-13 : 2065 : contrôle impossible, liste EDI-TDFC non consultée ; DSEA : origine du tableau', () => {
  const x = S.statuts_81['2065'];
  assert.equal(x.statut, 'impossible'); assert.match(x.raison, /contrôle automatique impossible/); assert.match(x.raison, /EDI-TDFC \(liste officielle des zones\), non consultée/);
  assert.match(S.statuts_81.DRI.hors_notice.DSEA, /tableau de correspondance des revenus 2024 \(impots\.gouv\.fr, copie du 15\/12\/2026\)/);
});

/** Erreurs du lien entre mesures et parutions 2027. @param {any} m @param {any} s @returns {string[]} */
function erreursLien(m, s) {
  return m.declarations.flatMap((/** @type {any} */ d) => {
    const l = (d.cases && d.cases.formulaires) || [], t = String((d.cases && d.cases.statut) || ''), n = `${d.entite} ${d.formulaire}`;
    const relue = l.length > 0 && l.every((/** @type {string} */ f) => (s.millesime2027[f] || {}).statut === 'paru, relu');
    return [relue && /à revoir/.test(t) ? `${n} : relue mais « à revoir »` : '', !relue && /paru, relu/.test(t) ? `${n} : dite relue à tort` : ''].filter(Boolean);
  });
}

test('IMP81-13 : une déclaration dite « paru, relu » l’est dans millesime2027 ; relue, elle ne dit jamais « à revoir »', () => {
  assert.deepEqual(erreursLien(M, S), []);
  const st = (/** @type {string} */ f) => M.declarations.filter((/** @type {any} */ d) => d.formulaire === f).map((/** @type {any} */ d) => d.cases.statut);
  assert.equal(st('2561').length, 2); for (const t of st('2561')) assert.match(t, /^modèle des revenus 2026, déposés en 2027 : paru, relu/);
  for (const t of [...st('2777'), ...st('2042')]) assert.match(t, /à revoir au millésime 2027/);
  for (const t of [...st('2065'), ...st('CA3')]) assert.match(t, /sera vérifiée|à revérifier/);
  const c = JSON.parse(JSON.stringify(S)); c.millesime2027['2561 bis'].statut = 'en attente : pas encore paru'; assert.equal(erreursLien(M, c).length, 2, 'panne vue : parution retirée');
  delete c.millesime2027['2561 bis']; assert.equal(erreursLien(M, c).length, 2, 'panne vue : statut absent');
  const m = JSON.parse(JSON.stringify(M)); m.declarations.find((/** @type {any} */ d) => d.formulaire === '2561').cases.statut = 'modèle 2026, à revoir au millésime 2027'; assert.equal(erreursLien(m, S).length, 1, 'panne vue : « à revoir »');
  m.declarations.find((/** @type {any} */ d) => d.formulaire === '2561').cases = {}; assert.deepEqual(erreursLien(m, S), [], 'sans formulaires : jamais prise pour relue');
});
