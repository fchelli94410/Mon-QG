// GET /api/home -> les infos que Claude écrit à chaque passage (mails, bilan, second cerveau, style, objectif).
// Elles sont dans le bloc de code de la fiche Notion « Données de l'écran d'accueil (Claude) ». Lecture seule.
import { guard, send, notion, notionErrorMessage } from './_lib.js';

const DEFAULT_HOME_PAGE = '4095061e-c9b2-8107-8da3-d93903caeee8';

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(res, 405, { error: 'method' });
  }
  const page = (process.env.NOTION_HOME_PAGE_ID || DEFAULT_HOME_PAGE).trim();
  try {
    const d = await notion(`blocks/${page}/children?page_size=50`);
    const code = (d.results || []).find((b) => b.type === 'code');
    if (!code) return send(res, 200, { home: null });
    const text = (code.code.rich_text || []).map((t) => t.plain_text || '').join('');
    try {
      return send(res, 200, { home: JSON.parse(text) });
    } catch {
      return send(res, 200, { home: null, message: 'Le bloc de données Notion est mal écrit.' });
    }
  } catch (e) {
    return send(res, 502, { error: 'notion', message: notionErrorMessage(e) });
  }
}
