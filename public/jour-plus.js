// Mon QG — morceaux d'écran de la refonte « organisation » rangés à part de jour.js (plafond de lignes) :
//   - É5 Dossiers en 3 groupes avec une barre par dossier (DOS2, DOS3, spec § 4.6) ;
//   - É8 animations douces, courtes, sans son (ECR4) : barre du jour qui avance, « Journée finie », « Dossier fini » ;
//   - MES1 : la ligne de raisons facultatives, un seul appui, partie seule après 10 s ;
//   - QUE6 : le lien du mail ou du document cité par une question ;
//   - ECR7 : la ligne « N'oublie pas » dans la fiche d'une tâche (à l'essai, un réglage l'éteint).
// Fonctions de rendu pures (lues par les tests sans navigateur) ; les effets à l'écran ne tournent que dans une page.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- É5 : Dossiers (DOS2, DOS3) ----------
export const GROUPES = [['en_cours', 'En cours'], ['en_attente', 'En attente'], ['pas_commences', 'Pas commencés']];

/** DOS3 : la barre d'un dossier (étapes faites / étapes prévues), lisible aussi à la voix. */
export function barreDossier(b) {
  const x = b || { faites: 0, total: 0, pct: 0 };
  const texte = x.total ? `${x.faites} sur ${x.total}` : 'Aucune étape';
  return `<span class="d-rang"><span class="d-barre${x.pct >= 100 ? ' plein' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${x.pct}" aria-label="${esc(x.total ? `${x.faites} étape${x.faites > 1 ? 's' : ''} faite${x.faites > 1 ? 's' : ''} sur ${x.total}` : 'Aucune étape')}"><i style="width:${x.pct}%"></i></span><span class="d-compte">${esc(texte)}</span></span>`;
}

function dossier(p) {
  const obj = p.objectif ? '' : `<button class="ecrire-obj" data-obj="${esc(p.id)}" data-titre="${esc(p.titre)}">Écrire l’objectif de fin</button>`;
  return `<li class="dossier" data-dossier="${esc(p.id)}"><a href="${esc(p.lien || '#')}" target="_blank" rel="noopener"><span class="t">${esc(p.titre)}</span>${barreDossier(p.barre)}`
    + `${p.prochaine ? `<span class="s">${esc(p.prochaine)}</span>` : ''}${p.objectif ? `<span class="s">Fini quand : ${esc(p.objectif)}</span>` : ''}</a>${obj}</li>`;
}

/** DOS2 : la page Dossiers, 3 groupes dans l'ordre de la spec ; seul « En cours » est déplié (DOS1, G19). */
export function pageDossiers(d) {
  const g = d && d.groupes;
  if (!g) return `<p class="vide-l" role="alert">${esc((d && d.erreur) || 'Je n’arrive pas à lire tes dossiers.')}</p>`;
  return GROUPES.map(([cle, titre]) => {
    const l = g[cle] || [];
    return `<details class="groupe g-${cle}"${cle === 'en_cours' ? ' open' : ''}><summary><span class="g-t">${titre}</span><span class="nb">${l.length}</span></summary>`
      + (l.length ? `<ul class="liste dossiers">${l.map(dossier).join('')}</ul>` : '<p class="vide-l">Aucun.</p>') + '</details>';
  }).join('');
}

// ---------- QUE6 : le lien du mail ou du document d'une question ----------
export const lienQuestion = (q) => (q && q.lien_ouvrir
  ? `<a class="q-lien" href="${esc(q.lien_ouvrir)}" target="_blank" rel="noopener">${q.lien_genre === 'document' ? 'Ouvrir le document' : 'Ouvrir le mail'}</a>` : '');

// ---------- ECR7 : « N'oublie pas » (fiche d'une tâche, jamais sur l'accueil) : le champ noublie seul, jamais le détail ----------
const sansAdresses = (t) => String(t || '').replace(/<[^>]*@[^>]*>/g, '').replace(/\([^)]*@[^)]*\)/g, '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '').replace(/\s+([:,;.])/g, '$1').replace(/\s+/g, ' ').trim().replace(/^[:,;\s]+/, '');
/** La ligne « N'oublie pas » : seulement si le réglage est allumé et si la tâche a quelque chose à rappeler. */
export function nOubliePas(l, allume) {
  if (!allume || !l || l.genre !== 'tache') return '';
  const t = sansAdresses(l.noublie);
  return t ? `<p class="noublie"><b>N’oublie pas :</b> ${esc(t)}</p>` : '';
}

// ---------- MES1 : raisons facultatives, un seul appui, 10 s ----------
export const DUREE_RAISONS = 10000;
export const raisonsHTML = (liste) => `<p class="r-t">Pourquoi ? (si tu veux)</p><div class="r-choix">${(liste || []).map((r) => `<button data-raison="${esc(r)}">${esc(r.charAt(0).toUpperCase() + r.slice(1))}</button>`).join('')}</div>`;

// « Fait · Annuler » reste 4 s en bas de l'écran (toast de jour.js ; cahier v1.5, MES1 et ECR20 : 4 s par défaut) : la ligne de raisons ne s'ouvre jamais par-dessus.
export const DUREE_ANNULER = 4000;
const annulerVisible = () => !!document.querySelector('#toast.vu #t-annuler');

/**
 * Montre la ligne de raisons en bas de l'écran ; quand(raison) au premier appui ; rien après 10 s (= « non classé »).
 * Elle attend « apres » ms, puis que le bouton « Annuler » soit parti ; rien si le geste a été annulé entre-temps.
 * @param {string[]} liste @param {(r: string) => void} quand @param {{ apres?: number, annule?: () => boolean }} [o]
 */
export function montrerRaisons(liste, quand, { apres = 0, annule = () => false } = {}) {
  if (typeof document === 'undefined' || !liste || !liste.length) return;
  clearTimeout(montrerRaisons.attente);
  const essayer = () => {
    if (annule()) return;
    if (annulerVisible()) { montrerRaisons.attente = setTimeout(essayer, 500); return; }
    ouvrir(liste, quand);
  };
  if (apres > 0 || annulerVisible()) montrerRaisons.attente = setTimeout(essayer, apres > 0 ? apres : 500); else ouvrir(liste, quand);
}
/** Un nouveau « Fait · Annuler » s'affiche : la bande déjà ouverte se cache tout de suite (« non classé » est déjà écrit, rien n'est perdu). */
export function cacherRaisons() {
  if (typeof document === 'undefined') return;
  clearTimeout(montrerRaisons.minuterie);
  const b = document.getElementById('raisons');
  if (b) { b.hidden = true; b.onclick = null; }
}
function ouvrir(liste, quand) {
  let b = document.getElementById('raisons');
  if (!b) { b = document.createElement('section'); b.id = 'raisons'; b.className = 'raisons'; b.setAttribute('role', 'group'); b.setAttribute('aria-label', 'Raison, facultative'); document.body.appendChild(b); }
  const bande = b;
  bande.innerHTML = raisonsHTML(liste);
  bande.hidden = false;
  clearTimeout(montrerRaisons.minuterie);
  const fermer = () => { bande.hidden = true; bande.onclick = null; };
  montrerRaisons.minuterie = setTimeout(fermer, DUREE_RAISONS);
  bande.onclick = (e) => { const x = e.target.closest('[data-raison]'); if (!x) return; clearTimeout(montrerRaisons.minuterie); fermer(); quand(x.dataset.raison); };
}

// ---------- ECR4 / É8 : animations (moins d'1 s, jamais bloquantes, sans son) ----------
/** Après un « Fait » réussi sur l'accueil : le compteur et la barre du jour avancent ; renvoie true si la journée est finie. */
export function avancerJour(racine = document) {
  const p = racine.querySelector('.a-prog b'), j = racine.querySelector('.a-jauge i'), t = racine.querySelector('.a-prog');
  if (!p || !t) return false;
  const fait = Number(p.textContent) + 1;
  const total = Number((/sur (\d+)/.exec(t.textContent) || [])[1]) || fait;
  t.innerHTML = `<b>${fait}</b> faite${fait > 1 ? 's' : ''} sur ${total}`;
  if (j) j.style.width = `${Math.min(100, Math.round((fait / total) * 100))}%`;
  return fait >= total;
}
const CLE_FIN = 'qg_journee_finie';
/** « Journée finie » une seule fois par jour (mémoire de l'appareil). */
export function journeeFinie(jour) {
  try { if (localStorage.getItem(CLE_FIN) === jour) return; localStorage.setItem(CLE_FIN, jour); } catch { /* sans mémoire : on le dit quand même */ }
  motFin('Journée finie');
}
/** Un mot doux au milieu de l'écran (« Dossier fini », « Journée finie »), parti seul ; ne bloque aucun appui. */
export function motFin(texte) {
  if (typeof document === 'undefined') return;
  const m = document.createElement('p');
  m.className = 'mot-fin'; m.setAttribute('role', 'status'); m.textContent = texte;
  document.body.appendChild(m);
  setTimeout(() => m.remove(), 2400);
}
