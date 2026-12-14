// RET3 (G54, C91 ; M1 de la relecture) : la mémoire (index lu par mon_dossier, memoire, chercher) ne relit plus les bases Notion
// « Liste » et « Relances » dès que l'organisation est lue dans le cœur : les tâches (qg_taches) et les attentes (qg_relances)
// y sont indexées depuis le cœur, avec leur statut à jour (faite, supprimée, fermée = « clos »). Même forme que les lignes tirées
// de Notion (api/_souvenirs.js ligneNotion) : id « notion:<id Notion> » quand la copie existe (la ligne d'avant est mise à jour,
// pas doublée), sinon « coeur:<id> ». Le Journal Mon QG reste relu dans Notion (exception de C91). Sorti de _souvenirs.js (plafond).
import { lectureCoeur } from './_coeur/copieNotion.js';
import { ecrireRelie, etatLire, etatEcrire, coupe } from './_souvenirs.js';

/** Sources Notion encore relues par la mémoire : toutes sans cœur ; seulement le Journal sinon. @param {string} genre */
export const garderSource = (genre) => genre === 'journal' || !lectureCoeur();

// 2e relecture : id_outlook (mail d'origine, « outlook:<id> » de source_id) comme la colonne « Id Outlook » de Notion ;
// projet = NOM du dossier (comme la colonne « Projet » de Notion, lu par _liens.js ficheDuProjet), jamais son id.
const idOutlook = (t) => (String(t.source_id || '').startsWith('outlook:') ? String(t.source_id).slice(8).trim().split(/\s+/)[0] || null : null);
const idDe = (x) => (x.notion_id ? 'notion:' + x.notion_id : 'coeur:' + x.id);
/** Pure : une tâche du cœur → ligne de la mémoire. @param {any} t */
export function ligneTache(t) {
  const clos = t.statut !== 'ouverte';
  const meta = /** @type {any} */ ({ coeur_id: t.id, ...(t.notion_id ? { notion_id: t.notion_id } : {}), type: 'Tâche', statut: t.statut, modifie: t.maj || t.cree_le || null,
    ...(clos ? { clos: true } : {}), ...(t.dossier_id ? { parent: t.dossier_id } : {}), ...(t.date ? { date: String(t.date).slice(0, 16) } : {}), ...(t.cree_le ? { cree: t.cree_le } : {}), ...(idOutlook(t) ? { id_outlook: idOutlook(t) } : {}) });
  const texte = [t.detail, t.date ? 'Date : ' + t.date : '', 'Statut : ' + t.statut, t.fait_le ? 'Fait le : ' + String(t.fait_le).slice(0, 10) : ''].filter(Boolean).join('\n');
  return { id: idDe(t), source: 'tache', titre: coupe(t.titre || '(sans titre)', 300), personnes: '', texte: coupe(texte, 6000), quand: t.date || t.maj || t.cree_le || null, lien: t.mail_lien || null, meta };
}
/** Pure : une attente du cœur → ligne de la mémoire. @param {any} r @param {Map<string, string>} [noms] id du dossier → son nom */
export function ligneRelance(r, noms = new Map()) {
  const statut = r.statut === 'ouverte' ? ((r.nb_relances || 0) > 0 ? 'Relancé' : 'En attente') : ['abandon', 'tache_liee'].includes(r.ferme_raison) ? 'Clos' : 'Répondu'; // C121 : close avec sa tâche = « Clos » (comme dans Notion)
  const meta = /** @type {any} */ ({ coeur_id: r.id, ...(r.notion_id ? { notion_id: r.notion_id } : {}), statut, prochaine: r.prochaine || null, projet: (r.dossier_id && noms.get(r.dossier_id)) || null,
    modifie: r.maj || r.cree_le || null, ...(r.statut !== 'ouverte' ? { clos: true } : {}) });
  const texte = ['Statut : ' + statut, r.envoye_le ? 'Envoyé le : ' + r.envoye_le : '', r.prochaine ? 'Prochaine relance : ' + r.prochaine : '', r.contact ? 'Contact : ' + r.contact : ''].filter(Boolean).join('\n');
  return { id: idDe(r), source: 'relance', titre: coupe(r.objet || '(sans titre)', 300), personnes: coupe(r.contact || '', 300), texte, quand: r.envoye_le || r.cree_le || null, lien: r.mail_lien || null, meta };
}

/** Partie de la synchro de la mémoire : ce qui a changé dans le cœur depuis le dernier passage (créé ou modifié). */
export async function syncCoeur(fin, stats) {
  if (!lectureCoeur() || Date.now() > fin) return false;
  const { coeur } = await import('./_coeur/index.js');
  const base = coeur({ qui: 'memoire' }).base;
  const e = await etatLire('coeur').catch(() => ({}));
  const depuis = e.depuis || '2000-01-01T00:00:00.000Z';
  const debut = new Date().toISOString();
  let n = 0;
  const fiches = /** @type {Record<string, any>} */ (await base.etats('fiche:').catch(() => ({})));
  const noms = new Map(Object.values(fiches).filter((v) => v && v.id).map((v) => [v.id, ((((v.properties || {})['Élément'] || {}).title) || []).map((x) => x.plain_text || '').join('').trim()]));
  for (const [table, ligne] of /** @type {const} */ ([['qg_taches', (x) => ligneTache(x)], ['qg_relances', (x) => ligneRelance(x, noms)]])) {
    const vus = new Map();
    for (const col of ['maj', 'cree_le']) for (const x of await base.lire(table, { [col]: { gte: depuis } })) vus.set(x.id, x);
    const lignes = [...vus.values()].map(ligne);
    if (lignes.length) n += await ecrireRelie(lignes);
  }
  await etatEcrire('coeur', { depuis: debut });
  stats.coeur = n;
  return false;
}
