// Écran « Écarts constatés » (lots EC-2 et EC-4 ; maquettes validées le 23/12/2026) : /ecarts-constates?e=<entité>&an=<année>, facultatifs.
// Les écarts prouvés se valident par groupe ou un par un ; ceux à prouver disent ce qui manque, sans bouton de choix. Chaque choix est
// rangé écart par écart et s'annule dans la liste. Rien n'est propre à une société : l'adresse et le filtre choisissent l'entité.
// Règles pures : public/ecarts-constates-regles.js ; route : api/_compta_ecarts.js. Après chaque envoi, quelle que soit la réponse, la
// liste est relue : l'écran montre l'état du serveur et ne dit « enregistré » que si la liste relue porte ce choix.
(function () {
  const R = window.EcartsConstates, app = document.getElementById('app'), adresse = new URLSearchParams(location.search), voulue = adresse.get('e') || '', an = adresse.get('an') || '';
  const API = '/api/home?op=ecarts-constates', VERROU = 600, ATTENTE_MAX = 21000;
  const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const svg = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = { retour: '<path d="M15 5l-7 7 7 7"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>', suite: '<path d="M9 5l7 7-7 7"/>' };

  /** vue : dernière liste lue ; ecran : accueil, groupe, manque, info, ecart ou liste ; groupe : celui affiché ; id : écart affiché, vient : écran où il ramène ; coches : fiches cochées ; dernier : envoi que le bandeau propose d'annuler */
  const S = { vue: /** @type {any} */ (null), ecran: 'accueil', groupe: '', id: '', vient: 'accueil', entite: voulue, coches: /** @type {any} */ (null), tous: false, dernier: /** @type {any} */ (null), confirme: '', message: /** @type {any} */ (null) };
  let verrou = 0, lecture = 0, lisant = false, aRelire = false, nouveau = true, envoi = /** @type {any} */ (null);
  const affiche = () => (S.vue.lignes || []).find((/** @type {any} */ x) => x.ligne.id === S.id) || null;
  const groupes = (/** @type {string} */ classe) => R.groupesDe(S.vue, S.entite, classe);
  const courant = () => groupes(S.ecran === 'manque' ? 'a-prouver' : 'prouve').find((/** @type {any} */ g) => g.id === S.groupe) || null;
  const cochees = (/** @type {any} */ g) => g.reste.filter((/** @type {any} */ x) => S.coches[x.ligne.id].oui);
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
    if (r.vue) { S.vue = r.vue; S.entite = R.entite(S.vue, S.entite); if (S.vue.lignes) S.coches = R.coches(S.coches, S.vue); return apres(); }
    const suite = envoi ? '<p>Votre envoi sera contrôlé dès que la liste sera lue.</p>' : '';
    app.innerHTML = r.login ? `<div class="attente" role="alert"><p>Reconnectez-vous à <a href="/">Mon QG</a>, puis revenez ici.</p>${suite}</div>`
      : `<div class="attente" role="alert"><p>La liste n’a pas pu être lue : ${esc(r.panne)}</p>${suite}<button class="b oui">Réessayer</button><p><a href="${esc(papiers())}">Retour aux papiers</a></p></div>`;
    const b = app.querySelector('button');
    if (b) { b.addEventListener('click', () => { attendre(); lirePuis(apres); }, { once: true }); b.focus(); }
    return undefined;
  }
  const attendre = () => { app.innerHTML = '<p class="attente" role="status">Chargement…</p>'; };

  // ——— passages d'un écran à l'autre
  function aller(ecran) { S.ecran = ecran; S.confirme = ''; nouveau = true; verrou = Date.now() + VERROU; dessiner(); const t = app.querySelector('.titre'); if (t instanceof HTMLElement) t.focus({ preventScroll: true }); }
  const accueil = () => aller('accueil');
  /** le groupe demandé s'il y reste à choisir, sinon le suivant, sinon l'accueil */
  function montrerGroupe(/** @type {string} */ id, apres = false) {
    const g = S.vue.lignes && R.groupeOuSuivant(S.vue, S.entite, id, apres);
    if (!g) return accueil();
    S.groupe = g.id;
    return aller('groupe');
  }
  function montrerManque(/** @type {string | null} */ id, apres = false) {
    const l = groupes('a-prouver'), i = l.findIndex((/** @type {any} */ g) => g.id === id), g = l[apres ? i + 1 : Math.max(i, 0)];
    if (!g || (apres && i < 0)) return accueil();
    S.groupe = g.id;
    return aller('manque');
  }
  /** après une lecture : le même écran s'il a encore quelque chose à montrer, sinon le plus proche */
  function rester() {
    if (S.ecran === 'liste') return aller('liste');
    if (!S.vue.lignes) return accueil();
    if (S.ecran === 'ecart') { const x = affiche(); if (x && (x.classe !== 'prouve' || R.aChoisir(x))) return aller('ecart'); return revenir(); }
    if (S.ecran === 'groupe') return montrerGroupe(S.groupe);
    if (S.ecran === 'manque') return montrerManque(S.groupe);
    return aller(S.ecran);
  }
  /** du détail d'un écart à l'écran d'où il a été ouvert */
  function revenir() { return S.vient === 'groupe' ? montrerGroupe(S.groupe) : S.vient === 'manque' ? montrerManque(S.groupe) : aller(S.vient); }
  const effacer = () => { S.message = null; S.dernier = null; };
  function ouvrirListe() { effacer(); attendre(); return lirePuis(() => aller('liste')); }
  function reculer() {
    if (S.ecran === 'accueil') { location.href = papiers(); return undefined; }
    S.message = null;
    return S.ecran === 'ecart' ? revenir() : accueil();
  }
  function filtrer(/** @type {string} */ e) { effacer(); S.entite = e; S.tous = false; accueil(); }

  // ——— envoi : un seul à la fois, d'un écart ou d'un groupe ; x : { corps, libelle, but, groupe, noms (titres au moment de l'envoi), recu }
  async function envoyer(/** @type {any} */ corps, /** @type {string} */ libelle) {
    if (envoi) return;
    lecture++; lisant = false; effacer(); // une lecture partie avant l'envoi est ignorée
    const x = envoi = { corps, libelle, but: S.ecran, groupe: S.groupe, noms: Object.fromEntries((S.vue.lignes || []).map((/** @type {any} */ y) => [y.ligne.id, y.titre])), recu: /** @type {any} */ (null) };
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
      if (j && typeof j.ok === 'boolean') x.recu = { statut: r.status, code: typeof j.code === 'string' ? j.code : '', deja: j.deja === true, id: typeof j.id === 'string' ? j.id : '', ecrits: Array.isArray(j.ecrits) ? j.ecrits : [] };
    } catch { /* connexion coupée : l'envoi peut encore aboutir */ }
  }
  /** réponse arrivée après coup : son message ne vaut plus (connexion coupée : il vaut encore), la liste est relue ; l'écran du moment reste */
  function tardive(/** @type {any} */ x) {
    if (x.recu && S.message && S.message.de === x) S.message = null;
    if (lisant || envoi) { aRelire = true; return; }
    const avant = S.ecran, groupe = S.groupe, id = S.id, vu = montre();
    lirePuis(() => {
      const passe = R.porte(S.vue, x.corps);
      if (S.message && S.message.de === x && passe) S.message = null;
      if (avant === S.ecran && groupe === S.groupe && id === S.id && montre() !== vu) S.message = { titre: 'La liste a changé', texte: passe ? 'L’envoi d’avant est enregistré.' : 'Voici l’état actuel.', libelle: x.libelle };
      return rester();
    });
  }
  /** ce que l'écran de choix montre, pour voir s'il a changé pendant une lecture ; vide ailleurs */
  function montre() {
    if (!S.vue.lignes || !['groupe', 'ecart'].includes(S.ecran)) return '';
    const g = S.ecran === 'groupe' ? courant() : null, x = S.ecran === 'ecart' ? affiche() : null;
    return JSON.stringify((g ? g.reste : x ? [x] : []).map((/** @type {any} */ y) => [y.ligne.id, y.empreinte, y.choix]));
  }
  /** la liste vient d'être relue : c'est elle qui dit si l'envoi est passé */
  function conclure(/** @type {any} */ x) {
    const b = R.bilan(S.vue, x.corps, x.recu), l = R.demandes(x.corps), non = !!l[0].annuler, faites = b.fait ? R.ecrites(x.corps, x.recu) : [];
    envoi = null;
    if (b.fait && !non && faites.length) S.dernier = { ids: faites, le: R.choixDe(S.vue, faites[0]).le, titre: l[0].choix !== 'valide' ? 'Pas un écart' : faites.length > 1 ? `${faites.length} écarts validés` : 'Validé', libelle: x.libelle, groupe: x.groupe };
    else {
      S.message = { titre: b.titre, texte: b.texte, libelle: (x.recu && x.noms[x.recu.id]) || x.libelle, de: x.recu ? null : x };
    }
    if (non) return x.but === 'liste' ? aller('liste') : montrerGroupe(x.groupe);
    return b.fait ? montrerGroupe(x.groupe, x.but === 'groupe') : rester();
  }
  function annuler(/** @type {string[]} */ ids, /** @type {string} */ libelle) {
    const l = ids.flatMap((id) => { const c = R.choixDe(S.vue, id); return c ? [R.corpsAnnuler(id, c)] : []; });
    if (l.length) envoyer(R.corpsGroupe(l), libelle);
  }

  // ——— dessin
  const menu = () => `<nav class="menu" aria-label="Compta"><a href="/compta">‹ Toutes les entités</a><a href="${esc(papiers())}" class="on">Papiers</a><a href="/reglages-compta">Réglages</a></nav>`;
  const TITRES = /** @type {Record<string, string>} */ ({ accueil: 'Écarts constatés', groupe: 'Groupe d’écarts', manque: 'À prouver', info: 'Pour information', ecart: 'Détail de l’écart', liste: 'Choix enregistrés' });
  function haut() {
    const suivi = S.ecran === 'groupe' || S.ecran === 'manque', l = suivi ? groupes(S.ecran === 'groupe' ? 'prouve' : 'a-prouver') : [], i = l.findIndex((/** @type {any} */ g) => g.id === S.groupe), fait = S.ecran === 'groupe' ? l.filter((/** @type {any} */ g) => !g.reste.length).length : i;
    return `<div class="haut"><button class="rond" data-a="retour" aria-label="Retour">${svg(IC.retour)}</button><h1${suivi || S.ecran === 'ecart' ? '' : ' class="titre" tabindex="-1"'}>${TITRES[S.ecran]}</h1><span class="compte">${suivi ? `${i + 1} / ${l.length}` : ''}</span></div>${suivi ? `<div class="barre"><i style="width:${(100 * fait) / l.length}%"></i></div>` : ''}${S.ecran === 'accueil' ? filtre() : ''}`;
  }
  function filtre() {
    const l = R.entites(S.vue), connue = !S.entite || l.includes(S.entite);
    if (!l.length || (l.length < 2 && connue)) return '';
    return `<label class="filtre">Entité<select data-a="filtre">${connue ? '' : '<option value="" selected disabled>Autre entité</option>'}<option value="">Toutes</option>${l.map((e) => `<option value="${esc(e)}"${e === S.entite ? ' selected' : ''}>${esc(e)}</option>`).join('')}</select></label>`;
  }
  /** un message nomme toujours l'écart ou le groupe dont il parle */
  const messageHtml = () => (S.message ? `<div class="alerte" role="alert"><b>${esc(S.message.titre)}</b><span class="visee">${esc(S.message.libelle)}</span>${esc(S.message.texte)}</div>` : '');
  const note = (t) => `<div class="note">${svg(IC.info)}<span>${esc(t)}</span></div>`;
  const rangs = (/** @type {string[][]} */ l, bloc = false) => `<ul class="lignes">${l.map(([a, b]) => `<li${bloc || b.length > 24 ? ' class="bloc"' : ''}><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join('')}</ul>`;
  /** « Annuler » n'est proposé que si le serveur porte encore tous ces choix */
  function bandeau() { const d = S.dernier; return d && d.ids.every((/** @type {string} */ id) => { const c = R.choixDe(S.vue, id); return c && c.le === d.le; }) ? `<div class="ann" role="status"><div><span>${esc(d.titre)}</span><em>${esc(d.libelle)}</em></div><button data-a="reprendre">Annuler</button></div>` : ''; }
  const lien = () => { const n = R.nombreChoix(S.vue); return n ? `<div class="liens"><button class="lien" data-a="liste">Choix enregistrés (${n})</button></div>` : ''; };

  const pl = (/** @type {number} */ n) => `${n} écart${n > 1 ? 's' : ''}`;
  const ouvre = (/** @type {string} */ a, /** @type {string} */ id, /** @type {string} */ nom, /** @type {string} */ sous, droite = '') => `<button class="o ouvre" data-a="${a}" data-id="${esc(id)}"><span class="x"><b>${esc(nom)}</b><small>${esc(sous)}</small></span>${droite ? `<b class="m">${esc(droite)}</b>` : ''}<i class="ch">${svg(IC.suite)}</i></button>`;
  const partie = (/** @type {string} */ titre, /** @type {string} */ corps) => `<section class="groupe"><h2 class="st">${esc(titre)}</h2>${corps}</section>`;

  function ecranAccueil() {
    if (!S.vue.lignes) return `<div class="fin">${messageHtml()}<h2>Liste indisponible</h2><p>${esc(R.etat(S.vue.code))}</p></div><div class="bas">${bandeau()}<button class="b oui" data-a="quitter">Retour aux papiers</button><button class="b" data-a="relire">Réessayer</button>${lien()}</div>`;
    const a = R.accueil(S.vue, S.entite), vus = S.tous || a.groupes.length < 5 ? a.groupes : a.groupes.slice(0, 4), autres = a.groupes.length - vus.length;
    const ligne = (/** @type {any} */ g) => { const t = R.total(g, g.reste); return ouvre('groupe', g.id, g.nom, `${pl(g.reste.length)}, ${R.impot(g.reste)}`, t === null ? 'détail' : R.eur(t)); };
    return `<div class="q">${messageHtml()}${a.prouves || a.aProuver ? `<div class="deux"><div><small>Prouvés</small><b>${a.prouves}</b></div><div><small>À prouver</small><b>${a.aProuver}</b></div></div>` : ''}
      ${a.titre ? `<div class="carte"><h2>${esc(a.titre)}</h2>${a.textes.map((/** @type {string} */ t) => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
      ${a.groupes.length ? partie(`Prouvés, ${a.groupes.length} groupe${a.groupes.length > 1 ? 's' : ''} à valider${a.faits ? ` (reste ${pl(a.reste)})` : ''}`, `${vus.map(ligne).join('')}${autres ? `<button class="tout" data-a="tous">${autres > 1 ? `Voir les ${autres} autres groupes` : 'Voir l’autre groupe'}</button>` : ''}`) : ''}
      ${a.aProuver ? partie('À prouver, rien à valider', ouvre('manque', '', 'Ce qui manque', `${pl(a.aProuver)}, ${a.manquants} groupe${a.manquants > 1 ? 's' : ''}`)) : ''}
      ${a.infos ? partie('Pour information', ouvre('info', '', 'Déjà corrigés ou retirés', pl(a.infos))) : ''}
      ${a.titre ? '' : a.textes.map((/** @type {string} */ t) => `<p class="gris">${esc(t)}</p>`).join('')}</div>
      <div class="bas">${bandeau()}${a.ailleurs ? '<button class="b" data-a="toutes">Voir les autres entités</button>' : ''}${lien()}</div>`;
  }
  function ecranGroupe() {
    const g = /** @type {any} */ (courant()), n = g.reste.length, oui = cochees(g), t = R.total(g, oui), b = R.boutonGroupe(oui, n), gros = t === null ? (oui.length < n ? `${oui.length} sur ${pl(n)}` : pl(n)) : R.eur(t);
    const fiche = (/** @type {any} */ x) => `<div class="o fiche"><label class="coche"><input type="checkbox" data-a="coche" data-id="${esc(x.ligne.id)}"${S.coches[x.ligne.id].oui ? ' checked' : ''} aria-label="${esc(x.titre)}"><i></i></label><button class="x" data-a="ecart" data-id="${esc(x.ligne.id)}"><b>${esc(x.titre)}</b><small>${esc(R.sousFiche(x.ligne, S.entite))}</small>${[x.ligne.reserve ? `Réserve : ${x.ligne.reserve}` : '', R.dejaDit(x) && `À revoir. ${R.dejaDit(x)}`].filter(Boolean).map((s) => `<small class="a">${esc(s)}</small>`).join('')}</button><b class="m">${x.ligne.montant === null ? '' : esc(R.montant(x.ligne))}</b></div>`;
    return `<div class="q">${messageHtml()}<div class="carte"><h2 class="n titre" tabindex="-1">${esc(g.nom)}</h2><div class="v${gros.length > 12 ? ' long' : ''}">${esc(gros)}</div><p>${oui.length ? esc(R.impot(oui)[0].toUpperCase() + R.impot(oui).slice(1)) : 'Rien n’est coché'}</p></div>
      <section class="groupe" aria-label="Écarts du groupe">${g.reste.map(fiche).join('')}</section>${note(R.phrases(oui.map((/** @type {any} */ x) => x.ligne), S.vue.majorations))}</div>
      <div class="bas">${bandeau()}<button class="b oui" data-a="valider-groupe"${b.bloque ? ' disabled' : ''}>${esc(b.texte)}</button><button class="b" data-a="tard">Plus tard</button></div>`;
  }
  function ecranManque() {
    const g = /** @type {any} */ (courant()), l = groupes('a-prouver'), dernier = l[l.length - 1].id === g.id;
    return `<div class="q">${messageHtml()}<div class="carte"><h2 class="n titre" tabindex="-1">${esc(g.nom)}</h2><p>${pl(g.fiches.length)}</p></div>
      <section class="groupe" aria-label="Écarts du groupe">${g.fiches.map((/** @type {any} */ x) => `<button class="o ouvre" data-a="ecart" data-id="${esc(x.ligne.id)}"><span class="x"><b>${esc(x.titre)}</b><small>${esc([R.montant(x.ligne), R.sousFiche(x.ligne, S.entite)].join(', '))}</small><small class="mq">${esc(R.manque(x.ligne))}</small></span></button>`).join('')}</section>
      ${note('Rien à valider ici. Un écart rejoint les prouvés quand son justificatif est trouvé et la liste mise à jour.')}</div>
      <div class="bas"><button class="b oui" data-a="${dernier ? 'retour' : 'manque-suivant'}">${dernier ? 'Retour aux écarts' : 'Groupe suivant'}</button></div>`;
  }
  function ecranInfo() {
    const l = R.lignesDe(S.vue, S.entite).filter((/** @type {any} */ x) => x.classe === 'info');
    return `<div class="q">${messageHtml()}<section class="groupe">${l.map((/** @type {any} */ x) => ouvre('ecart', x.ligne.id, x.titre, R.phrase(x.ligne, S.vue.majorations))).join('')}</section>${l.length ? note('Ces écarts ne sont plus à valider.') : '<p class="gris">Aucun écart ici.</p>'}</div>
      <div class="bas"><button class="b oui" data-a="retour">Retour aux écarts</button></div>`;
  }
  function ecranEcart() {
    const x = /** @type {any} */ (affiche()), l = x.ligne, m = R.montant(l), s = R.savoir(l), libre = R.aChoisir(x), oui = libre && R.permis(x, 'valide'), non = libre && R.permis(x, 'pas-un-ecart'), ou = S.vient === 'info' ? 'Retour à la liste' : 'Retour au groupe';
    return `<div class="q">${messageHtml()}${R.dejaDit(x) ? `<div class="alerte"><b>Choix à revoir</b>${esc(R.dejaDit(x))}</div>` : ''}
      <div class="carte"><div class="n">${esc(l.libelle)}</div>${l.montant === null ? '' : '<p>Montant concerné</p>'}<div class="v${m.length > 12 || l.montant === null ? ' long' : ''}">${esc(m)}</div><p>${esc(R.sous(l))}</p></div>
      <section>${rangs(R.rangs(l))}</section>
      <section><h2 class="titre" tabindex="-1">${R.titre(l)}</h2>${note(R.phrase(l, S.vue.majorations))}</section>
      ${s.length ? `<section><p class="st">À savoir</p>${rangs(s, true)}</section>` : ''}</div>
      <div class="bas">${oui ? `<button class="b oui" data-a="valide">${R.mot(l)}</button>` : ''}<div class="duo">${non ? '<button class="b" data-a="pas-un-ecart">Pas un écart</button>' : ''}<button class="b${oui ? '' : ' oui'}" data-a="retour">${ou}</button></div></div>`;
  }
  function ecranListe() {
    const g = R.groupes(S.vue, aujourdhui());
    const ligne = (/** @type {any} */ l) => { const sur = S.confirme === l.id; return `<div class="o"><div><b>${esc(l.nom)}</b><small>${esc(l.sous)}</small>${[l.reste, l.note].filter(Boolean).map((t) => `<small class="a">${esc(t)}</small>`).join('')}</div><button data-a="annuler" data-id="${esc(l.id)}"${sur ? ' class="sur"' : ''} aria-label="${sur ? 'Confirmer l’annulation' : 'Annuler'} : ${esc(l.nom)}">${sur ? 'Confirmer' : 'Annuler'}</button></div>`; };
    return `<div class="q">${messageHtml()}${S.vue.lignes ? '' : `<div class="alerte">${esc(R.etat(S.vue.code))}</div>`}${g.map((x) => `<section class="groupe"><h2 class="st">${x.titre} (${x.lignes.length})</h2>${x.lignes.map(ligne).join('')}</section>`).join('')}
      ${g.length ? note('Aucun chiffre n’est modifié : les cases concernées restent à prouver. Les écarts peuvent se recouvrir : pas de total en euros.') : S.vue.code === 'choix-illisibles' ? '' : '<p class="gris">Aucun choix enregistré.</p>'}</div>
      <div class="bas"><button class="b oui" data-a="retour">Retour aux écarts</button></div>`;
  }
  const ECRANS = /** @type {Record<string, () => string>} */ ({ accueil: ecranAccueil, groupe: ecranGroupe, manque: ecranManque, info: ecranInfo, ecart: ecranEcart, liste: ecranListe });
  function dessiner() {
    const zone = app.querySelector('.q'), ou = zone && !nouveau ? zone.scrollTop : 0, actif = document.activeElement instanceof HTMLElement ? document.activeElement.dataset : {}, garde = nouveau ? null : { a: actif.a, id: actif.id };
    nouveau = false;
    app.innerHTML = `<div class="ecran">${menu()}<main class="panneau"${envoi ? ' aria-busy="true"' : ''}>${haut()}${ECRANS[S.ecran]()}</main></div>`;
    const q = app.querySelector('.q');
    if (ou && q) q.scrollTop = ou;
    if (envoi) app.querySelectorAll('button,select,input').forEach((b) => { /** @type {any} */ (b).disabled = true; });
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
      if (S.coches && Object.hasOwn(S.coches, id)) S.coches[id].oui = false; // annulé exprès : ne revient pas coché
      return annuler([id], l ? l.nom : '');
    }
    if (a === 'retour') return reculer();
    if (a === 'quitter') { location.href = papiers(); return undefined; }
    if (a === 'liste') return ouvrirListe();
    if (a === 'relire') { attendre(); return lirePuis(accueil); }
    if (a === 'toutes') return filtrer('');
    if (a === 'tous') { S.tous = true; return dessiner(); }
    if (a === 'groupe') { effacer(); return montrerGroupe(id); }
    if (a === 'tard') { effacer(); return montrerGroupe(S.groupe, true); }
    if (a === 'manque') { effacer(); return montrerManque(null); }
    if (a === 'manque-suivant') { effacer(); return montrerManque(S.groupe, true); }
    if (a === 'info') { effacer(); return aller('info'); }
    if (a === 'ecart') { effacer(); S.vient = S.ecran; S.id = id; return aller('ecart'); }
    if (a === 'reprendre') { S.groupe = S.dernier.groupe; return annuler(S.dernier.ids, S.dernier.libelle); }
    if (a === 'valider-groupe') { const g = /** @type {any} */ (courant()), oui = cochees(g); return R.boutonGroupe(oui, g.reste.length).bloque ? undefined : envoyer(R.corpsGroupe(oui.map((/** @type {any} */ x) => R.corpsChoix(x, 'valide'))), oui.length > 1 ? g.nom : oui[0].titre); }
    if (a === 'valide' || a === 'pas-un-ecart') { const x = /** @type {any} */ (affiche()); return envoyer(R.corpsChoix(x, a), x.titre); }
    return undefined;
  }
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('button[data-a]') : null;
    if (b instanceof HTMLElement) { if (S.confirme && b.dataset.id !== S.confirme) { S.confirme = ''; if (b.dataset.a === 'annuler') return faire(b); } return faire(b); }
    if (S.confirme) { S.confirme = ''; dessiner(); } // un appui ailleurs désarme
    return undefined;
  });
  document.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }); // touche tenue : un seul appui
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t instanceof HTMLSelectElement && !envoi) filtrer(t.value);
    if (!(t instanceof HTMLInputElement) || !t.dataset.id) return;
    const c = S.coches[t.dataset.id];
    if (envoi || Date.now() < verrou) { t.checked = c.oui; return; } // second appui d'un écran à l'autre : la coche ne bouge pas
    c.oui = t.checked;
    dessiner();
  });
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  lirePuis(accueil);
})();
