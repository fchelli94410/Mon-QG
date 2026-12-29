// Écran Compta v4, onglet Accueil (09/12/2026, maquettes validées par Franck, D47) : carte d'état, « À faire », « En chiffres ».
// Pur et testé : tout vient de d (etat_lmnp ou etat_gestion). Champ absent → la ligne n'est pas affichée. Aucun nom, montant ni date écrits ici.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const nb = (v) => (Array.isArray(v) ? v.length : typeof v === 'number' && isFinite(v) ? v : null);
  const pl = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

  const eurC = (ui, c) => (typeof c === 'number' && isFinite(c) ? ui.eur(c / 100) : '— (à vérifier)'); // montants du registre en centimes

  /** D90 puis D102 : pastilles d'exercice (une par année lue), '' s'il n'y en a pas au moins 2 ou si l'année ouverte n'y est pas. */
  function exercices(L, an, ui) {
    const anneeCourante = (L.find((x) => !x.close) || {}).an;
    return L.length > 1 && L.some((x) => String(x.an) === String(an)) ? `<div class="exos" role="tablist" aria-label="Exercices">${L.map((x) => { const sel = String(x.an) === String(an);
        return `<button type="button" role="tab" class="exo${sel ? ' on' : ''}${x.close ? ' clos' : ''}" data-an="${x.an}" aria-selected="${sel}">${x.close ? '<span class="exo-i">✓</span>' : x.an === anneeCourante ? '<span class="exo-p"></span>' : ''}<b>${x.an}</b><span class="exo-e">${x.close ? 'close' : x.an === anneeCourante ? 'en cours' : ''}</span></button>`; }).join('')}</div>` : '';
  }
  racine.ComptaVues.exercices = (d, an, ui) => exercices(Array.isArray(d && d._annees) ? d._annees.filter((x) => x && Number.isInteger(x.an)) : [], an, ui);

  /**
   * État des lieux (D53, demande de Franck du 09/12 12 h 35) : l'économie de chaque appartement (registre de la location
   * meublée, d._photo), où en est le bilan de l'année (d), les prochaines échéances (dates limite de d, rendez-vous Outlook).
   * Rien d'inventé : une source absente est écrite « incomplet » avec sa raison.
   */
  // D122 (C4, A-1 bis) : vrai seulement si chaque ligne en retard (banque.enRetard) a une clé présente dans la liste des dépenses à justifier
  const retardInclus = (er, liste) => Array.isArray(er) && er.length > 0 && Array.isArray(liste) && er.every((x) => x && x.cle && liste.some((y) => y && y.cle === x.cle));
  function etatDesLieux(ent, d, ui) {
    const p = d._photo || {}, b = d.banque || {}, t = d.total || {}, C = ui.COUL;
    const an = p.an || d.annee || '';
    const L = Array.isArray(d._annees) ? d._annees.filter((x) => x && Number.isInteger(x.an)) : [];
    // D90 (Franck, 13/12/2026 : « faire mieux pour passer d'une année à une autre … pas comme ça ») : plus de menu déroulant ; une
    // rangée de pastilles d'exercice comme Pennylane / Qonto (sélecteur de période segmenté) : année en cours marquée « en cours »,
    // années closes « close » avec une coche, l'année ouverte à l'écran pleine. Un toucher ouvre l'année (D54, même adresse ?an=).
    const titre = exercices(L, an, ui) ||
      `<div class="t" style="font-size:22px;font-weight:700">Année ${ui.esc(an)}</div>`;
    // D102 (correction 10) : sur ordinateur, les pastilles d'année sont dans l'en-tête de chaque onglet (public/compta.js › page) ; ici téléphone seulement
    let h = `<div class="ext mob-seul" style="margin-bottom:10px">${titre}${p.close && !/class="exos"/.test(titre) ? '<span class="tagg" style="margin-left:10px">Année close · chiffres finalisés</span>' : ''}</div>`;
    if (p.close) h += `<p class="copie">${p.figee && p.copie ? `Chiffres gardés depuis la lecture du ${ui.esc(ui.dateFr(p.copie))} : ils ne sont plus relus.` : 'Chiffres de l’année close.'} Rien ne se modifie ici ; une erreur se corrige seulement par une rectification avec son motif.</p>`;

    // 1. Où en est la location meublée, en un coup d'œil (D55, D61) : argent qui reste vraiment, puis résultat imposable en second.
    // D103 (Franck 13/12 : titre en double) : le titre « Location meublée AAAA » est dans l’en-tête de la page (public/compta.js)
    h += ui.H('En un coup d’œil', ''); // D106 (A1) : la date est dans « À jour au … » en haut de page, plus redite ici
    const V = racine.ComptaVues;
    if (V.estSociete && V.estSociete(ent, d) && V.duoSociete) {
      // D110 (lot F1) : société à l'IS : même duo que la location meublée (trésorerie nette des relevés, résultat comptable), puis
      // un seul lien vers le détail par compte bancaire (onglet Résultats) ; chiffres de d._photo (api/_compta_tresorerie_societe.js)
      if (p._enCours && !p.tresorerie && !p.resultat) h += '<div class="card pad"><div class="s">Lecture des relevés en cours…</div></div>';
      else {
        h += V.duoSociete(ui, p, an);
        const nc = p.tresorerie && Array.isArray(p.tresorerie.comptes) ? p.tresorerie.comptes.length : 0;
        if (nc) h += `<div class="card">${ui.row(C.vert[0], C.vert[1], 'bank', 'Voir le détail par compte bancaire', `${nc} compte${nc > 1 ? 's' : ''} bancaire${nc > 1 ? 's' : ''}`, /* D115 (F5, A7) */ ' data-onglet="1"')}</div>`;
        if (p.photoErreur) h += ui.aCompleter([{ texte: 'Relancer la lecture des relevés', detail: String(p.photoErreur) }]);
        if (p.copie && !p.figee && p._echec) h += `<p class="copie">Chiffres et rendez-vous de la lecture du ${ui.esc(ui.dateFr(p.copie))} · mise à jour impossible</p>`;
      }
    } else if (Array.isArray(p.biens) && p.biens.length) {
      // D61 (demande de Franck du 09/12) : le chiffre principal est l'argent qui reste vraiment (prêts compris, api/_compta_cashflow.js) ;
      // le résultat imposable passe en second, sur une ligne discrète. Incomplet = dit, avec la somme de ce qui est lu.
      const cf = p.cashflow;
      const sg = (c) => `${c > 0 ? '+' : c < 0 ? '−' : ''}${eurC(ui, Math.abs(c))}`; // relecture (F9) : 0 sans signe
      const mt = (lib, val, style) => `<div class="mt"><div class="s">${lib}</div><div class="amt"${style ? ` style="${style}"` : ''}>${val}</div></div>`;
      // DC40 / DC42 (Franck, 09/12/2026 20 h 15-20 h 18) et remarque 1 (22 h 04, blocs de même taille) : la trésorerie nette (même
      // fonction phare que Résultats, api/_compta_cashflow.js) et le résultat comptable côte à côte (public/compta-bilan.js › duo).
      const FD = p.close && p.fiscalDefinitif && typeof p.fiscalDefinitif.resultat === 'number' ? p.fiscalDefinitif : null;
      if (racine.ComptaVues.duo) h += racine.ComptaVues.duo(ui, p, cf, an);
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
      if (p.copie && !p.figee && p._echec) h += `<p class="copie">Chiffres et rendez-vous de la lecture du ${ui.esc(ui.dateFr(p.copie))} · mise à jour impossible</p>`; // D102 (correction 6)
    } else if (p.biensErreur) h += `<div class="card pad"><div class="s">Registre pas encore lu</div>${ui.aCompleter([{ texte: 'Relancer la lecture du registre', detail: String(p.biensErreur) }])}</div>`;
    else h += '<div class="card pad"><div class="s">Lecture du registre en cours…</div></div>';

    // 2. Où en est le bilan.
    // D102 (audit de forme du 13/12, correction 2) : papiers manquants et dépenses sans papier = les 2 chiffres de l'onglet Papiers
    // (public/compta-papiers.js › papiersListes, même liste) ; les justificatifs de dépenses du mois sont comptés en dépenses, pas en papiers
    const PL = racine.ComptaVues.papiersListes ? racine.ComptaVues.papiersListes(ent, d) : null;
    // relecture D102 (G2) : seules les cases de papiers (sans les relevés, dits juste en dessous, ni les justificatifs du mois)
    const ok = nb(t.ok), manque = PL && PL.manquants.casesConnues ? PL.manquants.cases.length : nb(t.manque) != null ? nb(t.manque) : nb(d.manquants);
    const aj = PL && PL.depenses.n != null ? PL.depenses.n : nb(b.aJustifier) != null ? nb(b.aJustifier) : nb((b.parStatut || {})['à justifier']);
    const cm = Array.isArray(b.comptesManquants) ? b.comptesManquants.length : null;
    h += ui.H(`Préparation du bilan ${ui.esc(an)}`, p.close ? 'année close' : 'en cours');
    const lignes = [];
    if (ok != null && manque != null) {
      const intr = nb(t.introuvable) || 0, av = nb(t.a_verifier) || 0; // lus tels quels dans etat_lmnp (année close : les manquants y deviennent introuvables)
      // Remarque 2 de Franck (09/12 22 h 04) : 0 manquant = barre pleine. Les papiers « à vérifier » sont reçus (vert clair) ; année
      // close : les introuvables ne sont plus demandés (anneesCloses), ils sortent de la barre et sont dits à part.
      const ouverts = manque + (p.close ? 0 : intr);
      // D106 (A2) : une seule ligne qui ne se contredit pas (« 240 papiers reçus · 3 introuvables »), puis ce qui reste attendu ;
      // la barre a sa légende (mêmes nombres, lus tels quels)
      const tete = [`${ok} papiers reçus`, manque ? `${manque} manquant${manque > 1 ? 's' : ''}` : '', intr ? `${intr} introuvable${intr > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
      const det = [manque ? '' : `aucun autre papier attendu à ce jour`, av ? `${av} reçus à vérifier` : '', intr && p.close ? 'introuvables : plus demandés (année close)' : ''].filter(Boolean).join(' · ');
      const lg = [[ok, '#2E9E62', 'reçus'], [av, '#9BD4B4', 'reçus à vérifier'], [ouverts, '#E3A33B', p.close ? 'manquants' : 'manquants ou introuvables']].filter(([n]) => n).map(([n, c, t]) => `<span><b style="background:${c}"></b>${t} ${n}</span>`).join('');
      // D122 (C4, A-2) : barre et légende retirées quand une seule couleur (tous reçus) : elles redisaient « N papiers reçus »
      const uneCouleur = [ok, av, ouverts].filter((n) => n).length <= 1;
      // D122 (C4, A-5) : doublons et papiers à ranger, mêmes listes que l'onglet Papiers (papiersListes, d.a_classer), lien vers Papiers
      const nDb = PL && PL.doublons.n ? PL.doublons.n : 0, nAc = Array.isArray(d.a_classer) ? d.a_classer.length : 0;
      const aTrancher = [nDb ? `${nDb} peut-être en double` : '', nAc ? `${nAc} à ranger` : ''].filter(Boolean).join(' · ');
      const detSans = det.replace('aucun autre papier attendu à ce jour', '').replace(/^ · | · $/g, '');
      const det2 = aTrancher ? `<span data-onglet="2" role="button" tabindex="0" style="cursor:pointer;color:#2563EB">${aTrancher} ›</span>${detSans ? ' · ' + detSans : ''}` : det;
      lignes.push(`<div class="pad"><div class="t">${tete}</div>${det2 ? `<div class="s">${det2}</div>` : ''}${uneCouleur ? '' : `<div class="sbar" style="margin-top:8px"><span style="flex:${ok};background:#2E9E62"></span><span style="flex:${av};background:#9BD4B4"></span><span style="flex:${ouverts};background:#E3A33B"></span></div><div class="sbar-lg">${lg}</div>`}</div>`);
    }
    if (cm) lignes.push(ui.row(C.rouge[0], C.rouge[1], 'bank', `Relevés manquants sur ${pl(cm, 'compte', 'comptes')}`, 'à déposer', ' data-onglet="2"'));
    const nr = Array.isArray(b.enRetard) ? b.enRetard.length : 0;
    const fusion = !!aj && b.etat === 'bloquant' && b.bloquantDebits && !(b.entrees && b.entrees.bloquant) && retardInclus(b.enRetard, PL && PL.depenses ? PL.depenses.liste : null);
    if (aj) lignes.push(ui.row(C.ambre[0], C.ambre[1], 'bank', `${pl(aj, 'dépense à justifier', 'dépenses à justifier')}`, fusion ? `lignes du relevé sans papier · dont ${nr} au délai dépassé` : 'lignes du relevé sans papier', ' data-onglet="2" data-pap-ouvrir="revue"'));
    // D103 (note de forme) : le motif lu (bloquantDebits, entrees.bloquant du pointage), jamais le mot seul « bloquant »
    if (b.etat) {
      // D103 tour 3 : le chiffre en tête, comme « 55 dépenses à justifier »
      const nq = nb(b.entrees && b.entrees.questions);
      const mot = [b.entrees && b.entrees.bloquant ? (nq ? pl(nq, 'entrée d’argent à expliquer', 'entrées d’argent à expliquer') : 'Entrées d’argent à expliquer') : '', b.bloquantDebits ? (Array.isArray(b.enRetard) && b.enRetard.length ? `Expliquer ${pl(b.enRetard.length, 'ligne du relevé', 'lignes du relevé')}` : 'Lignes du relevé en retard : à vérifier') : ''].filter(Boolean); // D119 (C2, A-1) : nombre lu (banque.enRetard), sinon « à vérifier »
      const titre = b.etat === 'bloquant' ? (mot.length ? mot.join(' · ') : 'Contrôle de l’année pas encore vert') : `Contrôle de l’année : ${ui.esc(b.etat)}`;
      // D106 (A3) : entrées d'argent à expliquer = mêmes mots et même icône que dans Papiers
      if (b.etat === 'bloquant' && nq && b.entrees && b.entrees.bloquant) lignes.push(ui.row(C.ambre[0], C.ambre[1], 'bank', pl(nq, 'entrée d’argent à expliquer', 'entrées d’argent à expliquer'), 'dire d’où vient chaque virement', ' data-onglet="2" data-pap-ouvrir="revue"'));
      else {
        // D121 (C3) : enRetard = lignes « à justifier » en retard (45 jours, ou date attenduLe dépassée pour un papier annuel, api/_banque_juge.js), donc comprises dans les dépenses à justifier
        const retard = b.etat === 'bloquant' && b.bloquantDebits && Array.isArray(b.enRetard) && b.enRetard.length && !(b.entrees && b.entrees.bloquant);
        if (!(retard && fusion)) lignes.push(ui.row(retard ? C.ambre[0] : C.gris[0], retard ? C.ambre[1] : C.gris[1], retard ? 'bank' : 'search', titre, retard ? (aj ? 'sans papier, délai dépassé, comprises dans les dépenses à justifier' : 'sans papier, délai dépassé') : 'contrôle de l’année', ' data-onglet="2"'));
      }
    }
    h += `<div class="card">${lignes.join('') || '<div class="pad"><div class="s">État de la préparation du bilan non reçu : à vérifier.</div></div>'}</div>`;

    // D102 (correction 7) : année close figée : plus d'échéances (elles sont celles de l'année en cours, dans son propre accueil)
    if (p.close) return h;
    // 3. Prochaines échéances : dates limite de d et rendez-vous de l'agenda (D123 : fonction partagée avec l'accueil du perso).
    h += prochaines(d, p, ui);
    return h + (p.close ? '' : ui.pills());
  }

  /** Les 3 prochaines échéances (calendrier de d._photo, papiers en retard, rendez-vous Outlook) et « Tout voir ». @returns {string} */
  function prochaines(d, p, ui) {
    const C = ui.COUL;
    const maint = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T'), auj = maint.slice(0, 10); // heure de Paris, maintenant
    const rdv = (Array.isArray(p.rdv) ? p.rdv : []).filter((r) => r && r.debut && (String(r.debut).length > 10 && !r.journee ? String(r.debut).slice(0, 16) >= maint.slice(0, 16) : String(r.debut).slice(0, 10) >= auj));
    // Les 3 prochaines seulement (D57, demande de Franck du 09/12 13 h 24) : papiers en retard d'abord, puis dates limite et
    // rendez-vous mêlés par date. Un papier trouvé ou un rendez-vous passé sort de la liste tout seul à la lecture suivante.
    const E = racine.ComptaVues.echeances ? racine.ComptaVues.echeances(d, ui) : [];
    const retard = E.filter((x) => x.date.slice(0, 10) < auj);
    const items = [];
    if (retard.length) items.push({ cle: '0', html: ui.row(C.rouge[0], C.rouge[1], 'cal', `${pl(retard.length, 'échéance dépassée', 'échéances dépassées')}`, `la plus ancienne : ${ui.esc(ui.dateFr(retard[0].date))}`, ' data-onglet="3"') });
    // D115 (F5, A8) : échéance d'aujourd'hui ou de demain en rouge, dite en mots ; D116 (A-4) : le mot lui-même en rouge, comme l'Agenda
    const demain = new Date(Date.parse(auj + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
    for (const x of E.filter((y) => y.date.slice(0, 10) >= auj)) { const j = x.date.slice(0, 10), urg = j === auj ? '<b style="color:#B3442B">aujourd’hui</b> · ' : j === demain ? '<b style="color:#B3442B">demain</b> · ' : ''; items.push({ cle: '1' + j, html: ui.row(urg ? C.rouge[0] : x.cal ? C.ambre[0] : C.bleu[0], urg ? C.rouge[1] : x.cal ? C.ambre[1] : C.bleu[1], 'cal', x.t, `${urg}${x.cal ? 'à faire avant le' : 'date limite :'} ${ui.esc(ui.dateFr(x.date))}${x.estimee ? ' · date estimée' : ''}`, ' data-onglet="3"') }); }
    const vusR = new Set(); // D131 (P9, A6) : perso : un rendez-vous répété (même titre) montré une fois, le plus proche ; l'Agenda les garde tous
    for (const r of rdv) if (!(p && p.type === 'foyer') || !vusR.has(String(r.titre)) && vusR.add(String(r.titre))) items.push({ cle: '1' + String(r.debut).slice(0, 16), html: ui.row(C.violet[0], C.violet[1], 'cal', ui.esc(r.titre || 'Rendez-vous'), `${ui.esc(ui.dateFr(r.debut))}${r.journee ? ' · toute la journée' : String(r.debut).length > 10 ? ' à ' + ui.esc(heureFr(String(r.debut).slice(11, 16))) : ''}${r.lieu ? ' · ' + ui.esc(r.lieu) : ''}`, ' data-onglet="3"') }); // D107 (K9) : même flèche › et même lien vers l'Agenda que les autres lignes
    items.sort((x, y) => x.cle.localeCompare(y.cle));
    const ech = items.slice(0, 3).map((x) => x.html);
    // D127 (P5, A4) : perso : plus de nombre additionné ici (l'Agenda fait foi) ; autres entités inchangées (D57)
    const foyerP = !!(p && p.type === 'foyer');
    ech.push(ui.row(C.gris[0], C.gris[1], 'cal', 'Tout voir', foyerP ? 'toutes les échéances dans l’agenda' : items.length > 3 ? `${pl(items.length - 3, 'autre échéance', 'autres échéances')} dans l’agenda complet` : 'agenda complet de l’année', ' data-onglet="3"'));
    if (!rdv.length) {
      if (p.agenda && p.agenda !== 'ok') ech.push('<div class="pad"><div class="s">Agenda Outlook non lu : rendez-vous à vérifier.</div></div>');
      else if (p.agenda === 'ok' && p.copie && !p.figee) ech.push('<div class="pad"><div class="s">Rendez-vous : relecture de l’agenda en cours ou impossible, à vérifier.</div></div>');
      else if (p.agenda === 'ok' && !items.length) ech.push('<div class="pad"><div class="s">Aucun rendez-vous dans les 60 prochains jours.</div></div>');
    }
    return ui.H('Prochaines échéances', '3 prochaines') + `<div class="card">${ech.join('') || '<div class="pad"><div class="s">Aucune date limite lue.</div></div>'}</div>`;
  }

  /** D115 (F5, A9) : « 15:00 » → « 15 h », « 09:30 » → « 9 h 30 ». */
  function heureFr(hm) { const [h, m] = String(hm).split(':'); return `${Number(h)} h${m && m !== '00' ? ' ' + m : ''}`; }

  /** Détail par appartement (D55, déplacé de l'accueil vers l'onglet Bilan) : registre de la location meublée, centimes. */
  function cartesBiens(p, ui) {
    if (!p || !Array.isArray(p.biens) || !p.biens.length) return '';
    return ui.H('Chaque appartement', p.lu_le ? `registre lu le ${ui.esc(ui.jm(p.lu_le))}` : '') + '<div class="biens">' + p.biens.map((x) => {
      const lu = typeof x.recettes === 'number' && typeof x.charges === 'number', reste = lu ? x.recettes - x.charges : 0;
      return `<div class="card pad"><div class="t">${ui.esc(x.nom)}</div>`
        + `<div class="mt"><div class="s">Loyers reçus</div><div class="amt" style="color:#2E9E62">${typeof x.recettes === 'number' ? '+' : ''}${eurC(ui, x.recettes)}</div></div>`
        + `<div class="mt"><div class="s">Dépenses déductibles</div><div class="amt">${typeof x.charges === 'number' ? '−' : ''}${eurC(ui, x.charges)}</div></div>`
        + `<div class="mt"><div class="s"><b>Avant amortissements</b></div><div class="amt" style="color:${!lu ? '#4B5563' : reste >= 0 ? '#1F2937' : '#B3442B'}">${!lu ? '— (à vérifier)' : (reste >= 0 ? '+' : '−') + eurC(ui, Math.abs(reste))}</div></div>`
        + (typeof x.amort === 'number' ? `<div class="mt"><div class="s">Amortissements de l’année</div><div class="amt" style="color:#4B5563">${eurC(ui, x.amort)}</div></div>` : '')
        + '</div>';
    }).join('') + '</div><p class="copie">Dépenses déductibles : hors achats à amortir et dépenses encore manquantes (registre). Les amortissements ne sont déduits que sur le total, sans créer de déficit (voir l’accueil).</p>';
  }
  racine.ComptaVues.cartesBiens = cartesBiens;

  // D123 (choix de Franck du 14/12/2026 10 h 22) : perso : chiffre du haut = impôt sur le revenu (d._photo.impot, api/_compta_impot_perso.js).
  // Euros entiers comme sur l'avis. Lu sur l'avis (année close), estimé « provisoire » (année en cours), sinon « à vérifier ». Rien calculé ici.
  function carteImpot(ui, p) {
    const I = p.impot, eu = (n) => ui.eur(n).replace(/,00(?=\s*€)/, '');
    const tag = '<span class="tagg" style="margin-left:8px;font-size:12px;color:#4B5563;background:#F3F4F6;vertical-align:middle">provisoire</span>';
    let h = `<div class="card pad cf-compta"><div class="t" style="font-weight:700">Impôt sur le revenu</div><div class="s">impôt du foyer sur les revenus${p.impot && p.impot.an ? ' ' + ui.esc(p.impot.an) : ' de l’année'}</div>`; // D131 (P9, A7)
    if (!I) return h + `<div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">à vérifier</div>${ui.aCompleter([{ texte: 'Impôt non reçu : à vérifier', detail: p.impotErreur ? String(p.impotErreur) : 'calcul non reçu' }])}</div>`;
    const AV = Array.isArray(I.aVerifier) ? I.aVerifier : [];
    if (typeof I.montant !== 'number') return h + `<div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">à vérifier</div>${ui.aCompleter(AV)}</div>`;
    const sous = I.statut === 'lu' ? `lu sur l’avis d’impôt · revenus ${ui.esc(I.an)}` : `estimation · revenus ${ui.esc(I.an)}`;
    // Relecture D123 : prélèvements sociaux sur une ligne à part (lus sur l'avis, estimés, sinon « à vérifier »), jamais ajoutés à l'impôt
    // D127 (P5, A2, A9, A10) : prélèvements sociaux = 2e carte quand le montant est lu ou estimé ; année close sans montant recopié :
    // ligne retirée (jamais « à vérifier » sur une année déposée). Année close : les points de l'avis (avis corrigé attendu) dits comme information.
    const PS = I.ps || {}, psConnu = typeof PS.montant === 'number', close = I.statut === 'lu';
    const ps = psConnu ? '' : close ? '' : '<div class="s" style="margin-top:4px">Prélèvements sociaux, à part : à vérifier (pas recopiés de l’avis)</div>';
    // D131 (P9, A20) : « Avis corrigé attendu (corrective du 30/11) » : date lue dans la source de la corrective (api/_compta_impot_perso.js)
    const info = close ? AV.map((x) => `<div class="s" style="margin-top:4px">${ui.esc(x && x.texte ? x.texte : String(x))}${x && x.corrective ? ` (corrective du ${ui.esc(x.corrective)})` : ''}</div>`).join('') : (AV.length ? ui.aCompleter(AV) : '');
    h += `<div class="cf-gros" style="color:#1F2937">${eu(I.montant)}${close ? '' : tag}</div><div class="s">${sous}</div>${ps}${info}`;
    const D = I.detail || {}, L = [];
    if (I.statut === 'estime') {
      if (typeof D.revenuImposable === 'number') L.push(['Revenu imposable estimé', eu(D.revenuImposable)]);
      if (typeof D.impot === 'number') L.push(['Impôt au barème, après réductions', eu(D.impot)]);
      if (typeof D.impotCapitaux === 'number') L.push(['Impôt sur les revenus financiers (prélèvement forfaitaire)', eu(D.impotCapitaux)]);
    }
    if (I.controleOk === true) L.push(['Contrôle : barème appliqué au revenu imposable de l’avis', 'même impôt']);
    if (I.corrige && typeof I.corrige.montant === 'number') L.push(['Recalcul de l’appli avec la déclaration corrective (à confirmer par l’avis corrigé)', eu(I.corrige.montant)]);
    // D133 (P11) : chiffre lu sur l'avis : dépliant « Sources » (rien n'est calculé), sources et contrôle à plat ; estimation : « Comment c'est calculé »
    const srcs = [I.source, I.corrige && I.corrige.source, ...(close ? AV.map((x) => x && x.detail) : [])].filter(Boolean).map((x) => `<div class="s">${ui.esc(x)}</div>`).join('');
    const lignesL = L.length ? `<div style="margin-top:6px">${L.map(([a, b]) => `<div class="mt"><div class="s">${ui.esc(a)}</div><div class="amt">${ui.esc(b)}</div></div>`).join('')}</div>` : '';
    h += close
      ? `<details class="cf-pli"><summary>Sources</summary><div class="s" style="margin-top:6px">Impôt sur le revenu net, tel qu’écrit sur l’avis d’impôt de l’année (après réductions et crédits) ; il ne change que par un avis corrigé.</div>${srcs}${lignesL}</details>`
      : `<details class="cf-pli"><summary>Comment c’est calculé</summary>${lignesL}`
      + '<div class="s" style="margin-top:6px">Estimation de l’appli : revenus de l’année connus dans les réglages, barème de l’impôt ; elle bouge jusqu’à l’avis d’impôt.</div>'
      + `<details class="cf-det"><summary class="s">Sources</summary>${srcs}</details></details>`;
    h += '</div>';
    if (!psConnu) return h;
    const p2 = `<div class="card pad cf-compta"><div class="t" style="font-weight:700">Prélèvements sociaux</div><div class="s">à part de l’impôt sur le revenu</div><div class="cf-gros" style="color:#1F2937">${eu(PS.montant)}${PS.statut === 'estime' ? tag : ''}</div><div class="s">${PS.statut === 'estime' ? `estimation · revenus ${ui.esc(I.an)}` : `lus sur l’avis d’impôt · revenus ${ui.esc(I.an)}`}</div></div>`;
    return `<div class="cf-duo">${h}${p2}</div>`;
  }
  racine.ComptaVues.carteImpot = carteImpot; // D127 (P5, R1) : même carte en haut de Résultats (D72 : un seul chemin)

  // D133 (P11, C2, C3) : « Relire N papiers d'impôts » : un seul texte, le même à l'Accueil, dans l'Agenda et dans Papiers, lu dans
  // d.documents_impot_a_lire (années et raisons, api/_chiffres_connus.js › impotsNonLus) ; chiffres encore à relire de l'année close
  // (« reste : … ») nommés tels qu'écrits dans la raison. Rien recalculé ; liste vide = pas de ligne.
  function impotsTache(IL, ui) {
    const L = Array.isArray(IL) ? IL.filter(Boolean) : [];
    if (!L.length) return null;
    const ans = [...new Set(L.map((x) => Number(x.an)).filter((a) => a > 0))].sort((x, y) => x - y);
    // D134 (P12) : années qui se suivent regroupées (« 2021 à 2025 ») ; sous-ligne courte, sans recopier les libellés de l'avis
    // (« votre avance ») : la liste des chiffres encore à relire reste dans « detail » (lu dans la raison, rien recalculé).
    const plage = (a) => (a.length > 2 && a[a.length - 1] - a[0] === a.length - 1 ? `${a[0]} à ${a[a.length - 1]}` : a.length > 1 ? `${a.slice(0, -1).join(', ')} et ${a[a.length - 1]}` : String(a[0] || ''));
    const tousJamais = L.every((x) => x.raison === 'jamais lu');
    const bas = (t) => (/^.[a-zà-ÿ]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t); // sigle (« CSG… ») gardé tel quel
    const restes = new Map();
    for (const x of L) {
      const r = String(x.raison || ''), i = r.indexOf('(reste : '), j = r.lastIndexOf(')');
      if (i >= 0 && j > i && Number(x.an) > 0) restes.set(Number(x.an), r.slice(i + 9, j).trim().split(', ').map(bas).join(', '));
    }
    const detail = [...restes].sort((a, b) => a[0] - b[0]).map(([a, t]) => `${a} : ${t}`).join(' ; ');
    const titre = `Relire ${pl(L.length, 'papier d’impôts', 'papiers d’impôts')}`;
    // Raisons mêlées : chaque raison avec ses années (« 2022 jamais lu · 2025 à comparer au papier »)
    const anDe = (f) => plage([...new Set(L.filter(f).map((x) => Number(x.an)).filter((a) => a > 0))].sort((x, y) => x - y));
    const aucunJamais = !L.some((x) => x.raison === 'jamais lu');
    const sous = tousJamais || aucunJamais
      ? `${ans.length ? `revenus ${plage(ans)} · ` : ''}${tousJamais ? 'jamais lus' : 'comparer les chiffres au papier'}`
      : [`${anDe((x) => x.raison === 'jamais lu')} jamais lu`, `${anDe((x) => x.raison !== 'jamais lu')} à comparer au papier`].map((t) => t.trim()).join(' · ');
    return { titre, sous, ...(detail ? { detail } : {}) };
  }
  racine.ComptaVues.impotsTache = impotsTache;

  // D128 (P6, A15, G7) : liste des tâches de l'année en cours, en données ; l'Accueil en fait des lignes, l'Agenda du perso ses tâches
  // « À faire maintenant » (une seule source, mêmes mots, mêmes nombres). Chaque nombre est lu dans d ; rien n'est additionné à l'écran.
  function tachesListe(ent, d, ui) {
    d = d || {};
    const foyer = !!(d._photo && d._photo.type === 'foyer');
    const b = d.banque || {}, t = d.total || {}, ps = b.parStatut || {}, T = [];
    const PL = ent && (ent.id === 'lmnp' || foyer) && racine.ComptaVues.papiersListes ? racine.ComptaVues.papiersListes(ent, d) : null; // D127 (P5, A3) : perso, même liste que Papiers
    const aJustifier = PL && PL.depenses.n != null ? PL.depenses.n : nb(b.aJustifier) != null ? nb(b.aJustifier) : nb(ps['à justifier']);
    const manque = PL && PL.manquants.casesConnues ? PL.manquants.cases.length : nb(t.manque) != null ? nb(t.manque) : nb(d.manquants);
    const add = (cle, c, ic, titre, sous, attrs) => T.push({ cle, c, ic, titre, sous, attrs });
    const cm = Array.isArray(b.comptesManquants) ? b.comptesManquants : [];
    if (cm.length) {
      const part = (x) => (x && x.partiels && typeof x.partiels === 'object' ? x.partiels : {});
      const mois = cm.reduce((a, x) => a + (Array.isArray(x && x.mois) ? x.mois.filter((k) => !part(x)[k]).length : 0), 0);
      const bouts = cm.reduce((a, x) => a + (Array.isArray(x && x.mois) ? x.mois.filter((k) => part(x)[k]).length : 0), 0);
      const detail = cm.slice(0, 3).map((x) => `${ui.esc(x && x.compte)}${Array.isArray(x && x.mois) ? ` (${x.mois.filter((k) => !part(x)[k]).length ? pl(x.mois.filter((k) => !part(x)[k]).length, 'mois', 'mois') : 'fin de mois'})` : ''}`).join(', ') + (cm.length > 3 ? '…' : '');
      add('releves', 'rouge', 'bank', mois || bouts ? `Ajouter ${[mois ? pl(mois, 'relevé manquant', 'relevés manquants') : '', bouts ? pl(bouts, 'fin de mois manquante', 'fins de mois manquantes') : ''].filter(Boolean).join(' et ')}` : `Relevés manquants sur ${pl(cm.length, 'compte', 'comptes')}`, detail, ' data-onglet="2"');
    }
    const nonLus = nb(b.nonLus);
    if (nonLus) add('nonlus', 'gris', 'search', `Regarder ${pl(nonLus, 'relevé', 'relevés')}`, 'Mal lus par l’appli', ' data-onglet="2"');
    if (manque) {
      const docs = [...new Set((Array.isArray(d.manquants) ? d.manquants : []).map((x) => x && (x.nomEcran || x.document)).filter(Boolean))];
      const detail = docs.length ? docs.slice(0, 2).map(ui.esc).join(' · ') + (docs.length > 2 ? '…' : '') : 'Voir l’onglet Papiers';
      add('papiers', 'rouge', 'doc', `${pl(manque, 'papier attendu', 'papiers attendus')}`, detail, ' data-onglet="2"');
    }
    const questions = nb(b.entrees && b.entrees.questions);
    if (aJustifier && foyer && PL && PL.depenses.ailleurs != null) {
      // D127 (P5, A3) : mêmes mots et même nombre que la tuile de Papiers (débits perso jugés avec la location meublée)
      add('depenses', 'ambre', 'bank', pl(aJustifier, 'dépense à trancher', 'dépenses à trancher'), 'pro ou perso · dans la location meublée', ' data-ent="lmnp"'); // D129 (P7) : mêmes mots que Papiers
    } else if (aJustifier) {
      add('justifier', 'ambre', 'bank', `Justifier ${pl(aJustifier, 'ligne du relevé', 'lignes du relevé')}`, questions ? `et dire ${questions > 1 ? 'ce que sont' : 'ce qu’est'} ${pl(questions, 'entrée d’argent', 'entrées d’argent')}` : 'Débits sans papier', ' data-onglet="2"');
    } else if (questions) {
      add('entrees', 'ambre', 'bank', `Dire ${questions > 1 ? 'ce que sont' : 'ce qu’est'} ${pl(questions, 'entrée d’argent', 'entrées d’argent')}`, 'Lues sur les relevés', ' data-onglet="2"');
    }
    if (foyer) for (const x of blocagesReleves(d, ui)) T.push(x); // D128 (P6, A14) : ce qui bloque le contrôle des relevés, avec verbe et nombres lus
    const aClasser = nb(t.a_classer) != null ? nb(t.a_classer) : nb(d.a_classer);
    // D128 (P6, A17) : perso : même sous-ligne que Papiers et l'Agenda
    if (aClasser) add('classer', 'bleu', 'box', `Ranger ${pl(aClasser, 'papier reçu pas reconnu', 'papiers reçus pas reconnus')}`, foyer ? 'dire ce que c’est, un papier à la fois' : 'Reçus, pas encore rangés', ' data-onglet="2"');
    if (foyer) {
      // D128 (relecture, MOYEN 1) : l'Agenda perso ne perd aucune tâche (D117) : papiers reçus à vérifier (liste d.a_verifier, comme Papiers)
      // et papiers d'entrées d'argent sans date limite (banque.entrees.piecesAttendues), nombres lus
      const av = Array.isArray(d.a_verifier) ? d.a_verifier : [];
      if (av.length) add('verifier', 'ambre', 'search', `Vérifier ${pl(av.length, 'papier reçu', 'papiers reçus')}`, 'lecture de l’appli à confirmer', ' data-onglet="2"');
      const pa = (b.entrees && Array.isArray(b.entrees.piecesAttendues) ? b.entrees.piecesAttendues : []).filter((x) => x && !x.limite);
      if (pa.length) add('pieces', 'ambre', 'doc', `Déposer ${pl(pa.length, 'papier d’entrée d’argent', 'papiers d’entrées d’argent')}`, 'un papier par entrée', ' data-onglet="2"');
    }
    const doublons = (Array.isArray(d.doublons) ? d.doublons : []).filter((x) => x && x.statut === 'doublon possible').length;
    if (doublons) add('doublons', 'violet', 'doc', `Vérifier ${pl(doublons, 'papier peut-être en double', 'papiers peut-être en double')}`, 'Même fournisseur, date et montant', ' data-onglet="2"');
    const sansFiche = nb(d.fiches_pieces && d.fiches_pieces.sans_fiche);
    if (sansFiche) add('sansfiche', 'gris', 'tag', `${pl(sansFiche, 'papier sans fiche', 'papiers sans fiche')}`, 'À lire par l’appli', ' data-onglet="2"');
    if (foyer) {
      // D127 (relecture) puis D128 (P6, A16) : papiers d'impôts à relire : années et raison lues dans d.documents_impot_a_lire (rien recalculé)
      const IL = Array.isArray(d.documents_impot_a_lire) ? d.documents_impot_a_lire : [];
      const TI = impotsTache(IL, ui);
      if (TI) add('impots', 'violet', 'search', TI.titre, TI.sous, ` data-action="pieces"${TI.detail ? ` title="${ui.esc('Chiffres à relire : ' + TI.detail)}"` : ''}`);
      // D128 (P6, G1, B6) : avis corrigé encore attendu de l'année close (d._photo.avisCorrigeAttendu, même fonction que sa carte)
      const AC = d._photo && d._photo.avisCorrigeAttendu;
      if (AC && AC.an) add('avisCorrige', 'bleu', 'up', `Déposer l’avis corrigé des revenus ${ui.esc(AC.an)}`, 'attendu après la déclaration corrective', ' data-action="deposer"');
    }
    return T;
  }
  // D128 (P6, A14) : « Contrôle des relevés : bloquant » remplacé par ses causes lues dans banque (api/_banque_juge.js), chacune avec un
  // verbe et ses nombres ; cause pas lisible = pas de ligne (jamais un mot vague). Règles « sans facture » : validées une fois sur /lmnp.
  function blocagesReleves(d, ui) {
    const b = d.banque || {}, an = (d._photo && d._photo.an) || d.annee || '', T = [];
    const RG = Array.isArray(b.reglesAValider) ? b.reglesAValider : [];
    if (RG.length) {
      const nR = new Set(RG.map((x) => x && x.regle).filter(Boolean)).size;
      if (nR) T.push({ cle: 'regles', c: 'ambre', ic: 'bank', titre: `Valider ${pl(nR, 'règle « sans facture »', 'règles « sans facture »')}`, sous: `${nR > 1 ? `${nR} règles couvrent` : '1 règle couvre'} ${pl(RG.length, 'ligne du relevé', 'lignes du relevé')} · à valider une fois ${nR > 1 ? 'chacune' : ''}, dans la location meublée`.replace(' ,', ','), /* D131 (P9, A22) : ce qui est validé, dit en clair */ attrs: ` data-lien="/lmnp?an=${encodeURIComponent(an)}"` });
    }
    const n = (k) => (Array.isArray(b[k]) ? b[k].length : 0);
    // D128 (relecture, FAIBLE) : aucun total additionné à l'écran : une seule liste = son nombre au titre ; plusieurs = chaque nombre lu en sous-ligne
    const parts = [[n('enRetard'), 'en retard'], [n('sansStatut'), 'sans statut'], [n('aConfirmer'), 'à confirmer'], [n('aVerifierControle'), 'contrôle à revoir']].filter(([k]) => k > 0);
    if (parts.length === 1) T.push({ cle: 'banque', c: 'ambre', ic: 'bank', titre: `Trancher ${pl(parts[0][0], 'ligne du relevé', 'lignes du relevé')}`, sous: parts[0][1], attrs: ' data-onglet="2"' });
    else if (parts.length) T.push({ cle: 'banque', c: 'ambre', ic: 'bank', titre: 'Trancher des lignes du relevé', sous: parts.map(([k, m]) => `${k} ${m}`).join(' · '), attrs: ' data-onglet="2"' });
    // D128 (relecture, MOYEN 2) : alertes d'ouverture de compte et de fin d'export (api/_banque_juge.js) : texte lu, jamais caché
    for (const [k, mot] of [['alertesOuverture', 'date d’ouverture à vérifier'], ['alertesFin', 'fin de relevé à vérifier']]) {
      const A = Array.isArray(b[k]) ? b[k].filter((x) => x && x.texte) : [];
      if (A.length) T.push({ cle: k, c: 'ambre', ic: 'search', titre: `Regarder ${pl(A.length, 'relevé', 'relevés')} : ${mot}`, sous: A.slice(0, 2).map((x) => ui.esc(x.texte)).join(' · ') + (A.length > 2 ? '…' : ''), attrs: ' data-onglet="2"' });
    }
    return T;
  }
  racine.ComptaVues.tachesFoyer = (ent, d, ui) => tachesListe(ent, d, ui);
  racine.ComptaVues.blocagesReleves = blocagesReleves;

  // Lot cases-locations-1 (écran 1 de la maquette validée le 28/12/2026) : la même carte pour la location meublée. Tout est lu dans la réponse
  // (api/_compta_cases_locations.js) ; une case qui a des lignes s'ouvre sur ses écritures ; « 0 justes » est toujours dit avec le contrôle qui manque.
  function carteLocation(c, ui, ouvertes) {
    const an = ui.esc(c.an_liasse), carte = (corps) => `<div class="card cp"><div class="pad"><div class="cp-t">Liasse ${an} · cases prouvées</div>${corps}</div>`;
    const jma = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; }, s = (t) => `<div class="s">${ui.esc(t)}</div>`;
    const n = c.sans_preuve, valider = (titre, sous) => (c.journal ? `<a class="card cp cp-va" href="/valider-annee?e=LMNP&an=${encodeURIComponent(c.an_liasse)}"><span class="cp-c"><span class="cp-n">${titre}</span><span class="s">${sous}</span></span><span aria-hidden="true">›</span></a>` : '');
    if (c.erreur) return `${carte(`<div class="s cp-err">${ui.esc(c.erreur)}</div>`)}</div>`;
    if (c.absente) return `${carte(s(c.note))}</div>`;
    if (c.valide_le) return `${carte(s(`Validée le ${jma(c.valide_le)}`))}</div>${valider('Voir l’année validée', 'Écritures figées')}`;
    if (c.a_refaire) return `${carte(`<div class="cp-x"><b>Calcul à refaire</b></div>${s(c.phrase)}`)}</div>${valider('Valider l’année', 'Ce qui bloque')}`;
    const lignes = (k) => `${k} ligne${k > 1 ? 's' : ''}`;
    // lot ouverture-locations-1 : écritures lues au clic (public/compta.js › lireCase), même dessin que les sociétés ; banque, papier et raison recopiés de la réponse
    const eurC = (n) => ui.eur(n / 100), sens = (y) => [y.debit ? `débit ${eurC(y.debit)}` : '', y.credit ? `crédit ${eurC(y.credit)}` : ''].filter(Boolean).join(' · '), jm = (d) => jma(d).slice(0, 5);
    const papierL = (p) => (p.id ? `<a class="cp-p" href="/api/home?op=pieces-ouvrir&id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">${ui.esc(p.nom || 'ouvrir le document')}</a>` : ui.esc(p.dit.replace(/^papier /, ''))); // « Papier : » est déjà écrit devant
    const ecritureL = (e) => `<div class="cp-e"><div><b>${ui.esc(jm(e.date))}</b> · ${ui.esc(e.lib || '')}</div>${e.lignes.map((y) => `<div class="cp-l">${ui.esc(y.compte)} · <b>${ui.esc(sens(y))}</b>${y.raison ? `<div class="s">À prouver : ${ui.esc(y.raison)}</div>` : ''}</div>`).join('')}`
      + `<div class="s">Banque : ${e.banque ? `ligne du ${ui.esc(jm(e.banque.date))} · ${ui.esc(sens(e.banque))}` : ui.esc(e.banque_dit)}</div><div class="s">Papier : ${e.papiers.map(papierL).join(' ; ')}</div></div>`;
    const corpsL = (x) => { const dt = (c._detail || {})[x.case]; return !dt || dt._enCours ? '<div class="s">Lecture des écritures…</div>' : dt.erreur ? `<div class="s cp-err">${ui.esc(dt.erreur)}</div>` : dt.ecritures.map(ecritureL).join(''); };
    const caseL = (x) => {
      const montant = [x.total_centimes === null ? '' : ui.eur(x.total_centimes / 100), x.lignes === 0 && x.montant_dit === 'aucune écriture' ? '' : x.montant_dit || ''].filter(Boolean).join(', ');
      const compte = !x.lignes ? '' : x.lignes_a_prouver ? `${x.lignes_a_prouver} sur ${lignes(x.lignes)} à prouver` : lignes(x.lignes);
      const raison = `${x.raison}${x.autres ? `, et ${x.autres} autre${x.autres > 1 ? 's' : ''} raison${x.autres > 1 ? 's' : ''}` : ''}`;
      const tete2 = `<span class="cp-c"><span class="cp-n">${ui.esc(x.case)}${x.libelle ? ` · ${ui.esc(x.libelle)}` : ''}</span><span class="s">${[montant, compte, raison].filter(Boolean).map((y) => ui.esc(y)).join(' · ')}</span></span><span class="tago cp-nw">à prouver</span>`;
      if (!x.lignes || !c.jeu) return `<div class="cp-r">${tete2}</div>`;
      const k2 = `${c.entite}|${c.an_liasse}|${x.case}`;
      return `<details class="cf-li cp-r" data-cp="${ui.esc(k2)}" data-cp-case="${ui.esc(x.case)}"${ouvertes && ouvertes.has(k2) ? ' open' : ''}><summary>${tete2}</summary><div class="cp-es">${corpsL(x)}</div></details>`;
    };
    const tete = `<div class="cp-x"><b>${ui.esc(c.compte.juste)}</b> justes sur ${ui.esc(c.total)}</div><div class="s">« juste » = une pièce ET une ligne de banque pour chaque écriture de la case. Contrôle pièce et banque pas encore fait.</div>`
      + `<div class="cp-bar" role="img" aria-label="${ui.esc(c.compte.a_prouver)} à prouver"><i class="cp-aprouver" style="flex:1"></i></div><div class="cp-leg"><span><i class="cp-aprouver"></i>${ui.esc(c.compte.a_prouver)} à prouver</span></div>${c.phrases.map(s).join('')}`;
    const pied = `<div class="cp-r"><span class="s">Calculé le ${jma(c.calcule_le)}. Certains changements depuis ne sont pas vus : papiers, prêts, soldes repris, plateformes, gérants, conciergerie, réglages.</span></div>`;
    return `${carte(tete)}${c.cases.map(caseL).join('')}<div class="cp-r"><span class="cp-c"><span class="cp-n">Bilan</span><span class="s">Pas encore calculé par l’appli</span></span><span class="cp-av">à venir</span></div>${pied}</div>${valider('Valider l’année', `${lignes(n)} sans preuve`)}`;
  }

  /**
   * Lot e48-carte (maquette validée par l'utilisateur le 23/12) : « Liasse <année> · cases prouvées », « X justes sur Y » (vue=cases-prouvees,
   * api/_compta_cases_prouvees.js). Rien de calculé ici : compteurs, raisons, dates, lignes et noms des pièces lus dans la réponse.
   */
  function carteCases(c, ui, ouvertes) {
    if (!c) return '';
    // année dite seulement quand la liasse lue est connue (l'année affichée n'est pas forcément celle de la liasse)
    const tete = (an) => `<div class="cp-t">${an ? `Liasse ${ui.esc(an)} · cases prouvées` : 'Liasse · cases prouvées'}</div>`;
    if (c._enCours) return `<div class="card pad cp">${tete('')}<div class="s">Lecture des preuves en cours…</div></div>`;
    if (c.sans_carte) return '';
    if (c.genre === 'location') return carteLocation(c, ui, ouvertes); // lot cases-locations-1
    // lot e48-carte-2 : erreur = phrase française de la réponse (ou de public/compta.js), affichée seule ; jamais le détail technique
    if (c.erreur) return `<div class="card pad cp">${tete(c.an_liasse || '')}<div class="s cp-err">${ui.esc(c.erreur)}</div></div>`;
    if (c.absente) return `<div class="card pad cp">${tete('')}<div class="s">${ui.esc(c.note || 'Pas de liasse rangée')}</div></div>`;
    // lot e48-carte-2 : calcul périmé = « Calcul à refaire », raisons en mots simples lues dans la réponse ; aucun compteur ni ancienne case
    if (c.a_refaire || c.a_jour === false) {
      const R = Array.isArray(c.raisons_perime) && c.raisons_perime.length ? c.raisons_perime : ['le calcul n’est plus à jour'];
      return `<div class="card pad cp">${tete(c.an_liasse || '')}<div class="cp-x"><b>Calcul à refaire</b></div><div class="s">Raison : ${R.map((x) => ui.esc(x)).join(' ; ')}.</div><div class="s">Les chiffres reviennent après le prochain passage réussi du robot « Journal de banque ».</div></div>`;
    }
    const n = c.compte || {}, total = Number(c.total) || 0, k = (x) => (Number.isInteger(x) ? x : 0);
    const parts = [['juste', k(n.juste), 'justes'], ['calcul', k(n.calcul), 'sans banque par nature'], ['zero', k(n.zero), 'à 0 sans écriture'], ['aprouver', k(n.a_prouver), 'à prouver'], ...(k(n.non_due) ? [['nondue', k(n.non_due), 'non à fournir']] : [])]; // non_due : lot liasse-chelsy-ameliorations-1
    const barre = total ? `<div class="cp-bar" role="img" aria-label="${parts.map((p) => `${p[1]} ${p[2]}`).join(', ')}">${parts.filter((p) => p[1]).map((p) => `<i class="cp-${p[0]}" style="flex:${p[1]}"></i>`).join('')}</div>` : '';
    const leg = `<div class="cp-leg">${parts.map((p) => `<span><i class="cp-${p[0]}"></i>${p[1]} ${p[2]}</span>`).join('')}</div>`;
    const eurC = (x) => ui.eur(x / 100);
    const sens = (y) => [y.debit ? `débit ${eurC(y.debit)}` : '', y.credit ? `crédit ${eurC(y.credit)}` : ''].filter(Boolean).join(' · ');
    const jm = (dt) => (/^\d{4}-\d{2}-\d{2}/.test(dt || '') ? `${dt.slice(8, 10)}/${dt.slice(5, 7)}` : '');
    // lot e48-carte-3 : écritures d'une case lues au clic (public/compta.js › lireCase), rangées dans c._detail[case]
    // lot e48-carte-5 : écriture sans banque par nature, dite selon sa source lue ; état inconnu (ancien écran) = rien de plus, jamais juste
    const NAT = { calcul: 'Sans banque par nature (calcul)', reprise: 'Repris de la clôture de l’an dernier (FEC de l’exercice précédent)', pv: 'Prouvé par le procès-verbal' };
    const ligneE = (e) => {
      const lignes = (e.lignes || []).map((y) => `<div>${ui.esc(y.compte)} · <b>${ui.esc(sens(y))}</b></div>`).join('');
      const banque = e.banque ? `Banque : ligne du ${ui.esc(jm(e.banque.date))}${sens(e.banque) ? ` · ${ui.esc(sens(e.banque))}` : ''}` : (NAT[e.etat] || '');
      // lot e48-carte-4 : pièce dont la fiche existe = lien vers le fichier (nouvel onglet), sur l'année de la liasse lue
      const lien = (p, t) => `<a class="cp-p" href="${ui.esc(`/api/compta-etat?s=${encodeURIComponent(c.entite)}&an=${encodeURIComponent(c.an_liasse)}&vue=piece-doc&doc=${encodeURIComponent(p.doc)}`)}" target="_blank" rel="noopener">${t}</a>`;
      const pieces = (e.pieces || []).map((p) => (p.fiche ? lien(p, p.nom ? ui.esc(p.nom) : 'ouvrir le document') : p.nom ? ui.esc(p.nom) : `nom non lu (${ui.esc(String(p.doc).split(':')[2] || 'document')})`));
      const sous = [banque, pieces.length ? `Pièce${pieces.length > 1 ? 's' : ''} : ${pieces.join(' ; ')}` : '', e.etat === 'a-prouver' && e.raison ? `À prouver : ${ui.esc(e.raison)}` : ''].filter(Boolean).join(' · ');
      return `<div class="cp-e"><div><b>${ui.esc(jm(e.date))}</b> · ${ui.esc(e.lib || '')}</div>${lignes}${sous ? `<div class="s">${sous}</div>` : ''}</div>`;
    };
    const corps = (x) => {
      const dt = (c._detail || {})[x.case];
      if (!dt || dt._enCours) return '<div class="s">Lecture des écritures…</div>';
      if (dt.erreur) return `<div class="s cp-err">${ui.esc(dt.erreur)}</div>`;
      return Array.isArray(dt.ecritures) ? dt.ecritures.map(ligneE).join('') : '<div class="s cp-err">Écritures illisibles. Ferme puis rouvre la case.</div>';
    };
    // valeur de l'appli telle que lue : euros arrondis pour un montant, sinon la valeur seule (nombre, coche, date)
    const valeur = (x) => (x.type_valeur && x.type_valeur !== 'montant' ? (x.appli === null || x.appli === undefined ? 'valeur non calculée' : ui.esc(String(x.appli)))
      : (typeof x.appli === 'number' ? ui.esc(ui.eur(x.appli)) : 'montant non calculé'));
    // lot FCI-34-ecart-2 : une seule phrase par situation (calculé, imprimé, écart en centimes lus de la réponse) à la place de la valeur ;
    // jamais « écart 0 € » pour un écart absent, jamais « calculé 0 € » sans ligne ; raison de la case non redite si l'écart la dit déjà
    const ent = (v) => typeof v === 'number' && Number.isInteger(v);
    const eurE = (c) => ui.esc(eurC(c));
    const ecartTxt = (c) => `écart ${c > 0 ? '+' : c < 0 ? '−' : ''}${ui.esc(ui.eur(Math.abs(c) / 100))}`;
    const comparaison = (x) => {
      if (x.type_valeur && x.type_valeur !== 'montant') return { texte: valeur(x) };
      const champs = ['calcule', 'imprime_centimes', 'ecart'];
      if (!champs.every((k) => k in x && (x[k] === null || ent(x[k])))) return { texte: `${valeur(x)} · écart non lu` };
      const imp = ent(x.imprime_centimes) ? `imprimé ${eurE(x.imprime_centimes)}` : null;
      if (x.aucune_ligne === true) return { texte: ['aucune ligne de l\'appli', imp, 'écart non calculé (case à prouver)'].filter(Boolean).join(' · ') };
      if (!ent(x.calcule)) return { texte: imp ? `montant non calculé · ${imp} · écart non calculé` : 'pas de comparaison' };
      const calc = `${x.calcule_repris === true ? 'repris' : 'calculé'} ${eurE(x.calcule)}${x.partiel === true ? ' (lignes connues)' : ''}`;
      if (!imp) {
        const r = String(x.raison_ecart || ''), q = x.etat === 'juste' ? '' : String(x.raison || '');
        if (!r || (q && q.includes(r))) return { texte: `${calc} · écart non calculé` }; // raison déjà dite par la raison de la case
        if (q && r.includes(q)) return { texte: `${calc} · écart non calculé : ${ui.esc(r)}`, dejaDit: true };
        const i = r.indexOf(' : '), tete = i > 0 ? r.slice(0, i) : r, queue = i > 0 ? r.slice(i + 3) : '';
        return { texte: `${calc} · écart non calculé : ${ui.esc(queue && q.includes(queue) ? tete : r)}` }; // fin de la raison déjà dans la raison de la case : dite une fois

      }
      return { texte: ent(x.ecart) ? `${calc} · ${imp} · ${ecartTxt(x.ecart)}` : `${calc} · ${imp} · écart non lu` };
    };
    const TAG = { juste: ['tagg', 'juste'], calcul: ['tagv', 'sans banque par nature'], 'non-due': ['tagv', 'non à fournir'], 'a-prouver': ['tago', 'à prouver'] }; // non-due : lot liasse-chelsy-ameliorations-1
    const caseH = (x) => {
      const t = TAG[x.etat] || TAG['a-prouver'], ne = Number.isInteger(x.n_ecritures) ? x.n_ecritures : 0;
      const fin = x.etat === 'juste' ? `${ne} écriture${ne > 1 ? 's' : ''}` : ui.esc(x.raison || '');
      const cmp = comparaison(x);
      const sous = cmp.dejaDit ? cmp.texte : `${cmp.texte} · ${fin}`;
      const tete2 = `<span class="cp-c"><span class="cp-n">${ui.esc(x.formulaire)} ${ui.esc(x.code)} · ${ui.esc(x.libelle || '')}</span><span class="s">${sous}</span></span><span class="${t[0]}">${t[1]}</span>`;
      if (!ne) return `<div class="cp-r">${tete2}</div>`;
      const k2 = `${c.entite}|${c.an_liasse}|${x.case}`; // case ouverte gardée par société et année seulement
      return `<details class="cf-li cp-r" data-cp="${ui.esc(k2)}" data-cp-case="${ui.esc(x.case)}"${ouvertes && ouvertes.has(k2) ? ' open' : ''}><summary>${tete2}</summary><div class="cp-es">${corps(x)}</div></details>`;
    };
    const L = Array.isArray(c.cases) ? c.cases : [];
    const vus = L.filter((x) => x.etat === 'juste' || x.etat === 'calcul' || x.etat === 'non-due'), ap = L.filter((x) => x.etat === 'a-prouver');
    const reste = ap.length ? `<details class="pap-plus cp-plus" data-cp="${ui.esc(`${c.entite}|${c.an_liasse}|a-prouver`)}"${ouvertes && ouvertes.has(`${c.entite}|${c.an_liasse}|a-prouver`) ? ' open' : ''}><summary>Voir les ${ap.length} cases à prouver, avec leur raison</summary>${ap.map(caseH).join('')}</details>` : '';
    return `<div class="card cp"><div class="pad">${tete(c.an_liasse)}<div class="cp-x"><b>${k(n.juste)}</b> justes sur ${total}</div><div class="s">« juste » = une pièce ET une ligne de banque pour chaque écriture de la case</div>${barre}${leg}</div>${vus.map(caseH).join('')}${reste}</div>`;
  }
  racine.ComptaVues.carteCases = carteCases;

  racine.ComptaVues.accueil = function (ent, d, ui) {
    d = d || {};
    const cp = carteCases(d._cases, ui, d._casesOuvertes);
    // D123 (lot P1) : perso (« foyer ») : impôt sur le revenu en haut (choix de Franck du 14/12), son accueil gardé, plus les échéances de son calendrier
    const foyer = !!(d._photo && d._photo.type === 'foyer');
    if (d._photo && !foyer) return cp + etatDesLieux(ent, d, ui);
    const b = d.banque || {};
    const t = d.total || {};
    const an = d.annee ? ' ' + ui.esc(d.annee) : '';
    const ps = b.parStatut || {};

    // Carte d'état : déclaration (Location meublée) ou comptes (autres), d'après banque.etat / banque.bloquant / total.manque lus.
    // D102 : location meublée seulement (relecture G1 : les autres entités gardent total.manque, leurs relevés sont dits à part)
    const PL = ent && (ent.id === 'lmnp' || foyer) && racine.ComptaVues.papiersListes ? racine.ComptaVues.papiersListes(ent, d) : null; // D127 (P5, A3) : perso, même liste que Papiers
    const aJustifier = PL && PL.depenses.n != null ? PL.depenses.n : nb(b.aJustifier) != null ? nb(b.aJustifier) : nb(ps['à justifier']);
    const manque = PL && PL.manquants.casesConnues ? PL.manquants.cases.length : nb(t.manque) != null ? nb(t.manque) : nb(d.manquants);
    let carte = '';
    if (b.etat || b.bloquant != null || manque != null) {
      const bloque = b.bloquant === true || /impossible|bloquant/i.test(String(b.etat || ''));
      const reste = (manque || 0) + (aJustifier || 0) > 0;
      const tag = bloque ? `<span class="tagr">${ent && ent.id === 'lmnp' ? 'Pas encore prête' : 'Pas encore prêts'}</span>` : reste ? '<span class="tago">À compléter</span>' : '<span class="tago">À vérifier</span>';
      const titre = (ent && ent.id === 'lmnp' ? 'Déclaration' : 'Comptes') + an;
      const sous = b.etat ? `Contrôle des relevés : ${ui.esc(b.etat)}` : reste ? 'Des papiers ou des lignes restent à fournir' : 'État de la déclaration pas lu : à vérifier';
      carte = `<div class="card" style="display:flex;align-items:center;padding:16px"><div><span>${tag}</span><div class="t" style="margin-top:8px">${titre}</div><div class="s">${sous}</div></div><span class="btn" data-onglet="2">Voir</span></div>`;
    }

    // À faire : une ligne par sujet présent dans d, avec son nombre lu (D128 : liste unique, tachesListe).
    const C = ui.COUL;
    const lignes = tachesListe(ent, d, ui).map((x) => ui.row(C[x.c][0], C[x.c][1], x.ic, x.titre, x.sous, x.attrs));
    const afaire = ui.H('À faire') + (lignes.length ? `<div class="card">${lignes.join('')}</div>` : '<div class="card pad"><div class="s">Aucune tâche trouvée dans l’état reçu : à vérifier.</div></div>');

    // En chiffres : compteurs de total, tels quels.
    const le = d.calcule_le || (d.controle && d.controle.le) || (b.generique && b.generique.maj) || '';
    const st = [[t.ok, 'reçus', C.vert[1]], [t.manque, 'attendus', C.rouge[1]], [t.a_verifier, 'reçus à vérifier', C.ambre[1]], [t.a_classer, 'reçus pas reconnus', C.bleu[1]], [t.a_venir, 'à venir', C.gris[1]]]
      .filter(([n]) => typeof n === 'number');
    const chiffres = st.length ? ui.H('En chiffres', le ? `chiffres du ${ui.esc(ui.jm(le))}` : '') + ui.stat(st) : '';

    if (foyer) {
      const p = d._photo, mob = racine.ComptaVues.exercices ? racine.ComptaVues.exercices(d, p.an || d.annee, ui) : '';
      const tete = (mob ? `<div class="ext mob-seul" style="margin-bottom:10px">${mob}</div>` : '') + ui.H('En un coup d’œil', '') + carteImpot(ui, p);
      // D127 (P5, A8, A11) : année close déposée (avis lu) : rien « à faire » ni « à vérifier » (règle de Franck du 09/12, comme LMNP D88)
      // D131 (P9, X6, A19, A13, X8) : année close : même bandeau que Papiers et l'Agenda, lien vers le parcours, dates de l'année lues
      // (d._photo.datesAnnee, même fonction que le Bilan), cartes espacées
      if (p.close) {
        const anC = ui.esc(p.an || d.annee || ''), DA = (Array.isArray(p.datesAnnee) ? p.datesAnnee : []).filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) && x.quoi);
        const band = `<div class="card pad" style="margin-bottom:12px"><span class="tagg">Année ${anC} close</span><div class="s" style="margin-top:6px">Déclaration déposée et avis d’impôt lu.</div></div>`;
        const parc = `<div class="card" style="margin-top:12px">${ui.row(C.vert[0], C.vert[1], 'doc', `Voir le parcours de la déclaration ${anC}`, 'papiers, cases, dépôt et avis', ' data-onglet="4"')}</div>`;
        const dates = DA.length ? ui.H('Dates de l’année', '') + `<div class="card">${DA.map((x) => ui.row(C.vert[0], C.vert[1], 'cal', ui.esc(x.quoi), `${ui.esc(ui.dateFr(x.date))} · fait`)).join('')}</div>` : '';
        return band + tete + parc + dates;
      }
      // D127 (P5, A1, A5) puis D128 (P6, A14-A17) : tâches de tachesListe (mêmes que l'Agenda), plus de ligne « Contrôle des relevés : <état> »
      const af = ui.H('À faire') + (lignes.length ? `<div class="card">${lignes.join('')}</div>` : '<div class="card pad"><div class="s">Aucune tâche trouvée dans l’état reçu : à vérifier.</div></div>');
      return tete + af + prochaines(d, p, ui) + ui.pills();
    }
    return carte + afaire + chiffres + ui.pills();
  };
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.accueil;
})(typeof window !== 'undefined' ? window : globalThis);
