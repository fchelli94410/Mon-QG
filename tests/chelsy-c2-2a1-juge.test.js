// Lot C2-2a1 : juge de la liasse IS (2033-A, B, C I-II, D I-A) lu sur le texte « pdftotext -layout » de la plaquette.
// Pages inventées qui reprennent la mise en page réelle (net imprimé sans code, montant collé au code suivant, codes empilés).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireActif, lireCodesIsoles, juge2033A, juge2033B, juge2033D, jugeLiasseA1, tolerance, pageDe, ENTETES, B_EN_PLUS } from '../compta/preuves/liasse-is-pages.js';
import { RANGEES_ACTIF, CODES_PASSIF, RANGEES_2033D } from '../compta/preuves/liasse-pages.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const fr = (/** @type {number} */ n) => (n < 0 ? `(${fr(-n)})` : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
const droite = (/** @type {string} */ l, /** @type {string} */ t, /** @type {number} */ fin) => l.padEnd(fin - t.length) + t;

/**
 * page 2033-A inventée : actif (brut, amort, net N, net N-1 sans code), passif (colonnes N et N-1), renvois
 * @param {Record<string, number>} v montants par code ; net[b] = net N imprimé ; empiles = rangées aux codes sur deux lignes
 */
function page2033A(v, { net = /** @type {Record<string, number>} */ ({}), netN1 = /** @type {Record<string, number>} */ ({}), empiles = ['010', '068'], montantEmpile = false, sans131 = false } = {}) {
  const L = ['DGFiP N° 2033-A-SD 2026', 'Néant'];
  L.push(`${' '.repeat(103)}Brut${' '.repeat(23)}Amortissements-P rovisions${' '.repeat(22)}Net${' '.repeat(26)}Net`);
  for (const [b, a] of RANGEES_ACTIF) {
    if (empiles.includes(b)) {
      L.push(`${' '.repeat(83)}${b}${montantEmpile && b === '068' ? `${' '.repeat(10)}1 234` : ''}`); // inventé
      L.push(`${' '.repeat(83)}${a}`);
      continue;
    }
    let l = '   Libellé de la rangée'.padEnd(83) + b;
    l = v[b] ? droite(l, `${fr(v[b])} ${a}`, 122) : droite(l, a, 122);
    if (v[a]) l = droite(l, fr(v[a]), 165);
    if (b in net) l = droite(l, fr(net[b]), 192);
    if (b in netN1) l = droite(l, fr(netN1[b]), 221);
    L.push(l);
  }
  L.push(`${' '.repeat(150)}Exercice N${' '.repeat(14)}Exercice N-1`);
  for (const k of CODES_PASSIF) {
    let l = '   Poste du passif'.padEnd(140) + k;
    if (k === '132' && !sans131) l = `   Autres réserves (dont œuvres${' '.repeat(10)}131${' '.repeat(20)}) 132`.padEnd(141);
    if (v[k]) l = droite(l, fr(v[k]), 172);
    L.push(l);
  }
  L.push('  (1) Dont immobilisations financières à moins d\'un an   193          (4) Dont dettes à plus d\'un an   195');
  L.push('  (2) Dont créances à plus d\'un an   197          Coût de revient des immobilisations acquises   182');
  L.push('  (3) Dont comptes courants d\'associés débiteurs   199          Prix de vente hors TVA des immobilisations cédées   184');
  return L.join('\n');
}
// bilan inventé équilibré : immobilisations financières 500, créances 300, disponibilités 1 200 ; capital 1 000, résultat 600, dettes 400
const V = { '040': 500, '044': 500, '072': 300, '084': 1200, '096': 1500, '110': 2000, '120': 1000, '136': 600, '142': 1600, '166': 400, '176': 400, '180': 2000 }; // inventé
const NET = { '040': 500, '044': 500, '084': 1200, '096': 1500, '110': 2000 }; // inventé

test('C2-2a1-1 : actif par colonnes : net imprimé sans code jamais pris pour les amortissements (régression G1)', () => {
  const r = lireActif(page2033A(V, { net: NET, netN1: { '040': 450 } })); // inventé
  assert.equal(r.cases['040'], 500); // inventé
  for (const a of ['042', '048', '086', '098', '112']) assert.equal(r.cases[a], 0, a);
  assert.equal(r.net['040'], 500); // inventé
  assert.deepEqual(r.illisibles, []);
  const j = juge2033A(page2033A(V, { net: NET }));
  assert.deepEqual(j.controles.filter((c) => !c.ok).map((c) => c.nom), []);
  assert.deepEqual(j.cases['2033-A|042'], { valeur: 0, etat: 'vide-ancre', raison: null });
  assert.equal(j.cases['2033-A|110'].valeur, 2000); // inventé
});

test('C2-2a1-2 : actif : amortissement non nul lu dans sa colonne, net N-1 seul rangé à part', () => {
  const v = { ...V, '042': 100, '048': 100, '110': 2000, '112': 100, '180': 1900, '142': 1500, '136': 500 }; // inventé
  const r = lireActif(page2033A(v, { net: { '040': 400 }, netN1: { '084': 999 } })); // inventé
  assert.equal(r.cases['042'], 100); // inventé
  assert.equal(r.net['040'], 400); // inventé
  assert.equal(r.net['084'], undefined);
  assert.equal(r.cases['084'], 1200); // inventé
});

test('C2-2a1-3 : codes empilés : vides ancrés ; un montant sur une ligne empilée = illisible, jamais vide', () => {
  assert.equal(lireActif(page2033A(V)).cases['068'], 0);
  const r = lireActif(page2033A(V, { montantEmpile: true }));
  assert.ok(r.illisibles.includes('068') && r.illisibles.includes('070'));
});

test('C2-2a1-4 : contrôle faux : vides de la page illisibles, imprimées du contrôle faux illisibles', () => {
  const j = juge2033A(page2033A({ ...V, '096': 1400 }, { net: NET })); // inventé
  assert.ok(j.controles.some((c) => c.nom === '096' && !c.ok));
  assert.equal(j.cases['2033-A|096'].etat, 'illisible');
  assert.equal(j.cases['2033-A|042'].etat, 'illisible');
  assert.match(j.cases['2033-A|042'].raison, /contrôle est faux/);
  assert.equal(j.cases['2033-A|120'].etat, 'imprime'); // imprimée hors du contrôle faux : gardée
});

test('C2-2a1-5 : 131 suivi de « ) 132 » : 131 vide, 132 lu à part', () => {
  const r = lireCodesIsoles('Autres réserves (dont œuvres          131                    ) 132          12 345', ['131'], ['132']); // inventé
  assert.deepEqual(r.cases, { '131': 0 });
});

test('C2-2a1-6 : code isolé : montant collé au code suivant, libellé finissant par un chiffre, deux montants', () => {
  const t = 'Reporter le bénéfice comptable col. 1, le déficit comptable col. 2 312          4 349 314'; // inventé
  assert.deepEqual(lireCodesIsoles(t, ['312', '314'], ['316']).cases, { '312': 4349, '314': 0 }); // inventé
  assert.deepEqual(lireCodesIsoles('Zone   986   12   34   989', ['986'], ['989']).illisibles, ['986']); // inventé
  assert.deepEqual(lireCodesIsoles('Zone (44 sexies)   986          989', ['986'], ['989']).cases, { '986': 0 });
  assert.deepEqual(lireCodesIsoles('986 ici   986   puis   986', ['986']).illisibles, ['986']);
});

test('C2-2a1-7 : 2033-B : cases « dont » vides jamais à 0 (formule non confirmée), page absente = tout illisible avec raison', () => {
  const j = juge2033B(null);
  assert.ok(Object.values(j.cases).every((x) => x.etat === 'illisible' && x.raison));
  assert.equal(Object.keys(j.cases).length, 79);
  for (const k of B_EN_PLUS) assert.ok(`2033-B|${k}` in j.cases, k);
});

/** page 2033-D inventée (rangées de 4 codes sur une ligne, montants entre les codes) */
function page2033D(/** @type {Record<string, number>} */ v) {
  const L = ['DGFiP N° 2033-D 2026'];
  for (const r of [...RANGEES_2033D, ['601', '603', '605', '607']]) L.push('   Ligne de provision   ' + r.map((c) => (v[c] ? `${c}   ${fr(v[c])}` : c)).join('          '));
  return L.join('\n');
}

test('C2-2a1-8 : 2033-D I-A : ligne fin = début + dotations − reprises et colonnes totales ; ligne fausse = vides illisibles', () => {
  const ok = { '620': 100, '622': 50, '624': 30, '626': 120, '680': 100, '682': 50, '684': 30, '686': 120 }; // inventé
  const j = juge2033D(page2033D(ok));
  assert.deepEqual(j.controles.filter((c) => !c.ok).map((c) => c.nom), []);
  assert.equal(j.cases['2033-D|626'].valeur, 120); // inventé
  assert.equal(j.cases['2033-D|600'].etat, 'vide-ancre');
  const faux = juge2033D(page2033D({ ...ok, '626': 125 })); // inventé
  assert.equal(faux.cases['2033-D|600'].etat, 'illisible');
  assert.equal(faux.cases['2033-D|626'].etat, 'illisible');
});

test('C2-2a1-9 : 249 cases du lot, chacune avec un état ; tolérance d\'arrondi ⌈termes non nuls / 2⌉', () => {
  const r = jugeLiasseA1(['DGFiP N° 2033-A-SD 2026', 'autre page'].join('\f'));
  const attendu = LIASSE_CASES.cases.filter((c) => ['2033-A', '2033-B'].includes(c.formulaire) || (c.formulaire === '2033-C' && /^I/.test(c.cadre) && !/^III/.test(c.cadre)) || (c.formulaire === '2033-D' && c.cadre.startsWith('I-A'))).length;
  assert.equal(attendu, 249);
  assert.equal(Object.keys(r.cases).length, 249);
  assert.ok(Object.values(r.cases).every((x) => ['imprime', 'vide-ancre', 'illisible'].includes(x.etat) && (x.etat !== 'illisible' || x.raison)));
  assert.equal(tolerance([0, 0]), 0);
  assert.equal(tolerance([3, 0, 4]), 1);
  assert.equal(tolerance([1, 2, 3]), 2);
  assert.equal(pageDe('2033-A-SD\fx\f2033-A-SD', ENTETES['2033-A']), null); // deux pages = deux lectures possibles
});
