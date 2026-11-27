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
export async function transferer(c, { items, relances }, aujourdhui = jourParis()) {
  const bilan = { taches: { creees: 0, fusionnees: 0, questions: 0, deja: 0 }, relances: { creees: 0, fusionnees: 0, questions: 0, deja: 0 }, rendezVous: [], ignores: 0 };
  const { taches, rendezVous, ignores } = planifierTaches(items, aujourdhui);
  bilan.rendezVous = rendezVous;
  bilan.ignores = ignores.length;
  for (const t of taches) {
    if (await c.base.un('qg_taches', 'notion_id', t.notion_id)) { bilan.taches.deja++; continue; }
    const { cree, ...donnees } = t;
    const r = await c.creerTache(donnees);
    if (r.action === 'cree') bilan.taches.creees++;
    else if (r.action === 'question') bilan.taches.questions++;
    else bilan.taches.fusionnees++;
  }
  for (const x of planifierRelances(relances)) {
    if (await c.base.un('qg_relances', 'notion_id', x.notion_id)) { bilan.relances.deja++; continue; }
    const { cree, ...donnees } = x;
    const r = await c.creerRelance(donnees);
    if (r.action === 'cree') bilan.relances.creees++;
    else if (r.action === 'question') bilan.relances.questions++;
    else bilan.relances.fusionnees++;
  }
  return bilan;
}

// Synchronisation de transition (tant que l'oral, Claude et les robots écrivent encore dans Notion) :
//   1. ce qui est nouveau dans Notion arrive dans le cœur (transferer, sans doublon) ;
//   2. une tâche ou une relance cochée, archivée ou close dans Notion est fermée dans le cœur ;
//   3. une tâche déplacée dans Notion après sa dernière modification dans le cœur prend la date de Notion.
// Rien n'est jamais supprimé. Relancer la synchronisation ne change rien de plus (idempotente).
export async function synchroniser(c, donnees, aujourdhui = jourParis()) {
  const bilan = await transferer(c, donnees, aujourdhui);
  const ouvertsNotion = new Map(planifierTaches(donnees.items, aujourdhui).taches.map((t) => [t.notion_id, t]));
  const infosNotion = new Map((donnees.items || []).map((x) => [x.id, x]));
  const relancesNotion = new Set(planifierRelances(donnees.relances).map((r) => r.notion_id));
  bilan.fermees = 0;
  bilan.deplacees = 0;
  for (const t of await c.base.lire('qg_taches', { statut: 'ouverte' })) {
    if (!t.notion_id) continue;
    const n = ouvertsNotion.get(t.notion_id);
    if (!n) { await c.terminerTache(t.id); bilan.fermees++; continue; }
    const modifNotion = (infosNotion.get(t.notion_id) || {}).edited || '';
    if ((n.date || null) !== (t.date || null) && modifNotion > String(t.maj || t.cree_le || '')) { await c.deplacerTache(t.id, n.date); bilan.deplacees++; }
  }
  for (const r of await c.base.lire('qg_relances', { statut: 'ouverte' })) {
    if (r.notion_id && !relancesNotion.has(r.notion_id)) { await c.fermerRelance(r.id, 'fermee_dans_notion'); bilan.fermees++; }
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
