// Mon QG — lot 4 de la refonte : écrans « Agenda » (maquette v4 écran 09) et « Une date » (écran 11 ; « Un jour » désigne déjà
// les tâches sans date, cahier TAC4-TAC6 : l'écran d'un jour précis prend le nom contraire, et sa date pour titre).
// Agenda : la semaine en bandeau (le jour en pastille bleue, un point les jours de rendez-vous), puis les rendez-vous jour par jour
// à partir d'aujourd'hui, demain toujours compris (AGE3). Toucher un jour du bandeau ou un titre de jour ouvre « Une date » :
// ses rendez-vous, puis ce qui est à faire ce jour-là (case, balayages et carte de l'accueil). Toucher un rendez-vous déplie sa
// carte : heures, durée, lieu, « Ouvrir dans Calendrier » (iPhone) ou « Ouvrir dans Outlook » (ordinateur, G17). L'appli ne
// modifie ni ne supprime jamais rien dans Outlook (décision du 08/12, C59) : aucune action d'écriture sur un rendez-vous.
// Style Things 3 / Fantastical : filets fins, texte courant 19 pt, rien en gros sauf le titre de page.
// Rendu pur (tests sans navigateur) ; les échanges passent par jour.js (charger) : brancherAgenda reçoit ses outils.
import { esc, ic, ligneTache, alertesDe, luLeTexte, doux, colonneDroite } from './accueil.js?v=14';
import { appareil, uaNavigateur, REPLI_IPHONE, REPLI_AGENDA_BUREAU } from './appareil.js?v=1'; // AGE3 : même choix iPhone / ordinateur que les mails (MAI1)
import { departBord } from './bord.js?v=1'; // relecture C80 (M2) : un geste parti de la bande du bord gauche est le retour, pas un changement de semaine

/** La semaine ou la date demandée (gardée ici, lue par jour.js pour construire l'adresse de la vue). */
export const choix = { lundi: /** @type {string | null} */ (null), jour: /** @type {string | null} */ (null) };
/** Paramètres de la vue « agenda » du cœur pour la page affichée (rdv = Agenda, date = Une date). */
export const paramsAgenda = (vue) => (vue === 'date' && choix.jour ? `&jour=${choix.jour}` : choix.lundi ? `&lundi=${choix.lundi}` : '');

const SORTIR = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 4.5h6v6M19.5 4.5 11 13M17.5 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8A1.5 1.5 0 0 1 6 6.5h4"/></svg>';
const pluriel = (n, mot) => `${n} ${mot}${n > 1 && !mot.endsWith('s') ? 's' : ''}`; // « rendez-vous » ne change pas
const hh = (h) => { const [a, b] = String(h).split(':'); return `${a.padStart(2, '0')}:${b}`; };
/** « 45 min », « 1 h », « 1 h 30 » ; rien si inconnue. */
export const dureeLisible = (m) => (m == null || m <= 0 ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`);
const ua = uaNavigateur;
/**
 * Le lien qui ouvre le rendez-vous hors de Mon QG (AGE3, G17) : iPhone = Calendrier à l'heure du rendez-vous (calshow:), sinon
 * l'appli Outlook ; ordinateur = Outlook du bureau sur le rendez-vous (outlook:EntryID), sinon le gros bouton « Ouvrir Outlook »
 * sur le calendrier. Jamais Outlook web (MAI1). Autre appareil : rien.
 */
export function lienExterne(e, u = ua()) {
  const a = appareil(u);
  if (a === 'iphone') return e.calendrier ? { href: e.calendrier, texte: 'Ouvrir dans Calendrier' } : { href: REPLI_IPHONE, texte: 'Ouvrir Outlook' };
  if (a === 'bureau') return e.bureau ? { href: e.bureau, texte: 'Ouvrir dans Outlook' } : { href: REPLI_AGENDA_BUREAU, texte: 'Ouvrir Outlook' };
  return null;
}

// barre du haut (rond retour, « … » avec Actualiser), bande hors ligne : les mêmes que Tout voir (public/tout.js)
const nav = (retour, etiquette) => `<div class="nav"><button class="rond-b retour4" ${retour} aria-label="${esc(etiquette)}">${ic('chevG')}</button><button class="rond-b ouvrir-menu" aria-label="Plus d’options" aria-expanded="false" aria-haspopup="menu">${ic('points')}</button>`
  + `<div class="menu" role="menu"><button role="menuitem" data-actualiser>${ic('actualiser')}Actualiser</button></div></div>`;
const horsLigne = (luLe) => `<div class="horsligne" role="status">${ic('nuage')}<span class="hl-hors">${luLe ? `Hors ligne · ${esc(luLeTexte(luLe))}.` : 'Hors ligne : tes gestes partiront au retour du réseau.'}</span></div>`;
const pied = '<button class="plus" data-ajouter aria-label="Ajouter">' + ic('plus') + '</button><div class="tirer" aria-hidden="true"><span class="roue"></span></div><div class="annonce" role="status" aria-live="polite"></div>';
const alertes = (d) => { const a = alertesDe(d); return a.length ? `<button class="ligne-bleue" data-alertes>${ic('alerte')}<span>À savoir (${a.length})</span></button>` : ''; };

/** Le bandeau de la semaine (lundi → dimanche) : aujourd'hui en pastille bleue (Agenda) ou en bleu (Une date, le jour choisi en pastille). */
export function bandeau(d) {
  const sem = Array.isArray(d.semaine) ? d.semaine : [];
  const date = d.mode === 'date';
  const jours = sem.map((j) => {
    const cls = date ? (j.choisi ? 'plein' : j.auj ? 'ajd' : '') : (j.auj ? 'auj' : '');
    const n = j.rdv == null ? 'rendez-vous inconnus' : j.rdv ? pluriel(j.rdv, 'rendez-vous') : 'aucun rendez-vous';
    return `<button class="sj ${cls}" data-date="${esc(j.date)}" aria-label="${esc(`${j.auj ? 'Aujourd’hui, ' : ''}${j.long || j.date}, ${n}`)}"${j.choisi || (!date && j.auj) ? ' aria-current="date"' : ''}>`
      + `<small aria-hidden="true">${esc(j.lettre)}</small><b aria-hidden="true">${esc(String(j.num))}</b><i class="${j.rdv ? 'on' : ''}" aria-hidden="true"></i></button>`;
  }).join('');
  return `<div class="sem-tete"><span class="sem-mois">${esc(d.mois ? d.mois.charAt(0).toUpperCase() + d.mois.slice(1) : '')}</span>`
    + `<button class="sem-fl" data-semaine="-1" aria-label="Semaine précédente">${ic('chevG')}</button><button class="sem-fl" data-semaine="1" aria-label="Semaine suivante">${ic('chevD')}</button></div>`
    + `<div class="semaine" role="group" aria-label="Semaine">${jours}</div>`;
}

/** Un rendez-vous (ligne fine, barre bleue) : toucher la ligne déplie sa carte. */
export function ligneRdv(e) {
  const h = e.journee ? 'Journée' : hh(e.debut);
  const sous = [e.lieu].filter(Boolean).map(esc).join(' · ');
  return `<li class="evt" data-rdv="${esc(e.id)}"><div class="evt-in" role="button" tabindex="0" aria-expanded="false" aria-label="${esc(`${e.titre}, ${e.journee ? 'toute la journée' : `à ${h}`}${e.duree ? `, ${dureeLisible(e.duree)}` : ''}`)}">`
    + `<span class="barre" aria-hidden="true"></span><span class="h">${esc(h)}${!e.journee && e.duree ? `<small>${esc(dureeLisible(e.duree))}</small>` : ''}</span>`
    + `<span class="evt-txt"><b>${esc(e.titre)}</b>${sous ? `<small>${sous}</small>` : ''}</span></div></li>`;
}

/** La carte dépliée d'un rendez-vous : rien à cocher ni à effacer (Outlook reste maître), seulement lire et ouvrir ailleurs. */
export function carteRdv(e, u = ua()) {
  const quand = e.journee ? 'Toute la journée' : `${hh(e.debut)}${e.fin ? ` – ${hh(e.fin)}` : ''}${e.duree ? ` · ${dureeLisible(e.duree)}` : ''}`;
  const l = lienExterne(e, u);
  return `<div class="pli evt-pli" role="group" aria-label="Détail du rendez-vous"><p class="p-infos">${esc(quand)}</p>`
    + (e.lieu ? `<p class="p-note">${esc(e.lieu)}</p>` : '')
    + (l ? `<a class="p-lien" href="${esc(l.href)}">${SORTIR}<span>${esc(l.texte)}</span></a>` : '<p class="p-infos">À changer dans ton agenda : Mon QG n’y touche pas.</p>')
    + '</div>';
}

const listeRdv = (l) => `<div class="carte"><ul class="evts">${l.map(ligneRdv).join('')}</ul></div>`;
const pasLu = (d) => `<div class="carte"><p class="pas-lu">${d.agenda === 'absent' ? 'Agenda Outlook pas branché sur cette version.' : 'Agenda pas lu pour l’instant.'}</p></div>`
  + (d.agenda === 'absent' ? '' : '<button class="p-lien lien-co outlook-co">Reconnecter Outlook</button>');

/**
 * Écran 09 « Agenda ».
 * @param {any} d vue « agenda » du cœur (mode semaine) @param {{ luLe?: string | null }} [o]
 */
export function pageAgenda(d, { luLe = null } = {}) {
  d = d || {};
  const jours = Array.isArray(d.jours) ? d.jours : null;
  const compte = d.total == null ? '?' : pluriel(d.total, 'rendez-vous');
  const corps = !jours ? pasLu(d)
    : jours.length ? jours.map((j) => `<button class="jour-t" data-date="${esc(j.date)}"><b>${esc(j.titre)}</b><span>${esc(pluriel(j.rendez_vous.length, 'rendez-vous'))}</span>${ic('chevD', 'chev')}</button>${listeRdv(j.rendez_vous)}`).join('')
      : `<div class="carte vide"><div class="tout-fait">${ic('agenda')}<b>Aucun rendez-vous</b><p>Rien dans ton agenda d’ici dimanche.</p></div></div>`;
  const l = lienExterne({ calendrier: d.calendrier || null, bureau: null });
  return `<div class="a4 agenda4${luLe ? ' vue-gardee' : ''}" data-aujourdhui="${esc(d.aujourdhui || '')}">${nav('data-retour', 'Retour à Aujourd’hui')}${horsLigne(luLe)}`
    + `<h1 class="titre"><span>Agenda</span><span class="compteur mot" aria-label="${esc(compte)}">${esc(compte)}</span></h1>${alertes(d)}`
    + bandeau(d) + corps
    + (l ? `<a class="lien-bas" href="${esc(l.href)}">${esc(l.texte)} ${SORTIR}</a>` : '')
    + pied + '</div>';
}

/** Écran 11 « Une date » : la date en titre, ses rendez-vous, puis « À faire ce jour-là ». */
export function pageDate(d, { luLe = null } = {}) {
  d = d || {};
  const rv = Array.isArray(d.rendez_vous) ? d.rendez_vous : null, t = Array.isArray(d.taches) ? d.taches : null;
  const sous = [rv ? pluriel(rv.length, 'rendez-vous') : 'rendez-vous : ?', t ? pluriel(t.length, 'tâche') : 'tâches : ?'].join(' · ');
  const passe = d.jour && d.aujourdhui && d.jour < d.aujourdhui;
  return `<div class="a4 agenda4 date4${luLe ? ' vue-gardee' : ''}" data-aujourdhui="${esc(d.aujourdhui || '')}" data-le-jour="${esc(d.jour || '')}">${nav('data-retour-agenda', 'Retour à l’agenda')}${horsLigne(luLe)}`
    + bandeau(d)
    + `<h1 class="fiche-titre" tabindex="-1" id="date-titre">${esc(d.titre || '')}</h1><p class="fiche-sous">${esc(d.nom && d.nom !== d.titre ? `${d.nom} · ${sous}` : sous)}</p>${alertes(d)}`
    + '<div class="section petite"><h2>Rendez-vous</h2></div>'
    + (!rv ? pasLu(d) : rv.length ? listeRdv(rv) : '<div class="carte"><p class="pas-lu">Aucun rendez-vous ce jour-là.</p></div>')
    + `<div class="section petite"><h2>${passe ? 'Encore à faire de ce jour-là' : 'À faire ce jour-là'}</h2></div>`
    + (!t ? '<div class="carte"><p class="pas-lu">Pas lu pour l’instant.</p></div>'
      : t.length ? `<div class="carte taches-tout"><ul class="liste afaire-liste date-liste" aria-label="À faire ce jour-là">${t.map((x) => ligneTache(x, { enRetard: passe })).join('')}</ul></div>`
        : '<div class="carte"><p class="pas-lu">Rien de prévu ce jour-là.</p></div>')
    + '<ul class="faites-liste" hidden aria-hidden="true"></ul>' + pied + '</div>';
}

/** Chargement : la forme de la page en gris pâle, sans aucun chiffre. */
export function squeletteAgenda() {
  const l = (w) => `<div class="sq-ligne"><span class="c"></span><span><span class="sq" style="width:${w}px;height:19px"></span><span class="sq" style="width:${w - 90}px;height:16px;margin-top:6px"></span></span></div>`;
  return '<div class="a4 agenda4 charge" aria-busy="true" aria-label="Chargement"><div class="nav"><span class="rond-b"></span></div>'
    + '<h1 class="titre"><span class="sq" style="width:150px;height:34px"></span></h1><div class="semaine sq-semaine">' + '<span class="sq"></span>'.repeat(7) + '</div>'
    + `<div class="section petite"><span class="sq" style="width:130px;height:22px"></span></div><div class="carte">${[210, 170].map(l).join('')}</div></div>`;
}

/** Referme la carte d'un rendez-vous ouverte. */
const fermer = (racine) => racine.querySelectorAll('.evt.ouverte').forEach((li) => { li.classList.remove('ouverte'); li.querySelector('.evt-pli')?.remove(); li.querySelector('.evt-in')?.setAttribute('aria-expanded', 'false'); });

/**
 * Gestes propres à l'agenda (le reste, menu, cases, balayages, carte d'une tâche, vient de brancherAccueil dans jour.js).
 * @param {HTMLElement} racine la page (.agenda4) @param {{ charger: (vue: string) => any, donnees: () => any }} o
 */
export function brancherAgenda(racine, o) {
  if (!racine) return;
  const d = o.donnees() || {};
  const vue = racine.classList.contains('date4') ? 'date' : 'rdv';
  const ouvrirDate = (j) => { choix.jour = j; choix.lundi = null; if (typeof scrollTo === 'function') scrollTo(0, 0); o.charger('date'); };
  const changerSemaine = (n) => {
    const plus = (j, k) => { const x = new Date(j + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
    if (vue === 'date' && choix.jour) choix.jour = plus(choix.jour, 7 * n); else choix.lundi = plus(d.lundi || d.aujourdhui, 7 * n);
    o.charger(vue);
  };
  const basculer = (li) => {
    const ouverte = li.classList.contains('ouverte');
    fermer(racine);
    if (ouverte) return;
    const e = [...(d.jours || []).flatMap((j) => j.rendez_vous || []), ...(d.rendez_vous || [])].find((x) => x.id === li.dataset.rdv);
    if (!e) return;
    li.insertAdjacentHTML('beforeend', carteRdv(e));
    li.classList.add('ouverte');
    li.querySelector('.evt-in').setAttribute('aria-expanded', 'true');
  };
  racine.addEventListener('click', (ev) => {
    const t = /** @type {HTMLElement} */ (ev.target);
    if (t.closest('[data-retour]')) { choix.lundi = null; choix.jour = null; return; } // retour à l'accueil : la prochaine ouverture repart de cette semaine
    const j = t.closest('.semaine [data-date], .jour-t[data-date]');
    if (j) { ev.preventDefault(); ouvrirDate(j.getAttribute('data-date')); return; }
    const s = t.closest('[data-semaine]');
    if (s) { ev.preventDefault(); changerSemaine(Number(s.getAttribute('data-semaine'))); return; }
    if (t.closest('[data-retour-agenda]')) { ev.preventDefault(); choix.lundi = d.lundi || null; choix.jour = null; o.charger('rdv'); return; }
    const evt = t.closest('.evt-in');
    if (evt) basculer(evt.closest('.evt'));
  });
  racine.addEventListener('keydown', (ev) => {
    const t = /** @type {HTMLElement} */ (ev.target);
    if (t.closest && t.closest('.evt-in') && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); basculer(t.closest('.evt')); return; }
    if (ev.key === 'Escape' && racine.querySelector('.evt.ouverte')) { const li = racine.querySelector('.evt.ouverte'); fermer(racine); li.querySelector('.evt-in')?.focus(); return; }
    // flèches dans le bandeau : d'un jour à l'autre
    if (t.closest && t.closest('.semaine') && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
      const b = [...racine.querySelectorAll('.semaine [data-date]')], i = b.indexOf(t.closest('[data-date]'));
      const k = b[i + (ev.key === 'ArrowRight' ? 1 : -1)];
      if (k) { ev.preventDefault(); /** @type {HTMLElement} */ (k).focus(); }
    }
  });
  // glisser le bandeau à gauche ou à droite : semaine suivante ou précédente (les flèches fines font la même chose)
  const sem = racine.querySelector('.semaine');
  let x0 = null, y0 = 0;
  if (sem) {
    sem.addEventListener('pointerdown', (ev) => { x0 = !colonneDroite() && departBord({ x: ev.clientX, type: ev.pointerType, doux: doux() }) ? null : ev.clientX; y0 = ev.clientY; });
    sem.addEventListener('pointerup', (ev) => {
      if (x0 == null) return;
      const dx = ev.clientX - x0, dy = ev.clientY - y0; x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { sem.dataset.glisse = '1'; setTimeout(() => { delete sem.dataset.glisse; }, 0); changerSemaine(dx < 0 ? 1 : -1); }
    });
    sem.addEventListener('click', (ev) => { if (sem.dataset.glisse) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  }
  if (vue === 'date') { const h = racine.querySelector('#date-titre'); if (h && typeof h.focus === 'function') h.focus({ preventScroll: true }); }
}
