// Lot C2-2a1 : juge de la liasse IS (2033-A, B, C I-II, D I-A) lu sur le texte « pdftotext -layout » de la plaquette.
// Pages inventées qui reprennent la mise en page réelle (net imprimé sans code, montant collé au code suivant, codes empilés).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireActif, lireCodesIsoles, montantsApres, juge2033A, juge2033B, juge2033C, juge2033D, jugeLiasseA1, tolerance, pageDe, ENTETES, B_EN_PLUS } from '../compta/preuves/liasse-is-pages.js';
import { RANGEES_ACTIF, CODES_PASSIF, RANGEES_2033C, RANGEES_2033D } from '../compta/preuves/liasse-pages.js';
import { CODES_2033B, CODES_COL2 } from '../compta/preuves/liasse.js';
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
  const t = 'Reporter le bénéfice comptable col. 1, le déficit comptable col. 2 312          5 678 314'; // inventé
  assert.deepEqual(lireCodesIsoles(t, ['312', '314'], ['316']).cases, { '312': 5678, '314': 0 }); // inventé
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

/** cadres I-B et I-C vides, même mise en page que la plaquette (colonne C à x = 96, numéros 1 à 7 à x = 97) */
const CADRE_IB_VIDE = [`${' '.repeat(96)}C               NON DÉDUCTIBLES POUR L'ASSIETTE DE L'IMPÔT`,
  ...[['681', '683'], ['700', '705'], ['710', '715'], ['720', '725'], ['730', '735'], ['740', '745'], ['750', '755'], ['760', '765']].map(([a, b], n) => `   Poste ${a}`.padEnd(65) + b + (n ? `${' '.repeat(97 - 65 - b.length)}${n}` : '')),
  `${' '.repeat(22)}TOTAL 770`.padEnd(65) + `775${' '.repeat(29)}Total à reporter ligne 322 du tableau n° 2033-B      780`].join('\n');
/** page 2033-D inventée (rangées de 4 codes sur une ligne, montants entre les codes) */
function page2033D(/** @type {Record<string, number>} */ v) {
  const L = ['DGFiP N° 2033-D 2026'];
  for (const r of [...RANGEES_2033D, ['601', '603', '605', '607']]) L.push('   Ligne de provision   ' + r.map((c) => (v[c] ? `${c}   ${fr(v[c])}` : c)).join('          '));
  L.push(CADRE_IB_VIDE);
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

test('C2-2a1-9 : 285 cases des lots 2a1, 2a2-x1 et 2a2-x2, chacune avec un état ; tolérance d\'arrondi ⌈termes non nuls / 2⌉', () => {
  const r = jugeLiasseA1(['DGFiP N° 2033-A-SD 2026', 'autre page'].join('\f'));
  const attendu = LIASSE_CASES.cases.filter((c) => ['2033-A', '2033-B'].includes(c.formulaire) || c.formulaire === '2033-C' || (c.formulaire === '2033-D' && /^I-[ABC]/.test(c.cadre))).length;
  assert.equal(attendu, 285);
  assert.equal(Object.keys(r.cases).length, 285);
  assert.ok(Object.values(r.cases).every((x) => ['imprime', 'vide-ancre', 'illisible'].includes(x.etat) && (x.etat !== 'illisible' || x.raison)));
  assert.equal(tolerance([0, 0]), 0);
  assert.equal(tolerance([3, 0, 4]), 1);
  assert.equal(tolerance([1, 2, 3]), 2);
  assert.equal(pageDe('2033-A-SD\fx\f2033-A-SD', ENTETES['2033-A']), null); // deux pages = deux lectures possibles
});

test('C2-2a1-10 : 2033-A : code absent = illisible ; écart d\'arrondi d\'1 € sur un total de 2 termes toléré ; montant hors ligne de code = page fausse', () => {
  const sans = page2033A(V, { net: NET }).replace(/^.*\b028\b.*$/m, '   ligne effacée');
  assert.equal(juge2033A(sans).cases['2033-A|028'].etat, 'illisible');
  const arrondi = juge2033A(page2033A({ ...V, '110': 2001, '180': 2001, '142': 1601 }, { net: { ...NET, '110': 2001 } })); // inventé
  assert.deepEqual(arrondi.controles.filter((c) => !c.ok).map((c) => c.nom), []);
  const orphelin = page2033A(V, { net: NET }).replace(/^(.*\b084\b.*)$/m, `$1\n${' '.repeat(110)}777`); // inventé
  const j = juge2033A(orphelin);
  assert.ok(j.controles.some((c) => !c.ok && /hors ligne de code/.test(c.nom)));
  assert.equal(j.cases['2033-A|012'].etat, 'illisible');
});

/** page 2033-B inventée au format de lireCases2033B : codes à gauche, montants alignés sur le bord droit de la colonne N */
function page2033B(/** @type {Record<string, number>} */ v, /** @type {Record<string, string>} */ lignesEnPlus = {}) {
  const L = ['DGFiP N° 2033-B-SD2026', `${' '.repeat(120)}Exercice N clos le${' '.repeat(20)}Exercice N-1 clos le`];
  for (const k of [...CODES_2033B].filter((x) => !['239', '302'].includes(x))) {
    if (k in lignesEnPlus) { L.push(lignesEnPlus[k]); continue; }
    if (CODES_COL2.has(k)) { L.push(droite(`   Poste de résultat${' '.repeat(101)}${k}`, v[k] ? fr(v[k]) : '', 135)); continue; }
    L.push(droite(`   Poste de résultat ${'x'.repeat(3)}`.padEnd(100) + k, v[k] ? fr(v[k]) : '', 150));
  }
  for (const k of B_EN_PLUS) L.push(`   Exonération ou déduction        ${k}`);
  return L.join('\n');
}
// résultat inventé : produits 1 000, charges 400, résultat 600, réintégration 100 : bénéfice fiscal 700
const VB = { '218': 1000, '232': 1000, '242': 400, '264': 400, '270': 600, '310': 600, '312': 600, '330': 100, '352': 700, '370': 700 }; // inventé

test('C2-2a1-11 : 2033-B : imprimées, vides ancrées, 312/314 relus, « dont » vides et 342 jamais à 0, montant à mi-ligne d\'une case « dont » = illisible', () => {
  const j = juge2033B(page2033B(VB));
  assert.deepEqual(j.controles.filter((c) => !c.ok).map((c) => c.nom), []);
  assert.equal(j.cases['2033-B|218'].valeur, 1000); // inventé
  assert.equal(j.cases['2033-B|312'].valeur, 600); // inventé
  assert.equal(j.cases['2033-B|234'].etat, 'vide-ancre');
  for (const k of [...B_EN_PLUS, '342']) assert.equal(j.cases[`2033-B|${k}`].etat, 'illisible', k);
  const mi = juge2033B(page2033B(VB, { '380': '   Cotisations sociales ( dont cotisations personnelles  380   1 234   ) 252' })); // inventé
  assert.equal(mi.cases['2033-B|380'].etat, 'illisible');
  assert.deepEqual(montantsApres('dont 380   1 234   ) 252', '380', ['252']), [1234]); // inventé
  const faux = juge2033B(page2033B({ ...VB, '232': 900 })); // inventé
  assert.equal(faux.cases['2033-B|234'].etat, 'illisible');
});

/** cadre III vide, même mise en page que la plaquette (ancre, en-têtes, détail 1 à 10, trois lignes de codes) */
const CADRE_III_VIDE = ['   Valeur d\'actif *       Amortissements *        Valeur résiduelle', '                 Court terme *          Long terme',
  `${' '.repeat(50)}1          2          3          19 %          0%`, ...Array.from({ length: 10 }, (_, i) => `   ${i + 1}`),
  'TO TAL 578          580          582          584          586          581          587          589',
  '   Plus-values taxables à 19 %          (1) 579          Régularisations 590          583          594          595',
  '                    TOTAL          596          585          597          599'].join('\n');
/** page 2033-C inventée (rangées de 4 codes, montants entre les codes) */
function page2033C(/** @type {Record<string, number>} */ v) {
  return ['DGFiP N° 2033-C2026', ...RANGEES_2033C.map((r) => '   Ligne d\'immobilisation   ' + r.map((c) => (v[c] ? `${c}   ${fr(v[c])}` : c)).join('          ')), CADRE_III_VIDE].join('\n');
}

test('C2-2a1-12 : 2033-C I-II : imprimées, vides ancrées, ligne ou colonne fausse = vides illisibles', () => {
  // montants qui ne ressemblent à aucun code de la page (un montant égal à un code rend sa rangée illisible)
  const ok = { '480': 311, '482': 205, '486': 516 + 1, '490': 311, '492': 205, '496': 517 }; // inventé
  const j = juge2033C(page2033C(ok));
  assert.deepEqual(j.controles.filter((c) => !c.ok).map((c) => c.nom), []);
  assert.equal(j.cases['2033-C|486'].valeur, 517); // inventé
  assert.equal(j.cases['2033-C|400'].etat, 'vide-ancre');
  const f = juge2033C(page2033C({ ...ok, '496': 529 })); // inventé
  assert.equal(f.cases['2033-C|400'].etat, 'illisible');
  assert.equal(f.cases['2033-C|496'].etat, 'illisible');
});

// Lot C2-2a2-x1 : tests qui cassent si un contrôle de 2a1 est retiré (mutants survivants de la relecture de 2a1)
test('C2-2a1-13 : contrôles net N et actif net = passif : chacun seul faux est détecté', () => {
  const net = juge2033A(page2033A(V, { net: { ...NET, '040': 480 } })); // inventé
  assert.deepEqual(net.controles.filter((c) => !c.ok).map((c) => c.nom), ['net 040']);
  const pass = juge2033A(page2033A({ ...V, '166': 500, '176': 500, '180': 2100 }, { net: NET })); // inventé
  assert.deepEqual(pass.controles.filter((c) => !c.ok).map((c) => c.nom), ['actif net = passif']);
});

test('C2-2a1-14 : 2033-B : 312 différent du bénéfice de 310 = contrôle faux seul', () => {
  const j = juge2033B(page2033B({ ...VB, '312': 500 })); // inventé
  assert.deepEqual(j.controles.filter((c) => !c.ok).map((c) => c.nom), ['312 = bénéfice de 310']);
});

test('C2-2a1-15 : 2033-C I : contrôle de ligne seul faux, puis contrôle de colonne seul faux', () => {
  const ok = { '480': 311, '482': 205, '486': 516 + 1, '490': 311, '492': 205, '496': 517 }; // inventé
  // ligne 480 fausse, colonnes justes : 486 et 496 changés ensemble
  const ligne = juge2033C(page2033C({ ...ok, '486': 523, '496': 523, '494': 0 })); // inventé
  assert.ok(ligne.controles.some((c) => c.nom === 'ligne 480' && !c.ok));
  assert.ok(!ligne.controles.some((c) => /^colonne/.test(c.nom) && !c.ok));
  // colonne 490 fausse, lignes justes : un 2e poste imprimé sans que le total suive
  const col = juge2033C(page2033C({ ...ok, '400': 211, '406': 211 })); // inventé
  assert.deepEqual(col.controles.filter((c) => !c.ok).map((c) => c.nom).sort(), ['colonne 490', 'colonne 496']);
});

test('C2-2a2-x2-int : jugeLiasseA1 passe la case 322 de la 2033-B au contrôle 780 de la 2033-D', () => {
  const b = page2033B(VB);
  const ok = jugeLiasseA1([b, page2033D({})].join('\f'));
  assert.ok(ok.controles.some((c) => c.formulaire === '2033-D' && c.nom === '780 = 322 de la 2033-B' && c.ok));
  const d780 = page2033D({}).replace(/780$/m, '780       45'); // inventé
  assert.ok(jugeLiasseA1([b, d780].join('\f')).controles.some((c) => c.nom === '780 = 322 de la 2033-B' && !c.ok));
  assert.ok(jugeLiasseA1(page2033D({})).controles.some((c) => c.nom === '780 = 322 de la 2033-B' && !c.ok)); // 2033-B absente : 322 non lue
});
