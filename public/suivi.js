// Écran « Tableau d'avancement » (SUI1, 06/12/2026) : les étapes de la méthode, les exigences (Code / Réel), les échéances, les lois
// et les préalables d'une année d'imposition, tels que le serveur les calcule (/api/home?op=suivi&an=AAAA).
// L'écran ne compte rien lui-même : il montre les nombres reçus. `html(t)` est pure (testée sans navigateur).
(function (racine) {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dateFr = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
  const COULEUR = {
    'validée': 'vert', 'en cours': 'gris', 'à faire': 'rouge',
    fait: 'vert', partiel: 'gris', manque: 'rouge',
    vert: 'vert', rouge: 'rouge', 'non mesuré': 'gris',
    'en retard': 'rouge', proche: 'rouge', 'à venir': 'gris', faite: 'vert'
  };
  const pastille = (etat, texte) => `<span class="etat ${COULEUR[etat] || 'gris'}">${esc(texte || etat)}</span>`;
  const compte = (c, cles) => cles.map((k) => `${(c || {})[k] || 0} ${k}`).join(' · ');

  function blocEtapes(e) {
    if (!e.lisible) return '<section class="carte2"><h3>Les étapes de la méthode</h3><p>Registre de la méthode illisible.</p></section>';
    const lignes = e.liste.map((x) => `<li><span><b>${x.n}. ${esc(x.nom)}</b> — ${esc(x.livrable)}${x.le ? ` <small>(${esc(x.decision)}, ${esc(x.le)})</small>` : ''}</span>${pastille(x.etat)}</li>`).join('');
    return `<section class="carte2"><h3>Les ${e.liste.length} étapes</h3><p>${esc(compte(e.compte, ['validée', 'en cours', 'à faire']))}</p><ul class="feuille">${lignes}</ul></section>`;
  }

  function blocExigences(x) {
    if (!x.lisible) return '<section class="carte2"><h3>Exigences</h3><p>Matrice des exigences illisible.</p></section>';
    const t = x.totaux;
    const lignes = x.lignes.map((l) => `<tr><td><b>${esc(l.id)}</b></td><td>${esc(l.exigence)}</td><td>${pastille(l.code)}</td><td>${pastille(l.reel.etat)}<br><small>${esc(l.reel.texte)}</small></td></tr>`).join('');
    return `<section class="carte2"><h3>Exigences : ${t.faites} faites sur ${t.total}</h3>
      <p>Faite = Code « fait » et Réel vert. Code : ${esc(compte(t.code, ['fait', 'partiel', 'manque']))}. Réel : ${esc(compte(t.reel, ['vert', 'rouge', 'non mesuré']))}.</p>
      <details><summary>Voir les ${t.total} exigences</summary><div class="defile"><table class="chiffres liste"><thead><tr><th>N°</th><th class="txt">Exigence</th><th>Code</th><th>Réel</th></tr></thead><tbody>${lignes}</tbody></table></div></details></section>`;
  }

  function blocEcheances(ech, an) {
    const lignes = ech.liste.map((e) => `<li><span><b>${esc(dateFr(e.date))}</b> ${esc(e.quoi)}${e.aConfirmer ? ` <small>(${esc(e.aConfirmer)})</small>` : e.estimee ? ' <small>(date calculée, à confirmer)</small>' : ' <small>(date officielle)</small>'}</span>${pastille(e.etat, e.etat === 'faite' ? 'faite' : e.etat === 'à confirmer' ? 'à confirmer' : e.jours < 0 ? `en retard de ${-e.jours} j` : `dans ${e.jours} j`)}</li>`).join('');
    const sans = ech.sansDate.length ? `<p>${ech.sansDate.length} échéance(s) sans date : ${esc(ech.sansDate.join(', '))}</p>` : '';
    return `<section class="carte2"><h3>Échéances ${an}</h3>${lignes ? `<ul class="feuille">${lignes}</ul>` : '<p>Aucune échéance de cette année dans le calendrier.</p>'}${sans}</section>`;
  }

  function blocLois(l) {
    const lf = l.loiFinances;
    const gel = l.gel.date ? (l.gel.rompu ? pastille('rouge', `modifiées après le gel du ${dateFr(l.gel.date)}`) : pastille('vert', `gelées le ${dateFr(l.gel.date)}`)) : pastille('rouge', 'pas encore gelées');
    const regles = l.reglesAVerifier.length ? pastille('rouge', `${l.reglesAVerifier.length} à revérifier`) : pastille('vert', 'toutes à jour');
    const alertes = lf.alertes.map((a) => `<li><span>${esc(a)}</span></li>`).join('');
    return `<section class="carte2"><h3>Lois</h3><ul class="feuille">
      <li><span><b>Loi de finances ${lf.annee}</b>${lf.etape ? ` — ${esc(lf.etape)}` : ''}</span>${pastille(lf.statut === 'publiée' ? 'vert' : 'rouge', lf.statut)}</li>
      <li><span><b>Règles ${l.gel.an}</b> (date de gel)</span>${gel}</li>
      <li><span><b>Règles fiscales</b> (source et date de contrôle)</span>${regles}</li>${alertes}</ul></section>`;
  }

  function blocPrealables(p) {
    const lignes = p.map((x) => {
      const qui = x.qui ? ` — ${esc(x.qui)} (${x.siren ? `SIREN ${esc(x.siren)}${x.sourceSiren ? `, source : ${esc(x.sourceSiren)}` : ''}` : 'SIREN à renseigner'})` : '';
      const etat = x.etat === 'fait' ? pastille('vert', `fait le ${dateFr(x.le)}`) : pastille(x.etat === 'en retard' ? 'rouge' : 'gris', x.etat === 'en retard' ? `en retard (${dateFr(x.echeance)})` : `avant le ${dateFr(x.echeance)}`);
      return `<li><span><b>${esc(x.quoi)}</b>${qui}${x.detail ? ` : ${esc(x.detail)}` : ''}</span>${etat}</li>`;
    }).join('');
    const faits = p.filter((x) => x.etat === 'fait').length;
    return `<section class="carte2"><h3>Préalables : ${faits} sur ${p.length}</h3><ul class="feuille">${lignes}</ul></section>`;
  }

  /** @param {any} t réponse de /api/home?op=suivi */
  function html(t) {
    const b = t.bornes || { min: t.an, max: t.an };
    const choix = [t.an - 1, t.an, t.an + 1].filter((a) => a >= b.min && a <= b.max).map((a) => (a === t.an ? `<b>${a}</b>` : `<a href="?an=${a}">${a}</a>`)).join(' · ');
    return `<header class="haut"><div><h1>Tableau d’avancement ${t.an}</h1><p>Calculé le ${esc(dateFr(t.aujourdhui))} à partir des documents de méthode, de la configuration et des vraies données. Année : ${choix}</p></div></header>
      ${blocEtapes(t.etapes)}${blocPrealables(t.prealables)}${blocEcheances(t.echeances, t.an)}${blocLois(t.lois)}${blocExigences(t.exigences)}
      <p><a class="lien" href="/comptes">← Mes comptes</a></p>`;
  }

  racine.QGSuivi = { html };
  if (typeof document === 'undefined') return;
  const app = document.getElementById('app');
  const an = new URLSearchParams(location.search).get('an') || '';
  fetch(`/api/home?op=suivi${an ? `&an=${encodeURIComponent(an)}` : ''}`, { credentials: 'same-origin' })
    .then(async (r) => {
      if (r.status === 401) { app.innerHTML = '<p>Connecte-toi d’abord sur <a href="/comptes">Mes comptes</a>, puis reviens ici.</p>'; return; }
      const j = await r.json();
      if (!r.ok) throw new Error(j.message || j.error || `Erreur ${r.status}`);
      app.innerHTML = html(j);
    })
    .catch((e) => { app.innerHTML = `<p class="erreur">Tableau indisponible : ${esc(e.message)}</p>`; });
})(typeof window !== 'undefined' ? window : globalThis);
