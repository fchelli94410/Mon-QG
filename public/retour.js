// C145 (15/12, utilisateur : « on est souvent bloqué dans une page, on peut rien faire ») : une seule règle pour revenir en arrière.
// dessus() dit quelle page est ouverte au premier plan (fiche, dossier, attente, question, liste d'un compteur, fenêtre de
// l'ordinateur) et boutonRetour() rend son bouton : le glissement depuis le bord gauche, le bouton « précédent » du navigateur et
// les onglets passent tous par là. La barre du bas reste touchable par-dessus ces pages (elle les ferme, puis va à la page choisie).
const PAGES = '.ficheTel, .a4.fiche4.page, .a4.fiche4:not(.cote), .compteur-page, .h8-fiche';
const vu = (x) => !!x && !x.hidden && x.getClientRects().length > 0;

/** La page ouverte au premier plan (la plus haute, puis la dernière ouverte), ou null. */
export function dessus() {
  const z = (x) => Number(getComputedStyle(x).zIndex) || 0;
  return [...document.querySelectorAll(PAGES)].filter(vu).reduce((a, x) => (!a || z(x) >= z(a) ? x : a), null);
}
/** Le bouton qui ramène à l'écran d'avant, ou null sur une page d'onglet. */
export function boutonRetour() {
  const f = document.querySelector('#feuille');
  if (vu(f)) return f.querySelector('.f-fermer') || document.querySelector('#fond');
  const p = dessus(); if (p) return p.querySelector('[data-fermer]');
  const vus = (s) => [...document.querySelectorAll(s)].find(vu);
  return vus('#contenu .id7-zone > .ft-retour') || vus('#contenu .nav .retour4') || vus('#retour') || null;
}
/** Toucher un onglet : les pages ouvertes par-dessus se ferment (le mot écrit est gardé, comme avec « ‹ »). */
export function fermerPages() {
  for (const p of [...document.querySelectorAll(PAGES)].filter(vu).reverse()) p.querySelector('[data-fermer]')?.click();
}

/** iPhone et iPad : pas d'historique ajouté (le glissement de l'appli suffit, deux retours se suivraient). */
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Bouton « précédent » du navigateur (ordinateur, Android) : l'écran d'avant de l'appli, jamais la sortie de l'appli tant qu'il y en a un. */
export function brancherRetour() {
  const barre = document.querySelector('#onglets');
  if (barre && typeof MutationObserver !== 'undefined') {
    // les pages ouvertes par-dessus rendent le reste inerte ; la barre du bas du téléphone, elle, reste une sortie
    new MutationObserver(() => { if (barre.inert && document.body.classList.contains('tel') && !vu(document.querySelector('#feuille.f4'))) barre.inert = false; })
      .observe(barre, { attributes: true, attributeFilter: ['inert'] });
  }
  if (apple()) return;
  const pile = [], actif = () => document.querySelector('#h8-nav [aria-current="true"]')?.getAttribute('data-aller');
  let recule = false;
  const poser = () => { if (!(history.state && history.state.qg)) history.pushState({ qg: 1 }, ''); };
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element && e.target.closest('[data-aller]'), de = b && actif();
    if (!recule && de && de !== b.getAttribute('data-aller')) pile.push(de);
    if (e.isTrusted) poser();
  }, true);
  window.addEventListener('popstate', () => {
    const b = boutonRetour(), v = b ? null : pile.pop(), n = v && document.querySelector(`#h8-nav [data-aller="${v}"]`);
    recule = true; if (b) b.click(); else if (n) /** @type {HTMLElement} */ (n).click(); recule = false;
    if (b || n) setTimeout(() => { if (pile.length || boutonRetour()) poser(); }, 400);
  });
}
