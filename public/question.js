// Mon QG — lot 5 de la refonte : la question en grand (maquette v4 écran 06, spec É4, cahier ECR10, QUE1 à QUE6).
// Ouverte par « En savoir plus » de la question du jour (accueil). En haut : retour et une petite barre bleue « Question 1 sur N »
// (N = celle-ci + celles qui attendent, QUE1 : une seule à la fois). La question entière (26 pt, jamais coupée), puis un
// groupe de lignes fines : De (qui), Quoi (objet, date, et le lien « Ouvrir le mail » ou « Ouvrir le document », QUE6),
// Si tu dis Oui, Si tu dis Non (ce que fait chaque réponse, ECR10). En bas : Oui (bleu plein), Non (texte) et, en petit,
// « Je ne comprends pas la question » (QUE4). Un seul appui compte ; la réponse part par l'action « repondre » du cœur.
// Téléphone : page entière par-dessus l'accueil ; dès 1000 px : colonne de droite (ECR19). Échap ferme, le focus revient.
// Rendu pur pour les tests (pageQuestion) ; les échanges passent par les outils de jour.js.
import { esc, ic, doux, inscrireFiche, fermerFiches, colonneDroite } from './accueil.js?v=13';

const ICONES = {
  personne: '<circle cx="12" cy="8.5" r="3.75"/><path d="M5 19.5c1.2-3.3 3.8-5 7-5s5.8 1.7 7 5"/>',
  oui: '<path d="m6 12.5 4 4 8-9"/>',
  relance: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"/>',
  sortir: '<path d="M9 6h9v9M18 6 6.5 17.5"/>'
};
const ic2 = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;
const pastille = (svg) => `<span class="pastille">${svg}</span>`;
const champ = (svg, nom, val, plus = '') => `<div class="champ">${pastille(svg)}<div><small>${esc(nom)}</small><span>${esc(val)}</span>${plus}</div></div>`;

/** Les choix d'une question : le premier en bleu plein (Oui), le deuxième en texte (Non). */
export const choixDe = (q) => (Array.isArray(q && q.choix) && q.choix.length ? q.choix : ['Oui', 'Non']).slice(0, 2);

/**
 * É4 : la question en grand. @param {any} q la question (vue « jour ») @param {{ enAttente?: number }} [o]
 */
export function pageQuestion(q, { enAttente = 0 } = {}) {
  const fermer = `<div class="nav"><button class="rond-b" data-fermer aria-label="Retour">${ic('chevG')}</button></div>`;
  if (!q) return fermer + `<div class="etat" role="status"><span class="rond-etat">${ic('ok')}</span><h2 id="question-titre" tabindex="-1">Plus de question pour l’instant</h2><button class="btn-plein reessayer" data-fermer>${ic('chevG')}Retour</button></div>`;
  const total = 1 + Math.max(0, Number(enAttente) || 0), segments = Math.min(total, 5);
  const [oui, non] = choixDe(q);
  const quoi = [q.objet ? `« ${q.objet} »` : '', q.quand ? `le ${q.quand}` : ''].filter(Boolean).join(', ') || q.sous || '';
  const lien = /^(https?:|\/api\/home\?op=ouvrirmail)/i.test(String(q.lien_ouvrir || '')) ? `<a class="lien" href="${esc(q.lien_ouvrir)}" target="_blank" rel="noopener" data-lien-q="${esc(q.lien_genre === 'document' ? 'document' : 'mail')}">${q.lien_genre === 'document' ? 'Ouvrir le document' : 'Ouvrir le mail'} ${ic2('sortir')}</a>` : '';
  return '<div class="bord-retour" aria-hidden="true"></div>' + fermer
    + `<div class="q-etapes"><span>Question 1 sur ${total}</span><i aria-hidden="true">${Array.from({ length: segments }, (_, i) => `<b${i === 0 ? ' class="on"' : ''}></b>`).join('')}</i></div>`
    + `<h1 class="q-grand" id="question-titre" tabindex="-1">${esc(q.titre || q.texte || '')}</h1>`
    + '<div class="groupe">'
    + champ(ic2('personne'), 'De', q.qui || 'Mon QG')
    + (quoi || lien ? champ(ic(q.lien_genre === 'document' ? 'note' : 'mail'), 'Quoi', quoi || (q.lien_genre === 'document' ? 'Le document cité' : 'Le mail cité'), lien) : '')
    + (q.oui ? champ(ic2('oui'), `Si tu dis ${q.choix_oui || oui}`, q.oui) : '')
    + (q.non ? champ(ic2('relance'), `Si tu dis ${q.choix_non || non}`, q.non) : '')
    + '</div>'
    + (q.avertissement ? `<p class="q-suite">${esc(q.avertissement)}</p>` : '') // DON2 (C82) : documents non vérifiés
    + (total > 1 ? `<p class="q-suite">${total - 1 === 1 ? 'Une autre question attend' : `${total - 1} autres questions attendent`} : la suivante viendra après ta réponse.</p>` : '')
    + `<div class="pied" data-q="${esc(q.id)}"><button class="btn-plein" data-choix="${esc(oui)}">${esc(oui)}</button>${non ? `<button class="btn-texte" data-choix="${esc(non)}">${esc(non)}</button>` : ''}`
    + '<button class="discret" data-choix="pas claire">Je ne comprends pas la question</button></div>';
}

let ouverte = null; // { sec, depuis }

/** Ferme la question en grand ; le focus revient sur « En savoir plus ». */
export function fermerQuestion({ focus = true } = {}) {
  if (!ouverte) return;
  const { sec, depuis } = ouverte;
  ouverte = null;
  document.removeEventListener('keydown', echap, true);
  const finir = () => {
    sec.remove();
    document.body.classList.remove('question-page', 'question-cote');
    [...document.body.children].forEach((x) => { if (x.dataset.inertQuestion) { x.inert = false; delete x.dataset.inertQuestion; } });
    if (focus && depuis && depuis.isConnected) depuis.focus?.({ preventScroll: false });
  };
  if (doux() && document.startViewTransition && sec.classList.contains('page')) document.startViewTransition(finir); else finir();
}
function echap(e) { if (e.key === 'Escape' && ouverte) { e.preventDefault(); fermerQuestion(); } }
inscrireFiche('question', fermerQuestion); // lot 8 : une seule fiche à la fois dans la colonne de droite

/**
 * Ouvre la question du jour en grand. @param {any} d la vue « jour » affichée @param {HTMLElement | null} depuis
 * @param {{ action: Function, charger: Function, mail?: (lien: string) => void }} o outils de jour.js
 */
export function ouvrirQuestion(d, depuis, o) {
  fermerFiches(); // lot 8 : la fiche ouverte (tâche, attente, dossier) laisse la place
  const qs = (d && d.questions) || [], qid = depuis && depuis.closest && depuis.closest('[data-q]')?.getAttribute('data-q');
  const q = (qid ? qs.find((x) => String(x.id) === qid) : null) || (qid ? null : qs[0]) || null; // la question de la carte touchée
  const cote = colonneDroite();
  const sec = document.createElement('section');
  sec.className = `a4 fiche4 q4 ${cote ? 'cote' : 'page'}`;
  sec.setAttribute('role', 'dialog');
  sec.setAttribute('aria-labelledby', 'question-titre');
  if (!cote) sec.setAttribute('aria-modal', 'true');
  sec.innerHTML = pageQuestion(q, { enAttente: d && d.questions_en_attente });
  ouverte = { sec, depuis };
  const montrer = () => {
    document.body.appendChild(sec);
    document.body.classList.add(cote ? 'question-cote' : 'question-page');
    if (!cote) [...document.body.children].forEach((x) => { if (x !== sec && !x.inert && !['toast', 'feuille', 'fond', 'raisons'].includes(x.id)) { x.inert = true; x.dataset.inertQuestion = '1'; } });
    sec.querySelector('#question-titre')?.focus({ preventScroll: true });
  };
  if (doux() && document.startViewTransition && !cote) document.startViewTransition(montrer); else montrer();
  document.addEventListener('keydown', echap, true);
  sec.querySelectorAll('[data-fermer]').forEach((b) => { b.onclick = () => fermerQuestion(); });
  // MAI1 : le mail s'ouvre dans l'appli Outlook (jamais Outlook web) par l'outil de jour.js ; un document s'ouvre tel quel
  const lien = sec.querySelector('[data-lien-q="mail"]');
  if (lien && o.mail) lien.onclick = (e) => { e.preventDefault(); o.mail(lien.getAttribute('href')); };
  const pied = sec.querySelector('.pied');
  if (pied) {
    pied.onclick = async (e) => {
      const b = e.target.closest('[data-choix]');
      if (!b || pied.dataset.envoi) return; // un seul appui compte
      pied.dataset.envoi = '1';
      pied.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      const r = await o.action({ action: 'repondre', id: pied.dataset.q, choix: b.dataset.choix });
      if (!r || r.ok === false) { delete pied.dataset.envoi; pied.querySelectorAll('button').forEach((x) => { x.disabled = false; }); return; }
      fermerQuestion({ focus: false });
      o.charger();
    };
  }
  const bord = sec.querySelector('.bord-retour');
  if (bord) {
    let x0 = null;
    bord.addEventListener('pointerdown', (e) => { x0 = e.clientX; try { bord.setPointerCapture(e.pointerId); } catch { /* rien */ } });
    bord.addEventListener('pointerup', (e) => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (dx > sec.offsetWidth / 3) fermerQuestion(); });
    bord.addEventListener('pointercancel', () => { x0 = null; });
  }
}
