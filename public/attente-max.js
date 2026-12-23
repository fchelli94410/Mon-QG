// Lot 49-1 (étape 49, É-E5) : limite d'attente des écrans gardés. Serveur muet depuis 20 s = un bandeau en haut de la page, hors de
// son contenu, avec « Réessayer ». Rien n'est coupé, effacé ni relancé tout seul : la lecture continue, sa réponse tardive s'affiche
// par le chemin habituel de la page et le bandeau part. Les lectures relancées sont en « cache: 'no-store' » : sinon Chrome fait attendre
// la nouvelle derrière la même lecture muette.
(function (racine) {
  const MAX = 20000;
  const LENT = 'Le serveur met trop de temps à répondre.', ECHEC = 'La page n’a pas pu être lue.';
  /** @type {Set<{ minuteur: any, vu: boolean }>} lectures dont on attend la réponse */
  const enCours = new Set();
  const cacher = () => { const b = document.getElementById('attente-max'); if (b) b.remove(); };
  /** @param {string} texte @param {() => any} relancer */
  function montrer(texte, relancer) {
    cacher();
    const b = document.createElement('div'), p = document.createElement('span'), r = document.createElement('button');
    b.id = 'attente-max'; b.setAttribute('role', 'alert');
    b.style.cssText = 'position:fixed;z-index:70;top:calc(env(safe-area-inset-top, 0px) + 8px);left:50%;transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:calc(100vw - 16px);display:flex;align-items:center;gap:12px;padding:8px 8px 8px 16px;border-radius:14px;background:#fff;color:#1a1c21;box-shadow:0 4px 20px rgba(0,0,0,.25);font:600 16px/1.35 system-ui,sans-serif';
    r.type = 'button';
    r.style.cssText = 'flex:none;width:auto;margin:0;min-height:44px;padding:0 16px;border:0;border-radius:10px;background:#0a5bd3;color:#fff;font:600 16px/1.2 system-ui,sans-serif;cursor:pointer';
    p.textContent = texte; r.textContent = 'Réessayer';
    r.addEventListener('click', () => { oublier(); relancer(); });
    b.append(p, r); document.body.append(b);
  }
  /** Les lectures en cours ne comptent plus (vue quittée, « Réessayer ») ; elles ne sont pas coupées. */
  function oublier() { for (const x of enCours) clearTimeout(x.minuteur); enCours.clear(); cacher(); }
  /** Attend une réponse : bandeau après 20 s. @param {() => any} relancer @returns {() => void} à appeler quand la réponse est là */
  function veiller(relancer) {
    const x = { minuteur: /** @type {any} */ (0), vu: false };
    x.minuteur = setTimeout(() => { x.vu = true; montrer(LENT, relancer); }, MAX);
    enCours.add(x);
    return () => { clearTimeout(x.minuteur); if (enCours.delete(x) && x.vu && ![...enCours].some((y) => y.vu)) cacher(); };
  }
  /** Lecture d'une page simple ; un échec (sauf session finie : erreur marquée 401) propose aussi « Réessayer ». Rend la même promesse.
   * @template T @param {Promise<T>} lecture @param {() => any} relancer @returns {Promise<T>} */
  function suivre(lecture, relancer) {
    const fin = veiller(relancer), x = [...enCours].pop();
    lecture.then(fin, (e) => { const attendue = !!x && enCours.has(x); fin(); if (attendue && !(e && e.status === 401)) montrer(ECHEC, relancer); });
    return lecture;
  }
  /** @type {any} */ (racine).QGAttente = { veiller, suivre, oublier, MAX };
})(typeof window !== 'undefined' ? window : globalThis);
