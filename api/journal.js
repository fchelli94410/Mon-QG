// PATCH /api/journal?id=...  { statut }  -> change le Statut d'une ligne du « Journal Mon QG »
// GET   /api/journal?id=...&op=brouillon -> texte de la réponse préparée (si modifiable dans Mon QG)
// PATCH /api/journal?id=...  { brouillon }  -> réécrit le brouillon Outlook avec ce texte (jamais envoyé)
// (ex. un mail passé à « Traité », une tâche automatique « Masquée » depuis l'écran d'accueil). Uniquement les lignes de ce tableau ; rien n'est supprimé.
import { guard, send, readBody, notion, notionErrorMessage, withRetry, DEFAULT_JOURNAL } from './_lib.js';
import { lireBrouillon, ecrireBrouillon, reveillerClaude } from './_direct.js';
import { jetonServeur } from './_tri.js';

const STATUTS = ['À valider', 'Traité', 'Masquée', 'OK', 'Raté'];
const clean = (id) => String(id || '').replace(/-/g, '').toLowerCase();

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== 'PATCH' && req.method !== 'GET') {
    res.setHeader('Allow', 'GET, PATCH');
    return send(res, 405, { error: 'method' });
  }
  const id = String((req.query && req.query.id) || new URL(req.url, 'http://x').searchParams.get('id') || '');
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return send(res, 400, { error: 'input', message: 'Identifiant invalide.' });
  const ds0 = (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
  const dansJournal = async () => { const pg = await notion('pages/' + id); return clean(pg.parent && pg.parent.data_source_id) === clean(ds0); };
  if (req.method === 'GET') {
    try {
      if (!(await dansJournal())) return send(res, 403, { error: 'scope', message: 'Cette ligne n’appartient pas au Journal.' });
      return send(res, 200, await lireBrouillon(id));
    } catch (e) { return send(res, 502, { error: 'notion', message: notionErrorMessage(e) }); }
  }
  const b = await readBody(req);
  // Franck répond à la question de Claude sur un mail : la ligne repart vers Claude, qui prépare la réponse avec cette précision
  if (b.reponseClaude !== undefined) {
    const rep = String(b.reponseClaude || '').trim().slice(0, 1500);
    if (!rep) return send(res, 400, { error: 'input', message: 'La réponse est vide.' });
    try {
      const pg = await notion('pages/' + id);
      if (clean(pg.parent && pg.parent.data_source_id) !== clean(ds0)) return send(res, 403, { error: 'scope', message: 'Cette ligne n’appartient pas au Journal.' });
      const q = ((pg.properties.Question && pg.properties.Question.rich_text) || []).map((t) => t.plain_text || '').join('').trim();
      const texte = ('Franck a répondu à ta question' + (q ? ' (« ' + q.slice(0, 300) + ' »)' : '') + ' : ' + rep + ' — Prépare la réponse avec ça, sans reposer la question.').slice(0, 2000);
      await withRetry(() => notion('pages/' + id, 'PATCH', { properties: {
        Question: { rich_text: [{ text: { content: texte } }] },
        'Étiquettes': { rich_text: [{ text: { content: 'Tri auto, réponse de Franck' } }] }
      } }));
      const reveil = await reveillerClaude().catch(() => 'raté');
      return send(res, 200, { ok: true, reveil });
    } catch (e) { return send(res, 502, { error: 'notion', message: notionErrorMessage(e) }); }
  }
  if (b.brouillon !== undefined) {
    try {
      if (!(await dansJournal())) return send(res, 403, { error: 'scope', message: 'Cette ligne n’appartient pas au Journal.' });
      const at = await jetonServeur();
      if (!at) return send(res, 503, { error: 'outlook', message: 'Connexion Outlook indisponible. Reconnecte Outlook dans Mon QG.' });
      return send(res, 200, await ecrireBrouillon(at, id, b.brouillon));
    } catch (e) {
      if (e.status && e.status < 500) return send(res, e.status, { error: 'brouillon', message: e.message });
      return send(res, 502, { error: 'brouillon', message: e.message || notionErrorMessage(e) });
    }
  }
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
