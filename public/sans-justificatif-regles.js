// Écran « Justificatifs manquants » (lot SJ-3 ; maquette validée le 23/12/2026) : règles pures, sans page ni réseau.
// Rien de comptable n'est décidé ici : dépenses, refus, natures, logements et totaux viennent de /api/home?op=sans-justificatif
// (api/_compta_sans_justificatif.js). Un code inconnu se dit « à vérifier », jamais tel quel. Montants en centimes, dates AAAA-MM-JJ.
// Testées par tests/sans-justificatif-ecran.test.js. Cas : docs/lancements/LOT-SJ-3.json.
(function (racine) {
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const COURTS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const INCONNU = 'à vérifier';
  const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const eur = (c) => `${c < 0 ? '-' : ''}${String(Math.floor(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+$)/g, '\u202f')},${String(Math.abs(c) % 100).padStart(2, '0')}\u00a0€`;
  const jourDit = (j) => (j === 1 ? '1er' : String(j));
  const dateFr = (d) => { const [a, m, j] = String(d).split('-').map(Number); return MOIS[m - 1] ? `${jourDit(j)} ${MOIS[m - 1]} ${a}` : ''; };
  /** instant ISO → jour de Paris, sans l'année si c'est celle d'aujourd'hui */
  const dateCourte = (le, aujourdhui) => {
    if (typeof le !== 'string' || Number.isNaN(Date.parse(le))) return '';
    const [a, m, j] = new Date(le).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).split('-').map(Number);
    return `${jourDit(j)} ${COURTS[m - 1]}${String(aujourdhui).startsWith(`${a}-`) ? '' : ` ${a}`}`;
  };
  const pl = (n, m) => `${n} ${m.split(' ').map((x) => (n > 1 ? `${x}s` : x)).join(' ')}`;
  const libelle = (x) => (typeof x.libelle === 'string' && x.libelle.trim() ? x.libelle : 'Paiement sans libellé');

  /** pourquoi une dépense ne peut pas être validée, ou pourquoi un choix est refusé */
  const RAISONS = {
    'choix-de-l-utilisateur': 'un choix personnel passe avant', 'papier-retrouve': 'un justificatif a été trouvé', 'papier-possible': 'un justificatif possible est à relier', 'remboursement-possible': 'un remboursement du même montant existe',
    'recherche-a-refaire': 'la recherche du justificatif est à refaire', 'recherche-pas-faite': 'la recherche du justificatif n’est pas encore faite', 'date-achat-illisible': 'la date d’achat est illisible',
    'deja-mise-a-part': 'la dépense est déjà mise à part', 'double-possible': 'une autre recette du même montant existe', 'bien-inconnu': 'le logement n’a pas de compte de recettes connu',
    'autre-annee': 'la dépense est d’une autre année', 'annee-a-dire': 'l’année concernée n’est pas dite', 'libelle-absent': 'le libellé de la banque manque', 'ligne-inconnue': 'le paiement n’est plus dans la liste, ou s’y trouve deux fois',
    'ligne-changee': 'le paiement a changé dans la banque depuis le choix', 'sans-objet': 'la dépense est déjà classée autrement', recette: 'c’est une recette, pas une dépense',
    'logement-a-dire': 'le logement n’est pas reconnu dans les réglages', 'part-privee': 'le logement est en partie privé et la part privée n’est pas encore prouvée', 'nature-contraire': 'impôt, amende ou prêt : le justificatif est nécessaire',
    'beneficiaire-inconnu': 'la banque ne prouve pas qui est payé ni pour quoi : la facture ou le reçu est nécessaire', 'marchand-a-rembourse': 'ce marchand a fait un remboursement ensuite : la facture et l’avoir sont nécessaires',
    'livraison-inconnue': 'l’adresse de livraison n’est pas connue : la commande ou la facture est nécessaire',
    'deja-en-charge-possible': 'une charge du même montant est déjà comptée', 'a-immobiliser-possible': 'le montant est trop élevé pour cette nature : la facture est nécessaire', 'nature-sans-compte': 'la facture est nécessaire pour cette nature',
    'nature-refusee': 'cette nature n’est pas permise pour cette dépense', 'a-regarder': 'la recherche du justificatif a changé', 'choix-change': 'un autre choix est déjà enregistré pour cette dépense', 'groupe-change': 'la dépense a changé de groupe', 'demande-illisible': 'la demande est illisible', 'reglages-absents': 'les réglages comptables manquent'
  };
  const raison = (code) => (Object.hasOwn(RAISONS, code) ? RAISONS[code] : INCONNU);

  /** état des comptes : titre et phrase quand la liste ou les totaux ne peuvent pas être montrés */
  const ETATS = {
    'pas-calcule': 'Les comptes de cette année ne sont pas encore calculés.', 'a-recalculer': 'Les comptes ont changé, ils doivent être recalculés.', 'journal-en-erreur': 'Le calcul des comptes a échoué.',
    'reglages-absents': 'Les réglages comptables des dépenses sans justificatif manquent.', 'decisions-illisibles': 'Les choix enregistrés sont illisibles.',
    'appli-mise-a-jour': 'Totaux non affichés : l’application a été mise à jour, ils seront refaits au prochain calcul.',
    'choix-a-calculer': 'Totaux non affichés : ils seront refaits au prochain calcul.', 'totaux-non-surs': 'Totaux non affichés : d’autres points des comptes sont à régler d’abord.'
  };
  const etat = (code) => (Object.hasOwn(ETATS, code) ? ETATS[code] : 'Les comptes de cette année sont à vérifier.');

  /** réserves du journal qui laissent les totaux affichés ; « sans-justificatif » est la liste elle-même */
  const RESERVES = {
    'attente-non-soldee': 'des dépenses et des recettes attendent encore leur justificatif', 'virements-non-soldes': 'des virements internes sont sans leur autre moitié', 'carte-non-soldee': 'des achats par carte ne sont pas encore détaillés',
    'lignes-a-prouver': 'des lignes de banque sont encore à prouver', 'decisions-refusees': 'des choix sont à revoir', 'non-rattache-illisible': 'la liste des dépenses mises à part est illisible', 'papiers-lus-illisible': 'la liste des papiers lus est illisible', 'echeances-de-pret-incompletes': 'des échéances de prêt sont incomplètes', 'capital-restant-du-different': 'le capital restant dû d’un prêt diffère de la banque',
    'dettes-ou-creances-ouvertes': 'des dettes ou des créances sont encore ouvertes', 'achats-de-decembre-non-lus': 'les achats de décembre payés en janvier ne sont pas lus', 'operations-hors-comptes-suivis-non-lues': 'les opérations hors des comptes suivis ne sont pas lues', 'operations-hors-comptes-suivis-a-prouver': 'les opérations sur des comptes non suivis ne sont pas vues : à prouver', 'achats-de-decembre-a-prouver': 'des achats de carte de décembre débités en janvier sont à prouver', 'achats-de-decembre-a-ecrire': 'des achats de décembre ont leur facture : charge à payer au 31/12 à écrire', 'achats-de-decembre-carte-lus': 'les achats de carte de décembre débités en janvier sont lus', 'factures-de-l-exercice-a-ecrire': 'des factures de l\'exercice payées après le 31/12 n\'ont pas leur dette écrite', 'factures-de-l-exercice-a-prouver': 'des factures de l\'exercice sont à prouver : un papier manque', 'factures-de-l-exercice-lues': 'les factures de l\'exercice sont lues', 'factures-de-decembre-non-payees-non-lues': 'les factures de l\'exercice non payées dans l\'année ne sont pas encore cherchées',
    'validation-dans-un-autre-lot': 'les comptes ne sont pas encore validés', 'fec-precedent-absent': 'les comptes de l’année d’avant manquent', 'fec-precedent-illisible': 'les comptes de l’année d’avant sont illisibles', 'fin-annee-incomplete': 'les écritures de fin d’année sont incomplètes'
  };
  /** phrases des réserves, chacune une fois @param {any} l @returns {string[]} */
  const reserves = (l) => [...new Set((Array.isArray(l) ? l : []).filter((x) => x && x.code !== 'sans-justificatif').map((x) => (Object.hasOwn(RESERVES, x.code) ? RESERVES[x.code] : `un autre point est ${INCONNU}`)))];

  /** réponse du serveur utilisable, ou null : jamais prise pour « rien à valider » @param {any} j @param {number} an */
  function lire(j, an) {
    const listeOk = (l) => Array.isArray(l) && l.every((x) => objet(x) && typeof x.id === 'string' && x.id !== '');
    if (!objet(j) || j.an !== an || typeof j.a_jour !== 'boolean' || !(j.code === null || typeof j.code === 'string') || !(j.depenses === null || listeOk(j.depenses)) || !(j.decisions === null || listeOk(j.decisions)) || !listeOk(j.biens) || !listeOk(j.natures)) return null;
    if (j.depenses && !j.depenses.every((d) => Number.isSafeInteger(d.montant) && typeof d.date === 'string' && Array.isArray(d.natures) && objet(d.recherche))) return null;
    if (j.decisions && !j.decisions.every((d) => Number.isSafeInteger(d.montant))) return null;
    if (j.depenses === null && j.code === null) return null;
    return j;
  }

  /** groupe d'une dépense (lot SJ-5) : « valider » si rien n'interdit de la valider, sinon « autres » */
  const partie = (d) => (refusValider(d) ? 'autres' : 'valider');
  /** dépenses à montrer une par une, sans celles passées pendant la visite ; un groupe seul s'il est demandé @param {any} vue @param {Set<string>} passees @param {string} [groupe] */
  const file = (vue, passees, groupe) => (vue.depenses || []).filter((d) => d.code === null && !passees.has(d.id) && (!groupe || partie(d) === groupe));
  const aVerifier = (vue) => (vue.depenses || []).filter((d) => d.code !== null);

  /** papiers que le contrôle de l'année attend encore ; absents ou de forme inattendue = null, « pas encore contrôlés » (lot A58q) @param {any} vue @returns {{ papier: string, detail: string, pour: string }[] | null} */
  const papiers = (vue) => (Array.isArray(vue.papiers_attendus) && vue.papiers_attendus.every((x) => objet(x) && [x.papier, x.detail, x.pour].every((t) => typeof t === 'string' && t !== '')) ? vue.papiers_attendus : null);
  /** phrase de l'écran de fin, vide s'il n'y a rien à dire */
  const papiersDits = (vue) => { const l = papiers(vue); return l === null ? 'Papiers de l’année : pas encore contrôlés.' : l.length ? `${pl(l.length, 'papier attendu')}.` : ''; };

  const DOCUMENTS = { rien: 'rien', possible: 'un document possible', 'pas-tous-lus': 'pas tous lus', 'pas-faite': 'pas encore faite' };
  const MAILS = { rien: 'rien', 'montant-trouve': 'un mail au même montant', 'pas-finie': 'pas finie', 'pas-faite': 'pas encore faite' };
  /** ce que la recherche a donné : [intitulé, résultat] ; la date n'est écrite que si elle est connue */
  function recherche(d, aujourdhui) {
    const r = d.recherche, le = dateCourte(r.le, aujourdhui), dire = (mots, k) => { const t = Object.hasOwn(mots, k) ? mots[k] : INCONNU; return le && k !== 'pas-faite' ? `${t}, le ${le}` : t; };
    return [['Documents classés', dire(DOCUMENTS, r.documents)], ['Mails', dire(MAILS, r.mails)], ['Relevé de banque', 'paiement vu']];
  }
  const nomDuBien = (vue, id) => { const b = vue.biens.find((x) => x.id === id); return b ? b.nom : ''; };
  /** dates et logement sous le montant */
  function sous(vue, d) {
    const logement = nomDuBien(vue, d.logement_id) || (typeof d.bien === 'string' ? d.bien : '');
    return [d.date_achat && d.date_achat !== d.date ? `Achat du ${dateFr(d.date_achat)}, payé le ${dateFr(d.date)}` : `Payé le ${dateFr(d.date)}`, logement].filter(Boolean).join(', ');
  }
  /** « Valider » possible ? sinon la raison, en mots simples @returns {string | null} */
  const refusValider = (d) => (d.refus_compter ? raison(d.refus_compter) : d.recherche.mails === 'pas-faite' || d.recherche.documents === 'pas-faite' ? raison('recherche-pas-faite') : !d.natures.length ? raison('nature-refusee') : null);

  /** questions de l'écran 2 : celui de la ligne seul et choisi d'avance s'il est proposé ; ligne avec un logement non reconnu = aucun */
  function questions(vue, d) {
    const connu = vue.biens.filter((b) => b.id === d.logement_id), nomme = !!(d.bien || d.logement_id), biens = nomme ? connu : vue.biens;
    return { biens, choisi: nomme && connu.length ? connu[0].id : null, refus: biens.length ? null : nomme ? 'Logement non reconnu : la dépense ne peut pas être validée ici.' : 'Aucun logement proposé dans les réglages.',
      natures: vue.natures.filter((n) => d.natures.includes(n.id)) };
  }
  /** les trois réponses sont dites et permises @param {any} vue @param {any} d @param {{ bien: any, nature: any, annee: any }} s annee : 'ouverte', 'autre' ou null */
  const pret = (vue, d, s) => { const q = questions(vue, d); return !refusValider(d) && q.biens.some((b) => b.id === s.bien) && q.natures.some((n) => n.id === s.nature) && s.annee === 'ouverte'; };
  /** questions encore sans réponse, pour dire pourquoi le bouton est gris */
  const manque = (vue, d, s) => { const q = questions(vue, d); return [!q.refus && !q.biens.some((b) => b.id === s.bien) ? 'le logement' : '', q.natures.some((n) => n.id === s.nature) ? '' : 'la nature', s.annee ? '' : 'l’année'].filter(Boolean); };
  /** corps à envoyer ; vu = la recherche affichée, telle quelle */
  const corpsChoix = (an, d, s) => ({ an, ligne: d.id, ...(s ? { choix: 'compter', bien: s.bien, nature: s.nature, annee_charge: an } : { choix: 'ne-pas-compter' }), vu: { le: d.recherche.le ?? null, mails: d.recherche.mails, documents: d.recherche.documents } });
  const corpsAnnuler = (an, id) => ({ an, ligne: id, annuler: true });

  /** les chiffres de la liste, ou la phrase qui les remplace : jamais 0 € à la place d'un chiffre absent */
  function totaux(vue) {
    const c = vue.charges;
    if (!vue.a_jour) return { phrase: etat(vue.code) };
    if (!objet(c) || ![c.prouve, c.sans_justificatif, c.a_prouver].every(Number.isSafeInteger)) return { phrase: 'Totaux non affichés : ils sont à vérifier.' };
    return { phrase: null, nombre: (vue.decisions || []).filter((d) => d.etat === 'comptee').length, sans: c.sans_justificatif, prouve: c.prouve, deux: c.prouve + c.sans_justificatif, reste: c.a_prouver };
  }

  const possible = (r) => objet(r) && (r.mails === 'montant-trouve' || r.documents === 'possible');
  /** un justificatif possible est apparu depuis le choix */
  const trouveDepuis = (x) => possible(x.recherche_du_jour) && !possible(x.recherche);
  const GROUPES = [['comptee', 'Compté, sans justificatif'], ['pas-calculee', 'Pas encore calculé'], ['pas-comptee', 'Pas compté'], ['refusee', 'À revoir']];
  const connus = GROUPES.map(([k]) => k), groupeDe = (x) => (connus.includes(x.etat) ? x.etat : 'refusee');
  /** choix que le dernier calcul n'a pas suivis */
  const aRevoir = (vue) => (vue.decisions || []).filter((x) => groupeDe(x) === 'refusee');
  /** choix enregistrés par groupe ; un état inconnu va dans « À revoir » @returns {{ titre: string, lignes: { id: string, nom: string, montant: number, sous: string, note: string }[] }[]} */
  function groupes(vue, aujourdhui) {
    const l = (vue.decisions || []).map((x) => ({ x, k: groupeDe(x) }));
    return GROUPES.map(([k, titre]) => ({ titre, lignes: l.filter((y) => y.k === k).map(({ x }) => {
      const nature = vue.natures.find((n) => n.id === x.nature), le = dateCourte(x.le, aujourdhui), compte = x.choix === 'compter';
      const quoi = k === 'pas-calculee' || k === 'refusee' ? (compte ? 'à compter' : 'à ne pas compter') : '';
      return { id: x.id, nom: libelle(x), montant: Math.abs(x.montant), sous: [quoi, compte ? nomDuBien(vue, x.bien) || x.bien : '', nature ? nature.lib : '', le ? `${compte ? 'validé' : 'noté'} le ${le}` : ''].filter(Boolean).join(', '),
        note: k === 'refusee' ? `À revoir : ${raison(x.code)}.` : trouveDepuis(x) ? 'Un justificatif possible a été trouvé depuis.' : '' };
    }) })).filter((g) => g.lignes.length);
  }

  /** refus rendus par la route avant toute écriture : les seuls où « pas enregistré » est sûr */
  const AVANT_ECRITURE = ['sauvegarde', 'decisions-illisibles', 'occupe'];
  const CHANGEE = ['a-regarder', 'ligne-inconnue', 'choix-change', 'groupe-change'];
  /**
   * Ce que veut dire une réponse à un envoi. « ko » : le serveur dit que rien n'est enregistré ; « incertain » : on ne sait pas.
   * @param {number} statut 0 = pas de réponse @param {any} j corps lu, ou null
   * @returns {{ type: 'ok' | 'login' | 'refus' | 'ko' | 'incertain', login?: boolean, code?: string, titre?: string, texte?: string }}
   */
  function reponse(statut, j) {
    const code = objet(j) && typeof j.code === 'string' ? j.code : '';
    if (statut === 200 && objet(j) && j.ok === true) return { type: 'ok' };
    if (statut === 401) return { type: 'login', login: true, titre: 'Pas enregistré', texte: 'Reconnectez-vous à Mon QG, puis réessayez.' };
    if ((statut === 400 || statut === 409) && code) return { type: 'refus', code, ...(statut === 409 || CHANGEE.includes(code) ? { titre: 'La liste a changé', texte: statut === 409 ? etat(code) : 'Vérifiez la dépense avant de choisir de nouveau.' } : { titre: 'Choix refusé', texte: `Raison : ${raison(code)}.` }) };
    if ([423, 500, 503].includes(statut) && AVANT_ECRITURE.includes(code)) return { type: 'ko', titre: 'Pas enregistré', texte: typeof j.message === 'string' && j.message ? j.message : 'Réessayez.' };
    return { type: 'incertain', titre: 'Enregistrement non confirmé', texte: 'Le serveur n’a pas répondu clairement.' };
  }

  /** réponse arrivée alors qu'un autre essai du même envoi est resté sans réponse sûre : seul un « ok » lève le doute */
  const douter = (r) => (r.type === 'ok' ? r : { type: 'incertain', titre: 'Enregistrement non confirmé', texte: r.type === 'login' ? 'Reconnectez-vous à Mon QG, puis réessayez.' : 'L’envoi a peut-être été enregistré. « Fermer » montre l’état actuel.', ...(r.type === 'login' ? { login: true } : {}) });

  racine.SansJustificatif = { eur, dateFr, dateCourte, pl, libelle, raison, etat, reserves, lire, partie, file, aVerifier, papiers, papiersDits, recherche, sous, refusValider, questions, pret, manque, corpsChoix, corpsAnnuler, totaux, groupes, aRevoir, trouveDepuis, reponse, douter, RAISONS, ETATS, RESERVES };
})(typeof window !== 'undefined' ? window : globalThis);
