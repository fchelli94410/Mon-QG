// 07/12 (« ce qui manque participations » coupé à 20 s chaque nuit, robot de sauvegarde rouge) : dossiers OneDrive suivis
// rangés l'un dans l'autre (« 131.Othenys (SAS)/Administratif » dans « 131.Othenys (SAS) ») lus UNE fois, par le parent.
// Fonctions pures, utilisées par etatGestion (api/_gestion.js) ; tests : tests/garde.test.js.
/** Profondeur de `chemin` sous `base` (nombre de dossiers en dessous), ou -1 s'il n'est pas dessous. @param {string} base @param {string} chemin */
const profondeurSous = (base, chemin) => (chemin === base ? 0 : chemin.startsWith(base + '/') ? chemin.slice(base.length + 1).split('/').length : -1);
/**
 * 07/12 : lectures OneDrive à faire pour une liste de dossiers suivis : un dossier rangé dans un autre dossier suivi (à 5
 * niveaux au plus, sans dossier « Archive » entre les deux) est pris dans la lecture du parent, lue assez profond pour
 * garder 5 niveaux sous chacun. @param {string[]} chemins @returns {{ chemin: string, niveaux: number, dedans: string[] }[]}
 */
export function lecturesDossiers(chemins) {
  const uniques = [...new Set(chemins)];
  const couvre = (p, c) => { const k = profondeurSous(p, c); return k > 0 && k <= 5 && !c.slice(p.length + 1).split('/').some((x) => /archive/i.test(x)); };
  const lectures = /** @type {{ chemin: string, niveaux: number, dedans: string[] }[]} */ ([]);
  // du plus court au plus long : un parent est toujours vu avant ses sous-dossiers ; sans lecture qui le couvre = lu seul
  for (const c of [...uniques].sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))) {
    const l = lectures.find((x) => couvre(x.chemin, c));
    if (l) { l.dedans.push(c); l.niveaux = Math.max(l.niveaux, 5 + profondeurSous(l.chemin, c)); } else lectures.push({ chemin: c, niveaux: 5, dedans: [] });
  }
  const ordre = new Map(uniques.map((c, i) => [c, i]));
  return lectures.sort((a, b) => /** @type {number} */ (ordre.get(a.chemin)) - /** @type {number} */ (ordre.get(b.chemin)));
}
/**
 * Résultat de fichiersDe pour `chemin` tiré de la lecture de `lu` (même forme que fichiersDe(at, chemin) : 5 niveaux).
 * @param {any} res @param {string} lu @param {string} chemin
 */
export function restreindreLecture(res, lu, chemin) {
  if (!res || res.erreur) return { fichiers: [], erreur: (res && res.erreur) || 'illisible' };
  if (res.absent || !(res.dossiers || []).includes(chemin)) return { fichiers: [], dossiers: [], absent: true };
  const garde = (d) => { const k = profondeurSous(chemin, d); return k >= 0 && k <= 5; };
  return { fichiers: (res.fichiers || []).filter((f) => garde(f.dossier)), dossiers: res.dossiers.filter(garde), absent: false };
}
