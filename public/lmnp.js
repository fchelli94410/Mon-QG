// Outil LMNP — écran « Ce qui manque » (lecture seule). Les règles sont côté serveur (api/_lmnp.js).
(function () {
  const app = document.getElementById('app');
  const MOIS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const ETATS = { ok: 'Reçu', manque: 'Manquant', a_verifier: 'À vérifier', a_venir: 'À venir' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let an = new Date().getFullYear();
  let donnees = null;
  let onglet = 'manque';

  async function charger(frais) {
    const btn = document.getElementById('actu');
    if (btn) { btn.disabled = true; btn.textContent = 'Lecture de OneDrive…'; }
    try {
      const r = await fetch('/api/lmnp?an=' + an + (frais ? '&frais=1' : ''), { credentials: 'same-origin' });
      if (r.status === 401) return connexion();
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Erreur ' + r.status);
      donnees = d;
      rendu();
    } catch (e) {
      app.innerHTML = entete() + `<div class="bloc"><p class="erreur">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Réessayer</button></div>`;
      brancher();
    }
  }

  function connexion(msg) {
    app.innerHTML = `<form class="connexion"><h1>LMNP</h1><input type="password" autocomplete="current-password" placeholder="Mot de passe Mon QG" required>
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
    const maj = donnees ? new Date(donnees.maj).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
    const ans = [an - 1, an, an + 1].filter((x) => x >= 2025 && x <= new Date().getFullYear());
    return `<header class="entete"><h1>LMNP</h1>
      <div class="an">${ans.map((x) => `<button data-an="${x}" class="${x === an ? 'actif' : ''}">${x}</button>`).join('')}</div>
      <div class="droite">${maj ? `<span>Vérifié à ${maj}</span>` : ''}<button class="btn" id="actu">Actualiser</button></div></header>
      <nav class="onglets"><button data-o="manque" class="${onglet === 'manque' ? 'actif' : ''}">Ce qui manque</button>
      <button data-o="chiffres" class="${onglet === 'chiffres' ? 'actif' : ''}">Les chiffres<small>bientôt</small></button>
      <button data-o="impot" class="${onglet === 'impot' ? 'actif' : ''}">L'impôt<small>bientôt</small></button></nav>`;
  }

  function brancher() {
    app.querySelectorAll('[data-an]').forEach((b) => { b.onclick = () => { an = +b.dataset.an; donnees = null; app.innerHTML = entete() + '<p class="charge">Lecture de OneDrive…</p>'; brancher(); charger(); }; });
    app.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { onglet = b.dataset.o; rendu(); }; });
    const a = document.getElementById('actu');
    if (a) a.onclick = () => charger(true);
  }

  // Liste « à récupérer » : un document manquant par ligne, avec les périodes manquantes regroupées
  function aRecuperer(d) {
    const lignes = [];
    for (const b of d.biens) for (const doc of b.docs) {
      const manque = doc.cases.filter((c) => c.etat === 'manque');
      if (!manque.length) continue;
      const ou = doc.source === 'site' ? `Sur le site : ${doc.ou}` : doc.source === 'mail' ? 'Arrive normalement par mail' : 'À fournir par toi';
      lignes.push({ bien: b.nom, doc: doc.nom, ou, quand: manque.map((c) => c.libelle).join(', '), n: manque.length });
    }
    if (!lignes.length) return '<p class="vide">Tout est là. Rien à récupérer pour le moment.</p>';
    return `<ul class="afaire">${lignes.map((l) => `<li><span class="bien">${esc(l.bien)}</span>
      <span>${esc(l.doc)}<br><span class="ou">${esc(l.ou)}</span></span><span class="quand">${esc(l.quand)}</span></li>`).join('')}</ul>`;
  }

  function caseHtml(c, span) {
    const titre = c.etat === 'ok' ? c.fichiers.map((f) => f.nom).join('\n') : `${ETATS[c.etat]}${c.limite ? ' (attendu avant le ' + c.limite.split('-').reverse().join('/') + ')' : ''}`;
    const sp = span > 1 ? ` colspan="${span}"` : '';
    const texte = c.etat === 'ok' ? '✓' : c.etat === 'manque' ? '✗' : c.etat === 'a_verifier' ? '?' : '·';
    const etiquette = span > 1 ? `${texte} ${c.etat === 'ok' ? (c.fichiers.length > 1 ? c.fichiers.length + ' documents' : 'Reçu') : ETATS[c.etat]}${span >= 12 && c.libelle !== String(an) ? ' — ' + c.libelle : ''}` : texte;
    const contenu = c.etat === 'ok' ? `<a href="${esc(c.fichiers[0].lien)}" target="_blank" rel="noopener">${esc(etiquette)}</a>` : `<span>${esc(etiquette)}</span>`;
    return `<td class="c ${c.etat}"${sp} title="${esc(titre)}">${contenu}</td>`;
  }

  function ligneDoc(doc) {
    let cellules = '';
    if (doc.freq === 'mois') {
      const parMois = new Map(doc.cases.map((c) => [+c.periode.slice(5, 7), c]));
      for (let m = 1; m <= 12; m++) cellules += parMois.has(m) ? caseHtml(parMois.get(m), 1) : '<td class="c rien"></td>';
    } else if (doc.freq === 'trimestre') {
      cellules = doc.cases.map((c) => caseHtml(c, 3)).join('');
    } else {
      cellules = caseHtml(doc.cases[0], 12);
    }
    const ou = doc.source === 'site' ? doc.ou : doc.source === 'mail' ? 'par mail' : 'par toi';
    return `<tr><td class="doc">${esc(doc.nom)}<small>${esc(ou)}</small></td>${cellules}</tr>`;
  }

  function carteBien(b) {
    const attendus = b.compte.ok + b.compte.manque + b.compte.a_verifier;
    const pct = attendus ? Math.round((b.compte.ok / attendus) * 100) : 100;
    const alerte = b.dossiersAbsents.length ? `<p class="alerte">Dossier introuvable dans OneDrive : ${b.dossiersAbsents.map(esc).join(', ')}</p>` : '';
    return `<section class="bien-carte"><div class="bien-tete"><h3>${esc(b.nom)}</h3><span class="gestion">${esc(b.gestion)}</span>
      <span class="jauge" style="color:var(${pct === 100 ? '--ok' : b.compte.manque ? '--manque' : '--verif'})">${pct} % reçu</span></div>${alerte}
      <div class="defile"><table class="grille"><thead><tr><th class="doc"></th>${MOIS.map((m) => `<th>${m}</th>`).join('')}</tr></thead>
      <tbody>${b.docs.map(ligneDoc).join('')}</tbody></table></div></section>`;
  }

  function rendu() {
    if (!donnees) return;
    const d = donnees;
    let corps = '';
    if (onglet === 'manque') {
      const t = d.total;
      corps = `<div class="resume">
        <div class="tuile" style="--c:var(--ok)"><div class="nb">${t.ok}</div><div class="nom">Reçus</div></div>
        <div class="tuile" style="--c:var(--manque)"><div class="nb">${t.manque}</div><div class="nom">Manquants</div></div>
        <div class="tuile" style="--c:var(--verif)"><div class="nb">${t.a_verifier}</div><div class="nom">À vérifier</div></div>
        <div class="tuile" style="--c:var(--venir)"><div class="nb">${t.a_venir}</div><div class="nom">À venir</div></div></div>
        <section class="bloc"><h2>À récupérer</h2><p class="sous">Documents en retard au ${d.aujourdhui.split('-').reverse().join('/')}, et où les trouver.</p>${aRecuperer(d)}</section>
        <div class="legende"><span><i style="background:var(--ok-fond);border:1px solid var(--ok)"></i>Reçu (cliquer pour ouvrir)</span>
        <span><i style="background:var(--manque-fond);border:1px solid var(--manque)"></i>Manquant</span>
        <span><i style="background:var(--verif-fond);border:1px solid var(--verif)"></i>À vérifier (aucune réservation ce mois-là ?)</span>
        <span><i style="background:var(--venir-fond);border:1px solid var(--venir)"></i>Pas encore dû</span></div>
        ${d.biens.map(carteBien).join('')}`;
    } else {
      corps = `<p class="bientot">${onglet === 'chiffres' ? 'Recettes, charges, crédit et reste en poche par bien : prochaine étape.' : 'Résultat LMNP, impôt prévu et marge avant impôt : prochaine étape.'}</p>`;
    }
    app.innerHTML = entete() + corps;
    brancher();
  }

  app.innerHTML = '<p class="charge">Lecture de OneDrive…</p>';
  charger();
})();
