// Cible d'une alerte de robot (lot alertes-justes, 23/12/2026). Le nom d'un passage porte sa cible (run-name, C9), mais la même
// cible s'écrit de plusieurs façons : « · X » et « · X · 2025 » jugent la même année, « · x » est « X ». La réussite
// de l'une laissait donc l'alerte de l'autre ouverte. Seulement pour les robots qui jugent l'année de config/annees-jugees.json
// (› robots) ; tout autre robot = null, comparé à son nom exact par api/_garde.js.
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);

/** @typedef {{ robots: string[], an: number, entites: string[] }} ReglesCible */
/** Réglages illisibles = aucun robot : nom exact seulement. @returns {ReglesCible} */
function lireRegles() {
  try {
    const a = req('../config/annees-jugees.json'), comptes = req('../config/comptes-suivis.json').comptes;
    if (a.jugees.length !== 1) throw new Error('une seule année attendue');
    return { robots: a.robots, an: a.jugees[0], entites: [...new Set(comptes.flatMap((/** @type {any} */ c) => c.entites || []))] };
  } catch { return { robots: [], an: 0, entites: [] }; }
}
export const REGLES = lireRegles();
const SANS_NOM = 'LMNP'; // entité par défaut : le run-name ne l'écrit pas (compta-journal.yml)

/**
 * « Journal de banque (compta) · x » → « Journal de banque (compta) · X · 2025 ». Année absente = année jugée ; entité
 * connue écrite comme dans les comptes suivis ; le reste (charge, essai, complet, mot inconnu) gardé.
 * @param {string | null | undefined} nom @param {ReglesCible} [r] @returns {string | null}
 */
export function cibleAlerte(nom, r = REGLES) {
  const [robot, ...suite] = String(nom || '').split(' · ');
  if (!r.robots.includes(robot)) return null;
  const morceaux = suite.map((m) => r.entites.find((e) => e.toLowerCase() === m.toLowerCase()) || m).filter((m) => m !== SANS_NOM);
  const an = morceaux.find((m) => /^\d{4}$/.test(m)) || String(r.an);
  return [robot, ...morceaux.filter((m) => m !== an), an].join(' · ');
}
