// Mon QG — lot 6 de la refonte : écran « Fait tout seul » (spec É7, maquette v4 « Mon QG a fait ça tout seul », cahier ECR18,
// REL2, TAC4). Ce que Mon QG a fait sans Franck aujourd'hui et les 7 jours d'avant, le plus récent en haut, rangé par jour,
// une coche verte par ligne, l'heure à droite et « Annuler » discret. Toucher une ligne la déplie : la preuve en entier, ce que
// fait « Annuler », le lien vers la preuve s'il existe. « Annuler » = action annuler_fait_seul (inchangée), un seul envoi.
// Une donnée illisible se dit en clair (DON1). Rendu pur (tests sans navigateur) ; les échanges passent par les outils de jour.js.
import { esc, chiffre } from './accueil.js?v=14';
import { ic, tete6, pied6, squelette6 } from './reponses.js?v=2';

const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const surLien = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : null);
// un mail Outlook s'ouvre dans l'appli Outlook (MAI1, o.mail de jour.js), jamais dans Outlook web
const lienOutlook = (u) => /^https:\/\/(outlook\.(office365|office|live)\.com|[^/]*\.outlook\.com)\//i.test(String(u || ''));

function ligneAuto(l) {
  const lien = surLien(l.lien);
  return `<li class="auto" data-fs="${esc(l.id)}">`
    + `<button class="auto-corps" aria-expanded="false">${ic('ok')}<span class="auto-txt"><span class="t">${esc(l.titre)}</span>${l.sous ? `<span class="s">${esc(l.sous)}</span>` : ''}</span></button>`
    + `<span class="droite"><span class="h">${esc(l.heure || '')}</span><button class="defaire" data-defaire aria-label="${esc(`Annuler : ${l.titre}${l.sous ? `, ${l.sous}` : ''}`)}">Annuler</button></span>`
    + `<div class="auto-pli" hidden>${(l.details || []).map((x) => `<p>${esc(x)}</p>`).join('')}${lien ? (lienOutlook(lien) ? `<button class="auto-lien" data-preuve="${esc(lien)}">${ic('lien')}Voir la preuve</button>` : `<a class="auto-lien" href="${esc(lien)}" target="_blank" rel="noopener">${ic('lien')}Voir la preuve</a>`) : ''}</div>`
    + '</li>';
}

/**
 * Page « Fait tout seul ».
 * @param {{ aujourdhui?: string, total?: number | null, jours?: any[] | null, manque?: any[], fait_seul?: any[] }} d vue « faitseul »
 */
export function pageFaitSeul(d) {
  d = d || {};
  const jours = Array.isArray(d.jours) ? d.jours : null;
  const n = jours ? jours.reduce((s, j) => s + (j.lignes || []).length, 0) : null;
  const corps = jours === null
    ? `<div style="height:14px"></div><div class="carte"><p class="pas-lu">${esc(((d.manque || [])[0] || {}).texte || 'Je n’arrive pas à lire ce que Mon QG a fait seul pour l’instant.')}</p></div>`
    : jours.length ? jours.map((j) => `<div class="section petite"><h2>${esc(j.titre)}</h2></div><div class="carte"><ul class="auto-liste" aria-label="${esc(j.titre)}">${(j.lignes || []).map(ligneAuto).join('')}</ul></div>`).join('')
      : `<div style="height:14px"></div><div class="carte"><div class="tout-fait p6-vide">${ic('faitseul')}<b>Rien ces 7 derniers jours</b><p>Quand Mon QG fait une chose sans toi, elle s’affiche ici, avec « Annuler ».</p></div></div>`;
  return `<div class="a4 p6 faitseul6" data-aujourdhui="${esc(d.aujourdhui || '')}">${tete6()}`
    + `<h1 class="titre"><span>Fait tout seul</span><span class="compteur mot" data-compteur aria-label="${esc(n == null ? 'nombre inconnu' : `${n} ${pluriel(n, 'action')}`)}">${esc(n == null ? '?' : `${chiffre(n)} ${pluriel(n, 'action')}`)}</span></h1>`
    + '<p class="sous-titre">Ce que Mon QG a fait sans toi.</p>' + corps + pied6 + '</div>';
}
export const squeletteFaitSeul = () => squelette6('faitseul6', 190);

function compter(racine) {
  const n = racine.querySelectorAll('.auto:not(.annulee)').length;
  const c = racine.querySelector('[data-compteur]');
  if (c && c.textContent !== '?') { c.textContent = `${n} ${pluriel(n, 'action')}`; c.setAttribute('aria-label', `${n} ${pluriel(n, 'action')}`); }
}

/**
 * @param {HTMLElement} racine la page (.faitseul6)
 * @param {{ action: Function, toast: Function, mail?: Function }} o outils de jour.js
 */
export function brancherFaitSeul(racine, o) {
  if (!racine || racine.dataset.branche) return;
  racine.dataset.branche = '1';
  racine.addEventListener('click', async (e) => {
    const li = e.target.closest('.auto');
    if (!li) return;
    const corps = e.target.closest('.auto-corps');
    if (corps) {
      const ouvrir = corps.getAttribute('aria-expanded') !== 'true';
      corps.setAttribute('aria-expanded', String(ouvrir)); li.classList.toggle('ouverte', ouvrir); li.querySelector('.auto-pli').hidden = !ouvrir;
      return;
    }
    const preuve = e.target.closest('[data-preuve]');
    if (preuve) { if (o.mail) o.mail(preuve.dataset.preuve); return; }
    const b = e.target.closest('[data-defaire]');
    if (!b || b.disabled || li.classList.contains('annulee')) return; // un seul envoi par appui
    b.disabled = true;
    const r = await o.action({ action: 'annuler_fait_seul', id: li.dataset.fs }, null);
    if (!r || r.ok === false) { b.disabled = false; if (r && r.message) o.toast(r.message); return; }
    if (r.horsligne) { b.textContent = 'Partira'; o.toast('Pas de réseau : « Annuler » partira à son retour'); return; }
    li.classList.add('annulee'); b.textContent = 'Annulé'; b.setAttribute('aria-label', 'Annulé');
    compter(racine);
    o.toast(r.message || 'Annulé');
  });
}
