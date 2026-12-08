// 17/11 soir (Franck : « un mail avec un rendez-vous déplacé, tu n'es pas capable de le mettre dans mon agenda ») :
// un mail qui PREND, DÉPLACE ou ANNULE un rendez-vous de Franck va tout seul dans l'agenda Outlook, sans tâche
// (décision du 16/11 : un rendez-vous va dans l'agenda, jamais dans les tâches). Une fois dans l'agenda, il a ses
// rappels iPhone (_rappels.js) et sa place sur l'accueil. Jamais de suppression : un rendez-vous annulé est renommé.
// Deux sources : 1) lecture directe des mails des sites de rendez-vous (Doctolib…), qui marche même si l'IA est en panne ;
// 2) le champ « rdv » rendu par l'IA du tri pour tous les autres mails.
// 28/11 (Franck) : exception : une CONFIRMATION précise (jour + heure) d'un rendez-vous pris est posée seule, avec une ligne
// « Ajouté depuis un mail » OK / Annuler sur l'accueil (règle : api/_coeur/regles.js, rdvDirect).
// 27/11 refonte (A4) : sinon plus rien n'est posé seul : le tri pose une question Oui/Non (api/_coeur/robots.js) et poserRdv
// n'est appelé qu'après le Oui de Franck (api/_coeur/api.js, action « repondre »).
import crypto from 'node:crypto';
import { placerCreneau } from './_coeur/regles.js';

export const CAT_RDV = 'Rdv mail Mon QG';
const MOIS = { janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12, décembre: 12 };
const SITES = /doctolib|maiia|qare|keldoc|mondocteur|rdvmedicaux|clicrdv|livi\.fr|planity|calendly|vitesoin|medecindirect/i;
const RE_DATE = new RegExp('(?:(demain|aujourd.hui)|(\\d{1,2})(?:er)?\\s+(' + Object.keys(MOIS).join('|') + ')(?:\\s+(\\d{4}))?)\\s*(?:,|à|a|-)?\\s*(\\d{1,2})\\s*(?:h|:)\\s*(\\d{2})?', 'gi');
const pad = (n) => String(n).padStart(2, '0');
const jourParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const plus = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');

// Toutes les « date + heure » d'un texte, dans l'ordre (recu = date de réception, pour « demain » et l'année absente)
export function datesDuTexte(texte, recu = new Date()) {
  const base = jourParis(new Date(recu));
  const out = [];
  for (const x of String(texte || '').matchAll(RE_DATE)) {
    const h = Number(x[5]), mn = Number(x[6] || 0);
    if (h > 23 || mn > 59) continue;
    let jour;
    if (x[1]) jour = /demain/i.test(x[1]) ? plus(base, 1) : base;
    else {
      const m = MOIS[x[3].toLowerCase()]; const j = Number(x[2]);
      if (!m || j < 1 || j > 31) continue;
      let a = Number(x[4]) || Number(base.slice(0, 4));
      if (!x[4] && `${a}-${pad(m)}-${pad(j)}` < plus(base, -7)) a++; // « 3 janvier » reçu en décembre = l'an prochain
      jour = `${a}-${pad(m)}-${pad(j)}`;
    }
    out.push({ jour, heure: `${pad(h)}:${pad(mn)}`, pos: x.index });
  }
  return out;
}

const etatDe = (s) => /annul/i.test(s) ? 'annule' : /(d[ée]plac|report|d[ée]cal|modifi|chang[ée]|nouvel(le)? (date|horaire))/i.test(s) ? 'deplace' : 'pris';

// Lecture directe d'un mail d'un site de rendez-vous : { jour, heure, titre, etat, ancien_jour?, ancien_heure? } ou null
export function rdvDuSite(m) {
  const adr = (((m.from || {}).emailAddress || {}).address || '') + ' ' + (((m.from || {}).emailAddress || {}).name || '');
  if (!SITES.test(adr)) return null;
  const sujet = String(m.subject || '');
  const texte = String(m.texte || m.bodyPreview || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').slice(0, 2000);
  if (!/(rendez|rdv|consultation|r[ée]servation)/i.test(sujet + ' ' + texte.slice(0, 300))) return null;
  const etat = etatDe(sujet) === 'pris' ? etatDe(texte.slice(0, 400)) : etatDe(sujet);
  const ds = datesDuTexte(sujet, m.receivedDateTime);
  const dt = datesDuTexte(texte, m.receivedDateTime);
  let neuf = ds[0] || null, ancien = null;
  if (etat === 'deplace') {
    // la nouvelle date suit « déplacé au / reporté au / nouveau » ; l'ancienne est l'autre date du mail
    const apres = /(?:d[ée]plac[ée]e?|report[ée]e?|d[ée]cal[ée]e?|nouvel(?:le)?\s+(?:date|horaire)|nouveau rendez-vous)[^.]{0,40}?$/i;
    if (!neuf) neuf = dt.find((d) => apres.test(texte.slice(Math.max(0, d.pos - 60), d.pos))) || dt[dt.length - 1] || null;
    ancien = dt.find((d) => neuf && (d.jour !== neuf.jour || d.heure !== neuf.heure)) || null;
  } else if (!neuf) neuf = dt[0] || null;
  if (!neuf) return null;
  const site = (adr.match(SITES) || ['rendez-vous'])[0].replace(/\.fr$/, '');
  const avec = (texte.match(/avec\s+((?:Dr\.?|Docteur|Pr\.?|Mme|M\.)\s*[A-ZÀ-Ý][\wÀ-ÿ'-]+(?:\s+[A-ZÀ-Ý][\wÀ-ÿ'-]+)?)/) || [])[1];
  const titre = (avec ? 'RDV ' + avec : 'RDV médical') + ' (' + site.charAt(0).toUpperCase() + site.slice(1).toLowerCase() + ')';
  return { jour: neuf.jour, heure: neuf.heure, titre, etat, ancien_jour: ancien && ancien.jour, ancien_heure: ancien && ancien.heure, confirme: true };
}

// Vérifie ce que rend l'IA (jamais une date inventée ou passée depuis longtemps)
export function rdvValide(r, maintenant = new Date()) {
  if (!r || typeof r !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(r.jour || '')) return null;
  const auj = jourParis(maintenant);
  if (r.jour < plus(auj, -1) || r.jour > plus(auj, 400)) return null;
  const heure = /^\d{2}:\d{2}$/.test(r.heure || '') ? r.heure : null;
  const etat = ['pris', 'deplace', 'annule'].includes(r.etat) ? r.etat : 'pris';
  const titre = String(r.titre || 'Rendez-vous').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Rendez-vous';
  const ancien_jour = /^\d{4}-\d{2}-\d{2}$/.test(r.ancien_jour || '') ? r.ancien_jour : null;
  const ancien_heure = /^\d{2}:\d{2}$/.test(r.ancien_heure || '') ? r.ancien_heure : null;
  let rdv = { jour: r.jour, heure, titre, etat, ancien_jour, ancien_heure, confirme: r.confirme === true };
  const heure_fin = /^\d{2}:\d{2}$/.test(r.heure_fin || '') ? r.heure_fin : null;
  // 28/11 (mail Uncode « 14h30 (Europe/London) » posé à 14h30 au lieu de 15h30) : l'heure d'un autre fuseau est convertie ici,
  // par le code, jamais par l'IA. Fuseau inconnu : heure douteuse → jamais posé seul (question).
  const fz = alias(r.fuseau);
  if (fz && fz !== 'Europe/Paris' && heure) {
    if (!fuseauConnu(fz)) return { ...rdv, confirme: false, fuseau_inconnu: String(r.fuseau) };
    const a = enParis(rdv.jour, heure, fz); rdv = { ...rdv, jour: a.jour, heure: a.heure };
    if (heure_fin) rdv.heure_fin = enParis(r.jour, heure_fin, fz).heure;
    if (ancien_jour && ancien_heure) { const b = enParis(ancien_jour, ancien_heure, fz); rdv.ancien_jour = b.jour; rdv.ancien_heure = b.heure; }
  } else if (heure_fin) rdv.heure_fin = heure_fin;
  return rdv;
}

// Fuseaux : « GMT », « UTC », « heure de Londres »… → nom IANA ; conversion vers l'heure de Paris (heure d'été comprise)
const ALIAS = { gmt: 'Etc/UTC', utc: 'Etc/UTC', bst: 'Europe/London', london: 'Europe/London', londres: 'Europe/London', paris: 'Europe/Paris', cet: 'Europe/Paris', cest: 'Europe/Paris' };
function alias(f) {
  const s = String(f || '').trim(); if (!s) return null;
  return ALIAS[s.toLowerCase()] || s;
}
function fuseauConnu(f) { try { new Intl.DateTimeFormat('en-GB', { timeZone: f }); return true; } catch { return false; } }
function heureDans(fz, jour, heure) {
  const guess = new Date(`${jour}T${heure}:00Z`);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: fz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(guess).map((x) => [x.type, x.value]));
  const vu = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess.getTime() - (vu - guess.getTime()));
}
export function enParis(jour, heure, fz) {
  const d = heureDans(fz, jour, heure);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: `${p.hour}:${p.minute}` };
}

// Heure de Paris -> instant UTC (gère l'heure d'été)
export function versUtc(jour, heure) {
  const guess = new Date(`${jour}T${heure}:00Z`);
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false }).format(guess);
  const [hh, mm] = p.split(':').map(Number);
  const [h0, m0] = heure.split(':').map(Number);
  return new Date(guess.getTime() - ((hh * 60 + mm) - (h0 * 60 + m0)) * 60000);
}

const G = 'https://graph.microsoft.com/v1.0';
const mots = (s) => sansAccent(s).toLowerCase().replace(/\b(rdv|rendez-vous|rendez|vous|avec|le|la|les|de|du|des|medical|dr|docteur)\b/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length > 2);
const proche = (a, b) => { const A = mots(a), B = new Set(mots(b)); return A.some((w) => B.has(w)); };

const transaction = (s) => { const h = crypto.createHash('sha256').update(s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };

// Retire un rendez-vous posé par Mon QG depuis un mail (Franck a appuyé sur « Annuler » juste après l'ajout direct).
// Seulement s'il porte encore la catégorie de Mon QG et n'a pas d'invités ; sinon rien.
export async function retirerRdv(at, id) {
  const h = { Authorization: 'Bearer ' + at };
  const x = await fetch(`${G}/me/events/${encodeURIComponent(id)}?$select=id,categories,attendees`, { headers: h });
  if (x.status === 404) return { fait: 'deja' };
  if (!x.ok) return { erreur: 'Outlook ' + x.status };
  const e = await x.json();
  if (!(e.categories || []).includes(CAT_RDV) || (e.attendees || []).length) return { fait: 'rien' };
  const d = await fetch(`${G}/me/events/${encodeURIComponent(id)}`, { method: 'DELETE', headers: h });
  if (!d.ok && d.status !== 404) return { erreur: 'Outlook ' + d.status };
  return { fait: 'retire' };
}

// Heure de Paris d'un instant : { jour, min }
function parisDe(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
const hhmm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

// Jamais de chevauchement (Franck, 28/11). Après la pose d'un rendez-vous fixé par d'autres [debut, fin[ :
//  - un créneau de travail de Franck (posé par lui, sans invités, ni rendez-vous de mail, ni alarme) qui tombe dessous
//    est déplacé, même durée, sur la plage libre la plus proche entre 9 h et 19 h (regles.js, placerCreneau) ;
//  - un autre rendez-vous (avec invités, ou venu d'un mail) n'est jamais bougé : il est signalé (conflits).
// Renvoie { deplaces: [{ id, titre, avant: {start, end}, apres: {jour, heure, fin} }], conflits: [{ id, titre, jour, sans_place? }] }.
export async function eviterChevauchement(at, { debut, fin, id }) {
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'outlook.timezone="UTC"' };
  const lire = async (de, a) => {
    const u = `${G}/me/calendarview?startDateTime=${encodeURIComponent(de.toISOString())}&endDateTime=${encodeURIComponent(a.toISOString())}&$top=200&$select=id,subject,start,end,isAllDay,isCancelled,categories,attendees,isOrganizer,showAs`;
    const x = await fetch(u, { headers: h });
    if (!x.ok) throw new Error('Outlook ' + x.status);
    return ((await x.json()).value || []).filter((e) => !e.isCancelled && !e.isAllDay && e.showAs !== 'free' && !(e.categories || []).includes('Mon QG') && e.id !== id);
  };
  const t = (g) => new Date(String(g.dateTime).slice(0, 19) + 'Z');
  const dessous = (await lire(debut, fin)).filter((e) => t(e.start) < fin && debut < t(e.end));
  const out = { deplaces: /** @type {any[]} */ ([]), conflits: /** @type {any[]} */ ([]) };
  if (!dessous.length) return out;
  const bougeable = (e) => e.isOrganizer !== false && !(e.attendees || []).length && !(e.categories || []).some((c) => c === CAT_RDV || c === 'Rdv Mon QG');
  // ce qui occupe les 10 jours à venir (le nouveau rendez-vous compris) : là où un créneau ne peut pas aller
  const tous = await lire(new Date(debut.getTime() - 12 * 3600000), new Date(debut.getTime() + 10 * 86400000));
  const occupes = [...tous.filter((e) => !dessous.some((d) => d.id === e.id && bougeable(d))), { start: { dateTime: debut.toISOString() }, end: { dateTime: fin.toISOString() } }]
    .map((e) => { const a = parisDe(t(e.start)), b = parisDe(t(e.end)); return { jour: a.jour, debut: a.min, fin: b.jour === a.jour ? b.min : 24 * 60 }; });
  for (const e of dessous) {
    const jour = parisDe(t(e.start)).jour; // 08/12 (QUE5) : jour du conflit, pour le rang de la question
    if (!bougeable(e)) { out.conflits.push({ id: e.id, titre: e.subject || 'Rendez-vous', jour }); continue; }
    const a = parisDe(t(e.start)), duree = Math.round((t(e.end).getTime() - t(e.start).getTime()) / 60000);
    const place = placerCreneau(occupes, { jour: a.jour, debut: a.min, duree });
    if (!place) { out.conflits.push({ id: e.id, titre: e.subject || 'Créneau', sans_place: true, jour }); continue; }
    const st = { dateTime: `${place.jour}T${hhmm(place.debut)}:00`, timeZone: 'Europe/Paris' };
    const en = { dateTime: `${place.jour}T${hhmm(place.debut + duree)}:00`, timeZone: 'Europe/Paris' };
    const x = await fetch(`${G}/me/events/${encodeURIComponent(e.id)}`, { method: 'PATCH', headers: h, body: JSON.stringify({ start: st, end: en }) });
    if (!x.ok) { out.conflits.push({ id: e.id, titre: e.subject || 'Créneau', jour }); continue; }
    occupes.push({ jour: place.jour, debut: place.debut, fin: place.debut + duree });
    out.deplaces.push({ id: e.id, titre: e.subject || 'Créneau', avant: { start: { dateTime: e.start.dateTime.slice(0, 19), timeZone: 'UTC' }, end: { dateTime: e.end.dateTime.slice(0, 19), timeZone: 'UTC' } }, apres: { jour: place.jour, heure: hhmm(place.debut), fin: hhmm(place.debut + duree) } });
  }
  return out;
}

// Annuler le déplacement d'un créneau : il retourne à sa place d'avant
export async function remettreCreneau(at, id, avant) {
  const x = await fetch(`${G}/me/events/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(avant) });
  if (x.status === 404) return { fait: 'rien' };
  return x.ok ? { fait: 'remis' } : { erreur: 'Outlook ' + x.status };
}

// Pose le rendez-vous dans Outlook. Renvoie { fait: 'cree'|'deplace'|'annule'|'deja', titre, quand } ou { erreur }.
export async function poserRdv(at, r, m) {
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'outlook.timezone="UTC"' };
  const debutNeuf = r.heure ? versUtc(r.jour, r.heure) : new Date(r.jour + 'T00:00:00Z');
  const lire = async (de, a) => {
    const u = `${G}/me/calendarview?startDateTime=${encodeURIComponent(de.toISOString())}&endDateTime=${encodeURIComponent(a.toISOString())}&$top=100&$select=id,subject,start,end,isAllDay,isCancelled,categories,bodyPreview,attendees`;
    const x = await fetch(u, { headers: h });
    if (!x.ok) throw new Error('Outlook ' + x.status);
    return ((await x.json()).value || []).filter((e) => !e.isCancelled && !(e.categories || []).includes('Mon QG'));
  };
  const debutDe = (e) => new Date(String(e.start.dateTime).slice(0, 19) + 'Z').getTime();
  const quand = r.jour + (r.heure ? ' ' + r.heure : '');
  // durée : l'heure de fin du mail si elle est là (entre 15 min et 8 h), sinon 30 min
  const fin = r.heure && r.heure_fin ? (Number(r.heure_fin.slice(0, 2)) * 60 + Number(r.heure_fin.slice(3))) - (Number(r.heure.slice(0, 2)) * 60 + Number(r.heure.slice(3))) : 0;
  const duree = fin >= 15 && fin <= 480 ? fin : 30;
  const source = 'Mail : « ' + String(m.subject || '').slice(0, 150) + ' » (' + (((m.from || {}).emailAddress || {}).name || '') + ')';
  const patch = async (id, corps) => { const x = await fetch(`${G}/me/events/${id}`, { method: 'PATCH', headers: h, body: JSON.stringify(corps) }); if (!x.ok) throw new Error('Outlook ' + x.status); };
  const creneau = (d) => r.heure
    ? { start: { dateTime: d.toISOString().slice(0, 19), timeZone: 'UTC' }, end: { dateTime: new Date(d.getTime() + duree * 60000).toISOString().slice(0, 19), timeZone: 'UTC' }, isAllDay: false }
    : { start: { dateTime: r.jour + 'T00:00:00', timeZone: 'Europe/Paris' }, end: { dateTime: plus(r.jour, 1) + 'T00:00:00', timeZone: 'Europe/Paris' }, isAllDay: true };

  // déjà là au même moment (rappel « votre rendez-vous demain », ou Franck l'a mis lui-même) : rien à faire
  const ceJour = await lire(new Date(debutNeuf.getTime() - 12 * 3600000), new Date(debutNeuf.getTime() + 36 * 3600000));
  // 18/11 (audit) : seulement un rendez-vous qui ressemble (même nom ou posé par Mon QG), jamais n'importe quel
  // événement à la même minute ; et jamais une réunion avec des invités (Outlook leur enverrait la modification).
  const ressemble = (e) => proche(e.subject, r.titre) || (e.categories || []).includes(CAT_RDV);
  const sansInvites = (e) => !(e.attendees || []).length;
  const meme = ceJour.find((e) => (r.heure ? Math.abs(debutDe(e) - debutNeuf.getTime()) < 60000 : String(e.start.dateTime).slice(0, 10) === r.jour) && ressemble(e));
  if (r.etat === 'annule') {
    const cible = meme && sansInvites(meme) ? meme : null;
    if (!cible) return { fait: 'rien', titre: r.titre, quand };
    if (/^ANNULÉ/.test(cible.subject || '')) return { fait: 'deja', titre: r.titre, quand };
    await patch(cible.id, { subject: 'ANNULÉ – ' + cible.subject, showAs: 'free', isReminderOn: false });
    return { fait: 'annule', titre: cible.subject, quand };
  }
  if (meme) return { fait: 'deja', titre: meme.subject, quand };

  if (r.etat === 'deplace') {
    // l'ancien rendez-vous : à l'ancienne heure si le mail la donne, sinon le prochain du même nom (posé par Mon QG ou par Franck)
    const maintenant = new Date();
    const futurs = await lire(new Date(maintenant.getTime() - 2 * 86400000), new Date(maintenant.getTime() + 120 * 86400000));
    const ancienDebut = r.ancien_jour && r.ancien_heure ? versUtc(r.ancien_jour, r.ancien_heure).getTime() : null;
    const ancien = (ancienDebut && futurs.find((e) => Math.abs(debutDe(e) - ancienDebut) < 60000 && ressemble(e) && sansInvites(e)))
      || futurs.find((e) => debutDe(e) !== debutNeuf.getTime() && (e.categories || []).includes(CAT_RDV) && proche(e.subject, r.titre) && sansInvites(e));
    if (ancien) {
      await patch(ancien.id, { ...creneau(debutNeuf), isReminderOn: true, reminderMinutesBeforeStart: 60 });
      return { fait: 'deplace', titre: ancien.subject, quand };
    }
  }
  const x = await fetch(`${G}/me/events`, { method: 'POST', headers: h, body: JSON.stringify({
    // 27/11 (audit) : identifiant fixe de la demande : envoyée deux fois, Outlook ne crée qu'un rendez-vous
    transactionId: transaction(`${r.titre}|${r.jour}|${r.heure || ''}|${r.etat || ''}`),
    subject: r.titre + (r.etat === 'deplace' ? ' (déplacé)' : ''), ...creneau(debutNeuf), showAs: 'busy', categories: [CAT_RDV],
    isReminderOn: true, reminderMinutesBeforeStart: 60, body: { contentType: 'text', content: 'Ajouté par Mon QG depuis le mail. ' + source }
  }) });
  if (!x.ok) return { erreur: 'Outlook ' + x.status };
  const ev = await x.json().catch(() => ({}));
  // 28/11 (Franck : « je ne veux pas de chevauchement ») : un créneau de travail de Franck pris dessous est poussé ailleurs
  const chevauchement = r.heure ? await eviterChevauchement(at, { debut: debutNeuf, fin: new Date(debutNeuf.getTime() + duree * 60000), id: ev.id }).catch((e) => ({ erreur: e.message })) : null;
  return { fait: 'cree', titre: r.titre, quand, id: ev.id || null, chevauchement };
}
