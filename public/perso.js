// Outil « Mes comptes perso » : onglets 2025 (déclaration vérifiée), 2026 (estimation), Ce qui manque, Au fil de l'eau (étape 3, à venir).
// Les règles et les chiffres sont côté serveur (api/_perso.js) ; « Ce qui manque » vient de api/_gestion.js (catalogue perso).
(function () {
  const app = document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (n) => (n == null ? '–' : Math.round(n).toLocaleString('fr-FR') + ' €');
  const dateFr = (iso) => String(iso || '').split('-').reverse().join('/');
  let onglet = new URLSearchParams(location.search).get('o') || 'manque';
  const AN = new Date().getFullYear(); // année des documents attendus (20/11, audit : plus d'année écrite en dur)
  let d = null, manque = null, estimation = null;
  let gerant = 0;

  async function api(url) {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (r.status === 401) { connexion(); throw new Error('connexion'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || j.erreur || 'Erreur ' + r.status);
    return j;
  }
  async function charger() {
    // 20/11 (audit) : le revenu de gérant affiché d'abord est celui « sans salaire » (environ 1 500 €), pas la cible pour tout utiliser le Pinel
    try { d = await api('/api/perso'); gerant = d.a2026.sansSalaire.revenuGerant || 0; estimation = null; }
    catch (e) { if (e.message === 'connexion') return; d = { erreur: window.QG_lisible(e.message) }; }
    rendu();
  }
  async function chargerManque() {
    // 20/11 (audit) : après un 401, le formulaire de connexion reste affiché (pas de re-rendu)
    try { manque = await api('/api/gestion?s=perso&an=' + AN); } catch (e) { if (e.message === 'connexion') return; manque = { erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'manque' || onglet === 'courant' || onglet === 'collecte') rendu();
  }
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
  const ONGLETS = [['manque', 'Ce qui manque'], ['2026', '2026 en cours'], ['2025', '2025 clôturé'], ['courant', 'Au fil de l’eau'], ['commun', 'Chiffres communs'], ['collecte', 'Collecte']];
  // Base commune (20/11) : chiffres partagés avec LMNP, FCI et Chelsy Invest ; une correction ici vaut pour tous les outils
  let commun = null;
  async function chargerCommun() {
    try { commun = await api('/api/commun'); } catch (e) { if (e.message === 'connexion') return; commun = { erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'commun') rendu();
  }
  const OUTIL = { lmnp: 'LMNP', perso: 'Perso', fci: 'FCI', chelsy: 'Chelsy Invest' };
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
      <nav class="onglets">${ONGLETS.map(([id, nom]) => `<button data-o="${id}" class="${id === onglet ? 'actif' : ''}">${nom}</button>`).join('')}</nav>`;
  }
  function brancher() {
    app.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { onglet = b.dataset.o; history.replaceState(null, '', '/perso?o=' + onglet); if ((onglet === 'manque' || onglet === 'courant' || onglet === 'collecte') && !manque) chargerManque(); if (onglet === 'commun' && !commun) chargerCommun(); rendu(); }; });
    app.querySelectorAll('[data-ch]').forEach((i) => { i.onkeydown = (ev) => { if (ev.key === 'Enter') i.blur(); }; i.onchange = () => corriger(i); });
    const f = document.getElementById('f-gerant');
    if (f) f.onsubmit = async (ev) => { ev.preventDefault(); gerant = Number(f.querySelector('input').value.replace(/\s/g, '')) || 0; estimation = await api('/api/perso?gerant=' + gerant); rendu(); };
  }

  function vue2025() {
    const a = d.a2025;
    // 04/12 : un point réglé (« regle » dans config/perso.json) n'est plus compté dans « À faire »
    const points = a.points.filter((p) => !p.regle).map((p) => `<div class="point"><b>${esc(p.titre)}</b>${p.gain ? ` — <b>${eur(p.gain)}</b> à récupérer${p.id === 'per' ? ' (estimation)' : ''}` : ''}<br>
      <span class="sous">${esc(p.detail)}</span><br><span>➜ ${esc(p.action)}</span></div>`).join('');
    return `<div class="resume">
      <div class="tuile" style="--c:var(--venir)"><div class="nb">${eur(a.avis.impot)}</div><div class="nom">Impôt 2025 payé</div></div>
      <div class="tuile" style="--c:var(--ok)"><div class="nb">${eur(a.avis.rembourse)}</div><div class="nom">Remboursé le ${dateFr(a.avis.rembourseLe)}</div></div>
      <div class="tuile" style="--c:var(--manque)"><div class="nb">${eur(a.avecPinel.utilisee)}</div><div class="nom">En trop (Pinel oublié)</div></div>
      <div class="tuile" style="--c:var(--verif)"><div class="nb">${a.avis.tmi} %</div><div class="nom">Taux de ta dernière tranche</div></div></div>
      <section class="bloc"><h2>À faire (${a.points.filter((p) => !p.regle).length})</h2>${points}${a.points.filter((p) => p.regle).map((p) => `<p class="sous">✓ ${esc(p.titre)} : ${esc(p.action)}</p>`).join('')}</section>
      <section class="bloc"><h2>Le calcul de ton impôt 2025</h2><table class="calcul"><tbody>
      ${a.revenus.map((r) => `<tr><td>${esc(r.libelle)}</td><td>${eur(r.montant)}</td></tr>`).join('')}
      <tr class="tot"><td>Revenu imposable</td><td>${eur(a.revenuImposable)}</td></tr>
      <tr><td>Impôt (barème, après décote)</td><td>${eur(a.avis.impot)}</td></tr>
      <tr><td>Avec la réduction Pinel</td><td>${eur(a.avecPinel.reste)}</td></tr></tbody></table>
      <p class="sous">${a.controleOk ? '✅ Le calcul de l’outil redonne exactement l’impôt de ton avis.' : '❌ Écart avec l’avis : à vérifier.'} Sources : avis et déclaration 2025 (OneDrive, 31 - Impôts).</p></section>`;
  }

  function vue2026() {
    const a = d.a2026, e = estimation || a.sansSalaire;
    return `<section class="bloc"><h2>Ton impôt 2026 (estimation)</h2>
      <p class="sous">Revenus connus (mis à jour le 20/11/2026) : ${a.connus.map((c) => `${esc(c.libelle)} ${eur(c.montant)}`).join(' ; ')}. Plan retraite AG2R : ${eur(a.per)} (déduits). Barème ${d.bareme} en attendant celui de 2026.</p>
      <form id="f-gerant" class="champ"><label>Revenu de gérant 2026 (après cotisations) <input inputmode="numeric" value="${e.revenuGerant}"></label><button class="btn">Calculer</button></form>
      <table class="calcul"><tbody>
      <tr><td>Revenu imposable</td><td>${eur(e.revenuImposable)}</td></tr>
      <tr><td>Impôt avant Pinel</td><td>${eur(e.net)}</td></tr>
      <tr><td>Réduction Pinel utilisée</td><td>${eur(e.pinelUtilise)}</td></tr>
      <tr class="tot"><td>Réduction Pinel perdue</td><td>${eur(e.pinelPerdu)}</td></tr>
      <tr><td>Impôt sur le revenu</td><td>${eur(e.impotFinal)}</td></tr>
      <tr><td>Prélèvements sociaux sur les revenus fonciers</td><td>${eur(e.prelevementsSociaux)}</td></tr>
      <tr class="tot"><td>Total à payer</td><td>${eur(e.totalAPayer)}</td></tr></tbody></table>
      <p class="phrase">Sans salaire de FCI (environ 1 500 € de revenu de gérant), tu perds ${eur(a.sansSalaire.pinelPerdu)} de Pinel. Il faudrait environ <b>${eur(a.cible)}</b> de revenu de gérant avant le 31/12 pour tout utiliser, mais les cotisations dépasseraient sans doute le gain.</p>
      <p class="sous">${esc(a.noteGerant || '')}</p></section>
      <section class="bloc"><h2>Pour la déclaration de mai 2027</h2><ul class="points">
      ${a.comptesEtranger.map((c) => `<li>${c.aDeclarer ? '⚠' : '✓'} ${esc(c.nom)} : ${c.aDeclarer ? 'compte à l’étranger à déclarer (1 500 € d’amende sinon)' : 'rien à déclarer'}</li>`).join('')}
      <li>Allocation France Travail et Pinel (4 340 €) à reporter.</li></ul></section>`;
  }

  function vueManque() {
    if (!manque) return '<p class="charge">Lecture de OneDrive…</p>';
    if (manque.erreur) return `<div class="bloc"><p class="erreur">${esc(manque.erreur)}</p></div>`;
    const lignes = [];
    for (const gr of manque.groupes) for (const doc of gr.docs) {
      const c = doc.cases.filter((x) => x.etat === 'manque');
      if (c.length) lignes.push(`<li><span class="bien">${esc(gr.nom)}</span><span>${esc(doc.nom)}<br><span class="ou">${esc(doc.ou)}</span></span><span class="quand">${esc(c.map((x) => x.libelle).join(', '))}</span></li>`);
    }
    return `${window.LMNPJeu && window.LMNPJeu.alerte ? '<p>' + window.LMNPJeu.alerte(manque) + '</p>' : ''}<p><button class="btn" id="jeu-go">🎯 On en est où ?</button></p><section class="bloc"><h2>Documents manquants ${AN}</h2><p class="sous">Comparés à ton OneDrive (31 - Impôts).</p>${lignes.length ? `<ul class="afaire">${lignes.join('')}</ul>` : '<p class="vide">Rien ne manque pour l’instant.</p>'}</section>`;
  }

  // Étape 3 (20/11) : les papiers de la déclaration de mai 2027, reçus ou attendus, et l'impôt 2026 estimé
  const ICONE = { ok: '✅', a_venir: '⏳', manque: '⚠', a_verifier: '🔎', introuvable: '✖' };
  function vueCourant() {
    const e = d.a2026.sansSalaire;
    const tete = `<section class="bloc"><h2>Au fil de l’eau</h2><p class="sous">Chaque papier fiscal qui arrive par mail (relevé fiscal des banques, attestation PER, intérêts d’emprunt, reçu de don) est rangé tout seul dans « 31 - Impôts/Revenus 2026 », avec un nom clair. Les autres sont à télécharger : la liste dit où.</p>
      <p class="phrase">Impôt 2026 estimé sans salaire de FCI : <b>${eur(e.impotFinal)}</b> (Pinel perdu : ${eur(e.pinelPerdu)}). Ne pas te rémunérer en 2026 : à faire confirmer par Fideliance (relance du 08/12/2026).</p></section>`;
    if (!manque) return tete + '<p class="charge">Lecture de OneDrive…</p>';
    if (manque.erreur) return tete + `<div class="bloc"><p class="erreur">${esc(manque.erreur)}</p></div>`;
    const lignes = [];
    for (const gr of manque.groupes.filter((x) => x.id === 'justificatifs')) for (const doc of gr.docs) {
      const c = doc.cases[0] || { etat: 'a_venir' };
      lignes.push(`<li><span class="bien">${ICONE[c.etat] || ''}</span><span>${esc(doc.nom)}<br><span class="ou">${esc(c.etat === 'ok' ? 'reçu' : doc.ou)}</span></span><span class="quand">${c.etat === 'ok' ? '' : c.limite ? 'avant le ' + esc(dateFr(c.limite)) : ''}</span></li>`);
    }
    return tete + `<section class="bloc"><h2>Papiers pour la déclaration de mai 2027</h2><ul class="afaire">${lignes.join('')}</ul></section>`;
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
    if (onglet === '2025') corps = chiffres(vue2025);
    else if (onglet === '2026') corps = chiffres(vue2026);
    else if (onglet === 'manque') corps = vueManque();
    else if (onglet === 'collecte') corps = window.OuTrouver.html(manque, 'de tes impôts perso');
    else if (onglet === 'commun') corps = vueCommun();
    else corps = chiffres(vueCourant);
    app.innerHTML = entete() + corps;
    brancher();
    brancherJeu();
  }

  app.innerHTML = '<p class="charge">Chargement…</p>';
  charger();
  if (onglet === 'manque' || onglet === 'courant' || onglet === 'collecte') chargerManque();
  if (onglet === 'commun') chargerCommun();
})();
