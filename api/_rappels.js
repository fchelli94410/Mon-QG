// Rappels de l'iPhone sur les vrais rendez-vous de l'agenda Outlook (16/11, décision de Franck).
// 08/12 (RET6, C08) : les doubles des tâches à heure fixe (« Tâche : … », catégorie « Mon QG », rappel 15 min) sont retirés :
// plus aucun rappel n'est posé pour une tâche. Un double déjà créé et encore à venir garde son événement (rien n'est
// supprimé) mais son rappel est coupé (« Retiré : … »). Les vrais rendez-vous gardent leur rappel et leur alarme d'1 h.
import { jetonServeur } from './_tri.js';

const G = 'https://graph.microsoft.com/v1.0';
const PROP = 'String {7c3e2a51-9b4d-4f0e-8a61-2d5c9e0b4f17} Name QgTache';
const enc = encodeURIComponent;
const isoUtc = (s) => new Date(s).toISOString().slice(0, 19);
const deGraph = (d) => String((d && d.dateTime) || '').slice(0, 19);

let dernier = 0;
let enCours = null;

// Les appelants d'avant (changement d'une tâche) passent encore { force: true } : sans objet depuis RET6 (une tâche ne
// change plus l'agenda), donc la synchro garde son pas de 5 minutes.
/** @param {{ force?: boolean }} [opts] sans effet depuis RET6 */
export function syncRappels(opts = {}) {
  void opts;
  // une seule synchro à la fois sur cette instance (évite les doublons)
  enCours = (enCours || Promise.resolve()).catch(() => {}).then(() => {
    if (Date.now() - dernier < 5 * 60000) return 'récent';
    dernier = Date.now();
    return synchroRendezVous();
  });
  return enCours;
}

/**
 * Une synchro (sans le pas de 5 minutes). jeton et lire sont remplaçables dans les tests (faux Graph).
 * @param {{ jeton?: () => Promise<string | null>, lire?: typeof fetch, maintenant?: Date }} [deps]
 */
export async function synchroRendezVous({ jeton = () => jetonServeur('Calendars.ReadWrite offline_access'), lire = fetch, maintenant = new Date() } = {}) {
  const at = await jeton();
  if (!at) return 'pas de connexion Outlook';
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'outlook.timezone="UTC"' };
  const now = maintenant;
  const debut = new Date(now.getTime() - 2 * 86400000);

  // 1. événements de l'agenda : ceux posés par Mon QG (repérés par une propriété cachée) et les vrais rendez-vous
  const evs = new Map();
  let url = `${G}/me/calendarview?startDateTime=${enc(debut.toISOString())}&endDateTime=${enc(new Date(now.getTime() + 60 * 86400000).toISOString())}`
    + `&$top=100&$select=id,subject,start,end,isReminderOn,reminderMinutesBeforeStart,isAllDay,isCancelled,categories&$expand=singleValueExtendedProperties($filter=id eq '${PROP}')`;
  const reels = []; // 16/11 : vrais rendez-vous (pas créés par Mon QG)
  for (let p = 0; url && p < 10; p++) {
    const r = await lire(url, { headers: h });
    if (!r.ok) return 'Outlook ' + r.status;
    const j = await r.json();
    for (const e of j.value || []) {
      const v = (e.singleValueExtendedProperties || [])[0];
      if (v && v.value) evs.set(v.value, e);
      else if (!(e.categories || []).includes('Mon QG')) reels.push(e);
    }
    url = j['@odata.nextLink'] || null;
  }

  const patch = (id, corps) => lire(`${G}/me/events/${enc(id)}`, { method: 'PATCH', headers: h, body: JSON.stringify(corps) });
  let modifies = 0, coupes = 0;

  // 2. RET6 : ancien double d'une tâche encore à venir qui sonnerait : rappel coupé (rien n'est supprimé)
  for (const [cle, e] of evs) {
    if (cle.startsWith('rdv1h:') || !e.isReminderOn || new Date(deGraph(e.start) + 'Z') <= now) continue;
    const titre = String(e.subject || '').replace(/^(Tâche|Fait|Retiré) : /, '');
    const r = await patch(e.id, { isReminderOn: false, subject: 'Retiré : ' + titre });
    if (r.ok) coupes++;
  }

  // 3. 16/11 23 h 15 (décision de Franck) : vrais rendez-vous de l'agenda (8 prochains jours) -> le rappel de l'iPhone sonne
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
      const r = await lire(`${G}/me/events`, { method: 'POST', headers: h, body: JSON.stringify({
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
    const r = await patch(a.id, { isReminderOn: false, subject: 'Annulé : ' + String(a.subject || '').replace(/^⏰ /, '') });
    if (r.ok) coupes++;
  }
  return `rappels : ${modifies} recalé(s), ${coupes} coupé(s), ${alarmes} alarme(s) de rendez-vous`;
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
