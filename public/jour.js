// Mon QG — accueil de la refonte (cahier des charges § 2.1, revu avec Franck le 27/11).
// Accueil = le coup d'œil : la carte des 3 compteurs (rendez-vous, à faire, dossiers en cours) et les questions.
// Un appui sur un compteur ouvre sa page. Onglets en bas : Programme (actions, échéances, relances par semaine, mois,
// année ou sans date), Dossiers et Idées (groupes repliables).
// Lit et écrit uniquement par /api/home?op=coeur (le cœur).
import { brancherChamp, entreeValide } from './micro.js?v=2';

const $ = (s) => document.querySelector(s);
const API = '/api/home?op=coeur';
const etat = { vue: 'jour', donnees: null, periode: 'semaine', filtre: null, mois: null, jourChoisi: null };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const dateLongue = (j) => { const d = new Date(j + 'T12:00:00'); return majuscule(`${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`); };
const dateCourte = (j) => { if (!j) return ''; const d = new Date(j + 'T12:00:00'); return `${JOURS[d.getDay()].slice(0, 3)}. ${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const heure = (iso) => { if (!iso || iso.length <= 10) return 'Journée'; const [h, m] = iso.slice(11, 16).split(':'); return `${Number(h)} h${m !== '00' ? ' ' + m : ''}`; };
const plusJours = (j, n) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TITRES = { rdv: 'Rendez-vous', faire: 'À faire', jour: 'Aujourd’hui', programme: 'Programme', mois: 'Mois', metriques: 'Métriques', projets: 'Dossiers', idees: 'Idées' };

// ---------- Échanges avec le serveur ----------
async function api(params = '', corps) {
  const r = await fetch(API + params, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), credentials: 'same-origin' } : { credentials: 'same-origin' });
  if (r.status === 401) { connexion(); throw new Error('connexion'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || 'Erreur');
  return j;
}

async function action(corps, message) {
  try {
    const r = await api('', corps);
    if (r.ok === false) toast(r.message || 'Impossible');
    else if (message !== null) toast(message || r.message || 'C’est fait');
    return r;
  } catch (e) { if (e.message !== 'connexion') toast(e.message); }
}

function toast(message, annuler) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(message)}</span>${annuler ? '<button id="t-annuler">Annuler</button>' : ''}`;
  t.classList.add('vu');
  clearTimeout(toast.minuterie);
  if (annuler) $('#t-annuler').onclick = () => { t.classList.remove('vu'); annuler(); };
  toast.minuterie = setTimeout(() => t.classList.remove('vu'), annuler ? 5000 : Math.min(7000, 2600 + String(message).length * 30));
}

function connexion() {
  document.body.innerHTML = `<main class="connexion"><h1>Mon QG</h1><form id="f"><input type="password" id="mdp" placeholder="Mot de passe" autocomplete="current-password" autofocus><button>Entrer</button></form><p id="err" class="vide-l"></p></main>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('#mdp').value }) });
    if (r.ok) location.reload(); else $('#err').textContent = 'Mot de passe incorrect.';
  };
}

// ---------- Morceaux d'écran ----------
const bloc = (titre, n, corps, lien, ancre, couleur = '') => `<section class="bloc ${couleur}"${ancre ? ` id="${ancre}"` : ''}><div class="bloc-t"><h2>${esc(titre)}</h2>${n != null ? `<span class="nb">${n}</span>` : ''}${lien ? `<button class="voir" data-vue="${lien}">Tout voir</button>` : ''}</div>${corps}</section>`;

// Tout est une tâche (Franck, 27/11) : une action, une action liée à un mail, une relance ou une échéance.
// Le titre en gros ; dessous, une petite ligne qui dit ce que c'est (le genre en couleur, puis le contexte).
const GENRE = { action: 'Action', mail: 'Mail', relance: 'Relance', echeance: 'Échéance' };
const sorte = (l) => (l.genre === 'tache' ? (l.sorte || 'action') : l.genre);

function sousTitre(l, date) {
  const k = sorte(l);
  const bouts = [];
  if (l.genre === 'relance') {
    if (l.contact) bouts.push(l.contact);
    if (l.attente_jours) bouts.push(`${l.attente_jours} j sans réponse`);
    if (l.relance_le) bouts.push(`relance ${dateCourte(l.relance_le)}`);
  } else if (l.genre === 'echeance') {
    bouts.push(l.detail || (l.prochaine ? `avant le ${dateCourte(l.prochaine)}` : ''));
  } else {
    if (date && l.date) bouts.push(dateCourte(l.date));
    if (l.nb > 1) bouts.push(`${l.nb} éléments`);
    if (l.detail) bouts.push(l.detail);
  }
  const retard = l.retard > 0 ? ` <span class="rouge">· en retard de ${l.retard} j</span>` : '';
  const texte = bouts.filter(Boolean).join(' · ');
  // 04/12 (test écran) : « Action » est le cas normal, l'étiquette n'apparaît que pour ce qui sort de l'ordinaire (relance, mail, échéance)
  const etiquette = k === 'action' ? '' : `<span class="genre g-${k}">${GENRE[k]}</span>`;
  return `${etiquette}${retard}${texte ? ` <span class="ctx">${etiquette || retard ? '· ' : ''}${esc(texte)}</span>` : ''}`;
}

function ligne(l, { date = false } = {}) {
  const titre = l.genre === 'relance' ? (l.objet || l.titre) : l.titre;
  return `<li class="ligne" data-id="${esc(l.id)}" data-genre="${l.genre}"${l.mail ? ` data-mail="${esc(l.mail)}"` : ''}><button class="rond r-${sorte(l)}" aria-label="${l.genre === 'relance' ? 'Relance : que faire ?' : 'Fait'}"></button><span class="corps"><span class="t">${esc(titre)}</span><span class="s">${sousTitre(l, date)}</span></span></li>`;
}

const rdv = (e) => `<li class="rdv"><span class="h">${e.journee ? 'Journée' : esc(heure(e.debut))}</span><span class="t">${esc(e.titre)}</span></li>`;
const projet = (p) => `<li class="projet"><a href="${esc(p.lien)}" target="_blank" rel="noopener"><span class="t">${esc(p.titre)}</span>${p.detail ? `<span class="s">${esc(p.detail)}</span>` : ''}</a></li>`;

// 04/12 (règles D, E) : UNE seule question à la fois ; elle dit qui a écrit, l'objet, la date et l'heure,
// et ce que « Oui » et « Non » déclenchent. Les autres attendent, rangées par urgence.
const questionHTML = (q) => {
  const origine = [q.qui ? `De ${q.qui}` : 'Question de Mon QG', q.objet ? `« ${q.objet} »` : '', q.quand ? `le ${q.quand}` : ''].filter(Boolean).join(' · ');
  const eff = [q.oui ? `<b>${esc(q.choix_oui || 'Oui')}</b> : ${esc(q.oui)}` : '', q.non && q.choix_non ? `<b>${esc(q.choix_non)}</b> : ${esc(q.non)}` : ''].filter(Boolean).join('<br>');
  return `<div class="question" data-q="${esc(q.id)}"><p class="qo">${esc(origine)}</p><p class="qt">${esc(q.titre || q.texte)}</p>${q.sous ? `<p class="qs">${esc(q.sous)}</p>` : ''}${eff ? `<p class="qe">${eff}</p>` : ''}<div class="choix">${(q.choix || ['Oui', 'Non']).map((c) => `<button data-choix="${esc(c)}">${esc(c)}</button>`).join('')}</div><button class="pas-claire" data-choix="pas claire">Question pas claire</button></div>`; // QUE4 (08/12) : facultatif, la question est retirée et réécrite
};
const questions = (qs, enPlus) => qs.slice(0, 1).map(questionHTML).join('')
  + (enPlus ? `<p class="vide-l">${enPlus} autre${enPlus > 1 ? 's' : ''} en attente : la suivante viendra après ta réponse</p>` : '');

// REL2 (refonte agenda, écran provisoire du lot 1a, DC03) : ce que Mon QG a fait seul ces 7 derniers jours, avec « Annuler »
// (remet l'attente comme avant ; la preuve refusée ne revient plus). Remplacé par l'écran « Fait seul » (É7) au lot suivant.
const faitSeul = (l) => (l.length ? bloc('Fait seul', l.length, `<ul class="liste-fs">${l.map((x) => `<li class="fs" data-fs="${esc(x.id)}"><span class="t">${esc(x.titre)}</span>${x.preuve ? `<span class="s">${esc(x.preuve)}${x.le ? ` · le ${esc(x.le)}` : ''}</span>` : ''}<button class="fs-annuler">Annuler</button></li>`).join('')}</ul>`, null, 'b-fs', 'c-rdv') : '');

// Groupe repliable (onglets) : fermé par défaut, sauf le premier
const groupe = (titre, n, corps, ouvert) => `<details class="groupe"${ouvert ? ' open' : ''}><summary><span class="g-t">${esc(titre)}</span><span class="nb">${n}</span></summary>${corps}</details>`;

// ---------- Écrans ----------
const VUES = {
  jour(d) {
    const rdvs = d.rendez_vous || [];
    const lignes = d.lignes || [];
    const projets = d.projets || [];
    const qs = d.questions || [];
    const agenda = d.agenda === 'absent' ? 'Agenda Outlook pas branché sur cette version de test.' : d.agenda === 'erreur' ? 'Agenda Outlook injoignable pour l’instant.' : 'Aucun rendez-vous aujourd’hui.';
    // Page d'accueil = le coup d'œil (Franck, 27/11) : la carte des 3 compteurs, puis les questions.
    // Un appui sur un compteur ouvre sa page : rendez-vous, tâches du jour, dossiers en cours.
    const total = lignes.length + (d.fait || 0);
    const pct = total ? Math.round(((d.fait || 0) / total) * 100) : 100;
    const prochain = rdvs.find((e) => e.debut && e.debut.length > 10 && e.debut.slice(11, 16) >= new Date().toTimeString().slice(0, 5));
    const resume = `<section class="resume">
      <div class="tuiles">
        <button class="tuile" data-vue="rdv"><b>${rdvs.length}</b><span>rendez-vous</span></button>
        <button class="tuile forte" data-vue="faire"><b>${lignes.length}</b><span>à faire</span></button>
        <button class="tuile" data-vue="projets"><b>${projets.length}</b><span>dossiers</span></button>
      </div>
      <div class="barre"><i style="width:${pct}%"></i></div>
      <p class="prog"><b>${d.fait || 0}</b> fait sur ${total}${lignes.length ? '' : ' · journée terminée'}</p>
    </section>`;
    const reperes = [
      prochain ? `<button class="repere" data-vue="rdv"><span class="rp-c c1">Prochain rendez-vous</span><span class="rp-t">${esc(heure(prochain.debut))} · ${esc(prochain.titre)}</span></button>` : '',
      // rappel de la veille : les rendez-vous de demain sont annoncés sur l'accueil
      (d.rendez_vous_demain || []).length ? `<button class="repere" data-vue="rdv"><span class="rp-c c3">Demain</span>${d.rendez_vous_demain.map((e) => `<span class="rp-t">${esc(heure(e.debut))} · ${esc(e.titre)}</span>`).join('')}</button>` : '',
      // 28/11 : les 7 jours à venir (dates butoirs, rendez-vous) en une ligne
      (d.semaine || []).length ? `<button class="repere" data-vue="programme"><span class="rp-c c4">Cette semaine</span>${d.semaine.map((x) => `<span class="rp-t">${esc(x)}</span>`).join('')}</button>` : '',
''
    ].join('');
    // Le plus important, ce sont les tâches (Franck, 27/11) : la liste du jour est affichée tout de suite sur l'accueil
    return resume + (reperes ? `<div class="reperes">${reperes}</div>` : '')
      + bloc('À faire aujourd’hui', lignes.length, lignes.length ? `<ul class="liste" id="liste-jour">${lignes.map((l) => ligne(l)).join('')}</ul>` : '<p class="fini-l">Tout est fait pour aujourd’hui.</p>', 'programme', 'b-faire', 'c-faire')
      + (qs.length ? bloc('Question', 1 + (d.questions_en_attente || 0), questions(qs, d.questions_en_attente), null, 'b-q', 'c-q') : '')
      + faitSeul(d.fait_seul || [])
      + '<p class="ancien"><a href="/siri.html">Parler avec Siri</a></p>';
  },
  // Pages ouvertes depuis les compteurs
  rdv(d) {
    const rdvs = d.rendez_vous || [];
    const agenda = d.agenda === 'absent' ? 'Agenda Outlook pas branché sur cette version de test.' : d.agenda === 'erreur' ? 'Agenda Outlook injoignable pour l’instant.' : 'Aucun rendez-vous aujourd’hui.';
    const dem = d.rendez_vous_demain || [];
    return bloc('Aujourd’hui', rdvs.length, rdvs.length ? `<ul class="liste">${rdvs.map(rdv).join('')}</ul>` : `<p class="vide-l">${agenda}</p>`, null, null, 'c-rdv')
      + bloc('Demain', dem.length, dem.length ? `<ul class="liste">${dem.map(rdv).join('')}</ul>` : '<p class="vide-l">Aucun rendez-vous demain.</p>', null, null, 'c-rdv');
  },
  faire(d) {
    const lignes = d.lignes || [];
    return bloc('Aujourd’hui', lignes.length, lignes.length ? `<ul class="liste" id="liste-jour">${lignes.map((l) => ligne(l)).join('')}</ul>` : '<p class="fini-l">Tout est fait pour aujourd’hui.</p>', 'programme', null, 'c-faire');
  },
  // Programme : même présentation que l'accueil ; compteurs Actions / Échéances / Relances, période au choix
  programme(d) {
    const c = d.compteurs;
    const tuile = (cle, n, mot) => `<button class="tuile${etat.filtre === cle ? ' forte' : ''}" data-filtre="${cle}"><b>${n}</b><span>${mot}${n > 1 ? 's' : ''}</span></button>`;
    const resume = `<section class="resume"><div class="tuiles">${tuile('actions', c.actions, 'action')}${tuile('echeances', c.echeances, 'échéance')}${tuile('relances', c.relances, 'attente')}</div>
      <p class="astuce">${d.total} ouverte${d.total > 1 ? 's' : ''} en tout (toutes dates) · <button class="tout" data-periode="tout">tout voir</button></p>
      <p class="astuce">${etat.filtre ? `Seulement les ${({ actions: 'actions', echeances: 'échéances', relances: 'attentes' })[etat.filtre]} · <button class="tout" data-filtre="${etat.filtre}">tout afficher</button>` : 'Touche un chiffre pour ne voir que ce genre'}</p>
      <div class="periodes">${[['semaine', 'Semaine'], ['mois', 'Mois'], ['annee', 'Année'], ['sansdate', 'Sans date'], ['tout', 'Tout']].map(([k, t]) => `<button data-periode="${k}"${etat.periode === k ? ' aria-current="true"' : ''}>${t}</button>`).join('')}</div></section>`;
    const garde = (x) => !etat.filtre || (etat.filtre === 'actions' ? x.genre === 'tache' : etat.filtre === 'echeances' ? x.genre === 'echeance' : x.genre === 'relance');
    const titreGroupe = (g) => (/^\d{4}-\d{2}-\d{2}$/.test(g.titre) ? dateLongue(g.titre) : majuscule(g.titre));
    const blocs = d.groupes.map((g) => { const l = g.cartes.filter(garde); return l.length ? bloc(titreGroupe(g), l.length, `<ul class="liste">${l.map((x) => ligne(x, { date: d.periode !== 'semaine' })).join('')}</ul>`, null, null, g.cle === '0a-retard' ? 'c-retard' : 'c-faire') : ''; }).join('');
    return resume + (blocs || '<p class="fini-l">Rien de prévu sur cette période.</p>');
  },
  // Vue Mois (PC) : un point par jour et par genre ; un appui sur un jour montre le détail à côté
  mois(d) {
    etat.mois = d.mois;
    const [a, m] = d.mois.split('-').map(Number);
    const premier = new Date(Date.UTC(a, m - 1, 1));
    const nb = new Date(Date.UTC(a, m, 0)).getUTCDate();
    const decal = (premier.getUTCDay() + 6) % 7; // lundi en premier
    const GENRES = [['rdv', 'Rendez-vous'], ['echeances', 'Échéance'], ['relances', 'Relance'], ['taches', 'Tâche']];
    const cases = [];
    for (let i = 0; i < decal; i++) cases.push('<div class="cj vide"></div>');
    for (let j = 1; j <= nb; j++) {
      const date = `${d.mois}-${String(j).padStart(2, '0')}`;
      const x = d.jours[date] || {};
      const points = GENRES.filter(([k]) => (x[k] || []).length).map(([k, t]) => `<span class="pt p-${k}" title="${(x[k] || []).length} ${t.toLowerCase()}${(x[k] || []).length > 1 ? 's' : ''}">${(x[k] || []).length}</span>`).join('');
      cases.push(`<button class="cj${date === d.aujourdhui ? ' auj' : ''}${date === etat.jourChoisi ? ' choisi' : ''}" data-jour="${date}"><span class="nj">${j}</span><span class="pts">${points}</span></button>`);
    }
    const nom = `${MOIS[m - 1]} ${a}`;
    const choisi = etat.jourChoisi && etat.jourChoisi.startsWith(d.mois) ? etat.jourChoisi : d.aujourdhui.startsWith(d.mois) ? d.aujourdhui : null;
    const x = (choisi && d.jours[choisi]) || {};
    const detail = choisi ? bloc(dateLongue(choisi), null,
      ((x.rdv || []).length ? `<ul class="liste">${x.rdv.map(rdv).join('')}</ul>` : '')
      + ([...(x.echeances || []), ...(x.relances || []), ...(x.taches || [])].length ? `<ul class="liste">${[...(x.echeances || []), ...(x.relances || []), ...(x.taches || [])].map((c) => ligne(c)).join('')}</ul>` : '')
      || '<p class="vide-l">Rien ce jour-là.</p>', null, null, 'c-faire') : '';
    return `<div class="mois-tete"><button data-mois="-1" aria-label="Mois précédent">‹</button><h2>${majuscule(nom)}</h2><button data-mois="1" aria-label="Mois suivant">›</button></div>
      <p class="legende">${GENRES.map(([k, t]) => `<span><i class="pt p-${k}"></i>${t}</span>`).join('')}</p>
      <div class="mois-grille"><div class="grille">${['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map((j) => `<span class="jsem">${j}</span>`).join('')}${cases.join('')}</div><div class="mois-detail">${detail}</div></div>`
      + (d.agenda && d.agenda !== 'ok' ? '<p class="vide-l">Agenda Outlook injoignable : rendez-vous absents.</p><button class="act outlook-co">Reconnecter Outlook</button>' : '');
  },
  // Métriques (PC)
  metriques(d) {
    const max = Math.max(1, ...d.semaines.map((s) => s.faites));
    const L = 560, H = 160, pas = L / d.semaines.length, larg = Math.min(36, pas - 14);
    const barres = d.semaines.map((s, i) => {
      const h = Math.round((s.faites / max) * (H - 24));
      const x = Math.round(i * pas + (pas - larg) / 2);
      return `<g class="barre-g"><rect class="zone" x="${Math.round(i * pas)}" y="0" width="${Math.round(pas)}" height="${H}"></rect>${s.faites ? `<path class="b" d="M${x},${H} v-${Math.max(0, h - 4)} q0,-4 4,-4 h${larg - 8} q4,0 4,4 v${Math.max(0, h - 4)} z"></path>` : ''}<text x="${x + larg / 2}" y="${H + 16}" class="ax">${s.debut.slice(8, 10)}/${s.debut.slice(5, 7)}</text>${s.faites ? `<text x="${x + larg / 2}" y="${H - h - 6}" class="val">${s.faites}</text>` : ''}<title>Semaine du ${s.debut.slice(8, 10)}/${s.debut.slice(5, 7)} : ${s.faites} tâche${s.faites > 1 ? 's' : ''} faite${s.faites > 1 ? 's' : ''}</title></g>`;
    }).join('');
    const tuile = (n, t) => `<div class="stat"><b>${n ?? '—'}</b><span>${t}</span></div>`;
    return bloc('Tâches faites par semaine', null, `<svg class="graphe" viewBox="0 0 ${L} ${H + 24}" role="img" aria-label="Tâches faites par semaine, 8 dernières semaines"><line x1="0" y1="${H}" x2="${L}" y2="${H}" class="base"></line>${barres}</svg>
        <table class="tableau-cache"><caption>Tâches faites par semaine</caption>${d.semaines.map((s) => `<tr><th>${s.debut}</th><td>${s.faites}</td></tr>`).join('')}</table>`, null, null, 'c-faire')
      + bloc('En ce moment', null, `<div class="stats">${tuile(d.ouvertes, 'tâches ouvertes')}${tuile(d.attentes, 'attentes en cours')}${tuile(d.reponses_30j, 'réponses reçues (30 j)')}${tuile(d.delai_moyen_jours == null ? '—' : d.delai_moyen_jours + ' j', 'délai moyen de réponse')}</div>`, null, null, 'c-rdv')
      + bloc('Fiabilité de Mon QG', null, `<div class="stats">${tuile(d.doublons_evites, 'doublons évités seuls')}${tuile(d.doublons_rates, 'doublons ratés (réunis à la main)')}${tuile(d.erreurs_pour_100 + ' %', 'erreurs pour 100 créations')}${tuile(d.questions_ouvertes, 'questions en attente')}</div>`, null, null, 'c-dossiers');
  },
  // 03/12 (Franck) : il n'y a que des tâches et des DOSSIERS (un objectif de fin, plusieurs tâches). Plus de tri
  // « Projets / Suivis / À trier » (27/11, remplacé). Un dossier sans objectif de fin montre le bouton pour l'écrire.
  projets(d) {
    if (!d.projets) return `<p class="vide-l">${esc(d.erreur || '')}</p>`;
    const ligne = (p) => projet({ ...p, detail: p.objectif ? `Fini quand : ${p.objectif}` : p.detail }).replace('</li>', p.objectif ? '</li>' : `<button class="ecrire-obj" data-obj="${esc(p.id)}" data-titre="${esc(p.titre)}">Écrire l’objectif de fin</button></li>`);
    return groupe('Dossiers', d.projets.length, d.projets.length ? `<ul class="liste">${d.projets.map(ligne).join('')}</ul>` : '<p class="vide-l">Aucun.</p>', true)
      + '<p class="vide-l">Outlook ne répond plus, ou Mon QG demande de nouveaux droits ?</p><button class="act outlook-co">Reconnecter Outlook</button>';
  },
  idees(d) {
    if (!d.idees) return `<p class="vide-l">${esc(d.erreur || '')}</p>`;
    const business = d.idees.filter((i) => i.genre === 'Idée business');
    const autres = d.idees.filter((i) => i.genre !== 'Idée business');
    return (business.length ? groupe('Idées business', business.length, `<ul class="liste">${business.map(projet).join('')}</ul>`, true) : '')
      + (autres.length ? groupe('Autres idées', autres.length, `<ul class="liste">${autres.map(projet).join('')}</ul>`, !business.length) : '')
      || '<p class="vide-l">Aucune idée notée.</p>';
  }
};

async function charger(vue = etat.vue) {
  etat.vue = vue;
  const onglet = vue === 'rdv' || vue === 'faire' ? 'jour' : vue;
  document.querySelectorAll('#onglets button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.vue === onglet)));
  $('#titre').textContent = TITRES[vue];
  // les pages Rendez-vous et À faire lisent les mêmes données que l'accueil
  const source = vue === 'rdv' || vue === 'faire' ? 'jour' : vue;
  $('#retour').hidden = !(vue === 'rdv' || vue === 'faire');
  try {
    etat.donnees = await api('&vue=' + source + (vue === 'programme' ? '&periode=' + etat.periode : '') + (vue === 'mois' && etat.mois ? '&mois=' + etat.mois : ''));
  } catch (e) {
    if (e.message !== 'connexion') $('#contenu').innerHTML = `<p class="vide-l">Pas de réseau : ${esc(e.message)}</p>`;
    return;
  }
  const d = etat.donnees;
  $('#date').textContent = dateLongue(d.aujourdhui);
  $('#avance').innerHTML = '';
  $('#contenu').innerHTML = VUES[vue](d);
  brancher();
  // la synchronisation avec Notion tourne en arrière-plan : on réaffiche quand elle a eu le temps de finir
  if (d.synchro === 'lancee') setTimeout(() => { if (etat.vue === vue) charger(vue); }, 8000);
}

// ---------- Feuille d'actions (appui sur une ligne) ----------
let dicteeOuverte = null; // la dictée de la feuille ouverte : arrêtée quand la feuille change ou se ferme
function feuille(html) { dicteeOuverte?.arreter(); dicteeOuverte = null; $('#toast').classList.remove('vu'); $('#feuille').innerHTML = html; $('#feuille').hidden = false; $('#fond').hidden = false; }
function fermerFeuille() { dicteeOuverte?.arreter(); dicteeOuverte = null; $('#feuille').hidden = true; $('#fond').hidden = true; }

// 03/12 (Franck) : un mail s'ouvre dans l'appli Outlook, jamais dans Outlook web.
// PC Windows : Outlook du PC (via Mon QG, voir api/_outlookpc.js). Téléphone : appli Outlook
// (lien ms-outlook://emails/message/open?restID=…, non documenté par Microsoft : à défaut, l'appli s'ouvre sur la boîte).
function idMail(lien) {
  const m = String(lien || '').match(/[?&]ItemID=([^&#]+)/i);
  if (!m) return '';
  let id = m[1]; try { id = decodeURIComponent(id); } catch { /* tel quel */ }
  return id.replace(/\//g, '-').replace(/\+/g, '_');
}
function ouvrirMail(lien) {
  const id = idMail(lien);
  const ua = navigator.userAgent;
  if (id && /Windows/.test(ua)) { window.open(location.origin + '/api/home?op=ouvrirmail&id=' + encodeURIComponent(id), '_blank', 'noopener'); return; }
  if (/iPhone|iPad|iPod|Android/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    window.location.href = id ? 'ms-outlook://emails/message/open?restID=' + encodeURIComponent(id) : 'ms-outlook://';
    return;
  }
  window.open(lien, '_blank', 'noopener');
}

function actionsDe(li) {
  const id = li.dataset.id;
  const genre = li.dataset.genre;
  const titre = li.querySelector('.t').textContent;
  const choix = genre === 'tache'
    ? [['faite_attente', 'Fait, j’attends une réponse', 'principal'], ['note', 'Ajouter un commentaire'], ['meme', 'C’est la même que…'], ['deplacer:demain', 'Demain'], ['date', 'Choisir une date'], ['deplacer:', 'Un jour (sans date)'], ['effacer', 'Effacer (je ne m’en occupe plus)', 'danger']]
    : genre === 'relance'
      ? [['brouillon_relance', 'Préparer la relance (brouillon)', 'principal'], ['relance_faite', 'J’ai relancé'], ['relance_reponse', 'Réponse reçue'], ['note', 'Ajouter un commentaire'], ['relance_reporter:demain', 'Demain'], ['date-r', 'Choisir une date'], ['relance_abandon', 'Abandonner', 'danger']]
      : [['continuer', 'Continuer (comment j’avance)', 'principal'], ['relance_reponse', 'Finir (c’est réglé)'], ['note', 'Ajouter un commentaire'], ['relance_reporter:demain', 'Demain'], ['date-r', 'Choisir une date'], ['relance_abandon', 'Abandonner', 'danger']];
  // 03/12 (Franck) : une tâche ou relance venue d'un mail doit pouvoir ouvrir ce mail
  if (li.dataset.mail) choix.unshift(['ouvrir_mail', 'Ouvrir le mail']);
  if (li.dataset.mail && genre === 'tache') choix.splice(1, 0, ['brouillon_reponse', 'Préparer la réponse (brouillon)']);
  feuille(`<p class="ft">${esc(titre)}</p><div id="notes"></div>${choix.map(([a, t, c]) => `<button class="act ${c || ''}" data-a="${a}">${t}</button>`).join('')}`);
  // commentaires déjà notés sur cette tâche ou relance (les plus récents en bas)
  api('&vue=notes&id=' + encodeURIComponent(id)).then((r) => { const n = $('#notes'); if (n && r.notes && r.notes.length) n.innerHTML = `<ul class="notes">${r.notes.slice(-5).map((x) => `<li><b>${esc(x.jour ? x.jour.slice(8, 10) + '/' + x.jour.slice(5, 7) : '')}</b> ${esc(x.texte)}</li>`).join('')}</ul>`; }).catch(() => {});
  $('#feuille').onclick = async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'ouvrir_mail') { ouvrirMail(li.dataset.mail); return; }
    if (a === 'continuer') {
      // 03/12 (Franck) : à l'échéance, on continue (comment ?) ou on finit
      feuille(`<p class="ft">${esc(titre)}</p><p class="exemple">Comment tu avances ? Une tâche est créée pour demain ; l'échéance revient dans 7 jours si rien ne bouge.</p>
        <button class="act" data-c="mail">Envoyer un mail</button><button class="act" data-c="appel">Appeler</button><button class="act" data-c="deplacer">Me déplacer</button>
        <button class="act" data-c="attendre">J’attends une réponse</button><button class="act" data-c="action">Autre action…</button>`);
      $('#feuille').onclick = async (ev) => {
        const b2 = ev.target.closest('[data-c]');
        if (!b2) return;
        const comment = b2.dataset.c;
        if (comment === 'action') {
          feuille(`<p class="ft">${esc(titre)}</p><form id="fc">${champDicte('texte', 'Ex. : déposer le dossier à la mairie')}<button class="valider">Créer la tâche</button></form>`);
          brancherDicte('texte');
          $('#fc').onsubmit = async (e2) => { e2.preventDefault(); const texte = $('#texte').value.trim(); if (!texte) return; fermerFeuille(); await action({ action: 'continuer', id, comment, texte }); charger(); };
          return;
        }
        fermerFeuille();
        await action({ action: 'continuer', id, comment });
        charger();
      };
      return;
    }
    if (a === 'brouillon_reponse') {
      // 03/12 : Franck dit en une phrase ce qu'il veut répondre ; l'IA écrit le mail, rangé en brouillon dans le fil du mail
      feuille(`<p class="ft">${esc(titre)}</p><p class="exemple">Dis en une phrase ce que tu veux répondre. Claude écrit le mail dans ton style, en brouillon (rien n’est envoyé).</p><form id="fr">${champDicte('texte', 'Ex. : d’accord pour le 12, je passe vers 10 h')}<button class="valider">Préparer</button></form>`);
      brancherDicte('texte');
      $('#fr').onsubmit = async (ev) => {
        ev.preventDefault();
        const texte = $('#texte').value.trim();
        if (!texte) return;
        fermerFeuille();
        toast('J’écris la réponse…');
        const r = await action({ action: 'brouillon_reponse', id, texte });
        if (r && r.ok && r.lien) { feuille(`<p class="ft">Réponse prête dans tes brouillons Outlook</p><button class="act principal" id="ouvrir-b">Ouvrir le brouillon</button>`); $('#ouvrir-b').onclick = () => { fermerFeuille(); ouvrirMail(r.lien); }; }
      };
      return;
    }
    if (a === 'brouillon_relance') {
      // 03/12 : l'IA écrit la relance, rangée en brouillon dans Outlook ; on l'ouvre pour la relire et l'envoyer
      fermerFeuille();
      toast('J’écris la relance…');
      const r = await action({ action: 'brouillon_relance', id });
      if (r && r.ok && r.lien) feuille(`<p class="ft">Relance prête dans tes brouillons Outlook</p><button class="act principal" id="ouvrir-b">Ouvrir le brouillon</button>`), $('#ouvrir-b').onclick = () => { fermerFeuille(); ouvrirMail(r.lien); };
      return;
    }
    if (a === 'meme') {
      // les autres tâches ouvertes de la liste affichée : un appui sur celle qui dit la même chose
      const autres = [...document.querySelectorAll('.ligne[data-genre="tache"]')].filter((x) => x.dataset.id !== id);
      feuille(`<p class="ft">« ${esc(titre)} » est la même que :</p>${autres.length ? autres.slice(0, 12).map((x) => `<button class="act" data-avec="${esc(x.dataset.id)}">${esc(x.querySelector('.t').textContent)}</button>`).join('') : '<p class="vide-l">Aucune autre tâche dans cette liste.</p>'}`);
      $('#feuille').onclick = async (ev) => {
        const b2 = ev.target.closest('[data-avec]');
        if (!b2) return;
        fermerFeuille();
        await action({ action: 'reunir', id, avec: b2.dataset.avec });
        charger();
      };
      return;
    }
    if (a === 'note') {
      feuille(`<p class="ft">${esc(titre)}</p><p class="exemple">Où tu en es : noté sur la fiche du dossier, que Claude lit. Ne ferme pas la tâche.</p><form id="fn">${champDicte('texte', 'Ex. : injoignable, rappeler la semaine prochaine')}<button class="valider">Noter</button></form>`);
      brancherDicte('texte');
      $('#fn').onsubmit = async (ev) => { ev.preventDefault(); const texte = $('#texte').value.trim(); if (!texte) return; fermerFeuille(); await action({ action: 'commentaire', id, genre, texte }); };
      return;
    }
    if (a === 'date' || a === 'date-r') {
      const demain = plusJours(etat.donnees.aujourdhui, 1);
      feuille(`<p class="ft">${esc(titre)}</p><input type="date" id="d" min="${demain}" value="${demain}"><button class="valider" id="ok">Valider</button>`);
      $('#ok').onclick = async () => { const date = $('#d').value; if (!date) return; fermerFeuille(); await action(a === 'date' ? { action: 'deplacer', id, date } : { action: 'relance_reporter', id, date }); charger(); };
      return;
    }
    fermerFeuille();
    if (a === 'faite') return faite(li);
    const [act, val] = a.split(':');
    const corps = { action: act, id };
    if (act === 'deplacer') corps.date = val || null;
    if (act === 'relance_reporter') corps.date = val;
    li.classList.add('partie');
    await action(corps);
    charger();
  };
}

async function faite(li) {
  li.classList.add('cochee');
  const id = li.dataset.id;
  const r = await action({ action: 'faite', id }, null);
  if (!r || r.ok === false) { li.classList.remove('cochee'); return; } // audit 03/12 : jamais « Fait » si ça a échoué
  toast('Fait', async () => { await action({ action: 'annuler', id }, 'Remis'); charger(); });
  setTimeout(() => charger(), 700);
}

function ajouter() {
  feuille(`<p class="ft">Ajouter</p><p class="exemple">Écris ou dicte : « rdv demain 15 h dentiste », « appeler le plombier vendredi », « relance l’agence dans 5 jours »</p>
  <form id="fa">${champDicte('texte', 'Tâche, rendez-vous ou relance')}<button class="valider">Ajouter</button></form>`);
  // le micro s'ouvre tout de suite et écoute jusqu'à « Fini » (ORA1) : « Fini » ajoute la phrase
  brancherDicte('texte', { auto: true, quandFini: () => $('#fa').requestSubmit() });
  $('#fa').onsubmit = async (e) => {
    e.preventDefault();
    const texte = $('#texte').value.trim();
    if (!texte) return;
    fermerFeuille();
    await action({ action: 'ajouter', texte });
    charger();
  };
}

// ---------- Écrire ou dicter ----------
// Champ de texte + bouton micro. Le micro utilise la dictée du navigateur quand elle existe ; sinon il reste le micro
// du clavier de l'iPhone (dans le champ). ORA1 : l'écoute dure jusqu'à « Fini », une pause ne coupe pas (public/micro.js).
function champDicte(id, aide) {
  return `<div class="dicte"><textarea id="${id}" rows="2" autocomplete="off" placeholder="${esc(aide)}"></textarea><button type="button" class="micro" id="${id}-micro" aria-label="Dicter"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><button type="button" class="fini" id="${id}-fini" hidden>Fini</button></div>`;
}
function brancherDicte(id, { auto = false, quandFini = null } = {}) {
  const champ = $('#' + id);
  const micro = $('#' + id + '-micro');
  setTimeout(() => champ.focus(), 50);
  const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Reco) {
    champ.addEventListener('keydown', (e) => { if (entreeValide(e, false)) { e.preventDefault(); champ.form.requestSubmit(); } });
    micro.onclick = () => { champ.focus(); toast('Touche le micro du clavier pour dicter'); };
    return;
  }
  // frappe = la dictée s'arrête et le texte tapé reste ; Entrée ne valide pas une dictée (spec É9) ; « Fini » (public/micro.js)
  dicteeOuverte = brancherChamp({
    champ, micro, boutonFini: $('#' + id + '-fini'), Reco, quandFini, message: (t) => toast(t),
    continuer: () => champ.isConnected && !$('#feuille').hidden, // feuille fermée : on n'écoute plus
  });
  if (auto) micro.onclick();
}

// Réordonner à la main la liste du jour : rester appuyé, puis glisser (T11)
function reordonnable(liste) {
  let tenue = null, minuterie = null, y0 = 0;
  liste.addEventListener('pointerdown', (e) => {
    const li = e.target.closest('.ligne');
    if (!li || e.target.closest('button')) return;
    y0 = e.clientY;
    minuterie = setTimeout(() => { tenue = li; li.classList.add('levee'); if (navigator.vibrate) navigator.vibrate(10); }, 380);
  });
  liste.addEventListener('pointermove', (e) => {
    if (!tenue) { if (Math.abs(e.clientY - y0) > 8) clearTimeout(minuterie); return; }
    const autre = [...liste.querySelectorAll('.ligne')].find((x) => { if (x === tenue) return false; const r = x.getBoundingClientRect(); return e.clientY > r.top && e.clientY < r.bottom; });
    if (autre) { const r = autre.getBoundingClientRect(); liste.insertBefore(tenue, e.clientY < r.top + r.height / 2 ? autre : autre.nextSibling); }
  });
  liste.addEventListener('touchmove', (e) => { if (tenue) e.preventDefault(); }, { passive: false });
  const fin = async () => {
    clearTimeout(minuterie);
    if (!tenue) return;
    tenue.classList.remove('levee');
    tenue = null;
    liste.dataset.vientDeGlisser = '1';
    setTimeout(() => { delete liste.dataset.vientDeGlisser; }, 50);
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
      if (q.classList.contains('partie')) return; // un seul appui compte
      q.classList.add('partie');
      q.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      await action({ action: 'repondre', id: q.dataset.q, choix: b.dataset.choix });
      charger();
    };
  });
  document.querySelectorAll('.fs-annuler').forEach((b) => {
    b.onclick = async () => {
      if (b.disabled) return; // un seul appui compte
      b.disabled = true;
      const r = await action({ action: 'annuler_fait_seul', id: b.closest('.fs').dataset.fs });
      if (!r || r.ok === false) { b.disabled = false; return; }
      charger();
    };
  });
  document.querySelectorAll('.liste').forEach((liste) => {
    liste.onclick = (e) => {
      if (liste.dataset.vientDeGlisser) return;
      const li = e.target.closest('.ligne');
      if (!li) return;
      if (e.target.closest('.rond')) {
        if (li.dataset.genre === 'tache') return faite(li);
        if (li.dataset.genre === 'echeance') { li.classList.add('cochee'); return action({ action: 'relance_reponse', id: li.dataset.id }, 'Réglé').then(() => charger()); }
      }
      actionsDe(li);
    };
  });
  document.querySelectorAll('[data-jour]').forEach((b) => { b.onclick = () => { etat.jourChoisi = b.dataset.jour; $('#contenu').innerHTML = VUES.mois(etat.donnees); brancher(); }; });
  document.querySelectorAll('[data-mois]').forEach((b) => { b.onclick = () => { const [a, m] = etat.mois.split('-').map(Number); const d = new Date(Date.UTC(a, m - 1 + Number(b.dataset.mois), 1)); etat.mois = d.toISOString().slice(0, 7); etat.jourChoisi = null; charger('mois'); }; });
  document.querySelectorAll('[data-obj]').forEach((b) => {
    b.onclick = () => {
      feuille(`<p class="ft">${esc(b.dataset.titre)}</p><p class="exemple">Fini quand… (une phrase, ex. « appartement vendu et acte signé »)</p><form id="fo">${champDicte('texte', 'Objectif de fin')}<button class="valider">Noter</button></form>`);
      brancherDicte('texte');
      $('#fo').onsubmit = async (e) => { e.preventDefault(); const texte = $('#texte').value.trim(); if (!texte) return; fermerFeuille(); await action({ action: 'objectif', id: b.dataset.obj, texte }); charger('projets'); };
    };
  });
  document.querySelectorAll('.voir').forEach((b) => { b.onclick = () => charger(b.dataset.vue); });
  document.querySelectorAll('.tuile[data-vue], .repere').forEach((b) => { b.onclick = () => { window.scrollTo(0, 0); charger(b.dataset.vue); }; });
  document.querySelectorAll('[data-filtre]').forEach((b) => { b.onclick = () => { etat.filtre = etat.filtre === b.dataset.filtre ? null : b.dataset.filtre; $('#contenu').innerHTML = VUES.programme(etat.donnees); brancher(); }; });
  document.querySelectorAll('[data-periode]').forEach((b) => { b.onclick = () => { etat.periode = b.dataset.periode; charger('programme'); }; });
  const l = $('#liste-jour');
  if (l) reordonnable(l);
}

// audit 03/12 : reconnecter Outlook depuis le nouvel écran (avant : seulement dans la version 2)
document.addEventListener('click', (e) => {
  if (!e.target.closest('.outlook-co')) return;
  fetch('/api/auth/login', { credentials: 'same-origin' }).then((r) => r.json())
    .then((d) => { if (d.authUrl) window.location.href = d.authUrl; else toast('Outlook : ' + (d.error || 'connexion impossible')); })
    .catch(() => toast('Connexion Outlook impossible'));
});
// audit 03/12 : les erreurs de l'écran sont signalées (5 par jour au plus), comme dans la version 2
function signalerErreur(msg, ou, pile) {
  try {
    const k = 'qg_err', j = new Date().toISOString().slice(0, 10);
    let e = {}; try { e = JSON.parse(localStorage.getItem(k) || '{}'); } catch { e = {}; }
    if (e.j !== j) e = { j, vus: [] };
    const cle = String(msg).slice(0, 80);
    if (e.vus.length >= 5 || e.vus.includes(cle)) return;
    e.vus.push(cle); localStorage.setItem(k, JSON.stringify(e));
    fetch('/api/home?op=erreur', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', keepalive: true,
      body: JSON.stringify({ msg: String(msg).slice(0, 300), ou: ou || '', pile: String(pile || '').slice(0, 1200), ecran: 'jour' }) }).catch(() => {});
  } catch { /* jamais bloquant */ }
}
window.addEventListener('error', (ev) => { if (ev && ev.message) signalerErreur(ev.message, (ev.filename || '').split('/').pop() + ':' + ev.lineno, ev.error && ev.error.stack); });
window.addEventListener('unhandledrejection', (ev) => { const r = ev && ev.reason; const m = r && (r.message || String(r)); if (m && m !== 'connexion' && !/Failed to fetch|Load failed|NetworkError/i.test(m)) signalerErreur(m, 'promesse', r && r.stack); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

$('#onglets').onclick = (e) => { const b = e.target.closest('[data-vue]'); if (b) { window.scrollTo(0, 0); charger(b.dataset.vue); } };
$('#fond').onclick = fermerFeuille;
$('#retour').onclick = () => charger('jour');
$('#ajouter').onclick = ajouter;
// 28/11 : chaque ouverture de l'appli lance aussi le tri des mails (le serveur ignore un appel trop rapproché) :
// la boîte se range même si les robots planifiés ne passent pas
const trier = () => fetch('/api/tri', { credentials: 'same-origin' }).catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { charger(); trier(); } });
charger('jour');
trier();
