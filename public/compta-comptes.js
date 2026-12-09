// Écran Compta v4, onglet « Comptes » (09/12/2026, maquettes validées par Franck, D47 : onglet-comptes, fci-comptes,
// perso-comptes, chelsy-comptes). Pur et testé (tests/compta-comptes.test.js). Tout vient de d (etat_lmnp ou etat_gestion) :
// grille des 12 mois, relevés manquants, lignes à justifier (nombre, 4 plus grosses, somme des lignes), entrées d'argent
// à expliquer, toutes les lignes par statut. Champ absent : la ligne n'est pas affichée. Aucun montant calculé autrement
// qu'une somme de lignes lues.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};

  const STATUTS = [['justifié', '#2E9E62', 'justifiées'], ['décidé', '#7CC9A0', 'décidées'], ['à justifier', '#E3A33B', 'à justifier'], ['sans facture', '#C9CCD3', 'pas besoin de facture (règle)']];

  /** Ligne de relevé : objet {date, montant, libelle, compte} ou, par sécurité, tableau [date, montant, libellé]. */
  const ligne = (x) => (Array.isArray(x) ? { date: x[0], montant: x[1], libelle: x[2] || '', compte: '' } : x && typeof x === 'object' ? x : null);
  const lignes = (a) => (Array.isArray(a) ? a.map(ligne).filter((x) => x && x.date) : []);
  const moisDe = (x) => String(x.date || '').slice(0, 7);
  const court = (l) => (String(l || '').split(' / ').map((x) => x.replace(/\s+/g, ' ').trim()).find(Boolean) || 'libellé non lu').slice(0, 34);

  /** Débits à justifier : banque.aJustifier (sociétés, perso) ; sinon manquants[].debits (location meublée) ; sinon banque.enRetard. */
  function aJustifier(d, b) {
    if (Array.isArray(b.aJustifier)) return lignes(b.aJustifier).filter((x) => !x.sens || x.sens === 'debit');
    const vus = new Set(), out = [];
    for (const m of Array.isArray(d.manquants) ? d.manquants : []) {
      for (const x of lignes(m && m.debits)) {
        const k = x.cle || `${x.compte}|${x.date}|${x.montant}|${x.libelle}`;
        if (!vus.has(k)) { vus.add(k); out.push(x); }
      }
    }
    if (out.length) {
      // Même ligne de relevé (même clé) dans banque.enRetard : son libellé sert si celui de manquants est vide.
      const lib = new Map(lignes(b.enRetard).filter((x) => x.cle && x.libelle).map((x) => [x.cle, x.libelle]));
      return out.map((x) => (!x.libelle && lib.has(x.cle) ? { ...x, libelle: lib.get(x.cle) } : x));
    }
    return lignes(b.enRetard).filter((x) => !x.statut || x.statut === 'à justifier');
  }

  /** Mois lisible d'une clé AAAA-MM. */
  const nomMois = (ui, k) => ui.MOIS[Number(String(k).slice(5, 7)) - 1] || String(k);

  /** « janv. à oct. » si les mois se suivent, « janv., sept. » s'il y en a 2, sinon « 7 mois ». */
  function periodeMois(ui, mois) {
    const m = [...new Set(mois || [])].sort();
    if (!m.length) return '';
    if (m.length === 1) return nomMois(ui, m[0]);
    const n = m.map((k) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)));
    const suivis = n.every((v, i) => i === 0 || v === n[i - 1] + 1);
    if (suivis) return `${nomMois(ui, m[0])} à ${nomMois(ui, m[m.length - 1])}`;
    if (m.length === 2) return m.map((k) => nomMois(ui, k)).join(', ');
    return `${m.length} mois`;
  }

  /** Ce qui manque pour un compte : relevé partiel (« du 27/10 au 31/10 ») ou mois entiers. */
  function manqueDuCompte(ui, c) {
    const mois = Array.isArray(c.mois) ? c.mois : [];
    const part = c.partiels && typeof c.partiels === 'object' ? c.partiels : {};
    const entiers = mois.filter((k) => !part[k]);
    const bouts = [];
    if (entiers.length) bouts.push(periodeMois(ui, entiers));
    for (const k of mois.filter((x) => part[x])) {
      const tr = (Array.isArray(part[k].manque) ? part[k].manque : []).map((p) => (Array.isArray(p) ? `du ${ui.jm(p[0])} au ${ui.jm(p[1])}` : '')).filter(Boolean);
      bouts.push(tr.length ? tr.join(', ') : `${nomMois(ui, k)} en partie`);
    }
    return bouts.join(', ');
  }

  /** Phrase des relevés manquants, comptes au même manque regroupés, + relevés mal lus (banque.nonLus). */
  function phraseManquants(ui, b) {
    const groupes = new Map();
    for (const c of Array.isArray(b.comptesManquants) ? b.comptesManquants : []) {
      if (!c || !c.compte) continue;
      const q = manqueDuCompte(ui, c);
      if (!groupes.has(q)) groupes.set(q, []);
      groupes.get(q).push(c.compte);
    }
    const morceaux = [...groupes].map(([q, comptes]) => `${ui.esc(comptes.join(', '))}${q ? ` (${ui.esc(q)})` : ''}`);
    let t = morceaux.length ? `Il manque des relevés : ${morceaux.join(' ; ')}.` : '';
    const nl = Array.isArray(b.nonLus) ? b.nonLus : [];
    if (nl.length) {
      const parCompte = new Map();
      for (const x of nl) { const k = (x && x.compte) || 'compte non précisé'; parCompte.set(k, (parCompte.get(k) || 0) + 1); }
      const det = [...parCompte].map(([k, n]) => `${ui.esc(k)}${n > 1 ? ` (${n})` : ''}`).join(', ');
      t += `${t ? ' ' : ''}${nl.length} relevé${nl.length > 1 ? 's' : ''} mal lu${nl.length > 1 ? 's' : ''} : ${det}.`;
    }
    return t;
  }

  /** Date du calcul (pour « à venir ») : lue dans d, sinon aujourd'hui. */
  function dateRef(d, b) {
    const s = d.calcule_le || b.maj || d.maj;
    const t = s ? new Date(s) : new Date();
    return isNaN(t.getTime()) ? new Date() : t;
  }

  racine.ComptaVues.comptes = function (ent, d, ui) {
    d = d && typeof d === 'object' ? d : {};
    const b = d.banque && typeof d.banque === 'object' ? d.banque : {};
    const aj = aJustifier(d, b);
    const ref = dateRef(d, b);
    const annee = Number(d.annee) || Number(d.an) || 0;
    const manq = new Set(Array.isArray(b.moisManquants) ? b.moisManquants : []);
    const comptesM = Array.isArray(b.comptesManquants) ? b.comptesManquants : [];
    const gen = b.generique && b.generique.mois && typeof b.generique.mois === 'object' ? b.generique.mois : null;
    const parMois = {};
    for (const x of aj) { const k = moisDe(x); (parMois[k] = parMois[k] || []).push(x); }
    let h = '';

    // 1. Grille des 12 mois.
    const aBanque = Object.keys(b).length > 0 && annee > 0;
    if (aBanque) {
      const cases = ui.MOIS.map((n, i) => {
        const k = `${annee}-${String(i + 1).padStart(2, '0')}`;
        const nb = (parMois[k] || []).length;
        const g = gen ? gen[k] : null;
        const finMois = new Date(annee, i + 1, 1);
        const avenir = finMois > ref && !nb;
        if (manq.has(k)) {
          const qui = comptesM.filter((c) => c && Array.isArray(c.mois) && c.mois.includes(k)).map((c) => c.compte);
          // Détail des comptes dans la phrase sous la grille ; la case reste courte.
          const txt = nb ? `${nb} à justifier · incomplet` : qui.length && qui.length <= 2 ? `manque ${qui.join(' + ')}` : 'incomplet';
          return `<div class="mo o">${n}<small>${ui.esc(txt)}</small></div>`;
        }
        const fini = finMois <= ref;
        const nonCouvert = g && g.couvert === false;
        if (nb) return `<div class="mo o">${n}<small>${nb} à justifier${nonCouvert ? (fini ? ' · relevé manquant' : ' · en cours') : ''}</small></div>`;
        if (g && g.couvert) return `<div class="mo v">${n}<small>rien à justifier</small></div>`;
        if (nonCouvert) return `<div class="mo ${fini ? 'o' : 'g'}">${n}<small>${fini ? 'relevé manquant' : 'en cours'}</small></div>`;
        if (avenir) return `<div class="mo g">${n}<small>à venir</small></div>`;
        return `<div class="mo g">${n}<small>à vérifier</small></div>`;
      }).join('');
      const finiNonCouvert = gen ? Object.keys(gen).some((k) => gen[k] && gen[k].couvert === false && new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)), 1) <= ref) : false;
      const toutLu = !finiNonCouvert && Array.isArray(b.moisManquants) && Array.isArray(b.comptesManquants) && !manq.size && !comptesM.length && !(Array.isArray(b.nonLus) && b.nonLus.length);
      let tag;
      if (toutLu) {
        const couv = gen ? Object.keys(gen).filter((k) => gen[k] && gen[k].couvert).sort() : [];
        tag = `<span class="tagg" style="margin-left:auto">tous lus${couv.length ? ', ' + ui.esc(periodeMois(ui, couv)) : ''}</span>`;
      } else tag = `<span class="tago" style="margin-left:auto">${ui.esc(b.etat || 'relevés manquants')}</span>`;
      const phrase = phraseManquants(ui, b);
      h += `<div class="card"><div class="pad" style="padding-bottom:0"><div style="display:flex;align-items:center;gap:8px"><div class="t">Relevés ${annee}</div>${tag}</div></div><div class="months">${cases}</div>${phrase ? `<div class="note">${phrase}</div>` : '<div style="height:4px"></div>'}</div>`;
    }

    // 2. À justifier : nombre de lignes, les 4 plus grosses, somme des lignes.
    if (aj.length) {
      const gros = [...aj].sort((x, y) => (Number(y.montant) || 0) - (Number(x.montant) || 0)).slice(0, 4);
      // Ligne « mal lue » (question de banque.enRetard, même clé) : montant à vérifier sur le relevé, jamais présenté comme sûr.
      const mal = new Set(lignes(b.enRetard).filter((x) => x.cle && /mal lue/.test(String(x.question || ''))).map((x) => x.cle));
      const estMal = (x) => !!(x.cle && mal.has(x.cle));
      const mt = (x) => `<div class="mt"><div><div class="t">${estMal(x) ? 'Ligne mal lue' : ui.esc(court(x.libelle))}</div><div class="s">${ui.jm(x.date)}${x.compte ? ' · ' + ui.esc(x.compte) : ''}${estMal(x) ? ' · à vérifier sur le relevé' : ''}</div></div><div class="amt">−${ui.eur(x.montant)}${estMal(x) ? '<small style="display:block;font-size:11px;color:#9A6212;font-weight:500">à vérifier</small>' : ''}</div></div>`;
      const ajMal = aj.filter(estMal);
      h += ui.H('À justifier');
      h += `<div class="card"><div class="pad"><div class="t">${aj.length} ligne${aj.length > 1 ? 's' : ''} du relevé</div><div class="s" style="margin-top:2px">${aj.length > 4 ? 'les 4 plus grosses' : 'à retrouver'}</div></div>${gros.map(mt).join('')}<div class="mt"><div class="s">somme des ${aj.length} ligne${aj.length > 1 ? 's' : ''}</div><div class="amt">−${ui.eur(ui.somme(aj))}</div></div>${ajMal.length ? `<div class="mt"><div class="s">dont ${ajMal.length} ligne${ajMal.length > 1 ? 's' : ''} mal lue${ajMal.length > 1 ? 's' : ''} : montant à vérifier sur le relevé</div><div class="amt" style="color:#9A6212">−${ui.eur(ui.somme(ajMal))}</div></div>` : ''}</div>`;
      // Tri simple par mois (dépliable, sans script) : les lignes lues de chaque mois.
      const ks = Object.keys(parMois).sort();
      if (ks.length > 1) {
        h += ui.H('Dépenses à justifier par mois');
        h += '<div class="card">' + ks.map((k) => {
          const l = parMois[k].slice().sort((x, y) => String(x.date).localeCompare(String(y.date)));
          return `<details class="mt" style="display:block"><summary style="display:flex;justify-content:space-between;cursor:pointer;list-style:none"><span class="t">${ui.esc(nomMois(ui, k))} · ${l.length} ligne${l.length > 1 ? 's' : ''}</span><span class="amt">−${ui.eur(ui.somme(l))}</span></summary>${l.map((x) => `<div style="display:flex;justify-content:space-between;padding:8px 0 0"><div><div class="t">${ui.esc(court(x.libelle))}</div><div class="s">${ui.jm(x.date)}${x.compte ? ' · ' + ui.esc(x.compte) : ''}</div></div><div class="amt">−${ui.eur(x.montant)}</div></div>`).join('')}</details>`;
        }).join('') + '<div class="mt"><div class="s">touche un mois pour voir ses lignes · somme des lignes du mois</div></div></div>';
      }
    }

    // 3. Entrées d'argent à expliquer.
    const ent2 = b.entrees && typeof b.entrees === 'object' ? b.entrees : null;
    const qs = ent2 && Array.isArray(ent2.questions) ? ent2.questions : [];
    if (qs.length) {
      const sous = ent2.total != null ? `${ent2.total} entrées lues${ent2.classees != null ? `, ${ent2.classees} classées` : ''} · une question à la fois` : 'une question à la fois';
      h += `<div class="card" style="margin-top:12px">${ui.row('#F1ECFB', '#6D5BD0', 'mail', `Dire ce que sont ${qs.length} entrée${qs.length > 1 ? 's' : ''} d’argent`, ui.esc(sous))}</div>`;
    }

    // 4. Perso : débits jugés avec la location meublée.
    const vl = b.voirLmnp && typeof b.voirLmnp === 'object' ? b.voirLmnp : null;
    if (vl && vl.aJustifier != null) {
      const n = Number(vl.aJustifier) || 0;
      h += `<div class="card" style="margin-top:12px">${ui.row('#FFF4E0', '#9A6212', 'bank', `${n} débit${n > 1 ? 's' : ''} perso à justifier`, `traités avec la location meublée${vl.total != null ? ` · sur ${ui.esc(vl.total)} lignes` : ''}`, ' data-ent="lmnp"')}</div>`;
    }

    // 5. Toutes les lignes, par statut.
    const ps = b.parStatut && typeof b.parStatut === 'object' ? b.parStatut : null;
    if (ps || b.total != null) {
      h += ui.H('Toutes les lignes', b.total != null ? ui.esc(b.total) : '');
      let corps = '';
      if (ps) {
        const connus = STATUTS.map((s) => s[0]);
        const seg = STATUTS.filter(([k]) => ps[k] != null).map(([k, c, l]) => [Number(ps[k]) || 0, c, l])
          .concat(Object.keys(ps).filter((k) => !connus.includes(k)).map((k) => [Number(ps[k]) || 0, '#9AA0AB', k]));
        const tot = seg.reduce((a, s) => a + s[0], 0);
        if (tot) corps += `<div class="sbar">${seg.filter((s) => s[0]).map(([v, c]) => `<span style="flex:${v};background:${c}"></span>`).join('')}</div>`;
        corps += `<div class="lg2">${seg.map(([v, c, l]) => `<div><b style="background:${c}"></b>${ui.esc(l)}<em>${v}</em></div>`).join('')}</div>`;
      } else corps = `<div class="s">${ui.esc(b.total)} lignes lues</div>`;
      h += `<div class="card pad">${corps}</div>`;
    }

    if (!h) h = '<div class="card pad"><div class="t">Relevés à vérifier</div><div class="s" style="margin-top:4px">Aucune donnée de banque reçue : dépose les relevés de l’année pour voir les comptes.</div></div>';
    return h;
  };
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.comptes;
})(typeof window !== 'undefined' ? window : globalThis);
