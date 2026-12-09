// Écran Compta v4 (09/12/2026, maquettes validées par Franck, D47) : onglet « Papiers ».
// Pur et testable : tout vient de d (etat_lmnp ou etat_gestion) ; champ absent → la ligne n'est pas affichée.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};

  const nb = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
  const sansExt = (s) => String(s || '').replace(/\.[a-z0-9]{2,4}$/i, '');
  // Libellé court d'une période lue : 'AAAA-MM' → mois, 'AAAA' → année, sinon le libellé fourni.
  const libPeriode = (m, ui) => {
    const p = String(m.periode || '');
    if (/^\d{4}-\d{2}$/.test(p)) return ui.MOIS[Number(p.slice(5, 7)) - 1] || p;
    return m.libelle || p;
  };
  // Liste des périodes d'un même document : « 10 mois, janv. à oct. » si mois consécutifs, sinon énumérées.
  const periodes = (liste, ui) => {
    if (liste.length === 1) return liste[0].libelle || libPeriode(liste[0], ui);
    const mois = liste.map((m) => String(m.periode || '')).filter((p) => /^\d{4}-\d{2}$/.test(p)).sort();
    if (mois.length === liste.length) {
      const idx = mois.map((p) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7)));
      const suite = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
      const lib = (p) => ui.MOIS[Number(p.slice(5, 7)) - 1];
      if (suite) return `${mois.length} mois, ${lib(mois[0])} à ${lib(mois[mois.length - 1])}`;
      return `${mois.length} mois : ${mois.map(lib).join(', ')}`;
    }
    return liste.map((m) => libPeriode(m, ui)).join(', ');
  };

  /** Papiers d'impôts à relire (D57 : affichés dans l'onglet Bilan comptable). */
  function impotsALire(d, ui) {
    const C = ui.COUL; let h = '';
    const impots = Array.isArray(d.documents_impot_a_lire) ? d.documents_impot_a_lire : [];
    if (impots.length) {
      const ans = [...new Set(impots.map((x) => Number(x.an)).filter((a) => a > 0))].sort((a, b) => a - b);
      const per = ans.length ? (ans.length === 1 ? `revenus ${ans[0]} · ` : `revenus ${ans[0]} à ${ans[ans.length - 1]} · `) : '';
      h += ui.H(`Papiers d’impôts à relire · ${impots.length}`);
      h += `<div class="card">${ui.row(C.violet[0], C.violet[1], 'search', 'Déclarations et avis d’impôt', `${per}chiffres pas encore vérifiés`, ' data-action="pieces"')}</div>`;
    }

    return h;
  }
  racine.ComptaVues.impotsALire = impotsALire;

  racine.ComptaVues.papiers = function (ent, d, ui) {
    d = d || {};
    ent = ent || {};
    const esc = ui.esc;
    const t = d.total || {};
    const C = ui.COUL;
    let h = '';

    // Recherche : ouvre la page des pièces.
    const exemple = ent.id === 'lmnp' ? 'marchand, mois, bien…' : ent.id === 'perso' ? 'impôt, banque, année…' : 'fournisseur, mois…';
    h += `<a href="/pieces${ent && ent.id ? `?domaine=${encodeURIComponent(ent.id)}` : ''}" class="search" style="text-decoration:none">${ui.ic('search', 18)}Chercher : ${exemple}</a>`;

    // Scanner / Déposer.
    if (ent.id === 'lmnp') {
      h += `<div class="big3" style="margin-top:12px"><div class="bt" data-action="scanner"><i style="background:#1A1C21;color:#fff">${ui.ic('cam', 20)}</i>Scanner</div><div class="bt" data-action="deposer"><i style="background:${C.bleu[0]};color:${C.bleu[1]}">${ui.ic('up', 20)}</i>Déposer</div></div>`;
    } else {
      h += `<div class="pills" style="margin:12px 0 4px"><span class="pill dark" data-action="scanner">${ui.ic('cam', 14)}Scanner</span><span class="pill" data-action="deposer">${ui.ic('up', 14)}Déposer</span></div>`;
    }

    // Où en sont mes papiers.
    const gris = '#6B7280';
    const cases = [];
    if (nb(t.ok) != null) cases.push([t.ok, 'reçus', C.vert[1], 'ok']);
    if (nb(t.manque) != null) cases.push([t.manque, 'attendus', t.manque > 0 ? C.rouge[1] : gris, 'manque']);
    if (nb(t.a_verifier) != null) cases.push([t.a_verifier, 'à vérifier', t.a_verifier > 0 ? C.ambre[1] : gris, 'a_verifier']);
    if (nb(t.a_classer) != null) cases.push([t.a_classer, 'à classer', t.a_classer > 0 ? '#1A1C21' : gris, 'a_classer']);
    if (nb(t.a_venir) != null) cases.push([t.a_venir, 'à venir', gris, 'a_venir']);
    if (nb(t.introuvable) > 0) cases.push([t.introuvable, 'introuvables', C.ambre[1], 'introuvable']);
    // 5 cases au plus : on retire d'abord les cases à zéro (à vérifier, puis attendus).
    for (const k of ['a_verifier', 'manque']) {
      if (cases.length <= 5) break;
      const i = cases.findIndex((c) => c[3] === k && c[0] === 0);
      if (i >= 0) cases.splice(i, 1);
    }
    if (cases.length) {
      const au = d.calcule_le ? `<span class="chip" style="font-size:12px;padding:5px 10px">au ${esc(ui.jm(d.calcule_le))}</span>` : '';
      h += `<div class="h"><span>Où en sont mes papiers</span>${au}</div>`;
      h += ui.stat(cases.map((c) => [c[0], c[1], c[2]]));
    }

    const manquants = Array.isArray(d.manquants) ? d.manquants : [];

    // Dépenses sans justificatif, mois par mois (lignes du relevé lues : manquants[].debits).
    const parMois = new Map();
    for (const m of manquants) {
      const n = Array.isArray(m.debits) ? m.debits.length : 0;
      if (!n) continue;
      const k = String(m.periode || '');
      parMois.set(k, (parMois.get(k) || { n: 0, lib: libPeriode(m, ui) }));
      parMois.get(k).n += n;
    }
    if (parMois.size) {
      const cles = [...parMois.keys()].sort();
      const mx = Math.max(...cles.map((k) => parMois.get(k).n));
      const tot = cles.reduce((a, k) => a + parMois.get(k).n, 0);
      const bars = cles.map((k) => { const v = parMois.get(k); return `<div data-periode="${esc(k)}"><em>${v.n}</em><span style="height:${Math.max(4, Math.round(v.n / mx * 70))}px"></span>${esc(v.lib)}</div>`; }).join('');
      h += ui.H(`Dépenses à justifier · ${tot}`);
      h += `<div class="card" style="padding:16px 0 12px"><div class="bars">${bars}</div><div class="note" style="padding-top:10px;padding-bottom:0">Nombre de lignes du relevé sans papier, par mois.</div></div>`;
    }

    // Papiers attendus : regroupés par document, avec leurs périodes.
    if (manquants.length) {
      const groupes = new Map();
      for (const m of manquants) {
        const k = m.document || m.libelle || '?';
        if (!groupes.has(k)) groupes.set(k, []);
        groupes.get(k).push(m);
      }
      const lignes = [...groupes.entries()].map(([doc, liste]) => {
        const ou = liste[0].ou ? ` · ${esc(liste[0].ou)}` : '';
        return `<div class="mt"><div><div class="t">${esc(doc)}</div><div class="s">${esc(periodes(liste, ui))}${ou}</div></div><span class="pill" data-action="deposer" style="padding:6px 12px;font-size:12.5px;flex:none">${ui.ic('up', 13)}Déposer</span></div>`;
      }).join('');
      h += ui.H(`Papiers attendus · ${manquants.length}`);
      h += `<div class="card">${lignes}</div>`;
    }

    // À classer.
    const aClasser = Array.isArray(d.a_classer) ? d.a_classer : [];
    if (aClasser.length) {
      const nom = (x) => (typeof x === 'string' ? x : x.fichier || x.nom || '');
      const sous = (x) => (typeof x === 'string' ? '' : x.bien || x.groupe || x.dossier || '');
      const vus = aClasser.slice(0, 3).map((x) => ui.row(C.bleu[0], C.bleu[1], 'box', esc(sansExt(nom(x))), esc(sous(x)), ' data-action="pieces"')).join('');
      const reste = aClasser.length > 3 ? `<div class="mt"><div class="s">+ ${aClasser.length - 3} autre${aClasser.length - 3 > 1 ? 's' : ''} papier${aClasser.length - 3 > 1 ? 's' : ''} à ranger</div></div>` : '';
      h += ui.H('À classer', String(aClasser.length));
      h += `<div class="card">${vus}${reste}</div>`;
    }

    // Doublons possibles.
    const doublons = (Array.isArray(d.doublons) ? d.doublons : []).filter((x) => x && x.statut === 'doublon possible');
    if (doublons.length) {
      const lig = doublons.slice(0, 3).map((x) => {
        const s = [x.fournisseur, x.montant, x.date ? ui.dateFr(x.date) : ''].filter(Boolean).map(esc).join(' · ');
        const titre = x.fichier ? esc(sansExt(x.fichier)) : 'Doublon possible';
        const sous = x.doublon_de && x.doublon_de.nom ? `${s}${s ? ' · ' : ''}même papier que « ${esc(sansExt(x.doublon_de.nom))} » ?` : s;
        return ui.row(C.ambre[0], C.ambre[1], 'search', titre, sous, ' data-action="pieces"');
      }).join('');
      const reste = doublons.length > 3 ? `<div class="mt"><div class="s">+ ${doublons.length - 3} ${doublons.length - 3 > 1 ? 'autres doublons possibles' : 'autre doublon possible'}</div></div>` : '';
      h += ui.H(`Doublon${doublons.length > 1 ? 's' : ''} possible${doublons.length > 1 ? 's' : ''} · ${doublons.length}`);
      h += `<div class="card">${lig}${reste}</div>`;
    }

    // Factures en devise sans débit trouvé.
    const devise = ((d.banque && Array.isArray(d.banque.facturesDevise)) ? d.banque.facturesDevise : []).filter((x) => x && x.statut === 'manque');
    if (devise.length) {
      const lig = devise.slice(0, 3).map((x) => {
        const s = [x.devise ? `en ${x.devise}` : '', x.raison || ''].filter(Boolean).map(esc).join(' · ');
        return ui.row(C.rouge[0], C.rouge[1], 'doc', esc(sansExt(x.fichier) || 'Facture en devise'), s, ' data-action="pieces"');
      }).join('');
      const reste = devise.length > 3 ? `<div class="mt"><div class="s">+ ${devise.length - 3} ${devise.length - 3 > 1 ? 'autres factures en devise' : 'autre facture en devise'}</div></div>` : '';
      h += ui.H(`Factures en devise sans débit trouvé · ${devise.length}`);
      h += `<div class="card">${lig}${reste}</div>`;
    }

    // Lecture des papiers (fiches_pieces).
    const f = d.fiches_pieces || {};
    if (nb(f.lisibles) != null && nb(f.avec_fiche) != null) {
      const sf = nb(f.sans_fiche), pr = nb(f.proteges), il = nb(f.illisibles);
      const complet = sf != null && pr != null && il != null; // un nombre absent n'est jamais pris pour 0
      const lus = complet ? f.lisibles - pr - il : f.lisibles; // hors papiers de locataire (jamais lus) et illisibles, nombres lus dans fiches_pieces
      const ok = complet && f.avec_fiche >= lus && !sf;
      const det = complet ? [`${sf} sans fiche`, pr ? `${pr} papiers de locataire (jamais lus)` : '', il ? `${il} illisible${il > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') : 'détail (sans fiche, papiers de locataire, illisibles) : à vérifier';
      const ecart = complet && f.avec_fiche + sf + pr + il !== f.lisibles ? ' · total à vérifier' : '';
      h += ui.H('Lecture des papiers');
      h += `<div class="card ext"><span class="${ok ? 'tagg' : 'tago'}">${f.avec_fiche} sur ${lus}</span><div class="s" style="margin-left:4px">papiers${f.an ? ` ${esc(f.an)}` : ''} qui ont leur fiche · ${det}${ecart}</div></div>`;
    }

    if (!h.includes('class="h"')) h += '<div class="note" style="padding:16px 4px">Aucun état des papiers reçu : à vérifier.</div>';
    return h;
  };

  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.papiers;
})(typeof window !== 'undefined' ? window : globalThis);
