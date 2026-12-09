// Mon QG — lot 3 de la refonte : écran « J'attends » (maquette v4 écran 08, spec É3 « Relance due », cahier REL5, REL6, REL9,
// ECR11, DON1 ; décision C66, style Things 3). En haut : rond retour, « J'attends » et le nombre d'attentes en petit gris ;
// « N relances prêtes dans Outlook » en ligne bleue discrète ; puis UNE liste fine, la plus ancienne en haut : une ligne par
// attente (titre sur 2 lignes au plus, dessous en petit gris le contact et le dossier, à droite « 9 j »). Toucher une ligne la
// déplie en carte : ce qu'on attend, depuis quand, la prochaine relance, les liens (mail, relance) et les actions (Reçu,
// relance, Plus attendu, Voir le détail → fiche, public/attente.js). Rien d'écrit en gros. Données : vue « attente » du cœur
// (api/_coeur/attenteVue.js). Rendu pur (tests sans navigateur) ; les échanges passent par les outils de jour.js.
import { esc, ic, chiffre, alertesDe, luLeTexte } from './accueil.js?v=12';
import { lienner } from './carte.js?v=4';
import { ouvrirAttente, envoiDiffere, quandRelatif, jjmm, preparerRelance } from './attente.js?v=2';

const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;

/** Sous-ligne courte : contact · dossier ; « Relance prête » ou « Relance à faire » en bleu discret. */
export function sousLigneAttente(a) {
  const bouts = [];
  if (a.contact) bouts.push(esc(a.contact));
  if (a.dossier) bouts.push(esc(a.dossier));
  if (a.relance_prete) bouts.push('<span class="bleu">Relance prête</span>');
  else if (a.due) bouts.push('<span class="bleu">Relance à faire</span>');
  return bouts.join(' · ');
}

/** Une attente (façon Things) : petite icône, titre, sous-ligne ; le nombre de jours à droite, en gris. */
export function ligneAttenteHTML(a) {
  const titre = String(a.titre || '').trim() || 'Sans objet', s = sousLigneAttente(a);
  const jours = a.jours == null ? '' : `<span class="jours" aria-label="${esc(`depuis ${a.jours} ${pluriel(a.jours, 'jour')}`)}">${esc(String(a.jours))} j</span>`;
  return `<li class="ligne tache attente4" data-id="${esc(a.id)}" data-genre="relance"${a.mail ? ` data-mail="${esc(a.mail)}"` : ''}>`
    + `<span class="tache-in"><span class="a-ic" aria-hidden="true">${ic('attente')}</span><span class="corps" role="button" tabindex="0" aria-expanded="false">`
    + `<span class="t">${esc(titre)}</span>${s ? `<span class="s">${s}</span>` : ''}</span>${jours}</span></li>`;
}

/** La carte dépliée d'une attente : tout le détail, les liens et les actions. */
export function carteAttenteHTML(a, auj) {
  a = a || {};
  const infos = [];
  if (a.contact) infos.push(`De : ${esc(a.contact)}`);
  if (a.envoye_le) infos.push(`Demandé le ${esc(jjmm(a.envoye_le))}${a.jours != null ? ` (${esc(quandRelatif(a.envoye_le, auj).toLowerCase())})` : ''}`);
  if (a.brouillon) infos.push(`Relance prête depuis le ${esc(jjmm(a.brouillon.le))}`);
  else if (a.prochaine) infos.push(a.due ? 'Relance à faire aujourd’hui' : `Relance le ${esc(jjmm(a.prochaine))}`);
  if (a.nb_relances > 0) infos.push(`${a.nb_relances} ${pluriel(a.nb_relances, 'relance')} déjà ${a.nb_relances > 1 ? 'envoyées' : 'envoyée'}`);
  const attendus = (a.elements || []).filter((e) => e.etat === 'attendu').map((e) => e.libelle), recus = (a.elements || []).filter((e) => e.etat === 'recu').map((e) => e.libelle);
  const relance = a.brouillon && a.brouillon.lien ? ['relance', 'mail', 'Ouvrir la relance'] : ['preparer', 'note', 'Préparer la relance'];
  return '<div class="pli" role="group" aria-label="Détail">'
    + (attendus.length > 1 || recus.length ? `<p class="p-note">${attendus.length ? `<b>J’attends :</b> ${lienner(attendus.join(', '))}` : ''}${recus.length ? `${attendus.length ? '\n' : ''}<b>Déjà reçu :</b> ${lienner(recus.join(', '))}` : ''}</p>` : '')
    + (infos.length ? `<p class="p-infos">${infos.join(' · ')}</p>` : '')
    + (a.brouillon && a.brouillon.avertissement ? `<p class="p-infos">${esc(a.brouillon.avertissement)}</p>` : '')
    + (a.dossier ? `<button class="p-lien" data-p="voir-dossier">${ic('dossier')}<span>Rattachée à : <b>${esc(a.dossier)}</b></span></button>` : '')
    + (a.mail ? `<button class="p-lien" data-p="mail">${ic('mail')}<span>Ouvrir le mail envoyé</span></button>` : '')
    + `<button class="p-lien" data-p="fiche">${ic('note')}<span>Voir le détail</span></button>`
    + `<div class="p-actions"><button class="p-act large" data-p="recu">${ic('ok')}<span>Reçu</span></button>`
    + `<button class="p-act ligne-entiere" data-p="${relance[0]}">${ic(relance[1])}<span>${relance[2]}</span></button><button class="p-act efface" data-p="abandon">Plus attendu</button></div></div>`;
}

/**
 * Écran 08 « J'attends ».
 * @param {any} d vue « attente » du cœur @param {{ luLe?: string | null }} [o]
 */
export function pageAttends(d, { luLe = null } = {}) {
  d = d || {};
  const l = Array.isArray(d.attentes) ? d.attentes : null;
  const alertes = alertesDe(d);
  const total = l ? l.length : d.total;
  const tete = `<div class="a4 attends4${luLe ? ' vue-gardee' : ''}" data-aujourdhui="${esc(d.aujourdhui || '')}">`
    + `<div class="nav"><button class="rond-b retour4" data-retour aria-label="Retour à Aujourd’hui">${ic('chevG')}</button><button class="rond-b ouvrir-menu" aria-label="Plus d’options" aria-expanded="false" aria-haspopup="menu">${ic('points')}</button>`
    + `<div class="menu" role="menu"><button role="menuitem" data-actualiser>${ic('actualiser')}Actualiser</button></div></div>`
    + `<div class="horsligne" role="status">${ic('nuage')}<span class="hl-hors">${luLe ? `Hors ligne · ${esc(luLeTexte(luLe))}.` : 'Hors ligne : tes gestes partiront au retour du réseau.'}</span></div>`
    + `<h1 class="titre"><span>J’attends</span><span class="compteur" data-compteur aria-label="${esc(total == null ? 'nombre inconnu' : `${total} ${pluriel(total, 'attente')}`)}">${esc(chiffre(total))}</span></h1>`
    + (alertes.length ? `<p class="ligne-info">${ic('alerte')}<span>${esc(alertes.join(' '))}</span></p>` : '')
    + (d.pretes > 0 ? `<p class="ligne-info bleu">${ic('attente')}<span>${d.pretes} ${pluriel(d.pretes, 'relance')} ${d.pretes > 1 ? 'prêtes' : 'prête'} dans Outlook</span></p>` : '');
  const pied = '<div class="tirer" aria-hidden="true"><span class="roue"></span></div><div class="annonce" role="status" aria-live="polite"></div></div>';
  if (!l) return tete + '<div class="carte"><p class="pas-lu">Je n’arrive pas à lire tes attentes pour l’instant.</p></div>' + pied;
  if (!l.length) return tete + `<div class="carte vide"><div class="tout-fait">${ic('boite')}<b>Tu n’attends rien</b><p>Mon QG note seul ce que tu attends quand tu envoies un mail.</p></div></div>` + pied;
  return tete + '<div class="section petite"><h2>La plus ancienne en haut</h2></div>'
    + `<div class="carte"><ul class="attends-liste" aria-label="J’attends">${l.map(ligneAttenteHTML).join('')}</ul></div>`
    + '<p class="note-bas">Mon QG cherche la réponse partout et prépare seul la relance après 5 jours ouvrés. Rien ne part sans toi.</p>' + pied;
}

/** Chargement : la forme de la page en gris pâle, sans aucun chiffre. */
export function squeletteAttends() {
  const l = (w) => `<div class="sq-ligne"><span class="c"></span><span><span class="sq" style="width:${w}px;height:19px"></span><span class="sq" style="width:${w - 90}px;height:16px;margin-top:6px"></span></span></div>`;
  return '<div class="a4 attends4 charge" aria-busy="true" aria-label="Chargement"><div class="nav"><span class="rond-b"></span></div>'
    + '<h1 class="titre"><span class="sq" style="width:150px;height:34px"></span></h1>'
    + `<div class="section petite"><span class="sq" style="width:180px;height:19px"></span></div><div class="carte">${[220, 180, 200].map(l).join('')}</div></div>`;
}

const donnee = (d, id) => ((d && d.attentes) || []).find((x) => x.id === id) || null;
function fermerCartes(racine) {
  racine.querySelectorAll('.attente4.ouverte').forEach((li) => { li.classList.remove('ouverte'); li.querySelector('.pli')?.remove(); li.querySelector('.corps')?.setAttribute('aria-expanded', 'false'); });
}
function basculer(li, o) {
  const racine = li.closest('.a4'), ouverte = li.classList.contains('ouverte');
  fermerCartes(racine);
  if (ouverte) return;
  const d = o.donnees() || {};
  li.insertAdjacentHTML('beforeend', carteAttenteHTML(donnee(d, li.dataset.id) || { id: li.dataset.id }, d.aujourdhui));
  li.classList.add('ouverte');
  li.querySelector('.corps')?.setAttribute('aria-expanded', 'true');
  li.querySelector('.pli').addEventListener('keydown', (e) => { if (e.key === 'Escape') { fermerCartes(racine); li.querySelector('.corps')?.focus(); } });
}

/**
 * Gestes de « J'attends » : menu (Actualiser), une ligne touchée se déplie, les actions de la carte ; le compteur suit.
 * @param {HTMLElement} racine @param {any} o outils de jour.js (+ donnees, mail, charger)
 */
export function brancherAttends(racine, o) {
  if (!racine) return;
  const menu = racine.querySelector('.menu'), bm = racine.querySelector('.ouvrir-menu');
  if (bm && menu) {
    const fermerMenu = () => { menu.classList.remove('vu'); bm.setAttribute('aria-expanded', 'false'); };
    bm.onclick = (e) => { e.stopPropagation(); const vu = menu.classList.toggle('vu'); bm.setAttribute('aria-expanded', String(vu)); if (vu) menu.querySelector('button')?.focus(); };
    racine.addEventListener('click', (e) => { if (menu.classList.contains('vu') && !e.target.closest('.menu')) fermerMenu(); });
    menu.querySelector('[data-actualiser]').onclick = () => { fermerMenu(); o.charger(); };
  }
  racine.addEventListener('click', (e) => {
    const b = e.target.closest('.pli [data-p]');
    if (b) { e.preventDefault(); agir(b, o); return; }
    if (e.target.closest('.pli')) return; // un lien de la note s'ouvre, rien d'autre
    const corps = e.target.closest('.attends-liste .corps');
    if (corps) basculer(corps.closest('.attente4'), o);
  });
  racine.addEventListener('keydown', (e) => { const corps = e.target.closest && e.target.closest('.attends-liste .corps'); if (corps && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); basculer(corps.closest('.attente4'), o); } });
  if (typeof MutationObserver === 'undefined') return;
  // le nombre du titre suit les gestes (Reçu, Plus attendu, Annuler) sans relire la page
  new MutationObserver(() => {
    const c = racine.querySelector('[data-compteur]'); if (!c || c.textContent === '?') return;
    const n = racine.querySelectorAll('.attends-liste > .attente4:not(.partie)').length;
    if (c.textContent !== String(n)) { c.textContent = String(n); c.setAttribute('aria-label', `${n} ${pluriel(n, 'attente')}`); }
  }).observe(racine, { subtree: true, attributes: true, attributeFilter: ['class'] });
}

/** Une action de la carte dépliée. @param {HTMLElement} b @param {any} o */
async function agir(b, o) {
  const li = b.closest('.attente4'), racine = li.closest('.a4'), id = li.dataset.id, p = b.dataset.p;
  if (li.classList.contains('partie') || li.dataset.envoi) return;
  const a = donnee(o.donnees(), id) || { id };
  if (p === 'mail') { o.mail(li.dataset.mail); return; }
  if (p === 'voir-dossier') { o.charger('projets'); return; }
  if (p === 'fiche') { fermerCartes(racine); ouvrirAttente(li, o); return; }
  if (p === 'relance') { o.mail(a.brouillon && a.brouillon.lien); return; }
  if (p === 'preparer') { await preparerRelance(id, o, b); return; }
  if (p === 'recu' || p === 'abandon') {
    fermerCartes(racine);
    envoiDiffere(o, { li, corps: { action: p === 'recu' ? 'relance_reponse' : 'relance_abandon', id }, dit: p === 'recu' ? 'Reçu : attente fermée.' : 'Plus attendu : attente fermée.' });
  }
}
