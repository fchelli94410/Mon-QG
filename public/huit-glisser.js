// Mon QG — DC09 (TAC11, TAC12, ECR25, ECR37) : glisser une carte des 8 jours, à la souris ou au doigt (maquette validée).
// Souris : la carte part après 6 px ; doigt : après 450 ms d'appui (sinon la planche défile). Une carte fantôme légèrement
// penchée suit le pointeur ; une place vide montre où elle tombera. Lâcher sur une colonne = deposer(carte, colonne) ;
// lâcher sur la bande du bas = archiver(id). Une échéance due ne bouge pas (data-glisse="0") ; un rendez-vous change de place dans son jour seulement (C183).
import { carteSous, ecarter, sobre, COURBE } from './glisse-doux.js?v=1'; // C165
const SEUIL = 6, APPUI = 450;
const BORD = 70, VITE = 18; // défilement seul : à 70 px du bord, de plus en plus vite, 18 px par image au plus
/** Vitesse (px par image) selon la distance à chaque bord : négative vers le début, positive vers la fin, 0 au milieu. */
export function vitesseBord(debut, fin) {
  const v = (d) => (d >= BORD ? 0 : Math.ceil(VITE * Math.pow((BORD - Math.max(0, d)) / BORD, 2)));
  return (debut < fin ? -v(debut) : v(fin)) || 0;
}

/** @param {HTMLElement} racine @param {{ deposer: (li: HTMLElement, col: HTMLElement) => any, archiver: (id: string) => any }} f */
export function brancherGlisser(racine, { deposer, archiver }) {
  let g = null, lache = 0;
  document.addEventListener('click', (ev) => { if (Date.now() - lache < 350) { ev.stopPropagation(); ev.preventDefault(); } }, true); // pas de clic juste après un glisser
  racine.addEventListener('pointerdown', (e) => {
    const li = e.target.closest('.h8-carte');
    if (!li || e.button > 0 || e.target.closest('button, textarea, a') || !document.body.classList.contains('pc8')) return;
    const doigt = e.pointerType === 'touch';
    g = { li, x: e.clientX, y: e.clientY, id: e.pointerId, parti: false, minuteur: null, doigt };
    if (doigt) g.minuteur = setTimeout(() => { if (g && !g.parti) partir(e.clientX, e.clientY); }, APPUI);
  });
  addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.parti) {
      const loin = Math.hypot(e.clientX - g.x, e.clientY - g.y) > SEUIL;
      if (g.doigt && loin) { clearTimeout(g.minuteur); g = null; return; } // le doigt fait défiler
      if (!g.doigt && loin) partir(e.clientX, e.clientY);
      if (!g || !g.parti) return;
    }
    e.preventDefault();
    g.cx = e.clientX; g.cy = e.clientY; g.bouge = true; // C165 : une seule mise à jour par image (la souris envoie plus de points que l'écran)
  }, { passive: false });
  const finir = (e) => {
    if (!g || (e && e.pointerId !== g.id)) return;
    clearTimeout(g.minuteur);
    if (g.parti && g.bouge) suivre();
    const x = g; g = null;
    if (!x.parti) return;
    cancelAnimationFrame(x.image); lache = Date.now();
    document.body.classList.remove('h8-glisse');
    calerPlusTard(x);
    const arch = document.getElementById('h8-archive');
    const surArchive = arch && arch.classList.contains('dessus');
    if (arch) arch.classList.remove('dessus');
    if (surArchive) { x.fantome.remove(); x.place.remove(); x.li.hidden = false; archiver(x.li.dataset.id); return; }
    const col = x.place.closest('.h8-col');
    x.li.classList.add('h8-vol'); x.place.replaceWith(x.li); x.li.hidden = false;
    voler(x);
    if (col && !x.seule) deposer(x.li, col);
  };
  addEventListener('pointerup', finir);
  addEventListener('pointercancel', (e) => { if (g && !g.parti) { clearTimeout(g.minuteur); g = null; } else finir(e); });

  function partir(x, y) {
    g.seule = g.li.classList.contains('faite') && g.li.dataset.genre !== 'rdv'; // C166 : une carte cochée se prend seulement pour l'archiver ; lâchée ailleurs, elle revient
    if (g.li.dataset.glisse === '0' && !g.seule) { g.li.classList.add('fixe'); setTimeout(() => g && g.li.classList.remove('fixe'), 500); g = null; return; } // GAR2, C95
    const r = g.li.getBoundingClientRect(), p = document.getElementById('h8-planche');
    g.parti = true; g.dx = g.x - r.left; g.dy = g.y - r.top; g.cx = x; g.cy = y; // C165 : tenue là où on l'a prise
    g.fantome = g.li.cloneNode(true); g.fantome.className += ' h8-fantome'; g.fantome.style.width = r.width + 'px';
    document.body.appendChild(g.fantome);
    g.place = document.createElement('li'); g.place.className = 'h8-place'; g.place.style.height = r.height + 'px';
    g.rdv = g.li.dataset.genre === 'rdv' ? g.li.closest('.h8-col') : null; // C183 : son jour se change dans Outlook
    g.li.after(g.place); g.li.hidden = true;
    g.planche = p; if (p) { g.x0 = p.scrollLeft; p.style.scrollSnapType = 'none'; } // le calage du navigateur ne tire pas la planche pendant le geste
    document.body.classList.add('h8-glisse');
    suivre();
    g.image = requestAnimationFrame(boucle);
  }
  /** C165 : à chaque image, la carte suit le pointeur ; près d'un bord, la planche ou la colonne défile en continu, même souris immobile. */
  function boucle() {
    if (!g || !g.parti) return;
    const p = g.planche, b = p && p.getBoundingClientRect(), l = g.place.closest('.h8-cartes'), q = l && l.getBoundingClientRect();
    if (g.bouge && !g.seule) g.demarre = true;
    if (g.demarre && b) { const v = vitesseBord(g.cx - b.left, b.right - g.cx), av = p.scrollLeft; if (v) { p.scrollLeft += v; if (p.scrollLeft !== av) g.bouge = true; } }
    if (g.demarre && q && g.cx >= q.left && g.cx <= q.right) { const v = vitesseBord(g.cy - q.top, q.bottom - g.cy), av = l.scrollTop; if (v && l.scrollHeight > l.clientHeight + 4) { l.scrollTop += v; if (l.scrollTop !== av) g.bouge = true; } }
    if (g.bouge) suivre();
    g.image = requestAnimationFrame(boucle);
  }
  function suivre() {
    const x = g.cx, y = g.cy, dans = (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    g.bouge = false;
    g.fantome.style.transform = `translate3d(${x - g.dx}px, ${y - g.dy}px, 0) rotate(2.5deg)`;
    const arch = document.getElementById('h8-archive'), dessus = !!arch && !g.rdv && dans(arch.getBoundingClientRect());
    if (arch) arch.classList.toggle('dessus', dessus);
    if (dessus || g.seule || !g.planche || !dans(g.planche.getBoundingClientRect())) return;
    const col = [...g.planche.querySelectorAll('.h8-col')].find((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right; }); // toute la hauteur : une colonne courte reçoit aussi
    if (!col || (g.rdv && col !== g.rdv)) return;
    const liste = col.querySelector('.h8-cartes'), apres = carteSous([...liste.querySelectorAll(':scope > .h8-carte:not([hidden])')], y); // C183 : au-dessus d'un rendez-vous aussi
    if (g.place.parentElement === liste && suivante(g.place) === apres) return; // déjà là : rien à refaire
    ecarter([g.place.parentElement, liste], () => { if (apres) liste.insertBefore(g.place, apres); else liste.appendChild(g.place); });
  }
  /** La carte visible après la place vide (la carte tenue, cachée, ne compte pas). */
  function suivante(el) { let n = el.nextElementSibling; while (n && (n.hidden || !n.classList.contains('h8-carte'))) n = n.nextElementSibling; return n; }
  /** C165 : la carte lâchée rejoint sa place en glissant, au lieu d'apparaître d'un coup. */
  function voler(x) {
    const fin = () => { x.fantome.remove(); x.li.classList.remove('h8-vol'); };
    if (sobre() || !x.fantome.animate) { fin(); return; }
    const r = x.li.getBoundingClientRect(), a = x.fantome.animate([{ transform: x.fantome.style.transform }, { transform: `translate3d(${r.left}px, ${r.top}px, 0) rotate(0deg)` }], { duration: 220, easing: COURBE, fill: 'forwards' });
    a.onfinish = fin; a.oncancel = fin;
  }
  /** Le calage des jours revient au prochain coup de molette ou clic : au lâcher, la planche ne saute pas. */
  function calerPlusTard(x) {
    const p = x.planche; if (!p) return;
    const remettre = () => { p.removeEventListener('wheel', remettre); p.removeEventListener('pointerdown', remettre); if (!g) p.style.scrollSnapType = ''; };
    if (p.scrollLeft === x.x0) { p.style.scrollSnapType = ''; return; }
    p.addEventListener('wheel', remettre, { passive: true }); p.addEventListener('pointerdown', remettre);
  }
}
