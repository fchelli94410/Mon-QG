// Contrôle des cases d'une année sur l'autre (05/12, faille A08) : toute case de la déclaration N-1 absente en N est signalée,
// sauf si sa cause est écrite (config/perso.json › anneeAAAA.cases2042.expliquees). C'est ce contrôle qui aurait trouvé
// l'oubli de la réduction Pinel (case 7JW) en 2025, vu à la main par Claude.

/** @typedef {{ case: string, avant: number|boolean|null, apres: number|boolean|null, explication: string|null, texte?: string }} Ecart */
import { ansReportLmnp } from './_fiscalite.js';
import { casesDeficitsLMNP } from './_declaration_controles.js';

// 06/12 : les cases 5GA à 5GJ (déficits LMNP des 10 années passées) glissent d'une case chaque année : le déficit de 2020 est en
// 5GG sur la déclaration des revenus 2024 et en 5GF sur celle de 2025. Elles se comparent donc par ANNÉE D'ORIGINE, jamais par nom.
// Attendu en N pour chaque année = montant de N-1, moins ce qu'a effacé le bénéfice LMNP de N-1 (5NA, du plus ancien au plus
// récent), plus le déficit de N-1 (5NY) qui entre en 5GJ ; un déficit de plus de dix ans sort normalement. Rouge : déficit
// disparu ou plus gros que l'attendu (un déficit ne grossit jamais) ; plus petit que l'attendu : montré, à vérifier.
const GLISSANTES = { test: (/** @type {string} */ k) => Object.hasOwn(casesDeficitsLMNP(2000), k) }; // cases lues dans config/fiscalite.json (08/12)
const eu = (n) => `${Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} €`;
/** @param {Record<string, any>} a cases N-1 @param {Record<string, any>} b cases N @param {Record<string, string>} ex @param {number} an */
function deficitsParAnnee(a, b, ex, an) {
  const avant = casesDeficitsLMNP(an - 1), apres = casesDeficitsLMNP(an);
  const caseDe = (cases, y) => Object.keys(cases).find((k) => cases[k] === y) || null;
  const attendu = Object.entries(avant).map(([k, y]) => ({ y, m: Number(a[k]) || 0, de: k })).filter((x) => x.m > 0);
  let benefice = Number(a['5NA']) || 0;
  for (const x of attendu.sort((p, q) => p.y - q.y)) { const u = Math.min(benefice, x.m); x.m -= u; benefice -= u; }
  if (Number(a['5NY']) > 0) attendu.push({ y: an - 1, m: Number(a['5NY']), de: '5NY' });
  const ans = [...new Set([...attendu.map((x) => x.y), ...Object.keys(b).filter((k) => GLISSANTES.test(k) && Number(b[k])).map((k) => apres[k])])].filter((y) => y >= an - ansReportLmnp()).sort();
  const out = { disparues: /** @type {Ecart[]} */ ([]), nouvelles: /** @type {Ecart[]} */ ([]), variations: /** @type {Ecart[]} */ ([]), aVoir: /** @type {Ecart[]} */ ([]) };
  for (const y of ans) {
    const x = attendu.find((z) => z.y === y), m = x ? x.m : 0, k = /** @type {string} */ (caseDe(apres, y)), v = Number(b[k]) || 0;
    if (v === m) continue;
    const e = /** @type {Ecart} */ ({ case: k, avant: m, apres: v || null, explication: ex[k] || null });
    if (!v) { e.texte = `Déficit LMNP de ${y} : ${eu(m)} attendus en ${k} (${x && x.de !== '5NY' ? `${x.de} en ${an - 1}` : `5NY de ${an - 1}`}), absent en ${an}`; out.disparues.push(e); }
    else if (v > m) { e.texte = `Déficit LMNP de ${y} (case ${k}) : ${eu(v)} déclarés, ${eu(m)} attendus d'après ${an - 1} : un déficit ne grossit jamais`; (m ? out.variations : out.nouvelles).push(e); }
    else { out.variations.push(e); continue; }
    if (!e.explication) out.aVoir.push(e);
  }
  return out;
}

/**
 * @param {{ cases: Record<string, number|boolean> }|undefined} n1 cases de l'année d'avant
 * @param {{ cases: Record<string, number|boolean>, expliquees?: Record<string, string> }|undefined} n cases de l'année
 * @param {{ seuilVariation?: number, an?: number }} [opts] variation relative au-delà de laquelle un montant est montré (0,5 = 50 %) ;
 *   an = année des revenus de n : les cases 5GA à 5GJ sont alors comparées par année d'origine du déficit (sinon par nom)
 */
export function comparerCases(n1, n, { seuilVariation = 0.5, an } = {}) {
  if (!n1 || !n) return { absent: true, disparues: [], nouvelles: [], variations: [] };
  const ex = n.expliquees || {}, glisse = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !(an && GLISSANTES.test(k))));
  const a = glisse(n1.cases), b = glisse(n.cases);
  const ec = (k) => /** @type {Ecart} */ ({ case: k, avant: a[k] ?? null, apres: b[k] ?? null, explication: ex[k] || null });
  const disparues = Object.keys(a).filter((k) => !(k in b)).map(ec);
  const nouvelles = Object.keys(b).filter((k) => !(k in a)).map(ec);
  const variations = Object.keys(b).filter((k) => k in a && typeof a[k] === 'number' && typeof b[k] === 'number' && a[k] !== b[k]
    && Math.abs(Number(b[k]) - Number(a[k])) > seuilVariation * Math.max(1, Math.abs(Number(a[k])))).map(ec);
  const aVoir = disparues.filter((x) => !x.explication);
  if (an) {
    const d = deficitsParAnnee(n1.cases || {}, n.cases || {}, ex, an);
    disparues.push(...d.disparues); nouvelles.push(...d.nouvelles); variations.push(...d.variations); aVoir.push(...d.aVoir);
  }
  return { disparues, nouvelles, variations, aVoir, ok: aVoir.length === 0 };
}

/**
 * Comparaison de chaque année à la précédente, pour toutes les années de config/perso.json qui ont leurs cases.
 * @param {Record<string, any>} perso
 */
export function comparaisons(perso) {
  const ans = Object.keys(perso).filter((k) => /^annee\d{4}$/.test(k) && perso[k].cases2042).map((k) => Number(k.slice(5))).sort();
  return ans.filter((an) => perso[`annee${an - 1}`]?.cases2042).map((an) => ({ annee: an, ...comparerCases(enVigueur(perso[`annee${an - 1}`].cases2042), enVigueur(perso[`annee${an}`].cases2042), { an }) }));
}

/**
 * 08/12 (n° 5) : cases de la déclaration en vigueur = déposée, puis remplacées par la dernière déclaration corrective lue
 * (config/perso.json › anneeAAAA.cases2042.corrective : { source, lueLe, cases }). L'avis d'impôt reste celui de la déposée.
 * @param {any} c2042 @returns {Record<string, any>}
 */
export function casesEnVigueur(c2042) {
  if (!c2042) return {};
  return { ...(c2042.cases || {}), ...((c2042.corrective && c2042.corrective.cases) || {}) };
}
/** @param {any} c2042 */
const enVigueur = (c2042) => ({ ...c2042, cases: casesEnVigueur(c2042) });
