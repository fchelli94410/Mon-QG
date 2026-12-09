// Outils de gestion des sociétés tenues et Compta perso — écran « Ce qui manque » (même principe que l'outil LMNP).
// Les règles sont côté serveur (api/_gestion.js) ; ici on affiche et on enregistre les réponses de Franck.
(function () {
  const app = document.getElementById('app');
  const ligneControle = (d) => { const k = d && d.controle; const t = d && d.maj && !isNaN(new Date(d.maj)) ? new Date(d.maj) : null; if (!t) return ''; const o = { timeZone: 'Europe/Paris' }; const quand = `Dernière vérification le ${t.toLocaleDateString('fr-FR', { ...o, day: '2-digit', month: '2-digit', year: 'numeric' })} à ${t.toLocaleTimeString('fr-FR', { ...o, hour: '2-digit', minute: '2-digit' })} (heure de Paris)`; return `<span title="Statut posé par le contrôle automatique (liste des dossiers lue à ce calcul), jamais à la main">${quand}${k ? ` · ${k.verifiees} vérifiées / ${k.nonVerifiables} non vérifiées${k.aReverifier ? ` · ${k.aReverifier} à revérifier` : ''}${k.tranchees ? ` · ${k.tranchees} tranchées par toi` : ''}` : ''}</span>`; }; // points 32 à 34 (V4)
  const MOIS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const ETATS = { ok: 'Reçu', manque: 'Manquant', a_verifier: 'À vérifier', a_reverifier: 'À revérifier (deux valeurs)', a_venir: 'À venir', introuvable: 'Introuvable' };
  // 07/12 (T13) : sociétés tenues lues dans public/reglages.js (écrit depuis config/gestion.json)
  const SOCIETES = [...(window.QG_REGLAGES || { societes: [] }).societes.map((x) => [x.id, x.nom]), ['perso', 'Compta perso'], ['participations', 'Sociétés (contrôle)']];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const params = new URLSearchParams(location.search);
  if (params.get('s') === 'perso') location.replace('/perso');
  let societe = SOCIETES.some(([id]) => id === params.get('s')) ? params.get('s') : SOCIETES[0][0];
  let an = new Date().getFullYear();
  let donnees = null;

  // 09/12 (D43) : dernière lecture gardée affichée tout de suite (avec sa date), remplacée par la relecture en direct
  let echecDirect = '';
  const bandeauCopie = () => (window.QG_copie ? window.QG_copie.bandeau(donnees, echecDirect, esc) : '');
  async function charger(frais) {
    const btn = document.getElementById('actu');
    if (btn) { btn.disabled = true; btn.textContent = 'Lecture de OneDrive…'; }
    const s0 = societe, a0 = an, memeEcran = () => s0 === societe && a0 === an; echecDirect = '';
    let echec = ''; if (!donnees && window.QG_copie) window.QG_copie.lire(`/api/gestion?s=${s0}&an=${a0}`).then((c) => { if (c && !donnees && memeEcran()) { donnees = c; echecDirect = echec; rendu(); } });
    try {
      const r = await fetch(`/api/gestion?s=${societe}&an=${an}${frais ? '&frais=1' : ''}`, { credentials: 'same-origin' });
      if (r.status === 401) return connexion();
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || d.erreur || 'Erreur ' + r.status);
      if (!memeEcran()) return;
      donnees = d;
      rendu();
    } catch (e) {
      if (!memeEcran()) return;
      echec = window.QG_lisible(e.message); if (donnees && donnees.copie) { echecDirect = echec; rendu(); return; } // la copie datée reste, l'échec est dit
      app.innerHTML = entete() + `<div class="bloc"><p class="erreur">${esc(window.QG_lisible(e.message))}</p><button class="btn" onclick="location.reload()">Réessayer</button></div>`;
      brancher();
    }
  }

  function connexion(msg) {
    app.innerHTML = `<form class="connexion"><h1>Gestion</h1><input type="password" autocomplete="current-password" placeholder="Mot de passe Mon QG" required>
      <button class="btn" type="submit">Entrer</button>${msg ? `<p class="erreur">${esc(msg)}</p>` : ''}</form>`;
    const f = app.querySelector('form');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: f.querySelector('input').value }) });
      if (r.ok) { app.innerHTML = '<p class="charge">Lecture de OneDrive…</p>'; charger(); } else connexion('Mot de passe incorrect.');
    };
    f.querySelector('input').focus();
  }

  function entete() {
    const ans = [an - 1, an, an + 1].filter((x) => x >= ((donnees && donnees.premiereAnnee) || 0) && x <= new Date().getFullYear()); // 07/12 (T13) : première année lue dans les réglages
    return `<header class="entete"><h1>Gestion</h1>
      <div class="societes">${SOCIETES.map(([id, nom]) => `<button data-soc="${id}" class="${id === societe ? 'actif' : ''}">${esc(nom)}</button>`).join('')}</div>
      <div class="an">${ans.map((x) => `<button data-an="${x}" class="${x === an ? 'actif' : ''}">${x}</button>`).join('')}</div>
      <div class="droite">${ligneControle(donnees)}${window.LMNPJeu && window.LMNPJeu.alerte ? window.LMNPJeu.alerte(donnees) : ''}<button class="btn" id="actu">Actualiser</button></div></header>`;
  }

  function changer(fn) { fn(); donnees = null; history.replaceState(null, '', '/gestion?s=' + societe); app.innerHTML = entete() + '<p class="charge">Lecture de OneDrive…</p>'; brancher(); charger(); }
  function brancher() {
    app.querySelectorAll('[data-soc]').forEach((b) => { b.onclick = () => (b.dataset.soc === 'perso' ? (location.href = '/perso') : changer(() => { societe = b.dataset.soc; })); });
    app.querySelectorAll('[data-an]').forEach((b) => { b.onclick = () => changer(() => { an = +b.dataset.an; }); });
    const a = document.getElementById('actu');
    if (a) a.onclick = () => charger(true);
    app.querySelectorAll('[data-decider]').forEach((b) => { b.onclick = () => decider(JSON.parse(b.dataset.cles), b.dataset.decider, b); });
    app.querySelectorAll('[data-classer]').forEach((b) => { b.onclick = () => classer(b.dataset.classer, b); });
  }

  async function envoyer(corps, bouton) {
    bouton.disabled = true; bouton.textContent = '…';
    try {
      const r = await fetch('/api/gestion-decision', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ societe, an, ...corps }) });
      if (r.status === 401) return connexion();
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.erreur) throw new Error(d.erreur || d.message);
      charger(true);
    } catch (e) { echecDecision(bouton, e); }
  }
  const echecDecision = (bouton, e) => window.QG_echecDecision(bouton, e); // 06/12 (V6) : public/decision-erreur.js
  const decider = (cles, decision, bouton) => envoyer({ cles, decision }, bouton);
  function classer(id, bouton) {
    const choix = (document.getElementById('cl-' + id) || {}).value;
    if (choix) envoyer({ cle: 'fic|' + id, decision: choix }, bouton);
  }

  const ouTrouver = (doc) => (doc.collecte === 'mail' ? `Arrive par mail, rangé tout seul (${doc.ou})` : doc.collecte === 'comptable' ? `Envoyé par le comptable : ${doc.ou}` : `À télécharger par toi : ${doc.ou}`);

  // 04/12 : pour chaque manquant, déjà demandé (à qui, quand) ou encore à demander
  const jjmm = (d) => String(d || '').split('-').reverse().slice(0, 2).join('/');
  // 04/12 (audit) : un papier à télécharger soi-même n'est pas « pas encore demandé » (en rouge) mais « à récupérer toi-même »
  // 04/12 (audit 2) : plusieurs périodes manquantes dont une seule demandée : la demande dit les périodes qu'elle couvre,
  // et les autres restent « Pas encore demandé (sept., oct., nov.) »
  function statutDemande(manque, doc) {
    if (!manque.length) return '';
    const plusieurs = manque.length > 1, lib = (l) => (plusieurs && l.length ? ` (${l.map((c) => c.libelle).join(', ')})` : '');
    const demandees = manque.filter((c) => c.demande), reste = manque.filter((c) => !c.demande);
    const dem = [...demandees].sort((a, b) => String(b.demande.date).localeCompare(String(a.demande.date)))[0];
    let h = '';
    if (dem) { const d = dem.demande; const t = `Demandé${d.a ? ' à ' + d.a : ''} le ${jjmm(d.date)}${lib(demandees)}${dem.malAdresse ? ' ⚠ ' + dem.malAdresse : ''}`; h = `<br><span class="ou">${d.lien ? `<a href="${esc(d.lien)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t)}</span>`; }
    if (!reste.length) return h;
    // 07/12 : « à produire » (Mon QG le fabrique pour l'exercice), « à retrouver » (papier déjà envoyé ou établi : mails, OneDrive,
    // infogreffe) : jamais « pas encore demandé ». Relecture F5 : une ligne qui mêle plusieurs cas les dit case par case
    const produire = reste.filter((c) => c.aProduire), retrouver = reste.filter((c) => !c.aProduire && c.aRetrouver), autres = reste.filter((c) => !c.aProduire && !c.aRetrouver);
    const melange = [produire, retrouver, autres].filter((l) => l.length).length > 1 || !!dem;
    const lib2 = (l) => (melange && plusieurs && l.length ? ` (${l.map((c) => c.libelle).join(', ')})` : '');
    if (produire.length) h += `<br><span class="ou">${esc('À produire par Mon QG' + lib2(produire))}</span>`;
    if (retrouver.length) h += `<br><span class="ou">${esc('À retrouver (mails, OneDrive, infogreffe…)' + lib2(retrouver))}</span>`;
    if (!autres.length) return h;
    if (doc && doc.collecte === 'toi') return h + `<br><span class="ou">${esc('À récupérer toi-même' + lib2(autres))}</span>`;
    return h + `<br><span class="ou" style="color:var(--manque)">${esc('Pas encore demandé' + lib2(autres))}</span>`;
  }

  // Liste « à récupérer » : un document manquant par ligne, périodes regroupées, avec les 2 réponses possibles
  function aRecuperer(d) {
    const lignes = [];
    for (const gr of d.groupes) for (const doc of gr.docs) {
      // 04/12 (audit) : les cases « À vérifier » (mois avec activité) sont listées aussi, plus seulement les manquantes
      const manque = doc.cases.filter((c) => c.etat === 'manque');
      const averifier = doc.cases.filter((c) => c.etat === 'a_verifier');
      if (!manque.length && !averifier.length) continue;
      const cles = JSON.stringify([...manque, ...averifier].map((c) => `doc|${gr.id}|${doc.id}|${c.periode}`));
      lignes.push(`<li><span class="bien">${esc(gr.nom)}</span><span>${esc(doc.nom)}<br><span class="ou">${esc(ouTrouver(doc))}</span>
        <span class="choix"><button class="btn petit" data-decider="sansobjet" data-cles='${esc(cles)}'>N'existe pas</button>
        <button class="btn petit" data-decider="introuvable" data-cles='${esc(cles)}'>Je ne l'ai pas</button></span>
        ${statutDemande(manque, doc)}${averifier.length ? `<br><span class="ou" style="color:var(--verif)">À vérifier : ${esc(averifier.map((c) => c.libelle + (c.motif ? ` (${c.motif})` : '')).join(', '))}</span>` : ''}</span>
        <span class="quand">${esc([...manque, ...averifier].map((c) => c.libelle).join(', '))}</span></li>`);
    }
    if (d.chiffresNonLus) lignes.push(`<li><span class="bien">Notes non lues</span><span>Chiffres déjà notés illisibles pour le moment : rien à relire n’a pu être calculé<br><span class="ou">${esc(d.chiffresNonLus)}</span></span><span class="quand">à revoir</span></li>`); // 07/12 (V1)
    for (const f of d.impotsNonLus || []) lignes.push(`<li><span class="bien">À lire</span><span>${f.lien ? `<a href="${esc(f.lien)}" target="_blank" rel="noopener">${esc(f.nom)}</a>` : esc(f.nom)}<br><span class="ou">Rangé mais chiffres jamais notés : demande à Claude de le lire</span></span><span class="quand">revenus ${esc(String(f.an))}</span></li>`);
    for (const a of d.attendus || []) lignes.push(`<li><span class="bien">Mon QG</span><span>${a.lien ? `<a href="${esc(a.lien)}" target="_blank" rel="noopener">${esc(a.titre)}</a>` : esc(a.titre)}<br><span class="ou">${esc(a.source)}</span></span><span class="quand">${a.date ? esc(a.date.split('-').reverse().slice(0, 2).join('/')) : 'attendu'}</span></li>`);
    return lignes.length ? `<ul class="afaire">${lignes.join('')}</ul>` : '<p class="vide">Tout est là. Rien à récupérer pour le moment.</p>';
  }

  function aClasser(d) {
    const lignes = []; let vieux = 0; // 05/12 (COL4) : âge de chaque fichier ; plus de 7 jours = alerte
    for (const gr of d.groupes) for (const f of gr.aClasser || []) {
      const j = Number.isNaN(Date.parse(f.modifie)) ? null : Math.floor((Date.now() - Date.parse(f.modifie)) / 864e5); if (j !== null && j > 7) vieux++;
      // 20/11 (audit) : n'importe quel document de la société, groupe du fichier d'abord
      const options = [gr, ...d.groupes.filter((x) => x !== gr)].flatMap((g) => g.docs.map((x) => `<option value="${esc(g.id + '|' + x.id)}">${esc(g === gr ? x.nom : g.nom + ' · ' + x.nom)}</option>`)).join('');
      lignes.push(`<li><span class="bien">${esc(gr.nom)}</span><span><a href="${esc(f.lien)}" target="_blank" rel="noopener">${esc(f.nom)}</a><br>
        <select id="cl-${esc(f.id)}" aria-label="Quel document ?"><option value="">C'est quel document ?</option>${options}<option value="ignore">Facture d’achat / dépense (fournitures, travaux, ticket)</option><option value="ignore">Pas un document à suivre</option><option value="doublon">Doublon d’un papier déjà rangé</option><option value="suivre">Nouveau papier à suivre (une case à ajouter)</option></select>
        <button class="btn petit" data-classer="${esc(f.id)}">OK</button></span><span class="quand">${j === null ? '' : `<span class="etat ${j > 7 ? 'rouge' : 'gris'}">depuis ${j} j</span>`}</span></li>`);
    }
    return lignes.length ? `<section class="bloc"><h2>À classer (${lignes.length})</h2><p class="sous">Fichiers de ${d.an} que je ne reconnais pas à leur nom : dis-moi ce que c'est, ils seront comptés.${vieux ? ` <b>⚠ ${vieux} attend${vieux > 1 ? 'ent' : ''} depuis plus de 7 jours.</b>` : ''}</p><ul class="afaire">${lignes.join('')}</ul></section>` : '';
  }

  function caseHtml(c, span) {
    const sp = span > 1 ? ` colspan="${span}"` : '';
    if (c.etat === 'ok' && !(c.fichiers || []).length) return `<td class="c ok"${sp} title="N'existe pas (décidé par toi)"><span>${span > 1 ? "✓ N'existe pas" : '✓'}</span></td>`;
    const titre = c.etat === 'ok' ? c.fichiers.map((f) => f.nom).join('\n') : `${ETATS[c.etat]}${c.motif ? ' : ' + c.motif : ''}${c.limite ? ' (attendu avant le ' + c.limite.split('-').reverse().join('/') + ')' : ''}`;
    const texte = c.etat === 'ok' ? '✓' : c.etat === 'manque' ? '✗' : c.etat === 'introuvable' ? '∅' : c.etat === 'a_verifier' ? '?' : c.etat === 'a_reverifier' ? '!' : '·';
    const etiquette = span > 1 ? `${texte} ${c.etat === 'ok' ? (c.fichiers.length > 1 ? c.fichiers.length + ' documents' : 'Reçu') : ETATS[c.etat]}${span >= 12 ? ' — ' + c.libelle : ''}` : texte;
    // 04/12 (audit) : « déjà connu » (chiffre noté, sans fichier) : pas de lien vide
    const contenu = c.etat === 'ok' && c.fichiers[0].lien ? `<a href="${esc(c.fichiers[0].lien)}" target="_blank" rel="noopener">${esc(etiquette)}</a>` : `<span>${esc(etiquette)}</span>`;
    return `<td class="c ${c.etat}"${sp} title="${esc(titre)}">${contenu}</td>`;
  }
  function ligneDoc(doc) {
    let cellules = '';
    if (doc.freq === 'mois') {
      const parMois = new Map(doc.cases.map((c) => [+c.periode.slice(5, 7), c]));
      for (let m = 1; m <= 12; m++) cellules += parMois.has(m) ? caseHtml(parMois.get(m), 1) : '<td class="c rien"></td>';
    } else if (doc.freq === 'trimestre') cellules = doc.cases.map((c) => caseHtml(c, 3)).join('');
    else cellules = caseHtml(doc.cases[0], 12);
    return `<tr><td class="doc">${esc(doc.nom)}<small>${esc(ouTrouver(doc))}</small></td>${cellules}</tr>`;
  }
  function carteGroupe(gr) {
    const attendus = gr.compte.ok + gr.compte.manque + gr.compte.a_verifier + (gr.compte.a_reverifier || 0); // 04/12 : un document tranché « introuvable » (ex. contrat Cleerz) ne fait plus baisser le %
    const nv = gr.controle ? gr.controle.nonVerifiables : 0, pct0 = attendus ? Math.round((gr.compte.ok / attendus) * 100) : 100, pct = nv > 0 && pct0 >= 100 ? 99 : pct0; // V4 : jamais 100 % tant qu'une case n'est pas vérifiée
    const alerte = gr.dossiersAbsents.length ? `<p class="alerte">Dossier introuvable dans OneDrive : ${gr.dossiersAbsents.map(esc).join(', ')}</p>` : '';
    return `<section class="bien-carte"><div class="bien-tete"><h3>${esc(gr.nom)}</h3><span class="gestion">${esc(gr.gestion)}</span>
      <span class="jauge" style="color:var(${pct === 100 ? '--ok' : gr.compte.manque ? '--manque' : '--verif'})">${pct} % reçu</span></div>${alerte}
      <div class="defile"><table class="grille"><thead><tr><th class="doc"></th>${MOIS.map((m) => `<th>${m}</th>`).join('')}</tr></thead>
      <tbody>${gr.docs.map(ligneDoc).join('')}</tbody></table></div></section>`;
  }

  function rendu() {
    const d = donnees, t = d.total;
    document.title = d.titre;
    // 20/11 (audit) : couleur de la société ; en mode sombre, éclaircie (liens et boutons lisibles) avec un texte foncé dessus
    const sombre = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light';
    document.documentElement.style.setProperty('--accent', sombre ? `color-mix(in srgb, ${d.couleur} 40%, #fff)` : d.couleur);
    document.documentElement.style.setProperty('--sur-accent', sombre ? '#0B1F14' : '#fff');
    app.innerHTML = entete() + bandeauCopie() + `<p class="phrase-soc">${esc(d.resume)}</p>
      <div class="resume">
      <div class="tuile" style="--c:var(--ok)"><div class="nb">${t.ok}</div><div class="nom">Reçus</div></div>
      <div class="tuile" style="--c:var(--manque)"><div class="nb">${t.manque}</div><div class="nom">Manquants</div></div>
      <div class="tuile" style="--c:var(--introuvable)"><div class="nb">${t.introuvable}</div><div class="nom">Tu ne les as pas</div></div>
      <div class="tuile" style="--c:var(--venir)"><div class="nb">${t.a_venir}</div><div class="nom">À venir</div></div></div>
      ${aClasser(d)}
      <section class="bloc"><h2>À récupérer</h2><p class="sous">Documents en retard au ${d.aujourdhui.split('-').reverse().join('/')}, et où les trouver.</p>${aRecuperer(d)}</section>
      <div class="legende"><span><i style="background:var(--ok-fond);border:1px solid var(--ok)"></i>Reçu (cliquer pour ouvrir)</span>
      <span><i style="background:var(--manque-fond);border:1px solid var(--manque)"></i>Manquant</span>
      <span><i style="background:var(--venir-fond);border:1px solid var(--venir)"></i>Pas encore dû</span>
      <span><i style="background:var(--introuvable-fond);border:1px solid var(--introuvable)"></i>Tu ne l'as pas</span></div>
      ${d.groupes.map(carteGroupe).join('')}`;
    brancher();
  }

  app.innerHTML = '<p class="charge">Lecture de OneDrive…</p>';
  charger();
})();
