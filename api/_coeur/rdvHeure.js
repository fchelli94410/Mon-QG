// Refonte agenda — AGE1 : une chose à heure précise devient un vrai rendez-vous Outlook (G31), rappel 1 h avant (AGE2, G42).
// Sources : cahier des charges AGE1, AGE2 ; spécifications § 5 (« Franck dicte une heure précise → vrai rendez-vous Outlook ») ;
// spec technique § 3 (heure dictée à l'heure de l'appareil, convertie avant d'aller dans Outlook, PO10) et § 8.
// Test : tests/agenda-orga.test.js (faux Graph, aucune vraie donnée).
//
// Règles (déjà écrites dans le cœur, reprises ici, jamais réécrites) : preparerRendezVous (titre, corps, clé cachée, rappel 60 min)
// et verifierRendezVous (même rendez-vous = rien de plus ; un autre rendez-vous sur le créneau = pas posé seul, règle P2).
// Outlook injoignable, refus ou créneau pris : pas de rendez-vous, l'appelant garde la chose (une tâche avec l'heure), jamais de
// perte (relecture du 08/12, G2). Ne comptent pas pour le créneau : « toute la journée », « libre » (showAs free) et les événements
// techniques de Mon QG (« Retiré : », « Tâche : »). forcer = l'utilisateur a dit Oui au chevauchement (P2) : l'outil le reçoit par
// forcer_creneau (forcer de l'outil sert au doublon de tâche, jamais au créneau).
import { preparerRendezVous, verifierRendezVous } from './index.js';

const G = 'https://graph.microsoft.com/v1.0';
const ZONE = 'Europe/Paris'; // le jour de Mon QG est celui de Paris (G58) ; l'heure dictée est convertie vers lui

// Décalage (minutes) d'un fuseau à un instant donné.
const TECHNIQUES = /^(Retiré|Tâche)\s*:/;
const decalage = (zone, t) => (Date.parse(new Date(t).toLocaleString('en-US', { timeZone: zone })) - Date.parse(new Date(t).toLocaleString('en-US', { timeZone: 'UTC' }))) / 60000;

/**
 * Heure dite à l'heure de l'appareil (fuseau « Asia/Bangkok »…) → la même minute à l'heure de Paris (jour compris).
 * Fuseau absent ou inconnu : l'heure est déjà celle de Paris (rien ne change).
 * @param {string} date AAAA-MM-JJ @param {string} heure HH:MM @param {string | null} [fuseau]
 * @returns {{ date: string, heure: string }}
 */
export function versParis(date, heure, fuseau = null) {
  if (!fuseau || fuseau === ZONE) return { date, heure };
  try { new Intl.DateTimeFormat('en', { timeZone: fuseau }); } catch { return { date, heure }; }
  const [a, m, j] = date.split('-').map(Number), [h, mi] = heure.split(':').map(Number);
  const mur = Date.UTC(a, m - 1, j, h, mi);
  let t = mur - decalage(fuseau, mur) * 60000;
  t = mur - decalage(fuseau, t) * 60000; // second pas : juste aussi le jour d'un changement d'heure
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, heure: `${p.hour}:${p.minute}` };
}

/**
 * Pose le vrai rendez-vous dans Outlook. jeton et lire sont remplaçables dans les tests (faux Graph).
 * Renvoie { pose: true, titre, date, heure } | { pose: false, raison: 'existe' | 'chevauchement' | 'sans_heure' | 'outlook', ... }.
 * @param {{ titre: string, date: string, heure: string, duree_min?: number, fuseau?: string | null, detail?: string | null, lieu?: string | null, forcer?: boolean }} d
 * @param {{ jeton?: () => Promise<string | null>, lire?: typeof fetch }} [deps]
 */
export async function poserRendezVous(d, { jeton, lire = fetch } = {}) {
  if (!d || !d.date || !/^\d{2}:\d{2}$/.test(String(d.heure || ''))) return { pose: false, raison: 'sans_heure' };
  const { date, heure } = versParis(d.date, d.heure, d.fuseau || null);
  const voulu = { titre: d.titre, date, heure, duree_min: d.duree_min || 60, lieu: d.lieu || null, detail: d.detail || null };
  const prep = preparerRendezVous(/** @type {any} */ (voulu)); // le JSDoc de index.js type lieu « null » par défaut
  if (prep.erreur) return { pose: false, raison: prep.erreur };
  const prendre = jeton || (async () => (await import('../_tri.js')).jetonServeur('Calendars.ReadWrite offline_access').catch(() => null));
  const at = await prendre();
  if (!at) return { pose: false, raison: 'outlook', message: 'Agenda Outlook injoignable' };
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: `outlook.timezone="${ZONE}"` };
  // rendez-vous du jour (heure de Paris), pour ne jamais poser deux fois ni par-dessus un autre
  const r = await lire(`${G}/me/calendarview?startDateTime=${date}T00:00:00${decParis(date)}&endDateTime=${date}T23:59:59${decParis(date)}&$top=100&$select=subject,start,end,isCancelled,isAllDay,showAs`, { headers: h }).catch(() => null);
  if (!r || !r.ok) return { pose: false, raison: 'outlook', message: 'Outlook ne répond pas' };
  const existants = (((await r.json()) || {}).value || []).filter((e) => !e.isCancelled && !e.isAllDay && e.showAs !== 'free' && !TECHNIQUES.test(String(e.subject || ''))).map((e) => ({
    titre: e.subject || '', debut: String((e.start || {}).dateTime || '').slice(0, 16), fin: String((e.end || {}).dateTime || '').slice(0, 16) || null
  }));
  const v = verifierRendezVous(existants, voulu);
  if (v.action === 'existe') return { pose: false, raison: 'existe', titre: v.evenement.titre, date, heure };
  if (v.action === 'chevauchement' && !d.forcer) return { pose: false, raison: 'chevauchement', occupe: v.evenement.titre, libre: v.libre || null, date, heure };
  const p = await lire(`${G}/me/events`, { method: 'POST', headers: h, body: JSON.stringify(prep.graph) }).catch(() => null);
  if (!p || !p.ok) return { pose: false, raison: 'outlook', message: `Outlook a refusé (${p ? p.status : 'réseau'})` };
  return { pose: true, titre: prep.titre, date, heure, cle: prep.cle };
}

// Décalage de Paris ce jour-là (« %2B01:00 » en hiver, « %2B02:00 » en été), pour la fenêtre calendarview.
function decParis(date) {
  const [a, m, j] = date.split('-').map(Number);
  const mn = decalage(ZONE, Date.UTC(a, m - 1, j, 12));
  return (mn < 0 ? '-' : '%2B') + String(Math.floor(Math.abs(mn) / 60)).padStart(2, '0') + ':' + String(Math.abs(mn) % 60).padStart(2, '0');
}

/**
 * Date d'une fiche Notion (« 2026-12-10T15:00 » à l'heure de Paris, ou avec décalage « …T15:00:00.000+07:00 ») → jour et heure
 * de Paris ; null sans heure.
 * @param {string} start
 */
export function depuisDateNotion(start) {
  const s = String(start || '');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return null;
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) return { date: s.slice(0, 10), heure: s.slice(11, 16) };
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, heure: `${p.hour}:${p.minute}` };
}

// Ancien écran (api/items.js, fiche Notion avec une heure) : le vrai rendez-vous est posé aussi (AGE1) ; la fiche reste.
/** @param {string} titre @param {string} start @param {{ jeton?: () => Promise<string | null>, lire?: typeof fetch }} [deps] */
export async function rendezVousDepuisNotion(titre, start, deps) {
  const q = depuisDateNotion(start);
  return q ? poserRendezVous({ titre, ...q }, deps) : { pose: false, raison: 'sans_heure' };
}

/**
 * Outil de Claude ajouter_tache (api/_outils_journee.js) : une date avec heure (AAAA-MM-JJTHH:MM, heure de Paris) devient un
 * vrai rendez-vous. Renvoie la réponse de l'outil ; { garder: true, note, detail } quand le rendez-vous n'est pas posé (créneau
 * pris sans accord, Outlook injoignable ou refus) : l'appelant crée la tâche avec l'heure dans le détail et dit pourquoi ;
 * null sans heure (une tâche ordinaire).
 * @param {{ titre: string, date?: string, detail?: string, duree_min?: number, fuseau?: string, forcer_creneau?: boolean }} a
 * @param {{ jeton?: () => Promise<string | null>, lire?: typeof fetch }} [deps]
 */
export async function rendezVousOutil(a, deps) {
  const d = String((a && a.date) || '');
  if (d.length <= 10) return null;
  const res = await poserRendezVous({ titre: a.titre, date: d.slice(0, 10), heure: d.slice(11, 16), duree_min: a.duree_min || 60, detail: a.detail || null, fuseau: a.fuseau || null, forcer: a.forcer_creneau === true }, deps);
  const quand = res.date ? `${res.date}T${res.heure}` : d;
  if (res.pose) return { cree: true, rendez_vous: true, titre: res.titre, date: quand, note: 'Vrai rendez-vous dans l’agenda Outlook, rappel 1 h avant (pas de tâche).' };
  if (res.raison === 'existe') return { cree: false, deja: true, rendez_vous: true, raison: `Déjà dans l’agenda : « ${res.titre} ». Dis : « Déjà dans ton agenda. »` };
  if (res.raison === 'sans_heure') return null;
  const hh = String(res.heure || d.slice(11, 16)).replace(':', ' h ');
  const pourquoi = res.raison === 'chevauchement' ? `« ${res.occupe} » occupe déjà ce créneau${res.libre ? ` (libre à ${res.libre.replace(':', ' h ')})` : ''}` : (res.message || 'Agenda Outlook injoignable');
  const detail = `${String(a.detail || '').trim()} · Rendez-vous prévu à ${hh} (pas encore dans l’agenda Outlook : ${pourquoi})`.slice(0, 400);
  return { garder: true, chevauchement: res.raison === 'chevauchement', detail,
    note: res.raison === 'chevauchement'
      ? `${pourquoi} : le rendez-vous n’est pas posé seul, la tâche est gardée avec l’heure. Pose UNE question Oui/Non : « Je pose quand même le rendez-vous ? ». Oui = renvoie ajouter_tache avec forcer_creneau=true, puis efface cette tâche (modifier_tache, effacer).`
      : `${pourquoi} : rendez-vous pas posé, la tâche est gardée avec l’heure dans le détail. Dis-le.` };
}
