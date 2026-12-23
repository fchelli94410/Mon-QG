/* global QGAttente */
// Écran « Papiers à valider » (action 14, lot scans-2b ; maquette validée le 22/12/2026) : /papiers-a-valider?e=<outil>&an=<année>.
// Un papier à la fois : le papier, une question, un clic. Règles pures : public/papiers-regles.js ; routes : api/_compta_a_valider.js.
// Rien n'est validé sans avoir été vu : 0,6 s sans effet après chaque réponse et chaque changement d'écran. Les réponses partent une
// par une, dans l'ordre ; une réponse non enregistrée arrête l'écran et le dit.
(function () {
  const R = window.PapiersRegles, app = document.getElementById('app'), qs = new URLSearchParams(location.search);
  const ent = qs.get('e') || 'lmnp', an = /^20\d\d$/.test(qs.get('an') || '') ? qs.get('an') : new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 4);
  const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const API = '/api/home?op=papiers-a-valider', RETOUR = `/compta?e=${encodeURIComponent(ent)}&o=2&an=${an}`, VERROU = 600, ATTENTE_MAX = 20000;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const svg = (d, t = 20, plus = '') => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${plus}>${d}</svg>`;
  const IC = { retour: '<path d="M15 5l-7 7 7 7"/>', oui: '<path d="M5 13l4 4L19 7"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>', loupe: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M11 8v6M8 11h6"/>',
    effacer: '<path d="M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5"/>' };
  const nom = (p) => p.vendeur || p.nom || 'Papier';
  const pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;

  /** S : papiers de la visite, rang, écran (oui, choix, ecrire, fin, liste), valeur choisie, valeur tapée, dernière réponse */
  const S = { banque: /** @type {any[]} */ ([]), tous: /** @type {any[]} */ ([]), papiers: /** @type {any[]} */ ([]), i: 0, ecran: 'oui', direct: false, choisi: null, montant: '', date: { j: '', m: '', a: '' }, sur: 'j', dernier: /** @type {any} */ (null), page: 0 };
  let verrou = 0, recalculer = false, envoi = Promise.resolve(), grand = false, echec = false, perime = false, nouveau = true, efface = 0;
  const attente = /** @type {any[]} */ ([]), vus = new Set(); // réponses pas encore confirmées ; papiers dont l'image s'est affichée
  const papier = () => S.papiers[S.i], question = () => R.question(papier());

  // ——— réponses, une par une
  async function poster(corps) {
    const r = await fetch(API, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ an: Number(an), ...corps }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) throw new Error('Reconnecte-toi à Mon QG, puis réessaie.');
    if (!r.ok || !j.ok) throw Object.assign(new Error(j.message || j.erreur || `Le serveur a répondu ${r.status}.`), { refus: r.status === 400 });
  }
  /** envoi à la suite des autres ; en cas d'échec, l'écran s'arrête jusqu'à « Réessayer » */
  function envoyer(corps) {
    if (!corps.terminer) recalculer = true;
    attente.push(corps);
    if (attente.length === 1) envoi = vider();
    return envoi;
  }
  async function vider() {
    while (attente.length) {
      try { await poster(attente[0]); attente.shift(); } catch (e) {
        const x = /** @type {any} */ (e);
        await prevenir(attente[0].terminer ? 'Réponses gardées, lien avec la banque pas encore refait.' : 'Pas enregistré.', x.refus ? 'Ce papier a changé entre-temps : la page va se recharger.' : String((x && x.message) || x), x.refus ? 'Continuer' : 'Réessayer');
        if (x.refus) { attente.shift(); perime = true; }
      }
    }
    if (perime) location.reload();
  }
  function prevenir(titre, message, bouton) {
    echec = true;
    return new Promise((ok) => {
      const d = document.createElement('div');
      d.className = 'erreur'; d.setAttribute('role', 'alert');
      d.innerHTML = `<b>${titre}</b>${esc(message)}<button class="b">${bouton}</button>`;
      document.body.append(d);
      const b = d.querySelector('button');
      b.focus();
      b.addEventListener('click', () => { d.remove(); echec = false; verrou = Date.now() + VERROU; ok(undefined); });
    });
  }
  /** liens papier ↔ banque recalculés une fois, après les réponses */
  const terminer = () => { if (!recalculer) return envoi; recalculer = false; return envoyer({ terminer: true }); };

  // ——— passages d'un écran à l'autre
  function aller(ecran) { S.ecran = ecran; nouveau = true; verrou = Date.now() + VERROU; dessiner(); const t = /** @type {any} */ (app.querySelector('.titre')); if (t) t.focus({ preventScroll: true }); }
  /** valeur déjà choisie à l'ouverture d'une question : la réponse gardée d'un papier rouvert, sinon rien */
  const depart = () => { const g = (papier().gardee || {})[question().champ]; return g === undefined ? null : g; };
  const sansGarde = (q) => q.champ === 'montant' && !!(papier().gardee || {}).sans_montant;
  /** écran d'une question : « Oui » seulement pour une seule valeur lue ; deux lectures différentes = les choix, rien de coché */
  function ouvrir() {
    S.montant = ''; S.date = { j: '', m: '', a: '' }; S.sur = 'j';
    if (S.i >= S.papiers.length) { terminer(); return aller('fin'); }
    const q = question();
    if (!q) { S.i++; S.page = 0; return ouvrir(); }
    S.choisi = depart();
    // papier rouvert, « pas de montant » gardé : c'est lui qui est montré, jamais un montant lu
    if (sansGarde(q)) { S.direct = true; return aller('ecrire'); }
    S.direct = q.choix.length !== 1 || S.choisi !== null;
    aller(S.choisi !== null ? 'choix' : q.choix.length === 1 ? 'oui' : q.choix.length ? 'choix' : 'ecrire');
  }
  function repondre(valeur) {
    const p = papier(), q = question(), r = { ...(p.reponse || {}), ...(valeur === null ? { inconnu: true } : { inconnu: false, [q.champ]: valeur }) };
    r.complete = valeur !== null && p.questions.every((x) => r[x.champ] !== undefined);
    S.dernier = { i: S.i, champ: q.champ, avant: p.reponse, inconnu: valeur === null, page: S.page, titre: valeur === null ? 'Papier sans réponse' : `${q.champ === 'montant' ? 'Total' : 'Date :'} ${R.texte(q.champ, valeur)} ${q.champ === 'montant' ? 'validé' : 'validée'}`, qui: nom(p) };
    p.reponse = r;
    // papier repris après « je ne sais pas » : il reste hors des totaux tant que toutes ses questions n'ont pas été revues
    envoyer(valeur === null ? { cle: p.cle, inconnu: true } : { cle: p.cle, champ: q.champ, valeur, ...(!r.complete && p.gardee && p.gardee.inconnu ? { inconnu: true } : {}) });
    if (valeur === null || r.complete) { S.i++; S.page = 0; }
    ouvrir();
  }
  /** « pas de montant sur ce papier » : papier fini, rien d'autre à demander, dans aucun total */
  function sansMontant() {
    const p = papier();
    S.dernier = { i: S.i, champ: 'montant', avant: p.reponse, inconnu: false, page: S.page, titre: 'Pas de montant sur ce papier', qui: nom(p) };
    p.reponse = { ...(p.reponse || {}), inconnu: false, sans_montant: true, complete: true };
    envoyer({ cle: p.cle, champ: 'montant', sans_montant: true });
    S.i++; S.page = 0;
    ouvrir();
  }
  function annuler() {
    const d = S.dernier, p = S.papiers[d.i], g = p.gardee || {};
    p.reponse = d.avant; S.i = d.i; S.page = d.page; S.dernier = null;
    // papier rouvert : le serveur reprend ce qu'il gardait, « je ne sais pas » compris ; sinon la réponse est retirée
    if (!d.inconnu) envoyer({ cle: p.cle, champ: d.champ, ...(g[d.champ] !== undefined ? { valeur: g[d.champ] } : d.champ === 'montant' && g.sans_montant ? { sans_montant: true } : { annuler: true }), ...(g.inconnu ? { inconnu: true } : {}) });
    else if (!g.inconnu) envoyer({ cle: p.cle, annuler: true });
    ouvrir();
  }
  /** la flèche revient à la question du même papier, sans rien enregistrer ; depuis la question, aux papiers */
  function reculer() {
    if (S.ecran === 'ecrire' && question().choix.length) { S.choisi = depart(); return aller('choix'); }
    if (S.ecran === 'choix' && !S.direct) { S.choisi = null; return aller('oui'); }
    if (S.ecran === 'liste') return aller('fin');
    return partir();
  }
  /** la page n'est quittée qu'une fois tout enregistré */
  function partir(ou = RETOUR) { terminer(); envoi.then(() => { location.href = ou; }); app.querySelectorAll('button').forEach((b) => { b.disabled = true; }); }
  /** nouvelle visite sur des papiers déjà vus (sans réponse, ou validé à rouvrir), relus au serveur : l'écran part de ce qui est gardé */
  async function revoir(garder) {
    app.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    terminer(); await envoi;
    if (!await charger()) return;
    S.papiers = S.tous.filter((p) => p.reponse && garder(p)).map(R.rouvrir);
    S.papiers.forEach((n) => { S.tous[S.tous.findIndex((p) => p.cle === n.cle)] = n; }); // mêmes papiers dans la liste et à l'écran
    S.i = 0; S.page = 0; S.dernier = null; ouvrir();
  }

  // ——— valeur de l'écran en cours : { valeur, ecrite, note, erreur }
  function valeurEnCours() {
    const p = papier(), q = question();
    if (S.ecran === 'oui') return { valeur: q.choix[0].valeur, note: R.note(p, S.banque, q, q.choix[0].valeur, false) };
    if (S.ecran === 'choix') return S.choisi === null ? { valeur: null } : { valeur: S.choisi, note: R.note(p, S.banque, q, S.choisi, q.choix.some((c) => c.toi && c.valeur === S.choisi)) };
    const d = q.champ === 'montant' ? { valeur: R.lireMontant(S.montant) } : R.lireDate(S.date, aujourdhui());
    return d.valeur ? { valeur: d.valeur, note: R.note(p, S.banque, q, d.valeur, true) } : { valeur: null, erreur: d.erreur };
  }

  // ——— dessin
  const noteHtml = (n) => (n.ton === 'alerte' ? `<div class="note alerte" role="status"><b>${esc(n.gras)}</b> ${esc(n.texte)}</div>` : `<div class="note ${n.ton}">${svg(IC[n.ton])}<span>${esc(n.texte)}</span></div>`);
  const majuscule = (t) => { const x = String(t || '').toLowerCase(); return x.charAt(0).toUpperCase() + x.slice(1); };
  const annulerHtml = (place = true) => (S.dernier ? `<div class="ann"><div><span>${esc(S.dernier.titre)}</span><em>${esc(S.dernier.qui)}</em></div><button data-a="annuler">Annuler</button></div>` : place && S.ecran === 'oui' ? '<div class="place"></div>' : '');
  const menu = () => `<nav class="menu" aria-label="Compta"><a href="/compta">‹ Toutes mes entités</a>${['Accueil', 'Résultats', 'Papiers', 'Agenda', 'Bilan comptable'].map((t, i) => `<a href="/compta?e=${encodeURIComponent(ent)}&amp;o=${i}&amp;an=${an}"${i === 2 ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('')}<a href="/reglages-compta">Réglages</a></nav>`;
  function haut() {
    const n = S.papiers.length, fait = Math.min(S.i, n), compte = S.ecran === 'liste' || !n ? '' : `${Math.min(S.i + 1, n)} / ${n}`;
    return `<div class="haut"><button class="rond" data-a="retour" aria-label="Retour">${svg(IC.retour)}</button><h1>${S.ecran === 'liste' ? 'Papiers validés' : 'Papiers à valider'}</h1><span class="compte">${compte}</span></div><div class="barre"><i style="width:${n ? (100 * fait) / n : 100}%"></i></div>`;
  }
  /** de quel papier il s'agit ; reçu de don : la date demandée d'abord, car le titre est caché pendant la saisie sur un petit écran */
  const legendeHtml = () => `<p class="legende">${[...(duVersement() && question().champ === 'date' ? ['Date du versement'] : []), ...R.legende(papier())].map((t, i) => (i ? `<span>${esc(t)}</span>` : `<b>${esc(t)}</b>`)).join(' · ')}</p>`;
  /** le papier, qui défile sur place ; ses boutons sont dessous, jamais posés dessus */
  const photo = () => `<div class="photo">${legendeHtml()}<div class="defile" tabindex="0" role="group" aria-label="Le papier"><div class="feuille" hidden><img alt="Papier de ${esc(nom(papier()))}"></div></div><div class="etat">Le papier arrive…</div><div class="outils" hidden><div class="pages" hidden><button data-a="page-" aria-label="Page d’avant">‹</button><span></span><button data-a="page+" aria-label="Page d’après">›</button></div>${papier().vue ? `<button class="entiere" data-a="entiere">${S.page ? 'Ticket seul' : 'Page entière'}</button>` : ''}<button class="loupe" data-a="grand">${svg(IC.loupe, 22)}Voir en grand</button></div></div>`;

  /** reçu de don : c'est la date du versement imprimée qui compte, pas celle du reçu */
  const duVersement = () => (/\bdons?\b|m[ée]c[ée]nat/i.test(papier().theme || '') ? ' du versement' : '');

  function ecranOui(q, e) {
    const v = R.texte(q.champ, e.valeur);
    return `<div class="q"><div class="p titre" tabindex="-1">${q.champ === 'montant' ? (papier().avoir ? 'Le total de l’avoir est bien' : 'Le total est bien') : `La date${duVersement()} est bien`}</div><div class="v${v.length > 13 ? ' long' : ''}">${esc(v)} ?</div>${noteHtml(e.note)}</div>
      <div class="bas">${annulerHtml()}<button class="b oui" data-a="valider"${vus.has(papier().cle) ? '' : ' disabled'}>Oui, ${esc(R.avecLe(q.champ, e.valeur))}${e.note.ton === 'alerte' ? '' : '<small>↵ Entrée</small>'}</button><div class="duo"><button class="b" data-a="corriger">Corriger</button><button class="b" data-a="inconnu">Je ne sais pas</button></div><p class="aide">« Je ne sais pas » : papier hors des totaux.</p></div>`;
  }
  function ecranChoix(q, e) {
    const vues = q.choix.filter((c) => c.cadre).length, m = q.champ === 'montant', nl = q.choix.filter((c) => !c.toi).length, plusieurs = nl > 1, deux = { ton: 'info', texte: `${nl > 2 ? 'Trois' : 'Deux'} lectures différentes : ${vues > 1 ? 'regarde les lignes encadrées' : vues ? 'regarde la ligne encadrée' : 'regarde le papier'}.` };
    const n = e.note && (m || e.note.ton === 'alerte') ? e.note : plusieurs ? deux : e.note;
    return `<div class="q"><h2 class="titre" tabindex="-1">${m ? 'Quel est le bon total ?' : `Quelle est la bonne date${duVersement()} ?`}</h2><div class="choix">${q.choix.map((c, i) => `<button class="o" data-a="choisir" data-i="${i}" aria-pressed="${S.choisi === c.valeur}"><span>${esc(R.texte(q.champ, c.valeur))}</span><small>${esc(majuscule(c.intitule))}</small></button>`).join('')}<button class="o t" data-a="ecrire">${m ? 'Autre montant, ou aucun' : 'Écrire une autre date'}</button></div>${n ? noteHtml(n) : ''}</div>
      <div class="bas">${annulerHtml()}<div class="duo">${boutonValider(q, e)}<button class="b" data-a="inconnu">Je ne sais pas</button></div></div>`;
  }
  /** bouton bleu seulement si rien ne contredit la valeur */
  const boutonValider = (q, e) => `<button class="b${e.valeur && e.note.ton !== 'alerte' ? ' oui' : ''}" data-a="valider"${e.valeur && vus.has(papier().cle) ? '' : ' disabled'}>Valider${e.valeur ? ` ${esc(R.avecLe(q.champ, e.valeur))}` : ''}</button>`;
  function ecranEcrire(q, e) {
    const m = q.champ === 'montant', cases = [['j', 'Jour'], ['m', 'Mois'], ['a', 'Année']];
    const champ = m ? `<div class="saisie" role="status" aria-label="Total">${esc(S.montant)}<i></i>€</div>` : `<div class="jma">${cases.map(([k, t]) => `<button data-a="case" data-k="${k}" aria-pressed="${S.sur === k}">${t}<b>${esc(S.date[k])}</b></button>`).join('')}</div>`;
    const touches = ['1', '2', '3', '4', '5', '6', '7', '8', '9', m ? ',' : '', '0', 'effacer'];
    return `<div class="q"><h2 class="titre" tabindex="-1">${m ? 'Écris le total du papier' : `Écris la date${duVersement() || ' du papier'}`}</h2>${champ}${e.note ? noteHtml(e.note) : e.erreur ? noteHtml({ ton: 'alerte', gras: e.erreur, texte: '' }) : S.dernier && !S.montant && !S.date.j ? annulerHtml() : ''}</div>
      <div class="bas"><div class="duo"><button class="b rv" data-a="${q.choix.length ? 'retour' : 'inconnu'}">${q.choix.length ? 'Revoir' : 'Je ne sais pas'}</button>${m && !S.montant ? `<button class="b" data-a="aucun"${vus.has(papier().cle) ? '' : ' disabled'}>${sansGarde(q) ? 'Ta réponse : pas de montant' : 'Pas de montant sur ce papier'}</button>` : boutonValider(q, e)}</div></div>
      <div class="pave">${touches.map((t) => (t ? `<button data-a="touche" data-t="${t}"${t === 'effacer' ? ` aria-label="Effacer">${svg(IC.effacer, 26)}` : `>${t}`}</button>` : '<span class="v"></span>')).join('')}</div>`;
  }
  function ecranFin() {
    const sans = S.tous.filter((p) => p.reponse && p.reponse.inconnu), ok = S.tous.filter((p) => p.reponse && p.reponse.complete);
    return `<div class="fin"><svg class="coche" width="104" height="104" viewBox="0 0 104 104" fill="none" stroke="#157F3C" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="52" cy="52" r="47"/><path d="M33 54l13 13 26-28"/></svg>
      <h2 class="titre" tabindex="-1">${S.tous.length ? 'C’est terminé' : 'Aucun papier à valider'}</h2><p>${ok.length ? `${pl(ok.length, 'papier')} ${ok.length > 1 ? 'validés' : 'validé'}.` : ''}${sans.length ? ` ${sans.length} sans réponse : ${sans.length > 1 ? 'ils n’entrent' : 'il n’entre'} dans aucun total.` : ''}</p></div>
      <div class="bas">${annulerHtml()}<button class="b oui" data-a="quitter">Retour aux papiers</button>${sans.length ? `<button class="b" data-a="sans">${sans.length > 1 ? `Voir les ${sans.length} papiers sans réponse` : 'Voir le papier sans réponse'}</button>` : ''}${ok.length ? '<button class="lien" data-a="liste">Un papier validé peut toujours être rouvert.</button>' : ''}</div>`;
  }
  const ecranListe = () => `<div class="liste">${S.tous.map((p) => (p.reponse && p.reponse.complete ? `<button class="o" data-a="rouvrir" data-cle="${esc(p.cle)}"><div><span>${esc(nom(p))}</span><small>${esc(p.reponse.sans_montant ? 'Pas de montant sur ce papier' : p.questions.filter((q) => p.reponse[q.champ] !== undefined).map((q) => R.texte(q.champ, p.reponse[q.champ])).join(' · '))}</small></div><small>Rouvrir</small></button>` : '')).join('')}</div>`;

  function dessiner(neuf = false) {
    const simple = S.ecran === 'fin' || S.ecran === 'liste', q = simple ? null : question(), e = simple ? null : valeurEnCours();
    const corps = S.ecran === 'fin' ? ecranFin() : S.ecran === 'liste' ? ecranListe() : S.ecran === 'oui' ? ecranOui(q, e) : S.ecran === 'choix' ? ecranChoix(q, e) : ecranEcrire(q, e);
    const avant = app.querySelector('.photo'), vue = `${S.i}|${S.page}`, zone = avant && avant.querySelector('.defile'), ou = zone ? [zone.scrollLeft, zone.scrollTop] : [0, 0];
    const panneau = app.querySelector('.panneau'), haut0 = panneau && !nouveau ? panneau.scrollTop : 0;
    nouveau = false;
    app.innerHTML = `<div class="ecran${S.ecran === 'ecrire' ? ' saisir' : ''}">${menu()}${simple ? '<div class="vide"></div>' : photo()}<main class="panneau">${haut()}${corps}</main></div>`;
    if (haut0) /** @type {any} */ (app.querySelector('.panneau')).scrollTop = haut0;
    if (simple) return;
    // même papier : la photo déjà affichée reste, à l'endroit où elle était (pas de clignotement à chaque touche)
    const neuve = /** @type {any} */ (app.querySelector('.photo'));
    if (avant && !neuf && /** @type {any} */ (avant).dataset.vue === vue) neuve.replaceWith(avant); else neuve.dataset.vue = vue;
    montrerPhoto(e.valeur, ou);
  }

  // ——— le papier
  function ecritSur(im) {
    const v = document.createElement('canvas'), x = v.getContext('2d', { willReadFrequently: true });
    v.width = 400; v.height = Math.max(1, Math.round((400 * im.naturalHeight) / im.naturalWidth));
    if (!x || v.height > 4000) return [0, 1];
    x.drawImage(im, 0, 0, v.width, v.height);
    return R.bords(x.getImageData(0, 0, v.width, v.height).data, v.width, v.height);
  }
  const images = new Map(); // clé|page → promesse { url, l, h, pages }
  const cleImage = (p, page) => `${p.cle}|${page || p.vue || 0}`;
  function image(p, page, neuve = false) {
    const k = cleImage(p, page);
    if (images.has(k)) return images.get(k);
    const lue = (async () => {
      const r = await fetch(`/api/home?op=papier-image&an=${an}&cle=${encodeURIComponent(p.cle)}${page ? `&page=${page}` : p.vue ? `&vue=${encodeURIComponent(p.vue)}` : ''}`, { credentials: 'same-origin', cache: neuve ? 'no-store' : 'default' });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.message || `Le papier ne s’ouvre pas (${r.status}).`); }
      const url = URL.createObjectURL(await r.blob()), im = new Image();
      im.src = url;
      try { await im.decode(); } catch { throw new Error('Ce format d’image ne s’affiche pas ici.'); }
      return { url, l: im.naturalWidth, h: im.naturalHeight, ecrit: ecritSur(im), pages: Number(r.headers.get('X-Pages')) || 1 };
    })().catch((e) => { if (images.get(k) === lue) images.delete(k); throw e; });
    images.set(k, lue);
    return lue;
  }
  /** lignes à encadrer : celle de la valeur en cours ; rien de choisi ou valeur tapée = toutes les valeurs lues */
  const cadresDe = (p, q, valeur, im) => { const c = cadreDe(p, q, valeur, im); return c ? [c] : S.ecran !== 'ecrire' && valeur !== null ? [] : q.choix.map((x) => cadreDe(p, q, x.valeur, im)).filter(Boolean); };
  /** le plus petit cadre qui les contient toutes : c'est lui qui est mis au milieu */
  const autour = (l) => (l.length ? [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...l.map((c) => c[i]))) : null);
  /** ligne d'une valeur, seulement sur la page notée et si l'image a la forme de la page lue par le robot */
  function cadreDe(p, q, valeur, im) {
    const c = q.choix.find((x) => x.valeur === valeur);
    if (!c || !c.cadre || (S.page && (p.vue || S.page !== p.page)) || !p.ratio || Math.abs(im.l / im.h / p.ratio - 1) > 0.02) return null;
    const m = 0.006, [x0, y0, x1, y1] = c.cadre;
    return [Math.max(0, x0 - m), Math.max(0, y0 - m * p.ratio), Math.min(1, x1 + m), Math.min(1, y1 + m * p.ratio)];
  }
  const poserCadres = (feuille, l) => {
    feuille.querySelectorAll('.cadre').forEach((x) => x.remove());
    for (const c of l) { const d = document.createElement('div'); d.className = 'cadre'; d.style.cssText = `left:${c[0] * 100}%;top:${c[1] * 100}%;width:${(c[2] - c[0]) * 100}%;height:${(c[3] - c[1]) * 100}%`; feuille.append(d); }
  };
  let veille = { k: '', refaire: () => {}, fin: () => {} }; // l'image attendue à l'écran
  async function montrerPhoto(valeur, ou) {
    const p = papier(), q = question(), boite = app.querySelector('.photo'), feuille = boite.querySelector('.feuille'), etat = boite.querySelector('.etat');
    // lot 49-1 : image muette depuis 20 s = bandeau ; « Réessayer » en demande une neuve ; l'image tardive s'affiche quand même
    const page = S.page, k = cleImage(p, page), refaire = () => { if (boite.isConnected) montrerPhoto(valeur, ou); };
    if (veille.k === k) veille.refaire = refaire; // même image, écran redessiné : les 20 s continuent
    else {
      veille.fin();
      const v = veille = { k, refaire, fin: QGAttente.veiller(() => { images.delete(k); image(p, page, true).catch(() => {}); v.k = ''; v.refaire(); }, () => !!app.querySelector('.photo')) };
    }
    try {
      const im = await image(p, page).catch((e) => { if (images.has(k)) return image(p, page); throw e; }); // une lecture plus neuve est partie : c'est elle qui décide
      if (veille.k === k) { veille.fin(); veille.k = ''; }
      if (!boite.isConnected) return;
      const cadres = cadresDe(p, q, valeur, im), c = autour(cadres), zone = boite.querySelector('.defile');
      const img = feuille.querySelector('img');
      if (img.src !== im.url) img.src = im.url;
      poserCadres(feuille, cadres);
      feuille.hidden = false; etat.hidden = true; boite.querySelector('.outils').hidden = false;
      const pages = boite.querySelector('.pages');
      if (im.pages > 1 && !(p.vue && !S.page)) {
        const n = S.page || p.page || 1;
        pages.hidden = false; pages.querySelector('span').textContent = `Page ${n} / ${im.pages}`;
        pages.children[0].disabled = n <= 1; pages.children[2].disabled = n >= im.pages; pages.dataset.n = String(n);
      }
      // recadré seulement si la ligne à montrer ou la place a changé ; sinon le papier reste où l'utilisateur l'a mis
      const cadrage = JSON.stringify([zone.clientWidth, c, c && zone.clientHeight]);
      if (boite.dataset.cadrage !== cadrage) {
        const g = R.cadrage({ l: zone.clientWidth, h: zone.clientHeight }, im, c, im.ecrit);
        feuille.style.width = `${im.l * g.k}px`; feuille.style.height = `${im.h * g.k}px`; feuille.style.marginTop = `${Math.max(0, g.y)}px`;
        zone.style.overflowX = g.tout ? 'hidden' : ''; // tout le texte tient : seules des marges blanches dépassent, pas de barre
        boite.dataset.cadrage = cadrage; ou = [-g.x, -g.y];
      }
      [zone.scrollLeft, zone.scrollTop] = ou;
      // rien ne se valide avant que le papier soit à l'écran
      if (!vus.has(p.cle)) { vus.add(p.cle); verrou = Math.max(verrou, Date.now() + VERROU); const b = app.querySelector('[data-a="valider"]'); if (b) /** @type {any} */ (b).disabled = !valeurEnCours().valeur; const s = app.querySelector('[data-a="aucun"]'); if (s) /** @type {any} */ (s).disabled = false; }
      const suivant = S.papiers[S.i + 1];
      if (suivant) image(suivant, 0).catch(() => {}); // papier suivant prêt d'avance
    } catch (e) { if (veille.k === k) { veille.fin(); veille.k = ''; } if (boite.isConnected) etat.innerHTML = `<div>${esc(String((e && e.message) || e))}<button class="b" data-a="image">Rouvrir le papier</button></div>`; }
  }
  async function voirEnGrand() {
    const p = papier(), q = question(), e = valeurEnCours(), im = await image(p, S.page), d = document.createElement('div');
    grand = true;
    d.className = 'plein'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<p>${esc(S.ecran === 'oui' ? `${q.champ === 'montant' ? 'Le total' : 'La date'} est bien ${R.texte(q.champ, e.valeur)} ?` : q.champ === 'montant' ? 'Quel est le total du papier ?' : `Quelle est la date${duVersement() || ' du papier'} ?`)}</p>${legendeHtml()}<div class="defile" tabindex="0"><div class="feuille"><img alt="Papier de ${esc(nom(p))}"></div></div><div class="zoom"><button aria-label="Réduire">−</button><button aria-label="Agrandir">+</button></div><button class="b">Fermer</button>`;
    document.body.append(d);
    const z = d.querySelector('.defile'), f = d.querySelector('.feuille'), cadres = cadresDe(p, q, e.valeur, im), c = autour(cadres);
    f.querySelector('img').src = im.url;
    poserCadres(f, cadres);
    const base = z.clientWidth / im.l;
    let k = 0;
    // le point visé (x, y : place dans la fenêtre) reste sous le doigt ou la souris
    const zoomer = (n, x = z.clientWidth / 2, y = z.clientHeight / 2) => {
      const nk = Math.min(base * 8, Math.max(Math.min(base, z.clientHeight / im.h), n)), r = k ? nk / k : 1, sx = z.scrollLeft, sy = z.scrollTop;
      k = nk; f.style.width = `${im.l * k}px`; f.style.height = `${im.h * k}px`;
      z.scrollLeft = (sx + x) * r - x; z.scrollTop = (sy + y) * r - y;
    };
    zoomer(Math.min(Math.max(1, base / 3), c ? R.cadrage({ l: z.clientWidth, h: z.clientHeight }, im, c).k : base));
    if (c) { z.scrollLeft = ((c[0] + c[2]) / 2) * im.l * k - z.clientWidth / 2; z.scrollTop = ((c[1] + c[3]) / 2) * im.h * k - z.clientHeight / 2; }
    const fermer = () => { grand = false; d.remove(); document.removeEventListener('keydown', touche, true); verrou = Date.now() + VERROU; const l = /** @type {any} */ (app.querySelector('.loupe')); if (l) l.focus(); };
    const touche = (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); fermer(); }
      if (ev.key === 'Tab') { const l = [...d.querySelectorAll('.defile,button')], i = l.indexOf(document.activeElement); ev.preventDefault(); /** @type {any} */ (l[(i + (ev.shiftKey ? l.length - 1 : 1)) % l.length]).focus(); }
    };
    document.addEventListener('keydown', touche, true);
    const [moins, plus, fin] = d.querySelectorAll('button');
    moins.addEventListener('click', () => zoomer(k / 1.4)); plus.addEventListener('click', () => zoomer(k * 1.4)); fin.addEventListener('click', fermer);
    z.addEventListener('wheel', (ev) => { ev.preventDefault(); const b = z.getBoundingClientRect(); zoomer(k * Math.exp(-ev.deltaY / 400), ev.clientX - b.left, ev.clientY - b.top); }, { passive: false });
    let depart = 0, k0 = 1;
    const ecart = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    z.addEventListener('touchstart', (ev) => { if (ev.touches.length === 2) { depart = ecart(ev.touches); k0 = k; } }, { passive: true });
    z.addEventListener('touchmove', (ev) => { if (ev.touches.length !== 2 || !depart) return; ev.preventDefault(); const b = z.getBoundingClientRect(), t = ev.touches; zoomer((k0 * ecart(t)) / depart, (t[0].clientX + t[1].clientX) / 2 - b.left, (t[0].clientY + t[1].clientY) / 2 - b.top); }, { passive: false });
    fin.focus();
  }

  // ——— gestes
  function taper(t) {
    if (question().champ === 'montant') { S.montant = R.taperMontant(S.montant, t); if (!S.montant) efface = Date.now(); }
    else { const r = R.taperDate(S.date, S.sur, t); S.date = r.x; S.sur = r.sur; }
    dessiner();
  }
  function faire(b) {
    const a = b.dataset.a;
    if (Date.now() < verrou || echec) return undefined;
    // frappe au pavé : elle ne réarme pas le délai (chiffres tapés vite)
    if (a === 'touche') return taper(b.dataset.t);
    if (a === 'retour') return reculer();
    if (a === 'image') return dessiner(true);
    if (a === 'quitter') return partir();
    if (a === 'annuler') return annuler();
    if (a === 'sans') return revoir((p) => p.reponse.inconnu);
    if (a === 'liste') { S.dernier = null; return aller('liste'); }
    if (a === 'rouvrir') return revoir((p) => p.cle === b.dataset.cle);
    if (a === 'grand') return voirEnGrand();
    if (a === 'page-' || a === 'page+') { S.page = Number(b.parentElement.dataset.n) + (a === 'page+' ? 1 : -1); return dessiner(); }
    // ticket montré seul : la page entière reste à un clic, sans cadre
    if (a === 'entiere') { S.page = S.page ? 0 : papier().page; return dessiner(); }
    if (a === 'inconnu') return repondre(null);
    // montant effacé à l'instant : ce bouton vient de prendre la place de « Valider »
    if (a === 'aucun') return Date.now() < efface + VERROU ? undefined : sansMontant();
    if (a === 'corriger') { S.dernier = null; return aller('choix'); }
    if (a === 'ecrire') { S.dernier = null; return aller('ecrire'); }
    if (a === 'case') { S.sur = b.dataset.k; S.date = { ...S.date, [S.sur]: '' }; return dessiner(); }
    if (a === 'choisir') { S.choisi = question().choix[Number(b.dataset.i)].valeur; verrou = Date.now() + VERROU; return dessiner(); }
    if (a === 'valider') { const e = valeurEnCours(); if (e.valeur && vus.has(papier().cle)) return repondre(e.valeur); }
    return undefined;
  }
  // liens du menu : tout est enregistré avant de partir
  document.addEventListener('click', (ev) => { const l = ev.target instanceof Element ? ev.target.closest('.menu a') : null; if (l && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && (attente.length || recalculer)) { ev.preventDefault(); partir(/** @type {any} */ (l).href); } });
  document.addEventListener('click', (ev) => { const b = ev.target instanceof Element ? ev.target.closest('[data-a]') : null; if (b && !grand && !(/** @type {any} */ (b).disabled)) faire(b); });
  document.addEventListener('keydown', (ev) => {
    if (grand || echec || !['oui', 'choix', 'ecrire'].includes(S.ecran) || !S.papiers.length) return;
    if (ev.key === 'Enter') {
      const surBouton = document.activeElement instanceof HTMLElement && document.activeElement.matches('button,a');
      if (ev.repeat || Date.now() < verrou) { ev.preventDefault(); return; }
      // une valeur contredite ne se valide qu'en touchant son bouton
      if (!surBouton) { const b = /** @type {any} */ (app.querySelector('.b.oui[data-a="valider"]')); if (b && !b.disabled && valeurEnCours().note.ton !== 'alerte') { ev.preventDefault(); faire(b); } }
    } else if (S.ecran === 'ecrire' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const t = /^\d$/.test(ev.key) ? ev.key : ev.key === ',' || ev.key === '.' ? ',' : ev.key === 'Backspace' ? 'effacer' : '';
      if (t) { ev.preventDefault(); taper(t); }
    }
  });
  // fenêtre redimensionnée : tout est redessiné, la ligne encadrée revient au milieu (petits écarts de hauteur ignorés : barres du téléphone)
  let taille = [innerWidth, innerHeight];
  addEventListener('resize', () => { if ((innerWidth !== taille[0] || Math.abs(innerHeight - taille[1]) > 100) && S.papiers.length && !grand) { taille = [innerWidth, innerHeight]; dessiner(); } });
  // page fermée : ce qui reste part en un seul envoi, dans l'ordre ; réécrire deux fois la même réponse ne change rien
  addEventListener('pagehide', () => { if (recalculer) { recalculer = false; attente.push({ terminer: true }); } if (attente.length) poster({ suite: attente }).catch(() => {}); });
  addEventListener('beforeunload', (ev) => { if (attente.some((x) => !x.terminer)) ev.preventDefault(); });
  addEventListener('pageshow', (ev) => { if (ev.persisted) location.reload(); });

  /** liste des papiers de l'année ; un échec est dit à l'écran, rien d'autre n'est montré */
  async function charger() {
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), ATTENTE_MAX);
    try {
      const r = await fetch(`${API}&an=${an}&domaine=${encodeURIComponent(ent)}`, { credentials: 'same-origin', cache: 'no-store', signal: arret.signal }), j = await r.json().catch(() => ({}));
      if (arret.signal.aborted) throw new Error('réponse coupée');
      if (r.status === 401) { app.innerHTML = '<p class="attente">Reconnecte-toi à <a href="/" style="text-decoration:underline">Mon QG</a>, puis reviens ici.</p>'; return false; }
      if (!r.ok || !Array.isArray(j.papiers)) throw new Error(j.message || `Le serveur a répondu ${r.status}.`);
      S.banque = j.banque; S.tous = j.papiers.map((p) => ({ ...p, an: Number(an) }));
      return true;
    } catch (e) {
      S.papiers = []; // rien n'est redessiné par-dessus ce message
      const cause = arret.signal.aborted ? 'le serveur met trop de temps à répondre.' : esc(String((e && e.message) || e));
      app.innerHTML = `<div class="attente" role="alert"><p>Les papiers ne s’affichent pas : ${cause}</p><button class="b oui">Réessayer</button><p><a href="${RETOUR}" style="text-decoration:underline">Retour aux papiers</a></p></div>`;
      const b = /** @type {any} */ (app.querySelector('button'));
      b.addEventListener('click', () => { app.innerHTML = '<p class="attente">Chargement…</p>'; demarrer(); }, { once: true });
      b.focus();
      return false;
    } finally { clearTimeout(minuteur); }
  }
  /** visite depuis le début : au chargement de la page et après « Réessayer » (jamais tout seul : la base est peut-être saturée) */
  async function demarrer() {
    if (!await charger()) return;
    S.papiers = S.tous.filter((p) => R.question(p)); S.i = 0; S.page = 0; S.dernier = null;
    if (S.papiers.length) ouvrir(); else aller('fin');
  }
  demarrer();
})();
