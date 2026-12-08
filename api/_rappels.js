// Rappels de l'iPhone sur les vrais rendez-vous de l'agenda Outlook (16/11, décision de Franck).
// 08/12 (RET6, C08) : les doubles des tâches à heure fixe (« Tâche : … », catégorie « Mon QG », rappel 15 min) sont retirés :
// plus aucun rappel n'est posé pour une tâche. Un double déjà créé et encore à venir garde son événement (rien n'est
// supprimé) mais son rappel est coupé (« Retiré : … »). AGE2 (08/12, G42) : les vrais rendez-vous ont un seul rappel, 1 h avant.
import { jetonServeur } from './_tri.js';

const G = 'https://graph.microsoft.com/v1.0';
const PROP = 'String {7c3e2a51-9b4d-4f0e-8a61-2d5c9e0b4f17} Name QgTache';
const enc = encodeURIComponent;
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

  // 2. RET6 : ancien double d'une tâche encore à venir qui sonnerait : rappel coupé (rien n'est supprimé).
  //    AGE2 (08/12, G42, C08) : l'ancienne alarme « ⏰ Dans 1 h » d'un rendez-vous (clé rdv1h:) sonnait en plus du rappel du
  //    rendez-vous : elle est coupée de la même façon (« Retiré : … »), plus jamais créée.
  for (const [, e] of evs) {
    if (!e.isReminderOn || new Date(deGraph(e.start) + 'Z') <= now) continue;
    const titre = String(e.subject || '').replace(/^(Tâche|Fait|Retiré|Annulé) : /, '').replace(/^⏰ /, '');
    const r = await patch(e.id, { isReminderOn: false, subject: 'Retiré : ' + titre });
    if (r.ok) coupes++;
  }

  // 3. AGE2 (G42, C08) : vrais rendez-vous de l'agenda (8 prochains jours) : UN seul rappel, 1 h avant. Rien n'est supprimé ;
  //    un rendez-vous annulé ou toute la journée n'est pas touché.
  for (const e of reels) {
    if (e.isAllDay || e.isCancelled) continue;
    const debutR = new Date(deGraph(e.start) + 'Z');
    if (debutR <= now || debutR.getTime() - now.getTime() > 8 * 86400000) continue;
    const voulu = rappelPour(debutR);
    if (!e.isReminderOn || e.reminderMinutesBeforeStart !== voulu) { const r = await patch(e.id, { isReminderOn: true, reminderMinutesBeforeStart: voulu }); if (r.ok) modifies++; }
  }
  return `rappels : ${modifies} recalé(s), ${coupes} coupé(s)`;
}

// Minutes avant le rendez-vous pour le rappel de l'iPhone. AGE2 (08/12, G42, C08) : seulement 1 h avant, quelle que soit
// l'heure (avant : la veille à 20 h pour un rendez-vous du matin, 3 h avant sinon, plus une alarme d'1 h).
export const RAPPEL_MIN = 60;
/** @param {Date | string} debut */
export function rappelPour(debut) {
  void debut;
  return RAPPEL_MIN;
}
