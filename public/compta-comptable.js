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
  const etats = {}; // parcours lu par entité et année : { _enCours } puis la réponse du serveur
  const TAG = { 'fait': 'tagg', 'à faire': 'tago', 'bloqué': 'tagr', 'à vérifier': 'tagv' };
  const cel = (ui, c) => (typeof c === 'number' && isFinite(c) ? ui.eur(c / 100) : '<span class="bc-av">à vérifier</span>');

  /** Corps du parcours (pur, testé) : b = réponse de /api/compta-etat?vue=comptable (ou null pendant la lecture). */
  function parcours(b, ui) {
    if (!b || (b._enCours && !b.etapes)) return '<p class="charge">Lecture du registre, de la liasse et des papiers…</p>';
    if (b.erreur || b._echec && !b.etapes) return `<p class="err">Parcours indisponible : ${ui.esc(b.erreur || b._echec)}</p>`;
    if (!Array.isArray(b.etapes)) return '';
    const C = ui.COUL, quand = b.copie && !isNaN(new Date(b.copie).getTime()) ? new Date(b.copie).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(' ', ' à ') : '';
    const docs = (b.documents && b.documents.docs) || [];
    let h = quand ? `<p class="copie">Parcours de la lecture du ${ui.esc(quand)}${b._enCours ? ' · mise à jour en cours…' : ''}</p>` : '';
    // D88 : année définitive (liasse corrigée déposée) = signée ; une phrase simple, sans jargon (remarque 8 de Franck, 09/12 22 h 05)
    if (b.definitif) h += `<div class="card pad"><span class="tagg">Année ${ui.esc(b.an || '')} signée</span><div class="s" style="margin-top:6px">Liasse corrigée déposée par le cabinet. Toute correction se fait avec un motif écrit, gardé dans l’historique.</div></div>`;
    else if (b.documents && b.documents.rectification) h += `<div class="card pad bc-rect"><b>${b.documents.verrou ? 'Modification par rectification' : 'Modification'}</b><div class="s">${ui.esc(b.documents.rectification)}</div></div>`;
    if (!b.definitif && b.documents && b.documents.noteAnnee) h += `<p class="copie">${ui.esc(b.documents.noteAnnee)}</p>`; // /lmnp s'ouvre sur l'année en cours (M6)
    h += ui.H(`Parcours du bilan ${ui.esc(b.an || '')}`, '6 étapes') + '<div class="card">' + b.etapes.map((e, i) => {
      const ds = docs.filter((x) => x.etape === e.id);
      return `<div class="bc-et"><div class="bc-l"><span class="bc-n">${i + 1}</span><b>${ui.esc(e.titre)}</b><span class="${TAG[e.etat] || 'tagv'}">${ui.esc(e.etat)}</span></div>`
        + `<div class="s">${ui.esc(e.detail)}</div><div class="bc-src">Source : ${ui.esc(e.source)}</div>`
        + ds.map((x) => `<div class="row" data-lien="${ui.esc(x.lien)}"><span class="ti" style="background:${C.bleu[0]};color:${C.bleu[1]}">${ui.ic('doc')}</span><div><div class="t">${ui.esc(x.titre)}</div><div class="s">${ui.esc(x.detail)}</div><div class="s">Modifier : ${ui.esc(x.modifier)}</div></div>${ui.CH}</div>`).join('') + '</div>';
    }).join('') + '</div>';
    if (b.documents && (b.documents.absents || []).length) h += `<p class="copie">${b.documents.absents.map(ui.esc).join(' · ')}</p>`;
    if (b.pieces) { // D66
      const cle = `lmnp|${b.an}`, c = b._comparaison || (comps[cle] && !comps[cle]._enCours ? comps[cle] : null);
      if (!b._comparaison && b.pieces.comparaison && !b.pieces.aucune) chargerComparaison(cle, b.pieces.comparaison, ui);
      h += `<div data-pieces="${ui.esc(cle)}">${piecesHtml(Object.assign({}, b.pieces, { cabinet: b.piecesCabinet || [] }), c, ui)}</div>`;
    }
    // D95 : statut fiscal de l'année (contrôle L13 du moteur, CGI art. 155 IV) et prix d'achat hors terrain = composants (L7)
    const S = b.statut;
    h += ui.H('Statut de l’année : LMNP ou LMP', 'CGI art. 155, IV');
    if (!S) h += '<div class="card pad"><div class="s">À vérifier : contrôle non lu (registre illisible ou absent).</div></div>';
    else h += `<div class="card pad"><span class="${S.statut === 'LMNP' ? 'tagg' : S.statut === 'LMP' ? 'tagr' : 'tagv'}">${ui.esc(S.statut)}</span><div class="s" style="margin-top:6px">${ui.esc(S.texte)}</div>${S.aConfirmer ? `<div class="s"><b>${ui.esc(S.aConfirmer)}</b></div>` : ''}<div class="bc-src">Règle : ${ui.esc(S.regle)}</div></div>`;
    const K = b.composants;
    h += ui.H('Prix d’achat hors terrain', 'acte et comptes du cabinet');
    if (!K) h += '<div class="card pad"><div class="s">À vérifier : comptes d’immobilisations non lus.</div></div>';
    else h += '<div class="card">' + K.map((k) => `<div class="bc-px"><div class="bc-l2"><b>${ui.esc(k.bien)}</b><span class="${k.ok ? 'bc-ok' : 'bc-rouge'}" title="${ui.esc(k.texte)}">${k.etat === 'ok' ? 'égal' : k.etat === 'explique' ? 'écart expliqué' + (k.ecart != null ? ' : ' + ui.esc(ui.eur(k.ecart / 100)) : '') + (k.raison ? ' (' + ui.esc(k.raison) + ')' : '') : ui.esc(k.texte)}</span></div>`
      + `<div class="s">Prix hors terrain : <span style="white-space:nowrap">${cel(ui, k.prix)}</span></div><div class="s">Construction inscrite (213) : <span style="white-space:nowrap">${cel(ui, k.composants)}</span></div>`
      + `<div class="bc-src">${ui.esc(k.nature === 'acte' ? 'acte : ' : (k.nature || '') + ' : ')}${ui.esc(k.source || 'non renseignée')}${k.aConfirmer ? ' · <b>à confirmer</b> : ' + ui.esc(k.aConfirmer) : ''}</div></div>`).join('')
      + '<div class="s bc-pad">Prix lu sur l’acte (ou valeur d’entrée pour un logement personnel mis en location) ; part du terrain lue dans les comptes du cabinet (211), jamais amortie ; agencements et mobilier à part (2181, 2184).</div></div>';
    // Amortissements par appartement (état 39 C, registre 39 C, cumul d'ouverture)
    const a = b.amortissements;
    h += ui.H('Amortissements par appartement', 'art. 39 C : jamais de déficit créé');
    if (!a) h += '<div class="card pad"><div class="s">À vérifier : état 39 C non lu (registre illisible ou absent).</div></div>';
    else {
      const avant = a.ouverture ? `Amorti au ${ui.esc(ui.dateFr(a.ouverture))}` : null;
      h += '<div class="card bc-tab"><table><thead><tr><th>Appartement</th>' + (avant ? `<th>${avant}</th>` : '') + '<th>Dotation de l’année</th><th>Déduite</th><th>Reportée début</th><th>Reportée fin</th><th>Cumul déduit</th></tr></thead><tbody>'
        + a.lignes.map((l) => `<tr><td>${ui.esc(l.nom)}</td>` + (avant ? `<td>${cel(ui, l.comptabiliseAvant)}</td>` : '') + `<td>${cel(ui, l.dotation)}</td><td>${cel(ui, l.deduite)}</td><td>${cel(ui, l.reportDebut)}</td><td>${cel(ui, l.reportFin)}</td><td>${typeof l.cumulDeduit === 'number' ? ui.eur(l.cumulDeduit / 100) + (l.cumulComplet ? '' : ` <small>depuis ${ui.esc(l.cumulDepuis || '?')}</small>`) : '<span class="bc-av">à reprendre</span>'}</td></tr>`).join('')
        + `<tr class="bc-tot"><td>Total</td>` + (avant ? '<td></td>' : '') + `<td>${cel(ui, a.total.dotation)}</td><td>${cel(ui, a.total.deduite)}</td><td>${cel(ui, a.total.reportDebut)}</td><td>${cel(ui, a.total.reportFin)}</td><td></td></tr></tbody></table>`
        + `<div class="s bc-pad">Reste à amortir (valeur nette des immobilisations au 31/12, 2033-A) : ${cel(ui, a.resteAAmortir)} ; par appartement : non tenu, à vérifier.${a.prorata ? ' Répartition par appartement des reports : au prorata des dotations, à confirmer.' : ''}</div></div>`;
    }
    // Contrôle des loyers : registre (brut − commissions) contre récapitulatif de la plateforme
    const L = b.loyers;
    h += ui.H('Loyers du registre et récapitulatifs des plateformes', L && L.ecarts ? `${L.ecarts} écart${L.ecarts > 1 ? 's' : ''}` : '');
    if (!L) h += '<div class="card pad"><div class="s">À vérifier : registre non lu.</div></div>';
    else if (!L.lignes.length) h += '<div class="card pad"><div class="s">Aucun loyer de plateforme de location dans le registre de l’année.</div></div>';
    else h += '<div class="card bc-tab"><table><thead><tr><th>Appartement</th><th>Plateforme</th><th>Registre (brut − commissions)</th><th>Récapitulatif</th><th>Écart</th></tr></thead><tbody>'
      + L.lignes.map((l) => `<tr><td>${ui.esc(l.bien)}</td><td>${ui.esc(l.plateforme)}</td><td>${ui.eur(l.registre / 100)}</td>`
        + (l.etat === 'non vérifié' ? `<td colspan="2"><span class="bc-av">non vérifié</span> <small>${ui.esc(l.raison || '')}</small></td>`
          : `<td>${ui.eur(l.recapitulatif / 100)}</td><td class="${l.etat === 'ecart' ? 'bc-rouge' : 'bc-ok'}">${l.etat === 'ecart' ? ui.eur(l.ecart / 100) : '0 €'}</td>`) + '</tr>').join('')
      + '</tbody></table><div class="s bc-pad">Récapitulatif = historique annuel des versements de la plateforme, relu dans le dossier de l’appartement ; comparaison au centime.</div></div>';
    return h;
  }

  // D66 : pièces comptables produites par Mon QG (FEC, grand livre, balance, liasse, amortissements, 2042 C PRO, dossier) et
  // comparaison avec les documents du cabinet (lue à part : /api/compta-etat?vue=piece&doc=comparaison). Rien n'est calculé ici.
  const comps = {}; // comparaison lue par entité et année
  const NOMS = { fec: 'FEC', grandlivre: 'Grand livre', liasse: 'Liasse', d2042: '2042 C PRO' };
  // Relecture du lot D66 (G1) : unité de chaque source : FEC, grand livre et liasse en CENTIMES (la liasse passe par recouperPlaquette,
  // qui convertit les euros de la config) ; 2042 C PRO en EUROS (cases arrondies à l'euro, comme la déclaration).
  const ENCENTIMES = { fec: true, grandlivre: true, liasse: true, d2042: false };
  const ETAT = { explique: '', non_compare: '<span class="bc-av">non comparé</span> ' };
  /** Bloc « Pièces de l'année » et « Comparaison avec le cabinet » (pur, testé). p = b.pieces ; c = comparaison lue (null = en cours). */
  function piecesHtml(p, c, ui) {
    if (!p) return '';
    let h = ui.H('Pièces de l’année', ui.esc(p.texte || ''));
    // D74 : année close, documents définitifs du cabinet (bilan et liasse corrigés, déclaration) en tête ; sans lien = où le trouver
    if ((p.cabinet || []).length) h += '<div class="card">' + p.cabinet.map((x) => `<div class="row"><span class="ti">${ui.ic('doc')}</span><div>${x.lien ? `<a class="t" href="${ui.esc(x.lien)}" target="_blank" rel="noopener">${ui.esc(x.titre)}</a>` : `<span class="t">${ui.esc(x.titre)}</span>`}<div class="s">${ui.esc(x.format)} · du cabinet</div></div></div>`).join('') + '</div>';
    if (p.aucune || !(p.liens || []).length) return h + '<div class="card pad"><div class="s">Aucun mois fini : pas encore de pièce.</div></div>';
    h += '<div class="card">' + p.liens.map((x) => `<div class="row"><span class="ti">${ui.ic('doc')}</span><div><a class="t" href="${ui.esc(x.lien)}" download>${ui.esc(x.titre)}</a><div class="s">${ui.esc(x.format)}</div></div></div>`).join('') + '</div>';
    h += ui.H('Comparaison avec le cabinet', '');
    if (!c) return h + '<p class="charge">Production des pièces et comparaison…</p>';
    if (c.erreur) return h + `<div class="card pad"><div class="s">À vérifier : comparaison pas faite.</div><details><summary>Pourquoi</summary><div class="s">${ui.esc(c.erreur)}</div></details></div>`;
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
    if (c.fec && !c.fec.conforme) puces.push('Nom du FEC provisoire : ajouter le SIREN');
    h += '<div class="card pad">' + ui.puces(puces);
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
    if (det.length || notes.length) h += `<details><summary>Détail des écarts et sources</summary><div class="bc-tab">${det.join('')}</div>${notes.map((x) => `<div class="s">${ui.esc(x)}</div>`).join('')}</details>`;
    return h + '</div>';
  }
  /** Lecture de la comparaison (navigateur seulement), une fois par entité et année ; la zone se redessine seule. */
  function chargerComparaison(cle, url, ui) {
    if (typeof document === 'undefined' || typeof fetch === 'undefined' || comps[cle]) return;
    comps[cle] = { _enCours: true };
    (async () => {
      try { const r = await fetch(url, { credentials: 'same-origin' }); const j = await r.json().catch(() => null); comps[cle] = r.ok && j ? j : { erreur: (j && j.erreur) || `Erreur ${r.status}` }; }
      catch { comps[cle] = { erreur: 'réseau indisponible' }; }
      const el = document.querySelector(`[data-pieces="${cle}"]`), b = etats[cle];
      if (el && b && b.pieces) el.innerHTML = piecesHtml(Object.assign({}, b.pieces, { cabinet: b.piecesCabinet || [] }), comps[cle], ui);
      if (comps[cle].erreur) setTimeout(() => { delete comps[cle]; }, 0);
    })();
  }

  /** Lecture du parcours (navigateur seulement) : copie datée d'abord, puis lecture en direct ; la zone se redessine seule. */
  function charger(cle, s, an, ui) {
    if (typeof document === 'undefined' || typeof fetch === 'undefined' || etats[cle]) return;
    etats[cle] = { _enCours: true };
    const base = `/api/compta-etat?s=${encodeURIComponent(s)}&vue=comptable${an ? '&an=' + encodeURIComponent(an) : ''}`;
    const dessiner = () => { const el = document.querySelector(`[data-bilan="${cle}"]`); if (el) el.innerHTML = parcours(etats[cle], ui); };
    (async () => {
      try {
        const rc = await fetch(base + '&copie=1', { credentials: 'same-origin' });
        const jc = rc.ok ? await rc.json().catch(() => null) : null;
        if (jc && !jc.copieAbsente && Array.isArray(jc.etapes)) { etats[cle] = { ...jc, _enCours: true }; dessiner(); }
      } catch { /* la lecture en direct suit */ }
      try {
        const r = await fetch(base, { credentials: 'same-origin' });
        const j = await r.json().catch(() => null);
        if (r.ok && j && Array.isArray(j.etapes)) etats[cle] = j;
        else { const m = (j && (j.erreur || j.message)) || `Erreur ${r.status}`; etats[cle] = etats[cle] && etats[cle].etapes ? { ...etats[cle], _enCours: false, _echec: m } : { erreur: m }; }
      } catch { etats[cle] = etats[cle] && etats[cle].etapes ? { ...etats[cle], _enCours: false } : { erreur: 'réseau indisponible' }; }
      if (etats[cle].erreur) setTimeout(() => { if (etats[cle] && etats[cle].erreur) delete etats[cle]; }, 0); // réessayé à la prochaine ouverture
      dessiner();
    })();
  }

  /** Pages existantes par entité : [titre, sous-titre, adresse]. Sociétés : page /<id> (societe.html). */
  function liens(ent, an) {
    const id = encodeURIComponent(ent.id), a = encodeURIComponent(an), planb = `/api/home?op=planb&decl=${id}&an=${a}`;
    if (ent.id === 'lmnp') return [
      ['Feuille de contrôle et « Je signe »', 'Cases à recopier sur impots.gouv avec leur pièce', '/lmnp'],
      ['Déclaration pré-remplie', '2042 C PRO, liasse 2031, 2033-A bilan, 2033-B, 2033-C amortissements, 2033-D reports', '/lmnp?o=declaration'],
      ['Calcul de l’impôt', 'Impôt estimé avec ta tranche', '/lmnp?o=impot'],
      ['Écritures et amortissements', 'Registre : loyers, dépenses, achats à amortir', '/lmnp?o=chiffres'],
      ['Plan B (mode d’emploi manuel)', 'Cases et pièces, utilisable sans Mon QG', planb]
    ];
    if (ent.id === 'perso') return [
      ['Feuille de contrôle et « Je signe »', 'Cases à recopier sur impots.gouv avec leur pièce', '/perso'],
      ['Année à clôturer', 'Déclaration de revenus en préparation', '/perso?o=encours'],
      ['Année clôturée', 'Déclaration et avis de l’année passée', '/perso?o=cloture'],
      ['Plan B (mode d’emploi manuel)', 'Cases et pièces, utilisable sans Mon QG', planb]
    ];
    return [
      ['Feuille de contrôle et « Je signe »', 'Cases à recopier avec leur pièce', `/societe.html?s=${id}`],
      ['Déclaration et liasse', 'Préparation et édition', `/societe.html?s=${id}&o=declaration`],
      ['Année clôturée', 'Comptes et bilan de l’année passée', `/societe.html?s=${id}&o=cloture`],
      ['Année en cours', 'Écritures à clôturer', `/societe.html?s=${id}&o=encours`],
      ['Plan B (mode d’emploi manuel)', 'Cases et pièces, utilisable sans Mon QG', planb]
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
      + ln(`<b>Impôt sur la location meublée</b>${FD.impot ? '<br><span style="font-size:11px">résultat fiscal nul et case 5NA déclarée à 0 : rien d’imposé</span>' : ''}`, FD.impot ? `<b>${ui.eur(FD.impot.montant / 100)}</b>` : '<span class="bc-av">à vérifier</span>');
    const ec = moteur == null ? null : moteur - FD.resultat;
    const src = [FD.source, CP.source, FD.amortCumulSource, D && D.source, FD.impot && FD.impot.source].filter(Boolean);
    h += `<details class="cf-det" style="margin-top:8px"><summary class="s">sources${ec ? ' et écart avec le calcul de Mon QG' : ''}</summary>`
      + (ec ? `<div class="s bc-rouge">Calcul de Mon QG (registre) : ${eurC(ui, moteur)}, écart ${eurC(ui, ec)} ; la liasse corrigée fait foi.</div>` : '')
      + src.map((x) => `<div class="s">${ui.esc(x)}</div>`).join('') + '</details></div>';
    return h;
  }

  racine.ComptaVues.comptable = function (ent, d, ui) {
    d = d || {};
    const an = (d._photo && d._photo.an) || d.annee || d.an || '';
    const C = ui.COUL, p = d._photo || {};
    let h = '';
    // Résultat lu dans le moteur (location meublée), rappel en tête. Relecture du lot D66 (M2) : année close = même source que
    // l'Accueil (fiscalDefinitif : liasse corrigée du cabinet, lue) en premier ; le calcul du moteur à côté, écart nommé s'il diffère.
    const FD = p.close && p.fiscalDefinitif && typeof p.fiscalDefinitif.resultat === 'number' ? p.fiscalDefinitif : null;
    const moteur = p.fiscal && typeof p.fiscal.imposable === 'number' ? p.fiscal.imposable : null;
    if (FD) h += resume(ui, FD, an, moteur);
    else if (moteur != null) {
      h += ui.H(`Résultat imposable ${ui.esc(an)}`, 'calcul du moteur') + `<div class="card pad"><div class="mt"><div class="s"><b>Résultat imposable</b></div><div class="amt">${eurC(ui, moteur)}</div></div>`
        + (p.fiscal.ardFin ? `<div class="s" style="margin-top:6px">Amortissements reportés sur les années suivantes : ${eurC(ui, p.fiscal.ardFin)}</div>` : '')
        + (p.fiscal.deficitsFin ? `<div class="s">Déficits reportés : ${eurC(ui, p.fiscal.deficitsFin)}</div>` : '') + '</div>';
    }
    // Feuille de contrôle (feuille.js, déjà en place sur /lmnp, /perso) : cases à saisir, pièces, « Je signe ».
    // Papiers d'impôts à relire, chiffres des années passées, pièces de la déclaration (déplacés ici, D57).
    // D64 : parcours en 6 étapes (location meublée) : fourni par les tests (d._bilan) ou lu quand l'onglet s'ouvre
    const bil = ent.id === 'lmnp' ? (d._bilan || etats[`${ent.id}|${an}`] || null) : null;
    if (ent.id === 'lmnp') {
      const cle = `${ent.id}|${an}`;
      if (!d._bilan) charger(cle, ent.id, an, ui);
      h += `<div data-bilan="${ui.esc(cle)}">${parcours(bil, ui)}</div>`;
    }
    const V = racine.ComptaVues;
    if (V.impotsALire) h += V.impotsALire(d, ui);
    if (V.anneesPassees) h += V.anneesPassees(d, ui);
    if (V.piecesDeclaration) h += V.piecesDeclaration(ui);
    // Préparation et édition : pages existantes (pour la location meublée, les documents sont rangés sous chaque étape une fois lus).
    if (!(bil && Array.isArray(bil.etapes))) h += ui.H('Préparer et éditer', 'pages existantes de Mon QG') + '<div class="card">' + liens(ent, an).map(([t, s, href]) => ui.row(C.bleu[0], C.bleu[1], 'doc', ui.esc(t), ui.esc(s), ` data-lien="${ui.esc(href)}"`)).join('') + '</div>';
    return h;
  };
  racine.ComptaVues.comptable.parcours = parcours;
  racine.ComptaVues.comptable.pieces = piecesHtml;
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.comptable;
})(typeof window !== 'undefined' ? window : globalThis);
