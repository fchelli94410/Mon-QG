// Écran Compta v4 (09/12/2026, maquettes validées par Franck, D47) : onglet « Papiers ».
// D62 (09/12/2026, Franck : « pas plus de 3/4 chiffres », « est-ce que j'ai une autre chose à faire sur cette page ») :
// en haut Chercher, Scanner, Déposer ; puis 3 chiffres cliquables, chacun ouvre SA liste avec l'action à faire :
//   1. papiers manquants  = cases du catalogue en « manque » (d.manquants, hors justificatifs de dépenses qui portent leurs
//      lignes de relevé, comptées au 3) + relevés de banque manquants (banque.comptesManquants : un relevé par compte et par mois ;
//      mois de banque.moisManquants sans compte nommé : un par mois) + relevés mal lus (banque.nonLus) ;
//   2. doublons à trancher = d.doublons au statut « doublon possible » ;
//   3. dépenses sans papier = débits du relevé à justifier (banque.aJustifier, sinon banque.aJustifierListe (D102), sinon
//      manquants[].debits, sinon banque.enRetard).
// Chaque chiffre compte exactement les lignes de la liste qu'il ouvre. Le reste (ex-onglet Comptes, blocs détaillés) est replié
// sous « Sources » (D107, K3 ; « Plus de détails » avant). Pur et testé (tests/compta-papiers.test.js) : tout vient de d (etat_lmnp ou etat_gestion) ; champ
// absent → « à vérifier », jamais un 0 inventé. Décisions : routes existantes /api/lmnp-decision et /api/gestion-decision
// (mêmes valeurs que /lmnp, /gestion et les outils decider_lmnp / decider_gestion), 2e clic « Confirmer » obligatoire.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};

  const nb = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
  const liste = (v) => (Array.isArray(v) ? v : []);
  const pl = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const sansExt = (s) => String(s || '').replace(/\.[a-z0-9]{2,4}$/i, '');
  // D117 (P-3) : « T4 » → « 4e trimestre », « déc. » → « décembre » (abréviations du calendrier en toutes lettres)
  const ABR = { 'janv.': 'janvier', 'févr.': 'février', 'avr.': 'avril', 'juil.': 'juillet', 'sept.': 'septembre', 'oct.': 'octobre', 'nov.': 'novembre', 'déc.': 'décembre' };
  const enLettres = (t) => String(t || '').replace(/\bT([1-4])\b/g, (_, n) => `${n === '1' ? '1er' : n + 'e'} trimestre`).replace(/(?<![\p{L}])(janv|févr|avr|juil|sept|oct|nov|déc)\./gu, (m) => ABR[m] || m);
  // Libellé court d'une période lue : 'AAAA-MM' → mois, 'AAAA' → année, sinon le libellé fourni.
  const libPeriode = (m, ui) => {
    const p = String(m.periode || '');
    if (/^\d{4}-\d{2}$/.test(p)) return (ui.MOIS_LONG || ui.MOIS)[Number(p.slice(5, 7)) - 1] || p; // D117 (P-3) : mois en toutes lettres
    return enLettres(m.libelle || p);
  };
  // Liste des périodes d'un même document : « 10 mois, janv. à oct. » si mois consécutifs, sinon énumérées.
  const periodes = (l, ui) => {
    if (l.length === 1) return l[0].libelle ? enLettres(l[0].libelle) : libPeriode(l[0], ui); // relecture F7 : « T4 » en lettres aussi
    const mois = l.map((m) => String(m.periode || '')).filter((p) => /^\d{4}-\d{2}$/.test(p)).sort();
    if (mois.length === l.length) {
      const idx = mois.map((p) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7)));
      const suite = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
      // Lot D66 (C2) : mois qui se suivent regroupés par la brique commune (« janvier à octobre »)
      return ui.moisGroupes(mois); // D117 (P-1) : le nombre de mois est dans le titre « (10 mois) »
    }
    return l.map((m) => libPeriode(m, ui)).join(', ');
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

  // ——— Lignes du relevé (repris de l'ex-onglet Comptes, public/compta-comptes.js, supprimé le 09/12, D62).
  /** Ligne de relevé : objet {date, montant, libelle, compte} ou, par sécurité, tableau [date, montant, libellé]. */
  const ligne = (x) => (Array.isArray(x) ? { date: x[0], montant: x[1], libelle: x[2] || '', compte: '' } : x && typeof x === 'object' ? x : null);
  const lignes = (a) => (Array.isArray(a) ? a.map(ligne).filter((x) => x && x.date) : []);
  const court = (l) => (String(l || '').split(' / ').map((x) => x.replace(/\s+/g, ' ').trim()).find(Boolean) || 'libellé non lu').slice(0, 40);

  /** Débits à justifier : banque.aJustifier (sociétés, perso) ; sinon manquants[].debits (location meublée) ; sinon banque.enRetard.
   *  null = aucune de ces sources dans d (à vérifier). */
  function aJustifier(d, b) {
    if (Array.isArray(b.aJustifier)) return lignes(b.aJustifier).filter((x) => !x.sens || x.sens === 'debit');
    // D102 : location meublée, liste complète des débits « à justifier » (banque.aJustifierListe, api/_lmnp.js) ; même nombre partout
    if (Array.isArray(b.aJustifierListe)) return lignes(b.aJustifierListe).filter((x) => !x.sens || x.sens === 'debit');
    const vus = new Set(), out = [];
    for (const m of liste(d.manquants)) {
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
    if (Array.isArray(b.enRetard)) return lignes(b.enRetard).filter((x) => !x.statut || x.statut === 'à justifier');
    return Object.keys(b).length ? [] : null; // banque lue sans ligne à justifier = 0 ; banque absente = à vérifier
  }

  const nomMois = (ui, k) => (ui.MOIS_LONG || ui.MOIS)[Number(String(k).slice(5, 7)) - 1] || String(k); // D117 (P-3)

  // ——— Les 3 listes (pures). Chaque chiffre = longueur de sa liste (ou somme des « n » de ses groupes), null = à vérifier.
  function listes(ent, d) {
    d = d && typeof d === 'object' ? d : {};
    const b = d.banque && typeof d.banque === 'object' ? d.banque : null;
    const bq = b || {};

    // 1. Papiers manquants.
    const cases = Array.isArray(d.manquants) ? d.manquants.filter((m) => m && !liste(m.debits).length) : null;
    const releves = [];
    for (const c of liste(bq.comptesManquants)) {
      if (!c || !c.compte) continue;
      const part = c.partiels && typeof c.partiels === 'object' ? c.partiels : {};
      for (const k of liste(c.mois)) releves.push({ compte: c.compte, mois: k, manque: part[k] && Array.isArray(part[k].manque) ? part[k].manque : null });
    }
    const nommes = new Set(releves.map((r) => r.mois));
    for (const k of liste(bq.moisManquants)) if (!nommes.has(k)) { releves.push({ compte: '', mois: k, manque: null }); nommes.add(k); }
    // Mois fini dont le relevé n'est pas lu (banque.generique.mois[k].couvert === false), même règle que « Mois après mois ».
    const gm = bq.generique && bq.generique.mois && typeof bq.generique.mois === 'object' ? bq.generique.mois : {};
    const lu = String(d.calcule_le || bq.maj || '');
    const ref = /^\d{4}-\d{2}-\d{2}/.test(lu) ? new Date(lu) : new Date();
    for (const k of Object.keys(gm).filter((x) => /^\d{4}-\d{2}$/.test(x)).sort()) {
      const g = gm[k];
      if (!g || g.couvert !== false || nommes.has(k) || new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)), 1) > ref) continue;
      const qui = liste(g.nonCouverts).filter(Boolean);
      if (qui.length) for (const c of qui) releves.push({ compte: String(c), mois: k, manque: null });
      else releves.push({ compte: '', mois: k, manque: null });
    }
    const malLus = liste(bq.nonLus).filter(Boolean);
    const banqueConnue = !!b && Array.isArray(bq.moisManquants);
    const nManquants = cases && banqueConnue ? cases.length + releves.length + malLus.length : null;

    // 2. Doublons à trancher (le champ n'est écrit que s'il y en a : état lu sans « doublons » = aucun).
    const dbl = Array.isArray(d.doublons) ? d.doublons.filter((x) => x && x.statut === 'doublon possible') : (d.total && typeof d.total === 'object' ? [] : null);

    // 3. Dépenses sans papier.
    const aj = aJustifier(d, bq);
    const vl = bq.voirLmnp && typeof bq.voirLmnp === 'object' && nb(bq.voirLmnp.aJustifier) != null ? bq.voirLmnp : null;
    const ailleurs = aj && !aj.length && vl ? vl.aJustifier : null; // perso : débits jugés avec la location meublée
    return {
      close: !b && !!d.annee_close, // année close : relevés plus jugés (banque: null), affiché « année close » et non « à vérifier »
      manquants: { n: nManquants, cases: cases || [], releves, malLus, autres: liste(bq.autresDocuments).filter(Boolean), banqueConnue, casesConnues: !!cases }, // D312
      doublons: { n: dbl ? dbl.length : null, liste: dbl || [] },
      depenses: { n: ailleurs != null ? ailleurs : aj ? aj.length : null, liste: aj || [], ailleurs, voirLmnp: vl },
    };
  }
  racine.ComptaVues.papiersListes = listes;

  // ——— Décisions possibles ici (valeurs déjà acceptées par les routes existantes ; rien d'autre n'est envoyé).
  const CLE_LMNP = /^[^|]+\|20\d\d-\d\d-\d\d\|\d+,\d\d(\|r\d{1,2})?$/; // api/_lmnp_decisions.js › deciderPointage
  const CLE_SOC = /^banque\|\d{6}\|\d{4}-\d\d-\d\d\|\d+\.\d\d$/; // api/_gestion.js › decisionGestionValide (débit d'une société)
  // Relecture du 09/12 (G1) : « Non, 2 papiers différents » n'envoie RIEN. Aucune valeur ne veut dire « pas un doublon » : « ignore »
  // = « pas un document à suivre », vaut pour toutes les années et apprend une règle qui écarte tous les papiers du fournisseur
  // (api/_boite_arrivee.js › regleDepuisDecision). « doublon » : ce fichier seul, cette année, rien appris (api/_lmnp.js › decisionValide).
  // D216 : « pas un doublon » (clé dbl|<id>|<id> : cette paire seule, rien d'autre appris), papier introuvable ou qui n'existe pas (clé doc|)
  const DECISIONS = { perso: 'perso', sansfacture: 'sans facture : pas besoin de facture (dit sur la page Compta)', doublon: 'doublon', pasdoublon: 'pasdoublon', introuvable: 'introuvable', sansobjet: 'sansobjet' };
  const PAS_DOUBLON = 'Rien n’est enregistré : garde les deux papiers.'; // C2 (lot D66) : 10 mots au plus
  racine.ComptaVues.papiersPasDoublon = PAS_DOUBLON;
  racine.ComptaVues.papiersDecisions = DECISIONS;

  const bouton = (ent, an, cle, cleDec, texte) => `<span class="pill" data-pap-dec="${cleDec}" data-pap-ent="${ent}" data-pap-an="${an}" data-pap-cle="${cle}" style="padding:6px 12px;font-size:12.5px;flex:none;cursor:pointer">${texte}</span>`;
  const deposer = (ui) => `<span class="pill" data-action="deposer" style="padding:6px 12px;font-size:12.5px;flex:none">${ui.ic('up', 13)}Déposer</span>`;

  function vueManquants(L, d, ui, ent = {}) {
    const esc = ui.esc;
    const m = L.manquants;
    let h = '';
    if (!m.casesConnues) h += '<div class="mt"><div class="s">Papiers du catalogue : état non reçu, à vérifier.</div></div>';
    const groupes = new Map();
    for (const x of m.cases) {
      const k = x.nomEcran || x.document || x.libelle || 'document non nommé'; // D117 (P-1) : nom d'écran lu en config
      if (!groupes.has(k)) groupes.set(k, []);
      groupes.get(k).push(x);
    }
    for (const [doc, l] of groupes) {
      // D116 (P-2) : le chemin du site (« où le trouver ») est replié, la ligne garde seulement qui et quand
      const ou = l[0].ou ? `<details class="cf-det"><summary>où le trouver</summary><div class="s">${esc(l[0].ou)}</div></details>` : '';
      const qui = l[0].bien || l[0].groupe ? `${esc(l[0].bien || l[0].groupe)} · ` : '';
      // D167 (point 7) : date limite du moteur des cases (la plus proche du groupe) ; absente = rien d'inventé
      const lim = l.map((x) => String(x.limite || '')).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort()[0];
      const quand = lim ? ` · ${lim < new Date().toLocaleDateString('sv-SE') ? 'en retard depuis le' : 'à chercher avant le'} ${esc(ui.dateFr(lim))}` : '';
      // D216 : un seul papier attendu avec sa clé : « Introuvable » ou « N'existe pas » se disent ici (plus besoin de Claude)
      const an0 = Number(d.annee) || null, x1 = l.length === 1 && /^doc\|/.test(String(l[0].cle || '')) && an0 ? l[0] : null;
      const plusB = x1 ? bouton(esc(ent.id || ''), an0, esc(x1.cle), 'introuvable', 'Introuvable') + bouton(esc(ent.id || ''), an0, esc(x1.cle), 'sansobjet', 'N’existe pas') : '';
      h += `<div class="mt"${x1 ? ' style="flex-wrap:wrap"' : ''}><div><div class="t">${esc(doc)}${l.length > 1 ? ` (${l.length}${l.every((m) => /^\d{4}-\d{2}$/.test(String(m.periode || ''))) ? ' mois' : ''})` : ''}</div><div class="s">${qui}${esc(periodes(l, ui))}${quand}${ou}</div></div>${deposer(ui)}${plusB}${x1 ? '<div class="s pap-err" style="color:#B3442B;width:100%"></div>' : ''}</div>`;
    }
    if (!m.banqueConnue) h += '<div class="mt"><div class="s">Relevés de banque : état non reçu, à vérifier.</div></div>';
    // Relevés manquants, regroupés par compte.
    const parCompte = new Map();
    for (const r of m.releves) { const k = r.compte || ''; if (!parCompte.has(k)) parCompte.set(k, []); parCompte.get(k).push(r); }
    for (const [compte, l] of parCompte) {
      // C2 (lot D66) : mois entiers regroupés (« janvier à mars »), puis les bouts de mois manquants
      const tri = l.sort((a, b) => String(a.mois).localeCompare(String(b.mois)));
      const entiers = ui.moisGroupes(tri.filter((r) => !(r.manque && r.manque.length)).map((r) => r.mois));
      const bouts = tri.filter((r) => r.manque && r.manque.length).flatMap((r) => r.manque.map((p) => (Array.isArray(p) ? `du ${ui.jm(p[0])} au ${ui.jm(p[1])}` : nomMois(ui, r.mois))));
      const per = [entiers, ...bouts].filter(Boolean).join(', ');
      h += `<div class="mt"><div><div class="t">Relevé${l.length > 1 ? `s (${l.length})` : ''} ${compte ? esc(compte) : '· compte non précisé'}</div><div class="s">${esc(per)}</div></div>${deposer(ui)}</div>`;
    }
    for (const x of m.malLus) {
      const fic = sansExt(x.nom || x.fichier || ''); // C2 (lot D66) : nom du fichier replié
      h += `<div class="mt"><div><div class="t">Relevé mal lu${x.compte ? ` · ${esc(x.compte)}` : ''}</div><div class="s">redéposer un relevé lisible${fic ? `<details class="cf-det"><summary>détail</summary><div class="s">${esc(fic)}</div></details>` : ''}</div></div>${deposer(ui)}</div>`;
    }
    // D312 : documents de banque rangés avec les relevés mais qui n'en sont pas : dits (jamais cachés), rien à faire
    const autres = liste(m.autres);
    if (autres.length) h += `<div class="mt"><div><div class="t">Pas des relevés de compte (${autres.length})</div><div class="s">ignorés par le pointage, rien à faire<details class="cf-det"><summary>détail</summary><div class="s">${autres.map((x) => esc(sansExt(x.nom || ''))).join('<br>')}</div></details></div></div></div>`;
    if (m.n === 0) h += '<div class="mt"><div class="s">Aucun papier manquant.</div></div>';
    return h;
  }

  // D106 (P1, P2) : un nom de fichier « AAAA-MM-JJ - Fournisseur - Objet - 24,46 € - Bien » se lit « Fournisseur · Objet », la date en
  // français dessous (« 20 janv. 2026 », « janv. 2026 » pour un mois) ; le dossier se réduit à son dernier nom, le chemin complet va
  // dans l'infobulle du lien. Rien n'est deviné : un nom sans ce format est montré tel quel (sans extension).
  const MONTANT = /^-?\d[\d\s.]*(,\d{1,2})?\s*€$/;
  function nomLisible(nom, ui, dossier) {
    const n = sansExt(nom).trim(), r = /^(\d{4})-(\d{2})(?:-(\d{2}))?\s+-\s+(.+)$/.exec(n);
    if (!r || !ui.MOIS[Number(r[2]) - 1]) return { titre: sansRef(n) || n, date: '' };
    const bouts = r[4].split(/\s+-\s+/), i = bouts.findIndex((b) => MONTANT.test(b.trim()));
    let garde = (i > 0 ? bouts.slice(0, i) : bouts).map((b) => b.trim()).filter(Boolean);
    const dc = dossierCourt(dossier).toLowerCase(); // dernier bout = nom du dossier où il est rangé (le bien) : déjà dit dessous
    if (i < 0 && garde.length > 1 && dc && garde[garde.length - 1].toLowerCase() === dc) garde = garde.slice(0, -1);
    return { titre: sansRef(garde.join(' · ')) || n, date: `${r[3] ? `${Number(r[3])} ` : ''}${ui.MOIS[Number(r[2]) - 1]} ${r[1]}` };
  }
  // D121 (C3, P-3) : titre tout en capitales (« AVIS DECHEANCE 79 3M ETH ») écrit en casse normale, affichage seul :
  // mots de 4 lettres ou plus en minuscules, première lettre en capitale ; sigles courts (3 lettres ou moins) et mots avec chiffres gardés ;
  // aucun accent ni mot ajouté (pas de source) ; le nom brut reste en infobulle. Titre qui a déjà des minuscules : inchangé.
  const casse1 = (s) => {
    if (/[a-zà-ÿ]/.test(s) || (s.match(/[A-ZÀ-Þ]/g) || []).length < 4) return s;
    const m = s.split(/(\s+)/).map((w) => (/\d/.test(w) || w.length <= 3 ? w : w.toLowerCase())).join('');
    return m.replace(/[a-zà-ÿ]/, (c) => c.toUpperCase());
  };
  const casse = (t) => String(t || '').split(' · ').map(casse1).join(' · '); // chaque morceau du titre à part
  // D122 (C4, P-3 bis) : nom de fichier avec un code (« 3M », « Les3M » : lettres et chiffres collés ; un montant, une date, « TTC » ne comptent pas)
  // et fournisseur lu dans la fiche : titre = 1er mot du nom (type de pièce, lu) · fournisseur (lu) ; sinon null (titre inchangé). Rien développé.
  const titreDoublon = (t, fournisseur) => { const mots = String(t || '').split(/[\s·]+/).filter(Boolean); const code = (w) => /^[A-Za-z]*\d+[A-Za-z]+\d*$|^[A-Za-z]+\d+$/.test(w); return fournisseur && mots.length > 1 && mots.some(code) && !code(mots[0]) && !/\d/.test(mots[0]) ? `${mots[0].charAt(0).toUpperCase()}${mots[0].slice(1).toLowerCase()} · ${fournisseur}` : null; };
  const dossierCourt = (d) => String(d || '').split('/').map((x) => x.trim()).filter(Boolean).pop() || '';
  // D107 (K4) : dossier monté sans son numéro de rangement (« 1 - Achat, prêt et gros travaux » → « Achat, prêt et gros travaux »)
  const dossierAffiche = (d) => dossierCourt(d).replace(/^\d+\s*-\s*/, '');
  // D107 (K4) : références de facture longues retirées du titre (mot de 6 caractères ou plus avec au moins 5 chiffres, ex. « FAC00000712 ») ;
  // les dates (AAAA-MM-JJ) et les montants (1234,56) restent ; le reste du titre n'est pas touché ; titre vide = nom gardé tel quel.
  const REF_DATE = /^\d{4}-\d{2}(-\d{2})?$/, REF_MONTANT = /^-?[\d.]+,\d{1,2}$/;
  const estRef = (w) => w.length >= 6 && (w.match(/\d/g) || []).length >= 5 && !REF_DATE.test(w) && !REF_MONTANT.test(w);
  const sansRef = (t) => String(t || '').split(' · ').map((b) => (b.split(/\s+/).some(estRef) ? b.split(/\s+/).filter((w) => w && !estRef(w)).join(' ').replace(/^[-–_,;:]+\s*|\s*[-–_,;:]+$/g, '') : b)).filter(Boolean).join(' · ');
  // Relecture D109 : le montant écrit dans le nom du fichier reste dans le titre (un écart HT/TTC entre les 2 papiers aide à répondre)
  const AUTRES_DOUBLONS = 5; // D106 (P6) : 5 paires visibles, les autres derrière « Voir les N autres »

  function vueDoublons(L, ent, d, ui) {
    const esc = ui.esc;
    const an = Number(d.annee) || null;
    const paires = [];
    for (const x of L.doublons.liste) {
      let h = '';
      // D108 (L3) : montant lu (« 9700,00 € ») écrit au format habituel de l'appli (ui.eur : « 9 700,00 € ») ; forme inconnue = gardé tel quel
      const mt = /^(-?\d+),(\d{2})\s*€$/.exec(String(x.montant || '').trim()), montant = mt ? ui.eur(Number(`${mt[1]}.${mt[2]}`)) : x.montant;
      const info = [x.fournisseur, montant].filter(Boolean).map(esc).join(' · ');
      const lien = (href, texte, chemin) => `<a class="pap-lien" href="${href}" target="_blank" rel="noopener"${chemin ? ` title="${esc(chemin)}"` : ''}>${texte}</a>`;
      const cheminA = [x.dossier, x.fichier].filter(Boolean).join('/'), nomB = x.doublon_de && x.doublon_de.nom ? x.doublon_de.nom : '';
      const cheminB = [x.doublon_de && x.doublon_de.dossier, nomB].filter(Boolean).join('/');
      const a = x.id ? lien(`/api/home?op=pieces-ouvrir&id=${encodeURIComponent(x.id)}`, 'ouvrir', cheminA) : '';
      const b = nomB ? lien(`/pieces?domaine=${encodeURIComponent(ent.id || '')}&q=${encodeURIComponent(sansExt(nomB))}`, 'retrouver le fichier', cheminB) : '';
      const TD = (t) => titreDoublon(t, x.fournisseur ? String(x.fournisseur) : ''); // D122 (C4, P-3 bis)
      const carte = (titre, nom, dossier, lnk) => {
        const N = nom ? nomLisible(nom, ui, dossier) : { titre: '', date: '' };
        const r = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(x.date || '')), quand = N.date || (r && ui.MOIS[Number(r[2]) - 1] ? `${Number(r[3])} ${ui.MOIS[Number(r[2]) - 1]} ${r[1]}` : '');
        const bas = [dossierAffiche(dossier) ? esc(dossierAffiche(dossier)) : '', info || 'montant à vérifier'].filter(Boolean).join(' · ');
        return `<div style="flex:1;min-width:0;background:#F7F8FA;border-radius:10px;padding:8px 10px"><div class="s">${titre}</div><div class="t" style="word-break:break-word">${N.titre && TD(N.titre) ? `<span title="${esc(N.titre)}">${esc(TD(N.titre))}</span>` : N.titre ? (casse(N.titre) !== N.titre ? `<span title="${esc(N.titre)}">${esc(casse(N.titre))}</span>` : esc(N.titre)) : 'nom non lu'}</div>${N.titre && TD(N.titre) ? `<div class="s" style="word-break:break-word">fichier : ${esc(N.titre)}</div>` : ''}${quand ? `<div class="s">${esc(quand)}</div>` : ''}<div class="s"${!lnk && dossier ? ` title="${esc(dossier)}"` : ''}>${bas}${lnk ? ' · ' + lnk : ''}</div></div>`;
      };
      const cle = /^fic\|/.test(String(x.cle || '')) ? String(x.cle) : '';
      const actions = cle && an
        ? `${bouton(esc(ent.id || ''), an, esc(cle), 'doublon', 'Oui, c’est le même')}${x.doublon_de && x.doublon_de.id ? bouton(esc(ent.id || ''), an, esc(`dbl|${x.id}|${x.doublon_de.id}`), 'pasdoublon', 'Non, 2 papiers différents') : `<span class="pill" data-pap-non="1" style="padding:6px 12px;font-size:12.5px;flex:none;cursor:pointer">Non, 2 papiers différents</span>`}`
        : `<span class="s">réponse à donner dans l’ancienne page :</span><span class="pill" data-action="ancien" style="padding:4px 10px;font-size:13px">ouvrir</span>`;
      h += `<div class="mt" style="display:block"><div style="display:flex;gap:8px">${carte('Papier 1', x.fichier, x.dossier, a)}${carte('Papier 2', nomB, x.doublon_de && x.doublon_de.dossier, b)}</div><div class="pap-q"><span class="s">Est-ce le même papier ?</span>${actions}</div><div class="s pap-err" style="color:#B3442B"></div></div>`;
      paires.push(h);
    }
    const reste = paires.length - AUTRES_DOUBLONS;
    let h = paires.slice(0, AUTRES_DOUBLONS).join('') + (reste > 0 ? `<details class="pap-autres"><summary><span class="pill pap-voir">Voir ${reste > 1 ? `les ${reste} autres` : 'l’autre'}</span></summary>${paires.slice(AUTRES_DOUBLONS).join('')}</details>` : '');
    if (L.doublons.n === 0) h += '<div class="mt"><div class="s">Aucun papier en double.</div></div>';
    if (L.doublons.n == null) h += '<div class="mt"><div class="s">Papiers en double : état non reçu, à vérifier.</div></div>';
    return h;
  }

  function vueDepenses(L, ent, d, ui) {
    const esc = ui.esc;
    const dp = L.depenses;
    const an = Number(d.annee) || null;
    const b = d.banque && typeof d.banque === 'object' ? d.banque : {};
    const mal = new Set(lignes(b.enRetard).filter((x) => x.cle && /mal lue/.test(String(x.question || ''))).map((x) => x.cle));
    let h = '';
    if (dp.ailleurs != null) {
      h += `<div class="mt"><div><div class="t">${dp.ailleurs} ${dp.ailleurs > 1 ? 'dépenses à trancher' : 'dépense à trancher'}</div><div class="s">pro ou perso, pas encore tranchées : à trancher dans la location meublée${nb(dp.voirLmnp.total) != null ? ` · sur ${dp.voirLmnp.total} lignes` : ''}</div><div class="s">Une fois perso, aucun papier à garder : un papier n’est gardé que pour ce qui baisse l’impôt (dons, plan retraite, emploi à domicile, frais réels…).</div></div><span class="pill" data-ent="lmnp" style="padding:6px 12px;font-size:12.5px;flex:none">Ouvrir</span></div>`;
      return h;
    }
    const l = [...dp.liste].sort((x, y) => String(y.date).localeCompare(String(x.date)));
    const estLmnp = ent.id === 'lmnp';
    for (const x of l) {
      const cle = String(x.cle || '');
      const ok = an && (estLmnp ? CLE_LMNP.test(cle) : CLE_SOC.test(cle));
      const e = esc(ent.id || ''), c = esc(cle);
      const acts = ok
        ? bouton(e, an, c, 'perso', 'Perso') + (estLmnp ? '' : bouton(e, an, c, 'sansfacture', 'Pas besoin de facture'))
        : '<span class="pill" data-action="ancien" style="padding:6px 12px;font-size:12.5px;flex:none">Ancienne page</span>';
      const estMal = !!(x.cle && mal.has(x.cle));
      h += `<div class="mt" style="display:block"><div style="display:flex;justify-content:space-between;gap:10px"><div><div class="t">${estMal ? 'Ligne mal lue' : esc(court(x.libelle))}</div><div class="s">${esc(ui.dateFr(x.date))}${x.compte ? ' · ' + esc(x.compte) : ''}${estMal ? ' · montant à vérifier sur le relevé' : ''}</div></div><div class="amt">−${ui.eur(x.montant)}</div></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${deposer(ui).replace('Déposer', 'Joindre la facture')}${acts}</div><div class="s pap-err" style="color:#B3442B"></div></div>`;
    }
    if (l.length) {
      h += `<div class="mt"><div class="s">somme des ${pl(l.length, 'ligne')}</div><div class="amt">−${ui.eur(ui.somme(l))}</div></div>`;
      if (estLmnp) h += `<div class="mt"><div class="s">${ui.puces([{ texte: 'Pas besoin de facture ? Dis-le à Claude.', detail: 'prêt, virement entre comptes… : pas encore possible ici pour la location meublée' }], 'gris')}</div></div>`;
    }
    if (dp.n === 0) h += '<div class="mt"><div class="s">Aucune dépense à justifier.</div></div>';
    if (dp.n == null) h += '<div class="mt"><div class="s">Relevés de banque : état non reçu, à vérifier.</div></div>';
    return h;
  }

  // ——— Blocs repris de l'onglet Résultats (public/compta-bilan.js, D62) et de l'ex-onglet Comptes : repliés sous « Sources » (D107, K3).
  const dateDe = (x) => (Array.isArray(x) ? x[0] : x && x.date) || '';
  const montantDe = (x) => Number(Array.isArray(x) ? x[1] : x && x.montant) || 0;
  const somme = (l) => l.reduce((a, x) => a + montantDe(x), 0);

  /** Année : d.annee, sinon celle des mois lus dans d ; null si rien. */
  function anneeDe(d) {
    if (Number(d.annee) > 1900) return Number(d.annee);
    const b = d.banque || {};
    const cles = [...Object.keys((b.generique && b.generique.mois) || {}), ...liste(b.moisManquants)].filter((k) => /^\d{4}-\d{2}$/.test(k));
    return cles.length ? Number(cles.sort()[0].slice(0, 4)) : null;
  }

  function moisApresMois(d, ui, an, sp) {
    const b = d.banque || {};
    const gm = (b.generique && b.generique.mois) || {};
    const manquants = new Set(liste(b.moisManquants));
    const comptesM = liste(b.comptesManquants);
    const lu = String(d.calcule_le || (d.controle && d.controle.le) || '');
    const ref = /^\d{4}-\d{2}-\d{2}/.test(lu) ? new Date(lu) : new Date(); // fin d'un mois comparée à la date du dernier calcul lu
    const malLues = liste(b.enRetard).filter((x) => /mal lue/.test(String((x && x.question) || '')));
    const out = [];
    for (let i = 1; i <= 12; i++) {
      const k = `${an}-${String(i).padStart(2, '0')}`;
      const ds = sp.filter((x) => String(dateDe(x)).slice(0, 7) === k);
      const nml = malLues.filter((x) => String(dateDe(x)).slice(0, 7) === k).length;
      const g = gm[k];
      const qui = comptesM.filter((c) => liste(c && c.mois).includes(k)).map((c) => c.compte).filter(Boolean);
      let coul, etat, connu = true;
      if (manquants.has(k)) { coul = '#E3A33B'; etat = 'relevés incomplets' + (qui.length ? ' · manque ' + qui.join(' + ') : ''); }
      else if (g && g.couvert === false && new Date(an, i, 1) > ref) { coul = '#C9CCD3'; etat = 'mois en cours'; }
      else if (g && g.couvert === false) { coul = '#C9CCD3'; etat = 'relevé manquant' + (liste(g.nonCouverts).length ? ' (' + g.nonCouverts.join(', ') + ')' : ''); connu = false; }
      else if (g && g.couvert) { coul = ds.length ? '#E3A33B' : '#2E9E62'; etat = g.total != null ? `relevés lus · ${pl(g.total, 'ligne')} ${g.total > 1 ? 'lues' : 'lue'}` : 'relevés lus'; }
      else { coul = '#C9CCD3'; etat = 'à vérifier'; }
      const info = !!(g || manquants.has(k) || ds.length);
      const bits = [ui.esc(etat)];
      if (ds.length) bits.push(`${ds.length} sans papier` + (nml ? `, dont ${nml} mal lue${nml > 1 ? 's' : ''}` : ''));
      if (g && Number(g.recents)) bits.push(`${Number(g.recents)} récent${Number(g.recents) > 1 ? 's' : ''} (moins de 45 jours)`);
      const amt = ds.length ? ui.eur(somme(ds)) : '—'; // D79 : jamais « incomplet » en gros ; l'état du mois est dit à côté
      out.push({ info, html: `<div class="mt"><div style="display:flex;gap:10px;align-items:center"><span style="width:10px;height:10px;border-radius:50%;background:${coul};flex:none"></span><div><div class="t">${ui.esc(ui.MOIS[i - 1].charAt(0).toUpperCase() + ui.MOIS[i - 1].slice(1))}</div><div class="s">${bits.join(' · ')}</div></div></div><div class="amt" style="font-size:13px">${amt}</div></div>` });
    }
    // Du plus récent au plus ancien ; les mois de fin d'année sans aucune information (à venir) ne sont pas montrés.
    let fin = 12;
    while (fin > 0 && !out[fin - 1].info) fin--;
    const vus = out.slice(0, fin).reverse();
    if (!vus.length) return `<div class="card pad"><div class="s">Aucun relevé lu pour ${an} pour l’instant</div></div>`;
    return `<div class="card"><div class="pad" style="padding-bottom:6px"><div class="s">Relevés lus et dépenses sans papier, mois par mois (somme des lignes du relevé).</div></div>${vus.map((x) => x.html).join('')}</div>`;
  }

  function toutesLesLignes(d, ui) {
    const b = d.banque || {};
    const ps = b.parStatut;
    if (!ps || typeof ps !== 'object') return '';
    const seg = [['justifié', '#2E9E62', 'justifiées'], ['décidé', '#7FC8A0', 'décidées'], ['à justifier', '#E3A33B', 'à justifier'], ['sans facture', '#C9CCD3', 'pas besoin de facture (règle)']]
      .filter(([k]) => ps[k] != null).map(([k, c, t]) => [Number(ps[k]) || 0, c, t]);
    const tot = Number(b.total) || seg.reduce((a, [v]) => a + v, 0);
    const sbar = tot ? seg.filter(([v]) => v).map(([v, c]) => `<i style="width:${(v / tot * 100).toFixed(1)}%;background:${c};display:block"></i>`).join('') : '';
    const lg = seg.map(([v, c, t]) => `<div><b style="background:${c}"></b>${t}<em>${v}</em></div>`).join('');
    return `${ui.H('Toutes les lignes du relevé', b.total != null ? ui.esc(b.total) : '')}<div class="card pad"><div class="sbar" style="margin-top:0">${sbar}</div><div class="lg2">${lg}</div></div>`;
  }

  function entrees(d, ui) {
    const e = (d.banque || {}).entrees;
    if (!e || typeof e !== 'object') return '';
    const q = liste(e.questions);
    const lus = e.total != null ? `${ui.esc(e.total)} lues` : 'nombre lu : à vérifier';
    const cl = e.classees != null ? `${ui.esc(e.classees)} classées · ` : '';
    const lig = ((x) => `<div class="mt"><div><div class="t">${ui.esc(court(x.libelle))}</div><div class="s">${ui.esc(ui.dateFr(x.date))}${x.compte ? ' · ' + ui.esc(x.compte) : ''}</div></div><div class="amt">+${ui.eur(x.montant)}</div></div>`);
    // D102 (correction 3) : 5 lignes, le reste replié derrière « Tout voir » (la liste entière faisait une page de 21 000 px)
    const det = q.slice(0, 5).map(lig).join('') + (q.length > 5 ? `<details class="cf-det pad"><summary class="s" style="color:#2463CF;cursor:pointer">Tout voir (${q.length})</summary>${q.slice(5).map(lig).join('')}</details>` : '');
    return `<div id="pap-entrees"></div>${ui.H('Entrées d’argent à expliquer', String(q.length))}<div class="card">${ui.row('#F1ECFB', '#6D5BD0', 'mail', `Entrées d’argent : ${lus}`, `${cl}${q.length} à expliquer (dis à Claude ce que c’est)`)}${det}${q.length ? `<div class="mt"><div class="s">somme des ${pl(q.length, 'ligne')} à expliquer</div><div class="amt">+${ui.eur(somme(q))}</div></div>` : ''}</div>`;
  }

  const MOISL = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  // La raison du contrôle peut lister des dizaines de relevés : 2 premiers motifs, puis leur nombre.
  function raisonCourte(r) {
    r = String(r || '').replace(/\b(\d{4})-(\d{2})\b/g, (m0, a, mm) => (MOISL[Number(mm) - 1] ? `${MOISL[Number(mm) - 1]} ${a}` : m0)); // « AAAA-MM » → « mois AAAA »
    if (!r) return 'raison : à vérifier';
    const p = String(r).split(' ; ');
    return p.length > 2 ? `${p.slice(0, 2).join(' ; ')} ; et ${p.length - 2} autre${p.length > 3 ? 's' : ''}` : String(r);
  }

  // D168 (point 10) : contrôle de nuit « chaque facture rangée a son paiement » (api/_rien_en_trop.js, d.rien_en_trop).
  // null = pas de contrôle pour cette entité (perso) ; absent / erreur = dit, jamais un 0.
  const LIB_RIEN = { 'sans paiement': 'aucun paiement trouvé', 'hors note de frais': 'payée de ta poche, pas dans la note de frais', 'tiers sans montant': 'paiement du même fournisseur, autre montant', 'sans montant': 'montant pas lu sur la facture', 'non vérifiée': 'relevés de ses comptes pas encore pointés' };
  function factureSansPaiement(d, ui) {
    const r = d.rien_en_trop, esc = ui.esc, C = ui.COUL;
    if (!r || typeof r !== 'object') return '';
    if (r.absent || r.erreur || r.manque) return `${ui.H('Factures sans paiement trouvé')}<div class="card">${ui.row(C.ambre[0], C.ambre[1], 'search', 'Contrôle « chaque facture a son paiement » : à vérifier', r.erreur ? `non lu : ${esc(r.erreur)}` : r.manque ? `${esc(r.manque)} (contrôle du ${esc(ui.jm(r.le))})` : 'pas fait pour cette année (il passe la nuit, pour l’année en cours seulement)')}</div>`;
    const c = r.compte || {}, tot = Object.values(c).reduce((a, n) => a + (Number(n) || 0), 0);
    const av = Array.isArray(r.a_voir) ? r.a_voir : [];
    const nav = Number.isInteger(r.n_a_voir) ? r.n_a_voir : av.length; // relecture prod : liste bornée à 60, nombre vrai
    const payees = Object.keys(c).filter((k) => !LIB_RIEN[k] && k !== 'récente').reduce((a, k) => a + (Number(c[k]) || 0), 0), recentes = Number(c['récente']) || 0;
    const resume = `contrôle du ${esc(ui.jm(r.le))} : ${tot} facture${tot > 1 ? 's' : ''} rangée${tot > 1 ? 's' : ''}, ${payees} réglée${payees > 1 ? "s" : ""} (paiement trouvé ou décision)${recentes ? `, ${recentes} récente${recentes > 1 ? 's' : ''} (paiement pas encore passé)` : ''}`;
    const ligne = (x) => `<div class="mt"><div><div class="t">${esc(nomLisible(String(x.nom || ''), ui, '').titre || x.nom || 'facture')}</div><div class="s">${esc([x.au ? ui.dateFr(x.au) : '', LIB_RIEN[x.statut] || x.statut].filter(Boolean).join(' · '))}</div></div><div class="amt">${x.montant == null ? '—' : ui.eur(x.montant)}</div></div>`;
    const plus = av.length > 5 ? `<details class="cf-det"><summary>voir les ${av.length - 5} autres${nav > av.length ? ` (les ${av.length} plus récentes sur ${nav})` : ''}</summary>${av.slice(5).map(ligne).join('')}</details>` : '';
    // relecture D168 : source non lue (PayPal…) = « à vérifier » ; aucune facture rangée = gris, jamais un vert trompeur
    const res = Array.isArray(r.reserves) && r.reserves.length ? r.reserves : null;
    const coul = res || nav ? C.ambre : tot ? C.vert : C.gris;
    const titre = res ? `${nav} facture${nav > 1 ? 's' : ''} sans paiement trouvé : à vérifier` : nav ? `${nav} facture${nav > 1 ? 's' : ''} sans paiement trouvé` : tot ? 'Chaque facture rangée a son paiement' : 'Aucune facture rangée cette année';
    return `<div id="pap-paiement"></div>${ui.H('Factures sans paiement trouvé', String(nav))}<div class="card">${ui.row(coul[0], coul[1], 'search', titre, resume + (res ? ` · non lu : ${esc(res.join(' ; '))}` : ''))}${av.slice(0, 5).map(ligne).join('')}${plus}</div>`;
  }

  function plusDeDetails(ent, d, ui, L) {
    const esc = ui.esc, C = ui.COUL;
    const t = d.total && typeof d.total === 'object' ? d.total : {};
    const b = d.banque && typeof d.banque === 'object' ? d.banque : {};
    let h = '';

    // Contrôle des relevés.
    // C2 (lot D66) : la raison (liste de relevés) est repliée
    // D128 (P6, A14, P10) : perso : plus d'état vague « bloquant » ; ses causes sont des lignes d'action en haut de la page (mêmes que l'Accueil)
    if (b.etat && !(d._photo && d._photo.type === 'foyer')) h += `${ui.H('Contrôle des relevés')}<div class="card">${ui.row(C.rouge[0], C.rouge[1], 'search', `Contrôle des relevés : ${esc(b.etat)}`, `<details class="cf-det"><summary>pourquoi</summary><div class="s">${esc(raisonCourte(b.raison))}</div></details>`)}</div>`;

    // Mois après mois.
    const an = anneeDe(d);
    if (an && Object.keys(b).length) h += ui.H('Mois après mois') + moisApresMois(d, ui, an, L.depenses.liste);

    h += entrees(d, ui);
    h += toutesLesLignes(d, ui);

    // Cases du catalogue (compteurs lus dans d.total).
    const cases = [];
    if (nb(t.ok) != null) cases.push(`${t.ok} reçues`);
    if (nb(t.manque) != null) cases.push(`${t.manque} en manque`);
    if (nb(t.a_verifier) != null) cases.push(`${t.a_verifier} reçues à vérifier`);
    if (nb(t.a_venir) != null) cases.push(`${t.a_venir} à venir`);
    if (nb(t.introuvable) != null) cases.push(`${t.introuvable} introuvables (déjà tranchées)`);
    if (cases.length) h += `${ui.H('Cases du catalogue des papiers')}<div class="card pad"><div class="s">${cases.map(esc).join(' · ')}${d.calcule_le ? ` · au ${esc(ui.jm(d.calcule_le))}` : ''}</div><div class="s" style="margin-top:4px">Une case = un papier attendu pour un mois ou une année (catalogue de l’entité).</div></div>`;

    // À vérifier (cases).
    const av = liste(d.a_verifier);
    if (av.length) h += `<div id="pap-verifier"></div>${ui.H('Papiers reçus à vérifier', String(av.length))}<div class="card">${av.slice(0, 5).map((x) => `<div class="mt"><div><div class="t">${esc(x.nomEcran || x.document || x.libelle || 'document non nommé')}</div><div class="s">${esc([x.bien || x.groupe, libPeriode(x, ui)].filter(Boolean).join(' · '))}</div></div></div>`).join('')}${av.length > 5 ? `<div class="mt"><div class="s">+ ${av.length - 5} autres</div></div>` : ''}</div>`;

    // À classer.
    const aClasser = liste(d.a_classer);
    if (aClasser.length) {
      const nom = (x) => (typeof x === 'string' ? x : x.fichier || x.nom || '');
      const sous = (x) => (typeof x === 'string' ? '' : x.bien || x.groupe || x.dossier || '');
      const vus = aClasser.slice(0, 3).map((x) => ui.row(C.bleu[0], C.bleu[1], 'box', esc(sansExt(nom(x))), esc(sous(x)), ' data-action="ancien"')).join('');
      const reste = aClasser.length > 3 ? `<div class="mt"><div class="s">+ ${aClasser.length - 3} autre${aClasser.length - 3 > 1 ? 's' : ''} papier${aClasser.length - 3 > 1 ? 's' : ''} à ranger</div></div>` : '';
      h += '<div id="pap-classer"></div>' + ui.H('Papiers reçus pas reconnus', String(aClasser.length));
      h += `<div class="card">${vus}${reste}<div class="mt"><div class="s">reçus mais pas reconnus : dire ce que c’est dans l’ancienne page</div></div></div>`;
    }

    // Factures en devise sans débit trouvé.
    const devise = liste(b.facturesDevise).filter((x) => x && x.statut === 'manque');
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

    if (!h) return '';
    return `<details class="pap-plus"><summary class="h" style="cursor:pointer;list-style:none"><span>Sources</span></summary>${h}</details>`;
  }

  /** D133 (P11, P21) : de quelle année de revenus et de quand est le papier, LU dans le nom de son fichier (« revenus AAAA », date
   * AAAA-MM-JJ en tête du nom = date du fichier rangé, pas forcément celle du papier) ; dit seulement si tous les fichiers du type le disent pareil, sinon rien. */
  function quelPapier(noms, n) {
    const N = (Array.isArray(noms) ? noms : []).map(String).filter(Boolean);
    if (!N.length || N.length !== n) return '';
    const un = (f) => { const v = [...new Set(N.map(f))]; return v.length === 1 && v[0] ? v[0] : ''; };
    const rev = un((x) => (/revenus\D{0,12}(20\d\d)/i.exec(x) || [])[1] || '');
    const dt = un((x) => (/^(\d{4})-(\d{2})-(\d{2})\b/.exec(x) || []).slice(1).reverse().join('/'));
    return [rev ? `revenus ${rev}` : '', dt ? `fichier du ${dt}` : ''].filter(Boolean).join(' · ');
  }
  racine.ComptaVues.quelPapier = quelPapier;

  /** D134 (P12, relecture) : pourquoi quelPapier n'a rien dit, en mots précis (jamais une date déduite) : fichiers absents,
   * nombre de fichiers différent du nombre de papiers, dates différentes selon les fichiers, ou date absente du nom. */
  function pourquoiRien(noms, n) {
    const N = (Array.isArray(noms) ? noms : []).map(String).filter(Boolean);
    if (!N.length) return 'nom du fichier non transmis';
    if (N.length !== n) return `${N.length} ${N.length > 1 ? 'fichiers' : 'fichier'} pour ${n} ${n > 1 ? 'papiers' : 'papier'}`;
    const d = new Set(N.map((x) => (/^(\d{4}-\d{2}-\d{2})\b/.exec(x) || [])[1] || ''));
    if (d.size > 1) return 'dates différentes selon les fichiers';
    return 'date non lue dans le nom';
  }
  racine.ComptaVues.pourquoiRien = pourquoiRien;

  /** D131 (P9, P8) puis D132 (P10, P16, P18, P20) : papiers attendus reçus, nombre lu (total.ok, cases « ok » du catalogue) et liste
   * par type lue (d.recus, même source), pour l'année close et l'année en cours. Nombre absent : « incomplet », rien calculé ;
   * liste montrée seulement si elle a autant de papiers que le nombre ; « N papiers » écrit seulement au-delà de 1. */
  function recusCarte(d, ui, haut) {
    const t = d.total && typeof d.total === 'object' ? d.total : {}, nOk = typeof t.ok === 'number' ? t.ok : null;
    const R = Array.isArray(d.recus) ? d.recus.filter((x) => x && (x.nomEcran || x.document)) : null;
    let c = `<div class="pap-n" style="margin-top:${haut}"><b style="font-size:28px;font-weight:700;color:#1F2937">${nOk == null ? 'incomplet' : nOk}</b><div class="t">${nOk === 1 ? 'papier attendu reçu' : 'papiers attendus reçus'}</div></div>`;
    if (nOk && R && R.length === nOk) {
      const g = new Map(), C = ui.COUL;
      const fic = new Map();
      for (const x of R) { const k = String(x.nomEcran || x.document); g.set(k, (g.get(k) || 0) + 1); fic.set(k, [...(fic.get(k) || []), ...(Array.isArray(x.fichiers) ? x.fichiers : [])]); }
      // D134 (P12, P-sous) : même forme pour toutes les lignes : si une ligne a une sous-ligne, celles qui n'ont rien de lu disent
      // la raison précise (pourquoiRien, gris), jamais une date déduite
      const sl = [...g].map(([k, n]) => [k, [n > 1 ? `${n} papiers` : '', quelPapier(fic.get(k), n)].filter(Boolean).join(' · '), n]);
      const une = sl.some(([, t]) => t);
      c += `<div style="margin-top:10px">${sl.map(([k, t, n]) => ui.row(C.gris[0], C.gris[1], 'doc', ui.esc(k), t || (une ? pourquoiRien(fic.get(k), Number(n)) : ''), ' data-action="pieces" role="button" tabindex="0" style="cursor:pointer"')).join('')}</div>`;
    }
    return c;
  }

  racine.ComptaVues.papiers = function (ent, d, ui) {
    d = d && typeof d === 'object' ? d : {};
    ent = ent || {};
    const esc = ui.esc;
    const C = ui.COUL;
    let h = '';
    const ligneMalLus = () => (racine.ComptaVues.malLus ? racine.ComptaVues.malLus(ent.id, anneeDe(d) || (d._photo && d._photo.an), ui) : '') // public/compta-mal-lus.js
      + (ent.id === 'lmnp' && racine.ComptaVues.sansJustificatif ? racine.ComptaVues.sansJustificatif(anneeDe(d) || (d._photo && d._photo.an), ui) : '')
      + (racine.ComptaVues.ecartsConstates ? racine.ComptaVues.ecartsConstates(ent.id, anneeDe(d) || (d._photo && d._photo.an), ui) : '');

    // Recherche : ouvre la page des pièces.
    const exemple = ent.id === 'lmnp' ? 'marchand, mois, bien…' : ent.id === 'perso' ? 'impôt, banque, année…' : 'fournisseur, mois…';
    h += `<a href="/pieces${ent && ent.id ? `?domaine=${encodeURIComponent(ent.id)}` : ''}" class="search" target="_blank" rel="noopener" style="text-decoration:none">${ui.ic('search', 18)}Chercher : ${exemple}</a>`;

    // D102 (correction 7) : année close figée : ni Scanner ni Déposer, ni chiffres « à faire » ; les nombres lus de l'année à la place
    const L0 = listes(ent, d);
    const foyerClos = !!(d._photo && d._photo.type === 'foyer' && d._photo.close); // D127 (P5, P4-P6) : perso, année close = avis d'impôt lu
    if (L0.close || (d && d.annee_close) || foyerClos) {
      const t = d.total && typeof d.total === 'object' ? d.total : {};
      // D128 (P6, P12, P13) : perso, année close : un reçu jamais vérifié n'est plus une tuile orange (rien « à faire ») mais une ligne d'archive ;
      // pas de case à 0 ; accord au singulier
      // D131 (P9, P14, P8, X8, P15) : perso, année close : une seule carte (bandeau, nombre, liste). Nombres lus tels quels :
      // total.ok = papiers attendus reçus (cases « ok » du catalogue, listés dans d.recus, même source) ; total.a_classer = autres
      // fichiers des dossiers, reconnus comme aucun papier attendu. Jamais additionnés ni reliés à l'écran.
      if (foyerClos) {
        const nOk = typeof t.ok === 'number' ? t.ok : null;
        let c = `<span class="tagg">Année ${esc(anneeDe(d) || d._photo.an || '')} close</span><div class="s" style="margin-top:6px">Déclaration déposée : plus rien à déposer ni à trancher ici.</div>`;
        if (nOk != null && nOk > 0) c += recusCarte(d, ui, '14px');
        // D127 (relecture) : ce qui n'a jamais été reçu ou rangé reste dit, en archive grise (rien caché, rien « à faire »)
        const bq = d.banque && typeof d.banque === 'object' ? d.banque : {}, an0 = anneeDe(d) || d._photo.an || '', arch = [];
        for (const cm of Array.isArray(bq.comptesManquants) ? bq.comptesManquants : []) { const n = Array.isArray(cm && cm.mois) ? cm.mois.length : 0; if (n) arch.push(`Archive : ${n} ${n > 1 ? 'relevés' : 'relevé'} ${cm.compte || 'de banque'} ${an0} jamais ${n > 1 ? 'reçus' : 'reçu'}`); }
        const ac = typeof t.a_classer === 'number' ? t.a_classer : Array.isArray(d.a_classer) ? d.a_classer.length : 0;
        if (ac) arch.push(`Archive : ${ac} ${ac > 1 ? 'autres fichiers des dossiers, jamais reconnus ni rangés' : 'autre fichier des dossiers, jamais reconnu ni rangé'}`);
        const av = typeof t.a_verifier === 'number' ? t.a_verifier : Array.isArray(d.a_verifier) ? d.a_verifier.length : 0;
        if (av) arch.push(`Archive : ${av} ${av > 1 ? 'papiers reçus jamais vérifiés' : 'papier reçu jamais vérifié'}`);
        const ni = typeof t.introuvable === 'number' ? t.introuvable : 0;
        if (ni) arch.push(`Archive : ${ni} ${ni > 1 ? 'papiers introuvables, plus demandés' : 'papier introuvable, plus demandé'}`);
        if (arch.length) c += `<div style="margin-top:12px;border-top:1px solid #F0F1F4;padding-top:10px">${arch.map((x) => `<div class="s">${esc(x)}</div>`).join('')}</div>`
        if (ni && racine.ComptaVues.introuvablesListe) c += racine.ComptaVues.introuvablesListe(d, ui); // D212 (année close : sans bouton) : la liste s'ouvre d'un clic
        h += ligneMalLus();
        h += `<div class="card pad pap-clos" style="margin-top:12px">${c}</div>`;
        return h + plusDeDetails(ent, d, ui, L0);
      }
      const st = [[t.ok, 'papiers reçus', C.vert[1]], [t.a_verifier, 'reçus à vérifier', C.ambre[1]], [t.introuvable, 'introuvables, plus demandés', C.gris[1]]].filter(([n]) => typeof n === 'number');
      h += `<div class="card pad" style="margin-top:12px"><span class="tagg">Année ${esc(anneeDe(d) || (d._photo && d._photo.an) || '')} close</span><div class="s" style="margin-top:6px">Papiers remis au cabinet : plus rien à déposer ni à trancher ici.</div></div>`;
      h += ligneMalLus();
      if (st.length) h += ui.stat(st);
      if (t.introuvable && racine.ComptaVues.introuvablesListe) h += racine.ComptaVues.introuvablesListe(d, ui); // D212 (année close : sans bouton)
      return h + plusDeDetails(ent, d, ui, L0);
    }
    // Scanner / Déposer.
    // D103 (note de forme) : sur ordinateur, Scanner et Ajouter sont déjà en haut de page : tuiles pour le téléphone seulement.
    // D115 (F5, P1) : même règle pour toutes les entités (plus de 2e paire de boutons sous la recherche)
    h += `<div class="big3 mob-seul" style="margin-top:12px"><div class="bt" data-action="scanner"><i style="background:#1A1C21;color:#fff">${ui.ic('cam', 20)}</i>Scanner</div><div class="bt" data-action="deposer"><i style="background:${C.bleu[0]};color:${C.bleu[1]}">${ui.ic('up', 20)}</i>Déposer</div></div>`;

    // Les 3 chiffres : chacun ouvre sa liste.
    const L = listes(ent, d);
    // D131 (P9, P9/P11) : perso : la tuile des dépenses mène à la location meublée (où elles se tranchent) ; plus de liste ouverte d'office
    const foyerP = !!(d._photo && d._photo.type === 'foyer');
    let ouvert = racine.ComptaVues._papOuvert || null;
    const val = (n) => (n == null ? (L.close ? 'année close' : 'à vérifier') : String(n));
    const coul = (n) => (n == null ? '#4B5563' : n > 0 ? C.ambre[1] : '#2E9E62'); // D103 : une seule couleur d'alerte, pour ce qui reste à faire
    const tuiles = [
      // D119 (C2, P-1, P-2) : singulier pour 0 et 1 (« 0 papier manquant », « 1 papier peut-être en double »), comme en français
      ['manquants', L.manquants.n, L.manquants.n <= 1 ? 'papier manquant' : 'papiers manquants', 'papiers attendus pas encore reçus, relevés de banque compris', C.rouge[1], 'ajouter le papier'],
      ['doublons', L.doublons.n, L.doublons.n <= 1 ? 'papier peut-être en double' : 'papiers peut-être en double', 'deux papiers qui se ressemblent : même papier ou non ?', C.ambre[1], 'répondre oui ou non'],
      // D129 (P7) : perso : débits ni perso ni pro (D39) = « à trancher », pas « à justifier » ; un papier perso seulement s'il baisse l'impôt
      ['depenses', L.depenses.n, L.depenses.ailleurs != null ? (L.depenses.n <= 1 ? 'dépense à trancher' : 'dépenses à trancher') : L.depenses.n <= 1 ? 'dépense à justifier' : 'dépenses à justifier', L.depenses.ailleurs != null ? 'pro ou perso' : 'paiements du relevé sans facture trouvée', '#1A1C21', L.depenses.ailleurs != null ? 'à trancher dans la location meublée' : 'déposer la facture ou dire ce que c’est'], // D127 (P5, P1) : une seule consigne
    ];
    tuiles.sort((a, b) => (a[1] > 0 ? 0 : 1) - (b[1] > 0 ? 0 : 1)); // D103 tour 3 : ce qui demande une action d'abord, le 0 à la fin
    // D103 tour 3 (page vide sous les chiffres) : la 1re liste à traiter est ouverte d'office tant que rien n'a été choisi
    let auto = false;
    if (racine.ComptaVues._papOuvert === undefined && !L.close && !foyerP) { const t1 = tuiles.find((t) => t[1] > 0); ouvert = t1 ? t1[0] : null; racine.ComptaVues._papOuvert = ouvert; auto = true; }
    // D128 (P6, P11) : perso : la liste ouverte d'office n'encadre pas sa tuile (même cadre pour les 3 tant que rien n'est choisi)
    const cadre = (k) => ouvert === k && !(auto && d._photo && d._photo.type === 'foyer');
    h += `<div class="h"><span>À faire sur cette page</span></div>`; // D103 : la date est déjà dans « À jour au » en haut
    // M8 (relecture du 09/12) : les entrées d'argent à expliquer (envoyées ici par l'Agenda) sont dites, avec la façon d'y répondre.
    // D115 (F5, P2) : 4e tuile de la même grille, même style d'action (« … › ») ; elle ouvre la liste dans « Sources » (D106, P5)
    const nq = liste(((d.banque && d.banque.entrees) || {}).questions).length;
    const t4 = nq ? `<div class="pap-c" data-pap-voir="entrees" role="button" tabindex="0"><b style="color:${coul(nq)}">${nq}</b><span class="t">${nq > 1 ? 'entrées d’argent' : 'entrée d’argent'} à expliquer</span><span class="s">virements reçus dont l’origine n’est pas dite</span><span class="pap-a">dire d’où vient chaque virement ›</span></div>` : '';
    h += `<div class="pap3${t4 ? ' pap4' : ''}">${tuiles.map(([k, n, lib, def, c, act]) => `<div class="pap-c${cadre(k) ? ' on' : ''}" ${foyerP && k === 'depenses' && L.depenses.ailleurs != null ? 'data-ent="lmnp"' : `data-pap="${k}"`} role="button" tabindex="0"><b style="color:${coul(n)}">${esc(val(n))}</b><span class="t">${lib}</span>${foyerP && n === 0 ? '' : `<span class="s">${def}</span>`}${n ? `<span class="pap-a">${act} ›</span>` : `<span class="pap-a pap-a0">${n === 0 ? 'rien à faire' : L.close ? 'plus rien n’est demandé' : 'état à vérifier'}</span>`}</div>`).join('')}${t4}</div>`;

    // D117 (T-1, P-2) : les deux groupes que l'Accueil et l'Agenda nomment, mêmes mots et mêmes nombres (listes d.a_verifier et d.a_classer),
    // en lignes d'action sous les tuiles (4 tuiles au plus) ; chacune ouvre sa liste dans « Sources »
    const nAv = liste(d.a_verifier).length, nAc = liste(d.a_classer).length;
    const autres = [nAv ? ui.row(C.ambre[0], C.ambre[1], 'search', `Vérifier ${nAv} ${nAv > 1 ? 'papiers reçus' : 'papier reçu'}`, 'lecture de l’appli à confirmer', ' data-pap-voir="verifier" role="button" tabindex="0"') : '',
      nAc ? ui.row(C.bleu[0], C.bleu[1], 'box', `Ranger ${nAc} ${nAc > 1 ? 'papiers reçus pas reconnus' : 'papier reçu pas reconnu'}`, 'dire ce que c’est, un papier à la fois', ' data-pap-voir="classer" role="button" tabindex="0"') : ''].filter(Boolean);
    // D128 (P6, P10) : perso : ce qui bloque le contrôle des relevés, mêmes lignes et mêmes mots que l'Accueil (ComptaVues.blocagesReleves)
    if (d._photo && d._photo.type === 'foyer' && racine.ComptaVues.blocagesReleves) for (const x of racine.ComptaVues.blocagesReleves(d, ui)) autres.unshift(ui.row(C[x.c][0], C[x.c][1], x.ic, x.titre, x.sous, x.attrs));
    // D133 (P11, G8) : perso : « Relire N papiers d'impôts » ici aussi, même ligne que l'Accueil et l'Agenda (ComptaVues.impotsTache)
    const TI = foyerP && racine.ComptaVues.impotsTache ? racine.ComptaVues.impotsTache(d.documents_impot_a_lire, ui) : null;
    if (TI) autres.push(ui.row(C.violet[0], C.violet[1], 'search', TI.titre, TI.sous, ` data-action="pieces" role="button" tabindex="0"${TI.detail ? ` title="${ui.esc('Chiffres à relire : ' + TI.detail)}"` : ''}`));
    // D205 (points 3 et 6) : revue unique, lignes sans papier groupées par payeur ou fournisseur (public/compta-revue.js)
    const RV = !foyerP && racine.ComptaVues.revueGroupes ? racine.ComptaVues.revueGroupes(ent, d, L.depenses.ailleurs == null ? L.depenses.liste : []) : [], nRv = RV.reduce((a, g) => a + g.lignes.length, 0);
    if (nRv) autres.unshift(ui.row(C.ambre[0], C.ambre[1], 'search', `Revue unique : ${nRv} ${nRv > 1 ? 'lignes' : 'ligne'} sans papier en ${RV.length} ${RV.length > 1 ? 'groupes' : 'groupe'}`, 'une réponse par payeur ou fournisseur', ' data-pap="revue" role="button" tabindex="0" style="cursor:pointer"'));
    if (autres.length) h += `<div class="card" style="margin-top:10px">${autres.join('')}</div>`;
    h += ligneMalLus();
    if (foyerP) h += `<div class="card pad pap-recus" style="margin-top:10px">${recusCarte(d, ui, '0')}</div>`; // D132 (P10, P16) : comme l'année close
    const titres = { manquants: 'Papiers manquants', doublons: 'Papiers peut-être en double', depenses: L.depenses && L.depenses.ailleurs != null ? 'Dépenses à trancher' : 'Dépenses à justifier' }; // D130 (P8) : perso = à trancher (D129)
    const corps = { manquants: () => vueManquants(L, d, ui, ent) + (racine.ComptaVues.introuvablesListe ? racine.ComptaVues.introuvablesListe(d, ui, ent) : ''), doublons: () => vueDoublons(L, ent, d, ui), depenses: () => vueDepenses(L, ent, d, ui) };
    if (nRv) { titres.revue = 'Revue unique'; corps.revue = () => racine.ComptaVues.revue(ent, d, ui, L.depenses.liste); } // D205
    for (const k of Object.keys(corps)) {
      if (foyerP && k === 'depenses' && L.depenses.ailleurs != null) continue; // D131 (P9, P9) : la tuile dit tout ; l'explication est dans « Comment faire » de l'Agenda
      const n = k === 'revue' ? nRv : L[k].n;
      h += `<div class="pap-l" data-pap-liste="${k}"${ouvert === k ? '' : ' hidden'}>${ui.H(titres[k], esc(val(n)))}<div class="card">${corps[k]()}</div></div>`;
    }

    if (!(L.close)) h += factureSansPaiement(d, ui); // D168 (point 10)
    if (!L.close && racine.ComptaVues.registreCarte) h += racine.ComptaVues.registreCarte(ent, d, ui, anneeDe(d)); // D320 (point 45) : recette oubliée, ligne corrigée
    h += plusDeDetails(ent, d, ui, L);
    return h;
  };

  // ——— Clics propres à cet onglet (compta.js garde data-action, data-onglet, data-lien, data-ent).
  if (typeof document !== 'undefined' && !racine.ComptaVues._papBranche) {
    racine.ComptaVues._papBranche = true;
    const montrerListe = (k) => {
      racine.ComptaVues._papOuvert = racine.ComptaVues._papOuvert === k ? null : k;
      const o = racine.ComptaVues._papOuvert;
      document.querySelectorAll('[data-pap-liste]').forEach((el) => { el.hidden = el.getAttribute('data-pap-liste') !== o; });
      document.querySelectorAll('[data-pap]').forEach((el) => el.classList.toggle('on', el.getAttribute('data-pap') === o));
      const cible = o && document.querySelector(`[data-pap-liste="${o}"]`);
      if (cible && cible.scrollIntoView) cible.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    // D216 : « 48 dépenses à justifier » et « 71 entrées d'argent » de l'Accueil ouvrent la revue unique (avant le changement d'onglet)
    document.addEventListener('click', (ev) => { const t = /** @type {any} */ (ev.target), x = t && t.closest ? t.closest('[data-pap-ouvrir]') : null; if (x) racine.ComptaVues._papOuvert = x.getAttribute('data-pap-ouvrir'); }, true);
    document.addEventListener('keydown', (ev) => {
      const t = /** @type {any} */ (ev.target);
      if ((ev.key === 'Enter' || ev.key === ' ') && t && t.getAttribute && t.getAttribute('data-pap')) { ev.preventDefault(); montrerListe(t.getAttribute('data-pap')); }
      else if ((ev.key === 'Enter' || ev.key === ' ') && t && t.getAttribute && (t.getAttribute('data-pap-voir') || (t.classList && t.classList.contains('pap-c') && t.getAttribute('data-ent')))) { ev.preventDefault(); t.click(); } // relecture D115 : la 4e tuile répond aussi au clavier
    });
    document.addEventListener('click', async (ev) => {
      const t = /** @type {any} */ (ev.target);
      if (!t || !t.closest) return;
      const voir = t.closest('[data-pap-voir]'); // D106 (P5) : « Voir la liste » ouvre « Sources » (D107) et descend jusqu'à la liste
      if (voir) { const pd = document.querySelector('details.pap-plus'); if (pd) /** @type {any} */ (pd).open = true; const c = document.getElementById('pap-' + (voir.getAttribute('data-pap-voir') || 'entrees')); /* D117 : même mécanisme pour vérifier / ranger */ if (c && c.scrollIntoView) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      const tuile = t.closest('[data-pap]');
      if (tuile) { montrerListe(tuile.getAttribute('data-pap')); return; }
      const non = t.closest('[data-pap-non]');
      if (non) { const e = non.closest('.mt') && non.closest('.mt').querySelector('.pap-err'); if (e) { e.style.color = '#4B5563'; e.textContent = PAS_DOUBLON; } return; }
      const b = t.closest('[data-pap-dec]');
      if (!b || b.dataset.papEnCours) return;
      const cleDec = b.getAttribute('data-pap-dec');
      const decision = DECISIONS[cleDec];
      if (!decision) return;
      const ligneEl = b.closest('.mt');
      const err = ligneEl && ligneEl.querySelector('.pap-err');
      // 1er clic : demande de confirmation à l'écran (jamais alert ni confirm du navigateur).
      if (b.dataset.papEtat !== 'confirmer') {
        document.querySelectorAll('[data-pap-etat="confirmer"]').forEach((x) => { x.dataset.papEtat = ''; x.textContent = x.dataset.papTexte || x.textContent; x.style.background = ''; x.style.color = ''; });
        b.dataset.papTexte = b.textContent;
        b.dataset.papEtat = 'confirmer';
        b.textContent = `Confirmer : ${b.dataset.papTexte}`;
        b.style.background = '#1A1C21'; b.style.color = '#fff';
        if (err) { err.textContent = ''; err.style.color = ''; }
        return;
      }
      // 2e clic : envoi par la route existante, puis la page se recharge.
      const ent = b.getAttribute('data-pap-ent') || '';
      const an = Number(b.getAttribute('data-pap-an'));
      const cle = b.getAttribute('data-pap-cle') || '';
      const url = ent === 'lmnp' ? '/api/lmnp-decision' : '/api/gestion-decision';
      const corpsEnvoi = ent === 'lmnp' ? { an, cle, decision } : { societe: ent, an, cle, decision };
      b.dataset.papEnCours = '1';
      b.textContent = 'Envoi…';
      try {
        const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpsEnvoi) });
        const j = await r.json().catch(() => ({}));
        if (r.status === 401) throw new Error('reconnecte-toi (mot de passe Mon QG), puis réessaie');
        if (!r.ok || j.erreur) throw new Error(j.erreur || j.message || `erreur ${r.status}`);
        location.reload();
      } catch (e) {
        delete b.dataset.papEnCours;
        b.dataset.papEtat = '';
        b.textContent = b.dataset.papTexte || b.textContent;
        b.style.background = ''; b.style.color = '';
        if (err) err.textContent = `Pas enregistré : ${String((e && e.message) || e)}. L’ancienne page reste possible.`;
      }
    });
  }

  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.papiers;
})(typeof window !== 'undefined' ? window : globalThis);
