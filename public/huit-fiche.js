// Mon QG — DC09 (ECR27, ECR38 à ECR41 ; spec É10 « Fiche ») : la fiche d'une carte des 8 jours, à droite, déjà remplie par
// Claude (GET ?op=coeur&vue=fiche8&id=…). Aucune rubrique vide ; les sources se lisent toutes sous le lien « Sources » en bas (C97). « Ton mot » (ECR40)
// est gardé tel quel (action « mot »). Boutons : Déplacer à… (ECR35), Ouvrir le mail, Archiver (rien n'est supprimé ; jamais pour une carte faite
// ni une échéance due). Échap ou × ferme.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lignes = (t) => esc(t).replace(/\n/g, '<br>');

/** Rendu de la fiche (tests sans navigateur). */
export function pageFiche8(f) {
  if (!f || f.introuvable) return `<header class="h8-f-tete"><h2>Carte introuvable</h2><button class="h8-f-x" data-fermer aria-label="Fermer">×</button></header><p class="h8-f-vide">${esc((f && f.message) || 'Cette carte n’existe plus')}</p>`;
  const rub = (f.rubriques || []).map((r) => `<section class="h8-rub" data-rub="${esc(r.cle)}"><h3>${esc(r.titre)}</h3><p>${lignes(r.texte)}</p>`
    + (r.lien && r.lien.genre === 'mail' ? `<button class="h8-lien" data-mail="${esc(r.lien.href)}">Ouvrir le mail</button>` : '')
    + (r.lien && r.lien.genre === 'dossier' && r.lien.id ? `<button class="h8-lien" data-dossier="${esc(r.lien.id)}">Ouvrir le dossier</button>` : '') // ECR41
    + (r.lien && r.lien.genre === 'attente' ? '<button class="h8-lien" data-attente>Ouvrir l’attente</button>' : '')
    + (r.liens || []).filter((x) => x && x.genre === 'document' && String(x.href || '').startsWith('https://')).map((x) => `<a class="h8-lien" href="${esc(x.href)}" target="_blank" rel="noopener">Ouvrir ${esc(x.texte)}</a>`).join('')
    + '</section>').join('');
  // C97 (retour de Franck sur la maquette 04) : plus de « Source » sous chaque rubrique ; un seul lien « Sources » en bas les déplie (ECR38)
  const sources = (f.rubriques || []).map((r) => `<li><b>${esc(r.titre)}</b> : ${esc(r.source)}</li>`).join('');
  const mot = (f.mot && f.mot.texte) || '';
  return `<header class="h8-f-tete"><h2>${esc(f.titre)}</h2><button class="h8-f-x" data-fermer aria-label="Fermer">×</button></header>`
    + (f.prep ? '' : '<p class="h8-f-claude">Rempli par Claude</p>') + rub
    + (f.prep ? '' : `<section class="h8-rub h8-mot"><h3>Ton mot</h3><textarea rows="3" data-mot aria-label="Ton mot" placeholder="Une note à toi, gardée telle quelle">${esc(mot)}</textarea></section>`)
    + (f.due || f.faite || f.prep ? '' : `<section class="h8-rub h8-deplacer"><h3>Déplacer à…</h3><input type="date" data-jour min="${esc(f.aujourdhui)}" value="${esc(f.date && f.date >= f.aujourdhui ? f.date : f.aujourdhui)}" aria-label="Nouveau jour"><button class="h8-f-b" data-deplacer>Déplacer</button></section>`) // ECR35, C97 : plus de « À demain »
    + `<div class="h8-f-boutons">${f.mail ? `<button class="h8-f-b" data-mail="${esc(f.mail)}">Ouvrir le mail</button>` : ''}`
    + `${f.due || f.faite || f.prep ? '' : '<button class="h8-f-b doux" data-archiver>Archiver</button>'}</div>`
    + (sources ? `<details class="h8-sources"><summary>Sources</summary><ul>${sources}</ul></details>` : '');
}

let ouverte = null;
export function fermerFiche8() {
  if (!ouverte) return;
  ouverte.el.remove(); ouverte = null;
  document.body.classList.remove('h8-fiche');
  document.querySelectorAll('.h8-carte.choisie').forEach((x) => x.classList.remove('choisie'));
}

/** @param {string} id @param {{ api: Function, action: Function, mail?: Function, dossier?: (id: string) => any, attente?: () => any, toast: Function, archiver: (id: string) => any }} o */
export async function ouvrirFiche8(id, o) {
  fermerFiche8();
  const el = document.createElement('aside');
  el.className = 'h8-fiche'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Fiche');
  el.innerHTML = '<p class="h8-charge">Claude prépare la fiche…</p>';
  document.body.appendChild(el); document.body.classList.add('h8-fiche');
  ouverte = { el, id };
  let f;
  try { f = await o.api('&vue=fiche8&id=' + encodeURIComponent(id)); } catch (e) { f = { introuvable: true, message: e.message }; }
  if (!ouverte || ouverte.el !== el) return;
  el.innerHTML = pageFiche8(f);
  let motAvant = (f.mot && f.mot.texte) || '';
  const garder = async () => {
    const ta = el.querySelector('[data-mot]'); if (!ta || ta.value === motAvant) return;
    motAvant = ta.value; await o.action({ action: 'mot', id, texte: ta.value }, null);
  };
  el.addEventListener('focusout', (e) => { if (e.target.matches('[data-mot]')) garder(); });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-fermer]')) { garder(); fermerFiche8(); return; }
    const m = e.target.closest('[data-mail]'); if (m && o.mail) { o.mail(m.dataset.mail); return; }
    const dz = e.target.closest('[data-dossier]'); if (dz && o.dossier) { garder(); fermerFiche8(); o.dossier(dz.dataset.dossier); return; } // ECR41 : la page du dossier
    if (e.target.closest('[data-attente]') && o.attente) { garder(); fermerFiche8(); o.attente(); return; } // ECR41 : la page de l'attente
    if (e.target.closest('[data-archiver]')) { garder(); o.archiver(id); }
    if (e.target.closest('[data-deplacer]')) { const j = el.querySelector('[data-jour]').value; if (j) o.action({ action: 'glisser', id, jour: j }).then(() => { fermerFiche8(); o.apres && o.apres(); }); }
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { garder(); fermerFiche8(); } });
}
if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ouverte && !ouverte.el.contains(e.target)) fermerFiche8(); });
