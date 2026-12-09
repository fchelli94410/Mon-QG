// Mon QG — lot 2 de la refonte : écran « Tout voir » (spec É2, maquette v4 écran 03, cahier TAC7, TAC8, ORA2, ECR5, ECR9, ECR16,
// ECR20, DON1). En haut : rond retour, « Tout voir » et le compteur (= retard + aujourd'hui, le même nombre que l'accès de
// l'accueil, Q3). Sections : En retard, Aujourd'hui (ordre TAC8 du serveur, balayages et case de l'accueil), Demain et Cette
// semaine (rangés par date, C29), puis « Ailleurs » : Un jour, Idées (lien, ECR5), Fait seul, Parler avec Siri (ORA2, C39).
// Une donnée illisible s'écrit « ? » (jamais un faux 0) ; Idées sans nombre si Notion n'a pas répondu à temps (Q2).
// Rendu pur (lu par les tests sans navigateur). Les gestes viennent de brancherAccueil (public/accueil.js) et de jour.js.
import { esc, ic, etoile, pastille, chiffre, ligneTache, alertesDe, luLeTexte } from './accueil.js?v=14';

// lot 7 : roue des réglages (même trait que les icônes de la maquette v4)
const REGLAGE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2.75v2.5M12 18.75v2.5M4.75 12h-2M21.25 12h-2M6.4 6.4 4.95 4.95M19.05 19.05 17.6 17.6M6.4 17.6l-1.45 1.45M19.05 4.95 17.6 6.4"/></svg>';
const sectionTitre =(icone, titre, n, cls = '') => `<div class="section petite sec-icone ${cls}">${icone}<h2>${esc(titre)}</h2><span class="n" aria-label="${esc(n == null ? 'nombre inconnu' : `${n}`)}">${esc(chiffre(n))}</span></div>`;
const carteListe = (lignes, cls, nom) => `<div class="carte taches-tout"><ul class="liste ${cls}" aria-label="${esc(nom)}">${lignes.map(ligneTache).join('')}</ul></div>`;
const lien = (attr, icone, nom, n) => `<button class="a-ligne" ${attr}>${pastille(icone)}<span class="nom">${esc(nom)}</span>${n == null ? '' : `<span class="nb">${esc(String(n))}</span>`}${ic('chevD', 'chev')}</button>`;

/** Données de la vue « tout », ou de la vue « jour » (hors ligne : dernière journée gardée) mises à la même forme. */
export function formeTout(d) {
  d = d || {};
  if (Array.isArray(d.sections)) return d;
  const lignes = Array.isArray(d.lignes) ? d.lignes : [];
  const fs = Array.isArray(d.fait_seul) ? d.fait_seul.length : null;
  return {
    aujourdhui: d.aujourdhui, total: lignes.length, manque: d.manque, alertes_robots: d.alertes_robots,
    sections: [{ cle: 'retard', titre: 'En retard', lignes: lignes.filter((l) => Number(l.retard) > 0) }, { cle: 'jour', titre: 'Aujourd’hui', lignes: lignes.filter((l) => !(Number(l.retard) > 0)) },
      { cle: 'demain', titre: 'Demain', lignes: null }, { cle: 'semaine', titre: 'Cette semaine', lignes: null }],
    ailleurs: { un_jour: null, idees: null, fait_seul: fs }
  };
}

/**
 * É2 « Tout voir ».
 * @param {any} d vue « tout » du cœur (ou vue « jour » gardée sur l'appareil) @param {{ luLe?: string | null }} [o]
 */
export function toutVoir(d, { luLe = null } = {}) {
  const v = formeTout(d);
  const s = Object.fromEntries((v.sections || []).map((x) => [x.cle, x.lignes]));
  const retard = s.retard || [], jour = s.jour || [];
  const alertes = alertesDe(v);
  const a = v.ailleurs || {};
  const autre = (cle, icone, titre) => (s[cle] === null || s[cle] === undefined
    ? sectionTitre(icone, titre, null) + '<div class="carte"><p class="pas-lu">Pas lu pour l’instant.</p></div>'
    : s[cle].length ? sectionTitre(icone, titre, s[cle].length) + carteListe(s[cle], 'autre-liste', titre) : '');
  return `<div class="a4 tout4${luLe ? ' vue-gardee' : ''}" data-aujourdhui="${esc(v.aujourdhui || '')}" data-fait="" data-total="${retard.length + jour.length}">`
    + `<div class="nav"><button class="rond-b retour4" data-retour aria-label="Retour à Aujourd’hui">${ic('chevG')}</button><button class="rond-b ouvrir-menu" aria-label="Plus d’options" aria-expanded="false" aria-haspopup="menu">${ic('points')}</button>`
    + `<div class="menu" role="menu"><button role="menuitem" data-actualiser>${ic('actualiser')}Actualiser</button></div></div>`
    + `<div class="horsligne" role="status">${ic('nuage')}<span class="hl-hors">${luLe ? `Hors ligne · ${esc(luLeTexte(luLe))}. Tes gestes partiront au retour du réseau.` : 'Hors ligne : tes gestes partiront au retour du réseau.'}</span>${luLe ? `<span class="hl-maj">${esc(luLeTexte(luLe))} · mise à jour…</span>` : ''}</div>`
    + `<h1 class="titre"><span>Tout voir</span><span class="compteur" data-compteur aria-label="${esc(`${chiffre(v.total)} à faire`)}">${esc(chiffre(v.total))}</span></h1>`
    + (alertes.length ? `<button class="ligne-bleue" data-alertes>${ic('alerte')}<span>À savoir (${alertes.length})</span></button>` : '')
    + (retard.length ? sectionTitre(ic('alerte'), 'En retard', retard.length, 'rouge') + carteListe(retard, 'afaire-liste', 'En retard') : '')
    + sectionTitre(etoile(), 'Aujourd’hui', jour.length)
    + (jour.length ? carteListe(jour, 'afaire-liste', 'Aujourd’hui')
      : `<div class="carte vide"><div class="tout-fait">${ic('boite')}<b>Rien à faire ici</b><p>${retard.length ? 'Seulement le retard, au-dessus.' : alertes.length ? 'Rien à faire ici pour l’instant.' : 'Tout est à jour. Mon QG te prévient dès qu’il y a du nouveau.'}</p></div></div>`)
    + autre('demain', ic('lever'), 'Demain') + autre('semaine', ic('agenda'), 'Cette semaine')
    + '<ul class="faites-liste" hidden aria-hidden="true"></ul>'
    + '<div class="section petite"><h2>Ailleurs</h2></div><nav class="carte acces" aria-label="Ailleurs">'
    + lien('data-vue="programme" data-periode-lien="sansdate"', 'unjour', 'Un jour', a.un_jour === undefined ? null : chiffre(a.un_jour))
    + lien('data-vue="idees"', 'idee', 'Idées', a.idees == null ? null : a.idees) // Q2 : sans nombre si Notion n'a pas répondu
    + lien('data-vue="faitseul"', 'faitseul', 'Fait seul', a.fait_seul == null ? null : a.fait_seul)
    + `<a class="a-ligne lien-bas" href="/siri.html">${pastille('onde')}<span class="nom">Parler avec Siri</span>${ic('chevD', 'chev')}</a>` // ORA2
    + `<button class="a-ligne" data-vue="reglages"><span class="pastille">${REGLAGE}</span><span class="nom">Réglages</span>${ic('chevD', 'chev')}</button></nav>` // lot 7 (ECR20)
    + `<button class="plus" data-ajouter aria-label="Ajouter">${ic('plus')}</button>`
    + '<div class="tirer" aria-hidden="true"><span class="roue"></span></div><div class="annonce" role="status" aria-live="polite"></div></div>';
}

/** Chargement : la forme de la page en gris pâle, sans aucun chiffre. */
export function squeletteTout() {
  const l = (w) => `<div class="sq-ligne"><span class="c"></span><span><span class="sq" style="width:${w}px;height:19px"></span><span class="sq" style="width:${w - 90}px;height:16px;margin-top:6px"></span></span></div>`;
  return '<div class="a4 tout4 charge" aria-busy="true" aria-label="Chargement"><div class="nav"><span class="rond-b"></span></div>'
    + '<h1 class="titre"><span class="sq" style="width:170px;height:34px"></span></h1>'
    + [1, 2].map(() => `<div class="section petite"><span class="sq" style="width:130px;height:22px"></span></div><div class="carte">${[210, 170].map(l).join('')}</div>`).join('') + '</div>';
}

/** Le compteur du titre et les nombres des sections suivent les gestes (Fait, Plus tard, Annuler) sans relire la page. */
export function brancherTout(racine) {
  if (!racine || typeof MutationObserver === 'undefined') return;
  const compter = () => {
    const n = racine.querySelectorAll('.afaire-liste > .tache:not(.faite):not(.partie)').length;
    const c = racine.querySelector('[data-compteur]');
    if (c && c.textContent !== '?' && c.textContent !== String(n)) { c.textContent = String(n); c.setAttribute('aria-label', `${n} à faire`); }
    racine.querySelectorAll('.carte.taches-tout').forEach((carte) => {
      const titre = carte.previousElementSibling, nb = titre && titre.querySelector('.n');
      const k = carte.querySelectorAll('.liste > .tache:not(.faite):not(.partie)').length;
      if (nb && nb.textContent !== String(k)) { nb.textContent = String(k); nb.setAttribute('aria-label', String(k)); }
    });
  };
  new MutationObserver(compter).observe(racine, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
}
