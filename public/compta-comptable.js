// Écran Compta, onglet « Bilan comptable » (D56, demande de Franck du 09/12/2026 13 h 20) : tout ce qui sert au bilan comptable
// et aux impôts, en REPRENANT ce qui existe déjà dans l'appli (feuille de contrôle de feuille.js, pages /lmnp, /fci, /chelsy,
// /perso, plan B de api/_ops_compta.js). Rien n'est recalculé ici ; aucun nom, montant ni année écrits en dur.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const eurC = (ui, c) => (typeof c === 'number' && isFinite(c) ? ui.eur(c / 100) : '— (à vérifier)');

  /** Pages existantes par entité : [titre, sous-titre, adresse]. Sociétés : page /<id> (societe.html). */
  function liens(ent, an) {
    const id = encodeURIComponent(ent.id), a = encodeURIComponent(an), planb = `/api/home?op=planb&decl=${id}&an=${a}`;
    if (ent.id === 'lmnp') return [
      ['Déclaration pré-remplie', '2042 C PRO, liasse 2031, 2033-A bilan, 2033-B, 2033-C amortissements, 2033-D reports', '/lmnp?o=declaration'],
      ['Calcul de l’impôt', 'Impôt estimé avec ta tranche', '/lmnp?o=impot'],
      ['Écritures et amortissements', 'Registre : loyers, dépenses, achats à amortir', '/lmnp?o=chiffres'],
      ['Plan B (mode d’emploi manuel)', 'Cases et pièces, utilisable sans Mon QG', planb]
    ];
    if (ent.id === 'perso') return [
      ['Année à clôturer', 'Déclaration de revenus en préparation', '/perso?o=encours'],
      ['Année clôturée', 'Déclaration et avis de l’année passée', '/perso?o=cloture'],
      ['Plan B (mode d’emploi manuel)', 'Cases et pièces, utilisable sans Mon QG', planb]
    ];
    return [
      ['Déclaration et liasse', 'Préparation et édition', `/societe.html?s=${id}&o=declaration`],
      ['Année clôturée', 'Comptes et bilan de l’année passée', `/societe.html?s=${id}&o=cloture`],
      ['Année en cours', 'Écritures à clôturer', `/societe.html?s=${id}&o=encours`],
      ['Plan B (mode d’emploi manuel)', 'Cases et pièces, utilisable sans Mon QG', planb]
    ];
  }

  racine.ComptaVues.comptable = function (ent, d, ui) {
    d = d || {};
    const an = (d._photo && d._photo.an) || d.annee || d.an || '';
    const C = ui.COUL, p = d._photo || {};
    let h = '';
    // Résultat lu dans le moteur (location meublée), rappel en tête.
    if (p.fiscal && typeof p.fiscal.imposable === 'number') {
      h += ui.H(`Résultat imposable ${ui.esc(an)}`, 'calcul du moteur') + `<div class="card pad"><div class="mt"><div class="s"><b>Résultat imposable</b></div><div class="amt">${eurC(ui, p.fiscal.imposable)}</div></div>`
        + (p.fiscal.ardFin ? `<div class="s" style="margin-top:6px">Amortissements reportés sur les années suivantes : ${eurC(ui, p.fiscal.ardFin)}</div>` : '')
        + (p.fiscal.deficitsFin ? `<div class="s">Déficits reportés : ${eurC(ui, p.fiscal.deficitsFin)}</div>` : '') + '</div>';
    }
    // Feuille de contrôle (feuille.js, déjà en place sur /lmnp, /perso) : cases à saisir, pièces, « Je signe ».
    // Année choisie dans le menu : cette année-là ; sinon le serveur choisit l'année à déclarer (anneeSuivie : jusqu'à fin juin, l'année d'avant).
    const af = d._anChoisi;
    h += ui.H(af ? `Feuille de contrôle ${ui.esc(af)}` : 'Feuille de contrôle', af ? '' : 'année à déclarer') + `<div class="card pad"><div class="feuille-ctrl" data-decl="${ui.esc(ent.id)}"${af ? ` data-an="${ui.esc(af)}"` : ''}><p class="s">Lecture de la feuille…</p></div></div>`;
    // Papiers d'impôts à relire, chiffres des années passées, pièces de la déclaration (déplacés ici, D57).
    const V = racine.ComptaVues;
    if (V.impotsALire) h += V.impotsALire(d, ui);
    if (V.anneesPassees) h += V.anneesPassees(d, ui);
    if (V.piecesDeclaration) h += V.piecesDeclaration(ui);
    // Préparation et édition : pages existantes.
    h += ui.H('Préparer et éditer', 'pages existantes de Mon QG') + '<div class="card">' + liens(ent, an).map(([t, s, href]) => ui.row(C.bleu[0], C.bleu[1], 'doc', ui.esc(t), ui.esc(s), ` data-lien="${ui.esc(href)}"`)).join('') + '</div>';
    h += '<p class="copie">Ces pages s’ouvrent sur l’année en cours ; l’année se choisit en haut de chacune.</p>';
    return h;
  };
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.comptable;
})(typeof window !== 'undefined' ? window : globalThis);
