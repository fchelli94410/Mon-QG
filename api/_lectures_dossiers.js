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
/** Nom comparé comme OneDrive : sans tenir compte des majuscules ni de la forme des accents (NFC). @param {string} s */
const cle = (s) => String(s).normalize('NFC').toLowerCase();
/**
 * Résultat de fichiersDe pour `chemin` tiré de la lecture de `lu` (même forme que fichiersDe(at, chemin) : 5 niveaux, chemins
 * écrits à partir de `chemin`). null = sous-dossier pas retrouvé dans la lecture du parent : à relire seul, jamais « absent »
 * conclu d'ici (relecture du 07/12 : « ADMINISTRATIF » ou un accent écrit autrement que dans config/ le faisait croire absent).
 * @param {any} res @param {string} lu @param {string} chemin @returns {any | null}
 */
export function restreindreLecture(res, lu, chemin) {
  if (!res || res.erreur) return { fichiers: [], erreur: (res && res.erreur) || 'illisible' };
  if (chemin === lu && res.absent) return { fichiers: [], dossiers: [], absent: true };
  if (res.absent) return null;
  const vrai = chemin === lu ? lu : (res.dossiers || []).find((d) => cle(d) === cle(chemin)); // parent : lu plus profond, gardé sur 5 niveaux
  if (!vrai) return null;
  const garde = (d) => { const k = profondeurSous(vrai, d); return k >= 0 && k <= 5; };
  const renomme = (d) => chemin + String(d).slice(vrai.length);
  return { fichiers: (res.fichiers || []).filter((f) => garde(f.dossier)).map((f) => ({ ...f, dossier: renomme(f.dossier) })), dossiers: res.dossiers.filter(garde).map(renomme), absent: false };
}
/**
 * Lit tous les dossiers suivis (8 lectures à la fois) : un sous-dossier pris dans la lecture du parent, ou relu seul s'il n'y
 * est pas retrouvé. Une lecture en échec (sauf accès refusé, relancé) = { fichiers: [], erreur }.
 * @param {string[]} chemins @param {(chemin: string, o: { niveaux: number }) => Promise<any>} lire @returns {Promise<Map<string, any>>}
 */
export async function lireDossiers(chemins, lire) {
  const lus = new Map(), relire = /** @type {string[]} */ ([]);
  const un = (ch, niveaux) => lire(ch, { niveaux }).catch((e) => { if (e && e.reconnect) throw e; return { fichiers: [], erreur: e && e.message }; });
  const lectures = lecturesDossiers(chemins);
  for (let i = 0; i < lectures.length; i += 8) { // 05/12 soir : 8 dossiers OneDrive à la fois (4 : 8 à 12 s)
    const lot = lectures.slice(i, i + 8);
    const r = await Promise.all(lot.map((l) => un(l.chemin, l.niveaux)));
    lot.forEach((l, k) => { for (const ch of [l.chemin, ...l.dedans]) { const x = restreindreLecture(r[k], l.chemin, ch); if (x) lus.set(ch, x); else relire.push(ch); } });
  }
  for (let i = 0; i < relire.length; i += 8) {
    const lot = relire.slice(i, i + 8);
    const r = await Promise.all(lot.map((ch) => un(ch, 5)));
    lot.forEach((ch, k) => lus.set(ch, r[k]));
  }
  return lus;
}
