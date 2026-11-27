// Cœur de Mon QG — transfert unique des fiches Notion vers le cœur (exigence G1 du cahier des charges).
// Rien n'est supprimé ni modifié dans Notion. Chaque fiche passe par le point d'écriture unique : les doublons actuels
// sont fusionnés (même chose) ou donnent une question Oui/Non (doute). Le transfert peut être relancé sans risque :
// une fiche déjà transférée est reconnue par son identifiant Notion et n'est jamais recréée.

import { jourParis } from './dates.js';

const estJour = (s) => /^\d{4}-\d{2}-\d{2}/.test(String(s || ''));

// Notion « Planning par date » → tâches du cœur. Seules les tâches ouvertes passent.
// Les habitudes, idées, objectifs et projets restent dans Notion (cahier des charges § 2.3 et D8).
// Un « Agenda » ou une tâche avec heure précise n'est pas une tâche : il est listé à part (rendez-vous à vérifier dans Outlook).
export function planifierTaches(items, aujourdhui = jourParis()) {
  const taches = [];
  const rendezVous = [];
  const ignores = [];
  for (const x of items || []) {
    if (x.archived) continue;
    if (x.type !== 'Tâche' && x.type !== 'Agenda' && x.type !== 'À trier') { ignores.push({ id: x.id, type: x.type, titre: x.title }); continue; }
    if (x.frequence || (x.jours && x.jours.length)) { ignores.push({ id: x.id, type: 'Habitude', titre: x.title }); continue; }
    const debut = x.date && x.date.start;
    const avecHeure = !!(debut && /T\d{2}:\d{2}/.test(debut));
    // Un « Agenda » est un rendez-vous : il reste dans l'agenda, il n'est pas une tâche.
    // Une tâche avec une heure déjà passée (ex. « Tennis à midi » du 17/11) est un moment passé : elle ne devient pas
    // une tâche en retard. Une tâche avec une heure à venir reste une tâche à cette date (l'heure est gardée dans le détail).
    if (x.type === 'Agenda' || (avecHeure && debut.slice(0, 10) < aujourdhui)) { rendezVous.push({ id: x.id, titre: x.title, debut, type: x.type }); continue; }
    // « Plus tard » (Reporté au) : la fiche revenait à cette date ; c'est désormais sa date.
    const date = estJour(x.reporte) ? x.reporte.slice(0, 10) : estJour(debut) ? debut.slice(0, 10) : null;
    taches.push({
      notion_id: x.id,
      titre: x.title,
      detail: [x.detail, avecHeure ? `Prévu à ${debut.slice(11, 16).replace(':', ' h ')}` : ''].filter(Boolean).join(' · ') || null,
      date,
      un_jour_depuis: date ? null : String(x.created || aujourdhui).slice(0, 10),
      source_id: x.mailId ? 'outlook:' + x.mailId : null,
      ordre: typeof x.order === 'number' ? x.order : null,
      source: 'transfert-notion',
      cree: x.created || ''
    });
  }
  // la plus ancienne d'abord : c'est elle qui est gardée quand deux fiches disent la même chose
  taches.sort((a, b) => a.cree.localeCompare(b.cree));
  return { taches, rendezVous, ignores };
}

// Notion « Relances » → relances du cœur. Seules « En attente » et « Relancé » passent.
export function planifierRelances(relances) {
  const out = [];
  for (const r of relances || []) {
    if (r.statut !== 'En attente' && r.statut !== 'Relancé') continue;
    const notes = String(r.notes || '');
    const cid = (notes.match(/cid:(\S+)/) || [])[1] || null;
    const envoi = (notes.match(/envoi:(\S+)/) || [])[1] || null;
    out.push({
      notion_id: r.id,
      objet: r.dossier,
      contact: r.contact,
      genre: 'attente',
      envoye_le: r.envoye_le || null,
      envoye_a_instant: envoi,
      prochaine: r.prochaine_relance || null,
      nb_relances: r.nombre_relances || 0,
      conversation_id: cid,
      destinataires: [...new Set((`${r.contact || ''} ${notes}`.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []).map((a) => a.toLowerCase()))],
      source: 'transfert-notion',
      cree: r.envoye_le || ''
    });
  }
  out.sort((a, b) => a.cree.localeCompare(b.cree));
  return out;
}

// Exécute le transfert avec le point d'écriture unique. Renvoie un bilan lisible.
// Une fiche Notion réunie avec une autre (doublon) est retenue comme « alias » : elle n'est jamais recréée ensuite,
// même une fois la tâche gardée cochée (27/11, audit).
const ALIAS = 'alias:';
async function alias(c, notionId) { return (await c.base.etats(ALIAS + notionId))[''] || null; }

export async function transferer(c, { items, relances }, aujourdhui = jourParis()) {
  const bilan = { taches: { creees: 0, fusionnees: 0, questions: 0, deja: 0 }, relances: { creees: 0, fusionnees: 0, questions: 0, deja: 0 }, rendezVous: [], ignores: 0 };
  const { taches, rendezVous, ignores } = planifierTaches(items, aujourdhui);
  bilan.rendezVous = rendezVous;
  bilan.ignores = ignores.length;
  for (const t of taches) {
    if (await c.base.un('qg_taches', 'notion_id', t.notion_id) || await alias(c, t.notion_id)) { bilan.taches.deja++; continue; }
    const { cree, ...donnees } = t;
    const r = await c.creerTache(donnees);
    if (r.action === 'cree') bilan.taches.creees++;
    else if (r.action === 'question') bilan.taches.questions++;
    else { bilan.taches.fusionnees++; if (r.tache && r.tache.notion_id !== t.notion_id) await c.base.etatEcrire(ALIAS + t.notion_id, { table: 'qg_taches', id: r.tache.id }); }
  }
  for (const x of planifierRelances(relances)) {
    if (await c.base.un('qg_relances', 'notion_id', x.notion_id) || await alias(c, x.notion_id)) { bilan.relances.deja++; continue; }
    const { cree, ...donnees } = x;
    const r = await c.creerRelance(donnees);
    if (r.action === 'cree') bilan.relances.creees++;
    else if (r.action === 'question') bilan.relances.questions++;
    else { bilan.relances.fusionnees++; if (r.relance && r.relance.notion_id !== x.notion_id) await c.base.etatEcrire(ALIAS + x.notion_id, { table: 'qg_relances', id: r.relance.id }); }
  }
  return bilan;
}

// Lit une fiche Notion pour CONFIRMER qu'elle est fermée avant de fermer quoi que ce soit dans le cœur.
// Tâche : { ferme, fait } ; relance : { ferme, raison }. null = on ne sait pas (rien n'est fermé).
export async function confirmerNotion(genre, id) {
  try {
    const { notion } = await import('../_lib.js');
    const page = await notion('pages/' + id);
    const p = page.properties || {};
    if (genre === 'tache') {
      if (page.in_trash || page.archived) return { ferme: true, fait: false };
      const archive = !!(p['Archivé'] && p['Archivé'].checkbox);
      const faitLe = !!(p['Fait le'] && p['Fait le'].date && p['Fait le'].date.start);
      return { ferme: archive, fait: archive && faitLe };
    }
    const statut = (p.Statut && p.Statut.select && p.Statut.select.name) || '';
    if (page.in_trash || page.archived) return { ferme: true, raison: 'abandon' };
    return statut === 'Répondu' ? { ferme: true, raison: 'reponse' } : statut === 'Clos' ? { ferme: true, raison: 'abandon' } : { ferme: false };
  } catch { return null; }
}

// Synchronisation de transition (tant que l'oral, Claude et les robots écrivent encore dans Notion) :
//   1. ce qui est nouveau dans Notion arrive dans le cœur (transferer, sans doublon) ;
//   2. une tâche ou une relance fermée dans Notion est fermée dans le cœur, SEULEMENT après avoir relu sa fiche et
//      constaté qu'elle est bien fermée (cochée = faite ; rangée sans « Fait le » = effacée ; relance Répondu ou Clos) ;
//      jamais pour une fiche simplement absente de la liste lue (ex. tâche à heure passée, type changé) ;
//      jamais pour une chose créée ou modifiée dans le cœur après le début de la lecture de Notion ;
//   3. une tâche déplacée dans Notion après sa dernière modification dans le cœur prend la date de Notion.
// Rien n'est jamais supprimé. Relancer la synchronisation ne change rien de plus (idempotente).
export async function synchroniser(c, donnees, aujourdhui = jourParis(), { confirmer = confirmerNotion } = {}) {
  const bilan = await transferer(c, donnees, aujourdhui);
  const luA = donnees.lu_a || '9999'; // sans heure de lecture connue : pas de garde (tests, transfert manuel)
  const recent = (x) => String(x.maj || x.cree_le || '') >= luA;
  const ouvertsNotion = new Set((donnees.items || []).filter((x) => !x.archived).map((x) => x.id));
  const planifiees = new Map(planifierTaches(donnees.items, aujourdhui).taches.map((t) => [t.notion_id, t]));
  const infosNotion = new Map((donnees.items || []).map((x) => [x.id, x]));
  const relancesNotion = new Set(planifierRelances(donnees.relances).map((r) => r.notion_id));
  bilan.fermees = 0;
  bilan.deplacees = 0;
  for (const t of await c.base.lire('qg_taches', { statut: 'ouverte' })) {
    if (!t.notion_id || recent(t)) continue;
    if (!ouvertsNotion.has(t.notion_id)) {
      const v = await confirmer('tache', t.notion_id);
      if (!v || !v.ferme) continue;
      if (v.fait) await c.terminerTache(t.id); else await c.supprimerTache(t.id);
      bilan.fermees++;
      continue;
    }
    const n = planifiees.get(t.notion_id);
    const modifNotion = (infosNotion.get(t.notion_id) || {}).edited || '';
    if (n && (n.date || null) !== (t.date || null) && modifNotion > String(t.maj || t.cree_le || '')) { await c.deplacerTache(t.id, n.date); bilan.deplacees++; }
  }
  for (const r of await c.base.lire('qg_relances', { statut: 'ouverte' })) {
    if (!r.notion_id || recent(r) || relancesNotion.has(r.notion_id)) continue;
    const v = await confirmer('relance', r.notion_id);
    if (!v || !v.ferme) continue;
    await c.fermerRelance(r.id, v.raison);
    bilan.fermees++;
  }
  return bilan;
}

// Suivis qui se ferment seuls (accord de Franck du 27/11) : un dossier rangé « Suivi » est clos quand la DERNIÈRE chose
// ouverte qui lui était rattachée (tâche dont il est le projet parent, ou relance qui porte son nom) vient de se fermer.
// Un suivi qui n'a jamais eu de tâche ni de relance rattachée n'est jamais fermé tout seul (on ne sait pas s'il est fini).
// Les vrais projets ne se ferment jamais seuls (ils ont un objectif de fin, cahier des charges D7).
export function suivisAFermer({ items = [], relances = [] }, projets, genres, avant) {
  const ouverts = {};
  for (const p of projets) {
    if (!genres[p.id] || genres[p.id].genre !== 'suivi') continue;
    const n = items.filter((x) => !x.archived && x.parent === p.id && x.type !== 'Projet').length
      + relances.filter((r) => (r.statut === 'En attente' || r.statut === 'Relancé') && r.projet && r.projet.trim().toLowerCase() === p.titre.trim().toLowerCase()).length;
    ouverts[p.id] = n;
  }
  const fermer = Object.keys(ouverts).filter((id) => ouverts[id] === 0 && avant[id] && avant[id].ouverts > 0);
  return { ouverts, fermer };
}
