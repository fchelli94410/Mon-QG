// Cœur de Mon QG — tâches « état du jour » du robot garde (C148, TAC3) : « N points à trancher », « N papiers à demander ».
// Chaque nuit le robot refait la liste entière : une seule tâche ouverte par liste et par année, mise à jour sur place (avant :
// une de plus chaque jour, les anciennes jamais refermées, car leur source_id porte la date). La plus ancienne est gardée, avec
// sa date, son dossier et son ordre ; les autres sortent de la liste (statut « supprimee », rien n'est effacé). Liste vide = faite.
const SERIE = /^((?:papiers|trancher):(?:\d{4}:)?)\d{4}-\d{2}-\d{2}$/;
/** « trancher:2026:2026-12-15 » → « trancher:2026: » ; autre tâche → null. @param {string | null | undefined} source_id */
export const serieDe = (source_id) => { const m = SERIE.exec(String(source_id || '')); return m ? m[1] : null; };

/** Tâches ouvertes de la liste, la plus ancienne d'abord. @param {any} base @param {string} serie @returns {Promise<any[]>} */
export const ouvertesSerie = async (base, serie) => (await base.lire('qg_taches', { statut: 'ouverte' }))
  .filter((t) => t.source === 'garde' && serieDe(t.source_id) === serie)
  .sort((a, b) => String(a.source_id).localeCompare(String(b.source_id)));

const sansDomino = { dominos: false };
const copieParDefaut = async (...a) => /** @type {any} */ ((await import('./miroir.js')).copierTache)(...a);

/** Met à jour la tâche déjà ouverte et retire ses doublons. Rien d'ouvert → null (l'appelant crée la tâche).
 * @param {any} k cœur @param {{ titre: string, detail?: string, source_id?: string }} t @param {Function} [copier] @returns {Promise<{ action: string, retirees: number } | null>} */
export async function suivreSerie(k, t, copier = copieParDefaut) {
  const serie = serieDe(t.source_id);
  if (!serie) return null;
  const [garde, ...trop] = await ouvertesSerie(k.base, serie);
  if (!garde) return null;
  if (garde.titre !== t.titre) {
    const r = await k.renommerTache(garde.id, t.titre);
    await copier(r && r.tache, 'renommee').catch(() => {});
  }
  if ((garde.detail || null) !== (t.detail || null)) await k.base.modifier('qg_taches', garde.id, { detail: t.detail || null });
  for (const x of trop) {
    const r = await k.supprimerTache(x.id, sansDomino);
    await copier(r && r.tache, 'supprimee', sansDomino).catch(() => {});
  }
  return { action: 'maj', retirees: trop.length };
}

/** Plus rien dans la liste cette nuit : ses tâches ouvertes sont faites. @param {any} k @param {string} serie @param {Function} [copier] @returns {Promise<number>} */
export async function finirSerie(k, serie, copier = copieParDefaut) {
  const l = await ouvertesSerie(k.base, serie);
  for (const x of l) {
    const r = await k.terminerTache(x.id, sansDomino);
    await copier(r && r.tache, 'faite', sansDomino).catch(() => {});
  }
  return l.length;
}
