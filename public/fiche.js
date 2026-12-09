// Mon QG — lot 2 de la refonte : fiche d'une tâche (spec É3, maquette v4 écran 04, cahier ECR7, ECR9, ECR19, TAC8, AGE1, MES1,
// DON1, DOS5 ; décisions Q6, Q9, Q11). En haut : retour et « … » (Monter, Descendre, Changer de dossier). Puis la case ronde et
// le titre en 26 pt, UNE puce corail « En retard de N jours », la note, le groupe Quand / Heure précise / Dossier, « N'oublie
// pas » (si le réglage est allumé), « Fait » en gros bouton, « Plus tard » (Demain, Dans une semaine, Un jour) et « Effacer ».
// Téléphone : page entière par-dessus la liste (le reste inert), retour par le bord gauche (24 pt) ; dès 1000 px : colonne de
// droite, la liste reste lisible à gauche (ECR19). Échap ferme ; le focus va au titre puis revient sur la ligne.
// Effacer = la tâche part (Archivé dans Notion), « Annuler » 4 s, pas de confirmation (Q11). Rendu pur (tests sans navigateur) ;
// les échanges passent par les outils de jour.js (api, action, toast…) : pas d'import circulaire.
import { esc, ic, pastille, caseRonde, dateLongue, doux, inscrireFiche, fermerFiches, colonneDroite } from './accueil.js?v=13';

const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const heureLisible = (h) => { const [a, b] = String(h).split(':'); return `${Number(a)} h ${b || '00'}`; };
const sansAdresses = (t) => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '').replace(/\s+/g, ' ').trim();

/** « Quand » : Aujourd'hui (le jour même ou en retard), Demain, Un jour (sans date), sinon la date en toutes lettres. */
export function quandLisible(f) {
  if (!f.date) return 'Un jour';
  if (f.en_retard || (f.aujourdhui && f.date <= f.aujourdhui)) return 'Aujourd’hui';
  if (f.demain && f.date === f.demain) return 'Demain';
  return dateLongue(f.date);
}
/** DON1 : le dossier n'est jamais une ligne vide. undefined = pas encore lu. */
export function dossierLisible(dossier, horsligne = false) {
  if (dossier === undefined) return horsligne ? 'Pas lu (hors ligne)' : 'Pas lu pour l’instant';
  if (!dossier) return 'Aucun dossier';
  return dossier.nom || 'Dossier lié (nom illisible pour l’instant)';
}

const ligneGroupe = (icone, nom, val, attr = '') => `<div class="g-ligne">${pastille(icone)}<span class="nom">${esc(nom)}</span><span class="val"${attr}>${esc(val)}</span></div>`;
const article = (cle, icone, texte, inactif, raison) => `<button role="menuitem" data-${cle}${inactif ? ' aria-disabled="true"' : ''}>${ic(icone)}<span>${esc(texte)}${raison ? `<small class="raison">${esc(raison)}</small>` : ''}</span></button>`;

/**
 * É3 : la fiche d'une tâche (vue « fiche » du cœur, ou la ligne gardée à l'écran en attendant).
 * @param {any} f @param {{ horsligne?: boolean, charge?: boolean }} [o]
 */
export function pageFiche(f, { horsligne = false, charge = false } = {}) {
  if (!f && charge) return `<div class="nav"><button class="rond-b" data-fermer aria-label="Retour">${ic('chevG')}</button></div><h1 class="tache-titre" id="fiche-titre" tabindex="-1" aria-busy="true"><span class="sq" style="width:220px;height:30px"></span></h1>`;
  if (!f || f.introuvable) {
    return '<div class="nav"><button class="rond-b" data-fermer aria-label="Retour">' + ic('chevG') + '</button></div>'
      + `<div class="etat" role="alert"><span class="rond-etat">${ic('alerte')}</span><h2 id="fiche-titre" tabindex="-1">${esc((f && f.message) || 'Cette tâche n’existe plus')}</h2><button class="btn-plein reessayer" data-fermer>${ic('chevG')}Retour</button></div>`;
  }
  const titre = String(f.titre || '').trim() || 'Sans titre';
  const rangeable = Array.isArray(f.ids_jour);
  const menu = (rangeable ? article('monter', 'monter', 'Monter', !f.peut_monter, f.raison_monter) + article('descendre', 'descendre', 'Descendre', !f.peut_descendre) : '')
    + article('dossier', 'dossier', 'Changer de dossier', charge || horsligne, horsligne ? 'Pas de réseau' : '');
  const noublie = f.n_oublie_pas ? sansAdresses(f.n_oublie_pas) : '';
  return `<div class="bord-retour" aria-hidden="true"></div>`
    + `<div class="nav"><button class="rond-b" data-fermer aria-label="Retour">${ic('chevG')}</button><button class="rond-b ouvrir-menu" aria-label="Plus d’options" aria-expanded="false" aria-haspopup="menu">${ic('points')}</button><div class="menu" role="menu">${menu}</div></div>`
    + `<div class="fiche-tete">${caseRonde(titre, f.en_retard, false, 'tache')}<h1 class="tache-titre" id="fiche-titre" tabindex="-1">${esc(titre)}</h1></div>`
    + (f.en_retard && f.retard > 0 ? `<p class="puce corail">${ic('alerte')}En retard de ${f.retard} ${pluriel(f.retard, 'jour')}</p>` : '')
    + (f.detail ? `<p class="note">${esc(f.detail)}</p>` : '')
    + '<div class="groupe">' + ligneGroupe('agenda', 'Quand', quandLisible(f))
    + (f.heure ? ligneGroupe('horloge', 'Heure précise', heureLisible(f.heure)) : '') // AGE1 : pas d'heure connue = pas de ligne
    + ligneGroupe('dossier', 'Dossier', dossierLisible(f.dossier, horsligne), ' data-dossier-nom') + '</div>'
    + '<div class="groupe choix-dossier" hidden></div>'
    + (noublie ? `<div class="groupe noublie4"><div class="g-ligne haute">${pastille('signet')}<span class="nom"><small>N’oublie pas</small>${esc(noublie)}</span></div></div>` : '')
    + `<div class="actions"><button class="btn-plein" data-fait>${ic('ok')}Fait</button>`
    + '<div class="deux"><button class="btn-texte" data-plus-tard aria-expanded="false">Plus tard</button><button class="btn-texte efface" data-effacer>Effacer</button></div>'
    + `<div class="plus-tard-choix" hidden><button class="btn-doux" data-quand="demain">${ic('lever')}Demain</button><button class="btn-doux" data-quand="semaine">${ic('agenda')}Dans une semaine</button><button class="btn-doux" data-quand="">${ic('unjour')}Un jour</button></div></div>`;
}

// ---------- Ouverture, fermeture ----------
let ouverte = null; // { sec, li, mode, rendre }

/** La ligne de la liste affichée (accueil, Tout voir) mise à la forme d'une fiche, en attendant le serveur. */
function ficheLocale(id, d) {
  const lignes = [...((d && d.lignes) || []), ...((d && d.sections) || []).flatMap((s) => s.lignes || [])];
  const l = lignes.find((x) => x.id === id);
  if (!l) return null;
  const auj = d.aujourdhui;
  return { id, genre: l.genre, titre: l.titre, detail: l.detail || '', date: l.date || null, en_retard: Number(l.retard) > 0, retard: Number(l.retard) || 0,
    heure: null, dossier: undefined, n_oublie_pas: l.noublie || null, aujourdhui: auj };
}

/** Ferme la fiche ; le focus revient sur la ligne d'où elle est partie. */
export function fermerFiche({ focus = true } = {}) {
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
inscrireFiche('tache', fermerFiche, () => ouverte && ouverte.li); // lot 8 : une seule fiche à la fois dans la colonne de droite
function echap(e) {
  if (e.key !== 'Escape' || !ouverte) return;
  const menu = ouverte.sec.querySelector('.menu.vu');
  e.preventDefault();
  if (menu) { menu.classList.remove('vu'); ouverte.sec.querySelector('.ouvrir-menu').focus(); return; }
  fermerFiche();
}

/**
 * Ouvre la fiche de la tâche de la ligne li.
 * @param {HTMLElement} li @param {any} o outils de jour.js
 */
export function ouvrirFiche(li, o) {
  fermerFiches({ sauf: ['dossier'] }); // lot 8 : la fiche d'un dossier reste dessous (une tâche du dossier s'ouvre par-dessus)
  const id = li.dataset.id;
  const cote = colonneDroite();
  const sec = document.createElement('section');
  sec.className = `a4 fiche4 ${cote ? 'cote' : 'page'}`;
  sec.setAttribute('role', 'dialog');
  sec.setAttribute('aria-labelledby', 'fiche-titre');
  if (!cote) sec.setAttribute('aria-modal', 'true');
  sec.dataset.id = id;
  const etat = { f: ficheLocale(id, o.etat.donnees), occupe: false };
  if (etat.f && o.etat.donnees) etat.f.demain = o.demain();
  const horsligne = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  const rendre = (opt = {}) => { sec.innerHTML = pageFiche(etat.f, { horsligne: horsligne(), ...opt }); brancherFiche(sec, li, etat, o); };
  ouverte = { sec, li, rendre };
  const montrer = () => {
    rendre({ charge: true });
    document.body.appendChild(sec);
    document.body.classList.add(cote ? 'fiche-cote' : 'fiche-page');
    if (!cote) [...document.body.children].forEach((x) => { if (x !== sec && !x.inert && !['toast', 'feuille', 'fond', 'raisons'].includes(x.id)) { x.inert = true; x.dataset.inertFiche = '1'; } });
    sec.querySelector('#fiche-titre')?.focus({ preventScroll: true }); // après l'ajout dans la page (la transition l'appelle plus tard)
  };
  if (doux() && document.startViewTransition && !cote) document.startViewTransition(montrer); else montrer();
  document.addEventListener('keydown', echap, true);
  sec.querySelector('#fiche-titre')?.focus({ preventScroll: true });
  if (horsligne()) return;
  o.api('&vue=fiche&id=' + encodeURIComponent(id)).then((f) => {
    if (!ouverte || ouverte.sec !== sec) return;
    if (f.renvoi) { fermerFiche({ focus: false }); (o.ouvrirAttente || o.actionsDe)(li); return; } // relance, échéance : leur fiche (lot 3, public/attente.js)
    etat.f = f;
    const focus = document.activeElement && sec.contains(document.activeElement);
    rendre();
    if (focus) sec.querySelector('#fiche-titre')?.focus({ preventScroll: true });
  }).catch((e) => {
    if (!ouverte || ouverte.sec !== sec || e.message === 'connexion') return;
    if (!etat.f) { etat.f = { introuvable: true, message: o.messageErreur(e) }; rendre(); return; }
    rendre({ charge: true }); // la ligne de la liste reste montrée ; le dossier se dit « Pas lu pour l'instant » (DON1)
    o.toast(o.messageErreur(e));
  });
}

// ---------- Gestes ----------
function brancherFiche(sec, li, etat, o) {
  const f = etat.f || {};
  const id = sec.dataset.id;
  const ligneVivante = () => li && li.isConnected && !!li.closest('.a4') && !li.classList.contains('faite') && !li.classList.contains('partie');
  const racine = () => li && li.closest('.a4');
  sec.querySelectorAll('[data-fermer]').forEach((b) => { b.onclick = () => fermerFiche(); });
  // menu « … »
  const menu = sec.querySelector('.menu'), bm = sec.querySelector('.ouvrir-menu');
  if (bm) {
    bm.onclick = (e) => { e.stopPropagation(); const vu = menu.classList.toggle('vu'); bm.setAttribute('aria-expanded', String(vu)); if (vu) menu.querySelector('button:not([aria-disabled])')?.focus(); };
    sec.addEventListener('click', (e) => { if (menu.classList.contains('vu') && !e.target.closest('.menu') && !e.target.closest('.ouvrir-menu')) { menu.classList.remove('vu'); bm.setAttribute('aria-expanded', 'false'); } });
  }
  const occuper = () => { if (etat.occupe) return false; etat.occupe = true; return true; };
  // TAC8 / P8 : Monter, Descendre = la liste du jour réordonnée, seule cette tâche reçoit sa place (le jour même)
  const deplacer = async (sens) => {
    const ids = [...(f.ids_jour || [])], i = ids.indexOf(id), j = i + sens;
    if (i < 0 || j < 0 || j >= ids.length || !occuper()) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    menu.classList.remove('vu');
    const r = await o.action({ action: 'ordonner_liste', id, ids }, null);
    etat.occupe = false;
    if (!r || r.ok === false) return;
    o.toast(sens < 0 ? 'Montée d’une place' : 'Descendue d’une place');
    await o.charger();
    const nouvelle = document.querySelector(`#contenu .ligne[data-id="${CSS.escape(id)}"]`);
    if (nouvelle) { li = nouvelle; if (ouverte) ouverte.li = nouvelle; }
    const f2 = await o.api('&vue=fiche&id=' + encodeURIComponent(id)).catch(() => null);
    if (f2 && ouverte && ouverte.sec === sec && !f2.renvoi) { etat.f = f2; ouverte.rendre(); sec.querySelector(sens < 0 ? '[data-monter]' : '[data-descendre]') && bm?.focus(); }
  };
  sec.querySelector('[data-monter]')?.addEventListener('click', () => { if (f.peut_monter) deplacer(-1); });
  sec.querySelector('[data-descendre]')?.addEventListener('click', () => { if (f.peut_descendre) deplacer(1); });
  // Q6 : Changer de dossier (le cœur, puis Notion par _cascade.modifierItem côté serveur)
  sec.querySelector('[data-dossier]')?.addEventListener('click', async (e) => {
    if (e.currentTarget.getAttribute('aria-disabled')) return;
    menu.classList.remove('vu');
    const zone = sec.querySelector('.choix-dossier');
    zone.hidden = false;
    zone.innerHTML = '<p class="g-info">Lecture de tes dossiers…</p>';
    const d = await o.api('&vue=dossiers').catch(() => null);
    const liste = (d && d.projets) || null;
    if (!liste) { zone.innerHTML = `<p class="g-info" role="alert">${esc((d && d.erreur) || 'Je n’arrive pas à lire tes dossiers.')}</p>`; return; }
    zone.innerHTML = `<p class="g-info">Ranger dans le dossier :</p>${liste.slice(0, 40).map((p) => `<button class="g-ligne choix" data-vers="${esc(p.id)}" data-nom="${esc(p.titre)}">${pastille('dossier')}<span class="nom">${esc(p.titre)}</span></button>`).join('')}`
      + (f.dossier ? `<button class="g-ligne choix" data-vers="">${pastille('croix')}<span class="nom">Aucun dossier</span></button>` : '');
    zone.querySelector('button')?.focus();
    zone.onclick = async (ev) => {
      const b = ev.target.closest('[data-vers]');
      if (!b || !occuper()) return;
      const vers = b.dataset.vers || null, nom = b.dataset.nom || null;
      const r = await o.action({ action: 'dossier_tache', id, dossier_id: vers, nom });
      etat.occupe = false;
      if (!r || r.ok === false) return;
      etat.f = { ...etat.f, dossier: r.horsligne ? etat.f.dossier : vers ? { id: vers, nom } : null };
      if (ouverte && ouverte.sec === sec) { ouverte.rendre(); sec.querySelector('#fiche-titre')?.focus(); }
    };
  });
  // Fait : la case de la fiche ou le gros bouton ; sur une liste v4 : la case de la ligne se coche (Annuler 4 s, faite de jour.js)
  const fait = async () => {
    // relecture du lot 8 : la ligne déjà cochée (ou partie) dans la liste : la fiche se ferme, rien ne repart
    if (li && li.isConnected && (li.classList.contains('faite') || li.classList.contains('partie') || li.dataset.envoi)) { fermerFiche({ focus: false }); return; }
    if (!occuper()) return;
    if (ligneVivante()) { fermerFiche({ focus: false }); o.faite(li); return; }
    o.reveillerSon?.(); // lot 7 : son à la validation (ECR20), réveillé dans le geste (iOS)
    fermerFiche({ focus: false });
    const r = await o.action({ action: 'faite', id }, null);
    if (!r || r.ok === false) return;
    if (!r.horsligne) o.sonFait?.();
    let annule = false;
    o.toast(r.horsligne ? 'Fait. Pas de réseau : partira à son retour.' : 'Fait', async () => { annule = true; await o.action({ action: 'annuler', id }, 'Remis'); o.charger(); });
    o.raisonsApres(r, id, 'tache', { apres: o.DUREE_ANNULER, annule: () => annule });
    setTimeout(() => { if (!annule) o.charger(); }, o.DUREE_ANNULER + 200);
  };
  sec.querySelector('[data-fait]')?.addEventListener('click', fait);
  sec.querySelector('.fiche-tete .case')?.addEventListener('click', fait);
  // la ligne quitte la liste (Plus tard, Effacer) ; Annuler la remet
  const sortirLigne = () => { if (!ligneVivante()) return null; const rc = racine(), n = Number(li.dataset.retard) > 0 ? 1 : 0; o.sortir(li); o.majJournee(rc, { totalEnMoins: 1, retardEnMoins: n }); return { rc, n }; };
  const remettreLigne = (s) => { if (!s || !li.isConnected) return; o.revenir(li); o.majJournee(s.rc, { totalEnMoins: -1, retardEnMoins: -s.n }); };
  // Plus tard (Q9) : Demain, Dans une semaine (date du serveur), Un jour (sans date)
  const bpt = sec.querySelector('[data-plus-tard]'), choix = sec.querySelector('.plus-tard-choix');
  bpt?.addEventListener('click', () => { choix.hidden = !choix.hidden; bpt.setAttribute('aria-expanded', String(!choix.hidden)); if (!choix.hidden) choix.querySelector('button')?.focus(); });
  choix?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-quand]');
    if (!b || !occuper()) return;
    const q = b.dataset.quand;
    const date = q === 'demain' ? o.demain() : q === 'semaine' ? (f.dans_une_semaine || null) : null;
    if (q === 'semaine' && !date) { etat.occupe = false; o.toast('Date inconnue hors ligne : choisis Demain ou Un jour'); return; }
    const avant = f.date || null;
    fermerFiche({ focus: false });
    const s = sortirLigne();
    const r = await o.action({ action: 'deplacer', id, date }, null);
    if (!r || r.ok === false) { o.charger(); return; }
    const dit = q === 'demain' ? 'Reporté à demain.' : q === 'semaine' ? 'Reporté dans une semaine.' : 'Rangé dans « Un jour ».';
    o.toast(r.horsligne ? `${dit} Pas de réseau : partira à son retour.` : dit, async () => {
      remettreLigne(s);
      const r2 = await o.action({ action: 'deplacer', id, date: avant }, 'Remis');
      if (!s || !r2 || r2.ok === false) o.charger();
    });
    if (!s) setTimeout(() => o.charger(), o.DUREE_ANNULER + 200);
  });
  // Effacer (Q11) : Archivé, « Annuler » 4 s, pas de confirmation ; puis MES1 « Pourquoi ? » après le bandeau
  sec.querySelector('[data-effacer]')?.addEventListener('click', async () => {
    if (!occuper()) return;
    fermerFiche({ focus: false });
    const s = sortirLigne();
    const r = await o.action({ action: 'effacer', id }, null);
    if (!r || r.ok === false) { o.charger(); return; }
    let annule = false;
    o.toast(r.horsligne ? 'Effacée. Pas de réseau : partira à son retour.' : 'Effacée.', async () => {
      annule = true;
      remettreLigne(s);
      const r2 = await o.action({ action: 'annuler', id }, 'Remis');
      if (!s || !r2 || r2.ok === false) o.charger();
    });
    o.raisonsApres(r, id, 'tache', { apres: o.DUREE_ANNULER, annule: () => annule });
    if (!s) setTimeout(() => { if (!annule) o.charger(); }, o.DUREE_ANNULER + 200);
  });
  // P17 : retour par balayage depuis le bord gauche (24 pt) seulement ; plus d'un tiers de la largeur = retour
  const bord = sec.querySelector('.bord-retour');
  if (bord) {
    let x0 = null;
    bord.addEventListener('pointerdown', (e) => { x0 = e.clientX; try { bord.setPointerCapture(e.pointerId); } catch { /* rien */ } });
    bord.addEventListener('pointermove', (e) => { if (x0 != null && doux()) sec.style.transform = `translateX(${Math.max(0, e.clientX - x0)}px)`; });
    const fin = (e) => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; sec.style.transform = ''; if (dx > sec.offsetWidth / 3) fermerFiche(); };
    bord.addEventListener('pointerup', fin);
    bord.addEventListener('pointercancel', () => { x0 = null; sec.style.transform = ''; });
  }
}
