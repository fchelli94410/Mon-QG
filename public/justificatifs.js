// Écran « Justificatifs » (lot choix-groupe-2 ; maquette acceptée le 27/12/2026) : /justificatifs?an=<année>.
// Un choix pour tout un groupe : on décoche le paiement différent, il reste à trier ; tout s'annule groupe par groupe.
// Règles pures : public/justificatifs-regles.js ; route : api/_compta_sans_justificatif.js. Rien ne part sans appui ; après chaque envoi la
// liste est relue : l'écran montre l'état du serveur, jamais notre compte. Une réponse perdue se dit « non confirmée ».
(function () {
  const R = window.SansJustificatif, G = window.Justificatifs, app = document.getElementById('app'), dit = document.getElementById('dit'), voulue = new URLSearchParams(location.search).get('an') || '';
  const an = Number(/^20\d\d$/.test(voulue) ? voulue : new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 4));
  const API = '/api/home?op=sans-justificatif', RETOUR = `/compta?e=lmnp&o=2&an=${an}`, VERROU = 600, ATTENTE_MAX = 21000;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const svg = (d, t = 20) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = { retour: '<path d="M15 5l-7 7 7 7"/>', oui: '<path d="M5 13l4 4L19 7"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>', suite: '<path d="M9 5l7 7-7 7"/>' };

  /** ecran : accueil, groupe, prouver, choix ; cle : groupe ouvert ; saisies : par groupe, lignes cochées, logement et nature ;
   *  laissees : lignes décochées à la main, jamais recochées d'avance ; passes : « Plus tard ». Les trois sont gardées par l'onglet : un rechargement ne recoche rien */
  const S = { vue: /** @type {any} */ (null), ecran: 'accueil', cle: '', ordre: /** @type {string[]} */ ([]), saisies: new Map(), laissees: new Set(), passes: new Set(), confirme: '', message: /** @type {any} */ (null) };
  let verrou = 0, lecture = 0, envoi = /** @type {any} */ (null), nouveau = true;
  const groupe = () => G.groupes(S.vue).find((g) => g.cle === S.cle) || null;
  /** saisie du groupe ouvert, créée à sa première ouverture */
  function saisie(g) {
    if (!S.saisies.has(g.cle)) S.saisies.set(g.cle, { coches: G.cocheesDavance(S.vue, g, S.laissees), bien: R.questions(S.vue, g.lignes[0]).choisi, nature: null });
    return S.saisies.get(g.cle);
  }

  const MEMOIRE = `justificatifs:${an}`;
  function garder() {
    try { sessionStorage.setItem(MEMOIRE, JSON.stringify({ saisies: [...S.saisies].map(([c, s]) => [c, { ...s, coches: [...s.coches] }]), laissees: [...S.laissees], passes: [...S.passes] })); } catch { /* mémoire de l'onglet refusée : la saisie vit le temps de la page */ }
  }
  function retrouver() {
    try {
      const m = JSON.parse(sessionStorage.getItem(MEMOIRE) || 'null');
      if (m) { S.saisies = new Map(m.saisies.map(([c, s]) => [c, { coches: new Set(s.coches), bien: s.bien, nature: s.nature }])); S.laissees = new Set(m.laissees); S.passes = new Set(m.passes); }
    } catch { /* mémoire illisible : groupes rouverts comme la première fois */ }
  }

  // ——— lecture
  /** relit la liste ; rend faux si elle n'est pas lue (dit à l'écran) ou si un envoi est parti entre-temps */
  async function charger() {
    const moi = ++lecture, arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), ATTENTE_MAX);
    try {
      const r = await fetch(`${API}&an=${an}`, { credentials: 'same-origin', cache: 'no-store', signal: arret.signal }), j = await r.json().catch(() => null);
      if (moi !== lecture) return false;
      if (arret.signal.aborted) throw new Error('coupée');
      if (r.status === 401) { app.innerHTML = '<p class="attente">Reconnectez-vous à <a href="/">Mon QG</a>, puis revenez ici.</p>'; return false; }
      if (!r.ok) throw new Error((j && typeof j.message === 'string' && j.message) || `Le serveur a répondu ${r.status}.`);
      const v = G.lire(j, an);
      if (!v) throw new Error('la réponse est illisible.');
      S.vue = v; S.ordre = G.ordre(S.ordre, v);
      for (const g of G.groupes(v)) { const s = S.saisies.get(g.cle); if (s) s.coches = G.garder(g, s.coches); }
      return true;
    } catch (e) {
      if (moi !== lecture) return false;
      const cause = arret.signal.aborted ? 'le serveur met trop de temps à répondre.' : String((e && e.message) || e);
      app.innerHTML = `<div class="attente" role="alert"><p>La liste n’a pas pu être lue : ${esc(cause)}</p><button class="b oui">Réessayer</button><p><a href="${RETOUR}">Retour aux papiers</a></p></div>`;
      const b = /** @type {any} */ (app.querySelector('button'));
      b.addEventListener('click', () => { attendre(); relire(); }, { once: true });
      b.focus();
      return false;
    } finally { clearTimeout(minuteur); }
  }
  const attendre = () => { app.innerHTML = '<p class="attente" role="status">Chargement…</p>'; };
  /** relit, puis montre l'écran du moment ; l'enregistrement resté en doute est dit s'il se voit */
  async function relire() {
    if (!await charger()) return;
    const m = S.message;
    if (m && m.de && S.vue.decisions && G.abouti(S.vue, m.de.corps)) S.message = { titre: m.de.corps.annuler ? 'Choix annulé' : 'Choix enregistré', texte: '' };
    if ((S.ecran === 'groupe' && !groupe()) || (S.ecran === 'prouver' && !G.aProuver(S.vue).length)) { S.ecran = 'accueil'; S.cle = ''; } // plus rien ici, ou liste indisponible : l'accueil le dit
    montrer();
  }

  // ——— passages d'un écran à l'autre ; chaque écran est un pas du navigateur, « retour » compris
  const profondeur = () => (history.state && history.state.p) || 0;
  function montrer() { S.confirme = ''; nouveau = true; verrou = Date.now() + VERROU; dessiner(); const t = /** @type {any} */ (app.querySelector('.titre')); if (t) t.focus({ preventScroll: true }); }
  function pas(ecran, cle = '') { S.ecran = ecran; S.cle = cle; history.pushState({ e: ecran, c: cle, p: profondeur() + 1 }, ''); }
  function aller(ecran, cle = '') { if (ecran !== S.ecran || cle !== S.cle) pas(ecran, cle); return montrer(); }
  /** écran gardé par le navigateur : accueil si le groupe n'est plus là */
  function reprendre(etat) {
    const e = etat && ['groupe', 'prouver', 'choix'].includes(etat.e) ? etat.e : 'accueil', g = e === 'groupe' && S.vue ? G.groupes(S.vue).find((x) => x.cle === etat.c) : null;
    S.ecran = S.vue && ((e === 'groupe' && !g) || (e === 'prouver' && !G.aProuver(S.vue).length)) ? 'accueil' : e; S.cle = e === 'groupe' ? String(etat.c) : '';
  }
  function accueil() { S.message = null; const p = profondeur(); if (p) { history.go(-p); return; } S.ecran = 'accueil'; S.cle = ''; montrer(); }
  function suite() { S.message = null; const c = G.suivant(S.vue, S.ordre, S.passes); return c === null ? accueil() : aller('groupe', c); }

  // ——— envoi : un seul à la fois
  /** nom : ce que l'envoi vise, pour le dire ; cle : son groupe, dont la saisie est oubliée une fois le choix enregistré */
  function envoyer(corps, nom, cle) {
    if (envoi) return;
    lecture++; S.message = null; // une lecture partie avant est ignorée
    envoi = { corps, nom, cle, essais: 0, sures: 0, recues: 0, fini: false, ferme: false };
    dessiner(); poster(envoi);
  }
  async function poster(x) {
    const moi = ++x.essais, minuteur = setTimeout(() => { if (!x.fini && !x.ferme && moi === x.essais) prevenir(x, R.reponse(0, null)); }, ATTENTE_MAX);
    let statut = 0, j = null;
    try {
      const r = await fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x.corps) });
      j = await r.json().catch(() => null); statut = r.status;
    } catch { statut = 0; }
    clearTimeout(minuteur);
    let r = R.reponse(statut, j);
    x.recues++; if (r.type !== 'incertain') x.sures++;
    if (x.fini || x.ferme) { if (!envoi) { if (S.message && S.message.de === x) S.message = null; relire(); } return; } // réponse arrivée après coup : l'état du serveur a pu changer
    if (x.sures < x.essais) r = R.douter(r); // un autre essai du même envoi a pu passer
    if (r.type !== 'ok' && moi !== x.essais) return; // un essai plus récent est en route
    if (r.type !== 'ok' && r.type !== 'refus') { prevenir(x, r); return; }
    x.fini = true; envoi = null; retirerBandeau(); attendre();
    if (r.type === 'refus') refuser(x, r, j && j.ligne);
    else {
      const c = x.cle; S.saisies = new Map([...S.saisies].filter(([k]) => k !== c)); S.passes = new Set([...S.passes].filter((k) => k !== c)); garder();
      if (S.ecran !== 'choix') pas('choix');
    }
    relire();
  }
  /** refus : rien n'est enregistré ; la dépense en cause est nommée et décochée */
  function refuser(x, r, id) {
    const d = [...(S.vue.depenses || []), ...(S.vue.decisions || [])].find((y) => y.id === id), s = S.saisies.get(S.cle), otee = !!(s && s.coches.has(id) && x.corps.lot.length > 1);
    if (otee) s.coches = new Set([...s.coches].filter((y) => y !== id));
    garder();
    const etat = Object.hasOwn(R.ETATS, r.code);
    S.message = { titre: 'Rien n’est enregistré', visee: d ? `${R.libelle(d)}, ${R.eur(Math.abs(d.montant))}, ${R.dateFr(d.date)}` : '', texte: `${etat ? R.etat(r.code) : `Raison : ${R.raison(r.code)}.`}${otee ? ' Ce paiement est décoché.' : ''}` };
  }
  const retirerBandeau = () => { const b = document.querySelector('.erreur'); if (b) b.remove(); };
  function prevenir(x, r) {
    retirerBandeau();
    const d = document.createElement('div');
    d.className = 'erreur'; d.setAttribute('role', 'alert');
    d.innerHTML = `<b>${esc(r.titre)}</b>${esc(r.texte)}${r.login ? ' <a href="/" target="_blank" rel="noopener">Ouvrir Mon QG</a>' : ''}<div class="duo"><button class="b">Réessayer</button><button class="b">Fermer</button></div>`;
    document.body.append(d);
    const [refaire, fermer] = d.querySelectorAll('button');
    refaire.focus();
    refaire.addEventListener('click', () => { d.remove(); poster(x); }, { once: true });
    fermer.addEventListener('click', () => {
      d.remove(); x.ferme = true; envoi = null;
      if (r.type === 'incertain') S.message = { de: x, titre: r.titre, visee: x.nom, texte: x.recues < x.essais ? 'L’enregistrement peut encore aboutir. La liste montre l’état actuel.' : 'La liste montre l’état actuel.' };
      attendre(); relire();
    }, { once: true });
  }

  // ——— dessin
  const menu = () => `<nav class="menu" aria-label="Compta"><a href="/compta">‹ Toutes les entités</a>${['Accueil', 'Résultats', 'Papiers', 'Agenda', 'Bilan comptable'].map((t, i) => `<a href="/compta?e=lmnp&amp;o=${i}&amp;an=${an}"${i === 2 ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('')}<a href="/reglages-compta">Réglages</a></nav>`;
  const haut = (titre, n = 0, sur = 0) => `<div class="haut"><button class="rond" data-a="retour" aria-label="Retour">${svg(IC.retour)}</button><h1 class="titre" tabindex="-1">${esc(titre)}</h1><span class="compte"${n ? ` aria-label="Groupe ${n} sur ${sur}"` : ''}>${n ? `${n} / ${sur}` : ''}</span></div>${n ? `<div class="barre"><i style="width:${(100 * n) / sur}%"></i></div>` : ''}`;
  const messageHtml = () => (S.message ? `<div class="alerte" role="alert"><b>${esc(S.message.titre)}</b>${S.message.visee ? `<span class="visee">${esc(S.message.visee)}</span>` : ''}${esc(S.message.texte)}</div>` : '');
  const note = (t) => `<div class="note">${svg(IC.info)}<span>${esc(t)}</span></div>`;
  const deux = (l) => `<div class="carte deux">${l.map(([t, v]) => `<div><span>${t}</span><b>${v}</b></div>`).join('')}</div>`;
  const rang = (attributs, avant, titre, sous, montant, apres = svg(IC.suite)) => `<button class="rang" ${attributs}>${avant}<span><b>${esc(titre)}</b>${sous}</span>${montant ? `<strong>${esc(montant)}</strong>` : ''}${apres}</button>`;
  const petit = (t, c = '') => (t ? `<small${c ? ` class="${c}"` : ''}>${esc(t)}</small>` : '');

  function ecranAccueil() {
    const v = S.vue, l = G.groupes(v), c = G.compte(v), p = G.carteProuver(v), n = (v.decisions || []).length, etat = G.etat(v);
    return `${haut(`Justificatifs ${an}`)}<div class="q">${messageHtml()}${v.depenses === null ? `<div class="carte"><p>${esc(etat)}</p></div>` : `${deux([['À trier', c.reste], ['À prouver', G.aProuver(v).length]])}
      <section class="groupe"><h2 class="st">${l.length ? `À trier, ${R.pl(l.length, 'groupe')}` : 'Rien à trier'}</h2>${l.map((g) => rang(`data-a="groupe" data-id="${esc(g.cle)}"`, '', G.nomEnListe(g), petit(g.sous), R.eur(g.total))).join('')}</section>
      ${p ? `<section class="groupe"><h2 class="st">À prouver, rien à trier</h2>${rang('data-a="prouver"', '', p.titre, petit(p.sous), '')}</section>` : ''}${etat ? `<p class="gris">${esc(etat)}</p>` : ''}`}</div>
      <div class="bas"><div class="liens">${n ? `<button class="lien" data-a="choix">Choix enregistrés (${n})</button>` : ''}<button class="lien" data-a="une">Une par une, avec les totaux</button></div></div>`;
  }
  function ecranGroupe() {
    const g = groupe(), s = saisie(g), l = G.cochees(g, s.coches), n = l.length, aCocher = g.lignes.filter((d) => d.tri === 'cocher').length, q = G.questions(S.vue, g, s.coches);
    if (!q.natures.some((x) => x.id === s.nature)) s.nature = null; // plus permise pour toutes les lignes cochées
    const manque = !n ? 'Aucun paiement coché.' : g.valider && !q.refus && !G.pret(q, s) ? `À préciser : ${G.manque(q, s).join(', ')}.` : '', titre = `<div class="n">${esc(g.titre)}</div>`, compte = `<p>${n > 1 ? `${n} paiements cochés` : `${n} paiement coché`} sur ${g.lignes.length}</p>`, montant = R.eur(G.total(l));
    const puce = (champ, id, t) => `<button class="puce" data-a="dire" data-c="${champ}" data-v="${esc(id)}" aria-pressed="${s[champ] === id}">${esc(t)}</button>`;
    const lignes = g.lignes.map((d) => {
      const x = G.ligne(d, g, an), sous = `${x.avant ? petit(x.avant, 'a') : petit(x.detail)}${petit(x.libelle)}`;
      return d.tri === 'lire' ? rang(`data-a="ouvrir" data-id="${esc(d.id)}"`, '<i class="vide"></i>', x.date, sous, R.eur(Math.abs(d.montant)), '') : rang(`data-a="cocher" data-id="${esc(d.id)}" role="checkbox" aria-checked="${s.coches.has(d.id)}"`, `<i>${svg(IC.oui, 16)}</i>`, x.date, sous, R.eur(Math.abs(d.montant)), '');
    }).join('');
    const virement = g.cle.startsWith('virement|'), pourquoi = g.valider ? '' : G.raisons(g);
    return `${haut(G.titreEcran(g), S.ordre.indexOf(g.cle) + 1, S.ordre.length)}<div class="q">${messageHtml()}<div class="carte${g.valider ? ' cote' : ''}">${g.valider ? `<div>${titre}${compte}</div><div class="v">${esc(montant)}</div>` : `${titre}<div class="v${montant.length > 12 ? ' long' : ''}">${esc(montant)}</div>${compte}`}</div>
      <section>${lignes}</section>${aCocher > G.LOT_MAX ? `<p class="gris">${G.LOT_MAX} paiements au plus à la fois : les autres restent à trier.</p>` : ''}
      ${!aCocher ? '' : g.valider ? `<section><h2>Logement concerné</h2>${q.refus ? `<div class="alerte">${esc(q.refus)}</div>` : `<div class="puces">${q.biens.map((b) => puce('bien', b.id, b.nom)).join('')}</div>`}</section>
      <section><h2>Nature de la dépense</h2><div class="puces">${q.natures.map((x) => puce('nature', x.id, x.lib)).join('')}</div><p class="gris">Meuble, travaux importants ou autre : ne pas compter, la facture est nécessaire.</p></section>
      ${note(`Comptées à part, pour ${an} seulement. En cas de contrôle, l’administration fiscale peut les refuser. Décocher une dépense d’une autre année.`)}` : `${pourquoi && !virement ? `<div class="alerte"><b>Validation sans justificatif impossible</b>Raison : ${esc(pourquoi)}.</div>` : ''}${note('Les paiements cochés ne seront pas comptés. Décocher un artisan ou un achat pour un logement.')}`}</div>
      <div class="bas">${manque && aCocher ? `<p class="aide">${esc(manque)}</p>` : ''}${!aCocher ? '<button class="b oui" data-a="tard">Plus tard</button>' : g.valider ? `<button class="b oui" data-a="valider"${n && G.pret(q, s) ? '' : ' disabled'}>${n > 1 ? `Valider les ${n} sans justificatif` : 'Valider sans justificatif'}</button><div class="duo"><button class="b" data-a="ne-pas"${n ? '' : ' disabled'}>Ne pas compter</button><button class="b" data-a="tard">Plus tard</button></div>` : `<button class="b oui" data-a="ne-pas"${n ? '' : ' disabled'}>${n > 1 ? `Ne pas compter les ${n}` : 'Ne pas compter'}</button><button class="b" data-a="tard">Plus tard</button>`}</div>`;
  }
  const ecranProuver = () => `${haut('À prouver')}<div class="q">${messageHtml()}${G.prouver(S.vue).map((x) => `<section class="groupe"><h2 class="st">${esc(x.titre)}</h2>${x.lignes.map((d) => { const t = `${petit(R.dateFr(d.date))}${petit(`Raison : ${G.raison(d)}.`, 'a')}`, m = R.eur(Math.abs(d.montant)); return d.code ? `<div class="rang"><span><b>${esc(R.libelle(d))}</b>${t}</span><strong>${esc(m)}</strong></div>` : rang(`data-a="ouvrir" data-id="${esc(d.id)}"`, '', R.libelle(d), t, m); }).join('')}</section>`).join('')}</div>
      <div class="bas"><button class="b oui" data-a="retour">Retour aux groupes</button></div>`;
  function ecranChoix() {
    const v = S.vue, l = G.choix(v), c = G.compte(v), reste = G.suivant(v, S.ordre, S.passes) !== null, etat = G.etat(v);
    return `${haut('Choix enregistrés')}<div class="q">${messageHtml()}${v.depenses === null ? '' : deux([['Groupes triés', `${c.tries} sur ${c.groupes}`], ['Reste à trier', c.reste]])}
      ${l.map((s) => `<section class="groupe"><h2 class="st">${s.titre}</h2>${s.rangs.map((x) => { const sur = S.confirme === x.cle; return `<div class="o"><div><b>${esc(x.nom)}</b>${petit(x.sous)}${petit(x.detail)}${petit(x.note, 'a')}</div><button data-a="annuler" data-id="${esc(x.cle)}"${sur ? ' class="sur"' : ''} aria-label="${sur ? 'Confirmer l’annulation' : 'Annuler'} : ${esc(x.nom)}">${sur ? 'Confirmer' : 'Annuler'}</button></div>`; }).join('')}</section>`).join('') || `<p class="gris">${v.decisions === null ? 'Les choix enregistrés sont illisibles.' : 'Aucun choix enregistré.'}</p>`}
      ${etat ? `<p class="gris">${esc(etat)}</p>` : ''}${l.length ? note('Annuler remet tout le groupe à trier. Un justificatif retrouvé remplace la validation. Une mise à jour de l’appli ne ferme pas la liste.') : ''}</div>
      <div class="bas">${reste ? '<button class="b oui" data-a="suivant">Groupe suivant</button>' : '<button class="b oui" data-a="retour">Retour aux groupes</button>'}</div>`;
  }

  function dessiner() {
    const zone = app.querySelector('.q'), ou = zone && !nouveau ? zone.scrollTop : 0, actif = document.activeElement instanceof HTMLElement ? document.activeElement.dataset : {}, garde = nouveau ? null : { a: actif.a, v: actif.v, id: actif.id };
    nouveau = false;
    app.innerHTML = `<div class="ecran">${menu()}<main class="panneau"${envoi ? ' aria-busy="true"' : ''}>${{ accueil: ecranAccueil, groupe: ecranGroupe, prouver: ecranProuver, choix: ecranChoix }[S.ecran]()}</main></div>`;
    if (ou) /** @type {any} */ (app.querySelector('.q')).scrollTop = ou;
    if (envoi) app.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    else if (garde && garde.a) { const b = [...app.querySelectorAll('[data-a]')].find((x) => { const y = /** @type {HTMLElement} */ (x).dataset; return y.a === garde.a && y.v === garde.v && y.id === garde.id; }); if (b) /** @type {HTMLElement} */ (b).focus({ preventScroll: true }); }
  }

  // ——— gestes
  function cocher(id) {
    const g = groupe(), s = saisie(g);
    if (s.coches.has(id)) { s.coches = new Set([...s.coches].filter((x) => x !== id)); S.laissees.add(id); }
    else if (s.coches.size < G.LOT_MAX) { s.coches = new Set([...s.coches, id]); S.laissees = new Set([...S.laissees].filter((x) => x !== id)); }
    garder();
    const l = G.cochees(g, s.coches);
    dit.textContent = `${R.pl(l.length, 'paiement coché')} sur ${g.lignes.length}, ${R.eur(G.total(l))}`;
    dessiner();
  }
  function choisir(compter) {
    const g = groupe(), s = saisie(g), l = G.cochees(g, s.coches);
    if (!l.length || (compter && !G.pret(G.questions(S.vue, g, s.coches), s))) return;
    envoyer(G.corpsChoix(an, l, compter ? s : null), `${G.nomTrie(g)}, ${R.pl(l.length, 'paiement')}, ${R.eur(G.total(l))}`, g.cle);
  }
  function faire(/** @type {any} */ b) {
    const { a, id } = b.dataset;
    if (Date.now() < verrou || envoi) return undefined;
    if (a !== 'annuler') S.confirme = '';
    if (a === 'retour') { if (S.ecran !== 'accueil') return accueil(); location.href = RETOUR; return undefined; }
    if (a === 'une') { location.href = `/sans-justificatif?an=${an}`; return undefined; }
    if (a === 'ouvrir') { location.href = `/sans-justificatif?an=${an}&d=${encodeURIComponent(id)}`; return undefined; }
    if (a === 'cocher') return cocher(id);
    if (a === 'dire') { saisie(groupe())[b.dataset.c] = b.dataset.v; garder(); return dessiner(); }
    if (a === 'valider' || a === 'ne-pas') return choisir(a === 'valider');
    if (a === 'tard') { S.passes.add(S.cle); garder(); return suite(); }
    if (a === 'suivant') return suite();
    if (a === 'annuler') {
      if (S.confirme !== id) { S.confirme = id; verrou = Date.now() + VERROU; return dessiner(); }
      const x = G.choix(S.vue).flatMap((s) => s.rangs).find((r) => r.cle === id);
      S.confirme = '';
      return x ? envoyer(G.corpsAnnuler(an, x.ids), `${x.nom}, ${x.sous}`, x.groupe) : dessiner();
    }
    S.message = null;
    if (a === 'choix') { pas('choix'); attendre(); return relire(); } // un choix a pu passer dans un autre onglet
    return aller(a, a === 'groupe' ? id : '');
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('[data-a]') : null;
    if (b && !(/** @type {any} */ (b).disabled)) return faire(b);
    if (S.confirme && !envoi) { S.confirme = ''; dessiner(); } // appui ailleurs : « Confirmer » redevient « Annuler »
    return undefined;
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.repeat) ev.preventDefault(); }); // touche tenue : un seul appui
  addEventListener('popstate', (ev) => { if (envoi) return; S.message = null; reprendre(ev.state); if (S.vue && app.querySelector('.panneau')) montrer(); });
  addEventListener('pageshow', (ev) => { if (ev.persisted) location.reload(); });

  retrouver();
  reprendre(history.state);
  relire();
})();
