// Écran Compta v4, onglet « Résultats » (2e onglet). D61 (09/12/2026, demande de Franck : « est-ce que mon LMNP me fait gagner
// de l'argent ou m'en fait perdre ? … il manque le remboursement de prêt … et pareil pour chaque appartement ») : en haut ce que la
// location meublée rapporte vraiment à la fin du dernier mois clos (loyers − dépenses − mensualités de prêt − impôts), puis une
// carte par appartement, les mois en vert ou rouge, et la même période de l'année d'avant si elle est lue.
// Tout vient de d._photo.cashflow (api/_compta_cashflow.js, centimes) : rien n'est calculé ici hors l'écriture des montants.
// Retirés de cet onglet (D61) : dépenses à justifier, mois après mois des relevés, toutes les lignes, entrées d'argent et
// détail des calculs (onglet Papiers) ; le résultat imposable (onglet Bilan comptable). Pur et testé (tests/compta-bilan.test.js).
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const pl = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const liste = (v) => (Array.isArray(v) ? v : []);
  const MOIS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const VERT = '#2E9E62', ROUGE = '#B3442B', GRIS = '#6B7280';
  // Remarque 6 de Franck (09/12 22 h 04) : « argent réel » devient le terme pro « Trésorerie nette » (cash-flow net de la location)
  const TITRE_TRESO = '<div class="t" style="font-weight:700">Trésorerie nette</div><div class="s">ce que la location meublée rapporte vraiment</div>';
  const nombre = (v) => typeof v === 'number' && isFinite(v);
  // D91 : chaque montant est un bouton vers sa fiche (public/compta-fiches.js) ; sans ce fichier, le montant reste du texte
  const BC = (ui, chiffre, attrs, html) => (racine.ComptaVues.boutonChiffre ? racine.ComptaVues.boutonChiffre(ui, chiffre, attrs, html) : html);
  /** Montant signé en centimes : « +1 234,00 € » ou « −56,00 € ». */
  const signe = (ui, c) => (nombre(c) ? `${c >= 0 ? '+' : '−'}${ui.eur(Math.abs(c) / 100)}` : '—');
  const sortie = (ui, c) => (nombre(c) ? `${c > 0 ? '−' : ''}${ui.eur(Math.abs(c) / 100)}` : '—');
  const couleur = (c) => (c >= 0 ? VERT : ROUGE);
  const ligne = (lib, val, coul, gras) => `<div class="mt"><div class="s">${gras ? `<b>${lib}</b>` : lib}</div><div class="amt"${coul ? ` style="color:${coul}"` : ''}>${val}</div></div>`;
  // Lot D66 (C2, Franck 09/12/2026) : ce qui manque = une puce par point (texte court, numéros et sources repliés), dit une seule
  // fois, en haut ; les mois et les appartements ne le répètent pas. alertes (api/_compta_cashflow.js), sinon manques (vieille copie).
  // D79 : ce qui manque, replié (« N points à compléter ») ; liste vide mais chiffre pas définitif = un point « à vérifier »
  const ilManque = (ui, x) => { const l = Array.isArray(x.alertes) ? x.alertes : liste(x.manques); return ui.aCompleter(l.length ? l : ['à vérifier']); };
  /** Doutes sans effet sur le chiffre (ex. identité d'un prêt dont les échéances sont lues) : repliés ; rien pour une année close. */
  const doutes = (ui, cf, close) => { const D = liste(cf.doutes); return D.length && !close ? `<details class="cf-av" style="margin-top:8px"><summary class="s" style="cursor:pointer">${D.length > 1 ? `${D.length} points` : '1 point'} à vérifier, sans effet sur le chiffre</summary>${ui.puces(D, 'gris')}</details>` : ''; };

  /** Les 4 composantes, dans l'ordre du calcul. */
  function decomposition(ui, x) {
    return ligne('Loyers encaissés', BC(ui, 'treso.loyers', {}, signe(ui, x.loyers)), VERT)
      + ligne('Dépenses payées', BC(ui, 'treso.depenses', {}, sortie(ui, x.depenses)))
      + ligne('Prêts (mensualités complètes)', BC(ui, 'treso.pret', {}, sortie(ui, x.pret)))
      + ligne('Impôts (taxe foncière, CFE)', BC(ui, 'treso.impots', {}, sortie(ui, x.impots)));
  }

  /** Le chiffre phare : vert ou rouge s'il est complet ; sinon (D79) la somme de ce qui est lu, sombre, pastille « provisoire », manques repliés. */
  function phare(ui, cf, an, close) {
    const T = cf.total || {}, M = Number(cf.dernierMoisClos) || 0;
    if (!M) return `<div class="card pad cf-phare">${TITRE_TRESO}<div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">Aucun mois fini en ${ui.esc(an)} : le premier chiffre arrive à la fin de janvier.</div></div>`;
    const periode = M === 12 ? `année ${ui.esc(an)} entière` : `de janvier à fin ${MOIS_LONG[M - 1]} ${ui.esc(an)}`;
    const gros = T.complet ? `<div class="cf-gros" style="color:${couleur(T.reste)}">${BC(ui, 'treso.reste', {}, signe(ui, T.reste))}</div><div class="s">${T.reste >= 0 ? 'La location meublée te fait gagner de l’argent' : 'La location meublée te coûte de l’argent'} · ${periode}</div>`
      : `<div class="cf-gros" style="color:#374151">${BC(ui, 'treso.reste', {}, signe(ui, T.reste))}${ui.provisoire()}</div><div class="s">${periode} · chiffre provisoire, sur ce qui est lu</div>${ilManque(ui, cf)}`;
    return `<div class="card pad cf-phare">${TITRE_TRESO}${gros}${doutes(ui, cf, close)}<details class="cf-pli"><summary>Détail du calcul</summary><div style="margin-top:6px">${decomposition(ui, T)}</div>${achatsNote(ui, T.achats)}<div class="s" style="margin-top:6px">Trésorerie nette = loyers − dépenses − mensualités de prêt prélevées − impôts.</div></details></div>`; // D103 : gros chiffre + phrase, le calcul replié
  }

  /** Achats à amortir comptés en sortie : leur paiement (compte ou déblocage du prêt) n'est pas lu, dit à part (relecture du 09/12, M10). */
  // Remarque 3 de Franck (09/12 22 h 04 : « ça veut dire quoi ? ») : phrase réécrite en mots simples, même chiffre (cashflowLMNP › achats)
  const achatsNote = (ui, c) => (nombre(c) && c > 0 ? `<div class="s" style="margin-top:6px">Les dépenses comprennent ${ui.eur(c / 100)} d’achats durables (mobilier, travaux), amortis en comptabilité. S’ils ont été payés avec le prêt, cet argent n’est pas sorti de ton compte.</div>` : '');

  /** DC41 : dépenses par famille (catégorie du registre), lues dans cashflowLMNP ; rien n'est additionné ici. */
  const familles = (ui, F, bien) => (liste(F).length ? `<div class="cf-fam">${liste(F).map((f) => `<div class="mt"><div class="s">${ui.esc(f.nom)}</div><div class="amt" style="font-size:13px">${BC(ui, 'famille', { bien, famille: f.nom }, sortie(ui, f.montant))}</div></div>`).join('')}</div>` : '');
  /** DC42 : résultat comptable d'un appartement (api/_compta_etat.js, registre : loyers − charges − amortissements). */
  const comptableDe = (p, nom) => { const x = liste(p && p.biens).find((y) => y && y.nom === nom); return x && nombre(x.resultatComptable) ? x.resultatComptable : null; };
  // D90 (Franck 13/12 : « ça dépasse ») : les 2 chiffres tiennent toujours dans la carte : colonnes qui passent l'une sous l'autre
  // quand la carte est étroite, pastille « provisoire » sous le chiffre (public/compta.css .cf-2)
  const deuxChiffres = (ui, reel, complet, rc, bien) => `<div class="cf-2">`
    + `<div><div class="s">Trésorerie nette</div>${complet ? `<div class="cf-moyen" style="color:${couleur(reel)}">${BC(ui, 'bien.reste', { bien }, signe(ui, reel))}</div>` : `<div class="cf-moyen" style="color:#374151">${BC(ui, 'bien.reste', { bien }, signe(ui, reel))}</div>`}</div>` // D103 : « provisoire » dit une fois, dans l'en-tête
    + `<div><div class="s">Résultat comptable</div>${rc == null ? `<div class="cf-moyen" style="color:${GRIS}">—</div><div class="s">à vérifier</div>` : `<div class="cf-moyen" style="color:${couleur(rc)}">${BC(ui, 'comptable.bien', { bien }, signe(ui, rc))}</div>`}</div></div>`;

  /** Une carte par appartement (remarques 4 et 5 de Franck, 09/12 22 h 04) : en haut les deux chiffres séparés (trésorerie nette,
   * résultat comptable, DC42) ; le détail (loyers, dépenses, prêt, impôts, familles DC41) est replié. */
  function cartes(ui, cf, p) {
    const B = liste(cf.biens);
    if (!B.length) return '';
    // D103 (note de forme du 13/12) : légende et « provisoire » dits une seule fois, dans l'en-tête
    const prov = B.some((b) => !b.complet) ? ' · trésorerie en gris = provisoire' : '';
    return ui.H('Chaque appartement', `trésorerie nette jusqu’au dernier mois fini · résultat comptable de l’année${prov}`) + '<div class="biens">' + B.map((b) => {
      const pret = b.pretAVerifier ? '<span style="color:#9A6212">prêt à vérifier</span>' : BC(ui, 'bien.pret', { bien: b.nom }, sortie(ui, b.pret));
      // Libellé de la part écrit dans les réglages (partLibelle : « part louée », « part du studio dans le prêt commun »…), jamais deviné (M7)
      const parts = liste(b.prets).filter((p) => p.quotePart != null).map((p) => `${ui.esc(p.partLibelle || 'part retenue')} ${String(p.quotePart).replace('.', ',')} %`);
      // Lot D66 (C2) : la raison de « incomplet » est dite une seule fois, en haut (Il manque) ; la carte ne la répète pas
      return `<div class="card pad"><div class="t">${ui.esc(b.nom)}</div>${deuxChiffres(ui, b.reste, b.complet, comptableDe(p, b.nom), b.nom)}`
        + '<details class="cf-pli"><summary>Détail</summary>'
        + ligne('Loyers', BC(ui, 'bien.loyers', { bien: b.nom }, signe(ui, b.loyers)), VERT) + ligne('Dépenses', BC(ui, 'bien.depenses', { bien: b.nom }, sortie(ui, b.depenses)))
        + ligne(`Prêt${parts.length ? ` (${parts.join(', ')})` : ''}`, pret) + ligne('Impôts', BC(ui, 'bien.impots', { bien: b.nom }, sortie(ui, b.impots)))
        + achatsNote(ui, b.achats)
        + (liste(b.familles).length ? `<div class="s" style="font-weight:600;margin-top:8px">Dépenses par famille</div>${familles(ui, b.familles, b.nom)}` : '')
        + (b.note ? `<div class="s" style="margin-top:4px">${ui.esc(b.note)}</div>` : '')
        + '</details></div>';
    }).join('') + '</div>';
  }

  /** Section repliable (remarque 4 de Franck : « sections repliables, listes courtes ») : titre et chiffre clé visibles, le reste replié. */
  const pli = (titre, resumeTxt, corps) => (corps ? `<details class="card cf-sec"><summary><span class="t">${titre}</span><span class="s">${resumeTxt || ''}</span></summary><div class="cf-corps">${corps}</div></details>` : '');

  /** C1 (lot D66, Franck 09/12/2026) : une ligne courte par mois, le plus récent d'abord : loyers, dépenses, prêts, impôts, reste ;
   * montant partiel visible même si le mois est incomplet (gris, « incomplet ») ; mois sans ligne de loyer au registre (année
   * ouverte) = « loyers pas encore saisis », jamais 0,00 €. La raison est dite une seule fois, au-dessus (Il manque). */
  function mois(ui, cf) {
    const L = liste(cf.mois);
    if (!L.length) return '';
    const rows = L.slice().reverse().map((m) => {
      const i = Number(String(m.mois).slice(5, 7)) - 1;
      const nom = MOIS_LONG[i] ? MOIS_LONG[i].charAt(0).toUpperCase() + MOIS_LONG[i].slice(1) : ui.esc(m.mois);
      const c = m.complet ? couleur(m.reste) : '#C9CCD3';
      const loyers = m.loyersSaisis === false ? 'loyers pas encore saisis' : `loyers ${signe(ui, m.loyers)}`;
      const detail = `${loyers} · dépenses ${sortie(ui, m.depenses)} · prêts ${sortie(ui, m.pret)} · impôts ${sortie(ui, m.impots)}`;
      const amt = m.complet ? `<div class="amt" style="color:${couleur(m.reste)}">${BC(ui, 'mois.reste', { mois: m.mois }, signe(ui, m.reste))}</div>`
        : `<div class="amt" style="color:${GRIS}">${BC(ui, 'mois.reste', { mois: m.mois }, signe(ui, m.reste))}<div class="s" style="text-align:right">partiel</div></div>`;
      return `<div class="mt"><div style="display:flex;gap:10px;align-items:center"><span style="width:10px;height:10px;border-radius:50%;background:${c};flex:none"></span><div><div class="t">${nom}</div><div class="s">${detail}</div></div></div>${amt}</div>`;
    });
    const hm = cf.horsMois; // lignes datées de l'année seule : total = somme des mois + cette ligne
    if (hm && nombre(hm.reste)) rows.unshift(`<div class="mt"><div><div class="t">Lignes datées de l’année seule</div><div class="s">loyers ${signe(ui, hm.loyers)} · dépenses ${sortie(ui, hm.depenses)} · impôts ${sortie(ui, hm.impots)} · sans mois, comptées dans le total</div></div><div class="amt">${signe(ui, hm.reste)}</div></div>`);
    const gris = L.some((m) => !m.complet) ? '<div class="pad" style="padding-bottom:4px"><div class="s">Mois en gris : partiels (points à compléter en haut).</div></div>' : '';
    const rouges = L.filter((m) => m.complet && m.reste < 0).length, verts = L.filter((m) => m.complet && m.reste >= 0).length;
    const partiels = L.filter((m) => !m.complet).length; // D102 (chiffre « à vérifier » de l'audit) : les mois partiels sont comptés aussi
    return pli('Mois après mois', `trésorerie nette de chaque mois · ${verts} en vert, ${rouges} en rouge${partiels ? `, ${partiels} partiel${partiels > 1 ? 's' : ''} (gris)` : ''}`, gris + rows.join(''));
  }

  /** Même période de l'année d'avant, seulement si elle est lue. */
  function comparaison(ui, cf, n1, n1Erreur) {
    if (n1Erreur && !(n1 && n1.total)) return ui.H('Comparé à l’année d’avant') + `<div class="card pad">${ui.puces([{ texte: 'Comparaison impossible : réessayer plus tard', detail: n1Erreur }])}</div>`; // panne dite (M3), raison repliée (C2)
    if (!n1 || !n1.total || !n1.dernierMoisClos) return '';
    const M = n1.dernierMoisClos, a = cf.total || {}, b = n1.total;
    const per = M === 12 ? 'année entière' : `janvier à fin ${MOIS_LONG[M - 1]}`;
    const col = (v, ok) => (ok ? v : `<span style="color:${GRIS}">—</span>`);
    const tr = (lib, x, y, gras) => `<tr><td>${gras ? `<b>${lib}</b>` : lib}</td><td class="amt">${x}</td><td class="amt">${y}</td></tr>`;
    const dep = (t) => (nombre(t.depenses) && nombre(t.impots) ? t.depenses + t.impots : null);
    return pli(`Comparé à ${ui.esc(n1.an)}`, per, `<div class="pad"><table class="cf-comp"><tr><th></th><th>${ui.esc(n1.an)}</th><th>${ui.esc(cf.an)}</th></tr>`
      + tr('Loyers encaissés', signe(ui, b.loyers), signe(ui, a.loyers))
      + tr('Dépenses et impôts', sortie(ui, dep(b)), sortie(ui, dep(a)))
      + tr('Prêts', col(sortie(ui, b.pret), b.complet), col(sortie(ui, a.pret), a.complet))
      + tr('Trésorerie nette', col(`<span style="color:${couleur(b.reste)}">${signe(ui, b.reste)}</span>`, b.complet), col(`<span style="color:${couleur(a.reste)}">${signe(ui, a.reste)}</span>`, a.complet), true)
      + `</table>${!b.complet ? `<div class="s" style="margin-top:6px;color:#6B7280">${ui.esc(n1.an)} provisoire</div>${ilManque(ui, n1)}` : ''}</div>`);
  }

  /** D'où viennent les chiffres : registre, relevés, chaque prêt avec son papier. */
  function sources(ui, p, cf) {
    const S = liste(cf.sources);
    return pli('D’où viennent les chiffres', 'registre, relevés, prêts', `<div class="pad"><div class="s">Loyers, dépenses et impôts : registre${p.registre ? ` « ${ui.esc(p.registre)} »` : ''}${p.lu_le ? `, lu le ${ui.esc(ui.dateFr(p.lu_le))}` : ''} (dépenses : part de la location, achats à amortir compris, intérêts du prêt retirés car déjà dans la mensualité). Mensualités : débits lus sur les relevés bancaires pointés.</div>${S.map((x) => `<div class="s" style="margin-top:4px">${ui.esc(x)}</div>`).join('')}</div>`);
  }

  /**
   * DC42 : le résultat comptable de la location (même carte en 1re page et dans Résultats). Année close : cases LUES de la liasse
   * corrigée (api/_compta_etat.js › fiscalDefinitif) ; sinon le registre (api/_compta_etat.js › photo, total.resultatComptable).
   */
  const FORMULE = (liasse) => `<div class="s" style="margin-top:6px">Résultat comptable = loyers − charges − impôts − intérêts − amortissements${liasse ? ' (liasse, arrondie à l’euro)' : ', année entière'}.</div>`;
  function comptableCarte(ui, p, an) {
    const FD = p.close && p.fiscalDefinitif && typeof p.fiscalDefinitif.resultat === 'number' ? p.fiscalDefinitif : null;
    const CP = FD && FD.comptable && typeof FD.comptable.resultat === 'number' ? FD.comptable : null, TT = p.total || {}, F = p.fiscal || {};
    const sg = (c) => (nombre(c) ? `${c > 0 ? '+' : c < 0 ? '−' : ''}${ui.eur(Math.abs(c) / 100)}` : '— (à vérifier)');
    const so = (c) => (nombre(c) ? `${c > 0 ? '−' : ''}${ui.eur(Math.abs(c) / 100)}` : '— (à vérifier)');
    let h = '<div class="card pad cf-compta"><div class="t" style="font-weight:700">Résultat comptable</div><div class="s">ce que la comptabilité retient (amortissements compris)</div>';
    if (CP) {
      h += `<div class="cf-gros" style="color:${couleur(CP.resultat)}">${BC(ui, 'comptable.total', {}, sg(CP.resultat))}</div><div class="s">liasse corrigée du cabinet · année ${ui.esc(an)} entière</div><details class="cf-pli"><summary>Détail du calcul</summary><div style="margin-top:6px">`
        + CP.lignes.map((l) => ligne(ui.esc(l.lib), BC(ui, 'liasse', { case: l.case }, l.case === '218' ? sg(l.montant) : so(l.montant)), l.case === '218' ? VERT : '')).join('')
        + `</div><details class="cf-det"><summary class="s">source</summary><div class="s">${ui.esc(CP.source)}</div></details>${FORMULE(true)}</details>`;
    } else if (nombre(TT.resultatComptable)) {
      h += `<div class="cf-gros" style="color:${couleur(TT.resultatComptable)}">${BC(ui, 'comptable.total', {}, sg(TT.resultatComptable))}</div><div class="s">d’après le registre${p.lu_le ? ` lu le ${ui.esc(ui.jm(p.lu_le))}` : ''}</div><details class="cf-pli"><summary>Détail du calcul</summary><div style="margin-top:6px">`
        + ligne('Loyers et produits', sg(TT.recettes), VERT) + ligne('Charges (intérêts et impôts compris)', so(TT.charges)) + ligne('Amortissements de l’année', so(TT.amort)) + '</div>'
        + (p.erreursRegistre ? `<div class="s" style="color:#9A6212">à vérifier : ${p.erreursRegistre} ligne${p.erreursRegistre > 1 ? 's' : ''} du registre illisible${p.erreursRegistre > 1 ? 's' : ''}, non comptée${p.erreursRegistre > 1 ? 's' : ''}</div>` : '')
        + `<div class="s cf-fiscal">Résultat imposable (registre) : ${nombre(F.imposable) ? sg(F.imposable) : '— (calcul non reçu)'}</div>${FORMULE(false)}</details>`;
    } else h += '<div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">à vérifier : registre non lu en entier</div>';
    return h + '</div>';
  }
  /** D102 (correction 4) : en tête de Résultats, une ligne de total compacte (les grandes cartes restent sur l'Accueil) : les 2 chiffres
   * de toute la location en petit, avec ce qui manque dit une fois (même source : cashflow, liasse ou registre). */
  function totalCompact(ui, p, cf, an) {
    const T = cf.total || {}, M = Number(cf.dernierMoisClos) || 0;
    const FD = p.close && p.fiscalDefinitif && p.fiscalDefinitif.comptable && nombre(p.fiscalDefinitif.comptable.resultat) ? p.fiscalDefinitif.comptable.resultat : null;
    const rc = FD != null ? FD : nombre((p.total || {}).resultatComptable) ? p.total.resultatComptable : null;
    const compta = `<div><div class="s">Résultat comptable · ${FD != null ? 'liasse du cabinet' : 'registre'}</div>${rc == null ? `<div class="cf-moyen" style="color:${GRIS}">—</div><div class="s">à vérifier</div>` : `<div class="cf-moyen" style="color:${couleur(rc)}">${BC(ui, 'comptable.total', {}, signe(ui, rc))}</div>`}</div>`;
    // relecture D102 (M7) : sans mois fini ou sans calcul, le résultat comptable reste affiché à côté
    const vide = (msg) => `<div class="card pad cf-total"><div class="t">Total de la location meublée</div><div class="cf-2"><div><div class="s">Trésorerie nette</div>${msg}</div>${compta}</div></div>`;
    if (!nombre(T.reste)) return vide(ui.aCompleter([{ texte: 'Calcul à relancer', detail: p.cashflowErreur ? String(p.cashflowErreur) : 'calcul non reçu' }]));
    if (!M) return vide(`<div class="s">Aucun mois fini en ${ui.esc(an)} : le premier chiffre arrive à la fin de janvier.</div>`);
    const periode = M === 12 ? `année ${ui.esc(an)} entière` : `janvier à fin ${MOIS_LONG[M - 1]} ${ui.esc(an)}`;
    const treso = `<div><div class="s">Trésorerie nette · ${periode}</div><div class="cf-moyen" style="color:${T.complet ? couleur(T.reste) : '#374151'}">${BC(ui, 'treso.reste', {}, signe(ui, T.reste))}</div>${T.complet ? '' : `<div class="cf-prov">${ui.provisoire()}</div>`}</div>`;
    const phrase = T.complet ? `<div class="s" style="margin-top:6px">${T.reste >= 0 ? 'La location meublée te fait gagner de l’argent' : 'La location meublée te coûte de l’argent'}</div>` : `<div class="s" style="margin-top:6px">chiffre provisoire, sur ce qui est lu</div>`; // D103 : période déjà dans le libellé
    const detail = `<details class="cf-pli"><summary>Détail de la trésorerie</summary>${decomposition(ui, T)}${achatsNote(ui, T.achats)}<div class="s" style="margin-top:6px">Trésorerie nette = loyers − dépenses − mensualités de prêt prélevées − impôts.</div></details>`;
    return `<div class="card pad cf-total"><div class="t">Total de la location meublée</div><div class="cf-2">${treso}${compta}</div>${phrase}${T.complet ? '' : ilManque(ui, cf)}${doutes(ui, cf, !!p.close)}${detail}</div>`;
  }
  /** D102 (chiffre « à vérifier » de l'audit) : année signée, les appartements viennent du registre et le total de la liasse du cabinet ;
   * l'écart (serveur : fiscalDefinitif.comptable.ecartRegistre) est dit une fois, sans calcul ici. */
  function ecartLiasse(ui, p) {
    const CP = p.close && p.fiscalDefinitif && p.fiscalDefinitif.comptable, e = CP && CP.ecartRegistre, T = (p.total || {}).resultatComptable;
    if (!CP || !nombre(e) || !nombre(T) || !nombre(CP.resultat)) return '';
    if (!e) return `<p class="copie">Résultat comptable des appartements (registre) : ${signe(ui, T)}, égal à la liasse du cabinet.</p>`;
    return `<p class="copie">Résultat comptable des appartements (registre) : ${signe(ui, T)} au total ; la liasse corrigée du cabinet retient ${signe(ui, CP.resultat)} (écart de ${ui.eur(Math.abs(e) / 100)}, registre ${e > 0 ? 'plus haut' : 'plus bas'} ; détail : Bilan comptable › comparaison avec le cabinet). La liasse déposée fait foi.</p>`;
  }
  /** Les deux blocs côte à côte, même hauteur (remarque 1 de Franck, 09/12 22 h 04). */
  function duo(ui, p, cf, an) {
    const reel = cf && cf.total && nombre(cf.total.reste) ? phare(ui, cf, an, !!p.close)
      : `<div class="card pad cf-phare">${TITRE_TRESO}<div class="cf-gros" style="color:#9CA3AF">—</div>${ui.aCompleter([{ texte: 'Calcul à relancer', detail: p.cashflowErreur ? String(p.cashflowErreur) : 'calcul non reçu' }])}</div>`;
    return `<div class="cf-duo">${reel}${comptableCarte(ui, p, an)}</div>`;
  }

  /** Location meublée : état des lieux (d._photo) lu ; sinon lecture en cours ou erreur dite. */
  function location(d, ui) {
    const p = d._photo;
    if (!p || (!p.cashflow && p._enCours)) return '<div class="card pad"><div class="s">Lecture du registre et des relevés en cours…</div></div>';
    if (p.biensErreur) return `<div class="card pad"><div class="s">Incomplet : ${ui.esc(p.biensErreur)}</div></div>`;
    if (!p.cashflow) return `<div class="card pad"><div class="s">Incomplet : ${p.cashflowErreur ? ui.esc(p.cashflowErreur) : 'calcul de l’argent qui reste non reçu'}</div></div>`;
    const cf = p.cashflow, an = cf.an || p.an || '';
    const T = cf.total || {};
    const fam = liste(T.familles).length ? pli('Dépenses par famille', `toute la location · ${sortie(ui, T.depenses)}`, `<div class="pad">${familles(ui, T.familles)}<div class="s" style="margin-top:6px">Familles = catégories du registre ; la somme redonne les dépenses payées.</div></div>`) : '';
    // Remarques 4 et 5 de Franck (09/12 22 h 04) : en haut les deux chiffres séparés côte à côte (même bloc que l'accueil), puis les
    // appartements, puis les sections repliées (familles, comparaison, mois, sources).
    // D102 (audit de forme du 13/12, correction 4) : les 2 grands chiffres de l'année restent sur l'Accueil ; ici le détail seulement
    // D103 : le total sous les appartements (les grands chiffres sont sur l'Accueil)
    let h = cartes(ui, cf, p) + totalCompact(ui, p, cf, an) + ecartLiasse(ui, p) + ui.H('En détail', 'clique sur une ligne pour l’ouvrir') + fam + comparaison(ui, cf, p.n1, p.n1Erreur) + mois(ui, cf) + sources(ui, p, cf);
    if (p.copie && !p.figee && p._echec) h += `<p class="copie">Chiffres de la lecture du ${ui.esc(ui.dateFr(p.copie))} · mise à jour impossible</p>`; // D102 (correction 6)
    return h;
  }

  /** Perso : chiffres des années passées (chiffres_a_relire), regroupés par année, jamais présentés comme vérifiés. */
  function anneesPassees(d, ui) {
    const c = liste(d.chiffres_a_relire).filter((x) => x && x.an != null);
    if (!c.length) return '';
    const ans = [...new Set(c.map((x) => x.an))].sort((a, b) => b - a);
    const blocs = ans.map((a, i) => {
      const l = c.filter((x) => x.an === a);
      const corps = l.map((x) => `<div class="mt"><div class="s">${ui.esc(x.libelle || 'à vérifier')}</div><div class="amt" style="font-size:13px">${x.montant == null ? 'à vérifier' : ui.eur(x.montant)}</div></div>`).join('');
      return `<details${i === 0 ? ' open' : ''}><summary class="mt" style="cursor:pointer;font-weight:600;font-size:13.5px">${ui.esc(a)} · ${pl(l.length, 'chiffre')}</summary>${corps}</details>`;
    }).join('');
    return `<div class="h"><span>Années passées</span><span class="tago">pas encore vérifiés</span></div><div class="card">${blocs}<div class="note" style="padding-top:10px">À confirmer en relisant chaque papier d’impôt.</div></div>`;
  }

  // D57 : chiffres des années passées et pièces de la déclaration passent dans l'onglet Bilan comptable.
  racine.ComptaVues.anneesPassees = anneesPassees;
  racine.ComptaVues.phare = phare; // DC40 : le même bloc en 1re page (Accueil)
  racine.ComptaVues.duo = duo; // remarque 1 : les deux blocs, même hauteur, en 1re page et dans Résultats
  racine.ComptaVues.piecesDeclaration = (ui) => { let h = ''; h += `${ui.H('Déclaration')}<div class="cta" data-action="pieces" style="cursor:pointer"><span class="ti" style="background:#2A2D34;color:#fff">${ui.ic('dl')}</span><div><div class="t">Retrouver toutes les pièces</div><div class="s">Chercher et ouvrir chaque papier de l’année</div></div>${ui.CH}</div>`; return h; };

  racine.ComptaVues.bilan = function (ent, d, ui) {
    d = d || {};
    if ((ent && ent.id === 'lmnp') || d._photo) return location(d, ui);
    // Autres entités (sociétés, perso) : pas encore de calcul de l'argent qui reste ; rien d'inventé, renvoi vers les onglets utiles.
    const an = Number(d.annee) > 1900 ? ` ${ui.esc(d.annee)}` : '';
    return `<div class="card pad"><div class="t">Résultats${an}</div><div class="s">Ce que cette entité rapporte : pas encore calculé pour cette entité. Il faut un registre des recettes et des dépenses, comme pour la location meublée.</div></div>`
      + `<div class="card">${ui.row(ui.COUL.gris[0], ui.COUL.gris[1], 'doc', 'Relevés, lignes à justifier et entrées d’argent', 'onglet Papiers', ' data-onglet="2"')}</div>`;
  };
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.bilan;
})(typeof window !== 'undefined' ? window : globalThis);
