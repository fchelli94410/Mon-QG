// Cœur de Mon QG — journal technique (TAC2 ; décision G18 ; spec § É7 ; spec technique § 6).
// Les tâches que les robots font pour eux-mêmes (robot en panne, colonne à ajouter, secret trouvé dans la sauvegarde…)
// ne vont plus dans la liste : `source = 'robot'` → une ligne ici (qg_etat, clé `journal-technique`), jamais dans qg_taches,
// donc jamais dans la journée, la liste, Notion ni les réponses de Claude. Même clé (source_id, sinon le titre) = même
// ligne, mise à jour et rouverte (jamais deux) ; « fermer » la garde, marquée faite (rien n'est supprimé, 200 lignes au plus).
export const CLE_JOURNAL_TECHNIQUE = 'journal-technique';
export const MAX_LIGNES = 200;
// Anciennes tâches des robots restées dans la liste avant le 08/12 (source « garde » des alertes de l'organisation).
export const ANCIENNE_TACHE_ROBOT = /^(alerte|signal|colonne):/;

/** @param {any} base @returns {Promise<any[]>} */
export async function lignesTechniques(base) {
  const v = (await base.etats(CLE_JOURNAL_TECHNIQUE).catch(() => ({})))[''];
  return Array.isArray(v && v.lignes) ? v.lignes : [];
}
/** @param {any} base @returns {Promise<any[]>} */
export const ouvertesTechniques = async (base) => (await lignesTechniques(base)).filter((l) => l.statut === 'ouverte');

/** @param {any[]} lignes */
function garder(lignes) {
  if (lignes.length <= MAX_LIGNES) return lignes;
  const trop = lignes.length - MAX_LIGNES;
  const faites = lignes.filter((l) => l.statut !== 'ouverte').slice(0, trop).map((l) => l.id);
  return lignes.filter((l) => !faites.includes(l.id)).slice(-MAX_LIGNES);
}
async function ecrire(base, lignes) { await base.etatEcrire(CLE_JOURNAL_TECHNIQUE, { lignes: garder(lignes) }); }

// Rend la même forme que creerTache ({ action, tache }) avec technique: true, pour que l'appelant ne la copie nulle part.
/** @param {any} base @param {{ titre: string, detail?: string | null, date?: string | null, source_id?: string | null, par?: string }} d */
export async function noterTechnique(base, d, maintenant = new Date().toISOString()) {
  const lignes = await lignesTechniques(base);
  const cle = String(d.source_id || d.titre);
  const i = lignes.findIndex((l) => l.cle === cle);
  const champs = { titre: String(d.titre || '').slice(0, 160), detail: d.detail ? String(d.detail).slice(0, 400) : null, date: d.date || maintenant.slice(0, 10), statut: 'ouverte', maj_le: maintenant };
  if (i > -1) {
    lignes[i] = { ...lignes[i], ...champs, fois: (lignes[i].fois || 1) + 1 };
    await ecrire(base, lignes);
    return { action: 'maj', tache: lignes[i], raison: 'meme_source', technique: true };
  }
  const l = { id: 'jt:' + cle, cle, source: 'robot', source_id: d.source_id || null, par: d.par || null, cree_le: maintenant, fois: 1, ...champs };
  await ecrire(base, [...lignes, l]);
  return { action: 'cree', tache: l, technique: true };
}
/** @param {any} base @param {string} id @param {{ titre?: string, detail?: string }} x */
export async function modifierTechnique(base, id, x) {
  const lignes = await lignesTechniques(base);
  const l = lignes.find((y) => y.id === id);
  if (!l) return null;
  Object.assign(l, x.titre ? { titre: x.titre } : {}, x.detail !== undefined ? { detail: x.detail } : {}, { maj_le: new Date().toISOString() });
  await ecrire(base, lignes);
  return l;
}
/** @param {any} base @param {(l: any) => boolean} choisir @returns {Promise<number>} lignes fermées */
export async function fermerTechnique(base, choisir, maintenant = new Date().toISOString()) {
  const lignes = await lignesTechniques(base);
  let n = 0;
  for (const l of lignes) if (l.statut === 'ouverte' && choisir(l)) { l.statut = 'faite'; l.faite_le = maintenant; n++; }
  if (n) await ecrire(base, lignes);
  return n;
}

// Une fois, au passage du soir : les anciennes tâches des robots encore ouvertes dans la liste passent au journal
// technique et sortent de la liste (marquées faites, avec une ligne d'historique « vers le journal technique »).
/** @param {{ base: any, terminerTache: Function }} k @returns {Promise<number>} */
export async function sortirTachesRobots(k) {
  const vieilles = (await k.base.lire('qg_taches', { statut: 'ouverte' })).filter((t) => t.source === 'robot' || (t.source === 'garde' && ANCIENNE_TACHE_ROBOT.test(String(t.source_id || ''))));
  for (const t of vieilles) {
    await noterTechnique(k.base, { titre: t.titre, detail: t.detail, date: t.date, source_id: t.source_id, par: 'liste' });
    await k.terminerTache(t.id).catch((/** @type {any} */ e) => console.warn('journal technique', e.message));
  }
  return vieilles.length;
}
