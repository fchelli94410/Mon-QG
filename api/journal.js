// PATCH /api/journal?id=...  { statut }  -> change le Statut d'une ligne du « Journal Mon QG »
// (ex. un mail passé à « Traité », une tâche automatique « Masquée » depuis l'écran d'accueil). Uniquement les lignes de ce tableau ; rien n'est supprimé.
import { guard, send, readBody, notion, notionErrorMessage, withRetry, DEFAULT_JOURNAL } from './_lib.js';

const STATUTS = ['À valider', 'Traité', 'Masquée', 'OK', 'Raté'];
const clean = (id) => String(id || '').replace(/-/g, '').toLowerCase();

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== 'PATCH') {
    res.setHeader('Allow', 'PATCH');
    return send(res, 405, { error: 'method' });
  }
  const id = String((req.query && req.query.id) || new URL(req.url, 'http://x').searchParams.get('id') || '');
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return send(res, 400, { error: 'input', message: 'Identifiant invalide.' });
  const b = await readBody(req);
  if (!STATUTS.includes(b.statut)) return send(res, 400, { error: 'input', message: 'Statut inconnu.' });
  // réponse de Franck à une question du coach (Oui / Non), gardée dans l'Étiquette de la ligne
  if (b.reponse !== undefined && !['Oui', 'Non'].includes(b.reponse)) return send(res, 400, { error: 'input', message: 'Réponse inconnue.' });
  const ds = (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
  try {
    const page = await notion('pages/' + id);
    if (clean(page.parent && page.parent.data_source_id) !== clean(ds)) return send(res, 403, { error: 'scope', message: 'Cette ligne n’appartient pas au Journal.' });
    const props = { Statut: { select: { name: b.statut } } };
    if (b.reponse) props['Étiquettes'] = { rich_text: [{ text: { content: 'Réponse de Franck : ' + b.reponse } }] };
    await withRetry(() => notion('pages/' + id, 'PATCH', { properties: props }));
    return send(res, 200, { ok: true });
  } catch (e) {
    return send(res, 502, { error: 'notion', message: notionErrorMessage(e) });
  }
}
