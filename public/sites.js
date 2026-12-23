/* global QGAttente */
// Écran « Sites et sources » (COL14, V7, 06/12/2026) : tableau des sites (une ligne par site, 7 colonnes du Word + « Mail qui reçoit », aucune colonne mot
// de passe), ajout / modification / retrait sans toucher au code, colonne « Description » de Franck écrite telle quelle,
// onglet « Ce qu'on va chercher » (attendus, trouvés, manquants par site) et extraction du Word. Tout est calculé par le
// serveur (/api/home?op=sites) : l'écran ne compte rien et ne pose aucun statut. `html` et `htmlChercher` sont pures (testées).
(function (racine) {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); const PRENOM = esc(((racine && racine.QG_REGLAGES) || {}).prenom || ''); // 07/12 (T13) : lu dans public/reglages.js
  const COULEUR = { 'introuvable (décidé)': 'decide', 'vérifié': 'vert', complet: 'vert', 'non vérifié': 'gris', 'à revérifier': 'rouge', 'compte clos': 'gris', manque: 'rouge', 'sans site': 'rouge', 'contrôle impossible': 'gris', 'à venir': 'gris', 'aucun document attendu': 'gris' };
  const pastille = (etat, texte) => `<span class="etat ${COULEUR[etat] || 'gris'}">${esc(texte || etat)}</span>`;
  const onglets = (actif) => `<nav class="onglets"><button data-onglet="sites" class="${actif === 'sites' ? 'actif' : ''}">Sites</button><button data-onglet="chercher" class="${actif === 'chercher' ? 'actif' : ''}">Ce qu’on va chercher</button><button data-onglet="passage" class="${actif === 'passage' ? 'actif' : ''}">Fiches de passage</button><button data-onglet="agenda" class="${actif === 'agenda' ? 'actif' : ''}">Agenda</button></nav>`;

  function formulaire(t) {
    const champ = (k, titre, type = 'text') => `<label>${esc(titre)}<input name="${k}" type="${type}" autocomplete="off"></label>`;
    return `<section class="carte2"><h3>Ajouter ou modifier un site</h3><p>Aucun mot de passe ni code ici : ils restent dans ton gestionnaire de mots de passe. Un site ajouté commence « non vérifié » ; une modification le repasse « à revérifier ».</p>
      <form class="ajout" id="fiche"><input type="hidden" name="id">${champ('site', 'Site')}${champ('connexion', 'Adresse de connexion (page de login)', 'url')}${champ('identifiant', 'Identifiant')}
      ${champ('mode', 'Mode de connexion (ex. code SMS, FranceConnect, mail)')}<label>Module concerné<select name="module">${t.modules.map((m) => `<option>${esc(m)}</option>`).join('')}</select></label>${champ('paiement', 'Source de paiement (compte, carte, PayPal)')}
      <button class="bouton" type="submit">Enregistrer</button></form><p id="message"></p></section>`;
  }

  // 07/12 (V1) : source d'une valeur de la fiche (page lue et date) ; « payé par » lu dans les relevés, à côté de la colonne de Franck
  const jjmm = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
  const sourceDe = (s, k) => { const e = s.sources && s.sources[k]; if (!e) return ''; const u = e.source && e.source.site; return `<br><small>source : ${/^https:\/\//.test(String(u)) ? `<a class="lien" href="${esc(u)}" target="_blank" rel="noopener">page lue</a>` : esc(u)} le ${esc(jjmm(e.date))}</small>`; };
  // 07/12 : case sûre (valeur avec sa source vérifiée et sa date, calculé par le serveur) = vert très léger ; au survol : source et date
  const td = (s, k) => { const c = s.surete && s.surete[k]; return c && c.sure ? `<td class="txt sure" style="background:#E2F0D9" title="${esc(`source : ${c.source} ; le ${jjmm(c.date)}`)}">` : '<td class="txt">'; };
  const mailCase = (s) => (s.mail ? `${esc(s.mail.valeur)}<br><small>mail de ${esc(s.mail.source.de)} reçu le ${esc(jjmm(s.mail.source.recu_le))}</small>${s.mail.boite && !s.mail.boite.lue ? `<br><small class="erreur">${esc(s.mail.boite.note)}</small>` : ''}` : `<small>${esc(s.mailVide || 'aucun mail trouvé')}</small>`);
  const releve = (p) => (p ? `<br><small>relevé : ${esc(p.moyen)} le ${esc(jjmm(p.date))} (${esc(p.source.ligne)})${p.aVerifier ? ` — <b>à vérifier</b> : ${esc(p.aVerifier)}` : ''}</small>` : '');

  /** @param {any} t réponse de /api/home?op=sites */
  function html(t) {
    const lignes = t.sites.map((s) => `<tr data-id="${esc(s.id)}"${s.clos ? ' class="barre"' : ''}>
      ${td(s, 'site')}<b>${esc(s.site)}</b><br>${pastille(s.statut)}${s.ecartEtPanne ? `<br><small class="erreur">écart + contrôle impossible depuis le ${esc(String(s.controleImpossibleDepuis).slice(0, 10).split('-').reverse().join('/'))}</small>` : ''}${s.alerte ? '<br><small class="erreur">alerte : contrôle impossible depuis plus de 7 jours</small>' : ''}${s.robot && s.robot.acces === 'franck' ? `<br><small>robot : à faire par ${PRENOM} (${esc(s.robot.raisons.join(' ; '))})</small>` : ''}${s.robot && s.robot.acces === 'validation' ? `<br><small>robot + validation de ${PRENOM} (${esc(s.robot.validation || '')})</small>` : ''}${s.champsManquants.length ? `<br><small>à remplir : ${esc(s.champsManquants.join(', '))}</small>` : ''}${s.clos ? `<br><small>clos le ${esc(String(s.clos.le).slice(0, 10))} : ${esc(s.clos.raison)}</small>` : ''}${!s.clos && s.prochainPassage ? `<br><small>prochain passage : ${esc(jj(s.prochainPassage))}</small>` : ''}</td>
      ${td(s, 'connexion')}${s.connexion ? `<a class="lien" href="${esc(s.connexion)}" target="_blank" rel="noopener">${esc(s.connexion)}</a>` : ''}${sourceDe(s, 'connexion')}</td>${td(s, 'identifiant')}${esc(s.identifiant)}</td>${td(s, 'mode')}${esc(s.mode)}</td>${td(s, 'module')}${esc(s.module)}</td>${td(s, 'paiement')}${esc(s.paiement || (s.surete && s.surete.paiement && s.surete.paiement.sure ? '' : 'À relever'))}${releve(s.payeParReleve)}</td>${td(s, 'mail')}${mailCase(s)}</td>
      <td class="txt desc"><textarea data-description="${esc(s.id)}">\n${esc(s.description)}</textarea><button class="bouton" data-enregistrer="${esc(s.id)}">Garder ma description</button></td>
      <td class="txt">${s.clos ? '' : `<button class="bouton" data-modifier="${esc(s.id)}">Modifier</button> <button class="bouton" data-retirer="${esc(s.id)}">Retirer</button>`}</td></tr>`).join('');
    const tete = t.colonnes.map((c) => `<th class="txt">${esc(c.titre)}</th>`).join('');
    // COL14 : comparaison avec le Word de Franck (l'outil fait foi) ; « aucun écart » seulement si le Word a été relu en entier et récemment
    const tw = t.word || { relu: false, texte: 'Word pas relu', raison: 'aucun relevé du Word' };
    const nonComp = tw.nonComparees && tw.nonComparees.length ? `<p><small>Colonnes non comparées (absentes du Word) : ${esc(tw.nonComparees.join(', '))}</small></p>` : '';
    const sautees = tw.unesCellules ? `<p><small>${esc(tw.unesCellules)} ligne(s) d’une seule cellule sur toute la largeur, qui ne sont pas des titres de section connus, pas relevée(s) : à vérifier dans ton Word</small></p>` : '';
    const noteBouton = (x) => `<li>${esc(x.ou)} (${x.quoi === 'paragraphe' ? 'paragraphe hors tableau' : 'ligne d’une seule cellule'}) ${x.masque ? '<b>contient du texte masqué : affiche-le dans Word</b>' : x.special ? '<b>contenu spécial (équation, CDATA, commentaire ou style inconnu) : vérifie-le dans Word</b>' : x.vide ? '<b>texte illisible pour le robot : vérifie-le dans Word</b>' : `<button class="bouton" data-note-word="${esc(x.ou)}" data-releve="${esc(tw.releveLu)}">C’est une note, pas un site</button>`}</li>`;
    const aVerif = tw.aVerifier && tw.aVerifier.length ? `<p>À vérifier dans ton Word (le texte reste sur le PC) :</p><ul>${tw.aVerifier.map(noteBouton).join('')}</ul>` : '';
    const ignores = tw.ignores ? `<p><small>${esc(tw.ignores)} élément(s) ignoré(s) (validés par ${PRENOM} : « c’est une note, pas un site »)</small></p>` : '';
    const nonVerif = tw.horsTableaux ? `<p><small>${esc(tw.horsTableaux)} paragraphe(s) hors tableau, pas relu(s) : à vérifier dans ton Word</small></p>` : '';
    const sansDate = tw.datesNonComparees && tw.datesNonComparees.length ? `<p><small>Date de clôture non comparée (absente du Word) : ${esc(tw.datesNonComparees.join(', '))}</small></p>` : '';
    const fichierLu = tw.fichier ? `<p><small>Fichier : ${esc(tw.fichier)}${tw.dateFichier ? `, enregistré le ${esc(tw.dateFichier)}` : ''}${tw.luParis ? ` · relu le ${esc(tw.luParis)}` : ''}</small></p>` : '';
    const ecart = (e) => `<li>${e.site ? `<b>${esc(e.site)}</b>` : ''}${e.colonne ? ` · ${esc(e.colonne)}` : ''} : ${esc(e.quoi)}${'word' in e ? ` <small>(Word : « ${esc(e.word)} » ; outil : « ${esc(e.outil)} »)</small>` : ''}</li>`;
    const listeEcarts = (ecarts) => (ecarts && ecarts.length ? `<ul>${ecarts.map(ecart).join('')}</ul>` : '');
    const word = !tw.relu ? `<section class="carte2"><h3 class="erreur">${esc(tw.texte || 'Word pas relu')}</h3><p>${esc(tw.raison || 'aucun relevé du Word')}. Rien n’est dit « sans écart » tant que le robot du PC n’a pas relu tout ton Word (pc/passage-sites.bat).</p>${fichierLu}${nonComp}${sautees}${sansDate}${nonVerif}${aVerif}${ignores}${tw.partiel && tw.ecarts && tw.ecarts.length ? `<p>Écarts déjà vus dans la partie lue (${tw.ecarts.length}) :</p>${listeEcarts(tw.ecarts)}` : ''}</section>`
      : `<section class="carte2"><h3${tw.ecarts.length ? ' class="erreur"' : ''}>Word relu : ${tw.ecarts.length ? `${tw.ecarts.length} écart(s) avec l’outil` : 'aucun écart avec l’outil'}</h3>${fichierLu}${nonComp}${sautees}${sansDate}${nonVerif}${ignores}<p>L’outil fait foi. Ta colonne « Description » n’est jamais comparée ; le mot de passe ne quitte jamais le PC, et les autres cases du Word seulement en empreinte (« différent », sans la valeur).</p>${listeEcarts(tw.ecarts)}</section>`;
    return `<header class="haut"><h1>Sites et sources</h1><p>Une ligne par site. Le Word « Collecte compta ${new Date().getFullYear()} - sites et sources » est une extraction de ce tableau ; ta colonne « Description » y est recopiée telle quelle.</p></header>
      ${onglets('sites')}<section class="carte2"><h3>${t.sites.filter((s) => !s.clos).length} site(s) ouverts</h3>
      ${t.cases ? `<p><b>${t.cases.sures} cases sûres sur ${t.cases.total}</b> (vert = information vérifiée avec sa source ; ta colonne « Description » n’est jamais comptée)</p>` : ''}
      <p>${t.casesSansSite ? `${t.casesSansSite} case(s) de collecte n’ont pas encore de site (voir « Ce qu’on va chercher »).` : 'Chaque case de collecte a son site.'}${t.casesSansDate ? ` <b>${t.casesSansDate} case(s) sans date de passage</b> (voir « Agenda »).` : ''} <button class="bouton" data-word="1">Extraire le Word</button> <button class="bouton" data-completer="1">Compléter les cases vides depuis la liste de départ</button></p>
      <div class="defile"><table class="chiffres liste"><thead><tr>${tete}<th></th></tr></thead><tbody>${lignes || '<tr><td class="txt" colspan="9">Aucun site pour l’instant.</td></tr>'}</tbody></table></div></section>
      ${word}${formulaire(t)}<p><a class="lien" href="/comptes">← Mes comptes</a></p>`;
  }

  /** @param {any} c réponse de /api/home?op=sites&vue=chercher */
  function htmlChercher(c) {
    const t = c.total;
    const ligne = (d) => `<tr><td class="txt"><b>${esc(d.type)}</b><br><small>${esc(d.moduleNom)}${d.ou ? ` · ${esc(d.ou)}` : ''}</small></td><td class="txt">${esc(d.frequence)}</td><td>${d.attendus}</td><td>${d.trouves == null ? '—' : d.trouves}</td><td>${d.manquants == null ? '—' : d.manquants}</td><td class="txt">${pastille(d.etat)}</td><td class="txt">${d.prochainPassage ? esc(jj(d.prochainPassage.date)) : '—'}</td></tr>`;
    const tete = `<thead><tr><th class="txt">Document</th><th class="txt">Fréquence</th><th>Attendus</th><th>Trouvés</th><th>Manquants</th><th class="txt">État</th><th class="txt">${esc((c.passages && c.passages.titre) || 'Prochain passage')}</th></tr></thead>`;
    const blocs = c.parSite.map((s) => `<section class="carte2"><h3>${esc(s.site)} <small>(${esc(s.module)})</small></h3>${s.champsManquants.length ? `<p>Fiche à compléter : ${esc(s.champsManquants.join(', '))}</p>` : ''}
      ${s.docs.length ? `<div class="defile"><table class="chiffres liste">${tete}<tbody>${s.docs.map(ligne).join('')}</tbody></table></div>` : '<p>Aucun document attendu rattaché.</p>'}</section>`).join('');
    const choix = `<option value="">rattacher à…</option>${c.sitesOuverts.map((s) => `<option value="${esc(s.id)}">${esc(s.site)}</option>`).join('')}`;
    const sans = c.sansSite.length ? `<section class="carte2"><h3>Sans site : ${c.sansSite.length} case(s) en manque</h3><p>Chaque case « toi », « mail » ou « robot » doit renvoyer à un site.</p><div class="defile"><table class="chiffres liste">${tete}<tbody>${c.sansSite.map((d) => ligne(d).replace('</tr>', `<td class="txt"><select data-rattacher="${esc(d.cle)}">${choix}</select></td></tr>`)).join('')}</tbody></table></div></section>` : '';
    return `<header class="haut"><h1>Ce qu’on va chercher en ${c.an}</h1><p>Attendus <b>${t.attendus}</b> · trouvés <b>${t.trouves}</b> · manquants <b>${t.manquants}</b> · à venir ${t.aVenir}${t.nonVerifies ? ` · non vérifiés ${t.nonVerifies}` : ''}${t.introuvables ? ` · introuvables (décidé) ${t.introuvables}` : ''}${t.nonControles ? ` · non contrôlés ${t.nonControles}` : ''}${t.casesSansSite ? ` · <b>${t.casesSansSite} case(s) sans site</b>` : ''}</p>
      ${c.erreurs.length ? `<p class="erreur">${esc(c.erreurs.join(' ; '))} : « contrôle impossible », ni vert ni rouge.</p>` : ''}</header>${onglets('chercher')}${sans}${blocs}<p><a class="lien" href="/comptes">← Mes comptes</a></p>`;
  }

  /** @param {any} p réponse de /api/home?op=sites&vue=passage (V7) : ce que le robot de séance va chercher, site par site (jamais de mot de passe) */
  function htmlPassage(p) {
    const t = p.total;
    const doc = (d) => `<li><b>${esc(d.type)}</b> ${esc(d.periode)}${(p.annees || []).length > 1 ? ` <small>(papiers ${esc(d.an)})</small>` : ''} <small>${esc(d.moduleNom || d.module)} · ${esc(d.pourquoi)}${d.passage ? ` · passage le ${esc(jj(d.passage))}` : ''}</small></li>`;
    const fiche = (f) => `<section class="carte2"><h3>${esc(f.site)} <small>(${esc(f.module)})</small> ${pastille(f.vert ? 'vérifié' : f.statut === 'vérifié' ? 'manque' : f.statut, f.vert ? 'vert' : f.statut === 'vérifié' ? 'vérifié, documents à chercher' : f.statut)}${f.aFaireParFranck ? ` <span class="etat rouge">à faire par ${PRENOM}</span>` : ''}${f.validationFranck ? ` <span class="etat">robot + validation de ${PRENOM}</span>` : ''}</h3>
      <p>Mode de connexion : ${esc(f.mode || '—')}${f.identifiant ? ` · identifiant : ${esc(f.identifiant)}` : ''}${f.connexion ? ` · <a class="lien" href="${esc(f.connexion)}" target="_blank" rel="noopener">page de connexion</a>` : ''} · ${esc(f.lecture)}</p>
      ${f.raisons.length ? `<p class="erreur">${esc(f.raisons.join(' ; '))}</p>` : ''}${f.validation ? `<p><b>${esc(f.validation)}</b></p>` : ''}${f.avertissement ? `<p><small>${esc(f.avertissement)}</small></p>` : ''}
      ${f.aChercher.length ? `<ul>${f.aChercher.map(doc).join('')}</ul>` : '<p>Rien à chercher pour l’instant.</p>'}</section>`;
    return `<header class="haut"><h1>Fiches de passage ${esc((p.annees || [p.an]).join(' et '))}</h1><p>${t.sites} site(s) · robot ${t.robot} · robot + validation de ${PRENOM} ${t.validation || 0} · à faire par ${PRENOM} ${t.franck} · ${t.aChercher} document(s) à chercher · verts ${t.verts}${t.nonVerifies ? ` · <b>${t.nonVerifies} site(s) pas vérifiés (jamais verts)</b>` : ''}${p.sansSite.length ? ` · <b>${p.sansSite.length} case(s) sans site</b>` : ''}</p>
      <ul>${p.regles.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>${p.erreurs.length ? `<p class="erreur">${esc(p.erreurs.join(' ; '))} : « contrôle impossible », ni vert ni rouge.</p>` : ''}</header>
      ${onglets('passage')}${p.fiches.map(fiche).join('')}<p><a class="lien" href="/comptes">← Mes comptes</a></p>`;
  }

  const jj = (d) => `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}/${String(d).slice(0, 4)}`;
  /** @param {any} a réponse de /api/home?op=sites&vue=agenda (COL13) : passages de collecte groupés par jour */
  function htmlAgenda(a) {
    const t = a.total;
    const alertes = a.alertes.length ? `<section class="carte2"><h3 class="erreur">${t.casesSansDate} case(s) sans date de passage${a.alertes.length > t.casesSansDate ? ` · ${a.alertes.length - t.casesSansDate} document(s) sans passage à venir` : ''}</h3><ul>${a.alertes.map((x) => `<li>${esc(x.nom)} <small>(${esc(x.cle)}${x.periode ? ` · ${esc(x.periode)}` : ''})</small> : ${esc(x.raison)}</li>`).join('')}</ul></section>` : '';
    const jours = a.jours.map((j) => `<section class="carte2"><h3>${esc(jj(j.date))}${j.seance ? ' · <span class="etat rouge">séance à code</span>' : ''} <small>${esc(j.sources.join(', '))}</small></h3><ul>${j.passages.map((p) => `<li><b>${esc(p.nom)}</b> ${esc(p.periode)} <small>${esc(p.module)} · ${esc(p.regle)}, sorti le ${esc(jj(p.sortie))}${p.fin ? ` · jusqu’au ${esc(jj(p.fin))}` : ''}</small></li>`).join('')}</ul></section>`).join('');
    return `<header class="haut"><h1>Agenda de la collecte</h1><p>${t.dates} document(s) sur ${t.documents} ont leur prochain passage${t.casesSansDate ? ` · <b>${t.casesSansDate} case(s) sans date de passage</b>` : ''}. Passage = sortie du papier + délai de sa source (banque : le lendemain du relevé ; Cleerz : du 8 au 10 ; facture : le lendemain ; échéance). Sources à code : séances groupées, jamais après la limite d’une case qu’elles couvrent (début et fin de mois).</p></header>
      ${onglets('agenda')}${alertes}${jours || '<p>Aucun passage prévu.</p>'}<p><a class="lien" href="/comptes">← Mes comptes</a></p>`;
  }

  /**
   * Brouillons de Description (2e contre-relecture du 06/12) : textes tapés à l'écran et pas encore enregistrés, gardés quand
   * une autre action redessine la page. valeurs : { id: texte de la zone } ; sites : sites affichés (Description d'origine).
   */
  function brouillonsDe(valeurs, sites) {
    const o = {};
    for (const [id, v] of Object.entries(valeurs || {})) { const s = (sites || []).find((x) => x.id === id); if (s && v !== String(s.description).replace(/\r\n?/g, '\n')) o[id] = v; }
    return o;
  }

  racine.QGSites = { html, htmlChercher, htmlAgenda, htmlPassage, brouillonsDe };
  if (typeof document === 'undefined') return;
  const app = /** @type {HTMLElement} */ (document.getElementById('app'));
  let vue = ['chercher', 'agenda', 'passage'].includes(String(new URLSearchParams(location.search).get('vue'))) ? String(new URLSearchParams(location.search).get('vue')) : 'sites', donnees = null;
  let brouillons = {}, fiche = null; // Descriptions tapées non enregistrées, fiche du formulaire gardée après un refus 409
  const api = (corps) => fetch('/api/home?op=sites', { method: corps ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined });
  const lire = async (r) => { if (r.status === 401) throw Object.assign(new Error('connecte-toi d’abord sur Mes comptes'), { status: 401 }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erreur || j.message || `Erreur ${r.status}`), { status: r.status }); return j; };
  function garder() {
    if (!donnees || !donnees.sites) return;
    const valeurs = Object.fromEntries([...app.querySelectorAll('textarea[data-description]')].map((z) => [/** @type {HTMLElement} */ (z).dataset.description, /** @type {HTMLTextAreaElement} */ (z).value]));
    brouillons = { ...brouillons, ...brouillonsDe(valeurs, donnees.sites) };
  }
  function remettre() {
    for (const [id, v] of Object.entries(brouillons)) { const z = /** @type {HTMLTextAreaElement | null} */ (app.querySelector(`textarea[data-description="${CSS.escape(id)}"]`)); if (z) { z.value = v; z.title = 'brouillon non enregistré'; } }
    const f = /** @type {HTMLFormElement | null} */ (document.getElementById('fiche'));
    if (f && fiche) for (const [k, v] of Object.entries(fiche)) { const e = /** @type {any} */ (f.elements.namedItem(k)); if (e) e.value = v; }
  }
  let tour = 0; // lot 49-1 : une réponse plus ancienne que la dernière demandée n'affiche rien ; bandeau « Réessayer » : attente-max.js
  function afficher() {
    const moi = ++tour;
    garder(); QGAttente.oublier();
    app.innerHTML = '<p class="charge">Chargement…</p>';
    const url = vue === 'sites' ? '/api/home?op=sites' : `/api/home?op=sites&vue=${vue}`;
    QGAttente.suivre(fetch(url, { credentials: 'same-origin', cache: 'no-store' }).then(lire), afficher).then((j) => { if (moi !== tour) return; if (j.sites) donnees = j; else donnees = { ...j, sites: donnees && donnees.sites }; app.innerHTML = vue === 'chercher' ? htmlChercher(j) : vue === 'agenda' ? htmlAgenda(j) : vue === 'passage' ? htmlPassage(j) : html(j); if (vue === 'sites') remettre(); })
      .catch((e) => { if (moi === tour) app.innerHTML = `<p class="erreur">Indisponible : ${esc(e.message)}</p>`; });
  }
  const agir = (corps) => api(corps.action === 'description' ? corps : { ...corps, version: donnees && donnees.version }).then(lire).then((j) => {
    if (j && j.avertissement) alert(`Site enregistré. ${j.avertissement}`); // V7 : mode qui n’est pas une connexion propre
    if (j && Array.isArray(j.completes)) alert(j.completes.length ? `Complété : ${j.completes.map((c) => `${c.site} (${c.champs.join(', ')})`).join(' ; ')}` : 'Rien à compléter : aucune case vide n’a de valeur avec sa source dans la liste de départ.');
    if (corps.action === 'description') { delete brouillons[corps.id]; const s = donnees.sites.find((x) => x.id === corps.id); if (s) s.description = corps.texte; }
    if (corps.fiche) fiche = null;
    afficher();
  }).catch((e) => {
    // 409 : la page est rechargée (version à jour) ; la fiche tapée et les Descriptions non enregistrées sont remises
    if (e.status === 409) { if (corps.fiche) fiche = { ...corps.fiche, id: corps.id || '' }; alert(`${e.message} La page est rechargée, ce que tu as tapé est gardé.`); afficher(); return; }
    alert(e.message);
  });
  app.addEventListener('click', (ev) => {
    const b = /** @type {HTMLElement} */ (ev.target);
    if (b.dataset.onglet) { vue = b.dataset.onglet; afficher(); return; }
    if (b.dataset.completer) { agir({ action: 'completer' }); return; } // 07/12 : champs vides seulement, avec leur source ; jamais la Description
    if (b.dataset.noteWord) { if (confirm('Cet élément du Word est une note, pas un site ? Il ne bloquera plus la comparaison tant que son texte ne change pas.')) agir({ action: 'noteWord', ou: b.dataset.noteWord, releveLu: b.dataset.releve }); return; }
    if (b.dataset.retirer) { const raison = prompt('Raison du retrait (le site passera « compte clos », son historique reste) :'); if (raison) agir({ action: 'retirer', id: b.dataset.retirer, raison }); return; }
    if (b.dataset.enregistrer) {
      // Description à l'octet : le texte d'origine (\r\n compris) est gardé ; rien n'est envoyé si Franck n'a rien changé
      const id = b.dataset.enregistrer, zone = /** @type {HTMLTextAreaElement} */ (app.querySelector(`textarea[data-description="${CSS.escape(id)}"]`));
      const avant = donnees.sites.find((x) => x.id === id).description;
      if (zone.value === avant.replace(/\r\n?/g, '\n')) { delete brouillons[id]; alert('Rien de changé : ta description reste telle quelle.'); return; }
      agir({ action: 'description', id, texte: zone.value, avant }); return;
    }
    if (b.dataset.modifier) {
      const s = donnees.sites.find((x) => x.id === b.dataset.modifier), f = /** @type {HTMLFormElement} */ (document.getElementById('fiche'));
      for (const k of ['id', 'site', 'connexion', 'identifiant', 'mode', 'module', 'paiement']) /** @type {any} */ (f.elements.namedItem(k)).value = s[k] || '';
      f.scrollIntoView({ behavior: 'smooth' }); return;
    }
    if (b.dataset.word) {
      fetch('/api/home?op=sites&vue=word', { credentials: 'same-origin' }).then(lire).then((j) => {
        const a = document.createElement('a'); a.href = `data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${j.base64}`; a.download = j.nom; a.click();
        if (j.omis && j.omis.length) alert(`Word extrait. Caractères invisibles omis dans le Word seulement (gardés dans l’outil) : ${j.omis.map((o) => `${o.site} (${o.colonne} : ${o.caracteres.join(', ')})`).join(' ; ')}`);
      }).catch((e) => { alert(e.message); });
    }
  });
  app.addEventListener('change', (ev) => {
    const s = /** @type {HTMLSelectElement} */ (ev.target);
    if (s.dataset.rattacher && s.value) agir({ action: 'rattacher', id: s.value, cle: s.dataset.rattacher });
  });
  app.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = /** @type {HTMLFormElement} */ (ev.target), d = Object.fromEntries(new FormData(f)), id = d.id;
    delete d.id;
    agir(id ? { action: 'modifier', id, fiche: d } : { action: 'ajouter', fiche: d });
  });
  afficher();
})(typeof window !== 'undefined' ? window : globalThis);
