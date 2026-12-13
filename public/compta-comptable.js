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
    // D102 (correction 6) : plus de « mise à jour en cours… » qui reste ; la date de lecture n'est dite que si la mise à jour a échoué
    let h = quand && b._echec ? `<p class="copie">Parcours de la lecture du ${ui.esc(quand)} · mise à jour impossible</p>` : '';
    // D88 : année définitive (liasse corrigée déposée) = signée ; une phrase simple, sans jargon (remarque 8 de Franck, 09/12 22 h 05)
    if (b.definitif) h += `<div class="card pad"><span class="tagg">Année ${ui.esc(b.an || '')} signée</span><div class="s" style="margin-top:6px">Liasse corrigée déposée par le cabinet. Toute correction se fait avec un motif écrit, gardé dans l’historique.</div></div>`;
    else if (b.documents && b.documents.rectification) h += `<div class="card pad bc-rect"><b>${b.documents.verrou ? 'Modification par rectification' : 'Modification'}</b><div class="s">${ui.esc(b.documents.rectification)}</div></div>`;
    if (!b.definitif && b.documents && b.documents.noteAnnee) h += `<p class="copie">${ui.esc(b.documents.noteAnnee)}</p>`; // /lmnp s'ouvre sur l'année en cours (M6)
    h += ui.H(`Parcours du bilan ${ui.esc(b.an || '')}`, '6 étapes') + '<div class="card">' + b.etapes.map((e, i) => {
      const ds = docs.filter((x) => x.etape === e.id);
      return `<div class="bc-et"><div class="bc-l"><span class="bc-n">${i + 1}</span><b>${ui.esc(e.titre)}</b><span class="${TAG[e.etat] || 'tagv'}">${ui.esc(e.etat)}</span></div>`
        + `<div class="s">${ui.esc(e.detail)}</div>`
        // D102 (audit de forme du 13/12, correction 1) : source et pages liées repliées sous « Source et documents » ; une phrase simple visible
        + `<details class="bc-plus"><summary>${ds.length ? 'Source et documents' : 'Source'}</summary><div class="bc-src">${ui.esc(e.source)}</div>`
        + ds.map((x) => `<div class="row" data-lien="${ui.esc(x.lien)}"><span class="ti" style="background:${C.bleu[0]};color:${C.bleu[1]}">${ui.ic('doc')}</span><div><div class="t">${ui.esc(x.titre)}</div><div class="s">${ui.esc(x.detail)}</div><div class="s">Modifier : ${ui.esc(x.modifier)}</div></div><span class="s bc-nt">nouvel onglet ↗</span></div>`).join('') + '</details></div>';
    }).join('') + '</div>';
    if (b.documents && (b.documents.absents || []).length) h += `<p class="copie">${b.documents.absents.map(ui.esc).join(' · ')}</p>`;
    if (b.pieces) { // D66
      const cle = `lmnp|${b.an}`, c = b._comparaison || (comps[cle] && !comps[cle]._enCours ? comps[cle] : null);
      if (!b._comparaison && b.pieces.comparaison && !b.pieces.aucune) chargerComparaison(cle, b.pieces.comparaison, ui);
      h += `<div data-pieces="${ui.esc(cle)}">${piecesHtml(Object.assign({}, b.pieces, { cabinet: b.piecesCabinet || [] }), c, ui)}</div>`;
    }
    // D95 : statut fiscal de l'année (contrôle L13 du moteur, CGI art. 155 IV) et prix d'achat hors terrain = composants (L7)
    const S = b.statut;
    h += ui.H('Statut de l’année : LMNP ou LMP', '');
    // D103 (note de forme) : une phrase simple ; le texte du contrôle et la règle (article de loi) repliés
    const simpleS = S && (S.statut === 'LMNP' ? 'Location meublée non professionnelle.' : S.statut === 'LMP' ? 'Location meublée professionnelle.' : 'Recettes au-dessus de 23 000 € : le statut dépend des autres revenus d’activité du foyer.');
    if (!S) h += '<div class="card pad"><div class="s">À vérifier : contrôle non lu (registre illisible ou absent).</div></div>';
    else h += `<div class="card pad"><span class="${S.statut === 'LMNP' ? 'tagg' : S.statut === 'LMP' ? 'tagr' : 'tagv'}">${ui.esc(S.statut)}</span><div class="s" style="margin-top:6px">${simpleS}</div>${S.aConfirmer ? `<div class="s">${ui.esc(S.aConfirmer)}</div>` : ''}<details class="bc-plus"><summary>Règle et détail</summary><div class="bc-src">${ui.esc(S.texte)}</div><div class="bc-src">Règle : ${ui.esc(S.regle)}</div></details></div>`;
    const K = b.composants;
    h += ui.H('Prix d’achat hors terrain', 'acte et comptes du cabinet');
    if (!K) h += '<div class="card pad"><div class="s">À vérifier : comptes d’immobilisations non lus.</div></div>';
    // D103 (note de forme) : tableau d'une ligne par appartement ; sources et numéros de comptes repliés
    else h += '<div class="card bc-tab"><table class="bc-num"><thead><tr><th>Appartement</th><th>Prix hors terrain</th><th>Construction inscrite</th><th>Contrôle</th></tr></thead><tbody>'
      + K.map((k) => `<tr><td>${ui.esc(k.bien)}${k.aConfirmer ? ' <span class="bc-av">à confirmer</span>' : ''}</td><td>${cel(ui, k.prix)}</td><td>${cel(ui, k.composants)}</td><td class="${k.ok ? 'bc-ok' : 'bc-rouge'}">${k.etat === 'ok' ? '✓ égal' : k.etat === 'explique' ? 'écart expliqué' : 'à vérifier'}</td></tr>`).join('')
      + '</tbody></table><details class="bc-plus bc-pad"><summary>Sources</summary>'
      + K.map((k) => `<div class="bc-src"><b>${ui.esc(k.bien)}</b> : ${ui.esc(k.nature === 'acte' ? 'acte : ' : (k.nature || '') + ' : ')}${ui.esc(k.source || 'non renseignée')}${k.aConfirmer ? ' · à confirmer : ' + ui.esc(k.aConfirmer) : ''}${k.etat !== 'ok' ? ' · ' + ui.esc(k.texte || '') + (k.raison ? ' (' + ui.esc(k.raison) + ')' : '') : ''}</div>`).join('')
      + '<div class="bc-src">Prix lu sur l’acte (ou valeur d’entrée pour un logement personnel mis en location) ; part du terrain lue dans les comptes du cabinet (211), jamais amortie ; construction = compte 213 ; agencements et mobilier à part (2181, 2184).</div></details></div>';
    h += simulations(b, ui); // D96 (point 5) : micro-BIC ou réel, plus-value si on vend, CFE
    // Amortissements par appartement (état 39 C, registre 39 C, cumul d'ouverture)
    const a = b.amortissements;
    h += ui.H('Amortissements par appartement', 'ils ne peuvent jamais créer de déficit');
    if (!a) h += '<div class="card pad"><div class="s">À vérifier : état 39 C non lu (registre illisible ou absent).</div></div>';
    else {
      const avant = a.ouverture ? `Amorti au ${ui.esc(ui.dateFr(a.ouverture))}` : null;
      // D102 (correction 10) : colonne « Cumul déduit » montrée seulement si au moins un appartement a son cumul ; sinon dite une fois
      const avecCumul = a.lignes.some((l) => typeof l.cumulDeduit === 'number');
      const cumulTd = (l) => (typeof l.cumulDeduit === 'number' ? ui.eur(l.cumulDeduit / 100) + (l.cumulComplet ? '' : ` <small>depuis ${ui.esc(l.cumulDepuis || '?')}</small>`) : '<span class="bc-av">à reprendre</span>');
      h += '<div class="card bc-tab"><table class="bc-num"><thead><tr><th>Appartement</th>' + (avant ? `<th>${avant}</th>` : '') + '<th>Dotation de l’année</th><th>Déduite</th><th>Reportée début</th><th>Reportée fin</th>' + (avecCumul ? '<th>Cumul déduit</th>' : '') + '</tr></thead><tbody>'
        + a.lignes.map((l) => `<tr><td>${ui.esc(l.nom)}</td>` + (avant ? `<td>${cel(ui, l.comptabiliseAvant)}</td>` : '') + `<td>${cel(ui, l.dotation)}</td><td>${cel(ui, l.deduite)}</td><td>${cel(ui, l.reportDebut)}</td><td>${cel(ui, l.reportFin)}</td>` + (avecCumul ? `<td>${cumulTd(l)}</td>` : '') + '</tr>').join('')
        + `<tr class="bc-tot"><td>Total</td>` + (avant ? '<td></td>' : '') + `<td>${cel(ui, a.total.dotation)}</td><td>${cel(ui, a.total.deduite)}</td><td>${cel(ui, a.total.reportDebut)}</td><td>${cel(ui, a.total.reportFin)}</td>${avecCumul ? '<td></td>' : ''}</tr></tbody></table>`
        // D102 (chiffre « à vérifier » de l'audit) : année signée, total reporté LU dans la liasse du cabinet et écart avec le registre (serveur)
        + (a.cabinet ? `<div class="s bc-pad">Liasse du cabinet : ${cel(ui, a.cabinet.reportFin)} reportés à la fin de l’année${typeof a.cabinet.ecart !== 'number' ? ' ; écart avec le registre : à vérifier (total du registre non lu)' : a.cabinet.ecart ? ` ; le registre en compte ${cel(ui, Math.abs(a.cabinet.ecart))} de ${a.cabinet.ecart > 0 ? 'plus' : 'moins'} (détail : comparaison avec le cabinet ci-dessus) ; la liasse déposée fait foi` : ' : égal au registre'}.</div>` : '')
        + `<div class="s bc-pad">Reste à amortir au 31/12 : ${cel(ui, a.resteAAmortir)} ; par appartement : voir le plan ci-dessous.${a.prorata ? ' Répartition par appartement des reports : au prorata des dotations, à confirmer.' : ''}${avecCumul ? '' : ' Cumul déduit par appartement : à reprendre (pas encore tenu).'}</div></div>`;
    }
    // D97 (point 6) : plan d'amortissement par appartement, en PDF (tableau du cabinet, puis linéaire jusqu'à la fin)
    const PL = b.plans;
    h += ui.H('Plan d’amortissement par appartement', PL && PL.au ? 'tableau du cabinet au ' + ui.dateFr(PL.au) : '');
    if (!PL || !PL.lignes.length) h += '<div class="card pad"><div class="s">À vérifier : tableau des amortissements du cabinet absent ou illisible dans les réglages.</div></div>';
    else h += '<div class="card bc-tab"><table><thead><tr><th>Appartement</th><th>Terrain (non amorti)</th><th>À amortir</th><th>Amorti au ' + ui.esc(ui.dateFr(PL.au)) + '</th><th>Reste au ' + ui.esc(ui.dateFr(PL.au)) + '</th><th>Fin du mobilier (calculée)</th><th>Fin (calculée)</th><th>PDF</th></tr></thead><tbody>'
      + PL.lignes.map((l) => `<tr><td>${ui.esc(l.nom)}</td><td>${cel(ui, l.terrain)}</td><td>${cel(ui, l.valeur)}</td><td>${cel(ui, l.cumul)}</td><td>${cel(ui, l.vnc)}</td><td>${l.finMobilier || '—'}</td><td>${l.fin || '<span class="bc-av">à vérifier</span>'}</td>`
        + `<td><a class="bc-nt" href="${ui.esc(l.lien)}" download>Télécharger</a></td></tr>`).join('')
      + `</tbody></table><div class="s bc-pad">Amorti et reste : lus sur le tableau du cabinet (reste + terrains = valeur nette du bilan). Années suivantes : annuité = valeur ÷ durée, 1re année au prorata des jours (360 par an). Achats plus récents : pas encore dedans.${PL.erreurs.length ? ' À vérifier : ' + ui.esc(PL.erreurs.join(' ; ')) + '.' : ''}</div></div>`;
    // Contrôle des loyers : registre (brut − commissions) contre récapitulatif de la plateforme
    const L = b.loyers;
    h += ui.H('Loyers du registre et récapitulatifs des plateformes', L && L.ecarts ? `${L.ecarts} écart${L.ecarts > 1 ? 's' : ''}` : '');
    if (!L) h += '<div class="card pad"><div class="s">À vérifier : registre non lu.</div></div>';
    else if (!L.lignes.length) h += '<div class="card pad"><div class="s">Aucun loyer de plateforme de location dans le registre de l’année.</div></div>';
    else h += '<div class="card bc-tab"><table><thead><tr><th>Appartement</th><th>Plateforme</th><th>Registre (brut − commissions)</th><th>Récapitulatif</th><th>Écart</th></tr></thead><tbody>'
      + L.lignes.map((l) => `<tr><td>${ui.esc(l.bien)}</td><td>${ui.esc(l.plateforme)}</td><td>${ui.eur(l.registre / 100)}</td>`
        + (l.etat === 'non vérifié' ? '<td><span class="bc-av">non vérifié</span></td><td>—</td>'
          : `<td>${ui.eur(l.recapitulatif / 100)}</td><td class="${l.etat === 'ecart' ? 'bc-rouge' : 'bc-ok'}">${l.etat === 'ecart' ? ui.eur(l.ecart / 100) : '0 €'}</td>`) + '</tr>').join('')
      + '</tbody></table>' + (() => {
        // D103 tour 3 : la raison (nom de fichier attendu) n'est plus recopiée sur chaque ligne ; une phrase, le détail replié
        const nv = L.lignes.filter((l) => l.etat === 'non vérifié');
        const raisons = [...new Set(nv.map((l) => l.raison).filter(Boolean))];
        return (nv.length ? '<div class="s bc-pad">Pour comparer : déposer l’historique annuel des versements de chaque plateforme dans le dossier de l’appartement.</div>' : '')
          + `<details class="bc-plus bc-pad"><summary>Comment c’est comparé</summary><div class="s">Historique annuel des versements de la plateforme, relu dans le dossier de l’appartement ; comparaison au centime.</div>${raisons.map((r) => `<div class="s">${ui.esc(r)}</div>`).join('')}</details>`;
      })() + '</div>';
    return h;
  }

  // D96 (point 5, Franck 13/12/2026) : simulations lues par le serveur (api/_simulations.js) ; la plus-value se calcule à la saisie
  // avec public/compta-simul.js (seule fonction du calcul). Rien n'est enregistré ; donnée absente = « à saisir » ou « à vérifier ».
  const pct = (x) => `${String(Math.round(x * 1000) / 10).replace('.', ',')} %`;
  function simulations(b, ui) {
    const S = b.simulations;
    let h = ui.H('Simulations', 'rien n’est enregistré');
    if (!S) return h + '<div class="card pad"><div class="s">À vérifier : registre non lu.</div></div>';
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
      if ((M.aVerifier || []).length) h += `<details class="cf-det"><summary class="s">À vérifier (${M.aVerifier.length})</summary>${M.aVerifier.map((x) => `<div class="s">${ui.esc(x)}</div>`).join('')}</details>`;
      h += `<details class="bc-plus"><summary>Règle</summary><div class="bc-src">${ui.esc(M.regle || '')} ; plafond ${ui.esc(ui.eur(M.plafond))} (${ui.esc(ui.eur(M.plafondNonClasse))} tourisme non classé)</div></details>`; // D103 tour 3 : articles repliés
    }
    h += '</div>';
    const D = S.plusValue;
    h += '<div class="card pad" style="margin-top:10px"><details class="bc-plus bc-sim"><summary><b>Simuler une vente</b> <span class="s">plus-value si tu vends un appartement</span></summary>'; // D103 tour 3 : formulaire replié
    if (!D || !(D.biens || []).length) h += '<div class="s">À vérifier : appartements non lus.</div>';
    else {
      const cle = `lmnp|${b.an}`;
      h += `<form class="sim" data-simul="${ui.esc(cle)}"><label class="s">Appartement <select name="bien">${D.biens.map((x, i) => `<option value="${i}">${ui.esc(x.bien)}</option>`).join('')}</select></label>`
        + '<label class="s">Prix de vente (€) <input name="prix" inputmode="decimal" required></label>'
        + '<label class="s">Date de vente <input name="vente" type="date" required></label>'
        + '<label class="s">Date d’achat (acte) <input name="achat" type="date"></label>'
        + '<label class="s">Prix d’achat (€) <input name="prixAchat" inputmode="decimal" placeholder="vide = prix lu sur l’acte"></label>'
        + '<label class="s">Frais d’achat réels (€, sinon forfait 7,5 %) <input name="frais" inputmode="decimal"></label>'
        + '<label class="s">Travaux non déduits (€, sinon forfait 15 % après 5 ans) <input name="travaux" inputmode="decimal"></label>'
        + '<label class="s">Amortissements déduits du logement seul (€) <input name="deduits" inputmode="decimal" placeholder="vide = cumul lu, mobilier compris"></label>'
        + '<button type="submit" class="btn">Simuler</button></form>'
        + `<div data-simul-res="${ui.esc(cle)}"></div>`
        + `<details class="bc-plus"><summary>Règle</summary><div class="bc-src">Statut de l’année : ${ui.esc(D.statut || 'à vérifier')}. LMNP : régime des particuliers, prix d’achat moins les amortissements déduits (CGI 150 VB III). LMP : plus-value professionnelle, exonération possible (CGI 151 septies). Les deux sont montrés tant que le statut n’est pas confirmé par le cabinet.</div></details>`;
    }
    h += '</details></div>';
    const C = S.cfe;
    h += '<div class="card pad" style="margin-top:10px"><b>CFE</b>';
    if (!C) h += '<div class="s">À vérifier : registre non lu.</div>';
    else {
      h += C.total != null ? `<div class="mt"><div class="s">CFE ${ui.esc(C.an)} payée (registre)</div><div class="amt">${cel(ui, C.total)}</div></div>` + C.lignes.map((l) => `<div class="s">${ui.esc(l.bien)} · ${ui.esc(ui.dateFr(l.date))} · ${ui.esc(l.objet)}</div>`).join('')
        : `<div class="s">Avis de CFE ${ui.esc(C.an)} pas encore au registre.</div>`;
      if (C.controle) h += `<div class="s">${ui.esc(C.controle.texte)}</div>`;
      h += '<details class="bc-plus"><summary>Règle</summary><div class="bc-src">Montant lu sur l’avis (la base dépend de la commune), jamais calculé ; CGI art. 1647 D.</div></details>';
    }
    return h + '</div>';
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
  const ETAT = { explique: '', non_compare: '<span class="bc-av">non comparé</span> ' };
  /** Bloc « Pièces de l'année » et « Comparaison avec le cabinet » (pur, testé). p = b.pieces ; c = comparaison lue (null = en cours). */
  function piecesHtml(p, c, ui) {
    if (!p) return '';
    let h = ui.H('Pièces de l’année', ui.esc(p.texte || ''));
    // D74 : année close, documents définitifs du cabinet (bilan et liasse corrigés, déclaration) en tête ; sans lien = où le trouver
    if ((p.cabinet || []).length) h += '<div class="card">' + p.cabinet.map((x) => `<div class="row"><span class="ti">${ui.ic('doc')}</span><div>${x.lien ? `<a class="t bc-a" href="${ui.esc(x.lien)}" target="_blank" rel="noopener">${ui.esc(x.titre)} ↗</a>` : `<span class="t">${ui.esc(x.titre)}</span>`}<div class="s">${ui.esc(x.format)} · du cabinet</div></div></div>`).join('') + '</div>';
    if (p.aucune || !(p.liens || []).length) return h + '<div class="card pad"><div class="s">Aucun mois fini : pas encore de pièce.</div></div>';
    h += '<div class="card">' + p.liens.map((x) => `<a class="row bc-lien" href="${ui.esc(x.lien)}" download><span class="ti">${ui.ic('doc')}</span><div><div class="t">${ui.esc(x.titre)}</div><div class="s">${ui.esc(x.format === 'texte' ? '' : x.format)}</div></div><span class="s bc-nt">Télécharger</span></a>`).join('') + '</div>';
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
    if (c.fec && !c.fec.conforme) puces.push('Fichier des écritures : SIREN à ajouter dans les réglages');
    // D103 (note de forme) : tous sans document du cabinet = une seule phrase
    const sans = puces.filter((x) => typeof x === 'string' && / : pas de document du cabinet$/.test(x));
    if (sans.length >= 2 && sans.length === Object.keys(cp).filter((k) => cp[k]).length) { const autres = puces.filter((x) => !sans.includes(x)); puces.length = 0; puces.push('Aucun document du cabinet pour cette année : comparaison quand il les remettra', ...autres); }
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
    if (det.length || notes.length) h += `<details class="bc-plus"><summary>Détail des écarts et sources</summary><div class="bc-tab">${det.join('')}</div>${notes.map((x) => `<div class="s">${ui.esc(x)}</div>`).join('')}</details>`;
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
      h += ui.H(`Résultat imposable ${ui.esc(an)}`, '') + `<div class="card pad"><div class="s">Résultat imposable</div><div class="cf-moyen">${eurC(ui, moteur)}</div>`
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
    // D102 (correction 8) : location meublée, plus de bloc « Déclaration » répété (documents sous chaque étape) ; « Préparer et éditer » seulement tant que le parcours n'est pas lu
    if (V.piecesDeclaration && ent.id !== 'lmnp') h += V.piecesDeclaration(ui);
    if (!(bil && Array.isArray(bil.etapes))) h += ui.H('Préparer et éditer', '') + '<div class="card">' + liens(ent, an).map(([t, s, href]) => ui.row(C.bleu[0], C.bleu[1], 'doc', ui.esc(t), ui.esc(s), ` data-lien="${ui.esc(href)}"`)).join('') + '</div>';
    return h;
  };
  racine.ComptaVues.comptable.parcours = parcours;
  racine.ComptaVues.comptable.pieces = piecesHtml;
  racine.ComptaVues.comptable.resultatPV = resultatPV;
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.comptable;
})(typeof window !== 'undefined' ? window : globalThis);
