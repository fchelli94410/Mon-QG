// Mon QG — C123 (F2, 14/12 ; audit docs/AUDIT-ECRANS-TELEPHONE-2026-12-14.md) : sur l'iPhone, la fiche d'une tâche en pleine page,
// déjà remplie par Claude (la même lecture que la fiche de l'ordinateur : GET ?op=coeur&vue=fiche8&id=…). De haut en bas :
// « ‹ Aujourd'hui » (retour), la date en puce (« En retard de 3 jours » quand c'est le cas, plus jamais « Quand : Aujourd'hui »
// pour une tâche en retard), « Fait » pleine largeur, le titre (écrit sur place, ECR43), « Demain » et « Déplacer à… » (les 7 jours
// suivants, « Un jour », « Autre date »), « Ce que Claude a compris » (description corrigible, Ouvrir le mail), Prochaine étape,
// Dossier, Documents, Sources, « Ton mot », et tout en bas « Archiver cette action » (rien n'est supprimé, « Annuler » 4 s ;
// remplace « Effacer » sur le téléphone). Écritures : actions du cœur (faite, annuler, titre, description, mot, glisser, deplacer,
// archiver, desarchiver), Notion par api/_cascade.js côté serveur.
import { brancherEcriture } from './huit-ecrire.js?v=1';
import { puce } from './huit-fiche.js?v=9';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lignes = (t) => esc(t).replace(/\n/g, '<br>');
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const plus = (j, n) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ecart = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);

/** La puce du haut : le retard en mots d'abord (A1, F2), sinon le jour. */
export function puceTel(f) {
  if (f && f.date && f.aujourdhui && !f.faite && f.date < f.aujourdhui) { const n = ecart(f.date, f.aujourdhui); return { texte: `En retard de ${n} jour${n > 1 ? 's' : ''}`, retard: true }; }
  return { texte: puce(f) || 'Fiche', retard: false };
}

/** Les choix de « Déplacer à… » : les 7 jours après demain, « Un jour », « Autre date ». */
export function choixDeplacer(f) {
  const auj = f.aujourdhui, b = [];
  for (let i = 2; i <= 8; i++) { const j = plus(auj, i), d = new Date(j + 'T12:00:00Z'); b.push(`<button class="ft-jour" data-vers="${j}">${JOURS[d.getUTCDay()]} ${d.getUTCDate()}</button>`); }
  return `<div class="ft-deplacer" hidden><h3>Déplacer à…</h3><div class="ft-jours">${b.join('')}</div>`
    + '<button class="btn-contour ft-large" data-vers="unjour">Un jour (sans date)</button>'
    + `<label class="ft-autre">Autre date <input type="date" data-autre min="${esc(auj)}" value="${esc(plus(auj, 9))}"></label><button class="btn-contour ft-large" data-autre-ok>Déplacer à cette date</button></div>`;
}

/** C145 (utilisateur, 15/12 : « à quoi correspondent les deux encadrés ») : une seule case « Notes ». On y écrit son mot ; s'il n'y en a
 *  pas, la description qu'on avait corrigée. En dessous, en gris, ce que Claude sait d'utile (d'où ça vient, contact, déjà fait), sans
 *  redire la date prévue ni la date de création ; puis « Ouvrir le mail ». */
export function texteNotes(f) {
  const mot = (f.mot && f.mot.texte) || '', d = f.description || {}, sien = d.par === 'moi' ? String(d.texte || '') : '';
  const deDescription = !mot.trim() && !!sien.trim();
  const claude = (d.par === 'moi' ? d.claude : d.texte) || '';
  const su = String(claude).split(/\n+/).filter((x) => x.trim() && !/^(Prévue |À régler : |Créée le [\d/]+\.?$)/.test(x));
  return { texte: deDescription ? sien : mot, action: deDescription ? 'description' : 'mot', su: [...(mot.trim() && sien.trim() && sien.trim() !== mot.trim() ? sien.split(/\n+/).filter((x) => x.trim()) : []), ...su] };
}
function notes(f) {
  const n = texteNotes(f);
  const mail = f.mail ? `<button class="h8-lien" data-mail="${esc(f.mail)}">✉ Ouvrir le mail</button>` : f.mail_perdu ? '<span class="h8-perdu">✉ mail introuvable</span>' : '';
  return `<h3 class="ft-h">Notes</h3><textarea rows="2" class="ft-mot" data-mot data-note="${n.action}" aria-label="Notes" placeholder="Écris ce que tu veux garder…">${esc(n.texte)}</textarea>`
    + (n.su.length ? `<div class="ft-su">${n.su.map((x) => `<p>${esc(x)}</p>`).join('')}</div>` : '') + (mail ? `<div class="ft-liens">${mail}</div>` : '');
}

/** Rendu (tests sans navigateur). */
export function pageFicheTel(f, { retour = 'Aujourd’hui' } = {}) {
  const tete = `<header class="ft-tete"><button class="ft-retour" data-fermer>‹ ${esc(retour)}</button></header>`;
  if (!f) return `${tete}<p class="ft-charge" role="status">Claude prépare la fiche…</p>`;
  if (f.introuvable) return `${tete}<div class="ft-corps"><h2 id="fiche-titre" tabindex="-1">Carte introuvable</h2><p>${esc(f.message || 'Cette carte n’existe plus')}</p></div>`;
  const p = puceTel(f), libre = !f.faite && !f.due;
  const fait = f.faite ? '<button class="btn-contour ft-large" data-principal>Remettre à faire</button>' : '<button class="btn-plein ft-large ft-fait" data-principal>✓ Fait</button>';
  const titre = f.titre_modifiable ? `<textarea class="ft-titre" id="fiche-titre" data-titre rows="1" aria-label="Titre : touche pour le changer" spellcheck="true">${esc(f.titre)}</textarea>` : `<h2 class="ft-titre" id="fiche-titre" tabindex="-1">${esc(f.titre)}</h2>`;
  const rubs = f.rubriques || [];
  const info = (r) => {
    const docs = (r.liens || []).filter((x) => x && x.genre === 'document' && String(x.href || '').startsWith('https://')).map((x) => `<a class="ft-lien" href="${esc(x.href)}" target="_blank" rel="noopener">Ouvrir ${esc(x.texte)}</a>`).join('');
    const dz = r.lien && r.lien.genre === 'dossier' && r.lien.id ? `<button class="ft-lien" data-dossier="${esc(r.lien.id)}">Ouvrir le dossier</button>` : '';
    return `<div class="ft-info" data-rub="${esc(r.cle)}"><h3>${esc(r.titre)}</h3><p>${lignes(r.texte)}</p>${docs || dz ? `<div class="ft-liens">${docs}${dz}</div>` : ''}</div>`;
  };
  const infos = rubs.filter((r) => ['prochaine', 'dossier', 'documents'].includes(r.cle)).map(info).join('');
  const sources = rubs.map((r) => `<li><b>${esc(r.titre)}</b> : ${esc(r.source)}</li>`).join('');
  return `${tete}<div class="ft-corps"><p class="ft-puce${p.retard ? ' retard' : ''}">${esc(p.texte)}</p>${titre}${fait}`
    + (libre ? `<div class="ft-bts"><button class="btn-contour" data-demain>Demain</button><button class="btn-contour" data-ouvrir-deplacer aria-expanded="false">Déplacer à…</button></div>${choixDeplacer(f)}` : '')
    + notes(f)
    + infos + (sources ? `<details class="ft-sources"><summary>Sources</summary><ul>${sources}</ul></details>` : '')
    + (libre ? '<button class="ft-archiver" data-archiver>Archiver cette action</button><p class="ft-aide">Rien n’est supprimé : tu peux annuler pendant 4 secondes.</p>' : '')
    + '</div>';
}

/** C134 : fiches déjà lues (10 min), pour une ouverture immédiate. */
const GARDE = new Map(), DUREE_GARDE = 10 * 60 * 1000;
/** Lit la fiche au serveur et la garde. null = pas de réseau (on laisse « Claude prépare la fiche… »). */
async function lireFiche(id, o) {
  let x;
  try { x = await o.api('&vue=fiche8&id=' + encodeURIComponent(id)); } catch (e) { if (e.message === 'connexion') return null; return { introuvable: true, message: o.messageErreur ? o.messageErreur(e) : e.message }; }
  if (x && !x.introuvable) GARDE.set(id, { f: x, le: Date.now() });
  return x;
}
/** C134 : prépare en fond les fiches des cartes visibles (2 à la fois, 8 au plus), pour qu'elles s'ouvrent tout de suite. */
let enFile = Promise.resolve();
export function prechargerFiches(ids, o) {
  if (!o || !o.api || !ids || !ids.length) return enFile;
  enFile = enFile.then(async () => { // choisies au moment de partir : deux appels de suite ne lisent pas deux fois la même fiche
    const a = [...new Set(ids)].filter((id) => id && !(GARDE.get(id) && Date.now() - GARDE.get(id).le < DUREE_GARDE)).slice(0, 8);
    for (let k = 0; k < a.length; k += 2) await Promise.all(a.slice(k, k + 2).map((id) => lireFiche(id, o).catch(() => null)));
  }).catch(() => null);
  return enFile;
}
export const ficheGardee = (id) => !!GARDE.get(id);
let ouverte = null;
export function fermerFicheTel() {
  if (!ouverte) return;
  const { sec, retour } = ouverte; ouverte = null;
  sec.remove();
  document.body.classList.remove('fiche-tel');
  document.querySelectorAll('[data-inert-ft]').forEach((x) => { x.inert = false; delete x.dataset.inertFt; });
  document.removeEventListener('keydown', echap, true);
  if (retour && retour.isConnected) retour.focus?.({ preventScroll: true });
}
function echap(e) { if (e.key === 'Escape' && ouverte && !e.target.closest?.('[data-titre], [data-desc] textarea')) { e.preventDefault(); ouverte.fermer(); } }

/**
 * @param {HTMLElement} li la ligne touchée @param {any} o outils de jour.js, plus cocherTel (le rond de la page) et retourNom
 */
export async function ouvrirFicheTel(li, o) {
  fermerFicheTel();
  const id = li.dataset.id;
  const sec = document.createElement('section');
  sec.className = 'a4 ficheTel'; sec.setAttribute('role', 'dialog'); sec.setAttribute('aria-modal', 'true'); sec.setAttribute('aria-labelledby', 'fiche-titre');
  sec.dataset.id = id;
  const nom = o.retourNom || (document.querySelector('#titre') || {}).textContent || 'Retour';
  sec.innerHTML = pageFicheTel(null, { retour: nom });
  document.body.appendChild(sec); document.body.classList.add('fiche-tel');
  [...document.body.children].forEach((x) => { if (x !== sec && !x.inert && !['toast', 'feuille', 'fond', 'raisons'].includes(x.id)) { x.inert = true; x.dataset.inertFt = '1'; } });
  let motAvant = '';
  const garderMot = async () => { const ta = sec.querySelector('[data-mot]'); if (!ta || ta.value === motAvant) return; motAvant = ta.value; GARDE.delete(id); await o.action({ action: ta.dataset.note || 'mot', id, texte: ta.value }, null); };
  const fermer = () => { garderMot(); fermerFicheTel(); };
  ouverte = { sec, retour: li.querySelector('.corps') || li, fermer };
  document.addEventListener('keydown', echap, true);
  window.scrollTo(0, 0);
  let f = null;
  const afficher = (x) => {
    f = x; sec.innerHTML = pageFicheTel(f, { retour: nom });
    motAvant = (sec.querySelector('[data-mot]') || {}).value || '';
    if (!f.introuvable) brancherEcriture(sec, f, { ...o, titreChange: (t) => { GARDE.delete(id); const y = li.querySelector('.t'); if (y) y.textContent = t; } });
  };
  // C145 : les boutons répondent dès l'ouverture. Avant, ils attendaient la réponse du serveur (et restaient morts sans réseau) : « ‹ » ne faisait rien.
  const apres = (r, dit) => { if (!r || r.ok === false) return; GARDE.delete(id); fermerFicheTel(); o.charger(); if (dit) o.toast(dit); };
  sec.addEventListener('focusout', (e) => { if (e.target.matches('[data-mot]')) garderMot(); });
  sec.addEventListener('click', async (e) => {
    const c = /** @type {any} */ (e.target);
    if (c.closest('[data-fermer]')) { fermer(); return; }
    if (c.closest('[data-principal]')) { // le même geste que le rond (Annuler 4 s)
      fermer(); if (o.cocherTel) { o.cocherTel(); return; }
      const r = await o.action({ action: f.faite ? 'annuler' : 'faite', id }, null); if (!r || r.ok === false) return;
      o.charger(); o.toast(f.faite ? 'Remis à faire' : 'Fait', f.faite ? undefined : async () => { await o.action({ action: 'annuler', id }, 'Remis'); o.charger(); }); return;
    }
    const m = c.closest('[data-mail]'); if (m && o.mail) { o.mail(m.dataset.mail); return; }
    const dz = c.closest('[data-dossier]'); if (dz) { fermer(); import('./dossiers.js?v=11').then((x) => x.ouvrirDossier(dz.dataset.dossier, null, o)); return; }
    if (c.closest('[data-demain]')) { apres(await o.action({ action: 'glisser', id, jour: plus(f.aujourdhui, 1) }, null), 'Déplacée à demain'); return; }
    const ov = c.closest('[data-ouvrir-deplacer]');
    if (ov) { const s = sec.querySelector('.ft-deplacer'); s.hidden = !s.hidden; ov.setAttribute('aria-expanded', String(!s.hidden)); if (!s.hidden) s.scrollIntoView({ block: 'nearest' }); return; }
    const v = c.closest('[data-vers]');
    if (v) { const j = v.dataset.vers; apres(await o.action(j === 'unjour' ? { action: 'deplacer', id, date: null } : { action: 'glisser', id, jour: j }, null), j === 'unjour' ? 'Rangée dans « Un jour »' : null); return; }
    if (c.closest('[data-autre-ok]')) { const j = sec.querySelector('[data-autre]').value; if (j) apres(await o.action({ action: 'glisser', id, jour: j }, null)); return; }
    if (c.closest('[data-archiver]')) {
      garderMot();
      const r = await o.action({ action: 'archiver', id }, null);
      if (!r || r.ok === false) return;
      fermerFicheTel(); li.remove(); o.charger();
      o.toast('Archivée (rien n’est supprimé)', async () => { await o.action({ action: 'desarchiver', id }, 'Remise'); o.charger(); });
    }
  });
  // C134 (utilisateur, 14/12 : « les cartes sont beaucoup trop longues à s'ouvrir… on n'a pas envie de les ouvrir ») : la fiche préparée
  // d'avance (prechargerFiches) s'affiche tout de suite ; la version fraîche du serveur la remplace ensuite, sauf si l'on est en train d'écrire.
  const garde = GARDE.get(id), frais = lireFiche(id, o);
  if (garde) { afficher(garde.f); sec.querySelector('.ft-retour')?.focus({ preventScroll: true }); }
  const x = await frais;
  if (!x || !ouverte || ouverte.sec !== sec) return;
  const ecrit = !!garde && sec.contains(document.activeElement) && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName);
  if (!garde || (!ecrit && JSON.stringify(x) !== JSON.stringify(f))) afficher(x);
  if (!garde) sec.querySelector('.ft-retour')?.focus({ preventScroll: true });
}
