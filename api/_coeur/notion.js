// Cœur de Mon QG — lecture complète des bases Notion pour le transfert (toutes les pages, aucune limite muette).
import { notion, withRetry, config, toItem } from '../_lib.js';
import { relancesDs, relance } from '../_relances.js';
import { lectureCoeur, sansNotion, COUPEE } from './copieNotion.js';
// RET3 (G54, C91) : fiches et idées lues dans le cœur ; la synchro Notion → cœur continue en temps 1 (dominos écrits dans Notion
// ramenés dans le cœur) et s'arrête en temps 2 seulement (copie coupée).

async function toutLire(ds, filtre) {
  const out = [];
  let curseur;
  do {
    const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: 100, ...(filtre ? { filter: filtre } : {}), ...(curseur ? { start_cursor: curseur } : {}) }));
    out.push(...(d.results || []));
    curseur = d.has_more ? d.next_cursor : null;
  } while (curseur);
  return out;
}

export async function lireNotionPourTransfert() {
  if (sansNotion()) throw new Error('Synchro Notion → cœur arrêtée : ' + COUPEE); // temps 2 ; jamais une liste vide (qui fermerait tout)
  const lu_a = new Date().toISOString(); // moment de la lecture : ce qui change dans le cœur après n'est jamais fermé
  const [pages, rel] = await Promise.all([
    toutLire(config().dataSource, { property: 'Archivé', checkbox: { equals: false } }),
    toutLire(relancesDs(), { or: [{ property: 'Statut', select: { equals: 'En attente' } }, { property: 'Statut', select: { equals: 'Relancé' } }] })
  ]);
  return { items: pages.map(toItem), relances: rel.map(relance), lu_a };
}

// Idées : restent dans Notion (lecture seule ici). Fiches dossiers (projets) : dans le cœur depuis le 04/12, Notion = copie.
const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();
export async function lireProjets() {
  // 04/12 : fiches dossiers lues dans le cœur (écran Dossiers, revue du dimanche) ; Notion seulement sans base
  const duCoeur = await (await import('./fiches.js')).liste().catch(() => null);
  if (!duCoeur && lectureCoeur()) throw new Error('Fiches des dossiers illisibles dans le cœur'); // RET3 : pas de repli Notion
  const pages = duCoeur || await toutLire(config().dataSource, { and: [{ property: 'Type', select: { equals: 'Projet' } }, { property: 'Archivé', checkbox: { equals: false } }] });
  return pages.map((r) => {
    const p = r.properties || {};
    return { id: r.id, titre: txt(p['Élément']) || 'Sans titre', etat: (p['État projet'] && p['État projet'].select && p['État projet'].select.name) || '', domaine: (p.Domaine && p.Domaine.select && p.Domaine.select.name) || '', detail: txt(p['Détail']), lien: r.url, cree: r.created_time || null }; // cree : départ des 8 jours de DOS4
  });
}
export async function lireIdees() {
  // 27/11 : le filtre Notion sur « Idée business » échouait (option absente de la liste Notion) et l'onglet Idées
  // restait vide : on lit les fiches non archivées et on garde les idées ici.
  // RET3 (C91) : idées lues dans le cœur (copie unique des anciennes, puis plus jamais Notion) ; sans base : Notion, comme avant
  const duCoeur = lectureCoeur() ? await (await import('./fiches.js')).idees() : null;
  if (lectureCoeur() && !duCoeur) throw new Error('Idées illisibles dans le cœur');
  const pages = duCoeur || await toutLire(config().dataSource, { property: 'Archivé', checkbox: { equals: false } });
  return pages.filter((r) => /^Idée/.test((r.properties && r.properties.Type && r.properties.Type.select && r.properties.Type.select.name) || '')).map((r) => {
    const p = r.properties || {};
    return { id: r.id, titre: txt(p['Élément']) || 'Sans titre', genre: (p.Type && p.Type.select && p.Type.select.name) || 'Idée', detail: txt(p['Détail']), lien: r.url, cree: r.created_time };
  }).sort((a, b) => String(b.cree).localeCompare(String(a.cree)));
}
