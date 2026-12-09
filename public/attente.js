// Mon QG — lot 3 de la refonte : fiche d'une attente et fiche d'une échéance (maquette v4 écrans 12 et 13 ; spec É3 « Relance
// due » et « Échéance », § 4.2, § 4.3 ; cahier REL6, REL9, MES1, DON1, ECR19 ; décisions C59, C66, style Things 3).
// Attente : titre, « contact · dossier », Demandé le / Prochaine relance / Relances envoyées / Dossier, ce qu'on attend (reçu ou
// non), ce qui s'est passé, puis « Ouvrir la relance (Outlook) » (ou « Préparer la relance »), « Reçu », « Plus attendu ».
// Pas de « Plus tard » : la relance revient seule 5 jours ouvrés après (§ 4.2). Après l'ouverture du brouillon, la fiche dit
// « Brouillon ouvert le … » (gardé sur l'appareil). Échéance : « Dans N jours » ou « Dépassée de N jours », Date limite,
// « C'est réglé » (Finir), « Continuer » (mail, appel, déplacement, attendre une réponse → tâche demain, échéance à J+7).
// Reçu, Plus attendu et C'est réglé partent après le bandeau « Annuler » (4 s) : rien n'est envoyé si Annuler est touché ;
// puis les raisons MES1. Reçu = action relance_reponse (recu() côté serveur, puis _cascade.changerRelance) ; jamais rien
// d'effacé. Même page que la fiche d'une tâche (public/fiche.js) : téléphone = page entière, dès 1000 px = colonne de droite.
import { esc, ic, pastille, dateLongue, doux, inscrireFiche, fermerFiches, colonneDroite } from './accueil.js?v=12';

const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const utc = (j) => Date.UTC(Number(j.slice(0, 4)), Number(j.slice(5, 7)) - 1, Number(j.slice(8, 10)));
const jours = (de, a) => Math.round((utc(a) - utc(de)) / 864e5);
/** « 03/12 » */
export const jjmm = (j) => (j ? `${String(j).slice(8, 10)}/${String(j).slice(5, 7)}` : '');
/** Un jour dit par rapport à aujourd'hui : Aujourd'hui, Hier, Demain, Il y a N jours, Dans N jours. */
export function quandRelatif(j, auj) {
  if (!j || !auj) return '';
  const n = jours(auj, j);
  if (n === 0) return 'Aujourd’hui';
  if (n === -1) return 'Hier';
  if (n === 1) return 'Demain';
  return n < 0 ? `Il y a ${-n} jours` : `Dans ${n} jours`;
}
const CLE_OUVERT = 'qg_brouillon_ouvert:';
const ouvertLe = (id) => { try { return localStorage.getItem(CLE_OUVERT + id); } catch { return null; } };
const ligneGroupe = (icone, nom, val) => `<div class="g-ligne">${pastille(icone)}<span class="nom">${esc(nom)}</span><span class="val">${esc(val)}</span></div>`;
const nav = '<div class="bord-retour" aria-hidden="true"></div><div class="nav"><button class="rond-b" data-fermer aria-label="Retour">' + ic('chevG') + '</button></div>';
const tete = (icone, titre) => `<div class="fiche-tete a-tete"><span class="a-ic" aria-hidden="true">${ic(icone)}</span><h1 class="tache-titre" id="fiche-titre" tabindex="-1">${esc(titre)}</h1></div>`;
const sous = (f) => { const b = [f.contact, f.dossier && f.dossier.nom].filter(Boolean).map(esc); return b.length ? `<p class="fiche-sous">${b.join(' · ')}</p>` : ''; };
const histo = (l, auj) => (l && l.length ? `<div class="section petite"><h2>Ce qui s’est passé</h2></div><ul class="histo">${l.map((h) => `<li${h.a_venir ? ' class="a-venir"' : ''}><i aria-hidden="true"></i><span>${esc(h.texte)}</span><small>${esc(quandRelatif(h.jour, auj))}</small></li>`).join('')}</ul>` : '');
const dossierVal = (d) => (!d ? null : d.nom || 'Dossier lié (nom illisible pour l’instant)');

/** Écran 12 : une attente. @param {any} f vue « attente&id » du cœur */
export function pageAttente(f) {
  const auj = f.aujourdhui, b = f.brouillon;
  const puce = !f.ouverte ? `<p class="puce">${ic('ok')}Attente fermée</p>` : b ? `<p class="puce">${ic('mail')}Relance prête</p>` : f.due ? `<p class="puce">${ic('mail')}Relance à faire</p>` : '';
  const els = f.elements || [];
  const ouvLe = ouvertLe(f.id);
  return nav + tete('attente', f.titre) + sous(f) + puce
    + '<div class="groupe">'
    + (f.envoye_le ? ligneGroupe('agenda', 'Depuis', `le ${jjmm(f.envoye_le)} · ${f.jours != null ? `${f.jours} ${pluriel(f.jours, 'jour')}` : quandRelatif(f.envoye_le, auj).toLowerCase()}`) : '')
    + (f.ouverte && f.prochaine ? ligneGroupe('horloge', 'Prochaine relance', f.prochaine <= auj ? 'Aujourd’hui' : `${jjmm(f.prochaine)} · ${quandRelatif(f.prochaine, auj).toLowerCase()}`) : '')
    + (f.nb_relances > 0 ? ligneGroupe('mail', 'Relances envoyées', String(f.nb_relances)) : '')
    + (f.dossier ? ligneGroupe('dossier', 'Dossier', dossierVal(f.dossier)) : '') + '</div>'
    + (els.length > 1 || els.some((e) => e.etat !== 'attendu') ? '<div class="section petite"><h2>Ce que j’attends</h2></div><div class="groupe">'
      + els.map((e) => `<div class="g-ligne${e.preuve ? ' haute' : ''}">${pastille(e.etat === 'recu' ? 'ok' : e.etat === 'tache' ? 'liste' : 'attente')}<span class="nom">${esc(e.libelle)}${e.preuve ? `<small>${esc(e.preuve)}</small>` : ''}</span><span class="val">${e.etat === 'recu' ? `Reçu${e.le ? ` le ${esc(jjmm(e.le))}` : ''}` : e.etat === 'tache' ? 'Devenu une tâche' : 'Attendu'}</span></div>`).join('') + '</div>' : '')
    + histo(f.histo, auj)
    + (f.ouverte ? `<p class="rassure">${ic('signet')}<span>${b && b.avertissement ? `${esc(b.avertissement)}. ` : ''}${ouvLe ? `Brouillon ouvert le ${esc(jjmm(ouvLe))}. ` : ''}Brouillon Outlook : rien ne part sans toi.</span></p>`
      + `<div class="actions">${b && b.lien ? `<button class="btn-plein" data-relance>${ic('mail')}Ouvrir la relance (Outlook)</button>` : `<button class="btn-plein" data-preparer>${ic('mail')}Préparer la relance</button>`}`
      + '<div class="deux"><button class="btn-texte" data-recu>Reçu</button><button class="btn-texte efface" data-abandon>Plus attendu</button></div>'
      + (f.mail ? `<button class="btn-texte large" data-mail>${ic('mail')}Ouvrir le mail envoyé</button>` : '') + '</div>' : '');
}

/** Écran 13 : une échéance. @param {any} f vue « attente&id » du cœur */
export function pageEcheance(f) {
  const n = f.dans;
  const puce = !f.ouverte ? `<p class="puce">${ic('ok')}Réglée</p>` : n == null ? '' : n < 0 ? `<p class="puce corail">${ic('alerte')}Dépassée de ${-n} ${pluriel(-n, 'jour')}</p>`
    : `<p class="puce">${ic('agenda')}${n === 0 ? 'Aujourd’hui, dernier délai' : n === 1 ? 'Demain, dernier délai' : `Dans ${n} jours`}</p>`;
  return nav + tete('agenda', f.titre) + sous(f) + puce
    + '<div class="groupe">' + ligneGroupe('agenda', 'Date limite', f.date_limite ? dateLongue(f.date_limite) : 'Pas de date lue')
    + (f.dossier ? ligneGroupe('dossier', 'Dossier', dossierVal(f.dossier)) : '') + '</div>'
    + (f.ouverte ? `<div class="actions"><button class="btn-plein" data-regle>${ic('ok')}C’est réglé</button>`
      + `<div class="deux"><button class="btn-texte" data-continuer aria-expanded="false">Continuer</button>${f.mail ? '<button class="btn-texte" data-mail>Ouvrir le mail</button>' : '<span></span>'}</div>`
      + '<div class="plus-tard-choix continuer-choix" hidden><p class="g-info">Comment tu avances ? Une tâche est créée pour demain ; l’échéance revient dans 7 jours si rien ne bouge.</p>'
      + [['mail', 'mail', 'Envoyer un mail'], ['appel', 'horloge', 'Appeler'], ['deplacer', 'lever', 'Me déplacer'], ['attendre', 'attente', 'J’attends une réponse']].map(([k, i, t]) => `<button class="btn-doux" data-comment="${k}">${ic(i)}${esc(t)}</button>`).join('')
      + '</div></div>' : '');
}

/** La fiche (attente ou échéance), son squelette, ou « n'existe plus ». */
export function pageFicheAttente(f, { charge = false } = {}) {
  if (!f && charge) return nav + '<h1 class="tache-titre" id="fiche-titre" tabindex="-1" aria-busy="true"><span class="sq" style="width:220px;height:30px"></span></h1>';
  if (!f || f.introuvable) return nav + `<div class="etat" role="alert"><span class="rond-etat">${ic('alerte')}</span><h2 id="fiche-titre" tabindex="-1">${esc((f && f.message) || 'Cette attente n’existe plus')}</h2><button class="btn-plein reessayer" data-fermer>${ic('chevG')}Retour</button></div>`;
  return f.genre === 'echeance' ? pageEcheance(f) : pageAttente(f);
}

// ---------- Envoi après le bandeau « Annuler » ----------
/**
 * La ligne part tout de suite ; l'action part après le bandeau (4 s) ; « Annuler » la remet et rien n'est envoyé.
 * @param {any} o outils de jour.js @param {{ li?: HTMLElement | null, corps: any, dit: string }} x
 */
export function envoiDiffere(o, { li = null, corps, dit }) {
  const vivante = li && li.isConnected && !li.classList.contains('partie') && !li.dataset.envoi;
  const racine = vivante ? li.closest('.a4') : null;
  const compte = racine && racine.querySelector('.journee, [data-total]') ? { totalEnMoins: 1, retardEnMoins: Number(li.dataset.retard) > 0 ? 1 : 0 } : null;
  if (vivante) { li.dataset.envoi = '1'; o.sortir(li); if (compte) o.majJournee(racine, compte); }
  let annule = false;
  const t = setTimeout(async () => {
    if (annule) return;
    o.oublierEnvoi?.(corps.id); // parti ici : il ne repartira pas avec partirEnAttente
    const r = await o.action(corps, null);
    if (!r || r.ok === false || !vivante) { o.charger(); if (!r || r.ok === false) return; }
    o.raisonsApres(r, corps.id, 'relance');
  }, o.DUREE_ANNULER + 300); // après la fin du bandeau : « Annuler » ne peut pas arriver trop tard
  o.garderEnvoi?.(corps.id, corps, t); // M-4 : l'appli quittée pendant les 4 s envoie aussitôt (partirEnAttente), rien ne se perd
  o.toast(dit, () => {
    if (annule) return;
    annule = true; clearTimeout(t); o.oublierEnvoi?.(corps.id);
    if (vivante && li.isConnected) { o.revenir(li); if (compte) o.majJournee(racine, { totalEnMoins: -compte.totalEnMoins, retardEnMoins: -compte.retardEnMoins }); }
    o.toast('Remis');
  });
}

/** « Préparer la relance » : le brouillon est rangé dans Outlook (jamais envoyé), puis la fiche ou la liste se relit. */
export async function preparerRelance(id, o, bouton) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { o.toast('Pas de réseau : la relance se prépare au retour du réseau.'); return; }
  if (bouton) { if (bouton.dataset.envoi) return; bouton.dataset.envoi = '1'; bouton.setAttribute('aria-busy', 'true'); }
  o.toast('Je prépare la relance…');
  const r = await o.action({ action: 'brouillon_relance', id }, null);
  if (bouton) { delete bouton.dataset.envoi; bouton.removeAttribute('aria-busy'); }
  if (!r || r.ok === false) return;
  o.toast(r.message || 'Relance prête dans tes brouillons Outlook');
  if (ouverte && ouverte.id === id) ouverte.relire(); else o.charger();
}

// ---------- Ouverture, fermeture (même mécanique que public/fiche.js) ----------
let ouverte = null; // { sec, li, id, relire }

export function fermerAttente({ focus = true } = {}) {
  if (!ouverte) return;
  const { sec, li } = ouverte;
  ouverte = null;
  document.removeEventListener('keydown', echap, true);
  const finir = () => {
    sec.remove();
    document.body.classList.remove('fiche-page', 'fiche-cote');
    [...document.body.children].forEach((x) => { if (x.dataset.inertFiche) { x.inert = false; delete x.dataset.inertFiche; } });
    if (focus && li && li.isConnected && !li.inert) (li.querySelector('.corps') || li).focus?.({ preventScroll: false });
  };
  if (doux() && document.startViewTransition && sec.classList.contains('page')) document.startViewTransition(finir); else finir();
}
function echap(e) { if (e.key === 'Escape' && ouverte) { e.preventDefault(); fermerAttente(); } }
inscrireFiche('attente', fermerAttente, () => ouverte && ouverte.li); // lot 8 : une seule fiche à la fois dans la colonne de droite

/**
 * Ouvre la fiche de l'attente ou de l'échéance de la ligne li (J'attends, accueil, Tout voir).
 * @param {HTMLElement} li @param {any} o outils de jour.js (api, action, toast, charger, mail, sortir, revenir…)
 */
export function ouvrirAttente(li, o) {
  fermerFiches({ sauf: ['dossier'] }); // lot 8 : la fiche d'un dossier reste dessous
  const id = li.dataset.id;
  const cote = colonneDroite();
  const sec = document.createElement('section');
  sec.className = `a4 fiche4 attente-fiche ${cote ? 'cote' : 'page'}`;
  sec.setAttribute('role', 'dialog');
  sec.setAttribute('aria-labelledby', 'fiche-titre');
  if (!cote) sec.setAttribute('aria-modal', 'true');
  sec.dataset.id = id;
  const etat = { f: null };
  const rendre = (opt = {}) => { sec.innerHTML = pageFicheAttente(etat.f, opt); brancherFicheAttente(sec, li, etat, o); };
  const relire = () => o.api('&vue=attente&id=' + encodeURIComponent(id)).then((f) => {
    if (!ouverte || ouverte.sec !== sec) return;
    etat.f = f;
    const focus = document.activeElement && sec.contains(document.activeElement);
    rendre();
    if (focus) sec.querySelector('#fiche-titre')?.focus({ preventScroll: true });
  }).catch((e) => {
    if (!ouverte || ouverte.sec !== sec || e.message === 'connexion') return;
    if (!etat.f) { etat.f = { introuvable: true, message: o.messageErreur ? o.messageErreur(e) : e.message }; rendre(); return; }
    o.toast(o.messageErreur ? o.messageErreur(e) : e.message);
  });
  ouverte = { sec, li, id, relire };
  const montrer = () => {
    rendre({ charge: true });
    document.body.appendChild(sec);
    document.body.classList.add(cote ? 'fiche-cote' : 'fiche-page');
    if (!cote) [...document.body.children].forEach((x) => { if (x !== sec && !x.inert && !['toast', 'feuille', 'fond', 'raisons'].includes(x.id)) { x.inert = true; x.dataset.inertFiche = '1'; } });
    sec.querySelector('#fiche-titre')?.focus({ preventScroll: true });
  };
  if (doux() && document.startViewTransition && !cote) document.startViewTransition(montrer); else montrer();
  document.addEventListener('keydown', echap, true);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { etat.f = { introuvable: true, message: 'Pas de réseau : la fiche s’ouvrira au retour du réseau.' }; rendre(); return; }
  relire();
}

function brancherFicheAttente(sec, li, etat, o) {
  const f = etat.f || {}, id = sec.dataset.id;
  sec.querySelectorAll('[data-fermer]').forEach((b) => { b.onclick = () => fermerAttente(); });
  const fermerPuis = (corps, dit) => { fermerAttente({ focus: false }); envoiDiffere(o, { li, corps, dit }); };
  sec.querySelector('[data-recu]')?.addEventListener('click', () => fermerPuis({ action: 'relance_reponse', id }, 'Reçu : attente fermée.'));
  sec.querySelector('[data-abandon]')?.addEventListener('click', () => fermerPuis({ action: 'relance_abandon', id }, 'Plus attendu : attente fermée.'));
  sec.querySelector('[data-regle]')?.addEventListener('click', () => fermerPuis({ action: 'relance_reponse', id }, 'Échéance réglée.'));
  sec.querySelector('[data-mail]')?.addEventListener('click', () => o.mail(f.mail));
  sec.querySelector('[data-relance]')?.addEventListener('click', () => {
    o.mail(f.brouillon && f.brouillon.lien);
    try { localStorage.setItem(CLE_OUVERT + id, f.aujourdhui); } catch { /* rien */ }
  });
  sec.querySelector('[data-preparer]')?.addEventListener('click', (e) => preparerRelance(id, o, e.currentTarget));
  const bc = sec.querySelector('[data-continuer]'), choix = sec.querySelector('.continuer-choix');
  bc?.addEventListener('click', () => { choix.hidden = !choix.hidden; bc.setAttribute('aria-expanded', String(!choix.hidden)); if (!choix.hidden) choix.querySelector('button')?.focus(); });
  choix?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-comment]');
    if (!b || choix.dataset.envoi) return;
    choix.dataset.envoi = '1';
    const r = await o.action({ action: 'continuer', id, comment: b.dataset.comment }, null);
    delete choix.dataset.envoi;
    if (!r || r.ok === false) return;
    fermerAttente({ focus: false });
    o.toast(r.horsligne ? 'Noté. Pas de réseau : partira à son retour.' : (r.message || 'Noté'));
    o.charger();
  });
  // retour par balayage depuis le bord gauche (24 pt) : plus d'un tiers de la largeur = retour
  const bord = sec.querySelector('.bord-retour');
  if (bord) {
    let x0 = null;
    bord.addEventListener('pointerdown', (e) => { x0 = e.clientX; try { bord.setPointerCapture(e.pointerId); } catch { /* rien */ } });
    bord.addEventListener('pointermove', (e) => { if (x0 != null && doux()) sec.style.transform = `translateX(${Math.max(0, e.clientX - x0)}px)`; });
    const fin = (e) => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; sec.style.transform = ''; if (dx > sec.offsetWidth / 3) fermerAttente(); };
    bord.addEventListener('pointerup', fin);
    bord.addEventListener('pointercancel', () => { x0 = null; sec.style.transform = ''; });
  }
}
