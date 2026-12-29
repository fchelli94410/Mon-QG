// Lot 9.1 (21/12/2026, étape 9, relecture de la méthode v3, M-C) : quel workflow GitHub de main peut appeler quelle op de
// /api/compta. Fonction PURE, testée sur la table complète (tests/compta-garde.test.js) ; api/compta.js l'appelle juste après
// vientDeGithub (api/_direct.js : signature, dépôt et ref main), avant tout accès à OneDrive, Outlook ou à la base.
// job_workflow_ref = « <propriétaire>/<dépôt>/.github/workflows/<fichier>@refs/heads/main », lu dans le jeton OIDC signé.
// Les gardes déjà écrites op par op dans api/compta.js restent en place (même règle, en double : la plus stricte gagne).
const robots = (/** @type {string} */ noms) => new RegExp(`/\\.github/workflows/compta-(${noms})\\.yml@refs/heads/main$`);
const TROIS = robots('intermediaires|journal|classement');
const CLASSEMENT = robots('classement');
const JOURNAL = robots('journal');
const JOURNAL_CLASSEMENT = robots('journal|classement');
const INTERMEDIAIRES = robots('intermediaires');
const GARDE = robots('garde');
const ARCHIVE = robots('archive');
const ACCES = robots('acces');
const NOTER = robots('noter');

/** op → workflows permis ; une op absente de la table est refusée */
export const ACCES_COMPTA = Object.freeze({
  // lot 9.1 : jusque-là ouvertes à tout workflow de main ; appelants (grep) : compta/preuves/charger.mjs et classement.mjs
  etat: TROIS, journal: TROIS, releves: TROIS, pdf: TROIS,
  lignes: TROIS, pieces: TROIS, piece: TROIS, piecesbiens: TROIS, piecebien: TROIS, empreintes: TROIS, fec: TROIS,
  fecfaits: TROIS, plateformefaits: TROIS, gerantfaits: TROIS, facturefaits: TROIS, relevefaits: TROIS,
  piecesentite: JOURNAL, journalentite: JOURNAL, liasseentite: JOURNAL, // lot C2-2b2 : cases de la liasse IS de l'appli
  // lot C1 (21/12/2026) : pièces et journal d'une entité, robot « Journal de banque »
  relevescabinet: JOURNAL, // lot FCI-78-br-releve-1 : relevés du compte de banque sans relevé lu, robot « Journal de banque »
  documentsfaits: JOURNAL, documents: JOURNAL, // lot FCI-31b-1 : relevés de factures d'une entité en faits (liste + rangement), robot « Journal de banque »
  avisfaits: JOURNAL, // action 39 (21/12/2026) : avis d'impôt de l'exercice en faits, robot « Journal de banque » (compta/preuves/avis.mjs)
  mailspieces: CLASSEMENT, mailpj: CLASSEMENT, basebanque: CLASSEMENT, piecesrobot: CLASSEMENT, liassejuge: CLASSEMENT,
  pagesvues: CLASSEMENT, // lot constat-pages-1 : pages vues à l'œil (api/_compta_pages_vues.js), lecture seule
  listesuivie: CLASSEMENT, // lot liste-suivie-1 : liste des papiers suivis refaite (api/_compta_liste_suivie.js), fichiers ajoutés, jamais retirés
  scansrobot: CLASSEMENT, // action 14 : scans lus par deux lecteurs (api/_compta_scans.js)
  cacherobot: CLASSEMENT, // lot « robot incrémental » : mémoire du robot « Classement » (api/_compta_cache_robot.js)
  recherchepapier: CLASSEMENT, // lot SJ-2b : résultat final de la recherche des papiers (api/_compta_recherche.js)
  rechercheimmo: CLASSEMENT, // lot recherche-immo-2 : papiers d'achat par bien (api/_compta_recherche.js › rangerRechercheImmo)
  nuitsfaits: INTERMEDIAIRES, paypalfaits: INTERMEDIAIRES,
  taxefaits: CLASSEMENT, // lot A-3a (21/12/2026) : jeu « taxe-tva » (taxe de séjour, TVA), robot « Classement » après basebanque
  recalculbase: CLASSEMENT, // lot recalcul-base (24/12/2026) : lignes déjà rangées reclassées, sans OneDrive (api/_compta_recalcul.js)
  facturesbase: CLASSEMENT, // lot booking-relecture-2 : factures relues depuis leur texte en base, sans OneDrive, avant taxefaits
  journallmnp: CLASSEMENT, // lot A77d : journal LMNP et comparaison au FEC du cabinet, après basebanque
  ouverturelmnp: CLASSEMENT, // étape 66 : ouverture LMNP de l'année suivante, après journallmnp
  formefec: JOURNAL_CLASSEMENT, // étape 71 : forme du FEC d'une société, après journalentite ; lot lmnp-fec-controle-2 : celle de la LMNP, robot « Classement » après journallmnp
  ouvertureentite: JOURNAL, // lot ouverture-entites-2026-1 : ouverture d'une société de l'année suivante, après piecesentite
  journalprovisoire: JOURNAL, // lot journal-provisoire-1 : journal d'un exercice en cours, rangé à part
  societebase: JOURNAL, // lot societes-base (24/12/2026) : jeux d'une société contrôlés, inventaire et classement refaits, sans OneDrive (api/_compta_societe_base.js)
  charger: JOURNAL,
  clejournal: JOURNAL, // lot memoire-journal-1 : clé du fichier que ce robot garde sur place (api/_compta_cle_journal.js)
  // lot 9.1 : garde compta (lecture seule, mesure) ; le garde n'ouvre aucune autre op
  gardecompta: GARDE,
  lecturecode: ACCES, // lot secours-lecture-2 : connexion en lecture de l'appli de secours (api/_ms_lecture.js) ; ce robot n'ouvre aucune autre op
  noterattente: NOTER, // lot noter-secours-1 : pièces déjà lues, rangées par ajout (api/_compta_noter_attente.js) ; ce robot n'ouvre aucune autre op
  archive: ARCHIVE // lot 74a-archive : copies de sécurité des pièces, robot « Archive des pièces » ; ce robot n'ouvre aucune autre op
});

/** @param {string | null} op @param {string} jobWorkflowRef @returns {boolean} */
export function opAutorisee(op, jobWorkflowRef) {
  if (!Object.hasOwn(ACCES_COMPTA, String(op))) return false;
  return ACCES_COMPTA[/** @type {keyof typeof ACCES_COMPTA} */ (String(op))].test(String(jobWorkflowRef || ''));
}
