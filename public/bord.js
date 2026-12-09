// ECR20 point 5 (décision C80) : balayer vers la droite depuis le bord gauche = retour, la flèche reste. Une seule règle pour
// les pages (Tout voir, J'attends, Agenda, Dossiers, pages des lots 6 et 7) et pour les fiches ouvertes en page entière
// (tâche, attente, dossier, question). Le geste part des 24 premiers px ; seulement au doigt (rien à la souris) et seulement
// quand les animations sont permises (doux(), réglage « Animations : réduites » ou celui de l'iPhone = rien).
// Le balayage d'une ligne (droite = Fait) part hors de cette bande : public/accueil.js lui demande departBord avant de démarrer.
export const BANDE = 24;

/** Le doigt part-il de la bande du bord gauche, là où le geste veut dire « retour » ? */
export const departBord = ({ x, type, doux }) => doux === true && type === 'touch' && Number.isFinite(x) && x >= 0 && x < BANDE;

/** Le geste fini vaut-il retour ? Plus d'un tiers de la largeur vers la droite, et plus horizontal que vertical. */
export const finBord = ({ dx, dy = 0, largeur }) => Number.isFinite(dx) && dx > 0 && dx > largeur / 3 && Math.abs(dy) < dx;

// Relecture C80 (M3) : un geste qui part d'une zone de saisie (champ, réponse en cours de modification, revue des idées), ou
// pendant qu'un champ de texte a le focus (clavier ouvert), ne lance jamais le retour.
const SAISIE = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable]:not([contenteditable=false]), .rp-modif, .idees7.en-revue';
const champ = (el) => !!(el && el.closest && el.closest(SAISIE));
/** Transition de vue : fermer une fiche par-dessus une autre peut l'interrompre (« Transition was aborted because of invalid
 *  state ») ; la page est quand même mise à jour. Seuls AbortError et InvalidStateError sont tus, sur ready et finished ; une
 *  vraie erreur (exception dans la mise à jour, updateCallbackDone laissé tel quel) remonte toujours jusqu'à op=erreur. */
const interrompue = (e) => !!e && (e.name === 'AbortError' || e.name === 'InvalidStateError');
export const transition = (maj) => {
  const t = document.startViewTransition(maj);
  for (const p of [t && t.ready, t && t.finished]) if (p && typeof p.catch === 'function') p.catch((e) => { if (!interrompue(e)) throw e; });
  return t;
};
/** Le doigt part-il d'une zone de saisie, ou un champ de texte a-t-il le focus ? */
export const dansSaisie = (cible) => champ(cible) || (typeof document !== 'undefined' && champ(document.activeElement));

/** Fiche en page entière : la bande `.bord-retour` (24 px, au-dessus de la page) suit le doigt, puis ferme la fiche. */
export function brancherBordFiche(sec, fermer, doux) {
  const bord = sec.querySelector('.bord-retour');
  if (!bord) return;
  let g = null;
  const remettre = () => { g = null; sec.style.transform = ''; };
  bord.addEventListener('pointerdown', (e) => {
    if (!departBord({ x: e.clientX, type: e.pointerType, doux: doux() }) || dansSaisie(e.target)) return;
    g = { x0: e.clientX, y0: e.clientY };
    try { bord.setPointerCapture(e.pointerId); } catch { /* rien */ }
  });
  bord.addEventListener('pointermove', (e) => { if (g) sec.style.transform = `translateX(${Math.max(0, e.clientX - g.x0)}px)`; });
  bord.addEventListener('pointerup', (e) => {
    if (!g) return;
    const fini = finBord({ dx: e.clientX - g.x0, dy: e.clientY - g.y0, largeur: sec.offsetWidth });
    remettre();
    if (fini) fermer();
  });
  bord.addEventListener('pointercancel', remettre);
}

// 2e relecture C80 (M1) : la page qui glisse vers la droite déborde ; sur un téléphone, ce débordement agrandit la page et la
// fait dézoomer (innerHeight 812 → 1 029 px, le + sort de l'écran). Pendant le geste seulement, html et body coupent le
// débordement horizontal : overflow-x: clip (Safari iOS 16+, ne crée pas de zone de défilement), sinon hidden (Safari plus ancien).
const coupe = (el, oui) => { if (!oui) { el.style.overflowX = ''; return; } el.style.overflowX = 'clip'; if (el.style.overflowX !== 'clip') el.style.overflowX = 'hidden'; };
/** Coupe (ou rend) le débordement horizontal de la page pendant le geste du bord. */
export const couperDebord = (oui) => { if (typeof document !== 'undefined') for (const el of [document.documentElement, document.body]) if (el) coupe(el, oui); };

/** Pages : un doigt posé dans la bande puis glissé vers la droite fait comme la flèche retour (événements tactiles seulement). */
export function brancherBordPage({ actif, retour, doux, suivre = () => {} }) {
  let g = null;
  const finir = () => { g = null; suivre(0); couperDebord(false); };
  document.addEventListener('touchstart', (e) => {
    if (g) finir(); // 2e relecture C80 : un 2e doigt pendant le geste l'annule et remet la page en place (left, débordement)
    const t = e.touches[0];
    if (e.touches.length !== 1 || !t || !departBord({ x: t.clientX, type: 'touch', doux: doux() }) || dansSaisie(e.target) || !actif()) return;
    g = { x0: t.clientX, y0: t.clientY, dx: 0, dy: 0 };
    couperDebord(true);
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (!g || !t) return;
    g.dx = t.clientX - g.x0; g.dy = t.clientY - g.y0;
    suivre(Math.abs(g.dx) > Math.abs(g.dy) ? Math.max(0, g.dx) : 0);
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!g) return;
    const fini = finBord({ dx: g.dx, dy: g.dy, largeur: innerWidth });
    finir();
    if (fini) retour();
  });
  document.addEventListener('touchcancel', () => { if (g) finir(); });
}
