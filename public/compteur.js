// Mon QG — C144 (utilisateur, 15/12 : « quand on appuie sur un des compteurs, que ça affiche ce qu'il y a dedans… le listing avec
// possibilité de faire et archiver ») : chaque nombre du bandeau « Ma journée » (Rdv, Tâches, Mails à traiter, Relances) s'ouvre en
// page et montre exactement les cartes comptées (cartesDuCompteur, la même règle que compteJour : un nombre, une source).
// Sur chaque carte : le titre ouvre la fiche ; Fait (ou Reçu), Demain, Archiver, et « Ouvrir le mail ». « Annuler » 4 s.
// Rien n'est supprimé. Écritures : actions du cœur déjà là (faite, annuler, relance_reponse, glisser, archiver, desarchiver).
// Même page sur l'iPhone (body.tel) et sur l'ordinateur (body.pc8) ; rendu pur : pageCompteur (tests sans navigateur).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** C137 : une carte née d'un mail (tâche du dossier « À traiter » ou réponse prête) : hors des colonnes, comptée dans le bandeau. */
export const estMail = (c) => c.genre === 'mail' || c.sorte === 'mail';
export const NOMS_COMPTEUR = { rdv: ['Rendez-vous', 'Rendez-vous'], taches: ['Tâche', 'Tâches'], mails: ['Mail à traiter', 'Mails à traiter'], relances: ['Relance', 'Relances'] };
const VIDE = { rdv: 'Aucun rendez-vous aujourd’hui.', taches: 'Aucune tâche à faire.', mails: 'Aucun mail à traiter.', relances: 'Aucune relance à faire.' };

/** Les cartes comptées par une case du bandeau : aujourd'hui (1re colonne) ; les mails : toutes les colonnes, une seule fois. */
export function cartesDuCompteur(d, quoi) {
  const jours = (d && d.jours) || [], j0 = ((jours[0] && jours[0].cartes) || []).filter((c) => !estMail(c));
  if (quoi === 'rdv') return j0.filter((c) => c.genre === 'rdv');
  if (quoi === 'taches') return j0.filter((c) => c.genre === 'tache' && !c.faite);
  if (quoi === 'relances') return j0.filter((c) => c.genre === 'relance' && !c.faite);
  if (quoi !== 'mails') return [];
  const vus = new Set();
  return jours.flatMap((j) => j.cartes || []).filter((c) => estMail(c) && !c.faite && !vus.has(c.id) && vus.add(c.id));
}

function ligne(c) {
  if (c.genre === 'rdv') return `<li class="cp-carte" data-id="${esc(c.id)}" data-genre="rdv"${c.calendrier ? ` data-cal="${esc(c.calendrier)}"` : ''}${c.bureau ? ` data-lien="${esc(c.bureau)}"` : ''}><button class="cp-titre" data-geste="rdv"><span class="t cp-t">${esc(c.titre)}</span>${c.detail ? `<span class="cp-d">${esc(c.detail)}</span>` : ''}</button></li>`;
  const retard = c.retard > 0 ? `<p class="cp-r">En retard de ${c.retard} jour${c.retard > 1 ? 's' : ''}</p>` : '';
  const b = (geste, mot, plus = '') => `<button class="cp-b${plus}" data-geste="${geste}" aria-label="${esc(`${mot} : ${c.titre}`)}">${mot}</button>`;
  return `<li class="cp-carte" data-id="${esc(c.id)}" data-genre="${esc(estMail(c) ? 'tache' : c.genre)}"${c.mail ? ` data-mail="${esc(c.mail)}"` : ''}>`
    + `<button class="cp-titre" data-geste="ouvrir"><span class="t cp-t">${esc(c.titre)}</span></button>${retard}`
    + `<div class="cp-bs">${b('fait', c.genre === 'relance' ? 'Reçu' : 'Fait', ' plein')}${estMail(c) ? '' : b('demain', 'Demain')}${b('archiver', 'Archiver')}</div>`
    + `${estMail(c) && c.mail ? b('mail', 'Ouvrir le mail', ' large') : ''}</li>`;
}

/** La page d'un compteur (rendu pur). cartes : déjà dans l'ordre voulu. */
export function pageCompteur(quoi, cartes, { retour = 'Jours' } = {}) {
  const n = cartes.length;
  return `<div class="cp-panneau"><header class="cp-tete"><button class="cp-retour" data-fermer>${retour === 'Fermer' ? 'Fermer ×' : `‹ ${esc(retour)}`}</button><h2 id="cp-titre" tabindex="-1">${titreCompteur(quoi, n)}</h2></header>`
    + `<ul class="cp-liste">${cartes.map(ligne).join('')}</ul><p class="cp-vide"${n ? ' hidden' : ''}>${VIDE[quoi] || ''}</p></div>`;
}
export const titreCompteur = (quoi, n) => `${n} ${NOMS_COMPTEUR[quoi][n > 1 ? 1 : 0].replace(/^./, (x) => x.toLowerCase())}`;

// ---------- Navigateur ----------
let ouvert = null; // { sec, quoi, o, partis }
const $ = (x) => ouvert.sec.querySelector(x);
export const compteurOuvert = () => !!ouvert;
export function fermerCompteur() {
  if (!ouvert) return;
  const { sec, quoi } = ouvert; ouvert = null;
  sec.remove(); document.body.classList.remove('compteur-ouvert'); document.removeEventListener('keydown', echap, true);
  document.querySelectorAll('[data-inert-cp]').forEach((x) => { x.inert = false; delete x.dataset.inertCp; });
  document.querySelector(`[data-compteur="${quoi}"]`)?.focus({ preventScroll: true });
}
// une fiche ouverte par-dessus se ferme d'abord, la liste reste
function echap(e) { if (e.key === 'Escape' && ouvert && !ouvert.sec.inert && !document.querySelector('.h8-fiche, .a4.fiche4')) { e.preventDefault(); fermerCompteur(); } }
function compter() {
  if (!ouvert) return;
  const n = ouvert.sec.querySelectorAll('.cp-carte:not([hidden]):not(.partie)').length;
  $('#cp-titre').textContent = titreCompteur(ouvert.quoi, n); $('.cp-vide').hidden = n > 0;
}
function remplir(d) {
  const { quoi, o, partis } = ouvert, cartes = cartesDuCompteur(d, quoi), l = o.trier ? o.trier(cartes, d.aujourdhui) : cartes;
  $('.cp-liste').innerHTML = l.filter((c) => !partis.has(String(c.id))).map(ligne).join(''); compter();
}
/** Les 8 jours relus : la page ouverte suit (une carte déjà partie d'un geste ne revient pas). */
export function rafraichirCompteur(d) { if (ouvert && d) remplir(d); }

/**
 * Ouvre la page d'un compteur avec les 8 jours déjà lus (aucune attente).
 * @param {string} quoi rdv, taches, mails ou relances @param {any} d vue « huit » du cœur
 * @param {any} o outils de jour.js, plus : trier (ordre des cartes), relire (relit les 8 jours), ouvrirCarte(li, outils), ouvrirRdv(), retour
 */
export function ouvrirCompteur(quoi, d, o) {
  if (!NOMS_COMPTEUR[quoi]) return;
  fermerCompteur();
  const sec = document.createElement('section');
  sec.className = 'compteur-page'; sec.setAttribute('role', 'dialog'); sec.setAttribute('aria-modal', 'true'); sec.setAttribute('aria-labelledby', 'cp-titre');
  sec.innerHTML = pageCompteur(quoi, [], { retour: o.retour });
  document.body.appendChild(sec); document.body.classList.add('compteur-ouvert');
  [...document.body.children].forEach((x) => { if (x !== sec && !x.inert && !['toast', 'feuille', 'fond', 'raisons'].includes(x.id)) { x.inert = true; x.dataset.inertCp = '1'; } });
  const partis = new Set();
  ouvert = { sec, quoi, o, partis };
  remplir(d);
  document.addEventListener('keydown', echap, true);
  $('#cp-titre').focus({ preventScroll: true });
  // la carte part tout de suite ; refusée par le serveur ou « Annuler » : la liste la reprend
  const partir = (id, oui) => { if (oui) partis.add(id); else partis.delete(id); const li = sec.querySelector(`.cp-carte[data-id="${CSS.escape(id)}"]`); if (li) li.hidden = oui; compter(); };
  const geste = async (id, corps, dit, retour) => {
    if (partis.has(id)) return;
    partir(id, true);
    const r = await o.action(corps, null);
    if (!r || r.ok === false) { partir(id, false); o.relire(); return; }
    o.toast(r.horsligne ? `${dit}. Pas de réseau : partira à son retour.` : dit, retour ? async () => { partir(id, false); await o.action(typeof retour === 'function' ? retour(r) : retour, 'Remis'); o.relire(); } : undefined);
    if (!r.horsligne) o.relire();
  };
  const faire = (li) => {
    const id = li.dataset.id;
    if (partis.has(id)) return;
    o.reveillerSon?.(); o.sonFait?.();
    if (li.dataset.genre !== 'relance') { geste(id, { action: 'faite', id }, 'Fait', { action: 'annuler', id }); return; }
    partir(id, true); // une relance reçue ne se rouvre pas : elle part après « Annuler » (4 s), comme dans les jours
    const corps = { action: 'relance_reponse', id };
    const t = setTimeout(async () => { o.oublierEnvoi?.(id); const r = await o.action(corps, null); if (!r || r.ok === false) partir(id, false); o.relire(); }, o.DUREE_ANNULER + 300);
    o.garderEnvoi?.(id, corps, t); // appli quittée pendant le bandeau : part aussitôt
    o.toast('Reçu : attente fermée.', () => { clearTimeout(t); o.oublierEnvoi?.(id); partir(id, false); o.toast('Remis'); });
  };
  sec.addEventListener('click', (e) => {
    const c = /** @type {HTMLElement} */ (e.target);
    if (c === sec || c.closest('[data-fermer]')) { fermerCompteur(); return; } // ordinateur : un clic à côté ferme
    const b = /** @type {HTMLElement} */ (c.closest('[data-geste]')), li = /** @type {HTMLElement} */ (c.closest('.cp-carte')); if (!b || !li) return;
    const id = li.dataset.id;
    switch (b.dataset.geste) {
      case 'fait': faire(li); break;
      case 'demain': geste(id, { action: 'glisser', id, jour: o.demain }, 'Déplacée à demain', (r) => (li.dataset.genre === 'relance' ? { action: 'relance_reporter', id, date: r.avant || o.aujourdhui } : { action: 'deplacer', id, date: r.avant || null })); break; // Annuler remet la date d'avant
      case 'archiver': geste(id, { action: 'archiver', id }, 'Archivée (rien n’est supprimé)', { action: 'desarchiver', id }); break;
      case 'mail': o.mail?.(li.dataset.mail); break;
      case 'rdv': fermerCompteur(); o.ouvrirRdv(li); break;
      default: o.ouvrirCarte(li, { faire: () => faire(li), charger: () => o.relire(), sortir: (x) => { o.sortir(x); compter(); }, revenir: (x) => { o.revenir(x); compter(); } });
    }
  });
}
