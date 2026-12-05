// Règles par année et gel (05/12/2026, étape 6 ; R1, R2, RT3, CP32).
// R1 : chaque règle de config/fiscalite.json dit les années d'imposition qu'elle couvre (« annees ») ; les règles d'une
//   année = celles qui la couvrent. Une règle écrite pour 2027 ne touche donc pas l'empreinte (ni les chiffres) de 2025 ou 2026.
// R2 : quand la loi de finances est publiée, Franck fixe la date de gel d'une année (H1) ; l'empreinte des règles de cette
//   année est gardée dans config/fiscalite.json › gels. Ensuite, toute modification d'une règle gelée = test rouge et alerte
//   bloquante du bilan de nuit (refus).
import { createHash } from 'node:crypto';

const ordonne = (v) => (Array.isArray(v) ? v.map(ordonne) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordonne(v[k])])) : v);

/** Règles qui couvrent l'année `an` (clé → règle). @param {Record<string, any>} fisc @param {number} an */
export function reglesDeLAnnee(fisc, an) {
  return Object.fromEntries(Object.entries(fisc).filter(([k, v]) => k !== 'gels' && v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.annees) && v.annees.includes(an)));
}
/** Empreinte (sha256) des règles d'une année, indépendante de l'ordre des clés. */
export function empreinteRegles(fisc, an) {
  return createHash('sha256').update(JSON.stringify(ordonne(reglesDeLAnnee(fisc, an)))).digest('hex');
}
/** Règles sans années (R1 : chaque règle doit dire les années qu'elle couvre). */
export function sansAnnees(fisc) {
  return Object.entries(fisc).filter(([k, v]) => !['gels', 'version', 'note'].includes(k) && v && typeof v === 'object' && !Array.isArray(v.annees)).map(([k]) => k);
}
/**
 * Gels rompus : une année gelée dont les règles ont changé depuis.
 * @param {Record<string, any>} fisc config brute (JSON) @returns {{ an: number, date: string, attendu: string, actuel: string }[]}
 */
export function gelsRompus(fisc) {
  return Object.entries(fisc.gels || {}).map(([an, g]) => ({ an: Number(an), date: g.date, attendu: g.empreinte, actuel: empreinteRegles(fisc, Number(an)) })).filter((x) => x.attendu !== x.actuel);
}
/** Ce qu'il faut écrire dans config/fiscalite.json › gels pour geler une année (décision H1 de Franck). */
export function geler(fisc, an, date) {
  return { ...(fisc.gels || {}), [String(an)]: { date, empreinte: empreinteRegles(fisc, an) } };
}
