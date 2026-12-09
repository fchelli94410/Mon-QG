// Mon QG — DC09 (cahier § 7, ECR21 à ECR42, TAC11 à TAC16 ; spec É10) : la version ordinateur. Menu à gauche, Résumé (nombres
// par genre et par période) et 8 jours glissants à la façon de Trello (une colonne par jour, d'aujourd'hui à J+7), fiche à droite.
// Seulement sur un ordinateur (appareil() = 'bureau') dans une fenêtre d'au moins 1 000 px (É9) ; l'iPhone garde son écran.
// Lit GET /api/home?op=coeur&vue=huit ; écrit par les actions du cœur (faite, annuler, relance_reponse, glisser, archiver,
// desarchiver, ajouter avec jour) : le cœur, puis Notion par api/_cascade.js. Gestes : public/huit-glisser.js ; fiche : public/huit-fiche.js.
// Test : tests/huit-ecran.test.js (rendus sans navigateur), tests/ecrans-8jours.mjs (navigateur).
import { brancherGlisser } from './huit-glisser.js?v=1';
import { ouvrirFiche8, fermerFiche8 } from './huit-fiche.js?v=5';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const chiffre = (n) => (n == null ? '?' : String(n));
const maj = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
export const PERIODES = ['Aujourd’hui', 'Semaine', 'Mois', 'Année'];
/** Les onglets du menu : [vue, nom, clé du nombre dans « tuiles »] ; « resume » et « huit » sont dessinés ici, les autres par jour.js. */
export const MENU = [['resume', 'Résumé', null], ['huit', '8 jours', null], ['attends', 'J’attends', 'attends'], ['reponses', 'Réponses prêtes', 'reponses'], ['rdv', 'Agenda', 'agenda'],
  ['projets', 'Dossiers', 'dossiers'], ['idees', 'Idées', 'idees'], ['programme', 'Un jour', 'unjour'], ['asavoir', 'À savoir', 'asavoir'], ['faitseul', 'Fait seul', 'faitseul'], ['reglages', 'Réglages', null]];

/** É9 : grand écran d'ordinateur seulement. */
export function surOrdinateur(app, largeur) { return app === 'bureau' && Number(largeur) >= 1000; }

const ROND = `<svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9.5"/><path d="M6.8 11.4l2.9 2.9 5.6-6"/></svg>`;
const SORTE = { relance: 'Relance', echeance: 'Échéance', rdv: 'Rendez-vous', mail: 'Mail' };

/** Une carte (ECR23, ECR29) : un rond à cocher, le titre, au plus une ligne de détail ; rendez-vous sans rond (C95). */
export function carte(c) {
  const coche = c.genre === 'rdv' ? '' : `<button class="h8-rond" data-cocher aria-label="${esc(c.faite ? `Faite : ${c.titre}. Remettre à faire` : `Cocher : ${c.titre}`)}" aria-pressed="${c.faite ? 'true' : 'false'}">${ROND}</button>`;
  const point = c.genre !== 'tache' ? `<span class="h8-sorte h8-${c.genre}">${SORTE[c.genre] || ''}</span>` : '';
  const pr = c.priorite === 'haute' && !c.faite ? '<span class="h8-prio" title="Priorité haute">●</span>' : '';
  return `<li class="h8-carte${c.faite ? ' faite' : ''}${c.retard ? ' retard' : ''}" data-id="${esc(c.id)}" data-genre="${esc(c.genre)}" data-glisse="${c.glissable ? '1' : '0'}"${c.bureau ? ` data-lien="${esc(c.bureau)}"` : ''}${c.mail ? ` data-mail="${esc(c.mail)}"` : ''} tabindex="0">`
    + `${coche}<div class="h8-texte">${point}<p class="h8-t">${pr}${esc(c.titre)}</p>${c.detail ? `<p class="h8-d">${esc(c.detail)}</p>` : ''}${c.prepare ? '<button class="h8-prep" data-prep>Préparé par Claude</button>' : ''}</div></li>`;
}

/** Une colonne d'un jour (ECR22) : en-tête (nom, nombre fait / prévu), cartes, « + Ajouter une carte » (ECR26). */
export function colonne(j) {
  const titre = j.quand ? `${maj(j.quand)} <span>${esc(j.nom)}</span>` : maj(esc(j.nom));
  return `<section class="h8-col${j.quand === 'aujourd’hui' ? ' auj' : ''}" data-jour="${esc(j.date)}" aria-label="${esc(maj(j.long))}">`
    + `<header class="h8-tete"><h2>${titre}</h2><p>${j.cochables ? `${j.faites} / ${j.cochables}` : ''}</p></header>`
    + `<ol class="h8-cartes">${j.cartes.map(carte).join('')}</ol>`
    + `<button class="h8-ajout" data-ajout>+ Ajouter une carte</button></section>`;
}

/** La planche des 8 jours et la bande « Archiver » (ECR25 : une seule zone, rien n'est supprimé). */
export function planche(d) {
  const manque = (d.manque || []).map((m) => `<p class="h8-manque">${esc(m.texte || m)}</p>`).join('');
  return `<div class="h8-page h8-huit"><header class="h8-haut"><h1>8 jours</h1><p>${esc(maj(d.date))}</p></header>${manque}`
    + `<div class="h8-planche" id="h8-planche">${(d.jours || []).map(colonne).join('')}</div>`
    + `<div class="h8-archive" id="h8-archive" aria-hidden="true">Lâcher ici pour archiver (rien n’est supprimé)</div></div>`;
}

/** Le Résumé (ECR21) : 5 genres × 4 périodes, « ? » quand une source manque ; accès aux onglets. */
export function resume(d) {
  const g = (d.resume && d.resume.genres) || [];
  const lignes = g.map((x) => `<tr><th scope="row">${esc(x.nom)}</th>${x.valeurs.map((v) => `<td${v == null ? ' class="inconnu" title="Source pas lue"' : ''}>${chiffre(v)}</td>`).join('')}</tr>`).join('');
  const t = d.tuiles || {};
  const tuiles = MENU.filter(([, , k]) => k).map(([v, nom, k]) => `<button class="h8-tuile" data-aller="${v}"><span class="n">${chiffre(t[k])}</span><span>${esc(nom)}</span></button>`).join('');
  const r = d.resume || {};
  const q = d.question ? `<button class="h8-question" data-aller="question">${esc(d.question.texte || d.question.titre || 'Une question t’attend')}</button>` : '';
  const manque = (d.manque || []).map((m) => `<p class="h8-manque">${esc(m.texte || m)}</p>`).join('');
  return `<div class="h8-page h8-resume"><header class="h8-haut"><h1>Résumé</h1><p>${esc(maj(d.date))}${r.prevues_jour ? ` · ${r.faites_jour} sur ${r.prevues_jour} fait${r.faites_jour > 1 ? 's' : ''} aujourd’hui` : ''}</p></header>${manque}${q}`
    + `<table class="h8-table"><thead><tr><th></th>${PERIODES.map((p) => `<th scope="col">${p}</th>`).join('')}</tr></thead><tbody>${lignes}</tbody></table>`
    + `<button class="h8-voir" data-aller="huit">Voir les 8 jours</button><div class="h8-tuiles">${tuiles}</div></div>`;
}

/** Le menu de gauche (ECR28) avec ses nombres. */
export function menu(d, actif) {
  const t = (d && d.tuiles) || {};
  return `<nav class="h8-menu" aria-label="Menu"><p class="h8-marque">Mon QG</p><button class="h8-plus" data-ajouter-pc>+ Ajouter</button>`
    + MENU.map(([v, nom, k]) => `<button data-aller="${v}"${v === actif ? ' aria-current="true"' : ''}><span>${esc(nom)}</span>${k && t[k] ? `<span class="n">${chiffre(t[k])}</span>` : ''}</button>`).join('') + '</nav>';
}

// ---------- Navigateur ----------
let o = null; // outils de jour.js
let donnees = null;
let sousVue = 'huit';
const $ = (s) => document.querySelector(s);
export const actif = () => typeof document !== 'undefined' && document.body.classList.contains('pc8');

/** Branché au démarrage par jour.js : vrai si l'ordinateur prend la version 8 jours. */
export function brancherPlanche(outils, app) {
  o = outils;
  // plan B : « ?accueil=v4 » garde l'ancien accueil ; navigateur piloté par les tests d'écrans des lots 2 à 8 : ancien accueil, sauf « ?pc8=1 » (tests/ecrans-8jours.mjs)
  const q = new URLSearchParams(location.search);
  const oui = surOrdinateur(app, window.innerWidth) && q.get('accueil') !== 'v4' && (!navigator.webdriver || q.get('pc8') === '1');
  document.body.classList.toggle('pc8', oui);
  if (!oui) return false;
  if (!$('#h8-nav')) { const n = document.createElement('div'); n.id = 'h8-nav'; document.body.prepend(n); }
  $('#h8-nav').addEventListener('click', clicMenu);
  $('#contenu').addEventListener('click', clicPlanche);
  $('#contenu').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.h8-carte')) ouvrir(e.target); });
  brancherGlisser($('#contenu'), { deposer, archiver });
  return true;
}

function dessinerMenu(vue) { const n = $('#h8-nav'); if (n) n.innerHTML = menu(donnees, vue); }

/** Appelé par charger() de jour.js : la vue « jour » devient le Résumé ou les 8 jours ; les autres vues gardent leur page. */
export async function chargerPlanche(vue) {
  if (!actif()) return false;
  if (vue !== 'jour' && vue !== 'resume' && vue !== 'huit') { dessinerMenu(vue === 'programme' ? 'programme' : vue); document.body.classList.remove('h8-plein'); return false; }
  if (vue === 'resume' || vue === 'huit') sousVue = vue;
  document.body.classList.add('h8-plein');
  if (!donnees) $('#contenu').innerHTML = '<div class="h8-page"><p class="h8-charge">Chargement…</p></div>';
  try { donnees = await o.api('&vue=huit'); } catch (e) { if (!donnees) $('#contenu').innerHTML = `<div class="h8-page"><p class="h8-manque">${esc(o.messageErreur ? o.messageErreur(e) : e.message)}</p></div>`; return true; }
  if (o.etat) o.etat.donnees = { ...(o.etat.donnees || {}), aujourdhui: donnees.aujourdhui, questions: donnees.questions };
  dessiner();
  return true;
}

function dessiner() {
  const p = $('#h8-planche'); const x = p ? p.scrollLeft : 0;
  $('#contenu').innerHTML = sousVue === 'resume' ? resume(donnees) : planche(donnees);
  if ($('#h8-planche')) $('#h8-planche').scrollLeft = x;
  dessinerMenu(sousVue);
}

function clicMenu(e) {
  if (e.target.closest('[data-ajouter-pc]')) { $('#ajouter') && $('#ajouter').click(); return; }
  const b = e.target.closest('[data-aller]'); if (!b) return;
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
  const aj = e.target.closest('[data-ajout]'); if (aj) { formAjout(aj.closest('.h8-col')); return; }
  const li = e.target.closest('.h8-carte'); if (!li) return;
  if (e.target.closest('[data-cocher]')) { cocher(li); return; }
  if (e.target.closest('[data-prep]')) { ouvrir(li); return; } // AGE14 : la préparation gardée d'une réunion avec d'autres invités
  if (li.dataset.genre === 'rdv') { if (li.dataset.lien) location.href = li.dataset.lien; return; } // C95 : le rendez-vous s'ouvre dans Outlook
  if (li.dataset.genre === 'mail' && li.dataset.mail && o.mail) { o.mail(li.dataset.mail); return; }
  ouvrir(li);
}

function ouvrir(li) {
  document.querySelectorAll('.h8-carte.choisie').forEach((x) => x.classList.remove('choisie'));
  li.classList.add('choisie');
  ouvrirFiche8(li.dataset.id, { api: o.api, action: o.action, mail: o.mail, toast: o.toast, dossier: (id) => import('./dossiers.js?v=5').then((m) => m.ouvrirDossier(id, null, o)).catch(() => o.toast('Le dossier ne s’ouvre pas : réessaie')), attente: () => import('./attente.js?v=3').then((m) => m.ouvrirAttente(li, o)).catch(() => o.toast('L’attente ne s’ouvre pas : réessaie')), apres: () => chargerPlanche('jour'), archiver: (id) => archiver(id) });
}

// ECR24 : cocher ne fait pas disparaître la carte : elle reste à sa place, cochée ; un 2e clic la remet à faire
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
  const r = await o.action(corps, null).finally(() => { delete li.dataset.envoi; });
  if (!r || r.ok === false) { li.classList.toggle('faite', faite); return; }
  li.dataset.glisse = faite ? '1' : '0'; // une carte faite ne se glisse pas
  majNombres();
}
function majNombres() {
  document.querySelectorAll('.h8-col').forEach((col) => {
    const c = col.querySelectorAll('.h8-carte:not([data-genre="rdv"])'), f = col.querySelectorAll('.h8-carte.faite:not([data-genre="rdv"])');
    const p = col.querySelector('.h8-tete p'); if (p) p.textContent = c.length ? `${f.length} / ${c.length}` : '';
  });
}

// ECR26 : « + Ajouter une carte » écrit au clavier ; sans date dite, la carte prend le jour de la colonne
function formAjout(col) {
  if (!col || col.querySelector('.h8-form')) return;
  const f = document.createElement('form'); f.className = 'h8-form';
  f.innerHTML = '<textarea rows="2" aria-label="Nouvelle carte" placeholder="Ce qu’il y a à faire…"></textarea><div><button type="submit" class="h8-ok">Ajouter</button><button type="button" class="h8-non" aria-label="Fermer">×</button></div>';
  col.querySelector('[data-ajout]').hidden = true;
  col.insertBefore(f, col.querySelector('[data-ajout]'));
  const ta = f.querySelector('textarea'); ta.focus();
  const fermer = () => { f.remove(); col.querySelector('[data-ajout]').hidden = false; };
  f.querySelector('.h8-non').onclick = fermer;
  ta.onkeydown = (e) => { if (e.key === 'Escape') fermer(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const texte = ta.value.trim(); if (!texte) return;
    ta.value = ''; fermer();
    const r = await o.action({ action: 'ajouter', texte, jour: col.dataset.jour, fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (r && r.ok !== false) chargerPlanche('jour');
  };
}

// TAC11, TAC12 : glisser vers un autre jour (nouvelle date) ou dans le jour (place à la main) ; ids = l'ordre affiché
async function deposer(li, col) {
  const ids = [...col.querySelectorAll('.h8-carte:not([data-genre="rdv"])')].map((x) => x.dataset.id);
  const r = await o.action({ action: 'glisser', id: li.dataset.id, jour: col.dataset.jour, ids }, null);
  if (r && r.ok && r.message) o.toast(r.message);
  if (!r || r.ok === false || r.message) chargerPlanche('jour'); else majNombres();
}
async function archiver(id) {
  const li = document.querySelector(`.h8-carte[data-id="${CSS.escape(id)}"]`); if (li) li.remove();
  fermerFiche8();
  const r = await o.action({ action: 'archiver', id }, null);
  if (!r || r.ok === false) { chargerPlanche('jour'); return; }
  majNombres();
  o.toast('Archivée', async () => { await o.action({ action: 'desarchiver', id }, null); chargerPlanche('jour'); });
}
