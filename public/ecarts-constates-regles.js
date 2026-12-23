// Écran « Écarts constatés » (lot EC-2 ; maquette validée le 23/12/2026) : règles pures, sans page ni réseau. La liste, les boutons
// permis et les choix viennent de /api/home?op=ecarts-constates (api/_compta_ecarts.js) ; ici, aucun calcul et jamais de total en euros :
// les écarts se recouvrent. Formats repris de public/sans-justificatif-regles.js, chargé avant. Cas : docs/lancements/LOT-EC-2.json.
(function (racine) {
  const { eur, pl, dateCourte } = racine.SansJustificatif;
  const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const texte = (x) => typeof x === 'string' && x.trim() !== '';
  const DITS = { valide: 'validé', 'pas-un-ecart': 'noté « pas un écart »' };

  /** réponse du serveur utilisable, ou null : jamais prise pour « aucun écart » @param {any} j */
  function lire(j) {
    const choixOk = (c) => objet(c) && Object.hasOwn(DITS, c.choix) && texte(c.le) && texte(c.empreinte);
    const ligneOk = (l) => objet(l) && texte(l.id) && texte(l.libelle) && texte(l.entite) && (l.montant === null || Number.isSafeInteger(l.montant)) && (l.effet_resultat === null || Number.isSafeInteger(l.effet_resultat));
    if (!objet(j) || !(j.code === null || texte(j.code)) || !Array.isArray(j.partis) || !j.partis.every((p) => choixOk(p) && texte(p.id) && objet(p.ligne))) return null;
    if (j.lignes === null) return j.code === null ? null : j;
    if (j.code !== null || !Array.isArray(j.lignes) || !Number.isSafeInteger(j.illisibles)) return null;
    return j.lignes.every((x) => objet(x) && ligneOk(x.ligne) && texte(x.empreinte) && Array.isArray(x.permis) && (x.choix === null || (choixOk(x.choix) && typeof x.choix.a_revoir === 'boolean'))) ? j : null;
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
  /** écarts à montrer un par un, sans ceux remis à plus tard pendant la visite @param {any} vue @param {Set<string>} passees @param {string} e */
  const file = (vue, passees, e) => lignesDe(vue, e).filter((x) => aChoisir(x) && !passees.has(x.ligne.id));
  /** choix rangé pour un écart, montré ou parti de la liste ; null = aucun */
  const choixDe = (vue, id) => { const x = (vue.lignes || []).find((y) => y.ligne.id === id); return (x && x.choix) || vue.partis.find((p) => p.id === id) || null; };

  // ——— une carte
  const annee = (l) => (l.annee ? `comptes ${l.annee}` : '');
  const montant = (l) => (Number.isSafeInteger(l.montant) ? eur(l.montant) : 'Non chiffré');
  const sous = (l) => [l.entite, l.bien, annee(l)].filter((x) => texte(x)).join(', ');
  const signe = (c) => `${c > 0 ? '+' : ''}${eur(c)}`;
  /** [intitulé, valeur] ; un effet absent se dit « non calculé », jamais 0 € */
  const rangs = (l) => [...(Number.isSafeInteger(l.declare) ? [['Déclaré', eur(l.declare)]] : []), ...(Number.isSafeInteger(l.sans_erreur) ? [['Après correction', eur(l.sans_erreur)]] : []),
    ['Effet sur le résultat, si c’était corrigé', Number.isSafeInteger(l.effet_resultat) ? signe(l.effet_resultat) : 'non calculé'], ['Effet sur l’impôt, en euros', texte(l.effet_impot) ? l.effet_impot : 'non calculé']];
  const savoir = (l) => [['Réserve', l.reserve], ['Ce qui manque', l.manque], ['Conséquence', l.consequence], ['Reste à faire', l.reste], [l.type === 'choix' ? 'Délai' : 'Délai de contrôle ou de réclamation', l.delai]].filter(([, t]) => texte(t));
  const titre = (l) => (l.type === 'choix' ? 'Un choix à connaître' : l.type === 'corrige' ? 'Déjà corrigé' : l.etat === 'sure' ? 'Un écart a été constaté' : 'Un écart est possible');
  const RISQUES = {
    aucun: '', rappel: 'En cas de contrôle, l’administration fiscale peut réclamer la différence, avec des intérêts de retard et parfois une majoration',
    amende: 'En cas de contrôle, une amende est possible.', cotisations: 'Des cotisations sociales peuvent être réclamées.', report: 'En cas de contrôle, le déficit ou l’amortissement gardé pour plus tard peut être réduit.'
  };
  /** taux lus par le serveur dans config/fiscalite.json ; absents : la phrase se dit sans chiffre */
  const taux = (m) => (objet(m) && texte(m.bonne_foi) && texte(m.deliberee) ? ` : ${m.bonne_foi} pour l’impôt sur le revenu, ou ${m.deliberee} et plus si elle la juge volontaire.` : ', plus forte si elle la juge volontaire.');
  /** ce que le choix change, et le risque ; un risque nouveau est toujours dit */
  function phrase(l, majorations) {
    if (l.type === 'corrige') return 'Une déclaration corrigée a déjà été envoyée. Votre choix n’y change rien.';
    return ['La déclaration n’est pas modifiée.', Object.hasOwn(RISQUES, l.risque) ? RISQUES[l.risque] + (l.risque === 'rappel' ? taux(majorations) : '') : 'Le risque est à vérifier.'].filter(Boolean).join(' ');
  }
  const mot = (l) => (l.type === 'choix' || l.type === 'corrige' ? 'Valider' : 'Valider malgré l’écart');
  const permis = (x, choix) => x.permis.includes(choix);
  const dejaDit = (x) => (x.choix && x.choix.a_revoir ? `Votre choix d’avant : ${DITS[x.choix.choix]}.` : '');

  // ——— envoi
  const vu = (c) => (c ? { choix: c.choix, le: c.le, empreinte: c.empreinte } : null);
  const corpsChoix = (x, choix) => ({ id: x.ligne.id, choix, empreinte: x.empreinte, vu: vu(x.choix) });
  const corpsAnnuler = (id, c) => ({ id, annuler: true, vu: vu(c) });
  /** la liste relue porte-t-elle ce qui a été envoyé ? Choix illisibles = on ne sait pas, jamais « annulé » */
  function porte(vue, corps) {
    if (vue.code === 'choix-illisibles') return false;
    const c = choixDe(vue, corps.id);
    return corps.annuler ? c === null : !!c && c.choix === corps.choix && c.empreinte === corps.empreinte;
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
    const nom = corps.annuler ? 'Annulation' : 'Enregistrement', e = corps.annuler ? 'e' : '';
    if (porte(vue, corps)) return { fait: true, titre: corps.annuler ? 'Annulation enregistrée' : 'Choix enregistré', texte: '' };
    if (vue.code !== 'choix-illisibles' && recu && recu.statut === 200) return { fait: false, titre: 'Le choix a changé depuis', texte: 'Il a été modifié ailleurs : voici l’état actuel.' };
    if (recu && recu.statut !== 200 && Object.hasOwn(REFUS, recu.code)) return { fait: false, titre: REFUS[recu.code][0], texte: REFUS[recu.code][1] };
    return { fait: false, titre: `${nom} non confirmé${e}`, texte: `${recu ? '' : `${corps.annuler ? 'Elle' : 'Il'} peut encore aboutir. `}${vue.code ? etat(vue.code) : 'Voici l’état actuel.'}` };
  }

  // ——— choix enregistrés
  const PARTIS = { retiree: 'cet écart n’est plus dans la liste', illisible: 'la ligne de cet écart est illisible' };
  /** @returns {{ titre: string, lignes: { id: string, nom: string, sous: string, reste: string, note: string }[] }[]} */
  function groupes(vue, aujourdhui) {
    const dire = (id, l, c, note) => ({ id, nom: texte(l.libelle) ? l.libelle : 'Écart sans libellé', sous: [montant(l), sous(l), `${DITS[c.choix]} le ${dateCourte(c.le, aujourdhui)}`].filter(Boolean).join(', '), reste: texte(l.reste) ? `Reste à faire : ${l.reste}` : '', note });
    const faits = (choix) => (vue.lignes || []).filter((x) => x.choix && !x.choix.a_revoir && x.choix.choix === choix).map((x) => dire(x.ligne.id, x.ligne, x.choix, ''));
    const revoir = [...(vue.lignes || []).filter((x) => x.choix && x.choix.a_revoir).map((x) => dire(x.ligne.id, x.ligne, x.choix, 'À revoir : cet écart a changé depuis votre choix.')),
      ...vue.partis.map((p) => dire(p.id, p.ligne, p, `À revoir : ${Object.hasOwn(PARTIS, p.etat) ? PARTIS[p.etat] : vue.code === 'liste-absente' ? 'la liste n’est pas encore chargée' : vue.code === 'liste-illisible' ? 'la liste est illisible' : 'à vérifier'}.`))];
    return [{ titre: 'Validés', lignes: faits('valide') }, { titre: 'Pas un écart', lignes: faits('pas-un-ecart') }, { titre: 'À revoir', lignes: revoir }].filter((g) => g.lignes.length);
  }
  const nombreChoix = (vue) => (vue.lignes || []).filter((x) => x.choix).length + vue.partis.length;

  /** écran de fin : « C'est terminé » seulement si rien ne reste, nulle part @param {any} vue @param {Set<string>} passees @param {string} e */
  function fin(vue, passees, e) {
    const ici = lignesDe(vue, e), tard = (vue.lignes || []).filter((x) => aChoisir(x) && passees.has(x.ligne.id)), tardIci = tard.filter((x) => ici.includes(x)).length, ailleurs = e ? lignesDe(vue, '').filter((x) => aChoisir(x) && !ici.includes(x)).length : 0;
    const changes = tard.filter((x) => ici.includes(x) && x.choix).length, neufs = tardIci - changes; // remis à plus tard : choix d'avant gardé, ou rien d'enregistré
    const faits = ici.filter((x) => !aChoisir(x)).length, partis = vue.partis.length, ill = vue.illisibles;
    const reste = tardIci || ill || partis;
    const t = !vue.lignes.length && !ill && !partis ? 'Aucun écart dans la liste' : reste ? 'Rien d’autre à choisir' : e && !ici.length ? 'Aucun écart pour cette entité' : ailleurs ? `Terminé pour ${e}` : 'C’est terminé';
    const textes = [faits ? `${faits} choix ${faits > 1 ? 'enregistrés' : 'enregistré'}.` : '', neufs ? `${pl(neufs, 'écart')} remis à plus tard : rien n’est enregistré pour ${neufs > 1 ? 'eux' : 'lui'}.` : '', ailleurs ? `Reste ${pl(ailleurs, 'écart')} à voir pour les autres entités.` : '', partis + changes ? `${partis + changes} choix à revoir dans « Choix enregistrés ».` : '',
      ill ? illisibles(vue) : '', faits ? 'Aucun chiffre n’est modifié : les cases concernées restent à prouver.' : ''].filter(Boolean);
    return { titre: t, textes, tard: tardIci, ailleurs };
  }
  const illisibles = (vue) => (vue.illisibles ? `${pl(vue.illisibles, 'ligne')} ${vue.illisibles > 1 ? 'illisibles ne peuvent' : 'illisible ne peut'} pas être ${vue.illisibles > 1 ? 'montrées' : 'montrée'}.` : '');

  /** onglet Papiers de l'entité de l'adresse ; sans entité : l'accueil de la compta */
  const retour = (voulue, an) => (/^[a-z0-9-]{1,40}$/i.test(voulue) ? `/compta?e=${voulue.toLowerCase()}&o=2${/^20\d\d$/.test(an) ? `&an=${an}` : ''}` : '/compta');

  racine.EcartsConstates = { lire, etat, entites, entite, lignesDe, file, choixDe, montant, sous, rangs, savoir, titre, phrase, mot, permis, dejaDit, corpsChoix, corpsAnnuler, porte, bilan, groupes, nombreChoix, fin, illisibles, retour };
})(typeof window !== 'undefined' ? window : globalThis);
