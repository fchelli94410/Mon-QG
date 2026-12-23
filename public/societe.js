// Outil d'une société tenue (20/11 ; 07/12, exigence T13 : un seul écran pour toutes les sociétés, ex-public/fci.js et public/chelsy.js).
// Société = ?s=<id> ou le chemin (/fci, /chelsy) ; nom, dossier et réglages de l'écran lus dans public/reglages.js (écrit depuis config/).
// Chiffres et règles côté serveur (api/_societes_modules.js) ; « Ce qui manque » et « Collecte » viennent de api/_gestion.js.
(function () {
  const R = window.QG_REGLAGES || { societes: [] };
  const ID = new URLSearchParams(location.search).get('s') || location.pathname.replace(/^\/+|\.html$/g, '');
  const S = R.societes.find((x) => x.id === ID) || { id: ID, nom: ID, court: ID, dossier: '', ecran: {} };
  const E = S.ecran || {};
  document.title = S.nom;
  const fc = document.querySelector('.feuille-ctrl'); if (fc) fc.dataset.decl = S.id; // feuille de contrôle de la déclaration de cette société (public/feuille.js, chargé après)
  const app = document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (n) => (n == null ? '–' : Math.round(n).toLocaleString('fr-FR') + ' €');
  let onglet = new URLSearchParams(location.search).get('o') || 'manque';
  const AN = new Date().getFullYear(); // année des documents attendus (20/11, audit : plus d'année écrite en dur)
  let liasse = null, liasseAn = AN - 1; // 05/12 : onglet Déclaration (public/liasse-is.js)
  let dep = null; // 26/11 : dépenses du mois et note de frais (public/depenses.js)
  let d = null, manque = null, loyer12 = !!E.loyerToutLAnnee;
  // 04/12 (audit M10) : années lues dans la réponse (d.annee = année estimée, d.anneeCloturee), plus écrites en dur
  const anE = () => (d && d.annee) || AN, anC = () => (d && d.anneeCloturee) || AN - 1;
  // anciens liens « ?o=2026 » / « ?o=2025 » : rattachés à l'onglet de la bonne année une fois les chiffres lus
  const ongletAnnee = () => { if (/^\d{4}$/.test(onglet) && d && !d.erreur) onglet = Number(onglet) >= anE() ? 'encours' : 'cloture'; };
  // 04/12 (audit B11) : mois restants après les mois de loyer connus (même valeur que le calcul, moisLoyerConnus)
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const moisRestants = (n) => (n >= 12 ? '' : n === 11 ? 'en décembre' : n === 10 ? 'en novembre et décembre' : `${/^[aeiou]/.test(MOIS[n]) ? 'd’' : 'de '}${MOIS[n]} à décembre`);
  // 04/12 (audit M3) : OneDrive en panne ou absent : les chiffres montrés sont ceux de départ, l'écran le dit
  const alerteOneDrive = (x) => (x && (x.incomplet || x.horsLigne) ? '<div class="bloc"><p class="erreur">OneDrive ne répond pas : tes corrections des chiffres communs n’ont pas pu être lues, les chiffres ci-dessous sont ceux de départ. Réessaie dans une minute.</p></div>' : '')
    + (x && x.ignorees && x.ignorees.length ? `<div class="bloc"><p class="erreur">Correction ignorée (montant illisible ou ambigu) : ${x.ignorees.map((i) => `${esc(i.chemin)} = « ${esc(i.valeur)} »`).join(' ; ')}. Corrige-la dans « Chiffres communs ».</p></div>` : '');

  async function api(url) {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (r.status === 401) { connexion(); throw new Error('connexion'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || j.erreur || 'Erreur ' + r.status);
    return j;
  }
  async function charger() {
    try { d = await api('/api/home?op=' + encodeURIComponent(S.id)); }
    catch (e) { if (e.message === 'connexion') return; d = { erreur: window.QG_lisible(e.message) }; }
    rendu();
  }
  async function chargerManque() {
    // 20/11 (audit) : après un 401, le formulaire de connexion reste affiché (pas de re-rendu)
    try { manque = await api('/api/gestion?s=' + encodeURIComponent(S.id) + '&an=' + AN); } catch (e) { if (e.message === 'connexion') return; manque = { erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'manque' || onglet === 'collecte') rendu();
  }
  async function chargerLiasse() {
    try { liasse = await api('/api/home?op=' + encodeURIComponent(S.id) + '&vue=declaration&an=' + liasseAn); } catch (e) { if (e.message === 'connexion') return; liasse = { erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'declaration') rendu();
  }
  async function chargerDep() {
    try { dep = await api('/api/home?op=' + encodeURIComponent(S.id) + '&vue=depenses&an=' + AN); } catch (e) { if (e.message === 'connexion') return; dep = { erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'depenses') rendu();
  }
  function connexion(msg) {
    app.innerHTML = `<form class="connexion"><h1>${esc(S.nom)}</h1><input type="password" autocomplete="current-password" placeholder="Mot de passe Mon QG" required>
      <button class="btn" type="submit">Entrer</button>${msg ? `<p class="erreur">${esc(msg)}</p>` : ''}</form>`;
    const f = app.querySelector('form');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: f.querySelector('input').value }) });
      // 20/11 (audit) : après connexion, recharger aussi ce que l'onglet courant affiche
      if (r.ok) { app.innerHTML = '<p class="charge">Chargement…</p>'; charger(); if (onglet === 'manque' || onglet === 'collecte') chargerManque(); } else connexion('Mot de passe incorrect.');
    };
  }

  // 26/11 (Franck) : mêmes onglets, même ordre dans les 4 outils : Ce qui manque, année en cours, année clôturée, …, Collecte
  // 04/12 (audit M10) : noms des onglets d'année tirés des données (en janvier suivant : « AAAA à clôturer », pas « en cours »)
  const ONGLETS = () => [['manque', 'Ce qui manque'], ['encours', `${anE()} ${new Date().getFullYear() > anE() ? 'à clôturer' : 'en cours'}`], ['cloture', `${anC()} clôturé`], ['depenses', 'Dépenses du mois'], ['declaration', 'Déclaration'], ['collecte', 'Collecte']];
  function entete() {
    return `<header class="entete"><h1>${esc(S.nom)}</h1><a class="btn" href="/comptes" style="margin-left:auto;text-decoration:none">← Mes comptes</a></header>
      <nav class="onglets">${ONGLETS().map(([id, nom]) => `<button data-o="${id}" class="${id === onglet ? 'actif' : ''}">${nom}</button>`).join('')}</nav>`;
  }
  const tableau = (lignes, totalNom, total) => `<table class="calcul"><tbody>${lignes.map((l) => `<tr><td>${esc(l.libelle)}</td><td>${eur(l.montant)}</td></tr>`).join('')}
    <tr class="tot"><td>${esc(totalNom)}</td><td>${eur(total)}</td></tr></tbody></table>`;

  function vueClose() {
    const a = d.anClos, civile = a.fiscal && a.fiscal.mecenat != null; // société civile : réduction mécénat ; sinon pertes à reporter
    const points = a.points.map((p) => `<div class="point${p.ok ? ' neutre' : ''}"><b>${esc(p.titre)}</b><br><span class="sous">${esc(p.detail)}</span>${p.action ? `<br><span>➜ ${esc(p.action)}</span>` : ''}</div>`).join('');
    const ligne = (l) => `<tr><td>${esc(l.libelle)}</td><td>${l.dette ? '−' : ''}${eur(l.montant)}</td></tr>`;
    return `${alerteOneDrive(d)}<div class="resume">
      <div class="tuile" style="--c:var(${a.resultat < 0 ? '--manque' : '--ok'})"><div class="nb">${eur(a.resultat)}</div><div class="nom">${a.resultat < 0 ? 'Perte' : 'Bénéfice'} ${anC()}</div></div>
      <div class="tuile" style="--c:var(--venir)"><div class="nb">${eur(a.fiscal.resultat)}</div><div class="nom">Résultat pour l’impôt</div></div>
      <div class="tuile" style="--c:var(--ok)"><div class="nb">${eur(a.fiscal.impot)}</div><div class="nom">Impôt sur les sociétés</div></div>
      ${civile ? `<div class="tuile" style="--c:var(--verif)"><div class="nb">${eur(a.fiscal.mecenat)}</div><div class="nom">Réduction mécénat à récupérer</div></div>` : `<div class="tuile" style="--c:var(--verif)"><div class="nb">${eur(a.deficitsFin)}</div><div class="nom">Pertes à reporter</div></div>`}</div>
      <section class="bloc"><h2>Points contrôlés sur les anciens chiffres</h2>${points}</section>
      <section class="bloc"><h2>Charges ${anC()}</h2>${tableau(a.charges, 'Total des charges', a.totalCharges)}</section>
      <section class="bloc"><h2>Produits ${anC()}</h2>${tableau(a.produits, 'Total des produits', a.totalProduits)}
      <p class="sous">${a.controleOk && a.controleFiscal ? `Les totaux redonnent ${a.resultat < 0 ? 'la perte' : 'le bénéfice'} et le résultat fiscal du bilan du cabinet : ce n’est pas une preuve par la banque et les pièces.` : '❌ Écart avec le bilan : à vérifier.'} Source : bilan ${anC()} du cabinet (dossier des bilans dans OneDrive).</p></section>
      <section class="bloc"><h2>Argent et dettes au 31/12/${anC()}</h2><table class="calcul"><tbody>
      ${(a.argent || []).map(ligne).join('')}</tbody></table></section>`;
  }

  // 07/12 (T13) : note de l'estimation écrite dans les réglages (config/gestion.json › ecran.note) ; <partsSCI> = parts de SCI lues
  function noteEstimation() {
    const qp = d.anClos.quotesPartsClos || {}, noms = d.anClos.sciNoms || {};
    return String(E.note || '').replace(/<an>/g, String(anE())).replace(/<anClos>/g, String(anC()))
      .replace(/<partsSCI>/g, Object.entries(qp).map(([id, v]) => `${noms[id] || id} : ${eur(v)}`).join(', '));
  }
  function vueEstimee() {
    // loyer jusqu'en décembre ou seulement les mois connus (les deux calculs viennent du serveur)
    const e = loyer12 ? (d.anEstimeLoyerContinue || d.anEstime) : (d.anEstimeSansFinAnnee || d.anEstime), civile = e.mecenatReporte != null;
    const phrase = civile
      ? `${Math.abs(e.resultat) < 1000 ? `${S.nom} serait à peu près à l’équilibre en ${anE()}` : e.resultat > 0 ? `${S.nom} gagnerait environ ${eur(e.resultat)} en ${anE()}` : `${S.nom} perdrait environ ${eur(-e.resultat)} en ${anE()}`} : ${e.impot > 0 ? `${eur(e.impot)} d’impôt sur les sociétés` : 'pas d’impôt'}.${e.mecenatReporte ? ` La réduction mécénat de ${eur(e.mecenatReporte)} reste à récupérer.` : ''}${e.deficitsFin ? ` Pertes à reporter fin ${anE()} : ${eur(e.deficitsFin)} (dont ${eur(e.deficitsReportes)} venues des années d’avant), qui effaceront des bénéfices futurs.` : ''}`
      : e.resultat < 0
        ? `${S.nom} perdrait environ ${eur(-e.resultat)} en ${anE()} : pas d’impôt. Il lui restera ${eur(e.deficitsFin)} de pertes, qui effaceront ses bénéfices futurs.`
        : `${S.nom} gagnerait environ ${eur(e.resultat)} en ${anE()}${e.impot ? ` : ${eur(e.impot)} d’impôt sur les sociétés` : ' : pas d’impôt, grâce aux pertes passées'}. Il lui restera ${eur(e.deficitsFin)} de pertes à reporter.`;
    return `${alerteOneDrive(d)}<section class="bloc"><h2>Estimation ${anE()}</h2>
      ${E.note ? `<p class="sous">${esc(noteEstimation())}</p>` : ''}
      ${e.moisLoyerConnus < 12 ? `<label class="champ"><input type="checkbox" id="c-loyer" ${loyer12 ? 'checked' : ''}> Le loyer du bureau ${esc(E.caseLoyer || 'continue')} ${moisRestants(e.moisLoyerConnus)}</label>` : ''}
      <h3>Charges</h3>${tableau(e.charges, 'Total des charges', e.totalCharges)}
      <h3>Produits</h3>${tableau(e.produits, 'Total des produits', e.totalProduits)}
      <table class="calcul"><tbody><tr class="tot"><td>Résultat estimé</td><td>${eur(e.resultat)}</td></tr><tr><td>Impôt sur les sociétés</td><td>${eur(e.impot)}</td></tr></tbody></table>
      <p class="phrase">${phrase}</p></section>`;
  }

  function vueManque() {
    if (!manque) return '<p class="charge">Lecture de OneDrive…</p>';
    if (manque.erreur) return `<div class="bloc"><p class="erreur">${esc(manque.erreur)}</p></div>`;
    const lignes = [];
    for (const gr of manque.groupes) for (const doc of gr.docs) {
      const c = doc.cases.filter((x) => x.etat === 'manque');
      if (c.length) lignes.push(`<li><span class="bien">${esc(gr.nom)}</span><span>${esc(doc.nom)}<br><span class="ou">${esc(doc.ou)}</span></span><span class="quand">${esc(c.map((x) => x.libelle).join(', '))}</span></li>`);
    }
    return `${window.LMNPJeu && window.LMNPJeu.alerte ? '<p>' + window.LMNPJeu.alerte(manque) + '</p>' : ''}<p><button class="btn" id="jeu-go">🎯 On en est où ?</button></p><section class="bloc"><h2>Documents manquants ${AN}</h2><p class="sous">Comparés à ton OneDrive (${esc(S.dossier)}). Détail et réponses : <a href="/gestion?s=${encodeURIComponent(S.id)}">écran complet</a>.</p>${lignes.length ? `<ul class="afaire">${lignes.join('')}</ul>` : `<p class="vide">${window.LMNPJeu.phraseVide(manque)}</p>`}</section>`;
  }

  // Mode « On en est où ? » (une carte à la fois), le même que l'outil LMNP (public/lmnp-jeu.js)
  function brancherJeu() {
    const b = document.getElementById('jeu-go');
    if (!b || !window.LMNPJeu || !manque || manque.erreur) return;
    b.onclick = () => window.LMNPJeu.ouvrir({ donnees: manque, an: AN, pref: S.id + '|', nom: S.nom,
      recharger: () => { manque = null; chargerManque(); },
      decider: async (cle, decision) => {
        const r = await fetch('/api/gestion-decision', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ societe: S.id, an: AN, cle, decision }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.erreur) throw new Error(j.erreur || j.message || 'Erreur ' + r.status);
      } });
  }

  // 20/11 (audit) : les onglets chiffrés attendent les chiffres (ou disent qu'ils sont indisponibles) sans bloquer « Ce qui manque » et « Collecte »
  const chiffres = (vue) => (!d ? '<p class="charge">Chargement…</p>' : d.erreur ? `<div class="bloc"><p class="erreur">Chiffres indisponibles : ${esc(d.erreur)}</p></div>` : vue());
  function rendu() {
    ongletAnnee();
    const corps = onglet === 'declaration' ? window.LiasseIS.html(liasse, S.nom) : onglet === 'depenses' ? window.Depenses.html(dep, S.court) : onglet === 'encours' ? chiffres(vueEstimee) : /^\d{4}$/.test(onglet) ? chiffres(() => '') : onglet === 'manque' ? vueManque() : onglet === 'collecte' ? window.OuTrouver.html(manque, 'de ' + S.nom) : chiffres(vueClose);
    app.innerHTML = entete() + corps;
    brancherJeu();
    if (onglet === 'declaration' && liasse) window.LiasseIS.brancher(app, (an) => { liasseAn = an; liasse = null; rendu(); chargerLiasse(); });
    if (onglet === 'depenses' && dep) window.Depenses.brancher(app, { dep, an: AN, recharger: () => { dep = null; rendu(); chargerDep(); } });
    app.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { onglet = b.dataset.o; history.replaceState(null, '', location.pathname + '?' + (new URLSearchParams(location.search).get('s') ? 's=' + encodeURIComponent(S.id) + '&' : '') + 'o=' + onglet); if ((onglet === 'manque' || onglet === 'collecte') && !manque) chargerManque(); if (onglet === 'depenses' && !dep) chargerDep(); if (onglet === 'declaration' && !liasse) chargerLiasse(); rendu(); }; });
    const c = document.getElementById('c-loyer');
    if (c) c.onchange = () => { loyer12 = c.checked; rendu(); };
  }

  app.innerHTML = '<p class="charge">Chargement…</p>';
  charger();
  if (onglet === 'manque' || onglet === 'collecte') chargerManque();
  if (onglet === 'depenses') chargerDep();
  if (onglet === 'declaration') chargerLiasse();
})();
