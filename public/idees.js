// Mon QG — lot 7 de la refonte : page « Idées » et revue des idées une fois par mois (maquette v4 « Idées » ; cahier IDE1,
// ECR5 ; décision C76 du 09/12, reprise de la revue de la V2 du 03/11).
// La page Idées reste derrière un lien (Tout voir › Ailleurs › Idées), jamais sur l'accueil (ECR5).
// La revue : une idée à la fois, la plus ancienne d'abord, 4 gros boutons : « J'en fais une tâche » (rangée dans « Un jour »),
// « J'en fais un dossier » (« Pas encore lancé »), « Je la garde » (rien n'est écrit), « Plus utile » (Archivé, rien n'est
// supprimé). Les choix qui écrivent partent après le bandeau « Annuler » (4, 8 ou 12 s, réglage MES1) : rien ne part si
// « Annuler » est touché. Proposée une fois par mois : au bout de la journée (« Journée finie », tout est fait) ou par le lien
// de la page ; « Pas maintenant » la repousse de 3 jours. Mémoire de l'appareil : qg_idees { fait, revient, propose }.
// Rendu pur (tests sans navigateur) ; les échanges passent par les outils de jour.js.
import { esc, chiffre } from './accueil.js?v=16';
import { ic, tete6, pied6, squelette6 } from './reponses.js?v=3';

const CLE = 'qg_idees';
export const JOURS_ENTRE_REVUES = 30;
export const PAS_MAINTENANT_MS = 3 * 86400000;
export const VERROU_MS = 600; // appuis ignorés juste après l'arrivée d'une carte
const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const joursEntre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(String(a).slice(0, 10) + 'T12:00:00Z')) / 86400000);
const surLien = (u) => (/^https:\/\//i.test(String(u || '')) ? String(u) : null);

/** Mémoire de la revue sur l'appareil. */
export function lireRevue(stockage = globalThis.localStorage) {
  try { const r = JSON.parse((stockage && stockage.getItem(CLE)) || '{}'); return r && typeof r === 'object' ? r : {}; } catch { return {}; }
}
export function ecrireRevue(patch, stockage = globalThis.localStorage) {
  const r = { ...lireRevue(stockage), ...patch };
  try { stockage.setItem(CLE, JSON.stringify(r)); } catch { /* sans mémoire : la revue sera reproposée, rien de perdu */ }
  return r;
}
/**
 * La revue est due : jamais faite ou faite il y a 30 jours au moins, et « Pas maintenant » passé.
 * @param {{ fait?: string, revient?: number }} m @param {string} auj AAAA-MM-JJ @param {number} [maintenant]
 */
export function revueDue(m, auj, maintenant = Date.now()) {
  const r = m || {};
  if (Number(r.revient) > maintenant) return false;
  const n = /^\d{4}-\d{2}-\d{2}/.test(String(r.fait || '')) ? joursEntre(r.fait, auj) : NaN;
  return !(n >= 0 && n < JOURS_ENTRE_REVUES); // fait absent ou illisible = jamais faite
}
/** Les idées dans l'ordre de la revue : la plus ancienne d'abord. */
export const ordreRevue = (idees) => (Array.isArray(idees) ? idees : []).filter((i) => i && i.id).slice().sort((a, b) => String(a.cree || '9999').localeCompare(String(b.cree || '9999')));

/** « Notée il y a 3 semaines. » */
export function age(cree, auj) {
  if (!cree || !auj) return '';
  const n = joursEntre(cree, auj);
  if (!(n > 0)) return 'Notée aujourd’hui.';
  return 'Notée il y a ' + (n >= 60 ? `${Math.round(n / 30)} mois` : n >= 14 ? `${Math.round(n / 7)} semaines` : `${n} ${pluriel(n, 'jour')}`) + '.';
}

/** C122 (audit des écrans du 14/12) : sur l'ordinateur (body.pc8), liste à gauche, idée choisie à droite ; le téléphone ne change pas. */
const surPc = () => typeof document !== 'undefined' && !!document.body && document.body.classList.contains('pc8');
/** C123 (I1) : sur l'iPhone (body.tel), chaque idée s'ouvre aussi (en grand, par-dessus la liste) et « + Noter une idée » est en bas. */
const surTel = () => typeof document !== 'undefined' && !!document.body && document.body.classList.contains('tel');
// C122 (I1) : sur l'ordinateur, chaque idée s'ouvre (clic ou clavier) : sa carte de revue à droite
const ligneIdee = (i, auj, pc = false) => `<li class="id7"${pc ? ` data-idee-id="${esc(i.id)}" role="button" tabindex="0"` : ''}>`
  + `<span class="id7-t">${esc(i.titre)}</span><span class="id7-s">${esc([i.genre === 'Idée business' ? 'Idée business' : '', age(i.cree, auj)].filter(Boolean).join(' · '))}</span></li>`;
const invitation = (n) => `<div class="carte id7-propose" data-id7-propose><p class="id7-q">On revoit tes <b>${chiffre(n)} ${pluriel(n, 'idée')}</b> ? Une fois par mois, une à la fois.</p>`
  + `<div class="id7-deux"><button class="btn-plein" data-id7-commencer>On y va</button><button class="btn-texte" data-id7-pas>Pas maintenant</button></div></div>`;

/**
 * Page « Idées » : l'invitation du mois (si la revue est due), le lien « Revoir mes idées », puis la liste.
 * @param {{ aujourdhui?: string, idees?: any[] | null, erreur?: string }} d vue « idees » du cœur @param {any} [stockage]
 */
export function pageIdees(d, stockage = globalThis.localStorage, pc = surPc(), tel = !pc && surTel()) {
  d = d || {};
  const auj = d.aujourdhui || '';
  const liste = Array.isArray(d.idees) ? ordreRevue(d.idees) : null;
  const n = liste ? liste.length : null;
  const due = !!(liste && liste.length && revueDue(lireRevue(stockage), auj));
  const corps = liste === null
    ? `<div style="height:14px"></div><div class="carte"><p class="pas-lu">${esc(d.erreur ? `Je n’arrive pas à lire tes idées pour l’instant (${d.erreur}).` : 'Je n’arrive pas à lire tes idées pour l’instant.')}</p></div>`
    : liste.length ? (due ? invitation(liste.length) : `<button class="btn-large id7-lien" data-id7-commencer>${ic('idee')}Revoir mes idées une par une</button>`)
      + `<div class="section petite"><h2>Toutes tes idées</h2></div><div class="carte"><ul class="id7-liste" aria-label="Idées">${liste.map((i) => ligneIdee(i, auj, pc || tel)).join('')}</ul></div>`
      + (pc || tel ? NOTER : '')
      : `<div style="height:14px"></div><div class="carte"><div class="tout-fait p6-vide">${ic('idee')}<b>Aucune idée notée</b><p>Dis « idée » quand tu ajoutes une chose : elle arrive ici, et on la revoit une fois par mois.</p></div></div>`;
  return `<div class="a4 p6 p7 idees7" data-aujourdhui="${esc(auj)}">${tete6()}`
    + `<h1 class="titre"><span>Idées</span><span class="compteur" data-compteur aria-label="${esc(n == null ? 'nombre inconnu' : `${n} ${pluriel(n, 'idée')}`)}">${esc(chiffre(n))}</span></h1>`
    + '<p class="sous-titre">On les revoit une fois par mois.</p><div class="id7-zone">' + corps + '</div>'
    + (pc ? `<aside class="h8-cote id7-cote" data-aujourdhui="${esc(auj)}" aria-label="Idée choisie"><div class="id7-zone"></div></aside>` : '') + pied6 + '</div>';
}
// C122 (I3) : noter une idée sur place, en bas de la liste (même saisie que « Ajouter », genre Idée imposé)
const NOTER = '<form class="h8-noter" data-noter><input name="idee" maxlength="200" aria-label="Noter une idée" placeholder="+ Noter une idée" autocomplete="off"><button type="submit">Noter</button></form>';
export const squeletteIdees = () => squelette6('idees7', 120);

/** Une idée de la revue, en grand, avec les 4 choix. */
export function carteRevue(i, reste, auj, seule = false, sansCompte = false) {
  const lien = surLien(i.lien);
  return `<div class="id7-revue" data-idee="${esc(i.id)}">${sansCompte ? '' : `<p class="id7-cpt" aria-live="polite">${chiffre(reste)} ${pluriel(reste, 'idée')} à revoir</p>`}`
    + `<div class="carte id7-carte"><p class="id7-genre">${esc(i.genre === 'Idée business' ? 'Idée business' : 'Idée')}</p><h2 class="id7-titre">${esc(i.titre)}</h2>`
    + (i.detail ? `<p class="id7-detail">${esc(String(i.detail).slice(0, 400))}</p>` : '') + `<p class="id7-age">${esc(age(i.cree, auj))}</p>`
    + (lien ? `<a class="id7-fiche" href="${esc(lien)}" target="_blank" rel="noopener">${ic('lien')}Ouvrir la fiche</a>` : '') + '</div>'
    + '<p class="id7-q2">Qu’est-ce qu’on en fait ?</p><div class="id7-choix">'
    + '<button class="btn-plein" data-choix="tache">J’en fais une tâche</button><button class="btn-plein" data-choix="dossier">J’en fais un dossier</button>'
    + '<button class="id7-doux" data-choix="garde">Je la garde</button><button class="id7-doux" data-choix="plus">Plus utile</button></div>'
    + (seule ? '' : '<button class="btn-texte id7-stop" data-id7-stop>Arrêter pour aujourd’hui</button>') + '</div>'; // C78 : une seule idée, rien à arrêter
}
export const finRevue = (seule = false) => seule
  ? `<div class="carte vide id7-fin"><div class="tout-fait">${ic('ok')}<b>C’est noté</b><p>Tes autres idées attendent la revue du mois.</p></div></div><button class="btn-large" data-id7-liste>Voir mes idées</button>`
  : `<div class="carte vide id7-fin"><div class="tout-fait">${ic('ok')}<b>Idées revues</b><p>Prochaine revue dans un mois.</p></div></div>`
  + '<button class="btn-large" data-retour>Retour à l’accueil</button>';

const DIT = { tache: 'C’est une tâche, rangée dans « Un jour »', dossier: 'C’est un dossier, « Pas encore lancé »', plus: 'Plus utile : archivée, rien n’est effacé', garde: 'Gardée. On la revoit dans un mois' };

/**
 * Lance la revue dans la page (une idée à la fois).
 * C78 : seule = une seule idée, celle qu'on vient de dicter (« Changer » de la feuille Ajouter) : la revue du mois n'est pas notée faite.
 * @param {HTMLElement} racine la page (.idees7) @param {any[]} idees @param {any} o outils de jour.js @param {{ seule?: boolean }} [opt]
 */
export function commencerRevue(racine, idees, o, { seule = false, sansCompte = false } = {}) {
  const auj = racine.dataset.aujourdhui || '';
  if (!seule) ecrireRevue({ fait: auj, revient: 0 });
  const file = ordreRevue(idees);
  const zone = racine.querySelector('.id7-zone');
  if (!zone) return;
  racine.classList.add('en-revue');
  let verrou = 0; // relecture GRAVE 1 : un double appui ne touche jamais la carte suivante
  const montrer = () => {
    verrou = Date.now() + VERROU_MS;
    zone.innerHTML = file.length ? carteRevue(file[0], file.length, auj, seule, sansCompte) : finRevue(seule);
    const premier = zone.querySelector(file.length ? '.id7-titre' : '.tout-fait b');
    if (premier) { premier.setAttribute('tabindex', '-1'); /** @type {HTMLElement} */ (premier).focus({ preventScroll: true }); }
    zone.querySelectorAll('[data-retour]').forEach((b) => { /** @type {HTMLElement} */ (b).onclick = () => { window.scrollTo(0, 0); o.charger('jour'); }; });
    zone.querySelectorAll('[data-id7-liste]').forEach((b) => { /** @type {HTMLElement} */ (b).onclick = () => { window.scrollTo(0, 0); o.charger('idees'); }; });
  };
  zone.onclick = (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (Date.now() < verrou) return;
    if (t && t.closest('[data-id7-stop]')) { o.toast('D’accord. Les idées restantes reviendront à la prochaine revue'); o.charger('idees'); return; }
    const b = t && /** @type {HTMLElement | null} */ (t.closest('[data-choix]'));
    if (!b || !file.length) return;
    const idee = file.shift(), choix = b.dataset.choix || '';
    montrer();
    if (choix === 'garde') { o.toast(DIT.garde); return; }
    const corps = { action: 'idee_decider', id: idee.id, choix, titre: idee.titre };
    const duree = o.DUREE_ANNULER;
    const minuterie = setTimeout(async () => { o.oublierEnvoi?.(idee.id); await o.action(corps, null); }, duree + 300); // un seul message en cas d'échec : celui de o.action (jour.js)
    o.garderEnvoi?.(idee.id, corps, minuterie); // appli quittée pendant le bandeau : le choix part quand même
    o.toast(DIT[choix], () => { clearTimeout(minuterie); o.oublierEnvoi?.(idee.id); file.unshift(idee); montrer(); o.toast('Remise'); }, { duree });
  };
  montrer();
}

/**
 * @param {HTMLElement} racine la page (.idees7) @param {any} o outils de jour.js @param {any} d vue « idees »
 */
export function brancherIdees(racine, o, d) {
  if (!racine || racine.dataset.branche) return;
  racine.dataset.branche = '1';
  const cote = /** @type {HTMLElement | null} */ (racine.querySelector('.id7-cote')); // C122 : l'ordinateur revoit les idées à droite
  const ou = cote || racine;
  const idees = (d && Array.isArray(d.idees)) ? d.idees : [];
  const une = (li) => { // C122 (I1) : une idée choisie dans la liste, sa carte à droite
    const i = li && idees.find((x) => x && x.id === li.dataset.ideeId); if (!i) return;
    if (!cote) { commencerRevue(racine, [i], o, { seule: true, sansCompte: true }); const r = racine.querySelector('.nav .retour4'); if (r) { const n = /** @type {HTMLElement} */ (r.cloneNode(false)); n.removeAttribute('data-retour'); n.textContent = '‹ Idées'; n.setAttribute('aria-label', 'Retour aux idées'); n.onclick = () => o.charger('idees'); r.replaceWith(n); } window.scrollTo(0, 0); return; } // C123 (I1, M3) : iPhone, un seul retour « ‹ Idées » en haut
    racine.querySelectorAll('[data-idee-id]').forEach((x) => x.classList.toggle('choisie', x === li));
    commencerRevue(cote, [i], o, { seule: true, sansCompte: true });
  };
  racine.addEventListener('keydown', (e) => { const li = e.target instanceof Element && e.target.closest('[data-idee-id]'); if (li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); une(li); } });
  racine.querySelector('[data-noter]')?.addEventListener('submit', async (e) => { // C122 (I3)
    e.preventDefault();
    const f = /** @type {HTMLFormElement} */ (e.currentTarget), champ = /** @type {HTMLInputElement} */ (f.querySelector('input')), texte = champ.value.trim();
    if (!texte || f.dataset.envoi) return;
    f.dataset.envoi = '1';
    const r = await o.action({ action: 'ajouter', texte: 'Idée : ' + texte, fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone }, null);
    delete f.dataset.envoi;
    if (r && r.ok !== false) { champ.value = ''; o.toast('Idée notée'); o.charger('idees'); }
  });
  racine.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t || racine.classList.contains('en-revue')) return;
    const li = t.closest('[data-idee-id]'); if (li) { une(li); return; }
    if (t.closest('[data-id7-commencer]')) { commencerRevue(ou, idees, o); return; }
    if (t.closest('[data-id7-pas]')) {
      ecrireRevue({ revient: Date.now() + PAS_MAINTENANT_MS });
      const p = racine.querySelector('[data-id7-propose]');
      if (p) p.outerHTML = `<button class="btn-large id7-lien" data-id7-commencer>${ic('idee')}Revoir mes idées une par une</button>`;
      o.toast('D’accord, je te le repropose dans 3 jours');
    }
  });
  // C78 : « Changer » après une idée dictée : cette idée seule, en grand, avec ses 4 choix
  if (o.etat && o.etat.revueIdee) {
    const v = o.etat.revueIdee; o.etat.revueIdee = null;
    const id = typeof v === 'string' ? v : v && v.id;
    // pas encore lue dans Notion (création toute fraîche) : ajoutée ici avec son id et son titre
    const i = (d && Array.isArray(d.idees) ? d.idees.find((x) => x && x.id === id) : null)
      || (id && v && v.titre ? { id, titre: v.titre, genre: 'Idée', cree: new Date().toISOString() } : null);
    if (i) { commencerRevue(ou, [i], o, { seule: true }); return; }
    o.toast('Ton idée n’est pas encore dans la liste : réessaie dans un instant');
  }
  if (o.etat && o.etat.revueDemandee) { o.etat.revueDemandee = false; if (idees.length) { commencerRevue(ou, idees, o); return; } }
  if (cote && idees.length) une(racine.querySelector('[data-idee-id]')); // C122 (T2) : la 1re idée (la plus ancienne) ouverte d'emblée
}

/**
 * « Journée finie » (tout est fait) : si la revue du mois est due, une feuille la propose (une fois par jour au plus).
 * @param {any} o outils de jour.js (api, feuille, fermerFeuille, charger, toast, etat)
 */
export async function proposerRevue(o, stockage = globalThis.localStorage) {
  const auj = (o.etat && o.etat.donnees && o.etat.donnees.aujourdhui) || '';
  const m = lireRevue(stockage);
  if (!auj || m.propose === auj || !revueDue(m, auj)) return false;
  const d = await o.api('&vue=idees').catch(() => null);
  const n = d && Array.isArray(d.idees) ? d.idees.length : 0;
  if (!n || (o.etat && o.etat.vue !== 'jour')) return false;
  // relecture : jamais par-dessus un bandeau « Annuler » encore visible ni une autre feuille
  if (document.querySelector('#toast.vu #t-annuler') || !document.getElementById('feuille')?.hidden) return false;
  ecrireRevue({ propose: auj }, stockage);
  o.feuille(`<div class="id7-feuille"><p class="id7-q">Tout est fait. C’est le moment de revoir tes <b>${chiffre(n)} ${pluriel(n, 'idée')}</b> (une fois par mois).</p>`
    + '<button class="id7-gros plein" data-id7-oui>On y va</button><button class="id7-gros" data-id7-plus-tard>Pas maintenant</button></div>');
  const f = document.getElementById('feuille');
  if (!f) return false;
  f.classList.add('f4');
  f.onclick = (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (t.closest('[data-id7-oui]')) { o.fermerFeuille(); if (o.etat) o.etat.revueDemandee = true; window.scrollTo(0, 0); o.charger('idees'); }
    else if (t.closest('[data-id7-plus-tard]')) { o.fermerFeuille(); ecrireRevue({ revient: Date.now() + PAS_MAINTENANT_MS }, stockage); o.toast('D’accord, je te le repropose dans 3 jours'); }
  };
  return true;
}
