// Pages 2033-A et 2033-B inventées (mise en page réelle de la plaquette), partagées par les tests C2 (lot C2-2a4a1 : sorties du test 2a1).
import { RANGEES_ACTIF, CODES_PASSIF } from '../compta/preuves/liasse-pages.js';
import { CODES_2033B, CODES_COL2 } from '../compta/preuves/liasse.js';
import { B_EN_PLUS } from '../compta/preuves/liasse-is-pages.js';

export const fr = (/** @type {number} */ n) => (n < 0 ? `(${fr(-n)})` : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
export const droite = (/** @type {string} */ l, /** @type {string} */ t, /** @type {number} */ fin) => l.padEnd(fin - t.length) + t;

/**
 * page 2033-A inventée : actif (brut, amort, net N, net N-1 sans code), passif (colonnes N et N-1), renvois
 * @param {Record<string, number>} v montants par code ; net[b] = net N imprimé ; empiles = rangées aux codes sur deux lignes
 */
export function page2033A(v, { net = /** @type {Record<string, number>} */ ({}), netN1 = /** @type {Record<string, number>} */ ({}), empiles = ['010', '068'], montantEmpile = false, sans131 = false } = {}) {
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
export const V = { '040': 500, '044': 500, '072': 300, '084': 1200, '096': 1500, '110': 2000, '120': 1000, '136': 600, '142': 1600, '166': 400, '176': 400, '180': 2000 }; // inventé
export const NET = { '040': 500, '044': 500, '084': 1200, '096': 1500, '110': 2000 }; // inventé

/** page 2033-B inventée au format de lireCases2033B : codes à gauche, montants alignés sur le bord droit de la colonne N */
export function page2033B(/** @type {Record<string, number>} */ v, /** @type {Record<string, string>} */ lignesEnPlus = {}) {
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
export const VB = { '218': 1000, '232': 1000, '242': 400, '264': 400, '270': 600, '310': 600, '312': 600, '330': 100, '352': 700, '370': 700 }; // inventé
