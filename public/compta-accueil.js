// Écran Compta v4, onglet Accueil (09/12/2026, maquettes validées par Franck, D47) : carte d'état, « À faire », « En chiffres ».
// Pur et testé : tout vient de d (etat_lmnp ou etat_gestion). Champ absent → la ligne n'est pas affichée. Aucun nom, montant ni date écrits ici.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const nb = (v) => (Array.isArray(v) ? v.length : typeof v === 'number' && isFinite(v) ? v : null);
  const pl = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

  racine.ComptaVues.accueil = function (ent, d, ui) {
    d = d || {};
    const b = d.banque || {};
    const t = d.total || {};
    const an = d.annee ? ' ' + ui.esc(d.annee) : '';
    const ps = b.parStatut || {};

    // Carte d'état : déclaration (Location meublée) ou comptes (autres), d'après banque.etat / banque.bloquant / total.manque lus.
    const aJustifier = nb(b.aJustifier) != null ? nb(b.aJustifier) : nb(ps['à justifier']);
    const manque = nb(t.manque) != null ? nb(t.manque) : nb(d.manquants);
    let carte = '';
    if (b.etat || b.bloquant != null || manque != null) {
      const bloque = b.bloquant === true || /impossible|bloquant/i.test(String(b.etat || ''));
      const reste = (manque || 0) + (aJustifier || 0) > 0;
      const tag = bloque ? `<span class="tagr">${ent && ent.id === 'lmnp' ? 'Pas encore prête' : 'Pas encore prêts'}</span>` : reste ? '<span class="tago">À compléter</span>' : '<span class="tago">À vérifier</span>';
      const titre = (ent && ent.id === 'lmnp' ? 'Déclaration' : 'Comptes') + an;
      const sous = b.etat ? `Contrôle des relevés : ${ui.esc(b.etat)}` : reste ? 'Des papiers ou des lignes restent à fournir' : 'État de la déclaration pas lu : à vérifier';
      carte = `<div class="card" style="display:flex;align-items:center;padding:16px"><div><span>${tag}</span><div class="t" style="margin-top:8px">${titre}</div><div class="s">${sous}</div></div><span class="btn" data-onglet="1">Voir</span></div>`;
    }

    // À faire : une ligne par sujet présent dans d, avec son nombre lu.
    const C = ui.COUL;
    const lignes = [];
    const cm = Array.isArray(b.comptesManquants) ? b.comptesManquants : [];
    if (cm.length) {
      const part = (x) => (x && x.partiels && typeof x.partiels === 'object' ? x.partiels : {});
      const mois = cm.reduce((a, x) => a + (Array.isArray(x && x.mois) ? x.mois.filter((k) => !part(x)[k]).length : 0), 0);
      const bouts = cm.reduce((a, x) => a + (Array.isArray(x && x.mois) ? x.mois.filter((k) => part(x)[k]).length : 0), 0);
      const detail = cm.slice(0, 3).map((x) => `${ui.esc(x && x.compte)}${Array.isArray(x && x.mois) ? ` (${x.mois.filter((k) => !part(x)[k]).length ? pl(x.mois.filter((k) => !part(x)[k]).length, 'mois', 'mois') : 'fin de mois'})` : ''}`).join(', ') + (cm.length > 3 ? '…' : '');
      lignes.push(ui.row(C.rouge[0], C.rouge[1], 'bank', mois || bouts ? `Ajouter ${[mois ? pl(mois, 'relevé manquant', 'relevés manquants') : '', bouts ? pl(bouts, 'fin de mois manquante', 'fins de mois manquantes') : ''].filter(Boolean).join(' et ')}` : `Relevés manquants sur ${pl(cm.length, 'compte', 'comptes')}`, detail, ' data-onglet="1"'));
    }
    const nonLus = nb(b.nonLus);
    if (nonLus) lignes.push(ui.row(C.gris[0], C.gris[1], 'search', `Regarder ${pl(nonLus, 'relevé', 'relevés')}`, 'Mal lus par l’appli', ' data-onglet="1"'));
    if (manque) {
      const docs = [...new Set((Array.isArray(d.manquants) ? d.manquants : []).map((x) => x && x.document).filter(Boolean))];
      const detail = docs.length ? docs.slice(0, 2).map(ui.esc).join(' · ') + (docs.length > 2 ? '…' : '') : 'Voir l’onglet Papiers';
      lignes.push(ui.row(C.rouge[0], C.rouge[1], 'doc', `${pl(manque, 'papier attendu', 'papiers attendus')}`, detail, ' data-onglet="2"'));
    }
    const questions = nb(b.entrees && b.entrees.questions);
    if (aJustifier) {
      lignes.push(ui.row(C.ambre[0], C.ambre[1], 'bank', `Justifier ${pl(aJustifier, 'ligne du relevé', 'lignes du relevé')}`, questions ? `et dire ${questions > 1 ? 'ce que sont' : 'ce qu’est'} ${pl(questions, 'entrée d’argent', 'entrées d’argent')}` : 'Débits sans papier', ' data-onglet="1"'));
    } else if (questions) {
      lignes.push(ui.row(C.ambre[0], C.ambre[1], 'bank', `Dire ${questions > 1 ? 'ce que sont' : 'ce qu’est'} ${pl(questions, 'entrée d’argent', 'entrées d’argent')}`, 'Lues sur les relevés', ' data-onglet="1"'));
    }
    const aClasser = nb(t.a_classer) != null ? nb(t.a_classer) : nb(d.a_classer);
    if (aClasser) lignes.push(ui.row(C.bleu[0], C.bleu[1], 'box', `Classer ${pl(aClasser, 'papier', 'papiers')}`, 'Reçus, pas encore rangés', ' data-onglet="2"'));
    const doublons = (Array.isArray(d.doublons) ? d.doublons : []).filter((x) => x && x.statut === 'doublon possible').length;
    if (doublons) lignes.push(ui.row(C.violet[0], C.violet[1], 'doc', `Vérifier ${pl(doublons, 'doublon possible', 'doublons possibles')}`, 'Même fournisseur, date et montant', ' data-onglet="2"'));
    const sansFiche = nb(d.fiches_pieces && d.fiches_pieces.sans_fiche);
    if (sansFiche) lignes.push(ui.row(C.gris[0], C.gris[1], 'tag', `${pl(sansFiche, 'papier sans fiche', 'papiers sans fiche')}`, 'À lire par l’appli', ' data-onglet="2"'));
    const afaire = ui.H('À faire') + (lignes.length ? `<div class="card">${lignes.join('')}</div>` : '<div class="card pad"><div class="s">Aucune tâche trouvée dans l’état reçu : à vérifier.</div></div>');

    // En chiffres : compteurs de total, tels quels.
    const le = d.calcule_le || (d.controle && d.controle.le) || (b.generique && b.generique.maj) || '';
    const st = [[t.ok, 'reçus', C.vert[1]], [t.manque, 'attendus', C.rouge[1]], [t.a_verifier, 'à vérifier', C.ambre[1]], [t.a_classer, 'à classer', C.bleu[1]], [t.a_venir, 'à venir', C.gris[1]]]
      .filter(([n]) => typeof n === 'number');
    const chiffres = st.length ? ui.H('En chiffres', le ? `chiffres du ${ui.esc(ui.jm(le))}` : '') + ui.stat(st) : '';

    return carte + afaire + chiffres + ui.pills();
  };
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.accueil;
})(typeof window !== 'undefined' ? window : globalThis);
