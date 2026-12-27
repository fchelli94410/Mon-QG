// Écran Compta v4, onglet « Agenda » (09/12/2026, maquettes validées par Franck, D47 ; liste unique par date limite : C3, lot D66).
// Pur et testable : ComptaVues.agenda(ent, d, ui) → HTML. d = réponse de etat_lmnp ou etat_gestion.
// Rien n'est écrit en dur : chaque nom, nombre, mois ou date vient d'un champ de d. Aucune date limite
// n'est inventée : seules les lignes qui ont un champ « limite » (ou une date du calendrier) sont datées ; les autres vont sous « Sans date ».
(function (racine) {
  const tab = (x) => (Array.isArray(x) ? x : []);
  const nb = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const pl = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
  // Une ligne de banque arrive en objet { date, montant } ou, dans certains résumés, en tableau [date, montant, note].
  const montantDe = (x) => (Array.isArray(x) ? Number(x[1]) : x && Number(x.montant));
  const sommeLignes = (l) => tab(l).reduce((a, x) => a + (Number.isFinite(montantDe(x)) ? montantDe(x) : 0), 0);
  // D107 (K7) : « N lignes · X » (au lieu de « somme des N lignes : X ») ; une seule ligne : « montant : X »
  const sommeTexte = (ui, l) => (tab(l).length > 1 ? `${tab(l).length} lignes · ${ui.eur(sommeLignes(l))}` : `montant : ${ui.eur(sommeLignes(l))}`);
  const aDesMontants = (l) => tab(l).some((x) => Number.isFinite(montantDe(x)));
  // D109 (M4) : pièces attendues des entrées d'argent (relevés de versement des plateformes, api/_lmnp_entrees.js) : « justificatifs à déposer »
  const justifs = (n) => `${pl(n, 'justificatif d’entrée d’argent', 'justificatifs d’entrées d’argent')} à déposer`;

  // « 2026-10 » → « oct. » (avec l'année si elle diffère de celle de d).
  function nomMois(ui, m, annee) {
    const s = String(m || ''), i = Number(s.slice(5, 7)) - 1;
    if (!/^\d{4}-\d{2}/.test(s) || i < 0 || i > 11) return ui.esc(s);
    return ui.MOIS[i] + (annee && s.slice(0, 4) !== String(annee) ? ' ' + s.slice(0, 4) : '');
  }
  // Liste de mois → « févr. à juil., oct. » (suites de mois regroupées) ; mois lus en partie → « du 27/10 au 31/10 ».
  function moisTexte(ui, c, annee) {
    const mois = tab(c && c.mois).map(String).sort(), parts = (c && c.partiels) || {}, res = [];
    const rang = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
    let i = 0;
    while (i < mois.length) {
      const m = mois[i], p = parts[m];
      if (p && tab(p.manque).length) {
        res.push(tab(p.manque).map((r) => (tab(r).length === 2 ? `du ${ui.jm(r[0])} au ${ui.jm(r[1])}` : nomMois(ui, m, annee))).join(', '));
        i++; continue;
      }
      let j = i;
      while (j + 1 < mois.length && !parts[mois[j + 1]] && rang(mois[j + 1]) === rang(mois[j]) + 1) j++;
      res.push(j - i >= 2 ? `${nomMois(ui, mois[i], annee)} à ${nomMois(ui, mois[j], annee)}` : mois.slice(i, j + 1).map((x) => nomMois(ui, x, annee)).join(', '));
      i = j + 1;
    }
    return res.join(', ');
  }

  // D63 : qui fait chaque tâche. Règles lues dans d._photo.quiFait (config/calendrier.json › quiFait, par api/_compta_etat.js
  // › calendrierDe) ; rien en dur ici. Règles pas encore reçues = rien affiché ; tâche sans règle = « à vérifier ».
  const reglesQui = (d) => (d && d._photo && d._photo.quiFait) || null;
  const libQui = (QF, fp) => { const L = (QF && QF.libelles) || {}; return String((fp && L[fp]) || L.aVerifier || ''); };
  const reglePapier = (QF, collecte) => {
    const pc = (QF && QF.taches && QF.taches.papiers && QF.taches.papiers.parCollecte) || {}, c = String(collecte || '');
    return (c && (pc[c] || (c.startsWith('pc:') ? pc.pc : c.startsWith('robot:') ? pc.robot : null))) || null;
  };
  // Texte « qui le fait » d'une règle : libellé, geste ou raison, preuve (fichier de code) et préparation par l'appli.
  function quiTexte(ui, QF, r) {
    if (!QF) return '';
    if (!r) return ui.esc(libQui(QF, null));
    let t = `<b>${ui.esc(libQui(QF, r.faitPar))}</b>${r.geste ? ' : ' + ui.esc(r.geste) : ''}${r.raison ? ` (${ui.esc(r.raison)})` : ''}`;
    const p = r.prepare;
    if (p) t += ` · préparation${p.quoi ? ' (' + ui.esc(p.quoi) + ')' : ''} : ${ui.esc(libQui(QF, p.faitPar))}${p.raison ? ` (${ui.esc(p.raison)})` : ''}`;
    const preuves = [r.preuve, p && p.preuve].filter(Boolean);
    if (preuves.length) t += `<br><small style="color:#4B5563">Preuve : ${preuves.map(ui.esc).join(' ; ')}</small>`;
    return t;
  }

  // Pastille « qui le fait » (D63) : D107 (K6) : UNE seule étiquette par tâche, « toi », « l'appli » ou « toi + l'appli » (libellés lus dans
  // config/calendrier.json › quiFait.libelles), couleur fixe par étiquette ; le détail (raison, preuve) reste replié dans « Sources ».
  // « pas encore automatique » = c'est toi qui le fais (« toi ») ; une règle absente (même une seule) = « à vérifier », rien deviné.
  const ROLE = { toi: 'toi', pasAuto: 'toi', appli: 'appli', avecToi: 'avecToi' };
  function pastilles(ui, QF, regles) {
    if (!QF) return '';
    const vus = new Set();
    let inconnu = false;
    for (const r of regles) {
      if (!r || !ROLE[r.faitPar]) { inconnu = true; continue; }
      vus.add(ROLE[r.faitPar]);
      const p = r.prepare;
      if (p) { if (ROLE[p.faitPar]) vus.add(ROLE[p.faitPar]); else inconnu = true; }
    }
    const k = inconnu || !vus.size ? 'aVerifier' : vus.has('avecToi') || (vus.has('toi') && vus.has('appli')) ? 'avecToi' : vus.has('appli') ? 'appli' : 'toi';
    return `<span class="ag2-qui q-${k}" data-qui>${ui.esc(libQui(QF, k))}</span>`;
  }

  // Aide « Comment faire » de chaque sorte de tâche : une puce, 10 mots au plus (règle C2).
  const ETAPES = {
    releves: ['Ouvre l’espace en ligne de la banque.', 'Télécharge les mois indiqués, en PDF.', 'Clique sur « Déposer » pour les ajouter.'],
    papiers: ['Retrouve chaque papier : où chercher, dans le détail.', 'Garde-le en PDF ou en photo lisible.', 'Clique sur « Déposer » pour l’ajouter.'],
    justifier: ['Ouvre Papiers, puis « dépenses à justifier ».', 'Retrouve la facture : même date, même montant.', 'Clique sur « Déposer » pour l’ajouter.'],
    entrees: ['Ouvre Papiers, puis « Sources ».', 'Dis à Claude ce qu’est chaque entrée.'],
    pieces: ['Retrouve le papier de chaque entrée d’argent.', 'Clique sur « Déposer » pour l’ajouter.'],
    nonlus: ['Ouvre Papiers, puis « Sources ».', 'Vérifie chaque relevé cité.'],
    verifier: ['Ouvre Papiers et regarde chaque papier cité.', 'Dis à Claude ce qui ne va pas.'],
    classer: ['Ouvre Papiers et choisis un papier.', 'Dis où le ranger.'],
    regles: ['Ouvre la location meublée, « Règles sans facture ».', 'Regarde les exemples de chaque règle.', 'Clique sur « Je valide ».'],
    impots: ['Ouvre chaque papier d’impôts cité.', 'Demande à Claude de relire ses chiffres.'],
    avisCorrige: ['Retrouve l’avis corrigé sur impots.gouv.', 'Clique sur « Déposer » pour l’ajouter.'],
    depenses: ['Ouvre la location meublée, « dépenses à justifier ».', 'Dis pour chaque ligne : pro ou perso.', 'Une fois perso, aucun papier à garder.'], // D131 (P9) : explication venue de Papiers // D129 (relecture) : perso = trancher, pas de papier
  };

  // D128 (P6, A15, G7) : perso : « À faire maintenant » = les tâches de l'Accueil (ComptaVues.tachesFoyer, une seule source, mêmes
  // mots et mêmes nombres), chacune avec son bouton. Qui le fait : règle lue (config/calendrier.json) ; règles « sans facture » et avis
  // corrigé : toi (seule la personne valide une règle, écran des marchands ; seul l'avis des impôts fait foi).
  const CLE_AG = { depenses: 'justifier', banque: 'justifier', impots: 'verifier' };
  const QUI_PERSO = { regles: { faitPar: 'toi', raison: 'chaque règle se valide une fois, après avoir regardé ses exemples', preuve: 'public/marchands.js' }, avisCorrige: { faitPar: 'toi', raison: 'avis envoyé par les impôts après la déclaration corrective' }, depenses: { faitPar: 'toi', raison: 'seule la personne sait si une dépense d’un compte perso est pro ou perso (D39, D129)' } };
  function tachesPerso(ent, d, ui) {
    const QF = reglesQui(d), V = racine.ComptaVues;
    if (!V.tachesFoyer) return taches(d, ui);
    const voir = '<span class="pill" data-onglet="2">Voir dans Papiers</span>', dep = `<span class="pill dark" data-action="deposer">${ui.ic('up', 14)}Déposer</span>`;
    const acts = (x) => (x.cle === 'regles' ? `<span class="pill"${x.attrs}>Valider les règles</span>` : x.cle === 'depenses' && x.attrs ? `<span class="pill"${x.attrs}>Trancher pro ou perso</span>` : x.cle === 'impots' ? '<span class="pill" data-action="pieces">Voir les papiers d’impôts</span>'
      : x.cle === 'avisCorrige' ? dep : x.cle === 'releves' || x.cle === 'papiers' ? dep + voir : voir);
    return V.tachesFoyer(ent, d, ui).map((x) => {
      const k = CLE_AG[x.cle] || x.cle, r = [QUI_PERSO[x.cle] || (QF ? (QF.taches || {})[k] || null : null)];
      return { cle: x.cle, ic: x.ic, titre: x.titre, sous: x.sous, regles: r, etapes: ETAPES[x.cle] || ETAPES[k], acts: acts(x), qui: QF ? quiTexte(ui, QF, r[0]) : '' };
    });
  }

  // Tâches sans date limite, lues dans d (ordre : relevés, papiers, lignes à justifier, puis le reste).
  // Les papiers et pièces qui ont une date « limite » sont des lignes datées à part (jamais comptés deux fois).
  function taches(d, ui) {
    const b = d.banque || {}, e = b.entrees || {}, annee = d.annee, T = [], QF = reglesQui(d);
    const regle = (cle) => [QF ? (QF.taches || {})[cle] || null : null];
    const comptes = tab(b.comptesManquants).filter((c) => c && (c.compte || tab(c.mois).length));
    if (comptes.length) {
      const nMois = comptes.reduce((a, c) => a + tab(c.mois).length, 0);
      T.push({
        cle: 'releves', ic: 'bank',
        titre: comptes.length === 1 ? `Ajouter ${pl(nMois, 'relevé', 'relevés')} du compte ${ui.esc(comptes[0].compte)}` : `Ajouter les relevés de ${comptes.length} comptes`,
        sous: comptes.length === 1 ? moisTexte(ui, comptes[0], annee) || 'mois à vérifier' : comptes.map((c) => `${ui.esc(c.compte || 'compte à vérifier')} ${moisTexte(ui, c, annee) || 'mois à vérifier'}`).join('<br>'),
        details: b.etat ? [`État du contrôle : ${ui.esc(b.etat)}`] : [], regles: regle('releves'),
      });
    }
    const manq = tab(d.manquants).filter((m) => m && !m.limite && !tab(m.debits).length); // D102 (relecture M5) : justificatifs du mois = « Justifier N lignes », comme Papiers
    if (manq.length) {
      const docs = [...new Set(manq.map((m) => m.nomEcran || m.document).filter(Boolean))];
      T.push({
        cle: 'papiers', ic: 'doc',
        titre: `Déposer ${pl(manq.length, 'papier attendu', 'papiers attendus')}`,
        sous: docs.slice(0, 2).map(ui.esc).join(', ') + (docs.length > 2 ? '…' : ''),
        details: manq.slice(0, 5).map((m) => ui.esc(m.nomEcran || m.document || 'papier à vérifier') + (m.libelle ? ` · ${ui.esc(m.libelle)}` : '') + (m.ou ? ` · où : ${ui.esc(m.ou)}` : '')).concat(manq.length > 5 ? [`+ ${pl(manq.length - 5, 'autre', 'autres')}`] : []),
        regles: QF ? manq.map((m) => reglePapier(QF, m.collecte)) : [], qui: QF ? quiPapiers(ui, QF, manq) : '',
      });
    }
    const aj = tab(b.aJustifier).length ? tab(b.aJustifier) : tab(b.aJustifierListe), nAj = aj.length || nb(b.parStatut && b.parStatut['à justifier']);
    // D106 (G4) : même mot que l'Accueil et Papiers (« dépenses »)
    if (nAj) T.push({ cle: 'justifier', ic: 'tag', titre: `Justifier ${pl(nAj, 'dépense', 'dépenses')}`, sous: aj.length && aDesMontants(aj) ? sommeTexte(ui, aj) : 'une ligne à la fois', regles: regle('justifier') });
    const q = tab(e.questions);
    if (q.length) T.push({ cle: 'entrees', ic: 'mail', titre: `${pl(q.length, 'entrée d’argent', 'entrées d’argent')} à expliquer`, sous: aDesMontants(q) ? sommeTexte(ui, q) : 'une question à la fois', regles: regle('entrees') });
    const pa = tab(e.piecesAttendues).filter((p) => p && !p.limite);
    // D109 (M4) : ces pièces sont les relevés de versement des plateformes à ranger (api/_lmnp_entrees.js › « pièce attendue », CONSIGNE_PIECES_LMNP)
    if (pa.length) T.push({ cle: 'pieces', ic: 'doc', titre: justifs(pa.length), sous: aDesMontants(pa) ? sommeTexte(ui, pa) : 'un papier par entrée', regles: regle('pieces') });
    const nl = tab(b.nonLus);
    if (nl.length) T.push({ cle: 'nonlus', ic: 'search', titre: nl.length > 1 ? `${nl.length} relevés lus en partie ou pas lus` : '1 relevé lu en partie ou pas lu', sous: [...new Set(nl.map((x) => x && x.raison).filter(Boolean))].slice(0, 2).map(ui.esc).join(', ') || 'à vérifier', regles: regle('nonlus') });
    const av = tab(d.a_verifier);
    if (av.length) T.push({ cle: 'verifier', ic: 'search', titre: `Vérifier ${pl(av.length, 'papier reçu', 'papiers reçus')}`, sous: [...new Set(av.map((x) => x.nomEcran || x.document).filter(Boolean))].slice(0, 2).map(ui.esc).join(', ') || 'à vérifier', regles: regle('verifier') });
    const ac = tab(d.a_classer);
    if (ac.length) T.push({ cle: 'classer', ic: 'box', titre: `Ranger ${pl(ac.length, 'papier reçu pas reconnu', 'papiers reçus pas reconnus')}`, sous: 'dire ce que c’est, un papier à la fois', regles: regle('classer') });
    for (const x of T) { x.etapes = ETAPES[x.cle]; if (x.qui === undefined) x.qui = QF ? quiTexte(ui, QF, x.regles[0]) : ''; }
    return T;
  }

  // Papiers attendus : nombre de papiers par « qui le fait » (règle de leur collecte), puis chaque règle avec sa raison et sa preuve.
  function quiPapiers(ui, QF, manq) {
    const g = new Map();
    for (const m of manq) { const r = reglePapier(QF, m.collecte), k = r ? JSON.stringify(r) : ''; g.set(k, { r, n: ((g.get(k) || {}).n || 0) + 1 }); }
    return [...g.values()].map((x) => `${pl(x.n, 'papier', 'papiers')} : ${quiTexte(ui, QF, x.r)}`).join('<br>');
  }

  // Lignes datées : seulement les dates « limite » données par d (papiers attendus, papiers d'entrées d'argent) et le calendrier fiscal.
  function datees(d, ui) {
    const L = [], QF = reglesQui(d);
    for (const m of tab(d.manquants)) if (m && m.limite && !tab(m.debits).length) { // D167 : justificatifs du mois = « Justifier N lignes » (jamais deux fois)
      const r = QF ? reglePapier(QF, m.collecte) : null;
      L.push({ cle: 'papier', ic: 'doc', date: String(m.limite), t: ui.esc(m.nomEcran || m.document || 'papier à vérifier') + (m.libelle ? ` · ${ui.esc(m.libelle)}` : ''), sous: m.ou ? `où : ${ui.esc(m.ou)}` : '', regles: QF ? [r] : [], qui: QF ? quiTexte(ui, QF, r) : '', etapes: ETAPES.papiers });
    }
    const parDate = {};
    for (const p of tab(d.banque && d.banque.entrees && d.banque.entrees.piecesAttendues)) if (p && p.limite) (parDate[p.limite] = parDate[p.limite] || []).push(p);
    for (const [date, l] of Object.entries(parDate)) {
      const r = QF ? (QF.taches || {}).pieces || null : null;
      L.push({ cle: 'pieces', ic: 'doc', date, t: justifs(l.length), sous: aDesMontants(l) ? sommeTexte(ui, l) : '', regles: QF ? [r] : [], qui: QF ? quiTexte(ui, QF, r) : '', etapes: ETAPES.pieces });
    }
    // D58 : déclarations et paiements de l'année (calendrier fiscal de l'appli, sources citées), lus avec l'état des lieux.
    const p = d._photo || {};
    for (const c of tab(p.calendrier)) if (c && c.date) L.push({ cle: 'calendrier', ic: 'cal', cal: true, date: String(c.date), t: ui.esc(c.quoi || 'échéance'), note: c.noteEcran ? ui.esc(c.noteEcran) : c.aConfirmer ? 'à confirmer' : '', estimee: !c.confirmee, /* D115 (F5) : note courte ; la raison complète va dans « Sources » */ source: [c.aConfirmer, c.source, c.sourcePeriodicite ? `périodicité de TVA lue : ${c.sourcePeriodicite}` : ''].filter(Boolean).map(ui.esc).join(' ; '), /* D113 : la CA3 de N-1 cite le régime de N-1 */ regles: QF ? [c.quiFait || null] : [], qui: QF ? quiTexte(ui, QF, c.quiFait || null) : '', lien: c.lien || null, /* D117 (G-3) : aide lue en config, échappée */ etapes: tab(c.etapes).length ? tab(c.etapes).map((e) => ui.esc(e)) : undefined });
    return L.sort((a, b) => a.date.localeCompare(b.date));
  }
  // Ancienne forme, reprise par l'état des lieux de l'accueil (D53) : { date, t, cal, note, source, qui }.
  const echeances = (d, ui) => datees(d || {}, ui).map((x) => ({ date: x.date, t: x.t, cal: !!x.cal, estimee: !!x.estimee, note: [x.note, x.estimee ? 'date estimée' : ''].filter(Boolean).join(' · '), source: x.source || '', qui: x.qui, lien: x.lien || null })); // D122 (C4, A-4) : estimee à part, l'Accueil ne garde que « date estimée »

  // D106 (G2) : boutons par type d'élément : à déposer = « Déposer » + « Voir dans Papiers » ; à traiter dans Papiers = « Voir dans
  // Papiers » ; échéance que l'appli prépare (règle « qui le fait » lue) = « Voir ce qui est prêt » (onglet Bilan comptable).
  const BANQUE = /(?<![\p{L}])(banques?|bancaires?|banquiers?|relev[ée]s?)(?![\p{L}])/iu;
  const DEPOSER = { papier: 1, pieces: 1, releves: 1, papiers: 1, justifier: 1 };
  const DANS_PAPIERS = { entrees: 1, nonlus: 1, verifier: 1, classer: 1 };
  function boutons(x, ui, QF) {
    if (x.acts != null) return x.acts; // D128 (P6) : tâches du perso, bouton donné avec la tâche
    const voir = '<span class="pill" data-onglet="2">Voir dans Papiers</span>';
    if (DEPOSER[x.cle]) return `<span class="pill dark" data-action="deposer">${ui.ic('up', 14)}Déposer</span>${voir}`;
    if (DANS_PAPIERS[x.cle]) return voir;
    // D108 (L5) : rendez-vous dont le titre parle de banque ou de relevés = « Voir les relevés » (onglet Papiers) ; les autres : aucun bouton
    if (x.rdv) return BANQUE.test(String(x.titreBrut || '')) ? '<span class="pill" data-onglet="2">Voir les relevés</span>' : '';
    // D109 (M3) : lien d'une échéance lu dans config/calendrier.json (echeances[].lien : texte du bouton et adresse https), bouton secondaire
    const L = x.lien && /^https:\/\/[^\s"<>]+$/.test(String(x.lien.url || '')) && x.lien.texte ? `<a class="pill ag2-lien" href="${ui.esc(x.lien.url)}" target="_blank" rel="noopener">${ui.esc(x.lien.texte)}</a>` : '';
    if (x.cle === 'calendrier' && QF && tab(x.regles).some((r) => r && ((r.faitPar === 'appli') || (r.prepare && r.prepare.faitPar === 'appli')))) return '<span class="pill" data-onglet="4">Voir ce qui est prêt</span>' + L;
    return L;
  }

  const MOIS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const jour = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) / 864e5;

  // Style de l'onglet (texte fin, fond clair, une couleur d'action, rouge = retard), ajouté une fois dans la page.
  const CSS = '.ag2-som{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 6px}.ag2-som span{font-size:13px;color:#4B5563}.ag2-som span+span::before{content:"· ";color:#9CA3AF}.ag2-som b{font-weight:700;margin-right:3px}.ag2-som .r b{color:#B3442B}'
    + '.ag2-g{margin-top:18px}.ag2-gh{display:flex;align-items:baseline;gap:8px;padding:0 4px 8px;border-bottom:1px solid #DDE0E5;margin-bottom:10px}.ag2-gh span{font-size:15px;font-weight:700}.ag2-gh em{font-style:normal;font-size:13px;color:#4B5563;margin-left:auto}.ag2-gh.r span,.ag2-gh.r em{color:#B3442B}'
    + '.ag2-it{display:flex;gap:12px;padding:14px 14px 12px;border-top:1px solid #F0F1F4}.ag2-it:first-child{border-top:0}.ag2-pt{width:10px;height:10px;border-radius:50%;flex:none;margin-top:6px;background:#C9CDD4}.ag2-retard .ag2-pt{background:#B3442B}.ag2-proche .ag2-pt{background:#E3A33B}'
    + '.ag2-rb{flex:1;min-width:0}.ag2-r1{display:flex;align-items:flex-start;gap:10px}.ag2-tt{font-size:15px;font-weight:600;line-height:1.3;flex:1}.ag2-dt{font-size:12px;font-weight:600;white-space:nowrap;border-radius:20px;padding:3px 9px}.ag2-dt-r{background:#FDECEA;color:#B3442B}.ag2-dt-a{background:#FFF4E0;color:#9A6212}.ag2-dt-l{background:#EEF0F3;color:#3B3F47}'
    + '.ag2-r2{font-size:13px;color:#4B5563;margin-top:3px;line-height:1.35}.ag2-r3{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.ag2-qui{display:inline-flex;align-items:center;font-size:12px;font-weight:600;border-radius:20px;padding:3px 9px;background:#EEF0F3;color:#3B3F47}.q-toi{background:#E5E7EB;color:#1F2937}.q-avecToi{background:#EAF1FD;color:#2463CF}.q-appli{background:#F1ECFB;color:#5A48BE}.q-aVerifier{background:#fff;color:#4B5563;box-shadow:inset 0 0 0 1px #C9CDD4}'
    + '.ag2-how{background:#F7F8FA;border-radius:12px;padding:12px 14px;margin-top:12px}.ag2-how p{font-size:13px;font-weight:700;color:#1A1C21;margin:0 0 6px}.ag2-it ul{list-style:none;margin:6px 0 0;padding:0}.ag2-it li{font-size:13px;color:#3B3F47;padding:2px 0 2px 14px;position:relative;line-height:1.4}.ag2-it li:before{content:"";position:absolute;left:2px;top:9px;width:5px;height:5px;border-radius:50%;background:#9CA3AF}'
    + '.ag2-acts{display:flex;gap:8px;margin-top:12px}.ag2-r3{align-items:center;margin-top:4px}.ag2-r3 .ag2-r2{flex:1 1 220px;margin:0}.ag2-r3 .ag2-acts{margin:0 0 0 auto}.ag2-it details{margin-top:8px}.ag2-it details li{font-size:13px;color:#4B5563}.ag2-st{font-size:13px;font-weight:700;color:#1A1C21;margin:8px 0 0}'
    + '.ag2-qui.ag2-late{background:#FDECEA;color:#B3442B}a.pill.ag2-lien{text-decoration:none;color:inherit}.ag2-sources{margin:18px 4px 0}.ag2-sources ul{list-style:none;margin:6px 0 0;padding:0}.ag2-sources li{font-size:13px;color:#4B5563;padding:3px 0;line-height:1.4}';
  function ajouteStyle() {
    if (typeof document === 'undefined' || document.getElementById('ag2-css')) return;
    const s = document.createElement('style'); s.id = 'ag2-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  racine.ComptaVues = racine.ComptaVues || {};
  racine.ComptaVues.echeances = echeances;
  // C3 (lot D66, 09/12/2026) : une seule liste triée par date limite ; retards en haut (rouge, « en retard de N jours ») ;
  // date sur chaque ligne ; sans date à la fin ; la 1re ligne garde « Comment faire » déplié, les autres replié ; qui le fait sur chaque ligne.
  racine.ComptaVues.agenda = function (ent, d, ui) {
    d = d || {};
    ajouteStyle();
    const QF = reglesQui(d), p = d._photo || {};
    // D102 (correction 7) : année close figée : ses échéances sont passées ; celles de l'année en cours sont dans son agenda
    if (p.close || d.annee_close) {
      const cour = (tab(d._annees).find((x) => x && !x.close) || {}).an, anC = ui.esc(p.an || d.annee || '');
      // D131 (P9, G9, G5, G6) : perso : l'avis corrigé encore attendu est suivi dans l'agenda de l'année en cours (ligne grise, sans
      // action ici) ; dates de l'année lues (d._photo.datesAnnee, même fonction que le Bilan) ; plus de « ses »
      const AC = p.type === 'foyer' && p.impot && Array.isArray(p.impot.aVerifier) ? p.impot.aVerifier.find((x) => x && x.texte === 'Avis corrigé attendu') : null;
      let h = `<div class="card pad"><span class="tagg">Année ${anC} close</span><div class="s" style="margin-top:6px">Toutes les déclarations ${anC} sont faites${AC ? '.' : ' : plus d’échéance pour cette année.'}</div>`;
      // D132 (P10, G10) : un seul lien vers l'année en cours, le bouton « Voir l'agenda » ; la sous-ligne le dit sans « › »
      if (AC) h += `<div class="s" style="margin-top:8px;color:#4B5563">Avis corrigé attendu${AC.corrective ? ` (corrective du ${ui.esc(AC.corrective)})` : ''}${cour ? ` · suivi dans l’agenda ${ui.esc(cour)}` : ''}</div>`;
      h += `${cour ? `<div class="ag2-acts"><span class="pill" data-an="${ui.esc(cour)}">Voir l’agenda ${ui.esc(cour)}</span></div>` : ''}</div>`;
      const DA = tab(p.datesAnnee).filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) && x.quoi);
      if (DA.length) h += ui.H('Dates de l’année', '') + `<div class="card">${DA.map((x) => `<div class="ag2-it"><span class="ag2-pt" style="background:#2E9E62"></span><div class="ag2-rb"><div class="ag2-r1"><span class="ag2-tt">${ui.esc(x.quoi)}</span><span class="ag2-dt ag2-dt-l">${ui.esc(ui.dateFr(x.date))}</span></div><div class="ag2-r3"><span class="tagv">fait</span></div></div></div>`).join('')}</div>`;
      return h;
    }
    // Retard d'un papier : par rapport au dernier calcul lu dans d (état figé à cette date) ; calendrier et rendez-vous : aujourd'hui.
    const calcul = String(d.calcule_le || (d.controle && d.controle.le) || '').slice(0, 10);
    const auj = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 10);
    const L = datees(d, ui).map((x) => ({ ...x, ref: calcul && !x.cal ? calcul : auj }));
    for (const r of tab(p.rdv)) if (r && r.debut && String(r.debut).slice(0, 10) >= auj) {
      const hm = String(r.debut).slice(11, 16), heure = !r.journee && String(r.debut).length > 10 ? ' à ' + ui.esc(hm.endsWith(':00') ? hm.slice(0, 2).replace(/^0/, '') + ' h' : hm.replace(/^0/, '').replace(':', ' h ')) : ''; // D115 (F5) : « à 15 h »
      L.push({ cle: 'rdv', ic: 'cal', rdv: true, date: String(r.debut).slice(0, 10), ref: auj, t: ui.esc(r.titre || 'Rendez-vous'), titreBrut: String(r.titre || ''), sous: 'rendez-vous' + heure, regles: [] });
    }
    // Relecture D109 : le retard reste mesuré au dernier calcul (un papier dû depuis a pu être déposé : rien déduit d'un état ancien)
    for (const x of L) { x.date = x.date.slice(0, 10); x.retard = /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.date < x.ref ? jour(x.ref) - jour(x.date) : 0; }
    L.sort((a, b) => (b.retard > 0) - (a.retard > 0) || a.date.localeCompare(b.date));
    // Lot agenda-calendrier-frais-1 : papiers non lus = aucune tâche (inconnues, dit par la page) ; type de la liste des entités si l'état des lieux manque
    const S = (d._sansPapiers ? [] : (p.type || d._type) === 'foyer' ? tachesPerso(ent, d, ui) : taches(d, ui)).map((x) => ({ ...x, t: x.titre, date: '' }));
    // D115 (F5) : les tâches sans date (les vraies actions du moment) viennent juste après les retards, sous « À faire maintenant »
    // D116 (G-2) : une échéance d'aujourd'hui ou de demain passe en tête de « À faire maintenant » (la vraie urgence d'abord)
    const urge = (x) => !x.retard && x.date && jour(x.date) - jour(x.ref) <= 1;
    const tout = [...L.filter((x) => x.retard), ...L.filter(urge).map((x) => ({ ...x, urgent: true })), ...S, ...L.filter((x) => !x.retard && !urge(x))];
    // Rendez-vous Outlook non lus (panne, copie pas rafraîchie, état des lieux absent) : dit, jamais supposés absents
    const rdvNonLus = (p.agenda && p.agenda !== 'ok') || p._echec || p._ratee ? '<p class="copie">Rendez-vous Outlook non relus : à vérifier dans ton agenda.</p>' : p._enCours && !p.copie ? '<p class="copie">Lecture des rendez-vous Outlook en cours.</p>' : '';
    if (!tout.length && d._sansPapiers) return `<p class="copie">Aucune échéance datée au calendrier ; relevés et papiers non lus.</p>${rdvNonLus}`;
    if (!tout.length) {
      const etatB = d.banque && d.banque.etat ? ui.esc(d.banque.etat) : '';
      let h = `<div class="card"><div class="ext"><span class="tago">À vérifier</span></div><div style="padding:0 16px 14px"><div class="t">Aucune tâche trouvée dans l’état reçu</div><div class="s">${etatB ? `Contrôle des relevés : ${etatB}` : 'Aucun relevé manquant, papier attendu ni ligne à justifier n’est listé.'}</div></div></div>`;
      if (p.calendrierErreur) h += `<p class="copie">Calendrier des déclarations non lu : ${ui.esc(p.calendrierErreur)}</p>`;
      return h + rdvNonLus;
    }
    const sources = [];
    const courtTitre = (t) => String(t || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const ligne = (x) => {
      const proche = !x.retard && x.date && jour(x.date) - jour(x.ref) <= 7;
      const ecart = x.date && !x.retard ? jour(x.date) - jour(x.ref) : null, bientot = ecart === 0 ? 'aujourd’hui' : ecart === 1 ? 'demain' : ''; // D115 (F5) : urgence dite en mots
      const dt = x.retard ? `<span class="ag2-dt ag2-dt-r">en retard de ${pl(x.retard, 'jour', 'jours')} · ${ui.esc(ui.dateFr(x.date))}</span>`
        : x.date ? `<span class="ag2-dt ${bientot ? 'ag2-dt-r' : proche ? 'ag2-dt-a' : 'ag2-dt-l'}">${bientot ? bientot + ' · ' : ''}${ui.esc(ui.dateFr(x.date))}${x.estimee ? ' · estimée' : ''}</span>` : ''; // D107 (K8) : plus de pastille « sans date » (le titre du groupe suffit)
      const sous = [x.sous, x.note].filter(Boolean).join(' · ');
      // D109 (M1) : étiquette rouge « en retard » sur chaque tâche en retard (en tête de liste)
      // D115 (F5) : un rendez-vous a aussi son étiquette : « toi + l'appli » s'il porte sur les banques ou les relevés (l'appli prépare), sinon « toi »
      const qui = (x.retard ? '<span class="ag2-qui ag2-late">en retard</span>' : '') + (x.rdv ? (QF ? `<span class="ag2-qui q-${BANQUE.test(String(x.titreBrut || '')) ? 'avecToi' : 'toi'}" data-qui>${ui.esc(libQui(QF, BANQUE.test(String(x.titreBrut || '')) ? 'avecToi' : 'toi'))}</span>` : '') : pastilles(ui, QF, x.regles.length ? x.regles : [null]));
      const lis = (a) => '<ul>' + a.map((e) => `<li>${e}</li>`).join('') + '</ul>';
      // D106 (G2) : mêmes boutons sur tous les éléments d'un même type (plus seulement le 1er) ; « Comment faire » replié
      const acts = boutons(x, ui, QF);
      const det = [...tab(x.details), x.qui ? (tab(x.regles).some(Boolean) ? `Qui le fait : ${x.qui}` : x.qui) : '', x.source ? `Source : ${x.source}` : ''].filter(Boolean);
      // D109 (M2) : sur la carte, un dépliant « Comment faire » seulement s'il y a un texte d'aide ; ses sources vont dans le seul
      // dépliant « Sources » du bas de page (une ligne par tâche : titre court : sources), mêmes textes, rien perdu
      if (det.length) sources.push(`${courtTitre(x.t)} : ${det.join(' · ')}`);
      // D133 (P11, G8) : tâche sur 2 lignes : titre et date, puis sous-ligne ; étiquette « qui » et bouton sur une même ligne (bouton à droite)
      const aide = x.etapes ? `<details class="ag2-aide"><summary>Comment faire</summary>${lis(x.etapes)}</details>` : '';
      // D134 (P12, G8) : 2 lignes : titre et date, puis sous-ligne à gauche avec étiquette « qui » et bouton à droite sur la même ligne
      const bas = sous || qui || acts ? `<div class="ag2-r3">${sous ? `<div class="ag2-r2">${sous}</div>` : ''}${qui}${acts ? `<div class="ag2-acts">${acts}</div>` : ''}</div>` : '';
      return `<div class="ag2-it${x.retard ? ' ag2-retard' : proche ? ' ag2-proche' : ''}" data-tache="${x.cle}" data-date="${ui.esc(x.date)}"><span class="ag2-pt"></span><div class="ag2-rb">`
        + `<div class="ag2-r1"><span class="ag2-tt">${x.t}</span>${dt}</div>${bas}`
        + aide + '</div></div>';
    };
    // Groupes : En retard, puis un groupe par mois, puis Sans date.
    const G = [];
    tout.forEach((x) => {
      const k = x.retard ? 'retard' : x.urgent || !x.date ? 'sans-date' : x.date.slice(0, 7);
      let g = G[G.length - 1];
      if (!g || g.k !== k) G.push(g = { k, l: [] });
      g.l.push(ligne(x));
    });
    const titre = (k) => (k === 'retard' ? 'En retard' : k === 'sans-date' ? 'À faire maintenant' : /^\d{4}-\d{2}$/.test(k) && MOIS_LONG[Number(k.slice(5)) - 1] ? MOIS_LONG[Number(k.slice(5)) - 1].replace(/^./, (c) => c.toUpperCase()) + ' ' + k.slice(0, 4) : ui.esc(k));
    // D117 (G-1) : mêmes nombres que les sections affichées (l'échéance urgente remontée compte dans « à faire maintenant », plus dans « à venir »)
    const nR = L.filter((x) => x.retard).length, nU = L.filter(urge).length, nV = L.length - nR - nU, nM = S.length + nU;
    let h = ui.H('Toutes les échéances', 'par date limite')
      + '<div class="ag2-som">' + (nR ? `<span class="r"><b>${nR}</b> en retard</span>` : '') + (nV ? `<span><b>${nV}</b> à venir</span>` : '') + (nM ? `<span><b>${nM}</b> à faire maintenant</span>` : '') + '</div>'
      + (L.some((x) => x.estimee) ? '<p class="s" style="margin:0 4px 4px">Dates marquées « estimée » : d’après le calendrier fiscal, à confirmer.</p>' : '');
    h += G.map((g) => `<section class="ag2-g" data-groupe="${ui.esc(g.k)}"><div class="ag2-gh${g.k === 'retard' ? ' r' : ''}"><span>${titre(g.k)}</span><em>${g.l.length}</em></div><div class="card">${g.l.join('')}</div></section>`).join('');
    if (sources.length) h += `<details class="ag2-aide ag2-sources"><summary>Sources</summary><ul>${sources.map((e) => `<li>${e}</li>`).join('')}</ul></details>`;
    if (p.calendrierErreur) h += `<p class="copie">Calendrier des déclarations non lu : ${ui.esc(p.calendrierErreur)}</p>`;
    return h + rdvNonLus;
  };
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.agenda;
})(typeof window !== 'undefined' ? window : globalThis);
