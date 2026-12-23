// Outil LMNP — onglet « À faire » sur téléphone (05/12, maquette validée par Franck) :
// l'essentiel d'abord (un bandeau, un seul bouton), puis les manquants, le tri replié, une ligne par bien (grille dépliable).
(function () {
  // 05/12 : une source non lue (base des fiches des pièces en panne) n'est jamais « Tout est à jour » en vert : orange « à vérifier »
  // 23/12/2026 (lot ecrans-phrases-prouvees) : ni avec une lecture en erreur (partiel), ni avec des paiements sans justificatif (nPay)
  function bandeau(t, nJeu, ligneClose, sources, partiel, nPay) {
    const ton = t.manque ? 'manque' : t.a_verifier || partiel || nPay ? 'verif' : 'ok';
    const paie = nPay ? `${nPay} paiement${nPay > 1 ? 's' : ''} sans justificatif` : '';
    const titre = !t.manque && !t.a_verifier && partiel && !sources.length ? 'À vérifier : lecture incomplète' : !t.manque && !t.a_verifier && !partiel && paie ? paie : !t.manque && !t.a_verifier && sources.length ? 'À vérifier : reconnaissance par le nom seulement' : t.manque ? `${t.manque} document${t.manque > 1 ? 's' : ''} manque${t.manque > 1 ? 'nt' : ''}`
      : t.a_verifier ? `${t.a_verifier} document${t.a_verifier > 1 ? 's' : ''} à vérifier` : 'Tout est à jour';
    const reste = partiel || paie ? [`${t.ok} reçus`, paie, partiel ? 'lecture incomplète : le reste n’est pas vérifié' : ''].filter(Boolean).join(', ') + '.' : t.manque || t.a_verifier ? `Tout le reste est à jour : ${t.ok} reçus.` : `${t.ok} reçus${t.a_venir ? `, ${t.a_venir} pas encore dus` : ''}.`;
    return `<section class="etat-carte ${ton}"><div class="etat-sur">À faire</div><div class="etat-titre">${titre}</div>
      <p class="etat-texte">${reste}</p>${ligneClose}
      ${nJeu ? `<button class="etat-go" id="jeu-go">Commencer, une carte à la fois (${nJeu})</button>` : ''}</section>`;
  }

  function ligneBien(b, esc, carteBien, partiel) {
    const n = b.compte.manque, v = b.compte.a_verifier;
    const etat = n ? `<span class="pb-etat manque">${n} manque${n > 1 ? 'nt' : ''}</span>` : v ? `<span class="pb-etat verif">${v} à vérifier</span>` : partiel ? '<span class="pb-etat verif">Lecture incomplète</span>' : '<span class="pb-etat ok">À jour</span>';
    return `<details class="pb"><summary><span class="pb-nom">${esc(b.nom)}</span>${etat}</summary>${carteBien(b)}</details>`;
  }

  // o : { esc, aRecuperer, aClasser, paiements, carteBien, legende, nJeu }
  function vue(d, o) {
    const t = d.total;
    const classer = o.aClasser(d);
    const nClasser = (d.biens || []).reduce((s, b) => s + (b.aClasser || []).length, 0);
    const partiel = window.LMNPJeu.incomplet(d);
    const pay = d.pointage && (d.pointage.aJustifier || []).length && !d.close;
    return `${bandeau(t, o.nJeu, ligneClose(d, partiel, o.esc), d.sourcesNonLues || [], partiel, pay ? d.pointage.aJustifier.length : 0)}
      ${t.manque || (d.attendus || []).length ? `<section class="bloc"><h2>À récupérer${t.manque ? ` (${t.manque})` : ''}</h2>${o.aRecuperer(d)}</section>` : ''}
      ${pay ? `<section class="bloc"><h2>Paiements sans justificatif (${d.pointage.aJustifier.length})</h2>${o.paiements(d)}</section>` : ''}
      ${!d.close && d.pointage && d.pointage.juge && typeof window.LMNPPiecesAttendues === 'function' ? window.LMNPPiecesAttendues(d.pointage.juge.entrees, { esc: o.esc }) : ''}
      ${classer ? `<details class="bloc replie"><summary><h2>À reconnaître (${nClasser})</h2><span class="sous">Fichiers rangés que je ne reconnais pas à leur nom. Touche pour les trier.</span></summary>${classer.replace(/^<section class="bloc"><h2>[^<]*<\/h2><p class="sous">[^<]*<\/p>/, '').replace(/<\/section>$/, '')}</details>` : ''}
      <section class="bloc"><h2>Par bien</h2>${d.biens.map((b) => ligneBien(b, o.esc, o.carteBien, partiel)).join('')}
      <p class="sous pb-aide">Touche un bien pour voir sa grille mois par mois.</p>
      <details class="legende-pli"><summary>Que veulent dire les couleurs ?</summary>${o.legende}</details></section>
      ${!pay && d.pointage ? `<p class="sous">${o.paiements(d).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}</p>` : ''}
      ${t.introuvable ? `<p class="sous">∅ ${t.introuvable} document${t.introuvable > 1 ? 's' : ''} introuvable${t.introuvable > 1 ? 's' : ''} : tu ne les as pas, je ne les redemande pas.</p>` : ''}
      <p><button class="lien-reglages" data-o="collecte">Réglages de la collecte ›</button></p>`;
  }

  // Année close : rien n'est redemandé ; « tous les documents sont fournis » seulement si tout est lu et rien n'est introuvable
  function ligneClose(d, partiel, esc) {
    return d.close ? `<p class="phrase">✓ Année ${esc(d.an)} close : ${partiel || d.total.introuvable ? '' : 'tous les documents sont fournis, '}rien à faire.</p>` : '';
  }

  // Onglet Impôt : biens dont la prévision vaut zéro faute de mois connu et de recette saisie
  const sansMois = (c) => (c.biens || []).filter((b) => !b.moisCouverts && !b.recettesSaisies).map((b) => b.nom);

  // Statut du loueur (CGI art. 155, IV, 2 ; seuil lu dans config/fiscalite.json) : un dépassement n'est dit que s'il est lu,
  // une prévision est dite comme une prévision, un calcul en doute est « à prouver », sous le seuil rien n'est affiché.
  // o : { esc, eur, doute, gerant }
  function statutLMP(c, { esc, eur, doute, gerant }) {
    const lu = c.lu && c.lu.recettes, prevu = c.fin && c.fin.recettes, seuil = c.seuilLMP;
    const eu = (n) => `${n.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ')} €`;
    const suite = `Tu restes LMNP seulement si les revenus professionnels de ton foyer (rémunération de gérant${gerant ? ' de ' + gerant : ''}, salaires…) sont plus élevés que ces recettes. Sinon, tu passes LMP (cotisations sociales, autres règles). Question à poser au comptable.</li>`;
    if (doute || ![lu, prevu, seuil].every(Number.isFinite)) return '<li><b>Statut LMNP à prouver.</b> Les recettes ou le seuil de la location meublée professionnelle ne sont pas lus de façon sûre : impossible de comparer.</li>';
    if (lu > seuil * 100) return `<li><b>Statut LMNP à confirmer.</b> Tes recettes lues à ce jour (${eur(lu)}) dépassent ${eu(seuil)}. ${suite}`;
    if (prevu > seuil * 100) return `<li><b>Statut LMNP à surveiller.</b> Au rythme prévu, tes recettes de l'année (${eur(prevu)}) dépasseraient ${eu(seuil)}. ${suite}`;
    return sansMois(c).length ? `<li><b>Statut LMNP à prouver.</b> Aucun mois connu pour ${esc(sansMois(c).join(', '))} : recettes de l'année incomplètes.</li>` : '';
  }

  window.LMNPAFaire = { vue, statutLMP, sansMois };
})();
