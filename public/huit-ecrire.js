// Mon QG — ECR43 (C100, C105) : écrire sur place dans la fiche des 8 jours, comme dans Trello. Un appui sur le titre (tâche
// seulement : le titre d'une relance ou d'une échéance est calculé) ou sur la description, et on écrit ; Entrée ou un appui
// ailleurs enregistre, Échap annule ; aucun bouton « Modifier ». Enregistré par le cœur (actions « titre » et « description » :
// api/_coeur/ficheClaude.js agirFiche ; le titre part ensuite vers Notion par api/_cascade.js), jamais un PATCH Notion direct.
// Test : tests/huit-jours.test.js (ECR43), tests/ecrans-8jours.mjs (navigateur).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * C105 : le contenu de la description (celle de Franck si elle existe, sinon celle de Claude) et, dedans, « Ouvrir le mail » quand
 * l'action vient d'un mail (C101 ; « mail introuvable » écrit, jamais un lien mort), « Ouvrir l'attente » pour une relance (ECR41).
 * @param {any} f la fiche @param {string} texte @param {'claude' | 'franck'} par
 */
export function descHtml(f, texte, par) {
  const p = String(texte || '').split(/\n+/).filter((x) => x.trim()).map((x) => `<p>${esc(x)}</p>`).join('') || '<p class="qui">Rien d’écrit pour l’instant.</p>';
  const qui = par === 'franck' ? 'Écrit par toi · touche le texte pour le changer (vide = le texte de Claude revient)' : 'Écrit par Claude · touche le texte pour le corriger ou ajouter ce que tu veux';
  const mail = f.mail ? `<button class="h8-lien" data-mail="${esc(f.mail)}">✉ Ouvrir le mail</button>` : f.mail_perdu ? '<span class="h8-perdu">✉ mail introuvable</span>' : '';
  const att = f.genre === 'relance' && !f.faite ? '<button class="h8-lien" data-attente>Ouvrir l’attente</button>' : '';
  return `${p}<p class="qui">${qui}</p>${mail || att ? `<div class="h8-desc-liens">${mail}${att}</div>` : ''}`;
}

const auto = (ta) => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };

/** @param {HTMLElement} el la fiche @param {any} f @param {{ action: Function, toast?: Function, titreChange?: (t: string) => any }} o */
export function brancherEcriture(el, f, o) {
  const ta = /** @type {HTMLTextAreaElement | null} */ (el.querySelector('[data-titre]'));
  if (ta) {
    let avant = ta.value, annule = false;
    auto(ta);
    ta.addEventListener('input', () => auto(ta));
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); ta.blur(); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); annule = true; ta.value = avant; auto(ta); ta.blur(); }
    });
    ta.addEventListener('blur', async () => {
      if (annule) { annule = false; return; }
      const v = ta.value.replace(/\s+/g, ' ').trim();
      if (!v || v === avant) { ta.value = avant; auto(ta); return; }
      const ancien = avant; avant = v; ta.value = v;
      const r = await o.action({ action: 'titre', id: f.id, texte: v }, null);
      if (!r || r.ok === false) { avant = ancien; ta.value = ancien; auto(ta); return; }
      if (o.titreChange) o.titreChange(r.titre || v);
    });
  }
  const d = /** @type {HTMLElement | null} */ (el.querySelector('[data-desc]'));
  if (!d) return;
  const D = f.description || { texte: '', par: 'claude', claude: '' };
  let texte = D.texte || '', par = D.par || 'claude';
  const ouvrir = () => {
    if (d.hidden) return;
    const z = document.createElement('textarea');
    z.className = 'h8-desc-ecrire'; z.setAttribute('data-desc-ecrire', ''); z.setAttribute('aria-label', 'Description');
    z.value = texte; d.hidden = true; d.after(z); auto(z); z.focus();
    let fini = false;
    const fin = async (/** @type {boolean} */ garder) => {
      if (fini) return; fini = true;
      const v = z.value; z.remove(); d.hidden = false;
      if (!garder || v === texte) return;
      const vide = !v.trim();
      const r = await o.action({ action: 'description', id: f.id, texte: v }, null);
      if (!r || r.ok === false) return;
      texte = vide ? (D.claude || '') : v; par = vide ? 'claude' : 'franck';
      d.innerHTML = descHtml(f, texte, par);
    };
    z.addEventListener('input', () => auto(z));
    z.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); fin(true); } // Maj + Entrée : à la ligne
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fin(false); }
    });
    z.addEventListener('blur', () => fin(true));
  };
  d.addEventListener('click', (e) => { if (!(/** @type {HTMLElement} */ (e.target)).closest('a, button')) ouvrir(); });
  d.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === d) { e.preventDefault(); ouvrir(); } });
}
