// Mon QG — C123 (14/12, audit du téléphone : docs/AUDIT-ECRANS-TELEPHONE-2026-12-14.md, P1, P2, C1 ; ECR22, ECR23, ECR24,
// ECR28, ECR31 à ECR33) : sur l'iPhone, une page par jour (aujourd'hui à J+7), glissée au doigt, avec les points en bas.
// Mêmes cartes et mêmes nombres que les 8 jours de l'ordinateur : la vue « huit » du cœur (api/_coeur/huitJours.js, aucune route
// nouvelle). Ordre fixe de chaque page : rendez-vous, en retard, à faire, faites repliées ; « + Ajouter une action » pleine largeur ;
// le coach après les boutons. Aujourd'hui seulement : « Encore N à faire, dont M en retard » et ses pastilles (C1), À savoir, la
// question du jour. Gestes (P2) : le rond coche (« Annuler », la carte reste : ECR24) ; toucher la carte ouvre sa fiche ; rester
// appuyé puis glisser change l'ordre dans le jour ; pendant ce glisser, tenir la carte au bord de l'écran = jour d'avant ou d'après.
// Aucun balayage de côté sur une carte (il change de jour). Écritures : actions du cœur (faite, annuler, relance_reponse, glisser),
// puis Notion par api/_cascade.js côté serveur. Rendu pur (tests sans navigateur) : pageJours, carteTel, sousLigneTel.
import { esc, ic, etoile, questionDuJour, alertesDe, luLeTexte, etatErreur } from './accueil.js?v=15';
import { ouvrirFiche } from './fiche.js?v=8';
import { ouvrirAjouter } from './ajouter.js?v=6';
import { ouvrirQuestion } from './question.js?v=5';
import { lienExterne } from './agenda.js?v=4'; import { appareil, uaNavigateur } from './appareil.js?v=1'; // F6 (ECR34, AGE3) : rendez-vous = Calendrier de l'iPhone

const pl = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const maj = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateTexte = (j) => { const d = new Date(j + 'T12:00:00Z'); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
const CHEV_G = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
const CHEV_D = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
export const CLE_JOURS = 'qg_tel_huit'; // la dernière vue lue, pour l'ouverture hors ligne (3 jours au plus)
export const TENIR_MS = 450, BORD_MS = 600, BORD_PX = 36;

/** « Aujourd’hui », « Demain », « Mercredi 16 » et la petite ligne au-dessus (date, ou « dans 3 jours »). */
export function nomsJour(j, i) {
  const grand = i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : maj(j.nom);
  const petit = i <= 1 ? dateTexte(j.date) : i < 7 ? `dans ${i} jours` : 'dans une semaine';
  return { grand, petit, long: i <= 1 ? `${grand}, ${dateTexte(j.date)}` : maj(dateTexte(j.date)) };
}

const SORTE = { relance: ['Relance', 'rel'], echeance: ['Échéance', 'ech'], mail: ['Réponse prête', 'mail'] };
/** La sous-ligne d'une carte (A1) : le retard d'abord, puis le mot du genre, puis le détail ; rien de coupé. */
export function sousLigneTel(c) {
  const b = [];
  if (c.retard > 0 && !c.faite) b.push(`<span class="r">En retard de ${c.retard} ${pl(c.retard, 'jour')}</span>`);
  if (SORTE[c.genre]) b.push(`<span class="mot ${SORTE[c.genre][1]}">${SORTE[c.genre][0]}</span>`);
  const d = c.retard > 0 || c.genre === 'mail' || c.detail === 'Date limite' ? '' : String(c.detail || '');
  if (d) b.push(esc(d));
  return b.join(' · ');
}

/** Une carte (tâche, relance, échéance, réponse prête) : rond de 44 px, titre 19 px en entier, sous-ligne 16 px. */
export function carteTel(c, jour) {
  const s = sousLigneTel(c);
  const etiquette = c.faite ? `Faite : ${c.titre}. Remettre à faire` : c.genre === 'relance' ? `Reçu : ${c.titre}` : c.genre === 'echeance' ? `Régler l’échéance : ${c.titre}` : `Cocher : ${c.titre}`;
  return `<li class="jt-carte ligne g-${esc(c.genre)}${c.faite ? ' faite' : ''}${c.retard > 0 && !c.faite ? ' retard' : ''}" data-id="${esc(c.id)}" data-genre="${esc(c.genre === 'mail' ? 'tache' : c.genre)}" data-sorte="${esc(c.genre)}" data-jour="${esc(jour)}" data-glisse="${c.glissable ? '1' : '0'}"${c.mail ? ` data-mail="${esc(c.mail)}"` : ''}>`
    + `<button class="jt-rond" data-cocher aria-label="${esc(etiquette)}" aria-pressed="${c.faite ? 'true' : 'false'}"><i aria-hidden="true"></i></button>`
    + `<span class="corps" role="button" tabindex="0"><span class="t">${c.priorite === 'haute' && !c.faite ? '<span class="prio" aria-label="Priorité haute">●</span> ' : ''}${esc(c.titre)}</span>${s ? `<span class="d">${s}</span>` : ''}</span></li>`;
}
const heureRdv = (c) => { if (!c.heure) return 'Journée'; const t = /^(\d{1,2} h(?: \d{2})?) · /.exec(String(c.titre || '')); if (t) return t[1]; const x = /(?:T|^)(\d{1,2}):(\d{2})/.exec(String(c.heure)); return x ? `${Number(x[1])} h${x[2] !== '00' ? ' ' + x[2] : ''}` : ''; }; // l'heure écrite par le serveur dans le titre fait foi
const titreRdv = (c) => String(c.titre || '').replace(/^\d{1,2} h( \d{2})? · /, '');
const ligneRdv = (c) => `<li class="jt-rdv"><button data-rdv${c.calendrier ? ` data-cal="${esc(c.calendrier)}"` : ''} aria-label="${esc(`Rendez-vous : ${titreRdv(c)}, ${heureRdv(c)}. Ouvrir dans Calendrier`)}"><span class="h">${esc(heureRdv(c))}</span><span><span class="t">${esc(titreRdv(c))}</span>${c.detail ? `<span class="d">${esc(c.detail)}</span>` : ''}</span></button></li>`;
const groupe = (cls, titre, n, corps) => `<div class="jt-groupe jt-g-${cls}"><h3>${esc(titre)} <span class="n">${n}</span></h3><ul class="jt-liste" aria-label="${esc(titre)}">${corps}</ul></div>`;

/** Le coach (une phrase, après les boutons) : par quoi commencer, d'après les cartes du jour ; rien d'inventé. */
export function phraseCoach(cartes) {
  const ouvertes = cartes.filter((c) => c.genre !== 'rdv' && !c.faite);
  if (!cartes.some((c) => c.genre !== 'rdv')) return 'Rien de prévu aujourd’hui : profite, ou ajoute une action.';
  if (!ouvertes.length) return 'Tout est fait pour aujourd’hui. Belle journée.';
  const r = ouvertes.find((c) => c.retard > 0);
  if (r) return `Commence par « ${r.titre} » : en retard de ${r.retard} ${pl(r.retard, 'jour')}.`;
  return ouvertes.length === 1 ? `Plus qu’une : « ${ouvertes[0].titre} ».` : `Commence par « ${ouvertes[0].titre} », puis les ${ouvertes.length - 1} autres.`;
}

/** La carte du jour (C1, ECR8 en plus sobre) : « Encore N à faire, dont M en retard » et les pastilles qui s'ouvrent. */
function resumeJour(d, j) {
  const reste = j.cochables - j.faites, r = (d.resume && d.resume.retard_jour) || 0, t = d.tuiles || {};
  const phrase = !j.cochables ? 'Rien à faire aujourd’hui.' : reste <= 0 ? `Tout est fait (${j.cochables}).` : `<b>Encore ${reste} à faire</b>${r ? `, dont ${r} en retard` : ''}.`;
  const p = [r ? `<button class="jt-pastille retard" data-vers-retard>${r} en retard</button>` : '',
    t.attends > 0 ? `<button class="jt-pastille" data-attends>${t.attends} j’attends</button>` : '',
    t.reponses > 0 ? `<button class="jt-pastille" data-reponses>${t.reponses} ${pl(t.reponses, 'réponse')} ${t.reponses > 1 ? 'prêtes' : 'prête'}</button>` : ''].join('');
  return `<div class="jt-resume${reste <= 0 && j.cochables ? ' fini' : ''}"><p>${phrase}</p>${p ? `<div class="jt-pastilles">${p}</div>` : ''}</div>`;
}

/** Une page (un jour). */
export function pageJour(d, j, i) {
  const n = nomsJour(j, i), cartes = j.cartes || [];
  const rdv = cartes.filter((c) => c.genre === 'rdv'), autres = cartes.filter((c) => c.genre !== 'rdv');
  const retard = autres.filter((c) => c.retard > 0 && !c.faite), afaire = autres.filter((c) => !(c.retard > 0) && !c.faite), faites = autres.filter((c) => c.faite);
  const alertes = i === 0 ? alertesDe(d) : [];
  let h = `<section class="jt-jour${i === 0 ? ' auj' : ''}" data-date="${esc(j.date)}" data-i="${i}" aria-label="${esc(n.long)}">`
    + `<header class="jt-tete"><button class="jt-fleche" data-aller="${i - 1}" aria-label="Jour d’avant"${i === 0 ? ' disabled' : ''}>${CHEV_G}</button>`
    + `<div class="jt-quand"><p class="jt-petit">${esc(n.petit)}</p><h2>${i === 0 ? etoile() : ''}<span>${esc(n.grand)}</span></h2></div>`
    + `<button class="jt-fleche" data-aller="${i + 1}" aria-label="Jour d’après"${i === 7 ? ' disabled' : ''}>${CHEV_D}</button></header>`;
  if (j.cochables) h += `<div class="jt-avance"><span>${j.faites} fait${j.faites > 1 ? 's' : ''} sur ${j.cochables}</span><span class="jt-barre" aria-hidden="true"><i style="width:${Math.round(100 * j.faites / j.cochables)}%"></i></span></div>`;
  if (i === 0) h += resumeJour(d, j) + (alertes.length ? `<button class="jt-asavoir" data-alertes>${ic('alerte')}<span>À savoir (${alertes.length})</span></button>` : '');
  if (rdv.length) h += groupe('rdv', 'Rendez-vous', rdv.length, rdv.map(ligneRdv).join(''));
  if (retard.length) h += groupe('retard', 'En retard', retard.length, retard.map((c) => carteTel(c, j.date)).join(''));
  if (afaire.length) h += groupe('afaire', i === 0 ? 'À faire aujourd’hui' : 'À faire', afaire.length, afaire.map((c) => carteTel(c, j.date)).join(''));
  if (!autres.length && !rdv.length) h += '<p class="jt-vide">Rien de prévu ce jour-là.</p>';
  if (faites.length) h += `<button class="jt-faites" data-faites aria-expanded="false">✓ ${faites.length} déjà ${faites.length > 1 ? 'faites' : 'faite'} · voir</button><ul class="jt-liste jt-faites-liste" aria-label="Faites" hidden>${faites.map((c) => carteTel(c, j.date)).join('')}</ul>`;
  if (i === 0 && (d.questions || [])[0]) h += `<div class="jt-question">${questionDuJour(d.questions[0])}</div>`;
  h += `<button class="jt-ajout" data-ajout>${ic('plus')}<span>Ajouter une action${i === 0 ? '' : ' ce jour-là'}</span></button>`;
  if (i === 0) h += `<p class="jt-coach">${esc(phraseCoach(cartes))}</p>`;
  return h + '</section>';
}

/** Les 8 pages, les points (ECR32) et la bande « Hors ligne ». */
export function pageJours(d, { page = 0, luLe = null } = {}) {
  const jours = (d && d.jours) || [];
  const manque = ((d && d.manque) || []).filter((m) => m && m.source === 'D4').map((m) => `<p class="jt-manque">${esc(m.texte || m)}</p>`).join(''); // agenda pas lu : dit en clair (DON1)
  return `<div class="a4 jt${luLe ? ' vue-gardee' : ''}" data-aujourdhui="${esc((d && d.aujourdhui) || '')}">`
    + `<div class="horsligne" role="status">${ic('nuage')}<span class="hl-hors">${luLe ? `Hors ligne · ${esc(luLeTexte(luLe))}. Tes gestes partiront au retour du réseau.` : 'Hors ligne : tes gestes partiront au retour du réseau.'}</span>${luLe ? `<span class="hl-maj">${esc(luLeTexte(luLe))} · mise à jour…</span>` : ''}</div>${manque}`
    + `<div class="jt-jours" id="jt-jours" aria-label="Les 8 jours">${jours.map((j, i) => pageJour(d, j, i)).join('')}</div>`
    + `<nav class="jt-points" aria-label="Choisir un jour">${jours.map((j, i) => `<button data-aller="${i}" aria-label="${esc(nomsJour(j, i).long)}"${i === page ? ' aria-current="true"' : ''}><i></i></button>`).join('')}</nav>`
    + '<div class="annonce" role="status" aria-live="polite"></div></div>';
}
export const squeletteJours = () => '<div class="a4 jt charge" aria-busy="true" aria-label="Chargement"><div class="jt-jours"><section class="jt-jour"><header class="jt-tete"><span></span><div class="jt-quand"><span class="sq" style="width:150px;height:19px"></span><h2><span class="sq" style="width:200px;height:34px"></span></h2></div></header>'
  + `<div class="jt-groupe"><ul class="jt-liste">${[210, 170, 230].map((w) => `<li class="jt-carte"><span class="jt-rond"><i></i></span><span class="corps"><span class="sq" style="width:${w}px;height:22px"></span></span></li>`).join('')}</ul></div></section></div></div>`;

// ---------- Navigateur ----------
let o = null, donnees = null, page = 0, lectures = 0;
const $ = (s) => document.querySelector(s);
export const estTel = () => typeof document !== 'undefined' && !!document.body && document.body.classList.contains('tel');
const NOMS = { jour: 'Jours', attends: 'J’attends', projets: 'Dossiers', plus: 'Plus' };

/**
 * Au démarrage (jour.js), après brancherPlanche : pas l'ordinateur (body.pc8), pas le plan B « ?accueil=v4 », et pas un navigateur
 * piloté par les anciens tests d'écrans (sauf « ?tel=1 », tests/ecrans-tel-jours.mjs) → body.tel. Toute la nouvelle forme du
 * téléphone est rangée sous body.tel (public/tel.css) : l'ordinateur ne change pas d'un pixel.
 */
export function brancherTel(outils) {
  o = outils;
  const q = new URLSearchParams(location.search);
  const oui = !document.body.classList.contains('pc8') && q.get('accueil') !== 'v4' && (!navigator.webdriver || q.get('tel') === '1');
  document.body.classList.toggle('tel', oui);
  const c = $('#contenu'); if (!oui || !c || typeof MutationObserver === 'undefined') return;
  // B2 : une page ouverte par-dessus (Idées, Agenda, Réglages, Réponses prêtes, Tout voir…) : « ‹ Nom de l'onglet d'avant » en texte, 44 px
  const nommer = () => c.querySelectorAll('.nav .retour4:not(.ft-retour)').forEach((b) => { const nom = NOMS[o.etat.telDe] || 'Jours'; b.className = 'ft-retour retour4'; b.textContent = `‹ ${nom}`; b.setAttribute('aria-label', `Retour à ${nom}`); });
  // F1 : l'onglet allumé = celui d'où l'on vient (Plus pour Tout voir, Idées, Agenda, Un jour…)
  const allumer = () => { const t = NOMS[o.etat.telDe] ? o.etat.telDe : 'jour'; document.querySelectorAll('#onglets button').forEach((b) => { const v = String(b.dataset.vue === t); if (b.getAttribute('aria-current') !== v) b.setAttribute('aria-current', v); }); };
  new MutationObserver(() => { nommer(); allumer(); }).observe(c, { childList: true, subtree: true });
}
const garder = (d) => { try { localStorage.setItem(CLE_JOURS, JSON.stringify({ lu: new Date().toISOString(), d })); } catch { /* plein */ } };
function gardee() { try { const v = JSON.parse(localStorage.getItem(CLE_JOURS) || 'null'); return v && v.d && Date.now() - Date.parse(v.lu) < 3 * 864e5 ? v : null; } catch { return null; } }
const affichee = () => !!$('#contenu .a4.jt:not(.charge) .jt-jours');
const occupe = () => !!document.querySelector('.jt-carte.levee, #contenu :is(input, textarea):focus, .fiche4.page') || (document.querySelector('#feuille') && !document.querySelector('#feuille').hidden);

/** Appelé par charger() de jour.js (vue « jour », téléphone) : lit la vue « huit », dessine les 8 pages. */
export async function chargerJours(outils, { garderPage = true } = {}) {
  o = outils;
  const n = ++lectures;
  if (!affichee()) $('#contenu').innerHTML = squeletteJours();
  let d;
  try { d = await o.api('&vue=huit'); } catch (e) {
    if (n !== lectures || e.message === 'connexion' || o.etat.vue !== 'jour') return;
    if (affichee()) { o.toast(o.messageErreur(e)); return; } // la page déjà là reste, rien n'est effacé
    const v = gardee();
    if (v) { dessiner(v.d, v.lu); return; }
    $('#contenu').innerHTML = etatErreur(o.messageErreur(e));
    $('#contenu [data-reessayer]')?.addEventListener('click', () => chargerJours(o));
    return;
  }
  if (n !== lectures || o.etat.vue !== 'jour' || !$('#contenu')) return;
  garder(d);
  const attendre = () => { if (n !== lectures || o.etat.vue !== 'jour') return; if (affichee() && occupe()) { setTimeout(attendre, 800); return; } dessiner(d, null, garderPage); };
  attendre();
}

function dessiner(d, luLe = null, garderPage = true) {
  donnees = d;
  if (o.etat) o.etat.donnees = { ...(o.etat.donnees || {}), aujourdhui: d.aujourdhui, questions: d.questions, questions_en_attente: d.questions_en_attente, manque: d.manque, alertes_robots: d.alertes_robots, lignes: [] };
  const vieux = $('#jt-jours'), x = vieux ? vieux.scrollLeft : 0;
  const hauts = vieux ? [...vieux.querySelectorAll('.jt-jour')].map((s) => s.scrollTop) : [];
  if (!garderPage) page = 0;
  $('#contenu').innerHTML = pageJours(d, { page, luLe });
  $('#titre').textContent = 'Aujourd’hui';
  const p = $('#jt-jours');
  p.querySelectorAll('.jt-jour').forEach((s, i) => { if (hauts[i]) s.scrollTop = hauts[i]; });
  p.scrollLeft = vieux && garderPage ? x : page * p.clientWidth;
  p.addEventListener('scroll', suivre, { passive: true });
  brancher($('#contenu .a4.jt'));
}
function suivre() {
  const p = $('#jt-jours'); if (!p || !p.clientWidth) return;
  const i = Math.round(p.scrollLeft / p.clientWidth);
  if (i === page) return;
  page = i;
  document.querySelectorAll('.jt-points button').forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
  const s = p.querySelectorAll('.jt-jour')[i], a = $('#contenu .a4.jt .annonce');
  if (s && a) { a.textContent = ''; setTimeout(() => { a.textContent = s.getAttribute('aria-label'); }, 30); }
}
const doucement = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('reduit') ? 'auto' : 'smooth';
export function allerA(i) {
  const p = $('#jt-jours'); if (!p) return;
  i = Math.max(0, Math.min(p.querySelectorAll('.jt-jour').length - 1, i));
  p.scrollTo({ left: i * p.clientWidth, behavior: doucement() });
}
const recharger = () => (o && o.etat.vue === 'jour' ? chargerJours(o) : o && o.charger());

// les nombres du jour suivent les gestes sans relire (« 1 fait sur 6 », la barre, « Encore N à faire »)
function majNombres(s) {
  if (!s) return;
  const c = s.querySelectorAll('.jt-carte[data-id]'), f = s.querySelectorAll('.jt-carte.faite[data-id]');
  const a = s.querySelector('.jt-avance span'); if (a) a.textContent = `${f.length} fait${f.length > 1 ? 's' : ''} sur ${c.length}`;
  const b = s.querySelector('.jt-barre i'); if (b) b.style.width = `${c.length ? Math.round(100 * f.length / c.length) : 0}%`;
  const r = s.querySelector('.jt-resume p b'); if (r) r.textContent = `Encore ${c.length - f.length} à faire`;
  return c.length - f.length;
}
function basculer(li, faite) {
  li.classList.toggle('faite', faite);
  const b = li.querySelector('[data-cocher]'); if (b) b.setAttribute('aria-pressed', String(faite));
}

/** Le rond : Fait (tâche, réponse prête) ou Reçu / Réglée (relance, échéance : envoyé après « Annuler », M7). */
export async function cocher(li) {
  if (!li || li.dataset.envoi) return;
  const id = li.dataset.id, genre = li.dataset.genre, faite = li.classList.contains('faite'), s = li.closest('.jt-jour');
  if (genre !== 'tache') {
    if (faite) { o.toast('Déjà reçue : c’est fait'); return; } // C97 : une relance ou une échéance réglée ne se décoche pas
    li.dataset.envoi = '1'; basculer(li, true); majNombres(s); o.reveillerSon?.(); o.sonFait?.();
    const corps = { action: 'relance_reponse', id };
    let annule = false;
    const t = setTimeout(async () => { if (annule) return; o.oublierEnvoi?.(id); const r = await o.action(corps, null); delete li.dataset.envoi; if (!r || r.ok === false) recharger(); }, o.DUREE_ANNULER + 300);
    o.garderEnvoi?.(id, corps, t); // appli quittée pendant le bandeau : part aussitôt (partirEnAttente de jour.js)
    o.toast(genre === 'echeance' ? 'Échéance réglée.' : 'Reçu : attente fermée.', () => { annule = true; clearTimeout(t); o.oublierEnvoi?.(id); delete li.dataset.envoi; basculer(li, false); majNombres(s); o.toast('Remis'); });
    return;
  }
  li.dataset.envoi = '1'; basculer(li, !faite);
  if (!faite) o.reveillerSon?.();
  const reste = majNombres(s);
  const r = await o.action({ action: faite ? 'annuler' : 'faite', id }, null);
  delete li.dataset.envoi;
  if (!r || r.ok === false) { basculer(li, faite); majNombres(s); return; }
  if (faite) { o.toast(r.horsligne ? 'Remis à faire. Pas de réseau : partira à son retour.' : 'Remis à faire'); return; }
  if (!r.horsligne) o.sonFait?.();
  let annule = false;
  const auj = s && s.classList.contains('auj');
  o.toast(r.horsligne ? 'Fait. Pas de réseau : partira à son retour.' : auj && reste === 0 ? 'Tout est fait. Bravo.' : 'Fait', async () => {
    annule = true; basculer(li, false); majNombres(s);
    const r2 = await o.action({ action: 'annuler', id }, 'Remis');
    if (!r2 || r2.ok === false) recharger();
  });
  o.raisonsApres?.(r, id, 'tache', { apres: o.DUREE_ANNULER, annule: () => annule });
}

/** Toucher une carte : sa fiche (tâche : la fiche pleine page, F2 ; relance, échéance : leur fiche d'attente). */
function ouvrir(li) {
  const s = li.closest('.jt-jour'), nom = s ? (s.querySelector('.jt-quand h2 span') || {}).textContent : '';
  if (li.dataset.genre === 'tache') ouvrirFiche(li, { ...o, cocherTel: () => cocher(li), retourNom: nom || 'Aujourd’hui' });
  else o.ouvrirAttente(li);
}

function brancher(racine) {
  if (!racine) return;
  racine.addEventListener('click', (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (racine.dataset.vientDeGlisser) { e.preventDefault(); return; }
    const al = t.closest('[data-aller]'); if (al) { allerA(Number(al.dataset.aller)); return; }
    if (t.closest('[data-cocher]')) { cocher(t.closest('.jt-carte')); return; }
    const rdv = t.closest('[data-rdv]'); if (rdv) { const l = appareil(uaNavigateur()) === 'iphone' ? lienExterne({ calendrier: rdv.dataset.cal || null }) : null; if (l) location.href = l.href; else { window.scrollTo(0, 0); o.charger('rdv'); } return; } // ECR34 : iPhone = Calendrier tout de suite ; ailleurs la page Agenda
    if (t.closest('[data-ajout]')) { const s = t.closest('.jt-jour'); ouvrirAjouter(o, { jour: s && s.dataset.i !== '0' ? s.dataset.date : null }); return; }
    if (t.closest('[data-attends]')) { o.charger('attends'); return; }
    if (t.closest('[data-reponses]')) { o.charger('reponses'); return; }
    if (t.closest('[data-alertes]')) { o.etat.asavoirDe = { source: 'huit', extra: '' }; o.charger('asavoir'); return; }
    if (t.closest('[data-vers-retard]')) { const g = racine.querySelector('.jt-jour.auj .jt-groupe.jt-g-retard'); if (g) g.scrollIntoView({ behavior: doucement(), block: 'start' }); return; }
    const fx = t.closest('[data-faites]'); if (fx) { const l = fx.nextElementSibling, vu = l.hidden; l.hidden = !vu; fx.setAttribute('aria-expanded', String(vu)); return; }
    if (t.closest('[data-ouvrir-q]')) { ouvrirQuestion(o.etat.donnees, t.closest('[data-ouvrir-q]'), o); return; }
    const ch = t.closest('.question [data-choix]');
    if (ch) { const q = ch.closest('.question'); if (q.classList.contains('partie')) return; q.classList.add('partie'); o.action({ action: 'repondre', id: q.dataset.q, choix: ch.dataset.choix }).then(recharger); return; }
    const li = t.closest('.jt-carte[data-id]'); if (li && t.closest('.corps')) ouvrir(li);
  });
  racine.addEventListener('keydown', (e) => { const c = e.target.closest && e.target.closest('.jt-carte .corps'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ouvrir(c.closest('.jt-carte')); } });
  brancherGlisser(racine);
}

// P2 : rester appuyé 450 ms puis glisser = changer l'ordre dans le jour (ECR23, TAC12) ; tenir la carte 0,6 s au bord gauche ou
// droit = la poser le jour d'avant ou d'après (comme les icônes de l'écran d'accueil de l'iPhone). Doublé par la fiche (Demain,
// Déplacer à…) : WCAG 2.5.7.
function brancherGlisser(racine) {
  let g = null;
  const finir = () => { if (!g) return; clearTimeout(g.t); clearTimeout(g.bord); g.li && g.li.classList.remove('levee'); racine.classList.remove('bord-g', 'bord-d'); const x = g; g = null; return x; };
  racine.addEventListener('pointerdown', (e) => {
    const li = e.target.closest('.jt-carte[data-id]');
    if (!li || e.target.closest('button') || e.button > 0 || li.classList.contains('faite') || li.dataset.glisse !== '1') return;
    g = { li, x0: e.clientX, y0: e.clientY, tenue: false, avant: [...li.parentElement.children].map((x) => x.dataset.id).join(',') };
    g.t = setTimeout(() => { if (!g) return; g.tenue = true; li.classList.add('levee'); if (navigator.vibrate) navigator.vibrate(10); }, TENIR_MS);
  });
  racine.addEventListener('pointermove', (e) => {
    if (!g) return;
    if (!g.tenue) { if (Math.abs(e.clientX - g.x0) > 8 || Math.abs(e.clientY - g.y0) > 8) finir(); return; }
    const liste = g.li.parentElement;
    const autre = [...liste.children].find((x) => { if (x === g.li) return false; const r = x.getBoundingClientRect(); return e.clientY > r.top && e.clientY < r.bottom; });
    if (autre) { const r = autre.getBoundingClientRect(); liste.insertBefore(g.li, e.clientY < r.top + r.height / 2 ? autre : autre.nextSibling); }
    const sens = e.clientX < BORD_PX ? -1 : e.clientX > innerWidth - BORD_PX ? 1 : 0;
    if (sens !== (g.sens || 0)) {
      clearTimeout(g.bord); g.sens = sens;
      racine.classList.toggle('bord-g', sens < 0); racine.classList.toggle('bord-d', sens > 0);
      if (sens) g.bord = setTimeout(() => changerDeJour(sens), BORD_MS);
    }
  });
  const fin = async () => {
    const x = finir(); if (!x || !x.tenue) return;
    racine.dataset.vientDeGlisser = '1'; setTimeout(() => { delete racine.dataset.vientDeGlisser; }, 60);
    if (x.parti) return;
    const ordre = [...x.li.parentElement.children].map((y) => y.dataset.id).join(',');
    if (ordre === x.avant) return;
    const s = x.li.closest('.jt-jour'), ids = [...s.querySelectorAll('.jt-carte[data-id]')].map((y) => y.dataset.id);
    const r = await o.action({ action: 'glisser', id: x.li.dataset.id, jour: s.dataset.date, ids }, null); // TAC12 : toutes les places du jour, ordre affiché
    if (!r || r.ok === false) recharger();
  };
  const changerDeJour = async (sens) => {
    if (!g || !g.tenue) return;
    const s = g.li.closest('.jt-jour'), i = Number(s.dataset.i) + sens, cible = racine.querySelectorAll('.jt-jour')[i];
    if (!cible) return;
    const li = g.li, jourAvant = s.dataset.date; g.parti = true; const x = finir(); racine.dataset.vientDeGlisser = '1'; setTimeout(() => { delete racine.dataset.vientDeGlisser; }, 60);
    li.classList.add('partie');
    const r = await o.action({ action: 'glisser', id: li.dataset.id, jour: cible.dataset.date }, null);
    if (!r || r.ok === false) { li.classList.remove('partie'); return; }
    page = i; allerA(i);
    o.toast(r.message || 'Déplacée', async () => { const avant = r.avant; await o.action(li.dataset.genre === 'tache' ? { action: 'deplacer', id: li.dataset.id, date: avant } : { action: 'relance_reporter', id: li.dataset.id, date: avant || jourAvant }, 'Remis'); recharger(); });
    recharger();
    return x;
  };
  racine.addEventListener('pointerup', fin);
  racine.addEventListener('pointercancel', () => { const x = g; if (x && x.tenue) fin(); else finir(); });
  racine.addEventListener('touchmove', (e) => { if (g && g.tenue) e.preventDefault(); }, { passive: false });
  racine.addEventListener('contextmenu', (e) => { if (e.target.closest('.jt-carte')) e.preventDefault(); });
}
