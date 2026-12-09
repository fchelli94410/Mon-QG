// Mon QG — DC09 (TAC11, TAC12, ECR25, ECR37) : glisser une carte des 8 jours, à la souris ou au doigt (maquette validée).
// Souris : la carte part après 6 px ; doigt : après 450 ms d'appui (sinon la planche défile). Une carte fantôme légèrement
// penchée suit le pointeur ; une place vide montre où elle tombera. Lâcher sur une colonne = deposer(carte, colonne) ;
// lâcher sur la bande du bas = archiver(id). Rendez-vous et échéance due ne bougent pas (data-glisse="0").
const SEUIL = 6, APPUI = 450;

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
      if (!g.doigt && loin) partir(e.clientX, e.clientY); else return;
    }
    e.preventDefault();
    suivre(e.clientX, e.clientY);
  }, { passive: false });
  const finir = (e) => {
    if (!g || (e && e.pointerId !== g.id)) return;
    clearTimeout(g.minuteur);
    const x = g; g = null;
    if (!x.parti) return;
    x.fantome.remove(); lache = Date.now();
    document.body.classList.remove('h8-glisse');
    const arch = document.getElementById('h8-archive');
    const surArchive = arch && arch.classList.contains('dessus');
    if (arch) arch.classList.remove('dessus');
    if (surArchive) { x.place.remove(); x.li.hidden = false; archiver(x.li.dataset.id); return; }
    const col = x.place.closest('.h8-col');
    x.place.replaceWith(x.li); x.li.hidden = false; x.li.classList.add('posee');
    setTimeout(() => x.li.classList.remove('posee'), 400);
    if (col) deposer(x.li, col);
  };
  addEventListener('pointerup', finir);
  addEventListener('pointercancel', (e) => { if (g && !g.parti) { clearTimeout(g.minuteur); g = null; } else finir(e); });

  function partir(x, y) {
    if (g.li.dataset.glisse === '0') { g.li.classList.add('fixe'); setTimeout(() => g && g.li.classList.remove('fixe'), 500); g = null; return; } // GAR2, C95
    const r = g.li.getBoundingClientRect();
    g.parti = true; g.dx = x - r.left; g.dy = y - r.top;
    g.fantome = g.li.cloneNode(true); g.fantome.className += ' h8-fantome'; g.fantome.style.width = r.width + 'px';
    document.body.appendChild(g.fantome);
    g.place = document.createElement('li'); g.place.className = 'h8-place'; g.place.style.height = r.height + 'px';
    g.li.after(g.place); g.li.hidden = true;
    document.body.classList.add('h8-glisse');
    suivre(x, y);
  }
  function suivre(x, y) {
    g.fantome.style.transform = `translate(${x - g.dx}px, ${y - g.dy}px) rotate(2.5deg)`;
    const arch = document.getElementById('h8-archive');
    const sous = document.elementsFromPoint(x, y);
    const dessus = sous.some((el) => el === arch);
    if (arch) arch.classList.toggle('dessus', dessus);
    if (dessus) return;
    const col = sous.map((el) => el.closest && el.closest('.h8-col')).find(Boolean);
    if (!col) return;
    const liste = col.querySelector('.h8-cartes');
    const cartes = [...liste.querySelectorAll('.h8-carte:not([hidden])')];
    const apres = cartes.find((c) => { const b = c.getBoundingClientRect(); return y < b.top + b.height / 2; });
    if (apres) liste.insertBefore(g.place, apres); else liste.appendChild(g.place);
    // défilement de la planche près des bords
    const p = document.getElementById('h8-planche');
    if (p) { const b = p.getBoundingClientRect(); if (x > b.right - 60) p.scrollLeft += 18; else if (x < b.left + 60) p.scrollLeft -= 18; }
  }
}
