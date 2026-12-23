// Écran « Écarts constatés » (lot EC-2 ; maquette validée le 23/12/2026) : /ecarts-constates?e=<entité>&an=<année>, tous deux facultatifs.
// Un écart à la fois : valider malgré l'écart, pas un écart ou plus tard ; tout choix se voit et s'annule dans la liste.
// Règles pures : public/ecarts-constates-regles.js ; route : api/_compta_ecarts.js. Après chaque envoi, quelle que soit la réponse, la
// liste est relue : l'écran montre l'état du serveur et ne dit « enregistré » que si la liste relue porte ce choix.
(function () {
  const R = window.EcartsConstates, app = document.getElementById('app'), adresse = new URLSearchParams(location.search), voulue = adresse.get('e') || '', an = adresse.get('an') || '';
  const API = '/api/home?op=ecarts-constates', VERROU = 600, ATTENTE_MAX = 21000;
  const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const svg = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = { retour: '<path d="M15 5l-7 7 7 7"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>' };

  /** vue : dernière liste lue ; ecran : ecart, liste ou fin ; id : écart affiché ; dernier : choix que le bandeau propose d'annuler */
  const S = { vue: /** @type {any} */ (null), ecran: 'ecart', id: '', entite: voulue, passees: new Set(), dernier: /** @type {any} */ (null), confirme: '', message: /** @type {any} */ (null) };
  let verrou = 0, lecture = 0, lisant = false, aRelire = false, nouveau = true, envoi = /** @type {any} */ (null);
  const file = () => R.file(S.vue, S.passees, S.entite);
  const affiche = () => file().find((x) => x.ligne.id === S.id) || null;
  const papiers = () => R.retour(voulue, an);

  // ——— lecture
  /** une lecture : { vue }, { login } ou { panne } */
  async function une() {
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), ATTENTE_MAX);
    try {
      const r = await fetch(API, { credentials: 'same-origin', cache: 'no-store', signal: arret.signal }), j = await r.json().catch(() => null);
      if (arret.signal.aborted) throw new Error('coupée');
      if (r.status === 401) return { login: true };
      if (!r.ok) return { panne: (j && typeof j.message === 'string' && j.message) || `le serveur a répondu ${r.status}.` };
      const vue = R.lire(j);
      return vue ? { vue } : { panne: 'la réponse est illisible.' };
    } catch { return { panne: arret.signal.aborted ? 'le serveur met trop de temps à répondre.' : 'pas de réponse du serveur.' }; } finally { clearTimeout(minuteur); }
  }
  /** lit la liste, et la relit si la réponse d'un envoi est arrivée pendant ce temps ; null = une lecture plus récente est partie */
  async function lire() {
    const moi = ++lecture;
    lisant = true;
    for (;;) {
      aRelire = false;
      const r = await une();
      if (moi !== lecture) return null;
      if (r.vue && aRelire) continue;
      lisant = false;
      return r;
    }
  }
  /** lit puis laisse la suite à `apres` ; en panne : le dit, et « Réessayer » reprend au même point */
  async function lirePuis(/** @type {() => any} */ apres) {
    const r = await lire();
    if (!r) return undefined;
    if (r.vue) { S.vue = r.vue; S.entite = R.entite(S.vue, S.entite); return apres(); }
    const suite = envoi ? '<p>Votre choix sera contrôlé dès que la liste sera lue.</p>' : '';
    app.innerHTML = r.login ? `<div class="attente" role="alert"><p>Reconnectez-vous à <a href="/">Mon QG</a>, puis revenez ici.</p>${suite}</div>`
      : `<div class="attente" role="alert"><p>La liste n’a pas pu être lue : ${esc(r.panne)}</p>${suite}<button class="b oui">Réessayer</button><p><a href="${esc(papiers())}">Retour aux papiers</a></p></div>`;
    const b = app.querySelector('button');
    if (b) { b.addEventListener('click', () => { attendre(); lirePuis(apres); }, { once: true }); b.focus(); }
    return undefined;
  }
  const attendre = () => { app.innerHTML = '<p class="attente" role="status">Chargement…</p>'; };

  // ——— passages d'un écran à l'autre
  function aller(ecran) { S.ecran = ecran; S.confirme = ''; nouveau = true; verrou = Date.now() + VERROU; dessiner(); const t = app.querySelector('.titre'); if (t instanceof HTMLElement) t.focus({ preventScroll: true }); }
  /** l'écart demandé s'il reste à choisir, sinon le premier qui reste, sinon la fin */
  function montrer(id = '') {
    if (!S.vue.lignes) return aller('fin');
    const f = file(), x = f.find((y) => y.ligne.id === id) || f[0];
    S.id = x ? x.ligne.id : '';
    return aller(x ? 'ecart' : 'fin');
  }
  const effacer = () => { S.message = null; S.dernier = null; };
  function plusTard() { effacer(); S.passees.add(S.id); if (file().length) return montrer(); attendre(); return lirePuis(() => montrer()); }
  function ouvrirListe() { effacer(); attendre(); return lirePuis(() => aller('liste')); }
  function reculer() { if (S.ecran === 'liste') { S.message = null; return montrer(S.id); } location.href = papiers(); return undefined; }
  function filtrer(/** @type {string} */ e) { effacer(); S.entite = e; montrer(); }

  // ——— envoi : un seul à la fois ; x : { corps, libelle, but, recu }
  async function envoyer(/** @type {any} */ corps, /** @type {string} */ libelle) {
    if (envoi) return;
    lecture++; lisant = false; effacer(); // une lecture partie avant l'envoi est ignorée
    const x = envoi = { corps, libelle, but: S.ecran, recu: /** @type {any} */ (null) };
    dessiner();
    let fini = () => {};
    const attente = new Promise((ok) => { fini = () => ok(null); }), minuteur = setTimeout(fini, ATTENTE_MAX);
    poster(x).then(() => { clearTimeout(minuteur); fini(); if (envoi !== x) tardive(x); else if (lisant) aRelire = true; });
    await attente;
    lirePuis(() => conclure(x));
  }
  async function poster(/** @type {any} */ x) {
    try {
      const r = await fetch(API, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x.corps) }), j = await r.json().catch(() => null);
      if (j && typeof j.ok === 'boolean') x.recu = { statut: r.status, code: typeof j.code === 'string' ? j.code : '' };
    } catch { /* connexion coupée : l'envoi peut encore aboutir */ }
  }
  /** réponse arrivée après coup : son message ne vaut plus (connexion coupée : il vaut encore), la liste est relue ; l'écran du moment reste */
  function tardive(/** @type {any} */ x) {
    if (x.recu && S.message && S.message.de === x) S.message = null;
    if (lisant || envoi) { aRelire = true; return; }
    const id = S.id, avant = S.ecran === 'ecart' && affiche();
    lirePuis(() => {
      if (S.message && S.message.de === x && R.porte(S.vue, x.corps)) S.message = null;
      if (S.ecran === 'liste') return aller('liste');
      const y = affiche();
      if (avant && S.id === id && !(y && y.empreinte === avant.empreinte)) S.message = { titre: 'La liste a changé', texte: (R.choixDe(S.vue, id) || { a_revoir: true }).a_revoir === false ? 'Un choix est enregistré pour cet écart.' : 'Voici l’état actuel.', id, libelle: avant.ligne.libelle };
      return montrer(S.id);
    });
  }
  /** la liste vient d'être relue : c'est elle qui dit si l'envoi est passé */
  function conclure(/** @type {any} */ x) {
    const b = R.bilan(S.vue, x.corps, x.recu), id = x.corps.id;
    envoi = null;
    if (b.fait && !x.corps.annuler) { S.dernier = { id, le: R.choixDe(S.vue, id).le, titre: x.corps.choix === 'valide' ? 'Validé' : 'Pas un écart', libelle: x.libelle }; return montrer(); }
    S.message = { titre: b.titre, texte: b.texte, id, libelle: x.libelle, de: x.recu ? null : x };
    return x.but === 'liste' ? aller('liste') : montrer(id);
  }
  function annuler(/** @type {string} */ id, /** @type {string} */ libelle) { const c = R.choixDe(S.vue, id); if (c) envoyer(R.corpsAnnuler(id, c), libelle); }

  // ——— dessin
  const menu = () => `<nav class="menu" aria-label="Compta"><a href="/compta">‹ Toutes les entités</a><a href="${esc(papiers())}" class="on">Papiers</a><a href="/reglages-compta">Réglages</a></nav>`;
  function haut() {
    const carte = S.ecran === 'ecart', n = R.lignesDe(S.vue, S.entite).length, fait = n - file().length;
    return `<div class="haut"><button class="rond" data-a="retour" aria-label="Retour">${svg(IC.retour)}</button><h1${carte ? '' : ' class="titre" tabindex="-1"'}>${S.ecran === 'liste' ? 'Choix enregistrés' : 'Écarts constatés'}</h1><span class="compte">${carte ? `${fait + 1} / ${n}` : ''}</span></div>${carte ? `<div class="barre"><i style="width:${(100 * fait) / n}%"></i></div>` : ''}${S.ecran === 'liste' ? '' : filtre()}`;
  }
  function filtre() {
    const l = R.entites(S.vue), connue = !S.entite || l.includes(S.entite);
    if (!l.length || (l.length < 2 && connue)) return '';
    return `<label class="filtre">Entité<select data-a="filtre">${connue ? '' : '<option value="" selected disabled>Autre entité</option>'}<option value="">Toutes</option>${l.map((e) => `<option value="${esc(e)}"${e === S.entite ? ' selected' : ''}>${esc(e)}</option>`).join('')}</select></label>`;
  }
  /** un message sur un autre écart que celui affiché le nomme toujours */
  const messageHtml = () => (S.message ? `<div class="alerte" role="alert"><b>${esc(S.message.titre)}</b>${S.ecran === 'ecart' && S.id === S.message.id ? '' : `<span class="visee">${esc(S.message.libelle)}</span>`}${esc(S.message.texte)}</div>` : '');
  const note = (t) => `<div class="note">${svg(IC.info)}<span>${esc(t)}</span></div>`;
  const rangs = (/** @type {string[][]} */ l, bloc = false) => `<ul class="lignes">${l.map(([a, b]) => `<li${bloc || b.length > 24 ? ' class="bloc"' : ''}><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join('')}</ul>`;
  /** « Annuler » n'est proposé que si le serveur porte encore ce choix */
  function bandeau() { const d = S.dernier, c = d && R.choixDe(S.vue, d.id); return c && c.le === d.le ? `<div class="ann" role="status"><div><span>${esc(d.titre)}</span><em>${esc(d.libelle)}</em></div><button data-a="reprendre">Annuler</button></div>` : ''; }
  const lien = () => { const n = R.nombreChoix(S.vue); return n ? `<div class="liens"><button class="lien" data-a="liste">Choix enregistrés (${n})</button></div>` : ''; };

  function ecranEcart() {
    const x = /** @type {any} */ (affiche()), l = x.ligne, m = R.montant(l), s = R.savoir(l), non = R.permis(x, 'pas-un-ecart'), ill = R.illisibles(S.vue);
    return `<div class="q">${messageHtml()}${R.dejaDit(x) ? `<div class="alerte"><b>Cet écart a changé depuis votre choix</b>${esc(R.dejaDit(x))}</div>` : ''}
      <div class="carte"><div class="n">${esc(l.libelle)}</div>${l.montant === null ? '' : '<p>Montant concerné</p>'}<div class="v${m.length > 12 || l.montant === null ? ' long' : ''}">${esc(m)}</div><p>${esc(R.sous(l))}</p></div>
      <section>${rangs(R.rangs(l))}</section>
      <section><h2 class="titre" tabindex="-1">${R.titre(l)}</h2>${note(R.phrase(l, S.vue.majorations))}</section>
      ${s.length ? `<section><p class="st">À savoir</p>${rangs(s, true)}</section>` : ''}${ill ? `<p class="gris">${esc(ill)}</p>` : ''}</div>
      <div class="bas">${bandeau()}${R.permis(x, 'valide') ? `<button class="b oui" data-a="valide">${R.mot(l)}</button>` : ''}<div class="duo">${non ? '<button class="b" data-a="pas-un-ecart">Pas un écart</button>' : ''}<button class="b" data-a="tard">Plus tard</button></div>${lien()}</div>`;
  }
  function ecranFin() {
    const f = S.vue.lignes ? R.fin(S.vue, S.passees, S.entite) : { titre: 'Liste indisponible', textes: [R.etat(S.vue.code)], tard: 0, ailleurs: 0 };
    return `<div class="fin">${messageHtml()}<h2>${esc(f.titre)}</h2>${f.textes.map((t) => `<p>${esc(t)}</p>`).join('')}</div>
      <div class="bas">${bandeau()}<button class="b oui" data-a="quitter">Retour aux papiers</button>${S.vue.lignes ? '' : '<button class="b" data-a="relire">Réessayer</button>'}${f.tard ? `<button class="b" data-a="revoir">Revoir ${f.tard > 1 ? `les ${f.tard} écarts` : 'l’écart'}</button>` : ''}${f.ailleurs ? '<button class="b" data-a="toutes">Voir les autres entités</button>' : ''}${lien()}</div>`;
  }
  function ecranListe() {
    const g = R.groupes(S.vue, aujourdhui());
    const ligne = (/** @type {any} */ l) => { const sur = S.confirme === l.id; return `<div class="o"><div><b>${esc(l.nom)}</b><small>${esc(l.sous)}</small>${[l.reste, l.note].filter(Boolean).map((t) => `<small class="a">${esc(t)}</small>`).join('')}</div><button data-a="annuler" data-id="${esc(l.id)}"${sur ? ' class="sur"' : ''} aria-label="${sur ? 'Confirmer l’annulation' : 'Annuler'} : ${esc(l.nom)}">${sur ? 'Confirmer' : 'Annuler'}</button></div>`; };
    return `<div class="q">${messageHtml()}${S.vue.lignes ? '' : `<div class="alerte">${esc(R.etat(S.vue.code))}</div>`}${g.map((x) => `<section class="groupe"><h2 class="st" style="font-size:16px">${x.titre} (${x.lignes.length})</h2>${x.lignes.map(ligne).join('')}</section>`).join('')}
      ${g.length ? note('Aucun chiffre n’est modifié : les cases concernées restent à prouver. Les écarts peuvent se recouvrir : pas de total en euros.') : S.vue.code === 'choix-illisibles' ? '' : '<p class="gris">Aucun choix enregistré.</p>'}</div>
      <div class="bas"><button class="b oui" data-a="retour">Retour aux écarts</button></div>`;
  }
  function dessiner() {
    const zone = app.querySelector('.q'), ou = zone && !nouveau ? zone.scrollTop : 0, actif = document.activeElement instanceof HTMLElement ? document.activeElement.dataset : {}, garde = nouveau ? null : { a: actif.a, id: actif.id };
    nouveau = false;
    app.innerHTML = `<div class="ecran">${menu()}<main class="panneau"${envoi ? ' aria-busy="true"' : ''}>${haut()}${S.ecran === 'ecart' ? ecranEcart() : S.ecran === 'liste' ? ecranListe() : ecranFin()}</main></div>`;
    const q = app.querySelector('.q');
    if (ou && q) q.scrollTop = ou;
    if (envoi) app.querySelectorAll('button,select').forEach((b) => { /** @type {any} */ (b).disabled = true; });
    else if (garde && garde.a) { const b = [...app.querySelectorAll('[data-a]')].find((x) => x instanceof HTMLElement && x.dataset.a === garde.a && x.dataset.id === garde.id); if (b instanceof HTMLElement) b.focus({ preventScroll: true }); }
  }

  // ——— gestes
  function faire(/** @type {HTMLElement} */ b) {
    const a = b.dataset.a, id = b.dataset.id || '';
    if (Date.now() < verrou || envoi) return undefined;
    if (a === 'annuler') {
      if (S.confirme !== id) { S.confirme = id; verrou = Date.now() + VERROU; return dessiner(); }
      S.confirme = '';
      const l = R.groupes(S.vue, aujourdhui()).flatMap((g) => g.lignes).find((x) => x.id === id);
      return annuler(id, l ? l.nom : '');
    }
    if (a === 'retour') return reculer();
    if (a === 'quitter') { location.href = papiers(); return undefined; }
    if (a === 'tard') return plusTard();
    if (a === 'liste') return ouvrirListe();
    if (a === 'relire') { attendre(); return lirePuis(() => montrer()); }
    if (a === 'revoir') { effacer(); S.passees = new Set(); return montrer(); }
    if (a === 'toutes') return filtrer('');
    if (a === 'reprendre') return annuler(S.dernier.id, S.dernier.libelle);
    if (a === 'valide' || a === 'pas-un-ecart') { const x = /** @type {any} */ (affiche()); return envoyer(R.corpsChoix(x, a), x.ligne.libelle); }
    return undefined;
  }
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('button[data-a]') : null;
    if (b instanceof HTMLElement) { if (S.confirme && b.dataset.id !== S.confirme) { S.confirme = ''; if (b.dataset.a === 'annuler') return faire(b); } return faire(b); }
    if (S.confirme) { S.confirme = ''; dessiner(); } // un appui ailleurs désarme
    return undefined;
  });
  document.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }); // touche tenue : un seul appui
  document.addEventListener('change', (e) => { if (e.target instanceof HTMLSelectElement && !envoi) filtrer(e.target.value); });
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  lirePuis(() => montrer());
})();
