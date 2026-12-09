// Écran Compta v4, onglet Accueil (09/12/2026, maquettes validées par Franck, D47) : carte d'état, « À faire », « En chiffres ».
// Pur et testé : tout vient de d (etat_lmnp ou etat_gestion). Champ absent → la ligne n'est pas affichée. Aucun nom, montant ni date écrits ici.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const nb = (v) => (Array.isArray(v) ? v.length : typeof v === 'number' && isFinite(v) ? v : null);
  const pl = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

  const eurC = (ui, c) => (typeof c === 'number' && isFinite(c) ? ui.eur(c / 100) : '— (à vérifier)'); // montants du registre en centimes

  /**
   * État des lieux (D53, demande de Franck du 09/12 12 h 35) : l'économie de chaque appartement (registre de la location
   * meublée, d._photo), où en est le bilan de l'année (d), les prochaines échéances (dates limite de d, rendez-vous Outlook).
   * Rien d'inventé : une source absente est écrite « incomplet » avec sa raison.
   */
  function etatDesLieux(ent, d, ui) {
    const p = d._photo || {}, b = d.banque || {}, t = d.total || {}, C = ui.COUL;
    const an = p.an || d.annee || '';
    const L = Array.isArray(d._annees) ? d._annees.filter((x) => x && Number.isInteger(x.an)) : [];
    const titre = L.length > 1 && L.some((x) => String(x.an) === String(an)) // menu déroulant des années (D54, demande de Franck du 09/12 13 h 05)
      ? `<select class="annee" data-annee aria-label="Choisir l’année">${L.map((x) => `<option value="${x.an}"${String(x.an) === String(an) ? ' selected' : ''}>Année ${x.an}${x.close ? ' · close' : ''}</option>`).join('')}</select>`
      : `<div class="t" style="font-size:22px;font-weight:700">Année ${ui.esc(an)}</div>`;
    let h = `<div class="ext" style="margin-bottom:6px">${titre}${p.close ? '<span class="tagg" style="margin-left:10px">Année close · chiffres finalisés</span>' : ''}</div>`;
    if (p.close) h += `<p class="copie">${p.figee && p.copie ? `Chiffres gardés depuis la lecture du ${ui.esc(ui.dateFr(p.copie))} : ils ne sont plus relus.` : 'Chiffres de l’année close.'} Rien ne se modifie ici ; une erreur se corrige seulement par une rectification avec son motif.</p>`;

    // 1. Où en est la location meublée, en un coup d'œil (D55, D61) : argent qui reste vraiment, puis résultat imposable en second.
    h += ui.H(`Location meublée ${ui.esc(an)}`, p.lu_le ? `registre lu le ${ui.esc(ui.jm(p.lu_le))}` : '');
    if (Array.isArray(p.biens) && p.biens.length) {
      // D61 (demande de Franck du 09/12) : le chiffre principal est l'argent qui reste vraiment (prêts compris, api/_compta_cashflow.js) ;
      // le résultat imposable passe en second, sur une ligne discrète. Incomplet = dit, avec la somme de ce qui est lu.
      const cf = p.cashflow, F = p.fiscal || {};
      const sg = (c) => `${c > 0 ? '+' : c < 0 ? '−' : ''}${eurC(ui, Math.abs(c))}`; // relecture (F9) : 0 sans signe
      const sortie = (c) => (typeof c === 'number' && isFinite(c) ? `${c > 0 ? '−' : ''}${eurC(ui, Math.abs(c))}` : '— (à vérifier)');
      const coul = (c) => (c >= 0 ? '#2E9E62' : '#B3442B');
      const mt = (lib, val, style) => `<div class="mt"><div class="s">${lib}</div><div class="amt"${style ? ` style="${style}"` : ''}>${val}</div></div>`;
      // DC40 (Franck, 09/12/2026 20 h 15 : « c'est ça que je veux avoir en 1re page ») : à gauche, EXACTEMENT le bloc « Ce que la
      // location meublée rapporte vraiment » de Résultats (même fonction phare, mêmes chiffres de api/_compta_cashflow.js).
      let reel;
      if (cf && cf.total && typeof cf.total.reste === 'number' && racine.ComptaVues.phare) reel = racine.ComptaVues.phare(ui, cf, an, !!p.close);
      else reel = `<div class="card pad cf-phare"><div class="s">Ce que la location meublée rapporte vraiment</div><div class="cf-gros" style="color:#9CA3AF">—</div>${ui.aCompleter([{ texte: 'Calcul à relancer', detail: p.cashflowErreur ? String(p.cashflowErreur) : 'calcul non reçu' }])}</div>`;
      // DC42 (Franck, 09/12/2026 20 h 18 : « savoir en 2 secondes, comptablement, où en est… ») : à droite, le résultat comptable.
      // Année close : cases LUES de la liasse corrigée (api/_compta_etat.js › fiscalDefinitif), jamais recalculées ; sinon le registre.
      const FD = p.close && p.fiscalDefinitif && typeof p.fiscalDefinitif.resultat === 'number' ? p.fiscalDefinitif : null;
      const CP = FD && FD.comptable && typeof FD.comptable.resultat === 'number' ? FD.comptable : null, TT = p.total || {};
      let compta = '<div class="card pad"><div class="s">Résultat comptable</div>';
      if (CP) {
        compta += `<div class="cf-gros" style="color:${coul(CP.resultat)}">${sg(CP.resultat)}</div><div class="s">liasse corrigée du cabinet · année ${ui.esc(an)} entière</div><div style="margin-top:10px">`
          + CP.lignes.map((l) => mt(ui.esc(l.lib), l.case === '218' ? (typeof l.montant === 'number' ? sg(l.montant) : '— (à vérifier)') : sortie(l.montant), l.case === '218' ? 'color:#2E9E62' : '')).join('')
          + `</div><details class="cf-det"><summary class="s">source</summary><div class="s">${ui.esc(CP.source)}</div></details>`;
      } else if (typeof TT.resultatComptable === 'number') {
        compta += `<div class="cf-gros" style="color:${coul(TT.resultatComptable)}">${sg(TT.resultatComptable)}</div><div class="s">d’après le registre${p.lu_le ? ` lu le ${ui.esc(ui.jm(p.lu_le))}` : ''}</div><div style="margin-top:10px">`
          + mt('Loyers et produits', sg(TT.recettes), 'color:#2E9E62') + mt('Charges (intérêts et impôts compris)', sortie(TT.charges)) + mt('Amortissements de l’année', sortie(TT.amort)) + '</div>'
          + (p.erreursRegistre ? `<div class="s" style="color:#9A6212">à vérifier : ${p.erreursRegistre} ligne${p.erreursRegistre > 1 ? 's' : ''} du registre illisible${p.erreursRegistre > 1 ? 's' : ''}, non comptée${p.erreursRegistre > 1 ? 's' : ''}</div>` : '')
          + `<div class="s cf-fiscal">Résultat imposable (registre) : ${typeof F.imposable === 'number' ? sg(F.imposable) : '— (calcul du moteur non reçu)'}</div>`;
      } else compta += '<div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">à vérifier : registre non lu en entier</div>';
      compta += `<div class="s" style="margin-top:6px">Résultat comptable = loyers − charges − impôts − intérêts − amortissements${CP ? ' (cases de la liasse, arrondies à l’euro)' : ', année entière'}.</div></div>`;
      h += `<div class="cf-duo" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;align-items:start">${reel}${compta}</div>`;
      // DC40 : année close, bilan très synthétique sous les 2 cases (cases lues de la liasse corrigée et de la déclaration corrective).
      if (FD) {
        const D = FD.deficits;
        h += ui.H(`Bilan ${ui.esc(an)}`, 'liasse corrigée') + '<div class="card">'
          + `<div class="pad" style="padding-bottom:4px">${mt('<b>Résultat fiscal définitif</b>', sg(FD.resultat))}`
          + mt(`Amortissements reportés, total (art. 39 C)${typeof FD.amortReportes === 'number' ? ` · dont ${ui.esc(an)} : ${eurC(ui, FD.amortReportes)}` : ''}`, typeof FD.amortReportesCumul === 'number' ? eurC(ui, FD.amortReportesCumul) : '— (à vérifier)')
          + mt(`Déficits reportables${D && Array.isArray(D.parAnnee) ? ` (${D.parAnnee.map((x) => `${ui.esc(x.an)} : ${eurC(ui, x.montant)}`).join(' · ')})` : ''}`, D && typeof D.total === 'number' ? eurC(ui, D.total) : '— (à vérifier)')
          + '</div>' + ui.row(C.bleu[0], C.bleu[1], 'doc', 'Documents de l’année', 'liasse, bilan, déclaration · onglet Bilan comptable', ' data-onglet="4"') + '</div>';
      }
      // Un seul lien vers le détail par appartement (D59, Franck 13 h 55 : « juste un lien pour aller voir dans Résultats »).
      h += `<div class="card">${ui.row(C.vert[0], C.vert[1], 'home', 'Voir le détail par appartement', `${p.biens.length} appartement${p.biens.length > 1 ? 's' : ''} · onglet Résultats`, ' data-onglet="1"')}</div>`;
      const nsl = Array.isArray(p.sourcesNonLues) ? p.sourcesNonLues.length : 0;
      const alerte = [nsl ? { texte: `${nsl} source${nsl > 1 ? 's' : ''} non lue${nsl > 1 ? 's' : ''} : relancer la lecture`, detail: p.sourcesNonLues.join(' ; ') } : null,
        p.erreursRegistre ? `${p.erreursRegistre} ligne${p.erreursRegistre > 1 ? 's' : ''} illisible${p.erreursRegistre > 1 ? 's' : ''} au registre : à corriger` : null].filter(Boolean);
      if (alerte.length) h += ui.aCompleter(alerte); // C2 puis D79 : replié, une puce par point
      if (p.copie && !p.figee) h += `<p class="copie">Chiffres et rendez-vous de la lecture du ${ui.esc(ui.dateFr(p.copie))}${p._enCours ? ' · mise à jour en cours…' : p._echec ? ' · mise à jour impossible' : ''}</p>`;
    } else if (p.biensErreur) h += `<div class="card pad"><div class="s">Registre pas encore lu</div>${ui.aCompleter([{ texte: 'Relancer la lecture du registre', detail: String(p.biensErreur) }])}</div>`;
    else h += '<div class="card pad"><div class="s">Lecture du registre en cours…</div></div>';

    // 2. Où en est le bilan.
    const ok = nb(t.ok), manque = nb(t.manque) != null ? nb(t.manque) : nb(d.manquants);
    const aj = nb(b.aJustifier) != null ? nb(b.aJustifier) : nb((b.parStatut || {})['à justifier']);
    const cm = Array.isArray(b.comptesManquants) ? b.comptesManquants.length : null;
    h += ui.H(`Préparation du bilan ${ui.esc(an)}`, p.close ? 'année close' : 'en cours');
    const lignes = [];
    if (ok != null && manque != null) {
      const intr = nb(t.introuvable) || 0, av = nb(t.a_verifier) || 0; // lus tels quels dans etat_lmnp (année close : les manquants y deviennent introuvables)
      const det = [av ? `${av} à vérifier` : '', intr ? `${intr} introuvable${intr > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
      lignes.push(`<div class="pad"><div class="t">${ok} papiers reçus · ${manque} manquant${manque > 1 ? 's' : ''} à ce jour</div>${det ? `<div class="s">${det}</div>` : ''}<div class="sbar" style="margin-top:8px"><span style="flex:${ok};background:#2E9E62"></span><span style="flex:${av};background:#6B7280"></span><span style="flex:${manque + intr};background:#E3A33B"></span></div></div>`);
    }
    if (cm) lignes.push(ui.row(C.rouge[0], C.rouge[1], 'bank', `Relevés manquants sur ${pl(cm, 'compte', 'comptes')}`, 'à déposer', ' data-onglet="2"'));
    if (aj) lignes.push(ui.row(C.ambre[0], C.ambre[1], 'bank', `${pl(aj, 'dépense à justifier', 'dépenses à justifier')}`, 'lignes du relevé sans papier', ' data-onglet="2"'));
    if (b.etat) lignes.push(ui.row(C.gris[0], C.gris[1], 'search', `Vérification de l’année : ${ui.esc(b.etat)}`, 'détail dans Papiers', ' data-onglet="2"'));
    h += `<div class="card">${lignes.join('') || '<div class="pad"><div class="s">État de la préparation du bilan non reçu : à vérifier.</div></div>'}</div>`;

    // 3. Prochaines échéances : dates limite de d et rendez-vous de l'agenda.
    const maint = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T'), auj = maint.slice(0, 10); // heure de Paris, maintenant
    const rdv = (Array.isArray(p.rdv) ? p.rdv : []).filter((r) => r && r.debut && (String(r.debut).length > 10 && !r.journee ? String(r.debut).slice(0, 16) >= maint.slice(0, 16) : String(r.debut).slice(0, 10) >= auj));
    // Les 3 prochaines seulement (D57, demande de Franck du 09/12 13 h 24) : papiers en retard d'abord, puis dates limite et
    // rendez-vous mêlés par date. Un papier trouvé ou un rendez-vous passé sort de la liste tout seul à la lecture suivante.
    const E = racine.ComptaVues.echeances ? racine.ComptaVues.echeances(d, ui) : [];
    const retard = E.filter((x) => x.date.slice(0, 10) < auj);
    const items = [];
    if (retard.length) items.push({ cle: '0', html: ui.row(C.rouge[0], C.rouge[1], 'cal', `${pl(retard.length, 'échéance dépassée', 'échéances dépassées')}`, `la plus ancienne : ${ui.esc(ui.dateFr(retard[0].date))}`, ' data-onglet="3"') });
    for (const x of E.filter((y) => y.date.slice(0, 10) >= auj)) items.push({ cle: '1' + x.date.slice(0, 10), html: ui.row(x.cal ? C.ambre[0] : C.bleu[0], x.cal ? C.ambre[1] : C.bleu[1], 'cal', x.t, `${x.cal ? 'à faire avant le' : 'date limite :'} ${ui.esc(ui.dateFr(x.date))}${x.note ? ' · ' + x.note : ''}`, ' data-onglet="3"') });
    for (const r of rdv) items.push({ cle: '1' + String(r.debut).slice(0, 16), html: ui.row(C.violet[0], C.violet[1], 'cal', ui.esc(r.titre || 'Rendez-vous'), `${ui.esc(ui.dateFr(r.debut))}${r.journee ? ' · toute la journée' : String(r.debut).length > 10 ? ' à ' + ui.esc(String(r.debut).slice(11, 16)) : ''}${r.lieu ? ' · ' + ui.esc(r.lieu) : ''}`) });
    items.sort((x, y) => x.cle.localeCompare(y.cle));
    const ech = items.slice(0, 3).map((x) => x.html);
    ech.push(ui.row(C.gris[0], C.gris[1], 'cal', 'Tout voir', items.length > 3 ? `${pl(items.length - 3, 'autre échéance', 'autres échéances')} dans l’agenda complet` : 'agenda complet de l’année', ' data-onglet="3"'));
    if (!rdv.length) {
      if (p.agenda && p.agenda !== 'ok') ech.push('<div class="pad"><div class="s">Agenda Outlook non lu : rendez-vous à vérifier.</div></div>');
      else if (p.agenda === 'ok' && p.copie && !p.figee) ech.push('<div class="pad"><div class="s">Rendez-vous : relecture de l’agenda en cours ou impossible, à vérifier.</div></div>');
      else if (p.agenda === 'ok' && !items.length) ech.push('<div class="pad"><div class="s">Aucun rendez-vous dans les 60 prochains jours.</div></div>');
    }
    h += ui.H('Prochaines échéances', '3 prochaines') + `<div class="card">${ech.join('') || '<div class="pad"><div class="s">Aucune date limite lue.</div></div>'}</div>`;
    return h + (p.close ? '' : ui.pills());
  }

  /** Détail par appartement (D55, déplacé de l'accueil vers l'onglet Bilan) : registre de la location meublée, centimes. */
  function cartesBiens(p, ui) {
    if (!p || !Array.isArray(p.biens) || !p.biens.length) return '';
    return ui.H('Chaque appartement', p.lu_le ? `registre lu le ${ui.esc(ui.jm(p.lu_le))}` : '') + '<div class="biens">' + p.biens.map((x) => {
      const lu = typeof x.recettes === 'number' && typeof x.charges === 'number', reste = lu ? x.recettes - x.charges : 0;
      return `<div class="card pad"><div class="t">${ui.esc(x.nom)}</div>`
        + `<div class="mt"><div class="s">Loyers reçus</div><div class="amt" style="color:#2E9E62">${typeof x.recettes === 'number' ? '+' : ''}${eurC(ui, x.recettes)}</div></div>`
        + `<div class="mt"><div class="s">Dépenses déductibles</div><div class="amt">${typeof x.charges === 'number' ? '−' : ''}${eurC(ui, x.charges)}</div></div>`
        + `<div class="mt"><div class="s"><b>Avant amortissements</b></div><div class="amt" style="color:${!lu ? '#6B7280' : reste >= 0 ? '#1F2937' : '#B3442B'}">${!lu ? '— (à vérifier)' : (reste >= 0 ? '+' : '−') + eurC(ui, Math.abs(reste))}</div></div>`
        + (typeof x.amort === 'number' ? `<div class="mt"><div class="s">Amortissements de l’année</div><div class="amt" style="color:#6B7280">${eurC(ui, x.amort)}</div></div>` : '')
        + '</div>';
    }).join('') + '</div><p class="copie">Dépenses déductibles : hors achats à amortir et dépenses encore manquantes (registre). Les amortissements ne sont déduits que sur le total, sans créer de déficit (voir l’accueil).</p>';
  }
  racine.ComptaVues.cartesBiens = cartesBiens;

  racine.ComptaVues.accueil = function (ent, d, ui) {
    d = d || {};
    if (d._photo) return etatDesLieux(ent, d, ui);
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
      carte = `<div class="card" style="display:flex;align-items:center;padding:16px"><div><span>${tag}</span><div class="t" style="margin-top:8px">${titre}</div><div class="s">${sous}</div></div><span class="btn" data-onglet="2">Voir</span></div>`;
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
      lignes.push(ui.row(C.rouge[0], C.rouge[1], 'bank', mois || bouts ? `Ajouter ${[mois ? pl(mois, 'relevé manquant', 'relevés manquants') : '', bouts ? pl(bouts, 'fin de mois manquante', 'fins de mois manquantes') : ''].filter(Boolean).join(' et ')}` : `Relevés manquants sur ${pl(cm.length, 'compte', 'comptes')}`, detail, ' data-onglet="2"'));
    }
    const nonLus = nb(b.nonLus);
    if (nonLus) lignes.push(ui.row(C.gris[0], C.gris[1], 'search', `Regarder ${pl(nonLus, 'relevé', 'relevés')}`, 'Mal lus par l’appli', ' data-onglet="2"'));
    if (manque) {
      const docs = [...new Set((Array.isArray(d.manquants) ? d.manquants : []).map((x) => x && x.document).filter(Boolean))];
      const detail = docs.length ? docs.slice(0, 2).map(ui.esc).join(' · ') + (docs.length > 2 ? '…' : '') : 'Voir l’onglet Papiers';
      lignes.push(ui.row(C.rouge[0], C.rouge[1], 'doc', `${pl(manque, 'papier attendu', 'papiers attendus')}`, detail, ' data-onglet="2"'));
    }
    const questions = nb(b.entrees && b.entrees.questions);
    if (aJustifier) {
      lignes.push(ui.row(C.ambre[0], C.ambre[1], 'bank', `Justifier ${pl(aJustifier, 'ligne du relevé', 'lignes du relevé')}`, questions ? `et dire ${questions > 1 ? 'ce que sont' : 'ce qu’est'} ${pl(questions, 'entrée d’argent', 'entrées d’argent')}` : 'Débits sans papier', ' data-onglet="2"'));
    } else if (questions) {
      lignes.push(ui.row(C.ambre[0], C.ambre[1], 'bank', `Dire ${questions > 1 ? 'ce que sont' : 'ce qu’est'} ${pl(questions, 'entrée d’argent', 'entrées d’argent')}`, 'Lues sur les relevés', ' data-onglet="2"'));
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
