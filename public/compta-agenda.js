// Écran Compta v4, onglet « Agenda » (09/12/2026, maquettes validées par Franck, D47).
// Pur et testable : ComptaVues.agenda(ent, d, ui) → HTML. d = réponse de etat_lmnp ou etat_gestion.
// Rien n'est écrit en dur : chaque nom, nombre, mois ou date vient d'un champ de d. Aucune échéance
// n'est inventée : la partie « Échéances » ne montre que les champs « limite » présents dans d.
(function (racine) {
  const tab = (x) => (Array.isArray(x) ? x : []);
  const nb = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const pl = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
  // Une ligne de banque arrive en objet { date, montant } ou, dans certains résumés, en tableau [date, montant, note].
  const montantDe = (x) => (Array.isArray(x) ? Number(x[1]) : x && Number(x.montant));
  const sommeLignes = (l) => tab(l).reduce((a, x) => a + (Number.isFinite(montantDe(x)) ? montantDe(x) : 0), 0);
  const sommeTexte = (ui, l) => (tab(l).length > 1 ? `somme des ${tab(l).length} lignes : ${ui.eur(sommeLignes(l))}` : `montant : ${ui.eur(sommeLignes(l))}`);
  const aDesMontants = (l) => tab(l).some((x) => Number.isFinite(montantDe(x)));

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
    return (c && (pc[c] || (c.startsWith('robot:') ? pc.robot : null))) || null;
  };
  // Texte « qui le fait » d'une règle : libellé, geste ou raison, preuve (fichier de code) et préparation par l'appli.
  function quiTexte(ui, QF, r) {
    if (!QF) return '';
    if (!r) return ui.esc(libQui(QF, null));
    let t = `<b>${ui.esc(libQui(QF, r.faitPar))}</b>${r.geste ? ' : ' + ui.esc(r.geste) : ''}${r.raison ? ` (${ui.esc(r.raison)})` : ''}`;
    const p = r.prepare;
    if (p) t += ` · préparation${p.quoi ? ' (' + ui.esc(p.quoi) + ')' : ''} : ${ui.esc(libQui(QF, p.faitPar))}${p.raison ? ` (${ui.esc(p.raison)})` : ''}`;
    const preuves = [r.preuve, p && p.preuve].filter(Boolean);
    if (preuves.length) t += `<br><small style="color:#6B7280">Preuve : ${preuves.map(ui.esc).join(' ; ')}</small>`;
    return t;
  }

  // Liste des tâches lues dans d, dans l'ordre de priorité demandé : relevés, papiers attendus, lignes à justifier, puis le reste.
  function taches(d, ui) {
    const b = d.banque || {}, e = b.entrees || {}, annee = d.annee, T = [], QF = reglesQui(d);
    const comptes = tab(b.comptesManquants).filter((c) => c && (c.compte || tab(c.mois).length));
    if (comptes.length) {
      const nMois = comptes.reduce((a, c) => a + tab(c.mois).length, 0);
      T.push({
        cle: 'releves', ic: 'bank', coul: 'rouge', onglet: 2,
        titre: comptes.length === 1 ? `Ajouter ${pl(nMois, 'relevé', 'relevés')} du compte ${ui.esc(comptes[0].compte)}` : `Ajouter les relevés de ${comptes.length} comptes`,
        sous: comptes.length === 1 ? moisTexte(ui, comptes[0], annee) || 'mois à vérifier' : '',
        detail: comptes.length === 1 ? [] : comptes.map((c) => ({ t: ui.esc(c.compte || 'compte à vérifier'), s: moisTexte(ui, c, annee) || 'mois à vérifier' })),
        note: b.etat ? `État du contrôle : ${ui.esc(b.etat)}` : '',
        etapes: [comptes.length === 1 ? 'Ouvre l’espace en ligne de la banque de ce compte et cherche ses relevés.' : 'Ouvre l’espace en ligne de la banque de chaque compte cité et cherche ses relevés.', 'Télécharge les mois indiqués, en PDF, sans les modifier.', 'Touche « Déposer » ici pour les ajouter.'],
      });
    }
    const manq = tab(d.manquants).filter(Boolean);
    if (manq.length) {
      const docs = [...new Set(manq.map((m) => m.document).filter(Boolean))];
      T.push({
        cle: 'papiers', ic: 'doc', coul: 'rouge', onglet: 2,
        titre: `Déposer ${pl(manq.length, 'papier attendu', 'papiers attendus')}`,
        sous: docs.slice(0, 2).map(ui.esc).join(', ') + (docs.length > 2 ? '…' : ''),
        detail: manq.slice(0, 5).map((m) => ({ t: ui.esc(m.document || 'papier à vérifier') + (m.libelle ? ` · ${ui.esc(m.libelle)}` : ''), s: [m.ou ? `où : ${ui.esc(m.ou)}` : '', QF ? ui.esc(libQui(QF, (reglePapier(QF, m.collecte) || {}).faitPar)) : ''].filter(Boolean).join(' · ') })),
        qui: QF ? quiPapiers(ui, QF, manq) : '',
        plus: manq.length > 5 ? manq.length - 5 : 0,
        etapes: ['Retrouve chaque papier cité (l’endroit où le chercher est indiqué quand il est connu).', 'Garde-le en PDF ou en photo bien lisible.', 'Touche « Déposer » ici pour l’ajouter.'],
      });
    }
    const aj = tab(b.aJustifier), nAj = aj.length || nb(b.parStatut && b.parStatut['à justifier']);
    if (nAj) {
      T.push({
        cle: 'justifier', ic: 'tag', coul: 'ambre', onglet: 2,
        titre: `Justifier ${pl(nAj, 'ligne du relevé', 'lignes du relevé')}`,
        sous: aj.length && aDesMontants(aj) ? sommeTexte(ui, aj) : 'une ligne à la fois',
        etapes: ['Ouvre l’onglet Papiers, touche « dépenses sans papier » et choisis une ligne.', 'Retrouve la facture ou le ticket qui correspond (même date, même montant).', 'Touche « Déposer » ici pour l’ajouter.'],
      });
    }
    const q = tab(e.questions);
    if (q.length) T.push({ cle: 'entrees', ic: 'mail', coul: 'violet', onglet: 2, titre: `${q.length > 1 ? 'Dire ce que sont' : 'Dire ce qu’est'} ${pl(q.length, 'entrée d’argent', 'entrées d’argent')}`, sous: aDesMontants(q) ? sommeTexte(ui, q) : 'une question à la fois',
      etapes: ['Ouvre l’onglet Papiers : la liste est dans « Plus de détails » (Entrées d’argent à expliquer).', 'Dis à Claude ce qu’est chaque entrée (loyer, remboursement, virement entre tes comptes…).'] });
    const pa = tab(e.piecesAttendues);
    if (pa.length) T.push({ cle: 'pieces', ic: 'doc', coul: 'bleu', onglet: 2, titre: `Déposer ${pl(pa.length, 'papier d’entrée d’argent attendu', 'papiers d’entrées d’argent attendus')}`, sous: aDesMontants(pa) ? sommeTexte(ui, pa) : 'un papier par entrée' });
    const nl = tab(b.nonLus);
    if (nl.length) T.push({ cle: 'nonlus', ic: 'search', coul: 'ambre', onglet: 2, titre: nl.length > 1 ? `${nl.length} relevés lus en partie ou pas lus` : '1 relevé lu en partie ou pas lu', sous: [...new Set(nl.map((x) => x && x.raison).filter(Boolean))].slice(0, 2).map(ui.esc).join(', ') || 'à vérifier' });
    const av = tab(d.a_verifier);
    if (av.length) T.push({ cle: 'verifier', ic: 'search', coul: 'ambre', onglet: 2, titre: `Vérifier ${pl(av.length, 'papier', 'papiers')}`, sous: [...new Set(av.map((x) => x.document).filter(Boolean))].slice(0, 2).map(ui.esc).join(', ') || 'à vérifier' });
    const ac = tab(d.a_classer);
    if (ac.length) T.push({ cle: 'classer', ic: 'box', coul: 'violet', onglet: 2, titre: `Ranger ${pl(ac.length, 'papier à classer', 'papiers à classer')}`, sous: '1 geste par papier' });
    for (const x of T) if (x.qui === undefined) x.qui = QF ? quiTexte(ui, QF, (QF.taches || {})[x.cle] || null) : '';
    return T;
  }

  // Papiers attendus : nombre de papiers par « qui le fait » (règle de leur collecte), puis chaque règle avec sa raison et sa preuve.
  function quiPapiers(ui, QF, manq) {
    const g = new Map();
    for (const m of manq) { const r = reglePapier(QF, m.collecte), k = r ? JSON.stringify(r) : ''; g.set(k, { r, n: ((g.get(k) || {}).n || 0) + 1 }); }
    return [...g.values()].map((x) => `${pl(x.n, 'papier', 'papiers')} : ${quiTexte(ui, QF, x.r)}`).join('<br>');
  }

  // Échéances : seulement les dates « limite » données par d (papiers attendus et papiers d'entrées d'argent).
  function echeances(d, ui) {
    const L = [], QF = reglesQui(d);
    for (const m of tab(d.manquants)) if (m && m.limite) L.push({ date: String(m.limite), t: ui.esc(m.document || 'papier à vérifier') + (m.libelle ? ` · ${ui.esc(m.libelle)}` : ''), qui: QF ? quiTexte(ui, QF, reglePapier(QF, m.collecte)) : '' });
    const parDate = {};
    for (const p of tab(d.banque && d.banque.entrees && d.banque.entrees.piecesAttendues)) if (p && p.limite) parDate[p.limite] = (parDate[p.limite] || 0) + 1;
    for (const [date, n] of Object.entries(parDate)) L.push({ date, t: `${pl(n, 'papier d’entrée d’argent attendu', 'papiers d’entrées d’argent attendus')}`, qui: QF ? quiTexte(ui, QF, (QF.taches || {}).pieces || null) : '' });
    // D58 : déclarations et paiements de l'année (calendrier fiscal de l'appli, sources citées), lus avec l'état des lieux.
    const p = d._photo || {};
    for (const c of tab(p.calendrier)) if (c && c.date) L.push({ date: String(c.date), t: ui.esc(c.quoi || 'échéance'), cal: true, note: c.aConfirmer ? ui.esc(c.aConfirmer) : c.confirmee ? '' : 'date estimée, à confirmer', source: c.source ? ui.esc(c.source) : '', qui: QF ? quiTexte(ui, QF, c.quiFait || null) : '' });
    return L.sort((a, b) => a.date.localeCompare(b.date));
  }

  racine.ComptaVues = racine.ComptaVues || {};
  racine.ComptaVues.echeances = echeances; // reprise par l'état des lieux de l'accueil (D53)
  racine.ComptaVues.agenda = function (ent, d, ui) {
    d = d || {};
    const T = taches(d, ui), E = echeances(d, ui), C = ui.COUL;
    // Date du dernier calcul, lue dans d : sert seulement à dire qu'une date limite est déjà passée.
    const calcul = String(d.calcule_le || (d.controle && d.controle.le) || '').slice(0, 10);
    let h = '';
    const u = T[0];
    if (!u) {
      const etatB = d.banque && d.banque.etat ? ui.esc(d.banque.etat) : '';
      h += `<div class="card"><div class="ext"><span class="tago">À vérifier</span></div><div style="padding:0 16px 14px"><div class="t">Aucune tâche urgente trouvée dans l’état reçu</div><div class="s">${etatB ? `Contrôle des relevés : ${etatB}` : 'Aucun relevé manquant, papier attendu ni ligne à justifier n’est listé.'}</div></div></div>`;
    } else {
      const det = tab(u.detail).map((x) => `<div class="mt"><div><div class="t">${x.t}</div>${x.s ? `<div class="s">${x.s}</div>` : ''}</div></div>`).join('') + (u.plus ? `<div class="mt"><div class="s">+ ${pl(u.plus, 'autre', 'autres')}</div></div>` : '');
      const etapes = u.etapes || ['Ouvre l’onglet indiqué.', 'Traite un élément à la fois.', 'Touche « Déposer » ici pour ajouter un papier.'];
      h += `<div class="card" data-tache="${u.cle}"><div class="ext"><span class="tagr">Le plus urgent</span></div>`
        + `<div style="padding:0 16px 10px"><div class="t">${u.titre}</div>${u.sous ? `<div class="s">${u.sous}</div>` : ''}${u.note ? `<div class="s">${u.note}</div>` : ''}${u.qui ? `<div class="s" data-qui>${u.qui}</div>` : ''}</div>`
        + (det ? `<div style="margin-bottom:10px">${det}</div>` : '')
        + `<div class="help"><p>Comment faire</p><ol>${etapes.map((x) => `<li>${x}</li>`).join('')}</ol></div>`
        + `<div style="display:flex;gap:8px;padding:0 14px 14px"><span class="pill dark" data-action="deposer">${ui.ic('up', 14)}Déposer</span><span class="pill" data-onglet="${u.onglet}">Voir le détail</span></div></div>`;
    }
    const suite = T.slice(1);
    if (suite.length) {
      h += ui.H('Ensuite', pl(suite.length, 'tâche', 'tâches'));
      h += '<div class="card">' + suite.map((x) => { const [bg, fg] = C[x.coul] || C.gris; return ui.row(bg, fg, x.ic, x.titre, [x.sous || '', x.qui ? `<span data-qui>${x.qui}</span>` : ''].filter(Boolean).join(' · '), ` data-onglet="${x.onglet}" data-tache="${x.cle}"`); }).join('') + '</div>';
    }
    // Agenda complet (D58) : papiers attendus, déclarations et paiements de l'année, rendez-vous Outlook, par date.
    const auj = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 10);
    const p = d._photo || {};
    const tout = E.map((x) => ({ cle: x.date.slice(0, 10), html: ui.row(x.cal ? C.ambre[0] : C.bleu[0], x.cal ? C.ambre[1] : C.bleu[1], 'cal', x.t, `${x.cal ? 'à faire avant le' : 'date limite :'} ${ui.esc(ui.dateFr(x.date))}${x.date.slice(0, 10) < (calcul && !x.cal ? calcul : auj) ? ' · en retard' : ''}${x.note ? ' · ' + x.note : ''}${x.qui ? `<br><span data-qui>${x.qui}</span>` : ''}${x.source ? `<br><small style="color:#6B7280">Source : ${x.source}</small>` : ''}`, x.cal ? '' : ' data-onglet="2"') }));
    for (const r of tab(p.rdv)) if (r && r.debut && String(r.debut).slice(0, 10) >= auj) tout.push({ cle: String(r.debut).slice(0, 10), html: ui.row(C.violet[0], C.violet[1], 'cal', ui.esc(r.titre || 'Rendez-vous'), `rendez-vous · ${ui.esc(ui.dateFr(r.debut))}${!r.journee && String(r.debut).length > 10 ? ' à ' + ui.esc(String(r.debut).slice(11, 16)) : ''}`) });
    tout.sort((a, b) => a.cle.localeCompare(b.cle));
    if (tout.length) h += ui.H('Agenda complet', pl(tout.length, 'échéance', 'échéances')) + '<div class="card">' + tout.map((x) => x.html).join('') + '</div>';
    if (p.calendrierErreur) h += `<p class="copie">Calendrier des déclarations non lu : ${ui.esc(p.calendrierErreur)}</p>`;
    return h;
  };
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.agenda;
})(typeof window !== 'undefined' ? window : globalThis);
