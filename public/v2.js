// Mon QG V2 — sprint 1 : accueil façon Rappels (tuiles-filtres, Mes dossiers, carte du coach, listes, ajout en une phrase).
// Lit et écrit avec les routes existantes (/api/items, /api/item, /api/home, /api/journal, /api/relance). Ne supprime jamais rien.

import { effetsItem, effetsRelance, appliquerEffets, OUVERTE } from './dominos.js?v=3';
import { creerJournal } from './etat.js?v=4';

const S = { outlook: 'off', items: [], home: null, ecran: 'placard', vue: 'today', dossier: null, ajout: false, brouillon: '', editId: null, edit: {}, attente: {}, charge: true, login: false, erreur: null };
const timers = {};
S.brouil = {}; // réponses préparées par Claude, lues à la demande (modifiables en plein écran)
const app = document.getElementById('app');
// 10/11 : changements en vol (voir etat.js) — un rechargement ne fait plus revenir ce qui vient d'être réglé
const JV = creerJournal(() => JSON.parse(localStorage.getItem('qg2_envol') || '{}'), (v) => localStorage.setItem('qg2_envol', JSON.stringify(v)));
// 10/11 : les autres onglets ouverts (ordinateur) se mettent à jour tout de suite
const CANAL = (() => { try { return new BroadcastChannel('mon-qg'); } catch { return null; } })();
let SORTIE = false; // vrai pendant l'enregistrement d'urgence (appli qui se ferme)
const diffuser = () => { try { CANAL && CANAL.postMessage('maj'); } catch { /* rien */ } };
const COUL = ['#1D5FD8', '#C2255C', '#C2410C', '#2F7A4F', '#6741D9', '#2B2B31', '#5F6B76'];

/* ---------- outils ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const jourIso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const auj = () => jourIso(new Date());
const plusJours = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return jourIso(d); };
const decalage = () => { const m = -new Date().getTimezoneOffset(); const s = m >= 0 ? '+' : '-'; const a = Math.abs(m); return s + pad(Math.floor(a / 60)) + ':' + pad(a % 60); };
const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
function libJour(iso) {
  const diff = Math.round((new Date(iso + 'T12:00:00') - new Date(auj() + 'T12:00:00')) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Demain';
  if (diff === -1) return 'Hier';
  const d = new Date(iso + 'T12:00:00');
  return JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()];
}
const jourDe = (it) => {
  const s = it.date && it.date.start;
  if (!s) return null;
  if (s.length <= 10) return s;
  const d = new Date(s);
  return isNaN(d) ? s.slice(0, 10) : jourIso(d);
};
const heureDe = (it) => {
  const s = it.date && it.date.start;
  if (!s || s.length <= 10) return '';
  const d = new Date(s);
  return isNaN(d) ? s.slice(11, 16) : pad(d.getHours()) + ':' + pad(d.getMinutes());
};
const fmtHeure = (h) => (h ? (' ' + h.replace(/^0(\d)/, '$1').replace(':', ' h ')).replace(/ h 00$/, ' h') : '');

function toast(msg, err) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'vu' + (err ? ' err' : '');
  clearTimeout(timers.toast);
  timers.toast = setTimeout(() => { t.className = ''; }, 2800);
}

// Erreurs de l'appli envoyées à la maintenance (5 par jour max, une seule fois par message), sans jamais gêner l'écran
function signalerErreur(msg, ou, pile) {
  try {
    const k = 'qg2_err', j = new Date().toISOString().slice(0, 10);
    let e = {}; try { e = JSON.parse(localStorage.getItem(k) || '{}'); } catch { e = {}; }
    if (e.j !== j) e = { j, vus: [] };
    const cle = String(msg).slice(0, 80);
    if (e.vus.length >= 5 || e.vus.includes(cle)) return;
    e.vus.push(cle); localStorage.setItem(k, JSON.stringify(e));
    const v = ((document.querySelector('script[src*="v2.js"]') || {}).src || '').split('v=')[1] || '';
    fetch('/api/home?op=erreur', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', keepalive: true,
      body: JSON.stringify({ msg: String(msg).slice(0, 300), ou: ou || '', pile: String(pile || '').slice(0, 1200), ecran: (typeof S !== 'undefined' && S.ecran) || '', v }) }).catch(() => {});
  } catch { /* jamais bloquant */ }
}
window.addEventListener('error', (ev) => { if (ev && ev.message) signalerErreur(ev.message, (ev.filename || '').split('/').pop() + ':' + ev.lineno, ev.error && ev.error.stack); });
window.addEventListener('unhandledrejection', (ev) => { const r = ev && ev.reason; const m = r && (r.message || String(r)); if (m && m !== 'login' && !/Failed to fetch|Load failed|NetworkError|Pas de connexion/i.test(m)) signalerErreur(m, 'promesse', r && r.stack); });

async function api(path, opts = {}) {
  const corps = opts.body ? JSON.stringify(opts.body) : undefined;
  const r = await fetch(path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: corps,
    credentials: 'same-origin',
    keepalive: SORTIE && !!corps && corps.length < 16000 // 10/11 : appli en train de se fermer -> l'écriture part quand même (petits envois seulement)
  });
  let data = {};
  try { data = await r.json(); } catch { /* rien */ }
  if (r.status === 401) { S.login = true; rendu(); throw new Error('login'); }
  if (!r.ok) throw new Error(data.message || 'Erreur ' + r.status);
  if (opts.method && opts.method !== 'GET') apresEcriture(path);
  return data;
}

/* ---------- données ---------- */
// 08/11 : une habitude (fréquence, jours, ou même titre qu'une Habitude) n'est jamais une tâche dans les listes
const habLike = (x) => !!(x.frequence || (x.jours && x.jours.length)) || S.items.some((y) => y.type === 'Habitude' && y.id !== x.id && String(y.title || '').trim().toLowerCase() === String(x.title || '').trim().toLowerCase());
const taches = () => S.items.filter((x) => x.type === 'Tâche' && !habLike(x));
const ouvert = (x) => !x.archived;
const effaceAvant = () => { try { return localStorage.getItem('qg2_efface') || ''; } catch { return ''; } };
const VUES = {
  today: { titre: "Tâches aujourd'hui", coul: '#1D5FD8', indice: 'Tes tâches du jour et celles en retard', test: (x) => ouvert(x) && jourDe(x) && jourDe(x) <= auj() },
  prog: { titre: 'Tâches avec date', coul: '#C2255C', indice: 'Tout ce qui a une date, jour par jour', test: (x) => ouvert(x) && !!jourDe(x) },
  all: { titre: 'Toutes les tâches', coul: '#2B2B31', indice: 'Toutes les tâches à faire', test: (x) => ouvert(x) },
  done: { titre: 'Terminés', coul: '#5F6B76', indice: 'Touche un rond pour remettre', test: (x) => x.archived && (x.edited || '') > effaceAvant() && (x.edited || '') >= plusJours(auj(), -7) },
  dossier: { titre: '', coul: '#1D5FD8', indice: 'Tout ce qui concerne ce dossier', test: (x) => ouvert(x) && x.parent === S.dossier }
};
const trierDate = (a, b) => ((jourDe(a) || '9999') + heureDe(a)).localeCompare((jourDe(b) || '9999') + heureDe(b)) || (a.created || '').localeCompare(b.created || '');
const rdvs = () => S.items.filter((x) => x.type === 'Agenda' && !x.archived && x.date && x.date.start).sort(trierDate);
function prochainRdv() {
  const maintenant = new Date();
  return rdvs().find((x) => {
    const s = x.date.start;
    if (s.length <= 10) return s >= auj();
    const fin = x.date.end ? new Date(x.date.end) : new Date(s);
    return fin >= maintenant;
  });
}
const projets = () => S.items.filter((x) => x.type === 'Projet' && !x.archived);
const nomProjet = (id) => { const p = S.items.find((x) => x.id === id); return p ? p.title : ''; };

// 10/11 : un rechargement plus ancien qui arrive après un plus récent est ignoré (avant : il remettait l'état d'avant)
let tourItems = 0, tourHome = 0;
const etatEcran = () => ({ items: S.items, home: S.home, aujourdhui: auj() });
const mondeEcran = () => ({ items: S.items.filter((x) => !x.archived), relances: (S.home && S.home.relances && S.home.relances.toutes) || [], aujourdhui: auj() });
function coachReponses() {
  let r = {}; try { r = JSON.parse(localStorage.getItem('qg2_coach_rep') || '{}') || {}; } catch { r = {}; }
  const limite = Date.now() - 2 * 86400000;
  for (const k of Object.keys(r)) if (r[k] < limite) delete r[k];
  return r;
}
function coachRepondu(id) { const r = coachReponses(); r[id] = Date.now(); try { localStorage.setItem('qg2_coach_rep', JSON.stringify(r)); } catch { /* plein */ } }
async function charger(quoi = { items: true, home: true }) {
  const ni = quoi.items ? ++tourItems : 0, nh = quoi.home ? ++tourHome : 0;
  try {
    const [d, h] = await Promise.all([quoi.items ? api('/api/items') : null, quoi.home ? api('/api/home').catch(() => null) : null]);
    if (d && ni === tourItems) { S.items = d.items || []; S.outlook = d.outlook || 'off'; }
    if (h && nh === tourHome) S.home = h.home || null;
    JV.appliquer(S, auj()); // ce qui vient d'être fait reste fait, même si Notion n'a pas encore suivi
    // 26/11 (Franck : « quand je valide, la question revient quand même ») : Notion renvoie encore la question quelques
    // secondes après la réponse ; une question répondue sur ce téléphone ne revient plus (gardé 2 jours)
    if (S.home && Array.isArray(S.home.coach)) { const rep = coachReponses(); S.home.coach = S.home.coach.filter((q) => !rep[q.rowId]); }
    S.erreur = null;
    try { localStorage.setItem('qg2_cache', JSON.stringify({ items: S.items, home: S.home })); } catch { /* plein */ }
    pastille();
  } catch (e) {
    if (e.message !== 'login') S.erreur = navigator.onLine === false ? 'Pas de connexion internet.' : e.message;
  } finally {
    S.charge = false;
    // brief du matin : une fois par jour, à la première ouverture (données fraîches)
    if (!S.erreur && !S.login && S.ecran === 'placard' && lireLoc('qg2_brief', '') !== auj()) { lancerBrief(); return; }
    proposerTriAuto();
    rendu();
  }
}
try { const c = JSON.parse(localStorage.getItem('qg2_cache') || 'null'); if (c) { S.items = c.items || []; S.home = c.home || null; S.charge = false; } } catch { /* rien */ }

function compteMails() { return (S.home && S.home.mails && S.home.mails.liste ? S.home.mails.liste.length : 0); }
function relances() { return (S.home && S.home.relances) || { dues: [], nb_dues: 0, attente: 0 }; }
// 06/11 15 h : chiffre sur l'icône de l'iPhone = ce qui reste à faire = total des 3 compteurs de l'accueil (mails + tâches + échéances).
// iPhone : l'appli doit être sur l'écran d'accueil et les notifications autorisées (bouton « Afficher le chiffre sur l'icône »).
let dernierBadge = -1;
function pastille() {
  try {
    if (!navigator.setAppBadge) return;
    const ph = photo();
    // 17/11 1 h 15 (Franck : « tous les chiffres doivent correspondre ») : le chiffre de l'icône = le chiffre de l'anneau
    // = ce qui reste à faire aujourd'hui (tâches et mails à traiter, rendez-vous, échéances, habitudes). Jamais la boîte Outlook.
    void ph;
    const jd = jaugeDetail(), n = jd.tj - jd.fj;
    if (n === dernierBadge) return;
    dernierBadge = n;
    (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => { dernierBadge = -1; });
  } catch { /* pas pris en charge */ }
}
function badgeAProposer() {
  const seul = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return !!(seul && navigator.setAppBadge && 'Notification' in window && Notification.permission === 'default' && !lireLoc('qg2_badge_non', false));
}

/* ---------- phrase -> tâche ---------- */
const sansAccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function lirePhrase(texte) {
  let t = ' ' + (texte || '') + ' ';
  const bas = sansAccent(t);
  let jour = auj();
  const aRetirer = [];
  const nAvant = () => aRetirer.length;
  let m;
  if (/apres-demain/.test(bas)) { jour = plusJours(auj(), 2); aRetirer.push(/apr[eè]s-demain/i); }
  else if (/\bdemain\b/.test(bas)) { jour = plusJours(auj(), 1); aRetirer.push(/\bdemain\b/i); }
  else if (/aujourd'hui|ce soir|ce matin/.test(bas)) { aRetirer.push(/aujourd'hui|ce soir|ce matin/i); }
  else if ((m = bas.match(/\b(\d{1,2})\/(\d{1,2})\b/))) {
    const y = new Date().getFullYear();
    let iso = y + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    if (iso < auj()) iso = (y + 1) + iso.slice(4);
    jour = iso; aRetirer.push(/\b\d{1,2}\/\d{1,2}\b/);
  } else {
    const noms = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    for (let i = 0; i < 7; i++) {
      if (new RegExp('\\b' + noms[i] + '\\b').test(bas)) {
        let n = (i - new Date().getDay() + 7) % 7; if (n === 0) n = 7;
        jour = plusJours(auj(), n); aRetirer.push(new RegExp('(ce\\s+|le\\s+)?' + noms[i], 'i')); break;
      }
    }
  }
  const dit = nAvant() > 0 || /aujourd'hui|ce soir|ce matin/.test(bas);
  let heure = '';
  if ((m = bas.match(/\b(?:a\s*)?(\d{1,2})\s*h\s*(\d{2})?\b/))) {
    const h = +m[1]; if (h < 24) { heure = pad(h) + ':' + (m[2] || '00'); aRetirer.push(/\b(?:à\s*)?\d{1,2}\s*h\s*(\d{2})?\b/i); }
  }
  let dossier = S.ecran === 'liste' && S.vue === 'dossier' ? S.dossier : null;
  for (const p of projets()) {
    const mots = sansAccent(p.title).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
    const w = mots.find((x) => new RegExp('\\b' + x + '\\b').test(bas));
    if (w) { dossier = p.id; if (new RegExp('\\b' + w + '\\s*$').test(bas.trim())) aRetirer.push(new RegExp('\\s' + w + '\\s*$', 'i')); break; }
  }
  aRetirer.forEach((re) => { t = t.replace(re, ' '); });
  let titre = t.replace(/\s+/g, ' ').trim();
  if (titre) titre = titre.charAt(0).toUpperCase() + titre.slice(1);
  return { titre, jour, heure, dossier, dit };
}
const dateNotion = (jour, heure) => ({ start: heure ? jour + 'T' + heure + ':00' + decalage() : jour });

/* ---------- actions ---------- */
// 10/11 : PORTE UNIQUE côté écran. Le changement ET ses dominos (attentes liées, tâches du dossier…) s'affichent
// tout de suite sur tous les écrans ; le serveur fait la même chose pour de vrai (mêmes règles : dominos.js).
async function modifier(id, corps, msgOk, { dominos = true } = {}) {
  const it = S.items.find((x) => x.id === id);
  const avant = it ? { ...it } : null;
  let locaux = [];
  if (it) {
    Object.assign(it, corps);
    locaux = dominos ? effetsItem(avant, it, mondeEcran()) : [];
    appliquerEffets(etatEcran(), locaux);
    for (const e of locaux) JV.noter(e.k === 'item' ? 'i' : 'r', e.id, e.set);
  }
  JV.noter('i', id, corps);
  pastille();
  rendu();
  try {
    const d = await api('/api/item?id=' + encodeURIComponent(id), { method: 'PATCH', body: dominos ? corps : { ...corps, sansDominos: true } });
    if (d.item) { const i = S.items.findIndex((x) => x.id === id); if (i > -1) S.items[i] = Object.assign(d.item, corps); }
    const eff = d.effets || [];
    appliquerEffets(etatEcran(), eff);
    for (const e of [...locaux, ...eff]) { const k = e.k === 'item' ? 'i' : 'r'; if (!locaux.includes(e)) JV.noter(k, e.id, e.set); JV.confirmer(k, e.id); }
    JV.confirmer('i', id);
    if (msgOk || eff.length) toast((msgOk || 'Enregistré.') + (eff.length ? ' ' + resumeEffets(eff) : ''));
    // 17/11 : le rechargement complet après l'écriture est fait par apresEcriture (dans api), pour toutes les actions
    diffuser();
  } catch (e) {
    JV.retirer('i', id, Object.keys(corps));
    for (const l of locaux) JV.retirer(l.k === 'item' ? 'i' : 'r', l.id, Object.keys(l.set));
    if (avant) { const x = S.items.find((y) => y.id === id); if (x) for (const k of Object.keys(corps)) x[k] = avant[k]; }
    if (e.message !== 'login') toast('Pas enregistré : ' + e.message, true);
    if (locaux.length) charger();
  }
  rendu();
}
// Phrase courte pour dire ce qui a suivi (ex. « Relance Dupont fermée aussi. »)
function resumeEffets(eff) {
  const r = eff.filter((e) => e.k === 'relance' && e.set.statut === 'Clos').length;
  const t = eff.filter((e) => e.k === 'item' && e.set.archived).length;
  const d = eff.filter((e) => e.k === 'relance' && e.set.prochaine).length;
  const b = [];
  if (r) b.push(r === 1 ? 'L’attente liée est fermée aussi.' : r + ' attentes liées fermées aussi.');
  if (t) b.push(t === 1 ? 'La tâche liée est rangée aussi.' : t + ' tâches liées rangées aussi.');
  if (d) b.push('La relance liée suit la nouvelle date.');
  return b.join(' ');
}
// Toute action sur une attente (relance) passe ici : effet immédiat + dominos + serveur
function agirRelance(id, action, extra = {}, { dominos = true } = {}) {
  const R = relances();
  const avant = [...(R.toutes || []), ...(R.dues || [])].find((r) => r.id === id) || { id, statut: 'En attente' };
  const set = action === 'relance' ? { statut: 'Relancé', prochaine: plusJours(auj(), 7) }
    : action === 'clos' ? { statut: 'Clos' }
      : action === 'repondu' || action === 'recu' ? { statut: 'Répondu' }
        : { prochaine: extra.prochaine };
  const locaux = [{ k: 'relance', id, set }];
  if (dominos && set.statut && !OUVERTE({ statut: set.statut })) locaux.push(...effetsRelance(avant, { ...avant, statut: set.statut }, mondeEcran()));
  appliquerEffets(etatEcran(), locaux);
  for (const e of locaux) JV.noter(e.k === 'item' ? 'i' : 'r', e.id, e.set);
  pastille(); rendu();
  return api('/api/relance?id=' + encodeURIComponent(id), { method: 'PATCH', body: { action, ...extra, ...(action === 'relance' ? { prochaine: set.prochaine } : {}), ...(dominos ? {} : { sansDominos: true }) } }).then((d) => {
    const eff = d.effets || [];
    appliquerEffets(etatEcran(), eff);
    for (const e of [...locaux, ...eff]) { const k = e.k === 'item' ? 'i' : 'r'; if (!locaux.includes(e)) JV.noter(k, e.id, e.set); JV.confirmer(k, e.id); }
    if (eff.length) toast(resumeEffets(eff));
    diffuser(); rendu();
    return d;
  }).catch((er) => {
    for (const l of locaux) JV.retirer(l.k === 'item' ? 'i' : 'r', l.id, Object.keys(l.set));
    charger();
    throw er;
  });
}
const erreurToast = (er) => { if (er && er.message !== 'login') toast('Pas enregistré : ' + er.message, true); };

function cocher(id) {
  const it = S.items.find((x) => x.id === id);
  if (!it) return;
  if (it.archived) { modifier(id, { archived: false, faitLe: null }, 'Remis dans tes tâches.'); return; }
  if (S.attente[id]) { clearTimeout(timers['c' + id]); delete S.attente[id]; rendu(); return; }
  S.attente[id] = true;
  rendu();
  timers['c' + id] = setTimeout(() => {
    delete S.attente[id];
    modifier(id, { archived: true, faitLe: auj() });
  }, 2000);
}

async function ajouter() {
  const p = lirePhrase(S.brouillon);
  if (!p.titre) { S.ajout = false; rendu(); return; }
  S.brouillon = ''; S.ajout = false;
  const corps = { title: p.titre, type: 'Tâche', date: dateNotion(p.jour, p.heure), ...(p.dossier ? { parent: p.dossier } : {}) };
  const tmp = { id: 'tmp' + Date.now(), type: 'Tâche', title: p.titre, date: corps.date, parent: p.dossier, archived: false, created: new Date().toISOString() };
  S.items.push(tmp);
  rendu();
  try {
    const d = await api('/api/items', { method: 'POST', body: corps });
    const i = S.items.findIndex((x) => x.id === tmp.id);
    if (i > -1 && d.item) S.items[i] = d.item;
    if (d.item) { JV.noter('n', d.item.id, d.item); JV.confirmer('n', d.item.id); diffuser(); }
    if (p.jour !== auj()) toast('Ajouté pour ' + libJour(p.jour).toLowerCase() + fmtHeure(p.heure) + (p.dossier ? ' · ' + nomProjet(p.dossier) : ''));
  } catch (e) {
    S.items = S.items.filter((x) => x.id !== tmp.id);
    if (e.message !== 'login') toast('Pas ajouté : ' + e.message, true);
  }
  rendu();
}

async function journal(rowId, corps, msg) {
  try { await api('/api/journal?id=' + encodeURIComponent(rowId), { method: 'PATCH', body: corps }); if (msg) toast(msg); }
  catch (e) { if (e.message !== 'login') toast('Pas enregistré : ' + e.message, true); }
}

/* ---------- affichage ---------- */
const ICO = {
  cal: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/></svg>',
  prog: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 9.5h17M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01"/></svg>',
  tout: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13l2.5-7.5h13L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/></svg>',
  mail: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>',
  att: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/></svg>',
  rdv: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  fait: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  liste: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  chev: '<svg width="10" height="16" viewBox="0 0 10 16" fill="none" stroke="#9A9AA3" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 2l6 6-6 6"/></svg>',
  ret: '<svg width="12" height="20" viewBox="0 0 12 20" fill="none" stroke="#111114" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2L2 10l8 8"/></svg>',
  coach: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/></svg>',
  plus: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>'
};

function tuile(act, coul, ico, nb, nom, jauge) {
  const j = jauge ? `<span class="tjauge" aria-hidden="true"><span style="width:${jauge.pc}%"></span></span>` : '';
  return `<button class="tuile" style="background:${coul}" data-act="${act}"${jauge ? ` aria-label="${nom} : ${nb} à faire, ${jauge.faites} sur ${jauge.total} faites"` : ''}><span class="haut">${ico}<span class="nb">${nb === null ? '' : nb}</span></span><span class="nom">${nom}</span>${j}</button>`;
}
// Jauge du jour : tâches cochées aujourd'hui / (cochées aujourd'hui + encore à faire pour aujourd'hui ou en retard)
function jaugeJour() {
  const ts = taches();
  const faites = ts.filter((x) => x.archived && x.faitLe === auj()).length;
  const reste = ts.filter(VUES.today.test).length;
  const total = faites + reste;
  return { faites, total, pc: total ? Math.round((faites / total) * 100) : 0 };
}

function accueil() {
  const ts = taches();
  const n = (k) => ts.filter(VUES[k].test).length;
  const rel = relances();
  const mcL = mailsConnus().liste; // 08/11 : même chiffre que le compteur Mails du placard (Outlook en direct)
  const nMails = Array.isArray(mcL) ? photo().mails.length : compteMails();
  const nAtt = (rel.nb_dues || 0) + (rel.attente || 0);
  const d = new Date();
  const coach = (S.home && S.home.coach) || [];
  const q = coach[0];
  const pr = projets().map((p) => {
    const lies = ts.filter((x) => x.parent === p.id);
    const nb = lies.filter(ouvert).length;
    return { p, nb, pc: lies.length ? Math.round(((lies.length - nb) / lies.length) * 100) : 0, total: lies.length };
  })
    .sort((a, b) => (b.total ? 1 : 0) - (a.total ? 1 : 0) || b.pc - a.pc || b.nb - a.nb || a.p.title.localeCompare(b.p.title, 'fr'));
  let h = `<div class="entete"><h1>Mon QG</h1><span>${JOURS[d.getDay()].replace('.', '')} ${d.getDate()} ${MOIS[d.getMonth()]}</span></div>`;
  if (S.erreur) h += `<div class="connexion">${esc(S.erreur)}</div>`;
  h += '<div class="tuiles">'
    + tuile('v:today', '#1D5FD8', ICO.cal, n('today'), "Tâches aujourd'hui", jaugeJour())
    + tuile('v:prog', '#C2255C', ICO.prog, n('prog'), 'Tâches avec date')
    + tuile('v:all', '#2B2B31', ICO.tout, n('all'), 'Toutes les tâches')
    + tuile('e:mails', '#C2410C', ICO.mail, nMails, 'Mails à traiter')
    + tuile('e:attente', '#6741D9', ICO.att, nAtt, "J'attends")
    + tuile('v:done', '#5F6B76', ICO.fait, null, 'Terminés')
    + '</div>';
  const r = prochainRdv();
  if (r) {
    const j = jourDe(r);
    h += `<button class="rdv-ligne" data-act="rien"><span class="ico-rdv">${ICO.rdv}</span><span><span class="pr">Prochain rendez-vous</span><span class="tr">${esc(libJour(j))}${fmtHeure(heureDe(r))} · ${esc(r.title)}</span></span></button>`;
  } else if (S.outlook !== 'ok' && !S.charge) {
    h += `<button class="rdv-ligne" data-act="outlook"><span class="ico-rdv">${ICO.rdv}</span><span><span class="pr">Rendez-vous</span><span class="tr">Connecter Outlook pour les voir ici</span></span></button>`;
  }
  if (q) {
    h += `<section class="coach" aria-label="Le coach"><div class="tete"><span class="rond">${ICO.coach}</span><span class="titre">Le coach</span><span class="compte">1 sur ${coach.length}</span></div>
      <p>${esc(q.texte)}</p>${q.detail ? `<div class="detail">${esc(q.detail)}</div>` : ''}
      <div class="boutons"><button class="btn plein" data-act="coach:Oui">Oui</button><button class="btn" data-act="coach:Non">Non</button>${q.dossier ? '<button class="btn" data-act="coach:Clos">Plus d’actualité</button>' : ''}</div></section>`;
  } else if (n('today') === 0 && nMails === 0 && !rel.nb_dues && !S.charge) {
    h += `<div class="zero"><span class="ok">${ICO.fait}</span>Tout est à zéro. Belle journée.</div>`;
  }
  if (pr.length) {
    h += '<h2 class="sec">Mes dossiers</h2><div class="dossiers">'
      + (S.tousDossiers ? pr : pr.slice(0, 3)).map(({ p, nb, pc, total }, i) => `<button class="dossier" data-act="d:${p.id}" aria-label="${esc(p.title)} : ${nb} à faire, avancé à ${pc} %"><span class="pt" style="background:${COUL[i % COUL.length]}">${ICO.liste}</span><span class="lib"><span class="nomd"><span class="titred">${esc(p.title)}</span>${total ? `<span class="jauge" aria-hidden="true"><span style="width:${pc}%;background:${COUL[i % COUL.length]}"></span></span><span class="pc">${pc} %</span>` : ''}</span><span class="cpt">${nb}${ICO.chev}</span></span></button>`).join('')
      + '</div>'
      + (pr.length > 3 ? `<button class="voirplus" data-act="dossiers">${S.tousDossiers ? 'Réduire' : 'Voir les ' + (pr.length - 3) + ' autres dossiers'}</button>` : '');
  }
  return h;
}

function ligneTache(x, coul) {
  const enAtt = !!S.attente[x.id];
  const on = enAtt || x.archived;
  const j = jourDe(x), hh = heureDe(x);
  const retard = !x.archived && j && (j < auj() || (j === auj() && hh && hh < pad(new Date().getHours()) + ':' + pad(new Date().getMinutes())));
  const quand = x.archived ? 'Fait' + (x.faitLe ? ' : ' + libJour(x.faitLe).toLowerCase() : '') : (j ? libJour(j) + fmtHeure(hh) : '');
  const rond = `<span class="rondc${on ? ' on' : ''}" style="${on ? `border-color:${coul};background:${coul}` : ''}"></span>`;
  let corps;
  if (S.editId === x.id) {
    const options = [auj(), plusJours(auj(), 1), plusJours(auj(), 2), plusJours(auj(), 7)];
    if (j && !options.includes(j)) options.unshift(j);
    corps = `<div class="edition">
      <label class="champ">Tâche<input id="ed-titre" value="${esc(S.edit.titre)}"></label>
      <div class="rangee">
        <label class="champ">Quand<select id="ed-jour"><option value="">Sans date</option>${options.map((o) => `<option value="${o}"${o === S.edit.jour ? ' selected' : ''}>${o < auj() ? 'En retard (' + libJour(o).toLowerCase() + ')' : libJour(o)}</option>`).join('')}</select></label>
        <label class="champ">Dossier<select id="ed-dossier"><option value="">Sans dossier</option>${projets().map((p) => `<option value="${p.id}"${p.id === S.edit.dossier ? ' selected' : ''}>${esc(p.title)}</option>`).join('')}</select></label>
      </div>
      <div class="boutons" style="margin-top:0"><button class="btn bleu" data-act="ed:ok">OK</button><button class="btn" data-act="ed:non">Annuler</button></div>
    </div>`;
  } else {
    corps = `<button class="texte" data-act="ed:${x.id}" aria-label="Modifier : ${esc(x.title)}"><span class="t" style="color:${on ? '#6E6E78' : '#111114'}">${esc(x.title)}</span>
      <span class="info">${x.parent ? `<span>${esc(nomProjet(x.parent))}</span>` : ''}${quand ? `<span class="quand${retard ? ' retard' : ''}">${quand}</span>` : ''}</span></button>`;
  }
  return `<div class="ligne${enAtt ? ' attend' : ''}"><button class="coche" data-act="c:${x.id}" aria-label="${on ? 'Remettre' : 'Marquer comme fait'}">${rond}</button><div class="corps">${corps}</div></div>`;
}

function liste() {
  const v = VUES[S.vue];
  const titre = S.vue === 'dossier' ? nomProjet(S.dossier) : v.titre;
  let xs = taches().filter((x) => v.test(x) || S.attente[x.id]);
  xs = S.vue === 'done' ? xs.sort((a, b) => (b.edited || '').localeCompare(a.edited || '')) : xs.sort(trierDate);
  let h = `<div class="liste"><button class="retour" data-act="accueil" aria-label="Retour à l'accueil">${ICO.ret}</button>
    <h1 style="color:${v.coul}">${esc(titre)}</h1>
    <div class="indice"><span>${v.indice}</span>${S.vue === 'done' && xs.length ? '<button class="btn" data-act="effacer">Effacer</button>' : ''}</div>`;
  if (S.vue === 'today') {
    const jj = jaugeJour();
    if (jj.total) h += `<div class="jjour"><div class="barre"><span style="width:${jj.pc}%"></span></div><span>${jj.faites} sur ${jj.total} tâches faites · ${jj.pc} %</span></div>`;
  }
  if (S.ajout) {
    const p = lirePhrase(S.brouillon);
    h += `<div class="ajout"><span class="tirets"></span><div class="corps"><label class="champ">Dis-le en une phrase<input id="phrase" value="${esc(S.brouillon)}" placeholder="ex. appeler le plombier demain 10h" autocomplete="off"></label>
      <div class="puces"><span class="puce">${libJour(p.jour)}</span>${p.heure ? `<span class="puce">${fmtHeure(p.heure).trim()}</span>` : ''}<span class="puce gris">${p.dossier ? esc(nomProjet(p.dossier)) : 'Sans dossier'}</span></div></div>
      <button class="btn bleu" data-act="ajouter">OK</button></div>`;
  }
  const rj = []; // Aujourd'hui = tâches seulement (demande de Franck, 03/11)
  if (rj.length) {
    h += '<h3 class="jour" style="color:#111114">Rendez-vous</h3>'
      + rj.map((x) => `<div class="ligne"><span class="coche" aria-hidden="true" style="color:#5F6B76">${ICO.rdv}</span><div class="corps"><span class="t" style="display:block;font-size:17px;line-height:1.3">${esc(x.title)}</span><span class="info" style="display:flex;gap:8px;font-size:14px;margin-top:6px;color:#5C5C66"><span class="quand" style="font-weight:600">${heureDe(x) ? fmtHeure(heureDe(x)).trim() + (x.date.end && x.date.end.length > 10 ? ' – ' + fmtHeure(heureDe({ date: { start: x.date.end } })).trim() : '') : 'Toute la journée'}</span></span></div></div>`).join('')
      + (xs.length ? '<h3 class="jour" style="color:#111114">Tâches</h3>' : '');
  }
  if (!xs.length && !S.ajout && !rj.length) h += '<p class="vide">Rien ici, tout est à jour</p>';
  let dernier = null;
  for (const x of xs) {
    if (S.vue === 'prog') {
      const k = jourDe(x) < auj() ? 'retard' : jourDe(x);
      if (k !== dernier) { h += `<h3 class="jour" style="color:${k === 'retard' ? '#C2255C' : '#111114'}">${k === 'retard' ? 'En retard' : libJour(k)}</h3>`; dernier = k; }
    }
    h += ligneTache(x, v.coul);
  }
  return h + '</div>';
}

function mails() {
  const ls = (S.home && S.home.mails && S.home.mails.liste) || [];
  let h = `<div class="liste"><button class="retour" data-act="accueil" aria-label="Retour à l'accueil">${ICO.ret}</button><h1 style="color:#C2410C">Mails à traiter</h1>
    <div class="indice"><span>Réponse prête dans Mon QG, ou une question de Claude</span></div>`;
  if (!ls.length) h += '<p class="vide">Mails à zéro</p>';
  for (const m of ls) {
    h += `<div class="fiche"><div class="de">${esc(m.de)}${m.heure ? ' · ' + esc(m.heure) : ''}</div><div class="sujet">${esc(m.sujet)}</div>
      ${m.question ? `<div class="q">${esc(m.question)}</div>` : ''}${m.etiquettes && m.etiquettes.length ? `<div class="etq">${esc(m.etiquettes.join(' · '))}</div>` : ''}
      <div class="boutons">${m.brouillon ? `<a class="btn lien" href="${esc(m.brouillon)}" target="_blank" rel="noopener">Ouvrir le brouillon</a>` : ''}<button class="btn plein" data-act="mt:${m.rowId}">Traité</button></div></div>`;
  }
  return h + '</div>';
}

function attentes() {
  const r = relances();
  let h = `<div class="liste"><button class="retour" data-act="accueil" aria-label="Retour à l'accueil">${ICO.ret}</button><h1 style="color:#6741D9">J'attends</h1>
    <div class="indice"><span>Les réponses à relancer aujourd'hui</span></div>`;
  if (!(r.dues || []).length) h += '<p class="vide">Rien à relancer aujourd\'hui</p>';
  for (const x of r.dues || []) {
    h += `<div class="fiche"><div class="de">${esc(x.contact || '')}${x.envoye_le ? ' · demandé ' + esc(libJour(x.envoye_le.slice(0, 10)).toLowerCase()) : ''}</div><div class="sujet">${esc(x.dossier)}</div>
      <div class="boutons"><button class="btn plein" data-act="rl:${x.id}">J'ai relancé</button><button class="btn" data-act="rr:${x.id}">Il a répondu</button></div></div>`;
  }
  if (r.attente) h += `<p class="indice" style="margin-top:16px">${r.attente} autre${r.attente > 1 ? 's' : ''} en attente, pas encore à relancer.</p>`;
  return h + '</div>';
}

/* ==========================================================================
   LE PLACARD + BRIEF DU MATIN (03/11) — tout en très grand, une chose par écran.
   Placard = une carte par problème (tâches en retard, mails, relances, tâches du jour sans heure).
   Rendez-vous et tâches à heure fixe : hors placard, carte « Maintenant » un peu avant l'heure.
   ========================================================================== */
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// 11/11 : sur le PC Windows, Claude s'ouvre dans l'APPLI Claude (pas le site) : seule l'appli peut cliquer dans Chrome.
const APP_CLAUDE = IOS || /Windows/.test(navigator.userAgent);
// 26/11 (demande de Franck) : sur le PC Windows, un lien Outlook web (…?ItemID=…) passe par Mon QG, qui ouvre le mail
// dans Outlook classique du PC (plus de demande de connexion). Ailleurs (iPhone), le lien ne change pas.
const PC_WIN = /Windows/.test(navigator.userAgent);
const pcMail = (lien) => {
  const m = PC_WIN && String(lien || '').match(/^https:\/\/outlook\.(?:office365|office)\.com\/[^#]*[?&]ItemID=([^&#]+)/i);
  if (!m) return lien;
  let id = m[1]; try { id = decodeURIComponent(id); } catch { /* tel quel */ }
  return location.origin + '/api/home?op=ouvrirmail&id=' + encodeURIComponent(id.replace(/\//g, '-').replace(/\+/g, '_'));
};
const CLAUDE_NEW = APP_CLAUDE ? 'claude://claude.ai/new' : 'https://claude.ai/new';
const lireLoc = (k, def) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || def; } catch { return def; } };
const ecrireLoc = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* plein */ } };
// « Plus tard » des mails et relances : caché jusqu'au jour indiqué (demain matin)
// 05/11 12 h 26 : « plus tard » = revient dans 1 h ; au 4e report du jour (ou après 21 h), part à demain matin
const idPause = (cle) => String(cle).split(':').slice(1).join(':');
const pauses = () => { const v = lireLoc('qg2_pause', {}); return v.jour === auj() ? v : { jour: auj(), cles: {} }; };
const enPause = (cle) => { const p = pauses().cles[idPause(cle)]; return !!(p && p.jusqua > Date.now()); };
const tardDemain = (cle) => (((pauses().cles[idPause(cle)] || {}).n || 0) + 1 >= 4) || new Date().getHours() >= 21;
function pauseUneHeure(cle) { // vrai = revient dans 1 h ; faux = c'est le 4e report : à demain
  if (tardDemain(cle)) return false;
  const v = pauses(), k = idPause(cle), n = ((v.cles[k] || {}).n || 0) + 1, jusqua = Date.now() + 3600000;
  v.cles[k] = { n, jusqua }; ecrireLoc('qg2_pause', v);
  // 05/11 12 h 32 : pour une tâche, l'heure de retour est aussi écrite dans Notion (« Reporté au ») :
  // elle reste cachée partout (appli de l'écran d'accueil, lien depuis Claude, autre appareil)
  if (S.items.some((x) => x.id === k && x.type === 'Tâche')) modifier(k, { reporte: new Date(jusqua).toISOString() });
  return true;
}
const tachePause = (x) => !!(x.reporte && x.reporte.length > 10 && new Date(x.reporte).getTime() > Date.now());
const reportes = () => { const r = lireLoc('qg2_reporte', {}); const a = auj(); for (const k of Object.keys(r)) if (r[k] <= a) delete r[k]; return r; };
// rendez-vous déjà vus aujourd'hui (la carte « Maintenant » ne revient pas)
const vus = () => { const v = lireLoc('qg2_vus', {}); return v.jour === auj() ? v : { jour: auj(), cles: [] }; };
const retires = new Set(); // cartes en train de partir (4 s pour annuler)
const P = { dx: 0, x0: 0, y0: 0, drag: false, el: null, toast: null, timer: null };
const B = { pas: 0, steps: [], visible: false, t1: null, t2: null };
const son = () => lireLoc('qg2_son', false) === true;
const minutesDe = (iso) => { const d = new Date(iso); return isNaN(d) ? null : d; };
const hm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const NOM_CASE = { 1: 'Tout de suite', 2: 'Important', 3: 'Vite fait', 4: 'Peut attendre' };
const joursDepuis = (iso) => Math.max(0, Math.round((new Date(auj() + 'T12:00:00') - new Date(iso.slice(0, 10) + 'T12:00:00')) / 86400000));
const notionUrl = (id) => 'https://www.notion.so/' + String(id).replace(/-/g, '');
const court = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

// Rendez-vous et tâches à heure fixe d'aujourd'hui, dans l'ordre
function aHeureFixe() {
  const a = auj();
  return S.items.filter((x) => !x.archived && x.date && x.date.start && x.date.start.length > 10 && jourDe(x) === a && (x.type === 'Agenda' || x.type === 'Tâche'))
    .sort((p, q) => heureDe(p).localeCompare(heureDe(q)))
    // un même rendez-vous peut venir de Notion et d'Outlook : on ne le montre qu'une fois
    .filter((x, i, l) => l.findIndex((y) => (y.title || '').trim().toLowerCase() === (x.title || '').trim().toLowerCase() && heureDe(y) === heureDe(x)) === i);
}

const lienMailTache = (x) => '/api/home?op=ouvrirmail&id=' + encodeURIComponent(x.mailId);
// 17/11 (Franck : « 2 mails en haut, 3 dans les tâches ») : UNE seule règle pour dire qu'une tâche est un mail, partout
// (phrase du haut, liste des tâches, Journée) : mail lié, ou titre qui commence par ✉️ / « Mail … » / « Traiter le mail » / « Lire le mail »
const estMail = (x) => !!(x && (x.mailId || /^\s*(✉️|mail\b|traiter (le |un )?mail|lire (le |un )?mail|r[ée]pondre au mail)/i.test(x.title || '')));
function carteTache(x, genre) {
  const j = jourDe(x);
  const dossier = x.parent ? nomProjet(x.parent) : '';
  const c = { cle: 't:' + x.id, genre, src: x, titre: x.title, ouvrir: x.url || notionUrl(x.id), btn: 'Ouvrir la fiche' };
  // 16/11 23 h (décision de Franck) : une tâche venue d'un mail porte ✉️ et ouvre le mail (une seule liste de tâches)
  if (x.mailId) { c.titre = '✉️ ' + x.title; c.ouvrir = lienMailTache(x); c.btn = 'Ouvrir le mail'; }
  const det = x.detail ? x.detail : ''; // 05/11 : de quoi parle la tâche, écrit à sa création
  if (genre === 'traine') {
    const n = joursDepuis(j);
    c.etiquette = 'Ça traîne'; c.coul = '#B42318';
    c.pourquoi = det || 'Prévu ' + libJour(j).toLowerCase() + ', repoussé depuis ' + n + ' jours.';
    c.pret = 'Vraie date, ou abandon ?';
    c.coach = 'Trois jours que ça repasse. Choisis une vraie date, ou abandonne-la : rien n’est supprimé.';
    return c;
  }
  if (genre === 'retard') {
    const n = joursDepuis(j);
    c.etiquette = 'En retard'; c.coul = '#B42318';
    c.pourquoi = det || (n >= 2 ? 'Prévu ' + libJour(j).toLowerCase() + '.' : ''); // 26/11 : « En retard » suffit pour hier
    c.coach = n >= 3 ? 'Ça traîne depuis ' + n + ' jours. Soit tu le fais maintenant, soit tu le remets à une vraie date.' : 'Petit retard. Règle-le en premier, ça libère la tête.';
  } else {
    c.etiquette = "Aujourd'hui"; c.coul = '#0B3D91';
    c.pourquoi = det || (dossier ? 'Dossier ' + dossier + '.' : ''); // 26/11 : plus de phrase qui redit l'étiquette
    c.coach = x.case === 3 ? 'Vite fait : deux minutes et c’est sorti du placard.' : x.case === 1 ? 'À faire tout de suite. C’est la priorité.' : 'Une carte à la fois. Celle-ci, puis la suivante.';
  }
  if (dossier && genre === 'retard') c.pret = 'Dossier : ' + dossier;
  return c;
}

// [] = vraiment rien ; null = Outlook n'a pas répondu ; undefined = pas encore chargé (ancien cache) : jamais un faux 0
const enCours = () => (S.home && Array.isArray(S.home.enCours) ? S.home.enCours : S.home && S.home.enCours === null ? null : undefined);
const quiMail = (d) => { const t = String(d || 'Mail'); const m = t.match(/@([a-z0-9-]+)\./i); return court(String(m && !/\s/.test(t) ? m[1] : t), 26); };
const lienMail = (m) => m.msgid && IOS ? 'message://' + encodeURIComponent(m.msgid) : (pcMail(m.lien) || (IOS ? 'message://' : 'https://outlook.office.com/mail/'));
// Toutes les cartes du placard, la plus urgente d'abord
function placard(tard = false) {
  const a = auj(), r = reportes(), now = new Date(), maint = hm(now);
  const garde = tard ? (c) => !!r[c.cle] : (c) => !retires.has(c.cle) && !(c.src && c.src.id && part(c.src.id)) && !r[c.cle] && !enPause(c.cle);
  const ts = taches().filter((x) => !x.archived && jourDe(x) && jourDe(x) <= a && (tard || !tachePause(x)));
  const enRetard = (x) => jourDe(x) < a || (heureDe(x) && heureDe(x) < maint && (now - new Date(x.date.start)) > 30 * 60000);
  const retard = ts.filter(enRetard).sort((p, q) => (p.case || 5) - (q.case || 5) || trierDate(p, q)).map((x) => carteTache(x, joursDepuis(jourDe(x)) >= 3 ? 'traine' : 'retard'));
  const jour = ts.filter((x) => !enRetard(x) && !heureDe(x)).sort((p, q) => (p.case || 5) - (q.case || 5) || trierDate(p, q)).map((x) => carteTache(x, 'jour'));
  const ml = ((S.home && S.home.mails && S.home.mails.liste) || []).map((m) => { if (m.question && /^Franck a répondu/.test(m.question)) { m.enPrepa = true; m.question = null; } return m; }).map((m) => ({
    cle: 'm:' + m.rowId, genre: 'mail', src: m, etiquette: 'Mail', coul: '#9A3412',
    titre: m.de || 'Mail', pourquoi: m.sujet || '',
    pret: m.enPrepa ? 'Claude prépare la réponse avec ta précision. Elle arrive dans quelques minutes.' : m.question ? 'Claude te demande : ' + m.question : m.brouillon ? 'Brouillon validé, dans Outlook.' : m.prete ? 'Réponse prête dans Mon QG.' : '',
    btn: m.brouillon ? 'Ouvrir la réponse' : 'Ouvrir la fiche', ouvrir: m.brouillon || notionUrl(m.rowId),
    coach: m.enPrepa ? 'Claude écrit la réponse. Passe à la suivante, elle reviendra prête.' : m.question ? 'Claude a besoin d’une précision. Réponds-lui en une phrase.' : m.brouillon ? 'Le brouillon est dans Outlook. Envoie-le, et glisse à droite.' : m.prete ? 'La réponse est prête. Relis, valide, et glisse à droite.' : 'Lis-le, décide, et passe au suivant.'
  }));
  const rl = (relances().dues || []).map((x) => {
    const n = x.envoye_le ? joursDepuis(x.envoye_le) : null;
    // 10/11 (suivi discret) : après 2 relances, plus de 3e relance proposée : Franck décide (attendre jusqu'à une date, appeler, ou clore)
    if ((x.nombre_relances || 0) >= 2) return {
      cle: 'r:' + x.id, genre: 'relance', src: x, etiquette: 'À décider', coul: '#5B2BB5',
      titre: x.contact || x.dossier, pourquoi: (x.contact ? x.dossier + ' : ' : '') + 'déjà relancé ' + x.nombre_relances + ' fois, toujours rien.',
      pret: 'On attend jusqu’à quand, on appelle, ou on abandonne ?',
      btn: 'Ouvrir la fiche', ouvrir: x.lien || notionUrl(x.id),
      coach: 'Glisse à gauche pour choisir jusqu’à quand attendre. Pour appeler ou abandonner, demande à Claude.'
    };
    return {
      cle: 'r:' + x.id, genre: 'relance', src: x, etiquette: 'Échéance', coul: '#5B2BB5',
      titre: x.contact || x.dossier, pourquoi: (x.contact ? x.dossier + ' : ' : '') + (n !== null ? 'pas de réponse depuis ' + n + ' jour' + (n > 1 ? 's' : '') + '.' : 'pas encore de réponse.'),
      pret: x.nombre_relances ? 'Déjà relancé ' + x.nombre_relances + ' fois.' : '',
      btn: 'Ouvrir la fiche', ouvrir: x.lien || notionUrl(x.id),
      coach: 'Plus de nouvelles : relance (mail, appel) ou demande à Claude. Glisse à droite quand c’est fait : elle revient dans 7 jours si rien ne bouge.'
    };
  });
  const lan = projets().filter((x) => !/^·\s/.test(x.title || '')).filter((x) => (!x.projState || x.projState === 'À lancer') && jourDe(x) && jourDe(x) <= a).map((x) => ({
    cle: 'l:' + x.id, genre: 'lancer', src: x, etiquette: 'On lance', coul: '#2F7A4F', titre: x.title,
    pourquoi: 'Tu avais prévu de lancer ce dossier ' + (jourDe(x) < a ? libJour(jourDe(x)).toLowerCase() : 'aujourd’hui') + '.',
    btn: 'Ouvrir la fiche', ouvrir: x.url || notionUrl(x.id),
    coach: 'Glisse à droite quand c’est lancé : le dossier passe dans « À moi ».'
  }));
  // les mails se traitent dans l'appli Mail de l'iPhone (décision du 03/11, 23 h 55) : plus de carte Mail dans le placard
  const ss = sansSuite().map((p) => ({
    cle: 's:' + p.id, genre: 'sanssuite', src: p, etiquette: 'Sans suite', coul: '#8A5A00', titre: p.title,
    pourquoi: 'Plus aucune tâche ni attente dans ce dossier.', pret: 'Quelle est la prochaine étape ?',
    btn: 'Ouvrir la fiche', ouvrir: p.url || notionUrl(p.id),
    coach: 'Un dossier sans prochaine étape, c’est un dossier qui dort. Donne-lui une suite, ou déclare-le fini.'
  }));
  // 04/11 22 h 48 : tous les mails en cours, lus en direct dans Outlook ; la carte revient tant que ce n'est pas réglé
  // 16/11 23 h (décision de Franck) : un mail n'est jamais une action -> plus de carte mail ; le mail à traiter est une TÂCHE (✉️)
  const mo = [].map((m) => ({
    cle: 'o:' + m.id, genre: 'mailo', src: m, etiquette: 'Mail à traiter', coul: '#9A3412',
    titre: quiMail(m.de), pourquoi: m.resume || (m.sujet + (m.apercu ? ' — ' + m.apercu : '')), pret: m.resume ? '' : m.apercu ? court(m.apercu, 140) : '',
    coach: 'Ouvre-le, ou laisse Claude le traiter. Fait quand c’est réglé, Jamais si ça ne te concerne pas.'
  }));
  const gardeMail = tard ? () => false : (c) => !retires.has(c.cle); // 05/11 : pas de « plus tard » pour un mail
  return [...retard, ...mo.filter(gardeMail), ...rl, ...jour, ...lan, ...ss].filter((c) => c.genre === 'mailo' || garde(c));
}

// 18/11 (décision) : un rendez-vous à minuit pile = un rendez-vous sans heure (« heure à confirmer ») :
// jamais en rouge « Maintenant · 0 h » ; c'est le rendez-vous à vraie heure qui passe devant
const sansHeure = (x) => heureDe(x) === '00:00';
// Rendez-vous ou tâche à VRAIE heure qui commence dans moins d'1 h (ou en cours) : grande carte « Maintenant »
function cartesMaintenant() {
  const now = Date.now(), v = vus().cles;
  return aHeureFixe().filter((x) => {
    const d = minutesDe(x.date.start); if (!d || sansHeure(x)) return false;
    const fin = x.date.end && x.date.end.length > 10 ? new Date(x.date.end).getTime() : d.getTime() + 30 * 60000;
    return d.getTime() - now < 60 * 60000 && fin > now && !v.includes('h:' + x.id) && !retires.has('h:' + x.id);
  }).map((x) => {
    const mn = Math.round((minutesDe(x.date.start).getTime() - now) / 60000);
    return {
      cle: 'h:' + x.id, genre: 'maintenant', src: x, etiquette: 'Maintenant ·' + fmtHeure(heureDe(x)), coul: '#7A1F3D', titre: x.title,
      pourquoi: mn > 0 ? 'Dans ' + mn + ' minute' + (mn > 1 ? 's' : '') + '.' : 'C’est maintenant.',
      btn: x.source === 'outlook' ? 'Ouvrir Outlook' : 'Ouvrir la fiche', ouvrir: x.source === 'outlook' ? 'https://outlook.office.com/calendar/view/day' : (x.url || notionUrl(x.id)),
      coach: mn > 0 ? 'Prépare-toi : ' + x.title + ' dans ' + mn + ' minutes.' : x.title + ', c’est maintenant.'
    };
  });
}

// carte « en cours » (décision du 04/11) : partie vers Outlook ou Claude, elle revient en premier au retour dans l'appli
const focusCle = () => { const f = lireLoc('qg2_focus', null); return f && f.cle && Date.now() - f.t < 3 * 3600 * 1000 ? f.cle : null; };
function retenirCarte(cle) { ecrireLoc('qg2_focus', { cle, t: Date.now() }); }
// Lien court de retour (05/11) : ?c=8 caractères de l'id, retrouvé par memeCarte
const memeCarte = (c, f) => !!(c && f) && (c.cle === f || (f[0] === '~' && String(c.cle).replace(/-/g, '').includes(f.slice(1))));
const lienRetour = (cle) => { const m = String(cle).match(/[0-9a-f]{8}/i); return 'mon-qg.vercel.app/?' + (m ? 'c=' + m[0] : 'carte=' + encodeURIComponent(cle)); };
// Message envoyé à Claude depuis Mon QG (05/11) : le titre seul + lien discret ; Claude attend que Franck écrive
// 17/11 (« pas repartir de zéro à chaque fois ») : chaque carte a son fil. Le bouton Claude envoie « 🧵 fil-… » + le dernier point ;
// Claude retient la discussion sous ce fil (outil retenir), donc la fois suivante il reprend là où on s'était arrêté.
// Même objet = même fil (tâche du jour, « pour demain », « maintenant » partagent l'id) ; hachage stable, aucun appel réseau.
const hache = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const k = s.charCodeAt(i); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
const filDe = (cle) => { const id = String(cle || '').replace(/^[a-z]:/, ''); return id && !/^~/.test(cle) ? 'fil-' + hache(id) : ''; };
const pointFil = (cle) => { const f = filDe(cle), p = f && S.home && S.home.fils && S.home.fils[f]; return p && p.resume ? { ...p, jour: String(p.maj || '').slice(8, 10) + '/' + String(p.maj || '').slice(5, 7) } : null; };
// 17/11 soir (« aller sur Claude avec la phrase préparée et la mémoire de cette tâche ») : + ligne « 📝 » = de quoi parle la tâche
// (mail d'origine, détail écrit à sa création) ; Claude s'en sert pour appeler memoire tout de suite (règle 3).
const msgClaude = (titre, cle, detail) => {
  const f = filDe(cle), p = pointFil(cle), d = String(detail || '').replace(/\s+/g, ' ').trim();
  const fil = f ? `🧵 ${f}${p ? ` · Où on en était (${p.jour}) : ${court(p.resume, 220)}` : ''}\n` : '';
  return `📌 ${court(String(titre || '').trim(), 120)}\n${d ? `📝 ${court(d, 160)}\n` : ''}${fil}↩ mon-qg.vercel.app\n\n`; // 2 lignes vides : Franck écrit tout de suite en dessous
};
const ligneFil = (c) => { const p = pointFil(c && c.cle); return p ? `<p class="pr-fil">🧵 Dernier point (${esc(p.jour)}) : ${esc(court(p.resume, 140))}</p>` : ''; };
const file = () => {
  const l = [...cartesMaintenant(), ...priorites()], f = focusCle();
  const i = f ? l.findIndex((c) => memeCarte(c, f)) : -1;
  if (i > 0) l.unshift(l.splice(i, 1)[0]);
  return l;
};
(() => { const u = new URLSearchParams(location.search), c = u.get('carte') || (u.get('c') ? '~' + u.get('c') : ''); if (c) { retenirCarte(c); S.ecran = 'carte'; history.replaceState(null, '', location.pathname); } })();

// Estimation de l'heure où le placard sera vide (règle simple : mail 5 min, relance 3 min, tâche 15 min, vite fait 5 min)
function heureVide(cartes) {
  let t = new Date(); if (t.getHours() < 9) t.setHours(9, 0, 0, 0);
  let min = 0;
  for (const c of cartes) min += c.genre === 'mail' ? 5 : c.genre === 'relance' ? 3 : (c.src && c.src.case === 3 ? 5 : 15);
  const fin = new Date(t.getTime() + min * 60000);
  for (const x of aHeureFixe()) { const d = minutesDe(x.date.start); if (d && d >= t && d < fin) { const e = x.date.end && x.date.end.length > 10 ? new Date(x.date.end) : new Date(d.getTime() + 60 * 60000); fin.setTime(fin.getTime() + (e - d)); } }
  fin.setMinutes(Math.ceil(fin.getMinutes() / 15) * 15, 0, 0);
  return fin;
}

/* ---------- brief du matin ---------- */
// 08/11 (décision de Franck) : brief animé sur une seule page — petit jingle, le rendez-vous en grand,
// puis les 3 priorités qui tombent l'une après l'autre en rebondissant, chacune dans sa couleur. ~6 s, un appui pour passer.
function etapesBrief() {
  const d = new Date();
  const rv = aHeureFixe().filter((x) => new Date(x.date.end && x.date.end.length > 10 ? x.date.end : x.date.start).getTime() > Date.now() - 30 * 60000);
  const cs = priorites().slice(0, 1);
  const jour = JOURS_LONG[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS_LONG[d.getMonth()];
  const jd = jaugeDetail(), reste = jd.tj - jd.fj;
  const txt = 'Bonjour Franck. ' + (rv.length ? rv.map((x) => fmtHeure(heureDe(x)).trim() + ', ' + x.title).join('. ') : 'Aucun rendez-vous aujourd’hui') + '. ' + (cs[0] ? 'Ta priorité : ' + cs[0].titre + '. ' : '') + 'Bonne journée !';
  return [{ anime: true, jour, rv: rv.slice(0, 3), cs, reste, over: '', text: txt, sub: '' }];
}
// jingle de 1 s (notes jouées par le téléphone, aucun fichier, gratuit) ; si le téléphone bloque le son, rien ne se passe
function jingle() {
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = jingle.ctx || (jingle.ctx = new C()); if (ctx.state === 'suspended') ctx.resume();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.13;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + (i === 3 ? 0.6 : 0.25));
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.7);
    });
  } catch { /* pas de son */ }
}
const JOURS_LONG = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MOIS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

// pendant que la voix parle, le haut-parleur du coach ondule (classe « parle » sur <body>)
function parler(txt) {
  try {
    const u = new SpeechSynthesisUtterance(txt); u.lang = 'fr-FR'; u.rate = 1.15;
    const fin = () => document.body.classList.remove('parle');
    u.onstart = () => document.body.classList.add('parle'); u.onend = fin; u.onerror = fin;
    window.speechSynthesis.cancel(); document.body.classList.add('parle'); window.speechSynthesis.speak(u);
  } catch { /* pas de voix */ }
}
function taire() { try { window.speechSynthesis.cancel(); document.body.classList.remove('parle'); } catch { /* rien */ } }

// le texte du coach s'écrit lettre par lettre à chaque nouveau message (reprend où il en était si l'écran se redessine)
const K = { txt: '', t0: 0, timer: null };
function animerCoach() {
  clearInterval(K.timer);
  const el = document.querySelector('.pl-coach .phr'); if (!el) return;
  const txt = el.textContent, sec = el.closest('.pl-coach');
  const neuf = txt !== K.txt;
  if (neuf) { K.txt = txt; K.t0 = Date.now() + 500; } // une demi-seconde d'arrivée, puis il écrit
  const vit = 50; // ms par lettre : environ 4 s pour une phrase
  const pos = () => Math.max(0, Math.floor((Date.now() - K.t0) / vit));
  if (pos() >= txt.length) return;
  if (neuf || Date.now() - K.t0 < 0) sec.classList.add('arrive');
  el.setAttribute('aria-label', txt);
  const peindre = () => { const n = pos(); if (n >= txt.length) { el.textContent = txt; el.classList.remove('tape'); sec.classList.remove('ecrit'); clearInterval(K.timer); return; } el.textContent = txt.slice(0, n); };
  el.classList.add('tape'); sec.classList.add('ecrit'); peindre(); K.timer = setInterval(peindre, vit);
}

// 17/11 1 h 15 (demande de Franck : « une animation stylée, une petite musique, le programme du jour, envie de commencer
// de bonne humeur ») : à la 1re ouverture du jour, un lever de soleil ; le bouton « Commencer ma journée » lance la musique
// (l'iPhone n'autorise le son qu'après un toucher) puis le programme arrive carte par carte.
function lancerBrief() {
  ecrireLoc('qg2_brief', auj());
  clearTimeout(B.t1); clearTimeout(B.t2);
  B.steps = etapesBrief();
  B.phase = 'salut';
  S.ecran = 'brief';
  rendu();
}
function debutJournee() {
  B.phase = 'prog';
  musiqueMatin();
  rendu();
  setTimeout(() => fete(false), 350);
  const s = B.steps[0] || {};
  if (son()) setTimeout(() => parler(s.text || ''), 1800);
  clearTimeout(B.t1);
  B.t1 = setTimeout(finBrief, 14000);
}
// Petite musique du matin (3 s, jouée par le téléphone, aucun fichier) : nappe douce + arpège en clochettes
function musiqueMatin() {
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = jingle.ctx || (jingle.ctx = new C()); if (ctx.state === 'suspended') ctx.resume();
    const t0 = ctx.currentTime + 0.05, sortie = ctx.createGain();
    sortie.gain.value = 0.9; sortie.connect(ctx.destination);
    const note = (f, t, d, vol, type) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + (type === 'sine' ? 0.4 : 0.015)); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
      o.connect(g); g.connect(sortie); o.start(t); o.stop(t + d + 0.05);
    };
    [261.63, 329.63, 392.0].forEach((f) => note(f, t0, 3.2, 0.05, 'sine')); // nappe do majeur
    [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, t0 + 0.25 + i * 0.16, 0.9, 0.14, 'triangle')); // arpège qui monte
    [880.0, 1046.5, 1318.5].forEach((f, i) => note(f, t0 + 1.35 + i * 0.12, 1.6, 0.08, 'triangle')); // petit éclat final
    [523.25, 659.25, 783.99].forEach((f) => note(f, t0 + 1.7, 1.8, 0.06, 'sine'));
  } catch { /* pas de son */ }
}
function pasBrief(i) {
  clearTimeout(B.t1); clearTimeout(B.t2);
  if (i >= B.steps.length) { S.ecran = 'recap'; rendu(); return; }
  B.pas = i; B.visible = false; rendu();
  B.t2 = setTimeout(() => { B.visible = true; const el = app.querySelector('.br-item'); if (el) el.classList.add('vu'); }, 60);
  const s = B.steps[i];
  if (son()) parler(s.text + (s.sub ? '. ' + s.sub : ''));
  B.t1 = setTimeout(() => pasBrief(i + 1), dureeBrief(i));
}
// Temps de lecture de chaque étape selon la longueur du texte (vue faible), environ 45 s en tout
function dureeBrief(i) {
  const st = B.steps[i] || {};
  return st.anime ? 6500 : 3500; // 08/11 : brief animé, environ 6 s puis Journée
}
function finBrief() { clearTimeout(B.t1); clearTimeout(B.t2); taire(); S.jourVu = 0; S.ecran = 'recap'; rendu(); }

/* ---------- actions du placard (4 s pour annuler) ---------- */
function partir(c, sens) {
  retires.add(c.cle);
  if (memeCarte(c, focusCle())) ecrireLoc('qg2_focus', null);
  clearTimeout(P.timer);
  if (P.toast && P.toast.commit) P.toast.commit(); // l'action précédente part tout de suite
  const resterAccueil = S.ecran === 'placard';
  const msg = sens === 'jamais' ? 'Retiré, il ne reviendra plus.' : sens === 'fait'
    ? (c.genre === 'relance' ? 'Fait. Revient dans 7 jours si rien ne bouge.' : c.genre === 'maintenant' ? 'Vu.' : c.genre === 'sanssuite' ? 'Dossier fini. Bravo !' : 'Sorti du placard.')
    : (c.genre === 'maintenant' ? 'Vu.' : tardDemain(c.cle) ? 'Remis à demain matin.' : 'Revient dans une heure.');
  const commit = () => { P.toast = null; enregistrer(c, sens); };
  P.toast = { msg, cle: c.cle, commit };
  P.timer = setTimeout(() => { const t = P.toast; if (t && t.cle === c.cle) { commit(); rendu(); } }, 4000);
  S.ecran = resterAccueil ? 'placard' : file().length ? 'carte' : 'vide';
  rendu();
  if (sens === 'fait' && (c.genre === 'sanssuite' || !placard().length)) fete(true);
  if (son() && S.ecran === 'carte') { const n = file()[0]; if (n) parler(n.titre + '. ' + n.pourquoi); }
}
function annuler() {
  if (!P.toast) return;
  clearTimeout(P.timer);
  retires.delete(P.toast.cle);
  P.toast = null;
  S.ecran = ['paquet', 'placard'].includes(S.ecran) ? S.ecran : 'carte'; // 17/11 : « Annuler » dans le paquet (accueil ou plein écran) remet la carte devant
  rendu();
}
function mailFini(m) {
  JV.noter('m', m.id, {}); // reste caché le temps qu'Outlook enlève le drapeau (sinon il revenait au rechargement)
  if (S.home && Array.isArray(S.home.enCours)) S.home.enCours = S.home.enCours.filter((x) => x.id !== m.id);
  const mc = lireLoc('qg2_mails', null); if (mc && Array.isArray(mc.liste)) ecrireLoc('qg2_mails', { ...mc, liste: mc.liste.filter((x) => x.id !== m.id) });
  api('/api/home?op=mailfini', { method: 'POST', body: { id: m.id, ids: m.ids || [m.id], de: m.de || '', sujet: m.sujet || '', recu: m.recu || '' } }).then(() => { JV.confirmer('m', m.id); diffuser(); }).catch((er) => { JV.oublier('m', m.id); if (er.message !== 'login') toast('Pas enregistré dans Outlook : ' + er.message, true); });
}
// 16/11 (flux Mails, étape 1 ; 22 h 15 : Outlook se range vite, la liste reste ici jusqu'à ce que Franck enlève la ligne)
// « Retirer » = la ligne sort de la liste ; « Plus tard » = tâche ; « Traité » (glissé à droite) = drapeau terminé.
function mailSort(m, op, corps, msgKo) {
  JV.noter('m', m.id, {});
  if (S.home && Array.isArray(S.home.enCours)) S.home.enCours = S.home.enCours.filter((x) => x.id !== m.id);
  const mc = lireLoc('qg2_mails', null); if (mc && Array.isArray(mc.liste)) ecrireLoc('qg2_mails', { ...mc, liste: mc.liste.filter((x) => x.id !== m.id) });
  return api('/api/home?op=' + op, { method: 'POST', body: { id: m.id, ...corps } }).then(() => { JV.confirmer('m', m.id); diffuser(); })
    .catch((er) => { JV.oublier('m', m.id); if (er.message !== 'login') toast(msgKo + er.message, true); charger({ home: true }); });
}
const mailGarde = (m, tache) => mailSort(m, 'mailgarde', tache ? { tache } : {}, 'Mail pas gardé dans Outlook : ');
// 10/11 (demande de Franck) : mails « À lire » (utiles, sans action, non lus, sans drapeau) — hors compteur
const aLire = () => (S.home && Array.isArray(S.home.aLire) ? S.home.aLire.filter((m) => !part(m.id)) : []);
function mailVu(m) {
  JV.noter('v', m.id, {});
  if (S.home && Array.isArray(S.home.aLire)) S.home.aLire = S.home.aLire.filter((x) => x.id !== m.id);
  api('/api/home?op=mailvu', { method: 'POST', body: { id: m.id } }).then(() => { JV.confirmer('v', m.id); diffuser(); })
    .catch((er) => { JV.oublier('v', m.id); erreurToast(er); charger({ home: true }); });
}
function mailDrapeau(m) {
  JV.noter('d', m.id, m);
  if (S.home) {
    if (Array.isArray(S.home.aLire)) S.home.aLire = S.home.aLire.filter((x) => x.id !== m.id);
    if (Array.isArray(S.home.enCours) && !S.home.enCours.some((x) => x.id === m.id)) S.home.enCours = [{ ...m, drapeau: true }, ...S.home.enCours];
  }
  pastille();
  api('/api/home?op=maildrapeau', { method: 'POST', body: { id: m.id, adresse: m.adresse || '', sujet: m.sujet || '' } }).then(() => { JV.confirmer('d', m.id); diffuser(); })
    .catch((er) => { JV.oublier('d', m.id); erreurToast(er); charger({ home: true }); });
}
function enregistrer(c, sens) {
  const demain = plusJours(auj(), 1);
  if (sens === 'tard' && c.genre !== 'maintenant' && pauseUneHeure(c.cle)) { setTimeout(() => retires.delete(c.cle), 1000); return; }
  if (c.genre === 'prep' || (c.genre === 'bientot' && sens !== 'fait')) {
    if (sens === 'tard') { const r = reportes(); r[c.cle] = demain; ecrireLoc('qg2_reporte', r); }
    else { const v = lireLoc('qg2_prep', {}); for (const k of Object.keys(v)) if (v[k] < plusJours(auj(), -3)) delete v[k]; v[c.cle] = auj(); ecrireLoc('qg2_prep', v); }
    setTimeout(() => retires.delete(c.cle), 8000);
    return;
  }
  if (c.genre === 'bientot') { modifier(c.src.id, { archived: true, faitLe: auj() }); setTimeout(() => retires.delete(c.cle), 8000); return; }
  // « Jamais » (04/11 22 h 48) : la carte ne revient plus, rien n'est supprimé
  if (sens === 'jamais') {
    if (c.genre === 'mailo') mailFini(c.src);
    else if (c.genre === 'maintenant') { const v = vus(); v.cles.push(c.cle); ecrireLoc('qg2_vus', v); }
    else if (c.genre === 'relance') agirRelance(c.src.id, 'clos').catch(erreurToast); else if (c.genre === 'mail') { journal(c.src.rowId, { statut: 'Traité' }); }
    else if (c.src && c.src.id) modifier(c.src.id, { archived: true });
    setTimeout(() => retires.delete(c.cle), 8000);
    return;
  }
  if (c.genre === 'mailo' && sens === 'fait') { mailFini(c.src); setTimeout(() => retires.delete(c.cle), 8000); return; }
  if (c.genre === 'maintenant') { const v = vus(); v.cles.push(c.cle); ecrireLoc('qg2_vus', v); return; }
  if (c.genre === 'lancer') {
    if (sens === 'fait') modifier(c.src.id, { projState: 'En cours' }, 'Dossier lancé.');
    else modifier(c.src.id, { date: { start: demain } });
    setTimeout(() => retires.delete(c.cle), 8000);
    return;
  }
  if (c.genre === 'sanssuite') {
    if (sens === 'fait') modifier(c.src.id, { archived: true }, 'Dossier fini.');
    else { const r = reportes(); r[c.cle] = demain; ecrireLoc('qg2_reporte', r); }
    setTimeout(() => retires.delete(c.cle), 8000);
    return;
  }
  if (c.genre === 'retard' || c.genre === 'jour' || c.genre === 'traine') {
    const x = c.src;
    if (sens === 'fait') modifier(x.id, { archived: true, faitLe: auj() });
    else modifier(x.id, { date: { start: demain + ((x.date && x.date.start) || '').slice(10) } });
    setTimeout(() => retires.delete(c.cle), 8000);
    return;
  }
  // 10/11 : relance remise à demain = écrit dans Notion (vu sur tous les appareils, plus seulement ce téléphone)
  if (sens === 'tard' && c.genre === 'relance') { agirRelance(c.src.id, 'tard', { prochaine: demain }).catch(erreurToast); retires.delete(c.cle); return; }
  if (sens === 'tard') { const r = reportes(); r[c.cle] = demain; ecrireLoc('qg2_reporte', r); retires.delete(c.cle); return; }
  if (c.genre === 'mail') {
    S.home.mails.liste = S.home.mails.liste.filter((m) => m.rowId !== c.src.rowId);
    pastille();
    journal(c.src.rowId, { statut: 'Traité' });
  } else if (c.genre === 'relance') {
    // 05/11 15 h 16 : échéance glissée à droite = action faite -> repart à 7 jours, revient si rien ne bouge
    agirRelance(c.src.id, 'relance').catch(erreurToast);
  }
  retires.delete(c.cle);
}

/* ---------- écrans ---------- */
const IC = {
  ret: '<svg width="16" height="26" viewBox="0 0 12 20" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2L2 10l8 8"/></svg>',
  hp: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
 micro: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
  ok: '<svg width="70" height="70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
};
const dateLongue = () => { const d = new Date(); return JOURS_LONG[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS_LONG[d.getMonth()]; };

function texteCoach() {
  const v2 = coachV2(); if (v2) return v2;
  if (S.ecran === 'carte') { const c = file()[0]; if (c && c.genre === 'mail' && S.repOk === c.src.rowId) return 'Ta réponse est dans Outlook. Envoie-la, puis glisse la carte à droite.'; return c ? c.coach : ''; }
  const cs = placard();
  const pr = aHeureFixe().find((x) => new Date(x.date.start).getTime() > Date.now());
  const prTxt = pr ? ' Prochain rendez-vous :' + fmtHeure(heureDe(pr)) + ', ' + pr.title + '.' : '';
  if (S.ecran === 'vide') return 'Tout est réglé.' + (prTxt || ' Rien d’autre au programme aujourd’hui.');
  if (!cs.length) return 'Placard vide.' + prTxt;
  const nm = cs.filter((c) => c.genre === 'mail').length, nr = cs.filter((c) => c.genre === 'retard').length;
  return cs.length + ' chose' + (cs.length > 1 ? 's' : '') + ' à régler' + (nr ? ', dont ' + nr + ' en retard' : nm ? ', dont ' + nm + ' mail' + (nm > 1 ? 's' : '') : '') + '.' + prTxt;
}

// 04/11 : sur l'accueil, la bande du coach devient un fil d'infos qui tourne en boucle :
// l'état du placard, le dernier passage des mails, puis chaque mail important pas traité (vrai document joint), touchable -> appli Mail
// Rendez-vous vivants (décision du 04/11 22 h 32) : le coach prévient avant (« à préparer ? »), au moment même, puis demande après (« à noter ? »)
const lienClaudeQ = (q) => CLAUDE_NEW + '?q=' + encodeURIComponent(q.slice(0, 600));
function coachRdv() {
  const now = Date.now(), out = [];
  for (const x of aHeureFixe().filter((y) => y.type === 'Agenda' && !sansHeure(y))) {
    const d = new Date(x.date.start).getTime(); if (isNaN(d)) continue;
    const fin = x.date.end && x.date.end.length > 10 ? new Date(x.date.end).getTime() : d + 30 * 60000;
    const mn = Math.round((d - now) / 60000), h = fmtHeure(heureDe(x)).trim(), t = court(x.title, 60);
    if (mn > 0 && mn <= 90) out.push({ rdv: 'avant', t: (mn >= 60 ? 'Dans 1 h' : 'Dans ' + mn + ' min') + ' : ' + t + '. Quelque chose à préparer ? Touche ici, on regarde ensemble.',
      href: lienClaudeQ(`J'ai un rendez-vous à ${h} : « ${x.title} ». Regarde dans mes mails, mon agenda, Notion et le journal Mon QG ce qui le concerne, et dis-moi en 3 points max ce que je dois préparer ou ne pas oublier.`) });
    else if (d <= now && fin > now) out.push({ rdv: 'pendant', t: 'C’est maintenant : ' + t + '. Bon rendez-vous !' });
    else if (fin <= now && now - fin < 3 * 3600000 && !vus().cles.includes('apres:' + x.id)) out.push({ rdv: 'apres', t: t + ' : c’est fini. Quelque chose à noter ou à faire ? Touche ici et dis-le-moi.',
      href: lienClaudeQ(`Je sors du rendez-vous « ${x.title} » (${h}). Voici ce qu'il faut retenir : `) });
  }
  return out;
}
function filCoach() {
  const fil = [...coachRdv(), { t: texteCoach() }];
  const rt = (S.home && S.home.routines) || {};
  const tri = Object.keys(rt).filter((k) => /mail/i.test(k) && rt[k].resume && !rt[k].masquee).map((k) => rt[k]).sort((a, b) => String(b.dernier || '').localeCompare(String(a.dernier || '')))[0];
  if (tri) {
    const h = tri.dernier && tri.dernier.length > 10 ? new Date(tri.dernier).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '';
    fil.push({ t: 'Mails' + (h ? ' (' + h + ')' : '') + ' : ' + court(tri.resume.replace(/\s+/g, ' '), 150) });
  }
  const imp = (S.home && S.home.importants) || [];
  imp.forEach((m) => fil.push({
    t: '📎 ' + court(m.de, 28) + ' · ' + court(m.doc || m.sujet, 60) + (m.recu && jourIso(new Date(m.recu)) === auj() ? ', ' + new Date(m.recu).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '') + '. Pas encore traité.',
    href: m.msgid && IOS ? 'message://' + encodeURIComponent(m.msgid) : (pcMail(m.lien) || '')
  }));
  return fil.filter((x) => x.t);
}
const FIL = { i: 0, timer: null };
function coachCourant() { const f = filCoach(); return f[FIL.i % f.length] || { t: '' }; }
function tournerFil() {
  clearInterval(FIL.timer);
  FIL.timer = setInterval(() => {
    if (S.ecran !== 'placard' || (!coachRdv().length && S.home && S.home.coach && S.home.coach[0]) || document.body.classList.contains('parle') || document.querySelector('.pl-coach.ecrit')) return;
    const f = filCoach(); if (f.length < 2) return;
    FIL.i = (FIL.i + 1) % f.length;
    const el = document.querySelector('.pl-coach .phr'); if (!el) return;
    const x = f[FIL.i];
    el.outerHTML = x.href ? `<a class="phr lien" href="${esc(x.href)}"${x.href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${esc(x.t)}</a>` : `<div class="phr">${esc(x.t)}</div>`;
    const pt = document.querySelector('.pl-coach .fil'); if (pt) pt.textContent = (FIL.i + 1) + '/' + f.length;
    animerCoach();
  }, 9000);
}

function bandeCoach() {
  if (S.ecran === 'placard') return ''; // 05/11 : bulle d'infos dans l'accueil
  if (COACH_SEUL && S.ecran !== 'carte') return ''; // 16/11 23 h 45 : plus de « N choses à régler » en bas (doublon de l'anneau)
  const q0 = S.ecran === 'placard' && S.home && S.home.coach && S.home.coach[0];
  const q = q0 && (q0.dossier || !coachRdv().length) ? q0 : null; // 12/11 : les questions sur les sujets passent même avant un rendez-vous // un rendez-vous passe avant les questions du coach
  if (S.ecran === 'placard' && !q) {
    const f = filCoach(), x = f[FIL.i % f.length] || { t: '' };
    if (!x.t) return '';
    const phr = x.href ? `<a class="phr lien" href="${esc(x.href)}"${x.href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${esc(x.t)}</a>` : `<div class="phr">${esc(x.t)}</div>`;
    return `<section class="pl-coach libre fil-coach" aria-label="Le coach"><span class="av" aria-hidden="true">${ICO.coach}</span><div class="txt"><div class="lab">LE COACH<span class="pts"><i></i><i></i><i></i></span>${f.length > 1 ? `<span class="fil">${(FIL.i % f.length) + 1}/${f.length}</span>` : ''}</div>${phr}</div>
    <button class="hp" data-act="pl:lire" aria-label="Lire à voix haute">${IC.hp}</button></section>`;
  }
  const t = q ? q.texte : texteCoach();
  if (!t) return '';
  const libre = ['tri', 'tridate', 'cartedate', 'triask', 'attends', 'dossiers', 'idee', 'vide', 'trizero', 'recap', 'placard', 'tard', 'mails', 'carte', 'mailentier'].includes(S.ecran); // ne cache jamais les boutons : le coach vient après
  return `<section class="pl-coach${libre ? ' libre' : ''}" aria-label="Le coach"><span class="av" aria-hidden="true">${ICO.coach}</span><div class="txt"><div class="lab">LE COACH<span class="pts"><i></i><i></i><i></i></span></div><div class="phr">${esc(t)}</div>
    ${q ? `<div class="on"><button data-act="coach:Oui">Oui</button><button data-act="coach:Non">Non</button>${q.dossier ? '<button data-act="coach:Autre">Autre chose</button>' : ''}</div>` : ''}</div>
    <button class="hp" data-act="pl:lire" aria-label="Lire à voix haute">${IC.hp}</button></section>`;
}

// Accueil (décision du 04/11 22 h 48) : en haut, la photo de où j'en suis (mails, tâches, relances, en direct) ;
// en bas, la carte à régler maintenant : elle revient tant que ce n'est pas fait, sauf « Plus tard » ou « Jamais »
// 10/11 : une fiche glissée (n'importe quelle carte : t:, b:, pt:, r:, pr:…) ne compte plus nulle part pendant les 4 s d'« Annuler »
const part = (id) => { for (const k of retires) if (k.slice(k.indexOf(':') + 1) === id) return true; return false; };
function photo() {
  const a = auj(), ec = enCours(), r = relances();
  const ts = taches().filter((x) => !x.archived && jourDe(x) && jourDe(x) <= a);
  const rp = reportes(); // 05/11 : mail glissé (vu ou plus tard) = sort du compteur
  const mails = Array.isArray(ec) ? ec.filter((m) => !part(m.id)) : ec; // 05/11 : seul « traité » le sort
  // 05/11 14 h 21 : le compteur Relances ne compte que les relances à faire aujourd'hui (ou en retard) et pas encore glissées
  const dues = (r.dues || []).filter((x) => !part(x.id) && !enPause('r:' + x.id) && !(rp['r:' + x.id] > a));
  return { mails, taches: ts.filter((x) => !part(x.id) && !enPause('pt:' + x.id) && !enPause('t:' + x.id) && !tachePause(x)), dues, attente: (r.toutes || []).length };
}
// Accueil (décisions du 05/11) : en haut tes 3 priorités du jour (cartes à glisser : droite = réglé, gauche = plus tard),
// puis la bulle d'infos du coach, les 3 compteurs (Mails, Tâches, Relances) qui tournent comme une horloge à volets quand un chiffre baisse,
// la jauge, les rendez-vous du jour et tes 2 objectifs. Rien n'est caché : si Outlook ne répond pas, c'est écrit.
function ecranPlacard() {
  const ph = photo(), mt = cartesMaintenant(), pr = priorites(), top = pr.slice(0, 3), reste = pr.slice(3);
  const mc = mailsConnus();
  // 17/11 0 h 30 (« ok go » de Franck) : une question URGENTE de Claude (titre commençant par « ⚡ ») passe devant les autres,
  // monte juste sous l'anneau et clignote ; les autres questions attendent le bilan du soir
  const estUrgent = (q) => /^⚡/.test(String((q && q.texte) || ''));
  if (S.home && Array.isArray(S.home.coach)) S.home.coach.sort((a, b) => (estUrgent(b) ? 1 : 0) - (estUrgent(a) ? 1 : 0));
  const urgente = !!(S.home && S.home.coach && estUrgent(S.home.coach[0]));
  // 16/11 23 h 30 (demande de Franck : une appli ludique, envie d'y aller) : en tête, l'anneau de la journée (objectif 100 %)
  let h = `<div class="pl-ecran accueil-fit ph${S.entreeFaite ? '' : ' entree'}">${heroJour()}`;
  if (urgente) h += `<section class="ac-bloc urgent"><div class="ph-sep"><span><span class="ac-t">⚡ Claude a besoin de toi</span></span></div>${bulleInfos()}</section>`;
  if (S.erreur) h += `<div class="pl-err">${esc(S.erreur)}</div>`;
  // 16/11 23 h 30 (décision de Franck) : l'accueil = 3 blocs dans cet ordre (voir blocAccueil) ; plus de compteurs ni de cartes priorités
  void top; void reste;
  if (mt.length) h += `<button class="pl-maint${new Date(mt[0].src.date.start).getTime() <= Date.now() ? ' live' : ''}" data-act="pl:voir:${esc(mt[0].cle)}"><span class="e">${esc(mt[0].etiquette)}</span><span class="t">${esc(mt[0].titre)}</span></button>`;
  // 0) 16/11 23 h 15 (décision de Franck) : les rendez-vous des prochaines 24 h, en tête (la veille au soir pour un rendez-vous
  //    du matin) ; à moins de 3 h la ligne passe en rouge et clignote. Puis UNE seule priorité, la plus importante.
  // 18/11 (« ça surcharge l'interface ») : le rendez-vous déjà dans la carte rouge « Maintenant » sort de la liste
  const enHaut = mt.length ? mt[0].src : null;
  const memeRdv = (x, y) => x.id === y.id || ((x.title || '').trim().toLowerCase() === (y.title || '').trim().toLowerCase() && heureDe(x) === heureDe(y));
  const rv = rdvsProches().filter((x) => !enHaut || !memeRdv(x, enHaut));
  // 17/11 (Franck : « bloquer la hauteur maximum » des rendez-vous) : 2 rendez-vous au plus sur l'accueil (les plus proches),
  // le reste derrière « Voir les N autres rendez-vous » qui les déplie sur place (la Journée ne montre pas ceux de demain)
  const nrv = S.rdvTous ? rv.length : 2;
  if (rv.length) h += `<section class="ac-bloc"><div class="ph-sep"><span><span class="ac-t">🕒 Rendez-vous</span></span></div><div class="ph-liste">${rv.slice(0, nrv).map(ligneRdv).join('')}</div>${rv.length > 2 ? `<button class="ac-voir" data-act="pl:rdvtous">${S.rdvTous ? 'Replier' : `Voir ${rv.length - 2 > 1 ? 'les ' + (rv.length - 2) + ' autres rendez-vous' : 'l’autre rendez-vous'}`}</button>` : ''}</section>`;
  // 17/11 16 h (Franck : « trop d'info, indigeste ») : plus de débrief ni de « Ta priorité » sur l'accueil ; le débrief des
  // rendez-vous passe au bilan du soir, la priorité = la carte du dessus du paquet (même ordre que la liste des tâches)
  // 16/11 23 h 45 : le Coach, une question de suivi à la fois (Oui / Non / Autre chose) ; rien à demander = pas de bloc
  const qc = bulleInfos();
  // 17/11 0 h 15 (demande de Franck : il ne répond qu'à la voix) : « Séance questions » = Claude, en mode vocal, lui pose
  // toutes les questions du jour une par une et met les fiches à jour après chaque réponse (une fois par jour suffit)
  // 17/11 0 h 20 (Franck) : le soir, ce rendez-vous devient le BILAN DU SOIR à l'oral : questions, observations pour mieux le
  // connaître ou mieux connaître un dossier, rappels importants pour demain, remarques ; en journée, seulement s'il y a des questions
  const nq = (S.home && S.home.coach || []).length;
  const soir = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(new Date())) >= 18;
  const seance = soir ? `<a class="pl-btn seance" href="${esc(lienClaudeQ(msgClaude('Bilan du soir à l’oral') + 'Appelle lire_en_premier, puis, UNE CHOSE À LA FOIS, à l’oral et très court : comment se sont passés mes rendez-vous du jour (ma_journee), les questions du Coach et des fiches dues (⚠), tes observations pour mieux me connaître ou mieux connaître un dossier, ce qu’il ne faut pas oublier demain, tes remarques. Après chaque réponse : fiche (maj_dossier), tâche, Journal. À la fin : noter_bilan et 2 phrases sur demain. Je réponds à la voix.'))}"${EXT()}>🎙️ Bilan du soir avec Claude</a><p class="pl-aide">Ouvre Claude, envoie le message, puis passe en mode vocal.</p>`
    : nq ? `<a class="pl-btn seance" href="${esc(lienClaudeQ(msgClaude('Séance questions du Coach') + 'Appelle lire_en_premier, puis pose-moi UNE PAR UNE, à l’oral et très court, toutes les questions du Coach du jour et celles des fiches dont le point est dû (⚠). Après chaque réponse : mets à jour la fiche (maj_dossier), coche ou crée la tâche, note la décision au Journal, puis question suivante. À la fin, dis-moi en 2 phrases ce qui a changé. Je réponds à la voix.'))}"${EXT()}>🎙️ Séance questions avec Claude</a><p class="pl-aide">Ouvre Claude, envoie le message, puis passe en mode vocal : il te pose les questions une par une.</p>` : '';
  if (soir && seance) h += `<section class="ac-bloc"><div class="ph-sep"><span><span class="ac-t">🌙 Ton bilan du soir</span></span></div>${seance}</section>`;
  // 17/11 16 h : en journée, la question du Coach seule (sans titre ni mode d'emploi) ; la séance à la voix devient un lien en bas
  if (qc && !urgente) h += `<section class="ac-bloc">${qc}</section>`;
  // 17/11 16 h (Franck : « trop d'info, indigeste » ; « un côté c'est fait, l'autre ça reste et ça revient jusqu'à zéro ») :
  // le cœur de l'accueil = le paquet du jour, UNE carte à swiper. Remplace « Ta priorité », « Ensuite » et les 3 gros boutons.
  const k = paquetCompte();
  h += `<section class="ac-bloc pq-accueil"><div class="ph-sep"><span><span class="ac-t">🃏 À faire</span></span></div>${k.l.length ? paquetPoints(k) + paquetCarte(k.l, k) + paquetBoutons(k.l[0]) : paquetFin(k)}</section>`;
  // Le reste en une ligne de petits liens, un point quand il y a du nouveau ; Outlook n'est signalé que s'il ne répond pas
  const ec = echeancesTriees(ph.dues), inf = aLire(), pt = (b) => (b ? ' <i class="pq-neuf" aria-label="du nouveau"></i>' : '');
  if (!mc.frais) h += `<div class="ph-maj alerte">${mc.t ? '⚠︎ Outlook ne répond pas · dernière lecture ' + ilYa(mc.t) : enCours() === undefined ? 'Je lis ta boîte Outlook…' : '⚠︎ Outlook ne répond pas pour le moment'}</div>`;
  if (badgeAProposer()) h += `<button class="pl-maint" data-act="pl:badge"><span class="e">ICÔNE</span><span class="t">Afficher le chiffre de ce qui reste à faire sur l'icône</span></button>`;
  h += `<div class="pl-liens"><button data-act="pl:photo:taches">Liste</button><button data-act="pl:photo:relances">Échéances${pt(ec.length)}</button><button data-act="pl:photo:alire">Mails${pt(inf.length)}</button>${!soir && nq ? `<a href="${esc(lienClaudeQ(msgClaude('Séance questions du Coach') + 'Appelle lire_en_premier, puis pose-moi UNE PAR UNE, à l’oral et très court, toutes les questions du Coach du jour et celles des fiches dont le point est dû (⚠). Après chaque réponse : mets à jour la fiche (maj_dossier), coche ou crée la tâche, note la décision au Journal (regle_coach), puis question suivante. À la fin, dis-moi en 2 phrases ce qui a changé. Je réponds à la voix.'))}"${EXT()}>🎙️ Questions</a>` : ''}${placard(true).length ? `<button data-act="pl:tardvoir">Plus tard</button>` : ''}${idees().length ? `<button data-act="v2:idees">Idées</button>` : ''}</div></div>`;
  setTimeout(retenirCompteurs, 0);
  setTimeout(animerAnneau, 40);
  S.entreeFaite = true;
  return h;
}

/* ---------- 16/11 23 h 30 : l'en-tête ludique (anneau de la journée, série, fête à 100 %) et le débrief des rendez-vous ---------- */
function heroJour() {
  const { fj, tj, pj, rdvj, passe } = jaugeDetail();
  const hp = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(new Date()));
  const salut = hp < 5 ? 'Bonne nuit' : hp < 12 ? 'Bonjour' : hp < 18 ? 'Bon après-midi' : 'Bonsoir';
  // 16/11 23 h 35 (Franck : « 27 quoi ? ») : on dit ce qui reste, avec les mots (tâches, échéances, rendez-vous)
  // 16/11 23 h 45 (Franck) : ma journée = tâches à faire + mails à répondre (tâches ✉️) + rendez-vous + habitudes (+ échéances)
  // 17/11 : mêmes listes que l'anneau (jaugeDetail), même règle « mail » (estMail) : la phrase et l'anneau disent toujours la même chose
  // 17/11 1 h 15 (Franck : « le minimum de chiffres, juste ce qu'il faut ») : UN seul chiffre, dans l'anneau = ce qui reste à faire
  // aujourd'hui (le même que l'icône et que la Journée) ; la phrase est en mots : le prochain rendez-vous ou un encouragement.
  const reste = tj - fj;
  const prochain = rdvj.filter((x) => !passe(x))[0];
  const msg = !tj ? 'Rien de prévu aujourd’hui : profite !' : pj >= 100 ? 'Journée parfaite. Bravo !'
    : prochain && !rdvsProches().length ? `Prochain rendez-vous : ${court(prochain.title, 40)} à ${fmtHeure(heureDe(prochain)).trim()}.` // 17/11 16 h : pas en double avec le bloc Rendez-vous
    : pj >= 75 ? 'Tu y es presque, encore un effort !' : pj >= 50 ? 'Plus de la moitié, continue !' : fj ? 'Bien lancé, continue !' : 'C’est parti !';
  const R = 46, C = 2 * Math.PI * R, avant = lireLoc('qg2_pct', null);
  const off = C * (1 - Math.min(pj, 100) / 100), offAvant = C * (1 - Math.min(avant == null ? pj : avant.p, 100) / 100);
  const serie = S.home && S.home.bilan && S.home.bilan.affilee;
  return `<section class="hero${pj >= 100 ? ' parfait' : ''}"><div class="hero-txt"><div class="hero-salut">${salut} Franck ${pj >= 100 ? '🏆' : '👋'}</div><div class="hero-date">${dateLongue()}</div><div class="hero-msg">${esc(msg)}</div>${serie ? `<div class="hero-serie">🔥 ${serie} jour${serie > 1 ? 's' : ''} d’affilée</div>` : ''}</div>
    <button class="hero-anneau" data-act="v2:journee" aria-label="${reste} à faire aujourd'hui, voir le détail"><svg viewBox="0 0 110 110" aria-hidden="true"><circle class="fond" cx="55" cy="55" r="${R}"/><circle class="plein" cx="55" cy="55" r="${R}" style="stroke-dasharray:${C.toFixed(1)};stroke-dashoffset:${offAvant.toFixed(1)}" data-off="${off.toFixed(1)}"/></svg><span class="pct">${reste || '🏆'}</span><span class="sur">${reste ? 'à faire' : 'bouclée'}</span></button></section>`;
}
function animerAnneau() {
  const c = document.querySelector('.hero-anneau .plein');
  if (c) c.style.strokeDashoffset = c.dataset.off;
  const { pj, tj } = jaugeDetail(), avant = lireLoc('qg2_pct', null), a = auj();
  ecrireLoc('qg2_pct', { p: pj, j: a });
  // 100 % atteint aujourd'hui (une fois par jour) : feu d'artifice
  if (tj && pj >= 100 && avant && avant.j === a && avant.p < 100 && lireLoc('qg2_parfait', '') !== a) { ecrireLoc('qg2_parfait', a); fete(true); toast('100 % ! Journée parfaite 🏆'); }
}
// Rendez-vous finis depuis moins de 12 h et pas encore racontés
function rdvsARaconter() {
  const now = Date.now(), faits = lireLoc('qg2_debrief', []);
  return S.items.filter((x) => !x.archived && x.type === 'Agenda' && x.date && x.date.start && x.date.start.length > 10 && !faits.includes(x.id))
    .filter((x) => { const d = new Date(x.date.start).getTime(); const fin = x.date.end && x.date.end.length > 10 ? new Date(x.date.end).getTime() : d + 30 * 60000; return fin <= now && now - fin < 12 * 3600000; })
    .filter((x, i, l) => l.findIndex((y) => (y.title || '').trim().toLowerCase() === (x.title || '').trim().toLowerCase()) === i);
}
function ligneDebrief(x) {
  const heure = fmtHeure(heureDe(x)).trim();
  const q = msgClaude(`Débrief : ${x.title}`) + `Je sors du rendez-vous « ${x.title} » (${heure}). Quand je t'ai raconté : note le résumé au Journal Mon QG (noter_journal, type Activité, titre « Débrief : … »), mets à jour la fiche du sujet lié (maj_dossier) et crée les tâches de suite s'il y en a.\nVoici comment ça s'est passé : `;
  return `<div class="mf-l"><div class="ph-l debrief"><b>${esc(x.title)}</b><span>Terminé à ${esc(x.date.end && x.date.end.length > 10 ? fmtHeure(new Date(x.date.end).toTimeString().slice(0, 5)).trim() : heure)} · raconte-le en 2 phrases, je garde tout</span></div>
    <div class="mf-act"><a class="mf-b vif" href="${esc(lienClaudeQ(q))}"${EXT()}>🗣️ Raconter</a><button class="mf-b" data-act="pl:debrief:${esc(x.id)}">Rien à dire</button></div></div>`;
}

/* ---------- 05/11 : priorités, compteurs, bulle d'infos, objectifs ---------- */
const ilYa = (iso) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return isNaN(m) ? '' : m < 1 ? 'à l’instant' : m < 60 ? 'il y a ' + m + ' min' : m < 24 * 60 ? 'il y a ' + Math.round(m / 60) + ' h' : 'il y a ' + Math.round(m / 1440) + ' j'; };
// Mails : la dernière lecture réussie d'Outlook est gardée sur le téléphone. Si Outlook ne répond pas, on garde cette liste
// (marquée « pas à jour ») au lieu d'afficher 0 : c'était le bug du 04/11 (mail de Cesare caché, « tout est réglé » affiché)
function mailsConnus() {
  const ec = enCours();
  if (Array.isArray(ec)) {
    const t = (S.home && S.home.enCoursLu) || (S.home && S.home.luA) || new Date().toISOString();
    const m = lireLoc('qg2_mails', null);
    if (!m || m.t !== t || m.liste.length !== ec.length) ecrireLoc('qg2_mails', { liste: ec, t });
    return { liste: ec, t, frais: true };
  }
  const m = lireLoc('qg2_mails', null);
  return m && Array.isArray(m.liste) ? { liste: m.liste, t: m.t, frais: false } : { liste: null, t: null, frais: false };
}
// Importance d'une carte : ce qui coûte cher si ce n'est pas fait aujourd'hui passe devant
function poids(c) {
  const s = c.src || {};
  switch (c.genre) {
    case 'retard': return 96 + Math.min(4, joursDepuis(jourDe(s) || auj()));
    case 'traine': return 92;
    case 'jour': return s.case === 1 ? 86 : s.case === 2 ? 60 : s.case === 3 ? 52 : s.case === 4 ? 30 : 56;
    case 'mailo': return (s.drapeau ? 80 : 58) + Math.min(6, s.recu ? joursDepuis(s.recu) : 0);
    case 'prep': return 76;
    case 'bientot': return 74;
    case 'relance': return 64 + Math.min(8, s.prochaine_relance ? joursDepuis(s.prochaine_relance) : 0);
    case 'lancer': return 44;
    case 'sanssuite': return 24;
    default: return 40;
  }
}
// La veille d'un rendez-vous : « Préparer le RDV » (décision du 05/11), avec la fiche du dossier
function cartesPrep() {
  const dm = plusJours(auj(), 1), r = reportes(), v = lireLoc('qg2_prep', {});
  return S.items.filter((x) => x.type === 'Agenda' && !x.archived && jourDe(x) === dm)
    .filter((x, i, l) => l.findIndex((y) => (y.title || '').trim().toLowerCase() === (x.title || '').trim().toLowerCase()) === i)
    .map((x) => {
      const dos = x.parent ? S.items.find((y) => y.id === x.parent) : null;
      return {
        cle: 'p:' + x.id, genre: 'prep', src: x, etiquette: 'Demain' + (heureDe(x) ? ' ·' + fmtHeure(heureDe(x)) : ''), coul: '#7A1F3D',
        titre: 'Préparer : ' + x.title, pourquoi: 'Rendez-vous demain' + (heureDe(x) ? ' à' + fmtHeure(heureDe(x)) : '') + (dos ? ' · dossier ' + dos.title : '') + '.',
        ouvrir: dos ? (dos.url || notionUrl(dos.id)) : (x.url || (x.source === 'outlook' ? '' : notionUrl(x.id)))
      };
    }).filter((c) => !v[c.cle] && !retires.has(c.cle) && !r[c.cle]);
}
// Échéance demain : une tâche urgente ou « avant le… » prévue demain remonte dès aujourd'hui
function cartesBientot() {
  const dm = plusJours(auj(), 1), r = reportes();
  return taches().filter((x) => !x.archived && jourDe(x) === dm && (x.case === 1 || /\b(avant|limite|dernier d[ée]lai|[ée]ch[ée]ance)\b/i.test(x.title)))
    .map((x) => ({ ...carteTache(x, 'jour'), cle: 'b:' + x.id, genre: 'bientot', etiquette: 'Pour demain', coul: '#B45309', pourquoi: 'Échéance demain : mieux vaut le faire aujourd’hui.' }))
    .filter((c) => !retires.has(c.cle) && !r[c.cle] && !enPause(c.cle));
}
function priorites() {
  const l = [...placard(), ...cartesPrep(), ...cartesBientot()].sort((a, b) => poids(b) - poids(a));
  const f = focusCle(), i = f ? l.findIndex((c) => memeCarte(c, f)) : -1;
  if (i > 0) l.unshift(l.splice(i, 1)[0]); // la carte partie vers Outlook ou Claude revient en tête
  return l;
}
const trouverCarte = (cle) => [...cartesMaintenant(), ...priorites()].find((c) => c.cle === cle);
// Boutons (décision du 05/11) : carte mail = Mail + Claude ; toute autre carte = Claude ; le reste se fait en glissant
function lienClaudeCarte(c) {
  const s = c.src || {}, retour = `\n↩ ${lienRetour(c.cle)}`;
  if (c.genre === 'prep') return lienClaudeQ(`Prépare mon rendez-vous de demain${heureDe(s) ? ' à' + fmtHeure(heureDe(s)) : ''} : « ${s.title} ».${c.ouvrir ? ' Fiche : ' + c.ouvrir + '.' : ''} Regarde mes mails, Notion et le journal Mon QG, puis donne-moi en 5 points max : ce qui a été dit, ce que je veux obtenir, les points à ne pas oublier.` + retour);
  return lienClaudeQ(msgClaude(c.titre, c.cle, /^t:/.test(c.cle) && s.detail ? s.detail : ''));
}
function boutonsCarte(c) {
  if (c.genre === 'mailo') return boutonOutlook(c).replace('Voir le mail', 'Ouvrir le mail'); // 08/11 : plus de bouton Claude sur un mail
  if (c.genre === 'relance') return boutonClaude(c);
  return `<a class="pl-btn bleu" href="${esc(lienClaudeCarte(c))}"${IOS ? '' : ' target="_blank" rel="noopener"'}>Claude</a>`;
}
function cartePriorite(c, i) {
  const nb = c.src && c.src.noublie;
  return `<article class="pl-carte pr-carte" data-cle="${esc(c.cle)}">
      <span class="pl-tampon fait">RÉGLÉ</span><span class="pl-tampon tard">PLUS TARD</span>
      <div class="pr-haut">${i > 0 ? `<span class="pr-num">${i + 1}</span>` : ''}<span class="pl-etq" style="color:${c.coul};background:${c.coul}17">${esc(c.etiquette)}</span></div>
      <h2>${esc(court(c.titre, 70))}</h2>
      ${c.pourquoi ? `<p class="pq">${esc(court(c.pourquoi, 170))}</p>` : ''}
      ${nb ? `<p class="pr-noublie">N’oublie pas : ${esc(court(nb, 100))}</p>` : ''}
      ${ligneFil(c)}
      <div class="pr-btns">${boutonsCarte(c)}</div>
    </article>`;
}
// Compteurs façon horloge à volets : quand un chiffre baisse, l'ancien bascule et laisse place au nouveau (une fois)
function compteur(cle, nb, lab, sous, alerte, vieux) {
  const prec = lireLoc('qg2_cpt', {})[cle];
  const baisse = typeof prec === 'number' && typeof nb === 'number' && nb < prec;
  return `<button class="ph-t${alerte ? ' alerte' : ''}${vieux ? ' vieux' : ''}" data-act="pl:photo:${cle}"><span class="volet${baisse ? ' tourne' : ''}">${baisse ? `<b class="av" aria-hidden="true">${prec}</b>` : ''}<b class="nv">${nb}</b></span><span class="l">${lab}</span><span class="s">${esc(sous)}</span></button>`;
}
function retenirCompteurs() {
  const ph = photo(), mc = mailsConnus(), c = lireLoc('qg2_cpt', {});
  if (mc.liste) c.mails = mc.liste.length;
  if (S.items.length) c.taches = ph.taches.length;
  c.relances = ph.dues.length;
  ecrireLoc('qg2_cpt', c);
}
// Bulle d'infos du coach (décision du 05/11) : seulement ce qui est à savoir, une info à la fois, pastille « Nouveau »,
// elle reste jusqu'à ce que tu la touches ; plus rien de nouveau = une petite ligne
// 16/11 23 h 45 (décision de Franck) : le Coach n'a plus qu'un rôle, les questions de suivi (Oui / Non / Autre chose) ;
// le reste faisait doublon (journal des mails, rendez-vous, anneau, journal de Claude dans « Journée »)
const COACH_SEUL = true;
function infos() {
  const out = [];
  const q = S.home && S.home.coach && S.home.coach[0];
  if (q) out.push({ k: 'q:' + q.rowId, t: q.texte, q });
  if (COACH_SEUL) return out;
  coachRdv().forEach((x) => out.push({ k: 'rdv:' + x.rdv + ':' + x.t.slice(0, 50), t: x.t, href: x.href }));
  const veille = plusJours(auj(), -1);
  ((S.home && S.home.activite) || []).filter((a) => a.texte && a.quand && jourIso(new Date(a.quand)) >= veille).slice(0, 6)
    .forEach((a) => out.push({ k: 'a:' + a.quand + ':' + a.texte.slice(0, 50), t: a.texte }));
  const rt = (S.home && S.home.routines) || {};
  const tri = Object.keys(rt).filter((k) => /mail/i.test(k) && rt[k].resume && !rt[k].masquee).map((k) => rt[k]).sort((a, b) => String(b.dernier || '').localeCompare(String(a.dernier || '')))[0];
  if (tri && tri.dernier) out.push({ k: 'tri:' + tri.dernier, t: 'Mails' + (tri.dernier.length > 10 ? ' (' + new Date(tri.dernier).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') + ')' : '') + ' : ' + court(tri.resume.replace(/\s+/g, ' '), 150) });
  // 05/11 19 h 14 : mails qui ne demandent rien (phrase de l'IA), en simple info
  ((S.home && S.home.mailsInfo) || []).forEach((m) => out.push({ k: 'mi:' + m.id, t: '✉︎ ' + m.resume, href: lienMail(m) }));
  ((S.home && S.home.importants) || []).forEach((m) => out.push({ k: 'imp:' + (m.msgid || m.sujet), t: '📎 ' + court(m.de, 28) + ' · ' + court(m.doc || m.sujet, 60) + '. Pas encore traité.', href: lienMail(m) }));
  return out;
}
const infosVues = () => lireLoc('qg2_infos', []);
function bulleInfos() {
  const tout = infos(), vues = new Set(infosVues()), neuves = tout.filter((x) => x.q || !vues.has(x.k));
  if (COACH_SEUL && !neuves.length) return ''; // rien à demander : le bloc disparaît
  if (!neuves.length) {
    const tri = tout.find((x) => x.k.startsWith('tri:'));
    return `<section class="bulle mini" aria-label="Le coach"><span class="av" aria-hidden="true">${ICO.coach}</span><span class="t">Rien de nouveau${tri ? ' · ' + esc(court(tri.t, 70)) : ''}</span></section>`;
  }
  const x = neuves[0];
  const txt = x.href ? `<a class="phr lien" href="${esc(x.href)}"${/^https?:/.test(x.href) ? ' target="_blank" rel="noopener"' : ''} data-info="${esc(x.k)}">${esc(x.t)}</a>` : `<div class="phr">${esc(x.t)}</div>`;
  return `<section class="bulle" aria-label="Le coach"><span class="av" aria-hidden="true">${ICO.coach}</span><div class="txt"><div class="lab"><span class="neuf">Nouveau</span>${neuves.length > 1 ? `<span class="fil">1/${neuves.length}</span>` : ''}</div>${txt}
    ${x.q ? `<div class="on"><button data-act="coach:Oui">Oui</button><button data-act="coach:Non">Non</button>${x.q.dossier ? '<button data-act="coach:Clos">Plus d’actualité</button>' : ''}</div>` : `<button class="vu" data-act="pl:info:${esc(x.k)}">${neuves.length > 1 ? 'Suivante ›' : 'Vu'}</button>`}</div>
    <button class="hp" data-act="pl:lire" aria-label="Lire à voix haute">${IC.hp}</button></section>`;
}
function infoVue(k) { const v = infosVues().filter((x) => x !== k); v.push(k); ecrireLoc('qg2_infos', v.slice(-300)); }
// Objectifs (décision du 05/11) : 2 au plus, une ligne avec une barre ; atteint = fête, puis Franck choisit le suivant
const OBJECTIFS_CACHES = true;
function objectifs() {
  const out = [];
  for (const x of S.items.filter((y) => y.type === 'Objectif' && !y.archived)) out.push({ titre: x.title, note: '', fin: jourDe(x), lien: x.url || notionUrl(x.id) });
  for (const o of (S.home && S.home.objectifs) || []) if (!out.some((y) => y.titre.toLowerCase() === String(o.titre || '').toLowerCase())) out.push({ titre: o.titre, note: o.note || '', etape: o.etape, lien: notionUrl(o.id) });
  return out.filter((o) => o.titre).slice(0, 2).map((o) => {
    const m = (o.titre + ' ' + o.note).match(/(\d+)\s*(?:\/|sur)\s*(\d+)/i);
    const n = m ? Number(m[1]) : o.etape || 0, tot = m ? Number(m[2]) : o.etape ? 4 : 0;
    const j = o.fin && o.fin >= auj() ? Math.round((new Date(o.fin + 'T12:00:00') - new Date(auj() + 'T12:00:00')) / 86400000) : null;
    return { ...o, n, tot, pct: tot ? Math.min(100, Math.round((n / tot) * 100)) : 0, j, titreCourt: court(o.titre.replace(/\s*[:(]?\s*\d+\s*(?:\/|sur)\s*\d+\)?/i, ''), 40) };
  });
}
function ligneObjectifs() {
  // 05/11 23 h 25 (décision de Franck) : objectifs mis de côté pour l'instant, plus rien sur l'accueil (rien d'archivé)
  if (OBJECTIFS_CACHES) return '';
  const l = objectifs(); if (!l.length) return '';
  return `<div class="objs">${l.map((o) => `<a class="obj" href="${esc(o.lien)}" target="_blank" rel="noopener"><span class="h"><span class="t">🎯 ${esc(o.titreCourt)}</span><span class="v">${o.tot ? o.n + ' sur ' + o.tot : ''}${o.j !== null ? (o.tot ? ' · ' : '') + 'J-' + o.j : ''}</span></span>${o.tot ? `<span class="barre"><span style="width:${Math.max(o.pct, 4)}%"></span></span>` : ''}</a>`).join('')}</div>`;
}
// Le reste de ce qui est à régler, une ligne par carte ; toucher = la carte en grand
function ecranReste() {
  const l = priorites().slice(3);
  return `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">Et aussi</span></div><div class="ph-liste">${l.map((c) => `<button class="ph-l" data-act="pl:voir:${esc(c.cle)}"><b>${esc(court(c.titre, 50))}</b><span>${esc(c.etiquette)}${c.pourquoi ? ' · ' + esc(court(c.pourquoi, 60)) : ''}</span></button>`).join('') || '<p class="ph-vide">Rien d’autre.</p>'}</div></div>`;
}
// ---------- 16/11 23 h 30 (décision de Franck) : l'accueil = 3 blocs, dans cet ordre ----------
// 1. Tâches à faire : dépassées d'abord (⚠️), puis celles d'aujourd'hui, puis les réponses aux mails (✉️, mêmes tâches).
// 2. Échéances : on attend quelqu'un et le délai normal est passé -> il faut réagir.
// 3. Journal des mails : de l'information seulement (ce qui est arrivé et ce que Claude en a fait) ; toucher = ouvrir le mail,
//    « Lu, effacer » ou glisser = effacer. Rien à traiter ici : ce qui est à faire est déjà une tâche.
const EXT = () => (IOS ? '' : ' target="_blank" rel="noopener"');
function tachesTriees(ts) {
  const a = auj(), rang = (x) => (jourDe(x) < a ? 0 : estMail(x) ? 2 : 1);
  return ts.slice().sort((x, y) => rang(x) - rang(y) || trierDate(x, y));
}
// 16/11 22 h 55 (demande de Franck) : chaque ligne numérotée 1, 2, 3… pour voir d'un coup combien il reste à faire
// 17/11 1 h 15 (Franck : le minimum de chiffres) : plus de numéros devant les lignes ; le seul chiffre est celui de l'anneau
const numero = () => '';
function ligneAFaire(x, i) {
  const retard = jourDe(x) < auj();
  const quand = retard ? 'Dépassée · prévue ' + esc(libJour(jourDe(x)).toLowerCase()) : 'Aujourd’hui' + (heureDe(x) ? ' · ' + esc(fmtHeure(heureDe(x)).trim()) : '');
  const a = `<a class="ph-l ph-gl${retard ? ' retard' : ''}" data-k="t" data-id="${esc(x.id)}" href="${esc(lienClaudeCarte(carteTache(x, 'jour')))}"${EXT()}><b>${numero(i)}${retard ? '⚠️ ' : ''}${estMail(x) && !/^\s*✉️/.test(x.title || '') ? '✉️ ' : ''}${esc(x.title)}</b>${x.detail ? `<span class="det">${esc(court(x.detail, 120))}</span>` : ''}${x.noublie ? `<span class="det">N’oublie pas : ${esc(court(x.noublie, 80))}</span>` : ''}<span${!retard && !heureDe(x) ? ' class="q-auj"' : ''}>${quand}</span></a>`;
  return x.mailId ? `<div class="mf-l">${a}<div class="mf-act"><a class="mf-b" href="${esc(lienMailTache(x))}">Ouvrir le mail</a></div></div>` : a;
}
// Rendez-vous (Notion « Agenda » et agenda Outlook) qui commencent dans les 24 h, ou en cours ; un même rendez-vous une seule fois
function rdvsProches() {
  const now = Date.now();
  return S.items.filter((x) => !x.archived && x.type === 'Agenda' && x.date && x.date.start && x.date.start.length > 10)
    .filter((x) => { const d = new Date(x.date.start).getTime(); const fin = x.date.end && x.date.end.length > 10 ? new Date(x.date.end).getTime() : d + 30 * 60000; return fin > now && d - now < 24 * 3600000; })
    // 18/11 : les rendez-vous sans heure (minuit pile) après ceux qui ont une vraie heure
    .sort((p, q) => (sansHeure(p) ? 1 : 0) - (sansHeure(q) ? 1 : 0) || String(p.date.start).localeCompare(String(q.date.start)))
    .filter((x, i, l) => l.findIndex((y) => (y.title || '').trim().toLowerCase() === (x.title || '').trim().toLowerCase() && y.date.start === x.date.start) === i);
}
function ligneRdv(x) {
  const d = new Date(x.date.start).getTime(), mn = Math.round((d - Date.now()) / 60000);
  const heure = fmtHeure(heureDe(x)).trim(), sh = sansHeure(x);
  const quand = sh ? (jourDe(x) === auj() ? 'Aujourd’hui' : 'Demain') + ' · heure à confirmer' : mn <= 0 ? 'En cours · ' + heure : mn < 60 ? 'Dans ' + mn + ' min · ' + heure : mn < 180 ? 'Dans ' + Math.floor(mn / 60) + ' h ' + String(mn % 60).padStart(2, '0') + ' · ' + heure : (jourDe(x) === auj() ? 'Aujourd’hui · ' : 'Demain · ') + heure;
  const href = lienClaudeQ(`J'ai un rendez-vous ${jourDe(x) === auj() ? 'aujourd’hui' : 'demain'} ${sh ? '(heure à confirmer)' : 'à ' + heure} : « ${x.title} ». Regarde dans mes mails, mon agenda, Notion et le journal Mon QG ce qui le concerne, et dis-moi en 3 points max ce que je dois préparer ou ne pas oublier (adresse, documents, heure de départ).`);
  return `<a class="ph-l rdv${mn < 180 && !sh ? ' urgent' : ''}"href="${esc(href)}"${EXT()}><b>🕒 ${esc(x.title)}</b>${x.detail ? `<span class="det">${esc(court(x.detail, 120))}</span>` : ''}<span>${esc(quand)}</span></a>`;
}
const echeancesTriees = (ds) => ds.slice().sort((a, b) => String(a.prochaine_relance || '9').localeCompare(String(b.prochaine_relance || '9')));
function ligneEcheance(x, i) {
  const n = x.envoye_le ? joursDepuis(x.envoye_le) : null;
  return `<a class="ph-l ph-gl alerte" data-k="r" data-id="${esc(x.id)}" href="${esc(lienClaudeCarte({ cle: 'r:' + x.id, genre: 'relance', src: x, titre: (x.contact ? x.contact + ' · ' : '') + x.dossier }))}"${EXT()}><b>${numero(i)}${esc(court(x.contact || x.dossier, 40))}</b><span>${esc(court(x.dossier, 70))}${n !== null ? ' · sans nouvelles depuis ' + n + ' j' : ''}</span></a>`;
}
// 16/11 23 h 55 (demande de Franck) : la ligne dit de quoi parle le mail (phrase de l'IA, sinon l'objet) ;
// la toucher ouvre le mail EN ENTIER dans l'appli (marche même rangé, là où l'appli Mail ne le trouvait pas)
// 17/11 10 h 40 (demande de Franck) : date et heure du mail sur chaque ligne (« Aujourd'hui · 9 h 12 », « Hier · … », « Lun. 16 nov. · … »)
function quandRecu(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || isNaN(d)) return '';
  return libJour(jourIso(d)) + ' · ' + d.getHours() + ' h ' + pad(d.getMinutes());
}
function ligneInfo(m) {
  return `<div class="mf-l"><div class="ph-l ph-gl" role="button" tabindex="0" data-k="l" data-id="${esc(m.id)}" data-act="pl:lire:${esc(m.id)}"><b>${esc(quiMail(m.de))}${m.lu ? '' : ' •'}</b>${m.recu ? `<span class="quand">${esc(quandRecu(m.recu))}</span>` : ''}<span>${esc(court(m.resume || m.sujet, 110))}</span>${m.resume ? `<span class="det">${esc(court(m.sujet, 70))}</span>` : ''}${m.doute ? `<span class="det doute">? Je ne sais pas à quoi correspond ce document (mis dans « Pièces jointes reçues »)</span>` : m.fait ? `<span class="det fait">✓ ${esc(court(m.fait, 140))}</span>` : ''}</div>
      <div class="mf-act">${m.doute ? `<a class="mf-b" href="${esc(lienClaudeQ(msgClaude(`Document à identifier : mail de ${m.de || ''} · « ${m.sujet || ''} »`) + `Je ne sais pas à quoi correspond ce document (${m.fait || 'rangé dans Pièces jointes reçues'}). Lis le mail et la pièce jointe, dis-moi ce que c'est en une phrase, puis range-le au bon endroit quand je t'ai répondu.`))}"${EXT()}>✦ Je te dis</a>` : ''}<button class="mf-b" data-act="pl:effacer:${esc(m.id)}">Lu, effacer</button></div></div>`;
}
S.lus = S.lus || {};
function ecranLire() {
  const id = S.lireId, m = aLire().find((x) => x.id === id) || {};
  if (!S.lus[id]) {
    S.lus[id] = { etat: 'charge' };
    api('/api/home?op=lirmail&id=' + encodeURIComponent(id)).then((d) => { S.lus[id] = { etat: 'ok', ...d }; if (S.ecran === 'lire') rendu(); })
      .catch((e) => { S.lus[id] = { etat: 'non', err: e.message }; if (S.ecran === 'lire') rendu(); });
  }
  const l = S.lus[id];
  const quand = l.recu ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(l.recu)) : '';
  return `<div class="pl-ecran pl-ecrire"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${esc(court(l.de || m.de || 'Mail', 26))}</span></div>
    <div class="v2-sujet" style="margin-top:14px"><b>${esc(l.sujet || m.sujet || '')}</b>${quand ? '<br>' + esc(quand) : ''}${l.pj ? ' · 📎 pièce jointe' : ''}</div>
    ${m.fait ? `<p class="ec-note" style="color:#1E6B3A">✓ ${esc(m.fait)}</p>` : ''}
    <div class="v2-mail">${l.etat === 'charge' ? 'Je charge le mail…' : l.etat === 'non' ? 'Je n’ai pas pu lire ce mail ici. Ouvre-le dans Outlook.' : esc(l.texte || '(mail vide)')}</div>
    <div class="pl-pousse"></div>
    ${l.lien ? `<a class="pl-btn blanc" href="${esc(pcMail(l.lien))}" target="_blank" rel="noopener">Ouvrir dans Outlook</a>` : ''}
    <a class="pl-btn bleu" href="${esc(lienClaudeQ(msgClaude(`Mail de ${l.de || m.de || ''} · « ${l.sujet || m.sujet || ''} »`) + 'Lis ce mail. Avec ce que je te dis, mets à jour la fiche du sujet (maj_dossier), les tâches et le journal. Voici ce que j’en dis : '))}"${EXT()}>✦ Dire à Claude</a>
    ${m.id ? `<button class="pl-btn vert" data-act="pl:effacer:${esc(m.id)}">Lu, effacer</button>` : ''}</div>`;
}

// Un bloc de l'accueil : titre + nombre, les premières lignes, puis « Tout voir » si la liste est plus longue
function blocAccueil(titre, n, lignes, max, voir, vide) {
  // 17/11 1 h 15 (Franck : le minimum de chiffres) : plus de chiffre à côté des titres de blocs ; les lignes sont numérotées
  void n;
  return `<section class="ac-bloc"><div class="ph-sep"><span><span class="ac-t">${titre}</span></span></div>${lignes.length ? `<div class="ph-liste">${lignes.slice(0, max).join('')}</div>${lignes.length > max ? `<button class="ac-voir" data-act="pl:photo:${voir}">Tout voir</button>` : ''}` : `<p class="ph-vide">${vide}</p>`}</section>`;
}

// Détail d'une tuile de la photo : la liste complète, une ligne par élément, en gros
function ecranPhoto() {
  const ph = photo(), k = S.photo;
  const lab = { mails: 'Mails à traiter', taches: 'Tâches du jour', relances: 'Échéances', alire: 'Infos mails' }[k] || '';
  let l = '';
  if (k === 'alire') l = aLire().map(ligneInfo).join('') || '<p class="ph-vide">Rien de nouveau.</p>';
  else if (k === 'mails') l = ph.mails === undefined ? '<p class="ph-vide">Je regarde ta boîte…</p>' : ph.mails === null ? '<p class="ph-vide">Outlook ne répond pas pour le moment. Rouvre l’appli dans une minute.</p>'
    : ph.mails.map((m) => `<div class="mf-l"><a class="ph-l ph-gl" data-k="m" data-id="${esc(m.id)}" href="${esc(lienMail(m))}"><b>${esc(court(m.resume || m.sujet, 90))}</b><span>${esc(quiMail(m.de))}${m.resume ? ' · ' + esc(court(m.sujet, 60)) : ''}</span></a>
      <div class="mf-act"><button class="mf-b" data-act="pl:traite:${esc(m.id)}">Traité ✓</button></div></div>`).join('') || '<p class="ph-vide">Aucun mail en cours.</p>';
  else if (k === 'taches') l = tachesTriees(ph.taches).map(ligneAFaire).join('') || '<p class="ph-vide">Rien aujourd’hui.</p>';
  else l = echeancesTriees(ph.dues).map(ligneEcheance).join('') || '<p class="ph-vide">Rien n’est arrivé à échéance.</p>';
  return `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${lab}</span></div>${l.includes('ph-gl') ? (k === 'alire' ? '<p class="pl-aide">De l’information seulement · touche : ouvrir le mail · Lu, effacer (ou glisser)</p>' : k === 'mails' ? '<p class="pl-aide">Ils attendent ta réponse · touche : ouvrir · Traité ✓ (ou à droite) : effacer · à gauche : plus tard (tâche)</p>' : k === 'relances' ? '<p class="pl-aide">Glisse à droite : action faite, revient dans 7 jours si rien ne bouge · à gauche : plus tard (sans date ou un jour)</p>' : '<p class="pl-aide">Glisse à droite : réglé · à gauche : plus tard (sans date ou un jour)</p>') : ''}<div class="ph-liste">${l}</div></div>`;
}

/* ---------- Paquet du jour (17/11, idée de Franck : « style Tinder », « tant que j'ai pas fait, ça revient ») ----------
   Les tâches du jour et en retard, 10 à la fois, une carte par tâche, dans l'ordre de l'accueil.
   Droite = fait (4 s pour annuler). Gauche = pas encore : la carte passe derrière les autres et revient
   tant qu'elle n'est pas faite (rien ne change dans Notion). « Autre jour » reste un bouton, jamais un glissement. */
const PAQUET_MAX = 10;
function paquetEtat() {
  const o = lireLoc('qg2_paquet', null);
  return o && o.jour === auj() ? { derriere: o.derriere || [], faites: o.faites || [], ordre: o.ordre || [], jour: o.jour } : { jour: auj(), derriere: [], faites: [], ordre: [] };
}
// 17/11 soir (« savoir que je suis à la tâche 1, 2, 3… ») : chaque tâche garde son numéro de la journée (ordre) ;
// la carte de devant = le trait bleu, qui avance à chaque « pas encore » ; toucher un trait = aller à cette tâche
function paquet() {
  const dix = tachesTriees(photo().taches).slice(0, PAQUET_MAX), o = paquetEtat();
  const neuves = dix.filter((x) => !o.ordre.includes(x.id)).map((x) => x.id);
  if (neuves.length) { o.ordre = [...o.ordre, ...neuves]; ecrireLoc('qg2_paquet', o); }
  const rang = (x) => o.derriere.indexOf(x.id); // -1 = pas encore passée : reste devant, dans l'ordre du jour
  return dix.sort((a, b) => rang(a) - rang(b) || o.ordre.indexOf(a.id) - o.ordre.indexOf(b.id));
}
function paquetVa(id) {
  const o = paquetEtat(), l = paquet(), i = l.findIndex((x) => x.id === id);
  if (i < 1) return;
  // les cartes sautées passent derrière, dans l'ordre : le feuilletage continue ensuite normalement
  const saut = l.slice(0, i).map((x) => x.id);
  o.derriere = [...o.derriere.filter((v) => !saut.includes(v)), ...saut];
  ecrireLoc('qg2_paquet', o); rendu();
}
function paquetGlisse(id, fait) {
  const x = taches().find((y) => y.id === id);
  if (!x) { rendu(); return; }
  const o = paquetEtat();
  o.derriere = o.derriere.filter((v) => v !== id);
  if (!fait) {
    o.derriere.push(id); ecrireLoc('qg2_paquet', o);
    if (navigator.vibrate) navigator.vibrate(12);
    rendu(); return;
  }
  ecrireLoc('qg2_paquet', o);
  const cle = 'pt:' + id;
  retires.add(cle);
  clearTimeout(P.timer);
  if (P.toast && P.toast.commit) P.toast.commit();
  const commit = () => {
    P.toast = null;
    const e = paquetEtat(); if (!e.faites.includes(id)) e.faites.push(id); ecrireLoc('qg2_paquet', e);
    modifier(id, { archived: true, faitLe: auj() });
    setTimeout(() => retires.delete(cle), 8000);
  };
  P.toast = { msg: ['Fait ✓', 'Bien joué !', 'Et une de moins 💪', 'Top ✓'][Math.floor(Math.random() * 4)], cle, commit };
  P.timer = setTimeout(() => { const t = P.toast; if (t && t.cle === cle) { commit(); rendu(); } }, 4000);
  const fini = !paquet().length;
  rendu();
  fete(fini);
}
// 18/11 (« je dégage cette tâche, elle n'est plus d'actualité ») : abandonnée = rangée (Archivé) SANS « Fait le » ;
// elle sort du paquet et du compte « Fait : n sur N » ; une note « abandonnée, pas faite » part dans la fiche (Claude le saura)
function paquetLache(id) {
  const x = taches().find((y) => y.id === id);
  if (!x) { rendu(); return; }
  const o = paquetEtat(); o.derriere = o.derriere.filter((v) => v !== id); ecrireLoc('qg2_paquet', o);
  const cle = 'pl:' + id;
  retires.add(cle);
  clearTimeout(P.timer);
  if (P.toast && P.toast.commit) P.toast.commit();
  const commit = () => { P.toast = null; modifier(id, { archived: true, faitLe: null, abandon: true }); setTimeout(() => retires.delete(cle), 8000); };
  P.toast = { msg: 'Abandonnée (pas faite)', cle, commit };
  P.timer = setTimeout(() => { const t = P.toast; if (t && t.cle === cle) { commit(); rendu(); } }, 4000);
  rendu();
}
// 17/11 (Franck : « trop d'info, indigeste ») : le même paquet sert d'accueil (inline) et d'écran plein
// Numéros : chaque tâche garde sa place du jour (faite ou pas) ; ici = place de la carte de devant
function paquetCompte() {
  const l = paquet(), o = paquetEtat(), enCours = P.toast && /^pt:/.test(P.toast.cle) ? P.toast.cle.slice(3) : '';
  const faites = new Set([...o.faites, ...(enCours ? [enCours] : [])]), reste = new Set(l.map((x) => x.id));
  const ids = o.ordre.filter((id) => faites.has(id) || reste.has(id));
  return { l, nf: faites.size, total: ids.length, ids, faites, ici: l.length ? ids.indexOf(l[0].id) : -1 };
}
const paquetPoints = ({ ids, faites, ici }) => {
  const bouge = P.pqIci !== undefined && ici !== P.pqIci; P.pqIci = ici;
  return `<div class="pq-points" role="group" aria-label="Tâche ${ici + 1} sur ${ids.length}">${ids.map((id, i) => faites.has(id)
    ? `<span class="pq-pt ok" aria-label="Tâche ${i + 1} faite"><i></i></span>`
    : `<button class="pq-pt${i === ici ? ' ici' + (bouge ? ' bouge' : '') : ''}" data-act="pl:pqva:${esc(id)}" aria-label="Aller à la tâche ${i + 1}"><i></i></button>`).join('')}</div>`;
};
function paquetFin({ nf }) {
  return `<div class="pq-fin"><span class="pl-ok">${IC.ok}</span><div class="pl-titre">${S.charge ? 'Je charge tes tâches…' : nf ? 'Tout est fait 🎉' : 'Rien à faire aujourd’hui'}</div><div class="pl-sous">${nf ? `${nf} tâche${nf > 1 ? 's' : ''} réglée${nf > 1 ? 's' : ''} aujourd’hui.` : ''}</div></div>`;
}
function ecranPaquet() {
  const k = paquetCompte(), { l, nf, total } = k;
  const haut = `<div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${l.length ? `Fait : ${nf} sur ${total}` : 'Mes tâches du jour'}</span><button class="pq-liste" data-act="pl:photo:taches">Liste</button></div>`;
  if (!l.length) return `<div class="pl-ecran carte-fit">${haut}<div class="pl-pousse"></div>${paquetFin(k)}<div class="pl-pousse"></div></div>`;
  return `<div class="pl-ecran carte-fit pq-ecran">${haut}
    ${paquetPoints(k)}
    <div class="pl-pousse"></div>
    ${paquetCarte(l, k)}
    <div class="pl-pousse"></div>
    ${paquetBoutons(l[0])}</div>`;
}
// 17/11 soir : ✦ Claude sur TOUTES les cartes du paquet (mails compris), avec la phrase préparée + le fil de la tâche
function paquetBoutons(x) {
  const c = carteTache(x, jourDe(x) < auj() ? 'retard' : 'jour');
  return `<div class="pl-deux"><button class="pl-btn blanc" data-act="pl:pqpas">Pas encore</button><button class="pl-btn vert" data-act="pl:pqfait">Fait ✓</button></div>
    <div class="pl-deux pq-petits${x.mailId ? ' trois' : ''}">${x.mailId ? `<a class="pl-btn blanc" href="${esc(c.ouvrir)}"${EXT()}>✉️ Mail</a>` : ''}<a class="pl-btn blanc" href="${esc(lienClaudeCarte(c))}"${EXT()}>✦ Claude</a><button class="pl-btn blanc" data-act="pl:pqjour">Autre jour</button></div>
    <button class="pq-lache" data-act="pl:pqlache">Abandonner · plus d’actualité</button>`;
}
// 17/11 soir : la carte porte son numéro (« 3/9 ») ; toucher la carte = Claude avec la phrase préparée (comme ✦ Claude) ;
// la nouvelle carte sort de la pile (animation seulement quand la carte de devant change, pas à chaque rafraîchissement)
function paquetCarte(l, k = paquetCompte()) {
  const o = paquetEtat(), x = l[0], c = carteTache(x, jourDe(x) < auj() ? 'retard' : 'jour'), revient = o.derriere.includes(x.id);
  const arrive = P.pqDevant !== undefined && P.pqDevant !== x.id; P.pqDevant = x.id;
  return `<div class="pq-pile">${l.length > 2 ? '<div class="pq-dos d2"></div>' : ''}${l.length > 1 ? '<div class="pq-dos d1"></div>' : ''}
    <article class="pl-carte pq-carte${arrive ? ' arrive' : ''}" data-paquet="${esc(x.id)}" data-cle="${esc(c.cle)}" data-claude="${esc(lienClaudeCarte(c))}">
      <span class="pl-tampon fait">FAIT</span><span class="pl-tampon tard">PAS ENCORE</span>
      <div class="pq-tete"><span class="pl-etq" style="color:${c.coul};background:${c.coul}17">${esc(revient ? 'Elle revient · ' + c.etiquette : c.etiquette)}</span><span class="pq-num">${k.ici + 1}<small>/${k.total}</small></span></div>
      <h1>${esc(c.titre)}</h1>
      ${c.pourquoi ? `<p class="pq">${esc(c.pourquoi)}</p>` : ''}${ligneFil(c)}
      ${x.noublie ? `<p class="pr-noublie">N’oublie pas : ${esc(court(x.noublie, 100))}</p>` : ''}
    </article></div>`;
}

// Rendez-vous et tâches à heure fixe encore à venir aujourd'hui, sous le chiffre (décision du 04/11) ; détail dans « Journée »
function rdvAccueil() {
  const now = Date.now();
  const l = aHeureFixe().filter((x) => { const d = new Date(x.date.start).getTime(); const fin = x.date.end && x.date.end.length > 10 ? new Date(x.date.end).getTime() : d + 30 * 60000; return fin > now; });
  if (!l.length) return '';
  return `<button class="pl-rdvs" data-act="v2:journee" aria-label="Voir ta journée">${l.slice(0, 3).map((x) => `<span class="l"><span class="i">${ICO.rdv}</span><b>${fmtHeure(heureDe(x)).trim()}</b> · ${esc(court(x.title, 34))}</span>`).join('')}${l.length > 3 ? `<span class="l plus">+ ${l.length - 3} autre${l.length > 4 ? 's' : ''}</span>` : ''}</button>`;
}

/* ---------- petites fêtes : gros confettis pour les vraies victoires, étincelle pour une idée qui avance ---------- */
function fete(gros) {
  try {
    if (navigator.vibrate) navigator.vibrate(gros ? [40, 60, 40] : 25);
    const cv = document.createElement('canvas'), W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
    document.body.appendChild(cv);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const coul = ['#3A63B8', '#2FA36B', '#F2B705', '#E4572E', '#8E5BD8', '#1FB5C9'];
    const n = gros ? 140 : 22, cx = W / 2, cy = gros ? H * 0.3 : H * 0.42;
    const ps = Array.from({ length: n }, () => {
      const a = gros ? Math.random() * Math.PI * 2 : Math.random() * Math.PI * 2, v = gros ? 4 + Math.random() * 9 : 2 + Math.random() * 4;
      return { x: gros ? Math.random() * W : cx, y: gros ? -20 - Math.random() * H * 0.4 : cy, vx: gros ? (Math.random() - 0.5) * 3 : Math.cos(a) * v, vy: gros ? 2 + Math.random() * 3 : Math.sin(a) * v,
        r: gros ? 5 + Math.random() * 5 : 2 + Math.random() * 2.5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: coul[Math.floor(Math.random() * coul.length)] };
    });
    const t0 = performance.now(), duree = gros ? 2600 : 900;
    const pas = (t) => {
      const k = (t - t0) / duree; g.clearRect(0, 0, W, H);
      if (k >= 1) { cv.remove(); return; }
      g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      for (const p of ps) {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (gros) { p.vy += 0.06; p.vx *= 0.99; } else { p.vx *= 0.92; p.vy *= 0.92; }
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c;
        if (gros) g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); else { g.beginPath(); g.arc(0, 0, p.r, 0, 7); g.fill(); }
        g.restore();
      }
      requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);
  } catch { /* une fête ratée ne bloque jamais l'appli */ }
}

function ecranCarte() {
  const c = file()[0];
  if (!c) return ecranVide();
  const reste = placard().length;
  const br = c.genre === 'mail' && (c.src.brouillon || c.src.prete) ? chargerBrouillon(c.src) : null;
  const modif = br && br.modifiable;
  const question = c.genre === 'mail' && !c.src.brouillon && !c.src.prete && c.src.question && !c.src.enPrepa;
  if (modif) c.pret = 'Réponse prête : « ' + court(br.texte, 220) + ' »';
  // Mail : 1) ce qu'il te dit (résumé du mail reçu) 2) ma réponse 3) voir le mail entier
  let corpsMail = '';
  if (c.genre === 'mail') {
    const mr = chargerMailRecu(c.src);
    // 3 lignes simples (décision du 03/11 23 h) : ce qu'il veut · ce que tu fais
    const dit = mr.resume || (mr.etat === 'charge' ? 'Je lis le mail…' : court(c.pourquoi, 80));
    const rep = c.src.enPrepa ? 'Réponse en préparation, quelques minutes.'
      : question ? court(c.src.question, 110)
      : modif ? court(br.texte, 220)
      : (c.src.brouillon || c.src.prete) ? (br && br.etat === 'charge' ? 'Je charge la réponse…' : 'Réponse prête.') : 'Lis le mail et décide.';
    corpsMail = `<div class="v2-bloc"><div class="v2-blab">IL VEUT</div><div class="v2-btxt">${esc(dit)}</div></div>
      <div class="v2-bloc rep"><div class="v2-blab">${question ? 'TU FAIS' : 'MA RÉPONSE'}</div><div class="v2-btxt">${esc(rep)}</div></div>
      <button class="v2-voir" data-act="v2:mailentier">Voir le mail entier</button>`;
  }
  return `<div class="pl-ecran carte-fit"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">Placard : ${reste}</span></div>
    <div class="pl-pousse"></div><!-- 05/11 : carte au milieu de la page -->
    <article class="pl-carte" data-cle="${esc(c.cle)}">
      <span class="pl-tampon fait">RÉGLÉ</span><span class="pl-tampon tard">PLUS TARD</span>
      <span class="pl-etq" style="color:${c.coul};background:${c.coul}17">${esc(c.etiquette)}</span>
      <h1>${esc(c.genre === 'mail' ? court(String(c.titre).replace(/^.*\bpour\s+/i, ''), 32) : c.titre)}</h1>
      ${c.genre === 'mail' ? corpsMail : `${c.pourquoi ? `<p class="pq">${esc(c.pourquoi)}</p>` : ''}${ligneFil(c)}
      ${c.pret ? `<div class="pl-pret">${esc(c.pret)}</div>` : ''}`}
    </article>
    <p class="pl-aide pr-aide">${c.genre === 'mailo' ? 'Glisse à droite : réglé · à gauche : plus tard (devient une tâche)' : 'Glisse à droite : réglé · à gauche : plus tard (sans date ou un jour)'}</p>
    ${autreJourBoutons(c)}
    ${c.src && c.src.noublie ? `<p class="pr-noublie">N’oublie pas : ${esc(court(c.src.noublie, 100))}</p>` : ''}
    <div class="pl-pousse"></div>
    ${c.genre === 'maintenant' ? `<div class="pl-deux un"><button class="pl-btn vert" data-act="pl:fait">Vu</button></div>` : `<div class="pl-deux un">${boutonsCarte(c)}</div>`}</div>`;
}

// 08/11 (décision de Franck) : carte ouverte en grand -> tâche : « Choisir un jour » ou « Sans date » ;
// mail : « À faire un autre jour » = une tâche datée de ce jour (le mail sort du compteur et revient ce jour-là). Le glissement ne change pas.
const DATABLE = ['retard', 'jour', 'lancer'];
const TACHE_G = ['retard', 'jour', 'traine']; // tâches : gauche = bande de date, toucher = Claude
function autreJourBoutons(c) {
  if (DATABLE.includes(c.genre) && c.src && c.src.id) return `<div class="pl-deux" style="margin-top:6px"><button class="pl-btn blanc" data-act="v2:cjour">Choisir un jour</button><button class="pl-btn blanc" data-act="v2:csans">Sans date</button></div>`;
  return '';
}
const carteParCle = (cle) => [...file(), ...placard(), ...placard(true)].find((c) => c.cle === cle);
function ecranCarteDate() {
  const c = carteParCle(S.carteCle);
  if (!c) { S.ecran = 'carte'; return ecranCarte(); }
  const mail = c.genre === 'mailo';
  return `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="v2:cretour" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${mail ? 'Mail à faire un autre jour' : 'Autre jour'}</span></div>
    <h1 class="pl-h1" style="margin-top:16px">${esc(mail ? quiMail(c.src.de) + ' · ' + court(c.src.sujet, 40) : c.titre)}</h1>
    <label class="v2-dossier"><span class="v2-lab">Je le fais le</span><input type="date" id="carte-date" class="v2-date" min="${auj()}" value="${plusJours(auj(), 1)}"></label>
    <div class="pl-pousse"></div>
    <button class="pl-btn bleu" data-act="v2:cdatok">OK, à cette date</button></div>`;
}
// 08/11 (décision de Franck) : « En faire une tâche » = une tâche SANS date (rangée plus tard), le mail sort du compteur
// et son drapeau passe à « terminé » dans Outlook (même chiffre aux deux endroits). Le mail part dans son dossier la nuit.
async function mailEnTache(m) {
  const corps = { title: ('Mail ' + quiMail(m.de) + ' : ' + String(m.sujet || '').replace(/^\s*((re|tr|fw|fwd)\s*:\s*)+/i, '')).slice(0, 150), type: 'Tâche', date: null,
    detail: ('Mail de ' + (m.de || '') + ' (« ' + (m.sujet || '') + ' »), à retrouver dans Outlook').slice(0, 200) };
  retires.add('o:' + m.id); retires.add('pm:' + m.id); rendu();
  try {
    const r = await api('/api/items', { method: 'POST', body: corps });
    if (r.item) { S.items.push(r.item); JV.noter('n', r.item.id, r.item); JV.confirmer('n', r.item.id); }
    mailGarde(m, r.item && r.item.id); // 16/11 : reste dans la boîte jusqu'à ce que la tâche soit cochée (avant : drapeau terminé, il partait se ranger)
    if (r.item && r.item.id) bandeauDate(r.item.id); else toast('Tâche créée (sans date). Le mail sort du compteur.');
  } catch (e) { retires.delete('o:' + m.id); retires.delete('pm:' + m.id); if (e.message !== 'login') toast('Pas enregistré : ' + e.message, true); }
  rendu();
}

// 08/11 (décision de Franck) : après un mail glissé à gauche, petite bande en bas « Sans date » / « Choisir un jour ».
// Sans geste, elle disparaît au bout de 3 s (2 s trop court, 08/11) et la tâche reste sans date. Toucher la bande arrête le compte à rebours.
// 08/11 8 h 35 (décision de Franck) : même bande pour une tâche glissée à gauche (opts.tache = vrai) :
// « Sans date » ou sans geste = la tâche part dans les non planifiées ; « Choisir un jour » = calendrier.
function bandeauDate(id, opts = {}) {
  let b = document.getElementById('bd-date');
  if (b) { clearTimeout(b._t); if (b._sans) b._sans(); b.remove(); }
  b = document.createElement('div'); b.id = 'bd-date'; b.className = 'bd-date';
  let fini = false;
  // 10/11 : même bande pour une échéance (opts.sans / opts.jour fournis par l'appelant) ; tâche par défaut
  const actSans = opts.sans || (opts.tache ? () => modifier(id, { date: null, reporte: null }, 'Sans date : rangée dans tes tâches non planifiées.') : null);
  const actJour = opts.jour || ((v) => modifier(id, { date: { start: v }, reporte: null }, 'Tâche prévue le ' + v.split('-').reverse().slice(0, 2).join('/') + '.'));
  const sansDate = () => { if (fini) return; fini = true; if (actSans) actSans(); };
  b._sans = sansDate;
  b.innerHTML = `<div class="bd-txt">${actSans ? 'Plus tard' : 'Tâche créée'}</div><div class="bd-btns"><button data-bd="sans">Sans date</button><button data-bd="jour">Choisir un jour</button></div>`;
  document.body.appendChild(b);
  const fermer = () => { clearTimeout(b._t); b._sans = null; b.classList.add('bd-out'); setTimeout(() => b.remove(), 250); if (opts.fin) opts.fin(); };
  b._t = setTimeout(() => { sansDate(); fermer(); }, 4000); // 08/11 8 h 41 : 4 s (3 s trop court)
  b.addEventListener('pointerdown', () => { clearTimeout(b._t); b._touchee = true; });
  b.addEventListener('click', (e) => {
    const k = e.target.dataset && e.target.dataset.bd;
    if (k === 'sans') { fermer(); if (actSans) sansDate(); else toast('Tâche sans date.'); }
    else if (k === 'jour') {
      clearTimeout(b._t);
      b.innerHTML = `<div class="bd-txt">Je le fais le</div><div class="bd-btns"><input type="date" class="bd-in" min="${auj()}" value="${plusJours(auj(), 1)}"><button data-bd="ok">OK</button></div>`;
      const inp = b.querySelector('.bd-in'); try { inp.showPicker && inp.showPicker(); } catch { /* iPhone : le calendrier s'ouvre au toucher */ }
      // 09/11 21 h 59 : choisir un jour dans le calendrier suffit (avant, sans « OK » rien n'était enregistré et la tâche revenait)
      inp.addEventListener('change', () => { if (!fini && inp.value) b.querySelector('[data-bd="ok"]').click(); });
    } else if (k === 'ok') {
      const v = (b.querySelector('.bd-in') || {}).value;
      if (!v) return;
      fini = true; fermer();
      actJour(v);
    }
  });
}

// 10/11 (décision de Franck du 08/11) : échéance glissée à gauche = même bande « Sans date / Choisir un jour » que les tâches et les mails.
// « Sans date » (ou sans geste au bout de 4 s) = plus de date de relance : l'échéance quitte le compteur et reste dans « J'attends ».
function reporterRelance(id, cle) {
  retires.add(cle); rendu();
  bandeauDate(id, {
    sans: () => { agirRelance(id, 'tard', { prochaine: null }).catch(erreurToast); toast('Sans date : elle reste dans « J’attends ».'); },
    jour: (v) => { agirRelance(id, 'tard', { prochaine: v }).catch(erreurToast); toast('Échéance reportée au ' + v.split('-').reverse().slice(0, 2).join('/') + '.'); },
    fin: () => setTimeout(() => retires.delete(cle), 8000)
  });
}

// Cartes : « Je le règle » remplacé par deux boutons, Outlook (appli iPhone) et Claude (décision du 04/11, 7 h 54)
// Relance (décision du 04/11) : Outlook s'ouvre sur un mail de rappel déjà écrit (Gemini, gratuit) ; Claude propose d'abord le texte dans la discussion
S.rappel = {};
function chargerRappel(x) {
  if (!S.rappel[x.id]) {
    S.rappel[x.id] = { etat: 'charge' };
    api('/api/relance?id=' + encodeURIComponent(x.id) + '&op=rappel')
      .then((d) => { S.rappel[x.id] = { etat: 'ok', ...d }; if (S.ecran === 'carte') rendu(); })
      .catch(() => { S.rappel[x.id] = { etat: 'non' }; if (S.ecran === 'carte') rendu(); });
  }
  return S.rappel[x.id];
}
function boutonOutlook(c) {
  if (c && ['retard', 'jour', 'traine', 'lancer', 'sanssuite'].includes(c.genre) && S.ecran === 'placard') return `<a class="pl-btn bleu" href="${esc(c.ouvrir)}" target="_blank" rel="noopener">Voir la fiche</a>`;
  if (c && c.genre === 'mailo') { const h = lienMail(c.src); return `<a class="pl-btn bleu" href="${esc(h)}"${/^https?:/.test(h) ? ' target="_blank" rel="noopener"' : ''}>Voir le mail</a>`; }
  if (c && c.genre === 'relance') {
    const r = chargerRappel(c.src);
    if (r.etat === 'charge') return '<span class="pl-btn bleu" style="opacity:.6">Outlook…</span>';
    // l'appli Mail de l'iPhone (comme à l'ouverture du bouton), avec le compte par défaut fchelli@altedis.com
    const q = 'subject=' + encodeURIComponent(r.sujet || ('Relance : ' + c.src.dossier)) + '&body=' + encodeURIComponent(r.texte || '');
    const h = IOS ? 'mailto:' + encodeURIComponent(r.a || '') + '?' + q : 'https://outlook.office.com/mail/deeplink/compose?' + (r.a ? 'to=' + encodeURIComponent(r.a) + '&' : '') + q;
    return `<a class="pl-btn bleu" href="${esc(h)}"${IOS ? '' : ' target="_blank" rel="noopener"'}>Outlook</a>`;
  }
  const href = IOS ? 'message://' : 'https://outlook.office.com/mail/';
  return `<a class="pl-btn bleu" href="${esc(href)}"${IOS ? '' : ' target="_blank" rel="noopener"'}>Outlook</a>`;
}
function boutonClaude(c) {
  if (c && c.genre === 'mailo') {
    const m = c.src;
    const h = lienClaudeQ(msgClaude(`Mail de ${m.de || 'quelqu’un'} · « ${m.sujet || ''} »`, c.cle));
    return `<a class="pl-btn bleu" href="${esc(h)}"${IOS ? '' : ' target="_blank" rel="noopener"'}>Claude</a>`;
  }
  if (c && c.genre === 'relance') {
    const x = c.src;
    const h = lienClaudeQ(msgClaude(`Relance${x.contact ? ' ' + x.contact : ''} · ${x.dossier || ''}`, c.cle));
    return `<a class="pl-btn bleu" href="${esc(h)}"${IOS ? '' : ' target="_blank" rel="noopener"'}>Claude</a>`;
  }
  const href = c ? lienClaudeQ(msgClaude(c.titre, c.cle)) : CLAUDE_NEW;
  return `<a class="pl-btn bleu" href="${esc(href)}"${IOS ? '' : ' target="_blank" rel="noopener"'}>Claude</a>`;
}

S.mailRecu = {};
function chargerMailRecu(m) {
  const k = m.rowId;
  if (!S.mailRecu[k]) {
    S.mailRecu[k] = { etat: 'charge' };
    api('/api/journal?id=' + encodeURIComponent(k) + '&op=mail')
      .then((d) => { S.mailRecu[k] = { etat: 'ok', ...d }; if (['carte', 'mailentier', 'ecrire', 'mails', 'dicter', 'placard', 'vide', 'accueil'].includes(S.ecran)) rendu(); })
      .catch(() => { S.mailRecu[k] = { etat: 'non' }; if (S.ecran === 'carte') rendu(); });
  }
  return S.mailRecu[k];
}
function ecranMailEntier() {
  const c = file()[0];
  if (!c || c.genre !== 'mail') { S.ecran = 'carte'; return ecranCarte(); }
  const mr = chargerMailRecu(c.src);
  return `<div class="pl-ecran pl-ecrire"><div class="pl-haut"><button class="pl-rond" data-act="pl:carte" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${esc(court(c.titre, 26))}</span></div>
    <div class="v2-sujet" style="margin-top:14px">Sujet : ${esc(c.pourquoi)}</div>
    <div class="v2-mail">${mr.texte ? esc(mr.texte) : mr.etat === 'charge' ? 'Je charge le mail…' : 'Mail introuvable ici. Ouvre-le dans Outlook.'}</div>
    <div class="pl-pousse"></div>
    ${mr.msgid && IOS ? `<a class="pl-btn blanc" href="${esc('message://' + encodeURIComponent(mr.msgid))}">Ouvrir dans Mail</a>` : mr.lien ? `<a class="pl-btn blanc" href="${esc(pcMail(mr.lien))}" target="_blank" rel="noopener">Ouvrir dans Outlook</a>` : ''}
    <button class="pl-lien" data-act="pl:carte">Revenir à la carte</button></div>`;
}

function chargerBrouillon(m) {
  const k = m.rowId;
  if (!S.brouil[k]) {
    S.brouil[k] = { etat: 'charge', modifiable: false };
    api('/api/journal?id=' + encodeURIComponent(k) + '&op=brouillon')
      .then((d) => { S.brouil[k] = { etat: 'ok', ...d }; if (S.ecran === 'carte') rendu(); })
      .catch(() => { S.brouil[k] = { etat: 'non', modifiable: false }; });
  }
  return S.brouil[k];
}

function ecranEcrire() {
  const c = file()[0];
  const br = c && c.genre === 'mail' ? S.brouil[c.src.rowId] : null;
  if (!br || !br.modifiable) { S.ecran = 'carte'; return ecranCarte(); }
  if (S.repTexte == null) S.repTexte = br.texte || '';
  return `<div class="pl-ecran pl-ecrire"><div class="pl-haut"><button class="pl-rond" data-act="pl:carte" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${esc(court(c.titre, 26))}</span></div>
    <div class="v2-bloc" style="margin-top:14px"><div class="v2-blab">CE QU’IL TE DIT</div><div class="v2-btxt">${esc((S.mailRecu[c.src.rowId] && S.mailRecu[c.src.rowId].resume) || court(c.pourquoi, 120))}</div></div>
    <label class="ec-zone"><span class="ec-lab">Ta réponse (tu peux tout changer)</span><textarea id="rep" spellcheck="true" autocapitalize="sentences">${esc(S.repTexte)}</textarea></label>
    <button class="pl-btn vert" data-act="pl:envoyer"${S.envoiEnCours ? ' disabled' : ''}>${S.envoiEnCours ? 'Un instant…' : 'Envoyer à ' + esc(court((c.titre || '').replace(/<.*$/, '').trim(), 22))}</button>
    <button class="pl-btn blanc" data-act="pl:valider"${S.envoiEnCours ? ' disabled' : ''}>Garder en brouillon</button>
    <p class="ec-note">« Envoyer » part seulement quand tu appuies. « Garder en brouillon » le met dans Outlook sans l’envoyer.</p>
    ${br.lien ? `<a class="pl-lien" href="${esc(pcMail(br.lien))}" target="_blank" rel="noopener">Ouvrir dans Outlook</a>` : ''}</div>`;
}

function ecranRepondre() {
  const c = file()[0];
  if (!c || c.genre !== 'mail' || !c.src.question) { S.ecran = 'carte'; return ecranCarte(); }
  return `<div class="pl-ecran pl-ecrire"><div class="pl-haut"><button class="pl-rond" data-act="pl:carte" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${esc(court(c.titre, 26))}</span></div>
    <div class="ec-question"><span class="ec-lab">Claude te demande</span>${esc(c.src.question)}</div>
    <label class="ec-zone"><span class="ec-lab">Ta réponse, en quelques mots</span><textarea id="repc" spellcheck="true" autocapitalize="sentences">${esc(S.repClaude || '')}</textarea></label>
    <button class="pl-btn bleu" data-act="pl:donner"${S.envoiEnCours ? ' disabled' : ''}>${S.envoiEnCours ? 'Un instant…' : 'Donner ma réponse à Claude'}</button>
    <p class="ec-note">Claude prépare ensuite le mail. Rien n’est envoyé.</p></div>`;
}

async function donnerReponse() {
  const c = file()[0];
  if (!c || c.genre !== 'mail' || S.envoiEnCours) return;
  const el = document.getElementById('repc');
  const t = ((el && el.value) || S.repClaude || '').trim();
  if (!t) { toast('Écris ta réponse d’abord.', true); return; }
  S.envoiEnCours = true; rendu();
  try {
    await api('/api/journal?id=' + encodeURIComponent(c.src.rowId), { method: 'PATCH', body: { reponseClaude: t } });
    c.src.enPrepa = true; c.src.question = null;
    S.repClaude = ''; S.ecran = 'carte';
    toast('Claude a ta réponse. Le mail arrive prêt dans quelques minutes.');
  } catch (e) {
    if (e.message !== 'login') toast(e.message, true);
  } finally { S.envoiEnCours = false; rendu(); }
}

async function validerReponse() {
  const c = file()[0];
  if (!c || c.genre !== 'mail' || S.envoiEnCours) return;
  const el = document.getElementById('rep');
  const t = ((el && el.value) || S.repTexte || '').trim();
  if (!t) { toast('La réponse est vide.', true); return; }
  S.envoiEnCours = true; rendu();
  try {
    const d = await api('/api/journal?id=' + encodeURIComponent(c.src.rowId), { method: 'PATCH', body: { brouillon: t } });
    S.brouil[c.src.rowId].texte = t;
    if (d && d.lien) { S.brouil[c.src.rowId].lien = d.lien; c.src.brouillon = d.lien; }
    S.repTexte = null; S.ecran = 'carte'; S.repOk = c.src.rowId;
    toast('Brouillon prêt dans Outlook. Rien n’est envoyé.');
  } catch (e) {
    if (e.message !== 'login') toast(e.message, true);
  } finally { S.envoiEnCours = false; rendu(); }
}

// Bouton « Envoyer » : seul l'appui de Franck envoie (jeton Outlook de son appareil). Claude ne peut pas le faire.
async function envoyerReponse() {
  const c = file()[0];
  if (!c || c.genre !== 'mail' || S.envoiEnCours) return;
  const el = document.getElementById('rep');
  const t = ((el && el.value) || S.repTexte || '').trim();
  if (!t) { toast('La réponse est vide.', true); return; }
  S.envoiEnCours = true; rendu();
  try {
    await api('/api/journal?id=' + encodeURIComponent(c.src.rowId), { method: 'PATCH', body: { envoyer: true, texte: t } });
    S.repTexte = null;
    retires.add(c.cle);
    if (S.home && S.home.mails) S.home.mails.liste = (S.home.mails.liste || []).filter((m) => m.rowId !== c.src.rowId);
    S.ecran = file().length ? 'carte' : 'vide';
    toast('Mail envoyé.');
  } catch (e) {
    if (e.message !== 'login') toast(e.message, true);
  } finally { S.envoiEnCours = false; rendu(); }
}

// ---------- « Claude s'en occupe » (04/11, 0 h 05) : Claude fait tout ce qu'il peut sur la tâche avec ses outils,
// puis dit en 2 phrases ce qui reste à Franck (une seule action) ou lui pose UNE question.
function ecranAide() {
  const A = S.aide || {};
  return `<div class="pl-ecran pl-ecrire"><div class="pl-haut"><button class="pl-rond" data-act="pl:carte" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">Claude s’en occupe</span></div>
    <div class="v2-bloc"><div class="v2-blab">LA TÂCHE</div><div class="v2-btxt">${esc(A.titre || '')}</div></div>
    <div class="v2-bloc rep"><div class="v2-blab">${A.fini ? 'CLAUDE' : 'CLAUDE TRAVAILLE…'}</div><div class="v2-btxt">${esc(A.texte || (A.err ? 'Claude n’est pas joignable, réessaie.' : 'Je regarde ce que je peux faire.'))}</div></div>
    ${A.fini ? `<label class="ec-zone"><span class="ec-lab">Ta réponse, si Claude te demande quelque chose</span><textarea id="aiderep" autocapitalize="sentences"></textarea></label>
      <button class="pl-btn blanc" data-act="pl:aiderep">Répondre à Claude</button>
      <div class="pl-deux"><button class="pl-btn blanc" data-act="pl:carte">Retour</button><button class="pl-btn vert" data-act="pl:fait">Fait</button></div>` : ''}</div>`;
}
async function lancerAide(question) {
  const A = S.aide; A.texte = ''; A.fini = false; A.err = null; rendu();
  try {
    const r = await fetch('/api/voix', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'claude_flux', question, fil: A.fil.slice(-8), rapide: true }) });
    if (!r.ok || !r.body) throw new Error('injoignable');
    const rd = r.body.getReader(), dec = new TextDecoder();
    let l = '';
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      l += dec.decode(value, { stream: true });
      let k;
      while ((k = l.indexOf('\n')) >= 0) {
        const x = l.slice(0, k); l = l.slice(k + 1);
        let m; try { m = JSON.parse(x); } catch { continue; }
        if (m.t) { A.texte += m.t; if (S.ecran === 'aide') rendu(); }
        if (m.erreur) A.err = m.erreur;
        if (m.fin && m.modif) charger().catch(() => {});
      }
    }
  } catch (e) { A.err = e.message; }
  A.fil.push({ qui: 'moi', texte: question }, { qui: 'claude', texte: A.texte }); // format attendu par le serveur (qui/texte)
  A.fini = true; if (S.ecran === 'aide') rendu();
}
function demarrerAide() {
  const c = file()[0];
  if (!c) return;
  S.aide = { titre: c.titre, fil: [] }; S.ecran = 'aide'; window.scrollTo(0, 0);
  lancerAide(`Tâche de Franck à régler : « ${c.titre} »${c.src && c.src.parent ? ' (dossier ' + nomProjet(c.src.parent) + ')' : ''}.
Fais toi-même, avec tes outils, tout ce que tu peux pour la régler (chercher l'info, préparer un brouillon de mail, mettre à jour Notion…). Rien d'envoyé, supprimé ou payé.
Ensuite réponds en 2 phrases courtes maximum, en tutoyant : ce que tu as fait, puis la SEULE action concrète qui reste à Franck (ou une seule question si tu as besoin de lui). Pas de jargon. Si tout est réglé, coche la tâche et dis-le.`);
}

// ---------- Mails : liste « à répondre » + écran « Dicter la réponse » ----------
const mailsAR = () => ((S.home && S.home.mails && S.home.mails.liste) || []).filter((m) => m && m.rowId);
const nomCourt = (t) => court(String(t || 'Mail').replace(/^.*\bpour\s+/i, ''), 32);
// Accueil (décision du 04/11 16 h 39) : une ligne simple par mail « Qui · sujet », un appui ouvre directement le mail sur l'iPhone, aucune page derrière
function mailsAccueil() {
  const ms = mailsAR().slice(0, 3);
  if (!ms.length) return '';
  const objet = (t) => court(String(t || '').replace(/^\s*((re|tr|fw|fwd)\s*:\s*)+/i, '').replace(/[*]+/g, '').replace(/^vous avez reçu une? /i, '').trim(), 30);
  const qui = (d) => { const t = String(d || 'Mail'); const m = t.match(/@([a-z0-9-]+)\./i); return court(String(m && !/\s/.test(t) ? m[1] : t).replace(/^.*\bpour\s+/i, ''), 22); };
  return ms.map((m) => {
    const mr = chargerMailRecu(m);
    const id = m.msgid || mr.msgid;
    const href = id && IOS ? 'message://' + encodeURIComponent(id) : (pcMail(mr.lien) || (IOS ? 'message://' : 'https://outlook.office.com/mail/'));
    const ext = /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '';
    // 2 choix (04/11 22 h 33) : la ligne ouvre le mail, le bouton ✦ ouvre Claude avec la demande prête (il lit le mail et prépare la suite)
    const qc = lienClaudeQ(msgClaude(`Mail de ${m.de || 'quelqu’un'} · « ${m.sujet || ''} »${m.heure ? ' (' + m.heure + ')' : ''}`));
    return `<div style="display:flex;gap:8px;margin-top:10px"><a href="${esc(href)}"${ext} style="flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:12px 16px;border:1.5px solid #CFCDC6;border-radius:16px;background:#fff;text-decoration:none;color:#23262B;font-size:19px;white-space:nowrap;overflow:hidden"><span aria-hidden="true">✉️</span><b style="font-weight:600">${esc(qui(m.de))}</b><span style="color:#5A5E66;overflow:hidden;text-overflow:ellipsis">· ${esc(objet(m.sujet))}</span></a><a href="${esc(qc)}" aria-label="Traiter ce mail avec Claude" style="flex:none;display:flex;align-items:center;justify-content:center;padding:0 14px;border-radius:16px;background:#3A62B8;color:#fff;text-decoration:none;font-size:17px;font-weight:600">✦ Claude</a></div>`;
  }).join('');
}
function ecranMails() {
  const ms = mailsAR();
  let h = `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">Mails à répondre : ${ms.length}</span></div>`;
  if (!ms.length) h += `<div class="pl-centre"><div class="pl-dans">Aucun mail en attente.</div></div>`;
  // une ligne courte par mail : qui · l'objet (pas de bla-bla) ; un appui ouvre directement le mail dans l'appli Mail
  const objet = (t) => court(String(t || '').replace(/^\s*((re|tr|fw|fwd)\s*:\s*)+/i, '').replace(/[*]+/g, '').replace(/^vous avez reçu une? /i, '').trim(), 42);
  const qui = (d) => { const t = String(d || 'Mail'); const m = t.match(/@([a-z0-9-]+)\./i); return nomCourt(m && !/\s/.test(t) ? m[1] : t); };
  for (const m of ms) {
    const mr = chargerMailRecu(m);
    const id = m.msgid || mr.msgid;
    const lien = id && IOS ? 'message://' + encodeURIComponent(id) : '';
    h += `<div class="pl-carte" style="margin-top:10px;padding:12px 14px;display:flex;align-items:center;gap:10px">
      ${lien ? `<a href="${esc(lien)}" style="flex:1;min-width:0;text-decoration:none;color:inherit">` : `<button data-act="pl:dicter:${esc(m.rowId)}" style="flex:1;min-width:0;text-align:left;border:0;background:none;font-family:inherit;color:inherit;padding:0">`}
        <div style="font-size:19px;font-weight:600">${esc(qui(m.de))}</div><div style="font-size:17px;color:#4A4E56;margin-top:2px">${esc(objet(m.sujet))}</div>
      ${lien ? '</a>' : '</button>'}
      <button data-act="pl:pasrep:${esc(m.rowId)}" aria-label="Pas besoin de répondre" style="border:1.5px solid #CFCDC6;background:#fff;border-radius:22px;min-width:44px;height:44px;font-size:18px;color:#5A5E66">✓</button></div>`;
  }
  h += `<p class="ec-note" style="text-align:center">Touche un mail pour l'ouvrir dans Mail · ✓ = pas besoin de répondre</p>`;
  return h + '</div>';
}
function ecranDicter() {
  const m = mailsAR().find((x) => x.rowId === S.dicteId);
  if (!m) { S.ecran = 'mails'; return ecranMails(); }
  const mr = chargerMailRecu(m);
  const ouvrir = mr.msgid && IOS ? `<a class="pl-btn bleu" style="margin-top:12px" href="${esc('message://' + encodeURIComponent(mr.msgid))}">Ouvrir dans Mail</a>` : '';
  return `<div class="pl-ecran pl-ecrire"><div class="pl-haut"><button class="pl-rond" data-act="pl:mails" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${esc(nomCourt(m.de))}</span></div>
    <div class="v2-bloc"><div class="v2-blab">IL VEUT</div><div class="v2-btxt">${esc(mr.resume || (mr.etat === 'charge' ? 'Je lis le mail…' : court(m.sujet || '', 120)))}</div></div>
    ${ouvrir || `<p class="ec-note">Ouvre l'appli Mail pour répondre.</p>`}
    <button class="pl-btn blanc" style="margin-top:10px" data-act="pl:pasrep">Pas besoin de répondre</button></div>`;
}
async function ecrireDicte() {
  const el = document.getElementById('dicte');
  const t = ((el && el.value) || '').trim();
  if (!t) { toast('Dis d’abord ce que tu veux répondre.', true); return; }
  S.dicteTexte = t; S.envoiEnCours = true; rendu();
  try {
    const d = await api('/api/journal?id=' + encodeURIComponent(S.dicteId), { method: 'PATCH', body: { dicter: t } });
    S.dicteFait = { id: S.dicteId, texte: d.texte || '' }; S.dicteTexte = '';
  } catch (e) { if (e.message !== 'login') toast(e.message, true); }
  finally { S.envoiEnCours = false; rendu(); }
}
// « Plus tard » : la liste des cartes reportées, avec un gros bouton pour les remettre maintenant
function ecranTard() {
  const cs = placard(true);
  let h = `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">Plus tard : ${cs.length}</span></div>`;
  if (!cs.length) h += `<div class="pl-centre"><div class="pl-dans">Rien de mis à plus tard.</div></div>`;
  for (const c of cs) h += `<article class="pl-carte" style="margin-top:14px"><span class="pl-etq" style="color:${c.coul};background:${c.coul}17">${esc(c.etiquette)}</span>
      <h1>${esc(c.genre === 'mail' ? court(String(c.titre).replace(/^.*\bpour\s+/i, ''), 32) : c.titre)}</h1>
      <button class="pl-btn bleu" style="margin-top:12px" data-act="pl:remettre:${esc(c.cle)}">Remettre maintenant</button></article>`;
  return h + '</div>';
}
function ecranVide() {
  if (triDu()) return ecranTriAsk(true);
  if (ideesDues() && Date.now() >= (ideesEtat().revient || 0)) return ecranIdeeAsk();
  return `<div class="pl-ecran pl-vide"><span class="pl-ok">${IC.ok}</span><div class="pl-titre">Placard vide</div><div class="pl-sous">Tout est réglé pour aujourd’hui.</div>
    <button class="pl-btn blanc" data-act="pl:home">Accueil</button></div>`;
}

function ecranBrief() {
  const s = B.steps[0] || { rv: [], cs: [], jour: '', reste: 0 };
  const hp = new Date().getHours();
  const salut = hp < 12 ? 'Bonjour' : hp < 18 ? 'Bon après-midi' : 'Bonsoir';
  const ciel = `<div class="lv-ciel" aria-hidden="true"><div class="lv-soleil"></div><div class="lv-halo"></div>${Array.from({ length: 14 }, (_, i) => `<i class="lv-etoile" style="left:${(i * 37) % 100}%;top:${(i * 53) % 45}%;animation-delay:${(i % 5) * 0.4}s"></i>`).join('')}<div class="lv-colline"></div></div>`;
  if (B.phase !== 'prog') {
    return `<div class="br lv" data-act="br:debut">${ciel}<div class="lv-milieu"><div class="lv-salut">${salut} Franck</div><div class="lv-jour">${esc(s.jour)}</div>
      <button class="lv-go" data-act="br:debut">☀️ Commencer ma journée</button><button class="lv-passer" data-act="br:passer">Passer</button></div></div>`;
  }
  const rv = (s.rv || []).map((x, i) => `<div class="lv-carte" style="animation-delay:${0.3 + i * 0.35}s"><span class="lv-ico">${x.type === 'Agenda' ? '🕒' : estMail(x) ? '✉️' : '📌'}</span><span class="lv-txt"><b>${esc(fmtHeure(heureDe(x)).trim())}</b> ${esc(court(x.title, 60))}</span></div>`).join('')
    || '<div class="lv-carte" style="animation-delay:.3s"><span class="lv-ico">🌿</span><span class="lv-txt">Aucun rendez-vous : journée libre</span></div>';
  const d0 = 0.3 + Math.max(1, (s.rv || []).length) * 0.35;
  const p = s.cs && s.cs[0] ? `<div class="lv-carte prio" style="animation-delay:${d0}s"><span class="lv-ico">🎯</span><span class="lv-txt"><small>Ta priorité</small>${esc(court(s.cs[0].titre, 90))}</span></div>` : '';
  const total = `<div class="lv-total" style="animation-delay:${d0 + 0.4}s">${s.reste ? `${s.reste} chose${s.reste > 1 ? 's' : ''} à faire aujourd’hui. Tu vas y arriver 💪` : 'Rien d’obligatoire aujourd’hui. Profite 🌞'}</div>`;
  return `<div class="br lv prog" data-act="br:passer">${ciel}<div class="lv-milieu"><div class="lv-salut petit">${esc(s.jour)}</div>
    <div class="lv-prog">${rv}${p}${total}</div><button class="lv-go" style="animation-delay:${d0 + 0.8}s" data-act="br:passer">C’est parti 🚀</button></div></div>`;
}

// « Ta journée » : aujourd'hui, ou un autre jour en glissant (gauche = jour suivant, droite = jour d'avant)
// Habitudes du jour (décision du 04/11 16 h 47) : seulement dans Journée, jamais dans le Placard ; elles comptent dans la jauge
const JOURS_COURTS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
function lundiDe(iso) { const d = new Date(iso + 'T12:00:00'); return plusJours(iso, -((d.getDay() + 6) % 7)); }
function habFaite(x) { return !!x.faitLe && (x.frequence === 'Chaque semaine' ? x.faitLe >= lundiDe(auj()) : x.faitLe === auj()); }
function habitudesDuJour() {
  const j = JOURS_COURTS[new Date(auj() + 'T12:00:00').getDay()];
  return S.items.filter((x) => x.type === 'Habitude' && !x.archived && (!(x.jours && x.jours.length) || x.jours.includes(j)))
    .filter((x) => x.frequence !== 'Chaque semaine' || !x.faitLe || x.faitLe === auj() || x.faitLe < lundiDe(auj()))
    .sort((p, q) => (heureDe(p) || '99').localeCompare(heureDe(q) || '99') || (p.title || '').localeCompare(q.title || '', 'fr'));
}
// Jauge de la journée (décisions du 04/11) : réglé aujourd'hui sur (réglé + reste), rendez-vous et habitudes du jour compris.
// 06/11 : la même jauge en haut de « Journée », avec la liste de tout ce qu'elle compte ; toucher la jauge de l'accueil ouvre Journée.
function jaugeDetail() {
  const a = auj(), now = Date.now();
  const cs = placard(), rdvj = aHeureFixe().filter((x) => x.type === 'Agenda');
  const passe = (x) => { const d = new Date(x.date.start).getTime(); return (x.date.end && x.date.end.length > 10 ? new Date(x.date.end).getTime() : d + 30 * 60000) <= now; };
  const hb = habitudesDuJour();
  const cochees = taches().filter((x) => x.archived && x.faitLe === a);
  // 06/11 10 h 09 : chaque mail traité aujourd'hui par Franck compte comme réglé (pas les mails rangés la nuit)
  const mailsFaits = (S.home && S.home.mailsTraitesAuj) || 0;
  // 16/11 23 h 30 (Franck : « pourquoi encore 27 ? ») : l'anneau ne compte que ce que l'accueil montre —
  // tâches à faire (du jour + dépassées), échéances, rendez-vous du jour, habitudes ; plus les dossiers « à lancer » ou
  // « sans suite », ni les mails (un mail à traiter est une tâche)
  const ph = photo();
  const fj = cochees.length + rdvj.filter(passe).length + hb.filter(habFaite).length;
  const tj = fj + ph.taches.length + ph.dues.length + rdvj.filter((x) => !passe(x)).length + hb.filter((x) => !habFaite(x)).length;
  return { cs, rdvj, hb, cochees, mailsFaits, passe, fj, tj, pj: tj ? Math.round((fj / tj) * 100) : 0 };
}
function jaugeHtml(cliquable) {
  const { fj, tj, pj } = jaugeDetail();
  if (!tj) return '';
  const tag = cliquable ? 'button' : 'div';
  return `<${tag} class="pl-jauge ph-jauge${pj >= 100 ? ' fini' : ''}"${cliquable ? ' data-act="v2:journee" style="border:0;padding:0;display:block;font:inherit;cursor:pointer;text-align:left"' : ''} role="progressbar" aria-valuenow="${pj}" aria-valuemin="0" aria-valuemax="100" aria-label="${fj} sur ${tj} réglés aujourd'hui${cliquable ? ', toucher pour voir le détail' : ''}"><span style="width:${Math.max(pj, 8)}%;background:${pj >= 100 ? '#2FA36B' : '#3F64C4'}">${pj >= 100 ? '✓ Bouclée' : pj >= 18 ? pj + ' %' : ''}</span></${tag}><div class="pl-jtxt">${pj >= 100 ? 'Journée bouclée 🏆' : `Reste ${tj - fj} à faire` + (pj >= 75 ? ' · tu y es presque' : pj >= 50 ? ' · plus de la moitié' : fj ? ' · bien lancé' : '')}</div>`; // 17/11 : un seul chiffre, le même que l'anneau
}
function ecranRecap() {
  const dec = S.jourVu || 0;
  const iso = plusJours(auj(), dec);
  const dl = new Date(iso + 'T12:00:00');
  const titreJour = dec === 0 ? 'Ta journée' : dec === 1 ? 'Demain' : dec === -1 ? 'Hier' : JOURS_LONG[dl.getDay()];
  const nav = `<div class="v2-nav"><button class="pl-rond" data-act="v2:jour:-1" aria-label="Jour d'avant">${IC.ret}</button><span>${JOURS_LONG[dl.getDay()]} ${dl.getDate()} ${MOIS_LONG[dl.getMonth()]}</span><button class="pl-rond v2-suiv" data-act="v2:jour:1" aria-label="Jour suivant">${IC.ret}</button></div>`;
  let h = `<div class="pl-ecran v2-glisse">${nav}<h1 class="pl-h1">${titreJour}</h1>`;
  if (dec === 0) {
    const cs = placard();
    // 06/11 : la jauge et ce qu'elle compte, ligne par ligne (✓ = réglé)
    const jd = jaugeDetail();
    if (jd.tj) {
      // 06/11 15 h : liste plus lisible — une ligne courte par élément (heure, étiquette, titre), « à faire » d'abord, « réglé » en gris en dessous
      const TAG = { mail: 'Mail', mailo: 'Mail', relance: 'Relance', rdv: 'RDV', hab: 'Habitude' };
      const ligne = (o, fait) => `<div class="jl${fait ? ' fait' : ''}"><span class="jl-h">${fait ? '✓' : esc(o.h || '')}</span>${o.tag ? `<span class="jl-tag">${o.tag}</span>` : ''}<span class="jl-t">${esc(o.t)}</span></div>`;
      const titreC = (c) => c.genre === 'relance' && c.src ? (c.src.contact ? c.src.contact + (c.src.dossier ? ' · ' + c.src.dossier : '') : c.src.dossier || c.titre) : c.titre;
      void titreC;
      // 17/11 0 h 50 (Franck : « 39 tâches, c'est quoi ce bordel », l'anneau disait 2/14) : la liste montre exactement ce que
      // l'anneau compte — tâches du jour et dépassées, relances dues, rendez-vous du jour, habitudes —, plus tout le placard.
      // Tri par heure réelle (« 9 h 30 » avant « 12 h ») ; sans heure à la fin.
      const ph = photo();
      const afaire = [], faits = [];
      // 17/11 1 h (Franck : « ça fait liste de courses ») : une icône de couleur devant chaque ligne selon ce que c'est,
      // le titre en clair, et dessous une petite ligne qui dit quand (heure, en retard, mail à traiter…)
      const GENRE = { rdv: ['🕒', 'rdv', 'Rendez-vous'], tache: ['📌', 'tache', 'Tâche'], mail: ['✉️', 'mail', 'Mail à traiter'], relance: ['⏳', 'relance', 'Échéance · on attend une réponse'], hab: ['🔁', 'hab', 'Habitude'] };
      const heure = (x) => (heureDe(x) ? fmtHeure(heureDe(x)).trim() : '');
      const sansPrefixe = (t) => String(t || '').replace(/^\s*✉️\s*/, '').replace(/^\s*(traiter le mail|mail)\s*:?\s*/i, '').replace(/^«\s*(.*?)\s*»?$/, '$1').trim() || String(t || '');
      const item = (x, g, t) => {
        const retard = g !== 'rdv' && g !== 'hab' && jourDe(x) && jourDe(x) < auj();
        const quand = retard ? 'En retard · prévue ' + libJour(jourDe(x)).toLowerCase() : heure(x) ? heure(x) + (g === 'tache' ? '' : ' · ' + GENRE[g][2]) : GENRE[g][2] === 'Tâche' ? 'Aujourd’hui' : GENRE[g][2];
        return { k: heureDe(x) || '99', g, t, sous: quand, retard };
      };
      const ligneJ = (o, fait) => `<div class="jl jl2 ${fait ? 'fait' : 'g-' + o.g}${o.retard ? ' retard' : ''}"><span class="jl-ico" aria-hidden="true">${fait ? '✓' : GENRE[o.g][0]}</span><span class="jl-c"><span class="jl-t">${esc(o.t)}</span>${o.sous ? `<span class="jl-s">${esc(o.sous)}</span>` : ''}</span></div>`;
      jd.rdvj.forEach((x) => (jd.passe(x) ? faits : afaire).push(item(x, 'rdv', x.title)));
      jd.hb.forEach((x) => (habFaite(x) ? faits : afaire).push(item(x, 'hab', x.title)));
      ph.taches.forEach((x) => afaire.push(estMail(x) ? item(x, 'mail', sansPrefixe(x.title)) : item(x, 'tache', x.title)));
      ph.dues.forEach((x) => afaire.push({ k: '99', g: 'relance', t: x.contact ? x.contact + (x.dossier ? ' · ' + x.dossier : '') : x.dossier || x.title || '', sous: GENRE.relance[2] }));
      jd.cochees.forEach((x) => faits.push({ g: 'tache', t: x.title }));
      if (jd.mailsFaits) faits.push({ g: 'mail', t: jd.mailsFaits + ' mail' + (jd.mailsFaits > 1 ? 's traités' : ' traité') + ' aujourd’hui' });
      // en retard d'abord, puis par heure, puis le reste
      afaire.sort((p, q) => (q.retard ? 1 : 0) - (p.retard ? 1 : 0) || p.k.localeCompare(q.k));
      void ligne;
      h += jaugeHtml(false)
        + `<div class="rc-lab bleu">À FAIRE</div><div class="jl-bloc">` + (afaire.map((o) => ligneJ(o, false)).join('') || '<div class="jl fait"><span class="jl-t">Rien, tout est réglé</span></div>') + '</div>'
        + (faits.length ? `<div class="rc-lab vert">DÉJÀ RÉGLÉ</div><div class="jl-bloc">` + faits.map((o) => ligneJ(o, true)).join('') + '</div>' : '');
    }
    const rv = aHeureFixe().filter((x) => new Date(x.date.end && x.date.end.length > 10 ? x.date.end : x.date.start).getTime() > Date.now() - 30 * 60000);
    h += '<div class="rc-lab rose">RENDEZ-VOUS</div>' + (rv.length ? rv.slice(0, 5).map((x) => `<div class="rc-l">${fmtHeure(heureDe(x)).trim()} · ${esc(court(x.title, 40))}</div>`).join('') : '<div class="rc-l doux">Aucun</div>');
    const hb = habitudesDuJour();
    if (hb.length) h += '<div class="rc-lab bleu">HABITUDES</div>' + hb.map((x) => { const f = habFaite(x); return `<button class="rc-l" data-act="v2:hab:${esc(x.id)}" aria-pressed="${f}" style="display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;font:inherit;color:inherit;text-align:left;padding-left:0"><span style="flex:none;width:26px;height:26px;border-radius:50%;border:2px solid ${f ? '#2FA36B' : '#CFCDC6'};background:${f ? '#2FA36B' : '#fff'};color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px">${f ? '✓' : ''}</span><span${f ? ' style="color:#8A8E96;text-decoration:line-through"' : ''}>${esc(court(x.title, 38))}</span></button>`; }).join('');
    if (cs.length) {
      h += '<div class="rc-lab bleu">LES 3 IMPORTANTES</div>' + cs.slice(0, 3).map((c, i) => `<div class="rc-l">${i + 1}. ${esc(court(c.titre, 40))}</div>`).join('');
      if (cs.length > 3) h += `<div class="rc-et">Et ${cs.length - 3} petite${cs.length - 3 > 1 ? 's choses' : ' chose'} dans ton placard.</div>`;
    } else h += '<div class="rc-et">Ton placard est vide.</div>';
    // 16/11 23 h 45 (décision de Franck) : le journal de ce que Claude a fait (Journal Mon QG, 2 derniers jours) vit ici, replié ;
    // il n'est plus sur l'accueil (doublon). Les décisions et l'historique complet restent dans Notion (mémoire de Claude).
    const act = ((S.home && S.home.activite) || []).filter((a) => a.texte && a.quand && jourIso(new Date(a.quand)) >= plusJours(auj(), -1)).slice(0, 30);
    if (act.length) h += `<details class="rc-act"><summary>🤖 Ce que Claude a fait (${act.length})</summary>${act.map((a) => `<div class="rc-l"><span class="doux">${esc(new Date(a.quand).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h '))}</span> · ${esc(court(a.texte, 110))}</div>`).join('')}</details>`;
    h += `<div class="pl-pousse"></div><button class="pl-btn bleu" data-act="pl:go">Commencer</button><button class="pl-lien" data-act="pl:brief">Revoir le brief</button>`;
  } else {
    const duJour = S.items.filter((x) => (x.type === 'Agenda' || x.type === 'Tâche') && jourDe(x) === iso && (dec > 0 ? !x.archived : true));
    const rv = duJour.filter((x) => x.type === 'Agenda' || heureDe(x)).sort((p, q) => heureDe(p).localeCompare(heureDe(q)));
    const ts = duJour.filter((x) => x.type === 'Tâche' && !heureDe(x));
    h += '<div class="rc-lab rose">RENDEZ-VOUS</div>' + (rv.length ? rv.map((x) => `<div class="rc-l">${heureDe(x) ? fmtHeure(heureDe(x)).trim() : 'Journée'} · ${esc(court(x.title, 40))}</div>`).join('') : '<div class="rc-l doux">Aucun</div>');
    h += '<div class="rc-lab bleu">TÂCHES</div>' + (ts.length ? ts.map((x) => `<div class="rc-l${x.archived ? ' doux' : ''}">${x.archived ? '✓ ' : ''}${esc(court(x.title, 44))}</div>`).join('') : '<div class="rc-l doux">Aucune</div>');
    h += `<div class="pl-pousse"></div><button class="pl-lien" data-act="v2:jour:0">Revenir à aujourd’hui</button>`;
  }
  return h + '</div>';
}

function bandeToast() {
  if (!P.toast) return '';
  return `<div class="pl-toast" role="status"><span>${esc(P.toast.msg)}</span><button data-act="pl:annuler">Annuler</button></div>`;
}

/* ==========================================================================
   V2 (03/11, maquette « Ajouter à la voix + trier les sans date ») :
   Ajouter (voix ou clavier → « Je propose » → OK), tri des tâches sans date (un jour sur deux),
   J'attends (rempli aussi tout seul par les mails envoyés), Mes dossiers en deux listes.
   Ligne directrice : Franck fait le moins de choses possible.
   ========================================================================== */
const sansAcc2 = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const KINDS = ['Tâche', 'Idée', 'Dossier', 'Rendez-vous', 'J’attends'];

/* ---------- J'attends ---------- */
function attentesV2() {
  const r = relances();
  // 06/11 10 h : classées par date de relance, la plus proche (ou en retard) en haut ; sans date à la fin
  const cle = (x) => (x.prochaine_relance || '9999').slice(0, 10) + (x.envoye_le || '');
  return (r.toutes || []).filter((x) => !retires.has('w:' + x.id)).sort((p, q) => cle(p).localeCompare(cle(q)));
}
function projetDeNom(nom) {
  const n = sansAcc2(nom);
  if (!n) return null;
  const ps = projets();
  return ps.find((p) => sansAcc2(p.title) === n) || ps.find((p) => { const t = sansAcc2(p.title); return t.length >= 4 && (n.includes(t) || t.includes(n)); }) || null;
}

function ecranAttends() {
  const ls = attentesV2();
  let h = `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${ls.length} en attente</span></div>
    <h1 class="pl-h1">J’attends</h1><p class="v2-indice">Tout ce qu’on te doit. La prochaine relance en haut.</p>`;
  if (!ls.length) h += '<div class="v2-vide">Personne ne te doit rien en ce moment.</div>';
  for (const x of ls) {
    const n = x.envoye_le ? joursDepuis(x.envoye_le) : null;
    const pr = x.prochaine_relance ? x.prochaine_relance.slice(0, 10) : '';
    const proch = !pr ? '' : pr <= auj() ? 'Relance prévue aujourd’hui' : 'Relance prévue ' + libJour(pr).toLowerCase();
    h += `<div class="v2-ligne"><div class="qui">${esc(x.contact || 'Quelqu’un')}${n !== null ? ' · depuis ' + n + ' jour' + (n > 1 ? 's' : '') : ''}</div>
      <div class="quoi">${esc(x.dossier)}</div>${proch ? `<div class="proch">${proch}</div>` : ''}
      <button class="pl-btn vert" data-act="v2:recu:${x.id}">Reçu</button></div>`;
  }
  return h + '</div>';
}

async function recu(id) {
  const r = relances();
  if (!(r.toutes || []).some((w) => w.id === id)) return;
  try {
    await agirRelance(id, 'recu');
    toast('Reçu. Une carte t’attend dans le placard.');
    charger({ items: true }); // la carte « Lire la réponse » créée par le serveur
  } catch (e) { erreurToast(e); }
}

/* ---------- Mes dossiers : À moi / En attente ---------- */
// Dossier lancé sans aucune tâche ouverte ni attente : « sans suite » (décision du 04/11 : il y a toujours une prochaine étape)
function sansSuite() {
  const ts = taches(), att = attentesV2();
  return projets().filter((p) => !/^·\s/.test(p.title || '')).filter((p) => (p.projState === 'En cours' || p.projState === 'En attente')
    && !ts.some((x) => x.parent === p.id && ouvert(x))
    && !att.some((w) => { const q = projetDeNom(w.projet); return q && q.id === p.id; }));
}
// 08/11 (décision de Franck) : deux blocs. « En cours » = tout dossier lancé, jusqu'à ce qu'il soit fini, qu'il soit à Franck
// d'agir ou qu'il attende quelqu'un (« Attend Untel » écrit dessous). « Pas lancés » = dossiers pas encore démarrés.
function dossiersV2() {
  const ts = taches(), att = attentesV2();
  const encours = [], pasLances = [];
  // 17/11 (brief étape 2) : petits sujets suivis par Claude (titre commençant par « · ») : cachés de la liste, Claude les retrouve
  for (const p of projets().filter((q) => !/^·\s/.test(q.title || ''))) {
    const lies = ts.filter((x) => x.parent === p.id);
    const ouvertes = lies.filter(ouvert).sort(trierDate);
    const pc = lies.length ? Math.round(((lies.length - ouvertes.length) / lies.length) * 100) : 0;
    const qui = att.filter((w) => { const q = projetDeNom(w.projet); return q && q.id === p.id; })
      .sort((a, b) => String(a.envoye_le || '9').localeCompare(String(b.envoye_le || '9')));
    const d = { p, pc, total: lies.length, next: ouvertes[0] ? ouvertes[0].title : '' };
    if (qui.length) { const w = qui[0], n = w.envoye_le ? joursDepuis(w.envoye_le) : null; d.attend = 'Attend ' + (w.contact || 'une réponse') + (n !== null ? ' depuis ' + n + ' jour' + (n > 1 ? 's' : '') : ''); }
    // 08/11 : le bloc suit l'état du dossier (Franck le change en glissant d'un bloc à l'autre)
    if (!p.projState || p.projState === 'À lancer') { d.why = jourDe(p) ? 'À lancer ' + libJour(jourDe(p)).toLowerCase() : 'Pas encore lancé'; pasLances.push(d); }
    else encours.push(d);
  }
  encours.sort((a, b) => b.pc - a.pc || a.p.title.localeCompare(b.p.title, 'fr'));
  pasLances.sort((a, b) => a.p.title.localeCompare(b.p.title, 'fr'));
  return { encours, pasLances };
}

// 08/11 : lignes fines (barre, %, « À faire ») ; ordre de Franck (champ « Ordre » Notion) sinon avancement ; appui long + glisser
const parOrdre = (l) => l.map((d, i) => ({ ...d, i })).sort((a, b) => (typeof a.p.order === 'number' ? a.p.order : 1e9 + a.i) - (typeof b.p.order === 'number' ? b.p.order : 1e9 + b.i));
function ecranDossiers() {
  const r = dossiersV2(), enc = parOrdre(r.encours), pas = parOrdre(r.pasLances);
  const ligne = (d, doux) => {
    const sous = doux ? esc(d.why || '') : (d.next ? 'À faire : ' + esc(court(d.next, 70)) : d.attend ? '' : 'Prochaine étape à décider');
    return `<button class="dl${doux ? ' doux' : ''}" data-act="v2:dos:${d.p.id}" data-pid="${d.p.id}"><span class="dl-nom">${esc(d.p.title)}</span>
    ${!doux && d.total ? `<span class="dl-jg"><span class="dl-barre" aria-hidden="true"><span style="width:${d.pc}%"></span></span><span class="dl-pc">${d.pc} %</span></span>` : ''}
    ${sous ? `<span class="dl-sous">${sous}</span>` : ''}${!doux && d.attend ? `<span class="dl-sous dl-att">${esc(d.attend)}</span>` : ''}</button>`;
  };
  let h = `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${enc.length + pas.length} dossiers</span></div>
    <h1 class="pl-h1">Mes dossiers</h1><p class="pl-aide" style="margin:0 0 6px">Appui long puis glisse : change l'ordre, ou passe le dossier dans l'autre bloc</p><div class="dl-liste">`;
  h += `<div class="rc-lab bleu dl-sep" data-bloc="encours" style="margin-top:0">EN COURS (${enc.length})</div>`;
  h += enc.map((d) => ligne(d, false).replace('class="dl', 'data-bloc="encours" class="dl')).join('');
  h += `<div class="rc-lab rose dl-sep" data-bloc="pas" style="margin-top:14px">PAS LANCÉS (${pas.length})</div>`;
  h += pas.map((d) => ligne(d, true).replace('class="dl', 'data-bloc="pas" class="dl')).join('');
  h += '</div>';
  return h + '</div>';
}
const DL = { t: null, el: null, y0: 0, fin: 0 };
function dlDebut(el, y) {
  clearTimeout(DL.t);
  DL.t = setTimeout(() => {
    DL.el = el; DL.y0 = y; el.classList.add('dl-prise');
    if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* rien */ }
  }, 400);
}
function dlBouge(y) {
  const el = DL.el; if (!el) return false;
  const liste = el.parentNode, autres = [...liste.children].filter((x) => x !== el && (x.classList.contains('dl') || (x.classList.contains('dl-sep') && x !== liste.firstElementChild)));
  el.style.transform = `translateY(${y - DL.y0}px)`;
  const r = el.getBoundingClientRect(), mil = r.top + r.height / 2;
  const apres = autres.find((o) => { const q = o.getBoundingClientRect(); return mil < q.top + q.height / 2; }) || null;
  if (el.nextElementSibling !== apres || (apres === null && liste.lastElementChild !== el)) {
    const avant = el.offsetTop;
    liste.insertBefore(el, apres);
    DL.y0 += el.offsetTop - avant; el.style.transform = `translateY(${y - DL.y0}px)`;
  }
  return true;
}
function dlFin() {
  clearTimeout(DL.t);
  const el = DL.el; if (!el) return;
  DL.el = null; DL.fin = Date.now();
  el.classList.remove('dl-prise'); el.style.transform = '';
  const appels = [], rang = { encours: 0, pas: 0 }; let bloc = 'encours', change = false;
  for (const x of el.parentNode.children) {
    if (x.classList.contains('dl-sep')) { bloc = x.dataset.bloc; continue; }
    const it = S.items.find((y) => y.id === x.dataset.pid); if (!it) continue;
    const corps = {}, n = ++rang[bloc];
    if (it.order !== n) { it.order = n; corps.order = n; }
    if (x.dataset.bloc !== bloc) { it.projState = bloc === 'pas' ? 'À lancer' : 'En cours'; corps.projState = it.projState; change = true; }
    if (Object.keys(corps).length) { JV.noter('i', it.id, corps); appels.push(api('/api/item?id=' + encodeURIComponent(it.id), { method: 'PATCH', body: corps }).then(() => JV.confirmer('i', it.id))); }
  }
  if (change) DL.attente = true; // redessine : compteurs et style du bloc
  if (DL.attente) { DL.attente = false; rendu(); }
  if (appels.length) Promise.all(appels).then(() => toast(change ? 'Dossier déplacé.' : 'Ordre gardé.')).catch((e) => { if (e.message !== 'login') toast('Ordre pas enregistré : ' + e.message, true); });
}
app.addEventListener('touchstart', (e) => { const el = e.target.closest && e.target.closest('.dl'); if (el) dlDebut(el, e.touches[0].clientY); }, { passive: true });
app.addEventListener('touchmove', (e) => { if (DL.el) { if (e.cancelable) e.preventDefault(); dlBouge(e.touches[0].clientY); } else clearTimeout(DL.t); }, { passive: false });
app.addEventListener('touchend', dlFin); app.addEventListener('touchcancel', dlFin);
app.addEventListener('mousedown', (e) => { const el = e.target.closest && e.target.closest('.dl'); if (el) dlDebut(el, e.clientY); });
document.addEventListener('mousemove', (e) => { if (DL.el) dlBouge(e.clientY); });
document.addEventListener('mouseup', dlFin);
app.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.dl')) e.preventDefault(); });
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('.dl') && Date.now() - DL.fin < 400) { e.preventDefault(); e.stopPropagation(); } }, true);

/* ---------- Ajouter : voix ou clavier → « Je propose » ---------- */
const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
const V = { reco: null, ecoute: false, texte: '' };

function ecranAjout() {
  return `<div class="pl-ecran pl-ecrire"><div class="pl-haut"><button class="pl-rond" data-act="v2:stop" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">Ajouter</span></div>
    <h1 class="pl-h1" style="margin-bottom:6px">Dis-le simplement</h1>
    <p class="v2-indice">Une tâche, une idée, un rendez-vous, une réponse que tu attends : je range tout seul.</p>
    ${Reco ? `<button class="v2-micro${V.ecoute ? ' on' : ''}" data-act="v2:micro" aria-label="${V.ecoute ? 'Finir' : 'Parler'}">${IC.micro}<span>${V.ecoute ? 'Je t’écoute… touche pour finir' : 'Touche et parle'}</span></button>
    ${V.ecoute && V.texte ? `<div class="v2-entendu">« ${esc(V.texte)} »</div>` : ''}` : ''}
    <label class="ec-zone" style="min-height:0"><span class="ec-lab">${Reco ? 'Ou écris-le' : 'Écris-le, ou touche le micro du clavier pour parler'}</span><textarea id="ajtexte" rows="3" spellcheck="true" autocapitalize="sentences" placeholder="ex. appeler le plombier demain 10 h" style="min-height:120px">${esc(S.ajTexte || '')}</textarea></label>
    <button class="pl-btn bleu" data-act="v2:continuer">Continuer</button></div>`;
}

function micro() {
  if (!Reco) return;
  if (V.ecoute && V.reco) { try { V.reco.stop(); } catch { /* rien */ } return; }
  const r = new Reco();
  r.lang = 'fr-FR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  V.reco = r; V.ecoute = true; V.texte = '';
  r.onresult = (e) => { V.texte = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim(); const el = app.querySelector('.v2-entendu'); if (el) el.textContent = '« ' + V.texte + ' »'; else rendu(); };
  r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Micro refusé : autorise-le, ou écris ta phrase.', true); };
  r.onend = () => {
    V.ecoute = false; V.reco = null;
    if (V.texte && S.ecran === 'ajout') lancerProposition(V.texte); else rendu();
  };
  try { r.start(); } catch { V.ecoute = false; toast('Micro indisponible : écris ta phrase.', true); }
  rendu();
}

// Franck parle, Claude range tout seul (décision 03/11 16 h 32) : lecture simple de la phrase tout de suite,
// Gemini (7 s max) affine titre, type, jour, dossier ; puis c'est rangé, avec « Changer » quelques secondes.
function lancerProposition(texte) {
  const phrase = String(texte || '').trim();
  if (!phrase) { toast('Dis ou écris ta phrase d’abord.', true); return; }
  const l = lirePhrase(phrase);
  const bas = sansAccent(phrase);
  const type = /\b(j'?attends|attends? (une |la |sa |leur )?reponse|doit me (repondre|rappeler|envoyer|renvoyer)|on me doit)\b/.test(bas) ? 'J’attends'
    : /\b(idee|et si|ce serait bien|pourquoi pas)\b/.test(bas) ? 'Idée'
    : /\b(rdv|rendez-vous|rendez vous|dejeuner avec|diner avec|reunion)\b/.test(bas) ? 'Rendez-vous' : 'Tâche';
  const p = { phrase, titre: l.titre || phrase, type, jour: l.dit ? l.jour : null, heure: l.heure || null, dossier: l.dossier || null, domaine: null, contact: null };
  S.prop = p; S.ajTexte = ''; S.ecran = 'range'; rendu();
  let fini = false;
  const finir = () => { if (fini || S.prop !== p) return; fini = true; rangerProposition(); };
  setTimeout(finir, 7000);
  api('/api/items?op=proposer', { method: 'POST', body: { texte: phrase, aujourdhui: auj(), jour: JOURS_LONG[new Date().getDay()].toLowerCase(), dossiers: projets().map((x) => ({ id: x.id, title: x.title })) } })
    .then((d) => {
      const g = d && d.proposition;
      if (g && !fini && S.prop === p) {
        p.titre = g.titre || p.titre;
        p.type = g.type === "J'attends" ? 'J’attends' : (KINDS.includes(g.type) ? g.type : p.type);
        p.jour = g.jour || (l.dit ? l.jour : null);
        p.heure = g.heure || p.heure;
        p.dossier = g.dossier || p.dossier;
        p.dossierIA = p.dossier || null;
        p.domaine = g.domaine || null;
        p.contact = g.contact || null;
      }
    })
    .catch(() => {})
    .finally(finir);
}

function ecranRange() {
  return `<div class="pl-ecran pl-vide"><span class="pl-ok v2-tourne">${IC.micro}</span><div class="pl-titre">Je range…</div>
    <div class="pl-sous">« ${esc(court(S.prop ? S.prop.phrase : '', 120))} »</div></div>`;
}

// Bandeau après rangement : « Rangé : … » + Changer (8 s)
// Barre fixe en bas : les menus toujours à portée de pouce
const ECRANS_BARRE = ['placard', 'photo', 'paquet', 'tard', 'mails', 'recap', 'attends', 'dossiers', 'vide', 'trizero'];
function barre() {
  if (!ECRANS_BARRE.includes(S.ecran)) return '';
  const b = (act, ico, lab, on, n) => `<button class="${on ? 'on' : ''}" data-act="${act}" aria-label="${lab}${n ? ' : ' + n : ''}"${on ? ' aria-current="page"' : ''}><span class="ic">${ico}${n ? `<span class="nb">${n}</span>` : ''}</span><span>${lab}</span></button>`;
  return `<nav class="v2-barre" aria-label="Menus">${b('pl:home', BI.placard, 'Placard', S.ecran === 'placard' || S.ecran === 'vide')}${b('v2:journee', BI.jour, 'Journée', S.ecran === 'recap')}${b('v2:claude', IC.micro, 'Ajouter', false)}${b('v2:attends', BI.att, 'J’attends', S.ecran === 'attends', 0)}${b('v2:dossiers', BI.dos, 'Dossiers', S.ecran === 'dossiers', 0)}</nav>`; // 17/11 : plus de pastilles chiffrées (le seul chiffre = l'anneau)
}
const BI = {
  placard: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v18M9.5 11v2M14.5 11v2"/></svg>',
  jour: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/></svg>',
  att: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/></svg>',
  dos: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
};

function bandeRange() {
  if (!S.range) return '';
  return `<div class="pl-toast v2-bas" role="status"><span>${esc(S.range.msg)}</span><button data-act="v2:changer">Changer</button></div>`;
}

function ecranPropose() {
  const p = S.prop;
  if (!p) { S.ecran = 'ajout'; return ecranAjout(); }
  const dem = plusJours(auj(), 1);
  const quand = !p.jour ? 'sans' : p.jour === auj() ? 'auj' : p.jour === dem ? 'dem' : 'autre';
  const chip = (act, lab, on) => `<button class="v2-chip${on ? ' on' : ''}" data-act="${act}" aria-pressed="${on}">${esc(lab)}</button>`;
  const hh = p.heure ? ' ·' + fmtHeure(p.heure) : '';
  const dom = p.domaine ? ' (' + p.domaine + ')' : '';
  return `<div class="pl-ecran pl-ecrire"><div class="pl-haut"><button class="pl-rond" data-act="v2:ajout" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">${p.ref ? 'Changer' : 'Je propose'}</span></div>
    <div class="v2-dit">Tu as dit : « ${esc(court(p.phrase, 160))} »</div>
    <label class="v2-titre"><span class="ec-lab">Je propose</span><input id="prop-titre" value="${esc(p.titre)}" autocomplete="off" autocapitalize="sentences"></label>
    <div class="v2-lab">C’est</div><div class="v2-chips">${KINDS.map((k) => chip('v2:type:' + k, k, p.type === k)).join('')}</div>
    ${p.type === 'J’attends' ? '' : `<div class="v2-lab">${p.type === 'Dossier' ? 'On le lance' : 'Quand'}</div><div class="v2-chips">${chip('v2:quand:auj', 'Aujourd’hui' + (quand === 'auj' ? hh : ''), quand === 'auj')}${chip('v2:quand:dem', 'Demain' + (quand === 'dem' ? hh : ''), quand === 'dem')}${quand === 'autre' ? chip('v2:quand:autre', libJour(p.jour) + hh, true) : ''}${chip('v2:quand:sans', 'Sans date', quand === 'sans')}</div>`}
    <label class="v2-dossier"><span class="v2-lab">Rangé dans</span><select id="prop-dossier"><option value="">Aucun dossier${esc(dom)}</option>${projets().map((x) => `<option value="${x.id}"${x.id === p.dossier ? ' selected' : ''}>${esc(x.title)}</option>`).join('')}</select></label>
    <div class="pl-pousse"></div>
    <button class="pl-btn bleu" data-act="v2:ok"${S.envoiEnCours ? ' disabled' : ''}>${S.envoiEnCours ? 'Un instant…' : 'OK, range-le'}</button>
    <button class="pl-lien" data-act="v2:ajout">Redire autrement</button></div>`;
}

const NOM_RANGE = { 'Tâche': 'Tâche', 'Idée': 'Idée', 'Dossier': 'Dossier', 'Rendez-vous': 'Rendez-vous', 'J’attends': 'J’attends' };
async function rangerProposition() {
  const p = S.prop;
  if (!p || S.envoiEnCours) return;
  const el = document.getElementById('prop-titre');
  const titre = ((el && el.value) || p.titre || '').trim();
  if (!titre) { toast('Le titre est vide.', true); return; }
  S.envoiEnCours = true; if (S.ecran === 'propose') rendu();
  const ancien = p.ref || null;
  try {
    let ref;
    if (p.type === 'J’attends') {
      if (ancien && ancien.kind === 'relance') await agirRelance(ancien.id, 'clos');
      const d = await api('/api/relance', { method: 'POST', body: { dossier: titre, contact: p.contact || '', projet: p.dossier ? nomProjet(p.dossier) : '' } });
      const r = relances(); r.toutes = [...(r.toutes || []), d.relance]; r.attente = (r.attente || 0) + 1;
      JV.noter('rn', d.relance.id, d.relance); JV.confirmer('rn', d.relance.id); diffuser();
      ref = { kind: 'relance', id: d.relance.id };
    } else {
      const type = p.type === 'Rendez-vous' ? 'Agenda' : p.type === 'Dossier' ? 'Projet' : p.type;
      const corps = { title: titre, type, date: p.jour ? dateNotion(p.jour, p.heure) : null, parent: p.type === 'Dossier' ? null : (p.dossier || null), ...(p.domaine ? { domain: p.domaine } : {}), ...(type === 'Projet' ? { projState: 'À lancer' } : {}) };
      if (ancien && ancien.kind === 'item') {
        await modifier(ancien.id, corps); // porte unique : dominos + mémoire en vol
        ref = ancien;
      } else {
        if (!corps.date) delete corps.date;
        if (!corps.parent) delete corps.parent;
        const d = await api('/api/items', { method: 'POST', body: corps });
        if (d.item) { S.items.push(d.item); JV.noter('n', d.item.id, d.item); JV.confirmer('n', d.item.id); diffuser(); }
        ref = { kind: 'item', id: d.item && d.item.id };
      }
    }
    // changé de famille (fiche ↔ attente) : l'ancienne est rangée, jamais supprimée
    if (ancien && ancien.kind !== ref.kind) {
      // changement de famille : l'ancienne fiche est rangée SANS dominos (sinon elle fermait la nouvelle tout de suite)
      if (ancien.kind === 'item') await modifier(ancien.id, { archived: true }, '', { dominos: false });
      else await agirRelance(ancien.id, 'clos', {}, { dominos: false });
    }
    const quand = p.type === 'J’attends' || !p.jour ? '' : ' · ' + libJour(p.jour).toLowerCase() + fmtHeure(p.heure);
    const dos = p.dossier && p.type !== 'Dossier' ? ' · ' + nomProjet(p.dossier) : '';
    // correction de rangement (décision du 04/11) : Franck a changé le dossier proposé -> gardée comme règle pour la suite
    if (ancien && p.dossier && p.type !== 'Dossier' && (p.dossierIA || null) !== p.dossier) {
      api('/api/items?op=correction', { method: 'POST', body: { phrase: p.phrase || titre, dossier: nomProjet(p.dossier), avant: p.dossierIA ? nomProjet(p.dossierIA) : '' } }).catch(() => {});
      p.dossierIA = p.dossier;
    }
    const sauve = { ...p, titre, ref, attente: false };
    clearTimeout(timers.range);
    S.range = { msg: 'Rangé : ' + NOM_RANGE[p.type].toLowerCase() + quand + dos + '. « ' + court(titre, 40) + ' »', prop: sauve };
    timers.range = setTimeout(() => { S.range = null; rendu(); }, 8000);
    S.prop = null; S.ecran = 'placard'; window.scrollTo(0, 0);
  } catch (e) {
    if (e.message !== 'login') toast('Pas rangé : ' + e.message, true);
    if (S.ecran === 'range') S.ecran = 'propose';
  } finally { S.envoiEnCours = false; rendu(); }
}
function retirerRelance(id) { const r = relances(); r.toutes = (r.toutes || []).filter((w) => w.id !== id); }

/* ---------- Tri des tâches sans date (un jour sur deux) ---------- */
const triEtat = () => lireLoc('qg2_tri', { fait: '', revient: 0, refus: 0 });
// Habitudes : jamais dans le tri (fréquence ou jours réglés, type Habitude du même nom, ou fiche recréée chaque jour sous le même titre)
function estHabitude(x) {
  if (x.frequence || (x.jours && x.jours.length)) return true;
  const t = sansAcc2(x.title);
  return S.items.some((y) => y.id !== x.id && sansAcc2(y.title) === t && (y.type === 'Habitude' || y.type === 'Tâche'));
}
function sansDate() {
  const a = auj();
  const pasPret = (x) => x.reporte && x.reporte > a;
  const ts = taches().filter((x) => !x.archived && !x.date && !pasPret(x) && !estHabitude(x)).sort((p, q) => (p.created || '').localeCompare(q.created || ''));
  const ps = projets().filter((x) => (!x.projState || x.projState === 'À lancer') && !x.date && !pasPret(x) && !taches().some((t) => t.parent === x.id && ouvert(t)));
  return [...ts, ...ps];
}
function triDu() {
  const e = triEtat();
  if (!sansDate().length) return false;
  if (e.fait && joursDepuis(e.fait) < 2) return false;
  return Date.now() >= (e.revient || 0);
}
// Vers 15 h (ou placard vide) : le tri est proposé tout seul, une fois
function proposerTriAuto() {
  if (S.ecran !== 'placard' || new Date().getHours() < 15 || !triDu()) return;
  const e = triEtat();
  if (e.propose && Date.now() - e.propose < 2 * 3600 * 1000) return;
  e.propose = Date.now(); ecrireLoc('qg2_tri', e);
  S.ecran = 'triask';
}

function ecranTriAsk(vide) {
  const n = sansDate().length;
  return `<div class="pl-ecran pl-vide">${vide ? `<span class="pl-ok">${IC.ok}</span><div class="pl-titre">Placard vide</div>` : ''}
    <div class="v2-q">On trie tes <b>${n} tâche${n > 1 ? 's' : ''} sans date</b> ? Deux minutes.</div>
    <button class="pl-btn bleu" data-act="v2:tri">On y va</button>
    <button class="pl-btn blanc" data-act="v2:pasmaintenant">Pas maintenant</button>
    <p class="ec-note">Pas maintenant : je te le repropose dans 2 h. La 2e fois, ce sera dans 2 jours.</p></div>`;
}

function prochainVendredi() { const n = (5 - new Date().getDay() + 7) % 7 || 7; return plusJours(auj(), n); }

function ecranTri() {
  const ls = sansDate();
  const x = ls[0];
  if (!x) { S.ecran = 'trizero'; return ecranTriZero(); }
  const projet = x.type === 'Projet';
  const n = joursDepuis(x.created || auj());
  const pq = (x.parent ? 'Dossier ' + nomProjet(x.parent) + '. ' : '') + (n === 0 ? 'Ajoutée aujourd’hui.' : 'Sans date depuis ' + (n >= 14 ? Math.round(n / 7) + ' semaines' : n + ' jour' + (n > 1 ? 's' : '')) + '.');
  const ven = prochainVendredi();
  return `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Arrêter">${IC.ret}</button><span class="pl-cpt">Sans date : ${ls.length}</span></div>
    <button class="v2-tricarte" data-act="v2:autre"><span class="pl-etq" style="color:#5A5E66;background:#5A5E6617">${projet ? 'Dossier pas lancé' : 'Sans date'}</span><h1>${esc(x.title)}</h1><p class="pq">${esc(projet ? 'Pas encore lancé.' : pq)}</p><span class="v2-touche">Touche pour choisir une autre date</span></button>
    <div class="v2-lab" style="margin-top:20px">${projet ? 'On le lance quand ?' : 'Je le fais quand ?'}</div>
    <div class="pl-deux"><button class="pl-btn bleu" data-act="v2:t:${plusJours(auj(), 1)}">Demain</button><button class="pl-btn bleu v2-2l" data-act="v2:t:${ven}"><span>Cette semaine</span><small>${esc(libJour(ven).toLowerCase())}</small></button></div>
    <div class="pl-deux"><button class="pl-btn blanc" data-act="v2:t:${plusJours(auj(), 30)}">Dans un mois</button><button class="pl-btn blanc v2-2l" data-act="v2:t:idee"><span>Je ne sais pas</span><small>va dans tes idées</small></button></div>
    <div class="pl-deux"><button class="pl-btn vert" data-act="v2:t:fait">${projet ? 'Déjà lancé' : 'Déjà fait'}</button><button class="pl-btn blanc" data-act="v2:t:plus">Plus utile</button></div></div>`;
}

function trier(choix) {
  const x = sansDate()[0];
  if (!x) return;
  const projet = x.type === 'Projet';
  let corps, msg;
  if (choix === 'idee') { corps = { type: 'Idée', reporte: null, ...(projet ? { projState: null } : {}) }; msg = 'Rangé dans tes idées. On les revoit une fois par mois.'; }
  else if (choix === 'fait') { corps = projet ? { projState: 'En cours' } : { archived: true, faitLe: auj() }; msg = projet ? 'Dossier lancé.' : 'Coché comme fait.'; }
  else if (choix === 'plus') { corps = { archived: true }; msg = 'Rangé dans « plus utile », rien n’est supprimé.'; }
  else { corps = { date: { start: choix }, reporte: null }; msg = ('Prévu ' + libJour(choix).toLowerCase() + '.').replace('..', '.'); }
  modifier(x.id, corps, msg);
  if (!sansDate().length) S.ecran = 'trizero';
  rendu();
}

function ecranTriDate() {
  const x = sansDate()[0];
  if (!x) { S.ecran = 'trizero'; return ecranTriZero(); }
  const projet = x.type === 'Projet';
  return `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="v2:tri" aria-label="Retour">${IC.ret}</button><span class="pl-cpt">Autre date</span></div>
    <h1 class="pl-h1" style="margin-top:16px">${esc(x.title)}</h1>
    <label class="v2-dossier"><span class="v2-lab">${projet ? 'On le lance le' : 'Je le fais le'}</span><input type="date" id="tri-date" class="v2-date" min="${auj()}" value="${plusJours(auj(), 2)}"></label>
    <div class="pl-pousse"></div>
    <button class="pl-btn bleu" data-act="v2:datok">OK, à cette date</button>
    <a class="pl-lien" href="${esc(x.url || notionUrl(x.id))}" target="_blank" rel="noopener" style="text-align:center">Ouvrir la fiche complète</a></div>`;
}

function ecranTriZero() {
  const n = ideesDues() ? idees().length : 0;
  return `<div class="pl-ecran pl-vide"><div class="pl-nb">0</div><div class="pl-dans">tâche sans date</div><div class="pl-sous">Tout a sa place. Prochain tri dans 2 jours.</div>
    ${n ? `<div class="v2-q" style="margin-top:18px">C’est aussi le moment de revoir tes <b>${n} idée${n > 1 ? 's' : ''}</b> (une fois par mois).</div><button class="pl-btn bleu" data-act="v2:idees">On les revoit</button>` : ''}
    <button class="pl-btn blanc" data-act="pl:home">Accueil</button></div>`;
}

/* ---------- Revue des idées (une fois par mois) ---------- */
const ideesEtat = () => lireLoc('qg2_idees', { fait: '' });
function idees() {
  return S.items.filter((x) => (x.type === 'Idée' || x.type === 'Idée business') && !x.archived).sort((p, q) => (p.created || '').localeCompare(q.created || ''));
}
function ideesDues() {
  const e = ideesEtat();
  return idees().length > 0 && (!e.fait || joursDepuis(e.fait) >= 30);
}
function ecranIdeeAsk() {
  const n = idees().length;
  return `<div class="pl-ecran pl-vide"><span class="pl-ok">${IC.ok}</span><div class="pl-titre">Placard vide</div>
    <div class="v2-q">On revoit tes <b>${n} idée${n > 1 ? 's' : ''}</b> ? Une fois par mois.</div>
    <button class="pl-btn bleu" data-act="v2:idees">On y va</button>
    <button class="pl-btn blanc" data-act="v2:ideesplus">Pas maintenant</button>
    <p class="ec-note">Pas maintenant : je te le repropose dans 3 jours.</p></div>`;
}
function ecranIdee() {
  const ls = (S.revue || []).map((id) => S.items.find((x) => x.id === id)).filter((x) => x && !x.archived && (x.type === 'Idée' || x.type === 'Idée business'));
  const x = ls[0];
  if (!x) return `<div class="pl-ecran pl-vide"><span class="pl-ok">${IC.ok}</span><div class="pl-titre">Idées revues</div><div class="pl-sous">Prochaine revue dans un mois.</div>
    <button class="pl-btn blanc" data-act="pl:home">Accueil</button></div>`;
  const n = joursDepuis(x.created || auj());
  const age = n === 0 ? 'Notée aujourd’hui.' : 'Notée il y a ' + (n >= 60 ? Math.round(n / 30) + ' mois' : n >= 14 ? Math.round(n / 7) + ' semaines' : n + ' jour' + (n > 1 ? 's' : '')) + '.';
  return `<div class="pl-ecran"><div class="pl-haut"><button class="pl-rond" data-act="pl:home" aria-label="Arrêter">${IC.ret}</button><span class="pl-cpt">Idées : ${ls.length}</span></div>
    <a class="v2-tricarte" href="${esc(x.url || notionUrl(x.id))}" target="_blank" rel="noopener" style="text-decoration:none"><span class="pl-etq" style="color:#8A6A12;background:#8A6A1217">Idée</span><h1>${esc(x.title)}</h1><p class="pq">${esc((x.parent ? 'Dossier ' + nomProjet(x.parent) + '. ' : '') + age)}</p><span class="v2-touche">Touche pour ouvrir la fiche</span></a>
    <div class="v2-lab" style="margin-top:20px">Qu’est-ce qu’on en fait ?</div>
    <div class="pl-deux"><button class="pl-btn bleu" data-act="v2:i:tache">J’en fais une tâche</button><button class="pl-btn bleu" data-act="v2:i:dossier">J’en fais un dossier</button></div>
    <div class="pl-deux"><button class="pl-btn blanc" data-act="v2:i:garde">Je la garde</button><button class="pl-btn blanc" data-act="v2:i:plus">Plus utile</button></div></div>`;
}
function decideIdee(choix) {
  const id = (S.revue || []).find((i) => { const x = S.items.find((y) => y.id === i); return x && !x.archived && (x.type === 'Idée' || x.type === 'Idée business'); });
  if (!id) return;
  S.revue = S.revue.filter((i) => i !== id);
  if (choix === 'tache' || choix === 'dossier') fete(false);
  if (choix === 'tache') modifier(id, { type: 'Tâche' }, 'C’est une tâche. Elle passera au prochain tri pour la dater.');
  else if (choix === 'dossier') modifier(id, { type: 'Projet', projState: 'À lancer' }, 'C’est un dossier. Il passera au tri : on le lance quand ?');
  else if (choix === 'plus') modifier(id, { archived: true }, 'Elle ne reviendra plus.');
  else { toast('Gardée. On la revoit dans un mois.'); rendu(); }
}

/* ---------- coach et clics ---------- */
function coachV2() {
  switch (S.ecran) {
    case 'attends': return attentesV2().length ? 'Rien à faire ici : je relance au bon moment. Touche « Reçu » quand c’est arrivé.' : 'Quand tu demandes quelque chose par mail, je l’ajoute ici tout seul.';
    case 'dossiers': return 'En haut, ce qui dépend de toi. En bas, ce qui attend quelqu’un ou n’est pas lancé.';
    case 'triask': return 'Bon moment : ta tête est libre.';
    case 'tri': return 'Pas besoin de réfléchir longtemps. Le premier jour qui te vient est le bon.';
    case 'trizero': return 'Plus rien ne traîne sans date. Bien joué.';
    case 'idee': return 'Une idée doit devenir quelque chose, ou partir. Garde seulement celles qui te donnent envie.';
    default: return '';
  }
}

function clicV2(arg) {
  const [k, v] = String(arg || '').split(/:(.*)/s);
  if (k === 'claude') { // 04/11 : « Ajouter » ouvre Claude, Franck dicte, Claude range dans Mon QG
    const q = 'Mon QG, à ajouter (tâche, rendez-vous ou relance ; titre court, le détail dans la fiche ; invitation montrée d’abord, envoyée seulement si je dis « envoie-la ») : ';
    location.href = CLAUDE_NEW + '?q=' + encodeURIComponent(q);
    return;
  }
  if (k === 'ajout') { if (V.reco) try { V.reco.abort(); } catch { /* rien */ } S.ecran = 'ajout'; S.ajTexte = S.prop ? S.prop.phrase : (S.ajTexte || ''); S.prop = null; rendu(); return; }
  if (k === 'stop') { if (V.reco) try { V.reco.abort(); } catch { /* rien */ } V.ecoute = false; S.ecran = 'placard'; rendu(); return; }
  if (k === 'micro') { micro(); return; }
  if (k === 'continuer') { const el = document.getElementById('ajtexte'); lancerProposition((el && el.value) || S.ajTexte || ''); return; }
  if (k === 'type' && S.prop) { S.prop.type = v; S.prop.touche = true; }
  else if (k === 'quand' && S.prop) {
    S.prop.touche = true;
    if (v === 'auj') S.prop.jour = auj(); else if (v === 'dem') S.prop.jour = plusJours(auj(), 1); else if (v === 'sans') { S.prop.jour = null; S.prop.heure = null; }
  }
  else if (k === 'ok') { rangerProposition(); return; }
  else if (k === 'changer' && S.range) { clearTimeout(timers.range); S.prop = { ...S.range.prop }; S.range = null; S.ecran = 'propose'; }
  else if (k === 'attends') { S.ecran = 'attends'; window.scrollTo(0, 0); }
  else if (k === 'dossiers') { S.ecran = 'dossiers'; window.scrollTo(0, 0); }
  else if (k === 'dos') { S.ecran = 'liste'; S.vue = 'dossier'; S.dossier = v; S.ajout = false; S.editId = null; S.depuisDossiers = true; window.scrollTo(0, 0); }
  else if (k === 'recu') { recu(v); return; }
  else if (k === 'triask') { S.ecran = 'triask'; }
  else if (k === 'tri') { const e = triEtat(); ecrireLoc('qg2_tri', { ...e, fait: auj(), refus: 0, revient: 0 }); S.ecran = sansDate().length ? 'tri' : 'trizero'; window.scrollTo(0, 0); }
  else if (k === 'pasmaintenant') {
    const e = triEtat();
    if ((e.refus || 0) >= 1) { ecrireLoc('qg2_tri', { ...e, fait: auj(), refus: 0, revient: 0 }); toast('D’accord, on le fera dans 2 jours.'); }
    else { ecrireLoc('qg2_tri', { ...e, refus: 1, revient: Date.now() + 2 * 3600 * 1000, propose: Date.now() }); toast('D’accord, je te le repropose dans 2 h.'); }
    S.ecran = 'placard';
  }
  else if (k === 't') { trier(v); return; }
  else if (k === 'mailentier') { S.ecran = 'mailentier'; window.scrollTo(0, 0); }
  else if (k === 'journee') { S.jourVu = 0; S.ecran = 'recap'; window.scrollTo(0, 0); }
  else if (k === 'hab') { const x = S.items.find((y) => y.id === v); if (x) { const on = habFaite(x); modifier(x.id, { faitLe: on ? null : auj() }, on ? '' : 'Habitude faite.'); } return; }
  else if (k === 'jour') { S.jourVu = v === '0' ? 0 : (S.jourVu || 0) + Number(v); window.scrollTo(0, 0); }
  else if (k === 'idees') { ecrireLoc('qg2_idees', { fait: auj() }); S.revue = idees().map((x) => x.id); S.ecran = 'idee'; window.scrollTo(0, 0); }
  else if (k === 'ideesplus') { ecrireLoc('qg2_idees', { ...ideesEtat(), revient: Date.now() + 3 * 86400000 }); toast('D’accord, je te le repropose dans 3 jours.'); S.ecran = 'placard'; }
  else if (k === 'i') { decideIdee(v); return; }
  else if (k === 'autre') { S.ecran = 'tridate'; window.scrollTo(0, 0); }
  else if (k === 'mtache') { const m = (mailsConnus().liste || []).find((x) => x.id === v); if (m) mailEnTache(m); return; }
  else if (k === 'cjour') { const c = file()[0]; if (!c) return; S.carteCle = c.cle; S.ecran = 'cartedate'; window.scrollTo(0, 0); }
  else if (k === 'cretour') { S.ecran = 'carte'; }
  else if (k === 'csans') {
    const c = file()[0]; if (!c || !c.src || !c.src.id) return;
    retires.add(c.cle); modifier(c.src.id, { date: null, reporte: null }, 'Sans date : rangée dans tes tâches non planifiées.'); return;
  }
  else if (k === 'cdatok') {
    const d = (document.getElementById('carte-date') || {}).value || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Choisis une date.', true); return; }
    const c = carteParCle(S.carteCle); S.ecran = 'carte';
    if (!c) { rendu(); return; }
    retires.add(c.cle); modifier(c.src.id, { date: { start: d }, reporte: null }, ('Prévu ' + libJour(d).toLowerCase() + '.').replace('..', '.')); return;
  }
  else if (k === 'datok') {
    const d = (document.getElementById('tri-date') || {}).value || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Choisis une date.', true); return; }
    S.ecran = 'tri'; trier(d); return;
  }
  rendu();
}


// 05/11 : toucher une carte priorité = l'ouvre en grand (là, on glisse : gauche = plus tard, droite = réglé)
// 17/11 soir (Franck) : toucher la carte du paquet = ouvrir Claude avec la même phrase prête et le même fil que « ✦ Claude »
const ouvrirClaude = (u) => { if (APP_CLAUDE) location.href = u; else window.open(u, '_blank', 'noopener'); };
app.addEventListener('click', (e) => {
  const pq = e.target.closest('.pq-carte');
  if (!pq || e.target.closest('button, a') || Date.now() - (P.finGlisse || 0) < 400) return;
  const x = S.items.find((y) => y.id === pq.dataset.paquet);
  if (x) ouvrirClaude(lienClaudeCarte(carteTache(x, jourDe(x) < auj() ? 'retard' : 'jour')));
});
app.addEventListener('click', (e) => {
  const el = e.target.closest('.pr-carte');
  if (!el || e.target.closest('button, a') || Date.now() - (P.finGlisse || 0) < 400 || !el.dataset.cle) return;
  // 08/11 8 h 35 (décision de Franck) : toucher une tâche = ouvrir Claude (comme avant) pour agir dessus
  const ct = trouverCarte(el.dataset.cle);
  if (ct && TACHE_G.includes(ct.genre)) { ouvrirClaude(lienClaudeCarte(ct)); return; }
  retenirCarte(el.dataset.cle); S.ecran = 'carte'; window.scrollTo(0, 0); rendu();
});

/* ---------- glisser la carte ---------- */
// 05/11 : le doigt (touch) d'abord, la souris (pointer) sinon ; l'écran n'est jamais redessiné pendant un glissement
function debutGlisse(el, x, y) {
  P.drag = true; P.el = el; P.x0 = x; P.y0 = y; P.dx = 0; P.sens = '';
  el.style.transition = 'none';
}
function bougerGlisse(x, y) {
  if (!P.drag || !P.el) return false;
  const dx = x - P.x0, dy = y - P.y0;
  if (!P.sens) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return false; P.sens = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v'; }
  if (P.sens === 'v') { P.dx = 0; return false; } // on fait défiler la page, pas la carte
  P.dx = dx;
  P.el.style.transform = `translateX(${P.dx}px) rotate(${(P.dx / 30).toFixed(2)}deg)`;
  const tf = P.el.querySelector('.pl-tampon.fait'), tt = P.el.querySelector('.pl-tampon.tard');
  if (tf) tf.style.opacity = Math.max(0, Math.min(1, P.dx / 100));
  if (tt) tt.style.opacity = Math.max(0, Math.min(1, -P.dx / 100));
  return true;
}
// 05/11 : sur la carte en grand, on peut glisser n'importe où sur la page, pas seulement sur la carte
const carteSous = (t) => t.closest('.pl-carte') || ((S.ecran === 'carte' || S.ecran === 'paquet') && t.closest('.carte-fit') ? document.querySelector('.carte-fit .pl-carte') : null);
// 05/11 : une ligne de liste (mails, tâches du jour) se glisse aussi
const ligneSous = (t) => t.closest('.ph-gl');
app.addEventListener('touchstart', (e) => {
  const lg = ligneSous(e.target);
  if (lg && e.touches.length === 1) { P.touche = true; P.ligne = true; const t = e.touches[0]; debutGlisse(lg, t.clientX, t.clientY); return; }
  const el = carteSous(e.target);
  if (!el || e.target.closest('button, a, input, textarea') || e.touches.length > 1) return;
  P.touche = true; const t = e.touches[0]; debutGlisse(el, t.clientX, t.clientY);
}, { passive: true });
app.addEventListener('touchmove', (e) => { if (!P.touche) return; const t = e.touches[0]; if (bougerGlisse(t.clientX, t.clientY) && e.cancelable) e.preventDefault(); }, { passive: false });
app.addEventListener('touchend', () => { if (P.touche) lacher(); });
app.addEventListener('touchcancel', () => { if (P.touche) lacher(); });
app.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' || P.touche) return; // le doigt passe par touchstart
  const lg = ligneSous(e.target);
  if (lg) { P.ligne = true; debutGlisse(lg, e.clientX, e.clientY); try { lg.setPointerCapture(e.pointerId); } catch { /* rien */ } return; }
  const el = carteSous(e.target);
  if (!el || e.target.closest('button, a, input, textarea')) return;
  debutGlisse(el, e.clientX, e.clientY);
  try { el.setPointerCapture(e.pointerId); } catch { /* rien */ }
});
app.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' || P.touche) return; bougerGlisse(e.clientX, e.clientY); });
function lacher() {
  if (!P.drag || !P.el) return;
  const d = P.dx, el = P.el;
  if (P.sens) P.finGlisse = Date.now(); // un glissement n'est pas un toucher
  P.drag = false; P.el = null; P.dx = 0; P.touche = false; P.sens = '';
  if (P.ligne) { P.ligne = false; lacherLigne(el, d); if (P.attente) { P.attente = false; rendu(); } return; }
  if (Math.abs(d) > 100) {
    el.style.transition = 'transform .2s ease'; el.style.transform = `translateX(${d > 0 ? 600 : -600}px) rotate(${d > 0 ? 18 : -18}deg)`;
    const c = (el.dataset.cle && trouverCarte(el.dataset.cle)) || file()[0];
    if (el.dataset.paquet) { const id = el.dataset.paquet; P.attente = false; setTimeout(() => paquetGlisse(id, d > 0), 180); return; } // 17/11 : paquet du jour
    if (c && c.genre === 'mailo' && d < 0) { P.attente = false; setTimeout(() => mailEnTache(c.src), 180); return; } // 08/11 : mail à gauche = tâche sans date
    if (c && d < 0 && c.genre === 'relance' && c.src && c.src.id) { P.attente = false; setTimeout(() => reporterRelance(c.src.id, c.cle), 180); return; } // 10/11 : échéance à gauche = même bande
    if (c && d < 0 && TACHE_G.includes(c.genre) && c.src && c.src.id) { P.attente = false; setTimeout(() => { retires.add(c.cle); rendu(); bandeauDate(c.src.id, { tache: true }); }, 180); return; } // 08/11 : tâche à gauche = bande « Sans date / Choisir un jour »
    setTimeout(() => { if (c) partir(c, d > 0 ? 'fait' : 'tard'); }, 180);
  } else {
    el.style.transition = 'transform .25s ease'; el.style.transform = '';
    el.querySelectorAll('.pl-tampon').forEach((t) => { t.style.opacity = 0; });
    if (P.attente) { P.attente = false; rendu(); }
  }
  P.attente = false;
}

function lacherLigne(el, d) {
  if (Math.abs(d) <= 90) { el.style.transition = 'transform .25s ease'; el.style.transform = ''; return; }
  // 05/11 15 h 48 : un mail non traité reste affiché et compté, pas de « plus tard »
  el.style.transition = 'transform .2s ease'; el.style.transform = `translateX(${d > 0 ? 600 : -600}px)`;
  const k = el.dataset.k, id = el.dataset.id, demain = plusJours(auj(), 1), droite = d > 0;
  setTimeout(() => {
    if (k === 'l') { // mail « à lire » : droite = vu, gauche = drapeau (monte dans les mails à traiter, l'expéditeur devient important)
      const m = aLire().find((x) => x.id === id);
      if (m) { mailVu(m); toast('Effacé.'); } // 16/11 23 h 30 : le journal des mails n'est que de l'info -> glisser d'un côté ou de l'autre = effacer
    } else if (k === 'm') {
      // 08/11 7 h 45 (décision de Franck) : à droite = réglé ; à gauche = plus tard, le mail devient une tâche sans date
      const m = (enCours() || []).find((x) => x.id === id);
      if (!droite) { if (m) mailEnTache(m); return; }
      retires.add('pm:' + id);
      if (m) mailFini(m); toast('Réglé, drapeau enlevé.');
    } else if (k === 't') {
      retires.add('pt:' + id);
      const x = taches().find((y) => y.id === id);
      if (droite) { modifier(id, { archived: true, faitLe: auj() }); fete(false); toast(['Réglé ✓', 'Bien joué !', 'Et une de moins 💪', 'Top ✓'][Math.floor(Math.random() * 4)]); } // 16/11 : petite fête à chaque tâche réglée
      else bandeauDate(id, { tache: true, fin: () => setTimeout(() => retires.delete('pt:' + id), 8000) }); // 08/11 : comme les mails
      // 09/11 21 h 59 : la ligne restait cachée 8 s seulement, puis revenait pendant que Franck choisissait le jour -> cachée tant que la bande est ouverte
      if (droite) setTimeout(() => retires.delete('pt:' + id), 8000);
    } else if (k === 'r') { // 05/11 : échéances (droite = action faite, revient dans 7 jours) ; 10/11 : gauche = bande « Sans date / Choisir un jour »
      if (droite) {
        retires.add('pr:' + id);
        agirRelance(id, 'relance').catch(erreurToast);
        fete(false);
        toast('Fait ✓ Revient dans 7 jours si rien ne bouge.');
      } else reporterRelance(id, 'pr:' + id);
    }
    rendu();
  }, 180);
}
// un glissement sur une ligne n'ouvre pas le lien
// 08/11 : sur l'ordinateur, la souris faisait « glisser le lien » au lieu de la ligne -> on bloque ce glisser natif
document.addEventListener('dragstart', (e) => { if (e.target.closest && e.target.closest('.ph-gl, .pl-carte')) e.preventDefault(); }, true);
document.addEventListener('click', (e) => { if (e.target.closest('.ph-gl') && Date.now() - (P.finGlisse || 0) < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
app.addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch' && !P.touche) lacher(); });
app.addEventListener('pointercancel', (e) => { if (e.pointerType !== 'touch' && !P.touche) lacher(); });

const G = { x: 0, y: 0 };
app.addEventListener('touchstart', (e) => { if (S.ecran !== 'recap') return; const t = e.touches[0]; G.x = t.clientX; G.y = t.clientY; }, { passive: true });
app.addEventListener('touchend', (e) => {
  if (S.ecran !== 'recap') return;
  const t = e.changedTouches[0], dx = t.clientX - G.x, dy = t.clientY - G.y;
  if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.7) return;
  S.jourVu = (S.jourVu || 0) + (dx < 0 ? 1 : -1);
  rendu(); window.scrollTo(0, 0);
}, { passive: true });

function rendu() {
  if (DL.el) { DL.attente = true; return; } // 08/11 : pas de redessin pendant qu'on déplace un dossier
  if (P.drag) { P.attente = true; return; } // pas de redessin pendant un glissement (sinon la carte disparaît sous le doigt)
  if (S.login) {
    app.innerHTML = `<form class="connexion" id="connexion"><div style="font-size:20px;font-weight:800;margin-bottom:6px">Mon QG</div>
      <label class="champ">Ton mot de passe Mon QG<input id="mdp" type="password" autocomplete="current-password" style="border-bottom-color:#D6D6DC"></label>
      <div class="boutons"><button class="btn bleu" type="submit">Ouvrir</button></div></form>`;
    const f = document.getElementById('connexion');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: document.getElementById('mdp').value }), credentials: 'same-origin' }).catch(() => null);
      if (r && r.ok) { S.login = false; S.charge = true; rendu(); charger(); } else toast('Mot de passe incorrect.', true);
    });
    return;
  }
  const focusId = document.activeElement && document.activeElement.id;
  const pl = { placard: ecranPlacard, carte: ecranCarte, vide: ecranVide, brief: ecranBrief, recap: ecranRecap, ecrire: ecranEcrire, repondre: ecranRepondre,
    ajout: ecranAjout, range: ecranRange, mailentier: ecranMailEntier, lire: ecranLire, tard: ecranTard, mails: ecranMails, photo: ecranPhoto, paquet: ecranPaquet, reste: ecranReste, dicter: ecranDicter, aide: ecranAide, propose: ecranPropose, attends: ecranAttends, dossiers: ecranDossiers, triask: () => ecranTriAsk(false), tri: ecranTri, tridate: ecranTriDate, cartedate: ecranCarteDate, idee: ecranIdee, trizero: ecranTriZero }[S.ecran];
  document.body.className = pl ? (S.ecran === 'brief' ? 'mode-brief' : 'mode-placard' + (ECRANS_BARRE.includes(S.ecran) ? ' avec-barre' : '')) : '';
  if (S.ecran === 'carte' && !file().length && !S.charge) S.ecran = 'vide'; // 05/11 : pas « placard vide » avant d'avoir lu les données
  let h;
  if (pl) h = (S.ecran === 'carte' && !file().length ? ecranVide() : pl()) + (!['brief', 'ecrire', 'repondre', 'dicter', 'aide', 'ajout', 'propose', 'range'].includes(S.ecran) ? bandeCoach() : '') + (P.toast ? bandeToast() : bandeRange()) + barre();
  else {
    h = S.ecran === 'accueil' ? `<button class="pl-retour" data-act="pl:home">${IC.ret}<span>Mon placard</span></button>` + accueil() : S.ecran === 'liste' ? liste() : S.ecran === 'mails' ? mails() : attentes();
    if (S.ecran === 'accueil' || S.ecran === 'liste') h += `<button class="plus" data-act="plus" aria-label="Ajouter en une phrase">${ICO.plus}</button>`;
  }
  app.innerHTML = h;
  pastille();
  animerCoach(); tournerFil();
  if (focusId) { const el = document.getElementById(focusId); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); } }
}

/* ---------- clics et saisie ---------- */
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const [a, arg] = b.dataset.act.split(/:(.*)/s);
  if (a === 'v2') { clicV2(arg); return; }
  if (a === 'pl' || a === 'br') {
    if (arg === 'go') { S.ecran = file().length ? 'carte' : 'vide'; window.scrollTo(0, 0); }
    else if (arg === 'home') { S.ecran = 'placard'; window.scrollTo(0, 0); }
    else if (arg === 'paquet') { S.ecran = 'paquet'; window.scrollTo(0, 0); }
    else if (arg === 'pqfait' || arg === 'pqpas') {
      const el = document.querySelector('.pq-carte'), id = el && el.dataset.paquet, fait = arg === 'pqfait';
      if (!id) return;
      el.style.transition = 'transform .2s ease'; el.style.transform = `translateX(${fait ? 600 : -600}px) rotate(${fait ? 18 : -18}deg)`;
      setTimeout(() => paquetGlisse(id, fait), 180); return;
    }
    else if (arg === 'pqlache') {
      const el = document.querySelector('.pq-carte'), id = el && el.dataset.paquet;
      if (!id) return;
      el.style.transition = 'transform .2s ease, opacity .2s ease'; el.style.transform = 'translateY(300px) scale(.9)'; el.style.opacity = '0';
      setTimeout(() => paquetLache(id), 180); return;
    }
    else if (arg.startsWith('pqva:')) { paquetVa(arg.slice(5)); return; }
    else if (arg === 'pqjour') { const el = document.querySelector('.pq-carte'), id = el && el.dataset.paquet; if (id) bandeauDate(id, { tache: true }); return; }
    else if (arg === 'journee') { S.ecran = 'accueil'; window.scrollTo(0, 0); }
    else if (arg === 'tardvoir') { S.ecran = 'tard'; window.scrollTo(0, 0); }
    else if (arg === 'mails') { S.photo = 'mails'; S.ecran = 'photo'; window.scrollTo(0, 0); } // 08/11 : même liste que le compteur Mails du placard
    else if (arg === 'aide') { demarrerAide(); return; }
    else if (arg === 'aiderep') { const el = document.getElementById('aiderep'); const t = ((el && el.value) || '').trim(); if (!t) { toast('Écris ta réponse d’abord.', true); return; } lancerAide(t); return; }
    else if (arg && arg.startsWith('dicter:')) { S.dicteId = arg.slice(7); S.dicteTexte = ''; S.ecran = 'dicter'; window.scrollTo(0, 0); }
    else if (arg === 'ecrirerep') { ecrireDicte(); return; }
    else if (arg === 'pasrep' || (arg && arg.startsWith('pasrep:'))) { const id = arg.startsWith('pasrep:') ? arg.slice(7) : S.dicteId; journal(id, { statut: 'Traité' }, 'Mail classé, pas de réponse.'); if (S.home && S.home.mails) S.home.mails.liste = mailsAR().filter((x) => x.rowId !== id); S.ecran = 'mails'; rendu(); return; }
    else if (arg && arg.startsWith('traite:')) { const id = arg.slice(7); const m = (enCours() || []).find((x) => x.id === id); if (m) { retires.add('pm:' + id); mailFini(m); toast('Traité.'); } }
    else if (arg && arg.startsWith('effacer:')) { const id = arg.slice(8); const m = aLire().find((x) => x.id === id); if (m) { mailVu(m); toast('Effacé.'); } if (S.ecran === 'lire') { S.ecran = 'placard'; window.scrollTo(0, 0); } }
    else if (arg && arg.startsWith('debrief:')) { const v = lireLoc('qg2_debrief', []); v.push(arg.slice(8)); ecrireLoc('qg2_debrief', v.slice(-100)); toast('Noté.'); }
    else if (arg && arg.startsWith('lire:')) { S.lireId = arg.slice(5); S.ecran = 'lire'; window.scrollTo(0, 0); }
    else if (arg && arg.startsWith('remettre:')) { const r = reportes(); delete r[arg.slice(9)]; ecrireLoc('qg2_reporte', r); toast('Remis dans ton placard.'); }
    else if (arg === 'badge') {
      Notification.requestPermission().then((r) => { if (r !== 'granted') ecrireLoc('qg2_badge_non', true); else { dernierBadge = -1; toast('Le chiffre s’affiche sur l’icône.'); } rendu(); }).catch(() => {});
      return;
    }
    else if (arg === 'brief') { lancerBrief(); return; }
    else if (arg === 'passer') { finBrief(); return; }
    else if (arg === 'debut') { debutJournee(); return; }
    else if (arg === 'suivant') { pasBrief(B.pas + 1); return; }
    else if (arg === 'avant') { pasBrief(Math.max(0, B.pas - 1)); return; }
    else if (arg === 'son') {
      const on = !son(); ecrireLoc('qg2_son', on);
      if (on) { const s = B.steps[B.pas]; if (s) parler(s.text + '. ' + s.sub); } else taire();
    }
    else if (arg === 'lire') {
      const c = S.ecran === 'carte' ? file()[0] : null;
      const q = S.ecran === 'placard' && S.home && S.home.coach && S.home.coach[0];
      const inf = S.ecran === 'placard' ? infos().filter((x) => x.q || !infosVues().includes(x.k))[0] : null;
      parler((q ? q.texte : S.ecran === 'placard' ? (inf ? inf.t : 'Rien de nouveau.') : texteCoach()) + (c ? ' ' + c.titre + '. ' + c.pourquoi : ''));
      return;
    }
    else if (arg === 'rdvtous') { S.rdvTous = !S.rdvTous; }
    else if (arg && arg.startsWith('photo:')) { S.photo = arg.slice(6); S.ecran = 'photo'; window.scrollTo(0, 0); }
    else if (arg && arg.startsWith('voir:')) { retenirCarte(arg.slice(5)); S.ecran = 'carte'; window.scrollTo(0, 0); }
    else if (arg === 'reste') { S.ecran = 'reste'; window.scrollTo(0, 0); }
    else if (arg && arg.startsWith('info:')) { infoVue(arg.slice(5)); }
    else if (arg === 'fait' || arg === 'tard' || arg === 'jamais') { if (S.ecran === 'aide') { S.ecran = 'carte'; rendu(); } const c = file()[0]; if (c) partir(c, arg); return; }
    else if (arg === 'annuler') { annuler(); return; }
    else if (arg === 'ecrire') { S.repTexte = null; S.ecran = 'ecrire'; rendu(); const el = document.getElementById('rep'); if (el) el.focus(); return; }
    else if (arg === 'valider') { validerReponse(); return; }
    else if (arg === 'envoyer') { envoyerReponse(); return; }
    else if (arg === 'repondre') { S.ecran = 'repondre'; rendu(); const el = document.getElementById('repc'); if (el) el.focus(); return; }
    else if (arg === 'donner') { donnerReponse(); return; }
    else if (arg === 'carte') { S.repTexte = null; S.ecran = 'carte'; }
    rendu();
    return;
  }
  if (a === 'v') { S.ecran = 'liste'; S.vue = arg; S.ajout = false; S.editId = null; }
  else if (a === 'e') { S.ecran = arg; }
  else if (a === 'd') { S.ecran = 'liste'; S.vue = 'dossier'; S.dossier = arg; S.ajout = false; S.editId = null; }
  else if (a === 'accueil' && S.depuisDossiers) { S.ecran = 'dossiers'; S.depuisDossiers = false; window.scrollTo(0, 0); }
  else if (a === 'accueil') { S.ecran = 'accueil'; S.ajout = false; S.editId = null; window.scrollTo(0, 0); }
  else if (a === 'plus') {
    if (S.ecran !== 'liste' || S.vue === 'done') { S.ecran = 'liste'; S.vue = 'today'; }
    S.ajout = true; S.editId = null; rendu();
    const el = document.getElementById('phrase'); if (el) el.focus();
    return;
  }
  else if (a === 'ajouter') { ajouter(); return; }
  else if (a === 'c') { cocher(arg); return; }
  else if (a === 'ed') {
    if (arg === 'non') S.editId = null;
    else if (arg === 'ok') {
      const id = S.editId, x = S.items.find((i) => i.id === id);
      const titre = (document.getElementById('ed-titre') || {}).value || '';
      const jour = (document.getElementById('ed-jour') || {}).value || '';
      const dos = (document.getElementById('ed-dossier') || {}).value || '';
      S.editId = null;
      if (x) {
        const corps = {};
        if (titre.trim() && titre.trim() !== x.title) corps.title = titre.trim();
        if (jour !== (jourDe(x) || '')) corps.date = jour ? { start: jour + ((x.date && x.date.start || '').slice(10)) } : null;
        if ((dos || null) !== (x.parent || null)) corps.parent = dos || null;
        if (Object.keys(corps).length) modifier(id, corps, corps.date && jour > auj() ? 'Déplacé à ' + libJour(jour).toLowerCase() + '.' : null);
      }
    } else {
      const x = S.items.find((i) => i.id === arg);
      if (!x || x.archived) return;
      S.editId = arg; S.ajout = false; S.edit = { titre: x.title, jour: jourDe(x) || '', dossier: x.parent || '' };
      rendu();
      const el = document.getElementById('ed-titre'); if (el) el.focus();
      return;
    }
  }
  else if (a === 'outlook') {
    fetch('/api/auth/login', { credentials: 'same-origin' }).then((r) => r.json()).then((d) => {
      if (d.authUrl) window.location.href = d.authUrl; else toast('Outlook : ' + (d.error || 'connexion impossible'), true);
    }).catch(() => toast('Connexion Outlook impossible', true));
    return;
  }
  else if (a === 'dossiers') { S.tousDossiers = !S.tousDossiers; }
  else if (a === 'effacer') { try { localStorage.setItem('qg2_efface', new Date().toISOString()); } catch { /* rien */ } }
  else if (a === 'coach') {
    const q = S.home && S.home.coach && S.home.coach[0];
    if (!q) return;
    S.home.coach.shift();
    coachRepondu(q.rowId);
    // 11/11 : question sur un sujet -> Oui = étape suivante ; Non = reprogrammé (appel proposé à la 3e fois)
    // 26/11 : « Autre chose » (qui ouvrait Claude, une heure pour rien) remplacé par « Plus d'actualité » : la question est retirée
    if (q.dossier && arg === 'Clos') { journal(q.rowId, { statut: 'Traité', reponse: 'Clos' }, 'Noté : le Coach n’en reparlera plus.'); return; }
    const msg = q.dossier ? (arg === 'Oui' ? 'Noté : le sujet passe à l’étape suivante.' : 'Noté : je te repose la question au bon moment.')
      : arg === 'Oui' ? 'Noté, le coach s’en occupe.' : 'Noté, je n’y touche pas.';
    journal(q.rowId, { statut: 'Traité', reponse: arg }, msg);
  }
  else if (a === 'mt') {
    S.home.mails.liste = S.home.mails.liste.filter((m) => m.rowId !== arg);
    pastille();
    journal(arg, { statut: 'Traité' }, 'Mail traité.');
  }
  else if (a === 'rl' || a === 'rr') {
    agirRelance(arg, a === 'rl' ? 'relance' : 'repondu')
      .then(() => { toast(a === 'rl' ? 'Noté, prochaine relance dans 7 jours.' : 'Bien noté, sorti de J’attends.'); if (a === 'rr') charger({ items: true }); })
      .catch(erreurToast);
  }
  rendu();
});

app.addEventListener('input', (e) => {
  if (e.target.id === 'rep') { S.repTexte = e.target.value; return; }
  if (e.target.id === 'repc') { S.repClaude = e.target.value; return; }
  if (e.target.id === 'ajtexte') { S.ajTexte = e.target.value; return; }
  if (e.target.id === 'prop-titre' && S.prop) { S.prop.titre = e.target.value; S.prop.touche = true; return; }
  if (e.target.id === 'phrase') {
    S.brouillon = e.target.value;
    const p = lirePhrase(S.brouillon);
    const puces = e.target.closest('.corps').querySelector('.puces');
    if (puces) puces.innerHTML = `<span class="puce">${libJour(p.jour)}</span>${p.heure ? `<span class="puce">${fmtHeure(p.heure).trim()}</span>` : ''}<span class="puce gris">${p.dossier ? esc(nomProjet(p.dossier)) : 'Sans dossier'}</span>`;
  }
});
app.addEventListener('change', (e) => {
  if (e.target.id === 'prop-dossier' && S.prop) { S.prop.dossier = e.target.value || null; S.prop.touche = true; }
});
app.addEventListener('click', (e) => {
  const a = e.target.closest('a.pl-btn');
  if (!a) return;
  const art = a.closest('[data-cle]'); // la carte touchée revient en tête au retour (lien ↩ sans code)
  if (art) return retenirCarte(art.dataset.cle);
  if (S.ecran !== 'carte') return;
  const c = file()[0]; if (c) retenirCarte(c.cle);
}, true);
app.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'ajtexte' && !e.shiftKey) { e.preventDefault(); lancerProposition(e.target.value); return; }
  if (e.target.id === 'prop-titre') { e.preventDefault(); e.target.blur(); return; }
  if (e.target.id === 'phrase') { e.preventDefault(); ajouter(); }
  if (e.target.id === 'ed-titre') { e.preventDefault(); const ok = app.querySelector('[data-act="ed:ok"]'); if (ok) ok.click(); }
});

// retour dans l'appli (ex. après avoir répondu dans Mail) : on recharge tout de suite, puis à 5, 15 et 30 s
// (le temps que le mail envoyé arrive sur le serveur) -> le mail répondu disparaît tout seul
let reCharge = null;
// nouvelle version en ligne (décision du 04/11 : plus de bouton « Actualiser ») : au retour dans l'appli,
// si le code a changé sur le serveur, l'appli se recharge toute seule avec la dernière version
let versionVue = null;
async function versionServeur() {
  try { const r = await fetch('/v2.js', { method: 'HEAD', cache: 'no-store' }); return r.headers.get('etag') || r.headers.get('last-modified') || null; } catch { return null; }
}
versionServeur().then((v) => { versionVue = v; });
async function nouvelleVersion() {
  const v = await versionServeur();
  if (!v || !versionVue || v === versionVue || P.drag) return false;
  try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch { /* rien */ }
  location.reload();
  return true;
}
/* ---------- rafraîchissement automatique (17/11) ----------
   Avant : une tâche déplacée (par Claude, Notion ou un autre appareil) restait affichée avec son ancienne date
   jusqu'à un rechargement à la main. Maintenant les données se rechargent toutes seules :
   1. au retour dans l'appli (onglet ou appli remis au premier plan : visibilitychange, focus, pageshow) ;
   2. juste après chaque écriture réussie (tâche, fiche, relance, journal, mail) ;
   3. toutes les 30 s tant que l'écran est visible (sauf pendant une saisie ou une dictée).
   Les changements tout juste faits restent affichés grâce au journal « en vol » (etat.js), même si Notion est en retard. */
const RAF = { vol: false, encore: false, retour: 0, t: null };
const RAFRAICHIR_MS = 30000;
const SANS_RECHARGE = /[?&]op=(proposer|correction|erreur)\b/; // demandes qui ne changent aucune donnée
// Un seul rechargement complet à la fois ; s'il en faut un autre pendant ce temps, il part juste après (données fraîches)
function rafraichir() {
  if (S.login) return;
  if (RAF.vol) { RAF.encore = true; return; }
  RAF.vol = true;
  Promise.resolve().then(() => charger()).catch(() => {}).finally(() => {
    RAF.vol = false;
    if (RAF.encore) { RAF.encore = false; rafraichir(); }
  });
}
// 2. après une écriture : on regroupe les écritures rapprochées (ex. ordre de plusieurs dossiers) en un seul rechargement
function apresEcriture(path) {
  if (SORTIE || SANS_RECHARGE.test(String(path || ''))) return;
  clearTimeout(RAF.t);
  RAF.t = setTimeout(rafraichir, 250);
}
// Un geste (glisser une carte, déplacer un dossier) coupé par la sortie de l'appli ne doit jamais bloquer l'écran :
// rendu() ne redessine rien tant qu'un geste est « en cours », et le pouls ne tourne pas.
function libererGestes() {
  clearTimeout(DL.t);
  if (DL.el) { try { DL.el.classList.remove('dl-prise'); DL.el.style.transform = ''; } catch { /* rien */ } DL.el = null; }
  if (P.drag || P.el) { try { if (P.el) { P.el.style.transition = ''; P.el.style.transform = ''; } } catch { /* rien */ } }
  P.drag = false; P.el = null; P.dx = 0; P.touche = false; P.sens = ''; P.ligne = false;
}
// 1. retour dans l'appli : un seul rechargement même si visibilitychange, focus et pageshow arrivent ensemble
function auRetour() {
  if (document.visibilityState === 'hidden') return false;
  if (Date.now() - RAF.retour < 1500) return false;
  RAF.retour = Date.now();
  rafraichir();
  return true;
}
const enSaisie = () => {
  const a = document.activeElement;
  return !!(a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || '') || a.isContentEditable));
};
// 3. toutes les 30 s, écran visible, sauf pendant un geste, une saisie, une dictée ou l'animation du matin
function ticRafraichir() {
  if (document.visibilityState !== 'visible' || S.login || P.drag || DL.el || enSaisie()) return false;
  if (document.body.classList.contains('parle') || ['brief', 'dicter', 'ecrire', 'repondre', 'ajout', 'propose'].includes(S.ecran)) return false;
  rafraichir();
  return true;
}
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); else auRetour(); });
window.addEventListener('focus', () => auRetour());
window.addEventListener('blur', libererGestes);
setInterval(ticRafraichir, RAFRAICHIR_MS);
// 10/11 : « pouls » toutes les 10 s (appli visible) : si une base a bougé (Claude, robots, autre appareil), on recharge
// seulement ce qui a changé. Gratuit : 3 petites lectures Notion, pas de lecture Outlook.
const POULS = { l: null, r: null, j: null, enCours: false };
async function pouls() {
  if (POULS.enCours || document.visibilityState !== 'visible' || P.drag || DL.el || S.login) return;
  POULS.enCours = true;
  try {
    const d = await api('/api/items?op=pouls');
    const items = POULS.l !== null && d.l && d.l !== POULS.l;
    const home = POULS.r !== null && ((d.r && d.r !== POULS.r) || (d.j && d.j !== POULS.j));
    if (d.l) POULS.l = d.l; if (d.r) POULS.r = d.r; if (d.j) POULS.j = d.j;
    if (items || home) await charger({ items, home });
  } catch { /* réseau : on réessaiera */ } finally { POULS.enCours = false; }
}
setInterval(pouls, 10000);
pouls();
if (CANAL) CANAL.onmessage = () => setTimeout(() => charger(), 800);
// 10/11 : appli fermée ou mise en arrière-plan pendant les 4 s d'« Annuler » (ou les 2 s d'une case cochée, ou la bande
// « Plus tard ») : l'action est enregistrée TOUT DE SUITE. Avant, elle était perdue et la tâche revenait.
function toutEnregistrer() {
  SORTIE = true;
  try {
    if (P.toast && P.toast.commit) { clearTimeout(P.timer); P.toast.commit(); }
    for (const id of Object.keys(S.attente || {})) { clearTimeout(timers['c' + id]); delete S.attente[id]; modifier(id, { archived: true, faitLe: auj() }); }
    // 12. bande « Plus tard » : seulement si Franck ne l'a pas touchée (s'il choisit un jour, on ne force pas « Sans date »)
    const b = document.getElementById('bd-date'); if (b && b._sans && !b._touchee) { clearTimeout(b._t); b._sans(); }
  } finally { SORTIE = false; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { toutEnregistrer(); libererGestes(); } });
window.addEventListener('pagehide', () => { toutEnregistrer(); libererGestes(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  K.txt = ''; animerCoach(); if (focusCle() && ['placard', 'carte'].includes(S.ecran)) S.ecran = 'carte'; nouvelleVersion();
  RAF.retour = 0; auRetour(); // le retour par l'onglet recharge toujours (focus/pageshow juste après ne rechargent pas en double)
  (reCharge || []).forEach(clearTimeout); reCharge = [5000, 15000, 30000].map((ms) => setTimeout(rafraichir, ms));
});
fetch('/api/tri', { credentials: 'same-origin' }).catch(() => {});
setInterval(() => { if (['placard', 'carte', 'vide'].includes(S.ecran) && !P.drag) { proposerTriAuto(); rendu(); } }, 60000);
rendu();
RAF.retour = Date.now(); // le pageshow du démarrage ne relance pas un 2e chargement
charger();

// appli disponible même avec un réseau faible (réseau d'abord, cache en secours)
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

// bulle d'infos : toucher le lien d'une info la marque comme vue
// Liens claude:// avec target=_blank : sinon Chrome ouvre un onglet vide en plus de l'appli.
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="claude://"][target]');
  if (a && !e.defaultPrevented) { e.preventDefault(); location.href = a.href; }
});
document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-info]'); if (a) { infoVue(a.dataset.info); setTimeout(rendu, 300); } }, true);

// iPhone / iPad : les liens Outlook web ouvrent l'appli Mail de l'iPhone (décision du 04/11 8 h 50, retour à celle du 03/11).
// Un mail s'ouvre dans l'appli Mail (message://) ; le calendrier dans Calendrier.
const OUTLOOK_WEB = /^https:\/\/(outlook\.(office365|office|live)\.com|outlook\.cloud\.microsoft)\//i;
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (!IOS || !a || !OUTLOOK_WEB.test(a.href)) return;
  e.preventDefault();
  window.location.href = /calendar/i.test(a.href) ? 'calshow://' : 'message://';
}, true);

// Accès réservé aux tests automatiques (tests/ecran.test.js) : rien ne change pour Franck
if (globalThis.__QG_TEST__) globalThis.__QG__ = { S, JV, P, retires, placard, priorites, photo, VUES, dossiersV2, attentesV2, sansSuite, sansDate, modifier, agirRelance, cocher, partir, charger, cartesMaintenant, file, toutEnregistrer, recu, pouls, POULS, RAF, RAFRAICHIR_MS, rafraichir, apresEcriture, auRetour, ticRafraichir, libererGestes, DL, mailFini, mailVu, mailDrapeau, aLire, ecranPlacard, ecranPhoto, auj, annuler, jaugeDetail, enregistrer, trier, decideIdee, aHeureFixe, cartesPrep, habitudesDuJour, ajouter };
