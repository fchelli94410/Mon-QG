// Cœur de Mon QG — lecture complète des bases Notion pour le transfert (toutes les pages, aucune limite muette).
import { notion, withRetry, config, toItem } from '../_lib.js';
import { relancesDs, relance } from '../_relances.js';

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
  const [pages, rel] = await Promise.all([
    toutLire(config().dataSource, { property: 'Archivé', checkbox: { equals: false } }),
    toutLire(relancesDs(), { or: [{ property: 'Statut', select: { equals: 'En attente' } }, { property: 'Statut', select: { equals: 'Relancé' } }] })
  ]);
  return { items: pages.map(toItem), relances: rel.map(relance) };
}
