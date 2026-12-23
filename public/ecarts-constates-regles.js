// Écran « Écarts constatés » (lots EC-2 et EC-4 ; maquettes validées le 23/12/2026) : règles pures, sans page ni réseau. La liste, ce qui
// est prouvé, les boutons permis et les choix viennent de /api/home?op=ecarts-constates (api/_compta_ecarts.js). Les écarts se recouvrent :
// jamais de total entre groupes, et dans un groupe seulement si la liste dit que ses montants s'additionnent (somme).
// Formats repris de public/sans-justificatif-regles.js, chargé avant. Cas : docs/lancements/LOT-EC-2.json et LOT-EC-4.json.
(function (racine) {
  const { eur, pl, dateCourte } = racine.SansJustificatif;
  const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const texte = (x) => typeof x === 'string' && x.trim() !== '';
  const DITS = { valide: 'validé', 'pas-un-ecart': 'noté « pas un écart »' }, CLASSES = ['prouve', 'a-prouver', 'info'], LOT_MAX = 60;

  /** réponse du serveur utilisable, ou null : jamais prise pour « aucun écart » @param {any} j */
  function lire(j) {
    const choixOk = (c) => objet(c) && Object.hasOwn(DITS, c.choix) && texte(c.le) && texte(c.empreinte);
    const ligneOk = (l) => objet(l) && texte(l.id) && texte(l.libelle) && texte(l.entite) && (l.montant === null || Number.isSafeInteger(l.montant)) && (l.effet_resultat === null || Number.isSafeInteger(l.effet_resultat));
    if (!objet(j) || !(j.code === null || texte(j.code)) || !Array.isArray(j.partis) || !j.partis.every((p) => choixOk(p) && texte(p.id) && objet(p.ligne))) return null;
    if (j.lignes === null) return j.code === null ? null : j;
    if (j.code !== null || !Array.isArray(j.lignes) || !Number.isSafeInteger(j.illisibles)) return null;
    if (!Array.isArray(j.groupes) || !j.groupes.every((g) => objet(g) && texte(g.id) && texte(g.nom) && typeof g.somme === 'boolean')) return null;
    return j.lignes.every((x) => objet(x) && ligneOk(x.ligne) && texte(x.empreinte) && CLASSES.includes(x.classe) && texte(x.titre) && (x.groupe === null || texte(x.groupe)) && Array.isArray(x.permis) && (x.choix === null || (choixOk(x.choix) && typeof x.choix.a_revoir === 'boolean'))) ? j : null;
  }

  const LISTE = { 'liste-absente': 'La liste des écarts n’est pas encore chargée.', 'liste-illisible': 'La liste des écarts est illisible.', 'choix-illisibles': 'Les choix enregistrés sont illisibles : aucun nouveau choix n’est possible pour le moment.' };
  /** pourquoi la liste ne peut pas être montrée */
  const etat = (code) => (Object.hasOwn(LISTE, code) ? LISTE[code] : 'La liste des écarts est à vérifier.');

  // ——— entités : l'application écrit « lmnp », la liste « LMNP »
  const meme = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const entites = (vue) => [...new Set((vue.lignes || []).map((x) => x.ligne.entite))];
  /** entité de l'adresse, écrite comme dans la liste ; '' = toutes ; inconnue = gardée telle quelle, jamais « toutes » */
  const entite = (vue, voulue) => entites(vue).find((e) => meme(e, voulue)) || voulue || '';
  const lignesDe = (vue, e) => (vue.lignes || []).filter((x) => !e || meme(x.ligne.entite, e));

  const aChoisir = (x) => x.choix === null || x.choix.a_revoir;
  const parClasse = (vue, e, classe) => lignesDe(vue, e).filter((x) => x.classe === classe);
  /** groupes de l'entité pour une classe, dans l'ordre de la liste ; id '' = « Autres écarts » ; reste : fiches encore à choisir
   * @returns {{ id: string, nom: string, somme: boolean, fiches: any[], reste: any[] }[]} */
  function groupesDe(vue, e, classe) {
    const l = parClasse(vue, e, classe);
    return [...(vue.groupes || []), { id: '', nom: 'Autres écarts', somme: false }].map((g) => { const fiches = l.filter((x) => (x.groupe || '') === g.id); return { ...g, fiches, reste: fiches.filter(aChoisir) }; }).filter((g) => g.fiches.length);
  }
  /** premier groupe où il reste à choisir : celui demandé, sinon le suivant dans l'ordre ; null = retour à l'accueil */
  function groupeOuSuivant(vue, e, id, apres) {
    const l = groupesDe(vue, e, 'prouve'), i = l.findIndex((g) => g.id === id);
    return i < 0 ? null : l.slice(apres ? i + 1 : i).find((g) => g.reste.length) || null;
  }
  /** Coches : cochée d'avance seulement à la première lecture, dans un groupe nommé, sans choix à revoir. Ensuite l'utilisateur seul les change ;
   * une fiche arrivée ou changée pendant la visite est décochée. @param {Record<string, { empreinte: string, oui: boolean }> | null} avant null = première lecture */
  function coches(avant, vue) {
    const suite = avant ? { ...avant } : {};
    for (const x of vue.lignes || []) if (x.classe === 'prouve') {
      const a = avant && Object.hasOwn(avant, x.ligne.id) ? avant[x.ligne.id] : null, revoir = !!x.choix && x.choix.a_revoir;
      suite[x.ligne.id] = { empreinte: x.empreinte, revoir, oui: a ? a.oui && a.empreinte === x.empreinte && (a.revoir || !revoir) : !avant && !!x.groupe && !revoir };
    }
    return suite;
  }
  /** choix rangé pour un écart, montré ou parti de la liste ; null = aucun */
  const choixDe = (vue, id) => { const x = (vue.lignes || []).find((y) => y.ligne.id === id); return (x && x.choix) || vue.partis.find((p) => p.id === id) || null; };

  // ——— une carte
  const annee = (l) => (l.annee ? `comptes ${l.annee}` : '');
  const montant = (l) => (Number.isSafeInteger(l.montant) ? eur(l.montant) : 'Non chiffré');
  const sous = (l) => [l.entite, l.bien, annee(l)].filter((x) => texte(x)).join(', ');
  /** sous le nom d'une fiche : entité (si toutes sont montrées), logement, année */
  const sousFiche = (l, e) => [e ? '' : l.entite, l.bien, String(l.annee)].filter(texte).join(', ');
  /** somme des fiches, seulement si le groupe s'additionne et si toutes ont un montant ; sinon null, jamais un total partiel */
  const total = (g, fiches) => (g.somme && fiches.length && fiches.every((x) => Number.isSafeInteger(x.ligne.montant)) ? fiches.reduce((t, x) => t + x.ligne.montant, 0) : null);
  const impot = (fiches) => (fiches.length && fiches.every((x) => x.ligne.effet_impot === '0') ? 'impôt : 0 €' : 'impôt : voir chaque écart');
  const manque = (l) => `Il manque : ${texte(l.manque) ? l.manque : 'à préciser'}`;
  const signe = (c) => `${c > 0 ? '+' : ''}${eur(c)}`;
  /** [intitulé, valeur] ; un effet absent se dit « non calculé », jamais 0 € */
  const rangs = (l) => [...(Number.isSafeInteger(l.declare) ? [['Déclaré', eur(l.declare)]] : []), ...(Number.isSafeInteger(l.sans_erreur) ? [['Après correction', eur(l.sans_erreur)]] : []),
    ['Effet sur le résultat, si c’était corrigé', Number.isSafeInteger(l.effet_resultat) ? signe(l.effet_resultat) : 'non calculé'], ['Effet sur l’impôt, en euros', texte(l.effet_impot) ? l.effet_impot : 'non calculé']];
  const savoir = (l) => [['Réserve', l.reserve], ['Ce qui manque', l.manque], ['Conséquence', l.consequence], ['Reste à faire', l.reste], [l.type === 'choix' ? 'Délai' : 'Délai de contrôle ou de réclamation', l.delai]].filter(([, t]) => texte(t));
  const titre = (l) => (texte(l.retire) ? 'Retiré de la liste' : l.type === 'choix' ? 'Un choix à connaître' : l.type === 'corrige' ? 'Déjà corrigé' : l.etat === 'sure' ? 'Un écart a été constaté' : 'Un écart est possible');
  const RISQUES = {
    aucun: '', rappel: 'En cas de contrôle, l’administration fiscale peut réclamer la différence, avec des intérêts de retard et parfois une majoration',
    amende: 'En cas de contrôle, une amende est possible.', cotisations: 'Des cotisations sociales peuvent être réclamées.', report: 'En cas de contrôle, le déficit ou l’amortissement gardé pour plus tard peut être réduit.'
  };
  /** taux lus par le serveur dans config/fiscalite.json ; absents : la phrase se dit sans chiffre */
  const taux = (m) => (objet(m) && texte(m.bonne_foi) && texte(m.deliberee) ? ` : ${m.bonne_foi} pour l’impôt sur le revenu, ou ${m.deliberee} et plus si elle la juge volontaire.` : ', plus forte si elle la juge volontaire.');
  /** ce que le choix change, et le risque ; un risque nouveau est toujours dit */
  function phrase(l, majorations) {
    if (texte(l.retire)) return l.retire;
    if (l.type === 'corrige') return 'Une déclaration corrigée a déjà été envoyée.';
    return phrases([l], majorations);
  }
  const risque = (l, majorations) => (Object.hasOwn(RISQUES, l.risque) ? RISQUES[l.risque] + (l.risque === 'rappel' ? taux(majorations) : '') : 'Le risque est à vérifier.');
  /** une fois chaque risque différent des écarts choisis */
  const phrases = (lignes, majorations) => ['La déclaration n’est pas modifiée.', ...new Set(lignes.map((l) => risque(l, majorations)))].filter(Boolean).join(' ');
  const mot = (l) => (l.type === 'choix' || l.type === 'corrige' ? 'Valider' : 'Valider malgré l’écart');
  /** bouton d'un groupe : ce qui sera validé, et rien d'autre @param {any[]} oui fiches cochées @param {number} n fiches à choisir */
  function boutonGroupe(oui, n) {
    const k = oui.length, simple = oui.every((x) => mot(x.ligne) === 'Valider');
    if (!k) return { texte: 'Aucun écart coché', bloque: true };
    if (k > LOT_MAX) return { texte: `${LOT_MAX} écarts au plus à la fois`, bloque: true };
    return { texte: k < n ? `Valider ${pl(k, 'écart')} sur ${n}` : k === 1 ? mot(oui[0].ligne) : `Valider les ${k}${simple ? '' : ' malgré l’écart'}`, bloque: false };
  }
  const permis = (x, choix) => x.permis.includes(choix);
  const dejaDit = (x) => (x.choix && x.choix.a_revoir ? `Votre choix d’avant : ${DITS[x.choix.choix]}.` : '');

  // ——— envoi
  const vu = (c) => (c ? { choix: c.choix, le: c.le, empreinte: c.empreinte } : null);
  const corpsChoix = (x, choix) => ({ id: x.ligne.id, choix, empreinte: x.empreinte, vu: vu(x.choix) });
  const corpsAnnuler = (id, c) => ({ id, annuler: true, vu: vu(c) });
  /** toujours la même forme : les demandes d'un envoi, seul ou en groupe */
  const demandes = (corps) => corps.lot || [corps];
  const corpsGroupe = (l) => (l.length === 1 ? l[0] : { lot: l });
  /** fiches que cet envoi a lui-même écrites, d'après une réponse claire du serveur ; sinon aucune */
  const ecrites = (corps, recu) => (!recu || recu.statut !== 200 ? [] : corps.lot ? recu.ecrits : recu.deja ? [] : [corps.id]);
  /** la liste relue porte-t-elle tout ce qui a été envoyé ? Choix illisibles = on ne sait pas, jamais « annulé » */
  function porte(vue, corps) {
    if (vue.code === 'choix-illisibles') return false;
    return demandes(corps).every((d) => { const c = choixDe(vue, d.id); return d.annuler ? c === null : !!c && c.a_revoir === false && c.choix === d.choix && c.empreinte === d.empreinte; });
  }
  const REFUS = {
    'ligne-changee': ['Cet écart a changé', 'Il est montré tel qu’il est maintenant : choisissez de nouveau.'], 'ligne-retiree': ['Écart retiré', 'Il n’est plus dans la liste.'], 'choix-change': ['Le choix a changé depuis', 'Il a été modifié ailleurs : voici l’état actuel.'],
    'liste-absente': ['Pas enregistré', LISTE['liste-absente']], 'liste-illisible': ['Pas enregistré', LISTE['liste-illisible']], 'choix-refuse': ['Choix refusé', 'Ce choix n’est pas possible pour cet écart.'], 'demande-illisible': ['Choix refusé', 'La demande n’a pas été comprise.'],
    sauvegarde: ['Pas enregistré', 'La sauvegarde n’est pas à jour. Réessayez plus tard.'], occupe: ['Pas enregistré', 'Trop de demandes en même temps. Réessayez.'], 'choix-illisibles': ['Pas enregistré', LISTE['choix-illisibles']]
  };
  /**
   * Ce qui est dit après un envoi, la liste relue. Seuls les refus rendus avant toute écriture disent « pas enregistré ».
   * @param {any} vue liste relue @param {any} corps envoyé @param {{ statut: number, code: string } | null} recu null = aucune réponse claire : l'envoi peut encore aboutir
   * @returns {{ fait: boolean, titre: string, texte: string }}
   */
  function bilan(vue, corps, recu) {
    const non = !!demandes(corps)[0].annuler, nom = non ? 'Annulation' : 'Enregistrement', e = non ? 'e' : '', groupe = corps.lot ? ' Rien n’est enregistré pour ce groupe.' : '';
    if (porte(vue, corps)) return { fait: true, titre: non ? 'Annulation enregistrée' : 'Choix enregistré', texte: '' };
    if (vue.code !== 'choix-illisibles' && recu && recu.statut === 200) return { fait: false, titre: 'Le choix a changé depuis', texte: 'Il a été modifié ailleurs : voici l’état actuel.' };
    if (recu && recu.statut !== 200 && Object.hasOwn(REFUS, recu.code)) return { fait: false, titre: REFUS[recu.code][0], texte: REFUS[recu.code][1] + groupe };
    return { fait: false, titre: `${nom} non confirmé${e}`, texte: `${recu ? '' : `${non ? 'Elle' : 'Il'} peut encore aboutir. `}${vue.code ? etat(vue.code) : 'Voici l’état actuel.'}` };
  }

  // ——— choix enregistrés
  const PARTIS = { retiree: 'cet écart n’est plus dans la liste', illisible: 'la ligne de cet écart est illisible' };
  const pourquoi = (x) => (x.classe === 'info' ? 'cet écart est corrigé ou retiré, il ne se valide plus' : x.classe === 'a-prouver' ? 'cet écart reste à prouver' : 'cet écart a changé depuis votre choix');
  /** @returns {{ titre: string, lignes: { id: string, nom: string, sous: string, reste: string, note: string }[] }[]} */
  function groupes(vue, aujourdhui) {
    const dire = (id, l, c, note) => ({ id, nom: texte(l.libelle) ? l.libelle : 'Écart sans libellé', sous: [montant(l), sous(l), `${DITS[c.choix]} le ${dateCourte(c.le, aujourdhui)}`].filter(Boolean).join(', '), reste: texte(l.reste) ? `Reste à faire : ${l.reste}` : '', note });
    const faits = (choix) => (vue.lignes || []).filter((x) => x.choix && !x.choix.a_revoir && x.choix.choix === choix).map((x) => dire(x.ligne.id, x.ligne, x.choix, ''));
    const revoir = [...(vue.lignes || []).filter((x) => x.choix && x.choix.a_revoir).map((x) => dire(x.ligne.id, x.ligne, x.choix, `À revoir : ${pourquoi(x)}.`)),
      ...vue.partis.map((p) => dire(p.id, p.ligne, p, `À revoir : ${Object.hasOwn(PARTIS, p.etat) ? PARTIS[p.etat] : vue.code === 'liste-absente' ? 'la liste n’est pas encore chargée' : vue.code === 'liste-illisible' ? 'la liste est illisible' : 'à vérifier'}.`))];
    return [{ titre: 'Validés', lignes: faits('valide') }, { titre: 'Pas un écart', lignes: faits('pas-un-ecart') }, { titre: 'À revoir', lignes: revoir }].filter((g) => g.lignes.length);
  }
  const nombreChoix = (vue) => (vue.lignes || []).filter((x) => x.choix).length + vue.partis.length;

  /** accueil : ce qui se valide, ce qui manque, le reste ; « Tout est validé » seulement si rien ne reste, nulle part @param {any} vue @param {string} e */
  function accueil(vue, e) {
    const prouves = parClasse(vue, e, 'prouve'), groupes = groupesDe(vue, e, 'prouve').filter((g) => g.reste.length), reste = prouves.filter(aChoisir).length, manquants = groupesDe(vue, e, 'a-prouver'), infos = parClasse(vue, e, 'info').length;
    const ailleurs = e ? lignesDe(vue, '').filter((x) => x.classe === 'prouve' && aChoisir(x)).length - reste : 0, revoir = vue.partis.length + (vue.lignes || []).filter((x) => x.classe !== 'prouve' && x.choix).length, ici = lignesDe(vue, e).length;
    const ecartes = prouves.filter((x) => !aChoisir(x) && x.choix.choix !== 'valide').length;
    const t = !vue.lignes.length && !vue.illisibles && !vue.partis.length ? 'Aucun écart dans la liste' : e && !ici ? 'Aucun écart pour cette entité' : reste ? '' : !prouves.length ? 'Rien à valider pour le moment' : revoir || vue.illisibles ? 'Rien d’autre à valider' : ailleurs ? `Terminé pour ${e}` : ecartes ? 'Tout est choisi' : 'Tout est validé';
    const faits = prouves.length - reste;
    const textes = [t && faits ? `${faits} choix ${faits > 1 ? 'enregistrés' : 'enregistré'}. Aucun chiffre n’est modifié : les cases concernées restent à prouver.` : '', t && ailleurs ? `Reste ${pl(ailleurs, 'écart')} à valider pour les autres entités.` : '', revoir ? `${revoir} choix à revoir dans « Choix enregistrés ».` : '', illisibles(vue)].filter(Boolean);
    return { prouves: prouves.length, aProuver: manquants.reduce((n, g) => n + g.fiches.length, 0), infos, groupes, reste, faits, manquants: manquants.length, titre: t, textes, ailleurs: t ? ailleurs : 0 };
  }
  const illisibles = (vue) => (vue.illisibles ? `${pl(vue.illisibles, 'ligne')} ${vue.illisibles > 1 ? 'illisibles ne peuvent' : 'illisible ne peut'} pas être ${vue.illisibles > 1 ? 'montrées' : 'montrée'}.` : '');

  /** onglet Papiers de l'entité de l'adresse ; sans entité : l'accueil de la compta */
  const retour = (voulue, an) => (/^[a-z0-9-]{1,40}$/i.test(voulue) ? `/compta?e=${voulue.toLowerCase()}&o=2${/^20\d\d$/.test(an) ? `&an=${an}` : ''}` : '/compta');

  racine.EcartsConstates = { eur, lire, etat, entites, entite, lignesDe, aChoisir, groupesDe, groupeOuSuivant, coches, choixDe, montant, sous, sousFiche, total, impot, manque, rangs, savoir, titre, phrase, phrases, mot, boutonGroupe, permis, dejaDit, corpsChoix, corpsAnnuler, corpsGroupe, demandes, ecrites, porte, bilan, groupes, nombreChoix, accueil, illisibles, retour };
})(typeof window !== 'undefined' ? window : globalThis);
