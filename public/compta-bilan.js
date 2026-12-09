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
  const nombre = (v) => typeof v === 'number' && isFinite(v);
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
    return ligne('Loyers encaissés', signe(ui, x.loyers), VERT)
      + ligne('Dépenses payées', sortie(ui, x.depenses))
      + ligne('Prêts (mensualités complètes)', sortie(ui, x.pret))
      + ligne('Impôts (taxe foncière, CFE)', sortie(ui, x.impots));
  }

  /** Le chiffre phare : vert ou rouge s'il est complet ; sinon (D79) la somme de ce qui est lu, sombre, pastille « provisoire », manques repliés. */
  function phare(ui, cf, an, close) {
    const T = cf.total || {}, M = Number(cf.dernierMoisClos) || 0;
    if (!M) return `<div class="card pad cf-phare"><div class="s">Ce que la location meublée rapporte vraiment</div><div class="cf-gros" style="color:#9CA3AF">—</div><div class="s">Aucun mois fini en ${ui.esc(an)} : le premier chiffre arrive à la fin de janvier.</div></div>`;
    const periode = M === 12 ? `année ${ui.esc(an)} entière` : `de janvier à fin ${MOIS_LONG[M - 1]} ${ui.esc(an)}`;
    const gros = T.complet ? `<div class="cf-gros" style="color:${couleur(T.reste)}">${signe(ui, T.reste)}</div><div class="s">${T.reste >= 0 ? 'La location meublée te fait gagner de l’argent' : 'La location meublée te coûte de l’argent'} · ${periode}</div>`
      : `<div class="cf-gros" style="color:#374151">${signe(ui, T.reste)}${ui.provisoire()}</div><div class="s">${periode} · chiffre provisoire, sur ce qui est lu</div>${ilManque(ui, cf)}`;
    return `<div class="card pad cf-phare"><div class="s">Ce que la location meublée rapporte vraiment</div>${gros}${doutes(ui, cf, close)}<div style="margin-top:10px">${decomposition(ui, T)}</div>${achatsNote(ui, T.achats)}<div class="s" style="margin-top:6px">Argent qui reste = loyers − dépenses − mensualités de prêt prélevées − impôts.</div></div>`;
  }

  /** Achats à amortir comptés en sortie : leur paiement (compte ou déblocage du prêt) n'est pas lu, dit à part (relecture du 09/12, M10). */
  const achatsNote = (ui, c) => (nombre(c) && c > 0 ? `<div class="s" style="margin-top:6px;color:#9A6212">Dont achats à amortir : ${ui.eur(c / 100)} comptés en sortie (si financés par le prêt, à retirer).</div>` : '');

  /** DC41 : dépenses par famille (catégorie du registre), lues dans cashflowLMNP ; rien n'est additionné ici. */
  const familles = (ui, F) => (liste(F).length ? `<div class="cf-fam">${liste(F).map((f) => `<div class="mt"><div class="s">${ui.esc(f.nom)}</div><div class="amt" style="font-size:13px">${sortie(ui, f.montant)}</div></div>`).join('')}</div>` : '');
  /** DC42 : résultat comptable d'un appartement (api/_compta_etat.js, registre : loyers − charges − amortissements). */
  const comptableDe = (p, nom) => { const x = liste(p && p.biens).find((y) => y && y.nom === nom); return x && nombre(x.resultatComptable) ? x.resultatComptable : null; };
  const deuxChiffres = (ui, reel, complet, rc) => `<div class="cf-2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:6px 0 4px">`
    + `<div><div class="s">Argent réel</div>${complet ? `<div class="cf-moyen" style="color:${couleur(reel)}">${signe(ui, reel)}</div>` : `<div class="cf-moyen" style="color:#374151">${signe(ui, reel)}${ui.provisoire()}</div>`}</div>`
    + `<div><div class="s">Résultat comptable</div>${rc == null ? `<div class="cf-moyen" style="color:${GRIS}">—</div><div class="s">à vérifier</div>` : `<div class="cf-moyen" style="color:${couleur(rc)}">${signe(ui, rc)}</div>`}</div></div>`;

  /** Une carte par appartement : argent réel et résultat comptable en haut (DC42), puis le détail, puis les dépenses par famille (DC41). */
  function cartes(ui, cf, p) {
    const B = liste(cf.biens);
    if (!B.length) return '';
    return ui.H('Chaque appartement', 'même période') + '<div class="biens">' + B.map((b) => {
      const pret = b.pretAVerifier ? '<span style="color:#9A6212">prêt à vérifier</span>' : sortie(ui, b.pret);
      // Libellé de la part écrit dans les réglages (partLibelle : « part louée », « part du studio dans le prêt commun »…), jamais deviné (M7)
      const parts = liste(b.prets).filter((p) => p.quotePart != null).map((p) => `${ui.esc(p.partLibelle || 'part retenue')} ${String(p.quotePart).replace('.', ',')} %`);
      // Lot D66 (C2) : la raison de « incomplet » est dite une seule fois, en haut (Il manque) ; la carte ne la répète pas
      return `<div class="card pad"><div class="t">${ui.esc(b.nom)}</div>${deuxChiffres(ui, b.reste, b.complet, comptableDe(p, b.nom))}`
        + ligne('Loyers', signe(ui, b.loyers), VERT) + ligne('Dépenses', sortie(ui, b.depenses))
        + ligne(`Prêt${parts.length ? ` (${parts.join(', ')})` : ''}`, pret) + ligne('Impôts', sortie(ui, b.impots))
        + achatsNote(ui, b.achats)
        + (liste(b.familles).length ? `<details class="cf-det" open><summary class="s" style="cursor:pointer;margin-top:6px"><b>Dépenses par famille</b></summary>${familles(ui, b.familles)}</details>` : '')
        + (b.note ? `<div class="s" style="margin-top:4px">${ui.esc(b.note)}</div>` : '')
        + '</div>';
    }).join('') + '</div><p class="copie">Argent réel = loyers − dépenses − mensualités de prêt − impôts. Résultat comptable = loyers − charges (intérêts et impôts compris) − amortissements de l’année, d’après le registre de l’année entière (l’argent réel s’arrête au dernier mois fini).</p>';
  }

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
      const amt = m.complet ? `<div class="amt" style="color:${couleur(m.reste)}">${signe(ui, m.reste)}</div>`
        : `<div class="amt" style="color:${GRIS}">${signe(ui, m.reste)}<div class="s" style="text-align:right">partiel</div></div>`;
      return `<div class="mt"><div style="display:flex;gap:10px;align-items:center"><span style="width:10px;height:10px;border-radius:50%;background:${c};flex:none"></span><div><div class="t">${nom}</div><div class="s">${detail}</div></div></div>${amt}</div>`;
    });
    const hm = cf.horsMois; // lignes datées de l'année seule : total = somme des mois + cette ligne
    if (hm && nombre(hm.reste)) rows.unshift(`<div class="mt"><div><div class="t">Lignes datées de l’année seule</div><div class="s">loyers ${signe(ui, hm.loyers)} · dépenses ${sortie(ui, hm.depenses)} · impôts ${sortie(ui, hm.impots)} · sans mois, comptées dans le total</div></div><div class="amt">${signe(ui, hm.reste)}</div></div>`);
    const plus = rows.length > 3 ? `<details><summary class="mt" style="cursor:pointer;list-style:none;color:#2463CF;font-weight:600;font-size:13.5px">Voir les ${rows.length} mois</summary>${rows.slice(3).join('')}</details>` : '';
    const gris = L.some((m) => !m.complet) ? '<div class="pad" style="padding-bottom:4px"><div class="s">Mois en gris : partiels (points à compléter en haut).</div></div>' : '';
    return ui.H('Mois après mois', 'argent qui reste chaque mois') + `<div class="card">${gris}${rows.slice(0, 3).join('')}${plus}</div>`;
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
    return ui.H(`Comparé à ${ui.esc(n1.an)}`, per) + `<div class="card pad"><table class="cf-comp"><tr><th></th><th>${ui.esc(n1.an)}</th><th>${ui.esc(cf.an)}</th></tr>`
      + tr('Loyers encaissés', signe(ui, b.loyers), signe(ui, a.loyers))
      + tr('Dépenses et impôts', sortie(ui, dep(b)), sortie(ui, dep(a)))
      + tr('Prêts', col(sortie(ui, b.pret), b.complet), col(sortie(ui, a.pret), a.complet))
      + tr('Argent qui reste', col(`<span style="color:${couleur(b.reste)}">${signe(ui, b.reste)}</span>`, b.complet), col(`<span style="color:${couleur(a.reste)}">${signe(ui, a.reste)}</span>`, a.complet), true)
      + `</table>${!b.complet ? `<div class="s" style="margin-top:6px;color:#6B7280">${ui.esc(n1.an)} provisoire</div>${ilManque(ui, n1)}` : ''}</div>`;
  }

  /** D'où viennent les chiffres : registre, relevés, chaque prêt avec son papier. */
  function sources(ui, p, cf) {
    const S = liste(cf.sources);
    return `<details class="card pad"><summary style="cursor:pointer;font-weight:600;font-size:13.5px">D’où viennent les chiffres</summary><div class="s" style="margin-top:6px">Loyers, dépenses et impôts : registre${p.registre ? ` « ${ui.esc(p.registre)} »` : ''}${p.lu_le ? `, lu le ${ui.esc(ui.dateFr(p.lu_le))}` : ''} (dépenses : part de la location, achats à amortir compris, intérêts du prêt retirés car déjà dans la mensualité). Mensualités : débits lus sur les relevés bancaires pointés.</div>${S.map((x) => `<div class="s" style="margin-top:4px">${ui.esc(x)}</div>`).join('')}</details>`;
  }

  /** Location meublée : état des lieux (d._photo) lu ; sinon lecture en cours ou erreur dite. */
  function location(d, ui) {
    const p = d._photo;
    if (!p || (!p.cashflow && p._enCours)) return '<div class="card pad"><div class="s">Lecture du registre et des relevés en cours…</div></div>';
    if (p.biensErreur) return `<div class="card pad"><div class="s">Incomplet : ${ui.esc(p.biensErreur)}</div></div>`;
    if (!p.cashflow) return `<div class="card pad"><div class="s">Incomplet : ${p.cashflowErreur ? ui.esc(p.cashflowErreur) : 'calcul de l’argent qui reste non reçu'}</div></div>`;
    const cf = p.cashflow, an = cf.an || p.an || '';
    const T = cf.total || {};
    const fam = liste(T.familles).length ? ui.H('Dépenses par famille', 'toute la location') + `<div class="card pad">${familles(ui, T.familles)}<div class="s" style="margin-top:6px">Familles = catégories du registre ; la somme redonne les dépenses payées.</div></div>` : '';
    let h = phare(ui, cf, an, !!p.close) + fam + comparaison(ui, cf, p.n1, p.n1Erreur) + cartes(ui, cf, p) + mois(ui, cf) + sources(ui, p, cf);
    if (p.copie && !p.figee) h += `<p class="copie">Chiffres de la lecture du ${ui.esc(ui.dateFr(p.copie))}${p._enCours ? ' · mise à jour en cours…' : p._echec ? ' · mise à jour impossible' : ''}</p>`;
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
