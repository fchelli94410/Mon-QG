// Mon QG — C165 (utilisateur, 16/12 : « quand je déplace les cartes… ce n'est pas fluide comme dans Trello… ça saute un peu ») : les
// mouvements des cartes, communs à l'ordinateur (huit-glisser.js, huit.js) et au téléphone (jours-tel.js). Technique « FLIP » : on lit
// toutes les places, on change la liste, on relit toutes les places, puis chaque carte glisse de l'ancienne à la nouvelle (animation
// confiée à la carte graphique : jamais une lecture de page par carte). Rien ne bouge si l'appareil demande moins d'animations.
export const ECARTER_MS = 200, COURBE = 'cubic-bezier(0.2, 0, 0, 1)'; // C135 : réglages de Trello
export const sobre = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('reduit');
const PASSAGERES = ['choisie', 'posee', 'h8-vol', 'trou']; // classes d'un geste en cours : elles ne changent pas la carte
const cle = (x) => x.dataset.id || x;
/** Taille à l'écran d'une liste réduite (vue d'ensemble du téléphone) : 1, ou 0,6. @param {HTMLElement} l */
const echelle = (l) => (l.offsetWidth && l.getBoundingClientRect().width / l.offsetWidth) || 1;

/** Ce qu'il reste à parcourir à une carte qui glisse (px à l'écran) ; 0 si elle est à sa place. */
export function decalage(x) {
  const g = x._glisse; if (!g || g.a.playState !== 'running') return 0;
  const p = g.a.effect.getComputedTiming().progress; return p == null ? 0 : g.d * (1 - p);
}
/** La carte au-dessus de laquelle poser à la hauteur y (null = en fin de liste) ; places sans l'animation en cours. */
export const carteSous = (cartes, y) => cartes.find((x) => { const r = x.getBoundingClientRect(); return y < r.top - decalage(x) + r.height / 2; }) || null;

/** Change une ou plusieurs listes : les cartes qui changent de place y glissent en 0,2 s. @param {any[]} listes @param {() => void} changer */
export function ecarter(listes, changer) {
  if (sobre() || !Element.prototype.animate) { changer(); return; }
  const l = [...new Set(listes)].filter(Boolean), avant = new Map(), bouge = [];
  for (const ul of l) for (const x of ul.children) if (!x.hidden) avant.set(cle(x), x.getBoundingClientRect().top);
  changer();
  for (const ul of l) for (const x of ul.children) if (x._glisse) { x._glisse.a.cancel(); x._glisse = null; }
  for (const ul of l) {
    const k = echelle(ul);
    for (const x of ul.children) {
      const h = avant.get(cle(x)); if (h === undefined || x.hidden || x.matches('.trou, .h8-place, .h8-vol')) continue;
      const d = h - x.getBoundingClientRect().top; if (Math.abs(d) >= 1) bouge.push([x, d, k]);
    }
  }
  for (const [x, d, k] of bouge) x._glisse = { d, a: x.animate([{ transform: `translateY(${d / k}px)` }, { transform: 'none' }], { duration: ECARTER_MS, easing: COURBE }) };
}

/** Une carte sans ce qui n'est que passager : deux cartes au même texte sont la même carte à l'écran. */
function signature(li) { const c = li.cloneNode(true); c.removeAttribute('style'); c.classList.remove(...PASSAGERES); return c.outerHTML; }
/**
 * La liste à l'écran prend le contenu de la liste neuve sans être refaite : une carte inchangée reste la même, son défilement aussi ;
 * ce qui change de place glisse. Rend vrai si quelque chose a changé. @param {any} ul @param {any} neuve
 */
export function accorderListe(ul, neuve) {
  const la = new Map([...ul.children].map((x) => [signature(x), x]));
  const suite = [...neuve.children].map((n) => { const s = signature(n), v = la.get(s); if (v) la.delete(s); return v || n; });
  if (suite.length === ul.children.length && suite.every((x, i) => x === ul.children[i])) return false;
  ecarter([ul], () => ul.replaceChildren(...suite));
  return true;
}
