// Mon QG — lot 5 de la refonte : écran Dossiers (maquette v4 écran 07, spec É5, cahier DOS1 à DOS3, ECR11, DON1) et fiche d'un
// dossier, façon Things 3 (lignes fines, rien d'écrit en gros ; toucher un dossier ouvre sa fiche).
//   - Page : rond retour, « Dossiers » et « N en cours » ; 3 groupes : À toi (au moins une tâche à faire), En attente (seulement
//     des attentes), Pas encore lancé (rien d'ouvert). Seul « À toi » est déplié ; les deux autres sont repliés avec leur nombre
//     (G19, DOS1). Chaque dossier : petit anneau « faites/prévues » qui se remplit à l'ouverture (DOS3), nom, prochaine chose.
//   - Fiche (vue « dossier » du cœur) : anneau et nom, « Fini quand » (ou l'écrire), la note, « Ensuite », les tâches à faire
//     (mêmes lignes que l'accueil : case ronde, balayages, carte dépliée, « Modifier » ouvre la fiche de la tâche), les attentes,
//     les dernières étapes faites, puis « Dossier fini » (Annuler 4 s, envoyé après : M3, attentes fermées, tâches montrées).
//     Téléphone : page entière par-dessus la liste ; dès 1000 px : colonne de droite (ECR19). Échap ferme, le focus revient.
// Les données viennent du cœur (fiches qg_etat « fiche:* », jamais Notion). Illisible : « ? » et le message, jamais un faux 0.
// Rendu pur pour les tests (pageDossiers4, pageDossier, sousLigneDossier) ; les échanges passent par les outils de jour.js.
import { esc, ic, chiffre, ligneTache, alertesDe, luLeTexte, brancherAccueil, cocher, decocher, doux, inscrireFiche, fermerFiches, colonneDroite } from './accueil.js?v=17';
import { brancherBordFiche, transition } from './bord.js?v=1'; // ECR20 point 5 (C80)
import { basculerCarte, agirCarte, fermerCarte } from './carte.js?v=8';
import { ouvrirFiche } from './fiche.js?v=10';
import { motFin } from './jour-plus.js?v=4';

const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const ICONES = {
  suite: '<path d="M5 12h12M13 7l5 5-5 5"/>',
  personne: '<circle cx="12" cy="8.5" r="3.75"/><path d="M5 19.5c1.2-3.3 3.8-5 7-5s5.8 1.7 7 5"/>',
  drapeau: '<path d="M6 20.5V4.5M6 5h10.5l-2 3.75 2 3.75H6"/>'
};
const ic2 = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;
const pastille2 = (n) => `<span class="pastille">${ic2(n)}</span>`;
const finEnCours = new Set(); // « Dossier fini » en cours d'envoi (id), un seul à la fois par dossier

export const GROUPES4 = [['en_cours', 'À toi'], ['en_attente', 'En attente'], ['pas_commences', 'Pas encore lancé']];

/** Petit anneau du dossier (maquette : r = 20, « 3/5 ») ; aucune étape : cercle pointillé, sans chiffre. */
export function miniAnneau(b) {
  const x = b || { faites: 0, total: 0 }, r = 20, l = 2 * Math.PI * r;
  const f = x.total ? Math.min(1, x.faites / x.total) : 0;
  const label = x.total ? `${x.faites} ${pluriel(x.faites, 'étape')} ${pluriel(x.faites, 'faite')} sur ${x.total}` : 'Aucune étape';
  return `<span class="mini-anneau" role="img" aria-label="${esc(label)}"><svg viewBox="0 0 48 48" aria-hidden="true">`
    + (x.total ? `<circle class="piste" cx="24" cy="24" r="${r}"/>` + (f > 0 ? `<circle class="jauge-mini" cx="24" cy="24" r="${r}" stroke-dasharray="${l.toFixed(1)}" stroke-dashoffset="${l.toFixed(1)}" data-cible="${(l * (1 - f)).toFixed(1)}"/>` : '')
      : `<circle class="vide" cx="24" cy="24" r="${r}"/>`)
    + `</svg><b aria-hidden="true">${x.total ? `${x.faites}/${x.total}` : ''}</b></span>`;
}

/** La prochaine chose, en mots simples : « Ensuite : … », « Attend X depuis N jours », « Aucune étape pour l'instant ». */
export function sousLigneDossier(p) {
  if (!p) return 'Aucune étape pour l’instant';
  if (p.genre === 'tache') return `Ensuite : ${p.titre}`;
  return `Attend ${p.qui || 'une réponse'}${p.jours != null ? ` depuis ${p.jours} ${pluriel(p.jours, 'jour')}` : ''}`;
}

/** C122 (audit des écrans du 14/12) : sur l'ordinateur (body.pc8), liste à gauche et dossier ouvert à droite ; le téléphone ne change pas. */
const surPc = () => typeof document !== 'undefined' && !!document.body && document.body.classList.contains('pc8');
/** C123 (D1) : sur l'iPhone (body.tel), le retard de l'étape suivante sur la ligne, l'aperçu des groupes repliés, « depuis 6 jours ». */
const surTel = () => typeof document !== 'undefined' && !!document.body && document.body.classList.contains('tel');
const enRetard = (p) => (p && p.genre === 'tache' && p.retard > 0 ? ` · en retard de ${p.retard} ${pluriel(p.retard, 'jour')}` : '');
// C122 (D3, D5) : sur l'ordinateur, le retard de l'étape suivante se lit sur la ligne, et « Fait » la coche sans ouvrir le dossier
const ligneDossier = (p, pc = false, tel = false) => `<li class="dossier4" data-dossier="${esc(p.id)}" role="button" tabindex="0" aria-label="${esc(`${p.titre}. ${sousLigneDossier(p.prochaine)}${pc || tel ? enRetard(p.prochaine) : ''}`)}">`
  + `${miniAnneau(p.barre)}<span class="d-corps"><span class="t">${esc(p.titre)}</span><span class="s">${esc(sousLigneDossier(p.prochaine))}${(pc || tel) && enRetard(p.prochaine) ? `<span class="h8-retard">${esc(enRetard(p.prochaine))}</span>` : ''}</span></span>`
  + `${pc && p.prochaine && p.prochaine.genre === 'tache' && p.prochaine.id ? `<button class="h8-fait-etape" data-fait-etape="${esc(p.prochaine.id)}" aria-label="${esc(`Fait : ${p.prochaine.titre}`)}">${ic('ok')}<span>Fait</span></button>` : ''}${ic('chevD', 'chev')}</li>`;

const nav = (menu) => `<div class="nav"><button class="rond-b retour4" data-retour aria-label="Retour à Aujourd’hui">${ic('chevG')}</button><button class="rond-b ouvrir-menu" aria-label="Plus d’options" aria-expanded="false" aria-haspopup="menu">${ic('points')}</button>`
  + `<div class="menu" role="menu"><button role="menuitem" data-actualiser>${ic('actualiser')}Actualiser</button>${menu || ''}</div></div>`;
const horsLigne = (luLe) => `<div class="horsligne" role="status">${ic('nuage')}<span class="hl-hors">${luLe ? `Hors ligne · ${esc(luLeTexte(luLe))}.` : 'Hors ligne : tes gestes partiront au retour du réseau.'}</span></div>`;
const pied = () => `<button class="plus" data-ajouter aria-label="Ajouter">${ic('plus')}</button><div class="tirer" aria-hidden="true"><span class="roue"></span></div><div class="annonce" role="status" aria-live="polite"></div>`;

/**
 * É5 : la page Dossiers (vue « dossiers4 » du cœur).
 * @param {any} d @param {{ luLe?: string | null }} [o]
 */
export function pageDossiers4(d, { luLe = null, pc = surPc(), tel = !pc && surTel() } = {}) {
  d = d || {};
  const g = d.groupes;
  const n = g ? (g.en_cours || []).length : null;
  const tete = `<div class="a4 dos4-page${luLe ? ' vue-gardee' : ''}" data-aujourdhui="${esc(d.aujourdhui || '')}" data-fait="" data-total="0">${nav()}${horsLigne(luLe)}`
    + `<h1 class="titre"><span>Dossiers</span>${tel ? '' : `<span class="compteur mot" aria-label="${esc(`${chiffre(n)} en cours`)}">${esc(`${chiffre(n)} en cours`)}</span>`}</h1>`
    + (alertesDe(d).length && g ? `<button class="ligne-bleue" data-alertes>${ic('alerte')}<span>À savoir (${alertesDe(d).length})</span></button>` : '');
  if (!g) {
    return tete + `<div class="etat" role="alert"><span class="rond-etat">${ic('alerte')}</span><h2>${esc(d.erreur || 'Je n’arrive pas à lire tes dossiers.')}</h2>`
      + `<button class="btn-plein reessayer" data-actualiser-page>${ic('actualiser')}Réessayer</button></div>${pied()}</div>`;
  }
  const tous = GROUPES4.reduce((s, [k]) => s + (g[k] || []).length, 0);
  if (!tous) return tete + `<div class="carte vide"><div class="tout-fait">${ic('dossier')}<b>Aucun dossier pour l’instant</b><p>Dis « nouveau dossier » à Mon QG, ou touche +.</p></div></div>${pied()}</div>`;
  return tete + GROUPES4.map(([cle, titre]) => {
    const l = g[cle] || [];
    if (!l.length && cle !== 'en_cours') return '';
    const ouvert = cle === 'en_cours';
    return `<button class="sec-pli" data-pli="${cle}" aria-expanded="${ouvert}" aria-controls="g-${cle}"><span class="nom">${esc(titre)}</span><span class="n">${l.length}</span>${ic('chevD', 'chev')}</button>`
      + `<div class="carte dos4-liste" id="g-${cle}"${ouvert ? '' : ' hidden'}>${l.length ? `<ul class="liste-dos" aria-label="${esc(titre)}">${l.map((x) => ligneDossier(x, pc, tel)).join('')}</ul>` : '<p class="pas-lu">Rien à toi pour l’instant.</p>'}</div>`
      + ((pc || tel) && !ouvert && l.length ? `<p class="h8-apercu">${esc(l[0].titre)}${l.length > 1 ? ` et ${l.length - 1} autre${l.length > 2 ? 's' : ''}` : ''}</p>` : ''); // C122 (D4) : un aperçu sous le groupe replié
  }).join('') + (tel ? '<p class="tel-actualiser"><button class="lien-b" data-actualiser-page>Actualiser</button></p>' : '') + pied() + '</div>'; // C123 (B2) : Actualiser en lien texte
}

/** Chargement : la forme de la page en gris pâle, sans aucun chiffre. */
export function squeletteDossiers() {
  const l = (w) => `<div class="sq-ligne"><span class="c"></span><span><span class="sq" style="width:${w}px;height:19px"></span><span class="sq" style="width:${w - 70}px;height:16px;margin-top:6px"></span></span></div>`;
  return '<div class="a4 dos4-page charge" aria-busy="true" aria-label="Chargement"><div class="nav"><span class="rond-b"></span></div>'
    + '<h1 class="titre"><span class="sq" style="width:160px;height:34px"></span></h1>'
    + `<div class="section petite"><span class="sq" style="width:90px;height:22px"></span></div><div class="carte">${[220, 180, 200].map(l).join('')}</div></div>`;
}

// ---------- la fiche d'un dossier ----------
const attenteLigne = (a) => `<li class="ligne attente4" data-id="${esc(a.id)}" data-genre="${esc(a.genre || 'relance')}" role="button" tabindex="0">`
  + `<span class="avatar" aria-hidden="true">${esc(a.initiales || '?')}</span><span class="d-corps"><span class="t">${esc(a.qui || 'Une réponse')}</span>${a.objet ? `<span class="s">${esc(a.objet)}</span>` : ''}</span>`
  + `${a.jours != null ? `<span class="jours" aria-label="${esc(`depuis ${a.jours} ${pluriel(a.jours, 'jour')}`)}">${surPc() || surTel() ? `depuis ${a.jours} ${pluriel(a.jours, 'jour')}` : `${a.jours} j`}</span>` : ''}</li>`;
const titreSection = (titre, n) => `<div class="section petite sec-dos"><h2>${esc(titre)}</h2>${n == null ? '' : `<span class="n">${n}</span>`}</div>`;

/**
 * La fiche d'un dossier (vue « dossier » du cœur). @param {any} f @param {{ charge?: boolean, horsligne?: boolean }} [o]
 */
export function pageDossier(f, { charge = false, horsligne = false } = {}) {
  const fermer = surTel() ? '<button class="ft-retour" data-fermer>‹ Dossiers</button>' : `<button class="rond-b" data-fermer aria-label="Retour">${ic('chevG')}</button>`; // C123 (B2) : le retour porte le nom de la page d'avant
  if (!f && charge) return `<div class="nav">${fermer}</div><h1 class="tache-titre" id="dossier-titre" tabindex="-1" aria-busy="true"><span class="sq" style="width:220px;height:30px"></span></h1>`;
  if (!f || f.introuvable) {
    return `<div class="nav">${fermer}</div><div class="etat" role="alert"><span class="rond-etat">${ic('alerte')}</span><h2 id="dossier-titre" tabindex="-1">${esc((f && f.message) || 'Ce dossier n’existe plus')}</h2><button class="btn-plein reessayer" data-fermer>${ic('chevG')}Retour</button></div>`;
  }
  const lignes = Array.isArray(f.lignes) ? f.lignes : [], attentes = Array.isArray(f.attentes) ? f.attentes : [], faites = Array.isArray(f.faites) ? f.faites : [];
  const p = f.prochaine, ensuiteDedans = surTel() && p && p.genre === 'tache' && lignes[0] && lignes[0].id === p.id; // C123 (D1) : la 1re ligne de « À faire » porte « Ensuite »
  return '<div class="bord-retour" aria-hidden="true"></div>'
    + `<div class="nav">${fermer}<button class="rond-b ouvrir-menu" aria-label="Plus d’options" aria-expanded="false" aria-haspopup="menu">${ic('points')}</button><div class="menu" role="menu"><button role="menuitem" data-actualiser>${ic('actualiser')}Actualiser</button></div></div>`
    + `<div class="fiche-tete dos-tete">${miniAnneau(f.barre)}<h1 class="tache-titre" id="dossier-titre" tabindex="-1">${esc(f.titre || 'Sans titre')}</h1></div>`
    + (f.fini ? `<p class="puce">${ic('ok')}Dossier fini</p>` : '')
    + (f.objectif ? `<p class="d-objectif"><span>Fini quand</span>${esc(f.objectif)}</p>`
      : f.fini ? '' : `<form class="d-objectif-f" hidden><input class="d-champ" name="obj" maxlength="200" aria-label="Fini quand…" placeholder="Fini quand…"><button class="btn-texte" type="submit">OK</button></form><button class="btn-texte d-ecrire" data-ecrire-obj${horsligne ? ' disabled' : ''}>Écrire l’objectif de fin</button>`)
    + (p && !ensuiteDedans ? `<div class="groupe"><div class="g-ligne haute">${pastille2('suite')}<span class="nom"><small>${p.genre === 'tache' ? 'La prochaine chose à faire' : 'Ensuite'}</small>${esc(p.genre === 'tache' ? p.titre : sousLigneDossier(p))}</span></div></div>` : '')
    + (!p && f.etape ? `<div class="groupe"><div class="g-ligne haute">${pastille2('suite')}<span class="nom"><small>La prochaine chose à faire</small>${esc(f.etape)}</span></div></div>` : '') // C146
    + titreSection('À faire', lignes.length)
    + (lignes.length ? `<div class="carte taches-tout"><ul class="liste afaire-liste${ensuiteDedans ? ' avec-ensuite' : ''}" aria-label="À faire dans ce dossier">${lignes.map((l) => ligneTache(l)).join('')}</ul></div>`
      : `<div class="carte"><p class="pas-lu">${f.fini ? 'Rien à faire : le dossier est fini.' : 'Rien à faire pour l’instant.'}</p></div>`)
    + '<ul class="faites-liste" hidden aria-hidden="true"></ul>'
    + (attentes.length ? titreSection('J’attends', attentes.length) + `<div class="carte"><ul class="liste-att" aria-label="J’attends">${attentes.map(attenteLigne).join('')}</ul></div>` : '')
    + (faites.length ? titreSection('Déjà fait', f.nb_faites ?? faites.length) + `<div class="carte"><ul class="liste-faites4" aria-label="Déjà fait">${faites.map((x) => `<li class="faite4">${ic('ok')}<span>${esc(x.titre)}</span></li>`).join('')}</ul></div>` : '')
    + (f.note ? `<details class="d-notes"><summary>Notes de Claude</summary><p class="note">${esc(f.note)}</p></details>` : '') // C146 : mémoire de travail de Claude, repliée
    + (f.fini ? '' : `<div class="actions"><button class="btn-texte d-fini" data-finir${horsligne ? ' disabled' : ''}>${ic2('drapeau')}Dossier fini</button></div>`)
    + '<div class="tirer" aria-hidden="true"><span class="roue"></span></div><div class="annonce" role="status" aria-live="polite"></div>';
}

let ouvert = null; // { sec, depuis }
let dernierOuvert = null; // C122 (T2) : le dossier montré à droite sur l'ordinateur, gardé quand la page se relit

/** Ferme la fiche du dossier ; le focus revient sur la ligne d'où elle est partie. */
export function fermerDossier({ focus = true } = {}) {
  if (!ouvert) return;
  const { sec, depuis } = ouvert;
  ouvert = null;
  document.removeEventListener('keydown', echap, true);
  const finir = () => {
    sec.remove();
    document.body.classList.remove('dossier-page', 'dossier-cote');
    [...document.body.children].forEach((x) => { if (x.dataset.inertDossier) { x.inert = false; delete x.dataset.inertDossier; } });
    if (focus && depuis && depuis.isConnected) depuis.focus?.({ preventScroll: false });
  };
  if (doux() && document.startViewTransition && sec.classList.contains('page')) transition(finir); else finir();
}
function echap(e) {
  const feuille = document.querySelector('#feuille');
  if (e.key !== 'Escape' || !ouvert || document.querySelector('.fiche4:not(.dos4)') || (feuille && !feuille.hidden)) return; // la fiche d'une tâche ou la feuille se ferme d'abord
  if (ouvert.sec.querySelector('.menu.vu')) return; // le menu se ferme d'abord (brancherAccueil)
  e.preventDefault();
  const carte = ouvert.sec.querySelector('.tache.ouverte');
  if (carte) { fermerCarte(ouvert.sec); carte.querySelector('.corps')?.focus?.(); return; } // puis la carte dépliée, la fiche reste
  fermerDossier();
}
inscrireFiche('dossier', fermerDossier); // lot 8 : une seule fiche à la fois dans la colonne de droite

/**
 * Ouvre la fiche du dossier id. @param {string} id @param {HTMLElement | null} depuis la ligne touchée
 * @param {any} o outils de jour.js (api, action, toast, charger, plusTard, actionsDe, mail, raisonsApres, DUREE_ANNULER…)
 */
export function ouvrirDossier(id, depuis, o, { focus = true } = {}) {
  dernierOuvert = id;
  fermerFiches(); // lot 8 : la tâche, l'attente ou la question ouverte se ferme
  const cote = colonneDroite();
  const sec = document.createElement('section');
  sec.className = `a4 fiche4 dos4 ${cote ? 'cote' : 'page'}`;
  sec.setAttribute('role', 'dialog');
  sec.setAttribute('aria-labelledby', 'dossier-titre');
  if (!cote) sec.setAttribute('aria-modal', 'true');
  sec.dataset.dossier = id; sec.dataset.fait = ''; sec.dataset.total = '0';
  const etat = { f: null };
  const horsligne = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  ouvert = { sec, depuis };
  const lire = async () => {
    const f = await o.api('&vue=dossier&id=' + encodeURIComponent(id));
    if (!ouvert || ouvert.sec !== sec) return;
    etat.f = f;
    const focus = document.activeElement && sec.contains(document.activeElement);
    sec.innerHTML = pageDossier(f, { horsligne: horsligne() });
    brancherFicheDossier(sec, etat, o, lire);
    if (focus) sec.querySelector('#dossier-titre')?.focus({ preventScroll: true });
  };
  const montrer = () => {
    sec.innerHTML = pageDossier(null, { charge: true });
    sec.querySelector('[data-fermer]').onclick = () => fermerDossier();
    document.body.appendChild(sec);
    document.body.classList.add(cote ? 'dossier-cote' : 'dossier-page');
    if (!cote) [...document.body.children].forEach((x) => { if (x !== sec && !x.inert && !['toast', 'feuille', 'fond', 'raisons'].includes(x.id)) { x.inert = true; x.dataset.inertDossier = '1'; } });
    if (focus) sec.querySelector('#dossier-titre')?.focus({ preventScroll: true });
  };
  if (doux() && document.startViewTransition && !cote) transition(montrer); else montrer();
  document.addEventListener('keydown', echap, true);
  if (!ouvrirDossier.retour) { document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#contenu [data-retour]')) fermerDossier({ focus: false }); }, true); ouvrirDossier.retour = true; } // ordinateur : quitter la page ferme la colonne
  lire().catch((e) => {
    if (!ouvert || ouvert.sec !== sec || e.message === 'connexion') return;
    sec.innerHTML = pageDossier({ introuvable: true, message: horsligne() ? 'Pas de réseau : la fiche du dossier se lit en ligne.' : o.messageErreur(e) });
    sec.querySelector('[data-fermer]').onclick = () => fermerDossier();
  });
}

function brancherFicheDossier(sec, etat, o, relire) {
  const f = etat.f || {};
  sec.querySelectorAll('[data-fermer]').forEach((b) => { b.onclick = () => fermerDossier(); });
  if (f.introuvable) return;
  const rafraichir = async (vue) => { await relire().catch(() => {}); if (vue) { fermerDossier({ focus: false }); return o.charger(vue); } return o.charger(); };
  const donnees = () => ({ aujourdhui: f.aujourdhui, lignes: f.lignes || [] });
  // Fait d'une tâche du dossier : la case se coche, « Fait · Annuler » 4 s ; jamais « Journée finie » ici (ce n'est pas la journée)
  const fait = async (li) => {
    if (li.classList.contains('faite') || li.classList.contains('partie') || li.dataset.envoi) return;
    const id = li.dataset.id, liste = li.parentElement;
    li.dataset.envoi = '1';
    o.reveillerSon?.(); // lot 7 : son à la validation (ECR20), réveillé dans le geste (iOS)
    cocher(li);
    const r = await o.action({ action: 'faite', id }, null);
    if (!r || r.ok === false) { decocher(li, liste); return; }
    if (!r.horsligne) o.sonFait?.();
    delete li.dataset.envoi;
    let annule = false;
    o.toast(r.horsligne ? 'Fait. Pas de réseau : partira à son retour.' : 'Fait', async () => {
      annule = true;
      decocher(li, liste);
      const r2 = await o.action({ action: 'annuler', id }, 'Remis');
      if (!r2 || r2.ok === false) rafraichir();
    });
    if (r.dossier_fini) motFin('Dossier fini');
    o.raisonsApres(r, id, 'tache', { apres: o.DUREE_ANNULER, annule: () => annule });
    setTimeout(() => { if (!annule && ouvert && ouvert.sec === sec) relire().catch(() => {}); }, o.DUREE_ANNULER + 300);
  };
  const oc = { ...o, fait, donnees, charger: rafraichir, fiche: (li) => ouvrirFiche(li, { ...o, faite: fait, charger: rafraichir }) };
  brancherAccueil(sec, { fait, plusTard: o.plusTard, actualiser: () => relire(), carte: (li) => basculerCarte(li, oc), agirCarte: (b) => agirCarte(b, oc) });
  sec.querySelector('.afaire-liste')?.addEventListener('click', (e) => { const c = e.target.closest('.case'); if (c) { e.stopPropagation(); fait(c.closest('.tache')); } });
  // une attente : ses actions (Réponse reçue, J'ai relancé, brouillon…), la feuille de jour.js (fiche attente : lot 3)
  sec.querySelectorAll('.attente4').forEach((li) => {
    const ouvrir = () => o.actionsDe(li);
    li.onclick = ouvrir;
    li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrir(); } };
  });
  // « Écrire l'objectif de fin » : un champ, OK ; le cœur le garde (objectif:<id>)
  const be = sec.querySelector('[data-ecrire-obj]'), fo = sec.querySelector('.d-objectif-f');
  if (be && fo) {
    be.onclick = () => { fo.hidden = false; be.hidden = true; fo.querySelector('input').focus(); };
    fo.onsubmit = async (e) => {
      e.preventDefault();
      const texte = fo.querySelector('input').value.trim();
      if (!texte || fo.dataset.envoi) return;
      fo.dataset.envoi = '1';
      const r = await o.action({ action: 'objectif', id: f.id, texte }, 'Objectif noté');
      delete fo.dataset.envoi;
      if (r && r.ok !== false) relire().catch(() => {});
    };
  }
  // « Dossier fini » : envoyé après « Annuler » 4 s (rien ne part si Franck annule) ; les tâches encore ouvertes sont montrées
  // l'envoi est gardé par jour.js (garderEnvoi) : appli quittée pendant les 4 s = il part quand même (partirEnAttente)
  const bf = sec.querySelector('[data-finir]');
  if (bf) {
    bf.onclick = () => {
      const cle = 'dossier:' + f.id;
      if (bf.dataset.envoi || finEnCours.has(cle)) return; // jamais deux envois pour le même dossier
      finEnCours.add(cle); bf.dataset.envoi = '1'; bf.disabled = true;
      const corps = { action: 'dossier_fini', id: f.id };
      const libere = () => { finEnCours.delete(cle); delete bf.dataset.envoi; bf.disabled = false; };
      let annule = false;
      const t = setTimeout(async () => {
        if (annule) return;
        o.oublierEnvoi?.(cle);
        const r = await o.action(corps, null);
        finEnCours.delete(cle);
        if (!r || r.ok === false) { libere(); return; }
        const reste = (r.taches_ouvertes || []).length;
        const base = r.message || (r.horsligne ? 'Dossier fini. Pas de réseau : partira à son retour' : 'Dossier fini');
        o.toast(reste ? `${base}. Encore ${reste} ${pluriel(reste, 'tâche')} ouverte${reste > 1 ? 's' : ''} : à toi de voir.` : base);
        if (!r.horsligne) motFin('Dossier fini');
        rafraichir();
      }, o.DUREE_ANNULER + 300);
      o.garderEnvoi?.(cle, corps, t);
      o.toast('Dossier fini.', () => { annule = true; clearTimeout(t); o.oublierEnvoi?.(cle); libere(); });
    };
  }
  // retour par balayage depuis le bord gauche (24 px), comme la fiche d'une tâche (public/bord.js)
  brancherBordFiche(sec, fermerDossier, doux);
}

/** Gestes de la page Dossiers : groupes repliables, toucher (ou Entrée) un dossier ouvre sa fiche. */
export function brancherDossiers(racine, o) {
  if (!racine) return;
  racine.querySelectorAll('[data-pli]').forEach((b) => {
    b.onclick = () => { const z = racine.querySelector('#g-' + b.dataset.pli), vu = z.hidden; z.hidden = !vu; b.setAttribute('aria-expanded', String(vu)); if (vu) requestAnimationFrame(() => z.querySelectorAll('[data-cible]').forEach((c) => { c.style.strokeDashoffset = c.dataset.cible; })); };
  });
  racine.querySelector('[data-actualiser-page]')?.addEventListener('click', () => o.charger());
  const choisir = (li) => racine.querySelectorAll('.dossier4').forEach((x) => x.classList.toggle('choisie', x === li));
  const ouvrir = (li, focus = true) => { choisir(li); ouvrirDossier(li.dataset.dossier, li, o, { focus }); };
  racine.addEventListener('click', (e) => {
    const f = e.target.closest('[data-fait-etape]'); if (f) { e.stopPropagation(); faitEtape(f, o); return; }
    const li = e.target.closest('.dossier4'); if (li) ouvrir(li);
  });
  if (surPc() && !ouvert) { // C122 (T2) : sur l'ordinateur, le dossier (le dernier vu, sinon le 1er « À toi ») est ouvert d'emblée à droite
    const li = (dernierOuvert && [...racine.querySelectorAll('.dossier4')].find((x) => x.dataset.dossier === dernierOuvert)) || racine.querySelector('#g-en_cours .dossier4');
    if (li) ouvrir(li, false);
  }
  racine.addEventListener('keydown', (e) => { const li = e.target.closest && !e.target.closest('[data-fait-etape]') && e.target.closest('.dossier4'); if (li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ouvrir(li); } });
}

// C122 (D5) : « Fait » sur la ligne coche l'étape suivante (Annuler 4 s, comme partout), puis la page se relit
async function faitEtape(b, o) {
  if (b.dataset.envoi) return;
  b.dataset.envoi = '1'; b.disabled = true;
  o.reveillerSon?.();
  const id = b.dataset.faitEtape;
  const r = await o.action({ action: 'faite', id }, null);
  if (!r || r.ok === false) { delete b.dataset.envoi; b.disabled = false; return; }
  if (!r.horsligne) o.sonFait?.();
  o.toast(r.horsligne ? 'Fait. Pas de réseau : partira à son retour.' : 'Fait', async () => { await o.action({ action: 'annuler', id }, 'Remis'); o.charger(); });
  o.charger();
}
