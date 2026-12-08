// Cœur de Mon QG — liste « À faire » façon Things (décision du 08/12, retours de l’utilisateur) : infos courtes de chaque ligne et
// changement de dossier depuis la carte dépliée.
// 1) avecInfos : l'heure (rendez-vous pas encore dans Outlook, ou rendez-vous lié de l'agenda) et le nom du dossier rattaché ;
//    la description n'est jamais dans la ligne (elle est dans la carte dépliée). Noms des dossiers (relecture DA 09/12 : rien à
//    faire pour l’utilisateur) : les fiches dossiers du cœur (qg_etat « fiche:<id> », à jour à chaque lecture, donc à chaque
//    pouls), sinon ceux retenus par la page Dossiers ou par changerDossier. DOS1 : la vue « jour » ne lit jamais Notion ;
//    nom inconnu : pas de nom (DON1).
// 2) changerDossier (Q6) : le cœur d'abord (qg_taches.dossier_id + une ligne d'historique), puis Notion par
//    _cascade.modifierItem (« Projet parent »), jamais par un PATCH direct (piège P10 : rattacher / copierDossier).
// Tests : tests/liste-afaire.test.js.
import { cleDossier } from './dossiersVue.js';

export const INTROUVABLE = 'Cette tâche n’existe plus';

/** « … Rendez-vous prévu à 15 h 00 (…) » ou « à 15 h 00 (agenda) » → « 15:00 » ; sinon null (jamais une heure inventée). */
export function heureDe(detail) {
  const m = /Rendez-vous prévu à (\d{1,2}) h ?(\d{2})?/.exec(String(detail || '')) || /(?:^|\s)à (\d{1,2}) h (\d{2}) \(agenda\)/.exec(String(detail || ''));
  if (!m || Number(m[1]) > 23) return null;
  return `${m[1].padStart(2, '0')}:${m[2] || '00'}`;
}

export const CLE_NOMS = 'noms_dossiers';
/** Noms des dossiers retenus dans le cœur ({ clé du dossier: titre }) ; illisible : {}. @param {any} base */
export async function nomsConnus(base) {
  try { const v = (await base.etats(CLE_NOMS))['']; return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
/** Retient les noms lus par la page Dossiers (une seule écriture). @param {any} base @param {Array<{ id: string, titre: string }> | null} projets */
export async function retenirNoms(base, projets) {
  if (!Array.isArray(projets)) return;
  const m = Object.fromEntries(projets.filter((p) => p && p.id).map((p) => [cleDossier(p.id), String(p.titre || '').slice(0, 120)]));
  await base.etatEcrire(CLE_NOMS, m).catch(() => {});
}

const titreFiche = (v) => ((((v && v.properties) || {})['Élément'] || {}).title || []).map((x) => x.plain_text ?? ((x.text && x.text.content) || '')).join('').trim();
/** Noms tirés des fiches dossiers du cœur (jamais de Notion) ; le cache est mis à jour s'il a changé. @param {any} base */
export async function nomsDesFiches(base) {
  const connus = await nomsConnus(base);
  let fiches = {};
  try { fiches = (await base.etats('fiche:')) || {}; } catch { /* cache seul */ }
  const m = { ...connus };
  for (const v of Object.values(fiches)) { const n = v && v.id && titreFiche(v); if (n) m[cleDossier(v.id)] = n.slice(0, 120); }
  if (Object.keys(m).some((k) => m[k] !== connus[k])) await base.etatEcrire(CLE_NOMS, m).catch(() => {});
  return m;
}

/** @param {any[]} lignes lignes de maJournee (modifiées sur place) @param {{ taches: any[] }} d @param {any} base */
export async function avecInfos(lignes, d, base) {
  const parId = new Map((d.taches || []).map((t) => [t.id, t]));
  const noms = lignes.some((l) => l.genre === 'tache' && parId.get(l.id)?.dossier_id) ? await nomsDesFiches(base) : {};
  for (const l of lignes) {
    if (l.genre !== 'tache') continue;
    l.heure = heureDe(l.detail);
    const t = parId.get(l.id);
    l.dossier = (t && t.dossier_id && noms[cleDossier(t.dossier_id)]) || null;
    l.dossier_id = (t && t.dossier_id) || null;
  }
  return lignes;
}

/**
 * @param {any} c le cœur @param {string} id @param {string | null} dossierId
 * @param {{ modifier?: ((id: string, body: any) => Promise<any>) | null, nom?: string | null }} [o]
 */
export async function changerDossier(c, id, dossierId, { modifier = null, nom = null } = {}) {
  const t = id ? await c.base.un('qg_taches', 'id', id) : null;
  if (!t || t.statut === 'supprimee') return { ok: false, message: INTROUVABLE };
  const vers = dossierId ? String(dossierId) : null;
  if (cleDossier(t.dossier_id) === cleDossier(vers)) return { ok: true, message: 'Rien à changer' };
  await c.base.modifier('qg_taches', id, { dossier_id: vers }, t.version);
  await c.base.inserer('qg_historique', { table_nom: 'qg_taches', element_id: id, action: 'dossier', avant: { dossier: t.dossier_id || null }, apres: { dossier: vers, titre: nom || '' }, par: 'ecran', quand: new Date().toISOString() });
  if (vers && nom) { const n = await nomsConnus(c.base); if (n[cleDossier(vers)] !== nom) await c.base.etatEcrire(CLE_NOMS, { ...n, [cleDossier(vers)]: nom }).catch(() => {}); }
  let notion = true;
  if (t.notion_id) {
    try {
      const m = modifier || (await import('../_cascade.js')).modifierItem;
      await m(t.notion_id, { parent: vers });
    } catch (e) { notion = false; console.warn('dossier vers Notion', e && e.message); }
  }
  const dit = vers ? `Rangée dans le dossier ${nom ? `« ${nom} »` : 'choisi'}` : 'Retirée de son dossier';
  return { ok: true, message: notion ? dit : `${dit} (copie Notion pas encore faite)`, dossier: vers ? { id: vers, nom: nom || null } : null };
}
