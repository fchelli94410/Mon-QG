// Mon QG — C124 (14/12) : sur l'iPhone, la page des jours comme le tableau Trello de Franck (« là c'est exactement comme cela et il
// faut qu'on puisse déplacer les cartes d'un jour à l'autre ») ; remplace la présentation C123 (groupes Rendez-vous / En retard /
// À faire). Chaque jour (aujourd'hui à J+7) = un panneau gris clair arrondi, les voisins dépassent de quelques pixels ; en-tête
// « vendredi 17 » à gauche, nombre de cartes et « ··· » à droite ; cartes blanches (rond, titre 20 px en entier, petite étiquette :
// heure d'un rendez-vous, retard, relance) ; « + Ajouter une carte » en bas ; les points sous le panneau ; défilement page par page.
// Mêmes cartes et même ordre que les 8 jours de l'ordinateur : la vue « huit » du cœur (api/_coeur/huitJours.js, aucune route).
// Gestes : le rond coche (« Annuler », la carte reste : ECR24) ; toucher la carte ouvre sa fiche (Demain, Déplacer à… : plan B,
// WCAG 2.5.7) ; appui long 300 ms = la carte se soulève et suit le doigt : posée plus haut ou plus bas = nouvel ordre ; amenée au
// bord gauche ou droit = le jour d'avant ou d'après s'affiche et elle s'y pose où l'on lâche. Écritures : actions du cœur (faite,
// annuler, relance_reponse, glisser { id, jour, ids }), puis Notion par api/_cascade.js côté serveur.
// Rendu pur (tests sans navigateur) : pageJours, pageJour, carteTel, sousLigneTel.
import { esc, ic, QUESTIONS_A_L_ECRAN, luLeTexte, etatErreur, bandeauPannes } from './accueil.js?v=17'; import { garder, gardee, lireJours } from './jours-gardes.js?v=2'; import { accorderListe, carteSous, ecarter, sobre } from './glisse-doux.js?v=1'; // C152, C165
import { ouvrirFiche } from './fiche.js?v=10';
import { ouvrirAjouter, fuseauAppareil, texteRange } from './ajouter.js?v=8';
import { ouvrirQuestion } from './question.js?v=6';
import { cartesDuCompteur, estMail, ouvrirCompteur, rafraichirCompteur } from './compteur.js?v=1'; // C144 : un compteur touché ouvre sa liste
export { estMail };
import { lienExterne } from './agenda.js?v=5'; import { appareil, uaNavigateur } from './appareil.js?v=1'; // F6 (ECR34, AGE3) : rendez-vous = Calendrier de l'iPhone

const pl = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const maj = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateTexte = (j) => { const d = new Date(j + 'T12:00:00Z'); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
const jourCourt = (j) => { const d = new Date(j + 'T12:00:00Z'); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()}`; }; // « vendredi 17 », comme Trello
export const TENIR_MS = 300, BORD_PX = 48; // C133 : plus d'attente au bord, les jours défilent en continu

/** « Aujourd’hui », « Demain », « Mercredi 16 » (retour de la fiche) et la petite ligne (date, ou « dans 3 jours »). */
export function nomsJour(j, i) {
  const grand = i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : maj(j.nom);
  const petit = i <= 1 ? dateTexte(j.date) : i < 7 ? `dans ${i} jours` : 'dans une semaine';
  return { grand, petit, long: i <= 1 ? `${grand}, ${dateTexte(j.date)}` : maj(dateTexte(j.date)) };
}

// C136 (utilisateur, 14/12 : « la nature de chaque action : tâche, mail, relance, échéance… j'ai oublié agenda aussi ») : chaque carte dit ce qu'elle est
const SORTE = { tache: ['Tâche', 'tac'], relance: ['Relance', 'rel'], echeance: ['Échéance', 'ech'], mail: ['Mail', 'mail'] };
/** Les étiquettes d'une carte : le retard d'abord (couleur douce), puis le genre, puis le détail ; rien de coupé. */
export function sousLigneTel(c) {
  const b = [];
  if (c.retard > 0 && !c.faite) b.push(`<span class="jt-et r">En retard de ${c.retard} ${pl(c.retard, 'jour')}</span>`);
  if (SORTE[c.genre]) b.push(`<span class="jt-et ${SORTE[c.genre][1]}">${SORTE[c.genre][0]}</span>`);
  const d = c.retard > 0 || c.genre === 'mail' || c.detail === 'Date limite' ? '' : String(c.detail || '');
  if (d) b.push(`<span class="jt-det">${esc(d)}</span>`);
  return b.join(' ');
}

const heureRdv = (c) => { if (!c.heure) return 'Journée'; const t = /^(\d{1,2} h(?: \d{2})?) · /.exec(String(c.titre || '')); if (t) return t[1]; const x = /(?:T|^)(\d{1,2}):(\d{2})/.exec(String(c.heure)); return x ? `${Number(x[1])} h${x[2] !== '00' ? ' ' + x[2] : ''}` : ''; }; // l'heure écrite par le serveur dans le titre fait foi
const titreRdv = (c) => String(c.titre || '').replace(/^\d{1,2} h( \d{2})? · /, '');

/** Une carte : tâche, relance, échéance, réponse prête (rond de 44 px) ou rendez-vous (heure en étiquette, ouvre Calendrier). */
export function carteTel(c, jour) {
  if (c.genre === 'rdv') {
    return `<li class="jt-carte g-rdv" data-sorte="rdv" data-rdvid="${esc(c.id)}" data-genre="rdv" data-glisse="${c.glissable ? '1' : '0'}"><span class="jt-rond jt-cal" aria-hidden="true">${ic('agenda')}</span>`
      + `<button class="corps" data-rdv${c.calendrier ? ` data-cal="${esc(c.calendrier)}"` : ''} aria-label="${esc(`Rendez-vous : ${titreRdv(c)}, ${heureRdv(c)}. Ouvrir dans Calendrier`)}"><span class="t">${esc(titreRdv(c))}</span><span class="d"><span class="jt-et h">${esc(heureRdv(c))}</span><span class="jt-et rdv">Rendez-vous</span>${c.detail ? ` <span class="jt-det">${esc(c.detail)}</span>` : ''}</span></button></li>`;
  }
  const s = sousLigneTel(c);
  const etiquette = c.faite ? `Faite : ${c.titre}. Remettre à faire` : c.genre === 'relance' ? `Reçu : ${c.titre}` : c.genre === 'echeance' ? `Régler l’échéance : ${c.titre}` : `Cocher : ${c.titre}`;
  return `<li class="jt-carte g-${esc(c.genre)}${c.faite ? ' faite' : ''}${c.retard > 0 && !c.faite ? ' retard' : ''}" data-id="${esc(c.id)}" data-genre="${esc(c.genre === 'mail' ? 'tache' : c.genre)}" data-sorte="${esc(c.genre)}" data-jour="${esc(jour)}" data-glisse="${c.glissable ? '1' : '0'}"${c.mail ? ` data-mail="${esc(c.mail)}"` : ''}>`
    + `<button class="jt-rond" data-cocher aria-label="${esc(etiquette)}" aria-pressed="${c.faite ? 'true' : 'false'}"><i aria-hidden="true"></i></button>`
    + `<span class="corps" role="button" tabindex="0"><span class="t">${c.priorite === 'haute' && !c.faite ? '<span class="prio" aria-label="Priorité haute">●</span> ' : ''}${esc(c.titre)}</span>${s ? `<span class="d">${s}</span>` : ''}</span></li>`;
}

/** Une phrase de coach (gardée pour la voix et les tests ; la page de C124 ne l'affiche plus : pas sur le modèle de Franck). */
export function phraseCoach(cartes) {
  const ouvertes = cartes.filter((c) => c.genre !== 'rdv' && !c.faite);
  if (!cartes.some((c) => c.genre !== 'rdv')) return 'Rien de prévu aujourd’hui : profite, ou ajoute une action.';
  if (!ouvertes.length) return 'Tout est fait pour aujourd’hui. Belle journée.';
  const r = ouvertes.find((c) => c.retard > 0);
  if (r) return `Commence par « ${r.titre} » : en retard de ${r.retard} ${pl(r.retard, 'jour')}.`;
  return ouvertes.length === 1 ? `Plus qu’une : « ${ouvertes[0].titre} ».` : `Commence par « ${ouvertes[0].titre} », puis les ${ouvertes.length - 1} autres.`;
}

/** La ligne courte sous l'en-tête (relecture C124, M3 : un seul nombre, celui des cartes, est dans l'en-tête) :
 * « Aujourd’hui · 2 en retard » ou « Aujourd’hui », « Demain », « Dans 3 jours ». */
const sousAuj = (r) => (r ? `Aujourd’hui · ${r} en retard` : 'Aujourd’hui');
function ligneSous(j, i) {
  if (i === 1) return 'Demain';
  if (i > 1) return i < 7 ? `Dans ${i} jours` : 'Dans une semaine';
  return sousAuj((j.cartes || []).filter((c) => c.genre !== 'rdv' && c.retard > 0 && !c.faite && !estMail(c)).length); // C144 : les mails ne sont pas dans la colonne (« 42 en retard » pour 36 cartes)
}

/** Relecture 4 (F2) : le coach d'aujourd'hui, une seule ligne ; rien s'il redit la 1re carte à faire (elle est déjà en haut). */
export function coachTel(cartes) {
  const ph = phraseCoach(cartes), prem = cartes.find((c) => c.genre !== 'rdv' && !c.faite);
  return prem && ph.includes(`« ${prem.titre} »`) ? '' : `<p class="jt-coach">${esc(ph)}</p>`;
}
/** Une ligne trop longue est coupée à la fin de sa 1re phrase (jamais « … » au milieu d'un mot) ; encore trop longue : cachée. */
export function ajusterCoach(p) {
  if (!p) return;
  const tout = p.dataset.phrase || (p.dataset.phrase = p.textContent);
  p.hidden = false; p.textContent = tout;
  if (p.scrollWidth <= p.clientWidth + 1) return;
  const court = tout.split(/(?<=[.!?])\s|\s:\s/)[0].replace(/[\s,;]+$/, '').replace(/([^.!?])$/, '$1.');
  p.textContent = court;
  if (court === tout || p.scrollWidth > p.clientWidth + 1) p.hidden = true;
}

/** Un panneau (un jour). */
/** C128 : la question du jour et « À savoir » en petits boutons sous les cartes (la question s'ouvre en page, avec Oui / Non). */
function infosDuJour(d, i, alertes) {
  const q = i === 0 && QUESTIONS_A_L_ECRAN ? (d.questions || [])[0] : null, nq = q ? Math.max(1, Number(d.questions_en_attente) || (d.questions || []).length) : 0;
  const b = (q ? `<button class="jt-info" data-ouvrir-q data-q="${esc(q.id)}">${ic('alerte')}<span>${nq} ${nq > 1 ? 'questions' : 'question'}</span></button>` : '')
    + (alertes.length ? `<button class="jt-info" data-alertes>${ic('alerte')}<span>À savoir (${alertes.length})</span></button>` : '');
  return b ? `<div class="jt-infos">${b}</div>` : '';
}
/** C140 (utilisateur, 14/12 : « on ne peut pas écrire directement dans la colonne… comme Trello ») : « + Ajouter une carte » ouvre
 *  un champ dans la colonne ; Entrée ajoute la carte à ce jour (même action « ajouter » que la page Ajouter) et le champ reste
 *  ouvert pour la suivante ; ✕, ou un champ vide quitté, le referme. Le menu « ··· » garde la page Ajouter (micro). */
function ouvrirSaisie(s) {
  if (!s) return;
  const b = s.querySelector('.jt-ajout'), ul = s.querySelector('.jt-liste');
  let f = s.querySelector('.jt-saisie');
  if (!f) {
    f = document.createElement('form'); f.className = 'jt-saisie';
    f.innerHTML = '<textarea rows="2" enterkeyhint="done" placeholder="Saisir un titre pour cette carte…" aria-label="Nouvelle carte"></textarea>'
      + '<div class="jt-saisie-b"><button type="submit" class="jt-saisie-ok">Ajouter une carte</button><button type="button" class="jt-saisie-x" aria-label="Fermer sans ajouter">✕</button></div>';
    b.before(f);
    const champ = f.querySelector('textarea');
    const fermer = () => { f.remove(); b.hidden = false; recharger(); };
    const envoyer = async () => {
      const texte = champ.value.trim(); if (!texte) { champ.focus(); return; }
      champ.value = '';
      const li = document.createElement('li'); li.className = 'jt-carte g-tache envoi';
      li.innerHTML = `<span class="jt-rond" aria-hidden="true"><i></i></span><span class="corps"><span class="t">${esc(texte)}</span></span>`;
      ul.appendChild(li); li.scrollIntoView({ block: 'nearest' }); champ.focus();
      const corps = { action: 'ajouter', texte, fuseau: fuseauAppareil(), ...(s.dataset.i !== '0' ? { jour: s.dataset.date } : {}) };
      if (!navigator.onLine && o.mettreEnFile && o.mettreEnFile(corps)) { o.toast('Pas de réseau : je l’ajouterai dès le retour du réseau'); return; }
      const x = await o.action(corps, null);
      if (!x || x.ok === false) { li.remove(); champ.value = champ.value || texte; return; }
      li.classList.remove('envoi');
      const y = Array.isArray(x.range) ? x.range[0] : null;
      if (!y || y.genre !== 'tache' || (y.date && y.date !== s.dataset.date)) { li.remove(); o.toast(texteRange(x)); } // rangé ailleurs (idée, autre jour…) : on dit où
    };
    f.onsubmit = (e) => { e.preventDefault(); envoyer(); };
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); envoyer(); } });
    champ.addEventListener('blur', () => setTimeout(() => { if (f.isConnected && !champ.value.trim() && !f.contains(document.activeElement)) fermer(); }, 250));
    f.querySelector('.jt-saisie-x').onclick = fermer;
  }
  b.hidden = true;
  const champ = f.querySelector('textarea'); champ.focus(); f.scrollIntoView({ block: 'nearest' });
}
/** C137 (utilisateur, 14/12 : « il faut que je voie l'avancement de ma journée… le nombre d'actions à faire : rdv, tâche, mail à répondre, relance ») :
 *  les nombres du bandeau, lus dans les 8 jours du serveur (aujourd'hui = 1re colonne ; les mails : toutes les colonnes). */
export function compteJour(d) {
  const j0 = (d && d.jours && d.jours[0] && d.jours[0].cartes) || [], coch = j0.filter((c) => !estMail(c) && c.genre !== 'rdv');
  const n = (quoi) => cartesDuCompteur(d, quoi).length; // C144 : le nombre = les cartes de la liste qu'il ouvre
  return { faites: coch.filter((c) => c.faite).length, total: coch.length, rdv: n('rdv'), taches: n('taches'), relances: n('relances'), mails: n('mails') };
}
export function bandeauTel(n) {
  const p = n.total ? Math.round(100 * n.faites / n.total) : 0, c = (quoi, mot) => `<button class="bt-c" data-compteur="${quoi}" aria-haspopup="dialog" aria-label="${n[quoi]} ${mot} : voir la liste"><b>${n[quoi]}</b><span>${mot}</span></button>`;
  return `<div class="bt-av"><span>Ma journée</span><b>${n.faites} ${n.faites > 1 ? 'faites' : 'faite'} sur ${n.total}</b></div>`
    + `<div class="bt-barre" role="progressbar" aria-label="Avancement de la journée" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><i style="width:${p}%"></i></div>`
    + `<div class="bt-cpts">${c('rdv', 'Rdv')}${c('taches', n.taches > 1 ? 'Tâches' : 'Tâche')}${c('mails', 'Mails à traiter')}${c('relances', n.relances > 1 ? 'Relances' : 'Relance')}</div>`;
}
let nombresBandeau = null;
/** Le bandeau, en haut de toutes les pages du téléphone (hors de #contenu : il reste quand on change d'onglet). */
function majBandeau(n) {
  if (!n || !document.body.classList.contains('tel')) return;
  nombresBandeau = n;
  let b = document.getElementById('bandeau-tel');
  if (!b) { const m = $('#contenu'); if (!m || !m.parentNode) return; b = document.createElement('div'); b.id = 'bandeau-tel'; b.addEventListener('click', (e) => { const x = /** @type {HTMLElement} */ (e.target).closest('[data-compteur]'); if (x) ouvrirListe(x.dataset.compteur); }); m.parentNode.insertBefore(b, m); }
  b.innerHTML = bandeauTel(n);
  document.body.style.setProperty('--bandeau', `${b.offsetHeight}px`); // les colonnes finissent toujours au-dessus des points
}
/** C144 : la liste d'un compteur, depuis n'importe quelle page, avec les 8 jours déjà lus (aucune attente). */
function ouvrirListe(quoi) {
  const d = donnees || (gardee() || {}).d; if (!d || !o) return;
  // gestes faits ailleurs que sur la page des jours : les 8 jours sont relus ici, la page affichée se relit aussi
  const relire = async () => {
    if (o.etat.vue === 'jour') { chargerJours(o); return; }
    o.charger();
    try { const t0 = Date.now(), x = await o.api('&vue=huit'); garder(x, t0); donnees = x; majBandeau(compteJour(x)); rafraichirCompteur(x); } catch { /* la prochaine lecture mettra à jour */ }
  };
  ouvrirCompteur(quoi, d, outilsListe(d, { relire, retour: NOMS[o.etat.telDe] || 'Jours',
    ouvrirRdv: (li) => ouvrirRdv(li.dataset.cal), ouvrirCarte: (li, x) => (li.dataset.genre === 'relance' ? import('./attente.js?v=5').then((m) => m.ouvrirAttente(li, { ...o, ...x })) : ouvrirFiche(li, { ...o, ...x, cocherTel: x.faire, retourNom: 'Liste' })) }));
}
/** Ce que la liste emprunte à jour.js (iPhone et ordinateur) ; plus = ce qui change de l'un à l'autre. */
export function outilsListe(d, plus, outils = o) {
  const demain = (d.jours[1] || {}).date;
  return { ...outils, get DUREE_ANNULER() { return outils.DUREE_ANNULER; }, aujourdhui: d.aujourdhui, demain, trier: ordreTel, ...plus };
}
/** Un rendez-vous : le Calendrier de l'iPhone tout de suite, ailleurs la page Agenda (ECR34). */
function ouvrirRdv(cal) { const l = appareil(uaNavigateur()) === 'iphone' ? lienExterne({ calendrier: cal || null }) : null; if (l) location.href = l.href; else { window.scrollTo(0, 0); o.charger('rdv'); } }
/** C136 (utilisateur, 14/12 : « par défaut… les rendez-vous en premier en haut, les plus récentes en haut et les choses en retard en bas ») :
 *  rendez-vous d'abord (par heure), puis ce qui n'est pas en retard, puis les retards du plus récent au plus ancien ;
 *  une carte placée à la main ce jour-là (glissée) garde sa place.
 *  C146 (utilisateur, 15/12 : « tu le mets par défaut en fin de liste ») : les cartes cochées à la fin.
 *  C183 (utilisateur, 21/12 : « prévu qu'elle se place en haut mais je dois pouvoir modifier si je veux ») : ordre = les ids du jour tels qu'il
 *  les a rangés ; un rendez-vous suit la dernière carte encore ouverte qui y est avant lui ; aucune : en tête, par heure (« * » = il a
 *  lui-même déplacé un rendez-vous : en tête, son ordre à lui). */
export function ordreTel(toutes, date, ordre = null) {
  const fin = toutes.filter((c) => c.faite && c.genre !== 'rdv'), cartes = toutes.filter((c) => !fin.includes(c));
  const jn = Number(String(date).replace(/-/g, '')), main = (c) => c.ordre != null && Math.floor(Number(c.ordre) / 1000) === jn;
  const rdv = cartes.filter((c) => c.genre === 'rdv'), autres = cartes.filter((c) => c.genre !== 'rdv');
  const auto = autres.filter((c) => !main(c)), rang = new Map(auto.map((c, k) => [c, k]));
  const tri = [...auto].sort((a, b) => ((a.retard > 0) - (b.retard > 0)) || ((a.retard || 0) - (b.retard || 0)) || (rang.get(a) - rang.get(b)));
  const res = [...tri];
  autres.forEach((c, k) => { if (main(c)) res.splice(Math.min(k, res.length), 0, c); });
  const l = ordre || [], pos = (c) => l.indexOf(String(c.id)), la = new Set(res.map((c) => String(c.id)));
  const fixe = new Set(res.filter((c) => c.genre === 'echeance' && c.glissable === false).map((c) => String(c.id))); // GAR2 : elle remonte seule, elle n'entraîne pas un rendez-vous
  const avant = (c) => { const q = l.slice(0, Math.max(0, pos(c))).reverse().filter((x) => la.has(x)); return q.find((x) => !fixe.has(x)) || q[0]; }, pose = rdv.filter((c) => pos(c) >= 0).sort((a, b) => pos(a) - pos(b));
  for (const c of pose.filter(avant).reverse()) res.splice(res.findIndex((k) => String(k.id) === avant(c)) + 1, 0, c);
  const tete = l[0] === '*' ? pose.filter((c) => !avant(c)) : [];
  for (const c of rdv.filter((x) => !tete.includes(x) && !avant(x))) { const k = tete.findIndex((x) => rdv.indexOf(x) > rdv.indexOf(c)); tete.splice(k < 0 ? tete.length : k, 0, c); }
  return [...tete, ...res, ...fin];
}
/** C146 : à l'écran, la carte cochée descend en fin de liste après un instant ; décochée, elle revient où elle était. */
export function rangerFaite(li, faite, apres) {
  clearTimeout(li._range);
  li._range = setTimeout(() => {
    if (!li.isConnected || li.classList.contains('faite') !== faite) return;
    const l = li.parentElement;
    if (faite) { li._suivante = li.nextElementSibling; l.appendChild(li); } else {
      const s = li._suivante && li._suivante.parentElement === l && !li._suivante.classList.contains('faite') ? li._suivante : l.querySelector(':scope > .faite:not([data-genre="rdv"])');
      if (s && s !== li) l.insertBefore(li, s);
    }
    if (apres) apres();
  }, 450);
}
export function pageJour(d, j, i) {
  const n = nomsJour(j, i), cartes = ordreTel((j.cartes || []).filter((c) => !estMail(c)), j.date, j.ordre_rdv); // C137 : les mails sont dans Outlook, comptés dans le bandeau
  const ouvertes = cartes.filter((c) => !c.faite).length, faites = cartes.filter((c) => c.faite && c.genre !== 'rdv').length;
  const alertes = []; // C137 (utilisateur, 14/12 : « le À savoir… ça sert à rien ») : les alertes des robots ne sont plus sur la page (Claude les règle)
  const menu = `<button role="menuitem" data-ajout>Ajouter une carte</button>${i > 0 ? '<button role="menuitem" data-aller="0">Revenir à aujourd’hui</button>' : ''}<button role="menuitem" data-actualiser-jours>Actualiser</button>`;
  return `<section class="jt-jour${i === 0 ? ' auj' : ''}" data-date="${esc(j.date)}" data-i="${i}" data-nom="${esc(n.grand)}" aria-label="${esc(n.long)}">`
    + `<header class="jt-tete"><h2>${esc(jourCourt(j.date))}</h2><span class="jt-nb" aria-label="${esc(`${ouvertes} ${pl(ouvertes, 'carte')}`)}">${ouvertes}</span>`
    + `<button class="jt-menu-b" data-menu aria-label="Plus d’options pour ce jour" aria-expanded="false" aria-haspopup="menu">${ic('points')}</button><div class="jt-menu" role="menu" hidden>${menu}</div></header>`
    + `<p class="jt-sous">${esc(ligneSous(j, i))}</p>`
    + `<ul class="jt-liste" aria-label="${esc(`Cartes de ${n.long}`)}">${cartes.map((c) => carteTel(c, j.date)).join('')}</ul><button class="jt-encore" data-encore hidden></button><div class="jt-barre" aria-hidden="true" hidden><i></i></div>` // C135 : le curseur de la colonne
    + infosDuJour(d, i, alertes) // C128 (utilisateur, 14/12 : « on comprend rien ») : les cartes d'abord ; question et À savoir en petits boutons dessous
    + (cartes.some((c) => !c.faite) ? '' : '<p class="jt-vide">Rien de prévu ce jour-là.</p>')
    + '<button class="jt-ajout" data-ajout>+ Ajouter une carte</button>' + '</section>'; // C136 : plus de coach sur la page (Trello n'en a pas ; il contredisait l'ordre)
}

/** C144 : flèches dessinées, centrées dans le rond (le texte « ↙↗ » était décalé à gauche). */
const flechesZoom = (large) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${large ? 'M4 20l6-6M10 19v-5H5M20 4l-6 6M14 5v5h5' : 'M10 14l-6 6M4 15v5h5M14 10l6-6M15 4h5v5'}"/></svg>`;
/** Les 8 panneaux, les points (ECR32) et la bande « Hors ligne ». */
export function pageJours(d, { page = 0, luLe = null } = {}) {
  const jours = (d && d.jours) || [];
  const manque = ((d && d.manque) || []).filter((m) => m && m.source === 'D4').map((m) => `<p class="jt-manque">${esc(m.texte || m)}</p>`).join(''); // agenda pas lu : dit en clair (DON1)
  return `<div class="a4 jt${luLe ? ' vue-gardee' : ''}${vueLarge() ? ' large' : ''}" data-aujourdhui="${esc((d && d.aujourdhui) || '')}">`
    + `<div class="horsligne" role="status">${ic('nuage')}<span class="hl-hors">${luLe ? `Hors ligne · ${esc(luLeTexte(luLe))}. Tes gestes partiront au retour du réseau.` : 'Hors ligne : tes gestes partiront au retour du réseau.'}</span>${luLe ? `<span class="hl-maj">${esc(luLeTexte(luLe))} · mise à jour…</span>` : ''}</div>${bandeauPannes(d)}${manque}`
    + `<div class="jt-jours" id="jt-jours" aria-label="Les 8 jours">${jours.map((j, i) => pageJour(d, j, i)).join('')}</div>`
    + `<nav class="jt-points" aria-label="Choisir un jour">${jours.map((j, i) => `<button data-aller="${i}" aria-label="${esc(nomsJour(j, i).long)}"${i === page ? ' aria-current="true"' : ''}><i></i></button>`).join('')}</nav>`
    + `<div class="jt-poubelle" aria-hidden="true">${ic('archive')}<span>Lâcher ici pour archiver</span></div>` // C131 : la « poubelle » de Trello, visible seulement pendant qu'on tient une tâche
    + `<button class="jt-zoom" data-zoom aria-pressed="${vueLarge()}" aria-label="${vueLarge() ? 'Revenir à un jour à la fois' : 'Voir plusieurs jours à la fois'}">${flechesZoom(vueLarge())}</button>` // C141 : le bouton de zoom de Trello
    + '<div class="annonce" role="status" aria-live="polite"></div></div>';
}
/** C141 (utilisateur, 14/12 : « ok pour le 1 », image du bouton ↙↗ de Trello) : vue d'ensemble, 2 jours et le bord du 3e visibles
 *  (tout réduit, comme Trello) ; le choix est gardé sur l'appareil. */
const CLE_LARGE = 'qg_jours_large';
export const vueLarge = () => { try { return localStorage.getItem(CLE_LARGE) === '1'; } catch { return false; } };
function basculerLarge() {
  const a = document.querySelector('.a4.jt'), p = $('#jt-jours'); if (!a || !p) return;
  const i = pageVue(p), oui = !a.classList.contains('large');
  try { localStorage.setItem(CLE_LARGE, oui ? '1' : '0'); } catch { /* appareil plein : la vue change quand même */ }
  a.classList.toggle('large', oui);
  const b = a.querySelector('[data-zoom]'); if (b) { b.setAttribute('aria-pressed', String(oui)); b.setAttribute('aria-label', oui ? 'Revenir à un jour à la fois' : 'Voir plusieurs jours à la fois'); b.innerHTML = flechesZoom(oui); }
  p.querySelectorAll('.jt-liste').forEach(majSuite);
  const pp = $('#jt-jours'); if (pp) { const l = panneaux(pp); pp.scrollTo({ left: oui ? Math.max(0, l[i].getBoundingClientRect().left - pp.getBoundingClientRect().left + pp.scrollLeft - 16) : xDe(pp, l[i]), behavior: 'auto' }); }
}
export const squeletteJours = () => '<div class="a4 jt charge" aria-busy="true" aria-label="Chargement"><div class="jt-jours"><section class="jt-jour"><header class="jt-tete"><h2><span class="sq" style="width:170px;height:28px"></span></h2></header>'
  + `<ul class="jt-liste">${[210, 170, 230].map((w) => `<li class="jt-carte"><span class="jt-rond"><i></i></span><span class="corps"><span class="sq" style="width:${w}px;height:22px"></span></span></li>`).join('')}</ul></section></div></div>`;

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
  if (oui) { const v = gardee(); if (v) majBandeau(compteJour(v.d)); } // C137 : le bandeau dès l'ouverture, sur toutes les pages
  const c = $('#contenu'); if (!oui || !c || typeof MutationObserver === 'undefined') return;
  // B2 : une page ouverte par-dessus (Idées, Agenda, Réglages, Réponses prêtes, Tout voir…) : « ‹ Nom de l'onglet d'avant » en texte, 44 px
  const nommer = () => c.querySelectorAll('.nav .retour4:not(.ft-retour)').forEach((b) => { const nom = NOMS[o.etat.telDe] || 'Jours'; b.className = 'ft-retour retour4'; b.textContent = `‹ ${nom}`; b.setAttribute('aria-label', `Retour à ${nom}`); });
  // F1 : l'onglet allumé = celui d'où l'on vient (Plus pour Tout voir, Idées, Agenda, Un jour…)
  const allumer = () => { const t = NOMS[o.etat.telDe] ? o.etat.telDe : 'jour'; document.querySelectorAll('#onglets button').forEach((b) => { const v = String(b.dataset.vue === t); if (b.getAttribute('aria-current') !== v) b.setAttribute('aria-current', v); }); };
  new MutationObserver(() => { nommer(); allumer(); }).observe(c, { childList: true, subtree: true });
}
const affichee = () => !!$('#contenu .a4.jt:not(.charge) .jt-jours');
const occupe = () => !!document.querySelector('.jt-carte.trou, #contenu :is(input, textarea):focus, .fiche4.page') || (document.querySelector('#feuille') && !document.querySelector('#feuille').hidden);

/** Appelé par charger() de jour.js (vue « jour », téléphone) : lit la vue « huit », dessine les 8 pages. */
export async function chargerJours(outils, { garderPage = true } = {}) {
  o = outils;
  const n = ++lectures;
  // C127 (14/12, utilisateur : « l'ouverture est assez longue 7 seconde ») : les 8 jours gardés d'aujourd'hui s'affichent tout de suite
  // (bande « lu à … · mise à jour… »), la lecture du serveur les remplace ; sinon le squelette comme avant
  if (!affichee()) { const v = gardee(); if (v) dessiner(v.d, v.lu); else $('#contenu').innerHTML = squeletteJours(); }
  let d;
  try { d = await lireJours(o, { valable: () => n === lectures && o.etat.vue === 'jour' && !!$('#contenu'), occupe: () => affichee() && occupe() }); } catch (e) {
    if (n !== lectures || e.message === 'connexion' || o.etat.vue !== 'jour') return;
    if (affichee()) { o.toast(o.messageErreur(e)); return; } // la page déjà là reste, rien n'est effacé
    const v = gardee();
    if (v) { dessiner(v.d, v.lu); return; }
    $('#contenu').innerHTML = etatErreur(o.messageErreur(e));
    $('#contenu [data-reessayer]')?.addEventListener('click', () => chargerJours(o));
    return;
  }
  if (!d || n !== lectures || o.etat.vue !== 'jour' || !$('#contenu')) return;
  rafraichirCompteur(d);
  const attendre = () => { if (n !== lectures || o.etat.vue !== 'jour') return; if (affichee() && occupe()) { setTimeout(attendre, 800); return; } dessiner(d, null, garderPage); };
  attendre();
}

function dessiner(d, luLe = null, garderPage = true) {
  donnees = d; majBandeau(compteJour(d));
  if (o.etat) o.etat.donnees = { ...(o.etat.donnees || {}), aujourdhui: d.aujourdhui, questions: d.questions, questions_en_attente: d.questions_en_attente, manque: d.manque, alertes_robots: d.alertes_robots, pannes_robots: d.pannes_robots, lignes: [] };
  if (!luLe && garderPage && surPlace(d)) { badgeAttends((d.tuiles || {}).attends); setTimeout(() => prechargerJour(page), 600); return; } // C165
  const vieux = $('#jt-jours'), x = vieux ? vieux.scrollLeft : 0;
  const hauts = vieux ? [...vieux.querySelectorAll('.jt-liste')].map((s) => s.scrollTop) : [];
  if (!garderPage) page = 0;
  $('#contenu').innerHTML = pageJours(d, { page, luLe });
  $('#titre').textContent = 'Aujourd’hui';
  const p = $('#jt-jours');
  p.querySelectorAll('.jt-liste').forEach((s, i) => { if (hauts[i]) s.scrollTop = hauts[i]; s.addEventListener('scroll', () => majSuite(s), { passive: true }); majSuite(s); });
  badgeAttends((d.tuiles || {}).attends);
  ajusterCoach(p.querySelector('.jt-coach'));
  p.scrollLeft = vieux && garderPage ? x : xDe(p, panneaux(p)[page] || panneaux(p)[0]);
  p.addEventListener('scroll', suivre, { passive: true });
  brancher($('#contenu .a4.jt'));
  if (!luLe) setTimeout(() => prechargerJour(page), 600); // C134 : les fiches du jour affiché se préparent en fond
}
/** C165 : mêmes 8 jours déjà à l'écran : seules les cartes qui changent bougent (avant : page refaite en entier, d'où un petit saut
 *  après chaque carte déplacée). Faux = il faut tout redessiner (autre jour, page gardée, agenda pas lu). */
function surPlace(d) {
  const a = /** @type {HTMLElement} */ ($('#contenu .a4.jt')); if (!a || a.matches('.vue-gardee, .charge')) return false;
  const t = document.createElement('template'); t.innerHTML = pageJours(d, { page });
  const b = /** @type {HTMLElement} */ (t.content.firstElementChild), ja = panneaux(a), jb = panneaux(b);
  const tete = (r) => r.dataset.aujourdhui + [...r.querySelectorAll('.jt-manque, .bandeau-rouge')].map((x) => x.textContent).join('|') + panneaux(r).map((x) => x.dataset.date).join('|');
  if (!ja.length || tete(a) !== tete(b)) return false;
  ja.forEach((s, i) => {
    const n = jb[i], l = s.querySelector('.jt-liste');
    accorderListe(l, n.querySelector('.jt-liste'));
    for (const q of ['.jt-nb', '.jt-sous', '.jt-infos', '.jt-vide']) { // le nombre, la petite ligne, les boutons d'info, « Rien de prévu »
      const v = s.querySelector(q), w = n.querySelector(q);
      if (v && w) { if (v.outerHTML !== w.outerHTML) v.replaceWith(w); } else if (v) v.remove(); else if (w) s.querySelector('.jt-ajout').before(w);
    }
    majSuite(l);
  });
  return true;
}
/** C134 : prépare les fiches des tâches ouvertes du jour n° i (ouverture immédiate au toucher). */
function prechargerJour(i) {
  const p = $('#jt-jours'); const s = p && panneaux(p)[i]; if (!s || !o) return;
  const ids = [...s.querySelectorAll('.jt-carte[data-genre="tache"][data-id]:not(.faite)')].map((x) => x.dataset.id);
  import('./fiche-tel.js?v=5').then((m) => m.prechargerFiches(ids, o)).catch(() => null);
}
// C124 : chaque panneau est un peu moins large que l'écran (les voisins dépassent) : la position d'un jour = son panneau centré
const panneaux = (p) => [...p.querySelectorAll('.jt-jour')];
// C141 : mesuré à l'écran (getBoundingClientRect), juste aussi quand les jours sont réduits (vue d'ensemble, zoom)
const xDe = (p, s) => { if (!s) return 0; const r = s.getBoundingClientRect(), q = p.getBoundingClientRect(); return Math.max(0, r.left - q.left + p.scrollLeft - (p.clientWidth - r.width) / 2); };
const pageVue = (p) => { let k = 0, e = Infinity; panneaux(p).forEach((s, i) => { const x = Math.abs(xDe(p, s) - p.scrollLeft); if (x < e) { e = x; k = i; } }); return k; };
function suivre() {
  const p = $('#jt-jours'); if (!p || !p.clientWidth) return;
  const i = pageVue(p);
  if (i === page) return;
  page = i; prechargerJour(i); // C134
  document.querySelectorAll('.jt-points button').forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
  const s = p.querySelectorAll('.jt-jour')[i], a = $('#contenu .a4.jt .annonce');
  if (s && a) { a.textContent = ''; setTimeout(() => { a.textContent = s.getAttribute('aria-label'); }, 30); }
}
const doucement = () => (sobre() ? 'auto' : 'smooth');
export function allerA(i) {
  const p = $('#jt-jours'); if (!p) return;
  const l = panneaux(p); i = Math.max(0, Math.min(l.length - 1, i));
  p.scrollTo({ left: xDe(p, l[i]), behavior: doucement() });
  return i;
}
const recharger = () => (o && o.etat.vue === 'jour' ? chargerJours(o) : o && o.charger());

// les nombres du panneau suivent les gestes sans relire (le nombre de cartes, « encore N à faire »)
/** Relecture C124 (M1) : une colonne plus longue que le panneau défile dedans (comme Trello) ; fondu en bas et « ↓ N autres ». */
export function majSuite(l) {
  if (!l) return;
  const bas = l.getBoundingClientRect().bottom, n = [...l.children].filter((c) => c.offsetParent && c.getBoundingClientRect().bottom > bas + 2).length;
  l.classList.toggle('suite', n > 0);
  const b = l.nextElementSibling; if (!b || !b.matches('.jt-encore')) return;
  b.hidden = !n; b.textContent = n ? `↓ ${n} ${n > 1 ? 'autres' : 'autre'}` : '';
  majBarre(l);
}
/** C135 (utilisateur, 14/12 : « il faut le curseur pour aller de haut en bas ») : un curseur toujours visible à droite de la colonne
 *  quand elle déborde ; on peut le tirer du doigt pour aller en haut ou en bas, comme dans Trello. */
export function majBarre(l) {
  const s = l && l.closest('.jt-jour'), b = s && s.querySelector('.jt-barre'); if (!b) return;
  const deborde = l.scrollHeight > l.clientHeight + 4; b.hidden = !deborde; if (!deborde) return;
  const h = l.clientHeight, t = Math.max(40, h * l.clientHeight / l.scrollHeight);
  b.style.top = `${l.offsetTop}px`; b.style.height = `${h}px`;
  const i = b.firstElementChild; i.style.height = `${t}px`; i.style.transform = `translateY(${(h - t) * l.scrollTop / Math.max(1, l.scrollHeight - h)}px)`;
}
/** Relecture C124 (M2) : le nombre d'attentes en petit badge doux sur l'onglet J'attends (téléphone seulement). */
function badgeAttends(n) {
  const b = document.querySelector('#onglets [data-vue="attends"]'); if (!b) return;
  let x = b.querySelector('.tel-badge');
  if (n > 0) { if (!x) { x = document.createElement('b'); x.className = 'tel-badge'; x.setAttribute('aria-hidden', 'true'); b.appendChild(x); } x.textContent = String(n); b.setAttribute('aria-label', `J’attends, ${n}`); }
  else { if (x) x.remove(); b.removeAttribute('aria-label'); }
}
if (typeof window !== 'undefined') window.addEventListener('resize', () => { document.querySelectorAll('.jt-liste').forEach(majSuite); ajusterCoach(document.querySelector('.jt-coach')); });
function majNombres(s) {
  if (!s) return;
  s.querySelectorAll('.jt-liste').forEach(majSuite);
  const c = s.querySelectorAll('.jt-carte[data-id]'), f = s.querySelectorAll('.jt-carte.faite[data-id]'), reste = c.length - f.length;
  const ouvertes = s.querySelectorAll('.jt-liste > .jt-carte:not(.faite)').length, nb = s.querySelector('.jt-nb');
  if (nb) { nb.textContent = String(ouvertes); nb.setAttribute('aria-label', `${ouvertes} ${pl(ouvertes, 'carte')}`); }
  const r = s.querySelectorAll('.jt-carte.retard:not(.faite)').length, sous = s.querySelector('.jt-sous');
  if (sous && s.classList.contains('auj')) sous.textContent = sousAuj(r);
  if (s.classList.contains('auj') && nombresBandeau) { // C137 : le bandeau suit les gestes
    const q = (x) => s.querySelectorAll(x).length;
    majBandeau({ ...nombresBandeau, faites: q('.jt-carte.faite[data-id]'), total: q('.jt-carte[data-id]'), taches: q('.jt-carte[data-sorte="tache"]:not(.faite)'), relances: q('.jt-carte[data-sorte="relance"]:not(.faite)') });
  }
  return reste;
}
function basculer(li, faite) {
  li.classList.toggle('faite', faite);
  const b = li.querySelector('[data-cocher]'); if (b) b.setAttribute('aria-pressed', String(faite));
  rangerFaite(li, faite); // C146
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
    let parti = null;
    li.partir = () => (parti ||= (async () => { if (annule) return; clearTimeout(t); o.oublierEnvoi?.(id); const r = await o.action(corps, null); delete li.dataset.envoi; if (!r || r.ok === false) recharger(); })()); // C166 : archivée avant la fin du bandeau = « Reçu » part d'abord
    const t = setTimeout(li.partir, o.DUREE_ANNULER + 300);
    o.garderEnvoi?.(id, corps, t); // appli quittée pendant le bandeau : part aussitôt (partirEnAttente de jour.js)
    o.toast(genre === 'echeance' ? 'Échéance réglée.' : 'Reçu : attente fermée.', () => { annule = true; clearTimeout(t); o.oublierEnvoi?.(id); delete li.dataset.envoi; basculer(li, false); majNombres(s); o.toast('Remis'); });
    return;
  }
  li.dataset.envoi = '1'; basculer(li, !faite);
  if (!faite) o.reveillerSon?.();
  const reste = majNombres(s);
  const envoi = o.action({ action: faite ? 'annuler' : 'faite', id }, null); li.partir = () => envoi; // C166
  const r = await envoi;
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
  const s = li.closest('.jt-jour'), nom = s ? s.dataset.nom : '';
  if (li.dataset.genre === 'tache') ouvrirFiche(li, { ...o, cocherTel: () => cocher(li), retourNom: nom || 'Aujourd’hui' });
  else o.ouvrirAttente(li);
}

function brancher(racine) {
  if (!racine) return;
  racine.addEventListener('click', (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (racine.dataset.vientDeGlisser) { e.preventDefault(); return; }
    const m = t.closest('[data-menu]'), ouvert = racine.querySelector('.jt-menu:not([hidden])');
    if (ouvert && (!m || ouvert.previousElementSibling !== m)) { ouvert.hidden = true; ouvert.previousElementSibling.setAttribute('aria-expanded', 'false'); }
    if (m) { const x = m.nextElementSibling; x.hidden = !x.hidden; m.setAttribute('aria-expanded', String(!x.hidden)); if (!x.hidden) x.querySelector('button')?.focus(); return; }
    if (t.closest('[data-actualiser-jours]')) { recharger(); return; }
    const al = t.closest('[data-aller]'); if (al) { allerA(Number(al.dataset.aller)); return; }
    if (t.closest('[data-cocher]')) { cocher(t.closest('.jt-carte')); return; }
    const rdv = t.closest('[data-rdv]'); if (rdv) { ouvrirRdv(rdv.dataset.cal); return; } // ECR34 : iPhone = Calendrier tout de suite ; ailleurs la page Agenda
    if (t.closest('[data-zoom]')) { basculerLarge(); return; }
    if (t.closest('.jt-ajout[data-ajout]')) { ouvrirSaisie(t.closest('.jt-jour')); return; } // C140 : on écrit dans la colonne, comme Trello
    if (t.closest('[data-ajout]')) { const s = t.closest('.jt-jour'); ouvrirAjouter(o, { jour: s && s.dataset.i !== '0' ? s.dataset.date : null }); return; }
    if (t.closest('[data-alertes]')) { o.etat.asavoirDe = { source: 'huit', extra: '' }; o.charger('asavoir'); return; }
    const en = t.closest('[data-encore]'); if (en) { const l = en.previousElementSibling; l.scrollBy({ top: l.clientHeight * 0.8, behavior: doucement() }); return; }
    const fx = t.closest('[data-faites]'); if (fx) { const s = fx.closest('.jt-jour'), vu = s.classList.toggle('voir-faites'), n = s.querySelectorAll('.jt-carte.deja').length; fx.textContent = vu ? `Cacher les ${n > 1 ? 'faites' : 'faite'}` : `Voir les ${n} ${n > 1 ? 'faites' : 'faite'}`; majSuite(s.querySelector('.jt-liste')); return; }
    if (t.closest('[data-ouvrir-q]')) { ouvrirQuestion(o.etat.donnees, t.closest('[data-ouvrir-q]'), o); return; }
    const ch = t.closest('.question [data-choix]');
    if (ch) { const q = ch.closest('.question'); if (q.classList.contains('partie')) return; q.classList.add('partie'); o.action({ action: 'repondre', id: q.dataset.q, choix: ch.dataset.choix }).then(recharger); return; }
    const li = t.closest('.jt-carte[data-id]'); if (li && t.closest('.corps')) ouvrir(li);
  });
  racine.addEventListener('keydown', (e) => { const c = e.target.closest && e.target.closest('.jt-carte .corps'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ouvrir(c.closest('.jt-carte')); } });
  brancherGlisser(racine);
}


// C124 : glisser-déposer comme Trello, au doigt. Appui long (TENIR_MS) sans bouger : la carte se soulève (un double la suit, sa place
// reste en creux) ; elle se pose où l'on lâche, plus haut ou plus bas dans le jour. Près du bord gauche ou droit (C133 : en continu, de plus en plus vite) : le jour
// d'avant ou d'après s'affiche et le creux passe dans ce jour (on peut continuer de jour en jour). En lâchant : action « glisser »
// du cœur avec le jour et l'ordre affiché (TAC12), puis « Annuler » 4 s. Bouger avant l'appui long = défiler (rien ne part).
// Relecture C124 (G1) : la fin du geste s'écoute sur tout le document (lâchée sur les onglets, le toucher n'atteint pas la page) et
// à la mise en arrière-plan ; lâchée hors d'un panneau = la carte revient à sa place, rien n'est écrit. (F2) la colonne défile
// seule tant que le doigt reste près de son haut ou de son bas.
let finGeste = null, bougerGeste = null, glisseTenue = () => false;
if (typeof document !== 'undefined') {
  const fin = (e) => { if (finGeste) finGeste(e.type); };
  for (const t of ['pointerup', 'pointercancel', 'touchend', 'touchcancel']) document.addEventListener(t, fin, true);
  document.addEventListener('pointermove', (e) => { if (bougerGeste) bougerGeste(e); }, true);
  document.addEventListener('touchmove', (e) => { if (glisseTenue()) e.preventDefault(); }, { passive: false, capture: true }); // la page ne défile pas sous la carte tenue
  document.addEventListener('visibilitychange', () => { if (document.hidden && finGeste) finGeste('cacher'); });
  window.addEventListener('pagehide', () => { if (finGeste) finGeste('cacher'); });
}
const idDe = (y) => y.dataset.id || y.dataset.rdvid || ''; // C183
/** ECR25, C156 (utilisateur, 15/12 : « oui je veux ») : une tâche et une relance s'archivent ; une échéance se règle (GAR2). */
export const archivable = (genre) => genre === 'tache' || genre === 'relance';
/** C131 : le doigt est-il sur la zone « Archiver » (seulement pour une carte qui s'archive) ? */
function surPoubelle(x, y) {
  const z = document.querySelector('.a4.jt.glisse-tache .jt-poubelle'); if (!z) return false;
  const r = z.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top - 12 && y <= r.bottom;
}
/** C131 (utilisateur, 14/12 : « je veux le système comme Trello où j'appuie sur la carte et je la déplace vers une sorte de poubelle ») :
 *  même action que « Archiver cette action » de la fiche (rien n'est supprimé), Annuler 4 s. */
async function archiverGlissee(li) {
  const id = li.dataset.id, s = li.closest('.jt-jour');
  li.remove(); if (s) majNombres(s);
  if (li.partir) await li.partir();
  const r = await o.action({ action: 'archiver', id }, null);
  if (!r || r.ok === false) { recharger(); return; }
  o.toast('Archivée (rien n’est supprimé)', async () => { await o.action({ action: 'desarchiver', id }, 'Remise'); recharger(); });
  recharger();
}
/** C135 : réglages du glisser de Trello (bibliothèque libre d'Atlassian, react-beautiful-dnd / pragmatic-drag-and-drop) :
 *  le défilement commence à 25 % du bord du conteneur, atteint 28 px par image à 5 % du bord (courbe au carré), et reste doux
 *  pendant les 1,2 premières secondes du geste ; les cartes s'écartent en 0,2 s ; la carte lâchée vole à sa place en 0,33 à 0,55 s. */
export const TRELLO = { debut: 0.25, max: 0.05, pxMax: 28, calmeJusqua: 1200, accelereA: 360, ecarter: 'transform 200ms cubic-bezier(0.2, 0, 0, 1)', poser: 'cubic-bezier(.2, 1, .1, 1)' };
/** Vitesse (px par image) à dist px du bord d'un conteneur de taille px, ecoule ms après le début du geste. */
export function vitesseTrello(dist, taille, ecoule) {
  const de = taille * TRELLO.debut, a = taille * TRELLO.max;
  if (dist >= de) return 0;
  const brut = dist <= a ? TRELLO.pxMax : TRELLO.pxMax * Math.pow((de - dist) / (de - a), 2);
  const calme = ecoule >= TRELLO.calmeJusqua ? 1 : ecoule <= TRELLO.accelereA ? 0 : Math.pow((ecoule - TRELLO.accelereA) / (TRELLO.calmeJusqua - TRELLO.accelereA), 2);
  return Math.max(1, Math.ceil(brut * calme));
}
/** C135 : la carte lâchée vole jusqu'à sa place (comme Trello), puis son creux redevient la carte. C165 : dx = ce que les jours vont
 *  encore défiler pour se caler : la carte vise sa place FINALE, et ne s'efface qu'une fois les jours arrêtés (sinon elle sautait). */
function poserFantome(fa, li, vite, dx = 0, apres = () => {}) {
  const fin = () => { fa.remove(); li.classList.remove('trou'); apres(); };
  if (vite || sobre() || !li.isConnected) { fin(); return; }
  const c = li.getBoundingClientRect(), x = c.left - dx - fa._x0, y = c.top - fa._y0;
  const m = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(fa.style.transform || '') || [0, 0, 0];
  const duree = 330 + 220 * Math.min(1, Math.hypot(x - Number(m[1]), y - Number(m[2])) / 1500);
  fa.style.transition = `transform ${duree}ms ${TRELLO.poser}, box-shadow ${duree}ms`; void fa.offsetHeight;
  fa.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${fa._k}) rotate(0deg)`; fa.classList.add('pose');
  const limite = performance.now() + duree + 500;
  const arrive = () => { if (li.isConnected && Math.abs(li.getBoundingClientRect().left - (c.left - dx)) > 1.5 && performance.now() < limite) requestAnimationFrame(arrive); else fin(); };
  setTimeout(arrive, duree + 20);
}
/** C165 : cale les jours sur celui où la carte est posée, là où le navigateur les laissera ; rend le chemin à faire (px). */
function caler(i) {
  const p = $('#jt-jours'); if (!p) return 0;
  const l = panneaux(p), s = l[i]; if (!s) return 0;
  const max = p.scrollWidth - p.clientWidth, borne = (v) => Math.max(0, Math.min(max, v));
  let but = borne(xDe(p, s));
  if (vueLarge()) { // vue d'ensemble : un jour se cale à gauche ; on garde la position la plus proche où ce jour est entier
    const g = p.getBoundingClientRect().left, r = s.getBoundingClientRect(), deb = (x) => x.getBoundingClientRect().left - g + p.scrollLeft, la = deb(s);
    const bons = l.map((x) => borne(deb(x))).filter((v) => la >= v - 1 && la + r.width <= v + p.clientWidth + 1);
    but = (bons.length ? bons : [borne(la)]).sort((a, b) => Math.abs(a - p.scrollLeft) - Math.abs(b - p.scrollLeft))[0];
  }
  const dx = but - p.scrollLeft; if (Math.abs(dx) > 1) p.scrollTo({ left: but, behavior: doucement() });
  return Math.abs(dx) > 1 ? dx : 0;
}
function brancherGlisser(racine) {
  let g = null;
  racine.addEventListener('pointerdown', (e) => { // C135 : tirer le curseur de la colonne
    const b = e.target.closest('.jt-barre'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const l = b.parentElement.querySelector('.jt-liste'), i = b.firstElementChild, rb = b.getBoundingClientRect(), ri = i.getBoundingClientRect();
    const prise = e.target === i ? e.clientY - ri.top : ri.height / 2;
    const aller = (y) => { l.scrollTop = (y - rb.top - prise) / Math.max(1, rb.height - ri.height) * (l.scrollHeight - l.clientHeight); };
    aller(e.clientY); b.classList.add('tire');
    const bouge = (m) => aller(m.clientY), fin = () => { b.classList.remove('tire'); document.removeEventListener('pointermove', bouge, true); document.removeEventListener('pointerup', fin, true); document.removeEventListener('pointercancel', fin, true); };
    document.addEventListener('pointermove', bouge, true); document.addEventListener('pointerup', fin, true); document.addEventListener('pointercancel', fin, true);
  }, true);
  const p = () => $('#jt-jours');
  const poser = (y) => { // le creux suit le doigt dans la liste du jour affiché
    const liste = g.liste, autres = [...liste.children].filter((x) => x !== g.li); // C183 : au-dessus d'un rendez-vous aussi
    const avant = carteSous(autres, y);
    if (g.li.parentElement === liste && (avant ? g.li.nextElementSibling === avant : liste.lastElementChild === g.li)) return;
    ecarter([g.li.parentElement, liste], () => { if (avant) liste.insertBefore(g.li, avant); else liste.appendChild(g.li); }); // C133, C165 : les cartes des deux jours glissent
  };
  const defiler = () => { // F2 : minuterie, la colonne défile seule près de ses bords
    if (!g || !g.tenue) return;
    if (g.bouge) suivreDoigt(); // C165 : une seule mise à jour par image
    if (g.seule) { g.raf = requestAnimationFrame(defiler); return; } // C166 : une carte cochée se prend seulement pour l'archiver
    const ecoule = performance.now() - g.debut, pp = p();
    const cx = g.x - g.dx + g.l / 2, cy = g.y - g.dy + g.h / 2; // comme Trello : on mesure depuis le centre de la carte tenue, pas depuis le doigt
    { // C133 / C135 : près du bord gauche ou droit, les jours défilent en continu, avec la courbe de Trello
      const w = pp ? pp.clientWidth : innerWidth, vx = cx < w / 2 ? -vitesseTrello(Math.max(0, cx), w, ecoule) : vitesseTrello(Math.max(0, w - cx), w, ecoule);
      if (vx && pp) { const av = pp.scrollLeft; pp.scrollLeft += vx; if (pp.scrollLeft !== av) changerSous(); }
      racine.classList.toggle('bord-g', vx < 0); racine.classList.toggle('bord-d', vx > 0);
    }
    { // F2 / C135 : la colonne défile seule près de son haut ou de son bas (courbe de Trello), seulement si le doigt est sur elle
      const r = g.liste.getBoundingClientRect(), dedans = cx >= r.left && cx <= r.right && cy > r.top - 60 && cy < r.bottom + 60;
      const vy = !dedans ? 0 : cy < r.top + r.height / 2 ? -vitesseTrello(Math.max(0, cy - r.top), r.height, ecoule) : vitesseTrello(Math.max(0, r.bottom - cy), r.height, ecoule);
      if (vy) { const avant = g.liste.scrollTop; g.liste.scrollTop += vy; if (g.liste.scrollTop !== avant) { poser(g.y); majSuite(g.liste); } }
    }
    g.raf = requestAnimationFrame(defiler);
  };
  const finir = (remettre = false, voler = false) => {
    if (!g) return null;
    clearTimeout(g.t); cancelAnimationFrame(g.raf);
    const fa = g.fantome; let dx = 0;
    if (remettre && g.tenue) { // la carte revient où elle était
      const { li, origine, suivant } = g;
      ecarter([li.parentElement, origine], () => origine.insertBefore(li, suivant && suivant.parentElement === origine ? suivant : null));
    }
    if (g.tenue) { racine.classList.add('cale'); dx = caler(remettre ? g.i0 : g.i); } // C133, C165 : calé en douceur, sans le saut du navigateur
    if (fa) poserFantome(fa, g.li, !voler, dx, () => setTimeout(() => racine.classList.remove('cale'), voler ? 0 : 600)); else g.li.classList.remove('trou'); // C135 : la carte vole à sa place
    racine.classList.remove('glisse', 'glisse-tache', 'sur-poubelle', 'bord-g', 'bord-d');
    const x = g; g = null; finGeste = null; bougerGeste = null;
    if (remettre && x.tenue) { majNombres(x.li.closest('.jt-jour')); racine.dataset.vientDeGlisser = '1'; setTimeout(() => { delete racine.dataset.vientDeGlisser; }, 300); }
    return x;
  };
  glisseTenue = () => !!(g && g.tenue);
  const lever = () => {
    if (!g) return;
    const r = g.li.getBoundingClientRect();
    g.tenue = true; g.debut = performance.now(); g.l = r.width; g.h = r.height; g.dx = g.x0 - r.left; g.dy = g.y0 - r.top;
    const f = /** @type {HTMLElement} */ (g.li.cloneNode(true));
    f.classList.add('jt-fantome'); f.removeAttribute('data-id'); f.removeAttribute('data-rdvid'); f.setAttribute('aria-hidden', 'true');
    const k = r.width / (g.li.offsetWidth || r.width), w = r.width / k, h = r.height / k; // C165 : vue d'ensemble : la carte tenue garde sa petite taille
    f.style.width = `${w}px`; f.style.left = `${r.left + (r.width - w) / 2}px`; f.style.top = `${r.top + (r.height - h) / 2}px`;
    f._k = k; f._x0 = r.left; f._y0 = r.top; f.style.transform = `translate3d(0px, 0px, 0) scale(${k}) rotate(2.5deg)`;
    document.body.appendChild(f); g.fantome = f;
    g.li.classList.add('trou'); racine.classList.add('glisse'); racine.classList.toggle('glisse-tache', g.seule || archivable(g.li.dataset.genre)); // C156 : une relance aussi
    if (navigator.vibrate) navigator.vibrate(10);
    g.raf = requestAnimationFrame(defiler);
  };
  const changerSous = () => { // C133 : la carte passe dans le jour qui est sous le doigt (y compris le bord du jour voisin qui dépasse)
    if (!g || !g.tenue) return;
    const l = panneaux(p()), k = l.findIndex((x) => { const r = x.getBoundingClientRect(); return g.x >= r.left && g.x <= r.right; });
    if (k < 0 || k === g.i || g.li.dataset.rdvid) return; // C183 : un rendez-vous reste dans son jour (Outlook)
    g.i = k; g.liste = l[k].querySelector('.jt-liste'); poser(g.y);
  };
  const bouger = (e) => {
    if (!g) return;
    if (!g.tenue) { if (Math.abs(e.clientX - g.x0) > 12 || Math.abs(e.clientY - g.y0) > 12) finir(); return; } // C133 : un doigt qui tremble un peu garde la carte
    g.x = e.clientX; g.y = e.clientY; g.bouge = true;
  };
  const suivreDoigt = () => {
    g.bouge = false;
    g.fantome.style.transform = `translate3d(${g.x - g.x0}px, ${g.y - g.y0}px, 0) scale(${g.fantome._k}) rotate(2.5deg)`; // C133 : suit le doigt sans recalcul de la page
    if (!g.seule) changerSous();
    const poub = surPoubelle(g.x, g.y); racine.classList.toggle('sur-poubelle', poub); // C131
    if (!poub && !g.seule) poser(g.y);
  };
  const lacher = async (type) => {
    if (!g) return;
    if (!g.tenue || type === 'cacher') { finir(true); return; }
    if (g.bouge) suivreDoigt();
    if (racine.classList.contains('sur-poubelle')) { const x = finir(true); if (x) archiverGlissee(x.li); return; } // C131 : lâchée sur « Archiver »
    const sous = document.elementFromPoint(g.x, g.y), dedans = !!(sous && sous.closest('.a4.jt .jt-jour'));
    if (!dedans || g.seule || type === 'touchcancel' || type === 'pointercancel') { finir(true, type !== 'touchcancel' && type !== 'pointercancel'); return; } // lâchée sur les onglets, les points ou hors de l'écran : rien n'est écrit
    const x = finir(false, true); if (!x) return;
    racine.dataset.vientDeGlisser = '1'; setTimeout(() => { delete racine.dataset.vientDeGlisser; }, 300);
    const s = x.li.closest('.jt-jour'), jour = s.dataset.date, li = x.li, id = idDe(li), rdv = !!li.dataset.rdvid;
    const ids = [...s.querySelectorAll('.jt-liste > .jt-carte[data-id]')].map((y) => y.dataset.id); // sans les rendez-vous (TAC12)
    const ordre = [...li.parentElement.children].map(idDe).filter(Boolean), estRdv = new Set([...li.parentElement.querySelectorAll('[data-rdvid]')].map(idDe)), plus = rdv ? { rdv: true } : {}; // C183
    if (jour === x.jour && ordre.join('\n') === x.avant.join('\n')) return;
    li.dataset.jour = jour; majNombres(s); majNombres(racine.querySelector(`.jt-jour[data-date="${x.jour}"]`));
    const r = await o.action({ action: 'glisser', id, jour, ids, ordre, ...plus }, null);
    if (!r || r.ok === false) { recharger(); return; }
    if (jour === x.jour) { // F1 : réordonner aussi s'annule (l'ordre d'avant est renvoyé tel quel)
      const avant = x.avant.filter((y) => !estRdv.has(y));
      o.toast('Ordre changé', async () => { await o.action({ action: 'glisser', id, jour, ids: avant, ordre: x.avant, ...plus }, 'Remis'); recharger(); });
      return;
    }
    o.toast(r.message || 'Déplacée', async () => { await o.action(li.dataset.genre === 'tache' ? { action: 'deplacer', id, date: r.avant } : { action: 'relance_reporter', id, date: r.avant || x.jour }, 'Remis'); recharger(); });
    recharger();
  };
  racine.addEventListener('pointerdown', (e) => {
    if (g) finir(true); // un geste resté en l'air ne bloque jamais le suivant
    const li = e.target.closest('.jt-carte[data-id], .jt-carte[data-rdvid]');
    if (!li || e.target.closest('button:not([data-rdv])') || e.button > 0 || (li.dataset.glisse !== '1' && !li.classList.contains('faite'))) return;
    const s = li.closest('.jt-jour'), i = Number(s.dataset.i);
    g = { li, seule: li.classList.contains('faite'), x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, tenue: false, i, i0: i, liste: li.parentElement, origine: li.parentElement, suivant: li.nextElementSibling, jour: s.dataset.date, avant: [...li.parentElement.children].map(idDe).filter(Boolean) };
    g.t = setTimeout(lever, TENIR_MS);
    finGeste = lacher; bougerGeste = bouger;
  });
  racine.addEventListener('contextmenu', (e) => { if (e.target.closest('.jt-carte')) e.preventDefault(); });
}
