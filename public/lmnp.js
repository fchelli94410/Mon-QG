// Outil LMNP — écran « Ce qui manque » (lecture seule). Les règles sont côté serveur (api/_lmnp.js).
(function () {
  const app = document.getElementById('app');
  const MOIS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const ETATS = { ok: 'Reçu', manque: 'Manquant', a_verifier: 'À vérifier', a_venir: 'À venir' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let an = new Date().getFullYear();
  let donnees = null;
  let onglet = 'manque';
  let chiffres = null;
  let impot = null;
  let tmi = 30;
  const saisies = {};
  let coffre = null;
  const eur = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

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
      <button data-o="chiffres" class="${onglet === 'chiffres' ? 'actif' : ''}">Les chiffres</button>
      <button data-o="impot" class="${onglet === 'impot' ? 'actif' : ''}">L'impôt</button>
      <button data-o="documents" class="${onglet === 'documents' ? 'actif' : ''}">Documents</button>
      <button data-o="acces" class="${onglet === 'acces' ? 'actif' : ''}">Accès des robots</button></nav>`;
  }

  function brancher() {
    app.querySelectorAll('[data-perso]').forEach((b) => { b.onclick = () => decider(b.dataset.perso, 'perso', b); });
    app.querySelectorAll('[data-an]').forEach((b) => { b.onclick = () => { an = +b.dataset.an; donnees = null; app.innerHTML = entete() + '<p class="charge">Lecture de OneDrive…</p>'; brancher(); charger(); }; });
    app.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { onglet = b.dataset.o; rendu(); if (onglet === 'chiffres' && (!chiffres || chiffres.an !== an)) chargerChiffres(); if (onglet === 'impot' && (!impot || impot.an !== an)) chargerImpot(); if (onglet === 'acces') chargerCoffre(); }; });
    const a = document.getElementById('actu');
    if (a) a.onclick = () => (onglet === 'chiffres' ? chargerChiffres(true) : onglet === 'impot' ? chargerImpot(true) : charger(true));
    const t = document.getElementById('tmi');
    if (t) t.onchange = () => { tmi = +t.value; chargerImpot(); };
    const rc = document.getElementById('recalc');
    if (rc) rc.onclick = () => {
      app.querySelectorAll('input[data-bien]').forEach((i) => { (saisies[i.dataset.bien] = saisies[i.dataset.bien] || {})[i.dataset.k] = i.value.replace(/\s/g, '').replace(',', '.'); });
      chargerImpot();
    };
    app.querySelectorAll('[data-enregistrer]').forEach((b) => { b.onclick = () => enregistrerCoffre(b.dataset.enregistrer); });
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
    for (const a of (d.attendus || [])) lignes.push({ bien: a.bien, doc: a.titre, ou: a.source, quand: a.date ? 'relance ' + a.date.split('-').reverse().slice(0, 2).join('/') : 'attendu', lien: a.lien });
    if (!lignes.length) return '<p class="vide">Tout est là. Rien à récupérer pour le moment.</p>';
    return `<ul class="afaire">${lignes.map((l) => `<li><span class="bien">${esc(l.bien)}</span>
      <span>${l.lien ? `<a href="${esc(l.lien)}" target="_blank" rel="noopener">${esc(l.doc)}</a>` : esc(l.doc)}<br><span class="ou">${esc(l.ou)}</span></span><span class="quand">${esc(l.quand)}</span></li>`).join('')}</ul>`;
  }

  // Pointage bancaire : chaque débit des comptes des biens doit avoir un justificatif (robot du 10 de chaque mois)
  function paiements(d) {
    const p = d.pointage;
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
    } catch (e) { bouton.disabled = false; bouton.textContent = 'Réessayer'; }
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
    const ou = collecte(doc).texte;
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


  async function chargerChiffres(frais) {
    chiffres = { an, charge: true };
    rendu();
    try {
      const r = await fetch('/api/lmnp?vue=chiffres&an=' + an + (frais ? '&frais=1' : ''), { credentials: 'same-origin' });
      if (r.status === 401) return connexion();
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Erreur ' + r.status);
      chiffres = d;
    } catch (e) { chiffres = { an, erreur: e.message }; }
    if (onglet === 'chiffres') rendu();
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
    const points = [...c.erreurs.map((x) => '⚠ ' + x), ...c.biens.flatMap((b) => b.aVerifier.map((x) => `${b.nom} — ${x}`))];
    return `<div class="resume six">${tuile(t.recettes, 'Recettes', '--ok')}${tuile(t.charges, 'Charges déductibles', '--manque')}
      ${tuile(t.avantAmort, 'Résultat avant amortissements', '--texte')}${tuile(t.amort, "Amortissements de l'année", '--verif')}
      ${tuile(f.imposable, 'Résultat LMNP imposable', f.imposable ? '--manque' : '--ok')}${tuile(f.marge, 'Bénéfice encore possible sans impôt', '--accent')}</div>
      <section class="bloc"><h2>Par bien</h2><p class="sous">Chiffres connus à ce jour (la plupart des recettes vont jusqu'à septembre ou octobre).</p>
      <div class="defile"><table class="chiffres"><thead><tr><th class="doc"></th><th>Recettes</th><th>Charges</th><th>Avant amort.</th><th>Amortissements</th><th>Après amort.</th></tr></thead>
      <tbody>${lignes}<tr class="tot"><td class="doc">Total</td><td>${eur(t.recettes)}</td><td>${eur(t.charges)}</td><td>${eur(t.avantAmort)}</td><td>${eur(t.amort)}</td><td>${eur(t.avantAmort - t.amort)}</td></tr></tbody></table></div></section>
      <section class="bloc"><h2>Calcul du résultat imposable</h2><p class="sous">Tous les biens forment une seule activité LMNP. L'amortissement ne peut pas créer de déficit : le surplus est reporté.</p>
      <table class="calcul"><tbody><tr><td>Résultat avant amortissements</td><td>${eur(t.avantAmort)}</td></tr>${etapes}
      <tr class="tot"><td>Résultat imposable</td><td>${eur(f.imposable)}</td></tr></tbody></table>
      <p class="sous" style="margin-top:12px">Reste à reporter sur les années suivantes : ${eur(f.reportsFin.ard)} d'amortissements et ${eur(f.reportsFin.deficits)} de déficits.</p></section>
      ${points.length ? `<section class="bloc"><h2>Points à vérifier</h2><ul class="points">${points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>` : ''}
      <p class="sous">Source : ${esc(c.registre)}</p>`;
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
    } catch (e) { impot = { an, erreur: e.message }; }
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
    return `<div class="resume six">${tuile(fin.avantAmort, 'Résultat prévu au 31/12 avant amortissements', '--texte')}
      ${tuile(f.imposable, 'Résultat LMNP imposable prévu', f.imposable ? '--manque' : '--ok')}
      ${tuile(c.impot.total, 'Impôt LMNP prévu (impôt + prélèvements sociaux)', c.impot.total ? '--manque' : '--ok')}
      ${tuile(f.marge, 'Marge restante avant de payer un impôt', '--accent')}
      ${tuile(fin.recettes, 'Recettes prévues sur l\'année', '--ok')}
      ${tuile(f.reportsFin.ard + f.reportsFin.deficits, 'Reports gardés pour 2027', '--verif')}</div>
      <section class="bloc"><h2>Ce qu'il faut retenir</h2><p class="phrase">${f.imposable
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
      <li><b>Statut LMNP à confirmer.</b> Tes recettes prévues (${eur(recettesLMP)}) dépassent 23 000 €. Tu restes LMNP seulement si les revenus professionnels de ton foyer (rémunération de gérant de FCI, salaires…) sont plus élevés que ces recettes. Sinon, tu passes LMP (cotisations sociales, autres règles). Question à poser à Fideliance le 16/11.</li>
      <li><b>En cas de vente d'un bien</b> (sauf Saint-Maurice, ta résidence principale) : depuis 2025, les amortissements déduits augmentent la plus-value imposable. À intégrer avant de décider une revente.</li>
      <li><b>Reports 2025</b> (${eur(c.actuel.reportsDebut.deficits)} de déficits, ${eur(c.actuel.reportsDebut.ard)} d'amortissements) : repris de la plaquette Fideliance 2025, leur utilisation en 2026 est à confirmer le 16/11.</li>
      <li>Calcul de l'impôt simplifié : on applique ta tranche au résultat LMNP. Le calcul exact avec tous tes revenus viendra avec le module « impôts perso ».</li></ul></section>`;
  }

  // Sites des robots : une section par site, une ligne par compte (bien « Tous » = un compte pour plusieurs biens)
  const SITES_ROBOTS = [
    { id: 'ohm', nom: 'OHM Énergie', quoi: "factures d'électricité", lignes: [{ bien: 'Tous', libelle: 'Compte Courbevoie + Saint-Maurice', aide: 'ton e-mail' }, { bien: 'Arles', libelle: 'Compte Arles', aide: 'ton e-mail' }] },
    { id: 'orange', nom: 'Orange', quoi: 'factures de la box de Courbevoie', lignes: [{ bien: 'Courbevoie', libelle: 'Courbevoie', aide: 'e-mail ou n° de mobile' }] },
    { id: 'redsfr', nom: 'RED by SFR', quoi: "factures de la box d'Arles", lignes: [{ bien: 'Arles', libelle: 'Arles', aide: 'e-mail ou identifiant' }] },
    { id: 'cleerz', nom: 'Cleerz', quoi: 'rapports de gestion et factures de Courbevoie', lignes: [{ bien: 'Courbevoie', libelle: 'Courbevoie', aide: 'e-mail' }] },
    { id: 'airbnb', nom: 'Airbnb', quoi: 'relevés des versements et frais de service', lignes: [{ bien: 'Tous', libelle: 'Ton compte hôte', aide: 'e-mail' }] },
    { id: 'abritel', nom: 'Abritel', quoi: 'relevés des paiements et commissions', lignes: [{ bien: 'Tous', libelle: 'Ton compte propriétaire', aide: 'e-mail' }] },
    { id: 'etcgestion', nom: 'ETC Gestion', quoi: 'appels de fonds du syndic de Saint-Maurice', lignes: [{ bien: 'Saint-Maurice', libelle: 'Saint-Maurice', aide: 'identifiant (ETCPUCSF)', defaut: 'ETCPUCSF' }] },
    { id: 'axa', nom: 'AXA', quoi: "avis d'échéance des assurances (4 biens)", lignes: [{ bien: 'Tous', libelle: 'Ton espace client AXA', aide: 'e-mail' }] }
  ];
  async function chargerCoffre() {
    coffre = { charge: true }; rendu();
    try {
      const r = await fetch('/api/lmnp-coffre', { credentials: 'same-origin' });
      if (r.status === 401) return connexion();
      coffre = await r.json();
    } catch (e) { coffre = { erreur: e.message }; }
    if (onglet === 'acces') rendu();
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

  const NOMS_SITES = { ohm: 'OHM Énergie', orange: 'Orange', redsfr: 'RED by SFR', cleerz: 'Cleerz', airbnb: 'Airbnb', abritel: 'Abritel', etcgestion: 'ETC Gestion', axa: 'AXA' };
  function collecte(doc) {
    const c = doc.collecte || '';
    if (c === 'mail') return { auto: 'oui', texte: `Arrive par mail, rangé tout seul (${doc.ou})` };
    if (c.startsWith('robot:')) return { auto: 'robot', texte: `Robot du site ${NOMS_SITES[c.slice(6)] || c.slice(6)}` };
    if (c === 'pointage') return { auto: 'robot', texte: `Contrôlé chaque mois sur les relevés bancaires : ${doc.ou}` };
    if (c.startsWith('api:')) return { auto: 'robot', texte: `${doc.ou} — à brancher` };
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
      const t = d.total;
      corps = `<div class="resume">
        <div class="tuile" style="--c:var(--ok)"><div class="nb">${t.ok}</div><div class="nom">Reçus</div></div>
        <div class="tuile" style="--c:var(--manque)"><div class="nb">${t.manque}</div><div class="nom">Manquants</div></div>
        <div class="tuile" style="--c:var(--verif)"><div class="nb">${t.a_verifier}</div><div class="nom">À vérifier</div></div>
        <div class="tuile" style="--c:var(--venir)"><div class="nb">${t.a_venir}</div><div class="nom">À venir</div></div></div>
        <section class="bloc"><h2>À récupérer</h2><p class="sous">Documents en retard au ${d.aujourdhui.split('-').reverse().join('/')}, et où les trouver.</p>${aRecuperer(d)}</section>
        <section class="bloc"><h2>Paiements sans justificatif</h2>${paiements(d)}</section>
        <div class="legende"><span><i style="background:var(--ok-fond);border:1px solid var(--ok)"></i>Reçu (cliquer pour ouvrir)</span>
        <span><i style="background:var(--manque-fond);border:1px solid var(--manque)"></i>Manquant</span>
        <span><i style="background:var(--verif-fond);border:1px solid var(--verif)"></i>À vérifier (aucune réservation ce mois-là ?)</span>
        <span><i style="background:var(--venir-fond);border:1px solid var(--venir)"></i>Pas encore dû</span></div>
        ${d.biens.map(carteBien).join('')}`;
    } else if (onglet === 'chiffres') {
      corps = vueChiffres();
    } else if (onglet === 'documents') {
      corps = vueDocuments();
    } else if (onglet === 'impot') {
      corps = vueImpot();
    } else {
      corps = vueAcces();
    }
    app.innerHTML = entete() + corps;
    brancher();
  }

  app.innerHTML = '<p class="charge">Lecture de OneDrive…</p>';
  charger();
})();
