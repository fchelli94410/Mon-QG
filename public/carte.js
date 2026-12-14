// Mon QG — liste « À faire » façon Things (décision du chef de projet, 08/12, d'après l’utilisateur) : toucher une ligne (hors case) la
// déplie sur place en carte. La carte montre la note complète (liens cliquables), « Rattachée à : <dossier> » (touché : la page
// Dossiers), le contact, la date, l'heure, le retard, « Ouvrir le mail » ; puis une rangée d'actions selon le genre :
// tâche : Fait, Plus tard (demain), Date, Dossier (changé par le cœur puis _cascade.modifierItem), Archiver (jamais de suppression,
// Annuler 4 s) ; attente : Reçu, Plus tard, Date ; échéance : Réglé (Annuler 4 s, sa date butoir ne bouge pas d'un geste).
// Un seul pli ouvert à la fois ; un 2e toucher, un balayage vers le bas ou Échap le referme. Rien de la description n'est perdu :
// elle n'est plus dans la ligne, elle est ici. Rendu pur (tests sans navigateur) ; les échanges passent par les outils de jour.js.
import { esc, ic, dateLongue } from './accueil.js?v=15';

const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const heureLisible = (h) => { const [a, b] = String(h).split(':'); return `${Number(a)} h ${b || '00'}`; };

/** Le texte échappé, ses adresses http(s) devenues de vrais liens (nouvel onglet, sans accès à la page d'origine). */
export function lienner(texte) {
  return esc(texte).replace(/https?:\/\/(?:(?!&quot;|&#39;|&lt;|&gt;)[^\s<>"'])+/g, (u) => {
    const propre = u.replace(/(?:[.,;:!?)\]]|&amp;)+$/, '');
    return `<a href="${propre}" target="_blank" rel="noopener">${propre}</a>${u.slice(propre.length)}`;
  });
}

const bouton = (cle, icone, texte, cls = '') => `<button class="p-act ${cls}" data-p="${cle}">${ic(icone)}<span>${esc(texte)}</span></button>`;

/**
 * La carte dépliée d'une ligne (l : la ligne du serveur, ou au moins { id, genre, titre } ; auj : le jour de Paris).
 * Relecture DA du 09/12 : rien n'y est dit deux fois (la sous-ligne se cache quand la carte est ouverte, « Aujourd'hui » au lieu
 * de la date du jour) ; Fait sur toute la largeur en bleu pâle, les autres actions sur 2 colonnes, Archiver en simple lien.
 */
export function carteHTML(l, auj = null) {
  l = l || {};
  const infos = [];
  if (l.genre === 'relance' && l.contact) infos.push(`Contact : ${esc(l.contact)}`);
  if (l.date) infos.push(l.date === auj ? 'Aujourd’hui' : esc(dateLongue(l.date)));
  if (l.heure) infos.push(esc(heureLisible(l.heure)));
  if (Number(l.retard) > 0) infos.push(`<span class="retard">En retard de ${Number(l.retard)} ${pluriel(Number(l.retard), 'jour')}</span>`);
  const actions = l.genre === 'relance' ? bouton('recu', 'ok', 'Reçu', 'large') + bouton('tard', 'lever', 'Plus tard') + bouton('date', 'agenda', 'Date')
    : l.genre === 'echeance' ? bouton('regle', 'ok', 'Réglé', 'large')
      : bouton('fait', 'ok', 'Fait', 'large') + bouton('tard', 'lever', 'Plus tard') + bouton('date', 'agenda', 'Date') + bouton('dossier', 'dossier', 'Dossier') + bouton('fiche', 'note', 'Modifier') + bouton('archiver', 'archive', 'Archiver', 'efface');
  return '<div class="pli" role="group" aria-label="Détail">'
    + (l.detail && l.genre !== 'echeance' ? `<p class="p-note">${lienner(l.detail)}</p>` : '')
    + (l.noublie ? `<p class="p-note"><b>N’oublie pas :</b> ${lienner(l.noublie)}</p>` : '')
    + (infos.length ? `<p class="p-infos">${infos.join(' · ')}</p>` : '')
    + (l.genre === 'tache' ? `<button class="p-lien" data-p="voir-dossier"${l.dossier ? '' : ' hidden'}>${ic('dossier')}<span>Rattachée à : <b>${esc(l.dossier || '')}</b></span></button>` : '')
    + (l.genre === 'relance' || l.genre === 'echeance' ? `<button class="p-lien" data-p="fiche">${ic('note')}<span>Voir le détail</span></button>` : '') // lot 3 : fiche attente / échéance
    + (l.mail ? `<button class="p-lien" data-p="mail">${ic('mail')}<span>${l.genre === 'mail' || l.brouillon ? 'Ouvrir la réponse' : 'Ouvrir le mail'}</span></button>` : '')
    + `<div class="p-actions">${actions}</div><div class="p-sous" hidden></div></div>`;
}

// accueil : d.lignes ; Tout voir : aussi les sections Demain et Cette semaine
const donneeDe = (id, d) => [...((d && d.lignes) || []), ...((d && d.sections) || []).flatMap((s) => s.lignes || [])].find((x) => x.id === id) || null;

/** Referme le pli ouvert (s'il y en a un). */
export function fermerCarte(racine) {
  (racine || document).querySelectorAll('.tache.ouverte').forEach((li) => { li.classList.remove('ouverte'); li.querySelector('.pli')?.remove(); li.querySelector('.corps')?.setAttribute('aria-expanded', 'false'); });
}

/** Toucher une ligne : la carte s'ouvre (et l'autre se ferme) ; 2e toucher : elle se ferme. */
export function basculerCarte(li, o) {
  if (typeof document !== 'undefined' && document.body.classList.contains('tel') && o.fiche && li.dataset.genre !== 'relance' && li.dataset.genre !== 'echeance') { o.fiche(li); return; } // C123 (F1) : sur l'iPhone, toucher une tâche ouvre sa fiche (plus de carte dépliée)
  const racine = li.closest('.a4');
  const ouverte = li.classList.contains('ouverte');
  fermerCarte(racine);
  if (ouverte) return;
  const l = donneeDe(li.dataset.id, o.donnees()) || { id: li.dataset.id, genre: li.dataset.genre, titre: li.querySelector('.t')?.textContent || '', mail: li.dataset.mail || null };
  li.insertAdjacentHTML('beforeend', carteHTML(l, (o.donnees() || {}).aujourdhui || null));
  li.classList.add('ouverte');
  li.querySelector('.corps')?.setAttribute('aria-expanded', 'true');
  const pli = li.querySelector('.pli');
  // balayage vers le bas sur la carte : elle se referme
  let y0 = null;
  pli.addEventListener('pointerdown', (e) => { if (!e.target.closest('button, a')) y0 = e.clientY; });
  pli.addEventListener('pointerup', (e) => { if (y0 != null && e.clientY - y0 > 50) fermerCarte(racine); y0 = null; });
  pli.addEventListener('pointercancel', () => { y0 = null; });
  pli.addEventListener('keydown', (e) => { if (e.key === 'Escape') { fermerCarte(racine); li.querySelector('.corps')?.focus?.(); } });
}

/** Après Fait, Plus tard ou Archiver : le focus passe à la tâche suivante (sinon la précédente), jamais perdu dans la page. */
export function focusApres(li) {
  const vivante = (x) => x && x.classList.contains('tache') && !x.classList.contains('partie') && !x.classList.contains('faite');
  let x = li.nextElementSibling; while (x && !vivante(x)) x = x.nextElementSibling;
  if (!x) { x = li.previousElementSibling; while (x && !vivante(x)) x = x.previousElementSibling; }
  const c = x && x.querySelector('.corps');
  if (c && typeof c.focus === 'function') c.focus({ preventScroll: true });
}

/**
 * Une action de la carte (appelée par l'accueil, qui reçoit le clic).
 * @param {HTMLElement} b le bouton [data-p] @param {any} o outils de jour.js
 */
export async function agirCarte(b, o) {
  const li = b.closest('.tache'), racine = li.closest('.a4'), pli = li.querySelector('.pli'), sous = pli.querySelector('.p-sous');
  if (li.classList.contains('faite') || li.classList.contains('partie') || li.closest('.faites-liste')) return;
  const id = li.dataset.id, genre = li.dataset.genre, p = b.dataset.p;
  const l = donneeDe(id, o.donnees()) || {};
  if (p === 'mail') { o.mail(li.dataset.mail); return; }
  if (p === 'voir-dossier') { o.charger('projets'); return; }
  if (p === 'fiche') { fermerCarte(racine); if (o.fiche) o.fiche(li); return; }
  if (p === 'fait' || p === 'regle') { fermerCarte(racine); focusApres(li); o.fait(li); return; }
  if (p === 'tard') { fermerCarte(racine); focusApres(li); o.plusTard(li); return; }
  if (p === 'recu') {
    if (li.dataset.envoi) return;
    li.dataset.envoi = '1'; fermerCarte(racine); focusApres(li);
    const n = Number(li.dataset.retard) > 0 ? 1 : 0;
    o.sortir(li); o.majJournee(racine, { totalEnMoins: 1, retardEnMoins: n });
    const r = await o.action({ action: 'relance_reponse', id }, 'Reçu : c’est noté');
    if (!r || r.ok === false) { o.charger(); return; }
    o.raisonsApres(r, id, 'relance');
    return;
  }
  if (p === 'date') {
    const demain = o.demain();
    sous.hidden = false;
    sous.innerHTML = `<label class="p-champ">Nouvelle date <input type="date" min="${esc(demain)}" value="${esc(demain)}"></label><button class="p-act plein" data-p="date-ok">${ic('ok')}<span>Valider</span></button>`;
    sous.querySelector('input').focus();
    return;
  }
  if (p === 'date-ok') {
    const date = sous.querySelector('input').value;
    if (!date || li.dataset.envoi) return;
    li.dataset.envoi = '1'; fermerCarte(racine);
    const r = await o.action(genre === 'tache' ? { action: 'deplacer', id, date } : { action: 'relance_reporter', id, date });
    delete li.dataset.envoi;
    if (r && r.ok !== false) o.charger();
    return;
  }
  if (p === 'dossier') {
    sous.hidden = false;
    sous.innerHTML = '<p class="p-infos">Lecture de tes dossiers…</p>';
    const d = await o.api('&vue=dossiers').catch(() => null);
    const liste = d && d.projets;
    if (!li.classList.contains('ouverte')) return;
    if (!liste) { sous.innerHTML = `<p class="p-infos" role="alert">${esc((d && d.erreur) || 'Je n’arrive pas à lire tes dossiers.')}</p>`; return; }
    sous.innerHTML = '<p class="p-infos">Rattacher à :</p>' + liste.map((x) => `<button class="p-lien" data-p="dossier-ok" data-vers="${esc(x.id)}" data-nom="${esc(x.titre)}">${ic('dossier')}<span>${esc(x.titre)}</span></button>`).join('')
      + (l.dossier_id ? `<button class="p-lien" data-p="dossier-ok" data-vers="">${ic('croix')}<span>Aucun dossier</span></button>` : '');
    sous.querySelector('button')?.focus();
    return;
  }
  if (p === 'dossier-ok') {
    if (li.dataset.envoi) return;
    li.dataset.envoi = '1';
    const vers = b.dataset.vers || null, nom = b.dataset.nom || null;
    const r = await o.action({ action: 'dossier_tache', id, dossier_id: vers, nom });
    delete li.dataset.envoi;
    if (r && r.ok !== false) { l.dossier = vers ? nom : null; l.dossier_id = vers; fermerCarte(racine); o.charger(); }
    return;
  }
  if (p === 'archiver') {
    if (li.dataset.envoi) return;
    li.dataset.envoi = '1'; fermerCarte(racine);
    const n = Number(li.dataset.retard) > 0 ? 1 : 0;
    o.sortir(li); o.majJournee(racine, { totalEnMoins: 1, retardEnMoins: n });
    const r = await o.action({ action: 'effacer', id }, null);
    if (!r || r.ok === false) { o.charger(); return; }
    let annule = false;
    o.toast(r.horsligne ? 'Archivée. Pas de réseau : partira à son retour.' : 'Archivée.', async () => {
      annule = true;
      o.revenir(li); o.majJournee(racine, { totalEnMoins: -1, retardEnMoins: -n });
      const r2 = await o.action({ action: 'annuler', id }, 'Remise');
      if (!li.isConnected || !r2 || r2.ok === false) o.charger();
    });
    o.raisonsApres(r, id, 'tache', { apres: o.DUREE_ANNULER, annule: () => annule });
  }
}
