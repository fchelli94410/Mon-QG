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
  const VERT = '#2E9E62', ROUGE = '#B3442B', GRIS = '#4B5563';
  const CALC = 'Comment c’est calculé'; // D106 (B10) : deux libellés de dépliant seulement (« Comment c'est calculé », « Sources »)
  // Remarque 6 de Franck (09/12 22 h 04) : « argent réel » devient le terme pro « Trésorerie nette » (cash-flow net de la location)
  const TITRE_TRESO = '<div class="t" style="font-weight:700">Trésorerie nette</div><div class="s">ce que la location meublée rapporte vraiment</div>';
  const nombre = (v) => typeof v === 'number' && isFinite(v);
  // D91 : chaque montant est un bouton vers sa fiche (public/compta-fiches.js) ; sans ce fichier, le montant reste du texte
  const BC = (ui, chiffre, attrs, html) => (racine.ComptaVues.boutonChiffre ? racine.ComptaVues.boutonChiffre(ui, chiffre, attrs, html) : html);
  /** Montant signé en centimes : « +1 234,00 € » ou « −56,00 € ». */
  const signe = (ui, c) => (nombre(c) ? `${c >= 0 ? '+' : '−'}${ui.eur(Math.abs(c) / 100)}` : '—');
  // D216 (Franck 15/12 : « Honoraires 823,20 € » sans signe) : une sortie négative = argent revenu (avoir, remboursement) : « + »
  const sortie = (ui, c) => (nombre(c) ? `${c > 0 ? '−' : c < 0 ? '+' : ''}${ui.eur(Math.abs(c) / 100)}` : '—');
  const couleur = (c) => (c >= 0 ? VERT : ROUGE);
  const ligne = (lib, val, coul, gras) => `<div class="mt"><div class="s">${gras ? `<b>${lib}</b>` : lib}</div><div class="amt"${coul ? ` style="color:${coul}"` : ''}>${val}</div></div>`;
  // Lot D66 (C2, Franck 09/12/2026) : ce qui manque = une puce par point (texte court, numéros et sources repliés), dit une seule
  // fois, en haut ; les mois et les appartements ne le répètent pas. alertes (api/_compta_cashflow.js), sinon manques (vieille copie).
  // D79 : ce qui manque, replié (« N points à compléter ») ; liste vide mais chiffre pas définitif = un point « à vérifier »
  const ilManque = (ui, x) => { const l = Array.isArray(x.alertes) ? x.alertes : liste(x.manques); return ui.aCompleter(l.length ? l : ['à vérifier']); };
  /** Doutes sans effet sur le chiffre (ex. identité d'un prêt dont les échéances sont lues) : repliés ; rien pour une année close. */
  // D216 : un seul appartement ouvert à la fois (attribut name des details ; ce relais sert aux navigateurs qui ne le connaissent pas)
  if (typeof document !== 'undefined' && !racine._cfUnSeul) {
    racine._cfUnSeul = true;
    document.addEventListener('toggle', (ev) => { const x = /** @type {any} */ (ev.target); if (!x || !x.matches || !x.matches('details.cf-li') || !x.open || !x.parentElement) return; x.parentElement.querySelectorAll(':scope > details.cf-li[open]').forEach((y) => { if (y !== x) y.open = false; }); }, true);
  }
  const doutes = (ui, cf, close) => { const D = liste(cf.doutes); return D.length && !close ? `<details class="cf-av" style="margin-top:8px"><summary class="s" style="cursor:pointer">${D.length > 1 ? `${D.length} points` : '1 point'} à vérifier, sans effet sur le chiffre</summary>${ui.puces(D, 'gris')}</details>` : ''; };

  /** Les 4 composantes, dans l'ordre du calcul. */
  function decomposition(ui, x) {
    return ligne('Loyers encaissés', BC(ui, 'treso.loyers', {}, signe(ui, x.loyers)), VERT)
      + ligne('Dépenses payées', BC(ui, 'treso.depenses', {}, sortie(ui, x.depenses)))
      + ligne('Prêts (mensualités complètes)', BC(ui, 'treso.pret', {}, sortie(ui, x.pret)))
      + ligne('Impôts (taxe foncière, CFE)', BC(ui, 'treso.impots', {}, sortie(ui, x.impots)));
  }

  /** Le chiffre phare : vert ou rouge (D106, R3 : même règle qu'il soit complet ou non) ; pas complet (D79) = la somme de ce qui est lu,
   * pastille « provisoire » à droite du chiffre (D106, A5 : même place partout), manques repliés. */
  // D110 (lot F1) : le même bloc sert à une société à l'IS ; seuls les mots et la décomposition changent (OPT_SOC plus bas)
  const OPT_LOC = { cle: 'treso', titre: TITRE_TRESO, gagne: 'La location meublée te fait gagner de l’argent', perd: 'La location meublée te coûte de l’argent',
    calc: (ui, T) => decomposition(ui, T), apres: (ui, T) => achatsNote(ui, T.achats), formule: 'Trésorerie nette = loyers − dépenses − mensualités de prêt prélevées − impôts.' };
  /** D229 : relevés des comptes attitrés contrôlés au centime (ouverture + mouvements = clôture). */
  function soldesDe(s) {
    if (!s) return '';
    if (s.ecarts) return ` · <b>non arrêté</b> : soldes de la banque faux sur ${s.ecarts} relevé${s.ecarts > 1 ? 's' : ''}`;
    const t = [s.justes ? `${s.justes} relevé${s.justes > 1 ? 's' : ''} juste${s.justes > 1 ? 's' : ''} au centime` : '', s.nonLus ? `${s.nonLus} aux soldes non lus` : ''].filter(Boolean).join(', ');
    return t ? ` · soldes de la banque : ${t}` : '';
  }
  /** D224 : sur quoi le chiffre est arrêté (dépenses reliées à leur débit, montant à prouver, loyers pas encore rapprochés). */
  function preuveDe(ui, x, biens) {
    if (!x || typeof x.depensesProuvees !== 'number') return '';
    const e = (c) => signe(ui, c).replace(/^[+−-]\s*/, '');
    // D375 (Franck 16/12 22 h 09 : « c'est quoi ce gros bla-bla ») : une ou deux lignes simples ; le détail replié, au clic
    const n = (x.lignesAProuver || 0) + (x.loyersARapprocher || 0) + (x.sansPiece || 0) + (x.blocs || 0);
    const m = Math.abs(x.aProuver || 0) + Math.abs(x.montantARapprocher || 0) + Math.abs(x.aProuverPiece || 0) + Math.abs(x.enBloc || 0);
    // 23/12/2026 (lot ecrans-phrases-prouvees) : vert seulement si rien ne reste à lire ni à relier ; sinon la raison
    const sn = (x.soldes && x.soldes.nonLus) || 0, sansSoldes = (/** @type {any} */ p) => !p.soldes || !(p.soldes.justes || p.soldes.ecarts || p.soldes.nonLus);
    const pasTout = [biens.some((b) => b.pretAVerifier) ? 'mensualités de prêt pas lues' : '', sansSoldes(x) || biens.some((b) => b.preuve && sansSoldes(b.preuve)) ? 'soldes de la banque pas lus' : '', sn ? `soldes non lus sur ${sn} relevé${sn > 1 ? 's' : ''}` : '', x.loyersARapprocher == null && !x.loyersRapproches ? 'loyers pas encore rapprochés des versements' : '',
      !x.depensesProuvees && !x.loyersRelies ? 'aucune ligne reliée à la banque' : ''].filter(Boolean);
    const l1 = n ? `<div class="s cf-st" style="color:#92400E"><b>${n} ligne${n > 1 ? 's' : ''} à prouver : ${e(m)}</b> (hors trésorerie)</div>`
      : pasTout.length ? `<div class="s cf-st" style="color:#92400E">À vérifier : ${pasTout.join(', ')}</div>`
      : x.depensesAVerifier || (x.soldes && x.soldes.ecarts) || x.virementsSansArrivee ? '' : '<div class="s cf-st" style="color:#15803D">Tout est prouvé par la banque</div>';
    const l2 = x.depensesAVerifier ? `<div class="s">${x.depensesAVerifier} dépense${x.depensesAVerifier > 1 ? 's' : ''} pas encore reliée${x.depensesAVerifier > 1 ? 's' : ''} à un débit lu</div>` : '';
    const det = `${x.depensesProuvees} dépense${x.depensesProuvees > 1 ? 's' : ''} prouvée${x.depensesProuvees > 1 ? 's' : ''} par la banque${x.depensesAVerifier ? `, ${x.depensesAVerifier} pas encore reliée${x.depensesAVerifier > 1 ? 's' : ''} à un débit lu` : ''}${x.lignesAProuver ? ` · ${e(x.aProuver)} de dépenses sans débit lu (${x.lignesAProuver} ligne${x.lignesAProuver > 1 ? 's' : ''})` : ''}${x.piecesNommees ? ` · dont ${x.piecesNommees} avec la pièce nommée au registre (montant de la pièce pas encore relu)` : ''}${x.sansPiece ? ` · ${e(x.aProuverPiece)} payés sans pièce (${x.sansPiece} ligne${x.sansPiece > 1 ? 's' : ''})` : ''}${x.blocs ? ` · ${e(x.enBloc)} en bloc à découper (${x.blocs} ligne${x.blocs > 1 ? 's' : ''})` : ''}${x.loyersARapprocher == null ? (x.loyersRapproches ? '' : ' · loyers pas encore rapprochés des versements') : ` · ${x.loyersRelies} loyer${x.loyersRelies > 1 ? 's' : ''} relié${x.loyersRelies > 1 ? 's' : ''} à un versement lu${x.loyersARapprocher ? `, ${e(x.montantARapprocher)} sans versement lu (${x.loyersARapprocher} ligne${x.loyersARapprocher > 1 ? 's' : ''})` : ''}`}${soldesDe(x.soldes)}`;
    const dbl = x.doublonsLus ? `<div class="s" style="margin-top:4px">${x.doublonsLus} mouvement${x.doublonsLus > 1 ? 's' : ''} de banque lu${x.doublonsLus > 1 ? 's' : ''} deux fois, compté${x.doublonsLus > 1 ? 's' : ''} une seule fois</div>` : '';
    const vsa = x.virementsSansArrivee ? `<div class="s">${x.virementsSansArrivee} virement${x.virementsSansArrivee > 1 ? 's' : ''} entre tes comptes sans arrivée lue sur un autre relevé (compte d’arrivée pas lu, ou argent sorti)</div>` : ''; // D473
    const faux = x.soldes && x.soldes.ecarts ? `<div class="s" style="color:#B91C1C"><b>Non arrêté</b> : soldes de la banque faux sur ${x.soldes.ecarts} relevé${x.soldes.ecarts > 1 ? 's' : ''}</div>` : '';
    return `${faux}${l1}${l2}${vsa}<details class="cf-pli"><summary>Sur quoi le chiffre est arrêté</summary><div class="s" style="margin-top:6px">${det}</div>${dbl}</details>`;
  }
  function phare(ui, cf, an, close, opt = OPT_LOC) {
    const T = cf.total || {}, M = Number(cf.dernierMoisClos) || 0;
    if (!M) return `<div class="card pad cf-phare">${opt.titre}<div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">Aucun mois fini en ${ui.esc(an)} : le premier chiffre arrive à la fin de janvier.</div></div>`;
    const periode = M === 12 ? `année ${ui.esc(an)} entière` : `de janvier à fin ${MOIS_LONG[M - 1]} ${ui.esc(an)}`;
    const gros = T.complet ? `<div class="cf-gros" style="color:${couleur(T.reste)}">${BC(ui, opt.cle + '.reste', {}, signe(ui, T.reste))}</div><div class="s">${T.reste >= 0 ? opt.gagne : opt.perd} · ${periode}</div>`
      : `<div class="cf-gros" style="color:${couleur(T.reste)}">${BC(ui, opt.cle + '.reste', {}, signe(ui, T.reste))}${ui.provisoire()}</div><div class="s">${periode}</div>${ilManque(ui, cf)}`;
    return `<div class="card pad cf-phare">${opt.titre}${gros}${preuveDe(ui, T.preuve, liste(cf.biens))}${doutes(ui, cf, close)}<details class="cf-pli"><summary>${CALC}</summary><div style="margin-top:6px">${opt.calc(ui, T)}</div>${opt.apres(ui, T, cf)}<div class="s" style="margin-top:6px">${opt.formule}</div></details></div>`; // D103 : gros chiffre + phrase, le calcul replié
  }

  /** Achats à amortir comptés en sortie : leur paiement (compte ou déblocage du prêt) n'est pas lu, dit à part (relecture du 09/12, M10). */
  // Remarque 3 de Franck (09/12 22 h 04 : « ça veut dire quoi ? ») : phrase réécrite en mots simples, même chiffre (cashflowLMNP › achats)
  const achatsNote = (ui, c) => (nombre(c) && c > 0 ? `<div class="s" style="margin-top:6px">Les dépenses comprennent ${ui.eur(c / 100)} d’achats durables (mobilier, travaux), amortis en comptabilité. S’ils ont été payés avec le prêt, cet argent n’est pas sorti de ton compte.</div>` : '');

  /** DC41 : dépenses par famille (catégorie du registre), lues dans cashflowLMNP ; rien n'est additionné ici. */
  const familles = (ui, F, bien) => (liste(F).length ? `<div class="cf-fam">${liste(F).map((f) => `<div class="mt"><div class="s">${ui.esc(f.nom)}</div><div class="amt" style="font-size:13px">${BC(ui, 'famille', { bien, famille: f.nom }, sortie(ui, f.montant))}</div></div>`).join('')}</div>` : '');
  /** DC42 : résultat comptable d'un appartement (api/_compta_etat.js, registre : loyers − charges − amortissements). */
  const comptableDe = (p, nom) => { const x = liste(p && p.biens).find((y) => y && y.nom === nom); return x && nombre(x.resultatComptable) ? x.resultatComptable : null; };
  /** D106 (R2, audit « ce qui manque pour 9 ») : une liste d'une ligne par appartement (Appartement | Trésorerie nette | Résultat
   * comptable | ›) ; la ligne entière s'ouvre sur le détail (loyers, dépenses, prêt, impôts, familles DC41). Couleur (R3) : négatif en
   * rouge, positif en vert, pour les 2 colonnes ; « provisoire » dit une fois, dans l'en-tête de la liste (R4). */
  /** D216 : calcul du résultat comptable d'un appartement (registre : loyers − charges − amortissements), lu dans p.biens. */
  function calculComptable(ui, p, nom) {
    const x = liste(p && p.biens).find((y) => y && y.nom === nom);
    if (!x || !nombre(x.resultatComptable)) return '';
    const parts = nombre(x.recettes) && nombre(x.charges) && nombre(x.amort);
    return `<div class="s cf-st">Résultat comptable : ${signe(ui, x.resultatComptable)} = loyers − charges − amortissements (ce que regarde l’impôt)</div>`
      + (parts ? ligne('Loyers du registre', signe(ui, x.recettes), VERT) + ligne('Charges (intérêts compris, sans le capital du prêt)', sortie(ui, x.charges)) + ligne('Amortissements (usure du logement et des meubles)', sortie(ui, x.amort)) : '')
      + '<div class="s" style="margin-top:4px">Le capital remboursé ne compte pas ici ; les achats durables y entrent par petits morceaux, en amortissements.</div>';
  }
  function cartes(ui, cf, p) {
    const B = liste(cf.biens);
    if (!B.length) return '';
    const M = Number(cf.dernierMoisClos) || 0;
    const per = M === 12 ? 'trésorerie de l’année entière' : M ? `trésorerie de janvier à fin ${MOIS_LONG[M - 1]}` : '';
    const prov = B.some((b) => !b.complet) ? 'provisoire' : '';
    const ent = [per, prov].filter(Boolean).join(' · ');
    const cell = (v, chiffre, bien) => (nombre(v) ? `<span class="amt" style="color:${couleur(v)}">${BC(ui, chiffre, { bien }, signe(ui, v))}</span>` : `<span class="amt" style="color:${GRIS}">— <small>à vérifier</small></span>`);
    return ui.H('Chaque appartement', ent) + '<div class="card cf-liste"><div class="cf-lh"><span>Appartement</span><span>Trésorerie nette</span><span>Résultat comptable</span><span></span></div>' + B.map((b) => {
      const pret = b.pretAVerifier ? '<span style="color:#9A6212">prêt à vérifier</span>' : BC(ui, 'bien.pret', { bien: b.nom }, sortie(ui, b.pret));
      // Libellé de la part écrit dans les réglages (partLibelle : « part louée », « part du studio dans le prêt commun »…), jamais deviné (M7)
      const parts = liste(b.prets).filter((x) => x.quotePart != null).map((x) => `${ui.esc(x.partLibelle || 'part retenue')} ${String(x.quotePart).replace('.', ',')} %`);
      // Lot D66 (C2) : la raison de « incomplet » est dite une seule fois, en haut (Il manque) ; la ligne ne la répète pas
      return `<details class="cf-li" name="cf-bien"><summary><span class="t">${ui.esc(b.nom)}</span>${cell(b.reste, 'bien.reste', b.nom)}${cell(comptableDe(p, b.nom), 'comptable.bien', b.nom)}<span class="cf-chev" aria-hidden="true">›</span></summary><div class="cf-li-corps">`
        // D216 (Franck 15/12 : « je ne comprends pas le calcul ») : chaque chiffre de la ligne a son calcul, sous son titre
        + `<div class="s cf-st">Trésorerie nette : ${nombre(b.reste) ? signe(ui, b.reste) : 'à vérifier'} = argent entré − argent sorti du compte</div>${preuveDe(ui, b.preuve, [b])}`
        + ligne('Loyers encaissés', BC(ui, 'bien.loyers', { bien: b.nom }, signe(ui, b.loyers)), VERT) + ligne('Dépenses payées', BC(ui, 'bien.depenses', { bien: b.nom }, sortie(ui, b.depenses)))
        + ligne(`Mensualités du prêt (capital, intérêts${parts.length ? `, ${parts.join(', ')}` : ''})`, pret) + ligne('Impôts (taxe foncière, CFE)', BC(ui, 'bien.impots', { bien: b.nom }, sortie(ui, b.impots)))
        + achatsNote(ui, b.achats)
        + (liste(b.familles).length ? `<div class="s" style="font-weight:600;margin-top:8px">Dépenses payées, par famille (total ${sortie(ui, b.depenses)} ; « + » = argent revenu : avoir, remboursement)</div>${familles(ui, b.familles, b.nom)}` : '')
        + calculComptable(ui, p, b.nom)
        + (b.note ? `<div class="s" style="margin-top:4px">${ui.esc(b.note)}</div>` : '')
        + '</div></details>';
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
        : `<div class="amt" style="color:${GRIS}">${BC(ui, 'mois.reste', { mois: m.mois }, signe(ui, m.reste))}<div class="s" style="text-align:right">incomplet</div></div>`;
      return `<div class="mt"><div style="display:flex;gap:10px;align-items:center"><span style="width:10px;height:10px;border-radius:50%;background:${c};flex:none"></span><div><div class="t">${nom}</div><div class="s">${detail}</div></div></div>${amt}</div>`;
    });
    const hm = cf.horsMois; // lignes datées de l'année seule : total = somme des mois + cette ligne
    if (hm && nombre(hm.reste)) rows.unshift(`<div class="mt"><div><div class="t">Lignes datées de l’année seule</div><div class="s">loyers ${signe(ui, hm.loyers)} · dépenses ${sortie(ui, hm.depenses)} · impôts ${sortie(ui, hm.impots)} · sans mois, comptées dans le total</div></div><div class="amt">${signe(ui, hm.reste)}</div></div>`);
    const gris = L.some((m) => !m.complet) ? '<div class="pad" style="padding-bottom:4px"><div class="s">Mois en gris : incomplets (points à vérifier en haut).</div></div>' : '';
    const partiels = L.filter((m) => !m.complet).length; // D102 (chiffre « à vérifier » de l'audit) : les mois incomplets sont comptés aussi
    return pli('Mois après mois', `${L.length} mois${partiels ? `, dont ${partiels} incomplet${partiels > 1 ? 's' : ''}` : ''}`, gris + rows.join('')); // D106 (R5)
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
      + `</table>${!b.complet ? `<div class="s" style="margin-top:6px;color:#4B5563">${ui.esc(n1.an)} provisoire</div>${ilManque(ui, n1)}` : ''}</div>`);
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
      h += `<div class="cf-gros" style="color:${couleur(CP.resultat)}">${BC(ui, 'comptable.total', {}, sg(CP.resultat))}</div><div class="s">liasse corrigée du cabinet · année ${ui.esc(an)} entière</div><details class="cf-pli"><summary>${CALC}</summary><div style="margin-top:6px">`
        + CP.lignes.map((l) => ligne(ui.esc(l.lib), BC(ui, 'liasse', { case: l.case }, l.case === '218' ? sg(l.montant) : so(l.montant)), l.case === '218' ? VERT : '')).join('')
        + `</div><details class="cf-det"><summary class="s">Sources</summary><div class="s">${ui.esc(CP.source)}</div></details>${FORMULE(true)}</details>`;
    } else if (nombre(TT.resultatComptable)) {
      // D106 (A1) : plus de « d'après le registre lu le … » (la date est dans « À jour au … » en haut de page)
      h += `<div class="cf-gros" style="color:${couleur(TT.resultatComptable)}">${BC(ui, 'comptable.total', {}, sg(TT.resultatComptable))}</div><details class="cf-pli"><summary>${CALC}</summary><div style="margin-top:6px">`
        + ligne('Loyers et produits', sg(TT.recettes), VERT) + ligne('Charges (intérêts et impôts compris)', so(TT.charges)) + ligne('Amortissements de l’année', so(TT.amort)) + '</div>'
        + (p.erreursRegistre ? `<div class="s" style="color:#9A6212">à vérifier : ${p.erreursRegistre} ligne${p.erreursRegistre > 1 ? 's' : ''} du registre illisible${p.erreursRegistre > 1 ? 's' : ''}, non comptée${p.erreursRegistre > 1 ? 's' : ''}</div>` : '')
        + `<div class="s cf-fiscal">Résultat imposable (registre) : ${nombre(F.imposable) ? sg(F.imposable) : '— (calcul non reçu)'}</div>${FORMULE(false)}</details>`;
    } else h += '<div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">à vérifier : registre non lu en entier</div>';
    return h + '</div>';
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

  // ——— D110 (lot F1, 14/12/2026) : société à l'IS, mêmes composants que la location meublée (duo, liste, En détail).
  // Tout vient de d._photo.tresorerie et d._photo.resultat (api/_compta_tresorerie_societe.js, centimes) ; rien n'est calculé ici.
  const TITRE_TRESO_SOC = '<div class="t" style="font-weight:700">Trésorerie nette</div><div class="s">argent entré moins argent sorti des comptes bancaires de la société</div>';
  /** Placements et virements entre comptes : montrés, jamais comptés (D110 : le choix de les compter revient au propriétaire). */
  function horsTreso(ui, cf) {
    const P = (cf && cf.placements) || {}, I = (cf && cf.internes) || {}, L = [];
    if (nombre(P.achats) && nombre(P.ventes) && (P.achats || P.ventes)) L.push(`Placements, non comptés (titres, dépôts) : achats ${sortie(ui, P.achats)} · ventes ${signe(ui, P.ventes)}.`);
    if (nombre(I.net) && I.net) L.push(`Virements entre les comptes de la société, non comptés : ${signe(ui, I.net)} (l’autre compte n’est pas lu sur toute la période).`);
    return L.map((x) => `<div class="s" style="margin-top:6px">${x}</div>`).join('');
  }
  const OPT_SOC = { cle: 'soc', titre: TITRE_TRESO_SOC, gagne: 'La trésorerie de la société a augmenté', perd: 'La trésorerie de la société a baissé',
    calc: (ui, T) => ligne('Entrées d’argent', BC(ui, 'soc.entrees', {}, signe(ui, T.entrees)), VERT) + ligne('Sorties d’argent', BC(ui, 'soc.sorties', {}, sortie(ui, T.sorties))),
    apres: (ui, T, cf) => horsTreso(ui, cf), formule: 'Trésorerie nette = entrées − sorties d’argent sur les comptes bancaires de la société, hors virements entre ses comptes et hors placements.' };
  // D111 (lot F4) : « provisoire » (année pas finie) une fois la coupure de l'année d'avant reprise ; « provisoire, à vérifier » sinon
  const PROV_TAG = (/** @type {string} */ t) => `<span class="tagg" style="margin-left:8px;font-size:12px;color:#4B5563;background:#F3F4F6;vertical-align:middle">${t}</span>`;
  const sgSoc = (ui, c) => (nombre(c) ? `${c > 0 ? '+' : c < 0 ? '−' : ''}${ui.eur(Math.abs(c) / 100)}` : '— (à vérifier)');
  /** D115 (F5) : « de janvier à fin octobre 2026 » si la date est un dernier jour de mois (même forme que la trésorerie), sinon « de janvier au 15/10/2026 ». */
  const periodeJusqua = (ui, iso) => { const [y, m, j] = String(iso).split('-').map(Number), fin = new Date(Date.UTC(y, m, 0)).getUTCDate(); return j === fin && MOIS_LONG[m - 1] ? `de janvier à fin ${MOIS_LONG[m - 1]} ${y}` : `de janvier au ${ui.esc(ui.dateFr(iso))}`; };
  /** Résultat comptable d'une société : année close = lu (décision signée, contrôlé au grand livre) ; sinon provisoire, à vérifier. */
  function comptableSociete(ui, p, an) {
    const R = p.resultat || null, AV = R ? liste(R.aVerifier) : [];
    let h = '<div class="card pad cf-compta"><div class="t" style="font-weight:700">Résultat comptable</div><div class="s">ce que la comptabilité retient pour l’année</div>'; // D117 (A-2) : sans « (produits − charges) », dit dans « Comment c’est calculé »
    if (R && R.lu && nombre(R.resultat)) {
      const src = [R.source, R.sourceGrandLivre ? `Contrôle : balance du grand livre (${R.sourceGrandLivre})` : '', R.fiscal ? R.fiscal.source : ''].filter(Boolean);
      h += `<div class="cf-gros" style="color:${couleur(R.resultat)}">${BC(ui, 'soc.resultat', {}, sgSoc(ui, R.resultat))}</div><div class="s">décision d’affectation signée · année ${ui.esc(an)} entière</div>${AV.length ? ui.aCompleter(AV) : ''}`
        + `<details class="cf-pli"><summary>${CALC}</summary><div style="margin-top:6px">${R.controle ? ligne('Grand livre du cabinet (produits − charges)', sgSoc(ui, R.controle.grandLivre)) : ''}${R.fiscal ? ligne('Résultat fiscal (liasse)', sgSoc(ui, R.fiscal.resultat)) : ''}</div>`
        + `<details class="cf-det"><summary class="s">Sources</summary>${src.map((x) => `<div class="s">${ui.esc(x)}</div>`).join('')}</details>`
        + `<div class="s" style="margin-top:6px">Résultat comptable = produits − charges de l’année, lu dans la décision d’affectation signée${R.controle && R.controle.egal ? ', égal au grand livre au centime' : ''}.</div></details>`;
    } else if (R && nombre(R.resultat)) {
      const ok = R.statut === 'provisoire', EX = R.extournes, avant = Number(an) - 1;
      // D115 (F5) : une ligne de période (même forme que la trésorerie), « provisoire » seul ; les raisons en un seul dépliant
      // (« N points à compléter » = nombre réel de raisons), le détail de chaque point dans « Comment c'est calculé »
      const pts = ok ? AV : liste(R.raisons);
      h += `<div class="cf-gros" style="color:${couleur(R.resultat)}">${BC(ui, 'soc.resultat', {}, sgSoc(ui, R.resultat))}${PROV_TAG('provisoire')}</div><div class="s">${R.jusquau ? periodeJusqua(ui, R.jusquau) : 'période à vérifier'}</div>${pts.length ? ui.aCompleter(pts) : ok ? '' : ui.aCompleter(['à vérifier'])}`
        + `<details class="cf-pli"><summary>${CALC}</summary><div style="margin-top:6px">${ligne('Produits (classe 7)', sgSoc(ui, R.produits), VERT)}${ligne('Charges (classe 6)', sortie(ui, R.charges))}${EX && nombre(EX.effet) && liste(EX.lignes).length ? ligne(`dont reprise des écritures de fin ${ui.esc(avant)}`, sgSoc(ui, EX.effet)) : ''}</div>`
        + `<div class="s" style="margin-top:6px">Résultat provisoire = produits − charges des écritures tirées des relevés lus${EX && liste(EX.lignes).length ? `, avec la reprise au 1er janvier des écritures de fin ${ui.esc(avant)} du cabinet (grand livre)` : ''} ; les estimations de l’appli et les valeurs supposées ne sont pas comptées ; les écritures de fin ${ui.esc(an)} restent à passer à la clôture.</div>`
        + `${[...(ok ? [] : AV), ...liste(R.points)].map((x) => `<div class="s" style="margin-top:4px">${ui.esc(x.texte)} : ${ui.esc(x.detail)}</div>`).join('')}${R.jusquau ? `<div class="s" style="margin-top:4px">Période : relevés de tous les comptes lus jusqu’au ${ui.esc(ui.dateFr(R.jusquau))} (le compte lu le moins loin fixe la date).</div>` : ''}</details>`;
    } else h += `<div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">à vérifier</div>${ui.aCompleter(AV.length ? AV : [{ texte: 'Résultat non reçu : à vérifier', detail: 'calcul non reçu' }])}`;
    return h + '</div>';
  }
  /** Les deux blocs côte à côte (même composant que la location meublée). */
  function duoSociete(ui, p, an) {
    const cf = p.tresorerie;
    const reel = cf && cf.total && nombre(cf.total.reste) ? phare(ui, cf, an, !!p.close, OPT_SOC)
      : `<div class="card pad cf-phare">${TITRE_TRESO_SOC}<div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">à vérifier</div>${ui.aCompleter(cf && liste(cf.alertes).length ? cf.alertes : [{ texte: 'Trésorerie non reçue : à vérifier', detail: p.photoErreur ? String(p.photoErreur) : 'calcul non reçu' }])}</div>`;
    return `<div class="cf-duo">${reel}${comptableSociete(ui, p, an)}</div>`;
  }
  /** Une ligne par compte bancaire (Compte | Trésorerie nette | Solde au dernier relevé | ›), le détail à l'ouverture. */
  function comptesSociete(ui, cf) {
    const B = liste(cf.comptes);
    if (!B.length) return '';
    const M = Number(cf.dernierMoisClos) || 0;
    const per = M === 12 ? 'trésorerie de l’année entière' : M ? `trésorerie de janvier à fin ${MOIS_LONG[M - 1]}` : '';
    const ent = [per, B.some((b) => !b.complet) ? 'provisoire' : ''].filter(Boolean).join(' · ');
    const cell = (v, html, noir) => (nombre(v) ? `<span class="amt" style="color:${noir ? '#1F2937' : couleur(v)}">${html}</span>` : `<span class="amt" style="color:${GRIS}">— <small>à vérifier</small></span>`);
    const solde = (c) => `${c < 0 ? '−' : ''}${ui.eur(Math.abs(c) / 100)}`; // D116 (R-3) : un solde n'est pas un gain : noir, sans « + »
    return ui.H('Comptes bancaires') + (ent ? `<div class="s" style="margin:-4px 4px 8px">${ent}</div>` : '') + /* D116 (R-5) : période sous le titre */ /* D115 (F5) : comptes en mots (config › releves.comptes[].nom), numéro en petit */ '<div class="card cf-liste"><div class="cf-lh"><span>Compte</span><span>Trésorerie nette</span><span>Solde au dernier relevé</span><span></span></div>' + B.map((b) => {
      const lu = b.lu ? `Relevés lus jusqu’au ${ui.esc(ui.dateFr(b.jusquau))} (${pl(b.releves, 'relevé')})` : 'Relevés pas lus : à vérifier';
      return `<details class="cf-li" name="cf-bien"><summary><span class="t">${ui.esc(b.titre || b.nom || b.compte)}</span>${cell(b.reste, BC(ui, 'soc.compte', { bien: b.compte }, signe(ui, b.reste)))}${cell(b.solde, nombre(b.solde) ? solde(b.solde) : '—', true)}<span class="cf-chev" aria-hidden="true">›</span></summary><div class="cf-li-corps">`
        + (b.lu ? ligne('Entrées d’argent', signe(ui, b.entrees), VERT) + ligne('Sorties d’argent', sortie(ui, b.sorties))
          + (b.internes ? ligne('Virements entre comptes (non comptés)', signe(ui, b.internes)) : '') + (b.placements ? ligne('Placements (non comptés)', signe(ui, b.placements)) : '') : '')
        + `<div class="s" style="margin-top:4px">${lu}</div></div></details>`;
    }).join('') + '</div>';
  }
  /** Sorties d'argent par famille du plan comptable (la somme redonne les sorties). */
  const famillesSoc = (ui, F) => `<div class="cf-fam">${liste(F).map((f) => `<div class="mt"><div class="s"${f.nomEcran ? ` title="${ui.esc(f.nom)}"` : ''}>${ui.esc(f.nomEcran || f.nom)}</div><div class="amt" style="font-size:13px">${BC(ui, 'soc.famille', { famille: f.cle }, sortie(ui, f.montant))}</div></div>`).join('')}</div>`;
  /** Même ligne courte par mois que la location meublée : entrées, sorties, trésorerie nette ; gris = incomplet. */
  function moisSoc(ui, cf) {
    const L = liste(cf.mois).filter((m) => nombre(m.reste));
    if (!L.length) return '';
    const rows = L.slice().reverse().map((m) => {
      const i = Number(String(m.mois).slice(5, 7)) - 1;
      const nom = MOIS_LONG[i] ? MOIS_LONG[i].charAt(0).toUpperCase() + MOIS_LONG[i].slice(1) : ui.esc(m.mois);
      const amt = m.complet ? `<div class="amt" style="color:${couleur(m.reste)}">${BC(ui, 'soc.mois', { mois: m.mois }, signe(ui, m.reste))}</div>`
        : `<div class="amt" style="color:${GRIS}">${BC(ui, 'soc.mois', { mois: m.mois }, signe(ui, m.reste))}<div class="s" style="text-align:right">incomplet</div></div>`;
      return `<div class="mt"><div style="display:flex;gap:10px;align-items:center"><span style="width:10px;height:10px;border-radius:50%;background:${m.complet ? couleur(m.reste) : '#C9CCD3'};flex:none"></span><div><div class="t">${nom}</div><div class="s">entrées ${signe(ui, m.entrees)} · sorties ${sortie(ui, m.sorties)}</div></div></div>${amt}</div>`;
    });
    const partiels = L.filter((m) => !m.complet).length;
    const gris = partiels ? '<div class="pad" style="padding-bottom:4px"><div class="s">Mois en gris : incomplets (points à vérifier en haut).</div></div>' : '';
    return pli('Mois après mois', `${L.length} mois${partiels ? `, dont ${partiels} incomplet${partiels > 1 ? 's' : ''}` : ''}`, gris + rows.join(''));
  }
  /** Comparé à l'année d'avant : à l'année seulement (l'année close n'a que des soldes annuels), et l'écran le dit. */
  function comparaisonSoc(ui, p, cf) {
    const n1 = p.n1, R1 = n1 && n1.resultat, R = p.resultat || {};
    if (!n1) return '';
    const T = (cf && cf.total) || {};
    const fam = new Map();
    for (const f of liste(R1 && R1.familles)) fam.set(f.cle, { nom: f.nomEcran || f.nom, a: f.montant, b: null }); // D122 (C4, R-1) : nom d'écran
    for (const f of liste(R.familles)) { const o = fam.get(f.cle) || { nom: f.nomEcran || f.nom, a: null, b: null }; o.b = f.montant; fam.set(f.cle, o); }
    const tr = (lib, x, y, gras) => `<tr><td>${gras ? `<b>${lib}</b>` : lib}</td><td class="amt">${x}</td><td class="amt">${y}</td></tr>`;
    const av = `<span style="color:${GRIS}">— <small>à vérifier</small></span>`;
    const res = (r) => (r && nombre(r.resultat) ? `<span style="color:${couleur(r.resultat)}">${sgSoc(ui, r.resultat)}</span>` : av);
    const per = R.jusquau ? `écritures des relevés jusqu’au ${ui.esc(ui.dateFr(R.jusquau))}, provisoire` : 'à vérifier';
    return pli(`Comparé à ${ui.esc(n1.an)}`, 'total de l’année', `<div class="pad"><table class="cf-comp"><tr><th></th><th>${ui.esc(n1.an)}</th><th>${ui.esc(p.an)}</th></tr>`
      + tr('Résultat comptable', res(R1), res(R), true)
      + [...fam.values()].map((f) => tr(ui.esc(f.nom), nombre(f.a) ? sortie(ui, f.a) : av, nombre(f.b) ? sortie(ui, f.b) : '—')).join('')
      + tr('Trésorerie nette', av, nombre(T.reste) ? `<span style="color:${couleur(T.reste)}">${signe(ui, T.reste)}</span>` : av, true)
      + `</table><div class="s" style="margin-top:6px">${ui.esc(n1.an)} : année entière (décision signée et grand livre du cabinet) ; ${ui.esc(p.an)} : ${per}. Charges = comptes 6 ; ${ui.esc(n1.an)} comprend les écritures de clôture du cabinet (amortissements et provisions 68, charges d’avance…), ${ui.esc(p.an)} pas encore (seulement la reprise au 1er janvier des écritures de fin ${ui.esc(n1.an)}). Trésorerie ${ui.esc(n1.an)} : relevés ${ui.esc(n1.an)} pas lus par l’appli.</div></div>`);
  }
  function sourcesSoc(ui, p, cf) {
    const R = p.resultat || {}, R1 = (p.n1 && p.n1.resultat) || {};
    const S = [...liste(cf && cf.sources), R.lu ? R.source : '', R1.lu ? `Résultat ${p.n1.an} : ${R1.source}` : ''].filter(Boolean);
    return `<details class="cf-det" style="margin:14px 4px 0"><summary class="s">Sources</summary>` + /* D116 (R-4) : même style « ▶ Sources » que les autres onglets */ `<div><div class="s">Trésorerie : mouvements lus sur les relevés bancaires, classés par les règles de la société ; virements entre ses comptes et placements à part. Résultat : écritures tirées des relevés (année en cours) ou décision d’affectation signée (année close).</div>${cf && cf.controle ? `<div class="s" style="margin-top:4px">Contrôle des relevés : écritures des comptes bancaires = soldes imprimés sur les derniers relevés − soldes de départ${cf.controle.egal ? ', égal au centime' : ' : écart, à vérifier'}. Il prouve que chaque relevé est lu en entier ; il ne contrôle pas le classement des lignes.</div>` : ''}${S.map((x) => `<div class="s" style="margin-top:4px">${ui.esc(x)}</div>`).join('')}</div></details>`;
  }
  /** Société à l'IS : état des lieux (d._photo) lu ; sinon lecture en cours. */
  function societe(d, ui) {
    const p = d._photo;
    if (!p || (p._enCours && !p.tresorerie && !p.resultat)) return '<div class="card pad"><div class="s">Lecture des relevés en cours…</div></div>';
    const cf = p.tresorerie || null, an = p.an || d.annee || '';
    let h = duoSociete(ui, p, an);
    if (cf) {
      const T = cf.total || {};
      const fam = liste(T.familles).length ? pli('Argent sorti, par famille', `total · <span class="cf-sig" style="color:${couleur(-T.sorties)}">${sortie(ui, T.sorties)}</span>`, `<div class="pad">${famillesSoc(ui, T.familles)}</div>`).replace('<details class="card cf-sec">', '<details class="card cf-sec" open>') : ''; // D117 (R-1, R-2) : titre « Argent sorti, par famille », note « Familles = » retirée ; D116 : ouvert d'office ; « argent sorti » (relecture : comprend capital remboursé, TVA, avances, pas que des dépenses)
      // D115 (F5, R3) : les dépenses par famille juste sous les deux chiffres (décomposition directe), puis les comptes et le détail
      h += fam + comptesSociete(ui, cf) + ui.H('En détail', '') + comparaisonSoc(ui, p, cf) + moisSoc(ui, cf) + sourcesSoc(ui, p, cf);
    }
    if (p.copie && !p.figee && p._echec) h += `<p class="copie">Chiffres de la lecture du ${ui.esc(ui.dateFr(p.copie))} · mise à jour impossible</p>`;
    return h;
  }
  racine.ComptaVues.duoSociete = duoSociete;
  racine.ComptaVues.resultatSociete = comptableSociete; // D115 (F5, B1) : même carte en tête du Bilan comptable de l'année en cours
  const estSociete = (ent, d) => (ent && ent.type === 'societeIS') || !!(d && d._photo && d._photo.type === 'societeIS');
  racine.ComptaVues.estSociete = estSociete;

  /** Location meublée : état des lieux (d._photo) lu ; sinon lecture en cours ou erreur dite. */
  function location(d, ui) {
    const p = d._photo;
    if (!p || (!p.cashflow && p._enCours)) return '<div class="card pad"><div class="s">Lecture du registre et des relevés en cours…</div></div>';
    if (p.biensErreur) return `<div class="card pad"><div class="s">Incomplet : ${ui.esc(p.biensErreur)}</div></div>`;
    if (!p.cashflow) return `<div class="card pad"><div class="s">Incomplet : ${p.cashflowErreur ? ui.esc(p.cashflowErreur) : 'calcul de l’argent qui reste non reçu'}</div></div>`;
    const cf = p.cashflow, an = cf.an || p.an || '';
    const T = cf.total || {};
    const fam = liste(T.familles).length ? pli('Dépenses par famille', `toute la location · ${nombre(T.depenses) ? `<span class="cf-sig" style="color:${couleur(-T.depenses)}">${sortie(ui, T.depenses)}</span>` : sortie(ui, T.depenses)}`, // D107 (K10) : même règle de couleur que les montants (affiché « − » = rouge)
      `<div class="pad">${familles(ui, T.familles)}<div class="s" style="margin-top:6px">Familles = catégories du registre ; la somme redonne les dépenses payées.</div></div>`) : '';
    // Remarques 4 et 5 de Franck (09/12 22 h 04) : en haut les deux chiffres séparés côte à côte (même bloc que l'accueil), puis les
    // appartements, puis les sections repliées (familles, comparaison, mois, sources).
    // D102 (audit de forme du 13/12, correction 4) : les 2 grands chiffres de l'année restent sur l'Accueil ; ici le détail seulement
    // D103 : le total sous les appartements (les grands chiffres sont sur l'Accueil)
    // D106 (R1) : le total en haut, même composant et même source que l'Accueil (duo), puis la liste des appartements
    let h = duo(ui, p, cf, an) + ecartLiasse(ui, p) + cartes(ui, cf, p) + ui.H('En détail', '') + fam + comparaison(ui, cf, p.n1, p.n1Erreur) + mois(ui, cf) + sources(ui, p, cf);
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
  // D115 (F5, B8, B16) : titre juste (« Toutes les pièces ») et ligne de carte normale (plus de gros bloc noir)
  // D131 (P9, B5) : le mot « papier » comme partout ailleurs, icône loupe (on cherche, rien ne se télécharge)
  racine.ComptaVues.piecesDeclaration = (ui) => `${ui.H('Tous les papiers')}<div class="card">${ui.row(ui.COUL.gris[0], ui.COUL.gris[1], 'search', 'Retrouver tous les papiers de l’année', 'chercher et ouvrir chaque papier', ' data-action="pieces" style="cursor:pointer"')}</div>`;

  // D125 (lot P3) : Résultats perso = revenus de l'année par nature et impôt (d._photo.resultats, api/_compta_resultats_perso.js).
  // Année close : lignes lues sur la déclaration déposée ; année en cours : estimation « provisoire ». Impôt = celui de la carte du haut (D72). Rien calculé ici.
  function resultatsFoyer(d, ui) {
    const p = d._photo || {}, R = p.resultats, eu = (n) => ui.eur(n).replace(/,00(?=\s*€)/, ''), e = ui.esc;
    const an = p.an || d.annee || '';
    if (!R) return `<div class="card pad"><div class="t">Mes revenus ${e(an)}</div><div class="s">à vérifier : ${p.impotErreur ? e(p.impotErreur) : 'revenus non reçus'}</div></div>`;
    const tag = R.statut === 'estime' ? ui.provisoire() : ''; // D133 (P11) : même pastille que les cartes
    const I0 = R.impot || p.impot;
    const sous = R.statut === 'lu' ? (I0 && I0.statut === 'lu' ? 'lus sur la déclaration déposée et l’avis d’impôt' : 'lus sur la déclaration déposée') : R.statut === 'estime' ? 'estimation de l’année en cours' : 'à vérifier';
    // D127 (P5, R1) : cartes du haut comme Chelsy : la même carte d'impôt que l'Accueil (D72 : un seul chemin, rien recalculé)
    const carte = !!(p.impot && racine.ComptaVues.carteImpot);
    // D132 (P10, R13) : année close : même bandeau que l'Accueil, au-dessus de la carte de l'impôt
    let h = p.close ? `<div class="card pad" style="margin-bottom:12px"><span class="tagg">Année ${e(an)} close</span><div class="s" style="margin-top:6px">Déclaration déposée et avis d’impôt lu.</div></div>` : '';
    h += carte ? racine.ComptaVues.carteImpot(ui, p) : '';
    // D128 (P6, R3) : « provisoire » à côté du titre, plus de ligne du tableau pour lui seul
    h += ui.H(`Mes revenus ${e(an)}`, sous + tag) + '<div class="card">';
    // D127 (P5, R2) : libellé court ; la précision entre parenthèses (« case 1GB »…) passe en petit gris dessous
    const court = (l) => { const m = /^(.*\S)\s*\(([^()]*)\)\s*$/.exec(String(l || '')); return m ? `<div style="color:#374151">${e(m[1])}</div><div class="s" style="font-size:12px">${e(m[2])}</div>` : `<div style="color:#374151">${e(l)}</div>`; };
    // D128 (P6, R2) : précision lue avec la ligne (date, case) en petit gris
    const lib = (x) => (x.precision ? `<div style="color:#374151">${e(x.libelle)}</div><div class="s" style="font-size:12px">${e(x.precision)}</div>` : court(x.libelle));
    if (R.lignes && R.lignes.length) h += R.lignes.map((x) => `<div class="mt" style="padding:8px 16px"><div class="s">${lib(x)}</div><div class="amt">${x.montant < 0 ? '−' : ''}${eu(Math.abs(x.montant))}</div></div>`).join('');
    h += `<div class="mt" style="padding:10px 16px;border-top:1px solid #E5E7EB"><div class="t">Revenu imposable${R.statut === 'estime' ? ' estimé' : ''}</div><div class="amt" style="font-weight:700">${typeof R.revenuImposable === 'number' ? eu(R.revenuImposable) : '— (à vérifier)'}</div></div>`;
    const I = R.impot || p.impot;
    if (I && !carte) h += `<div class="mt" style="padding:10px 16px"><div class="t">Impôt sur le revenu${I.statut === 'estime' ? ' estimé' : I.statut === 'lu' ? ' (avis)' : ''}</div><div class="amt" style="font-weight:700">${typeof I.montant === 'number' ? eu(I.montant) : '— (à vérifier)'}</div></div>`;
    // D128 (P6, R8) : les points déjà dans la carte du haut n'y sont pas répétés (un seul endroit)
    const dejaHaut = new Set(carte && p.impot && Array.isArray(p.impot.aVerifier) ? p.impot.aVerifier.map((x) => x && x.texte) : []);
    const AVR = (R.aVerifier || []).filter((x) => !dejaHaut.has(x && x.texte));
    h += `${AVR.length ? `<div class="pad">${ui.aCompleter(AVR)}</div>` : ''}</div>`;
    // D128 (P6, R2) : règles de l'estimation (lues avec les lignes) sous le tableau
    if (Array.isArray(R.regles) && R.regles.length) h += `<details class="cf-pli"><summary>Comment c’est calculé</summary>${R.regles.map((x) => `<div class="s" style="margin-top:4px">${e(x)}</div>`).join('')}</details>`;
    if (R.precedente) {
      const P = R.precedente;
      h += ui.H(`Comparé à ${e(P.an)}`, 'chiffres lus') + '<div class="card">'
        + `<div class="mt" style="padding:8px 16px"><div class="s">Revenu imposable ${e(P.an)}</div><div class="amt">${eu(P.revenuImposable)}</div></div>`
        + `<div class="mt" style="padding:8px 16px"><div class="s">Impôt sur le revenu ${e(P.an)} (avis)</div><div class="amt">${eu(P.impot)}</div></div></div>`;
    }
    if (R.source) h += `<details class="cf-det" style="margin-top:14px"><summary class="s">Sources</summary><div class="s">${e(R.source)}</div>${I && I.source ? `<div class="s">${e(I.source)}</div>` : ''}</details>`;
    return h;
  }

  racine.ComptaVues.bilan = function (ent, d, ui) {
    d = d || {};
    if (d._photo && d._photo.type === 'foyer') return resultatsFoyer(d, ui); // D125 (lot P3)
    if (estSociete(ent, d)) return societe(d, ui); // D110 : société à l'IS (type lu en config, api/_compta_etat.js › typeEntite)
    if ((ent && ent.type === 'location') || (d._photo && d._photo.type !== 'foyer')) return location(d, ui); // D123 (P1) : perso garde son texte
    // Autres entités (sociétés, perso) : pas encore de calcul de l'argent qui reste ; rien d'inventé, renvoi vers les onglets utiles.
    const an = Number(d.annee) > 1900 ? ` ${ui.esc(d.annee)}` : '';
    return `<div class="card pad"><div class="t">Résultats${an}</div><div class="s">Ce que cette entité rapporte : pas encore calculé pour cette entité. Il faut un registre des recettes et des dépenses, comme pour la location meublée.</div></div>`
      + `<div class="card">${ui.row(ui.COUL.gris[0], ui.COUL.gris[1], 'doc', 'Relevés, lignes à justifier et entrées d’argent', 'onglet Papiers', ' data-onglet="2"')}</div>`;
  };
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.bilan;
})(typeof window !== 'undefined' ? window : globalThis);
