// PATCH /api/item?id=...  -> modifie une fiche existante (titre, type, date, domaine, terminé, état, projet, ordre)
// Aucune suppression possible : « terminer » ou « archiver » coche simplement la case Archivé.
import { guard, send, readBody, notionErrorMessage } from './_lib.js';
import './_souvenirs.js'; // 17/11 : toute page écrite part tout de suite dans l'index (mémoire)
import { modifierItem, rappelsApres } from './_cascade.js';
import { waitUntil } from '@vercel/functions';
import { jetonServeur } from './_tri.js';
import { fermerMailDeTache } from './_mailtache.js';
import { finirRdv } from './_ms.js';

// 16/11 (règle 8) : tâche cochée dans l'appli -> son mail lié (colonne « Id Outlook ») passe « terminé » et quitte la boîte au prochain passage
async function fermerMailLie(id) {
  const at = await jetonServeur();
  if (at) await fermerMailDeTache(at, id);
}

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== 'PATCH') {
    res.setHeader('Allow', 'PATCH');
    return send(res, 405, { error: 'method' });
  }
  const id = String((req.query && req.query.id) || new URL(req.url, 'http://x').searchParams.get('id') || '');
  try {
    const body = await readBody(req);
    // 18/11 : rendez-vous Outlook (id « ms_… ») coché fait / décoché -> catégorie « Fait (Mon QG) », rien n'est supprimé
    if (id.startsWith('ms_')) {
      if (!body || typeof body.archived !== 'boolean') return send(res, 400, { error: 'input', message: 'Un rendez-vous Outlook se change dans Outlook ; ici, seulement « fait ».' });
      const r = await finirRdv(await jetonServeur('Calendars.ReadWrite offline_access').catch(() => null), id, body.archived);
      if (r.erreur) return send(res, 502, { error: 'outlook', message: r.erreur });
      rappelsApres('rendez-vous ' + id); // 18/11 soir : son alarme « ⏰ Dans 1 h » est coupée (ou rallumée) en arrière-plan
      return send(res, 200, { item: r.item, effets: [] });
    }
    // porte unique : la fiche + tous ses dominos (attentes liées, tâches du dossier, rappels Outlook)
    const { item, effets } = await modifierItem(id, body, { dominos: !(body && body.sansDominos) }); // sansDominos : « Changer » tâche <-> attente
    if (body && body.archived === true && item && item.type === 'Tâche') waitUntil(fermerMailLie(id).catch((e) => console.warn('mail lié', e.message)));
    return send(res, 200, { item, effets });
  } catch (e) {
    if (e.scope) return send(res, 403, { error: 'scope', message: e.message });
    if (e.status === 400 && !e.code) return send(res, 400, { error: 'input', message: e.message });
    if (e.status === 404) return send(res, 404, { error: 'notfound', message: 'Fiche introuvable dans Notion. Actualise l’appli.' });
    return send(res, 502, { error: 'notion', message: notionErrorMessage(e) });
  }
}
