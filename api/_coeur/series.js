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

// Le texte du robot finit toujours par « Dire à Claude : « … » … . » ; ce qui suit a été ajouté par quelqu'un (commentaire,
// autre tâche réunie) : gardé. Un ancien texte du robot recollé là par une fusion (il contient la même consigne) est retiré.
const FIN_ROBOT = /Dire à Claude : «[^»]*»[^·]*/;
const ANCIEN_ROBOT = /· \d{4} : \d+ (?:papiers?|points?) à [\s\S]*?(?:Dire à Claude : «[^»]*»[^·]*|$)/g;
/** @param {string | null | undefined} detail @returns {string} partie ajoutée après le texte du robot */
export function ajoute(detail) {
  const d = String(detail || ''), m = FIN_ROBOT.exec(d);
  if (!m) return '';
  return d.slice(m.index + m[0].length).replace(ANCIEN_ROBOT, '').replace(/^[\s·]+|[\s·]+$/g, '');
}

// Retire un doublon encore ouvert (relu juste avant : coché entre-temps = laissé tel quel).
async function retirer(k, id, copier) {
  const t = await k.base.un('qg_taches', 'id', id);
  if (!t || t.statut !== 'ouverte') return;
  const r = await k.supprimerTache(id, sansDomino);
  await copier(r && r.tache, 'supprimee', sansDomino).catch(() => {});
}
// En même temps, pas l'un après l'autre : l'étape est limitée en temps (LIMITE_PAPIERS_MS).
const retirerTous = (k, l, copier) => Promise.all(l.map((x) => retirer(k, x.id, copier)));

/** Met à jour la tâche déjà ouverte et retire ses doublons. Rien d'ouvert → null (l'appelant crée la tâche).
 * @param {any} k cœur @param {{ titre: string, detail?: string, source_id?: string }} t @param {Function} [copier] @returns {Promise<{ action: string, retirees: number } | null>} */
export async function suivreSerie(k, t, copier = copieParDefaut) {
  const serie = serieDe(t.source_id);
  if (!serie) return null;
  const [garde, ...trop] = await ouvertesSerie(k.base, serie);
  if (!garde) return null;
  const detail = [t.detail, ajoute(garde.detail)].filter(Boolean).join(' · ') || null;
  if ((garde.detail || null) !== detail) {
    // l'ancien texte reste dans l'historique (rien n'est perdu, même s'il avait été réécrit à la main)
    await k.base.inserer('qg_historique', { table_nom: 'qg_taches', element_id: garde.id, action: 'liste-maj', avant: { titre: garde.titre, detail: garde.detail || null }, apres: { titre: t.titre }, par: 'garde', quand: new Date().toISOString() });
    await k.base.modifier('qg_taches', garde.id, { detail }, garde.version);
  }
  if (garde.titre !== t.titre) {
    const r = await k.renommerTache(garde.id, t.titre);
    await copier(r && r.tache, 'renommee', sansDomino).catch(() => {});
  }
  await retirerTous(k, trop, copier);
  return { action: 'maj', retirees: trop.length };
}

/** Plus rien dans la liste cette nuit : sa tâche est faite (une seule), les doublons sont retirés. @param {any} k @param {string} serie @param {Function} [copier] @returns {Promise<number>} */
export async function finirSerie(k, serie, copier = copieParDefaut) {
  const [garde, ...trop] = await ouvertesSerie(k.base, serie);
  if (!garde) return 0;
  await retirerTous(k, trop, copier);
  const r = await k.terminerTache(garde.id, sansDomino);
  await copier(r && r.tache, 'faite', sansDomino).catch(() => {});
  return 1;
}
