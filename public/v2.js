// Mon QG V2 — sprint 1 : accueil façon Rappels (tuiles-filtres, Mes dossiers, carte du coach, listes, ajout en une phrase).
// Lit et écrit avec les routes existantes (/api/items, /api/item, /api/home, /api/journal, /api/relance). Ne supprime jamais rien.

const S = { outlook: 'off', items: [], home: null, ecran: 'accueil', vue: 'today', dossier: null, ajout: false, brouillon: '', editId: null, edit: {}, attente: {}, charge: true, login: false, erreur: null };
const timers = {};
const app = document.getElementById('app');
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

async function api(path, opts = {}) {
  const r = await fetch(path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin'
  });
  let data = {};
  try { data = await r.json(); } catch { /* rien */ }
  if (r.status === 401) { S.login = true; rendu(); throw new Error('login'); }
  if (!r.ok) throw new Error(data.message || 'Erreur ' + r.status);
  return data;
}

/* ---------- données ---------- */
const taches = () => S.items.filter((x) => x.type === 'Tâche');
const ouvert = (x) => !x.archived;
const effaceAvant = () => { try { return localStorage.getItem('qg2_efface') || ''; } catch { return ''; } };
const VUES = {
  today: { titre: "Aujourd'hui", coul: '#1D5FD8', indice: 'Tes tâches du jour et celles en retard', test: (x) => ouvert(x) && jourDe(x) && jourDe(x) <= auj() },
  prog: { titre: 'Programmés', coul: '#C2255C', indice: 'Tout ce qui a une date, jour par jour', test: (x) => ouvert(x) && !!jourDe(x) },
  all: { titre: 'Tout', coul: '#2B2B31', indice: 'Toutes les tâches à faire', test: (x) => ouvert(x) },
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

async function charger() {
  try {
    const [d, h] = await Promise.all([api('/api/items'), api('/api/home').catch(() => ({ home: S.home }))]);
    S.items = d.items || [];
    S.outlook = d.outlook || 'off';
    S.home = h.home || null;
    S.erreur = null;
    try { localStorage.setItem('qg2_cache', JSON.stringify({ items: S.items, home: S.home })); } catch { /* plein */ }
    pastille();
  } catch (e) {
    if (e.message !== 'login') S.erreur = navigator.onLine === false ? 'Pas de connexion internet.' : e.message;
  } finally {
    S.charge = false;
    rendu();
  }
}
try { const c = JSON.parse(localStorage.getItem('qg2_cache') || 'null'); if (c) { S.items = c.items || []; S.home = c.home || null; S.charge = false; } } catch { /* rien */ }

function compteMails() { return (S.home && S.home.mails && S.home.mails.liste ? S.home.mails.liste.length : 0); }
function relances() { return (S.home && S.home.relances) || { dues: [], nb_dues: 0, attente: 0 }; }
function pastille() {
  const n = compteMails() + (relances().nb_dues || 0);
  try { if (navigator.setAppBadge) { n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } } catch { /* pas pris en charge */ }
}

/* ---------- phrase -> tâche ---------- */
const sansAccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function lirePhrase(texte) {
  let t = ' ' + (texte || '') + ' ';
  const bas = sansAccent(t);
  let jour = auj();
  const aRetirer = [];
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
  return { titre, jour, heure, dossier };
}
const dateNotion = (jour, heure) => ({ start: heure ? jour + 'T' + heure + ':00' + decalage() : jour });

/* ---------- actions ---------- */
async function modifier(id, corps, msgOk) {
  const it = S.items.find((x) => x.id === id);
  const avant = it ? { ...it } : null;
  if (it) Object.assign(it, corps.date !== undefined ? { ...corps } : corps);
  rendu();
  try {
    const d = await api('/api/item?id=' + encodeURIComponent(id), { method: 'PATCH', body: corps });
    if (d.item) { const i = S.items.findIndex((x) => x.id === id); if (i > -1) S.items[i] = d.item; }
    if (msgOk) toast(msgOk);
  } catch (e) {
    if (avant) { const i = S.items.findIndex((x) => x.id === id); if (i > -1) S.items[i] = avant; }
    if (e.message !== 'login') toast('Pas enregistré : ' + e.message, true);
  }
  rendu();
}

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
  const nMails = compteMails();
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
    + tuile('v:today', '#1D5FD8', ICO.cal, n('today'), "Aujourd'hui", jaugeJour())
    + tuile('v:prog', '#C2255C', ICO.prog, n('prog'), 'Programmés')
    + tuile('v:all', '#2B2B31', ICO.tout, n('all'), 'Tout')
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
      <div class="boutons"><button class="btn plein" data-act="coach:Oui">Oui</button><button class="btn" data-act="coach:Non">Non</button></div></section>`;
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
    <div class="indice"><span>Réponse prête dans tes brouillons Outlook, ou une question de Claude</span></div>`;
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

function rendu() {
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
  let h = S.ecran === 'accueil' ? accueil() : S.ecran === 'liste' ? liste() : S.ecran === 'mails' ? mails() : attentes();
  if (S.ecran === 'accueil' || S.ecran === 'liste') h += `<button class="plus" data-act="plus" aria-label="Ajouter en une phrase">${ICO.plus}</button>`;
  app.innerHTML = h;
  if (focusId) { const el = document.getElementById(focusId); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); } }
}

/* ---------- clics et saisie ---------- */
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const [a, arg] = b.dataset.act.split(/:(.*)/s);
  if (a === 'v') { S.ecran = 'liste'; S.vue = arg; S.ajout = false; S.editId = null; }
  else if (a === 'e') { S.ecran = arg; }
  else if (a === 'd') { S.ecran = 'liste'; S.vue = 'dossier'; S.dossier = arg; S.ajout = false; S.editId = null; }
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
    journal(q.rowId, { statut: 'Traité', reponse: arg }, arg === 'Oui' ? 'Noté, le coach s’en occupe.' : 'Noté, je n’y touche pas.');
  }
  else if (a === 'mt') {
    S.home.mails.liste = S.home.mails.liste.filter((m) => m.rowId !== arg);
    pastille();
    journal(arg, { statut: 'Traité' }, 'Mail traité.');
  }
  else if (a === 'rl' || a === 'rr') {
    const r = relances();
    r.dues = (r.dues || []).filter((x) => x.id !== arg);
    r.nb_dues = Math.max(0, (r.nb_dues || 0) - 1);
    if (a === 'rl') r.attente = (r.attente || 0) + 1;
    pastille();
    api('/api/relance?id=' + encodeURIComponent(arg), { method: 'PATCH', body: { action: a === 'rl' ? 'relance' : 'repondu' } })
      .then(() => toast(a === 'rl' ? 'Noté, prochaine relance dans 7 jours.' : 'Bien noté, sorti de J\'attends.'))
      .catch((er) => { if (er.message !== 'login') toast('Pas enregistré : ' + er.message, true); });
  }
  rendu();
});

app.addEventListener('input', (e) => {
  if (e.target.id === 'phrase') {
    S.brouillon = e.target.value;
    const p = lirePhrase(S.brouillon);
    const puces = e.target.closest('.corps').querySelector('.puces');
    if (puces) puces.innerHTML = `<span class="puce">${libJour(p.jour)}</span>${p.heure ? `<span class="puce">${fmtHeure(p.heure).trim()}</span>` : ''}<span class="puce gris">${p.dossier ? esc(nomProjet(p.dossier)) : 'Sans dossier'}</span>`;
  }
});
app.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'phrase') { e.preventDefault(); ajouter(); }
  if (e.target.id === 'ed-titre') { e.preventDefault(); const ok = app.querySelector('[data-act="ed:ok"]'); if (ok) ok.click(); }
});

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') charger(); });
fetch('/api/tri', { credentials: 'same-origin' }).catch(() => {});
rendu();
charger();
