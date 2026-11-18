// Rappels des tâches à heure fixe : chaque tâche Notion qui a une heure (dans les 8 prochains jours) a son double
// dans le calendrier Outlook (catégorie « Mon QG », libre, rappel 15 min avant), pour que l'iPhone prévienne Franck
// même appli fermée. Jamais de suppression : une tâche faite ou retirée garde son rendez-vous, rappel coupé.
import { notion, withRetry, config, toItem } from './_lib.js';
import { jetonServeur } from './_tri.js';
import { CAT_FAIT } from './_ms.js';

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
    + `&$top=100&$select=id,subject,start,end,isReminderOn,reminderMinutesBeforeStart,isAllDay,isCancelled,categories&$expand=singleValueExtendedProperties($filter=id eq '${PROP}')`;
  const reels = []; // 16/11 : vrais rendez-vous (pas créés par Mon QG)
  const faits = new Set(); // 18/11 soir : rendez-vous cochés faits (catégorie « Fait (Mon QG) ») : plus d'alarme ni de rappel
  for (let p = 0; url && p < 10; p++) {
    const r = await fetch(url, { headers: h });
    if (!r.ok) return 'Outlook ' + r.status;
    const j = await r.json();
    for (const e of j.value || []) {
      const v = (e.singleValueExtendedProperties || [])[0];
      if (v && v.value) evs.set(v.value, e);
      else if ((e.categories || []).includes(CAT_FAIT)) faits.add('rdv1h:' + e.id.slice(-40));
      else if (!(e.categories || []).includes('Mon QG')) reels.push(e);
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
    if (taches.has(nid) || nid.startsWith('rdv1h:')) continue; // alarmes de rendez-vous : gérées plus bas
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
  // 5. 16/11 23 h 15 (décision de Franck) : vrais rendez-vous de l'agenda (8 prochains jours) -> le rappel de l'iPhone sonne
  //    la veille à 20 h pour un rendez-vous du matin (avant 12 h), 3 h avant sinon ; + une alarme « ⏰ Dans 1 h » (événement libre
  //    Mon QG, rappel à l'heure). Rien n'est supprimé ; rendez-vous annulé ou disparu = alarme coupée.
  let alarmes = 0;
  const vus = new Set();
  for (const e of reels) {
    if (e.isAllDay || e.isCancelled) continue;
    const debutR = new Date(deGraph(e.start) + 'Z');
    if (debutR <= now || debutR.getTime() - now.getTime() > 8 * 86400000) continue;
    const voulu = rappelPour(debutR);
    if (!e.isReminderOn || e.reminderMinutesBeforeStart !== voulu) { const r = await patch(e.id, { isReminderOn: true, reminderMinutesBeforeStart: voulu }); if (r.ok) modifies++; }
    const cle = 'rdv1h:' + e.id.slice(-40);
    vus.add(cle);
    const debutA = new Date(debutR.getTime() - 60 * 60000);
    if (debutA <= now) continue;
    const sujetA = '⏰ Dans 1 h : ' + String(e.subject || 'rendez-vous').slice(0, 120);
    const a = evs.get(cle);
    if (!a) {
      const r = await fetch(`${G}/me/events`, { method: 'POST', headers: h, body: JSON.stringify({
        subject: sujetA, start: { dateTime: isoUtc(debutA), timeZone: 'UTC' }, end: { dateTime: isoUtc(new Date(debutA.getTime() + 5 * 60000)), timeZone: 'UTC' },
        showAs: 'free', isReminderOn: true, reminderMinutesBeforeStart: 0, categories: ['Mon QG'],
        body: { contentType: 'text', content: 'Alarme Mon QG : rendez-vous dans 1 h.' },
        singleValueExtendedProperties: [{ id: PROP, value: cle }]
      }) });
      if (r.ok) alarmes++; else console.warn('alarme rdv', r.status);
    } else if (deGraph(a.start) !== isoUtc(debutA) || a.subject !== sujetA || !a.isReminderOn) {
      const r = await patch(a.id, { subject: sujetA, start: { dateTime: isoUtc(debutA), timeZone: 'UTC' }, end: { dateTime: isoUtc(new Date(debutA.getTime() + 5 * 60000)), timeZone: 'UTC' }, isReminderOn: true });
      if (r.ok) modifies++;
    }
  }
  for (const [cle, a] of evs) {
    if (!cle.startsWith('rdv1h:') || vus.has(cle) || !a.isReminderOn || new Date(deGraph(a.start) + 'Z') <= now) continue;
    const r = await patch(a.id, { isReminderOn: false, subject: (faits.has(cle) ? 'Fait : ' : 'Annulé : ') + String(a.subject || '').replace(/^⏰ /, '') });
    if (r.ok) coupes++;
  }
  return `rappels : ${crees} créé(s), ${modifies} recalé(s), ${coupes} coupé(s), ${alarmes} alarme(s) de rendez-vous`;
}

// Minutes avant le rendez-vous pour le rappel de l'iPhone : rendez-vous avant 12 h (Paris) -> la veille à 20 h ; sinon 3 h avant
const decalageParis = (d) => (Date.parse(d.toLocaleString('en-US', { timeZone: 'Europe/Paris' })) - Date.parse(d.toLocaleString('en-US', { timeZone: 'UTC' }))) / 60000;
export function rappelPour(debut) {
  const d = new Date(debut);
  const heure = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(d));
  if (heure >= 12) return 180;
  const veille = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(d.getTime() - 86400000));
  const [y, m, j] = veille.split('-').map(Number);
  let vingt = new Date(Date.UTC(y, m - 1, j, 20, 0));
  vingt = new Date(vingt.getTime() - decalageParis(vingt) * 60000); // 20 h à Paris
  return Math.max(60, Math.round((d.getTime() - vingt.getTime()) / 60000));
}
