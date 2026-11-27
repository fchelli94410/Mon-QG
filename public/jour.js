// Ma journée — écran d'accueil de la refonte (cahier des charges § 2.1).
// Lit et écrit uniquement par /api/home?op=coeur (le cœur). Aucune autre source.

const $ = (s) => document.querySelector(s);
const API = '/api/home?op=coeur';
const etat = { vue: 'jour', donnees: null, annuler: null };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateLongue = (j) => { const d = new Date(j + 'T12:00:00'); const t = `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`; return t[0].toUpperCase() + t.slice(1); };
const dateCourte = (j) => (j ? `${j.slice(8, 10)}/${j.slice(5, 7)}` : '');
const heure = (iso) => { if (!iso || iso.length <= 10) return 'Journée'; const [h, m] = iso.slice(11, 16).split(':'); return `${Number(h)} h${m !== '00' ? ' ' + m : ''}`; };
const TITRES = { jour: 'Aujourd’hui', semaine: 'Cette semaine', attente: 'En attente', echeances: 'Échéances', unjour: 'Un jour' };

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
  $('#contenu').innerHTML = (VUES[vue] || VUES.jour)(d);
  $('#compte').textContent = vue === 'jour' ? (d.reste ? `Reste ${d.reste} · Fait ${d.fait}` : `Fait ${d.fait}`) : '';
  brancher();
}

const section = (titre, n, html) => `<section class="bloc"><h2>${esc(titre)}${n ? `<span class="nb">${n}</span>` : ''}</h2>${html}</section>`;
const carteRdv = (e) => `<div class="rdv"><span class="h">${e.journee ? 'Journée' : esc(heure(e.debut))}</span><span class="rt">${esc(e.titre)}</span></div>`;
const blocQuestions = (d) => (d.questions || []).map((q) => `
  <div class="question" data-q="${esc(q.id)}"><p>${esc(q.texte)}</p>
  <div class="choix">${(q.choix || ['Oui', 'Non']).map((c) => `<button data-choix="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>`).join('')
  + (d.questions_en_attente ? `<p class="plus-questions">${d.questions_en_attente} autre${d.questions_en_attente > 1 ? 's' : ''} question${d.questions_en_attente > 1 ? 's' : ''} ensuite</p>` : '');

const marque = (l) => (l.genre === 'relance' ? '<span class="marque" aria-hidden="true">↻</span>' : l.genre === 'echeance' ? '<span class="marque ech" aria-hidden="true">!</span>' : '<button class="rond" aria-label="Fait"></button>');
const ETIQUETTE = { relance: 'Relance', echeance: 'Échéance' };

const ligne = (l) => {
  const sous = [l.retard > 0 ? `<span class="retard">en retard (${l.retard} j)</span>` : '', l.nb > 1 ? `${l.nb} éléments` : '', esc(l.detail || '')].filter(Boolean).join(' · ');
  const tag = ETIQUETTE[l.genre] ? `<span class="tag ${l.genre}">${ETIQUETTE[l.genre]}</span>` : '';
  return `<li class="ligne ${l.genre}" data-id="${esc(l.id)}" data-genre="${l.genre}">${marque(l)}<span class="corps">${tag}<span class="t">${esc(l.titre)}</span>${sous ? `<span class="d">${sous}</span>` : ''}</span></li>`;
};

const VUES = {
  jour(d) {
    const rdv = (d.rendez_vous || []).map(carteRdv).join('');
    const agenda = d.agenda === 'absent' ? '<p class="info">Agenda Outlook pas branché sur cette version de test.</p>' : d.agenda === 'erreur' ? '<p class="info">Agenda Outlook injoignable pour l’instant.</p>' : '';
    const lignes = d.lignes || [];
    const nq = (d.questions || []).length;
    // Ordre voulu par Franck (27/11) : rendez-vous, puis à faire, puis les questions
    return section('Rendez-vous', (d.rendez_vous || []).length, rdv ? `<div class="rdvs">${rdv}</div>` : (agenda || '<p class="info">Aucun rendez-vous.</p>'))
      + section('À faire', lignes.length, lignes.length ? `<ul class="liste" id="liste">${lignes.map(ligne).join('')}</ul>`
        : `<div class="vide"><strong>Journée terminée</strong>Rien d’autre aujourd’hui.</div>`)
      + (nq ? section('À confirmer', nq + (d.questions_en_attente || 0), blocQuestions(d)) : '');
  },
  semaine(d) {
    return d.jours.map((j, i) => {
      const items = [
        ...(j.rendez_vous.length ? [`<div class="rdvs">${j.rendez_vous.map(carteRdv).join('')}</div>`] : []),
        ...(j.taches.length + j.relances.length ? [`<ul class="liste">${[...j.taches.map((t) => ligne({ genre: 'tache', id: t.id, titre: t.titre, detail: t.detail })), ...j.relances.map((r) => ligne({ genre: r.genre === 'echeance' ? 'echeance' : 'relance', id: r.id, titre: r.genre === 'echeance' ? r.objet : `Relancer ${r.contact || ''} : ${r.objet}`, detail: '' }))].join('')}</ul>`] : [])
      ].join('');
      return `<section class="jour-sem"><h3>${i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : dateLongue(j.jour)}</h3>${items || '<p class="rien">Rien de prévu</p>'}</section>`;
    }).join('') + ((d.questions || []).length ? section('À confirmer', d.questions.length, blocQuestions(d)) : '');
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
  const titre = li.querySelector('.t').textContent;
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
      feuilleLigne(li);
    };
  });
  const l = $('#liste');
  if (l) reordonnable(l);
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
charger('jour');
