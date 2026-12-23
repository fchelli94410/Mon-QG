// Outil « Mes comptes perso » : onglets 2025 (déclaration vérifiée), 2026 (estimation), Ce qui manque, Au fil de l'eau (étape 3, à venir).
// Les règles et les chiffres sont côté serveur (api/_perso.js) ; « Ce qui manque » vient de api/_gestion.js (catalogue perso).
(function () {
  const app = document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); const PRENOM = esc((window.QG_REGLAGES || {}).prenom || ''); // 07/12 (T13) : lu dans public/reglages.js
  const eur = (n) => (n == null ? '–' : Math.round(n).toLocaleString('fr-FR') + ' €');
  const dateFr = (iso) => String(iso || '').split('-').reverse().join('/');
  let onglet = new URLSearchParams(location.search).get('o') || 'manque';
  const AN = new Date().getFullYear(); // année des documents attendus (20/11, audit : plus d'année écrite en dur)
  let d = null, manque = null, estimation = null;
  let gerant = 0, erreurGerant = '';
  // 04/12 (audit M5) : montant à la française (« 35 000,50 », « 6.392,00 ») ; illisible ou ambigu (« 6.392 ») → null,
  // l'écran le dit au lieu de calculer avec 0 €. Même règle que lireMontantFr (api/_commun.js).
  function lireMontant(v) {
    const s = String(v == null ? '' : v).replace(/[\s\u00a0\u202f€]/g, '');
    if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
    if (/^\d+,\d+$/.test(s)) return Number(s.replace(',', '.'));
    if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) return Number(s.replace(/\./g, ''));
    if (/^\d{1,3}\.\d{3}$/.test(s)) return null; // ambigu : milliers ou décimales ?
    if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
    return null;
  }
  // 04/12 (audit M10) : années lues dans la réponse (d.annee = année estimée, d.anneeCloturee), plus écrites en dur
  const anE = () => (d && d.annee) || AN, anC = () => (d && d.anneeCloturee) || AN - 1;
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
    // 20/11 (audit) : le revenu de gérant affiché d'abord est celui « sans salaire » (environ 1 500 €), pas la cible pour tout utiliser le Pinel
    try { d = await api('/api/perso'); gerant = d.anEstime.sansSalaire.revenuGerant || 0; estimation = null; }
    catch (e) { if (e.message === 'connexion') return; d = { erreur: window.QG_lisible(e.message) }; }
    rendu();
  }
  async function chargerManque() {
    // 09/12 (D43) : la dernière lecture gardée s'affiche tout de suite, avec sa date ; la relecture en direct la remplace
    const montrer = () => { if (onglet === 'manque' || onglet === 'courant' || onglet === 'collecte') rendu(); };
    if (!manque && window.QG_copie) window.QG_copie.lire('/api/gestion?s=perso&an=' + AN).then((c) => { if (c && !manque) { manque = c; montrer(); } });
    // 20/11 (audit) : après un 401, le formulaire de connexion reste affiché (pas de re-rendu)
    try { manque = await api('/api/gestion?s=perso&an=' + AN); } catch (e) {
      if (e.message === 'connexion') return;
      if (manque && manque.copie) manque = { ...manque, echecDirect: window.QG_lisible(e.message) }; // la copie datée reste, l'échec est dit
      else manque = { erreur: window.QG_lisible(e.message) };
    }
    montrer();
  }
  const bandeauCopie = (m) => (window.QG_copie ? window.QG_copie.bandeau(m, m && m.echecDirect, esc) : '');
  function connexion(msg) {
    app.innerHTML = `<form class="connexion"><h1>Mes comptes perso</h1><input type="password" autocomplete="current-password" placeholder="Mot de passe Mon QG" required>
      <button class="btn" type="submit">Entrer</button>${msg ? `<p class="erreur">${esc(msg)}</p>` : ''}</form>`;
    const f = app.querySelector('form');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: f.querySelector('input').value }) });
      // 20/11 (audit) : après connexion, recharger aussi ce que l'onglet courant affiche
      if (r.ok) {
        app.innerHTML = '<p class="charge">Chargement…</p>'; charger();
        if (onglet === 'manque' || onglet === 'courant' || onglet === 'collecte') chargerManque();
        if (onglet === 'commun') chargerCommun();
      } else connexion('Mot de passe incorrect.');
    };
  }

  // 26/11 (Franck) : mêmes onglets, même ordre dans les 4 outils : Ce qui manque, année en cours, année clôturée, …, Collecte
  // 04/12 (audit M10) : noms des onglets d'année tirés des données (en janvier suivant : « AAAA à clôturer », pas « en cours »)
  const ONGLETS = () => [['manque', 'Ce qui manque'], ['encours', `${anE()} ${new Date().getFullYear() > anE() ? 'à clôturer' : 'en cours'}`], ['cloture', `${anC()} clôturé`], ['courant', 'Au fil de l’eau'], ['commun', 'Chiffres communs'], ['collecte', 'Collecte']];
  // anciens liens « ?o=2026 » / « ?o=2025 » : rattachés à l'onglet de la bonne année une fois les chiffres lus
  const ongletAnnee = () => { if (/^\d{4}$/.test(onglet) && d && !d.erreur) onglet = Number(onglet) >= anE() ? 'encours' : 'cloture'; };
  // Base commune (20/11) : chiffres partagés avec LMNP, FCI et Chelsy Invest ; une correction ici vaut pour tous les outils
  let commun = null;
  async function chargerCommun() {
    try { commun = await api('/api/commun'); } catch (e) { if (e.message === 'connexion') return; commun = { erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'commun') rendu();
  }
  // 07/12 (T13) : noms des sociétés lus dans public/reglages.js (écrit depuis config/gestion.json)
  const SOCS = (window.QG_REGLAGES || { societes: [] }).societes;
  const GERANT = (SOCS.find((x) => x.gerant) || { court: 'ta société' }).court;
  const OUTIL = Object.assign({ lmnp: 'LMNP', perso: 'Perso' }, Object.fromEntries(SOCS.map((x) => [x.id, x.nom])));
  function vueCommun() {
    if (!commun) return '<p class="charge">Lecture de la base commune…</p>';
    if (commun.erreur) return `<div class="bloc"><p class="erreur">${esc(commun.erreur)}</p></div>`;
    const cles = commun.cles.map((c) => `<section class="bloc"><h2>Partage : ${esc(c.libelle)}</h2><table class="calcul"><tbody>
      ${c.parts.map((p) => `<tr><td>${esc(p.libelle)}</td><td>${p.pourcent.toLocaleString('fr-FR')} %</td></tr>`).join('')}</tbody></table>
      <p class="sous">Source : ${esc(String(c.source || '').split('/').pop())}</p></section>`).join('');
    const flux = commun.flux.map((f) => `<li><span class="bien">${esc(f.outils.map((o) => OUTIL[o] || o).join(' · '))}</span><span>${esc(f.libelle)}<br><span class="ou">${esc(f.source)}</span>
      ${f.annees.map((a) => `<br><label class="champ-l">${a.an} : <input data-ch="flux.${esc(f.id)}.annees.${a.an}" inputmode="decimal" value="${String(a.montant).replace('.', ',')}" size="9"> €</label>${a.repartition ? ` <span class="ou">(${Object.entries(a.repartition).map(([q, v]) => `${esc(q)} ${eur(v)}`).join(', ')})</span>` : ''}`).join('')}</span></li>`).join('');
    // 20/11 (contre-audit) : corrections illisibles (OneDrive en panne) : les chiffres affichés sont ceux de départ
    const alerte = commun.incomplet || commun.horsLigne ? '<div class="bloc"><p class="erreur">OneDrive ne répond pas : tes corrections n’ont pas pu être lues, les chiffres ci-dessous sont ceux de départ. Réessaie dans une minute avant de corriger.</p></div>' : '';
    return `${alerte}${cles}<section class="bloc"><h2>Chiffres partagés entre les outils</h2><p class="sous">Corrige un montant puis touche Entrée : tous les tableaux qui l’utilisent suivent. L’ancienne valeur est gardée.</p><ul class="afaire">${flux}</ul></section>`;
  }
  async function corriger(input) {
    input.disabled = true;
    const r = await fetch('/api/commun', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chemin: input.dataset.ch, valeur: input.value }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert(j.erreur || j.message || 'Erreur'); input.disabled = false; return; }
    commun = null; d = null; await Promise.all([chargerCommun(), charger()]);
  }
  function entete() {
    return `<header class="entete"><h1>Mes comptes perso</h1><a class="btn" href="/comptes" style="margin-left:auto;text-decoration:none">← Mes comptes</a></header>
      <nav class="onglets">${ONGLETS().map(([id, nom]) => `<button data-o="${id}" class="${id === onglet ? 'actif' : ''}">${nom}</button>`).join('')}</nav>`;
  }
  function brancher() {
    app.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { onglet = b.dataset.o; history.replaceState(null, '', '/perso?o=' + onglet); if ((onglet === 'manque' || onglet === 'courant' || onglet === 'collecte') && !manque) chargerManque(); if (onglet === 'commun' && !commun) chargerCommun(); rendu(); }; });
    app.querySelectorAll('[data-ch]').forEach((i) => { i.onkeydown = (ev) => { if (ev.key === 'Enter') i.blur(); }; i.onchange = () => corriger(i); });
    const f = document.getElementById('f-gerant');
    // 04/12 (audit M4/M5) : le montant saisi = revenu de gérant AVANT plan retraite, même sens que le premier affichage ;
    // « 35 000,50 » est accepté, un montant illisible est signalé (plus de calcul avec 0 € en silence)
    if (f) f.onsubmit = async (ev) => {
      ev.preventDefault();
      const brut = f.querySelector('input').value, n = lireMontant(brut);
      if (n === null) { erreurGerant = `Montant illisible « ${brut} » : écris par exemple 35000 ou 35 000,50.`; rendu(); return; }
      erreurGerant = ''; gerant = n;
      try { estimation = await api('/api/perso?gerant=' + encodeURIComponent(String(n))); } catch (e) { if (e.message === 'connexion') return; erreurGerant = window.QG_lisible(e.message); }
      rendu();
    };
  }

  function vueClose() {
    const a = d.anClos;
    // 04/12 : un point réglé (« regle » dans config/perso.json) n'est plus compté dans « À faire »
    const points = a.points.filter((p) => !p.regle).map((p) => `<div class="point"><b>${esc(p.titre)}</b>${p.gain ? ` — <b>${eur(p.gain)}</b> à récupérer${p.id === 'per' ? ' (estimation)' : ''}` : ''}<br>
      <span class="sous">${esc(p.detail)}</span><br><span>➜ ${esc(p.action)}</span></div>`).join('');
    return `${alerteOneDrive(d)}<div class="resume">
      <div class="tuile" style="--c:var(--venir)"><div class="nb">${eur(a.avis.impot)}</div><div class="nom">Impôt ${anC()} payé</div></div>
      <div class="tuile" style="--c:var(--ok)"><div class="nb">${eur(a.avis.rembourse)}</div><div class="nom">Remboursé le ${dateFr(a.avis.rembourseLe)}</div></div>
      <div class="tuile" style="--c:var(--manque)"><div class="nb">${eur(a.avecPinel.utilisee)}</div><div class="nom">En trop (Pinel oublié)</div></div>
      <div class="tuile" style="--c:var(--verif)"><div class="nb">${a.avis.tmi} %</div><div class="nom">Taux de ta dernière tranche</div></div></div>
      <section class="bloc"><h2>À faire (${a.points.filter((p) => !p.regle).length})</h2>${points}${a.points.filter((p) => p.regle).map((p) => `<p class="sous">✓ ${esc(p.titre)} : ${esc(p.action)}</p>`).join('')}</section>
      <section class="bloc"><h2>Le calcul de ton impôt ${anC()}</h2><table class="calcul"><tbody>
      ${a.revenus.map((r) => `<tr><td>${esc(r.libelle)}</td><td>${eur(r.montant)}</td></tr>`).join('')}
      <tr class="tot"><td>Revenu imposable</td><td>${eur(a.revenuImposable)}</td></tr>
      <tr><td>Impôt (barème, après décote)</td><td>${eur(a.avis.impot)}</td></tr>
      <tr><td>Avec la réduction Pinel</td><td>${eur(a.avecPinel.reste)}</td></tr></tbody></table>
      <p class="sous">${a.controleOk && a.rejoue && !a.rejoue.ecarts.length ? `✅ Refait depuis les cases de ta déclaration (1GB, 4BA, 6DE) : revenu ${eur(a.rejoue.revenuImposable)}, impôt ${eur(a.rejoue.impot)}, exactement ton avis.` : `❌ Écart avec l’avis : ${esc(((a.rejoue && a.rejoue.ecarts) || []).join(' ; ') || 'à vérifier')}.`} Sources : avis et déclaration ${anC()} (OneDrive, dossier des impôts).</p></section>${vueAvantDepot(anC())}${vue2044((d.d2044 || []).find((x) => x.annee === anC()))}${vueDri3916(anC())}${vueComparaison((d.comparaisons || []).find((x) => x.annee === anC()))}`;
  }

  // 05/12 (faille A06) : déclaration des revenus fonciers 2044, chaque ligne à recopier sur impots.gouv
  function vue2044(x) {
    if (!x) return `<section class="bloc"><h2>Revenus fonciers (2044) ${anC()}</h2><p class="sous">Montants par immeuble pas encore saisis (config/perso.json › d2044).</p></section>`;
    const lignes = (im) => Object.entries(im.lignes).map(([k, v]) => `<tr><td>Ligne ${k}</td><td>${eur(v)}</td></tr>`).join('');
    const ko = x.controles.filter((c) => !c.ok);
    // 07/12 (P2) : montant inconnu = « inconnu » en rouge, jamais 0 ni « – » ; les cases 4B… sont toujours montrées
    const inc = (v) => (v == null ? '<span class="erreur">inconnu</span>' : eur(v));
    const cases = ['420', '431', '432', '433', '436', '437', '438', '439', '441', '442', '4BA', '4BB', '4BC', '4BD'].filter((k) => /^4B/.test(k) || ['420', '431', '432', '433'].includes(k) || (x.cases[k] != null && x.cases[k] !== 0));
    return `<section class="bloc"><h2>Revenus fonciers (2044) ${anC()}</h2>
      ${x.erreurs.map((e) => `<p class="sous">❌ ${esc(e)}</p>`).join('')}
      ${x.immeubles.map((im) => `<h3>${esc(im.nom)}</h3><table class="calcul"><tbody>${lignes(im)}
        <tr class="tot"><td>215 Total des recettes</td><td>${inc(im[215])}</td></tr><tr class="tot"><td>240 Total des frais</td><td>${inc(im[240])}</td></tr>
        <tr class="tot"><td>263 Bénéfice ou déficit</td><td>${inc(im[263])}</td></tr></tbody></table>`).join('')}
      <h3>Résultat et cases de la 2042</h3><table class="calcul"><tbody>${cases.map((k) => `<tr><td>${/^4B/.test(k) ? 'Case' : 'Ligne'} ${k}</td><td>${inc(x.cases[k])}</td></tr>`).join('')}</tbody></table>
      ${x.points.map((p) => `<p class="sous">• ${esc(p.titre)} : ${esc(p.detail)}</p>`).join('')}
      ${(x.aCollecter || []).map((c) => `<p class="sous">📥 À collecter : ${c.immeuble ? `${esc(c.immeuble)}, ` : ''}ligne ${esc(c.ligne)} (${esc(c.quoi || '')}) : ${esc(c.ou || '')}.</p>`).join('')}
      <p class="sous">${ko.length ? `❌ ${ko.map((c) => esc(c.nom)).join(' ; ')}` : x.comparee ? `✅ Cases comparées à la déclaration déposée : ${x.controles.filter((c) => c.attendu !== undefined).map((c) => esc(c.nom.replace(/^case (\S+).*$/, '$1'))).join(', ')} (les autres ne sont pas comparées).` : 'Calcul cohérent ; pas encore de déclaration déposée à comparer (pas vert).'} Source : ${esc(x.source || '')}.</p></section>`;
  }

  // 05/12 (faille A08) : chaque case de l'an dernier absente cette année est signalée, sauf cause écrite
  function vueComparaison(x) {
    if (!x) return '';
    const val = (v) => (v === true ? 'cochée' : v == null ? '—' : eur(v));
    const ligne = (e, sens) => `<tr><td>${sens} ${esc(e.case)}${e.explication ? `<br><span class="sous">${esc(e.explication)}</span>` : ''}</td><td>${val(e.avant)} → ${val(e.apres)}</td></tr>`;
    return `<section class="bloc"><h2>Cases ${x.annee - 1} → ${x.annee}</h2>
      <p class="${x.ok ? 'sous' : 'erreur'}">${x.ok ? '✅ Aucune case de l’an dernier n’a disparu sans raison écrite.' : `⚠ ${x.aVoir.length} case(s) de ${x.annee - 1} absente(s) en ${x.annee} sans raison écrite : ${x.aVoir.map((e) => esc(e.case)).join(', ')}.`}</p>
      <table class="calcul"><tbody>${x.disparues.map((e) => ligne(e, e.explication ? '✓ Disparue' : '❌ Disparue')).join('')}${x.nouvelles.map((e) => ligne(e, '＋ Nouvelle')).join('')}${x.variations.map((e) => ligne(e, '≠ Montant très différent')).join('')}</tbody></table></section>`;
  }

  function vueEstimee() {
    const a = d.anEstime, e = estimation || a.sansSalaire;
    const anS = anE() + 1; // la déclaration des revenus de l'année estimée se fait au printemps suivant
    // 04/12 (audit M4) : le champ = revenu de gérant AVANT plan retraite ; premier affichage et « Calculer » donnent le même résultat
    return `${alerteOneDrive(estimation || d)}${vueAvantDepot(anE())}<section class="bloc"><h2>Ton impôt ${anE()} (estimation)</h2>
      <p class="sous">Revenus connus : ${a.connus.map((c) => `${esc(c.libelle)} ${eur(c.montant)}`).join(' ; ')}. Plan retraite : ${eur(a.per)}, déduit du revenu de gérant. Barème ${d.bareme}${d.bareme < anE() ? ` en attendant celui de ${anE()}` : ''}.</p>
      <form id="f-gerant" class="champ"><label>Revenu de gérant ${anE()} (après cotisations, avant plan retraite) <input inputmode="decimal" value="${String(e.revenuGerant).replace('.', ',')}"></label><button class="btn">Calculer</button></form>
      ${erreurGerant ? `<p class="erreur">${esc(erreurGerant)}</p>` : ''}
      <table class="calcul"><tbody>
      <tr><td>Revenu imposable</td><td>${eur(e.revenuImposable)}</td></tr>
      <tr><td>Impôt avant Pinel</td><td>${eur(e.net)}</td></tr>
      <tr><td>Réduction Pinel utilisée</td><td>${eur(e.pinelUtilise)}</td></tr>
      <tr class="tot"><td>Réduction Pinel perdue</td><td>${eur(e.pinelPerdu)}</td></tr>
      <tr><td>Impôt sur le revenu${e.nonRecouvre ? ` (${eur(e.impotCalcule)} calculés, sous le seuil de recouvrement : pas réclamé)` : ''}</td><td>${eur(e.impotFinal)}</td></tr>
      ${e.revenusCapitaux || e.plusValuesCapitaux ? `<tr><td>Impôt sur les revenus financiers (PFU)</td><td>${eur(e.impotCapitaux)}</td></tr>` : ''}
      <tr><td>Prélèvements sociaux${e.revenusCapitaux || e.plusValuesCapitaux ? ' (revenus fonciers et financiers)' : ' sur les revenus fonciers'}${e.psPatrimoineNonRecouvre ? ` (${Number.isFinite(d.seuilRecouvrementPS) ? `moins de ${d.seuilRecouvrementPS} €` : 'sous le seuil de recouvrement'} sur les revenus fonciers et plus-values : pas réclamés)` : ''}</td><td>${eur(e.prelevementsSociaux)}</td></tr>
      ${e.deficitFoncier && e.deficitFoncier.total ? `<tr><td>Déficit foncier : ${eur(e.deficitFoncier.imputeRevenuGlobal)} déduits du revenu, ${eur(e.deficitFoncier.reporte)} reportés sur les loyers des 10 prochaines années (dont ${eur(e.deficitFoncier.reporteInterets)} d’intérêts d’emprunt)</td><td>${eur(e.deficitFoncier.total)}</td></tr>` : ''}
      <tr class="tot"><td>Impôt dû pour ${anE()}</td><td>${eur(e.totalAPayer)}</td></tr></tbody></table>
      <p class="sous">Impôt dû pour l’année, avant ce qui est déjà prélevé à la source ou versé en acompte : le solde à payer (ou rembourser) sera sur l’avis.</p>
      ${(a.aCompleter || []).map((t) => `<p class="erreur">⚠ ${esc(t)}</p>`).join('')}
      ${a.sansSalaire.pinelPerdu > 0 ? `<p class="phrase">Sans salaire de ${esc(GERANT)} (environ ${eur(a.revenuGerantSansSalaire)} de revenu de gérant après plan retraite, ${eur(a.sansSalaire.revenuGerant)} avant), tu perds ${eur(a.sansSalaire.pinelPerdu)} de Pinel. Il faudrait environ <b>${eur(a.cible)}</b> de revenu de gérant avant le 31/12 pour tout utiliser ; les cotisations à payer en plus ne sont pas calculées ici.</p>` : ''}
      <p class="sous">${esc(a.noteGerant || '')}</p></section>
      <section class="bloc"><h2>Pour la déclaration de mai ${anS}</h2><ul class="points">
      ${a.comptesEtranger.map((c) => `<li>${c.aDeclarer ? '⚠' : '✓'} ${esc(c.nom)} : ${c.aDeclarer ? `${c.crypto ? 'compte d’actifs numériques' : 'compte'} à l’étranger à déclarer (${esc(c.amende || '')})` : 'rien à déclarer'}</li>`).join('')}
      <li>Allocation France Travail et Pinel (${eur(a.pinel)}) à reporter.</li></ul></section>${vueDri3916(anE())}${vueRegles()}${vueLoiFinances()}${vueCalendrier()}`;
  }

  // 05/12 (faille A15) : contrôle avant dépôt : un feu par déclaration, puis ce qui a changé depuis l'an dernier
  function vueAvantDepot(an) {
    const x = (d.avantDepot || []).find((y) => y.annee === an);
    if (!x) return '';
    const f = { rouge: '🔴', orange: '🟠', vert: '🟢' };
    const mot = { rouge: 'à corriger avant de déposer', orange: 'à vérifier ou compléter', vert: 'prête' };
    const v = (n) => (n == null ? '—' : typeof n === 'boolean' ? (n ? 'cochée' : 'non') : eur(n));
    return `<section class="bloc"><h2>${f[x.feu]} Avant dépôt des revenus ${an} : ${mot[x.feu]}</h2>
      ${x.limite ? `<p class="sous">Date limite : ${esc(x.limite.date.split('-').reverse().join('/'))}${x.limite.confirmee ? '' : ' (à confirmer)'}${x.limite.jours >= 0 ? `, dans ${x.limite.jours} jours` : ''}.</p>` : ''}
      <table class="tab"><tbody>${x.blocs.map((b) => `<tr><td>${f[b.feu]} ${esc(b.nom)}</td><td>${b.points.length ? `<ul class="points">${b.points.map((p) => `<li>${f[p.niveau]} ${esc(p.texte)}</li>`).join('')}</ul>` : 'rien à redire'}</td></tr>`).join('')}</tbody></table>
      ${x.changements.length ? `<h3>Ce qui a changé depuis ${an - 1}</h3><table class="tab"><thead><tr><th>Case</th><th>Changement</th><th>${an - 1}</th><th>${an}</th><th>Raison écrite</th></tr></thead><tbody>
        ${x.changements.map((c) => `<tr><td>${esc(c.case)}</td><td>${esc(c.quoi)}</td><td style="white-space:nowrap">${v(c.avant)}</td><td style="white-space:nowrap">${v(c.apres)}</td><td>${c.explication ? esc(c.explication) : (c.quoi === 'disparue' ? '🔴 aucune' : '—')}</td></tr>`).join('')}</tbody></table>` : ''}
    </section>`;
  }

  // 05/12 (faille A12) : dates limites des déclarations ; une date estimée est dite « à confirmer »
  function vueCalendrier() {
    const c = d.calendrier;
    if (!c) return '';
    const ic = { 'en retard': '🔴', proche: '🟠', 'à venir': '⚪', faite: '✅', 'à confirmer': '❔' };
    return `<section class="bloc"><h2>Dates limites</h2><table class="tab"><tbody>
      ${c.echeances.map((e) => `<tr><td>${ic[e.etat] || ''} ${esc(e.date.split('-').reverse().join('/'))}${e.confirmee ? '' : ' <span class="sous">(à confirmer)</span>'}</td><td>${esc(e.quoi)}${e.aConfirmer ? `<br><b>${esc(e.aConfirmer)}</b>` : ''}<br><span class="sous">${esc((e.qui || []).join(', '))} — ${esc(e.source || '')}</span></td><td>${e.etat === 'faite' ? 'fait' : e.etat === 'à confirmer' ? 'à confirmer' : e.jours < 0 ? `${-e.jours} j de retard` : `dans ${e.jours} j`}</td></tr>`).join('')}
      </tbody></table>${vueConditions(c)}</section>`;
  }

  // 06/12 (T12, Agenda 2) : alertes (périodicité de TVA à recopier…), obligations « à confirmer » et « sans objet » avec leur raison
  function vueConditions(c) {
    const al = (c.alertes || []).map((a) => `<li>${a.bloquante ? '🔴 <b>bloquant</b>' : '🟠'} ${esc(a.quoi)}</li>`).join('');
    const ligne = (e) => `<li>${esc(e.quoi)} <span class="sous">(${esc((e.qui || []).join(', '))}) : ${esc(e.raison || '')}</span></li>`;
    const ac = (c.aConfirmer || []).map(ligne).join(''), so = (c.sansObjet || []).map(ligne).join('');
    return `${al ? `<h3>Alertes</h3><ul>${al}</ul>` : ''}${ac ? `<h3>À confirmer (sans date)</h3><ul>${ac}</ul>` : ''}${so ? `<details><summary>Sans objet (${(c.sansObjet || []).length})</summary><ul>${so}</ul></details>` : ''}`;
  }

  // 05/12 (faille A11) : loi de finances 2027 en discussion : rien ne s'applique avant sa publication
  function vueLoiFinances() {
    const l = d.loiFinances;
    if (!l) return '';
    return `<section class="bloc"><h2>Loi de finances de l’an prochain : ${esc(l.statut || '')}</h2>
      ${(l.alertes || []).map((a) => `<p>⚠ ${esc(a)}</p>`).join('')}
      ${l.etape ? `<p class="sous">${esc(l.etape)}</p>` : ''}
      <ul class="points">${(l.mesures || []).map((m) => `<li>${m.applicable ? '✅' : '⏳'} <b>${esc(m.sujet)}</b> : ${esc(m.texte)}${m.effet ? `<br><span class="sous">Pour ${PRENOM} : ${esc(m.effet)}</span>` : ''}</li>`).join('')}</ul>
      <p class="sous">Suivi du ${esc(l.verifieLe || '?')} — ${esc(l.source || '')}</p></section>`;
  }

  // 05/12 (faille A10) : règles fiscales sans contrôle récent ou pas confirmées pour l'année : à revérifier avant la déclaration
  function vueRegles() {
    const r = d.regles || [];
    return `<section class="bloc"><h2>Règles fiscales à revérifier pour ${anE()} (${r.length})</h2>
      ${r.length ? `<ul class="points">${r.map((x) => `<li>⚠ <b>${esc(x.nom || x.regle)}</b> : ${esc(x.raisons.join(' ; '))}<br><span class="sous">${esc(x.source || '')}</span></li>`).join('')}</ul>` : '<p class="sous">✅ Toutes les règles sont contrôlées et confirmées pour l’année.</p>'}
      <p class="sous">Une règle revérifiée : mettre sa date dans « verifieLe » et l’année dans « annees » (config/fiscalite.json).</p></section>`;
  }

  // 05/12 (faille A07) : déclaration des revenus des indépendants (DRI) et comptes à l'étranger (3916), case par case
  function vueDri3916(an) {
    const x = (d.dri3916 || []).find((y) => y.annee === an);
    if (!x) return '';
    const r = x.dri, t = x.d3916, ko = [...r.controles, ...t.controles].filter((c) => !c.ok);
    const val = (v) => (v == null ? '<span class="erreur">à remplir</span>' : v === true ? '☑ cochée' : v === false ? '☐' : eur(v));
    return `<section class="bloc"><h2>Indépendants (DRI) et comptes à l’étranger (3916) ${an}</h2><table class="calcul"><tbody>
      <tr><td>DSAE Affilié au régime des indépendants</td><td>${val(r.cases.DSAE)}</td></tr>
      <tr><td>DSEC Rémunération de gérant brute de cotisations</td><td>${val(r.cases.DSEC)}</td></tr>
      ${r.dsecCalculee ? `<tr><td>DSEC d’après les comptes (${r.dsecCalculee.validee ? 'règle validée' : 'à vérifier'})</td><td>${r.dsecCalculee.bas === r.dsecCalculee.haut ? val(r.dsecCalculee.bas) : `${val(r.dsecCalculee.bas)} à ${val(r.dsecCalculee.haut)}`}</td></tr>` : ''}
      ${r.dsecTotal ? `<tr><td>DSEC avec ${esc(r.dsecTotal.autres.map((a) => a.societe).join(', '))} (${r.dsecTotal.haut == null ? 'incomplet : cotisations inconnues' : 'à vérifier'})</td><td>${r.dsecTotal.haut == null ? `au moins ${val(r.dsecTotal.bas)}` : r.dsecTotal.bas === r.dsecTotal.haut ? val(r.dsecTotal.bas) : `${val(r.dsecTotal.bas)} à ${val(r.dsecTotal.haut)}`}</td></tr>` : ''}
      <tr><td>DSAA Dividendes soumis à cotisations</td><td>${val(r.cases.DSAA)}</td></tr>
      <tr><td>8UU Compte à l’étranger</td><td>${val(t.case8UU)}</td></tr>
      ${t.comptes.map((c) => `<tr><td>3916 : ${esc(c.nom)} (${esc(c.type)}${c.ouvert ? `, ouvert en ${c.ouvert}` : ''})</td><td>à déclarer</td></tr>`).join('')}</tbody></table>
      ${[...r.points, ...t.points].map((p) => `<p class="sous">• ${esc(p.titre)} : ${esc(p.detail)}</p>`).join('')}
      ${(r.aCollecter || []).map((c) => `<p class="sous">📥 À collecter : ${esc(c.quoi)} : ${esc(c.ou)}.</p>`).join('')}
      ${ko.length ? `<p class="sous">❌ ${ko.map((c) => esc(c.nom)).join(' ; ')}</p>` : ''}
      ${!ko.length && r.controles.length && !(r.dsecTotal && r.dsecTotal.haut == null) ? `<p class="sous">DRI vraisemblable (${r.controles.map((c) => esc(c.nom)).join(' ; ')}) : ${!r.dsecCalculee ? 'pas de calcul sur les comptes à comparer' : r.dsecCalculee.validee ? 'DSEC comparée aux comptes' : 'règle de calcul de la DSEC pas encore validée'} (pas vert).</p>` : ''}
      ${!ko.length && t.controles.length ? `<p class="sous">${t.source ? `✅ 3916 comparé : cases comparées : ${t.controles.map((c) => esc(c.nom)).join(' ; ')}.` : 'Pas encore de 3916 déposé à comparer (pas vert).'}</p>` : ''}</section>`;
  }

  function vueManque() {
    if (!manque) return '<p class="charge">Lecture de OneDrive…</p>';
    if (manque.erreur) return `<div class="bloc"><p class="erreur">${esc(manque.erreur)}</p></div>`;
    const lignes = [];
    for (const gr of manque.groupes) for (const doc of gr.docs) {
      const c = doc.cases.filter((x) => x.etat === 'manque');
      if (c.length) lignes.push(`<li><span class="bien">${esc(gr.nom)}</span><span>${esc(doc.nom)}<br><span class="ou">${esc(doc.ou)}</span></span><span class="quand">${esc(c.map((x) => x.libelle).join(', '))}</span></li>`);
    }
    return `${bandeauCopie(manque)}${window.LMNPJeu && window.LMNPJeu.alerte ? '<p>' + window.LMNPJeu.alerte(manque) + '</p>' : ''}<p><button class="btn" id="jeu-go">🎯 On en est où ?</button></p><section class="bloc"><h2>Documents manquants ${AN}</h2><p class="sous">Comparés à ton OneDrive (dossier des impôts).</p>${lignes.length ? `<ul class="afaire">${lignes.join('')}</ul>` : `<p class="vide">${window.LMNPJeu.phraseVide(manque)}</p>`}</section>`;
  }

  // Étape 3 (20/11) : les papiers de la déclaration du printemps suivant, reçus ou attendus, et l'impôt de l'année estimé
  const ICONE = { ok: '✅', a_venir: '⏳', manque: '⚠', a_verifier: '🔎', introuvable: '✖' };
  function vueCourant() {
    const e = d.anEstime.sansSalaire;
    // 04/12 (audit M10) : la mention datée de la relance disparaît après sa date ; la phrase entière, après l'année estimée
    const rel = d.anEstime.conseilRelance && new Date() <= new Date(d.anEstime.conseilRelance + 'T23:59:59') ? ` (relance du ${String(d.anEstime.conseilRelance).split('-').reverse().join('/')})` : ''; const conseil = new Date().getFullYear() <= anE() && d.anEstime.conseil ? ` ${esc(String(d.anEstime.conseil).replace(/\.?$/, rel + '.'))}` : ''; // 07/12 (T13) : conseil lu dans config/perso.json
    const tete = `${alerteOneDrive(d)}<section class="bloc"><h2>Au fil de l’eau</h2><p class="sous">Chaque papier fiscal qui arrive par mail (relevé fiscal des banques, attestation PER, intérêts d’emprunt, reçu de don) est rangé tout seul dans le dossier des impôts « Revenus ${anE()} », avec un nom clair. Les autres sont à télécharger : la liste dit où.</p>
      <p class="phrase">Impôt ${anE()} estimé sans salaire de ${esc(GERANT)} : <b>${eur(e.impotFinal)}</b> (Pinel perdu : ${eur(e.pinelPerdu)}).${conseil}</p></section>`;
    if (!manque) return tete + '<p class="charge">Lecture de OneDrive…</p>';
    if (manque.erreur) return tete + `<div class="bloc"><p class="erreur">${esc(manque.erreur)}</p></div>`;
    const lignes = [];
    for (const gr of manque.groupes.filter((x) => x.id === 'justificatifs')) for (const doc of gr.docs) {
      const c = doc.cases[0] || { etat: 'a_venir' };
      lignes.push(`<li><span class="bien">${ICONE[c.etat] || ''}</span><span>${esc(doc.nom)}<br><span class="ou">${esc(c.etat === 'ok' ? 'reçu' : doc.ou)}</span></span><span class="quand">${c.etat === 'ok' ? '' : c.limite ? 'avant le ' + esc(dateFr(c.limite)) : ''}</span></li>`);
    }
    return tete + `<section class="bloc"><h2>Papiers pour la déclaration de mai ${anE() + 1}</h2><ul class="afaire">${lignes.join('')}</ul></section>`;
  }


  // 20/11 : mode « On en est où ? » (une carte à la fois), le même que l'outil LMNP (public/lmnp-jeu.js)
  function brancherJeu() {
    const b = document.getElementById('jeu-go');
    if (!b || !window.LMNPJeu || !manque || manque.erreur) return;
    b.onclick = () => window.LMNPJeu.ouvrir({ donnees: manque, an: AN, pref: 'perso|', nom: 'Compta perso',
      recharger: () => { manque = null; chargerManque(); },
      decider: async (cle, decision) => {
        const r = await fetch('/api/gestion-decision', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ societe: 'perso', an: AN, cle, decision }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.erreur) throw new Error(j.erreur || j.message || 'Erreur ' + r.status);
      } });
  }

  // 20/11 (audit) : les onglets chiffrés attendent les chiffres (ou disent qu'ils sont indisponibles) sans bloquer les autres
  const chiffres = (vue) => (!d ? '<p class="charge">Chargement…</p>' : d.erreur ? `<div class="bloc"><p class="erreur">Chiffres indisponibles : ${esc(d.erreur)}</p></div>` : vue());
  function rendu() {
    let corps = '';
    ongletAnnee();
    if (onglet === 'cloture') corps = chiffres(vueClose);
    else if (onglet === 'encours') corps = chiffres(vueEstimee);
    else if (/^\d{4}$/.test(onglet)) corps = chiffres(() => ''); // ancien lien : en attente des chiffres pour choisir l'année
    else if (onglet === 'manque') corps = vueManque();
    else if (onglet === 'collecte') corps = bandeauCopie(manque) + window.OuTrouver.html(manque, 'de tes impôts perso');
    else if (onglet === 'commun') corps = vueCommun();
    else corps = bandeauCopie(manque) + chiffres(vueCourant); // 09/12 (D43) : cet onglet lit aussi « manque » : la date d'une copie est dite
    app.innerHTML = entete() + corps;
    brancher();
    brancherJeu();
  }

  app.innerHTML = '<p class="charge">Chargement…</p>';
  charger();
  if (onglet === 'manque' || onglet === 'courant' || onglet === 'collecte') chargerManque();
  if (onglet === 'commun') chargerCommun();
})();
