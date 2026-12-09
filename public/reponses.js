// Mon QG — lot 6 de la refonte : écran « Réponses prêtes » (maquette v4 « Réponse prête », cahier ECR11, DON1, MAI1).
// Style Mail iOS / Things 3 : une ligne fine par réponse (de qui, l'objet, deux lignes du mail reçu en gris, l'heure à droite) ;
// toucher une ligne la déplie en carte : le mail reçu en bref, la réponse préparée en entier, « Ouvrir dans Outlook »,
// « Modifier » (le texte est réécrit dans le brouillon Outlook) et « Pas de réponse » (la ligne sort, « Annuler » 4 s).
// L'appli n'envoie JAMAIS rien : c'est Franck qui envoie depuis Outlook. Elle n'efface jamais rien dans Outlook.
// Une donnée illisible se dit en clair (DON1), jamais une liste vide ni un faux 0. Rendu pur (tests sans navigateur) ;
// les échanges passent par les outils de jour.js (action, toast, mail…) : pas d'import circulaire.
import { esc, ic as ic4, chiffre } from './accueil.js?v=10';

// Icônes du lot 6 absentes de l'accueil (même trait que la maquette v4) ; les autres viennent de public/accueil.js.
const P6 = {
  personne: '<circle cx="12" cy="8.5" r="3.75"/><path d="M4.75 20a7.25 7.25 0 0 1 14.5 0"/>',
  sortir: '<path d="M13.5 4.5h6v6M19.5 4.5 11 13"/><path d="M17.5 13.5v4.25a1.75 1.75 0 0 1-1.75 1.75H6.25a1.75 1.75 0 0 1-1.75-1.75V8.25A1.75 1.75 0 0 1 6.25 6.5h4.25"/>',
  robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4.5V8M9.5 13h.01M14.5 13h.01M9.5 16.25h5"/>',
  info: '<circle cx="12" cy="12" r="8.75"/><path d="M12 11v5.5M12 7.75v.2"/>'
};
export const ic = (n, cls = '') => (P6[n] ? `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P6[n]}</svg>` : ic4(n, cls));
export const pastille = (n) => `<span class="pastille">${ic(n)}</span>`;

const HEURE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false });
const JOUR = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const COURT = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });
const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;

/** L'heure de la ligne : « 10:12 » le jour même, « Hier », sinon « 8 déc. » (heure de Paris, comme l'accueil). */
export function quandCourt(iso, auj) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(+d)) return '';
  const j = JOUR.format(d);
  if (auj && j === auj) return HEURE.format(d);
  const hier = auj ? new Date(Date.parse(auj + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10) : '';
  return j === hier ? 'Hier' : COURT.format(d);
}

/** La réponse en paragraphes (lignes vides = paragraphes, retours simples gardés). */
export const paragraphes = (t) => String(t || '').trim().split(/\n\s*\n/).map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');

const champ = (icone, nom, val) => `<div class="g-ligne haute">${pastille(icone)}<span class="nom"><small>${esc(nom)}</small>${esc(val)}</span></div>`;

function ligneReponse(r, auj) {
  const de = r.de || 'Mail reçu';
  const objet = r.objet || r.titre || 'Sans objet';
  const extrait = r.en_bref || (r.lu ? '' : 'Texte pas lu pour l’instant.');
  const vide = r.modifiable && !String(r.reponse || '').trim(); // réponse vide : rien n'a été changé dans Outlook
  const reponse = r.reponse && !vide
    ? `<div class="apercu" data-texte>${paragraphes(r.reponse)}</div>`
    : `<div class="apercu pas-lu-r"><small>Ta réponse</small><p>${esc(vide ? 'La réponse est vide : touche « Modifier » pour l’écrire.' : r.apercu || (r.lu ? 'Elle a été changée dans Outlook : ouvre le brouillon pour la lire.' : 'Outlook ne l’a pas encore donnée : ouvre le brouillon pour la lire.'))}</p></div>`;
  return `<li class="rp" data-id="${esc(r.id)}">`
    + `<button class="rp-ligne" aria-expanded="false"><span class="rp-haut"><span class="rp-de">${esc(de)}</span><span class="rp-h">${esc(quandCourt(r.recu_le || r.cree, auj))}</span></span>`
    + `<span class="rp-objet">${esc(objet)}</span>${extrait ? `<span class="rp-extrait">${esc(extrait)}</span>` : ''}</button>`
    + '<div class="rp-carte" hidden>'
    + '<p class="p6-sec">Le mail reçu</p>'
    + `<div class="groupe">${champ('personne', 'De', de)}${r.en_bref ? champ('mail', 'En bref', r.en_bref) : champ('mail', 'Objet', objet)}</div>`
    + '<p class="p6-sec">Ta réponse, prête</p>' + reponse
    + `<div class="rp-modif" hidden><label class="p6-cache" for="rp-t-${esc(r.id)}">Ta réponse</label><textarea class="rp-texte" id="rp-t-${esc(r.id)}" rows="7"></textarea>`
    + '<div class="deux"><button class="btn-texte" data-rp-laisser>Laisser</button><button class="btn-texte fort" data-rp-garder>Enregistrer</button></div></div>'
    + `<p class="rassure">${ic('signet')}Brouillon Outlook : rien ne part sans toi.</p>`
    + `<div class="rp-actions">${r.lien ? `<button class="btn-large" data-rp-ouvrir>${ic('sortir')}Ouvrir dans Outlook</button>` : '<p class="p6-note">Lien du brouillon pas lu : il est dans Outlook, dans « Brouillons ».</p>'}`
    + `<div class="deux">${r.modifiable ? '<button class="btn-texte" data-rp-modifier>Modifier</button>' : '<span></span>'}<button class="btn-texte efface" data-rp-pas>Pas de réponse</button></div></div>`
    + '</div></li>';
}

const manques = (m) => (Array.isArray(m) && m.length ? `<div class="p6-manque" role="status">${m.map((x) => `<p>${ic('alerte')}<span>${esc(typeof x === 'string' ? x : x && x.texte)}</span></p>`).join('')}</div>` : '');

/** En-tête commun des pages du lot 6 : rond retour, « … » (Actualiser), bande hors ligne. */
export const tete6 = () => `<div class="nav"><button class="rond-b retour4" data-retour aria-label="Retour à Aujourd’hui">${ic('chevG')}</button><button class="rond-b ouvrir-menu" aria-label="Plus d’options" aria-expanded="false" aria-haspopup="menu">${ic('points')}</button>`
  + `<div class="menu" role="menu"><button role="menuitem" data-actualiser>${ic('actualiser')}Actualiser</button></div></div>`
  + `<div class="horsligne" role="status">${ic('nuage')}<span class="hl-hors">Hors ligne : tes gestes partiront au retour du réseau.</span></div>`;
export const pied6 = '<div class="tirer" aria-hidden="true"><span class="roue"></span></div><div class="annonce" role="status" aria-live="polite"></div>';

/**
 * Page « Réponses prêtes ».
 * @param {{ aujourdhui?: string, total?: number | null, reponses?: any[] | null, manque?: any[] }} d vue « reponses » du cœur
 */
export function pageReponses(d) {
  d = d || {};
  const l = Array.isArray(d.reponses) ? d.reponses : null;
  const n = l ? (Number.isFinite(d.total) ? Number(d.total) : l.length) : null; // toutes les réponses prêtes, même au-delà des 20 montrées
  const plus = l && n > l.length ? `<p class="p6-note">${l.length} sur ${n} montrées : les plus anciennes d’abord.</p>` : '';
  const corps = l === null
    ? '<div class="carte"><p class="pas-lu">Je n’arrive pas à lire les réponses prêtes pour l’instant.</p></div>'
    : l.length ? `<div class="carte p6-liste"><ul class="rp-liste" aria-label="Réponses prêtes">${l.map((r) => ligneReponse(r, d.aujourdhui)).join('')}</ul></div>`
      : `<div class="carte"><div class="tout-fait p6-vide">${ic('mail')}<b>Aucune réponse prête</b><p>Quand Mon QG prépare la réponse à un mail, elle arrive ici.</p></div></div>`;
  return `<div class="a4 p6 reponses6" data-aujourdhui="${esc(d.aujourdhui || '')}" data-total="${n == null ? '' : n}">${tete6()}`
    + `<h1 class="titre"><span>Réponses prêtes</span><span class="compteur" data-compteur aria-label="${esc(n == null ? 'nombre inconnu' : `${n} ${pluriel(n, 'réponse')}`)}">${esc(chiffre(n))}</span></h1>`
    + '<p class="sous-titre">Mon QG les a préparées. C’est toi qui envoies.</p>'
    + manques(d.manque) + corps + plus + pied6 + '</div>';
}

/** Chargement : la forme de la page en gris pâle, sans aucun chiffre. */
export function squelette6(classe, titre = 170) {
  const l = (w) => `<div class="sq-ligne"><span class="c"></span><span><span class="sq" style="width:${w}px;height:19px"></span><span class="sq" style="width:${w - 60}px;height:16px;margin-top:6px"></span></span></div>`;
  return `<div class="a4 p6 ${classe} charge" aria-busy="true" aria-label="Chargement"><div class="nav"><span class="rond-b"></span></div>`
    + `<h1 class="titre"><span class="sq" style="width:${titre}px;height:30px"></span></h1><div style="height:18px"></div><div class="carte">${[220, 190, 200].map(l).join('')}</div></div>`;
}
export const squeletteReponses = () => squelette6('reponses6', 200);

// ---------- Gestes ----------
function compteur(racine) {
  const tot = racine.dataset.total, parties = racine.querySelectorAll('.rp.partie').length;
  const n = (tot ? Number(tot) : racine.querySelectorAll('.rp').length) - parties;
  const c = racine.querySelector('[data-compteur]');
  if (c && c.textContent !== '?') { c.textContent = String(n); c.setAttribute('aria-label', `${n} ${pluriel(n, 'réponse')}`); }
}

function basculer(li, ouvrir) {
  const racine = li.closest('.p6');
  if (ouvrir) racine.querySelectorAll('.rp.ouverte').forEach((x) => { if (x !== li) basculer(x, false); }); // une seule carte ouverte
  li.classList.toggle('ouverte', ouvrir);
  li.querySelector('.rp-ligne').setAttribute('aria-expanded', String(ouvrir));
  li.querySelector('.rp-carte').hidden = !ouvrir;
}

/**
 * @param {HTMLElement} racine la page (.reponses6)
 * @param {{ action: Function, toast: Function, mail?: Function, charger?: Function, DUREE_ANNULER?: number }} o outils de jour.js
 * @param {any} d la vue « reponses » affichée (texte et lien de chaque réponse)
 */
export function brancherReponses(racine, o, d) {
  if (!racine) return;
  racine.__donnees = (d && Array.isArray(d.reponses)) ? d.reponses : [];
  if (racine.dataset.branche) return;
  racine.dataset.branche = '1';
  racine.addEventListener('click', async (e) => {
    const li = e.target.closest('.rp');
    if (!li) return;
    const id = li.dataset.id;
    if (e.target.closest('.rp-ligne')) return basculer(li, !li.classList.contains('ouverte'));
    if (e.target.closest('[data-rp-ouvrir]')) { const r = (racine.__donnees || []).find((x) => x.id === id); if (r && r.lien && o.mail) o.mail(r.lien); return; }
    const zone = li.querySelector('.rp-modif'), texte = li.querySelector('.rp-texte');
    if (e.target.closest('[data-rp-modifier]')) {
      const r = (racine.__donnees || []).find((x) => x.id === id);
      texte.value = (r && r.reponse) || '';
      zone.hidden = false; li.querySelector('[data-rp-modifier]').hidden = true; texte.focus();
      return;
    }
    if (e.target.closest('[data-rp-laisser]')) { zone.hidden = true; li.querySelector('[data-rp-modifier]').hidden = false; return; }
    const garder = e.target.closest('[data-rp-garder]');
    if (garder) {
      if (garder.disabled) return; // un seul envoi par appui
      const t = texte.value.trim();
      if (!t) { o.toast('La réponse est vide'); return; }
      garder.disabled = true;
      const avant = ((racine.__donnees || []).find((x) => x.id === id) || {}).reponse;
      const r = await o.action({ action: 'reponse_modifier', id, texte: t, ...(typeof avant === 'string' ? { texte_avant: avant } : {}) }, null);
      garder.disabled = false;
      if (!r || r.ok === false) { if (r && r.message) o.toast(r.message); return; }
      if (r.horsligne) { o.toast('Pas de réseau : la modification partira à son retour'); return; }
      const donnee = (racine.__donnees || []).find((x) => x.id === id); if (donnee) donnee.reponse = r.reponse || t;
      const ap = li.querySelector('.apercu'); ap.className = 'apercu'; ap.setAttribute('data-texte', ''); ap.innerHTML = paragraphes(r.reponse || t);
      zone.hidden = true; li.querySelector('[data-rp-modifier]').hidden = false;
      o.toast(r.message || 'Réponse modifiée');
      return;
    }
    const pas = e.target.closest('[data-rp-pas]');
    if (pas) {
      if (li.classList.contains('partie')) return; // un seul envoi par appui
      li.classList.add('partie'); li.setAttribute('inert', ''); basculer(li, false); li.hidden = true; compteur(racine);
      const envoi = o.action({ action: 'reponse_pas', id }, null);
      const remettre = () => { li.classList.remove('partie'); li.removeAttribute('inert'); li.hidden = false; compteur(racine); };
      envoi.then((r) => { if (!r || r.ok === false) { remettre(); if (r && r.message) o.toast(r.message); } });
      o.toast('Retirée. Le brouillon reste dans Outlook.', async () => {
        const r = await envoi; // l'annulation part après le retrait, jamais avant
        if (r && r.ok !== false) await o.action({ action: 'reponse_pas', id, annuler: true }, null);
        if (!li.isConnected) { if (o.charger) o.charger('reponses', { garder: true }); return; } // la page a été redessinée entre-temps
        remettre(); li.querySelector('.rp-ligne').focus();
      }, { duree: o.DUREE_ANNULER });
    }
  });
}
