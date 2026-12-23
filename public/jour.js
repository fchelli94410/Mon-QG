// Mon QG — écran de la refonte « organisation » (docs/SPECIFICATIONS-AGENDA.md).
// Accueil v4 (maquette du 08/12, cahier v1.5) : dessiné par public/accueil.js ; ici, les échanges avec le cœur, les gestes
// (Fait, Plus tard, Annuler, question, accès) et les autres pages. Idées derrière un lien (ECR5), plus de Métriques (ECR6).
// Lit et écrit uniquement par /api/home?op=coeur (le cœur). Les rendus se lisent aussi sans navigateur (tests).
import { brancherChamp, entreeValide } from './micro.js?v=2';
import { lienQuestion, nOubliePas, montrerRaisons, cacherRaisons, journeeFinie, motFin } from './jour-plus.js?v=4';
import { accueil, retardOuvertGarde, squeletteAccueil, etatErreur, brancherAccueil, appliquerReglages, cocher, decocher, majJournee, mettreEnFile, viderFile, jourParis, garderJour, dernierJour, oublierJour, envoyerOuFile, journeeGardeeDuJour, gestesNotes, noterGeste, oublierGeste, oublierGestesAvant, avecGestes, noteDuGeste, luLeTexte, fermerFiches, fermerFichesDe, doux, colonneDroite } from './accueil.js?v=18'; import { dessus, boutonRetour, fermerPages, brancherRetour } from './retour.js?v=1'; import { basculerCarte, agirCarte } from './carte.js?v=9'; import { brancherBordPage } from './bord.js?v=1';
import { toutVoir, squeletteTout, brancherTout } from './tout.js?v=6';
import { ouvrirFiche } from './fiche.js?v=11';
import { ouvrirAjouter } from './ajouter.js?v=9';
import { pageAgenda, pageDate, squeletteAgenda, brancherAgenda, paramsAgenda } from './agenda.js?v=6'; import { appareil, uaNavigateur, REPLI_IPHONE } from './appareil.js?v=1'; // AGE3 : iPhone ou ordinateur, choisi au même endroit pour les mails et l'agenda
import { pageAttends, squeletteAttends, brancherAttends } from './attends.js?v=10'; import { ouvrirAttente } from './attente.js?v=6'; // lot 3
import { pageDossiers4, squeletteDossiers, brancherDossiers } from './dossiers.js?v=12'; // lot 5 : É5 Dossiers et fiche d'un dossier
import { ouvrirQuestion } from './question.js?v=7'; // lot 5 : É4 la question en grand
import { PAGES6 } from './pages6.js?v=5'; // lot 6 : Réponses prêtes, À savoir, Fait tout seul
import { PAGES7 } from './pages7.js?v=12'; import { dureeAnnuler, sonFait, reveillerSon } from './reglages-ecran.js?v=6'; import { proposerRevue } from './idees.js?v=11';
import { brancherPlanche, chargerPlanche } from './huit.js?v=25'; import { chargerJours, brancherTel, estTel } from './jours-tel.js?v=26'; import { oublierJours, luJours } from './jours-gardes.js?v=3'; // DC09 : Résumé et 8 jours sur l'ordinateur (É9, É10) ; C123 : l'iPhone (body.tel)
Object.assign(PAGES6, PAGES7); // lot 7 : Idées (revue du mois, IDE1) et Réglages (ECR20), rangées avec les pages du lot 6
let DUREE_ANNULER = dureeAnnuler(); // MES1 / ECR20 : « Annuler » 4, 8 ou 12 s (qg_reglages), relu à chaque page et après un réglage

const $ = (s) => document.querySelector(s);
const API = '/api/home?op=coeur';
const etat = { vue: 'jour', donnees: null, periode: 'semaine', filtre: null, mois: null, jourChoisi: null, cache: null, lu: /** @type {any} */ (null), asavoirDe: /** @type {any} */ (null) }; // lu, asavoirDe : C90 (F2) ; cache : heure de lecture de la vue gardée affichée

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const dateLongue = (j) => { const d = new Date(j + 'T12:00:00'); return majuscule(`${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`); };
const dateCourte = (j) => { if (!j) return ''; const d = new Date(j + 'T12:00:00'); return `${JOURS[d.getDay()].slice(0, 3)}. ${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const heure = (iso) => { if (!iso || iso.length <= 10) return 'Journée'; const [h, m] = iso.slice(11, 16).split(':'); return `${Number(h)} h${m !== '00' ? ' ' + m : ''}`; };
const plusJours = (j, n) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// M-1 : « demain » vrai même sur une vue d'un autre jour (vue gardée de la veille, onglet resté ouvert après minuit)
const demainReel = () => { const a = plusJours(etat.donnees.aujourdhui, 1), b = plusJours(jourParis(), 1); return a > b ? a : b; };
const TITRES = { rdv: 'Agenda', date: 'Agenda', faire: 'Tout voir', attends: 'J’attends', faitseul: 'Fait seul', jour: 'Aujourd’hui', programme: 'Programme', mois: 'Mois', projets: 'Dossiers', idees: 'Idées' };
const DU_JOUR = ['faire']; const AGENDA = ['rdv', 'date']; // pages qui lisent les mêmes données que l'accueil (Fait seul : lot 6, PAGES6)
const V4 = (vue) => vue === 'jour' || vue === 'faire' || vue === 'attends' || vue === 'projets' || AGENDA.includes(vue) || !!PAGES6[vue]; // pages v4 : accueil, Tout voir, J'attends, Dossiers, Agenda, lot 6

// ---------- Échanges avec le serveur : G-1 : jamais de délai maximal (un geste qui crée, coupé pendant que le serveur continue, serait recréé à chaque envoi). Lot 49-1 : une LECTURE muette depuis 20 s montre le bandeau « Réessayer » (attente-max.js), sans être coupée
const api = async (params = '', corps) => (corps || !globalThis.QGAttente ? echange(params, corps) : globalThis.QGAttente.lire(() => echange(params), params)); // « Réessayer » relance cette lecture-là (page, fiche…) ; la première réponse arrivée sert
async function echange(params, corps) {
  const r = await fetch(API + params, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), credentials: 'same-origin' } : { credentials: 'same-origin', cache: 'no-store' }); // no-store (49-1) : sinon « Réessayer » attend derrière la même lecture muette (Chrome)
  if (r.status === 401) { oublierJour(); oublierJours(); connexion(); throw Object.assign(new Error('connexion'), { status: 401 }); } // F-6 : la vue gardée part avec la session
  const j = await r.json().catch(() => { if (r.ok && !corps) throw Object.assign(new Error('réponse illisible'), { status: r.status, illisible: true }); return {}; });
  if (!r.ok) throw Object.assign(new Error(j.message || 'Erreur'), { manque: j.manque, status: r.status }); // DON1 : 503 avec « manque »
  return j;
}

// DON1 : une donnée manquante se dit en clair (« Mails non lus depuis 10 h ») ; { source, texte } ou texte seul
const texteManque = (m) => (typeof m === 'string' ? m : (m && (m.texte || m.message || m.titre)) || (m && m.source ? `${m.source} : pas lu` : ''));
export const triPermis = (/** @type {string} */ h) => h === 'mon-qg.vercel.app'; // C119 : tri seulement depuis l'adresse officielle (un aperçu a pris le verrou de la nuit le 13/12)
// « Pas de réseau » seulement quand le serveur n'a pas répondu ; une erreur du serveur (500…) se dit comme telle
export const messageErreur = (e) => (Array.isArray(e.manque) && e.manque.length ? e.manque.map(texteManque).filter(Boolean).join(' · ')
  : e.illisible ? 'La réponse du serveur est arrivée coupée : réessaie.' : e.status ? `Le serveur de Mon QG a un souci (erreur ${e.status}). Ce n’est pas toi : réessaie dans un moment.` : `Pas de réseau : ${e.message}`);

// ouverture rapide (13/12) : chaque geste réussi est noté (accueil.js › noterGeste) ; enVol = gestes partis, réponse pas encore là
const veiller = () => (globalThis.QGAttente ? globalThis.QGAttente.veiller(() => charger(etat.vue, { garder: true })) : () => {}); let enVol = 0, lectures = 0, dernierGeste = 0; // C152 : fin du dernier geste (lireJours)
const noter = (corps, r) => { if (!r || r.ok === false) return; const n = corps.action === 'archiver' ? { fait: false } : corps.action === 'desarchiver' ? 'oublier' : noteDuGeste(corps, etat.donnees && etat.donnees.aujourdhui); if (n === 'oublier') oublierGeste(corps.id); else if (n) noterGeste(corps.id, n.fait); };
async function action(corps, message) { enVol++; try { const r = await actionBrute(corps, message); noter(corps, r); return r; } finally { enVol--; dernierGeste = Date.now(); } }
async function actionBrute(corps, message) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false && mettreEnFile(corps)) {
    if (message !== null) toast('Pas de réseau : partira à son retour');
    return { ok: true, horsligne: true };
  }
  try {
    const r = await api('', corps);
    if (r.ok === false) toast(r.message || 'Impossible');
    else if (message !== null) toast(message || r.message || 'C’est fait');
    return r;
  } catch (e) { if (e.message !== 'connexion') toast(e.message); }
}

function toast(message, annuler, { duree = DUREE_ANNULER, bouton = 'Annuler' } = {}) {
  if (annuler) cacherRaisons(); // MES1 : la bande « Pourquoi ? » ne cache jamais un bouton Annuler
  const t = $('#toast');
  if (!t) return; // page de connexion affichée (F-5)
  t.innerHTML = `<span>${esc(message)}</span>${annuler ? `<button id="t-annuler">${esc(bouton)}</button><i class="decompte" aria-hidden="true" style="--duree:${duree}ms"></i>` : ''}`;
  t.classList.add('vu');
  clearTimeout(toast.minuterie);
  if (annuler) $('#t-annuler').onclick = () => { t.classList.remove('vu'); annuler(); };
  toast.minuterie = setTimeout(() => t.classList.remove('vu'), annuler ? duree : Math.min(7000, 2600 + String(message).length * 30));
}

function connexion() {
  if ($('main.connexion')) return; // M-c : déjà affichée, le mot de passe tapé reste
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

// 04/12 (règles D, E) : UNE seule question à la fois ; elle dit qui a écrit, l'objet, la date et l'heure,
// et ce que « Oui » et « Non » déclenchent. Les autres attendent, rangées par urgence.
const questionHTML = (q) => {
  const origine = [q.qui ? `De ${q.qui}` : 'Question de Mon QG', q.objet ? `« ${q.objet} »` : '', q.quand ? `le ${q.quand}` : ''].filter(Boolean).join(' · ');
  const eff = [q.oui ? `<b>${esc(q.choix_oui || 'Oui')}</b> : ${esc(q.oui)}` : '', q.non && q.choix_non ? `<b>${esc(q.choix_non)}</b> : ${esc(q.non)}` : ''].filter(Boolean).join('<br>');
  return `<div class="question" data-q="${esc(q.id)}"><p class="qo">${esc(origine)}</p><p class="qt">${esc(q.titre || q.texte)}</p>${q.sous ? `<p class="qs">${esc(q.sous)}</p>` : ''}${q.avertissement ? `<p class="qs">${esc(q.avertissement)}</p>` : ''}${eff ? `<p class="qe">${eff}</p>` : ''}${lienQuestion(q)}<div class="choix">${(q.choix || ['Oui', 'Non']).map((c) => `<button data-choix="${esc(c)}">${esc(c)}</button>`).join('')}</div><button class="pas-claire" data-choix="pas claire">Question pas claire</button></div>`; // QUE4 (08/12) : facultatif, la question est retirée et réécrite
};
const questions = (qs, enPlus) => qs.slice(0, 1).map(questionHTML).join('')
  + (enPlus ? `<p class="vide-l">${enPlus} autre${enPlus > 1 ? 's' : ''} en attente : la suivante viendra après ta réponse</p>` : '');


// ---------- Écrans ----------
const VUES = {
  jour: (d) => accueil(enAttente.size ? { ...d, lignes: (d.lignes || []).filter((l) => !enAttente.has(l.id)) } : d, { luLe: etat.cache, retardOuvert: retardOuvertGarde() }), // échéance réglée pas encore envoyée ; M-2 : « Lu le … » sur la vue gardée
  // lot 6 (public/pages6.js) : Réponses prêtes, À savoir (ligne bleue), Fait tout seul (REL2, avec Annuler)
  ...Object.fromEntries(Object.entries(PAGES6).map(([k, p]) => [k, (d) => p.page(d)])),
  // Pages ouvertes depuis les liens de l'accueil
  rdv: (d) => pageAgenda(d), date: (d) => pageDate(d), // lot 4 (public/agenda.js) : Agenda et « Une date »
  faire: (d) => toutVoir(d, { luLe: etat.cache }), // É2 (public/tout.js) : vue « tout » du cœur
  attends: (d) => pageAttends(d), // lot 3 (public/attends.js) : vue « attente » du cœur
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
  // ECR6 : plus d'écran « Métriques » ; les mesures restent calculées par le serveur (vue « metriques », MES2)
  // 03/12 (Franck) : il n'y a que des tâches et des DOSSIERS (un objectif de fin, plusieurs tâches). Un dossier sans objectif
  // de fin montre le bouton pour l'écrire. DOS2, DOS3 (08/12) : 3 groupes (En cours, En attente, Pas commencés), une barre chacun.
  projets: (d) => pageDossiers4(d, { luLe: etat.cache }), // lot 5 (public/dossiers.js) : vue « dossiers4 » du cœur, fiches du cœur seulement
};

// lot 6 : jamais redessiner pendant qu'une réponse est en cours de modification (le texte tapé serait perdu) ; lot 7 : ni pendant la revue des idées
const enSaisie = () => !!document.querySelector('#contenu .rp-modif:not([hidden])') || !!document.querySelector('#contenu .idees7.en-revue');
// M5 (ECR20) : la dernière vue « jour » lue est gardée sur l'appareil (3 jours au plus, public/accueil.js) pour l'ouverture hors ligne
const accueilAffiche = () => !!$('#contenu .a4:not(.charge) .journee');

async function charger(vue = etat.vue, { garder = false } = {}) {
  if (!$('#contenu')) return; // page de connexion affichée (F-5)
  if (vue !== etat.vue) fermerFiches(); // lot 8 (ECR19) : changer de page ferme la fiche ouverte à droite, quel que soit son type
  etat.vue = vue;
  DUREE_ANNULER = dureeAnnuler(); globalThis.QGAttente?.oublier(); /* 49-1 : la lecture d'avant ne compte plus */ if (['jour', 'attends', 'projets', 'plus'].includes(vue)) etat.telDe = vue; // C123 (B2) : la page d'onglet d'où part une page ouverte par-dessus
  if (await chargerPlanche(vue)) { if (etat.vue === vue) etat.vue = 'jour'; return; } // DC09 : sur l'ordinateur, l'accueil devient Résumé ou 8 jours
  const onglet = DU_JOUR.includes(vue) ? 'jour' : vue;
  document.querySelectorAll('#onglets button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.vue === onglet)));
  document.body.classList.toggle('v-jour', vue === 'jour'); // ECR16 : accueil v4 sans onglets ; l'iPhone (C123, body.tel) les garde
  document.body.classList.toggle('v4', V4(vue)); if (vue === 'jour' && estTel()) { appliquerReglages(); $('#retour').hidden = true; return chargerJours(outils); } // C123 (P1) : sur l'iPhone, l'accueil = la page des jours
  if (AGENDA.includes(vue)) { appliquerReglages(); if (!$('#contenu .agenda4')) $('#contenu').innerHTML = squeletteAgenda(); }
  if (vue === 'attends') { appliquerReglages(); if (!$('#contenu .attends4')) $('#contenu').innerHTML = squeletteAttends(); } // lot 3
  if (vue === 'projets') { appliquerReglages(); if (!$('#contenu .dos4-page')) $('#contenu').innerHTML = squeletteDossiers(); } // lot 5
  if (vue === 'jour' || vue === 'faire') { appliquerReglages(); if (!$(`#contenu .a4${vue === 'faire' ? '.tout4' : ':not(.tout4):not(.p6)'}`)) $('#contenu').innerHTML = vue === 'faire' ? squeletteTout() : squeletteAccueil(); } // jamais un faux 0 pendant la lecture
  if (PAGES6[vue]) { appliquerReglages(); if (!$(`#contenu .a4.${PAGES6[vue].classe}`)) $('#contenu').innerHTML = PAGES6[vue].squelette(); } // lot 6
  $('#titre').textContent = PAGES6[vue] ? PAGES6[vue].titre : TITRES[vue];
  const de = vue === 'asavoir' ? etat.asavoirDe : null; // C90 (F2) : « À savoir » lit la même vue que la page qui l'a ouverte (même nombre que sa ligne bleue)
  const source = de ? de.source : vue === 'faire' ? 'tout' : vue === 'attends' ? 'attente' : vue === 'projets' ? 'dossiers4' : AGENDA.includes(vue) ? 'agenda' : PAGES6[vue] ? PAGES6[vue].source : DU_JOUR.includes(vue) ? 'jour' : vue;
  const extra = de ? de.extra : (vue === 'programme' ? '&periode=' + etat.periode : '') + (vue === 'mois' && etat.mois ? '&mois=' + etat.mois : '') + (source === 'agenda' ? paramsAgenda(vue) : '');
  etat.lu = { source, extra };
  $('#retour').hidden = vue === 'jour';
  const vieux = vue === 'jour' && !accueilAffiche() ? journeeGardeeDuJour() : null; // ouverture rapide (13/12) : la journée gardée d'aujourd'hui tout de suite, la lecture la remplace
  if (vieux) { etat.donnees = vieux.d; etat.cache = vieux.lu; montrer(vue, vieux.d); appliquerReglages(); }
  const deja = vue === 'jour' && accueilAffiche(), n = ++lectures, t0 = Date.now(); let d; // déjà à l'écran : remplacé sans rien faire sauter
  const cle = source + extra, memo = !vieux && !deja && etat.memo ? etat.memo.get(cle) : null; if (memo) { etat.donnees = memo; montrer(vue, memo); appliquerReglages(); } // C143 : déjà lu = affiché tout de suite (Trello), la lecture le remplace
  try {
    // C90 (M-a, ECR17) : « À savoir » ouverte depuis une autre page finit aussi par la question du jour (vue légère « questions », même guichet)
    const [d0, q0] = await Promise.all([api('&vue=' + source + extra), de && de.source !== 'jour' ? api('&vue=questions').catch(() => null) : null]);
    d = q0 ? { ...d0, questions: q0.questions, questions_en_attente: q0.questions_en_attente } : d0;
  } catch (e) {
    if (n !== lectures || e.message === 'connexion' || !$('#contenu')) return; // une lecture plus récente est partie : elle décide
    if (vieux && accueilAffiche()) { appliquerReglages(); const m = $('#contenu .hl-maj'); if (m) m.textContent = `${luLeTexte(vieux.lu)} · pas encore à jour`; toast(messageErreur(e)); return; }
    if (vue === 'jour' || vue === 'faire') {
      // retour sur l'appli (visibilitychange) qui échoue : l'accueil affiché reste, rien n'est effacé
      if (garder && (vue === 'faire' ? $('#contenu .tout4:not(.charge)') : accueilAffiche())) { appliquerReglages(); return; }
      // hors ligne à l'ouverture : la dernière journée lue, avec la bande « Hors ligne »
      const vieux = navigator.onLine === false ? dernierJour() : null;
      if (vieux) { etat.donnees = vieux.d; etat.cache = vieux.lu; montrer(vue, vieux.d); appliquerReglages(); return; }
    }
    // G1 lot 4 : Agenda, Une date et J'attends déjà affichés restent ; sinon Réessayer et un retour à l'accueil (l'en-tête est caché en v4)
    if (garder && (AGENDA.includes(vue) || vue === 'attends') && $(`#contenu .${vue === 'attends' ? 'attends4' : 'agenda4'}:not(.charge)`)) { appliquerReglages(); return; }
    const v4 = V4(vue);
    // DON1 : une réponse 503 qui dit ce qui manque est montrée seule, sans « Pas de réseau : »
    $('#contenu').innerHTML = v4 ? etatErreur(messageErreur(e)) + (vue === 'jour' ? '' : '<p class="vide-l"><button class="lien-b" data-accueil>Revenir à l’accueil</button></p>') : `<p class="vide-l" role="alert">${esc(messageErreur(e))}</p>`;
    document.querySelectorAll('#contenu [data-reessayer]').forEach((b) => { b.onclick = () => charger(vue); });
    document.querySelectorAll('#contenu [data-accueil]').forEach((b) => { b.onclick = () => { window.scrollTo(0, 0); charger('jour'); }; });
    return;
  }
  if (n !== lectures || !$('#contenu')) return; // une lecture plus récente affichera
  if (source === 'jour') {
    if (enVol > 0) { const fin = veiller(); while (enVol > 0) await new Promise((ok) => setTimeout(ok, 200)); fin(); } // un geste en route : sa note d'abord
    if (n !== lectures) return; garderJour(d, undefined, new Date(t0)); oublierGestesAvant(Math.min(t0, luJours())); d = avecGestes(d, gestesNotes(), t0); // jamais une ligne cochée qui revient
  }
  (etat.memo ||= new Map()).set(cle, d); afficherLu(vue, d, n, deja || !!memo);
  // la synchronisation avec Notion tourne en arrière-plan : on réaffiche quand elle a eu le temps de finir
  if (d.synchro === 'lancee') setTimeout(() => { if (etat.vue === vue) charger(vue); }, 8000);
}
// la lecture arrivée remplace l'écran ; sur un accueil déjà affiché : même défilement, jamais pendant une saisie ni une carte ouverte
const occupe = () => enSaisie() || !!document.querySelector('#contenu .tache.ouverte, #contenu :is(input, textarea):focus');
function afficherLu(vue, d, n, calme) {
  if (n !== lectures || etat.vue !== vue || !$('#contenu')) return;
  if (calme && occupe()) { setTimeout(() => afficherLu(vue, d, n, calme), 800); return; }
  etat.donnees = d; etat.cache = null; const y = window.scrollY;
  montrer(vue, d, { calme });
  if (calme) window.scrollTo(0, y);
}
function montrer(vue, d, { calme = false } = {}) {
  if (!$('#contenu')) return; // la connexion a pris la page pendant la lecture (F-5)
  // accueil : la date tient lieu de titre (une ligne de moins)
  $('#date').textContent = vue === 'jour' ? '' : dateLongue(d.aujourdhui);
  if (vue === 'jour') $('#titre').textContent = dateLongue(d.aujourdhui);
  $('#avance').innerHTML = '';
  $('#contenu').innerHTML = VUES[vue](d);
  if (calme) $('#contenu .a4')?.classList.add('sans-entree');
  brancher();
  const a4 = $('#contenu .a4');
  const oc = { ...outils, fait: faite, mail: ouvrirMail, donnees: () => etat.donnees, fiche: (li) => (li.dataset.genre === 'relance' || li.dataset.genre === 'echeance' ? ouvrirAttente(li, oc) : ouvrirFiche(li, outils)) }; // carte dépliée façon Things ; « Tout modifier » ouvre la fiche (É3)
  if (a4 && vue === 'attends') return brancherAttends(a4, oc); // lot 3 : J'attends (sa carte dépliée, sa fiche)
  if (a4) brancherAccueil(a4, { fait: faite, plusTard, actualiser: () => charger(vue), carte: (li) => basculerCarte(li, oc), agirCarte: (b) => agirCarte(b, oc) });
  if (a4 && vue === 'faire') brancherTout(a4);
  if (a4 && AGENDA.includes(vue)) brancherAgenda(a4, { charger, donnees: () => etat.donnees });
  if (a4 && vue === 'projets') brancherDossiers(a4, { ...outils, mail: ouvrirMail });
  if (a4 && PAGES6[vue]) PAGES6[vue].brancher(a4, outils, d);
}

// ---------- Feuille d'actions (appui sur une ligne) ----------
let dicteeOuverte = null; // la dictée de la feuille ouverte : arrêtée quand la feuille change ou se ferme
function feuille(html) { dicteeOuverte?.arreter(); dicteeOuverte = null; $('#toast').classList.remove('vu'); $('#feuille').classList.remove('f4'); $('#feuille').innerHTML = html; $('#feuille').hidden = false; $('#fond').hidden = false; }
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
// MAI1 (08/12) : jamais Outlook web. Sans id lisible : l'appli Outlook s'ouvre (téléphone) ; sinon la page de Mon QG choisit.
export function lienOuvrirMail(lien, ua = '') {
  const id = idMail(lien);
  if (/\/api\/home\?op=ouvrirmail/.test(String(lien || ''))) return lien;
  if (appareil(ua) === 'iphone' || appareil(ua) === 'telephone') return id ? 'ms-outlook://emails/message/open?restID=' + encodeURIComponent(id) : REPLI_IPHONE;
  return id ? '/api/home?op=ouvrirmail&id=' + encodeURIComponent(id) : null;
}
function ouvrirMail(lien) {
  const vers = lienOuvrirMail(lien, uaNavigateur());
  if (!vers) { toast('Je n’arrive pas à ouvrir ce mail : cherche-le dans Outlook'); return; }
  if (/^ms-outlook:/.test(vers)) window.location.href = vers; else window.open(vers, '_blank', 'noopener');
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
  const donnee = [...(etat.donnees.lignes || []), ...(Array.isArray(etat.donnees.groupes) ? etat.donnees.groupes : []).flatMap((g) => g.cartes || [])].find((x) => x.id === id); // ECR7
  feuille(`<p class="ft">${esc(titre)}</p>${nOubliePas(donnee, etat.donnees.n_oublie_pas)}<div id="notes"></div>${choix.map(([a, t, c]) => `<button class="act ${c || ''}" data-a="${a}">${t}</button>`).join('')}`);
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
      const demain = demainReel();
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
    const r = await action(corps);
    charger();
    raisonsApres(r, id, genre); // MES1 : après Effacer, Abandonner, Reçu
  };
}
// MES1 : la raison facultative proposée par le serveur (un appui, 10 s ; sans appui = « non classé », déjà écrit)
const raisonsApres = (r, id, genre, o) => { if (r && r.raisons) montrerRaisons(r.raisons, (raison) => action({ action: 'raison', id, genre, raison }), o); };

async function faite(li) {
  // un seul envoi par ligne : double appui ou balayage pendant l'animation ne repartent pas
  if (li.classList.contains('faite') || li.dataset.envoi) return;
  reveillerSon(); // iOS : dans le geste, avant le premier await
  fermerFichesDe(li); // relecture du lot 8 : la fiche de cette ligne, ouverte à droite, se ferme
  const id = li.dataset.id;
  const liste = li.parentElement;
  // ECR4 : sur l'accueil v4, la case se coche tout de suite (rebond, volets, anneau, +1, étoile) ; ailleurs, la ligne se coche
  const v4 = !!li.closest('.a4');
  if (v4 && li.dataset.genre === 'echeance') return regler(li);
  li.dataset.envoi = '1';
  const reste = v4 ? cocher(li) : (li.classList.add('cochee'), null);
  const r = await action({ action: 'faite', id }, null);
  if (!r || r.ok === false) { delete li.dataset.envoi; if (v4) charger(); else li.classList.remove('cochee'); return; } // audit 03/12 : jamais « Fait » si ça a échoué
  delete li.dataset.envoi; // la classe « faite » garde la ligne d'un 2e envoi ; dans « Faites », la case remet à faire
  let annule = false;
  toast(r.horsligne ? 'Fait. Pas de réseau : partira à son retour.' : reste === 0 ? 'Tout est fait. Bravo.' : reste ? `Fait. Encore ${reste} aujourd’hui.` : 'Fait', async () => {
    annule = true;
    if (v4) decocher(li, liste);
    const r2 = await action({ action: 'annuler', id }, 'Remis');
    if (!v4 || !li.isConnected || !r2 || r2.ok === false) charger(); // l'écran ne reste jamais faux
  });
  // ECR4 (É8) : « Dossier fini », « Journée finie » une fois par jour ; sans son
  if (r.dossier_fini) motFin('Dossier fini');
  if (v4 && !r.horsligne) sonFait(); // ECR20 : petit son doux, coupable dans Réglages
  if (reste === 0 && etat.donnees) { const j = etat.donnees.aujourdhui; setTimeout(() => journeeFinie(j), r.dossier_fini ? 1200 : 1500); setTimeout(() => { if (!annule && etat.vue === 'jour' && $('#feuille').hidden) proposerRevue(outils).catch(() => {}); }, DUREE_ANNULER + 500); } // après la fin du bandeau « Annuler » (4, 8 ou 12 s) // IDE1 : revue des idées au bout de la journée
  raisonsApres(r, id, 'tache', { apres: DUREE_ANNULER, annule: () => annule }); // jamais par-dessus « Fait · Annuler » (relecture 08/12)
  if (!v4) setTimeout(() => charger(), 900);
}

// Une ligne qui quitte la liste (Plus tard, échéance réglée) : plus joignable au clavier ni par VoiceOver après l'animation
const sortir = (li) => { fermerFichesDe(li); li.classList.remove('ouverte'); li.querySelector('.pli')?.remove(); li.classList.add('partie'); setTimeout(() => { if (li.classList.contains('partie')) li.inert = true; }, 450); };
const revenir = (li) => { li.inert = false; li.classList.remove('partie', 'faite', 'glisse-g', 'glisse-d', 'arme'); li.querySelector('.tache-in').style.transform = ''; delete li.dataset.envoi; };

// Accueil v4 : glisser à gauche = Plus tard (demain, date absolue : juste même partie hors ligne) ;
// « Annuler » 4 s remet la vraie date d'avant (data-date). Jamais pour une échéance : sa date butoir ne bouge pas d'un geste.
async function plusTard(li) {
  const id = li.dataset.id, genre = li.dataset.genre, retard = Number(li.dataset.retard) || 0;
  if (genre === 'echeance' || li.classList.contains('faite') || li.dataset.envoi) return;
  const auj = etat.donnees.aujourdhui, demain = demainReel();
  const avant = li.dataset.date || plusJours(auj, -retard);
  if (avant >= demain) { revenir(li); toast('Déjà prévue plus tard'); return; } // M1 lot 4 : rien ne change, la ligne glissée revient
  li.dataset.envoi = '1';
  const racine = li.closest('.a4');
  sortir(li);
  majJournee(racine, { totalEnMoins: 1, retardEnMoins: retard ? 1 : 0 });
  const act = genre === 'tache' ? 'deplacer' : 'relance_reporter';
  const r = await action({ action: act, id, date: demain }, null);
  if (!r || r.ok === false) { charger(); return; }
  toast(r.horsligne ? 'Reporté à demain. Pas de réseau : partira à son retour.' : 'Reporté à demain.', async () => {
    revenir(li);
    majJournee(racine, { totalEnMoins: -1, retardEnMoins: retard ? -1 : 0 });
    const r2 = await action({ action: act, id, date: avant }, 'Remis');
    if (!li.isConnected || !r2 || r2.ok === false) charger();
  });
}

// M7 : échéance cochée = « Échéance réglée · Annuler » 4 s, envoyée après (pas de retour arrière côté serveur). Appli quittée
// pendant les 4 s (M-4) : envoyée aussitôt en keepalive ; la file seulement si l'envoi échoue ou sans réseau, jamais les deux.
const enAttente = new Map();
let partis = Promise.resolve(); // au retour sur l'appli, la relecture attend ces envois (l'échéance ne réapparaît pas)
export function partirEnAttente() {
  if (!enAttente.size) return; // visibilitychange puis pagehide : le 2e appel n'écrase pas les envois en cours
  $('#toast')?.classList.remove('vu'); // déjà envoyée : plus d'« Annuler »
  partis = Promise.all([...enAttente.values()].map((x) => (clearTimeout(x.t), noter(x.corps, { ok: true }), envoyerOuFile(API, x.corps)))); enAttente.clear(); dernierGeste = Date.now();
}
function regler(li) {
  const id = li.dataset.id, retard = Number(li.dataset.retard) > 0 ? 1 : 0;
  const racine = li.closest('.a4');
  li.dataset.envoi = '1';
  li.querySelector('.case')?.setAttribute('aria-pressed', 'true');
  sortir(li);
  majJournee(racine, { totalEnMoins: 1, retardEnMoins: retard });
  const corps = { action: 'relance_reponse', id };
  const t = setTimeout(async () => {
    enAttente.delete(id);
    const r = await action(corps, null);
    if (!r || r.ok === false) charger();
  }, DUREE_ANNULER + 300); // après la fin du bandeau : « Annuler » ne peut pas arriver trop tard
  enAttente.set(id, { corps, t });
  toast('Échéance réglée.', () => {
    const x = enAttente.get(id);
    if (!x) { charger(); return; } // déjà partie
    clearTimeout(x.t); enAttente.delete(id);
    revenir(li);
    li.querySelector('.case')?.setAttribute('aria-pressed', 'false');
    majJournee(racine, { totalEnMoins: -1, retardEnMoins: -retard });
    if (!li.isConnected) charger();
    else toast('Remis');
  });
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
    const id = tenue.dataset.id;
    tenue = null;
    liste.dataset.vientDeGlisser = '1';
    setTimeout(() => { delete liste.dataset.vientDeGlisser; }, 50);
    // TAC8 : seule la tâche déplacée reçoit sa place (son rang dans toute la liste), pour aujourd'hui
    const ids = [...liste.querySelectorAll('.ligne')].map((x) => x.dataset.id);
    await action({ action: 'ordonner_liste', id, ids }, null);
    charger();
  };
  liste.addEventListener('pointerup', fin);
  liste.addEventListener('pointercancel', fin);
  liste.addEventListener('contextmenu', (e) => e.preventDefault());
}

function brancherQuestions(racine = document) {
  racine.querySelectorAll('.question').forEach((q) => {
    q.onclick = async (e) => {
      // accueil : toucher le texte ouvre la question en grand (qui, quoi, ce que font Oui et Non, « pas claire »)
      if (e.target.closest('[data-ouvrir-q]')) { ouvrirQuestion(etat.donnees, e.target.closest('[data-ouvrir-q]'), { ...outils, mail: ouvrirMail }); return; } // lot 5 : É4 (public/question.js)
      const b = e.target.closest('[data-choix]');
      if (!b) return;
      if (q.classList.contains('partie')) return; // un seul appui compte
      q.classList.add('partie');
      q.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      if (racine !== document) fermerFeuille();
      await action({ action: 'repondre', id: q.dataset.q, choix: b.dataset.choix });
      charger();
    };
  });
}

function brancher() {
  brancherQuestions();
  // « À savoir (n) » ouvre toutes les alertes en clair, qui finissent par la question (ECR17)
  document.querySelectorAll('#contenu [data-alertes]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); window.scrollTo(0, 0); if (etat.vue !== 'asavoir') etat.asavoirDe = etat.lu || null; charger('asavoir'); }; });
  document.querySelectorAll('#contenu [data-attends]').forEach((b) => { b.onclick = () => { window.scrollTo(0, 0); charger('attends'); }; }); // lot 3 : écran J'attends
  document.querySelectorAll('#contenu [data-reponses]').forEach((b) => { b.onclick = () => { window.scrollTo(0, 0); charger('reponses'); }; });
  document.querySelectorAll('#contenu .faites-liste').forEach((l) => {
    l.onclick = async (e) => {
      const c = e.target.closest('.case'), li = c && c.closest('[data-faite]');
      if (!li || li.dataset.envoi) return;
      li.dataset.envoi = '1';
      const r = await action({ action: 'annuler', id: li.dataset.faite }, null);
      delete li.dataset.envoi;
      if (r && r.ok !== false) { toast('Remis à faire'); charger(); }
    };
  });
  document.querySelectorAll('[data-ajouter]').forEach((b) => { b.onclick = () => ouvrirAjouter(outils); });
  document.querySelectorAll('#contenu [data-retour]').forEach((b) => { b.onclick = () => { fermerFiches(); window.scrollTo(0, 0); charger(estTel() && etat.telDe && etat.telDe !== etat.vue ? etat.telDe : 'jour'); }; }); // C123 (B2) : retour à l'onglet d'avant ; lot 8 : tâche, attente, dossier ou question
  document.querySelectorAll('.liste').forEach((liste) => {
    liste.onclick = (e) => {
      if (liste.dataset.vientDeGlisser) return;
      const li = e.target.closest('.ligne');
      if (!li) return;
      if (e.target.closest('.rond')) {
        if (li.dataset.genre === 'tache') return faite(li);
        // M7 : une échéance ne se ferme jamais en un appui sans « Annuler » : bandeau 4 s sur l'accueil, la fiche ailleurs
        if (li.dataset.genre === 'echeance' && li.closest('.a4')) return faite(li);
      }
      if (li.dataset.genre === 'tache' && li.closest('.a4') && !li.classList.contains('faite')) return ouvrirFiche(li, outils); // É3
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
  document.querySelectorAll('#contenu [data-vue]').forEach((b) => { b.onclick = () => { if (b.dataset.periodeLien) etat.periode = b.dataset.periodeLien; window.scrollTo(0, 0); charger(b.dataset.vue); }; });
  document.querySelectorAll('[data-filtre]').forEach((b) => { b.onclick = () => { etat.filtre = etat.filtre === b.dataset.filtre ? null : b.dataset.filtre; $('#contenu').innerHTML = VUES.programme(etat.donnees); brancher(); }; });
  document.querySelectorAll('[data-periode]').forEach((b) => { b.onclick = () => { etat.periode = b.dataset.periode; charger('programme'); }; });
  const l = $('#liste-jour');
  if (l) reordonnable(l);
}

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

// Outils donnés à public/fiche.js, public/ajouter.js et aux pages du lot 6 (mail : ouvre un brouillon dans l'appli Outlook, MAI1)
const outils = { api, gestes: () => ({ enVol: enVol + enAttente.size, dernier: dernierGeste }), action, toast, charger, mail: (lien) => ouvrirMail(lien), faite, plusTard, sortir, revenir, raisonsApres, actionsDe, etat, feuille, fermerFeuille, majJournee, mettreEnFile, messageErreur, reveillerSon, sonFait: () => sonFait(), get DUREE_ANNULER() { return DUREE_ANNULER; }, reglagesChanges: () => { DUREE_ANNULER = dureeAnnuler(); }, garderEnvoi: (id, corps, t) => enAttente.set(id, { corps, t }), oublierEnvoi: (id) => enAttente.delete(id), demain: () => demainReel(), ouvrirAttente: (li) => ouvrirAttente(li, { ...outils, mail: ouvrirMail, donnees: () => etat.donnees }),
  ouvrirFiche: (id) => { const li = document.querySelector(`#contenu .ligne[data-id="${CSS.escape(id)}"]`) || document.createElement('li'); li.dataset.id = id; ouvrirFiche(li, outils); } };

// Démarrage : seulement dans un navigateur (les tests lisent les rendus sans page)
function demarrer() {
  // audit 03/12 : reconnecter Outlook depuis le nouvel écran (avant : seulement dans la version 2)
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.outlook-co')) return;
    fetch('/api/auth/login', { credentials: 'same-origin' }).then((r) => r.json())
      .then((d) => { if (d.authUrl) window.location.href = d.authUrl; else toast('Outlook : ' + (d.error || 'connexion impossible')); })
      .catch(() => toast('Connexion Outlook impossible'));
  });
  window.addEventListener('error', (ev) => { if (ev && ev.message) signalerErreur(ev.message, (ev.filename || '').split('/').pop() + ':' + ev.lineno, ev.error && ev.error.stack); });
  window.addEventListener('unhandledrejection', (ev) => { const r = ev && ev.reason; const m = r && (r.message || String(r)); if (m && m !== 'connexion' && !/Failed to fetch|Load failed|NetworkError/i.test(m)) signalerErreur(m, 'promesse', r && r.stack); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
  $('#onglets').onclick = (e) => { if (e.target.closest('#parler-tel')) { ouvrirAjouter(outils, { parler: true }); return; } const b = e.target.closest('[data-vue]'); if (b) { fermerPages(); window.scrollTo(0, 0); charger(b.dataset.vue); } }; brancherRetour(); // C145
  $('#fond').onclick = fermerFeuille;
  $('#retour').onclick = () => charger('jour');
  // ECR20 point 5 (C80) : au téléphone, balayer depuis le bord gauche d'une page = la flèche retour, qui reste ; relecture C80 : rien si #feuille est ouverte (F5) ni pendant une saisie (M3) ; la page glisse par `left`, jamais par un transform qui ferait de #contenu le repère du + fixe (M1)
  const fleche = () => { const p = dessus(); return p && p.matches('.fiche4') ? null : boutonRetour(); }; // C145 : aussi la fiche et la liste d'un compteur ; .fiche4 a déjà sa bande
  brancherBordPage({ doux, actif: () => { const b = fleche(); return !!b && !b.closest('[inert]') && !colonneDroite() && !$('#feuille:not([hidden])') && !enSaisie(); }, retour: () => fleche()?.click(), suivre: (dx) => { const p = dessus(), c = p || $('#contenu'); if (!p) c.style.position = dx ? 'relative' : ''; c.style.left = dx ? `${dx}px` : ''; } });
  $('#ajouter').onclick = () => ouvrirAjouter(outils);
  appliquerReglages();
  // ECR20 : les gestes faits hors ligne partent au retour du réseau
  // G3 : aussi au démarrage (avant la première lecture) et au retour sur l'appli, pas seulement à l'événement « online »
  let enCours = null; // arrêt au 1er échec (ordre gardé, F-4) ; un seul vidage à la fois (un 2e appel attend le 1er) ; rien après un 401 (M-c)
  const envoyerFile = async () => {
    if (navigator.onLine === false || !$('#contenu')) return 0;
    if (enCours) return enCours.then(() => 0);
    const fin = veiller(), n = await (enCours = viderFile((corps) => api('', corps)).catch(() => 0).finally(() => { enCours = null; fin(); })); // 49-1 : bandeau à 20 s, le geste n'est ni coupé ni renvoyé
    if (n) toast(`${n} geste${n > 1 ? 's' : ''} envoyé${n > 1 ? 's' : ''}`);
    return n;
  };
  // M-2 : au retour du réseau, une vue venue de l'appareil est toujours relue ; si la lecture échoue encore, elle reste (M-a)
  window.addEventListener('online', () => envoyerFile().then((n) => { if ((n || etat.cache) && !enSaisie()) charger(etat.vue, { garder: true }); }));
  // 28/11 : chaque ouverture lance aussi le tri des mails (le serveur ignore un appel trop rapproché), même sans robots
  const trier = () => (triPermis(location.hostname) ? fetch('/api/tri', { credentials: 'same-origin' }).catch(() => {}) : null);
  const puisTrier = (p) => Promise.race([p, new Promise((ok) => setTimeout(ok, 15000))]).finally(trier); // C152 : le tri (40 s de lectures) part après l'écran, 15 s au plus tard
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { partirEnAttente(); return; } // une échéance réglée pendant les 4 s ne se perd pas
    partis.then(envoyerFile).finally(() => puisTrier(enSaisie() ? null : charger(etat.vue, { garder: true })));
  });
  addEventListener('pagehide', partirEnAttente);
  // M-3 : le squelette tout de suite, jamais un écran vide pendant l'envoi de la file
  brancherPlanche(outils, appareil(uaNavigateur())); brancherTel(outils); // DC09 (É9) : ordinateur et fenêtre d'au moins 1 000 px ; C123 : sinon l'iPhone (body.tel)
  document.body.classList.add('v-jour', 'v4'); if (!$('#contenu').children.length) $('#contenu').innerHTML = squeletteAccueil();
  envoyerFile().finally(() => puisTrier(charger('jour'))); // gestes hors ligne d'abord, puis une seule lecture : jamais une vue périmée qui écrase la bonne
}
if (typeof document !== 'undefined' && document.getElementById('contenu')) demarrer();
