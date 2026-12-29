// Page « Grand livre » (lot grand-livre-page-2 ; écran 4 de la maquette validée le 28/12/2026) : /grand-livre?e=<entité>&an=<année>.
// Lecture seule. Une lecture du grand livre par visite ; tout ce qui se montre vient de cette réponse (règles pures : public/grand-livre-regles.js ;
// route : api/_compta_grand_livre.js). Refus, panne ou réponse illisible : une phrase, aucun montant, jamais l'année d'avant.
(function () {
  const R = window.GrandLivre, app = document.getElementById('app'), ATTENTE_MAX = 21000;
  const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const ici = R.adresse(location.search, aujourdhui()), RETOUR = `/compta?e=${encodeURIComponent(ici.entite)}&o=0&an=${ici.an}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  /** g : grand livre lu ; ouverts : comptes dépliés, avec le nombre de lignes dessinées ; ligne : « compte|rang » dépliée */
  const S = { g: /** @type {any} */ (null), index: new Map(), liste: /** @type {{ id: string, nom: string }[]} */ ([]), q: '', sansPreuve: false, ouverts: new Map(), ligne: '', menu: false, message: '' };

  /** JSON lu en entier, ou null s'il est mal formé ; lève si la réponse s'arrête en route @param {Response} r */
  const lireJson = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return null; } };
  /** GET borné : { statut, corps } ; lève une phrase si la réponse n'arrive pas */
  async function demander(url, corps) {
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), ATTENTE_MAX);
    try {
      const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: arret.signal });
      return { statut: r.status, corps: r.ok ? await corps(r) : await lireJson(r) };
    } catch { throw new Error(arret.signal.aborted ? 'Le serveur met trop de temps à répondre.' : 'Le serveur ne répond pas.'); } finally { clearTimeout(minuteur); }
  }
  const SESSION = 'Reconnectez-vous à Mon QG, puis revenez ici.';
  const refus = (r) => (r.statut === 401 ? SESSION : (r.corps && typeof r.corps.message === 'string' && r.corps.message) || 'Le serveur ne répond pas comme prévu.');

  const nomIci = () => { const x = S.liste.find((y) => y.id.toLowerCase() === ici.entite); return x ? x.nom : ici.entite === R.LMNP ? 'Location meublée' : ici.entite; };
  function haut() {
    const nom = nomIci(), choix = S.liste.length > 1;
    const menu = S.menu ? `<nav class="menu" aria-label="Choisir l’entité">${S.liste.map((x) => `<a href="/grand-livre?e=${encodeURIComponent(x.id)}&an=${ici.an}"${x.id.toLowerCase() === ici.entite ? ' aria-current="page"' : ''}>${esc(x.nom)}</a>`).join('')}</nav>` : '';
    const dedans = `<span class="av" aria-hidden="true">${esc(R.initiales(nom))}</span><span><b>${esc(nom)}${choix ? ' ▾' : ''}</b><small>Grand livre${ici.refus ? '' : ` ${ici.an}`}</small></span>`;
    return `<div class="top"><h1>${choix ? `<button class="sel" data-a="menu" aria-expanded="${S.menu}">${dedans}</button>` : `<span class="sel">${dedans}</span>`}</h1><a class="rond" href="${esc(RETOUR)}" aria-label="Retour à la compta"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1A1C21" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>${menu}</div>`;
  }

  // ——— grand livre lu
  function ligneH(c, l, cle) {
    const m = R.mouvement(l), t = R.solde(l.solde), e = R.etat(l), ouverte = S.ligne === cle;
    const det = ouverte ? `<dl class="det">${R.detail(S.g, S.index, c, l, ici.entite).map(([n, v]) => `<div><dt>${esc(n)}</dt><dd>${v.map((x) => (x.lien ? `<a href="${esc(x.lien)}" target="_blank" rel="noopener">${esc(x.texte)}</a>` : `<span>${esc(x)}</span>`)).join('')}</dd></div>`).join('')}</dl>` : '';
    return `<button class="l" data-l="${esc(cle)}" aria-expanded="${ouverte}"><span><b>${esc(l.libelle.trim() || 'sans libellé')}</b><span class="gris">${esc(R.jour(l.date))}${e ? ` · <span class="tag ${e === 'sans preuve' ? 'o' : 'g'}">${esc(e)}</span>` : ''}</span></span>`
      + `<span class="m">${esc(m.montant)}${m.sens ? `<small>${esc(m.sens)}</small>` : ''}<small>total ${esc(t.montant)} ${esc(t.sens)}</small></span></button>${det}`;
  }
  function compteH({ compte: c, lignes }) {
    const max = S.ouverts.get(c.compte) || 0, s = R.solde(c.solde), rangs = max ? new Map(c.lignes.map((l, i) => [l, i])) : null;
    const suite = max && lignes.length > max ? `<button class="lien" data-suite="${esc(c.compte)}">Voir les suivantes (${lignes.length - max})</button>` : '';
    return `<button class="l" data-c="${esc(c.compte)}" aria-expanded="${!!max}"><span><b>${esc(c.compte)} · ${esc(R.intitule(c))}</b><span class="gris">${esc(R.sousCompte(c, lignes.length))}</span></span><span class="m">${esc(s.montant)}<small>${esc(s.sens)}</small></span></button>`
      + `${max ? lignes.slice(0, max).map((l) => ligneH(c, l, `${c.compte}|${/** @type {any} */ (rangs).get(l)}`)).join('') : ''}${suite}`;
  }
  /** un compte ouvert a sa carte ; les comptes fermés qui se suivent partagent la leur (maquette) */
  function cartesH(l) {
    let h = '', avant = true;
    for (const x of l) { const ouvert = S.ouverts.has(x.compte.compte); if (ouvert || avant) h += `${h ? '</section>' : ''}<section class="carte">`; h += compteH(x); avant = ouvert; }
    return `${h}</section>`;
  }
  const comptesH = () => { const l = R.choisir(S.g, S); return l.length ? cartesH(l) : `<div class="carte"><p class="vide">${S.q.trim() ? 'Rien trouvé pour cette recherche.' : 'Aucune ligne sans preuve.'}</p></div>`; };
  const messageH = () => (S.message ? `<p class="alerte" role="alert">${esc(S.message)}</p>` : '');
  const redessiner = (/** @type {string} */ id, /** @type {string} */ h) => { const e = document.getElementById(id); if (e) e.innerHTML = h; };
  /** redessine la liste sans toucher au champ de recherche ; le bouton touché garde la main */
  function lister() {
    const a = /** @type {any} */ (document.activeElement), cle = a && a.dataset ? ['l', 'c'].find((k) => a.dataset[k]) : null, v = cle ? a.dataset[cle] : '';
    redessiner('comptes', comptesH());
    if (cle) { const b = [.../** @type {any} */ (document.querySelectorAll(`#comptes [data-${cle}]`))].find((x) => x.dataset[cle] === v); if (b) b.focus({ preventScroll: true }); }
  }
  /** redessine avec la suite du compte ; la première ligne ajoutée prend la main */
  function suivantes(compte) {
    const lignes = () => [.../** @type {any} */ (document.querySelectorAll('#comptes [data-l]'))].filter((x) => x.dataset.l.startsWith(`${compte}|`)), avant = lignes().length;
    lister();
    const b = lignes()[avant]; if (b) b.focus({ preventScroll: true });
  }
  /** dit à voix haute combien de comptes la recherche ou le filtre laisse */
  const annoncer = () => { const n = R.choisir(S.g, S).length; redessiner('lu', n ? `${n} compte${n > 1 ? 's trouvés' : ' trouvé'}` : 'Rien trouvé'); };
  const pusH = () => `<button class="pu" data-f="" aria-pressed="${!S.sansPreuve}">Tout</button><button class="pu" data-f="1" aria-pressed="${S.sansPreuve}">Sans preuve · ${S.g.a_prouver}</button><button class="lien" data-a="csv">Télécharger</button>`;
  function dessiner() {
    app.innerHTML = `<main class="page"><div id="haut">${haut()}</div><input class="rech" type="search" placeholder="Chercher un compte, un nom, un montant" aria-label="Chercher un compte, un nom, un montant" autocomplete="off">
<div class="pus" id="pus">${pusH()}</div><p id="fichier">${esc(R.FICHIER)}</p><p id="lu" class="cache" role="status"></p><div id="message">${messageH()}</div><div id="comptes">${comptesH()}</div><section class="savoir"><h2>À savoir</h2><ul>${R.aSavoir(S.g).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section></main><p class="pied">${esc(R.pied(S.g))}</p>`;
  }
  /** aucun montant : la phrase, et de quoi réessayer si cela peut servir */
  function dire(phrase, reessayer = true) {
    S.g = null;
    app.innerHTML = `<main class="page"><div id="haut">${haut()}</div><div class="attente" role="alert"><p>${esc(phrase)}</p>${phrase === SESSION ? '<p><a href="/">Ouvrir Mon QG</a></p>' : reessayer ? '<button class="noir" data-a="encore">Réessayer</button>' : ''}</div></main>`;
  }

  async function charger() {
    Object.assign(S, { q: '', sansPreuve: false, ouverts: new Map(), ligne: '', message: '' }); // relu : rien de l'ancienne vue, la page ne montre jamais une partie sans le dire
    app.innerHTML = `<main class="page"><div id="haut">${haut()}</div><p class="attente" role="status">Chargement…</p></main>`;
    if (ici.refus) return dire(ici.refus, false);
    try {
      const r = await demander(R.route(ici), lireJson);
      if (r.statut !== 200) return dire(refus(r), r.statut !== 400);
      const g = R.lire(r.corps, ici);
      if (!g) return dire('La réponse est illisible.');
      S.g = g; S.index = R.parEcriture(g);
      return dessiner();
    } catch (e) { return dire(/** @type {any} */ (e).message); }
  }
  /** noms des entités : à part ; non lus = le grand livre s'affiche quand même, sans choix d'entité */
  async function lireListe() {
    try { const r = await demander('/api/compta-etat?s=liste', lireJson); if (r.statut === 200) { S.liste = R.entites(r.corps); redessiner('haut', haut()); } } catch { /* nom par défaut gardé */ }
  }
  let envoi = false;
  async function telecharger() {
    if (envoi) return;
    envoi = true; S.message = '';
    const ILLISIBLE = 'La réponse est illisible.', maj = S.g.maj;
    try {
      const r = await demander(`${R.route(ici)}&format=csv`, async (x) => { const fichier = await x.blob(); return { fichier, date: R.dateFichier(await fichier.text()), nom: (/filename="([^"]+)"/.exec(x.headers.get('Content-Disposition') || '') || [])[1], type: x.headers.get('Content-Type') || '' }; });
      if (r.statut === 409) return dire(refus(r)); // la route refuse ces chiffres : ils quittent l'écran
      if (r.statut !== 200 || !/^text\/csv/.test(r.corps.type) || !r.corps.date) S.message = `Le fichier n’a pas été téléchargé. ${r.statut === 200 ? ILLISIBLE : refus(r)}`;
      else if (r.corps.date !== maj) return dire('Le journal a été recalculé.'); // le fichier n'aurait plus les chiffres de l'écran
      else { const a = document.createElement('a'), u = URL.createObjectURL(r.corps.fichier); a.href = u; a.download = r.corps.nom || `grand-livre-${ici.an}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
    } catch (e) { S.message = `Le fichier n’a pas été téléchargé. ${/** @type {any} */ (e).message}`; } finally { envoi = false; }
    redessiner('message', messageH());
  }

  app.addEventListener('click', (ev) => {
    const b = /** @type {any} */ (ev.target).closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.a === 'menu') { S.menu = !S.menu; redessiner('haut', haut()); /** @type {any} */ (document.querySelector('.sel')).focus(); }
    else if (d.a === 'encore') charger();
    else if (d.a === 'csv') telecharger();
    else if (d.f !== undefined) { S.sansPreuve = d.f === '1'; S.ligne = ''; redessiner('pus', pusH()); /** @type {any} */ (document.querySelector(`[data-f="${d.f}"]`)).focus(); lister(); annoncer(); }
    else if (d.c) { if (S.ouverts.has(d.c)) S.ouverts.delete(d.c); else S.ouverts.set(d.c, R.PAGE); lister(); }
    else if (d.suite) { S.ouverts.set(d.suite, S.ouverts.get(d.suite) + R.PAGE); suivantes(d.suite); }
    else if (d.l) { S.ligne = S.ligne === d.l ? '' : d.l; lister(); }
  });
  app.addEventListener('input', (ev) => {
    S.q = /** @type {any} */ (ev.target).value; S.ligne = '';
    const l = R.choisir(S.g, S); // peu de comptes trouvés : dépliés tout de suite, la ligne cherchée se voit
    S.ouverts = new Map(S.q.trim() && l.length <= 3 ? l.map((x) => [x.compte.compte, R.PAGE]) : []);
    lister(); annoncer();
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && S.menu) { S.menu = false; redessiner('haut', haut()); } });
  charger(); lireListe();
})();
