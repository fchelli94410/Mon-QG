// Outil LMNP — écran « Ce qui manque » (lecture seule). Les règles sont côté serveur (api/_lmnp.js).
(function () {
  const app = document.getElementById('app');
  const ligneControle = (d) => { const k = d && d.controle; const t = d && d.maj && !isNaN(new Date(d.maj)) ? new Date(d.maj) : null; if (!t) return ''; const o = { timeZone: 'Europe/Paris' }; const quand = `Dernière vérification le ${t.toLocaleDateString('fr-FR', { ...o, day: '2-digit', month: '2-digit', year: 'numeric' })} à ${t.toLocaleTimeString('fr-FR', { ...o, hour: '2-digit', minute: '2-digit' })} (heure de Paris)`; return `<span title="Statut posé par le contrôle automatique (liste des dossiers lue à ce calcul), jamais à la main">${quand}${k ? ` · ${k.verifiees} vérifiées / ${k.nonVerifiables} non vérifiées${k.aReverifier ? ` · ${k.aReverifier} à revérifier` : ''}${k.tranchees ? ` · ${k.tranchees} tranchées par toi` : ''}` : ''}</span>`; }; // points 32 à 34 (V4)
  const MOIS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const ETATS = { ok: 'Reçu', manque: 'Manquant', a_verifier: 'À vérifier', a_venir: 'À venir', introuvable: 'Introuvable' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); const PRENOM = esc((window.QG_REGLAGES || {}).prenom || ''); // 07/12 (T13) : lu dans public/reglages.js
  const GERANT = (((window.QG_REGLAGES || {}).societes || []).find((x) => x.gerant) || {}).court || ''; // 07/12 (T13) : société dont l’utilisateur est gérant (public/reglages.js)
  let an = new Date().getFullYear();
  let donnees = null;
  let onglet = new URLSearchParams(location.search).get('o') || 'manque'; // 20/11 : lien direct depuis « Mes comptes » (?o=collecte)
  if (!['manque', 'chiffres', 'impot', 'nuits', 'tout', 'declaration', 'collecte', 'acces'].includes(onglet)) onglet = 'manque'; // 20/11 (audit) : onglet inconnu
  let chiffres = null, nuits = null; async function chargerNuits() { const pour = an; nuits = { an, charge: true }; if (onglet === 'nuits') rendu(); const d = await window.LMNPNuitsCharger(an).catch((e) => (e.connexion ? null : { an, erreur: window.QG_lisible(e.message) })); if (!d) return connexion(); if (pour === an) { nuits = d; if (onglet === 'nuits') rendu(); } } // point 19 (L17) : nuits par bien et par mois ; une réponse d'une autre année n'écrase jamais la bonne
  let impot = null;
  let tmi = 30;
  const saisies = {};
  let coffre = null;
  const eur = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

  let echecDirect = ''; const bandeauCopie = () => (window.QG_copie ? window.QG_copie.bandeau(donnees, echecDirect, esc) : ''); // 09/12 (D43) : dernière lecture datée affichée tout de suite (public/copie-ecran.js)
  async function charger(frais) {
    const btn = document.getElementById('actu'); if (btn) { btn.disabled = true; btn.textContent = 'Lecture de OneDrive…'; }
    const pour = an; echecDirect = ''; let echec = ''; if (!donnees && window.QG_copie) window.QG_copie.lire('/api/lmnp?an=' + pour).then((c) => { if (c && !donnees && pour === an) { donnees = c; echecDirect = echec; rendu(); } });
    try {
      const r = await fetch('/api/lmnp?an=' + an + (frais ? '&frais=1' : ''), { credentials: 'same-origin' });
      if (r.status === 401) return connexion(); const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Erreur ' + r.status);
      if (pour === an) { donnees = d; rendu(); }
    } catch (e) {
      if (pour !== an) return; echec = window.QG_lisible(e.message); if (donnees && donnees.copie) { echecDirect = echec; rendu(); return; } // la copie datée reste affichée, l'échec est dit
      app.innerHTML = entete() + `<div class="bloc"><p class="erreur">${esc(window.QG_lisible(e.message))}</p><button class="btn" onclick="location.reload()">Réessayer</button></div>`;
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
      // 20/11 (audit) : après connexion, recharger aussi l'onglet courant (chiffres, impôt, collecte)
      if (r.ok) { app.innerHTML = '<p class="charge">Lecture de OneDrive…</p>'; charger(true); chargerOnglet(); } else connexion('Mot de passe incorrect.');
    };
    f.querySelector('input').focus();
  }

  function entete() {
    const ans = [an - 1, an, an + 1].filter((x) => x >= ((donnees && donnees.premiereAnnee) || 0) && x <= new Date().getFullYear()); // 07/12 (T13) : première année lue dans les réglages
    return `<header class="entete"><h1>LMNP</h1>
      <div class="an">${ans.map((x) => `<button data-an="${x}" class="${x === an ? 'actif' : ''}">${x}</button>`).join('')}</div>
      <div class="droite">${ligneControle(donnees)}${donnees && ((donnees.erreursLecture || []).length || (donnees.verifPartout && donnees.verifPartout.erreur)) ? `<span style="color:#c0392b;font-weight:600" title="${[...(donnees.erreursLecture || []), donnees.verifPartout && donnees.verifPartout.erreur].filter(Boolean).join(' | ').replace(/"/g, "'")}">⚠ Lecture incomplète : résultat à ne pas croire</span>` : ''}${donnees && (donnees.sourcesNonLues || []).length ? `<span style="color:#d35400;font-weight:600" title="${donnees.sourcesNonLues.join(' | ').replace(/"/g, "'")}">⚠ Fiches des pièces non lues : à vérifier</span>` : ''}${donnees && donnees.autocontrole && !donnees.autocontrole.ok ? `<span style="color:#c0392b;font-weight:600" title="${donnees.autocontrole.anomalies.map((a) => a.code + ' ' + (a.bien || '') + ' ' + (a.document || '') + ' ' + (a.periode || '')).join(' | ').replace(/"/g, "'")}">⚠ Autocontrôle : ${donnees.autocontrole.anomalies.length} anomalie(s)</span>` : ''}${chiffres && chiffres.autocontrole && !chiffres.autocontrole.ok ? `<span style="color:#c0392b;font-weight:600" title="${chiffres.autocontrole.anomalies.map((a) => a.detail).join(' | ').replace(/"/g, "'")}">⚠ Calculs : ${chiffres.autocontrole.anomalies.length} écart(s), ne pas déclarer</span>` : ''}<button class="btn" id="actu">Actualiser</button><a class="btn" href="/comptes">← Mes comptes</a></div></header>
      <nav class="onglets"><button data-o="manque" class="${onglet === 'manque' ? 'actif' : ''}">À faire</button>
      <button data-o="chiffres" class="${onglet === 'chiffres' || onglet === 'tout' || onglet === 'nuits' ? 'actif' : ''}">Chiffres</button>
      <button data-o="impot" class="${onglet === 'impot' ? 'actif' : ''}">Impôt</button>
      <button data-o="declaration" class="${onglet === 'declaration' ? 'actif' : ''}">Déclaration</button></nav>${onglet === 'collecte' || onglet === 'acces' ? '<p><button class="lien-reglages" data-o="manque">‹ Retour à « À faire »</button></p>' : ''}${onglet === 'nuits' ? '<p><button class="lien-reglages" data-o="chiffres">‹ Retour aux chiffres</button></p>' : ''}`; // 05/12 : 4 onglets ; « Tout voir » sous Chiffres, Collecte dans Réglages
  }

  function brancher() {
    app.querySelectorAll('[data-perso]').forEach((b) => { b.onclick = () => decider(b.dataset.perso, 'perso', b); });
    app.querySelectorAll('[data-classer]').forEach((b) => { b.onclick = () => classer(b.dataset.classer, b); });
    app.querySelectorAll('[data-an]').forEach((b) => { b.onclick = () => { an = +b.dataset.an; donnees = null; chiffres = null; impot = null; app.innerHTML = entete() + '<p class="charge">Lecture de OneDrive…</p>'; brancher(); charger(true); // 03/12 : toujours en direct. 26/11 : changer d'année recharge aussi les chiffres et l'impôt (avant : ceux de l'autre année restaient affichés)
      if (avecChiffres(onglet)) chargerChiffres(); if (onglet === 'impot') chargerImpot(); if (onglet === 'nuits') { nuits = null; chargerNuits(); } }; });
    const avecChiffres = (o) => o === 'chiffres' || o === 'tout' || o === 'declaration';
    app.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { onglet = b.dataset.o; rendu(); if (avecChiffres(onglet) && (!chiffres || chiffres.an !== an)) chargerChiffres(); if (onglet === 'impot' && (!impot || impot.an !== an)) chargerImpot(); if (onglet === 'collecte') chargerCollecte(); if (onglet === 'nuits' && (!nuits || nuits.an !== an)) chargerNuits(); }; });
    const a = document.getElementById('actu');
    if (a) a.onclick = () => (avecChiffres(onglet) ? chargerChiffres(true) : onglet === 'impot' ? chargerImpot(true) : onglet === 'nuits' ? chargerNuits() : onglet === 'collecte' ? (charger(true), chargerCollecte()) : charger(true));
    const jg = document.getElementById('jeu-go');
    if (jg && window.LMNPJeu) jg.onclick = () => window.LMNPJeu.ouvrir({ donnees, an, pref: 'lmnp|', recharger: () => charger(true) }); // 20/11 : mêmes clés « plus tard » que /comptes
    const fb = document.getElementById('filtre-bien');
    if (fb) fb.onchange = () => { filtreBien = fb.value; rendu(); };
    const t = document.getElementById('tmi');
    if (t) t.onchange = () => { tmi = +t.value; chargerImpot(); };
    const rc = document.getElementById('recalc');
    if (rc) rc.onclick = () => {
      // 04/12 (audit LMNP-B5) : seuls les champs changés par Franck partent (pas les montants arrondis pré-remplis) ; le serveur lit « 1.234,56 »
      app.querySelectorAll('input[data-bien]').forEach((i) => { if (i.value === i.defaultValue) return; (saisies[i.dataset.bien] = saisies[i.dataset.bien] || {})[i.dataset.k] = i.value.trim(); });
      chargerImpot();
    };
    app.querySelectorAll('[data-enregistrer]').forEach((b) => { b.onclick = () => enregistrerCoffre(b.dataset.enregistrer); });
    app.querySelectorAll('[data-tester]').forEach((b) => { b.onclick = () => tester(b.dataset.tester, b.dataset.site, b); });
    app.querySelectorAll('[data-methode]').forEach((b) => { b.onclick = () => changerMethode(b.dataset.methode, b); });
    app.querySelectorAll('[data-retirer]').forEach((b) => { b.onclick = () => regler({ action: 'retirer', id: b.dataset.retirer, cle: b.dataset.cle }, b); });
    const fa = document.getElementById('ajout-source');
    if (fa) fa.onsubmit = (ev) => { ev.preventDefault(); const f = new FormData(fa); regler({ action: 'ajout', ...Object.fromEntries(f.entries()) }, fa.querySelector('button')); };
    const rz = document.getElementById('raz');
    if (rz) rz.onclick = () => { for (const k of Object.keys(saisies)) delete saisies[k]; chargerImpot(); };
  }

  // Liste « à récupérer » : un document manquant par ligne, avec les périodes manquantes regroupées
  function aRecuperer(d) {
    const lignes = [];
    for (const b of d.biens) for (const doc of b.docs) {
      const manque = doc.cases.filter((c) => c.etat === 'manque');
      if (!manque.length) continue;
      const ou = collecte(doc).texte;
      lignes.push({ bien: b.nom, doc: doc.nom, ou, quand: manque.map((c) => c.libelle).join(', '), n: manque.length });
    }
    for (const a of (d.close ? [] : d.attendus || [])) lignes.push({ bien: a.bien, doc: a.titre, ou: a.source, quand: a.date ? 'relance ' + a.date.split('-').reverse().slice(0, 2).join('/') : 'attendu', lien: a.lien });
    if (!lignes.length) return '<p class="vide">Tout est là. Rien à récupérer pour le moment.</p>';
    return `<ul class="afaire">${lignes.map((l) => `<li><span class="bien">${esc(l.bien)}</span>
      <span>${l.lien ? `<a href="${esc(l.lien)}" target="_blank" rel="noopener">${esc(l.doc)}</a>` : esc(l.doc)}<br><span class="ou">${esc(l.ou)}</span></span><span class="quand">${esc(l.quand)}</span></li>`).join('')}</ul>`;
  }

  // Pointage bancaire : chaque débit des comptes des biens doit avoir un justificatif (robot du 10 de chaque mois)
  function paiements(d) {
    const p = d.pointage;
    if (d.close) return '<p class="vide">Année close : rien à justifier.</p>'; // 04/12
    if (!p) return '<p class="vide">Pointage pas encore fait (robot du 10 de chaque mois).</p>';
    const maj = new Date(p.maj).toLocaleDateString('fr-FR');
    const c = p.compte || {};
    const tete = `<p class="sous">Relevés pointés le ${maj} : ${c['justifié'] || 0} justifiés, ${c['sans facture'] || 0} sans facture nécessaire (prêts, virements, frais), ${p.aJustifier.length} sans justificatif.</p>`;
    if (!p.aJustifier.length) return tete + '<p class="vide">Chaque paiement a son justificatif.</p>';
    const eur = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 2 }) + ' €';
    return tete + `<ul class="afaire">${p.aJustifier.map((l) => `<li><span class="bien">${esc(l.compte)}</span>
      <span>${esc(l.libelle.slice(0, 80))}<br><span class="ou">${esc(eur(l.montant))} — range la facture, ou :</span>
      <button class="btn petit" data-perso="${esc(l.cle)}">Perso</button></span><span class="quand">${esc(l.date.split('-').reverse().slice(0, 2).join('/'))}</span></li>`).join('')}</ul>`;
  }
  async function decider(cle, decision, bouton) {
    bouton.disabled = true; bouton.textContent = '…';
    try {
      const r = await fetch('/api/lmnp-decision', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ an, cle, decision }) });
      if (r.status === 401) return connexion();
      const d = await r.json();
      if (!r.ok || d.erreur) throw new Error(d.erreur || d.message);
      donnees.pointage.aJustifier = donnees.pointage.aJustifier.filter((l) => l.cle !== cle);
      rendu();
    } catch (e) { echecDecision(bouton, e); }
  }
  const echecDecision = (bouton, e) => window.QG_echecDecision(bouton, e); // 06/12 (V6) : public/decision-erreur.js

  // « À classer » : fichiers rangés dans le dossier d'un bien que l'outil ne reconnaît pas ; Franck dit ce que c'est
  function aClasser(d) {
    const lignes = []; let vieux = 0; // 05/12 (COL4) : âge de chaque fichier ; plus de 7 jours = alerte
    for (const b of d.biens) for (const f of (b.aClasser || [])) {
      const j = Number.isNaN(Date.parse(f.modifie)) ? null : Math.floor((Date.now() - Date.parse(f.modifie)) / 864e5); if (j !== null && j > 7) vieux++;
      const options = b.docs.filter((x) => x.id !== 'depenses').map((x) => `<option value="${esc(b.id + '|' + x.id)}">${esc(x.nom)}</option>`).join('');
      lignes.push(`<li><span class="bien">${esc(b.nom)}</span><span><a href="${esc(f.lien)}" target="_blank" rel="noopener">${esc(f.nom)}</a><br>
        <select id="cl-${esc(f.id)}" aria-label="Quel document ?"><option value="">C'est quel document ?</option>${options}<option value="ignore">Facture d’achat / dépense (fournitures, travaux, ticket)</option><option value="ignore">Pas un document à suivre</option><option value="doublon">Doublon d’un papier déjà rangé</option><option value="suivre">Nouveau papier à suivre (une case à ajouter)</option></select>
        <button class="btn petit" data-classer="${esc(f.id)}">OK</button></span><span class="quand">${j === null ? '' : `<span class="etat ${j > 7 ? 'rouge' : 'gris'}">depuis ${j} j</span>`}</span></li>`);
    }
    return lignes.length && !d.close ? `<section class="bloc"><h2>À classer (${lignes.length})</h2><p class="sous">Fichiers rangés que je ne reconnais pas à leur nom : dis-moi ce que c'est, ils seront comptés.${vieux ? ` <b>⚠ ${vieux} attend${vieux > 1 ? 'ent' : ''} depuis plus de 7 jours.</b>` : ''}</p><ul class="afaire">${lignes.join('')}</ul></section>` : '';
  }
  async function classer(id, bouton) {
    const choix = (document.getElementById('cl-' + id) || {}).value;
    if (!choix) return;
    bouton.disabled = true; bouton.textContent = '…';
    try {
      const r = await fetch('/api/lmnp-decision', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ an, cle: 'fic|' + id, decision: choix }) });
      if (r.status === 401) return connexion();
      const d = await r.json();
      if (!r.ok || d.erreur) throw new Error(d.erreur || d.message);
      charger(true);
    } catch (e) { echecDecision(bouton, e); }
  }

  function caseHtml(c, span) {
    // Case réglée par une décision de Franck (« sans objet ») : pas de fichier à ouvrir
    if (c.etat === 'ok' && !(c.fichiers || []).length) {
      const sp0 = span > 1 ? ` colspan="${span}"` : '';
      return `<td class="c ok"${sp0} title="Sans objet (décidé par ${PRENOM})"><span>${span > 1 ? '✓ Sans objet' : '✓'}</span></td>`;
    }
    const titre = c.etat === 'ok' ? c.fichiers.map((f) => f.nom).join('\n') : `${ETATS[c.etat]}${c.limite ? ' (attendu avant le ' + c.limite.split('-').reverse().join('/') + ')' : ''}`;
    const sp = span > 1 ? ` colspan="${span}"` : '';
    const texte = c.etat === 'ok' ? '✓' : c.etat === 'manque' ? '✗' : c.etat === 'a_verifier' ? '?' : c.etat === 'introuvable' ? '∅' : '·';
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
    const ou = collecte(doc).texte;
    return `<tr><td class="doc">${esc(doc.nom)}<small>${esc(ou)}</small></td>${cellules}</tr>`;
  }

  function carteBien(b) {
    const attendus = b.compte.ok + b.compte.manque + b.compte.a_verifier; // 04/12 : un document tranché « introuvable » (ex. contrat Cleerz) ne fait plus baisser le %
    const nv = b.controle ? b.controle.nonVerifiables : 0, pct0 = attendus ? Math.round((b.compte.ok / attendus) * 100) : 100, pct = nv > 0 && pct0 >= 100 ? 99 : pct0; // V4 : jamais 100 % tant qu'une case n'est pas vérifiée
    const alerte = b.dossiersAbsents.length ? `<p class="alerte">Dossier introuvable dans OneDrive : ${b.dossiersAbsents.map(esc).join(', ')}</p>` : '';
    return `<section class="bien-carte"><div class="bien-tete"><h3>${esc(b.nom)}</h3><span class="gestion">${esc(b.gestion)}</span>
      <span class="jauge" style="color:var(${pct === 100 ? '--ok' : b.compte.manque ? '--manque' : '--verif'})">${pct} % reçu</span></div>${alerte}
      <div class="defile"><table class="grille"><thead><tr><th class="doc"></th>${MOIS.map((m) => `<th>${m}</th>`).join('')}</tr></thead>
      <tbody>${b.docs.map(ligneDoc).join('')}</tbody></table></div></section>`;
  }

  async function chargerChiffres(frais) {
    chiffres = { an, charge: true };
    rendu();
    try {
      const r = await fetch('/api/lmnp?vue=chiffres&an=' + an + (frais ? '&frais=1' : ''), { credentials: 'same-origin' });
      if (r.status === 401) return connexion();
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Erreur ' + r.status);
      chiffres = d;
    } catch (e) { chiffres = { an, erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'chiffres' || onglet === 'tout' || onglet === 'declaration') rendu();
  }

  // 04/12 (audit 6) : tout écran qui montre un résultat porte les erreurs du moteur (ch.erreurs) et l'autocontrôle :
  // erreur ou anomalie = bandeau rouge « ne pas déclarer », jamais un résultat en vert
  // 05/12 (audit 7) : un écart non expliqué avec la base commune (coherence, règle zéro écart) rend aussi le résultat non fiable,
  // mais en ORANGE « vérifier » (en cours d'année un écart partiel peut être normal) ; le rouge reste aux erreurs du moteur
  // 05/12 (audit 8) : une source non lue (base commune en panne, correction ignorée, provisions illisibles) = orange aussi
  const nonFiable = (c) => bloquant(c) || ecartsCommun(c).length > 0 || sourcesNonLues(c).length > 0;
  const sourcesNonLues = (c) => (c && c.sourcesNonLues) || [], noteFEC = (c) => ((c && c.notesFEC) || []).length ? `<p class="sous" style="color:#d35400">⚠ ${c.notesFEC.map(esc).join(' · ')}</p>` : ''; // audit 12 (m3) : FEC non conforme, chiffres justes
  function alerteSources(c) {
    const l = sourcesNonLues(c); if (!l.length) return noteFEC(c);
    return `<section class="bloc alerte"><h2>⚠ ${c.sourceCommune ? 'Base commune non lue / correction ignorée' : 'Source non lue'} — vérifier avant de déclarer</h2>
      <ul class="points">${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="sous">Le contrôle n'a pas pu se faire sur les vrais chiffres : actualise dans une minute. <a href="/perso?o=commun">Voir ou corriger la base</a></p>${noteFEC(c)}</section>`;
  }
  const bloquant = (c) => !!c && (((c.erreurs || []).length > 0) || !!(c.autocontrole && !c.autocontrole.ok));
  const ecartsCommun = (c) => ((c && c.coherence) || []).filter((x) => !x.ok);
  function alerteCommun(coherence, autocontrole) {
    const ko = (coherence || []).filter((x) => !x.ok), a = autocontrole || {};
    const eur = (n) => (n / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'; // au centime (zéro écart)
    const total = ko.reduce((s, x) => s + Math.abs(x.ecart || 0), 0);
    const orange = ko.length ? `<section class="bloc alerte"><h2>⚠ Écart avec la base commune : ${eur(total)} — vérifier avant de déclarer</h2>
      <ul class="points">${ko.map((x) => `<li>${esc(x.bien)} — ${esc(x.libelle)} : base ${eur(x.attendu)}, registre ${eur(x.registre)} (écart ${eur(x.ecart)}, sans cause écrite)</li>`).join('')}</ul>
      <p class="sous">En cours d'année, un écart partiel peut être normal (dépense pas encore saisie). <a href="/perso?o=commun">Voir ou corriger la base</a></p></section>` : '';
    const expl = [...(a.ecarts_fec_info || []).map((x) => x.detail || x.code), ...(a.ecarts_fec_info ? (coherence || []).filter((x) => x.ok && x.cause).map((x) => `${x.libelle} : écart ${eur(x.ecart)}`) : [])];
    const gris = expl.length ? `<section class="bloc" style="color:#666"><p class="sous">ℹ Écarts avec la liasse du cabinet expliqués : ${expl.map(esc).join(' ; ')}.${a.cause ? ' ' + esc(a.cause) : ''}</p></section>` : '';
    return orange + gris;
  }
  function bandeauNePasDeclarer(c) {
    if (!bloquant(c)) return '';
    const l = [...(c.erreurs || []), ...((c.autocontrole && !c.autocontrole.ok && c.autocontrole.anomalies) || []).map((a) => a.detail || a.code)];
    const uniques = [...new Set(l)];
    return `<section class="bloc alerte"><h2 style="color:#c0392b">⛔ Ne pas déclarer : résultat faux tant que ces erreurs restent</h2>
      <ul class="points">${uniques.slice(0, 12).map((x) => `<li class="erreur">${esc(x)}</li>`).join('')}${uniques.length > 12 ? `<li>… et ${uniques.length - 12} autre(s)</li>` : ''}</ul>
      <p class="sous">Corrige le registre (onglet Chiffres), puis actualise : ce bandeau disparaît quand tout est juste.</p></section>`;
  }

  // Avertissement : reports de l'année passée provisoires (liasse en cours de correction)
  function alerteReports(c) {
    if (!c || !c.reportsProvisoires) return '';
    const f = c.fiscal;
    return `<section class="bloc alerte"><h2>⚠ Chiffres de départ provisoires</h2>
      <p class="phrase">Les reports au 1er janvier ${c.an} (${eur(f.reportsDebut.deficits)} de déficits et ${eur(f.reportsDebut.ard)} d'amortissements) viennent de la liasse ${c.an - 1} du cabinet, qui contient des erreurs signalées et pas encore corrigées : ${esc(c.reportsProvisoires.replace(/\.?\s*Retirer.*$/i, '').replace(/^[^(]*\(/, '').replace(/\)\s*$/, ''))}.</p>
      <p class="sous">Les chiffres ${c.an} eux-mêmes (loyers, dépenses, intérêts) viennent de tes documents ${c.an} et ne sont pas touchés. Quand la liasse corrigée arrive, on met à jour l'onglet « Reports » du registre et tout se recalcule ; cet avertissement disparaît alors.</p></section>`;
  }

  // ---------- Onglet « Tout voir » : toutes les recettes et toutes les dépenses, ligne par ligne ----------
  let filtreBien = 'Tous';
  const dateFr = (d) => { const p = String(d || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}` : p.length === 2 ? MOIS[+p[1] - 1] || d : d; };
  function etatChiffres() {
    const c = chiffres;
    if (!c || c.charge) return '<p class="charge">Lecture du registre…</p>';
    if (c.erreur) return `<div class="bloc"><p class="erreur">${esc(c.erreur)}</p></div>`;
    if (c.absent) return `<div class="bloc"><p>Pas encore de registre pour ${c.an}.</p><p class="sous">Attendu dans OneDrive : ${esc(c.registre)}</p></div>`;
    return null;
  }
  function vueTout() {
    const e = etatChiffres(); if (e) return e;
    const c = chiffres;
    const biens = c.biens.filter((b) => filtreBien === 'Tous' || b.nom === filtreBien);
    const rec = biens.flatMap((b) => b.lignesRecettes.map((x) => ({ ...x, bien: b.nom })));
    const dep = biens.flatMap((b) => b.lignesCharges.filter((x) => x.traitement !== 'À amortir').map((x) => ({ ...x, bien: b.nom })));
    const totRec = rec.filter((x) => x.compte).reduce((s, x) => s + x.montant, 0);
    const totDep = dep.reduce((s, x) => s + x.deductible, 0);
    const attendu = filtreBien === 'Tous' ? c.total : biens[0];
    const ok = totRec === attendu.recettes && totDep === attendu.charges;
    const parCat = {};
    dep.forEach((x) => { if (x.deductible) parCat[x.categorie] = (parCat[x.categorie] || 0) + x.deductible; });
    const achats = c.acquisitions.filter((a) => filtreBien === 'Tous' || a.bien === filtreBien);
    const choix = ['Tous', ...c.biens.map((b) => b.nom)].map((n) => `<option ${n === filtreBien ? 'selected' : ''}>${esc(n)}</option>`).join('');
    const ligneRec = rec.map((x) => `<tr class="${x.compte ? '' : 'barre'}"><td>${esc(dateFr(x.date))}</td>${filtreBien === 'Tous' ? `<td class="txt">${esc(x.bien)}</td>` : ''}<td class="txt">${esc(x.source)}</td><td class="txt">${esc(x.objet)}${x.compte ? '' : ' <small>(pas compté)</small>'}</td><td>${eur(x.montant)}</td></tr>`).join('');
    const ligneDep = dep.map((x) => `<tr class="${x.deductible || x.traitement === 'Charge' ? '' : 'barre'}"><td>${esc(dateFr(x.date))}</td>${filtreBien === 'Tous' ? `<td class="txt">${esc(x.bien)}</td>` : ''}<td class="txt">${esc(x.categorie)}</td><td class="txt">${esc(x.fournisseur)} — ${esc(x.objet)}${x.traitement !== 'Charge' ? ` <small>(${esc(x.traitement || 'non compté')})</small>` : ''}</td><td>${eur(x.montant)}</td><td>${eur(x.deductible)}</td></tr>`).join('');
    const nb = filtreBien === 'Tous' ? 5 : 4;
    return `${bandeauNePasDeclarer(c)}${alerteSources(c)}${alerteCommun(c.coherence, c.autocontrole)}<section class="bloc"><div class="boutons-l"><label>Bien <select id="filtre-bien">${choix}</select></label>
      <span class="pastille ${ok ? 'ok' : ''}">${ok ? 'Mêmes totaux que « Les chiffres »' : 'Écart avec « Les chiffres » : à vérifier'}</span></div>
      <div class="resume">${[['Loyers encaissés', totRec, '--ok'], ['Dépenses déductibles', totDep, '--manque'], ['Achats à amortir', achats.reduce((s, a) => s + a.montant, 0), '--verif']].map(([n, v, k]) => `<div class="tuile" style="--c:var(${k})"><div class="nb">${eur(v)}</div><div class="nom">${n}</div></div>`).join('')}</div></section>
      <section class="bloc"><h2>Tous les loyers encaissés (${rec.length} lignes)</h2>
      <div class="defile"><table class="chiffres liste"><thead><tr><th>Date</th>${filtreBien === 'Tous' ? '<th class="txt">Bien</th>' : ''}<th class="txt">Source</th><th class="txt">Détail</th><th>Montant</th></tr></thead>
      <tbody>${ligneRec}<tr class="tot"><td colspan="${nb - 1}" class="txt">Total compté</td><td>${eur(totRec)}</td></tr></tbody></table></div></section>
      <section class="bloc"><h2>Dépenses par catégorie</h2><table class="calcul"><tbody>${Object.entries(parCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${eur(v)}</td></tr>`).join('')}
      <tr class="tot"><td>Total déductible</td><td>${eur(totDep)}</td></tr></tbody></table></section>
      <section class="bloc"><h2>Toutes les dépenses (${dep.length} lignes)</h2><p class="sous">« Déductible » = la part qui compte pour le LMNP (part professionnelle d’un bien mixte, lue dans le registre ; lignes barrées = pas comptées).</p>
      <div class="defile"><table class="chiffres liste"><thead><tr><th>Date</th>${filtreBien === 'Tous' ? '<th class="txt">Bien</th>' : ''}<th class="txt">Catégorie</th><th class="txt">Détail</th><th>Payé</th><th>Déductible</th></tr></thead>
      <tbody>${ligneDep}<tr class="tot"><td colspan="${nb}" class="txt">Total déductible</td><td>${eur(totDep)}</td></tr></tbody></table></div></section>
      ${achats.length ? `<section class="bloc"><h2>Achats à amortir (étalés sur plusieurs années)</h2><div class="defile"><table class="chiffres liste"><thead><tr><th>Date</th><th class="txt">Bien</th><th class="txt">Achat</th><th>Montant</th><th>Durée</th><th>Part ${c.an}</th></tr></thead>
      <tbody>${achats.map((a) => `<tr><td>${esc(dateFr(a.date))}</td><td class="txt">${esc(a.bien)}</td><td class="txt">${esc(a.objet)}</td><td>${eur(a.montant)}</td><td>${a.duree} ans</td><td>${eur(a.dotation)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
      <p class="sous">Source : ${esc(c.registre)}</p>`;
  }

  // ---------- Onglet « Déclaration » : les cases à remplir, calculées à partir du registre ----------
  function vueDeclaration() {
    const e = etatChiffres(); if (e) return e;
    const c = chiffres, L = c.liasse;
    if (!L) return `<div class="bloc"><p class="erreur">Déclaration indisponible.${(c.liasseBloquee || []).map((x) => ' ' + esc(x) + '.').join('')}</p></div>`;
    const b = L.b;
    const nbOk = L.controles.filter((x) => x.ok).length, toutJuste = nbOk === L.controles.length && !nonFiable(c);
    const row = (n, lib, v, cls = '') => `<tr class="${cls}"><td class="num">${n}</td><td class="txt">${lib}</td><td>${v == null ? '<small>à compléter</small>' : eur(v)}</td></tr>`;
    const B = [
      [218, 'Production vendue de services (loyers encaissés)', b[218]], [232, 'Total des produits d\'exploitation', b[232], 'tot'],
      [242, 'Autres charges externes (gestion, énergie, entretien, assurances…)', b[242]], [244, 'Impôts et taxes (taxes foncières, CFE)', b[244]],
      [254, 'Dotations aux amortissements', b[254]], [264, 'Total des charges d\'exploitation', b[264], 'tot'],
      [270, 'Résultat d\'exploitation', b[270]], [294, 'Charges financières (intérêts d\'emprunt)', b[294]],
      [310, 'Bénéfice ou perte comptable', b[310], 'tot'],
      [318, 'À réintégrer : amortissements non déductibles cette année (art. 39 C)', b[318]],
      [350, 'À déduire : amortissements des années passées utilisés (à confirmer avec le cabinet)', b[350]],
      [352, 'Résultat fiscal avant déficits passés — bénéfice', b[352], 'tot'], [354, 'Résultat fiscal avant déficits passés — déficit', b[354]],
      [360, 'Déficits passés imputés', b[360]], [370, 'Résultat fiscal final — bénéfice', b[370], 'tot'], [372, 'Résultat fiscal final — déficit', b[372]]
    ];
    const C = L.c;
    const lignesC = C.lignes.map((x) => `<tr><td class="txt">${esc(x.nom)}</td><td>${eur(x.brutDebut)}</td><td>${eur(x.augmentations)}</td><td>${eur(x.brutFin)}</td><td>${eur(x.amortDebut)}</td><td>${eur(x.dotations)}</td><td>${eur(x.amortFin)}</td></tr>`).join('');
    const d42 = L.d2042;
    return `<section class="bloc"><h2>Ta déclaration LMNP ${c.an}, pré-remplie</h2>
      <p class="phrase">Calculée avec les chiffres connus aujourd'hui (la plupart jusqu'à septembre ou octobre). Elle se complète toute seule au fil des mois ; les chiffres définitifs seront là en janvier.</p>
      <span class="pastille ${toutJuste ? 'ok' : ''}"${toutJuste ? '' : ' style="color:#c0392b"'}>Contrôles : ${nbOk}/${L.controles.length} justes${bloquant(c) ? ' · registre en erreur : ne pas déclarer' : ecartsCommun(c).length ? ' · écart avec la base commune : vérifier' : sourcesNonLues(c).length ? ' · source non lue : vérifier' : ''}</span></section>
      ${bandeauNePasDeclarer(c)}${alerteSources(c)}${alerteCommun(c.coherence, c.autocontrole)}${alerteReports(c)}
      <section class="bloc"><h2>1. Déclaration de revenus 2042 C PRO</h2><table class="calcul"><tbody>
      <tr><td>Case <b>5NA</b> — bénéfice LMNP au réel</td><td>${eur(d42['5NA'])}</td></tr>
      <tr><td>Case <b>5NY</b> — déficit LMNP au réel</td><td>${eur(d42['5NY'])}</td></tr>
      <tr><td>Cases 5GA à 5GJ — déficits des années passées (déjà remplies par les impôts)</td><td>${eur(d42.deficitsPasses)}</td></tr></tbody></table>
      <p class="sous">Les impôts retirent eux-mêmes les déficits passés du bénéfice déclaré en 5NA.</p></section>
      <section class="bloc"><h2>2. Liasse 2031 (1re page)</h2><table class="calcul"><tbody>
      <tr><td>Ligne 7 — BIC non professionnels : bénéfice</td><td>${eur(L.d2031.benefice)}</td></tr><tr><td>Ligne 7 — déficit</td><td>${eur(L.d2031.deficit)}</td></tr></tbody></table></section>
      ${L.d2031bis ? window.LMNP2031bis(L.d2031bis, { esc, eur }) : ''}
      <section class="bloc"><h2>3. Compte de résultat 2033-B</h2><div class="defile"><table class="chiffres liasse"><thead><tr><th class="num">Ligne</th><th class="txt">Libellé</th><th>Montant</th></tr></thead>
      <tbody>${B.map(([n, lib, v, cls]) => row(n, lib, v, cls)).join('')}</tbody></table></div></section>
      <section class="bloc"><h2>4. Immobilisations et amortissements 2033-C</h2><div class="defile"><table class="chiffres liste"><thead><tr><th class="txt"></th><th>Valeur début</th><th>Achats</th><th>Valeur fin</th><th>Amort. début</th><th>Dotations</th><th>Amort. fin</th></tr></thead>
      <tbody>${lignesC}<tr class="tot"><td class="txt">Total</td><td>${eur(C.brutDebut)}</td><td>${eur(C.augmentations)}</td><td>${eur(C.brutFin)}</td><td>${eur(C.amortDebut)}</td><td>${eur(C.dotations)}</td><td>${eur(C.amortFin)}</td></tr></tbody></table></div></section>
      <section class="bloc"><h2>5. Bilan simplifié 2033-A</h2>${L.a.cases ? `<table class="chiffres liasse"><thead><tr><th class="num">Case</th><th class="txt">Libellé</th><th>Montant</th></tr></thead><tbody>
      ${[['028', 'Immobilisations corporelles — brut'], ['030', 'Immobilisations corporelles — amortissements'], ['044', 'Total I — brut'], ['048', 'Total I — amortissements'], ['068', 'Créances clients (produits à recevoir, 418)'], ['084', 'Disponibilités'], ['092', 'Charges constatées d\'avance (486)'], ['096', 'Total II'], ['110', 'Total général — brut', 'tot'], ['112', 'Total général — amortissements', 'tot'],
        ['120', 'Capital individuel (compte de l\'exploitant : ouverture + apports − prélèvements, calculé)'], ['136', 'Résultat de l\'exercice'], ['142', 'Total I (capitaux propres)', 'tot'], ['156', 'Emprunts et dettes assimilées (restant dû au 31/12)'], ['166', 'Fournisseurs et comptes rattachés'], ['174', 'Produits constatés d\'avance (487)'], ['176', 'Total III (dettes)', 'tot'], ['180', 'Total général du passif', 'tot'], ['182', 'Renvoi (5) : coût des immobilisations acquises dans l\'année']]
        .map(([n, lib, cls]) => row(n, lib, L.a.cases[n], cls || '')).join('')}</tbody></table><p class="sous">Calculé depuis : ${esc(L.a.source || '')}. ${L.a.ecart ? `<span class="erreur">Actif et passif ne tombent pas juste : écart ${eur(L.a.ecart)} (rien n'est recalé sur le capital).</span>` : 'Actif = passif, sans solde de calage.'}</p>
      ${L.a.detailEmprunts.length > 1 ? `<p class="sous">Emprunts : ${L.a.detailEmprunts.map((x) => `${esc(x.poste)} ${eur(x.montant)}`).join(' ; ')}.</p>` : ''}
      ${L.a.remboursementCapital != null ? `<p class="sous">Capital remboursé dans l'année (fin ${c.an - 1} − fin ${c.an}) : ${eur(L.a.remboursementCapital)}.</p>` : ''}` : `<table class="calcul"><tbody>
      <tr><td>Immobilisations — valeur brute (case 028)</td><td>${eur(L.a.brut)}</td></tr><tr><td>Amortissements (case 030)</td><td>${eur(L.a.amort)}</td></tr>
      <tr><td>Valeur nette</td><td>${eur(L.a.net)}</td></tr><tr><td>Résultat de l'exercice (case 136)</td><td>${eur(L.a.resultat)}</td></tr></tbody></table>
      <p class="erreur">À compléter (onglet « Bilan N » du registre, une ligne par poste : Poste, Montant ; ou écritures de l'an dernier) : ${(L.a.manque || []).map(esc).join(' ; ')}.${L.a.empruntsN1 != null ? ` Rappel fin ${c.an - 1} : emprunts ${eur(L.a.empruntsN1)}.` : ''}</p>`}</section>
      <section class="bloc"><h2>6. Déficits et amortissements reportés 2033-D</h2><table class="calcul"><tbody>
      <tr><td>Déficits restant au début (ligne 982)</td><td>${eur(L.d[982])}</td></tr><tr><td>Déficits utilisés (ligne 983)</td><td>${eur(L.d[983])}</td></tr>
      <tr><td>Déficit de l'année (ligne 860)</td><td>${eur(L.d[860])}</td></tr>${L.d.perdus ? `<tr><td>Déficits perdus (${Number.isFinite(L.d.ansReport) ? `plus de ${L.d.ansReport} ans, ` : ''}non reportables)</td><td>${eur(L.d.perdus)}</td></tr>` : ''}<tr class="tot"><td>Déficits restant à reporter (ligne 870)</td><td>${eur(L.d[870])}</td></tr>
      <tr><td>Amortissements reportés au début</td><td>${eur(L.d.ard.debut)}</td></tr><tr><td>— utilisés cette année</td><td>${eur(L.d.ard.utilises)}</td></tr>
      <tr><td>— nouveaux (non déduits cette année)</td><td>${eur(L.d.ard.nouveaux)}</td></tr><tr class="tot"><td>Amortissements reportés à la fin</td><td>${eur(L.d.ard.fin)}</td></tr></tbody></table></section>
      ${L.e39 ? window.LMNPEtat39C(L.e39, { esc, eur }) : ''}
      ${(L.points || []).length || c.biens.some((x) => x.aVerifier.length) ? `<section class="bloc"><h2>Points à trancher avec le comptable</h2><ul class="points">${(L.points || []).map((p) => `<li>${esc(p)}</li>`).join('')}${c.biens.flatMap((x) => x.aVerifier.map((p) => `<li>${esc(x.nom)} — ${esc(p)}</li>`)).join('')}</ul></section>` : ''}
      <section class="bloc"><h2>Contrôles de cohérence</h2><ul class="points">${L.controles.map((x) => `<li>${x.ok ? '✅' : '❌'} ${esc(x.libelle)}</li>`).join('')}</ul></section>
      <p class="sous">Mêmes numéros de lignes que la liasse officielle (2033). Source : ${esc(c.registre)}</p>`;
  }

  function blocParMois(c) {
    const biens = c.biens.filter((b) => b.parMois);
    if (!biens.length) return '';
    const tot = Array(12).fill(0); let totDet = 0;
    const lignes = biens.map((b) => {
      const det = b.aDetailler.reduce((s, x) => s + x.montant, 0); totDet += det;
      b.parMois.forEach((v, i) => { tot[i] += v; });
      return `<tr><td class="doc">${esc(b.nom)}</td>${b.parMois.map((v) => `<td>${v ? eur(v) : '–'}</td>`).join('')}<td>${det ? eur(det) : '–'}</td><td>${eur(b.recettes)}</td></tr>`;
    }).join('');
    const det = biens.flatMap((b) => b.aDetailler.map((x) => `${b.nom} — ${x.source} : ${x.objet} (${eur(x.montant)})`));
    return `<section class="bloc"><h2>Encaissé par mois</h2><p class="sous">Recettes comptées, rangées dans leur mois. « Pas détaillé » = montant connu seulement en total sur plusieurs mois : il faut le détailler mois par mois dans le registre.</p>
      <div class="defile"><table class="chiffres"><thead><tr><th class="doc"></th>${MOIS.map((m) => `<th>${m}</th>`).join('')}<th>Pas détaillé</th><th>Total</th></tr></thead>
      <tbody>${lignes}<tr class="tot"><td class="doc">Total</td>${tot.map((v) => `<td>${v ? eur(v) : '–'}</td>`).join('')}<td>${totDet ? eur(totDet) : '–'}</td><td>${eur(c.total.recettes)}</td></tr></tbody></table></div>
      ${det.length ? `<ul class="points">${det.map((p) => `<li>À détailler : ${esc(p)}</li>`).join('')}</ul>` : ''}</section>`;
  }

  // 20/11 : chiffres partagés avec les autres outils (base commune, corrigeable dans /perso?o=commun)
  // 04/12 (audit 3) : écart avec le FEC de Fideliance : OÙ il naît (bien par bien pour les recettes, ligne de liasse pour les charges)
  function blocFEC(c) {
    const a = c.autocontrole || {};
    const l = [...(a.anomalies || []), ...(a.ecarts_fec_info || [])].filter((x) => x.code === 'fec_ecart_outil');
    const ou = l.flatMap((x) => x.ou || []);
    if (!l.length) return '';
    const cent = (n) => (n / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 }) + ' €';
    return `<section class="bloc"><h2>Écart avec le FEC du cabinet</h2>${a.cause ? `<p class="sous">${esc(a.cause)}</p>` : ''}<ul class="points">${l.map((x) => `<li>${esc(String(x.detail).split(' — dont ')[0])}</li>`).join('')}</ul>
      ${ou.length ? `<div class="defile"><table class="chiffres"><thead><tr><th class="doc">D'où vient l'écart</th><th>FEC</th><th>Outil</th><th>Écart</th><th class="txt">Comptes du FEC</th></tr></thead><tbody>${ou.map((o) => `<tr><td class="doc">${esc(o.poste)}</td><td>${cent(o.fec)}</td><td>${cent(o.outil)}</td><td class="neg">${cent(o.ecart)}</td><td class="txt">${esc(o.comptes.map((k) => `${k.num} ${k.lib}`).join(', '))}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
  }
  function blocCoherence(c) {
    const l = c.coherence || [];
    if (!l.length) return '';
    const ko = l.filter((x) => !x.ok).length, nl = !!c.sourceCommune; // audit 8 : base non lue = jamais ✅
    return `<section class="bloc"><h2>Chiffres communs avec les autres outils ${nl ? '⚠ base commune non lue / correction ignorée' : ko ? `(${ko} écart${ko > 1 ? 's' : ''})` : '✅'}</h2>
      <p class="sous">Ce que le registre compte, comparé à la base commune (prêts, copropriété, loyers partagés avec les autres outils). <a href="/perso?o=commun">Voir ou corriger la base</a></p>
      <table class="calcul"><tbody>${l.map((x) => `<tr><td>${x.ok && !nl ? '✅' : x.ok ? '❔' : '⚠'} ${esc(x.bien)} — ${esc(x.libelle)}<br><span class="sous">base ${eur(x.attendu)} · registre ${eur(x.registre)}${x.ok ? (x.cause ? ` · écart ${eur(x.ecart)} expliqué : ${esc(x.cause)}` : '') : ` · écart ${eur(x.ecart)} sans cause écrite`}</span></td><td></td></tr>`).join('')}</tbody></table></section>`;
  }
  // 06/12 (L15) : l'écran dit l'heure de ses chiffres (calculés à la lecture du registre, gardés 5 minutes au plus) ; (L6) cumul des amortissements déduits par bien
  const heureChiffres = (c) => { const d = c && c.maj ? new Date(c.maj) : null; return !d || isNaN(d) ? '<p class="sous heure-chiffres">Heure du calcul inconnue : actualise.</p>' : `<p class="sous heure-chiffres">Chiffres calculés le ${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} (recalculés à chaque ouverture, 5 minutes au plus)</p>`; };
  function blocCumul(c) {
    const p = c.cumulAmortissements && c.cumulAmortissements.parBien, ans = p ? [...new Set(Object.values(p).flatMap((x) => Object.keys(x.parAn)))].sort() : [];
    const o = c.cumulAmortissements && c.cumulAmortissements.ouverture, t = o && o.total, avecOuv = !!o && Object.values(p || {}).some((x) => 'ouverture' in x); // 06/12 (L6) : cumul d'ouverture repris des liasses
    const ou = (/** @type {number|null} */ v) => (v == null ? 'inconnu' : eur(v)); // null = inconnu, jamais « 0 € »
    const tot = t ? `<p class="sous">Tous biens au ${esc(o.au.split('-').reverse().join('/'))} : ${ou(t.deduit)} déduits depuis ${esc(String(t.depuis ?? 'inconnu'))} (${ou(t.comptabilise)} comptabilisés − ${ou(t.differes)} différés art. 39 C).</p>` : '';
    return !p || !Object.keys(p).length ? '' : `<section class="bloc"><h2>Amortissements réellement déduits (cumul depuis ${esc(String(c.cumulAmortissements.depuis))})</h2><p class="sous">Somme des années, bien par bien ; sert au calcul de la plus-value en cas de vente.</p>${tot}<div class="defile"><table class="chiffres"><thead><tr><th class="doc"></th>${avecOuv ? `<th>Avant ${esc(String(Number(o.au.slice(0, 4)) + 1))}</th>` : ''}${ans.map((a) => `<th>${esc(a)}</th>`).join('')}<th>Cumul</th></tr></thead>
      <tbody>${Object.entries(p).map(([nom, x]) => `<tr><td class="doc">${esc(nom)}</td>${avecOuv ? `<td>${!('ouverture' in x) ? '' : x.ouverture == null ? 'inconnu' : eur(x.ouverture)}</td>` : ''}${ans.map((a) => `<td>${!(a in x.parAn) ? '' : x.parAn[a] == null ? 'inconnu' : eur(x.parAn[a])}</td>`).join('')}<td>${x.cumul == null ? 'à reprendre' : eur(x.cumul) + (x.complet ? '' : ` (partiel depuis ${esc(String(x.depuis))})`)}</td></tr>`).join('')}</tbody></table></div></section>${typeof window !== 'undefined' && window.LMNPSuiviDeduits ? window.LMNPSuiviDeduits(c.cumulAmortissements.suivi, { esc, eur }) : ''}`; // 07/12 (L6) : suivi à part
  }
  function vueChiffres() {
    const c = chiffres;
    if (!c || c.charge) return '<p class="charge">Lecture du registre…</p>';
    if (c.erreur) return `<div class="bloc"><p class="erreur">${esc(c.erreur)}</p></div>`;
    if (c.absent) return `<div class="bloc"><p>Pas encore de registre pour ${c.an}.</p><p class="sous">Attendu dans OneDrive : ${esc(c.registre)}</p></div>`;
    const t = c.total, f = c.fiscal;
    const tuile = (nb, nom, coul) => `<div class="tuile" style="--c:var(${coul})"><div class="nb">${eur(nb)}</div><div class="nom">${nom}</div></div>`;
    const lignes = c.biens.map((b) => `<tr><td class="doc">${esc(b.nom)}</td><td>${eur(b.recettes)}</td><td>${eur(b.charges)}</td>
      <td class="${b.avantAmort < 0 ? 'neg' : ''}">${eur(b.avantAmort)}</td><td>${eur(b.amort)}</td><td class="${b.apresAmort < 0 ? 'neg' : ''}">${eur(b.apresAmort)}</td></tr>`).join('');
    const etapes = f.etapes.map((e) => `<tr><td>${esc(e.libelle)}</td><td>${eur(e.montant)}</td></tr>`).join('');
    // 04/12 (audit LMNP-B3) : les doublons possibles (registre) sont montrés, pas seulement calculés
    const points = [...c.erreurs.map((x) => '⚠ ' + x), ...c.biens.flatMap((b) => b.aVerifier.map((x) => `${b.nom} — ${x}`)), ...((c.controles && c.controles.doublons_possibles) || []).map((x) => `Doublon possible — ${x.bien || ''} ${x.document || ''} : ${x.detail || ''}`),
      ...((c.controles && c.controles.seuils) || []).filter((x) => !x.ok && x.bloquant).map((x) => '⛔ ' + x.nom), ...((c.controles && c.controles.a_verifier) || []).map((x) => `À vérifier — ${x.bien ? x.bien + ' : ' : ''}${x.detail || ''}`)];
    return `${heureChiffres(c)}${bandeauNePasDeclarer(c)}${alerteSources(c)}<div class="resume six">${tuile(t.recettes, 'Recettes', '--ok')}${tuile(t.charges, 'Charges déductibles', '--manque')}
      ${tuile(t.avantAmort, 'Résultat avant amortissements', '--texte')}${tuile(t.amort, "Amortissements de l'année", '--verif')}
      ${tuile(f.imposable, 'Résultat LMNP imposable', f.imposable || nonFiable(c) ? '--manque' : '--ok')}${tuile(f.marge, 'Bénéfice encore possible sans impôt', '--accent')}</div>
      ${alerteReports(c)}
      ${blocCoherence(c)}${blocFEC(c)}
      <section class="bloc"><h2>Par bien</h2><p class="sous">Chiffres connus à ce jour (la plupart des recettes vont jusqu'à septembre ou octobre).</p>
      <div class="defile"><table class="chiffres"><thead><tr><th class="doc"></th><th>Recettes</th><th>Charges</th><th>Avant amort.</th><th>Amortissements</th><th>Après amort.</th></tr></thead>
      <tbody>${lignes}<tr class="tot"><td class="doc">Total</td><td>${eur(t.recettes)}</td><td>${eur(t.charges)}</td><td>${eur(t.avantAmort)}</td><td>${eur(t.amort)}</td><td>${eur(t.avantAmort - t.amort)}</td></tr></tbody></table></div></section>
      ${blocParMois(c)}
      <section class="bloc"><h2>Calcul du résultat imposable</h2><p class="sous">Tous les biens forment une seule activité LMNP. L'amortissement ne peut pas créer de déficit : le surplus est reporté.</p>
      <table class="calcul"><tbody><tr><td>Résultat avant amortissements</td><td>${eur(t.avantAmort)}</td></tr>${etapes}
      <tr class="tot"><td>Résultat imposable</td><td>${eur(f.imposable)}</td></tr></tbody></table>
      <p class="sous" style="margin-top:12px">Reste à reporter sur les années suivantes : ${eur(f.reportsFin.ard)} d'amortissements et ${eur(f.reportsFin.deficits)} de déficits.</p></section>
      ${blocCumul(c)}${points.length ? `<section class="bloc"><h2>Points à vérifier</h2><ul class="points">${points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>` : ''}
      <p class="sous">Source : ${esc(c.registre)}</p><p><button class="lien-reglages" data-o="tout">Tout voir, ligne par ligne ›</button> <button class="lien-reglages" data-o="nuits">Nuits louées par bien et par mois ›</button></p>`;
  }

  async function chargerImpot(frais) {
    impot = { an, charge: true };
    rendu();
    try {
      const q = new URLSearchParams({ vue: 'impot', an, tmi, plus: JSON.stringify(saisies) });
      if (frais) q.set('frais', '1');
      const r = await fetch('/api/lmnp?' + q, { credentials: 'same-origin' });
      if (r.status === 401) return connexion();
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Erreur ' + r.status);
      impot = d;
    } catch (e) { impot = { an, erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'impot') rendu();
  }

  function vueImpot() {
    const c = impot;
    if (!c || c.charge) return '<p class="charge">Calcul en cours…</p>';
    if (c.erreur) return `<div class="bloc"><p class="erreur">${esc(c.erreur)}</p></div>`;
    if (c.absent) return `<div class="bloc"><p>Pas encore de registre pour ${c.an}.</p></div>`;
    const f = c.fiscal, fin = c.fin;
    const tuile = (nb, nom, coul) => `<div class="tuile" style="--c:var(${coul})"><div class="nb">${eur(nb)}</div><div class="nom">${nom}</div></div>`;
    const val = (x) => String(Math.round(x / 100));
    const lignes = c.biens.map((b) => `<tr><td class="doc">${esc(b.nom)}<small>connu jusqu'à fin ${b.moisCouverts ? MOIS[b.moisCouverts - 1] : '—'}</small></td>
      <td><input inputmode="decimal" data-bien="${esc(b.nom)}" data-k="recettes" value="${val(b.recettes)}"> €</td>
      <td><input inputmode="decimal" data-bien="${esc(b.nom)}" data-k="charges" value="${val(b.charges)}"> €</td></tr>`).join('');
    const recettesLMP = fin.recettes;
    const illisibles = (c.saisiesIllisibles || []).length ? `<p class="erreur">Montant(s) non lu(s), non pris en compte : ${esc(c.saisiesIllisibles.join(' ; '))}</p>` : '';
    const ko = bloquant(c), doute = ko || nonFiable(c) || c.fiable === false, vert = (x) => x || doute ? '--manque' : '--ok'; // audit 7 : rouge = erreurs, orange = écart base commune
    return `${bandeauNePasDeclarer(c)}${alerteSources(c)}${alerteCommun(c.coherence, c.autocontrole)}${illisibles}<div class="resume six">${tuile(fin.avantAmort, 'Résultat prévu au 31/12 avant amortissements', '--texte')}
      ${tuile(f.imposable, 'Résultat LMNP imposable prévu', vert(f.imposable))}
      ${tuile(c.impot.total, 'Impôt LMNP prévu (impôt + prélèvements sociaux)', vert(c.impot.total))}
      ${tuile(f.marge, 'Marge restante avant de payer un impôt', '--accent')}
      ${tuile(fin.recettes, 'Recettes prévues sur l\'année', doute ? '--manque' : '--ok')}
      ${tuile(f.reportsFin.ard + f.reportsFin.deficits, `Reports gardés pour ${an + 1}`, '--verif')}</div>
      <section class="bloc"><h2>Ce qu'il faut retenir</h2><p class="phrase">${ko
        ? `<b style="color:#c0392b">Calcul non fiable : le registre contient des erreurs (liste en haut).</b> Impôt affiché à titre indicatif seulement (${eur(c.impot.total)}) : ne rien déclarer ni décider avant correction.`
        : doute
        ? `<b>À vérifier : ${sourcesNonLues(c).length ? 'une source n’a pas pu être lue ou une correction a été ignorée' : 'le registre ne compte pas les mêmes montants que la base commune'} (liste en haut).</b> Impôt prévu ${eur(c.impot.total)} sous réserve : vérifier avant de déclarer.`
        : f.imposable
        ? `Au rythme actuel, ton LMNP serait imposable sur <b>${eur(f.imposable)}</b>, soit environ <b>${eur(c.impot.total)}</b> d'impôt. Chaque euro de bénéfice en plus coûte ${c.coutParEuroAuDela.toLocaleString('fr-FR')} centimes.`
        : `Au rythme actuel, tu ne paieras <b>aucun impôt</b> sur ton LMNP en ${c.an}. Tu peux encore faire <b>${eur(f.marge)}</b> de bénéfice (recettes moins charges) avant de payer quoi que ce soit ; au-delà, chaque euro coûterait ${c.coutParEuroAuDela.toLocaleString('fr-FR')} centimes.`}</p></section>
      <section class="bloc"><h2>Ce qui reste à encaisser et à payer d'ici le 31/12</h2>
      <p class="sous">Rempli avec le rythme moyen des mois connus. Modifie les montants si tu sais mieux, puis recalcule.</p>
      <div class="defile"><table class="chiffres saisie"><thead><tr><th class="doc"></th><th>Recettes encore attendues</th><th>Charges courantes encore à payer</th></tr></thead><tbody>${lignes}</tbody></table></div>
      <div class="boutons-l"><label>Ta tranche d'impôt <select id="tmi">${[0, 11, 30, 41, 45].map((x) => `<option value="${x}" ${x === c.tmi ? 'selected' : ''}>${x} %</option>`).join('')}</select></label>
      <button class="btn plein" id="recalc">Recalculer</button>${Object.keys(saisies).length ? '<button class="btn" id="raz">Revenir au rythme moyen</button>' : ''}</div></section>
      <section class="bloc"><h2>Calcul au 31/12</h2><table class="calcul"><tbody>
      <tr><td>Recettes de l'année</td><td>${eur(fin.recettes)}</td></tr><tr><td>Charges déductibles</td><td>${eur(-fin.charges)}</td></tr>
      <tr><td>Résultat avant amortissements</td><td>${eur(fin.avantAmort)}</td></tr>${f.etapes.map((e) => `<tr><td>${esc(e.libelle)}</td><td>${eur(e.montant)}</td></tr>`).join('')}
      <tr class="tot"><td>Résultat imposable</td><td>${eur(f.imposable)}</td></tr>
      <tr><td>Impôt sur le revenu (tranche ${c.tmi} %)</td><td>${eur(c.impot.ir)}</td></tr><tr><td>Prélèvements sociaux (${String(c.ps).replace('.', ',')} %)</td><td>${eur(c.impot.ps)}</td></tr>
      <tr class="tot"><td>Impôt LMNP prévu</td><td>${eur(c.impot.total)}</td></tr></tbody></table></section>
      <section class="bloc"><h2>L'œil de l'expert</h2><ul class="points">
      <li><b>Statut LMNP à confirmer.</b> Tes recettes prévues (${eur(recettesLMP)}) dépassent ${Number.isFinite(c.seuilLMP) ? `${c.seuilLMP.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ')} €` : 'le seuil de la location meublée professionnelle'}. Tu restes LMNP seulement si les revenus professionnels de ton foyer (rémunération de gérant${GERANT ? ' de ' + esc(GERANT) : ''}, salaires…) sont plus élevés que ces recettes. Sinon, tu passes LMP (cotisations sociales, autres règles). Question à poser au comptable.</li>
      <li><b>En cas de vente d'un bien</b> (sauf ta résidence principale) : depuis la loi de finances 2025, les amortissements déduits augmentent la plus-value imposable. À intégrer avant de décider une revente.</li>
      <li><b>Reports ${an - 1}</b> (${eur(c.actuel.reportsDebut.deficits)} de déficits, ${eur(c.actuel.reportsDebut.ard)} d'amortissements) : repris de l'onglet « Reports » du registre (liasse ${an - 1} du comptable). Les amortissements reportés passent avant les déficits.</li>
      <li>Calcul de l'impôt simplifié : on applique ta tranche au résultat LMNP. Le calcul exact avec tous tes revenus viendra avec le module « impôts perso ».</li></ul></section>`;
  }

  // Sites des robots : une section par site, une ligne par compte (bien « Tous » = un compte pour plusieurs biens)
  // Sites des robots : liste lue dans config/lmnp.json (robots.ecran), envoyée par /api/lmnp-coffre
  let SITES_ROBOTS = [];
  async function chargerCoffre() {
    coffre = { charge: true }; rendu();
    try {
      const r = await fetch('/api/lmnp-coffre', { credentials: 'same-origin' });
      if (r.status === 401) return connexion();
      coffre = await r.json();
      if (Array.isArray(coffre.catalogue)) SITES_ROBOTS = coffre.catalogue;
    } catch (e) { coffre = { erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'acces' || onglet === 'collecte') rendu();
  }
  async function enregistrerCoffre(site) {
    const sec = app.querySelector(`section[data-site="${site}"]`);
    const comptes = [...sec.querySelectorAll('tr[data-bien]')].map((tr) => ({ bien: tr.dataset.bien, identifiant: tr.querySelector('[data-k=id]').value.trim(), motdepasse: tr.querySelector('[data-k=mdp]').value }));
    const msg = sec.querySelector('.coffre-msg');
    msg.textContent = 'Enregistrement…'; msg.className = 'coffre-msg';
    const r = await fetch('/api/lmnp-coffre', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site, comptes }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.erreur) { msg.textContent = d.erreur || d.message || 'Erreur'; msg.className = 'coffre-msg erreur'; return; }
    chargerCoffre();
  }
  function vueAcces() {
    const c = coffre;
    if (!c || c.charge) return '<p class="charge">Chargement…</p>';
    if (c.erreur) return `<div class="bloc"><p class="erreur">${esc(c.erreur)}</p></div>`;
    const enregistres = SITES_ROBOTS.filter((x) => ((c.sites || []).find((y) => y.id === x.id) || { comptes: [] }).comptes.length).length;
    const sections = SITES_ROBOTS.map((site) => {
      const sauve = ((c.sites || []).find((x) => x.id === site.id) || { comptes: [] }).comptes;
      const lignes = site.lignes.map((d) => {
        const s = sauve.find((x) => x.bien === d.bien);
        return `<tr data-bien="${esc(d.bien)}"><td class="doc">${esc(d.libelle)}${s ? `<small>enregistré le ${esc(s.le.split('-').reverse().join('/'))}</small>` : ''}</td>
          <td><input data-k="id" autocomplete="off" placeholder="${s ? esc(s.identifiant) + ' (inchangé)' : esc(d.aide)}" value="${esc(s ? '' : d.defaut || '')}"></td>
          <td><input data-k="mdp" type="password" autocomplete="new-password" placeholder="${s ? 'inchangé' : 'Mot de passe'}"></td></tr>`;
      }).join('');
      return `<section class="bloc" data-site="${site.id}"><h2>${esc(site.nom)} ${sauve.length ? '<span class="pastille ok">enregistré</span>' : '<span class="pastille">à remplir</span>'}</h2>
        <p class="sous">Le robot récupère les ${esc(site.quoi)}.</p>
        <div class="defile"><table class="chiffres saisie acces"><thead><tr><th class="doc"></th><th>Identifiant</th><th>Mot de passe</th></tr></thead><tbody>${lignes}</tbody></table></div>
        <div class="boutons-l"><button class="btn plein" data-enregistrer="${site.id}">Enregistrer</button><span class="coffre-msg"></span></div></section>`;
    }).join('');
    return `<section class="bloc"><h2>Accès des robots</h2><p class="phrase">${enregistres} site(s) sur ${SITES_ROBOTS.length} enregistré(s). Les robots passent le 8 de chaque mois et rangent seuls les documents dans le bon dossier. Tes mots de passe sont chiffrés et ne s'affichent plus jamais ici.</p>
      <p class="sous">Pas de robot pour Booking ni pour les banques BRED, LCL et Crédit Agricole : un code par SMS est demandé à chaque connexion. bunq passera par son accès officiel.</p></section>${sections}`;
  }

  // ---------- Onglet « Collecte » : automatismes (voyants + Tester), mots de passe des sites, méthode de chaque document ----------
  let collecteEtat = null;
  async function chargerCollecte() {
    collecteEtat = { charge: true }; if (onglet === 'collecte') rendu();
    if (!coffre || coffre.erreur) chargerCoffre();
    try {
      const r = await fetch('/api/lmnp-collecte?an=' + an, { credentials: 'same-origin' });
      if (r.status === 401) return connexion();
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Erreur ' + r.status);
      collecteEtat = d;
    } catch (e) { collecteEtat = { erreur: window.QG_lisible(e.message) }; }
    if (onglet === 'collecte') rendu();
  }
  async function envoyerCollecte(corps) {
    const r = await fetch('/api/lmnp-collecte?an=' + an, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
    if (r.status === 401) { connexion(); throw new Error('reconnexion'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.erreur) throw new Error(d.erreur || d.message || 'Erreur ' + r.status);
    return d;
  }
  async function tester(id, site, b) {
    b.disabled = true; b.textContent = 'Lancement…';
    try { await envoyerCollecte({ action: 'tester', id, site }); b.textContent = '✅ Lancé : résultat dans 3 à 5 min'; setTimeout(chargerCollecte, 90000); }
    catch (e) { b.disabled = false; b.textContent = '❌ ' + window.QG_lisible(e.message); }
  }
  async function regler(corps, b) {
    if (b) { b.disabled = true; b.dataset.t = b.textContent; b.textContent = '…'; }
    try { await envoyerCollecte(corps); await Promise.all([chargerCollecte(), charger(true)]); }
    catch (e) { if (b) { b.disabled = false; b.textContent = '❌ ' + window.QG_lisible(e.message); } }
  }
  function changerMethode(cle, b) {
    const ligne = b.closest('tr');
    regler({ action: 'methode', cle, collecte: ligne.querySelector('select').value, ou: ligne.querySelector('input[data-ou]').value }, b);
  }
  const quandFr = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(' ', ' à ') : '');
  const VOY = { ok: '🟢', panne: '🔴', jamais: '⚪', encours: '🔵', inconnu: '⚪' };
  const methodesChoix = () => [['mail', 'Arrive par mail (rangé tout seul)'], ...SITES_ROBOTS.map((s) => ['robot:' + s.id, 'Robot du site ' + s.nom]), ['seance', 'Séance codes SMS (date calculée, onglet Agenda des sites)'], ['toi', 'À fournir par toi'], ['pointage', 'Contrôlé sur les relevés bancaires']];
  function vueCollecte() {
    const c = collecteEtat;
    if (!c || c.charge) return '<p class="charge">Lecture des automatismes…</p>';
    if (c.erreur) return `<div class="bloc"><p class="erreur">${esc(c.erreur)}</p><button class="btn" onclick="location.reload()">Réessayer</button></div>`;
    const auto = c.automatismes || [], bil = c.bilans || {};
    const nOk = auto.filter((a) => a.etat === 'ok').length, nPanne = auto.filter((a) => a.etat === 'panne').length;
    const sauves = new Set(((coffre && coffre.sites) || []).filter((s) => s.comptes && s.comptes.length).map((s) => s.id));
    const sansAcces = SITES_ROBOTS.filter((s) => !sauves.has(s.id)).length;
    // 1. Automatismes
    const cartesAuto = auto.map((a) => `<div class="auto ${a.etat}"><div class="auto-t"><span class="voy">${VOY[a.etat] || '⚪'}</span><b>${esc(a.nom)}</b><span class="pastille ${a.etat === 'ok' ? 'ok' : ''}">${esc(a.texte)}</span></div>
      <p class="sous">${esc(a.detail)} · ${esc(a.rythme)}${a.quand ? ' · dernier passage le ' + esc(quandFr(a.quand)) : ''}${a.etat !== 'ok' && a.etat !== 'inconnu' ? (a.reussi ? ' · dernier réussi le ' + esc(quandFr(a.reussi)) : ' · aucun passage réussi connu') : ''}${a.lien ? ` · <a href="${esc(a.lien)}" target="_blank" rel="noopener">détail</a>` : ''}</p>
      ${a.testable && c.peutTester ? `<button class="btn" data-tester="${esc(a.id)}">▶ Tester maintenant</button>` : ''}</div>`).join('');
    // 2. Sites : accès + dernier bilan + tester un seul site
    const sitesHtml = SITES_ROBOTS.map((site) => {
      const sauve = ((coffre && coffre.sites) || []).find((x) => x.id === site.id) || { comptes: [] };
      const b = bil[site.id];
      const etatSite = b ? (b.sansAcces ? '⚪ Pas de mot de passe' : b.erreur ? '🔴 ' + b.erreur : `🟢 ${b.ranges} rangé(s), ${b.deja} déjà là`) + ` · ${quandFr(b.quand)}` + (b.erreur || b.sansAcces ? (b.reussi ? ` · dernier réussi le ${quandFr(b.reussi)}` : ' · jamais réussi') : '') : (sauve.comptes.length ? '⚪ Pas encore passé' : '⚪ Pas de mot de passe');
      const lignes = site.lignes.map((d) => {
        const s = sauve.comptes.find((x) => x.bien === d.bien);
        return `<tr data-bien="${esc(d.bien)}"><td class="doc">${esc(d.libelle)}${s ? `<small>enregistré le ${esc(s.le.split('-').reverse().join('/'))}</small>` : ''}</td>
          <td><input data-k="id" autocomplete="off" placeholder="${s ? esc(s.identifiant) + ' (inchangé)' : esc(d.aide)}" value="${esc(s ? '' : d.defaut || '')}"></td>
          <td><input data-k="mdp" type="password" autocomplete="new-password" placeholder="${s ? 'inchangé' : 'Mot de passe'}"></td></tr>`;
      }).join('');
      const testId = site.id === 'ohm' ? 'ohm' : 'sites';
      const marche = sauve.comptes.length || (b && !b.sansAcces && !b.erreur); // OHM : accès gardés ailleurs, mais le robot passe bien
      return `<section class="bloc site" data-site="${site.id}"><h2>${esc(site.nom)} ${sauve.comptes.length ? '<span class="pastille ok">mot de passe enregistré</span>' : marche ? '<span class="pastille ok">fonctionne</span>' : '<span class="pastille">à remplir</span>'}</h2>
        <p class="sous">Récupère les ${esc(site.quoi)}. Dernier passage : ${esc(etatSite)}</p>
        <div class="defile"><table class="chiffres saisie acces"><thead><tr><th class="doc"></th><th>Identifiant</th><th>Mot de passe</th></tr></thead><tbody>${lignes}</tbody></table></div>
        <div class="boutons-l"><button class="btn plein" data-enregistrer="${site.id}">Enregistrer</button>${c.peutTester && marche ? `<button class="btn" data-tester="${testId}" data-site="${site.id}">▶ Tester ce site</button>` : ''}<span class="coffre-msg"></span></div></section>`;
    }).join('');
    // 3. Documents : méthode modifiable
    const d = donnees;
    const regl = c.reglages || { methodes: {}, ajouts: [] };
    const docsHtml = d ? d.biens.map((b) => `<section class="bloc"><h2>${esc(b.nom)}</h2><div class="defile"><table class="chiffres docs"><thead><tr><th class="doc">Document</th><th class="txt">Comment il arrive</th><th class="txt">Où / qui</th><th>Reçus</th><th></th></tr></thead><tbody>
      ${b.docs.filter((x) => x.id !== 'depenses').map((doc) => {
        const cle = `${b.id}|${doc.id}`;
        const att = doc.cases.filter((x) => x.etat !== 'a_venir'), ok = att.filter((x) => x.etat === 'ok').length;
        const mc = methodesChoix(); const choix = mc.some(([v]) => v === doc.collecte) ? mc : [[doc.collecte, doc.collecte], ...mc];
        return `<tr><td class="doc">${esc(doc.nom)}${doc.ajout ? '<small>ajouté par toi</small>' : doc.regle ? '<small>méthode changée</small>' : ''}</td>
          <td class="txt"><select>${choix.map(([v, l]) => `<option value="${esc(v)}" ${v === doc.collecte ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td>
          <td class="txt"><input data-ou value="${esc(doc.ou)}"></td><td>${att.length ? `${ok}/${att.length}` : '—'}</td>
          <td class="txt"><button class="btn petit" data-methode="${esc(cle)}">Enregistrer</button>${doc.ajout ? ` <button class="btn petit" data-retirer="${esc(doc.id)}">Retirer</button>` : doc.regle ? ` <button class="btn petit" data-retirer="" data-cle="${esc(cle)}">Remettre comme avant</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div></section>`).join('') : '<p class="charge">Lecture de OneDrive…</p>';
    const optBiens = d ? d.biens.filter((b) => b.id !== 'banques').map((b) => `<option value="${esc(b.id)}">${esc(b.nom)}</option>`).join('') : '';
    return `<div class="resume">
        <div class="tuile" style="--c:var(--ok)"><div class="nb">${nOk}/${auto.length}</div><div class="nom">Automatismes qui marchent</div></div>
        <div class="tuile" style="--c:var(--manque)"><div class="nb">${nPanne}</div><div class="nom">En panne</div></div>
        <div class="tuile" style="--c:var(--verif)"><div class="nb">${sansAcces}</div><div class="nom">Sites sans mot de passe</div></div>
        <div class="tuile" style="--c:var(--venir)"><div class="nb">${regl.ajouts.length + Object.keys(regl.methodes).length}</div><div class="nom">Réglages changés par toi</div></div></div>
      <section class="bloc"><h2>1. Tes automatismes</h2><p class="sous">Un voyant par automatisme. « Tester maintenant » le lance tout de suite : le résultat arrive ici en 3 à 5 minutes (bouton Actualiser).</p>${cartesAuto}</section>
      <section class="bloc"><h2>2. Les sites et leurs mots de passe</h2><p class="phrase">Mets l'identifiant et le mot de passe une seule fois, puis « Tester ce site ». Les mots de passe sont chiffrés et ne s'affichent plus jamais. Les sites qui envoient un code par SMS (banques, Booking, Amazon, impots.gouv) ne peuvent pas avoir de robot : ils passent par la séance des codes SMS (date dans l’onglet Agenda des sites).</p></section>
      ${sitesHtml}
      <section class="bloc"><h2>3. Chaque document et comment il arrive</h2><p class="sous">Change la méthode ou l'endroit si quelque chose change (nouvel opérateur, nouvelle agence), puis « Enregistrer » sur la ligne.</p></section>
      ${docsHtml}
      <section class="bloc"><h2>4. Ajouter une source</h2><p class="sous">Par exemple un nouvel opérateur internet. Les mots-clés servent à reconnaître le fichier dans OneDrive (séparés par des virgules, ex. « bouygues, bbox »).</p>
      <form id="ajout-source" class="ajout"><label>Bien <select name="bien">${optBiens}</select></label>
      <label>Nom du document <input name="nom" required placeholder="Box internet Bouygues"></label>
      <label>Mots-clés du fichier <input name="mots" required placeholder="bouygues, bbox"></label>
      <label>Rythme <select name="freq"><option value="mois">Chaque mois</option><option value="trimestre">Chaque trimestre</option><option value="an">Chaque année</option></select></label>
      <label>Comment il arrive <select name="collecte">${methodesChoix().map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>
      <label>Où / qui <input name="ou" placeholder="Bouygues (espace client)"></label>
      <button class="btn plein" type="submit">Ajouter</button></form></section>`;
  }

  const NOMS_SITES = { ohm: 'OHM Énergie', orange: 'Orange', redsfr: 'RED by SFR', cleerz: 'Cleerz', airbnb: 'Airbnb', abritel: 'Abritel', etcgestion: 'ETC Gestion', axa: 'AXA' };
  function collecte(doc) {
    const c = doc.collecte || '';
    if (c === 'mail') return { auto: 'oui', texte: `Arrive par mail, rangé tout seul (${doc.ou})` };
    if (c.startsWith('robot:') || c.startsWith('pc:')) return { auto: 'robot', texte: c.startsWith('pc:') ? `Robot du PC, site ${NOMS_SITES[c.slice(3)] || c.slice(3)} : ${doc.ou}` : `Robot du site ${NOMS_SITES[c.slice(6)] || c.slice(6)}` }; // pc: = D188
    if (c === 'pointage') return { auto: 'robot', texte: `Contrôlé chaque mois sur les relevés bancaires : ${doc.ou}` };
    if (c.startsWith('api:')) return { auto: 'robot', texte: `${doc.ou} — à brancher` };
    if (c === 'seance') return { auto: 'seance', texte: `Séance codes SMS, à la date de l'agenda (toi tu tapes le code SMS, Claude télécharge) : ${doc.ou}` };
    return { auto: 'non', texte: `À télécharger par toi : ${doc.ou}` };
  }
  const QUAND = { mois: 'Chaque mois', trimestre: 'Chaque trimestre', an: 'Chaque année', 'an+1': "Chaque année (reçu l'année suivante)", 'an-1': "Chaque année (exercice précédent)", unique: 'Une fois' };
  function vueDocuments() {
    const d = donnees;
    if (!d) return '<p class="charge">Lecture de OneDrive…</p>';
    let nAuto = 0, nRobot = 0, nToi = 0, nUne = 0;
    const sections = d.biens.map((b) => {
      const lignes = b.docs.map((doc) => {
        const c = collecte(doc); if (c.auto === 'oui') nAuto++; else if (c.auto === 'robot') nRobot++; else if (doc.freq === 'unique') nUne++; else nToi++;
        const att = doc.cases.filter((x) => x.etat !== 'a_venir'); const ok = att.filter((x) => x.etat === 'ok').length;
        const badge = c.auto === 'oui' ? '<span class="pastille ok">automatique</span>' : c.auto === 'robot' ? '<span class="pastille robot">robot</span>' : '<span class="pastille toi">toi</span>';
        return `<tr><td class="doc">${esc(doc.nom)}</td><td>${QUAND[doc.freq] || ''}</td><td class="txt">${badge} ${esc(c.texte)}</td><td>${att.length ? `${ok}/${att.length}` : '—'}</td></tr>`;
      }).join('');
      return `<section class="bloc"><h2>${esc(b.nom)}</h2><div class="defile"><table class="chiffres docs"><thead><tr><th class="doc">Document</th><th>Quand</th><th class="txt">Comment il arrive</th><th>Reçus ${d.an}</th></tr></thead><tbody>${lignes}</tbody></table></div></section>`;
    }).join('');
    return `<section class="bloc"><h2>Tous les documents de ton LMNP</h2><p class="phrase">${nAuto + nRobot + nToi + nUne} documents suivis : <b>${nAuto}</b> arrivent tout seuls par mail, <b>${nRobot}</b> par un robot (accès à saisir à la fin), <b>${nToi}</b> restent à télécharger par toi chaque mois ou chaque année (sites avec code SMS, impots.gouv), et <b>${nUne}</b> sont à fournir une seule fois (actes, baux, tableaux de prêt).</p></section>${sections}`;
  }

  function rendu() {
    if (!donnees && onglet === 'manque') return;
    const d = donnees;
    let corps = '';
    if (onglet === 'manque') {
      const nJeu = window.LMNPJeu ? window.LMNPJeu.cartes(d).length : 0;
      const ligneClose = d.close ? `<p class="phrase">✓ Année ${d.an} close : tous les documents sont fournis, rien à faire.</p>` : '';
      corps = window.LMNPAFaire.vue(d, { esc, aRecuperer, aClasser, paiements, carteBien, nJeu, ligneClose, legende: `<div class="legende"><span><i style="background:var(--ok-fond);border:1px solid var(--ok)"></i>Reçu (cliquer pour ouvrir)</span>
        <span><i style="background:var(--manque-fond);border:1px solid var(--manque)"></i>Manquant</span>
        <span><i style="background:var(--verif-fond);border:1px solid var(--verif)"></i>À vérifier (aucune réservation ce mois-là ?)</span>
        <span><i style="background:var(--venir-fond);border:1px solid var(--venir)"></i>Pas encore dû</span>
        <span><i style="background:var(--introuvable-fond);border:1px solid var(--introuvable)"></i>Introuvable (tu ne l'as pas)</span></div>` }); // 05/12 : maquette téléphone validée (onglet « À faire »)
    } else if (onglet === 'chiffres') {
      corps = vueChiffres();
    } else if (onglet === 'collecte') {
      corps = vueCollecte();
    } else if (onglet === 'impot' || onglet === 'nuits') {
      corps = onglet === 'nuits' ? window.LMNPNuits(nuits, esc) : vueImpot();
    } else if (onglet === 'tout') {
      corps = vueTout();
    } else if (onglet === 'declaration') {
      corps = vueDeclaration();
    } else {
      corps = vueAcces();
    }
    app.innerHTML = entete() + bandeauCopie() + corps;
    brancher();
  }

  app.innerHTML = '<p class="charge">Lecture de OneDrive…</p>';
  function chargerOnglet() {
    if (onglet === 'collecte') chargerCollecte();
    else if (['chiffres', 'tout', 'declaration'].includes(onglet)) chargerChiffres();
    else if (onglet === 'impot') chargerImpot(); else if (onglet === 'nuits') chargerNuits();
  }
  charger(true); // 03/12 (Franck) : à chaque ouverture l’outil relit OneDrive, jamais le cache de 5 min
  chargerOnglet();
})();
