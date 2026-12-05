// Veille des règles fiscales (05/12, faille A10) : chaque règle de config/fiscalite.json a sa source, la date de son dernier
// contrôle (verifieLe) et les années de revenus que la source confirme (annees). Ici : la liste de celles à revérifier,
// montrée à l'écran, pour qu'aucune valeur d'une année passée ne serve en silence à l'année en cours.

const JOUR = 86400000;

/**
 * @param {Record<string, any>} fiscalite contenu de config/fiscalite.json
 * @param {number} an année de revenus à déclarer
 * @param {string} aujourdhui AAAA-MM-JJ
 * @param {{ ageMaxJours?: number }} [opts] au-delà, un contrôle est trop ancien (défaut : 365 jours)
 */
export function reglesAVerifier(fiscalite, an, aujourdhui, { ageMaxJours = 365 } = {}) {
  const t = Date.parse(aujourdhui);
  const regles = Object.entries(fiscalite || {}).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length); // un objet vide n'est pas une règle
  return regles.map(([nom, v]) => {
    const raisons = [];
    if (!v.source) raisons.push('sans source');
    if (!v.verifieLe) raisons.push('jamais contrôlée');
    else if (!Number.isFinite(Date.parse(v.verifieLe))) raisons.push(`date de contrôle illisible (${v.verifieLe})`);
    else if (Date.parse(v.verifieLe) > t) raisons.push(`date de contrôle dans le futur (${v.verifieLe})`);
    else if ((t - Date.parse(v.verifieLe)) / JOUR > ageMaxJours) raisons.push(`contrôlée il y a plus d’un an (${v.verifieLe})`);
    const annees = Array.isArray(v.annees) ? v.annees : (v.parAnnee ? Object.keys(v.parAnnee).map(Number) : null);
    if (!annees) raisons.push(`années de revenus non dites par la source`);
    else if (!annees.includes(an)) raisons.push(`pas confirmée pour les revenus ${an} (source : ${annees.join(', ')})`);
    return { regle: nom, source: v.source || null, verifieLe: v.verifieLe || null, annees, raisons };
  }).filter((r) => r.raisons.length);
}
