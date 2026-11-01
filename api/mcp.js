// /api/mcp — porte d'entrée de Mon QG pour l'appli Claude (connecteur personnalisé, protocole MCP).
// Étape 1 (V2) : LECTURE SEULE. Aucun outil ne crée, ne modifie ni ne supprime quoi que ce soit.
// Accès protégé par une clé secrète (réglage Vercel MCP_KEY), passée dans l'adresse : /api/mcp?key=...
import crypto from 'node:crypto';
import { config, notion, notionErrorMessage, toItem, withRetry, readBody, DEFAULT_JOURNAL } from './_lib.js';

const TZ = 'Europe/Paris';
const PROTOCOL = '2025-06-18';
const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();
const sel = (p) => (p && p.select && p.select.name) || '';
const num = (p) => (p && typeof p.number === 'number' ? p.number : null);
const CASE_NAMES = { 1: 'Tout de suite', 2: 'Important pas pressé', 3: 'Vite fait', 4: 'Peut attendre' };

function keyOk(req) {
  const want = (process.env.MCP_KEY || '').trim();
  if (want.length < 20) return false;
  const url = new URL(req.url, 'http://x');
  const got = url.searchParams.get('key') || '';
  const a = crypto.createHash('sha256').update(got).digest();
  const b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

async function allItems() {
  const { dataSource } = config();
  const items = [];
  let cursor; let n = 0;
  do {
    const page = await withRetry(() => notion(`data_sources/${dataSource}/query`, 'POST', {
      page_size: 100,
      filter: { property: 'Archivé', checkbox: { equals: false } },
      ...(cursor ? { start_cursor: cursor } : {})
    }));
    for (const r of page.results || []) if (r.object === 'page' && !r.in_trash) items.push(toItem(r));
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor && ++n < 30);
  return items;
}

// ---------- Les outils ----------
const TOOLS = [
  {
    name: 'ma_journee',
    title: 'Ma journée',
    description: "Tâches et rendez-vous Notion de Franck pour aujourd'hui (ou une date donnée), plus les tâches en retard non faites. Triées par case : 1 Tout de suite, 2 Important pas pressé, 3 Vite fait, 4 Peut attendre. Lecture seule.",
    inputSchema: { type: 'object', properties: { date: { type: 'string', description: 'Jour voulu au format AAAA-MM-JJ. Par défaut : aujourd’hui (heure de Paris).' } } },
    annotations: { readOnlyHint: true },
    async run(args) {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(String(args.date || '')) ? args.date : dayParis(new Date());
      const items = await allItems();
      const projets = Object.fromEntries(items.filter((i) => i.type === 'Projet').map((i) => [i.id, i.title]));
      const short = (i) => ({
        titre: i.title, type: i.type, domaine: i.domain || null,
        date: i.date ? i.date.start : null,
        case: i.case ? `${i.case} ${CASE_NAMES[i.case]}` : null,
        duree_min: i.duration, projet: i.parent ? (projets[i.parent] || null) : null, lien: i.url
      });
      const dated = items.filter((i) => i.date && ['Tâche', 'Agenda', 'À trier'].includes(i.type));
      const ofDay = dated.filter((i) => i.date.start.slice(0, 10) === day).sort((a, b) => (a.case || 9) - (b.case || 9));
      const late = dated.filter((i) => i.type !== 'Agenda' && i.date.start.slice(0, 10) < day);
      return { jour: day, du_jour: ofDay.map(short), en_retard: late.map(short), note: 'Rendez-vous Outlook : utiliser le connecteur Microsoft 365.' };
    }
  },
  {
    name: 'mes_projets',
    title: 'Mes projets',
    description: 'Projets Notion de Franck non archivés, avec leur état (À lancer, En cours, En attente), leur domaine et leurs tâches restantes. Lecture seule.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async run() {
      const items = await allItems();
      const projets = items.filter((i) => i.type === 'Projet');
      return {
        projets: projets.map((p) => {
          const taches = items.filter((t) => t.parent === p.id && t.type !== 'Projet');
          return {
            titre: p.title, etat: p.projState || null, domaine: p.domain || null, lien: p.url,
            taches_restantes: taches.map((t) => ({ titre: t.title, date: t.date ? t.date.start : null }))
          };
        })
      };
    }
  },
  {
    name: 'mon_journal',
    title: 'Mon journal',
    description: 'Dernières lignes du Journal Mon QG (bilans du soir, objectifs en cours, activité, mails à valider) des 8 derniers jours. Lecture seule.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async run() {
      const ds = (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
      const since = dayParis(new Date(Date.now() - 8 * 86400000));
      const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', {
        page_size: 60,
        sorts: [{ property: 'Quand', direction: 'descending' }],
        filter: { or: [
          { property: 'Quand', date: { on_or_after: since } },
          { and: [{ property: 'Type', select: { equals: 'Objectif' } }, { property: 'Statut', select: { equals: 'En cours' } }] }
        ] }
      }));
      return {
        lignes: (d.results || []).map((r) => {
          const p = r.properties || {};
          return {
            type: sel(p.Type), quand: (p.Quand && p.Quand.date && p.Quand.date.start) || null,
            titre: txt(p.Titre), resume: txt(p['Résumé']) || null, statut: sel(p.Statut) || null,
            serie: num(p['Série'])
          };
        })
      };
    }
  }
];

// ---------- Protocole (JSON-RPC, sans session) ----------
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(msg) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fail(msg && msg.id !== undefined ? msg.id : null, -32600, 'Requête invalide');
  const isNotif = msg.id === undefined || msg.id === null;
  if (isNotif) return null; // notifications (ex. initialized) : rien à répondre
  const { id, method, params = {} } = msg;
  if (method === 'initialize') {
    return ok(id, {
      protocolVersion: PROTOCOL,
      capabilities: { tools: {} },
      serverInfo: { name: 'mon-qg', title: 'Mon QG', version: '2.0.0' },
      instructions: "Mon QG : tâches, projets et journal de Franck (Notion). Réponses courtes en français. Lecture seule pour l'instant."
    });
  }
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') {
    return ok(id, { tools: TOOLS.map(({ run, ...t }) => t) });
  }
  if (method === 'tools/call') {
    const tool = TOOLS.find((t) => t.name === params.name);
    if (!tool) return fail(id, -32602, 'Outil inconnu : ' + params.name);
    try {
      const data = await tool.run(params.arguments || {});
      return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data });
    } catch (e) {
      return ok(id, { isError: true, content: [{ type: 'text', text: e.status ? notionErrorMessage(e) : 'Erreur : ' + e.message }] });
    }
  }
  return fail(id, -32601, 'Méthode inconnue : ' + method);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!keyOk(req)) { res.statusCode = 401; return res.end('Clé manquante ou incorrecte.'); }
  if (req.method !== 'POST') { res.statusCode = 405; res.setHeader('Allow', 'POST'); return res.end(); }
  if (!config().token) { res.statusCode = 500; return res.end('NOTION_TOKEN manquant sur Vercel.'); }
  const body = await readBody(req);
  const batch = Array.isArray(body);
  const out = (await Promise.all((batch ? body : [body]).map(handle))).filter(Boolean);
  if (!out.length) { res.statusCode = 202; return res.end(); }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(batch ? out : out[0]));
}
