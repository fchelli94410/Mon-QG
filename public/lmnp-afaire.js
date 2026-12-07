// Outil LMNP — onglet « À faire » sur téléphone (05/12, maquette validée par Franck) :
// l'essentiel d'abord (un bandeau, un seul bouton), puis les manquants, le tri replié, une ligne par bien (grille dépliable).
(function () {
  // 05/12 : une source non lue (base des fiches des pièces en panne) n'est jamais « Tout est à jour » en vert : orange « à vérifier »
  function bandeau(t, nJeu, ligneClose, sources = []) {
    const ton = t.manque ? 'manque' : t.a_verifier || sources.length ? 'verif' : 'ok';
    const titre = !t.manque && !t.a_verifier && sources.length ? 'À vérifier : reconnaissance par le nom seulement' : t.manque ? `${t.manque} document${t.manque > 1 ? 's' : ''} manque${t.manque > 1 ? 'nt' : ''}`
      : t.a_verifier ? `${t.a_verifier} document${t.a_verifier > 1 ? 's' : ''} à vérifier` : 'Tout est à jour';
    const reste = t.manque || t.a_verifier ? `Tout le reste est à jour : ${t.ok} reçus.` : `${t.ok} reçus${t.a_venir ? `, ${t.a_venir} pas encore dus` : ''}.`;
    return `<section class="etat-carte ${ton}"><div class="etat-sur">À faire</div><div class="etat-titre">${titre}</div>
      <p class="etat-texte">${reste}</p>${ligneClose}
      ${nJeu ? `<button class="etat-go" id="jeu-go">Commencer, une carte à la fois (${nJeu})</button>` : ''}</section>`;
  }

  function ligneBien(b, esc, carteBien) {
    const n = b.compte.manque, v = b.compte.a_verifier;
    const etat = n ? `<span class="pb-etat manque">${n} manque${n > 1 ? 'nt' : ''}</span>` : v ? `<span class="pb-etat verif">${v} à vérifier</span>` : '<span class="pb-etat ok">À jour</span>';
    return `<details class="pb"><summary><span class="pb-nom">${esc(b.nom)}</span>${etat}</summary>${carteBien(b)}</details>`;
  }

  // o : { esc, aRecuperer, aClasser, paiements, carteBien, legende, nJeu, ligneClose }
  function vue(d, o) {
    const t = d.total;
    const classer = o.aClasser(d);
    const nClasser = (d.biens || []).reduce((s, b) => s + (b.aClasser || []).length, 0);
    const pay = d.pointage && (d.pointage.aJustifier || []).length && !d.close;
    return `${bandeau(t, o.nJeu, o.ligneClose, d.sourcesNonLues || [])}
      ${t.manque || (d.attendus || []).length ? `<section class="bloc"><h2>À récupérer${t.manque ? ` (${t.manque})` : ''}</h2>${o.aRecuperer(d)}</section>` : ''}
      ${pay ? `<section class="bloc"><h2>Paiements sans justificatif (${d.pointage.aJustifier.length})</h2>${o.paiements(d)}</section>` : ''}
      ${!d.close && d.pointage && d.pointage.juge && typeof window.LMNPPiecesAttendues === 'function' ? window.LMNPPiecesAttendues(d.pointage.juge.entrees, { esc: o.esc }) : ''}
      ${classer ? `<details class="bloc replie"><summary><h2>À reconnaître (${nClasser})</h2><span class="sous">Fichiers rangés que je ne reconnais pas à leur nom. Touche pour les trier.</span></summary>${classer.replace(/^<section class="bloc"><h2>[^<]*<\/h2><p class="sous">[^<]*<\/p>/, '').replace(/<\/section>$/, '')}</details>` : ''}
      <section class="bloc"><h2>Par bien</h2>${d.biens.map((b) => ligneBien(b, o.esc, o.carteBien)).join('')}
      <p class="sous pb-aide">Touche un bien pour voir sa grille mois par mois.</p>
      <details class="legende-pli"><summary>Que veulent dire les couleurs ?</summary>${o.legende}</details></section>
      ${!pay && d.pointage ? `<p class="sous">${o.paiements(d).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}</p>` : ''}
      ${t.introuvable ? `<p class="sous">∅ ${t.introuvable} document${t.introuvable > 1 ? 's' : ''} introuvable${t.introuvable > 1 ? 's' : ''} : tu ne les as pas, je ne les redemande pas.</p>` : ''}
      <p><button class="lien-reglages" data-o="collecte">Réglages de la collecte ›</button></p>`;
  }

  window.LMNPAFaire = { vue };
})();
