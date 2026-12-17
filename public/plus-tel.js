// Mon QG — C123 (B1, B3, J2 ; 14/12, audit docs/AUDIT-ECRANS-TELEPHONE-2026-12-14.md) : l'onglet « Plus » de l'iPhone. Les accès
// qui étaient sur l'accueil et dans « Tout voir › Ailleurs » se rangent ici, une ligne de 56 px chacun : d'abord ceux qui ont
// quelque chose (avec leur nombre), puis une seule ligne « Rien en attente : … » (chaque nom reste un lien, comme R5 de
// l'ordinateur), enfin les pages sans nombre (Tout voir, Réglages, Parler avec Siri, venu de la feuille Ajouter). Nombres : la vue
// « huit » du cœur (mêmes nombres que le Résumé de l'ordinateur) ; une source pas lue s'écrit « — », jamais un faux 0 (DON1).
// Rendu pur (tests sans navigateur) ; les liens [data-vue] sont branchés par jour.js (brancher).
import { esc, ic, pastille, ligneTache } from './accueil.js?v=17';
import { tete6 } from './reponses.js?v=4'; // en-tête commun (menu « Actualiser » que brancherAccueil attend) ; caché sur le téléphone (B2)

const REGLAGE = '<span class="pastille"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2.75v2.5M12 18.75v2.5M4.75 12h-2M21.25 12h-2M6.4 6.4 4.95 4.95M19.05 19.05 17.6 17.6M6.4 17.6l-1.45 1.45M19.05 4.95 17.6 6.4"/></svg></span>';
/** [vue, nom, clé du nombre dans « tuiles », icône] : l'ordre de la page. */
export const ACCES = [['rdv', 'Agenda', 'agenda', 'agenda'], ['reponses', 'Réponses prêtes', 'reponses', 'mail'], ['idees', 'Idées', 'idees', 'idee'],
  ['unjour', 'Un jour', 'unjour', 'unjour'], ['asavoir', 'À savoir', 'asavoir', 'alerte'], ['faitseul', 'Fait seul', 'faitseul', 'faitseul']];
const attr = (v) => (v === 'asavoir' ? 'data-asavoir' : `data-vue="${v}"`);
const ligne = (a, n) => `<button class="a-ligne" ${attr(a[0])}>${pastille(a[3])}<span class="nom">${esc(a[1])}</span>${n === undefined ? '' : `<span class="nb">${n == null ? '—' : esc(String(n))}</span>`}${ic('chevD', 'chev')}</button>`;

/** La page « Plus ». @param {any} d vue « huit » du cœur */
export function pagePlus(d) {
  const t = (d && d.tuiles) || {};
  const avec = ACCES.filter(([, , k]) => t[k] !== 0), zero = ACCES.filter(([, , k]) => t[k] === 0);
  const rien = zero.length ? `<p class="plus-rien">Rien en attente : ${zero.map((a) => `<button class="lien-b" ${attr(a[0])}>${esc(a[1])}</button>`).join(', ')}.</p>` : '';
  return `<div class="a4 p6 plus-tel" data-aujourdhui="${esc((d && d.aujourdhui) || '')}">${tete6()}<h1 class="titre"><span>Plus</span></h1>`
    + `<nav class="carte acces" aria-label="Mes listes">${avec.map((a) => ligne(a, t[a[2]])).join('')}</nav>${rien}`
    + '<div class="section petite"><h2>Ailleurs</h2></div><nav class="carte acces" aria-label="Ailleurs">'
    + `<a class="a-ligne lien-bas" href="/a-toi">${pastille('alerte')}<span class="nom">À toi de faire</span>${ic('chevD', 'chev')}</a>` // D225 : demandes de l'appli à l'utilisateur
    + `<button class="a-ligne" data-vue="faire">${pastille('liste')}<span class="nom">Tout voir</span>${ic('chevD', 'chev')}</button>`
    + `<a class="a-ligne lien-bas" href="/notifications.html">${pastille('alerte')}<span class="nom">Recevoir les alertes sur ce téléphone</span>${ic('chevD', 'chev')}</a>` // V4 point 34 : seul accès depuis l'appli installée (pas de barre d'adresse)
    + `<a class="a-ligne lien-bas" href="/siri.html">${pastille('onde')}<span class="nom">Parler avec Siri</span>${ic('chevD', 'chev')}</a>` // ORA2 : venu de la feuille Ajouter (J2)
    + `<button class="a-ligne" data-vue="reglages">${REGLAGE}<span class="nom">Réglages</span>${ic('chevD', 'chev')}</button></nav>`
    + '<p class="tel-actualiser"><button class="lien-b" data-actualiser-bas>Actualiser</button></p><div class="annonce" role="status" aria-live="polite"></div></div>';
}
/**
 * M1 (relecture C123) : « Un jour » sur l'iPhone, au style des autres pages (et non l'ancien Programme) : les actions sans date,
 * une ligne chacune (rond Fait, toucher = la fiche pour lui donner un jour). Vue « programme », période « sans date ».
 * @param {any} d
 */
export function pageUnJour(d) {
  const l = ((d && d.groupes) || []).flatMap((g) => g.cartes || []);
  return `<div class="a4 p6 unjour-tel" data-aujourdhui="${esc((d && d.aujourdhui) || '')}">${tete6()}<h1 class="titre"><span>Un jour</span><span class="compteur">${l.length}</span></h1>`
    + '<p class="unjour-aide">Sans date. Touche une ligne pour lui donner un jour ; Claude te les repropose au tri.</p>'
    + (l.length ? `<div class="carte taches-tout"><ul class="liste afaire-liste" aria-label="Un jour">${l.map((x) => ligneTache(x)).join('')}</ul></div>`
      : `<div class="carte vide"><div class="tout-fait">${ic('boite')}<b>Rien sans date</b><p>Tout ce que tu as noté a un jour.</p></div></div>`)
    + '<p class="tel-actualiser"><button class="lien-b" data-actualiser-bas>Actualiser</button></p><div class="tirer" aria-hidden="true"><span class="roue"></span></div><div class="annonce" role="status" aria-live="polite"></div></div>';
}
export const squeletteUnJour = () => '<div class="a4 p6 unjour-tel charge" aria-busy="true" aria-label="Chargement"><h1 class="titre"><span>Un jour</span></h1>'
  + `<div class="carte">${[200, 160, 220].map((w) => `<div class="sq-ligne"><span class="c"></span><span><span class="sq" style="width:${w}px;height:19px"></span></span></div>`).join('')}</div></div>`;
export const squelettePlus = () => '<div class="a4 p6 plus-tel charge" aria-busy="true" aria-label="Chargement"><h1 class="titre"><span>Plus</span></h1>'
  + `<div class="carte">${[160, 190, 120, 150].map((w) => `<div class="sq-ligne"><span class="c"></span><span><span class="sq" style="width:${w}px;height:19px"></span></span></div>`).join('')}</div></div>`;

/** @param {HTMLElement} racine @param {any} o outils de jour.js */
export function brancherPlus(racine, o) {
  if (!racine) return;
  racine.addEventListener('click', (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (t.closest('[data-asavoir]')) { o.etat.asavoirDe = { source: 'huit', extra: '' }; window.scrollTo(0, 0); o.charger('asavoir'); return; }
    if (t.closest('[data-actualiser-bas]')) o.charger();
  });
}
