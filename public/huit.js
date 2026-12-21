// Mon QG — DC09 (cahier § 7, ECR21 à ECR43, TAC11 à TAC16 ; spec É10) et revue d'écran du 10/12 (C99 à C108, maquette validée
// C107) : la version ordinateur, écrite comme Trello (police système, 14 px, colonnes #F1F2F4, cartes blanches). Barre de menu
// blanche en bas (C103), Résumé (nombres par genre et par période) et 8 jours glissants pleine largeur (une colonne par jour,
// d'aujourd'hui à J+7, hauteur selon ses cartes : C108), fiche au milieu de l'écran (C105).
// Seulement sur un ordinateur (appareil() = 'bureau') dans une fenêtre d'au moins 1 000 px (É9) ; l'iPhone garde son écran.
// Lit GET /api/home?op=coeur&vue=huit ; écrit par les actions du cœur (faite, annuler, relance_reponse, glisser, archiver,
// desarchiver, ajouter avec jour, titre, description) : le cœur, puis Notion par api/_cascade.js. Gestes : public/huit-glisser.js ;
// fiche : public/huit-fiche.js ; écrire sur place : public/huit-ecrire.js.
// Test : tests/huit-jours.test.js (rendus sans navigateur), tests/ecrans-8jours.mjs (navigateur).
import { QUESTIONS_A_L_ECRAN, luLeTexte, bandeauPannes } from './accueil.js?v=17'; import { gardee, lireJours } from './jours-gardes.js?v=2'; // C130, C152
import { brancherGlisser } from './huit-glisser.js?v=4'; import { accorderListe } from './glisse-doux.js?v=1'; // C165
import { ouvrirFiche8, fermerFiche8 } from './huit-fiche.js?v=9';
import { ordreTel, rangerFaite, estMail, compteJour, bandeauTel, outilsListe } from './jours-tel.js?v=25'; import { ouvrirCompteur, rafraichirCompteur } from './compteur.js?v=1'; // C144 // C142 : mêmes règles que l'iPhone

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const chiffre = (n) => (n == null ? '?' : String(n));
const maj = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
export const PERIODES = ['Aujourd’hui', 'Semaine', 'Mois', 'Année'];
/** Les onglets du menu : [vue, nom, clé du nombre dans « tuiles »] ; « resume » et « huit » sont dessinés ici, les autres par jour.js. */
export const MENU = [['resume', 'Résumé', null], ['huit', '8 jours', null], ['rdv', 'Agenda', 'agenda'], ['attends', 'J’attends', 'attends'], ['reponses', 'Réponses prêtes', 'reponses'],
  ['projets', 'Dossiers', 'dossiers'], ['idees', 'Idées', 'idees'], ['programme', 'Un jour', 'unjour'], ['asavoir', 'À savoir', 'asavoir'], ['faitseul', 'Fait seul', 'faitseul'], ['reglages', 'Réglages', null]];
/** C103 : sous « Plus » dans la barre du bas, les pages les moins utilisées. */
export const MENU_PLUS = ['programme', 'asavoir', 'faitseul', 'reglages'];

/** É9 : grand écran d'ordinateur seulement. */
export function surOrdinateur(app, largeur) { return app === 'bureau' && Number(largeur) >= 1000; }

const ROND = `<svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9.5"/><path d="M6.8 11.4l2.9 2.9 5.6-6"/></svg>`;
const CRAYON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const SORTE = { tache: 'Tâche', relance: 'Relance', echeance: 'Échéance', rdv: 'Rendez-vous', mail: 'Mail' }; // C142 : chaque carte dit sa nature (C136)

/**
 * Une carte (ECR29 ; C102) : le rond à cocher et le crayon n'apparaissent qu'au passage du curseur (une carte faite garde sa coche
 * verte) ; relance, échéance, rendez-vous, mail = petite barre de couleur en haut ; retard = petite étiquette rouge ; « Ouvrir le
 * mail » sur la carte quand elle vient d'un mail (C101) ; rendez-vous sans rond (C95). entre = la ligne « + » au-dessus (C104).
 */
export function carte(c, entre = false) {
  const coche = c.genre === 'rdv' ? '' : `<button class="h8-rond" data-cocher aria-label="${esc(c.faite ? `Faite : ${c.titre}. Remettre à faire` : `Cocher : ${c.titre}`)}" aria-pressed="${c.faite ? 'true' : 'false'}">${ROND}</button>`;
  const bande = `<span class="h8-genre"><span class="h8-sorte h8-${c.genre}" aria-hidden="true"></span>${SORTE[c.genre] || ''}</span>`; // C122 (H4) : la couleur porte son mot
  const pr = c.priorite === 'haute' && !c.faite ? '<span class="h8-prio" title="Priorité haute">●</span>' : '';
  const detail = !c.detail ? '' : c.retard ? `<p class="h8-r">${esc(c.detail)}</p>` : `<p class="h8-d">${esc(c.detail)}</p>`;
  return `<li class="h8-carte${c.faite ? ' faite' : ''}${c.retard ? ' retard' : ''}" data-id="${esc(c.id)}" data-genre="${esc(c.genre)}" data-glisse="${c.glissable ? '1' : '0'}"${c.bureau ? ` data-lien="${esc(c.bureau)}"` : ''}${c.mail ? ` data-mail="${esc(c.mail)}"` : ''} tabindex="0">`
    + (entre ? '<button class="h8-entre" data-entre aria-label="Ajouter une action ici" title="Ajouter une action ici"><i></i><b>+</b></button>' : '')
    + `${coche}<div class="h8-texte">${bande}<p class="h8-t">${pr}${esc(c.titre)}</p>${detail}`
    + `${c.mail ? '<button class="h8-mail" data-ouvrir-mail>✉ Ouvrir le mail</button>' : ''}${c.prepare ? '<button class="h8-prep" data-prep>Préparé par Claude</button>' : ''}</div>`
    + `<button class="h8-crayon" data-crayon aria-label="${esc(`Ouvrir la fiche : ${c.titre}`)}">${CRAYON}</button></li>`;
}

/** C122 (H4) : « 1 fait sur 6 » au lieu de « 1 / 6 ». */
export const faitSur = (f, n) => `${f} fait${f > 1 ? 's' : ''} sur ${n}`;

/** Une colonne d'un jour (ECR22) : en-tête (nom, nombre fait / prévu), cartes, « + Ajouter une action » (ECR26, C104). */
/** C142 (utilisateur, 14/12 : faire l'iPhone d'abord, puis « les mêmes choix » sur le PC) : rendez-vous en tête, puis à jour, retards
 *  en bas (ordreTel) ; mails hors des colonnes (comptés dans le bandeau) ; le compte « fait sur » recalculé sur ce qui est montré. */
export function colonne(j) {
  const cartes = ordreTel((j.cartes || []).filter((c) => !estMail(c)), j.date, j.ordre_rdv), coch = cartes.filter((c) => c.genre !== 'rdv');
  j = { ...j, cartes, cochables: coch.length, faites: coch.filter((c) => c.faite).length };
  const titre = j.quand ? `${maj(j.quand)} <span>${esc(j.nom)}</span>` : maj(esc(j.nom));
  return `<section class="h8-col${j.quand === 'aujourd’hui' ? ' auj' : ''}" data-jour="${esc(j.date)}" aria-label="${esc(maj(j.long))}">`
    + `<header class="h8-tete"><h2>${titre}</h2><p>${j.cochables ? faitSur(j.faites, j.cochables) : ''}</p></header>`
    + `<ol class="h8-cartes">${j.cartes.map((c, i) => carte(c, i > 0)).join('')}</ol><p class="h8-encore" aria-hidden="true" hidden></p>`
    + `<button class="h8-ajout" data-ajout>+ Ajouter une action</button></section>`;
}

/** La planche des 8 jours et la bande « Archiver » (ECR25 : une seule zone, rien n'est supprimé). */
export function planche(d) {
  const manque = (d.manque || []).map((m) => `<p class="h8-manque">${esc(m.texte || m)}</p>`).join('');
  return `<div class="h8-page h8-huit"><header class="h8-haut"><h1>8 jours</h1><p>${esc(maj(d.date))}</p></header><div class="h8-bandeau" id="h8-bandeau">${bandeauTel(compteJour(d))}</div>${bandeauPannes(d)}${manque}` // D398 : robot en panne ; C142 : bandeau « Ma journée » (C137)
    + `<div class="h8-planche" id="h8-planche">${(d.jours || []).map(colonne).join('')}</div>`
    + `<nav class="h8-reperes" aria-label="Jours"><button data-defile="-1" aria-label="Jours précédents">‹</button>${(d.jours || []).map((j, i) => `<button class="h8-point" data-point="${i}" aria-label="${esc(maj(j.long))}"><span></span></button>`).join('')}<button data-defile="1" aria-label="Jours suivants">›</button></nav>` // C122 (H5, ECR32) : où suis-je dans les 8 jours
    + `<div class="h8-archive" id="h8-archive" aria-hidden="true">Lâcher ici pour archiver (rien n’est supprimé)</div></div>`;
}

/** C122 (R3) : où mène chaque nombre du Résumé. */
const VERS = { tache: 'huit', relance: 'attends', echeance: 'huit', rdv: 'rdv', mail: 'reponses' };
const MOT = { tache: ['tâche', 'tâches'], relance: ['relance', 'relances'], echeance: ['échéance', 'échéances'], rdv: ['rendez-vous', 'rendez-vous'], mail: ['mail à répondre', 'mails à répondre'] };
/** C122 (R4) : une source pas lue se dit en mots sous le tableau (jamais un faux 0, DON1). */
const PAS_LU = { tache: 'tâches illisibles pour l’instant', relance: 'attentes illisibles pour l’instant', echeance: 'attentes illisibles pour l’instant', rdv: 'agenda pas lu pour l’instant', mail: 'pas encore lus aujourd’hui (le tri des mails n’est pas passé)' };

/**
 * Le Résumé (ECR21) : 5 genres × 4 périodes ; C122 (audit du 14/12) : une phrase et « Commencer » en haut (R2), chaque nombre
 * s'ouvre (R3), une source pas lue = « — » et une ligne en mots (R4), tuiles à 0 sur une ligne (R5), un seul bouton plein (R6).
 */
export function resume(d) {
  const g = (d.resume && d.resume.genres) || [];
  const cellule = (x, v, i) => (v == null ? '<td class="inconnu" title="Source pas lue">—</td>'
    : `<td><button class="h8-nb" data-aller="${VERS[x.cle] || 'huit'}" aria-label="${esc(`${v} ${MOT[x.cle] ? MOT[x.cle][v > 1 ? 1 : 0] : x.nom} : ${PERIODES[i].toLowerCase()}`)}">${v}</button></td>`);
  const lignes = g.map((x) => `<tr><th scope="row">${esc(x.nom)}</th>${x.valeurs.map((v, i) => cellule(x, v, i)).join('')}</tr>`).join('');
  const pasLus = lu ? '' : g.filter((x) => x.valeurs.some((v) => v == null)).map((x) => `<p class="h8-paslu">${esc(x.nom)} : ${PAS_LU[x.cle] || 'pas lu pour l’instant'}.</p>`).join('');
  const t = d.tuiles || {};
  const acces = MENU.filter(([, , k]) => k);
  const avec = acces.filter(([, , k]) => t[k] !== 0), zero = acces.filter(([, , k]) => t[k] === 0);
  const tuiles = avec.map(([v, nom, k]) => `<button class="h8-tuile" data-aller="${v}"><span class="n">${chiffre(t[k])}</span><span>${esc(nom)}</span></button>`).join('');
  const rien = zero.length ? `<p class="h8-rien">Rien en attente : ${zero.map(([v, nom]) => `<button class="h8-lien" data-aller="${v}">${esc(nom)}</button>`).join(', ')}</p>` : '';
  const r = d.resume || {};
  const reste = (r.prevues_jour || 0) - (r.faites_jour || 0);
  const phrase = !r.prevues_jour ? 'Aujourd’hui : rien de prévu.' : reste <= 0 ? `Aujourd’hui : tout est fait (${r.prevues_jour}).`
    : `Aujourd’hui : ${reste} chose${reste > 1 ? 's' : ''} à faire${r.retard_jour ? `, dont ${r.retard_jour} en retard` : ''}${r.faites_jour ? ` (${r.faites_jour} déjà faite${r.faites_jour > 1 ? 's' : ''})` : ''}.`;
  const q = QUESTIONS_A_L_ECRAN && d.question ? `<button class="h8-question" data-aller="question">${esc(d.question.texte || d.question.titre || 'Une question t’attend')}</button>` : '';
  const manque = (d.manque || []).map((m) => `<p class="h8-manque">${esc(m.texte || m)}</p>`).join('');
  return `<div class="h8-page h8-resume"><header class="h8-haut"><h1>Résumé</h1><p>${esc(maj(d.date))}${r.prevues_jour ? ` · ${r.faites_jour} sur ${r.prevues_jour} fait${r.faites_jour > 1 ? 's' : ''} aujourd’hui` : ''}</p></header>${bandeauPannes(d)}${manque}${q}` // D398 : robot en panne
    + `<div class="h8-jour${r.retard_jour ? ' retard' : ''}"><p>${esc(phrase)}</p>${reste > 0 ? '<button class="h8-commencer" data-commencer>Commencer</button>' : ''}</div>`
    + `<div class="h8-deux"><div class="h8-g"><table class="h8-table"><thead><tr><th></th>${PERIODES.map((p) => `<th scope="col">${p}</th>`).join('')}</tr></thead><tbody>${lignes}</tbody></table>${pasLus}`
    + `<button class="h8-voir" data-aller="huit">Voir les 8 jours</button></div><div class="h8-d2"><h2 class="h8-titre2">Mes listes</h2><div class="h8-tuiles">${tuiles}</div>${rien}</div></div></div>`;
}

/** C103 : la barre blanche flottante en bas (comme Trello), « Plus » pour Un jour, À savoir, Fait seul, Réglages ; « + Ajouter » en haut à droite. */
export function menu(d, actif) {
  const t = (d && d.tuiles) || {};
  const b = ([v, nom, k]) => `<button data-aller="${v}"${v === actif ? ' aria-current="true"' : ''}><span>${esc(nom)}</span>${k && t[k] ? `<span class="n">${chiffre(t[k])}</span>` : ''}</button>`;
  const plusActif = MENU_PLUS.includes(actif);
  return `<button class="h8-plus" data-ajouter-pc>+ Ajouter</button><nav class="h8-barre" aria-label="Pages">${MENU.filter(([v]) => !MENU_PLUS.includes(v)).map(b).join('')}<span class="h8-sep" aria-hidden="true"></span>`
    + `<div class="h8-plusmenu"><button data-plus aria-expanded="false"${plusActif ? ' aria-current="true"' : ''}>Plus ▾</button><div class="h8-sous" hidden>${MENU.filter(([v]) => MENU_PLUS.includes(v)).map(b).join('')}</div></div></nav>`;
}

// ---------- Navigateur ----------
let o = null; // outils de jour.js
let donnees = null;
let sousVue = 'huit', lectures = 0, lueLe = 0, lu = /** @type {string | null} */ (null); // lu : heure de lecture de la vue gardée affichée (null = lue à l'instant)
const ici = () => !o.etat || ['jour', 'resume', 'huit'].includes(o.etat.vue);
const occupe = () => !!(document.querySelector('#contenu .h8-form, #contenu :is(input, textarea):focus') || (lu && document.querySelector('.h8-fiche')) || document.querySelector('.h8-fantome') || document.body.classList.contains('h8-glisse'));
const $ = (s) => document.querySelector(s);
export const actif = () => typeof document !== 'undefined' && document.body.classList.contains('pc8');

/** C173 : l'écran de l'ordinateur n'existe qu'en clair (fonds fixes de huit.css) : jamais les textes clairs du mode sombre dessus. */
function enClair() {
  const h = document.documentElement; h.dataset.theme = 'light';
  if (!h.classList.contains('clair')) h.classList.add('clair');
  if (h.classList.contains('sombre')) h.classList.remove('sombre');
}
/** Branché au démarrage par jour.js : vrai si l'ordinateur prend la version 8 jours. */
export function brancherPlanche(outils, app) {
  o = outils;
  // plan B : « ?accueil=v4 » garde l'ancien accueil ; navigateur piloté par les tests d'écrans des lots 2 à 8 : ancien accueil, sauf « ?pc8=1 » (tests/ecrans-8jours.mjs)
  const q = new URLSearchParams(location.search);
  const oui = surOrdinateur(app, window.innerWidth) && q.get('accueil') !== 'v4' && (!navigator.webdriver || q.get('pc8') === '1');
  document.body.classList.toggle('pc8', oui);
  if (!oui) return false;
  enClair(); new MutationObserver(enClair).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); // le choix d'apparence (réglages, taille) repose ses classes
  if (!$('#h8-nav')) { const n = document.createElement('div'); n.id = 'h8-nav'; document.body.prepend(n); }
  $('#h8-nav').addEventListener('click', clicMenu);
  document.addEventListener('click', (e) => { if (!e.target.closest('.h8-plusmenu')) fermerPlus(); });
  $('#contenu').addEventListener('click', clicPlanche);
  $('#contenu').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.h8-carte')) ouvrir(e.target); });
  brancherGlisser($('#contenu'), { deposer, archiver });
  return true;
}

function dessinerMenu(vue) { const n = $('#h8-nav'); if (n) n.innerHTML = menu(donnees, vue); }
function fermerPlus() { const s = document.querySelector('.h8-sous'); if (s && !s.hidden) { s.hidden = true; s.previousElementSibling.setAttribute('aria-expanded', 'false'); } }

/** Appelé par charger() de jour.js : la vue « jour » devient le Résumé ou les 8 jours ; les autres vues gardent leur page. */
export async function chargerPlanche(vue, { calme = false } = {}) { // calme (C165) : après un glisser, l'écran est déjà juste : on relit sans le refaire
  if (!actif()) return false;
  if (vue !== 'jour' && vue !== 'resume' && vue !== 'huit') { dessinerMenu(vue === 'programme' ? 'programme' : vue); document.body.classList.remove('h8-plein', 'h8-violet'); return false; }
  if (vue === 'resume' || vue === 'huit') sousVue = vue;
  document.body.classList.add('h8-plein');
  // C152 : la dernière lecture tout de suite, avec les gestes faits depuis ; son heure est dite à l'ouverture et après minuit
  const n = ++lectures, v = gardee();
  if (v && (!donnees || Date.parse(v.lu) >= lueLe)) { if (!donnees || donnees.aujourdhui !== v.d.aujourdhui) lu = v.lu; donnees = v.d; }
  if (!donnees) $('#contenu').innerHTML = '<div class="h8-page"><p class="h8-charge">Chargement…</p></div>';
  else if (calme && $('#h8-planche')) { /* rien avant la réponse */ } else if (!$(sousVue === 'resume' ? '#contenu .h8-resume' : '#contenu .h8-huit') || !occupe()) dessiner(); // C143 ; une saisie en cours n'est jamais effacée
  let d; const t0 = Date.now();
  try { d = await lireJours(o, { valable: () => n === lectures && !!$('#contenu'), occupe }); } catch (e) {
    if (n !== lectures || !$('#contenu') || e.message === 'connexion' || !ici()) return true;
    const m = esc(o.messageErreur ? o.messageErreur(e) : e.message);
    if (!donnees) $('#contenu').innerHTML = `<div class="h8-page"><p class="h8-manque">${m}</p></div>`;
    else if (lu && $('#h8-lu')) $('#h8-lu').textContent = `${luLeTexte(lu)} · pas encore à jour`;
    return true;
  }
  if (!d) return true; // une lecture plus récente décide
  donnees = d; lu = null; lueLe = t0; if (!ici()) return true; // une autre page a été ouverte entre-temps : elle reste
  if (o.etat) o.etat.donnees = { ...(o.etat.donnees || {}), aujourdhui: donnees.aujourdhui, questions: donnees.questions };
  dessiner(); rafraichirCompteur(donnees);
  return true;
}

/** C165 : mêmes 8 jours déjà à l'écran : seules les cartes qui changent bougent, les défilements restent. Faux = tout redessiner. */
function surPlace() {
  const ici8 = $('#contenu .h8-huit'); if (!ici8 || sousVue !== 'huit' || lu || $('#h8-lu')) return false;
  const t = document.createElement('template'); t.innerHTML = planche(donnees);
  const n = /** @type {HTMLElement} */ (t.content.firstElementChild), cols = (r) => [...r.querySelectorAll('.h8-col')], a = cols(ici8), b = cols(n);
  const tete = (r) => [...r.querySelectorAll('.h8-haut, .h8-manque, .bandeau-rouge')].map((x) => x.textContent).join('|') + cols(r).map((c) => c.dataset.jour + c.querySelector('h2').textContent).join('|');
  if (!a.length || tete(ici8) !== tete(n)) return false;
  $('#h8-bandeau').innerHTML = n.querySelector('#h8-bandeau').innerHTML;
  a.forEach((c, i) => { const ol = c.querySelector('.h8-cartes'); accorderListe(ol, b[i].querySelector('.h8-cartes')); c.querySelector('.h8-tete p').textContent = b[i].querySelector('.h8-tete p').textContent; encore(ol); });
  return true;
}
function dessiner() {
  if (!$('#contenu')) return; // la page de connexion a pris l'écran pendant la lecture
  if (surPlace()) { dessinerMenu(sousVue); return; }
  const p = $('#h8-planche'); const x = p ? p.scrollLeft : 0;
  $('#contenu').innerHTML = sousVue === 'resume' ? resume(donnees) : planche(donnees);
  if (lu) $('#contenu .h8-page')?.insertAdjacentHTML('afterbegin', `<p class="h8-lu" id="h8-lu" role="status">${esc(luLeTexte(lu))} · mise à jour…</p>`);
  document.body.classList.toggle('h8-violet', sousVue !== 'resume'); // C142 : tout l'écran violet, comme le fond d'un tableau Trello
  const n = $('#h8-planche'); if (n) { n.scrollLeft = x; n.addEventListener('scroll', reperes, { passive: true }); reperes(); n.querySelectorAll('.h8-cartes').forEach((ol) => { ol.addEventListener('scroll', () => encore(ol), { passive: true }); encore(ol); }); }
  dessinerMenu(sousVue);
}
// C122 (H5) : les points sous la planche suivent les jours visibles ; ‹ › et un point font défiler
function reperes() {
  const p = $('#h8-planche'); if (!p) return;
  const g = p.getBoundingClientRect();
  p.querySelectorAll('.h8-col').forEach((c, i) => { const r = c.getBoundingClientRect(); const b = document.querySelector(`[data-point="${i}"]`); if (b) b.classList.toggle('vu', r.left >= g.left - 4 && r.right <= g.right + 4); });
}
// relecture C122 : une colonne trop longue dit combien de cartes restent en dessous
function encore(ol) {
  const p = ol.nextElementSibling; if (!p || !p.classList.contains('h8-encore')) return;
  const bas = ol.getBoundingClientRect().bottom;
  const n = [...ol.querySelectorAll(':scope > .h8-carte')].filter((c) => c.getBoundingClientRect().bottom > bas + 2).length;
  p.hidden = !n; p.textContent = n ? `↓ ${n} autre${n > 1 ? 's' : ''} en dessous` : '';
}
function defiler(b) {
  const p = $('#h8-planche'); if (!p) return;
  const cols = [...p.querySelectorAll('.h8-col')];
  if (b.dataset.point != null) { const c = cols[Number(b.dataset.point)]; if (c) p.scrollTo({ left: c.offsetLeft - p.offsetLeft - 12, behavior: 'smooth' }); return; }
  p.scrollBy({ left: Number(b.dataset.defile) * (cols[0] ? cols[0].offsetWidth + 12 : 300) * 2, behavior: 'smooth' });
}
// C122 (R2) : « Commencer » ouvre les 8 jours sur la colonne du jour, la 1re carte à faire (en retard d'abord) choisie
async function commencer() {
  sousVue = 'huit'; await chargerPlanche('huit');
  const col = document.querySelector('.h8-col.auj'); if (!col) return;
  const li = col.querySelector('.h8-carte.retard:not(.faite)') || col.querySelector('.h8-carte:not(.faite):not([data-genre="rdv"])');
  if (li) { document.querySelectorAll('.h8-carte.choisie').forEach((x) => x.classList.remove('choisie')); li.classList.add('choisie'); li.focus({ preventScroll: false }); }
}

function clicMenu(e) {
  if (e.target.closest('[data-ajouter-pc]')) { $('#ajouter') && $('#ajouter').click(); return; }
  const p = e.target.closest('[data-plus]');
  if (p) { const s = p.nextElementSibling; s.hidden = !s.hidden; p.setAttribute('aria-expanded', String(!s.hidden)); return; }
  const b = e.target.closest('[data-aller]'); if (!b) return;
  fermerPlus();
  aller(b.dataset.aller);
}
function aller(v) {
  if (v === 'question') { const q = document.querySelector('[data-ouvrir-q]'); if (q) q.click(); else o.charger('asavoir'); return; }
  fermerFiche8();
  if (v === 'resume' || v === 'huit') { sousVue = v; o.charger('jour'); return; }
  if (v === 'programme') o.etat.periode = 'sansdate';
  o.charger(v);
}

function clicPlanche(e) {
  if (!actif() || !e.target.closest('.h8-page')) return;
  const a = e.target.closest('[data-aller]'); if (a) { aller(a.dataset.aller); return; }
  const cp = e.target.closest('[data-compteur]'); if (cp) { ouvrirListe(cp.dataset.compteur); return; } // C144
  if (e.target.closest('[data-commencer]')) { commencer(); return; } // C122 (R2)
  const rp = e.target.closest('[data-defile], [data-point]'); if (rp) { defiler(rp); return; } // C122 (H5)
  const aj = e.target.closest('[data-ajout]'); if (aj) { formAjout(aj.closest('.h8-col')); return; }
  const li = e.target.closest('.h8-carte'); if (!li) return;
  if (e.target.closest('[data-entre]')) { formAjout(li.closest('.h8-col'), li); return; } // C104 : ajouter une action entre deux
  if (e.target.closest('[data-cocher]')) { cocher(li); return; }
  if (e.target.closest('[data-ouvrir-mail]')) { if (o.mail) o.mail(li.dataset.mail); return; } // C101 : le mail depuis la carte
  if (li.dataset.genre === 'mail' && li.dataset.mail && o.mail && !e.target.closest('[data-crayon]')) { o.mail(li.dataset.mail); return; }
  ouvrir(li); // C106 : un rendez-vous ouvre aussi la fiche (« Ouvrir dans l'agenda », préparation AGE14)
}

// C144 : un compteur du bandeau ouvre sa liste (même page que l'iPhone, en fenêtre)
function ouvrirListe(quoi) {
  if (!donnees) return;
  ouvrirCompteur(quoi, donnees, outilsListe(donnees, { relire: () => chargerPlanche('jour'), retour: 'Fermer', ouvrirCarte: (li, x) => ouvrir(li, x),
    ouvrirRdv: (li) => { const c = document.querySelector(`.h8-carte[data-id="${CSS.escape(li.dataset.id)}"]`); if (c) ouvrir(c); } }, o));
}

function ouvrir(li, liste = null) {
  document.querySelectorAll('.h8-carte.choisie').forEach((x) => x.classList.remove('choisie'));
  li.classList.add('choisie');
  const col = li.closest('.h8-col');
  const t = li.querySelector('.h8-t');
  const rdv = li.dataset.genre === 'rdv' ? { titre: t ? t.textContent : '', detail: (li.querySelector('.h8-d') || {}).textContent || '', lien: li.dataset.lien || null, jour: col ? col.dataset.jour : null } : null;
  const carte = ((donnees && donnees.jours) || []).flatMap((j) => j.cartes || []).find((c) => String(c.id) === li.dataset.id) || null; // C143 : la fiche s'ouvre tout de suite avec ce que la carte sait
  ouvrirFiche8(li.dataset.id, { api: o.api, action: o.action, mail: o.mail, toast: o.toast, rdv, carte, cocher: () => (liste ? liste.faire() : cocher(li)),
    titreChange: (x) => { if (t && t.lastChild) t.lastChild.textContent = x; },
    dossier: (id) => import('./dossiers.js?v=11').then((m) => m.ouvrirDossier(id, null, o)).catch(() => o.toast('Le dossier ne s’ouvre pas : réessaie')), attente: () => import('./attente.js?v=5').then((m) => m.ouvrirAttente(li, liste ? { ...o, ...liste } : o)).catch(() => o.toast('L’attente ne s’ouvre pas : réessaie')), apres: () => chargerPlanche('jour'), archiver: (id) => archiver(id).then(() => { if (liste) liste.charger(); }) });
}

// ECR24, C146 : cocher ne fait pas disparaître la carte : elle reste, cochée, en fin de liste ; un 2e clic la remet à faire
async function cocher(li) {
  const id = li.dataset.id, genre = li.dataset.genre, faite = li.classList.contains('faite');
  if (li.dataset.envoi) return; // relecture DC09 (6) : un seul envoi à la fois par carte
  if (faite && genre !== 'tache' && genre !== 'mail') { o.toast('Déjà reçue : c’est fait'); return; } // C97 : une relance ou échéance réglée ne se décoche pas
  li.dataset.envoi = '1';
  li.classList.toggle('faite', !faite);
  li.querySelector('[data-cocher]').setAttribute('aria-pressed', String(!faite));
  if (!faite && o.sonFait) o.sonFait();
  const corps = genre === 'tache' || genre === 'mail' ? { action: faite ? 'annuler' : 'faite', id }
    : { action: 'relance_reponse', id };
  const r = await (li.envoi = o.action(corps, null)).finally(() => { delete li.dataset.envoi; });
  if (!r || r.ok === false) { li.classList.toggle('faite', faite); return; }
  li.dataset.glisse = faite ? '1' : '0'; // une carte faite ne se glisse pas
  const col = li.closest('.h8-col'); rangerFaite(li, !faite, () => { if (col) remettreEntres(col); }); // C146 : cochée = fin de liste
  majNombres();
}
function majNombres() {
  document.querySelectorAll('.h8-col').forEach((col) => {
    const c = col.querySelectorAll('.h8-carte:not([data-genre="rdv"])'), f = col.querySelectorAll('.h8-carte.faite:not([data-genre="rdv"])');
    const p = col.querySelector('.h8-tete p'); if (p) p.textContent = c.length ? faitSur(f.length, c.length) : '';
  });
}

// ECR26 : « + Ajouter une action » écrit au clavier ; sans date dite, l'action prend le jour de la colonne.
// C104 : avant = la carte sous le « + » d'entre deux : l'action créée prend cette place à la main (action glisser, TAC12).
function formAjout(col, avant = null) {
  if (!col || col.querySelector('.h8-form')) return;
  const f = document.createElement(avant ? 'li' : 'form'); f.className = 'h8-form';
  f.innerHTML = '<textarea rows="2" aria-label="Nouvelle action" placeholder="Ce qu’il y a à faire…"></textarea><div><button type="submit" class="h8-ok">Ajouter</button><button type="button" class="h8-non" aria-label="Fermer">×</button></div>';
  const bas = col.querySelector('[data-ajout]');
  if (avant) avant.before(f); else { bas.hidden = true; col.insertBefore(f, bas); }
  const ta = f.querySelector('textarea'); ta.focus();
  const fermer = () => { f.remove(); bas.hidden = false; };
  f.querySelector('.h8-non').onclick = fermer;
  const envoyer = async () => {
    const texte = ta.value.trim(); if (!texte) return;
    const place = avant ? [...col.querySelectorAll('.h8-carte:not([data-genre="rdv"])')] : null;
    const tout = [...col.querySelectorAll('.h8-carte')], rang = place ? place.findIndex((x) => x === avant || (avant.compareDocumentPosition(x) & 4)) : -1; // -1 : en bas
    ta.value = ''; fermer();
    const r = await o.action({ action: 'ajouter', texte, jour: col.dataset.jour, fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone });
    const nv = r && r.ok !== false && place && (r.range || []).find((x) => x.genre === 'tache' && x.id && (!x.date || x.date === col.dataset.jour)); // relecture : une date dite (« vendredi ») n'est jamais écrasée par la colonne
    if (nv) { const ordre = tout.map((x) => x.dataset.id), k = tout.indexOf(avant), ids = place.map((x) => x.dataset.id); ordre.splice(k < 0 ? ordre.length : k, 0, nv.id); ids.splice(rang < 0 ? ids.length : rang, 0, nv.id); await o.action({ action: 'glisser', id: nv.id, jour: col.dataset.jour, ids, ordre }, null); } // C183
    if (r && r.ok !== false) chargerPlanche('jour');
  };
  ta.onkeydown = (e) => { if (e.key === 'Escape') fermer(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envoyer(); } };
  f.querySelector('.h8-ok').onclick = (e) => { e.preventDefault(); envoyer(); };
  if (!avant) f.onsubmit = (e) => { e.preventDefault(); envoyer(); };
}

// TAC11, TAC12 : glisser vers un autre jour (nouvelle date) ou dans le jour (place à la main) ; ids = l'ordre affiché
async function deposer(li, col) {
  const ids = [...col.querySelectorAll('.h8-carte:not([data-genre="rdv"])')].map((x) => x.dataset.id);
  const ordre = [...col.querySelectorAll('.h8-carte')].map((x) => x.dataset.id); // C183 : rendez-vous compris
  const r = await o.action({ action: 'glisser', id: li.dataset.id, jour: col.dataset.jour, ids, ordre, ...(li.dataset.genre === 'rdv' ? { rdv: true } : {}) }, null);
  if (r && r.ok && r.message) o.toast(r.message);
  if (!r || r.ok === false) { chargerPlanche('jour'); return; }
  document.querySelectorAll('.h8-col').forEach(remettreEntres); majNombres(); if (r.message) chargerPlanche('jour', { calme: true });
}
// C104 : après un glisser dans le jour, la ligne « + » d'entre deux suit l'ordre (jamais au-dessus de la 1re carte)
function remettreEntres(col) {
  col.querySelectorAll('.h8-carte').forEach((li, i) => {
    const e = li.querySelector(':scope > .h8-entre');
    if (i === 0 && e) e.remove();
    if (i > 0 && !e) li.insertAdjacentHTML('afterbegin', '<button class="h8-entre" data-entre aria-label="Ajouter une action ici" title="Ajouter une action ici"><i></i><b>+</b></button>');
  });
}
async function archiver(id) {
  const li = document.querySelector(`.h8-carte[data-id="${CSS.escape(id)}"]`); const col = li && li.closest('.h8-col'); if (li) li.remove();
  if (col) remettreEntres(col);
  fermerFiche8();
  if (li && li.envoi) await li.envoi.catch(() => null); // C166 : cochée à l'instant = « fait » part d'abord
  const r = await o.action({ action: 'archiver', id }, null);
  if (!r || r.ok === false) { chargerPlanche('jour'); return; }
  majNombres();
  o.toast('Archivée', async () => { await o.action({ action: 'desarchiver', id }, null); chargerPlanche('jour'); });
}
