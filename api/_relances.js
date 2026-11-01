// Base Notion « Relances » (dossiers où Franck attend une réponse). Partagé par /api/mcp, /api/home et /api/relance.
// Jamais de suppression : une relance finie passe à « Répondu » ou « Clos ».
import { notion, withRetry } from './_lib.js';

export const DEFAULT_RELANCES = '6ec5c175-87f2-42dd-bfdb-7a022f097dec'; // base « Relances » (Notion > Mon QG 2026)
export const relancesDs = () => (process.env.NOTION_RELANCES_ID || DEFAULT_RELANCES).trim();
export const STATUTS = ['En attente', 'Relancé', 'Répondu', 'Clos'];
export const isDay = (t) => /^\d{4}-\d{2}-\d{2}$/.test(String(t || ''));
export function addDays(day, n) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export const cleanId = (id) => String(id || '').replace(/-/g, '').toLowerCase();

const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();
const sel = (p) => (p && p.select && p.select.name) || '';
const num = (p) => (p && typeof p.number === 'number' ? p.number : null);
const day = (p) => (p && p.date && p.date.start) || null;

export function relance(page) {
  const p = page.properties || {};
  return {
    id: page.id, dossier: txt(p.Dossier), contact: txt(p.Contact) || null, statut: sel(p.Statut) || null, canal: sel(p.Canal) || null,
    envoye_le: day(p['Envoyé le']), prochaine_relance: day(p['Prochaine relance']),
    nombre_relances: num(p['Nombre de relances']) || 0, projet: txt(p.Projet) || null, notes: txt(p.Notes) || null, lien: page.url
  };
}

// Relances en cours (« En attente » ou « Relancé »), la plus urgente d'abord.
export async function openRelances() {
  const d = await withRetry(() => notion(`data_sources/${relancesDs()}/query`, 'POST', {
    page_size: 100, sorts: [{ property: 'Prochaine relance', direction: 'ascending' }],
    filter: { or: [{ property: 'Statut', select: { equals: 'En attente' } }, { property: 'Statut', select: { equals: 'Relancé' } }] }
  }));
  return (d.results || []).map(relance);
}

// Lit une fiche et vérifie qu'elle est bien dans la base Relances.
export async function getRelance(id) {
  if (!/^[0-9a-f-]{32,36}$/i.test(String(id || ''))) throw Object.assign(new Error('Identifiant invalide.'), { status: 400 });
  const cur = await withRetry(() => notion('pages/' + id));
  if (cleanId(cur.parent && cur.parent.data_source_id) !== cleanId(relancesDs())) {
    throw Object.assign(new Error('Cette fiche n’est pas dans la base Relances.'), { status: 403 });
  }
  return relance(cur);
}

// Propriétés Notion pour « je viens de relancer » (compteur +1, prochaine relance dans 7 jours sauf date donnée).
export function relanceProps(row, today, next) {
  return {
    Statut: { select: { name: 'Relancé' } },
    'Envoyé le': { date: { start: today } },
    'Nombre de relances': { number: (row.nombre_relances || 0) + 1 },
    'Prochaine relance': { date: { start: isDay(next) ? next : addDays(today, 7) } }
  };
}
