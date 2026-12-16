// D91 (Franck, 09/12/2026 20 h 09 : « n'importe quelle chose qu'il y a sur le site, en 1 seconde, tu dois savoir ce que c'est
// exactement… les formules » ; go le 13/12/2026 11 h 24) : chaque montant de la location meublée s'ouvre en un clic sur sa fiche.
// FICHES = le dictionnaire (ce que c'est, formule, source) ; fiche() = la fiche d'un montant, avec les lignes EXACTEMENT comptées par
// api/_compta_cashflow.js (cashflow.biens[].detail) et la somme des lignes, qui doit redonner le chiffre affiché. Rien n'est calculé ici
// hors l'addition des lignes reçues (contrôle) ; une copie sans lignes le dit, jamais de ligne inventée. Pur et testé
// (tests/compta-fiches-chiffres.test.js).
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const CF = 'api/_compta_cashflow.js › cashflowLMNP';
  const REG = 'registre de l’année (onglets Recettes et Charges)';
  const TS = 'api/_compta_tresorerie_societe.js › tresorerieSociete';
  /** Le dictionnaire : une entrée par sorte de montant affiché (un test échoue si un bouton de montant n'a pas la sienne). */
  const FICHES = {
    'treso.reste': { titre: 'Trésorerie nette', quoi: 'L’argent que la location meublée a vraiment laissé (ou coûté), prêts compris.', formule: 'loyers encaissés − dépenses payées − mensualités de prêt prélevées − impôts', source: `${REG} + relevés bancaires pointés (${CF})` },
    'treso.loyers': { titre: 'Loyers encaissés', quoi: 'Tous les loyers de la période, tous appartements.', formule: 'somme des lignes de loyer du registre (colonne « Compté » = Oui)', source: `registre, onglet Recettes (${CF})` },
    'treso.depenses': { titre: 'Dépenses payées', quoi: 'Les charges de la location (part déductible) et les achats à amortir de la période.', formule: 'lignes « Charge » du registre + achats à amortir, sans les intérêts du prêt (déjà dans la mensualité) ni les impôts', source: `registre, onglet Charges (${CF})` },
    'treso.pret': { titre: 'Prêts (mensualités complètes)', quoi: 'Les échéances de prêt réellement prélevées (capital, intérêts, assurance si comprise).', formule: 'somme des débits du prêt lus sur les relevés, × part du bien quand le prêt est commun', source: `relevés bancaires pointés, prêt reconnu par son numéro (config/lmnp.json › biens[].prets ; ${CF})` },
    'treso.impots': { titre: 'Impôts (taxe foncière, CFE)', quoi: 'Les impôts payés par la location.', formule: 'lignes du registre classées en impôts et taxes (2033-B ligne 244)', source: `registre, onglet Charges (${CF})` },
    'bien.reste': { titre: 'Trésorerie nette de l’appartement', quoi: 'Ce que cet appartement a vraiment laissé (ou coûté), prêt compris.', formule: 'loyers − dépenses − prêt − impôts de cet appartement', source: `${REG} + relevés (${CF})` },
    'bien.loyers': { titre: 'Loyers encaissés', quoi: 'Les loyers de cet appartement.', formule: 'somme de ses lignes de loyer au registre', source: `registre, onglet Recettes (${CF})` },
    'bien.depenses': { titre: 'Dépenses payées', quoi: 'Les charges et achats à amortir de cet appartement.', formule: 'ses lignes « Charge » + ses achats à amortir, sans intérêts ni impôts', source: `registre, onglet Charges (${CF})` },
    'bien.pret': { titre: 'Prêt (mensualités)', quoi: 'Les échéances de son prêt prélevées sur les relevés.', formule: 'débits du prêt, mois par mois, × part du bien si le prêt est commun', source: `relevés pointés + config/lmnp.json › biens[].prets (${CF})` },
    'bien.impots': { titre: 'Impôts', quoi: 'Taxe foncière et CFE de cet appartement.', formule: 'ses lignes classées en impôts et taxes (ligne 244)', source: `registre, onglet Charges (${CF})` },
    famille: { titre: 'Dépenses de la famille', quoi: 'Les dépenses d’une même catégorie du registre.', formule: 'somme des lignes de dépense de cette catégorie (colonne « Catégorie » du registre)', source: `registre, onglet Charges (${CF})` },
    'mois.reste': { titre: 'Trésorerie nette du mois', quoi: 'Ce que la location a laissé ce mois-là.', formule: 'loyers − dépenses − prêts − impôts du mois', source: `${REG} + relevés (${CF})` },
    'comptable.bien': { titre: 'Résultat comptable de l’appartement', quoi: 'Ce que la comptabilité retient pour cet appartement, amortissements compris.', formule: 'loyers et produits − charges (intérêts et impôts compris) − amortissements de l’année', source: 'registre de l’année entière (api/_compta_etat.js › photo ; api/_lmnp.js › calculerChiffres)' },
    'comptable.total': { titre: 'Résultat comptable', quoi: 'Ce que la comptabilité retient pour toute la location, amortissements compris.', formule: 'loyers − charges − impôts − intérêts − amortissements', source: 'année close : liasse corrigée du cabinet (config/lmnp.json › plaquettesCorrigees) ; sinon le registre (api/_compta_etat.js)' },
    liasse: { titre: 'Case de la liasse', quoi: 'Montant lu tel quel dans la liasse fiscale corrigée du cabinet.', formule: 'lu, pas calculé (arrondi à l’euro, comme la liasse)', source: 'liasse corrigée déposée (config/lmnp.json › plaquettesCorrigees ; api/_compta_etat.js › fiscalDefinitif)' },
    // D110 (lot F1) : société à l'IS ; lignes = mouvements lus sur les relevés (api/_compta_tresorerie_societe.js › tresorerieSociete)
    'soc.reste': { titre: 'Trésorerie nette', quoi: 'L’argent entré moins l’argent sorti des comptes bancaires de la société.', formule: 'entrées − sorties d’argent des comptes bancaires, hors virements entre ses comptes et hors placements', source: `relevés bancaires lus et classés (${TS}) ; contrôle : écritures des comptes bancaires = soldes imprimés sur les relevés − soldes de départ (relevés lus en entier ; le classement des lignes n’est pas contrôlé par ce calcul)` },
    'soc.entrees': { titre: 'Entrées d’argent', quoi: 'Tout l’argent arrivé sur les comptes de la société.', formule: 'somme des crédits des relevés, hors virements entre ses comptes et hors placements', source: `relevés bancaires (${TS})` },
    'soc.sorties': { titre: 'Sorties d’argent', quoi: 'Tout l’argent parti des comptes de la société.', formule: 'somme des débits des relevés, hors virements entre ses comptes et hors placements', source: `relevés bancaires (${TS})` },
    'soc.compte': { titre: 'Trésorerie nette du compte', quoi: 'L’argent entré moins l’argent sorti de ce compte bancaire.', formule: 'entrées − sorties de ce compte, hors virements entre comptes et placements', source: `relevés de ce compte (${TS})` },
    'soc.famille': { titre: 'Sorties de la famille', quoi: 'Les sorties d’argent rangées dans un même groupe de comptes.', formule: 'somme des débits dont le compte appartient à la famille (config/plan-comptable-societe.json)', source: `relevés classés par les règles de la société (${TS})` },
    'soc.mois': { titre: 'Trésorerie nette du mois', quoi: 'L’argent entré moins l’argent sorti des comptes bancaires ce mois-là.', formule: 'entrées − sorties du mois', source: `relevés bancaires (${TS})` },
    'soc.resultat': { titre: 'Résultat comptable', quoi: 'Ce que la comptabilité retient : produits − charges.', formule: 'année close : lu dans la décision d’affectation signée, contrôlé au grand livre ; année en cours : produits − charges des comptes 6 et 7 des écritures de l’année (relevés et reprise au 1er janvier des écritures de fin d’année d’avant), estimations de l’appli non comptées, valeurs supposées passées nulle part (provisoire ; « à vérifier » avec ses raisons)', source: 'config de la société › approbation › decisionsLues et liasse › balance ; api/_compta_tresorerie_societe.js › resultatSociete' }
  };
  const SIGNE = { loyers: 1, depenses: -1, pret: -1, impots: -1 };
  const NOM_K = { loyers: 'Loyers', depenses: 'Dépenses', pret: 'Prêts', impots: 'Impôts' };
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const num = (v) => typeof v === 'number' && isFinite(v);
  const liste = (v) => (Array.isArray(v) ? v : []);
  const sg = (ui, c) => (num(c) ? `${c > 0 ? '+' : c < 0 ? '−' : ''}${ui.eur(Math.abs(c) / 100)}` : '— (à vérifier)'); // case non lue : jamais 0,00 €
  const ctrl = (ui, tot, v) => (num(v) && tot === v ? '<div class="fi-ok">Contrôle : la somme des lignes = le chiffre affiché.</div>' : `<div class="fi-f" style="color:#B3442B">Écart entre les lignes et le chiffre : à vérifier (${num(v) ? sg(ui, tot - v) : 'chiffre absent'}).</div>`);

  /** Bouton d'un montant (attributs de la fiche à ouvrir) : le montant reste tel qu'il était, souligné en pointillé. */
  function bouton(ui, chiffre, attrs, html) {
    const a = Object.entries(attrs || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => ` data-${k}="${ui.esc(v)}"`).join('');
    return `<button type="button" class="chf" data-chiffre="${chiffre}"${a} title="Voir le détail de ce chiffre">${html}</button>`;
  }

  /** Lignes signées (dépenses en négatif) qui composent la sélection ; null = copie sans lignes. */
  function lignesDe(cf, sel) {
    const B = liste(cf && cf.biens);
    if (!B.length || B.some((b) => !Array.isArray(b.detail))) return null;
    const [type, k] = String(sel.chiffre).split('.');
    let L = (sel.bien ? B.filter((b) => b.nom === sel.bien) : B).flatMap((b) => b.detail.map((x) => ({ ...x, bien: b.nom })));
    if (type === 'famille') L = L.filter((x) => x.k === 'depenses' && x.famille === sel.famille);
    else if (type === 'mois') { const m = Number(String(sel.mois || '').slice(5, 7)); L = L.filter((x) => x.m === m); }
    else if (k && k !== 'reste') L = L.filter((x) => x.k === k);
    return L;
  }

  /** Le chiffre affiché pour la sélection (lu dans la photo, jamais recalculé). */
  function chiffreDe(p, sel) {
    const cf = p && p.cashflow || {}, [type, k] = String(sel.chiffre).split('.');
    const b = sel.bien ? liste(cf.biens).find((x) => x.nom === sel.bien) : null;
    if (type === 'treso') return { v: (cf.total || {})[k], sortie: k !== 'reste' && k !== 'loyers' };
    if (type === 'bien' && b) return { v: b[k], sortie: k !== 'reste' && k !== 'loyers' };
    if (type === 'famille') { const F = liste(b ? b.familles : (cf.total || {}).familles).find((f) => f.nom === sel.famille); return { v: F ? F.montant : null, sortie: true }; }
    if (type === 'mois') { const m = liste(cf.mois).find((x) => x.mois === sel.mois); return { v: m ? m.reste : null, sortie: false }; }
    return { v: null, sortie: false };
  }

  /** D218 : lignes du résultat comptable d'un appartement (registre ; api/_compta_chiffres.js › lignesResultatBien), triées par date ;
   * « sans argent » = écriture comptable seulement (extourne, amortissement…), comptée ici et jamais en trésorerie. Somme contrôlée. */
  const SG_R = { loyers: 1, charges: -1, amort: -1 }, NOM_R = { loyers: 'Loyer', charges: 'Charge', amort: 'Amortissement' };
  function lignesResultat(ui, b) {
    const L = liste(b.lignes);
    if (!Array.isArray(b.lignes)) return '<div class="fi-f" style="color:#9A6212">Lignes pas encore lues dans cette copie : elles arrivent à la prochaine lecture (ouvre à nouveau la page dans un moment).</div>';
    const tri = L.slice().sort((x, y) => String(x.date).localeCompare(String(y.date)));
    const tot = tri.reduce((a, x) => a + (SG_R[x.k] || 0) * x.montant, 0);
    return `<div class="fi-n">${tri.length} ligne${tri.length > 1 ? 's' : ''}</div><table class="fi-tab">`
      + tri.map((x) => `<tr><td class="fi-d">${ui.esc(String(x.date).slice(0, 10).split('-').reverse().join('/'))}</td><td>${ui.esc(x.libelle)}<div class="s">${NOM_R[x.k] || ''} · ${x.sansArgent ? '<b>écriture sans argent</b> · ' : ''}${ui.esc(x.source)}</div></td><td class="amt">${sg(ui, (SG_R[x.k] || 0) * x.montant)}</td></tr>`).join('')
      + `</table><div class="fi-tot"><span>Somme des lignes</span><b>${sg(ui, tot)}</b></div>${ctrl(ui, tot, b.resultatComptable)}`;
  }
  /** D218 : écritures sans argent de l'appartement (extourne, charge à payer…) : NON comptées en trésorerie, montrées pour le dire. */
  function horsTreso(ui, cf, sel) {
    const B = liste(cf && cf.biens).filter((b) => !sel.bien || b.nom === sel.bien);
    const L = B.flatMap((b) => liste(b.horsTresorerie).map((x) => ({ ...x, bien: b.nom })));
    if (!L.length || !/^(treso|bien)\.(reste|depenses)$/.test(String(sel.chiffre))) return '';
    return `<div class="fi-n">Non comptées : écritures sans argent, sans débit lu, sans pièce ou en bloc (au résultat comptable seulement)</div><table class="fi-tab">`
      + L.map((x) => `<tr><td class="fi-d">${ui.esc(String(x.date).slice(0, 10).split('-').reverse().join('/'))}</td><td>${ui.esc(x.libelle)}<div class="s">${x.bloc ? '<b>total en bloc à découper (une ligne par pièce)</b> · ' : x.sansPiece ? '<b>payée, sans pièce reliée</b> · ' : x.dejaCompte ? '<b>déjà comptée par les relevés de versement</b> · ' : x.sansDebit ? `<b>${x.nonPaye ? 'pas payée' : 'aucun débit lu'}</b> · ` : '<b>écriture sans argent</b> · '}${sel.bien ? '' : `${ui.esc(x.bien)} · `}${ui.esc(x.source)}</div></td><td class="amt" style="color:#8A8A8A">${sg(ui, -x.montant)}</td></tr>`).join('') + '</table>';
  }

  /** Fiche du résultat comptable (appartement : registre ; total : liasse ou registre) et des cases de la liasse. */
  function ficheComptable(ui, p, sel, F) {
    const tete = (v) => `<div class="fi-t">${F.titre}${sel.bien ? ` · ${ui.esc(sel.bien)}` : ''}</div><div class="fi-v">${sg(ui, v)}</div><div class="s">${F.quoi}</div>`;
    const rows = (L) => `<table class="fi-tab">${L.map(([lib, v, src]) => `<tr><td>${ui.esc(lib)}${src ? `<div class="s">${ui.esc(src)}</div>` : ''}</td><td class="amt">${sg(ui, v)}</td></tr>`).join('')}</table>`;
    const pied = `<div class="fi-f"><b>Formule</b> ${ui.esc(F.formule)}</div><div class="fi-f"><b>Source</b> ${ui.esc(F.source)}</div>`;
    if (sel.chiffre === 'liasse') {
      const FD = p.fiscalDefinitif || {}, CP = FD.comptable || {};
      const l = liste(CP.lignes).find((x) => String(x.case) === String(sel.case));
      if (!l) return `<div class="fi-t">${F.titre}</div><div class="s">Case ${ui.esc(sel.case)} : fiche introuvable dans la liasse lue.</div>`;
      return `<div class="fi-t">${ui.esc(l.lib)}</div><div class="fi-v">${num(l.montant) ? ui.eur(Math.abs(l.montant) / 100) : '— (à vérifier)'}</div><div class="s">Case ${ui.esc(l.case)} de la liasse · ${F.quoi}</div>${pied}${CP.source ? `<div class="fi-f"><b>Fichier</b> ${ui.esc(CP.source)}</div>` : ''}`;
    }
    if (sel.chiffre === 'comptable.bien') {
      const b = liste(p.biens).find((x) => x.nom === sel.bien);
      if (!b || !num(b.resultatComptable)) return `${tete(null)}<div class="s">Chiffre à vérifier : registre non lu pour cet appartement.</div>`;
      const L = [['Loyers et produits', b.recettes], ['Charges (intérêts et impôts compris)', num(b.charges) ? -b.charges : null], ['Amortissements de l’année', num(b.amort) ? -b.amort : null]].filter(([, v]) => num(v));
      const ctl = L.length === 3 ? ctrl(ui, L.reduce((a, [, v]) => a + v, 0), b.resultatComptable) : '<div class="fi-f" style="color:#9A6212">Contrôle impossible : loyers, charges ou amortissements de l’appartement non reçus.</div>';
      return tete(b.resultatComptable) + (L.length ? rows(L) : '') + ctl + pied + lignesResultat(ui, b);
    }
    const FD = p.close && p.fiscalDefinitif && p.fiscalDefinitif.comptable && num(p.fiscalDefinitif.comptable.resultat) ? p.fiscalDefinitif.comptable : null;
    if (FD) {
      const L = liste(FD.lignes).map((l) => [`${l.lib} (case ${l.case})`, !num(l.montant) ? null : l.case === '218' ? l.montant : -Math.abs(l.montant)]);
      const ctl = L.every(([, v]) => num(v)) ? (L.reduce((a, [, v]) => a + v, 0) === FD.resultat ? ctrl(ui, FD.resultat, FD.resultat) : '<div class="fi-f">Les cases sont arrondies à l’euro dans la liasse : leur somme peut différer de quelques euros du résultat.</div>') : '<div class="fi-f" style="color:#9A6212">Une case n’est pas lue dans la liasse : à vérifier.</div>';
      return tete(FD.resultat) + rows(L) + ctl + pied + (FD.source ? `<div class="fi-f"><b>Fichier</b> ${ui.esc(FD.source)}</div>` : '');
    }
    const T = p.total || {};
    const L = [['Loyers et produits', T.recettes], ['Charges', num(T.charges) ? -T.charges : null], ['Amortissements', num(T.amort) ? -T.amort : null]];
    return tete(T.resultatComptable) + rows(L) + (L.every(([, v]) => num(v)) ? ctrl(ui, L.reduce((a, [, v]) => a + v, 0), T.resultatComptable) : '<div class="fi-f" style="color:#9A6212">Contrôle impossible : une ligne du registre n’est pas reçue.</div>') + pied;
  }

  /**
   * La fiche d'un montant. sel = { chiffre, bien?, famille?, mois?, case? } (attributs data-* du bouton). Lignes triées par date ;
   * en bas la somme des lignes et le contrôle « = le chiffre affiché » (écart dit s'il y en a un, jamais caché).
   */
  function fiche(ui, p, sel) {
    const F = FICHES[sel && sel.chiffre];
    if (!F || !p) return '<div class="fi-t">Détail</div><div class="s">fiche introuvable pour ce chiffre.</div>';
    if (p.type === 'societeIS') return ficheSociete(ui, p, sel, F);
    if (/^(comptable|liasse)/.test(sel.chiffre)) return ficheComptable(ui, p, sel, F);
    const { v, sortie } = chiffreDe(p, sel);
    const titre = sel.chiffre === 'famille' ? `${F.titre} « ${ui.esc(sel.famille)} »` : sel.chiffre === 'mois.reste' ? `${F.titre} · ${MOIS[Number(String(sel.mois).slice(5, 7)) - 1] || ui.esc(sel.mois)}` : F.titre;
    const aff = num(v) ? (sortie ? `${v > 0 ? '−' : ''}${ui.eur(Math.abs(v) / 100)}` : sg(ui, v)) : '—';
    let h = `<div class="fi-t">${titre}${sel.bien ? ` · ${ui.esc(sel.bien)}` : ''}</div><div class="fi-v">${aff}</div><div class="s">${F.quoi}</div>`
      + `<div class="fi-f"><b>Formule</b> ${ui.esc(F.formule)}</div><div class="fi-f"><b>Source</b> ${ui.esc(F.source)}</div>`;
    const L = lignesDe(p.cashflow, sel);
    if (!L) return h + '<div class="fi-f" style="color:#9A6212">Lignes pas encore lues dans cette copie : elles arrivent à la prochaine lecture (ouvre à nouveau la page dans un moment).</div>';
    const parK = sel.chiffre.endsWith('.reste');
    const tri = L.map((x) => ({ ...x })).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.bien).localeCompare(String(b.bien), 'fr'));
    // Sorties (dépenses, prêt, impôts, familles) montrées en négatif, comme le chiffre en tête ; un avoir garde son signe
    const sortieK = !parK && (sel.chiffre === 'famille' || /\.(depenses|pret|impots)$/.test(sel.chiffre));
    for (const x of tri) x.signe = parK ? SIGNE[x.k] * x.montant : sortieK ? -x.montant : x.montant;
    const tot = tri.reduce((a, x) => a + x.signe, 0);
    h += `<div class="fi-n">${tri.length} ligne${tri.length > 1 ? 's' : ''}</div><table class="fi-tab">`
      + tri.map((x) => `<tr><td class="fi-d">${ui.esc(String(x.date).slice(0, 10).split('-').reverse().join('/'))}</td><td>${ui.esc(x.libelle)}<div class="s">${parK ? `${NOM_K[x.k]} · ` : ''}${sel.bien ? '' : `${ui.esc(x.bien)} · `}${ui.esc(x.source)}</div></td><td class="amt">${sg(ui, x.signe)}</td></tr>`).join('')
      + `</table><div class="fi-tot"><span>Somme des lignes</span><b>${sg(ui, tot)}</b></div>`;
    return h + ctrl(ui, tot, num(v) ? (sortieK ? -v : v) : v) + horsTreso(ui, p.cashflow, sel);
  }

  /** D110 : fiche d'un montant d'une société (lignes des relevés lues, somme des lignes = le chiffre ; écart dit, jamais caché). */
  function ficheSociete(ui, p, sel, F) {
    const pied = `<div class="fi-f"><b>Formule</b> ${ui.esc(F.formule)}</div><div class="fi-f"><b>Source</b> ${ui.esc(F.source)}</div>`;
    if (sel.chiffre === 'soc.resultat') {
      const R = p.resultat || {};
      const L = R.lu ? [['Décision d’affectation signée', R.resultat, R.source], R.controle ? ['Grand livre (produits − charges)', R.controle.grandLivre, R.sourceGrandLivre] : null].filter(Boolean)
        : [['Produits (classe 7)', R.produits], ['Charges (classe 6)', num(R.charges) ? -R.charges : null]];
      const ctl = R.lu ? (R.controle ? (R.controle.egal ? '<div class="fi-ok">Contrôle : décision signée = grand livre, au centime.</div>' : '<div class="fi-f" style="color:#B3442B">Décision signée et grand livre différents : à vérifier.</div>') : '')
        : (L.every(([, v]) => num(v)) ? ctrl(ui, L.reduce((a, [, v]) => a + v, 0), R.resultat) : '');
      const av = liste(R.aVerifier).map((x) => `<li>${ui.esc(typeof x === 'string' ? x : x.texte)}${x && x.detail ? `<div class="s">${ui.esc(x.detail)}</div>` : ''}</li>`).join('');
      const ex = R.extournes && liste(R.extournes.lignes).length ? `<div class="fi-n">Reprise au 1er janvier des écritures de fin ${ui.esc(Number(R.an) - 1)} (${ui.esc(R.extournes.source || 'grand livre')})</div><table class="fi-tab">${liste(R.extournes.lignes).map((x) => `<tr><td>${ui.esc(x.libelle)}<div class="s">débit ${ui.esc(x.debit)} · crédit ${ui.esc(x.credit)} · pièce ${ui.esc(x.piece)}</div></td><td class="amt">${ui.esc(ui.eur(x.montant / 100))}</td></tr>`).join('')}</table>` : '';
      return `<div class="fi-t">${F.titre} ${ui.esc(R.an || '')}${R.provisoire ? (R.statut === 'provisoire' ? ' · provisoire' : ' · provisoire, à vérifier') : ''}</div><div class="fi-v">${sg(ui, R.resultat)}</div><div class="s">${F.quoi}</div>`
        + `<table class="fi-tab">${L.map(([lib, v, src]) => `<tr><td>${ui.esc(lib)}${src ? `<div class="s">${ui.esc(src)}</div>` : ''}</td><td class="amt">${sg(ui, v)}</td></tr>`).join('')}</table>${ctl}${av ? `<ul class="fi-f">${av}</ul>` : ''}${ex}${pied}`
        // D218 : écritures 6 et 7 de l'année (FEC tenu) : produit en +, charge en − ; « sans argent » = reprise, OD, à-nouveaux
        + (liste(R.lignes).length ? `<div class="fi-n">${liste(R.lignes).length} écriture${liste(R.lignes).length > 1 ? 's' : ''}${liste(R.lignes).length > 300 ? ' (les 300 premières)' : ''}</div><table class="fi-tab">${liste(R.lignes).slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 300).map((x) => `<tr><td class="fi-d">${ui.esc(String(x.date).slice(0, 10).split('-').reverse().join('/'))}</td><td>${ui.esc(x.libelle)}<div class="s">compte ${ui.esc(x.compte)} · journal ${ui.esc(x.journal)}${x.sansArgent ? ' · <b>écriture sans argent</b>' : ''}</div></td><td class="amt">${sg(ui, -x.montant)}</td></tr>`).join('')}</table><div class="fi-tot"><span>Somme des écritures</span><b>${sg(ui, -liste(R.lignes).reduce((a, x) => a + x.montant, 0))}</b></div>${ctrl(ui, -liste(R.lignes).reduce((a, x) => a + x.montant, 0), R.resultat)}` : '');
    }
    const T = p.tresorerie || {}, TT = T.total || {}, M = Number(T.dernierMoisClos) || 0;
    const dans = liste(T.lignes).filter((x) => x.m >= 1 && x.m <= M);
    let L, v, titre = F.titre;
    if (sel.chiffre === 'soc.reste') { L = dans; v = TT.reste; }
    else if (sel.chiffre === 'soc.entrees') { L = dans.filter((x) => x.montant > 0); v = TT.entrees; }
    else if (sel.chiffre === 'soc.sorties') { L = dans.filter((x) => x.montant < 0); v = num(TT.sorties) ? -TT.sorties : null; }
    else if (sel.chiffre === 'soc.compte') { L = dans.filter((x) => x.banque === sel.bien); const c = liste(T.comptes).find((x) => x.compte === sel.bien); v = c ? c.reste : null; titre += ` ${ui.esc(sel.bien)}`; }
    else if (sel.chiffre === 'soc.famille') { L = dans.filter((x) => x.montant < 0 && x.famille === sel.famille); const f = liste(TT.familles).find((x) => x.cle === sel.famille); v = f ? -f.montant : null; titre += f ? ` « ${ui.esc(f.nomEcran || f.nom)} »` : ''; }
    else { const m = Number(String(sel.mois || '').slice(5, 7)); L = dans.filter((x) => x.m === m); const x = liste(T.mois).find((y) => y.mois === sel.mois); v = x ? x.reste : null; titre += ` · ${MOIS[m - 1] || ui.esc(sel.mois)}`; }
    const tri = L.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const tot = tri.reduce((a, x) => a + x.montant, 0);
    return `<div class="fi-t">${titre}</div><div class="fi-v">${sg(ui, v)}</div><div class="s">${F.quoi}</div>${pied}`
      + `<div class="fi-n">${tri.length} ligne${tri.length > 1 ? 's' : ''}</div><table class="fi-tab">`
      + tri.map((x) => `<tr><td class="fi-d">${ui.esc(String(x.date).slice(0, 10).split('-').reverse().join('/'))}</td><td>${ui.esc(x.libelle)}<div class="s">compte ${ui.esc(x.compte)} · ${ui.esc(x.banque)} · ${ui.esc(x.source)}</div></td><td class="amt">${sg(ui, x.montant)}</td></tr>`).join('')
      + `</table><div class="fi-tot"><span>Somme des lignes</span><b>${sg(ui, tot)}</b></div>${ctrl(ui, tot, v)}`;
  }

  racine.ComptaVues.FICHES = FICHES;
  racine.ComptaVues.fiche = (ui, p, sel) => fiche(ui, p, sel);
  racine.ComptaVues.boutonChiffre = bouton;
})(typeof window !== 'undefined' ? window : globalThis);
