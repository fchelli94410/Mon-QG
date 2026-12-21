// Lot C2-2a2-z2a : lecture du cadre CVAE mono-établissement de la 2033-E (020, 022, 023, 026, 024, 160, 186), sans contrôle propre.
// Page inventée qui reprend la mise en page réelle (un code par ligne, paire 024 / 160 sur une ligne, cadre vide en 2025).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juge2033E, lireCadreE, lireCadreCvae, CODES_2033E_CVAE, CODES_2033E_NOMBRES, CODES_2033E_MONTANTS, VERSION_JUGE_IS } from '../compta/preuves/liasse-is-pages.js';
import { verifierListe, LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const TOTAUX = /** @type {Record<string, string>} */ ({ '106': 'TOTAL 1', '144': 'TOTAL 2', '152': 'TOTAL 3', '137': 'TOTAL 1 + TOTAL 2 - TOTAL 3' });
/**
 * page 2033-E inventée ; c = champs imprimés à droite de chaque code CVAE ; gauche = champ ajouté à gauche d'un code
 * @param {{ c?: Record<string, string>, gauche?: Record<string, string>, sans?: string[], libre?: string, v137?: string }} o
 */
function page({ c = {}, gauche = {}, sans = [], libre = '', v137 = '' } = {}) {
  const L = ['                    5            DETERMINATION DES EFFECTIFS          DGFiP N° 2033-E 2026', '  DECLARATION DES EFFECTIFS'];
  for (const k of [...CODES_2033E_NOMBRES, ...CODES_2033E_MONTANTS]) {
    if (sans.includes(k)) continue;
    L.push((TOTAUX[k] ? `${' '.repeat(80)}${TOTAUX[k]} ${k}` : '   Libellé de la ligne'.padEnd(140) + k) + (k === '137' && v137 ? `          ${v137}` : ''));
  }
  const v = (/** @type {string} */ k) => (c[k] ? `          ${c[k]}` : '');
  const g = (/** @type {string} */ k) => (gauche[k] ? `   ${gauche[k]}   ` : '');
  L.push('                Cadre réservé au mono établissement au sens de la CVAE',
    '  le cadre ci-dessous et la ligne 117 (ci-dessus). Vous serez alors dispensé du dépôt de la déclaration 1330-CVAE-SD.');
  const lignes = [['020', `  ${g('020')}M ono établissement au sens de la CVAE          020${v('020')}`],
    ['022', `  ${g('022')}Chiffre d'affaires de référence CVAE`.padEnd(140) + `022${v('022')}`],
    ['023', `  ${g('023')}Effectifs au sens de la CVAE`.padEnd(140) + `023${v('023')}`],
    ['026', `  ${g('026')}Chiffre d'affaires du groupe économique (art. 223 A du CGI)`.padEnd(140) + `026${v('026')}`],
    ['024', `  ${g('024')}Période de référence          024${v('024')}          160${v('160')}`],
    ['186', `  ${g('186')}Date de cessation (de l'activité soumise à la CVAE)          186${v('186')}`]];
  for (const [k, l] of lignes) {
    if (k === '186' && libre) L.push(libre); // ligne libre dans la zone, avant 186
    if (!sans.includes(k)) L.push(l);
  }
  L.push('  2    BIC-RS 2033 E - Valeur ajoutée    25');
  return L.join('\n');
}
const et = (/** @type {any} */ j, /** @type {string} */ k) => j.cases[`2033-E|${k}`];

test('C2-2a2-z2a-1 : cadre vide = 7 vides ancrées ; dates null (jamais 0, jamais imprime) ; version ; 33 cases sur la page', () => {
  assert.match(VERSION_JUGE_IS, /^juge-is-a(2z2a|3)/);
  assert.deepEqual([...CODES_2033E_CVAE].sort(), ['020', '022', '023', '024', '026', '160', '186']);
  const r = lireCadreCvae(page(), lireCadreE(page()).ligne117);
  assert.deepEqual(r.illisibles, []);
  assert.deepEqual(r.cases, { '020': 0, '022': 0, '023': 0, '026': 0, '024': null, '160': null, '186': null });
  const j = juge2033E(page());
  for (const k of ['020', '022', '023', '026']) assert.deepEqual(et(j, k), { valeur: 0, etat: 'vide-ancre', raison: null }, k);
  for (const k of ['024', '160', '186']) assert.deepEqual(et(j, k), { valeur: null, etat: 'vide-ancre', raison: null }, k);
  assert.equal(Object.keys(j.cases).length, 33);
  assert.ok(j.controles.every((x) => x.ok));
});

test('C2-2a2-z2a-2 : coche : tout champ (« X » compris) illisible, jamais 1', () => {
  for (const m of ['X', 'V', '1']) {
    const j = juge2033E(page({ c: { '020': m } }));
    assert.equal(et(j, '020').etat, 'illisible', m);
    assert.equal(et(j, '020').valeur, null);
  }
});

test('C2-2a2-z2a-3 : dates : JJ/MM/AAAA réelle lue AAAAMMJJ ; JJMMAAAA, 31/02, « 0 », deux champs illisibles', () => {
  const j = juge2033E(page({ c: { '024': '01/01/2025', '160': '31/12/2025', '186': '30/06/2025' } })); // inventé
  assert.deepEqual(et(j, '024'), { valeur: 20250101, etat: 'imprime', raison: null });
  assert.equal(et(j, '160').valeur, 20251231);
  assert.equal(et(j, '186').valeur, 20250630);
  for (const d of ['31122025', '31/02/2025', '0', '00/00/0000', '31/12/25', '31/12/2025 X']) {
    const r = lireCadreCvae(page({ c: { '186': d } }), lireCadreE(page()).ligne117);
    assert.ok(r.illisibles.includes('186'), d);
    assert.ok(!('186' in r.cases), d);
  }
  const p = page({ c: { '024': '31/02/2025' } });
  assert.ok(lireCadreCvae(p, lireCadreE(p).ligne117).illisibles.includes('024'));
});

test('C2-2a2-z2a-4 : montants et nombre lus à droite du code ; « 0 » imprimé = 0 vide-ancre ; forme fausse illisible', () => {
  const j = juge2033E(page({ c: { '022': '12 500', '026': '0', '023': '3' } })); // inventé
  assert.equal(et(j, '022').valeur, 12500); // inventé
  assert.equal(et(j, '022').etat, 'imprime');
  assert.deepEqual(et(j, '026'), { valeur: 0, etat: 'vide-ancre', raison: null });
  assert.equal(et(j, '023').valeur, 3);
  assert.equal(et(juge2033E(page({ c: { '023': '3 2' } })), '023').etat, 'illisible');
  assert.equal(et(juge2033E(page({ c: { '022': 'abc' } })), '022').etat, 'illisible');
});

test('C2-2a2-z2a-5 : orphelins (nombre, date, « X » à gauche ou ligne sans code) : cases lues 0 ou null illisibles, imprimées gardées', () => {
  for (const o of [{ gauche: { '020': 'X' } }, { gauche: { '186': '01/01/2025' } }, { gauche: { '022': '500' } }, { libre: '        750' }, { libre: '     12/03/2025' }, { libre: '   X' }]) { // inventé
    const j = juge2033E(page({ ...o, c: { '022': '9 000' } })); // inventé
    for (const k of ['020', '023', '026', '024', '160', '186']) assert.equal(et(j, k).etat, 'illisible', `${JSON.stringify(o)} ${k}`);
    if (!o.gauche || !o.gauche['022']) assert.equal(et(j, '022').valeur, 9000, JSON.stringify(o)); // inventé
  }
  // libellé avec lettres : jamais orphelin
  const j = juge2033E(page({ libre: '  (cf notice de la déclaration n°1330-CVAE-SD), veuillez compléter' }));
  assert.equal(et(j, '186').etat, 'vide-ancre');
});

test('C2-2a2-z2a-6 : 117 ou 186 absent, code en double, deux codes sur une ligne (hors 024/160) = illisibles', () => {
  const sans117 = juge2033E(page({ sans: ['117'] }));
  for (const k of CODES_2033E_CVAE) assert.equal(et(sans117, k).etat, 'illisible', k);
  assert.equal(lireCadreE(page({ sans: ['117'] })).ligne117, null);
  const sans186 = juge2033E(page({ sans: ['186'] }));
  for (const k of CODES_2033E_CVAE) assert.equal(et(sans186, k).etat, 'illisible', k);
  const deux186 = page() + '\n  Date de cessation          186';
  for (const k of CODES_2033E_CVAE) assert.equal(et(juge2033E(deux186), k).etat, 'illisible', k);
  const double = page({ libre: '  Effectifs au sens de la CVAE          023' });
  assert.equal(et(juge2033E(double), '023').etat, 'illisible');
  const deux = page().replace(/^(.*\b023)$/m, '$1          026');
  const r = lireCadreCvae(deux, lireCadreE(deux).ligne117);
  assert.ok(r.illisibles.includes('023') && r.illisibles.includes('026'));
  // 186 avant 117 : zone vide = 7 illisibles
  const avant = page({ sans: ['186'] }).replace('  DECLARATION DES EFFECTIFS', '  Date de cessation          186\n  DECLARATION DES EFFECTIFS');
  for (const k of CODES_2033E_CVAE) assert.ok(lireCadreCvae(avant, lireCadreE(avant).ligne117).illisibles.includes(k), k);
});

test('C2-2a2-z2a-7 : contrôle faux de la page : dates null et cases vides illisibles, date imprimée gardée', () => {
  const j = juge2033E(page({ v137: '500', c: { '024': '01/01/2025' } })); // inventé
  assert.ok(j.controles.some((x) => !x.ok));
  for (const k of ['160', '186', '020', '022']) assert.deepEqual(et(j, k).etat, 'illisible', k);
  assert.equal(et(j, '160').valeur, null);
  assert.equal(et(j, '024').valeur, 20250101);
});

test('C2-2a2-z2a-8 : config v3 : types des 5 cases ; type inconnu refusé', () => {
  assert.match(LIASSE_CASES.version, /^liasse-cases-2026-v[34]$/);
  const t = Object.fromEntries(LIASSE_CASES.cases.filter((c) => c.cadre === 'CVAE mono-établissement').map((c) => [c.case, c.type || 'montant']));
  assert.deepEqual(t, { '020': 'coche', '022': 'montant', '023': 'nombre', '026': 'montant', '024': 'date', '160': 'date', '186': 'date' });
  assert.throws(() => verifierListe({ version: 'x', minimum: 1, cases: [{ formulaire: '2033-E', cadre: 'c', case: '020', libelle: 'l', type: 'case' }] }), /type inconnu/);
});
