// Lot 49-1 (étape 49, É-E5) : limite d'attente des écrans gardés. Serveur muet depuis 20 s = un bandeau en haut de la page, hors de
// son contenu, avec « Réessayer ». Rien n'est coupé, effacé ni relancé tout seul : la lecture continue, sa réponse tardive s'affiche
// par le chemin habituel de la page et le bandeau part. Les lectures relancées sont en « cache: 'no-store' » : sinon Chrome fait attendre
// la nouvelle derrière la même lecture muette.
(function (racine) {
  const MAX = 20000;
  const LENT = 'Le serveur met trop de temps à répondre.', ECHEC = 'La page n’a pas pu être lue.';
  /** @typedef {{ minuteur: any, vu: boolean, relancer: () => any, tant?: () => boolean }} Attente */
  /** @type {Set<Attente>} lectures dont on attend la réponse */
  const enCours = new Set();
  /** @type {any} */ let ronde = 0;
  const cacher = () => { clearInterval(ronde); const b = document.getElementById('attente-max'); if (b) b.remove(); };
  const lachee = (/** @type {Attente} */ x) => !!x.tant && !x.tant(); // ce qui l'attendait n'est plus à l'écran (fiche fermée…)
  const retirer = (/** @type {Attente} */ x) => { clearTimeout(x.minuteur); if (enCours.delete(x) && x.vu && ![...enCours].some((y) => y.vu)) cacher(); };
  /** @param {string} texte @param {() => any} relancer */
  function montrer(texte, relancer) {
    cacher();
    const b = document.createElement('div'), p = document.createElement('span'), r = document.createElement('button');
    b.id = 'attente-max'; b.setAttribute('role', 'alert');
    // téléphone : sous la barre du haut, pour ne jamais couvrir « Retour »
    b.style.cssText = `position:fixed;z-index:9000;top:calc(env(safe-area-inset-top, 0px) + ${innerWidth < 700 ? 72 : 8}px);left:50%;transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:calc(100vw - 16px);display:flex;align-items:center;gap:12px;padding:8px 8px 8px 16px;border-radius:14px;background:#fff;color:#1a1c21;box-shadow:0 4px 20px rgba(0,0,0,.25);font:600 16px/1.35 system-ui,sans-serif`;
    r.type = 'button';
    r.style.cssText = 'flex:none;width:auto;margin:0;min-height:44px;padding:0 16px;border:0;border-radius:10px;background:#0a5bd3;color:#fff;font:600 16px/1.2 system-ui,sans-serif;cursor:pointer';
    p.textContent = texte; r.textContent = 'Réessayer';
    r.addEventListener('click', (e) => { e.stopPropagation(); cacher(); relancer(); });
    b.append(p, r); document.body.append(b);
    new MutationObserver(() => { if (b.inert) b.inert = false; }).observe(b, { attributes: true, attributeFilter: ['inert'] }); // une page ouverte par-dessus rend le reste inerte
  }
  /** « Réessayer » : toutes les lectures muettes montrées repartent, une fois chacune ; les autres continuent. */
  function relancerVues() {
    const vues = [...enCours].filter((x) => x.vu), quoi = new Set(vues.filter((x) => !lachee(x)).map((x) => x.relancer));
    for (const x of vues) enCours.delete(x);
    for (const f of quoi) f();
  }
  /** Les lectures de la page ne comptent plus (vue quittée) ; elles ne sont pas coupées. Celles qui ont leur « tant » restent. */
  function oublier() { for (const x of [...enCours]) if (!x.tant) retirer(x); if (![...enCours].some((x) => x.vu)) cacher(); }
  /** Attend une réponse : bandeau après 20 s. @param {() => any} relancer @param {() => boolean} [tant] faux = plus personne ne l'attend
   * @returns {() => void} à appeler quand la réponse est là */
  function veiller(relancer, tant) {
    /** @type {Attente} */ const x = { minuteur: 0, vu: false, relancer, tant };
    x.minuteur = setTimeout(() => {
      if (lachee(x)) { enCours.delete(x); return; }
      x.vu = true; montrer(LENT, relancerVues);
      ronde = setInterval(() => { for (const y of [...enCours]) if (y.vu && lachee(y)) retirer(y); }, 500);
    }, MAX);
    enCours.add(x);
    return () => retirer(x);
  }
  /** Lecture d'une page simple (une seule à la fois) ; un échec (sauf session finie : erreur marquée 401) propose aussi « Réessayer ».
   * Rend la même promesse. @template T @param {Promise<T>} lecture @param {() => any} relancer @returns {Promise<T>} */
  function suivre(lecture, relancer) {
    oublier();
    const fin = veiller(relancer), x = [...enCours].pop();
    lecture.then(fin, (e) => { const attendue = !!x && enCours.has(x); fin(); if (attendue && !(e && e.status === 401)) montrer(ECHEC, relancer); });
    return lecture;
  }
  /** Lecture de fiche : attendue tant que sa fiche est ouverte (jamais une fiche préparée en fond) ; sinon undefined = lecture de la page.
   * @param {string} params @returns {(() => boolean) | undefined} */
  function deFiche(params) {
    const q = new URLSearchParams(params), id = q.get('id'), vue = String(q.get('vue'));
    if (!id || !['fiche8', 'fiche', 'attente', 'dossier'].includes(vue)) return undefined;
    const carte = vue === 'fiche8' ? document.querySelector('.h8-fiche') : null; // ordinateur : la fiche ouverte n'a pas d'identifiant
    return () => (carte ? carte.isConnected : [...document.querySelectorAll('body > section')].some((x) => { const d = /** @type {HTMLElement} */ (x).dataset; return d.id === id || d.dossier === id; }));
  }
  /** Lecture de l'accueil (jour.js › api) : « Réessayer » la relance, celui qui l'attend reçoit la première réponse arrivée.
   * @param {() => Promise<any>} faire @param {string} params @returns {Promise<any>} */
  function lire(faire, params) {
    const tant = deFiche(params), fins = /** @type {(() => void)[]} */ ([]); let essai = 0;
    return new Promise((ok, ko) => {
      const partir = () => {
        const moi = ++essai, fin = veiller(partir, tant), finir = () => { for (const f of fins) f(); }; // rendue : aucun essai n'est plus attendu
        fins.push(fin);
        faire().then((j) => { finir(); ok(j); }, (e) => { fin(); if (moi === essai || (e && e.status === 401)) { finir(); ko(e); } });
      };
      partir();
    });
  }
  /** @type {any} */ (racine).QGAttente = { veiller, suivre, lire, oublier, MAX };
})(typeof window !== 'undefined' ? window : globalThis);
