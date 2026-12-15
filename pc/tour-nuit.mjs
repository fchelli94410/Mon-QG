// D196 (15/12/2026) : tour de téléchargement des factures sur les sites, seul, la nuit (tâche « Ranger documents », 3 h).
// Avant le 15/12, la tâche de nuit ne faisait que chercher les pages (--apprendre) et relever identifiant et mode
// (--passage) : aucun téléchargement sans Franck. Désormais « factures.mjs --si-du=7 » télécharge au plus une fois tous
// les 7 jours (rythme lent : moins de captchas, sessions gardées vivantes). La date du dernier tour est notée AVANT le tour :
// un tour qui plante n'est pas relancé chaque nuit (il revient la semaine suivante).
import fs from 'node:fs';

const JOUR_MS = 24 * 3600 * 1000;

/** { faire, raison } : faire le tour si aucun tour noté, ou si le dernier date d'au moins « jours » jours (marge 2 h). */
export function tourAFaire(dernierIso, maintenant, jours) {
  const t = Date.parse(dernierIso || '');
  if (!Number.isFinite(t)) return { faire: true, raison: 'aucun tour de téléchargement noté' };
  const ecart = maintenant - t;
  if (ecart >= jours * JOUR_MS - 2 * 3600 * 1000) return { faire: true, raison: `dernier tour il y a ${Math.floor(ecart / JOUR_MS)} jour(s)` };
  return { faire: false, raison: `tour de téléchargement déjà fait le ${new Date(t).toISOString().slice(0, 10)} (un tous les ${jours} jours)` };
}

export function lireDernier(fichier) {
  try { return JSON.parse(fs.readFileSync(fichier, 'utf8')).dernier || null; } catch { return null; }
}
export function noterTour(fichier, maintenant) {
  fs.writeFileSync(fichier, JSON.stringify({ dernier: new Date(maintenant).toISOString() }));
}
