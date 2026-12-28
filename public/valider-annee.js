// Page « Valider l'année » (lots valider-ecran-1 et 3, valider-clic-2 ; écrans 2 et 3 de la maquette validée le 28/12/2026) : /valider-annee?e=<entité>&an=<année>.
// Dit ce qui empêche encore de valider, ou que l'année est validée. « Valider », après confirmation, envoie une seule demande ; seule la relecture fait dire « Validée ».
// Tout ce qui se montre vient d'une réponse (règles pures : public/valider-annee-regles.js ; route : api/_compta_valider.js). Refus, panne
// ou réponse illisible : une phrase, aucun nombre.
(function () {
  const R = window.ValiderAnnee, app = document.getElementById('app'), ATTENTE_MAX = 21000, ENVOI_MAX = 60000;
  const ici = R.adresse(location.search, new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })), suite = `e=${encodeURIComponent(ici.entite)}&an=${ici.an}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  /** v : réponse lue ; ouverte : « groupe|rang » de la raison dépliée */
  const S = { v: /** @type {any} */ (null), liste: /** @type {{ id: string, nom: string }[]} */ ([]), ouverte: '', menu: false, envoi: false, dit: '', doute: false };

  /** JSON lu en entier, ou null s'il est mal formé ; lève si la réponse s'arrête en route @param {Response} r */
  const lireJson = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return null; } };
  /** demande bornée (GET, ou POST avec un corps) : { statut, corps } ; lève une phrase si la réponse n'arrive pas */
  async function demander(url, corps = null) {
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), corps ? ENVOI_MAX : ATTENTE_MAX);
    try {
      const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: arret.signal, ...(corps ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) } : {}) });
      return { statut: r.status, corps: await lireJson(r) };
    } catch { throw new Error(arret.signal.aborted ? 'Le serveur met trop de temps à répondre.' : 'Le serveur ne répond pas.'); } finally { clearTimeout(minuteur); }
  }
  const SESSION = 'Reconnectez-vous à Mon QG, puis revenez ici.';
  const refus = (r) => (r.statut === 401 ? SESSION : (r.corps && typeof r.corps.message === 'string' && r.corps.message) || 'Le serveur ne répond pas comme prévu.');

  const nomIci = () => { const x = S.liste.find((y) => y.id.toLowerCase() === ici.entite); return x ? x.nom : ici.entite === R.LMNP ? 'Location meublée' : ici.entite; };
  function haut() {
    const nom = nomIci(), choix = S.liste.length > 1;
    const menu = S.menu ? `<nav class="menu" aria-label="Choisir l’entité">${S.liste.map((x) => `<a href="/valider-annee?e=${encodeURIComponent(x.id)}&an=${ici.an}"${x.id.toLowerCase() === ici.entite ? ' aria-current="page"' : ''}>${esc(x.nom)}</a>`).join('')}</nav>` : '';
    const dedans = `<span class="av" aria-hidden="true">${esc(R.initiales(nom))}</span><span><b>${esc(nom)}${choix ? ' ▾' : ''}</b><small>${ici.refus ? 'Valider l’année' : `Année ${ici.an}`}</small></span>`;
    const maison = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1A1C21" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg>';
    return `<div class="top"><h1>${choix ? `<button class="sel" data-a="menu" aria-expanded="${S.menu}">${dedans}</button>` : `<span class="sel">${dedans}</span>`}</h1><a class="rond" href="${esc(`/compta?e=${encodeURIComponent(ici.entite)}&o=0&an=${ici.an}`)}" aria-label="Accueil de la compta">${maison}</a>${menu}</div>`;
  }

  // ——— réponse lue
  function resumeH(v) {
    const valide = v.etat === 'valide', pret = v.etat === 'pret', l = v.lignes, p = l ? R.parts(l) : [];
    const barre = l ? `<div class="barre" aria-hidden="true">${p.map((x) => `<i class="${x.couleur}" style="flex:${x.nombre}"></i>`).join('')}</div><ul class="leg">${p.map((x) => `<li><i class="${x.couleur}" aria-hidden="true"></i>${esc(x.dit)}</li>`).join('')}</ul>` : '<p class="gris">Nombre de lignes non mesuré</p>';
    return `<section class="carte resume" tabindex="-1"><span class="tag ${valide || pret ? 'v' : 'o'}">${valide ? 'Validée' : pret ? 'Prêt à valider' : 'Brouillon'}</span>${valide ? `<p class="gris">le ${esc(R.jour(v.valide_le))}</p>` : l ? `<p class="n">${pret ? `${R.nombre(l.prouvees)} <small>ligne${l.prouvees > 1 ? 's' : ''} prouvée${l.prouvees > 1 ? 's' : ''} sur ${R.nombre(l.total)}</small>` : `${R.nombre(l.a_prouver)} <small>ligne${l.a_prouver > 1 ? 's' : ''} sans preuve</small>`}</p>` : ''}${barre}${valide ? dateH(v) : ''}</section>`;
  }
  const dateH = (v) => `<p class="gris">Journal calculé le ${esc(R.quand(v.maj))}${v.controle_le ? `<br>Contrôlé en entier le ${esc(R.quand(v.controle_le))}` : ''}</p>`;
  const titreH = (titre, dit, sous = '') => `<div class="groupe"><h2>${esc(titre)}</h2>${dit ? `<span>${esc(dit)}</span>` : ''}${sous ? `<p>${esc(sous)}</p>` : ''}</div>`;
  function raisonH(x, cle) {
    const ouverte = S.ouverte === cle, det = ouverte ? `<dl class="det">${[['Ce qui est contrôlé', x.exige], ['Ce qui est vu', x.vu], ['Où', `${x.ou}, ${x.champ}`]].map(([n, t]) => `<div><dt>${n}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>` : '';
    return `<button class="l" data-r="${cle}" aria-expanded="${ouverte}"><span><b>${esc(x.texte)}</b></span>${x.nombre === null ? '' : `<span class="nb">${R.nombre(x.nombre)}</span>`}<span class="c" aria-hidden="true">›</span></button>${det}`;
  }
  const groupeH = (g) => titreH(g.titre, g.points ? R.points(g) : 'rien', g.points ? g.sous : '') + (g.points ? `<section class="carte">${g.raisons.map((x, i) => raisonH(x, `${g.id}|${i}`)).join('')}</section>` : '');
  function papiersH(v) {
    const p = R.papiers(v);
    if (!p) return v.papiers_illisibles ? '<p class="dit">Papiers attendus de la validation : illisibles.</p>' : '';
    const motifs = p.motifs.length ? `<section class="carte">${p.motifs.map((m) => `<div class="l"><span><b>${esc(m.texte)}</b></span><span class="m">${m.nombre ? `${esc(m.nombre)}<small>${esc(m.montant)}</small>` : `<small>${esc(m.montant)}</small>`}</span></div>`).join('')}</section>` : '';
    const valide = v.etat === 'valide', dits = valide ? (p.tete || p.motifs.length ? [] : p.dits.slice(0, 1)) : p.dits;
    return `${titreH(valide ? 'Papier attendu au jour de la validation' : 'Papier attendu', p.tete)}${motifs}${dits.map((x) => `<p class="dit">${esc(x)}</p>`).join('')}`;
  }
  /** écran « prêt » : papiers, contrôles lus, effet du bouton */
  function pretH(v) {
    const p = R.papiers(v), c = R.choix(v), attendus = p.motifs.length > 0;
    const motifs = p.motifs.map((m) => `<div class="l"><span><b>${esc(m.texte)}</b><span class="gris">${m.nombre ? `${esc(m.nombre)}, pas prouvée${m.nombre.startsWith('1 ') ? '' : 's'}` : 'Pas prouvé'}</span></span><span class="m">${esc(m.montant)}</span></div>`).join('');
    const carte = attendus ? `<section class="carte attendu">${motifs}<p>Reste à prouver tant que la preuve manque.</p></section>` : '';
    const controles = v.controles.map((x) => `<li class="${x.juste ? 'ok' : 'so'}">${x.juste ? '<i aria-hidden="true">✓</i>' : ''}<span>${esc(x.texte)}</span></li>`).join('');
    return `${titreH('Papier attendu', p.tete)}${carte}${[...p.dits, c].filter(Boolean).map((x) => `<p class="dit">${esc(x)}</p>`).join('')}${titreH('Contrôlé par l’appli', '')}<ul class="carte controles">${controles}</ul>${titreH('Ce que fait « Valider »', '')}<section class="carte effet">${R.effet(ici.an).map((x) => `<p>${esc(x)}</p>`).join('')}</section>`;
  }
  const lienH = (v) => (R.lienGrandLivre(v, ici) ? `<section class="carte"><a class="l" href="/grand-livre?${esc(suite)}"><span><b>Voir le grand livre</b><span class="gris">${v.etat === 'pret' ? 'À relire avant de valider' : 'Tous les comptes, toutes les lignes'}</span></span><span class="c" aria-hidden="true">›</span></a></section>` : '');
  /** bouton actif seulement si la réponse porte le calcul à renvoyer ; dessous, la phrase de la maquette, l'attente ou le refus */
  const basH = (v) => `<div class="bas"><button data-a="valider"${R.demande(v, ici) ? '' : ' disabled'}>Valider ${ici.an}</button><p role="${S.dit ? 'alert' : 'status'}" tabindex="-1">${esc(S.dit || R.sousBouton(v, ici))}</p></div>`;
  const groupesH = (v) => (R.perime(v) ? v.groupes.filter((g) => g.id === 'appli') : v.groupes).map(groupeH).join('');
  function dessiner() {
    const v = S.v, valide = v.etat === 'valide';
    app.innerHTML = `<main class="page${valide ? ' valide' : ''}"><div id="haut">${haut()}</div>${resumeH(v)}${valide && S.dit ? `<p class="alerte" role="alert">${esc(S.dit)}</p>` : ''}${v.etat === 'pret' ? pretH(v) : `<div id="groupes">${groupesH(v)}</div>${papiersH(v)}`}<div class="fin">${lienH(v)}${valide ? '' : dateH(v)}</div></main>${valide ? '' : basH(v)}`;
  }
  /** aucun nombre : la phrase, et de quoi réessayer si cela peut servir ; suivre : le focus y va (il était sur un bouton disparu) */
  function dire(phrase, reessayer = true, suivre = false) {
    S.v = null;
    app.innerHTML = `<main class="page"><div id="haut">${haut()}</div><div class="attente" role="alert" tabindex="-1"><p>${esc(phrase)}</p>${phrase === SESSION ? '<p><a href="/">Ouvrir Mon QG</a></p>' : reessayer ? '<button class="noir" data-a="encore">Réessayer</button>' : ''}</div></main>`;
    if (suivre) /** @type {any} */ (document.querySelector('.attente')).focus();
  }
  const suivreResume = () => /** @type {any} */ (document.querySelector('.bas button:not([disabled])') || document.querySelector('.resume')).focus({ preventScroll: true });

  async function charger(suivre = false) {
    S.ouverte = ''; S.dit = S.doute ? R.DOUTE : ''; // une demande perdue peut encore s'enregistrer : le doute reste dit jusqu'au clic suivant
    app.innerHTML = `<main class="page"><div id="haut">${haut()}</div><p class="attente" role="status">Chargement…</p></main>`;
    if (ici.refus) return dire(ici.refus, false);
    try {
      const r = await demander(R.route(ici));
      if (r.statut !== 200) return dire(refus(r), r.statut !== 400, suivre);
      S.v = R.lire(r.corps, ici);
      if (!S.v) return dire('La réponse est illisible.', true, suivre);
      if (S.v.etat === 'valide') { S.dit = ''; S.doute = false; }
      dessiner(); return suivre ? suivreResume() : undefined;
    } catch (e) { return dire(/** @type {any} */ (e).message, true, suivre); }
  }
  /** clic sur « Valider » : confirmation, une seule demande, puis relecture ; elle seule fait dire « Validée ». Jamais renvoyée sans un nouveau clic */
  async function valider() {
    const demande = R.demande(S.v, ici);
    if (S.envoi || !demande) return;
    S.envoi = true;
    if (!confirm(`Valider ${ici.an} ? C’est définitif : les écritures de ${ici.an} ne changeront plus.`)) { S.envoi = false; return; }
    S.dit = ''; S.doute = false; /** @type {any} */ (document.querySelector('.bas button')).disabled = true;
    const ligne = /** @type {any} */ (document.querySelector('.bas p')); ligne.setAttribute('role', 'status'); ligne.textContent = 'Validation en cours…'; ligne.focus();
    /** @type {any} */ let r = null; try { r = await demander('/api/home?op=valider-annee', demande); } catch { /* réponse perdue : la relecture décide */ }
    try {
      if (r && r.statut === 401) return dire(SESSION, true, true);
      const phrase = R.apresClic(r), l = await demander(R.route(ici)).catch((e) => ({ statut: 0, corps: { message: e.message } })), v = l.statut === 200 ? R.lire(l.corps, ici) : null;
      S.doute = phrase === R.DOUTE && !(v && v.etat === 'valide');
      if (!v) return dire(l.statut === 401 ? SESSION : `${phrase === R.DOUTE || l.statut === 200 || !l.statut ? `${phrase} ` : ''}${l.statut === 200 ? 'La réponse est illisible.' : refus(l)}`, true, true);
      S.envoi = false; S.v = v; S.ouverte = ''; S.dit = v.etat !== 'valide' || R.autreCalcul(r) ? phrase : ''; dessiner(); suivreResume(); if (v.etat === 'valide') window.scrollTo(0, 0);
    } finally { S.envoi = false; }
  }
  const redessinerHaut = () => { const e = document.getElementById('haut'); if (e) e.innerHTML = haut(); };
  /** noms des entités : à part ; non lus = l'écran s'affiche quand même, sans choix d'entité */
  async function lireListe() {
    try { const r = await demander('/api/compta-etat?s=liste'); if (r.statut === 200) { S.liste = R.entites(r.corps); redessinerHaut(); } } catch { /* nom par défaut gardé */ }
  }

  app.addEventListener('click', (ev) => {
    const b = /** @type {any} */ (ev.target).closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.a === 'menu') { S.menu = !S.menu; redessinerHaut(); /** @type {any} */ (document.querySelector('.sel')).focus(); }
    else if (d.a === 'encore') charger(true);
    else if (d.a === 'valider') valider();
    else if (d.r) {
      S.ouverte = S.ouverte === d.r ? '' : d.r;
      /** @type {any} */ (document.getElementById('groupes')).innerHTML = groupesH(S.v);
      /** @type {any} */ (document.querySelector(`[data-r="${d.r}"]`)).focus({ preventScroll: true });
    }
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && S.menu) { S.menu = false; redessinerHaut(); } });
  charger(); lireListe();
})();
