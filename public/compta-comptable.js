// Écran Compta, onglet « Bilan comptable » (D56, demande de Franck du 09/12/2026 13 h 20) : tout ce qui sert au bilan comptable
// et aux impôts, en REPRENANT ce qui existe déjà dans l'appli (lien vers la feuille de contrôle des pages, pages /lmnp, /fci, /chelsy,
// /perso, plan B de api/_ops_compta.js). Rien n'est recalculé ici ; aucun nom, montant ni année écrits en dur.
// D64 (Franck, 09/12/2026) : location meublée = parcours en 6 étapes (fait / à faire / bloqué / à vérifier, avec leur source),
// tableau des amortissements par appartement, contrôle des loyers du registre contre les récapitulatifs des plateformes (écart en
// rouge), documents à éditer et façon de les modifier (année close ou feuille signée : rectification tracée, règle V6). Tout est lu
// par le serveur (api/_compta_bilan.js, /api/compta-etat?vue=comptable), chargé ici quand l'onglet s'ouvre ; rien n'est calculé.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const eurC = (ui, c) => (typeof c === 'number' && isFinite(c) ? ui.eur(c / 100) : '— (à vérifier)');
  const essais = /** @type {Record<string, number>} */ ({}), affiches = /** @type {Record<string, number>} */ ({}), echecs = /** @type {Record<string, string>} */ ({}), lancer = /** @type {Record<string, (force: boolean) => any>} */ ({}); // lot 49-2 : dernier essai parti, essai affiché, échec du dernier essai, lecture à refaire
  const etats = {}; // parcours lu par entité et année : { _enCours } puis la réponse du serveur
  /** Lot 49-3 : état de la page (celui de l'Accueil) par parcours, rangé à chaque dessin de la vue. @type {Record<string, any>} */
  const etatsPage = {};
  /** Lot 49-3 : une seule source pour les papiers : l'étape « papiers » vient de l'état de la page (même lecture que l'Accueil), pas de
   * la copie du parcours, qui a sa propre date. Autre année, année définitive ou étape absente : celle du serveur. */
  function avecPapiers(b, cle) {
    const d = etatsPage[cle], e = d && d.etape_papiers;
    if (!b || !Array.isArray(b.etapes) || b.definitif || !e || e.id !== 'papiers' || !e.etat || !e.detail || Number(d.annee) !== Number(b.an)) return b;
    return { ...b, etapes: b.etapes.map((x) => (x.id === 'papiers' ? e : x)) };
  }
  const TAG = { 'fait': 'tagg', 'à faire': 'tago', 'bloqué': 'tagr', 'à vérifier': 'tagv', 'en cours': 'tagv', 'plus tard': 'tagv bc-tard', 'sans objet': 'tagv bc-tard', 'attendu': 'tagv bc-tard' }; // D124 (relecture) : « attendu » gris // D119 (C2, T-2) : « sans objet » gris, comme « plus tard » // D115 (F5) : « plus tard » gris clair
  const cel = (ui, c) => (typeof c === 'number' && isFinite(c) ? ui.eur(c / 100) : '<span class="bc-av">à vérifier</span>');

  /** Corps du parcours (pur, testé) : b = réponse de /api/compta-etat?vue=comptable (ou null pendant la lecture).
   * D106 (B1, audit « ce qui manque pour 9 ») : ordre de la page : résultat imposable (au-dessus, dans la vue), parcours, documents de
   * l'année (D107 : préparer et éditer + pièces), vérifications (statut, prix d'achat, loyers des plateformes), amortissements, simulations repliées,
   * comparaison avec le cabinet en dernier (B6). Rien n'est calculé ici : seulement l'ordre et les mots. */
  function parcours(b, ui, an = '') {
    // pendant la lecture ou en panne : les pages existantes restent à portée (« Documents de l'année », D107), dans la zone qui se redessine
    if (!b || (b._enCours && !b.etapes)) return '<p class="charge">Lecture du registre, de la liasse et des papiers…</p>' + documentsAnnee(ui, null, null, an);
    if (b.erreur || b._echec && !b.etapes) return `<p class="err">Parcours indisponible : ${ui.esc(b.erreur || b._echec)}</p>` + documentsAnnee(ui, null, null, an);
    if (!Array.isArray(b.etapes)) return '';
    const quand = b.copie && !isNaN(new Date(b.copie).getTime()) ? new Date(b.copie).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(' ', ' à ') : '';
    const docs = (b.documents && b.documents.docs) || [];
    // D102 (correction 6) : plus de « mise à jour en cours… » qui reste ; la date de lecture n'est dite que si la mise à jour a échoué
    let h = quand && b._echec ? `<p class="copie">Parcours de la lecture du ${ui.esc(quand)} · mise à jour impossible</p>` : '';
    // D88 : année définitive (liasse corrigée déposée) = signée ; une phrase simple, sans jargon (remarque 8 de Franck, 09/12 22 h 05)
    if (b.definitif) h += `<div class="card pad"><span class="tagg">Année ${ui.esc(b.an || '')} signée</span><div class="s" style="margin-top:6px">Liasse corrigée déposée par le cabinet. Toute correction se fait avec un motif écrit, gardé dans l’historique.</div></div>`;
    else if (b.documents && b.documents.rectification) h += `<div class="card pad bc-rect"><b>${b.documents.verrou ? 'Modification par rectification' : 'Modification'}</b><div class="s">${ui.esc(b.documents.rectification)}</div></div>`;
    if (!b.definitif && b.documents && b.documents.noteAnnee) h += `<p class="copie">${ui.esc(b.documents.noteAnnee)}</p>`; // /lmnp s'ouvre sur l'année en cours (M6)
    // D106 (B2) : un bouton par étape, les sources de toutes les étapes regroupées dans un seul « Sources » en bas du parcours
    h += ui.H(`Parcours du bilan ${ui.esc(b.an || '')}`, '6 étapes') + '<div class="card">' + b.etapes.map((e, i) => {
      const bt = boutonEtape(e, ui, b.statut);
      return `<div class="bc-et"><div class="bc-l"><span class="bc-n">${i + 1}</span><b>${ui.esc(e.titre)}</b><span class="${TAG[e.etat] || 'tagv'}">${ui.esc(etatAffiche(e.etat))}</span></div>`
        + `<div class="s">${ui.esc(e.detail)}</div>${bt ? `<div class="bc-act">${bt}</div>` : ''}</div>`;
    }).join('')
      + `<details class="bc-plus bc-pad"><summary>Sources</summary>${b.etapes.map((e, i) => `<div class="bc-src">${i + 1}. ${ui.esc(e.titre)} : ${ui.esc(e.source)}</div>`).join('')}</details></div>`;
    if (b.documents && (b.documents.absents || []).length) h += `<p class="copie">${b.documents.absents.map(ui.esc).join(' · ')}</p>`;
    const cle = `lmnp|${b.an}`;
    let comparaison = '', p = null;
    if (b.pieces) { // D66
      const c = b._comparaison || (comps[cle] && !comps[cle]._enCours ? comps[cle] : null);
      if (!b._comparaison && b.pieces.comparaison && !b.pieces.aucune) chargerComparaison(cle, b.pieces.comparaison, ui);
      p = Object.assign({}, b.pieces, { cabinet: b.piecesCabinet || [] });
      if (!p.aucune && (p.liens || []).length) fermes[cle] = !!(b.definitif || b.close); comparaison = `<div data-comparaison="${ui.esc(cle)}">${comparaisonHtml(c, ui, fermes[cle])}</div>`;
    }
    h += documentsAnnee(ui, docs, p, b.an || ''); // D107 (K1) : « Préparer et éditer » et « Pièces de l'année » en un seul bloc
    // D95 : statut fiscal de l'année (contrôle L13 du moteur, CGI art. 155 IV) et prix d'achat hors terrain = composants (L7)
    const S = b.statut;
    h += `<div id="bc-statut"></div>` + ui.H('Loueur professionnel ou non ?', ''); // D107 (K2)
    // D103 (note de forme) : une phrase simple ; le texte du contrôle et la règle (article de loi) repliés
    const simpleS = S && (S.statut === 'LMNP' ? 'Location meublée non professionnelle.' : S.statut === 'LMP' ? 'Location meublée professionnelle.' : `Recettes au-dessus ${Number.isFinite(S.seuil) ? `de ${S.seuil.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ')} €` : 'du seuil'} : le statut dépend des autres revenus d’activité du foyer.`);
    if (!S) h += '<div class="card pad"><div class="s">À vérifier : contrôle non lu (registre illisible ou absent).</div></div>';
    else h += `<div class="card pad"><span class="${S.statut === 'LMNP' ? 'tagg' : S.statut === 'LMP' ? 'tagr' : 'tagv'}">${ui.esc(S.statut)}</span><div class="s" style="margin-top:6px">${simpleS}</div>${S.aConfirmer ? `<div class="s">${ui.esc(S.aConfirmer)}</div>` : ''}<details class="bc-plus"><summary>${CALC}</summary><div class="bc-src">${ui.esc(S.texte)}</div><div class="bc-src">Règle : ${ui.esc(S.regle)}</div></details></div>`;
    const K = b.composants;
    h += ui.H('Prix d’achat hors terrain', 'acte et comptes du cabinet');
    if (!K) h += '<div class="card pad"><div class="s">À vérifier : comptes d’immobilisations non lus.</div></div>';
    // D103 (note de forme) : tableau d'une ligne par appartement ; sources et numéros de comptes repliés
    else h += '<div class="card bc-tab"><table class="bc-num"><thead><tr><th>Appartement</th><th>Prix hors terrain</th><th>Montant dans les comptes</th><th>Contrôle</th></tr></thead><tbody>'
      + K.map((k) => `<tr><td>${ui.esc(k.bien)}${k.aConfirmer ? ' <span class="bc-av">à confirmer</span>' : ''}</td><td>${cel(ui, k.prix)}</td><td>${cel(ui, k.composants)}</td><td class="${k.ok ? 'bc-ok' : 'bc-rouge'}">${k.etat === 'ok' ? '✓ égal' : k.etat === 'explique' ? 'écart expliqué' : 'à vérifier'}</td></tr>`).join('')
      + '</tbody></table><details class="bc-plus bc-pad"><summary>Sources</summary>'
      + K.map((k) => `<div class="bc-src"><b>${ui.esc(k.bien)}</b> : ${ui.esc(k.nature === 'acte' ? 'acte : ' : (k.nature || '') + ' : ')}${ui.esc(k.source || 'non renseignée')}${k.aConfirmer ? ' · à confirmer : ' + ui.esc(k.aConfirmer) : ''}${k.etat !== 'ok' ? ' · ' + ui.esc(k.texte || '') + (k.raison ? ' (' + ui.esc(k.raison) + ')' : '') : ''}</div>`).join('')
      + '<div class="bc-src">Prix lu sur l’acte (ou valeur d’entrée pour un logement personnel mis en location) ; part du terrain lue dans les comptes du cabinet (211), jamais amortie ; construction = compte 213 ; agencements et mobilier à part (2181, 2184).</div></details></div>';
    h += loyers(b.loyers, ui);
    // Amortissements par appartement (état 39 C, registre 39 C, cumul d'ouverture)
    const a = b.amortissements;
    h += `<div id="bc-amort"></div>` + ui.H('Amortissements par appartement', ''); // D108 (L8) : la règle passe dans « Comment c’est calculé » du bloc
    if (!a) h += '<div class="card pad"><div class="s">À vérifier : état 39 C non lu (registre illisible ou absent).</div></div>';
    else {
      const avant = a.ouverture ? `Amorti au ${ui.esc(ui.dateFr(a.ouverture))}` : null;
      // D102 (correction 10) : colonne « Cumul déduit » montrée seulement si au moins un appartement a son cumul ; sinon dite une fois
      const avecCumul = a.lignes.some((l) => typeof l.cumulDeduit === 'number');
      const cumulTd = (l) => (typeof l.cumulDeduit === 'number' ? ui.eur(l.cumulDeduit / 100) + (l.cumulComplet ? '' : ` <small>depuis ${ui.esc(l.cumulDepuis || '?')}</small>`) : '<span class="bc-av">pas encore disponible</span>');
      // D106 (B8) : en-têtes en mots simples
      h += '<div class="card bc-tab"><table class="bc-num"><thead><tr><th>Appartement</th><th>Mis en location le</th>' + (avant ? `<th>${avant}</th>` : '') + '<th>Amortissement de l’année</th><th>Déduit cette année</th><th>En report au 1er janvier</th><th>En report au 31 décembre</th>' + (avecCumul ? '<th>Cumul déduit</th>' : '') + '</tr></thead><tbody>'
        + a.lignes.map((l) => `<tr><td>${ui.esc(l.nom)}</td><td>${l.miseEnLocation ? ui.esc(ui.dateFr(l.miseEnLocation)) + (l.miseEnLocationAVerifier ? ' <span class="bc-av">à vérifier</span>' : '') : '<span class="bc-av">à fournir</span>'}</td>` + (avant ? `<td>${cel(ui, l.comptabiliseAvant)}</td>` : '') + `<td>${cel(ui, l.dotation)}</td><td>${cel(ui, l.deduite)}</td><td>${cel(ui, l.reportDebut)}</td><td>${cel(ui, l.reportFin)}</td>` + (avecCumul ? `<td>${cumulTd(l)}</td>` : '') + '</tr>').join('')
        + `<tr class="bc-tot"><td>Total</td><td></td>` + (avant ? '<td></td>' : '') + `<td>${cel(ui, a.total.dotation)}</td><td>${cel(ui, a.total.deduite)}</td><td>${cel(ui, a.total.reportDebut)}</td><td>${cel(ui, a.total.reportFin)}</td>${avecCumul ? '<td></td>' : ''}</tr></tbody></table>`
        // D102 (chiffre « à vérifier » de l'audit) : année signée, total reporté LU dans la liasse du cabinet et écart avec le registre (serveur)
        + (a.cabinet ? `<div class="s bc-pad">Liasse du cabinet : ${cel(ui, a.cabinet.reportFin)} reportés à la fin de l’année${typeof a.cabinet.ecart !== 'number' ? ' ; écart avec le registre : à vérifier (total du registre non lu)' : a.cabinet.ecart ? ` ; le registre en compte ${cel(ui, Math.abs(a.cabinet.ecart))} de ${a.cabinet.ecart > 0 ? 'plus' : 'moins'} (détail : comparaison avec le cabinet, en bas de page) ; la liasse déposée fait foi` : ' : égal au registre'}.</div>` : '')
        + `<div class="s bc-pad">Reste à amortir au 31/12 : ${cel(ui, a.resteAAmortir)} ; par appartement : voir le plan ci-dessous.${a.prorata ? ' Répartition par appartement des reports : au prorata des dotations, à confirmer.' : ''}${avecCumul ? '' : ' Cumul déduit par appartement : pas encore disponible.'}</div>`
        + `<details class="bc-plus bc-pad"><summary>${CALC}</summary><div class="bc-src">Les amortissements ne peuvent jamais créer de déficit : la part non déduite est reportée sur les années suivantes.</div></details></div>`;
    }
    // D97 (point 6) : plan d'amortissement par appartement, en PDF (tableau du cabinet, puis linéaire jusqu'à la fin)
    const PL = b.plans;
    // D109 (M5) : bloc replié par défaut (même dépliant que les autres, titre et sous-titre visibles) ; en-têtes « Fin d'amortissement … »
    h += `<details class="bc-plus bc-plan"><summary class="h"><span>Plan d’amortissement par appartement</span><small style="font-size:13px;font-weight:600;color:#4B5563">${PL && PL.au ? 'tableau du cabinet au ' + ui.esc(ui.dateFr(PL.au)) : ''}</small></summary>`;
    if (!PL || !PL.lignes.length) h += '<div class="card pad"><div class="s">À vérifier : tableau des amortissements du cabinet absent ou illisible dans les réglages.</div></div>';
    else h += '<div class="card bc-tab"><table><thead><tr><th>Appartement</th><th>Terrain (non amorti)</th><th>À amortir</th><th>Amorti au ' + ui.esc(ui.dateFr(PL.au)) + '</th><th>Reste au ' + ui.esc(ui.dateFr(PL.au)) + '</th><th>Fin d’amortissement du mobilier</th><th>Fin d’amortissement du bien</th><th>PDF</th></tr></thead><tbody>'
      + PL.lignes.map((l) => `<tr><td>${ui.esc(l.nom)}</td><td>${cel(ui, l.terrain)}</td><td>${cel(ui, l.valeur)}</td><td>${cel(ui, l.cumul)}</td><td>${cel(ui, l.vnc)}</td><td>${l.finMobilier || '—'}</td><td>${l.fin || '<span class="bc-av">à vérifier</span>'}</td>`
        + `<td><a class="bc-nt" href="${ui.esc(l.lien)}" download>Télécharger</a></td></tr>`).join('') // D106 (B11) : même bouton « Télécharger » que les pièces de l'année
      + `</tbody></table><div class="s bc-pad">Amorti et reste : lus sur le tableau du cabinet. Achats plus récents : pas encore dedans.${PL.erreurs.length ? ' À vérifier : ' + ui.esc(PL.erreurs.join(' ; ')) + '.' : ''}</div>`
      // D106 (B7) : la formule va dans « Comment c'est calculé »
      + `<details class="bc-plus bc-pad"><summary>${CALC}</summary><div class="bc-src">Reste + terrains = valeur nette du bilan. Années suivantes : annuité = valeur ÷ durée, 1re année au prorata des jours (360 par an).</div></details></div>`;
    h += '</details>';
    h += simulations(b, ui); // D96 (point 5) : micro-BIC ou réel, plus-value si on vend, CFE ; D106 (B1) : repliées par défaut
    return h + comparaison; // D106 (B6) : la comparaison avec le cabinet (lue à part) en fin de page
  }

  // D106 (B10) : deux libellés de dépliant seulement, dans toute la page : « Comment c'est calculé » et « Sources »
  const CALC = 'Comment c’est calculé';
  // D106 (B3) : étape « en cours » tant que l'année n'est pas finie (valeur lue dans le parcours du serveur, ETATS.enCours)
  const etatAffiche = (x) => (x === 'en cours' ? 'en cours jusqu’au 31/12' : x);
  /** D106 (B2) : le bouton de chaque étape (6 : aucun) ; 5 grisé tant que l'étape est bloquée. Étape 4 : « Voir le statut à vérifier »
   * seulement si elle est bloquée et que le statut lu n'est pas LMNP ; sinon la feuille de contrôle (relire et signer). */
  function boutonEtape(e, ui, S) {
    const b = (attrs, t, off) => `<button type="button" class="pill bc-bt"${off ? ' disabled' : ` ${attrs}`}>${ui.esc(t)}</button>`;
    if (e.id === 'papiers') return b('data-onglet="2"', 'Aller aux papiers');
    if (e.id === 'ecritures') return b('data-lien="/lmnp?o=chiffres"', 'Voir le registre');
    if (e.id === 'amortissements') return b('data-bc-aller="bc-amort"', 'Voir les amortissements');
    if (e.id === 'liasse') return e.etat === 'fait' ? '' : e.etat === 'bloqué' && S && S.statut !== 'LMNP' ? b('data-bc-aller="bc-statut"', 'Voir le statut à vérifier') : b('data-lien="/lmnp"', 'Ouvrir la feuille de contrôle');
    if (e.id === '2042cpro') return b('data-lien="/lmnp?o=impot"', 'Voir la 2042 C PRO', e.etat === 'bloqué');
    return '';
  }
  /** D107 (K1) : un seul bloc « Documents de l'année » (avant : « Préparer et éditer » et « Pièces de l'année ») : une ligne par document,
   * titre et sous-titre en mots simples, à droite les actions existantes : « Ouvrir » (page de Mon QG, document du cabinet) et
   * « Télécharger » (pièce produite par Mon QG). Aucun lien perdu : documents du parcours lus par le serveur (sinon les pages existantes),
   * documents du cabinet en tête (D74), pièces jointes au document de même id (liasse, amortissements, 2042), les autres à la suite.
   * docs = b.documents.docs (null = parcours pas encore lu) ; p = pièces de l'année avec cabinet (null = pas lues). Rien n'est calculé. */
  function documentsAnnee(ui, docs, p, an, ent = { id: 'lmnp' }, pages = true, photo = null) {
    const L = docs && docs.length ? docs.map((x) => ({ id: x.id || '', titre: x.titre, sous: x.detail, ouvrir: x.lien, modifier: x.modifier }))
      : pages ? liens(ent, an, photo).map(([t, s, l]) => ({ id: '', titre: t, sous: s, ouvrir: l, inactif: l === '' })) : []; // D132 (P10, B18) : page pas encore ouverte = « Ouvrir » inactif
    const lignes = ((p && p.cabinet) || []).map((x) => ({ id: '', titre: x.titre, sous: `${x.format} · du cabinet`, externe: x.lien || '' })).concat(L);
    const fichiers = []; // D109 (M6) : FEC, grand livre, balance et dossier complet regroupés dans « Fichiers pour le cabinet » (replié)
    const sansPiece = p && (p.aucune || !(p.liens || []).length);
    if (p && !sansPiece) for (const x of p.liens) {
      const P = PIECE[x.id] || [], id = LIE[x.id] || '';
      const d = id && lignes.find((l) => l.id === id && !l.telecharger);
      if (d) d.telecharger = x.lien;
      else (POUR_CABINET[x.id] ? fichiers : lignes).push({ id: '', titre: P[0] || x.titre, sous: [P[1], fmtPiece(x.format)].filter(Boolean).join(' · '), telecharger: x.lien });
    }
    const C = ui.COUL, e = ui.esc;
    const acts = (l) => (l.ouvrir ? `<button type="button" class="bc-nt" data-lien="${e(l.ouvrir)}">Ouvrir</button>` : l.inactif ? `<button type="button" class="bc-nt bc-off" disabled aria-disabled="true" title="${e(l.sous || '')}">Ouvrir</button>` : '')
      + (l.externe ? `<a class="bc-nt" href="${e(l.externe)}" target="_blank" rel="noopener">Ouvrir</a>` : '')
      + (l.telecharger ? `<a class="bc-nt" href="${e(l.telecharger)}" download>Télécharger</a>` : '');
    const mod = L.filter((x) => x.modifier);
    const ligne = (l) => { const a = acts(l); return `<div class="row bc-doc"><span class="ti" style="background:${C.bleu[0]};color:${C.bleu[1]}">${ui.ic('doc')}</span><div><div class="t">${e(l.titre)}</div><div class="s">${e(l.sous || '')}</div></div>${a ? `<span class="bc-acts">${a}</span>` : ''}</div>`; };
    return ui.H('Documents de l’année', e((p && p.texte) || '')) + '<div class="card">'
      + lignes.map(ligne).join('')
      + (fichiers.length ? `<details class="bc-plus bc-pad bc-fichiers"><summary>Fichiers pour le cabinet</summary>${fichiers.map(ligne).join('')}</details>` : '')
      + (sansPiece ? '<div class="mt"><div class="s">Aucun mois fini : pas encore de pièce à télécharger.</div></div>' : '')
      + (mod.length ? `<details class="bc-plus bc-pad"><summary>Sources</summary>${mod.map((x) => `<div class="bc-src">${e(x.titre)} : ${e(x.modifier)}</div>`).join('')}</details>` : '') + '</div>';
  }
  /** D106 (B9) : loyers du registre contre relevés des plateformes ; rien de déposé = une phrase et un bouton, sans colonnes vides. */
  function loyers(L, ui) {
    let h = ui.H('Loyers notés et relevés des plateformes', L && L.ecarts ? `${L.ecarts} écart${L.ecarts > 1 ? 's' : ''}` : '');
    if (!L) return h + '<div class="card pad"><div class="s">À vérifier : registre non lu.</div></div>';
    if (!L.lignes.length) return h + '<div class="card pad"><div class="s">Aucun loyer de plateforme de location dans le registre de l’année.</div></div>';
    const nv = L.lignes.filter((l) => l.etat === 'non vérifié');
    const raisons = [...new Set(nv.map((l) => l.raison).filter(Boolean))];
    const calc = `<details class="bc-plus bc-pad"><summary>${CALC}</summary><div class="bc-src">Historique annuel des versements de la plateforme, relu dans le dossier de l’appartement ; comparaison au centime.</div>${raisons.map((r) => `<div class="bc-src">${ui.esc(r)}</div>`).join('')}</details>`;
    if (nv.length === L.lignes.length) {
      // phrase vraie seulement si aucun relevé n'est rangé (raison lue sur chaque ligne) ; sinon « pas encore lus »
      const rien = nv.every((l) => /pas encore rangé/.test(String(l.raison || '')));
      return h + `<div class="card bc-tab"><div class="bc-pad bc-l2"><div class="s">${rien ? 'Aucun relevé de plateforme déposé' : 'Relevés des plateformes pas encore lus'} : comparaison impossible pour l’instant.</div><button type="button" class="pill bc-bt" data-action="deposer">${ui.ic('up', 14)}Déposer un relevé</button></div>`
        + '<table class="bc-num"><thead><tr><th>Appartement</th><th>Plateforme</th><th>Loyers notés, après commissions</th></tr></thead><tbody>'
        + L.lignes.map((l) => `<tr><td>${ui.esc(l.bien)}</td><td>${ui.esc(l.plateforme)}</td><td>${ui.eur(l.registre / 100)}</td></tr>`).join('') + `</tbody></table>${calc}</div>`;
    }
    return h + '<div class="card bc-tab"><table><thead><tr><th>Appartement</th><th>Plateforme</th><th>Loyers notés, après commissions</th><th>Relevé de la plateforme</th><th>Écart</th></tr></thead><tbody>'
      + L.lignes.map((l) => `<tr><td>${ui.esc(l.bien)}</td><td>${ui.esc(l.plateforme)}</td><td>${ui.eur(l.registre / 100)}</td>`
        + (l.etat === 'non vérifié' ? '<td><span class="bc-av">pas encore lu</span></td><td></td>'
          : `<td>${ui.eur(l.recapitulatif / 100)}</td><td class="${l.etat === 'ecart' ? 'bc-rouge' : 'bc-ok'}">${l.etat === 'ecart' ? ui.eur(l.ecart / 100) : '0 €'}</td>`) + '</tr>').join('')
      + `</tbody></table>${nv.length ? '<div class="s bc-pad">Pour comparer : déposer l’historique annuel des versements de chaque plateforme dans le dossier de l’appartement.</div>' : ''}${calc}</div>`;
  }
  if (typeof document !== 'undefined') document.addEventListener('click', (ev) => { // D106 (B2) : « Voir les amortissements », « Voir le statut »
    const t = /** @type {HTMLElement} */ (ev.target), a = t && t.closest ? t.closest('[data-bc-aller]') : null; if (!a) return;
    const el = document.getElementById(a.getAttribute('data-bc-aller') || ''); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // D96 (point 5, Franck 13/12/2026) : simulations lues par le serveur (api/_simulations.js) ; la plus-value se calcule à la saisie
  // avec public/compta-simul.js (seule fonction du calcul). Rien n'est enregistré ; donnée absente = « à saisir » ou « à vérifier ».
  const pct = (x) => `${String(Math.round(x * 1000) / 10).replace('.', ',')} %`;
  function simulations(b, ui) {
    const S = b.simulations;
    // D106 (B1) : simulations repliées par défaut, en dernier (une section qui s'ouvre, comme dans Résultats)
    const pli = (corps) => `<details class="card cf-sec bc-simus"><summary><span class="t">Simulations</span><span class="s">micro ou réel, vente, CFE · rien n’est enregistré</span></summary><div class="cf-corps pad">${corps}</div></details>`;
    if (!S) return pli('<div class="s">À vérifier : registre non lu.</div>');
    let h = '';
    const M = S.micro;
    h += '<div class="card pad"><div class="t">Micro-BIC ou réel</div>';
    if (!M) h += '<div class="s">À vérifier : recettes non lues.</div>';
    else if (M.erreur) h += `<div class="s">${ui.esc(M.erreur)}</div>`;
    else {
      h += `<div class="mt"><div class="s">Recettes ${ui.esc(M.an)}</div><div class="amt">${cel(ui, M.recettes)}</div></div>`
        + `<div class="mt"><div class="s">Imposable au réel (amortissements compris)</div><div class="amt">${cel(ui, M.imposableReel)}</div></div>`;
      if (M.possible) h += `<div class="mt"><div class="s">Imposable au micro-BIC</div><div class="amt">${cel(ui, M.imposableMicro)}</div></div>`;
      else h += `<div class="s" style="margin-top:6px"><span class="tagr">Micro impossible</span> ${ui.esc(M.raison || '')}</div>`
        + (M.siClasses && M.siClasses.possible ? `<div class="mt"><div class="s">Hypothèse : logements de tourisme classés, imposable au micro</div><div class="amt">${cel(ui, M.siClasses.imposable)}</div></div>` : '')
        + '<div class="s">Le réel s’applique donc. (Un loueur déjà au micro n’en sort qu’après 2 ans de dépassement.)</div>';
      if (M.meilleur) h += `<div class="s" style="margin-top:6px"><span class="${M.meilleur === 'réel' ? 'tagg' : 'tago'}">Le ${ui.esc(M.meilleur)} est plus avantageux</span></div>`;
      const P = M.perdus || {};
      if (P.ard || P.deficits) h += `<div class="s">Passer au micro fait perdre : amortissements reportés ${cel(ui, P.ard)}, déficits reportables ${cel(ui, P.deficits)}.</div>`;
      // D106 (B10) : règle et points à vérifier sous un seul « Comment c'est calculé »
      h += `<details class="bc-plus"><summary>${CALC}</summary><div class="bc-src">${ui.esc(M.regle || '')} ; plafond ${ui.esc(ui.eur(M.plafond))} (${ui.esc(ui.eur(M.plafondNonClasse))} tourisme non classé)</div>${(M.aVerifier || []).length ? `<div class="bc-src">À vérifier : ${M.aVerifier.map(ui.esc).join(' ; ')}</div>` : ''}</details>`; // D103 tour 3 : articles repliés
    }
    h += '</div>';
    const D = S.plusValue;
    h += '<div class="card pad" style="margin-top:10px"><details class="bc-plus bc-sim"><summary><b>Simuler une vente</b> <span class="s">plus-value si tu vends un appartement</span></summary>'; // D103 tour 3 : formulaire replié
    if (!D || !(D.biens || []).length) h += '<div class="s">À vérifier : appartements non lus.</div>';
    else {
      const cle = `lmnp|${b.an}`;
      // action 53 : forfaits envoyés par l'API (config/fiscalite.json › plusValueImmo) ; absents = phrase sans chiffre
      const R = (D.regles && D.regles.particuliers) || {}, pct = (t) => (Number.isFinite(t) ? ` ${String(Math.round(t * 1e6) / 1e4).replace('.', ',')} %` : '');
      h += `<form class="sim" data-simul="${ui.esc(cle)}"><label class="s">Appartement <select name="bien">${D.biens.map((x, i) => `<option value="${i}">${ui.esc(x.bien)}</option>`).join('')}</select></label>`
        + '<label class="s">Prix de vente (€) <input name="prix" inputmode="decimal" required></label>'
        + '<label class="s">Date de vente <input name="vente" type="date" required></label>'
        + '<label class="s">Date d’achat (acte) <input name="achat" type="date"></label>'
        + '<label class="s">Prix d’achat (€) <input name="prixAchat" inputmode="decimal" placeholder="vide = prix lu sur l’acte"></label>'
        + '<label class="s">Frais d’achat réels (€, sinon forfait' + pct(R.forfaitFraisAchat) + ') <input name="frais" inputmode="decimal"></label>'
        + '<label class="s">Travaux non déduits (€, sinon forfait' + pct(R.forfaitTravaux) + (Number.isFinite(R.forfaitTravauxApresAns) ? ` après ${R.forfaitTravauxApresAns} ans` : '') + ') <input name="travaux" inputmode="decimal"></label>'
        + '<label class="s">Amortissements déduits du logement seul (€) <input name="deduits" inputmode="decimal" placeholder="vide = cumul lu, mobilier compris"></label>'
        + '<button type="submit" class="btn">Simuler</button></form>'
        + `<div data-simul-res="${ui.esc(cle)}"></div>`
        + `<details class="bc-plus"><summary>${CALC}</summary><div class="bc-src">Statut de l’année : ${ui.esc(D.statut || 'à vérifier')}. LMNP : régime des particuliers, prix d’achat moins les amortissements déduits (CGI 150 VB III). LMP : plus-value professionnelle, exonération possible (CGI 151 septies). Les deux sont montrés tant que le statut n’est pas confirmé par le cabinet.</div></details>`;
    }
    h += '</details></div>';
    const C = S.cfe;
    h += '<div class="card pad" style="margin-top:10px"><b>CFE</b>';
    if (!C) h += '<div class="s">À vérifier : registre non lu.</div>';
    else {
      h += C.total != null ? `<div class="mt"><div class="s">CFE ${ui.esc(C.an)} payée (registre)</div><div class="amt">${cel(ui, C.total)}</div></div>` + C.lignes.map((l) => `<div class="s">${ui.esc(l.bien)} · ${ui.esc(ui.dateFr(l.date))} · ${ui.esc(l.objet)}</div>`).join('')
        : `<div class="s">Avis de CFE ${ui.esc(C.an)} pas encore au registre.</div>`;
      if (C.controle) h += `<div class="s">${ui.esc(C.controle.texte)}</div>`;
      h += '<details class="bc-plus"><summary>Comment c’est calculé</summary><div class="bc-src">Montant lu sur l’avis (la base dépend de la commune), jamais calculé ; CGI art. 1647 D.</div></details>';
    }
    return pli(h + '</div>');
  }
  /** Résultat de la simulation de plus-value (pur, testé) : d = biens[i] de departPlusValue, f = saisie, R = règles. */
  function resultatPV(D, i, f, ui) {
    const S = racine.ComptaSimul, x = D.biens[i]; if (!S || !x) return '';
    const cts = (v) => { const n = Number(String(v || '').replace(/\s/g, '').replace(',', '.')); return String(v || '').trim() && isFinite(n) ? Math.round(n * 100) : null; };
    // relecture D96 (G2, G3) : le mobilier ne baisse pas le prix (150 VB III) mais le cumul lu ne le sépare pas : sans saisie, le résultat
    // est un maximum, dit « au plus » ; cumul partiel sans saisie = « à saisir », jamais un total calculé dessus
    const tape = cts(f.deduits), cumul = tape != null ? tape : x.cumulComplet ? x.cumulDeduit : null, auPlus = tape == null && cumul != null;
    const e = { prixVente: cts(f.prix), dateVente: f.vente, prixAchat: cts(f.prixAchat) ?? x.prixAchat, dateAchat: f.achat, cumulDeduit: cumul, fraisAchat: cts(f.frais), travaux: cts(f.travaux) };
    const RP = D.regles && D.regles.particuliers, RL = D.regles && D.regles.lmp;
    let h = `<div class="s" style="margin-top:8px"><b>${ui.esc(x.bien)}</b> · prix d’achat ${x.prixAchat != null ? 'lu sur ' + ui.esc(x.sourcePrix || 'l’acte') : ui.esc(x.raisonPrix || 'à saisir')}</div>`;
    const r = RP ? S.plusValueParticulier(e, RP) : { manque: ['règles absentes'] };
    h += '<div class="s" style="margin-top:6px;font-weight:600">Si LMNP (particuliers)</div>';
    if (r.manque) h += `<div class="s"><span class="bc-av">À saisir ou à vérifier :</span> ${ui.esc(r.manque.join(', '))}${tape == null && !x.cumulComplet ? ` (cumul lu partiel${x.cumulDepuis ? ' depuis ' + ui.esc(x.cumulDepuis) : ''} : taper les amortissements déduits du logement)` : ''}</div>`;
    else {
      const ln = (lib, v) => `<div class="mt"><div class="s">${lib}</div><div class="amt">${v}</div></div>`;
      h += ln('Prix d’achat corrigé', `${cel(ui, r.prixCorrige)}`) + `<div class="s">= prix d’achat ${cel(ui, e.prixAchat)} − amortissements déduits ${cel(ui, r.cumulDeduit)}${tape != null ? ' (tapés)' : ` (cumul au 31/12/${ui.esc(D.an)}, mobilier compris)`} + frais ${cel(ui, r.fraisAchat.montant)}${r.fraisAchat.forfait ? ' (forfait)' : ''} + travaux ${cel(ui, r.travaux.montant)}${r.travaux.forfait ? ' (forfait)' : ''}</div>`
        + ln('Plus-value brute', cel(ui, r.brute))
        + `<div class="s" style="margin:4px 0">Détention ${r.ans} ans : abattement ${pct(r.abattementIR)} sur l’impôt, ${pct(r.abattementPS)} sur les prélèvements</div>`
        + ln(`Impôt ${pct(RP.tauxIR)}`, cel(ui, r.impotIR)) + ln(`Prélèvements sociaux ${pct(RP.tauxPS)}`, cel(ui, r.prelevements))
        + (r.surtaxe ? ln('Taxe sur les fortes plus-values (CGI 1609 nonies G)', cel(ui, r.surtaxe)) : '')
        + ln(`<b>Total à payer${auPlus ? ' (au plus)' : ''}</b>`, `<b>${cel(ui, r.total)}</b>`)
        + (auPlus ? '<div class="s"><span class="bc-av">Au plus :</span> les amortissements du mobilier ne baissent pas le prix d’achat, mais le cumul lu les compte. Taper la part du logement seul pour le chiffre exact.</div>' : '');
    }
    const l = RL ? S.exonerationLMP({ debutActivite: D.debutActivite, dateVente: e.dateVente, recettes: D.recettesAnnee }, RL) : { manque: ['règles absentes'] };
    h += '<div class="s" style="margin-top:8px;font-weight:600">Si LMP (professionnel)</div>'
      + (l.manque ? `<div class="s"><span class="bc-av">À vérifier :</span> ${ui.esc(l.manque.join(', '))}</div>` : `<div class="s">${ui.esc(l.texte)}, sur les recettes ${ui.esc(D.an)}</div>`)
      + '<div class="s"><span class="bc-av">À vérifier :</span> la loi prend la moyenne des recettes des 2 années avant la vente ; base imposable (prix − valeur nette comptable) calculée par le cabinet, valeur nette par appartement non tenue.</div>';
    return h;
  }
  if (typeof document !== 'undefined') document.addEventListener('submit', (ev) => {
    const fo = /** @type {HTMLFormElement} */ (ev.target); if (!fo || !fo.matches || !fo.matches('form[data-simul]')) return;
    ev.preventDefault();
    const cle = fo.getAttribute('data-simul') || '', b = etats[cle], D = b && b.simulations && b.simulations.plusValue;
    const out = document.querySelector(`[data-simul-res="${cle}"]`); if (!out || !D) return;
    const v = (n) => /** @type {HTMLInputElement} */ (fo.elements.namedItem(n)).value;
    out.innerHTML = resultatPV(D, Number(v('bien')), { prix: v('prix'), vente: v('vente'), achat: v('achat'), prixAchat: v('prixAchat'), frais: v('frais'), travaux: v('travaux'), deduits: v('deduits') }, racine.ComptaUI);
  });

  // D66 : pièces comptables produites par Mon QG (FEC, grand livre, balance, liasse, amortissements, 2042 C PRO, dossier) et
  // comparaison avec les documents du cabinet (lue à part : /api/compta-etat?vue=piece&doc=comparaison). Rien n'est calculé ici.
  const comps = {}; // comparaison lue par entité et année
  const NOMS = { fec: 'FEC', grandlivre: 'Grand livre', liasse: 'Liasse', d2042: '2042 C PRO' };
  // Relecture du lot D66 (G1) : unité de chaque source : FEC, grand livre et liasse en CENTIMES (la liasse passe par recouperPlaquette,
  // qui convertit les euros de la config) ; 2042 C PRO en EUROS (cases arrondies à l'euro, comme la déclaration).
  const ENCENTIMES = { fec: true, grandlivre: true, liasse: true, d2042: false };
  const fermes = {}; // clé entité|année → année close ou signée (relecture D108)
  const ETAT = { explique: '', non_compare: '<span class="bc-av">non comparé</span> ' };
  /** Bloc « Pièces de l'année » et « Comparaison avec le cabinet » (pur, testé). p = b.pieces ; c = comparaison lue (null = en cours). */
  function piecesHtml(p, c, ui) {
    if (!p) return '';
    const h = piecesListe(p, ui);
    return p.aucune || !(p.liens || []).length ? h : h + comparaisonHtml(c, ui);
  }
  // D106 (B5) puis D107 (K1) : noms des pièces en mots simples [titre, sous-titre] (« tableur » au lieu de « CSV ») ; LIE = document du parcours
  // (id de api/_compta_bilan.js › documentsBilan) sur la ligne duquel la pièce se télécharge (même document, une seule ligne)
  const PIECE = { fec: ['Fichier des écritures pour l’administration (FEC)', ''], grandlivre: ['Grand livre', 'Écritures classées par compte'], balance: ['Balance des comptes', 'Total de chaque compte'],
    liasse: ['Liasse fiscale (2031 et 2033)', ''], amortissements: ['Amortissements par appartement', ''], 2042: ['Déclaration 2042 C PRO', ''], dossier: ['Dossier complet de l’année', ''] };
  const LIE = { liasse: 'liasse', amortissements: 'amortissements', 2042: 'd2042' };
  const POUR_CABINET = { fec: 1, grandlivre: 1, balance: 1, dossier: 1 }; // D109 (M6) : fichiers techniques, sous-bloc replié « Fichiers pour le cabinet »
  const FORMAT_PIECE = { CSV: 'tableur', 'texte tabulé': '', texte: '' };
  const fmtPiece = (f) => (f in FORMAT_PIECE ? FORMAT_PIECE[f] : f);
  /** Pièces seules (pur, testé ; même bloc « Documents de l'année », D107) : pièces et documents du cabinet, sans les pages du parcours. */
  function piecesListe(p, ui) {
    if (!p) return '';
    return documentsAnnee(ui, null, p, '', { id: '' }, false);
  }
  /** Comparaison avec le cabinet (pur) : c = comparaison lue, null = en cours (D106, B6 : message court, bloc en fin de page). */
  // Relecture D108 : année close ou signée = pas de bouton de dépôt (comme « Ajouter un papier », public/compta.js)
  function comparaisonHtml(c, ui, ferme = false) {
    let h = ui.H('Comparaison avec le cabinet', '');
    if (!c) return h + '<div class="card pad"><div class="s">Comparaison en cours, quelques secondes.</div></div>';
    if (c.erreur) return h + `<div class="card pad"><div class="s">À vérifier : comparaison pas faite.</div><details class="bc-plus"><summary>${CALC}</summary><div class="bc-src">${ui.esc(c.erreur)}</div></details></div>`;
    const cp = c.comparaison || {};
    const puces = [];
    if ((c.erreurs || []).length) puces.push(`${c.erreurs.length} ligne${c.erreurs.length > 1 ? 's' : ''} du registre sans compte : corriger le registre`);
    for (const k of ['fec', 'grandlivre', 'liasse', 'd2042']) {
      const x = cp[k]; if (!x) continue;
      const r = x.resume || {}, parts = [r.egaux ? `${r.egaux} égaux` : '', r.expliques ? `${r.expliques} expliqués` : '', r.aExpliquer ? `${r.aExpliquer} à expliquer` : '', r.nonCompares ? `${r.nonCompares} non comparés` : ''].filter(Boolean);
      if (x.sansDocument) { puces.push(`${NOMS[k]} : pas de document du cabinet`); continue; }
      const t = `${NOMS[k]} : ${parts.join(', ') || 'rien à comparer'}`;
      // C2 : 10 mots au plus ; sinon l'essentiel (à expliquer) visible, le compte complet replié
      puces.push(ui.mots(t) <= 10 ? t : { texte: `${NOMS[k]} : ${r.aExpliquer ? `${r.aExpliquer} à expliquer` : 'aucun écart à expliquer'}`, detail: parts.join(', ') + (r.nonCompares ? ' (non comparés : comptes non tenus par le registre)' : '') });
    }
    // D108 (L7) : les 2 lignes qui demandent un geste ont leur bouton (hors puces, qui restent à 10 mots au plus) : réglages (même lien
    // que « Réglages » du menu, public/compta.js) et dépôt (même action que « Ajouter un papier » en haut de page)
    const gestes = [];
    if (c.fec && !c.fec.conforme) gestes.push(['Fichier des écritures : ajoute ton numéro SIREN (identifiant de l’activité) dans les réglages', '<a class="pill bc-bt" href="/reglages-compta">Réglages</a>']);
    // D103 (note de forme) : tous sans document du cabinet = une seule phrase
    const sans = puces.filter((x) => typeof x === 'string' && / : pas de document du cabinet$/.test(x));
    if (sans.length >= 2 && sans.length === Object.keys(cp).filter((k) => cp[k]).length) { const autres = puces.filter((x) => !sans.includes(x)); puces.length = 0; puces.push(...autres); gestes.unshift(['Aucun document du cabinet pour cette année : comparaison quand il les remettra', ferme ? '' : `<button type="button" class="pill bc-bt" data-action="deposer">${ui.ic('up', 14)}Déposer un document</button>`]); }
    h += '<div class="card pad">' + ui.puces(puces) + gestes.map(([t, b]) => `<div class="bc-geste"><span class="s">${ui.esc(t)}</span>${b}</div>`).join('');
    const det = [];
    for (const k of ['fec', 'grandlivre', 'liasse', 'd2042']) {
      const x = cp[k]; if (!x || x.sansDocument) continue;
      const L = (x.lignes || []).filter((l) => l.etat !== 'egal');
      if (!L.length) continue;
      const m = (v) => (ENCENTIMES[k] ? cel(ui, v) : typeof v === 'number' && isFinite(v) ? ui.eur(v) : '<span class="bc-av">à vérifier</span>');
      det.push(`<div class="s"><b>${NOMS[k]}</b>${x.document ? ` (${ui.esc(x.document)})` : ''}</div><table><thead><tr><th>${k === 'fec' || k === 'grandlivre' ? 'Compte' : 'Case'}</th><th>Mon QG</th><th>Cabinet</th><th>Écart</th><th>Explication</th></tr></thead><tbody>`
        + L.map((l) => `<tr><td>${ui.esc(l.compte || l.case)}${l.lib ? ` ${ui.esc(l.lib)}` : ''}</td><td>${m(l.nous)}</td><td>${m(l.cabinet ?? l.declare)}</td><td class="${l.etat in ETAT ? '' : 'bc-rouge'}">${m(l.ecart)}</td><td>${l.etat in ETAT ? ETAT[l.etat] + ui.esc(l.raison || '') : '<span class="bc-av">à expliquer</span>'}</td></tr>`).join('') + '</tbody></table>');
    }
    const notes = [...(c.erreurs || []), ...(c.points || []), ...(c.fec && c.fec.manque ? [c.fec.manque] : []), ...(c.sourcesNonLues || [])];
    if (det.length || notes.length) h += `<details class="bc-plus"><summary>Sources</summary><div class="bc-tab">${det.join('')}</div>${notes.map((x) => `<div class="s">${ui.esc(x)}</div>`).join('')}</details>`;
    return h + '</div>';
  }
  /** Lecture de la comparaison (navigateur seulement), une fois par entité et année ; la zone se redessine seule. */
  function chargerComparaison(cle, url, ui) {
    if (typeof document === 'undefined' || typeof fetch === 'undefined' || comps[cle]) return;
    comps[cle] = { _enCours: true };
    (async () => {
      try { const r = await fetch(url, { credentials: 'same-origin' }); const j = await r.json().catch(() => null); comps[cle] = r.ok && j ? j : { erreur: (j && j.erreur) || `Erreur ${r.status}` }; }
      catch { comps[cle] = { erreur: 'réseau indisponible' }; }
      const el = document.querySelector(`[data-comparaison="${cle}"]`);
      if (el) el.innerHTML = comparaisonHtml(comps[cle], ui, fermes[cle]); // D106 (B6) : seule la comparaison, en fin de page, se redessine
      if (comps[cle].erreur) setTimeout(() => { delete comps[cle]; }, 0);
    })();
  }

  /** Lecture du parcours (navigateur seulement) : copie datée d'abord, puis lecture en direct ; la zone se redessine seule. */
  function charger(cle, s, an, ui, rendre = parcours) { // D114 : rendre = parcoursSociete pour une société à l'IS
    if (typeof document === 'undefined' || typeof fetch === 'undefined' || etats[cle]) return;
    lancer[cle] = (force) => lireParcours(cle, s, an, ui, rendre, force);
    lancer[cle](false);
  }
  /** Lot 49-2 : force = « Réessayer » : copie et lecture en direct ensemble, sans attendre les anciennes, qui ne sont pas coupées. */
  async function lireParcours(cle, s, an, ui, rendre, force) {
    const moi = essais[cle] = (essais[cle] || 0) + 1, options = /** @type {RequestInit} */ ({ credentials: 'same-origin', ...(force ? { cache: 'no-store' } : {}) });
    const base = `/api/compta-etat?s=${encodeURIComponent(s)}&vue=comptable${an ? '&an=' + encodeURIComponent(an) : ''}`;
    etats[cle] = { _enCours: true }; delete echecs[cle];
    const dessiner = () => { const el = document.querySelector(`[data-bilan="${cle}"]`); if (el) el.innerHTML = rendre(avecPapiers(etats[cle], cle), ui, an); if (racine.ComptaGuetter) racine.ComptaGuetter(); };
    const copie = async () => {
      const rc = await fetch(base + '&copie=1', options);
      const jc = rc.ok ? await rc.json().catch(() => null) : null;
      if (jc && !jc.copieAbsente && Array.isArray(jc.etapes) && !(etats[cle] && etats[cle].etapes)) { etats[cle] = { ...jc, _enCours: !echecs[cle], ...(echecs[cle] ? { _echec: echecs[cle] } : {}) }; dessiner(); } // copie arrivée après l'échec du dernier essai : sa date est dite
    };
    const ratee = (/** @type {string} */ m) => {
      if (moi !== essais[cle] || affiches[cle]) return; // un essai plus récent tourne, ou une lecture bonne est à l'écran
      echecs[cle] = m;
      if (etats[cle] && etats[cle].etapes) etats[cle] = { ...etats[cle], _enCours: false, _echec: m };
      else { etats[cle] = { erreur: m }; setTimeout(() => { if (etats[cle] && etats[cle].erreur) delete etats[cle]; }, 0); } // réessayé à la prochaine ouverture
      dessiner();
    };
    const lue = copie().catch(() => { /* la lecture en direct suit */ });
    if (!force) await lue;
    try {
      const r = await fetch(base, options);
      if (r.status === 401 && racine.ComptaSessionFinie) { racine.ComptaSessionFinie(); return; }
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || !Array.isArray(j.etapes)) ratee((j && (j.erreur || j.message)) || `Erreur ${r.status}`);
      else if ((affiches[cle] || 0) <= moi) { affiches[cle] = moi; etats[cle] = j; delete echecs[cle]; dessiner(); }
    } catch { ratee('réseau indisponible'); }
  }
  /** Lot 49-2 : parcours à l'écran sans rien à montrer, pour la limite d'attente de compta.js : [clé, en échec ?]. */
  const aLEcran = () => [...document.querySelectorAll('[data-bilan]')].map((x) => String(/** @type {HTMLElement} */ (x).dataset.bilan)).filter((c) => lancer[c] && !(etats[c] && etats[c].etapes));
  const parcoursAttente = {
    manques: () => aLEcran().map((c) => [`parcours|${c}`, !!echecs[c]]),
    relancer: () => { for (const c of aLEcran()) lancer[c](true); },
    oublier: () => { for (const x of [etats, affiches, echecs, etatsPage]) for (const c of Object.keys(x)) delete x[c]; } // reconnexion : tout est relu
  };

  /** Pages existantes par entité : [titre, sous-titre, adresse]. Sociétés : page /<id> (societe.html). D107 (K1) : mots simples. */
  // D128 (P6, B12, B3) : perso : « Documents de l'année » propre à l'année affichée. Années écrites seulement si elles sont lues
  // (d._photo.anneeCloturee et anneeEstimee : années que la page /perso montre elle-même, etatPerso) ; année close : ni « en préparation »
  // ni feuille « à recopier » ; sa déclaration seulement si /perso la montre (dernière année close).
  function liensPerso(an, p, planb) {
    const ac = p && Number(p.anneeCloturee), ae = p && Number(p.anneeEstimee), A = Number(an), close = !!(p && p.close);
    const clo = ac ? [`Déclaration et avis ${ac}`, 'Déclaration déposée et avis d’impôt', '/perso?o=cloture'] : ['Dernière déclaration et avis', 'Déclaration déposée et avis d’impôt', '/perso?o=cloture'];
    const fin = ['Mode d’emploi sans l’appli', 'Cases et pièces en un fichier', planb];
    if (close) return [...(ac === A ? [clo] : []), fin];
    return [
      [`Feuille de contrôle ${A}`, `après le 31/12/${A}`, ''], // D130 (P8) puis D131 (P9, B16) : rien à signer ni à recopier tant que l'année est en cours
      // D127 (P5, B, relecture) : la page /perso choisit seule ses années : aucune année tirée de l'année affichée ici
      [ae ? `Déclaration ${ae} en préparation` : 'Déclaration en préparation', ae ? `Revenus ${ae}, pas encore déclarés` : 'Revenus de l’année en cours, pas encore déclarés', '/perso?o=encours'],
      clo, fin
    ];
  }
  function liens(ent, an, p) {
    const id = encodeURIComponent(ent.id), a = encodeURIComponent(an), planb = `/api/home?op=planb&decl=${id}&an=${a}`;
    if (ent.id === 'lmnp') return [
      ['Feuille de contrôle et « Je signe »', 'Cases à recopier sur impots.gouv avec leur pièce', '/lmnp'],
      ['Déclaration pré-remplie', 'Liasse fiscale et déclaration 2042 C PRO', '/lmnp?o=declaration'], // D107 (K1) : sans numéros de formulaires
      ['Calcul de l’impôt', 'Impôt estimé avec ta tranche', '/lmnp?o=impot'],
      ['Registre des recettes et dépenses', 'Loyers, dépenses, achats à amortir', '/lmnp?o=chiffres'],
      ['Mode d’emploi sans l’appli', 'Cases et pièces en un fichier', planb]
    ];
    if (ent.id === 'perso') return liensPerso(an, p, planb);
    return [
      ['Feuille de contrôle et « Je signe »', 'Cases à recopier avec leur pièce', `/societe.html?s=${id}`],
      ['Déclaration et liasse', 'Préparation et édition', `/societe.html?s=${id}&o=declaration`],
      ['Année clôturée', 'Comptes et bilan de l’année passée', `/societe.html?s=${id}&o=cloture`],
      ['Année en cours', 'Écritures à clôturer', `/societe.html?s=${id}&o=encours`],
      ['Mode d’emploi sans l’appli', 'Cases et pièces en un fichier', planb]
    ];
  }

  /**
   * DC43 (Franck, 09/12/2026 22 h 05 : « développer un peu comme un résumé avec les infos chiffrées importantes ») : résumé du bilan d'une
   * année close, cases LUES de la liasse corrigée (api/_compta_etat.js › fiscalDefinitif), jamais recalculées ; case absente = « à vérifier ».
   */
  function resume(ui, FD, an, moteur) {
    const CP = FD.comptable || {}, L = Array.isArray(CP.lignes) ? CP.lignes : [];
    const sg = (c) => (typeof c === 'number' && isFinite(c) ? `${c > 0 ? '+' : c < 0 ? '−' : ''}${ui.eur(Math.abs(c) / 100)}` : '<span class="bc-av">à vérifier</span>');
    const out = (c) => (typeof c === 'number' && isFinite(c) ? `${c > 0 ? '−' : ''}${ui.eur(Math.abs(c) / 100)}` : '<span class="bc-av">à vérifier</span>');
    const ln = (lib, val, cls) => `<div class="mt${cls ? ' ' + cls : ''}"><div class="s">${lib}</div><div class="amt">${val}</div></div>`;
    const cas = (k) => (L.find((l) => l.case === k) || {}).montant;
    const D = FD.deficits;
    let h = ui.H(`Résumé du bilan ${ui.esc(an)}`, 'liasse corrigée du cabinet') + '<div class="card pad bc-resume">';
    h += '<div class="s" style="font-weight:600;margin-bottom:2px">Compte de résultat</div>'
      + ln('Loyers et produits', `<span style="color:#2E9E62">${sg(cas('218'))}</span>`)
      + ln('Charges', out(cas('242'))) + ln('Impôts et taxes', out(cas('244'))) + ln('Intérêts d’emprunt', out(cas('294'))) + ln('Amortissements de l’année', out(cas('254')))
      + ln('<b>Résultat comptable</b>', `<b>${sg(CP.resultat)}</b>`, 'bc-tot');
    h += '<div class="s" style="font-weight:600;margin:12px 0 2px">Passage au résultat fiscal</div>'
      + ln('Réintégration des amortissements (art. 39 C)', sg(FD.reintegration))
      + ln('<b>Résultat fiscal</b>', `<b>${sg(FD.resultat)}</b>`, 'bc-tot')
      + ln('Amortissements reportés, total', typeof FD.amortReportesCumul === 'number' ? ui.eur(FD.amortReportesCumul / 100) : '<span class="bc-av">à vérifier</span>')
      + ln(`Déficits reportables${D && Array.isArray(D.parAnnee) ? ` (${D.parAnnee.map((x) => `${ui.esc(x.an)} : ${typeof x.montant === 'number' ? ui.eur(x.montant / 100) : 'à vérifier'}`).join(' · ')})` : ''}`, D && typeof D.total === 'number' ? ui.eur(D.total / 100) : '<span class="bc-av">à vérifier</span>')
      + ln(`<b>Impôt sur la location meublée</b>${FD.impot ? '<br><span style="font-size:13px">résultat fiscal nul et case 5NA déclarée à 0 : rien d’imposé</span>' : ''}`, FD.impot ? `<b>${ui.eur(FD.impot.montant / 100)}</b>` : '<span class="bc-av">à vérifier</span>');
    const ec = moteur == null ? null : moteur - FD.resultat;
    const src = [FD.source, CP.source, FD.amortCumulSource, D && D.source, FD.impot && FD.impot.source].filter(Boolean);
    h += `<details class="cf-det" style="margin-top:8px"><summary class="s">Sources</summary>`
      + (ec ? `<div class="s bc-rouge">Calcul de Mon QG (registre) : ${eurC(ui, moteur)}, écart ${eurC(ui, ec)} ; la liasse corrigée fait foi.</div>` : '')
      + src.map((x) => `<div class="s">${ui.esc(x)}</div>`).join('') + '</details></div>';
    return h;
  }

  /**
   * D114 (lot F3) : société à l'IS : parcours en 8 étapes lu par le serveur (api/_compta_bilan_societe.js › etatBilanSociete), même forme que
   * la location meublée : résumé de l'année close (décision signée, lignes LUES de la liasse du cabinet), un bouton par étape, toutes
   * les sources dans un seul « Sources », documents du cabinet, pages existantes de la société repliées dans « Fichiers pour le cabinet ».
   * Rien n'est calculé ici. ent = { id } de l'entité (adresse des pages de la société).
   */
  function parcoursSociete(b, ui, an, ent) {
    const e = ui.esc, id = (ent && ent.id) || (b && b.entite) || '';
    const docs = documentsSociete(b, ui, an, id);
    if (!b || (b._enCours && !b.etapes)) return '<p class="charge">Lecture des écritures, de la liasse et des papiers…</p>' + docs;
    if (b.erreur || b._echec && !b.etapes) return `<p class="err">Parcours indisponible : ${e(b.erreur || b._echec)}</p>` + docs;
    if (!Array.isArray(b.etapes)) return docs;
    let h = '';
    // D115 (F5, B10, B11) : « close » dit une fois (en-tête de la page) ; ici une ligne grise, et les points encore à vérifier comptés
    const nAV = b.etapes.filter((x) => x.etat !== 'fait' && x.etat !== 'sans objet').length, dS = b.resume && b.resume.date ? ` le ${e(String(b.resume.date).slice(0, 10).split('-').reverse().join('/'))}` : '';
    if (b.definitif) h += `<p class="s" style="margin:0 4px 10px">Comptes arrêtés par le cabinet, décision signée${dS}. Toute correction se fait avec le cabinet.${nAV ? ` <b>${nAV} point${nAV > 1 ? 's' : ''} à vérifier</b> dans le parcours.` : ''}</p>`;
    else if (b.etabli) h += `<div class="card pad"><span class="tagv">Année ${e(b.an || '')} : comptes établis par le cabinet</span><div class="s" style="margin-top:6px">Liasse du cabinet lue ; décision signée pas encore lue.</div></div>`;
    if (b.resume) h += resumeSociete(ui, b.resume);
    h += ui.H(`Parcours du bilan ${e(b.an || '')}`, `${b.etapes.length} étapes`) + '<div class="card">' + b.etapes.map((x, i) => {
      const bt = boutonSociete(x, ui, id, b.an);
      return `<div class="bc-et"><div class="bc-l"><span class="bc-n">${i + 1}</span><b>${e(x.titre)}</b><span class="${TAG[x.etat] || 'tagv'}">${e(etatAffiche(x.etat))}</span></div>`
        + `<div class="s">${e(x.detail)}</div>${bt ? `<div class="bc-act">${bt}</div>` : ''}</div>`;
    }).join('')
      + '</div>';
    // D115 (F5, B14) : un seul dépliant « Sources », en bas de page (parcours, résumé, documents)
    const src = [...(b.resume ? sourcesResume(b.resume) : []), ...b.etapes.map((x, i) => `${i + 1}. ${x.titre} : ${x.source}`), ...docsSources(b)];
    return h + docs + `<details class="bc-plus bc-pad" style="margin-top:10px"><summary>Sources</summary>${src.map((x) => `<div class="bc-src">${e(x)}</div>`).join('')}</details>`;
  }
  /**
   * D124 (lot P2) : perso (« foyer ») : parcours de la déclaration de revenus en 7 étapes (api/_compta_bilan_perso.js), même forme
   * que le parcours des sociétés. Rien n'est calculé ici ; année close (avis lu) dite une fois en tête, sources dans un seul dépliant.
   */
  function parcoursPerso(b, ui, an, P = null) {
    const e = ui.esc;
    if (!b || (b._enCours && !b.etapes)) return '<p class="charge">Lecture de la déclaration et de l’avis d’impôt…</p>';
    if (b.erreur || b._echec && !b.etapes) return `<p class="err">Parcours indisponible : ${e(b.erreur || b._echec)}</p>`;
    if (!Array.isArray(b.etapes)) return '';
    // Relecture D124 : année close déposée = pas de bandeau « points à vérifier » (règle de Franck du 09/12, comme LMNP D88)
    // D131 (P9, X6) : même bandeau « Année … close » que les autres onglets, la phrase en sous-ligne
    // D132 (P10 relu, MINEUR) : l'avis corrigé attendu (étape « attendu ») dit dans le bandeau, lu dans les étapes (D72)
    const attendu = b.etapes.some((x) => x && x.id === 'rectification' && x.etat === 'attendu') ? ' · avis corrigé attendu' : '';
    let h = b.definitif ? `<div class="card pad" style="margin-bottom:12px"><span class="tagg">Année ${e(b.an || an || '')} close</span><div class="s" style="margin-top:6px">Déclaration déposée et avis d’impôt lu${attendu}. Toute correction se fait par une déclaration corrective.</div></div>` : '';
    h += ui.H(`Parcours de la déclaration ${e(b.an || an || '')}`, `${b.etapes.length} étapes`) + '<div class="card">' + b.etapes.map((x, i) => {
      const bt = boutonPerso(x, ui, !!b.definitif, P, b.an || an);
      return `<div class="bc-et"><div class="bc-l"><span class="bc-n">${i + 1}</span><b>${e(x.titre)}</b><span class="${TAG[x.etat] || 'tagv'}">${e(x.etat === 'en cours' && x.id === 'papiers' ? etatAffiche(x.etat) : x.etat)}</span></div>`
        + `<div class="s">${e(x.detail)}</div>${bt ? `<div class="bc-act">${bt}</div>` : ''}</div>`;
    }).join('') + '</div>';
    return h + `<details class="bc-plus bc-pad" style="margin-top:10px"><summary>Sources</summary>${b.etapes.map((x, i) => `<div class="bc-src">${i + 1}. ${e(x.titre)} : ${e(x.source)}</div>`).join('')}</details>`;
  }
  /** Bouton d'une étape perso. D128 (P6, B2, B6, B10) : un bouton par étape, vers une page qui existe ; grisé tant que l'étape est « plus tard » ;
   * année close : chaque étape faite ouvre le papier lu (rien à faire), aucune action (l'avis corrigé attendu va dans l'Agenda de l'année en cours). */
  function boutonPerso(x, ui, definitif, p, an) {
    const b = (attrs, t) => `<button type="button" class="pill bc-bt" ${attrs}>${ui.esc(t)}</button>`;
    if (x.id === 'revenus') return b('data-onglet="1"', 'Voir les revenus'); // D127 (P5, B) : mène à Résultats (vraie page), même année close
    if (definitif) {
      if (x.etat !== 'fait') return ''; // relecture D124 puis D128 (B6) : année close, aucune action ; « attendu » reste écrit
      // /perso?o=cloture montre sa dernière année close (etatPerso) : lien seulement si c'est l'année affichée, sinon la recherche des papiers
      const cloture = p && Number(p.anneeCloturee) === Number(an);
      if (x.id === 'papiers') return b('data-onglet="2"', 'Voir les papiers');
      if (x.id === 'cases') return cloture ? b('data-lien="/perso?o=cloture"', 'Voir les cases') : b('data-action="pieces"', 'Voir les cases');
      if (x.id === 'depot') return b('data-action="pieces"', 'Voir la déclaration');
      if (x.id === 'avis') return b('data-action="pieces"', 'Voir l’avis');
      return '';
    }
    const tard = x.etat === 'plus tard';
    // D130 (P8) puis D131 (P9, B2) : étape pas encore ouverte = bouton grisé, pas cliquable (rien à faire avant son heure), seulement s'il
    // mène à une page qui existe (/perso, impots.gouv, recherche des papiers) ; sinon aucun. Même forme que le parcours des sociétés.
    // D132 (P10, B17) : une seule règle : étape « plus tard » = bouton nettement inactif (gris pâle, curseur interdit), infobulle = sa sous-ligne
    const off = (t) => `<button type="button" class="pill bc-bt bc-off" disabled aria-disabled="true" title="${ui.esc(x.detail || 'plus tard')}">${ui.esc(t)}</button>`;
    if (tard) return x.id === 'cases' ? off('Voir les cases') : x.id === 'controle' ? off('Voir le contrôle') : x.id === 'depot' ? off('Ouvrir impots.gouv') : x.id === 'avis' ? off('Voir l’avis') : '';
    if (x.id === 'papiers') return x.etat === 'fait' || x.etat === 'sans objet' ? '' : b('data-onglet="2"', 'Aller aux papiers');
    if (x.id === 'cases') return b('data-lien="/perso"', 'Voir les cases');
    if (x.id === 'controle') return b('data-lien="/perso"', 'Voir le contrôle');
    if (x.id === 'depot') return '<a class="pill bc-bt" href="https://www.impots.gouv.fr/accueil" target="_blank" rel="noopener">Ouvrir impots.gouv</a>';
    if (x.id === 'avis') return b('data-action="pieces"', 'Voir l’avis');
    if (x.id === 'rectification' && x.etat === 'attendu') return b('data-action="deposer"', 'Déposer l’avis corrigé');
    return '';
  }
  /** Bouton d'une étape de société : pages existantes de la société (societe.html), onglet Papiers. */
  function boutonSociete(x, ui, id, an) {
    const b = (attrs, t) => `<button type="button" class="pill bc-bt" ${attrs}>${ui.esc(t)}</button>`, s = encodeURIComponent(id);
    if (x.id === 'papiers') return x.etat === 'fait' ? '' : b('data-onglet="2"', 'Aller aux papiers'); // D116 (B-9) : étape faite, pas de bouton
    // D115 (F5, B3, B4) : un bouton par étape ; grisé tant que l'étape n'est pas ouverte (« plus tard ») ; aucun si elle est faite (sauf la liasse)
    const tard = x.etat === 'plus tard', off = (t) => `<button type="button" class="pill bc-bt" disabled style="opacity:1;color:#4B5563;border:1px dashed #C9CCD3;background:transparent">${ui.esc(t)}</button>`; // D116 (B-2) : grisé mais lisible
    if (x.id === 'ecritures') return x.etat === 'fait' ? '' : b(`data-lien="/societe.html?s=${ui.esc(s)}&amp;o=encours"`, 'Voir les écritures');
    if (x.id === 'coupure') return x.etat === 'fait' ? '' : b(`data-lien="/societe.html?s=${ui.esc(s)}&amp;o=encours"`, 'Voir les écritures de fin d’année');
    if (x.id === 'tva') return x.etat === 'fait' ? '' : b('data-action="deposer"', /^Pas soumise/.test(String(x.detail || '')) ? 'Déposer la réponse des impôts' : 'Ajouter les déclarations de TVA'); // D119 (C2, T-1) : société non soumise « à confirmer » : la preuve attendue est la réponse du service des impôts
    if (x.id === 'is') return x.etat !== 'à vérifier' || !an ? '' : /* D119 (C2, B-1) : seulement quand il y a quelque chose à vérifier dans l'année d'avant */ b(`data-an="${ui.esc(Number(an) - 1)}"`, `Voir le bilan ${Number(an) - 1}`);
    if (x.id === 'liasse') return tard ? off('Voir la liasse') + ' ' + off('Ouvrir la feuille de contrôle') : b(`data-lien="/societe.html?s=${ui.esc(s)}&amp;o=declaration"`, 'Voir la liasse') + (x.etat === 'fait' ? '' : ' ' + b(`data-lien="/societe.html?s=${ui.esc(s)}"`, 'Ouvrir la feuille de contrôle'));
    if (x.id === 'greffe' && x.etat === 'à vérifier') return b('data-action="deposer"', 'Déposer le certificat');
    if (x.id === 'approbation' || x.id === 'greffe') return x.etat === 'fait' || x.etat === 'sans objet' ? '' : b('data-onglet="3"', 'Voir dans l’Agenda');
    return '';
  }
  /** Résumé d'une année close de société : résultat de la décision signée, lignes lues dans la liasse du cabinet (rien d'autre). */
  function resumeSociete(ui, R) {
    const sg = (c) => (typeof c === 'number' && isFinite(c) ? `${c > 0 ? '+' : c < 0 ? '−' : ''}${ui.eur(Math.abs(c) / 100)}` : '<span class="bc-av">à vérifier</span>');
    const ln = (lib, val, cls) => `<div class="mt${cls ? ' ' + cls : ''}"><div class="s">${lib}</div><div class="amt">${val}</div></div>`;
    const L = R.liasse;
    // D116 (B-8) : même chiffre clé que l'année en cours (grand, rouge ou vert), lu dans la décision signée ; puis les lignes de la liasse
    const nb = typeof R.resultat === 'number' && isFinite(R.resultat);
    let h = `<div class="card pad cf-compta"><div class="t">Résultat comptable ${ui.esc(R.an)}</div><div class="s">${nb ? (R.resultat < 0 ? 'perte de l’année' : R.resultat > 0 ? 'bénéfice de l’année' : 'résultat nul') : ''}${nb ? ' · ' : ''}arrêté par le cabinet</div>`
      + `<div class="cf-gros" style="color:${nb ? (R.resultat < 0 ? '#B3442B' : R.resultat > 0 ? '#2E9E62' : '#4B5563') : '#4B5563'}">${sg(R.resultat)}<span class="tagv" style="margin-left:8px;vertical-align:middle">arrêté</span></div></div>`
      + ui.H(`Résumé du bilan ${ui.esc(R.an)}`, '') + '<div class="card pad bc-resume">';
    if (L) h += '<div class="s" style="font-weight:600;margin:0 0 2px">Lu dans la liasse du cabinet</div>'
      + L.lignes.map((x) => ln(ui.esc(x.libelle), x.id === 'resultatFiscal' ? `<b>${sg(x.montant)}</b>` : x.id === 'deficitsAvant' || x.id === 'capitauxPropres' || x.id === 'impot' ? ui.eur(x.montant / 100) : sg(x.montant))).join('');
    return h + '</div>';
  }
  /** D115 (F5, B14) : sources du résumé, reprises dans le seul « Sources » du bas de page. */
  const sourcesResume = (R) => [`Résultat : ${R.source}`, R.controleGrandLivre === true ? 'Égal au centime au résultat du grand livre du cabinet.' : R.controleGrandLivre === false ? 'Différent du grand livre du cabinet : à vérifier.' : '', R.liasse ? `Liasse : ${R.liasse.source}` : ''].filter(Boolean);
  const docsSources = (b) => ((b && b.documents && Array.isArray(b.documents.cabinet)) ? b.documents.cabinet : []).map((x) => `${x.titre} : ${x.source}`);
  /** Documents d'une société : pièces du cabinet de l'année close (lien OneDrive s'il est lu), puis les pages existantes repliées. */
  function documentsSociete(b, ui, an, id) {
    const e = ui.esc, C = ui.COUL;
    const cab = (b && b.documents && Array.isArray(b.documents.cabinet)) ? b.documents.cabinet : [];
    const ligne = (titre, sous, act, bulle) => `<div class="row bc-doc"${bulle ? ` title="${e(bulle)}"` : ''}><span class="ti" style="background:${C.bleu[0]};color:${C.bleu[1]}">${ui.ic('doc')}</span><div><div class="t">${e(titre)}</div><div class="s">${e(sous || '')}</div></div>${act ? `<span class="bc-acts">${act}</span>` : ''}</div>`;
    const pages = liens({ id }, an).map(([t, s, l]) => ligne(t, s, `<button type="button" class="bc-nt" data-lien="${e(l)}">Ouvrir</button>`)).join('');
    // D115 (F5, B7, B12, B13) : pas de carte vide (une ligne grise) ; nom du fichier en infobulle ; « Ouvrir » ou « Chercher » sur chaque pièce
    return ui.H('Documents de l’année', cab.length ? '' : 'pièces du cabinet après la clôture') + '<div class="card">'
      + cab.map((x) => ligne(x.titre, 'du cabinet', x.lien ? `<a class="bc-nt" href="${e(x.lien)}" target="_blank" rel="noopener">Ouvrir</a>` : '<button type="button" class="bc-nt" data-action="pieces">Retrouver le fichier</button>', String(x.sous || '').replace(/ · du cabinet$/, ''))).join('')
      + ui.row(C.gris[0], C.gris[1], 'dl', 'Retrouver toutes les pièces', 'chercher et ouvrir chaque papier de l’année', ' data-action="pieces" style="cursor:pointer"') // D116 (B-1) : dans le même bloc
      + `<details class="bc-plus bc-pad bc-fichiers"><summary>Fichiers pour le cabinet</summary>${pages}</details></div>`;
  }

  racine.ComptaVues.comptable = function (ent, d, ui) {
    d = d || {};
    const an = (d._photo && d._photo.an) || d.annee || d.an || '';
    const p = d._photo || {};
    let h = '';
    // Résultat lu dans le moteur (location meublée), rappel en tête. Relecture du lot D66 (M2) : année close = même source que
    // l'Accueil (fiscalDefinitif : liasse corrigée du cabinet, lue) en premier ; le calcul du moteur à côté, écart nommé s'il diffère.
    const FD = p.close && p.fiscalDefinitif && typeof p.fiscalDefinitif.resultat === 'number' ? p.fiscalDefinitif : null;
    const moteur = p.fiscal && typeof p.fiscal.imposable === 'number' ? p.fiscal.imposable : null;
    if (FD) h += resume(ui, FD, an, moteur);
    else if (moteur != null) {
      // D106 (B12) : le titre suffit (plus d'étiquette répétée) ; les 2 reports en 2 petits chiffres côte à côte
      const rp = [p.fiscal.ardFin ? ['Amortissements reportés sur les années suivantes', p.fiscal.ardFin] : null, p.fiscal.deficitsFin ? ['Déficits reportés', p.fiscal.deficitsFin] : null].filter(Boolean);
      h += ui.H(`Résultat imposable ${ui.esc(an)}`, '') + `<div class="card pad"><div class="cf-moyen">${eurC(ui, moteur)}</div>`
        + (rp.length ? `<div class="cf-2 bc-reports">${rp.map(([l, v]) => `<div><div class="s">${l}</div><div class="bc-petit">${eurC(ui, v)}</div></div>`).join('')}</div>` : '') + '</div>';
    }
    // Feuille de contrôle (feuille.js, déjà en place sur /lmnp, /perso) : cases à saisir, pièces, « Je signe ».
    // Papiers d'impôts à relire, chiffres des années passées, pièces de la déclaration (déplacés ici, D57).
    // D64 : parcours en 6 étapes (location meublée) : fourni par les tests (d._bilan) ou lu quand l'onglet s'ouvre
    const soc = ent.type === 'societeIS' || !!(d._bilan && d._bilan.type === 'societeIS'); // D114 : type lu en config, jamais le nom
    const foyer = ent.type === 'foyer' || !!(d._bilan && d._bilan.type === 'foyer'); // D124 (lot P2) : perso, type lu en config
    const bil = ent.id === 'lmnp' || soc || foyer ? (d._bilan || etats[`${ent.id}|${an}`] || null) : null;
    if (foyer) {
      const cle = `${ent.id}|${an}`;
      if (!d._bilan) charger(cle, ent.id, an, ui, (b, u, a) => parcoursPerso(b, u, a, p));
      h += `<div data-bilan="${ui.esc(cle)}">${parcoursPerso(bil, ui, an, p)}</div>`;
    }
    if (soc) {
      const cle = `${ent.id}|${an}`;
      // D115 (F5, B1) : année en cours : le chiffre clé en tête (même carte et même source que l'Accueil, rien recalculé)
      if (!p.close && p.resultat && racine.ComptaVues.resultatSociete) h += racine.ComptaVues.resultatSociete(ui, p, an);
      if (!d._bilan) charger(cle, ent.id, an, ui, (b, u, a) => parcoursSociete(b, u, a, ent));
      h += `<div data-bilan="${ui.esc(cle)}">${parcoursSociete(bil, ui, an, ent)}</div>`;
    }
    if (ent.id === 'lmnp') {
      const cle = `${ent.id}|${an}`;
      etatsPage[cle] = d;
      if (!d._bilan) charger(cle, ent.id, an, ui);
      h += `<div data-bilan="${ui.esc(cle)}">${parcours(avecPapiers(bil, cle), ui, an)}</div>`;
    }
    const V = racine.ComptaVues;
    // D127 (P5, B) : perso : « Papiers d'impôts à relire » et « Années passées » retirés du bas (le parcours et Papiers les montrent déjà)
    if (V.impotsALire && !foyer) h += V.impotsALire(d, ui);
    if (V.anneesPassees && !foyer) h += V.anneesPassees(d, ui);
    // D102 (correction 8) : location meublée, plus de bloc « Déclaration » répété (documents sous chaque étape)
    if (V.piecesDeclaration && ent.id !== 'lmnp' && !soc) h += V.piecesDeclaration(ui); // D116 (B-1) : société : déjà dans « Documents de l'année »
    // D106 (B1) puis D107 (K1) : location meublée, « Documents de l'année » est dans le parcours (3e bloc), jamais en bas de page
    if (ent.id !== 'lmnp' && !soc) h += documentsAnnee(ui, null, null, an, ent, true, foyer ? p : null); // D107 (K1) : même bloc « Documents de l'année » pour chaque entité
    return h;
  };
  racine.ComptaVues.parcoursAttente = parcoursAttente;
  racine.ComptaVues.comptable.parcours = parcours;
  racine.ComptaVues.comptable.parcoursSociete = parcoursSociete;
  racine.ComptaVues.comptable.parcoursPerso = parcoursPerso;
  racine.ComptaVues.comptable.pieces = piecesHtml;
  racine.ComptaVues.comptable.comparaison = comparaisonHtml;
  racine.ComptaVues.comptable.resultatPV = resultatPV;
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.comptable;
})(typeof window !== 'undefined' ? window : globalThis);
