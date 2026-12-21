// Lots C2-2a2-z1a et z1b : nombre sans séparateur jamais ignoré par lireCodesIsoles ; juge de la 2033-E (effectifs, valeur ajoutée)
// sur une page inventée qui reprend la mise en page réelle (un code par ligne, totaux « TOTAL 1 106 », en-tête et cadre CVAE hors zone).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juge2033E, lireCadreE, lireCodesIsoles, CODES_2033E_NOMBRES, CODES_2033E_MONTANTS, VERSION_JUGE_IS } from '../compta/preuves/liasse-is-pages.js';
import { verifierListe } from '../compta/faits/liasse-cases.js';

const fr = (/** @type {number} */ n) => (n < 0 ? `(${fr(-n)})` : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
const TOTAUX = /** @type {Record<string, string>} */ ({ '106': 'TOTAL 1', '144': 'TOTAL 2', '152': 'TOTAL 3', '137': 'TOTAL 1 + TOTAL 2 - TOTAL 3' });
/**
 * page 2033-E inventée ; v = valeur imprimée par code (nombre ou texte brut)
 * @param {{ v?: Record<string, number|string>, avant?: string, ancre?: string, sans117?: boolean }} o
 */
function page({ v = {}, avant = '', ancre = 'DECLARATION DES EFFECTIFS', sans117 = false } = {}) {
  const L = ['                    5            DETERMINATION DES EFFECTIFS          DGFiP N° 2033-E 2026',
    '  Exercice ouvert le :    01012025     et clos le :   31122025          Durée en nombre de mois          12', `  ${ancre}`];
  for (const k of [...CODES_2033E_NOMBRES, ...CODES_2033E_MONTANTS]) {
    if (k === '117' && sans117) continue;
    const lib = TOTAUX[k] ? `${' '.repeat(80)}${TOTAUX[k]} ${k}` : '   Libellé de la ligne'.padEnd(140) + k;
    const val = v[k] === undefined ? '' : `          ${typeof v[k] === 'number' ? fr(Number(v[k])) : v[k]}`;
    L.push((k === avant ? '   1234   ' : '') + lib + val);
  }
  L.push('   M ono établissement au sens de la CVAE          020          X', '   Période de référence          024          01012025          160          31122025');
  L.push('  2    BIC-RS 2033 E - Valeur ajoutée    25');
  return L.join('\n');
}
const et = (/** @type {any} */ j, /** @type {string} */ k) => j.cases[`2033-E|${k}`];

test('C2-2a2-z1-1 : vides ancrées (26) ; en-tête, cadre CVAE et pied de page hors zone ; version', () => {
  assert.match(VERSION_JUGE_IS, /^juge-is-a(2z|3)/);
  const r = lireCadreE(page());
  assert.equal(r.raison, null);
  assert.deepEqual(r.illisibles, []);
  const j = juge2033E(page());
  for (const k of [...CODES_2033E_NOMBRES, ...CODES_2033E_MONTANTS]) assert.equal(et(j, k).etat, 'vide-ancre', k);
  assert.equal([...CODES_2033E_NOMBRES, ...CODES_2033E_MONTANTS].filter((k) => et(j, k)).length, 26);
});

test('C2-2a2-z1-2 : totaux « TOTAL 1 106 » lus ; 137 négatif ; contrôles justes puis faux', () => {
  const v = { '125': 2970, '152': 2970, '137': -2970 }; // inventé
  const j = juge2033E(page({ v }));
  assert.equal(et(j, '137').valeur, -2970); // inventé
  assert.ok(j.controles.every((c) => c.ok), JSON.stringify(j.controles.filter((c) => !c.ok)));
  const f137 = juge2033E(page({ v: { ...v, '137': -2900 } })); // inventé
  assert.ok(f137.controles.some((c) => c.nom === '137 = 106 + 144 − 152' && !c.ok));
  const f106 = juge2033E(page({ v: { ...v, '108': 500 } })); // inventé
  assert.ok(f106.controles.some((c) => c.nom === '106 = 108 + 118 + 119' && !c.ok));
  assert.equal(et(f106, '118').etat, 'illisible');
  const f144 = juge2033E(page({ v: { ...v, '153': 40 } })); // inventé
  assert.ok(f144.controles.some((c) => c.nom === '144 = Σ autres produits' && !c.ok));
  const f152 = juge2033E(page({ v: { ...v, '150': 40 } })); // inventé
  assert.ok(f152.controles.some((c) => c.nom === '152 = Σ charges' && !c.ok));
});

test('C2-2a2-z1-3 : « 3 125 » à droite de 117 est un montant (jamais 3 collé à 125) ; deux codes sur une ligne = illisibles', () => {
  const r = lireCadreE(page({ v: { '117': '3 125' } })); // inventé
  assert.equal(r.cases['117'], 3125); // inventé
  assert.equal(r.cases['125'], 0);
  const deux = lireCadreE(page().replace(/^(.*\b121)$/m, '$1          145'));
  assert.ok(deux.illisibles.includes('121'));
});

test('C2-2a2-z1-4 : nombres : « 3,5 » lu, « 1 234 » illisible ; dont 657 > 376 = faux ; montant « 1234 » illisible', () => {
  assert.equal(lireCadreE(page({ v: { '376': '3,5' } })).cases['376'], 3.5); // inventé
  assert.ok(lireCadreE(page({ v: { '376': '1 234' } })).illisibles.includes('376')); // inventé
  const dont = juge2033E(page({ v: { '376': '2', '657': '3' } })); // inventé
  assert.ok(dont.controles.some((c) => c.nom === '657 ≤ 376 (dont)' && !c.ok));
  assert.ok(dont.controles.some((c) => c.nom === '651 ≤ 376 (dont)' && c.ok));
  const d651 = juge2033E(page({ v: { '376': '2', '651': '3' } })); // inventé
  assert.ok(d651.controles.some((c) => c.nom === '651 ≤ 376 (dont)' && !c.ok));
  assert.ok(lireCadreE(page({ v: { '108': '1234' } })).illisibles.includes('108')); // inventé
  assert.ok(lireCadreE(page({ v: { '108': 'X' } })).illisibles.includes('108'));
});

test('C2-2a2-z1-5 : orphelin « 1234 » ou « X » hors code = cases lues 0 illisibles, imprimées gardées ; code seul et libellé à chiffre jamais orphelins', () => {
  const r = lireCadreE(page({ v: { '125': 2970 }, avant: '146' })); // inventé
  assert.match(String(r.raison), /orphelin/);
  assert.ok(r.illisibles.includes('108'));
  assert.equal(r.cases['125'], 2970); // inventé
  const x = lireCadreE(page().replace('  DECLARATION DES EFFECTIFS', '  DECLARATION DES EFFECTIFS\n          X'));
  assert.ok(x.illisibles.includes('108'));
  assert.equal(lireCadreE(page().replace('  DECLARATION DES EFFECTIFS', '  DECLARATION DES EFFECTIFS\n   Article 1586 du CGI')).raison, null);
});

test('C2-2a2-z1-6 : ancre absente ou casse différente, 117 absent, deux pages = cases illisibles ; 117 vide avec 137 positif = illisible', () => {
  assert.equal(lireCadreE(page({ ancre: 'Declaration des effectifs' })).illisibles.length, 26);
  assert.equal(lireCadreE(page({ sans117: true })).illisibles.length, 26);
  const L = page().split('\n'), i117 = L.findIndex((l) => /\b117$/.test(l));
  const avantAncre = [L[0], L[i117], ...L.slice(1, i117), ...L.slice(i117 + 1)].join('\n');
  assert.equal(lireCadreE(avantAncre).illisibles.length, 26);
  assert.equal(Object.values(juge2033E(null).cases).filter((c) => c.etat === 'illisible').length, 33);
  const pos = juge2033E(page({ v: { '108': 1000, '106': 1000, '137': 1000 } })); // inventé
  assert.equal(et(pos, '117').etat, 'illisible');
  assert.match(et(pos, '117').raison, /à vérifier/);
  assert.equal(et(juge2033E(page({ v: { '108': 1000, '106': 1000, '137': 1000, '117': 1000 } })), '117').valeur, 1000); // inventé
});

test('C2-2a2-z1-7 : lireCodesIsoles : « 1234 », « 1.234 », « 12 34 » = illisible ; « (2) », « - » et libellé à chiffre ignorés ; « (1 234) » lu ; après l\'arrêt sans effet', () => {
  for (const t of ['1234', '1.234', '12 34']) assert.deepEqual(lireCodesIsoles(`Poste   986   ${t}   989`, ['986'], ['989']).illisibles, ['986'], t);
  assert.deepEqual(lireCodesIsoles('Poste   986   (2)   989', ['986'], ['989']).cases, { '986': 0 });
  assert.deepEqual(lireCodesIsoles('Poste   986   art. 39-4   989', ['986'], ['989']).cases, { '986': 0 });
  assert.deepEqual(lireCodesIsoles('Poste   986   (1 234)   989', ['986'], ['989']).cases, { '986': -1234 }); // inventé
  assert.deepEqual(lireCodesIsoles('Poste   986   989   1234', ['986'], ['989']).cases, { '986': 0 });
});

test('C2-2a2-z1-8 : liste des cases : type hors liste fermée refusé ; 4 nombres de la 2033-E typés', () => {
  const base = { version: 'v', minimum: 1, cases: [{ formulaire: '2033-E', cadre: 'Effectifs', case: '376', libelle: 'x', type: 'entier' }] };
  assert.throws(() => verifierListe(base), /type inconnu/);
  assert.doesNotThrow(() => verifierListe({ ...base, cases: [{ ...base.cases[0], type: 'nombre' }] }));
});
