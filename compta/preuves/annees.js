// Exercices jugés par les robots de nuit (lot C3-1, rapport d'audit C3) : l'année vient de config/annees-jugees.json, jamais de la
// date du jour ; chaque écart accepté (compta/ecarts-acceptes.json) ne vaut que pour son année. Fonctions pures.

/** @typedef {{ jugees: number[], limite: string }} ConfigAnnees */

const anneeLisible = (/** @type {any} */ a) => Number.isInteger(a) && a >= 2000 && a <= 2999;
const jourExiste = (/** @type {string} */ d) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

/** Défauts de la config (liste vide = juste). @param {any} cfg @returns {string[]} */
export function controlerAnnees(cfg) {
  const j = cfg && cfg.jugees, d = [];
  // un passage = une année : une 2e année jugée la nuit demande un job par année (lot C3-2)
  if (!Array.isArray(j) || j.length !== 1 || !j.every(anneeLisible)) d.push('jugees : une seule année entière attendue');
  if (!cfg || typeof cfg.limite !== 'string' || !jourExiste(`2001-${cfg.limite}`)) d.push('limite : mois-jour attendu');
  return d;
}

/** @param {any} cfg */
function exiger(cfg) {
  const d = controlerAnnees(cfg);
  if (d.length) throw new Error(`config/annees-jugees.json : ${d.join(' ; ')}`);
}

/** Année du passage : celle demandée à la main, sinon celle de la config. @param {ConfigAnnees} cfg @param {string} [demande] @returns {number} */
export function anneeAJuger(cfg, demande) {
  exiger(cfg);
  if (!demande) return cfg.jugees[0];
  if (!/^\d{4}$/.test(demande) || !anneeLisible(Number(demande))) throw new Error('année illisible (AAAA attendu)');
  return Number(demande);
}

/**
 * Exercices clos à cette date, après le dernier jugé, que personne ne juge ; « depassee » : jour limite passé (alerte).
 * @param {ConfigAnnees} cfg @param {string} date AAAA-MM-JJ @returns {{ an: number, limite: string, depassee: boolean }[]}
 */
export function exercicesNonJuges(cfg, date) {
  exiger(cfg);
  if (!jourExiste(date)) throw new Error('date illisible (AAAA-MM-JJ attendu)');
  const out = [];
  for (let an = Math.max(...cfg.jugees) + 1; an < Number(date.slice(0, 4)); an++) {
    const limite = `${an + 1}-${cfg.limite}`;
    out.push({ an, limite, depassee: date > limite });
  }
  return out;
}

/**
 * Écarts acceptés d'une année (robots) ; un écart sans année entière est une erreur, jamais appliqué à toutes les années.
 * @template {{ source: string, cle: string, an?: any }} T @param {T[]} ecarts @param {number} an @returns {T[]}
 */
export function ecartsDeLAnnee(ecarts, an) {
  for (const e of ecarts) if (!anneeLisible(e.an)) throw new Error(`compta/ecarts-acceptes.json : écart ${e.source} › ${e.cle} sans année`);
  return ecarts.filter((e) => e.an === an);
}

/**
 * Écarts pris par la liasse (serveur). Année jugée : les siens. Année que les robots ne jugent pas : tous, comme avant le lot
 * (un écart « à prouver » empêche seulement une case de passer « prouvée »). Ne lève jamais : un écart sans année est gardé.
 * @template {{ an?: any }} T @param {T[]} ecarts @param {number} an @param {ConfigAnnees} cfg @returns {T[]}
 */
export function ecartsPourLiasse(ecarts, an, cfg) {
  return cfg.jugees.includes(an) ? ecarts.filter((e) => !anneeLisible(e.an) || e.an === an) : ecarts;
}

/** Annotation lue mot pour mot par .github/workflows/surveillance.yml (lot alertes-justes, 23/12/2026) : faute de saisie, pas une panne. */
export const SAISIE_REFUSEE = 'saisie refusée : société inconnue';
/** Société tapée au lancement : vide (celle par défaut) ou une entité des comptes suivis, à la lettre près. @param {{ comptes: { entites?: string[] }[] }} suivis @param {string} entite */
export const saisieConnue = (suivis, entite) => entite === '' || suivis.comptes.some((c) => (c.entites || []).includes(entite));
