// Mon QG — DC09 (ECR27, ECR38 à ECR43 ; spec É10 « Fiche ») et revue d'écran du 10/12 (C105, C106) : la fiche d'une carte des
// 8 jours, au milieu de l'écran comme Trello, déjà remplie par Claude (GET ?op=coeur&vue=fiche8&id=…). En haut : la date en puce
// et le bouton principal (Fait / Reçu, ECR42) ; le titre avec son rond (écrit sur place, ECR43) ; les boutons (Ajouter, Dossier,
// Date, Déplacer, Archiver) ; la « Description » écrite par Claude, que Franck corrige sur place (ECR43, public/huit-ecrire.js),
// avec « Ouvrir le mail » dedans (C101) ; trois lignes seulement (Prochaine étape, Dossier, Documents trouvés), absentes si vides ;
// à droite « Commentaires et activité » (« Ton mot » ECR40 = le commentaire, puis l'historique daté). Les sources se lisent sous
// « Sources » (C97). Un rendez-vous ouvre la même fiche avec « Ouvrir dans l'agenda » et la préparation gardée (AGE14, C106).
// Archiver : rien n'est supprimé ; jamais pour une carte faite ni une échéance due. Échap, × ou un appui à côté ferme.
import { brancherEcriture, descHtml } from './huit-ecrire.js?v=1';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lignes = (t) => esc(t).replace(/\n/g, '<br>');
const https = (h) => String(h || '').startsWith('https://');

/** La puce de date en haut (« Aujourd'hui », « Demain », « samedi 12 déc. »). */
export function puce(f) {
  if (!f.date) return f.genre === 'tache' ? 'Un jour' : '';
  if (f.date === f.aujourdhui) return 'Aujourd’hui';
  if (f.date === f.demain) return 'Demain';
  const d = new Date(String(f.date).slice(0, 10) + 'T12:00:00Z');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
}
const docs = (r) => (r.liens || []).filter((x) => x && x.genre === 'document' && https(x.href)).map((x) => `<a class="h8-lien" href="${esc(x.href)}" target="_blank" rel="noopener">Ouvrir ${esc(x.texte)}</a>`).join(' · ');
/** Une ligne d'information (C106) : nom à gauche, texte et liens à droite. */
function info(r) {
  const plus = (r.lien && r.lien.genre === 'dossier' && r.lien.id ? ` <button class="h8-lien" data-dossier="${esc(r.lien.id)}">Ouvrir le dossier</button>` : '') // ECR41
    + (r.lien && r.lien.genre === 'mail' ? ` <button class="h8-lien" data-mail="${esc(r.lien.href)}">Ouvrir le mail</button>` : '');
  const d = docs(r);
  return `<div class="h8-info" data-rub="${esc(r.cle)}"><b>${esc(r.titre)}</b><span>${d && r.cle === 'documents' ? d : `${lignes(r.texte)}${d ? ` ${d}` : ''}`}${plus}</span></div>`;
}

/** Rendu de la fiche (tests sans navigateur). */
export function pageFiche8(f) {
  const x = '<button class="h8-f-x" data-fermer aria-label="Fermer">×</button>';
  if (!f || f.introuvable) return `<div class="h8-f-boite"><header class="h8-f-tete"><span class="h8-puce">Carte introuvable</span>${x}</header><p class="h8-f-vide">${esc((f && f.message) || 'Cette carte n’existe plus')}</p></div>`;
  const rdv = f.genre === 'rdv' || !!f.prep;
  const bloque = f.due || f.faite || rdv;
  const principal = rdv ? '' : f.faite ? (f.genre === 'tache' ? '<button class="h8-f-principal doux" data-principal>Remettre à faire</button>' : '<span class="h8-f-fait">✓ Reçue</span>')
    : `<button class="h8-f-principal" data-principal>${f.genre === 'relance' ? 'Reçu' : 'Fait'}</button>`; // ECR42 : en haut, visible sans défiler
  const titre = f.titre_modifiable ? `<textarea class="h8-f-titre" data-titre rows="1" aria-label="Titre" spellcheck="true">${esc(f.titre)}</textarea>` : `<span class="h8-f-titre">${esc(f.titre)}</span>`;
  const bts = rdv ? '' : `<div class="h8-f-bts"><button class="h8-f-bt" data-commenter>+ Ajouter</button>${f.dossier_id ? `<button class="h8-f-bt" data-dossier="${esc(f.dossier_id)}">Dossier</button>` : ''}`
    + `${bloque ? '' : '<button class="h8-f-bt" data-date>Date</button><button class="h8-f-bt" data-date>Déplacer</button><button class="h8-f-bt" data-archiver>Archiver</button>'}</div>`;
  const deplacer = bloque ? '' : `<section class="h8-deplacer" hidden><h3>Déplacer à…</h3><input type="date" data-jour min="${esc(f.aujourdhui)}" value="${esc(f.date && f.date >= f.aujourdhui ? f.date : f.aujourdhui)}" aria-label="Nouveau jour"><button class="h8-f-b" data-deplacer>Déplacer</button></section>`; // ECR35
  const lienRdv = rdv && /^(https:\/\/|outlook:)/.test(String(f.lien || '')) ? String(f.lien) : null; // Outlook du bureau (outlook:<id>, comme avant C106) ou lien https
  const agenda = lienRdv ? `<div class="h8-desc-liens"><a class="h8-lien" data-agenda href="${esc(lienRdv)}"${https(lienRdv) ? ' target="_blank" rel="noopener"' : ''}>📅 Ouvrir dans l’agenda</a></div>` : '';
  const rubs = f.rubriques || [];
  const desc = rdv ? `<div class="h8-desc fixe">${f.prep ? '<p>Claude a préparé ce rendez-vous : l’essentiel est ci-dessous.</p>' : `<p>Rendez-vous${f.detail ? ` · ${esc(f.detail)}` : ''}.</p>`}${agenda}</div>`
    : `<div class="h8-desc" data-desc tabindex="0" aria-label="Description : touche pour écrire">${descHtml(f, f.description ? f.description.texte : '', f.description ? f.description.par : 'claude')}</div>`;
  const infos = (rdv ? rubs : rubs.filter((r) => r.cle === 'prochaine' || r.cle === 'dossier' || r.cle === 'documents')).map(info).join(''); // C106 : trois lignes, absentes si vides
  // C97 (retour de Franck sur la maquette 04) : plus de « Source » sous chaque ligne ; un seul lien « Sources » en bas les déplie (ECR38)
  const sources = rubs.map((r) => `<li><b>${esc(r.titre)}</b> : ${esc(r.source)}</li>`).join('');
  const act = (f.activite || []).map((a) => `<div class="h8-act"><span class="h8-av" aria-hidden="true">${esc(String(a.qui || 'C').charAt(0))}</span><div><b>${esc(a.qui)}</b> ${esc(a.texte)}<br><small>${esc(a.quand)}</small></div></div>`).join('');
  const droite = rdv ? '' : `<div class="h8-f-d"><div class="h8-titre2">Commentaires et activité</div><textarea rows="2" class="h8-mot" data-mot aria-label="Ton mot" placeholder="Écris un commentaire… (gardé tel quel)">${esc((f.mot && f.mot.texte) || '')}</textarea>${act}</div>`;
  return `<div class="h8-f-boite${rdv ? ' seule' : ''}"><header class="h8-f-tete"><span class="h8-puce">${esc(puce(f) || 'Fiche')}</span><div class="h8-f-droite">${principal}${x}</div></header>`
    + `<div class="h8-f-corps"><div class="h8-f-g"><h2 class="h8-f-h"><span class="h8-f-rond${f.faite ? ' ok' : ''}" aria-hidden="true"></span>${titre}</h2>${bts}${deplacer}`
    + `<div class="h8-titre2">Description</div>${desc}${infos ? `<div class="h8-infos">${infos}</div>` : ''}`
    + `${sources ? `<details class="h8-sources"><summary>Sources</summary><ul>${sources}</ul></details>` : ''}</div>${droite}</div></div>`;
}

let ouverte = null;
export function fermerFiche8() {
  if (!ouverte) return;
  ouverte.el.remove(); ouverte = null;
  document.body.classList.remove('h8-fiche-ouverte');
  document.querySelectorAll('.h8-carte.choisie').forEach((x) => x.classList.remove('choisie'));
}

/**
 * @param {string} id
 * @param {{ api: Function, action: Function, mail?: Function, dossier?: (id: string) => any, attente?: () => any, toast: Function, archiver: (id: string) => any,
 *   apres?: () => any, cocher?: () => any, titreChange?: (t: string) => any, rdv?: { titre: string, detail: string, lien: string | null, jour: string | null } | null }} o
 */
/** C143 (utilisateur, 15/12 : « zéro latence… comme Trello ») : une fiche déjà lue revient tout de suite ; sinon la carte
 *  donne titre, nature et détail à l'instant ; la lecture complète remplace ensuite. */
const FICHES = new Map();
export async function ouvrirFiche8(id, o) {
  fermerFiche8();
  const el = document.createElement('div');
  el.className = 'h8-fiche'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Fiche');
  const vite = FICHES.get(id) || (o.rdv ? { titre: o.rdv.titre, detail: o.rdv.detail, genre: 'rdv', lien: o.rdv.lien, date: o.rdv.jour } : o.carte ? { ...o.carte, partiel: true } : null);
  el.innerHTML = vite ? pageFiche8(vite) : '<div class="h8-f-boite"><p class="h8-charge">Claude prépare la fiche…</p></div>';
  document.body.appendChild(el); document.body.classList.add('h8-fiche-ouverte');
  ouverte = { el, id };
  // C145 : les boutons (×, Fait, Archiver…) répondent dès l'ouverture, sans attendre le serveur ; une note commencée pendant la lecture
  // n'est ni perdue ni écrite à la place de celle d'avant (elle se met à la suite)
  let lue = !!FICHES.get(id), motAvant = (vite && vite.mot && vite.mot.texte) || '';
  const lecture = Promise.resolve(o.api('&vue=fiche8&id=' + encodeURIComponent(id))).catch((e) => ({ introuvable: true, message: e.message }));
  const ensemble = (/** @type {any} */ x, /** @type {string} */ texte) => { const d = (x && x.mot && x.mot.texte) || ''; return d && !texte.startsWith(d) ? d + '\n' + texte : texte; };
  const garder = async () => {
    const ta = /** @type {HTMLTextAreaElement | null} */ (el.querySelector('[data-mot]')); if (!ta || ta.value === motAvant) return;
    let texte = ta.value; motAvant = texte; if (!lue) texte = ensemble(await lecture, texte); await o.action({ action: 'mot', id, texte }, null); const g = FICHES.get(id); if (g) FICHES.set(id, { ...g, mot: { ...(g.mot || {}), texte } });
  };
  const fermer = () => { garder(); const t = /** @type {HTMLElement | null} */ (document.activeElement); if (t && el.contains(t)) t.blur(); fermerFiche8(); };
  el.addEventListener('focusout', (e) => { if (/** @type {HTMLElement} */ (e.target).matches('[data-mot]')) garder(); });
  el.addEventListener('click', (e) => {
    const c = /** @type {any} */ (e.target);
    if (c === el || c.closest('[data-fermer]')) { fermer(); return; } // un appui à côté de la fiche la ferme
    if (c.closest('[data-principal]')) { fermer(); if (o.cocher) o.cocher(); return; } // ECR42 : Fait / Reçu, comme le rond de la carte
    const m = c.closest('[data-mail]'); if (m && o.mail) { o.mail(m.dataset.mail); return; }
    const dz = c.closest('[data-dossier]'); if (dz && o.dossier) { fermer(); o.dossier(dz.dataset.dossier); return; } // ECR41 : la page du dossier
    if (c.closest('[data-attente]') && o.attente) { fermer(); o.attente(); return; } // ECR41 : la page de l'attente
    if (c.closest('[data-commenter]')) { const t = /** @type {HTMLElement | null} */ (el.querySelector('[data-mot]')); if (t) t.focus(); return; }
    if (c.closest('[data-date]')) { const s = /** @type {HTMLElement | null} */ (el.querySelector('.h8-deplacer')); if (s) { s.hidden = false; const i = /** @type {HTMLElement} */ (s.querySelector('input')); i.focus(); } return; }
    if (c.closest('[data-archiver]')) { garder(); o.archiver(id); }
    if (c.closest('[data-deplacer]')) { const j = /** @type {HTMLInputElement} */ (el.querySelector('[data-jour]')).value; if (j) o.action({ action: 'glisser', id, jour: j }).then(() => { fermerFiche8(); if (o.apres) o.apres(); }); }
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermer(); });
  let f = await lecture;
  if (f && !f.introuvable && !o.rdv) FICHES.set(id, f);
  if (!ouverte || ouverte.el !== el) return;
  if (o.rdv) f = { ...(f && f.prep ? f : { titre: o.rdv.titre, detail: o.rdv.detail }), genre: 'rdv', lien: o.rdv.lien, date: o.rdv.jour, aujourdhui: f && f.aujourdhui }; // C106
  const ta = /** @type {HTMLTextAreaElement | null} */ (el.querySelector('[data-mot]')), tape = ta && ta.value !== motAvant ? ta.value : null, dedans = !!ta && document.activeElement === ta;
  const texte = tape === null ? null : lue ? tape : ensemble(f, tape);
  lue = true; if (ta) motAvant = ta.value; // remplacer la page fait sortir du champ : rien ne part à ce moment-là
  el.innerHTML = pageFiche8(f);
  motAvant = (f.mot && f.mot.texte) || ''; // la note tapée part à la sortie du champ
  brancherEcriture(el, f, o);
  const n = /** @type {HTMLTextAreaElement | null} */ (el.querySelector('[data-mot]'));
  if (n && texte !== null) n.value = texte;
  if (n && texte !== null && !dedans) garder();
  if (n && dedans) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
}
if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ouverte && !ouverte.el.contains(/** @type {Node} */ (e.target))) fermerFiche8(); });
