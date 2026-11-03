// Rappels des tâches à heure fixe : chaque tâche Notion qui a une heure (dans les 8 prochains jours) a son double
// dans le calendrier Outlook (catégorie « Mon QG », libre, rappel 15 min avant), pour que l'iPhone prévienne Franck
// même appli fermée. Jamais de suppression : une tâche faite ou retirée garde son rendez-vous, rappel coupé.
import { notion, withRetry, config, toItem } from './_lib.js';
import { jetonServeur } from './_tri.js';

const G = 'https://graph.microsoft.com/v1.0';
const PROP = 'String {7c3e2a51-9b4d-4f0e-8a61-2d5c9e0b4f17} Name QgTache';
const enc = encodeURIComponent;
const isoUtc = (s) => new Date(s).toISOString().slice(0, 19);
const deGraph = (d) => String((d && d.dateTime) || '').slice(0, 19);

let dernier = 0;
let enCours = null;

export function syncRappels(opts = {}) {
  // une seule synchro à la fois sur cette instance (évite les doublons)
  enCours = (enCours || Promise.resolve()).catch(() => {}).then(() => synchro(opts));
  return enCours;
}

async function synchro({ force = false } = {}) {
  if (!force && Date.now() - dernier < 5 * 60000) return 'récent';
  dernier = Date.now();
  const at = await jetonServeur('Calendars.ReadWrite offline_access');
  if (!at) return 'pas de connexion Outlook';
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'outlook.timezone="UTC"' };
  const now = new Date();
  const debut = new Date(now.getTime() - 2 * 86400000);
  const fin = new Date(now.getTime() + 8 * 86400000);

  // 1. tâches à heure fixe, non faites, des prochains jours
  const { dataSource } = config();
  const d = await withRetry(() => notion(`data_sources/${dataSource}/query`, 'POST', {
    page_size: 100,
    filter: { and: [
      { property: 'Type', select: { equals: 'Tâche' } },
      { property: 'Archivé', checkbox: { equals: false } },
      { property: 'Date', date: { on_or_after: debut.toISOString().slice(0, 10) } },
      { property: 'Date', date: { on_or_before: fin.toISOString().slice(0, 10) } }
    ] }
  }));
  const taches = new Map();
  for (const r of d.results || []) { const t = toItem(r); if (t.date && t.date.start && t.date.start.length > 10) taches.set(t.id, t); }

  // 2. rendez-vous déjà créés par Mon QG (repérés par une propriété cachée)
  const evs = new Map();
  let url = `${G}/me/calendarview?startDateTime=${enc(debut.toISOString())}&endDateTime=${enc(new Date(now.getTime() + 60 * 86400000).toISOString())}`
    + `&$top=100&$select=id,subject,start,end,isReminderOn&$expand=singleValueExtendedProperties($filter=id eq '${PROP}')`;
  for (let p = 0; url && p < 10; p++) {
    const r = await fetch(url, { headers: h });
    if (!r.ok) return 'Outlook ' + r.status;
    const j = await r.json();
    for (const e of j.value || []) {
      const v = (e.singleValueExtendedProperties || [])[0];
      if (v && v.value) evs.set(v.value, e);
    }
    url = j['@odata.nextLink'] || null;
  }

  const patch = (id, corps) => fetch(`${G}/me/events/${enc(id)}`, { method: 'PATCH', headers: h, body: JSON.stringify(corps) });
  let crees = 0, modifies = 0, coupes = 0;

  // 3. créer ou recaler
  for (const t of taches.values()) {
    const debutT = new Date(t.date.start);
    const finT = t.date.end && t.date.end.length > 10 ? new Date(t.date.end) : new Date(debutT.getTime() + (t.duration || 15) * 60000);
    const sujet = 'Tâche : ' + t.title;
    const e = evs.get(t.id);
    if (!e) {
      if (debutT <= now) continue; // pas de rappel pour une heure déjà passée
      const r = await fetch(`${G}/me/events`, { method: 'POST', headers: h, body: JSON.stringify({
        subject: sujet, start: { dateTime: isoUtc(debutT), timeZone: 'UTC' }, end: { dateTime: isoUtc(finT), timeZone: 'UTC' },
        showAs: 'free', isReminderOn: true, reminderMinutesBeforeStart: 15, categories: ['Mon QG'],
        body: { contentType: 'text', content: 'Tâche Mon QG (rappel automatique). Fiche Notion : ' + (t.url || '') },
        singleValueExtendedProperties: [{ id: PROP, value: t.id }]
      }) });
      if (r.ok) crees++; else console.warn('rappel création', r.status);
    } else if (deGraph(e.start) !== isoUtc(debutT) || e.subject !== sujet || (!e.isReminderOn && debutT > now)) {
      const r = await patch(e.id, { subject: sujet, start: { dateTime: isoUtc(debutT), timeZone: 'UTC' }, end: { dateTime: isoUtc(finT), timeZone: 'UTC' }, isReminderOn: debutT > now });
      if (r.ok) modifies++;
    }
  }

  // 4. tâches faites, déplacées loin ou sans heure : on coupe le rappel (rien n'est supprimé)
  for (const [nid, e] of evs) {
    if (taches.has(nid)) continue;
    let t = null;
    try { t = toItem(await notion('pages/' + nid)); } catch { t = null; }
    if (t && !t.archived && t.date && t.date.start && t.date.start.length > 10) {
      // déplacée hors de la fenêtre : on recale l'heure
      const debutT = new Date(t.date.start);
      if (deGraph(e.start) !== isoUtc(debutT)) {
        const finT = new Date(debutT.getTime() + (t.duration || 15) * 60000);
        const r = await patch(e.id, { subject: 'Tâche : ' + t.title, start: { dateTime: isoUtc(debutT), timeZone: 'UTC' }, end: { dateTime: isoUtc(finT), timeZone: 'UTC' }, isReminderOn: true });
        if (r.ok) modifies++;
      }
      continue;
    }
    if (!e.isReminderOn && /^(Fait|Retiré) : /.test(e.subject || '')) continue;
    const titre = String(e.subject || '').replace(/^(Tâche|Fait|Retiré) : /, '');
    const r = await patch(e.id, { isReminderOn: false, subject: (t && t.archived ? 'Fait : ' : 'Retiré : ') + titre });
    if (r.ok) coupes++;
  }
  return `rappels : ${crees} créé(s), ${modifies} recalé(s), ${coupes} coupé(s)`;
}
