// GET  /api/items  -> toutes les fiches de la base (projets, tâches, idées, agenda, à trier) + Outlook (si connecté sur cet appareil)
// POST /api/items  -> crée une nouvelle fiche
import crypto from 'node:crypto';
import { config, guard, send, readBody, notion, notionErrorMessage, toItem, toProperties, DEFAULT_JOURNAL } from './_lib.js';
import './_souvenirs.js'; // 17/11 : toute page écrite part tout de suite dans l'index (mémoire)
import { relancesDs } from './_relances.js';
import { rangerTaches } from './_ranger.js';
import { garderConnexion } from './_tri.js';
import { waitUntil } from '@vercel/functions';
import { syncRappels } from './_rappels.js';
import { proposer, garderCorrection } from './_proposer.js';
import { titresCourts, reformulerTitres } from './_titres.js';
import { getMsEventsAuto, readMsCookies, saveMsCookies, clearMsCookies } from './_ms.js';

// Empreinte des 10 fiches modifiées en dernier (heure + contenu) : Notion arrondit l'heure à la minute, l'heure seule
// ne voit pas un 2e changement dans la même minute. Le Journal ignore les lignes des robots (« Tâche auto »),
// réécrites à chaque connexion Outlook : sinon l'écran rechargerait en boucle.
const empreinte = (ds, filter) => notion(`data_sources/${ds}/query`, 'POST', { page_size: 10, ...(filter ? { filter } : {}), sorts: [{ timestamp: 'last_edited_time', direction: 'descending' }] })
  .then((d) => crypto.createHash('sha1').update(JSON.stringify((d.results || []).map((r) => [r.id, r.last_edited_time, r.properties]))).digest('base64').slice(0, 16))
  .catch(() => null);
const SANS_ROBOTS = { property: 'Type', select: { does_not_equal: 'Tâche auto' } };
export async function pouls() {
  const { dataSource } = config();
  const [l, r, j] = await Promise.all([empreinte(dataSource), empreinte(relancesDs()), empreinte((process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim(), SANS_ROBOTS)]);
  return { l, r, j, at: new Date().toISOString() };
}

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const { dataSource } = config();

  try {
    if (req.method === 'GET') {
      // « pouls » (10/11) : 3 petites lectures -> l'heure du dernier changement de chaque base.
      // L'écran le demande toutes les 10 s et ne recharge que si quelque chose a bougé (Claude, robots, autre appareil).
      if ((new URL(req.url, 'http://x').searchParams.get('op') || '') === 'pouls') return send(res, 200, await pouls());
      const items = [];
      let cursor;
      let guardLoops = 0;
      // 26/11 (Franck : « la mise à jour met beaucoup de temps à disparaître ») : chaque rechargement relisait TOUTE la base,
      // y compris des années de tâches terminées (une lecture Notion par paquet de 100). L'écran n'utilise que les fiches
      // ouvertes et celles terminées récemment (Terminés : 7 jours ; calendrier) : on ne lit plus que celles-là.
      const recent = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
      const filtre = { or: [{ property: 'Archivé', checkbox: { equals: false } }, { timestamp: 'last_edited_time', last_edited_time: { on_or_after: recent } }] };
      do {
        const page = await notion(`data_sources/${dataSource}/query`, 'POST', {
          page_size: 100,
          filter: filtre,
          ...(cursor ? { start_cursor: cursor } : {})
        });
        for (const r of page.results || []) {
          if (r.object === 'page' && !r.in_trash) items.push(toItem(r));
        }
        cursor = page.has_more ? page.next_cursor : null;
      } while (cursor && ++guardLoops < 50);

      // Tâches du jour sans case : rangées automatiquement (Franck peut les déplacer ensuite).
      try { await rangerTaches(items); } catch (e) { console.warn('ranger :', e.message); }

      // Rendez-vous Outlook : de 8 jours avant (semaine en cours, rendez-vous déjà passés) à 30 jours après
      const ck = readMsCookies(req);
      let outlook = 'off';
      if (ck.access || ck.refresh) {
        const day = 24 * 60 * 60 * 1000;
        const now = Date.now();
        const ms = await getMsEventsAuto(ck.access, ck.refresh, new Date(now - 8 * day).toISOString(), new Date(now + 30 * day).toISOString());
        if (ms.tokens) saveMsCookies(res, ms.tokens);
        // connexion gardée pour le tri automatique des mails (au plus une fois par jour, sans bloquer si Notion est lent)
        const rt = (ms.tokens && ms.tokens.refreshToken) || ck.refresh;
        if (rt && !ms.expired) await Promise.race([garderConnexion(rt).catch((e) => console.warn('tri connexion :', e.message)), new Promise((r) => setTimeout(r, 2500))]);
        if (ms.expired) { clearMsCookies(res); outlook = 'expired'; }
        else if (ms.error) outlook = 'error';
        else { outlook = 'ok'; items.push(...(ms.events || [])); }
      }

      // titres illisibles : raccourcis (Outlook à l'affichage, Notion en arrière-plan avec le texte d'origine gardé dans la fiche)
      titresCourts(items);
      waitUntil(reformulerTitres(items).catch((e) => console.warn('titres :', e.message)));
      // rappels Outlook des tâches à heure fixe (au plus toutes les 5 min, sans faire attendre l'écran)
      waitUntil(syncRappels().catch((e) => console.warn('rappels :', e.message)));
      return send(res, 200, { items, at: new Date().toISOString(), outlook });
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      // « Ajouter » : une phrase -> une fiche proposée (rien n'est créé ici)
      const op = String((req.query && req.query.op) || new URL(req.url, 'http://x').searchParams.get('op') || '');
      if (op === 'proposer') return send(res, 200, { proposition: await proposer(body).catch(() => null) });
      if (op === 'correction') return send(res, 200, await garderCorrection(body).catch((e) => ({ ok: false, message: e.message })));
      const input = {
        title: body.title,
        type: body.type || 'À trier',
        ...(body.domain ? { domain: body.domain } : {}),
        ...(body.date ? { date: body.date } : {}),
        ...(body.parent ? { parent: body.parent } : {}),
        ...(body.type === 'Projet' ? { projState: body.projState || 'À lancer' } : {}),
        ...(body.case ? { case: body.case } : {}),
        ...(body.duration ? { duration: body.duration } : {}),
        ...(body.frequence ? { frequence: body.frequence } : {}),
        ...(Array.isArray(body.jours) && body.jours.length ? { jours: body.jours } : {}),
        ...(typeof body.order === 'number' ? { order: body.order } : {}),
        ...(body.reporte ? { reporte: body.reporte } : {})
      };
      const created = await notion('pages', 'POST', {
        parent: { type: 'data_source_id', data_source_id: dataSource },
        properties: toProperties(input)
      });
      if (input.type === 'Projet') await (await import('./_coeur/fiches.js')).recopier(created.id).catch((e) => console.warn('fiche cœur', e.message)); // 04/12
      if (input.date && String(input.date.start || '').length > 10 && input.type !== 'Projet') waitUntil(import('./_coeur/rdvHeure.js').then((m) => m.rendezVousDepuisNotion(input.title, input.date.start)).catch((e) => console.warn('rendez-vous :', e.message))); // AGE1 (G31) : heure précise = vrai rendez-vous Outlook
      return send(res, 201, { item: toItem(created) });
    }

    res.setHeader('Allow', 'GET, POST');
    return send(res, 405, { error: 'method' });
  } catch (e) {
    if (e.status === 400 && !e.code) return send(res, 400, { error: 'input', message: e.message });
    return send(res, 502, { error: 'notion', message: notionErrorMessage(e) });
  }
}
