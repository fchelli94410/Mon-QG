// Écran « Justificatifs », un choix par groupe (lot choix-groupe-2 ; maquette acceptée le 27/12/2026) : règles pures, sans page ni réseau.
// Le groupe d'une dépense et ce qu'on peut en faire viennent du serveur (compta/preuves/groupes-depenses.js) ; montants, dates, raisons et
// sens d'une réponse : public/sans-justificatif-regles.js, chargé avant. Testées par tests/justificatifs-ecran.test.js.
(function (racine) {
  const R = racine.SansJustificatif;
  /** lignes d'un même envoi, limite du serveur (LOT_MAX) */
  const LOT_MAX = 200;
  const texte = (x) => typeof x === 'string' && x !== '';
  const groupeOk = (g) => !!g && texte(g.cle) && texte(g.titre);

  /** réponse utilisable, ou null : une dépense sans groupe ni tri n'est jamais passée sous silence @param {any} j @param {number} an */
  function lire(j, an) {
    const v = R.lire(j, an);
    if (!v || (v.depenses && !v.depenses.every((d) => groupeOk(d.groupe) && ['cocher', 'lire', 'prouver'].includes(d.tri) && typeof d.seul === 'boolean')) || (v.decisions && !v.decisions.every((d) => d.groupe === null || groupeOk(d.groupe)))) return null;
    return v;
  }

  const total = (l) => l.reduce((s, d) => s + Math.abs(d.montant), 0);
  const parDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1);
  const genre = (cle) => cle.split('|')[0];
  /** nom d'un groupe : « Untel, virements » dans la liste, « Virements à Untel » une fois trié */
  const nomEnListe = (g) => (genre(g.cle) === 'virement' && !/^virements/i.test(g.titre) ? `${g.titre}, virements` : g.titre);
  const nomTrie = (g) => (genre(g.cle) === 'virement' && !/^virements/i.test(g.titre) ? `Virements à ${g.titre}` : g.titre);

  /** groupes à trier, le plus gros total d'abord : lignes à cocher ou à lire ; valider : possible pour tout le groupe @param {any} vue */
  function groupes(vue) {
    const m = new Map();
    for (const d of vue.depenses || []) {
      if (d.tri === 'prouver') continue;
      if (!m.has(d.groupe.cle)) m.set(d.groupe.cle, { cle: d.groupe.cle, titre: d.groupe.titre, lignes: [] });
      m.get(d.groupe.cle).lignes.push(d);
    }
    const l = [...m.values()].map((g) => ({ ...g, lignes: g.lignes.sort(parDate), total: total(g.lignes), valider: g.lignes.every((d) => !R.refusValider(d)) }));
    for (const g of l) {
      const d = g.lignes[0], logement = (vue.biens.find((b) => b.id === d.logement_id) || {}).nom || d.bien || '', double = l.some((x) => x !== g && x.titre === g.titre);
      g.sous = [R.pl(g.lignes.length, 'paiement'), logement, double && !g.valider ? 'validation impossible' : ''].filter(Boolean).join(', ');
    }
    return l.sort((a, b) => b.total - a.total || (a.cle < b.cle ? -1 : 1));
  }
  const aProuver = (vue) => (vue.depenses || []).filter((d) => d.tri === 'prouver').sort(parDate);
  /** la carte « À prouver » : trois titres au plus, et ce qui est attendu */
  function carteProuver(vue) {
    const l = aProuver(vue), titres = [...new Set(l.map((d) => d.groupe.titre))], enCours = l.every((d) => d.recherche.mails.startsWith('pas-') || d.recherche.documents.startsWith('pas-'));
    return l.length ? { titre: titres.slice(0, 3).join(', ') + (titres.length > 3 ? ` et ${R.pl(titres.length - 3, 'autre')}` : ''), sous: `${R.pl(l.length, 'paiement')}, ${enCours ? 'recherche en cours' : 'justificatif à fournir'}` } : null;
  }
  /** dépenses à prouver, par titre */
  function prouver(vue) {
    const m = new Map();
    for (const d of aProuver(vue)) m.set(d.groupe.titre, [...(m.get(d.groupe.titre) || []), d]);
    return [...m].map(([titre, lignes]) => ({ titre, lignes }));
  }
  const raison = (d) => R.raison(d.code || d.refus_compter);

  /** clés des groupes qui ont au moins un choix ; un choix fait dépense par dépense n'a pas de groupe */
  const tries = (vue) => new Set((vue.decisions || []).filter((d) => d.groupe).map((d) => d.groupe.cle));
  const compte = (vue) => { const t = tries(vue), l = groupes(vue); return { tries: t.size, groupes: new Set([...t, ...l.map((g) => g.cle)]).size, reste: l.reduce((s, g) => s + g.lignes.length, 0) }; };
  /** ordre des groupes gardé pendant la visite : les groupes déjà triés d'abord, un groupe nouveau à la fin @param {string[]} avant @param {any} vue */
  function ordre(avant, vue) {
    const t = [...tries(vue)], l = groupes(vue).map((g) => g.cle), tous = new Set([...t, ...l]), gardes = avant.filter((c) => tous.has(c));
    return [...new Set([...gardes, ...t, ...l])];
  }
  /** premier groupe sans choix ni « Plus tard », ou null */
  const suivant = (vue, ordreVu, passes) => { const t = tries(vue), l = groupes(vue); return ordreVu.find((c) => !t.has(c) && !passes.has(c) && l.some((g) => g.cle === c)) ?? null; };

  /** lignes cochées à l'ouverture d'un groupe : jamais un motif imprimé ni un bénéficiaire que le libellé ne dit pas ; aucune si le groupe a déjà un choix
   *  (même devenu validable ou non depuis) : ce qui reste a été décoché ; ni une ligne décochée à la main pendant la visite (laissees) */
  const sansFin = (cle) => cle.slice(0, cle.lastIndexOf('|'));
  const cocheesDavance = (vue, g, laissees = new Set()) => new Set(g.lignes.filter((d) => d.tri === 'cocher' && !d.seul && !laissees.has(d.id) && ![...tries(vue)].some((c) => sansFin(c) === sansFin(g.cle))).slice(0, LOT_MAX).map((d) => d.id));
  /** coches gardées après une relecture : seulement les lignes encore à cocher ; une ligne nouvelle reste décochée */
  const garder = (g, coches) => new Set(g.lignes.filter((d) => d.tri === 'cocher' && coches.has(d.id)).slice(0, LOT_MAX).map((d) => d.id));
  const cochees = (g, coches) => g.lignes.filter((d) => coches.has(d.id));
  /** logement et nature proposés pour les lignes cochées : natures permises pour toutes */
  function questions(vue, g, coches) {
    const l = cochees(g, coches), sur = l.length ? l : g.lignes, q = R.questions(vue, sur[0]);
    return { ...q, natures: q.natures.filter((n) => sur.every((d) => d.natures.includes(n.id))) };
  }
  const manque = (q, s) => [q.refus || q.biens.some((b) => b.id === s.bien) ? '' : 'le logement', q.natures.some((n) => n.id === s.nature) ? '' : 'la nature'].filter(Boolean);
  const pret = (q, s) => !q.refus && !manque(q, s).length;

  const MOYENS = { carte: 'Carte', virement: 'Virement', prelevement: 'Prélèvement', cheque: 'Chèque' };
  const lettres = (t) => String(t || '').toLowerCase().split(/\s+/).filter((m) => !/\d/.test(m)).join(' ');
  /** libellés de la banque écrits sur chaque ligne : bénéficiaire pas reconnu, groupe des réglages, ou libellés qui ne disent pas tous la même chose */
  const libellesUtiles = (g) => genre(g.cle) === 'reglage' || !g.cle.split('|')[1] || (genre(g.cle) !== 'virement' && new Set(g.lignes.map((d) => lettres(d.libelle))).size > 1);
  const jour = (iso, an) => { const t = R.dateFr(iso); return t.endsWith(` ${an}`) ? t.slice(0, -5) : t; };
  /** textes d'une ligne : date, détail, et ce qu'il faut lire avant */
  function ligne(d, g, an) {
    const moyen = Object.hasOwn(MOYENS, d.moyen || '') ? MOYENS[d.moyen] : 'Paiement';
    return { date: jour(d.date, an), detail: [moyen, d.motif ? `motif : ${d.motif}` : d.banque, d.date_achat && d.date_achat !== d.date ? `achat du ${jour(d.date_achat, an)}` : ''].filter(Boolean).join(', '),
      libelle: libellesUtiles(g) ? R.libelle(d) : '', avant: d.tri === 'lire' ? (d.recherche.mails === 'montant-trouve' ? 'Un mail à lire avant' : 'Un document à lire avant') : '' };
  }
  const TITRES = { virement: 'Virements', cheque: 'Chèques', 'sans-nom': 'Paiements sans nom' };
  const titreEcran = (g) => (g.valider ? 'Dépenses à valider' : Object.hasOwn(TITRES, genre(g.cle)) ? TITRES[genre(g.cle)] : 'Dépenses à trier');
  /** pourquoi le groupe ne peut pas être validé : chaque raison une fois */
  const raisons = (g) => [...new Set(g.lignes.map((d) => R.refusValider(d)).filter(Boolean))].join(' ; ');

  /** corps d'un choix pour les lignes cochées ; s : { bien, nature } pour compter, null pour ne pas compter */
  function corpsChoix(an, lignes, s) {
    const un = R.corpsChoix(an, lignes[0], s), { ligne: _ligne, vu: _vu, ...commun } = un;
    return { ...commun, lot: lignes.map((d) => { const c = R.corpsChoix(an, d, s); return { ligne: c.ligne, vu: c.vu }; }) };
  }
  /** corps d'une annulation, 200 lignes au plus ; le : date du choix affiché, un choix plus récent n'est jamais annulé */
  const corpsAnnuler = (an, ids) => ({ an, lot: ids.slice(0, LOT_MAX).map((x) => ({ ligne: x.id, le: x.le })), annuler: true });

  /** l'envoi resté en doute se voit dans la liste relue : même choix, même logement, même nature pour toutes ses lignes ; annulation : plus aucun de ces choix */
  const abouti = (vue, c) => c.lot.every((x) => { const d = vue.decisions.find((y) => y.id === x.ligne); return c.annuler ? !d || d.le !== x.le : !!d && ['choix', 'bien', 'nature'].every((k) => (d[k] ?? null) === (c[k] ?? null)); });

  const VUS = ['comptee', 'pas-comptee', 'pas-calculee'];
  /** choix enregistrés, un rang par groupe et par choix ; ce que le calcul a refusé, ou un état inconnu, va dans « À revoir » @param {any} vue */
  function choix(vue) {
    const m = new Map();
    for (const d of vue.decisions || []) {
      const revoir = !VUS.includes(d.etat), cle = JSON.stringify([d.groupe ? d.groupe.cle : d.id, d.groupe ? 1 : 0, d.choix, d.bien, d.nature, revoir ? d.code : '']);
      if (!m.has(cle)) m.set(cle, { cle, revoir, compter: d.choix === 'compter', nom: d.groupe ? nomTrie(d.groupe) : R.libelle(d), d, lignes: [] });
      m.get(cle).lignes.push(d);
    }
    const rangs = [...m.values()].map((x) => {
      const bien = vue.biens.find((b) => b.id === x.d.bien), nature = vue.natures.find((n) => n.id === x.d.nature);
      return { cle: x.cle, revoir: x.revoir, compter: x.compter, nom: x.nom, groupe: x.d.groupe ? x.d.groupe.cle : '', ids: x.lignes.map((d) => ({ id: d.id, le: d.le })), sous: [R.pl(x.lignes.length, 'paiement'), R.eur(total(x.lignes))].join(', '),
        detail: x.compter ? [bien ? bien.nom : x.d.bien, nature ? nature.lib : ''].filter(Boolean).join(', ') : '',
        note: x.revoir ? `Pas pris en compte : ${R.raison(x.d.code)}.` : x.lignes.some((d) => R.trouveDepuis(d)) ? 'Un justificatif possible a été trouvé depuis.' : '' };
    });
    return [['À revoir', (x) => x.revoir], ['Pas compté', (x) => !x.revoir && !x.compter], ['Compté, sans justificatif', (x) => !x.revoir && x.compter]].map(([titre, f]) => ({ titre, rangs: rangs.filter(/** @type {any} */ (f)) })).filter((s) => s.rangs.length);
  }
  /** état des comptes, vide s'ils sont à jour */
  const etat = (vue) => (vue.a_jour ? '' : ['appli-mise-a-jour', 'choix-a-calculer'].includes(vue.code) ? 'Les comptes seront refaits au prochain calcul.' : R.etat(vue.code));

  racine.Justificatifs = { LOT_MAX, lire, total, groupes, nomEnListe, nomTrie, aProuver, carteProuver, prouver, raison, compte, ordre, suivant, cocheesDavance, garder, cochees, questions, manque, pret, ligne, titreEcran, raisons, corpsChoix, corpsAnnuler, abouti, choix, etat };
})(typeof window !== 'undefined' ? window : globalThis);
