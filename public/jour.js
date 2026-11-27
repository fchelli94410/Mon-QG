// Ma journée — écran d'accueil de la refonte (cahier des charges § 2.1).
// Lit et écrit uniquement par /api/home?op=coeur (le cœur). Aucune autre source.

import { rendreTableau, glisser } from './tableau.js?v=2';

const $ = (s) => document.querySelector(s);
const API = '/api/home?op=coeur';
const etat = { vue: 'tableau', donnees: null, annuler: null };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateLongue = (j) => { const d = new Date(j + 'T12:00:00'); const t = `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`; return t[0].toUpperCase() + t.slice(1); };
const dateCourte = (j) => (j ? `${j.slice(8, 10)}/${j.slice(5, 7)}` : '');
const heure = (iso) => { if (!iso || iso.length <= 10) return 'Journée'; const [h, m] = iso.slice(11, 16).split(':'); return `${Number(h)} h${m !== '00' ? ' ' + m : ''}`; };
const TITRES = { tableau: 'Ma journée', jour: 'Aujourd’hui', semaine: 'Cette semaine', attente: 'En attente', echeances: 'Échéances', unjour: 'Un jour' };

async function api(params = '', corps) {
  const r = await fetch(API + params, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), credentials: 'same-origin' } : { credentials: 'same-origin' });
  if (r.status === 401) { connexion(); throw new Error('connexion'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || 'Erreur');
  return j;
}

function toast(message, annuler) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(message)}</span>${annuler ? '<button id="t-annuler">Annuler</button>' : ''}`;
  t.classList.add('vu');
  clearTimeout(toast.minuterie);
  if (annuler) $('#t-annuler').onclick = () => { t.classList.remove('vu'); annuler(); };
  toast.minuterie = setTimeout(() => t.classList.remove('vu'), annuler ? 5000 : 2600);
}

// ---------- Connexion ----------
function connexion() {
  document.body.innerHTML = `<main class="connexion"><h1>Mon QG</h1><form id="f"><input type="password" id="mdp" placeholder="Mot de passe" autocomplete="current-password" autofocus><button>Entrer</button></form><p id="err" class="agenda-info"></p></main>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('#mdp').value }) });
    if (r.ok) location.reload(); else $('#err').textContent = 'Mot de passe incorrect.';
  };
}

// ---------- Affichage ----------
async function charger(vue = etat.vue) {
  etat.vue = vue;
  $('#titre').textContent = TITRES[vue];
  document.querySelectorAll('#menu button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.vue === vue)));
  try {
    etat.donnees = await api('&vue=' + vue);
  } catch (e) {
    if (e.message !== 'connexion') $('#contenu').innerHTML = `<p class="vide"><strong>Pas de réseau</strong>${esc(e.message)}</p>`;
    return;
  }
  const d = etat.donnees;
  $('#jour-sem').textContent = dateLongue(d.aujourdhui);
  document.body.classList.toggle('mode-tableau', vue === 'tableau');
  $('#contenu').innerHTML = (VUES[vue] || VUES.jour)(d);
  $('#compte').textContent = '';
  brancher();
}

// Icônes (traits simples, même famille partout)
const ICONES = {
  agenda: '<path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"/>',
  faire: '<path d="M9 11l2 2 4-4M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z"/>',
  retard: '<path d="M12 8v5M12 16.5v.5M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
  relance: '<path d="M4 6h16v12H4zM4 7l8 6 8-6"/>',
  echeance: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  question: '<path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.5"/><circle cx="12" cy="12" r="9"/>'
};
const icone = (n) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[n]}</svg>`;

// Bloc : pastille d'icône colorée + titre + nombre + une phrase qui dit ce que c'est
const section = (cle, titre, n, html, aide = '') => `<section class="bloc b-${cle}"><div class="bt"><span class="bi">${icone(cle)}</span><h2>${esc(titre)}</h2>${n ? `<span class="nb">${n}</span>` : ''}</div>${aide ? `<p class="aide">${aide}</p>` : ''}${html}</section>`;

const maintenant = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const minutes = (iso) => (iso && iso.length > 10 ? Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16)) : null);
const dans = (m) => (m < 60 ? `dans ${m} min` : `dans ${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`);

const carteRdv = (e, aujourdhui = true) => {
  const m = minutes(e.debut);
  const passe = aujourdhui && m != null && m + 30 < maintenant();
  const proche = aujourdhui && m != null && m >= maintenant() && m - maintenant() <= 180;
  return `<div class="rdv${passe ? ' passe' : ''}"><div class="rh">${e.journee ? 'Journée' : esc(heure(e.debut))}</div><div class="rc"><span class="rt">${esc(e.titre)}</span>${proche ? `<span class="chip">${dans(m - maintenant())}</span>` : passe ? '<span class="rs">passé</span>' : ''}</div></div>`;
};

const blocQuestions = (d) => (d.questions || []).map((q) => `
  <div class="question" data-q="${esc(q.id)}"><p>${esc(q.texte)}</p>
  <div class="choix">${(q.choix || ['Oui', 'Non']).map((c) => `<button data-choix="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>`).join('')
  + (d.questions_en_attente ? `<p class="aide">${d.questions_en_attente} autre${d.questions_en_attente > 1 ? 's' : ''} question${d.questions_en_attente > 1 ? 's' : ''} ensuite</p>` : '');

const marque = (l) => (l.genre === 'tache' ? '<button class="rond" aria-label="Fait"></button>' : '');
const ETIQUETTE = { relance: 'Relance', echeance: 'Échéance' };
const jours = (n) => (n === 0 ? 'aujourd’hui' : n === 1 ? 'hier' : `il y a ${n} jours`);

// Carte de tâche : gros titre, une seule ligne de détail
const ligne = (l) => {
  const sous = [l.retard > 0 ? `<span class="retard">${l.retard === 1 ? 'depuis hier' : `depuis ${l.retard} jours`}</span>` : '', l.nb > 1 ? `${l.nb} éléments` : '', esc(l.detail || '')].filter(Boolean).join(' · ');
  const tag = ETIQUETTE[l.genre] ? `<span class="tag ${l.genre}">${ETIQUETTE[l.genre]}</span>` : '';
  return `<li class="ligne ${l.genre}" data-id="${esc(l.id)}" data-genre="${l.genre}">${marque(l)}<span class="corps">${tag}<span class="t">${esc(l.titre)}</span>${sous ? `<span class="d">${sous}</span>` : ''}</span><span class="fl" aria-hidden="true">›</span></li>`;
};

// Carte de relance : QUI en gros, QUOI dessous, depuis quand, et les deux boutons utiles visibles
const carteRelance = (l) => `<li class="ligne relance" data-id="${esc(l.id)}" data-genre="relance">
  <span class="corps"><span class="t">${esc(l.contact || 'Relance')}</span><span class="o">${esc(l.objet)}</span>
  <span class="d">${l.attente_jours == null ? '' : l.attente_jours === 0 ? 'envoyé aujourd’hui' : l.attente_jours === 1 ? 'sans réponse depuis hier' : `sans réponse depuis ${l.attente_jours} jours`}${l.nb_relances ? ` · déjà relancé ${l.nb_relances} fois` : ''}</span>
  <span class="btns"><button class="b1" data-r="relance_faite">J’ai relancé</button><button class="b2" data-r="relance_reponse">Réponse reçue</button></span></span></li>`;

// Carte d'échéance : la date limite en grand à gauche
const carteEcheance = (l) => {
  const d = l.echeance_le || '';
  return `<li class="ligne echeance" data-id="${esc(l.id)}" data-genre="echeance"><span class="date-lim"><b>${esc(d.slice(8, 10))}</b>${esc(MOIS[Number(d.slice(5, 7)) - 1] ? MOIS[Number(d.slice(5, 7)) - 1].slice(0, 4) : '')}</span>
  <span class="corps"><span class="t">${esc(l.objet || l.titre)}</span><span class="d retard">${esc(l.detail)}</span></span><span class="fl" aria-hidden="true">›</span></li>`;
};

const VUES = {
  tableau: (d) => rendreTableau(d),
  jour(d) {
    const rdvs = d.rendez_vous || [];
    const lignes = d.lignes || [];
    const retard = lignes.filter((l) => l.genre === 'tache' && l.retard > 0);
    const jour = lignes.filter((l) => l.genre === 'tache' && !(l.retard > 0));
    const relances = lignes.filter((l) => l.genre === 'relance');
    const echeances = lignes.filter((l) => l.genre === 'echeance');
    const total = d.reste + d.fait;
    const pct = total ? Math.round((d.fait / total) * 100) : 100;
    const prochain = rdvs.find((e) => minutes(e.debut) != null && minutes(e.debut) >= maintenant());

    // En-tête : la journée en un coup d'œil
    const resume = `<section class="resume">
      <div class="tuiles">
        <div class="tuile"><b>${rdvs.length}</b><span>rendez-vous</span></div>
        <div class="tuile"><b>${retard.length + jour.length + echeances.length}</b><span>à faire</span></div>
        <div class="tuile"><b>${relances.length}</b><span>relance${relances.length > 1 ? 's' : ''}</span></div>
      </div>
      <div class="barre" role="img" aria-label="${d.fait} fait sur ${total}"><i style="width:${pct}%"></i></div>
      <p class="prog">${d.reste ? `<b>${d.fait}</b> fait sur ${total}` : '<b>Tout est fait</b> pour aujourd’hui'}${prochain ? ` · prochain rendez-vous <b>${esc(heure(prochain.debut))}</b>` : ''}</p>
    </section>`;

    const agenda = d.agenda === 'absent' ? '<p class="aide">Agenda Outlook pas branché sur cette version de test.</p>' : d.agenda === 'erreur' ? '<p class="aide">Agenda Outlook injoignable pour l’instant.</p>' : '';
    // Ordre voulu par Franck (27/11) : rendez-vous, puis à faire, puis les questions
    return resume
      + section('agenda', 'Rendez-vous', rdvs.length, rdvs.length ? `<div class="rdvs">${rdvs.map((e) => carteRdv(e)).join('')}</div>` : (agenda || '<p class="aide">Aucun rendez-vous aujourd’hui.</p>'))
      + (retard.length ? section('retard', 'En retard', retard.length, `<ul class="liste taches">${retard.map(ligne).join('')}</ul>`, 'Prévu avant aujourd’hui : fais-le ou déplace-le.') : '')
      + (echeances.length ? section('echeance', 'Dates limites', echeances.length, `<ul class="liste">${echeances.map(carteEcheance).join('')}</ul>`) : '')
      + section('faire', 'À faire aujourd’hui', jour.length, jour.length ? `<ul class="liste taches" id="liste">${jour.map(ligne).join('')}</ul>`
        : (retard.length ? '<p class="aide">Rien d’autre de prévu aujourd’hui.</p>' : '<div class="vide"><strong>Journée terminée</strong>Rien d’autre aujourd’hui.</div>'))
      + (relances.length ? section('relance', 'À relancer', relances.length, `<ul class="liste">${relances.map(carteRelance).join('')}</ul>`, 'Tu attends une réponse : relance, ou dis que c’est reçu.') : '')
      + ((d.questions || []).length ? section('question', 'À confirmer', d.questions.length + (d.questions_en_attente || 0), blocQuestions(d), 'Réponds d’un mot : Mon QG fait le reste.') : '');
  },
  semaine(d) {
    return d.jours.map((j, i) => {
      const items = [
        ...(j.rendez_vous.length ? [`<div class="rdvs">${j.rendez_vous.map((e) => carteRdv(e, i === 0)).join('')}</div>`] : []),
        ...(j.taches.length + j.relances.length ? [`<ul class="liste">${[...j.taches.map((t) => ligne({ genre: 'tache', id: t.id, titre: t.titre, detail: t.detail })), ...j.relances.map((r) => ligne({ genre: r.genre === 'echeance' ? 'echeance' : 'relance', id: r.id, titre: r.genre === 'echeance' ? r.objet : `Relancer ${r.contact || ''} : ${r.objet}`, detail: '' }))].join('')}</ul>`] : [])
      ].join('');
      return `<section class="jour-sem"><h3>${i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : dateLongue(j.jour)}</h3>${items || '<p class="rien">Rien de prévu</p>'}</section>`;
    }).join('') + ((d.questions || []).length ? section('question', 'À confirmer', d.questions.length, blocQuestions(d)) : '');
  },
  attente(d) {
    if (!d.relances.length) return '<div class="vide"><strong>Tu n’attends personne</strong></div>';
    return `<ul class="liste">${d.relances.map((r) => ligne({ genre: 'relance', id: r.id, titre: `${r.contact ? r.contact + ' : ' : ''}${r.objet}`, detail: `relance le ${dateCourte(r.prochaine)}${r.nb_relances ? ` · déjà relancé ${r.nb_relances} fois` : ''} · envoyé le ${dateCourte(r.envoye_le)}` })).join('')}</ul>`;
  },
  echeances(d) {
    if (!d.echeances.length) return '<div class="vide"><strong>Aucune échéance</strong></div>';
    return `<ul class="liste">${d.echeances.map((r) => ligne({ genre: 'echeance', id: r.id, titre: r.objet, detail: `avant le ${dateCourte(r.prochaine)}` })).join('')}</ul>`;
  },
  unjour(d) {
    if (!d.taches.length) return '<div class="vide"><strong>Pile vide</strong></div>';
    return `<ul class="liste">${d.taches.map((t) => ligne({ genre: 'tache', id: t.id, titre: t.titre, detail: t.un_jour_depuis ? `depuis le ${dateCourte(t.un_jour_depuis)}` : '' })).join('')}</ul>`;
  }
};

// ---------- Actions ----------
async function action(corps, message) {
  try {
    const r = await api('', corps);
    if (r.ok === false) toast(r.message || 'Impossible');
    else if (message !== null) toast(message || r.message || 'C’est fait');
    return r;
  } catch (e) { if (e.message !== 'connexion') toast(e.message); }
}

function feuille(html) {
  $('#toast').classList.remove('vu');
  $('#feuille').innerHTML = html;
  $('#feuille').hidden = false;
  $('#fond').hidden = false;
}
function fermerFeuille() { $('#feuille').hidden = true; $('#fond').hidden = true; }

function feuilleLigne(li) {
  const id = li.dataset.id;
  const genre = li.dataset.genre;
  const titre = [...li.querySelectorAll('.t, .o, .ct, .cs')].map((x) => x.textContent).join(' : ');
  const choix = genre === 'tache'
    ? [['deplacer:demain', 'Demain', 'principal'], ['date', 'Choisir une date'], ['deplacer:', 'Un jour'], ['effacer', 'Effacer', 'danger']]
    : genre === 'relance'
      ? [['relance_faite', 'J’ai relancé', 'principal'], ['relance_reponse', 'Réponse reçue'], ['relance_reporter:demain', 'Demain'], ['date-r', 'Choisir une date'], ['relance_abandon', 'Abandonner', 'danger']]
      : [['relance_reponse', 'C’est réglé', 'principal'], ['relance_reporter:demain', 'Demain'], ['date-r', 'Choisir une date']];
  feuille(`<p class="ft">${esc(titre)}</p>${choix.map(([a, t, c]) => `<button class="act ${c || ''}" data-a="${a}">${t}</button>`).join('')}`);
  $('#feuille').onclick = async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'date' || a === 'date-r') {
      feuille(`<p class="ft">${esc(titre)}</p><input type="date" id="d" min="${etat.donnees.aujourdhui}"><button class="valider" id="ok">Valider</button>`);
      $('#ok').onclick = async () => {
        const date = $('#d').value;
        if (!date) return;
        fermerFeuille();
        await action(a === 'date' ? { action: 'deplacer', id, date } : { action: 'relance_reporter', id, date });
        charger();
      };
      return;
    }
    fermerFeuille();
    const [act, val] = a.split(':');
    const corps = { action: act, id };
    if (act === 'deplacer') corps.date = val || null;
    if (act === 'relance_reporter') corps.date = val;
    li.remove();
    await action(corps);
    charger();
  };
}

async function faite(li) {
  li.classList.add('fini');
  const id = li.dataset.id;
  await action({ action: 'faite', id }, null);
  toast('Fait', async () => { await action({ action: 'annuler', id }, 'Remis'); charger(); });
  setTimeout(() => charger(), 900);
}

function ajouter() {
  feuille(`<p class="ft">Ajouter</p><p class="exemple">Parle (micro du clavier) ou écris : « rdv demain 15 h dentiste », « appeler Fabien vendredi »</p>
  <form id="fa"><input type="text" id="texte" autocomplete="off" enterkeyhint="done" placeholder="Ce que tu as à faire"><button class="valider">Ajouter</button></form>`);
  setTimeout(() => $('#texte').focus(), 50);
  $('#fa').onsubmit = async (e) => {
    e.preventDefault();
    const texte = $('#texte').value.trim();
    if (!texte) return;
    fermerFeuille();
    await action({ action: 'ajouter', texte });
    charger();
  };
}

// ---------- Tableau : carte lâchée dans une autre colonne ----------
const plusJours = (j, n) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
async function deplacerCarte(li, col) {
  const id = li.dataset.id;
  const genre = li.dataset.genre;
  const auj = etat.donnees.aujourdhui;
  const fixe = col === 'aujourdhui' ? auj : col === 'demain' ? plusJours(auj, 1) : col === 'un_jour' ? null : undefined;
  if (genre !== 'tache' && (col === 'un_jour')) { toast('Une relance garde une date'); return charger(); }
  if (genre === 'tache' && col === 'attente') { toast('« En attente » sert aux relances'); return charger(); }
  const envoyer = async (date) => {
    if (genre === 'tache') await action({ action: 'deplacer', id, date }, null);
    else await action({ action: 'relance_reporter', id, date }, null);
    toast(date ? `Déplacé au ${date.slice(8, 10)}/${date.slice(5, 7)}` : 'Rangé dans « Un jour »');
    charger();
  };
  if (fixe !== undefined) return envoyer(fixe);
  // Cette semaine / Plus tard / En attente (relance) : on choisit le jour
  const min = col === 'semaine' ? plusJours(auj, 2) : col === 'plus_tard' ? plusJours(auj, 7) : plusJours(auj, 1);
  const max = col === 'semaine' ? plusJours(auj, 6) : '';
  feuille(`<p class="ft">Quel jour ?</p><input type="date" id="d" min="${min}" ${max ? `max="${max}"` : ''} value="${min}"><button class="valider" id="ok">Valider</button>`);
  $('#ok').onclick = () => { const date = $('#d').value; if (!date) return; fermerFeuille(); envoyer(date); };
  $('#fond').onclick = () => { fermerFeuille(); $('#fond').onclick = fermerFeuille; charger(); };
}
async function ordonnerColonne(colEl) {
  if (!colEl) return;
  const ids = [...colEl.querySelectorAll('.carte[data-genre="tache"]')].map((x) => x.dataset.id);
  if (ids.length > 1) await action({ action: 'ordonner_liste', ids }, null);
}

// ---------- Réordonner à la main : rester appuyé puis glisser (T11) ----------
function reordonnable(liste) {
  let tenue = null, minuterie = null, depart = 0, decalage = 0;
  liste.addEventListener('pointerdown', (e) => {
    const li = e.target.closest('.ligne');
    if (!li || li.dataset.genre !== 'tache' || e.target.closest('.rond')) return;
    depart = e.clientY;
    minuterie = setTimeout(() => {
      tenue = li;
      li.classList.add('levee');
      li.setPointerCapture(e.pointerId);
      if (navigator.vibrate) navigator.vibrate(10);
    }, 380);
  });
  liste.addEventListener('pointermove', (e) => {
    if (!tenue) { if (Math.abs(e.clientY - depart) > 8) clearTimeout(minuterie); return; }
    e.preventDefault();
    decalage = e.clientY - depart;
    tenue.style.transform = `translateY(${decalage}px) scale(1.02)`;
    const autres = [...liste.querySelectorAll('.ligne')].filter((x) => x !== tenue);
    for (const x of autres) {
      const r = x.getBoundingClientRect();
      if (e.clientY > r.top && e.clientY < r.bottom) {
        if (e.clientY < r.top + r.height / 2) liste.insertBefore(tenue, x); else liste.insertBefore(tenue, x.nextSibling);
        depart = e.clientY; decalage = 0; tenue.style.transform = 'scale(1.02)';
        break;
      }
    }
  });
  const fin = async () => {
    clearTimeout(minuterie);
    if (!tenue) return;
    tenue.classList.remove('levee');
    tenue.style.transform = '';
    tenue = null;
    const ids = [...liste.querySelectorAll('.ligne[data-genre="tache"]')].map((x) => x.dataset.id);
    await action({ action: 'ordonner_liste', ids }, null);
  };
  liste.addEventListener('pointerup', fin);
  liste.addEventListener('pointercancel', fin);
  liste.addEventListener('contextmenu', (e) => e.preventDefault());
}

function brancher() {
  document.querySelectorAll('.question').forEach((q) => {
    q.onclick = async (e) => {
      const b = e.target.closest('[data-choix]');
      if (!b) return;
      q.remove();
      await action({ action: 'repondre', id: q.dataset.q, choix: b.dataset.choix });
      charger();
    };
  });
  document.querySelectorAll('.liste').forEach((liste) => {
    liste.onclick = (e) => {
      const li = e.target.closest('.ligne');
      if (!li || li.classList.contains('levee')) return;
      if (e.target.closest('.rond')) return faite(li);
      const br = e.target.closest('[data-r]');
      if (br) { li.classList.add('fini'); return action({ action: br.dataset.r, id: li.dataset.id }).then(() => charger()); }
      feuilleLigne(li);
    };
  });
  document.querySelectorAll('.liste.taches').forEach(reordonnable);
  const board = $('#board');
  if (board) {
    const enCours = glisser(board, { deplacer: deplacerCarte, ordonner: ordonnerColonne });
    board.onclick = (e) => {
      const li = e.target.closest('.carte');
      if (!li || enCours()) return;
      if (e.target.closest('.rond')) return faite(li);
      const br = e.target.closest('[data-r]');
      if (br) { li.classList.add('fini'); return action({ action: br.dataset.r, id: li.dataset.id }).then(() => charger()); }
      feuilleLigne(li);
    };
    const lq = document.querySelector('.lien-q');
    if (lq) lq.onclick = (e) => { e.preventDefault(); $('#col-questions').scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }); };
  }
}

$('#menu-btn').onclick = () => {
  const m = $('#menu');
  m.hidden = !m.hidden;
  $('#menu-btn').setAttribute('aria-expanded', String(!m.hidden));
};
$('#menu').onclick = (e) => {
  const b = e.target.closest('[data-vue]');
  if (!b) return;
  $('#menu').hidden = true;
  charger(b.dataset.vue);
};
$('#fond').onclick = fermerFeuille;
$('#parler').onclick = ajouter;
document.addEventListener('visibilitychange', () => { if (!document.hidden) charger(); });
charger('tableau');
