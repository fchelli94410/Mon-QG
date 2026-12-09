// Cœur de Mon QG — lot 7 : la revue des idées, une fois par mois (maquette v4 « Idées », cahier IDE1, décision C76 du 09/12).
// Une idée à la fois, 4 choix : « J'en fais une tâche » (rangée dans « Un jour », sans date), « J'en fais un dossier »
// (« Pas encore lancé »), « Je la garde » (rien n'est écrit), « Plus utile » (Archivé : rien n'est supprimé).
// Les idées restent dans Notion : toute écriture Notion passe par api/_cascade.js (modifierItem), jamais un PATCH direct.
// La tâche créée garde l'id de la fiche Notion (notion_id) : la synchronisation la reconnaît et ne la recrée jamais.
// Test : tests/lot7.test.js (base en mémoire, faux _cascade).
// RET3 (G54, C91) : copie Notion coupée = l'idée est relue et changée dans le cœur (fiches.js), jamais dans Notion.
import { lectureCoeur } from './copieNotion.js';

export const CHOIX_IDEE = ['tache', 'dossier', 'garde', 'plus'];
const ID_NOTION = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

/** Les idées dans l'ordre de la revue : la plus ancienne d'abord (sans date de création : à la fin). */
export function ordreRevue(idees) {
  return (Array.isArray(idees) ? idees : []).filter((i) => i && i.id).slice()
    .sort((a, b) => String(a.cree || '9999').localeCompare(String(b.cree || '9999')));
}

const MESSAGES = {
  tache: 'C’est une tâche, rangée dans « Un jour ». Tu lui donneras une date plus tard',
  dossier: 'C’est un dossier, dans « Pas encore lancé »',
  garde: 'Gardée. On la revoit dans un mois',
  plus: 'Elle ne reviendra plus. Rien n’est effacé : elle est archivée'
};

/**
 * Applique le choix fait sur une idée.
 * @param {any} c le cœur (c.base, c.creerTache)
 * @param {{ id?: string, choix?: string }} a
 * @param {{ modifier?: ((id: string, body: any) => Promise<any>) | null, lire?: ((id: string) => Promise<any>) | null }} [o]
 *   modifier = _cascade.modifierItem ; lire = la fiche Notion relue avant d'écrire (forme toItem) ; remplaçables dans les tests
 */
export async function deciderIdee(c, a, { modifier = null, lire = null } = {}) {
  const id = String((a && a.id) || '').trim();
  const choix = String((a && a.choix) || '');
  if (!CHOIX_IDEE.includes(choix)) return { ok: false, message: 'Choix inconnu' };
  if (!ID_NOTION.test(id)) return { ok: false, message: 'Idée introuvable' };
  if (choix === 'garde') return { ok: true, message: MESSAGES.garde }; // rien n'est écrit : elle reviendra à la prochaine revue
  const F = lectureCoeur() ? await import('./fiches.js') : null; // RET3 : fiche « Idée » du cœur (copiée dans Notion tant que la copie est gardée)
  const m = modifier || (F ? F.modifierItemCoeur : (await import('../_cascade.js')).modifierItem);
  const relire = lire || (F ? F.lireItemCoeur : null) || (async (x) => { const L = await import('../_lib.js'); return L.toItem(await L.withRetry(() => L.notion('pages/' + x))); }); // lecture seule
  const noter = (apres) => c.base.inserer('qg_historique', { table_nom: 'idees', element_id: id, action: 'idee', avant: { type: 'Idée' }, apres: { choix, ...apres }, par: 'ecran', quand: new Date().toISOString() }).catch(() => {});
  if (choix === 'tache') {
    // deux appuis (ou un envoi refait au retour du réseau) : une seule tâche
    const deja = await c.base.un('qg_taches', 'notion_id', id).catch(() => null);
    if (deja) return { ok: true, message: MESSAGES.tache, tache: deja.id };
  }
  // relecture : seule une fiche encore « Idée » (ou « Idée business ») est changée ; sinon rien n'est écrit
  const fiche = await relire(id).catch(() => null);
  if (!fiche) return { ok: false, message: 'Idée introuvable : rien n’est changé' };
  // envoi rejoué (file hors ligne, double envoi) : la fiche est déjà dans l'état demandé = ok, rien n'est écrit (2e relecture, FAIBLE A)
  if (choix === 'dossier' && fiche.type === 'Projet' && fiche.projState === 'À lancer' && !fiche.archived) return { ok: true, message: MESSAGES.dossier, deja: true };
  if (choix === 'plus' && fiche.archived && /^Idée/.test(String(fiche.type || ''))) return { ok: true, message: MESSAGES.plus, deja: true };
  if (!/^Idée/.test(String(fiche.type || '')) || fiche.archived) return { ok: false, message: 'Ce n’est plus une idée : rien n’est changé' };
  if (choix === 'tache') {
    // Notion d'abord : si le cœur échoue ensuite, la synchronisation reprendra la fiche devenue « Tâche » (sans date = Un jour)
    const r = await m(id, { type: 'Tâche', date: null });
    const item = (r && r.item) || {};
    const titre = String(item.title || fiche.title || '').trim() || 'Idée à faire';
    const t = await c.creerTache({ titre: titre.replace(/^./, (x) => x.toUpperCase()), detail: item.detail || fiche.detail || null, date: null, source: 'idee', notion_id: id, forcer: true });
    await noter({ tache: t && t.tache ? t.tache.id : null });
    return { ok: true, message: MESSAGES.tache, tache: t && t.tache ? t.tache.id : null };
  }
  if (choix === 'dossier') {
    await m(id, { type: 'Projet', projState: 'À lancer' }); // _cascade recopie la fiche dans le cœur (fiches.recopier)
    await noter({ etat: 'À lancer' });
    return { ok: true, message: MESSAGES.dossier };
  }
  await m(id, { archived: true }); // « Plus utile » = Archivé, sans « Fait le » ni note « effacée »
  await noter({ archivee: true });
  return { ok: true, message: MESSAGES.plus };
}
