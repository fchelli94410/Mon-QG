# Mon QG — Index des fichiers (complément de la cartographie)

À jour du 04/12/2026. `docs/CARTOGRAPHIE.md` décrit l'ensemble (couches, écrans, modules, outils Claude, robots) ; cet index dit **à quoi sert chaque fichier** qui n'y est pas cité par son nom. Ensemble, les deux documents couvrent **tous** les fichiers de `api/`, `public/`, `robots/`, `pc/`, `scripts/`, `outils/`, `config/` et `.github/workflows/`.

**Règle (C11 de `docs/REGLES.md`)** : tout fichier ajouté dans ces dossiers est écrit ici (ou dans la cartographie) dans le même changement, avec une ligne de rôle. `tests/cartographie.test.js` échoue sinon, et aussi si une ligne d'ici désigne un fichier qui n'existe plus.

## api/ — fonctions du serveur
| Fichier | Rôle |
|---|---|
| `api/_annee_close.js` | Année close (ex. 2025) : plus rien n'est demandé à Franck, les cases manquantes passent en « introuvable » grisée |
| `api/_autocontrole.js` | Autocontrôle LMNP : l'écran est-il cohérent avec lui-même (chaque « reçu » a sa preuve, zéro écart non expliqué) |
| `api/_controle_controle.js` | Contrôle du contrôle (V8, 06/12) : un tirage par mois (graine aléatoire gardée) de 10 informations « vérifiées », revérifiées par une seconde lecture du robot faite au moins 20 h après la 1re vérification (relevé brut « sites:releves »), sinon « contrôle impossible » ; écarts gardés ouverts d'un mois sur l'autre ; sites aux règles non relues depuis 12 mois ; restauration de sauvegarde récente ; trace qg_etat « controle-du-controle », une tâche par mois si pas bon (op garde quoi=controle-du-controle, robot de sauvegarde) |
| `api/_fiche_passage.js` | Fiches de passage par site (V7, 07/12) : ce que le robot de séance va chercher sur chaque site ouvert (documents manquants, non vérifiés ou non lus, période, module, prochain passage, mode de connexion ; jamais de mot de passe ni code, valeur piégée masquée), tirées de LA liste des documents attendus (`listeAttendue` de api/_sites.js), la même que l'onglet « Ce qu'on va chercher » et le contrôle quotidien ; Impôts gardés mais jamais visités, connexion via Google, Apple, Facebook, Microsoft ou FranceConnect = « à faire par Franck » (sans adresse), banques en lecture seule stricte ; site « non vérifié » jamais vert ; règle sûre du mode de connexion (`modeConnexion` : tiers reconnu sans majuscules, accents ni ponctuation ; mode non reconnu comme connexion propre, adresse non https = à faire par Franck, aussi à la saisie) ; années N-1 et N jusqu'à fin mai comme le contrôle ; résumé de la liste pour le contrôle quotidien (`resumeAttendus`, `attendusDuJour`) ; op `sites` vue `passage` (robot GitHub permis) |
| `api/_cle_pc.js` | Authentification du robot du PC vers l'API (V8, 07/12) pour la seule action « passage » des sites : signature Ed25519 (clé privée créée sur le PC, dans le coffre de Windows ; Vercel ne connaît que la clé publique `QG_PC_CLE`), heure à 5 min près et plus récente que le dernier envoi accepté (anti-rejeu, qg_etat « sites:pc-dernier »), empreinte comparée en temps constant ; refus par défaut, aucune lecture |
| `api/_formats.js` | Formats contrôlés (V8, 06/12) : SIRET, IBAN, e-mail, date, montant au centime ; hors format = refusé avec sa raison ; branché au registre LMNP, à noter_chiffre et à l'identifiant des sites |
| `api/_controles.js` | Contrôles comptables en centimes entiers, second regard indépendant du moteur, tolérance zéro ; même objet amorti deux fois (L9), même recette sur deux biens (L10), fonds de travaux en charge (L12) (06/12) |
| `api/_echanges.js` | Garde-fou des brouillons : derniers échanges avec le destinataire avant de proposer un mail |
| `api/_fec.js` | Lecteur de FEC (fichier des écritures comptables) avec contrôle de conformité ; à-nouveaux à part (05/12) |
| `api/_liasse_is.js` | Liasse des sociétés à l'IS (FCI, Chelsy) : cases 2033-A à D, F, G, 2065, 2065 bis et solde d'IS depuis le FEC ou les soldes du grand livre (05/12) |
| `api/_ecart_n1.js` | Contrôle d'écart N/N-1 (DC4, 06/12) : chaque poste comparé à l'an dernier (seuil unique config/commun.json › seuilsEcartN1, partagé avec la feuille), sans raison écrite (ecartsExpliques) = contrôle bloquant du compte de résultat, bilan et impôt « à vérifier » (FCI, Chelsy, LMNP) |
| `api/_ecritures.js` | Écritures en partie double de FCI et Chelsy passées par l'outil : affectation du résultat, à-nouveaux, opérations, FEC relu, liasse de l'année en cours (provisoire) (05/12, failles A01, A03) |
| `api/_home_ops.js` | Ops des robots GitHub sorties de `api/home.js` : fiches des pièces (`pieces`), empreintes de nuit (`empreintes`), pointage LMNP (`lmnp-pointage-sources`, `lmnp-pointage-depot`) ; jeton GitHub exigé (06/12) |
| `api/_conservation.js` | Conservation 10 ans et export (CON1, CON2) : empreinte SHA-256, taille et date de chaque pièce (registre dans `qg_etat`), échantillon de 50 recalculé chaque nuit (op `empreintes`, 40 s au plus, 15 Mo au plus ; altération ou pièce disparue = rouge, modification datée = visible), export CSV complet (écritures, pièces, décisions) relu sans aucun service (06/12) |
| `api/_export_pdf.js` | Export PDF lisible écrit à la main, sans librairie ni service (CON2, 06/12) : écritures du FEC avec totaux, pièces avec empreinte SHA-256 (ou « sans empreinte »), décisions ; codage WinAnsi (accents, €) ; relecture de la structure du PDF ; 07/12 : `pdfDepuisLignes` (lignes → PDF) partagé avec les récapitulatifs par année et société |
| `api/_export_mensuel.js` | Export mensuel (CON2, 06/12) : CSV + PDF déposés une fois par mois dans OneDrive « Exports Mon QG/AAAA-MM » par le robot de nuit (op `export-mensuel`), avec l'écriture OneDrive existante ; seul un FEC absent est un « manque », toute lecture en échec = ok faux (refait la nuit suivante) ; dossier relu (nom, taille) ; arrêt propre à 40 s ; mois noté fait seulement si tout est déposé et relu ; 07/12 : + un PDF récapitulatif par année et par société (`recap-<année>-<société>.pdf`), structure relue |
| `api/_export_tables.js` | Export complet de TOUTES les tables utiles (CON2, 07/12), lisible sans aucun service : un CSV par table (tâches, attentes, questions, dossiers, journal des changements, mails suivis, états, pièces, mémoire, discussions), chiffres connus, décisions de la base, CSV de la compta, PDF complet, un PDF récapitulatif par année et par société (lmnp, fci, chelsy, sci, perso), LISEZ-MOI « quoi est où » ; UTF-8 avec BOM, « ; », dates JJ/MM/AAAA heure de Paris, montants à virgule ; case > 32 000 caractères rangée dans `longs/` ; secrets masqués ; tout relu (lignes, cases, centimes, PDF, aucun secret) |
| `api/_societes_suivi.js` | Suivi des sociétés à l'IS (S3, S6, S7) : TVA de FCI = balance et Chelsy non assujettie, années d'origine des déficits et leurs FEC, dossier de dépôt au greffe et option de confidentialité (06/12) |
| `api/_fec_conformite.js` | Contrôle local de conformité d'un FEC, proche de Test Compta Demat (S1) : 18 colonnes dans l'ordre, séparateur, caractères lisibles (UTF-8, BOM admis), dates, montants, équilibre, numérotation continue, lettrage, nom <SIREN>FEC<date>.txt (nom du fichier téléchargé) ; tâche Test Compta Demat (06/12) |
| `api/_comptes_annuels.js` | Comptes annuels par société (S5) : bilan et compte de résultat tirés des écritures, projet de décision d'approbation et d'affectation (associé unique, AGO ou associés selon la config), affectation vide sans décision de Franck, dossier « prêt » au 15/06 (06/12) |
| `api/_tva_declarations.js` | Déclarations de TVA de FCI comparées aux lignes du FEC (S7) : 4457x net et 4452, 4456x, liquidations 44551 (écart « à vérifier ») au centime ; inconnu sans déclaration ; tâche SIE pour Chelsy (06/12) |
| `api/_societes_annuel.js` | Exercice d'une société pour l'écran « Déclaration » (S1, S5, S7) : FEC contrôlé (échec bloquant), comptes annuels, décision, TVA, tâches de Franck ; tâches fixes créées la nuit par le robot « papiers » (06/12) |
| `api/_releves.js` | Relevés du Crédit Agricole (comptes courants et comptes excédent de FCI et Chelsy) lus dans OneDrive, contrôlés au centime, enchaînés mois par mois et classés en écritures par règles (compte d'attente 471000 sinon) (05/12, failles A17, A18) |
| `api/_mails_envoyes.js` | Mails envoyés de l'année lus une fois (pages de 1 000, 15 s par page), gardés 10 min et partagés par les 4 sociétés pour savoir quel papier a déjà été demandé (06/12, lenteur de nuit) |
| `api/_foncier.js` | Déclaration des revenus fonciers 2044 : lignes par immeuble, résultat, répartition du déficit et cases 4BA à 4BD de la 2042 |
| `api/_dri3916.js` | Déclaration des revenus des indépendants (DSAE, DSEC, DSAA) et comptes à l'étranger à déclarer (3916, case 8UU), avec contrôle sur ce qui a été déposé |
| `api/_comparer_cases.js` | Cases de la déclaration d'une année sur l'autre : disparues (signalées sauf cause écrite), nouvelles, montants très différents ; déficits LMNP 5GA à 5GJ comparés par année d'origine (06/12) |
| `api/_avant_depot.js` | Contrôle avant dépôt : feu rouge, orange ou vert par déclaration du foyer, et changements depuis l'an dernier (faille A15) |
| `api/_copie_test.js` | Empreinte du registre LMNP (lignes, montants par onglet) ; écarts entre le vrai registre et la copie de test (faille A13) |
| `api/_calendrier.js` | Dates limites des déclarations (règle des liasses, jours fériés), échéances en retard ou proches à rappeler (faille A12) |
| `api/_agenda_collecte.js` | Agenda 1 (COL13, DC6) : date de passage de chaque case de collecte de config/lmnp.json et config/gestion.json (hors « unique ») = sortie du papier + délai de sa source (banque : lendemain du relevé ; Cleerz : du 8 au 10 ; facture : lendemain ; échéance), périodes et limites lues dans le moteur des cases (casesGestion), passages groupés par jour, séances groupées des sources à code jamais après la limite d'une case couverte, relevé annuel d'un robot pris après la fin de l'année (limite en janvier N + 1), passage après la limite ou échéance impossible = alerte, rattrapage selon les bilans des robots, une séance à code par mois (marge propre par document), case sans date = alerte ; prochain passage par site (COL14) ; robots du jour avec passage mensuel (config/lmnp.json › robots.passageMensuel) ; calculé à la volée (heure de Paris), op `sites` vue `agenda` |
| `api/_agenda_societes.js` | Agenda 2 (T12) : échéances de FCI et de Chelsy calculées depuis leur config (TVA selon la périodicité, alerte si inconnue ; acomptes d'IS seulement si l'IS de référence dépasse 3 000 €) |
| `api/_veille.js` | Règles fiscales à revérifier : sans source, contrôle de plus d'un an, année de revenus non confirmée (faille A10) ; suivi de la loi de finances en discussion (faille A11) |
| `api/_regime.js` | Réel simplifié ou non : le chiffre d'affaires reste-t-il sous le plafond (dépôt gratuit en ligne possible), s'en approche (80 %) ou le dépasse |
| `api/_liens.js` | Lien automatique fiche ↔ tâches ↔ relances ↔ mails ↔ journal (seuils 80 % / 50 %) |
| `api/_lmnp_liasse.js` | Déclaration LMNP : cases des 2033-A à D, 2031 et 2031 bis, état de suivi 39 C par bien, 2042 C PRO (écran « Déclaration ») |
| `api/_boites.js` | Boîtes mail lues par la collecte (COL15, 06/12) : état de chaque boîte (dernier passage réussi par dossier, plus de 48 h = panne, en attente du premier passage), cases en manque des sources d'une boîte non lue mises « à vérifier » (non vérifié), liste des trous, alertes de nuit (bloquante ou « en attente de Franck »), lecture filtrée des Indésirables |
| `api/_collecte_voyants.js` | Onglet « Collecte » de l'outil LMNP : voyant de chaque automatisme (passages GitHub) et bilan d'un site après un passage (sortis de `_lmnp.js` le 06/12) |
| `api/_lmnp_recoupements.js` | Recoupements de la liasse LMNP (06/12) : plaquette du cabinet par année (L2), composants = prix d'achat hors terrain (L7), quote-part de chaque ligne mixte au centime (L8), grand livre ↔ FEC compte par compte (L14) ; jamais vert sans donnée |
| `api/_lmnp_calculs.js` | Calculs purs du registre LMNP (centimes, amortissements, fiscalité au réel, déficits, état 39 C par bien, postes du bilan de fin d'année) |
| `api/_lmnp_dates.js` | Lecture des dates et périodes dans les noms de fichiers LMNP |
| `api/_lmnp_sources.js` | Sources du contrôle LMNP sans échec silencieux : base commune (non lue, correction ignorée, contrôle en échec) et JSON facultatifs (404 ≠ panne) → sourcesNonLues |
| `api/_moyen_paiement.js` | Moyen de paiement d'aujourd'hui de chaque abonnement ou paiement récurrent (COL17, 06/12) : table marchand → compte, carte ou PayPal du dernier paiement, société qui doit payer, fréquence (pointage de tous les comptes + PayPal perso) ; abonnement FCI payé hors moyen FCI = tâche « RIB à changer » dans la liste de Franck, fermée au premier paiement FCI ; table gardée la nuit et rendue par etat_gestion |
| `api/_papiers_demandes.js` | Demandes de papiers préparées seules (COL6, COL8, COL11, 06/12) : papier sans paiement en retard → brouillon de demande ou de relance {a, objet, corps} rangé dans Outlook (jamais envoyé, un par papier) ; 2072 des SCI : brouillon au gérant dès le 1er avril, alerte au 30 avril ; veille : fournisseur jamais vu en banque ou nouvel expéditeur avec pièce jointe → question « nouveau papier à suivre ? », question de janvier |
| `api/_boite_arrivee.js` | Boîte d’arrivée (COL4, 05/12) : la réponse de Franck sur un fichier « à classer » est retenue pour son fournisseur (`four|<bien>|<fournisseur>` dans les décisions) ; les suivants se rangent seuls si leur fiche donne la période ; âge de la boîte (> 7 jours, > 30 jours) |
| `api/_doublons.js` | Doublon reconnu par sa fiche (COL19, 06/12) : même entité, fournisseur, montant au centime, jour d’une vraie date des deux noms à 1 jour près (sinon même mois), jamais deux périodes différentes ; on garde la pièce qui remplit une case ; retirée du calcul seulement si même contenu (même empreinte OneDrive), sinon « doublon possible » (même n° de facture, mail + dépôt à la main ou sans signe), compté deux fois ; signalée (`doublons` de etat_lmnp et etat_gestion), jamais supprimée ni déplacée |
| `api/_nom_range.js` | Nom unique d’une pièce nouvelle (COL19, 06/12 ; robots des mails depuis le 07/12) : « AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité » (`nomRange`, entité en dernier, montant omis s’il est inconnu) et sa lecture (`lireNomRange`, anciens noms compris) ; sans import, chargé aussi par le robot du PC |
| `tests/noms-uniques.test.js` | Preuves COL19 (07/12) : les 4 noms des robots des mails par le nom unique, un test par ancien nom lu par tous les lecteurs (lireNom, dateDuNom, montantsDuNom, jourDuNom des doublons, pointage), date exacte gardée dans la fiche (`date_piece`) et lue d’abord par les doublons, règles du robot du PC « nom » ou « type » |
| `api/_boite_question.js` | Question « c'est quoi ? » de la boîte d’arrivée de FCI, Chelsy et perso (COL4, 06/12) : fichier à classer depuis plus de 7 jours = question Oui / Non posée la nuit (plusieurs fichiers seulement si même fournisseur, même type et fiche sûre, 5 au plus ; sinon une par fichier) ; la réponse (action `boite_quoi`) écrit la décision de chaque fichier, et la règle du fournisseur seulement pour une question homogène |
| `api/_rapprochement.js` | Règles uniques du rapprochement relevé ↔ pièce (V5, 06/12) : euros au centime (centimes entiers, tolérance 0), devise à ±3 % (COL21), tiers concordant (tiersConcorde), fenêtres de date par type de pièce (facture, loyer, prélèvement, « PAYEE », travaux, groupe), sommes exactes, registre « une pièce = une ligne » ; utilisées par rien en trop, débits des sociétés, pointage LMNP, notes de frais et versements LMNP |
| `api/_rien_en_trop.js` | « Rien en trop » (COL18, 06/12) : chaque facture rangée de l'année en cours (FCI, Chelsy, biens LMNP) a son paiement dans le pointage (débit, PayPal, note de frais : même montant ET même tiers, jamais un débit déjà décidé) ou une décision ; sinon question la nuit (« ancienne société, doublon, pas encore payée ? », ou « je l'ajoute à la note de frais ? » pour une facture société payée de ta poche) ; réponse (action `rien_en_trop`) gardée dans qg_etat |
| `api/_bilan_nuit.js` | Bilan de nuit (SUI2-SUI4, 05/12) : alertes bloquantes de la nuit, compteur des 30 nuits, classe H1 à H4 ou « défaut » de chaque demande, 3 feux de « terminé » en haut de « Mes comptes » |
| `api/_controle_quotidien.js` | Contrôle quotidien sans connexion aux sites (V4, 06/12) : registre LMNP ↔ pointage bancaire ↔ pièces rangées, un résumé par jour classé par gravité, jour sans rapport = alerte, témoin qui échoue si le contrôle ne tourne pas ; documents attendus par site lus dans LA liste de V7 (jamais « 100 % » si elle n'est pas verte, non lue = contrôle impossible) ; lancé par le bilan de nuit |
| `api/_banque_juge.js` | La banque juge (COL5, 05/12) : chaque débit pointé a un statut (justifié, décidé, sans facture, à justifier) ; « à justifier » de plus de 45 jours ou statut inconnu = bloquant |
| `api/_gestion_debits.js` | Morceaux des débits des sociétés sortis de `api/_gestion.js` (07/12) : relevé de décembre de l'année d'avant (récurrence décembre → janvier, COL20), lecture des contrôles des factures pour le pointage, fichiers disparus et rappel de la moyenne BCE pour etat_gestion (COL21) |
| `api/_banque_societe.js` | La banque juge les débits de FCI et Chelsy (COL5, 05/12) : papier par montant ou fournisseur dans le nom, règle « sans facture » du relevé (piece: false), décision « banque » écrite ; sinon « à justifier » ; 07/12 (COL21) : facture en devise rapprochée d'un seul débit à ±3 % au taux de l'année, libellé du bon service pour les marques à plusieurs services (plusieurs = question, aucun = manque ; taux estimé = statut « à confirmer (taux estimé) », jamais justifié), avant le pointage par le nom, copies .msg mises de côté (`facturesDevise`) ; 2e relecture : pièce en devise ou « pas une facture » jamais justificatif par son nom, papier pris par le nom sans contrôle lu = « à vérifier (contrôle non lu) », débit déjà couvert = « déjà couvert » avec la raison, facture fermée par décision « devise » + id du fichier, taux inconnu dit |
| `api/_banque_perso.js` | Banque perso, fin de COL5 (06/12) : relevé PayPal perso de l'année lu, sinon « relevé PayPal à fournir » (panne = « non vérifié ») ; ligne « banque » de la feuille de contrôle perso (débits jugés, à justifier > 45 jours, PayPal, comptes non repris LCL et bunq) |
| `api/_paypal.js` | PayPal perso jugé dépense par dépense (06/12, COL5) : lecture de l'export CSV d'activité au format réel, dépenses (financement, conversion, retrait ignorés ; USD en euros ; remboursement qui annule), jugement avec les décisions du pointage (clé PayPal ou débit bancaire qui a payé PayPal), règles « sans facture », à justifier > 45 jours, dons signalés |
| `api/_banque_entrees.js` | La banque juge aussi les entrées d'argent de FCI et Chelsy (COL12, 06/12) : crédit reconnu (règle du relevé ou famille connue : coupons, dividendes, loyers, remboursements, intérêts) = classé ; inconnu = question obligatoire (decider_gestion) ; mois couvert sans entrée = sans objet |
| `api/_case_generique.js` | Case générique FCI « Factures et justificatifs du mois » (COL20, 06/12) : jamais verte seule, jugée sur les débits du mois (à justifier = rouge, mois non couvert = à vérifier) ; débit qui revient 2 mois de suite sans case = question « nouveau papier à suivre ? » |
| `api/_lmnp_decisions.js` | Écritures LMNP de Franck (V6, 06/12, sorties de api/_lmnp.js) : décision sur un débit du pointage, réponse sur un document ou un fichier, dépense ajoutée et report mis à jour au registre ; porte d'écriture, file d'attente par fichier, nouvelle version si l'année est validée ; relecture des cellules du registre pour la réconciliation de nuit |
| `api/_lmnp_entrees.js` | La banque LMNP juge aussi les entrées d'argent (COL12, 06/12) : recette de l'onglet Recettes (même montant à ±3 jours) ou versement d'une plateforme rapproché = classée ; virement entre tes comptes classé ; inconnue = question « c'est quoi ? » (decider_lmnp, libellé gardé) |
| `api/_historique_versements.js` | Historique annuel des versements d'une plateforme relu (COL12, 07/12) : texte du PDF, CSV ou tableur → versements (date, montant) et total ; montant strict seul (milliers par 3, virgule + 2 décimales ou € attaché), date ou montant à deviner, plusieurs montants sur une ligne, montant orphelin, total annoncé différent = « non lu » ; listes blanches des signes, des mots d'une ligne de versement et des statuts (4e relecture) ; fichier texte (PDF) lu seulement si la somme des versements égale au centime le total annoncé ou chaque total du mois, sinon « non lu, range le CSV » ; CSV dont une ligne n'a pas le nombre de cellules de l'en-tête = non lu (5e relecture) ; montant à milliers par espace toujours ambigu en PDF, date seule rattachée seulement si la mise en page le prouve, « Total <autre bien> » = non lu, CSV : échec / attente = ligne ignorée avec mention (6e relecture) ; Description CSV toujours lue en liste blanche, PDF ≥ 1 000 sans point des milliers = non lu (7e relecture) ; pairesSures : appariement sans départage, filtre facultatif pour un appariement unique sur tous les historiques |
| `api/_facturx.js` | Factures électroniques reçues (COL10, 06/12) : lit le XML d'un PDF Factur-X, d'un UBL ou d'un CII (fournisseur, n°, date, HT, TVA, TTC, SIREN), sans plateforme ni abonnement ; le fichier d'origine n'est jamais modifié |
| `api/_facture_controle.js` | Contrôles d'une facture de société (COL21, 06/12) : nom du client (Altedis ou autre = « à refaire au nom de FCI » ; illisible = « client non lu »), devise et rapprochement du débit en euros à 3 % près (taux `tauxInfo` : moyenne BCE d'une année finie, sinon estimé ; branché dans le pointage des sociétés le 07/12), fichier disparu (`facturesDisparues` : introuvable par identifiant et par nom dans tous les dossiers lus et la recherche partout, jugé seulement si tout est lu ; `marquerDisparus`), fournisseur hors UE sans TVA = « TVA autoliquidée à vérifier » ; listes dans config/factures.json ; lancé par le robot des pièces à chaque lecture, pièces déjà lues relues sans IA (op `pieces-controle`, job « controle » de pieces.yml), montré par etat_gestion |
| `api/_cloture.js` | Verrou des écritures, option B (S2, 05/12) : à la signature d’un exercice passé, instantané déposé dans OneDrive sans écraser et empreinte gardée ; recalculé chaque nuit, un centime de différence = alerte bloquante |
| `api/_controles_compta.js` | Contrôles bloquants des déclarations (lot 2, 05/12) : terrain amorti, amortissement qui crée un déficit, composants ≠ prix hors terrain, 2042 C PRO ≠ 2031, compte du 3916 disparu ; seuils LMP 23 000 € / autres revenus et 100-120 nuits (L13, 06/12) |
| `api/_locataires.js` | Quarantaine locataires (SEC2, 05/12) : pièce d’identité, dossier de location, garant, avis d’impôt dans 11.LMNP… jamais lus ni envoyés à l’IA (règles dans config/lmnp.json « locataires ») |
| `api/_porte.js` | Porte d’écriture compta (SEC1, 05/12) : toute écriture compta refusée (423) si la dernière sauvegarde vérifiée a plus de 26 h ; V6 (06/12) : période validée (feuille signée) = motif écrit obligatoire, chaque modification gardée en nouvelle version confirmée après l'écriture (qg_etat versions:<décl>:<an>), alerte unique quand un robot de nuit touche une année signée (réponses de Franck ajoutées à la tâche) ; réconciliation de nuit des versions (fichiers de décisions et registre), tâche unique par clé changée hors Mon QG ; lot de l'écran Gestion vérifié avant écriture (verifierLotGestion) |
| `api/_registre39c.js` | Registre 39 C par bien (L5, 05/12) : H de chaque bien gardé à la signature LMNP, devient B l’an prochain ; date de mise en location ; stock = total de l’état 39 C ; cumul des amortissements réellement déduits par bien (L6, 06/12) |
| `api/_suivi_deduits.js` | Suivi à part des amortissements LMNP (L6, 07/12) : par bien et par année, en centimes, calculé / déduit / ARD (39 C) ; « vérifié » seulement sur liasse déposée (config/lmnp.json › preuvesDepot), année absente = manquante ; minoration du prix d'acquisition à la vente (art. 150 VB III, loi de finances 2025) chiffrée seulement si tout est vérifié |
| `api/_regles_gel.js` | Règles par année et gel (R1, R2, 05/12) : règles d’une année = celles qui la couvrent ; empreinte gelée dans config/fiscalite.json › gels ; règle gelée modifiée = test rouge et alerte bloquante |
| `api/_signature.js` | « Je signe » (FCR3, 05/12) : feuille recalculée côté serveur, refus si rouge ou sans sauvegarde, signature et version gardées, ligne H4 au journal ; feuille perso |
| `api/_ops_compta.js` | Opérations écran compta sorties de home.js (05/12) : feux, feuille, signer ; 06/12 : suivi (tableau d'avancement), saisie relue (FC3), déficits préremplis (P7), archives (P9), plan B (FC4) |
| `api/_declaration_controles.js` | Après la saisie sur impots.gouv (06/12) : déficits LMNP 5GA à 5GJ comparés au registre (P7), montants relus ou lus dans le PDF comparés case par case à la feuille (FC3) ; clés de case normalisées (« 2042 C PRO 5GF » = « 5GF ») ; cases non gérées (5OA, 5PA, 5OY, 5PY, micro-BIC) montrées « à vérifier » |
| `api/_saisie_relue.js` | Montants relus sur impots.gouv (06/12, FC3 et P7) : corps de op=saisie contrôlé (50 Ko au plus, objets simples de nombres), saisie manuelle et lecture du PDF gardées côte à côte (la manuelle passe avant), cases utilisées par P7 (« rien de relu » sinon) |
| `api/_declaration_archives.js` | PDF de la déclaration et de l'avis d'impôt de chaque année cherchés dans OneDrive (31 - Impôts), manque signalé (P9, 06/12) |
| `api/_plan_b.js` | Plan B d'une déclaration (FC4, 06/12) : mode d'emploi manuel + cases, montants, pièces, totaux en un fichier Markdown qui suffit sans Mon QG |
| `api/_etat.js` | Lecture de l'état du serveur dans sa vraie forme (06/12) : etatLire rend {} pour une clé absente et un objet pour une liste ; listeEtat, listeDe, valeurEtat rendent la liste ou null |
| `api/_suivi.js` | Tableau d'avancement (SUI1, 06/12) d'une année d'imposition en paramètre : étapes, exigences Code / Réel, échéances, lois, préalables, tous calculés |
| `api/_suivi_lire.js` | Tableau d'avancement : lit la matrice des exigences, les 10 étapes de la méthode et le registre des décisions (étape fermée = validée) |
| `api/_suivi_reel.js` | Tableau d'avancement : état Réel d'une exigence mesuré sur les vraies données (sauvegarde, compteur des nuits, Ligne d'arrivée, signatures, gel, loi de finances…), sinon « non mesuré » |
| `api/_secret.js` | Secret écrit dans un texte ou un objet, règle unique (SEC3, V3, 06/12 ; CON2, 07/12) : `contientSecret` / `secretDans` / `masquerTexte` (mot de passe, code, n° de carte, cvv ; jetons et clés à leur forme : JWT même coupé, sk-, AIza, sb_secret_, jetons Microsoft, Bearer, champ secret écrit en JSON, paramètre secret d'une adresse, code d'OAuth) pour la fiche des sites, les notes de mémoire et l'export ; `nomSecret` (nom de champ entier), `sansSecrets`, `masquerObjet` (sauvegarde, export complet) ; `secretsRestants` (relecture : règles bloquantes + recherche large de longues chaînes qui signale sans bloquer) ; message de refus fixe qui ne recopie jamais la valeur ; aucune variable d'environnement lue |
| `api/_sites.js` | Tableau des sites (COL14, V7, 06/12) : une ligne par site, 7 colonnes (Site, adresse de connexion, identifiant, mode, module, source de paiement, Description de Franck), aucun mot de passe ; statuts posés par le code ; onglet « Ce qu'on va chercher » branché sur les cases de collecte ; extraction Word (.docx écrit à la main) ; `listeAttendue` : LA liste des documents attendus par site (onglet, contrôle quotidien, fiches de passage) ; op `sites` |
| `api/_verite.js` | Règle de vérité (V1, V2, 06-07/12) : enregistrement valeur + source + date + méthode (note libre jamais preuve), refus de tout statut saisi à la main, code de contrôle fixe statutDeControle (7 statuts, seul « vérifié » vert, source en panne = « contrôle impossible »), alerte au-delà de 7 jours ; pièces lues gardées une clé par pièce (noms, vrai texte, montants du texte et libellé qui précède chacun : preuve seulement à côté du code de la case ou du libellé) ; règles des chiffres notés (prouvé, à faire voir, à relire) ; file d'attente commune enFile |
| `api/_chiffres_connus.js` | Chiffres connus du pointage (sortis de api/_gestion.js le 07/12) : valeur connue d'une case (perso.json et noter_chiffre), conflit perso.json / pièce, écriture d'un chiffre noté sans écraser une valeur prouvée, avis d'impôt à relire |
| `api/_trancher.js` | V1, 8e relecture (07/12) : seul le clic de Franck dans l'appli lève un conflit entre pièces prouvées (route /api/home?op=trancher : GET liste, POST choix avec la session connectée) ; historique qui, quand, valeur ; hors de portée des outils MCP |
| `api/_feuille.js` | Feuille de contrôle (FC1, FC2, 05/12) : une ligne par case dans l’ordre de config/efi.json, pièce source, contrôles, empreinte, signature refusée ou annulée |
| `api/_pieces.js` | Fiche d’identité de chaque fichier suivi (table `qg_pieces`) : lue dans le contenu (texte du PDF / OCR puis Gemini), une fois par fichier ; le moteur des cases la prend si elle est sûre, sinon le nom ; base en panne = orange (05/12, plan collecte sans trou) |
| `api/_pieces_taux.js` | Taux de fichiers lisibles avec fiche d’identité, pour les 4 outils (COL2, 06/12) : mesuré chaque nuit (op `pieces-taux`), gardé dans `qg_etat`, montré par etat_lmnp et etat_gestion ; sous 100 % = alerte avec la liste ; scans illisibles comptés à part avec leur raison, quarantaine = sans fiche ; jusqu’au 30/06, l’année précédente aussi |
| `api/_mailtache.js` | Un mail devient une tâche (drapeau + catégorie) ; cocher la tâche règle le mail |
| `api/_memoire_onedrive.js` | Synchro OneDrive de la mémoire et file des lignes refusées (sorti de `_souvenirs.js` le 04/12) |
| `api/_tri_pieces.js` | Étape « pièces jointes » du tri des mails (sortie de `_tri.js` le 06/12) : collecte LMNP et FCI, Indésirables lus en même temps qu'« Immobilier », passage de la boîte noté après succès (COL15), adresse de rangement |
| `api/_tri_collecte.js` | Tri des mails : clé de collecte, mails retenus tant que leurs pièces jointes ne sont pas rangées, résumé de la collecte (sorti de `_tri.js` le 04/12) |
| `api/_outlookpc.js` | Ouvre un mail dans Outlook classique du PC (conversion de l'identifiant Graph en EntryID) |
| `api/_proposer.js` | Bouton « Ajouter » : Gemini propose une fiche rangée à partir d'une phrase dite ou écrite |
| `api/_ranger.js` | Rangement automatique des tâches du jour (case 1–4 et domaine) par Gemini |
| `api/_rappels.js` | Rappels des tâches à heure fixe : double dans le calendrier Outlook, rappel 15 min avant |
| `api/_rdvmail.js` | Un mail qui prend, déplace ou annule un rendez-vous va seul dans l'agenda Outlook |
| `api/_reglees.js` | Registre des points réglés : un point réglé ne ressort plus (empreinte bien + document + période + code + montant) |
| `api/_reglees_ecrire.js` | Écriture du registre « Points réglés.json » dans OneDrive (outil `point_regle`), ajout seulement |
| `api/_relances.js` | Base Notion « Relances » (ancien système) : relances en cours, jamais de suppression |
| `api/_scans.js` | Texte des scans du portable déposé dans la mémoire de Mon QG |
| `api/_schema.js` | Schéma attendu de la base, comparé chaque nuit à la vraie base |
| `api/_titres.js` | Titres trop longs ou confus résumés en 60 caractères (Gemini), texte d'origine gardé |
| `api/batch.js` | POST : plusieurs modifications d'un coup (nouvel ordre d'une liste) |
| `api/event.js` | POST : crée un rendez-vous dans l'agenda Outlook |
| `api/item.js` | PATCH : modifie une fiche (aucune suppression, « archiver » seulement) |
| `api/items.js` | GET / POST : liste des fiches de la base et création |
| `api/journal.js` | PATCH / GET : statut d'une ligne du Journal Mon QG, brouillon de réponse |
| `api/login.js` | Connexion à l'appli (mot de passe, cookie 1 an), déconnexion |
| `api/relance.js` | PATCH : action sur une attente (relancé, répondu) depuis l'accueil |
| `api/auth/callback.js` | Retour de Microsoft après la connexion Outlook (codes rangés en cookies protégés) |
| `api/auth/login.js` | Adresse de connexion Microsoft, déconnexion Outlook de l'appareil |

## api/_coeur/ — le cœur (Supabase)
| Fichier | Rôle |
|---|---|
| `api/_coeur/api.js` | Ce que l'écran « Ma journée » lit et écrit (route `/api/home?op=coeur`), toujours par le point d'écriture unique |
| `api/_coeur/base.js` | Accès unique à la base ; index unique = anti-doublon physique |
| `api/_coeur/brief.js` | Brief du matin fabriqué par Mon QG à partir du cœur et de l'agenda (8 lignes, sans IA) |
| `api/_coeur/brouillons.js` | Lien brouillon préparé par Claude ↔ tâche, réglée quand le brouillon part |
| `api/_coeur/dates.js` | Dates à l'heure de Paris, jours ouvrés avec jours fériés (`joursOuvres`, REL5), lecture rapide des phrases courtes dites à l'oral (sans IA) |
| `api/_coeur/juge.js` | Doublons : l'IA juge chaque ressemblance, seuil de certitude 90 % |
| `api/_coeur/lecteur.js` | Avant de fermer une attente, l'IA lit la réponse (vraie réponse ou simple accusé) |
| `api/_coeur/notion.js` | Lecture complète des bases Notion pour le transfert |
| `api/_coeur/oral.js` | Comprendre une phrase dite ou écrite : règles d'abord, un seul appel IA ensuite |
| `api/_coeur/petits.js` | Les petits dossiers « · » deviennent une tâche ou une attente |
| `api/_coeur/pont.js` | Pont entre les outils de Claude et le cœur (anti-doublon avant d'écrire) |
| `api/_coeur/relanceBrouillon.js` | Bouton « Préparer la relance » : brouillon Outlook Century Gothic 12, jamais envoyé |
| `api/_coeur/revue.js` | Revue du dimanche soir : questions qui améliorent Mon QG |
| `api/_coeur/robots.js` | Les robots du tri des mails passent par le cœur : rendez-vous = question Oui/Non, relance fermée seulement si la réponse est certaine |
| `api/_coeur/siri.js` | Clé du raccourci Siri, tirée du mot de passe de l'appli |
| `api/_coeur/sites.js` | Réponses déposées sur un site (impots.gouv, Ameli…) : tâche « aller voir », jamais en double |
| `api/_coeur/texte.js` | Reconnaître la même chose formulée autrement (empreinte de mots, similarité) |
| `api/_coeur/transfert.js` | Transfert unique des fiches Notion vers le cœur, relançable sans risque |

## public/ — écrans
| Fichier | Rôle |
|---|---|
| `public/depenses.js` | Onglet « Dépenses du mois » de FCI et Chelsy (écarts à régler, notes de frais) |
| `public/liasse-is.js` | Onglet « Déclaration » de FCI et Chelsy : chaque case de la liasse à recopier sur impots.gouv (05/12) |
| `public/suivi.html` | Page « Tableau d’avancement » (`/suivi`, SUI1, 06/12), ouverte depuis « Mes comptes » |
| `public/suivi.js` | Écran du tableau d'avancement : montre les nombres calculés par le serveur (op suivi), choix de l'année |
| `public/sites.html` | Page « Sites et sources » (`/sites`, COL14, V7, 06/12), ouverte depuis « Mes comptes » |
| `public/sites.js` | Écran des sites : tableau, ajout / modification / retrait, Description de Franck, onglet « Ce qu'on va chercher » (avec le prochain passage), onglet « Fiches de passage » (V7), onglet « Agenda » (COL13), bouton « Extraire le Word » (op sites) |
| `public/feuille.js` | Feuille de contrôle à l’écran et bouton « Je signe » (FC1, 05/12) : remplit chaque <div class="feuille-ctrl"> des pages LMNP, perso, FCI, Chelsy |
| `public/apres-depot.js` | Sous la feuille de contrôle (06/12) : formulaire des montants relus sur impots.gouv comparés case par case (FC3) ; perso : déficits LMNP préremplis (P7) et archives de la déclaration et de l'avis (P9) |
| `public/decision-erreur.js` | Réponse refusée par le serveur (V6, 06/12), commune aux écrans LMNP et Gestion : bouton « Réessayer » et texte du refus à côté (ex. « Année validée : demande la correction à Claude avec un motif ») |
| `public/etat.js` | Mémoire des changements « en vol » : une tâche cochée ne revient pas au rechargement |
| `public/lmnp.css` | Styles de l'écran LMNP |
| `public/lmnp-afaire.js` | Onglet « À faire » du LMNP sur téléphone : bandeau d'état, un seul bouton, manquants, tri replié, une ligne par bien |
| `public/lmnp-etat39c.js` | Écran Déclaration du LMNP : annexe 2031 bis et état de suivi des amortissements écartés (art. 39 C), total et par bien |
| `public/lmnp-suivi-deduits.js` | Écran Les chiffres du LMNP (L6, 07/12) : suivi à part par bien (calculé, déduit, ARD restant, preuve, montant à retirer du prix d'achat en cas de vente) |
| `public/lmnp-historique.js` | Écran Les chiffres du LMNP (L6, 07/12) : historique 2019-2025 des amortissements par bien (config › deduitsHistorique) et proposition de répartition du différé 39 C, à décider par Franck (jamais appliquée seule) |
| `public/lmnp-pieces-attendues.js` | Onglet À faire du LMNP (COL12, 07/12) : pièces de plateforme attendues une à une (nom exact, dossier, date limite), écarts des historiques relus, historiques non lus, lignes d'historique ignorées (7e relecture), historiques écartés « CSV lu, PDF ignoré » et consigne d'export CSV par plateforme (8e) |
| `public/manifest.webmanifest` | Déclaration de l'appli installable (PWA) |
| `public/ou-trouver.js` | Onglet « Collecte » commun à Perso et Chelsy : où trouver chaque document |
| `public/trancher.js` | Page Gestion, « Deux valeurs prouvées » (8e relecture V1) : valeurs, pièces et un bouton par valeur ; POST /api/home?op=trancher avec la session de Franck |

## robots/ — GitHub Actions
| Fichier | Rôle |
|---|---|
| `robots/commun.mjs` | Outils communs : jeton GitHub → Mon QG, fichiers déjà rangés, dépôt d'une facture, traces |
| `robots/ecran.mjs` | Robot d'écran en lecture seule : ouvre l'appli en ligne, rapporte erreurs et débordements |
| `robots/agenda-du-jour.mjs` | Robots du jour d'après l'agenda de collecte (COL13) : sites et OHM à lancer aujourd'hui, lu par les workflows `robots-sites` et `robot-ohm` ; agenda en panne = repli sur le 8 du mois et panne dite (tâche « alerte »), jamais d'arrêt du script |
| `robots/ohm.mjs` | Robot OHM Énergie : factures d'électricité des contrats |
| `robots/package.json` | Dépendances des robots |
| `robots/pointage-run.mjs` | Passage mensuel du pointage bancaire : relevés, extraction du texte, dépôt du résultat |
| `robots/pointage.mjs` | Règles du pointage : chaque débit doit avoir un justificatif (aucune IA) |
| `robots/releves_lecture.mjs` | V3 : lecture d'un relevé par le robot du pointage (période écrite en haut du texte, 0 opération accepté seulement si soldes égaux ou « aucune opération », sous-compte bunq par l'en-tête ou l'IBAN), règles pures |
| `robots/pointage_plusieurs.mjs` | Pointage LMNP : un papier pour plusieurs débits (COL9, 06/12) : facture payée en plusieurs fois, appel de fonds en 2 prélèvements ; jamais plus que le montant du papier |
| `robots/sites.mjs` | Robots des autres sites LMNP (une fiche par site) |

## scripts/, pc/, outils/
| Fichier | Rôle |
|---|---|
| `scripts/comparer-fonctions.mjs` | Compare les fonctions de la vraie base à `docs/fonctions-memoire.sql` (chaque nuit) |
| `scripts/restaurer-sauvegarde.sh` | Restaure la sauvegarde de nuit dans une base vide et la compare (lignes, colonnes, valeurs) ; chaque nuit et dans les tests (faille A14) |
| `scripts/export-compta.mjs` | Export complet en CSV et en PDF (06/12 ; 07/12 : toutes les tables de la sauvegarde, récapitulatifs par année et société, LISEZ-MOI) depuis la sauvegarde de nuit, les FEC et les fichiers de décisions, sans Vercel, Supabase ni Notion ; relu en mémoire puis relu sur le disque avant d'être donné pour bon (CON2) |
| `scripts/verifier-secrets.mjs` | Dernière relecture de la sauvegarde de nuit avant son envoi en artefact (07/12, CON2) : passe les règles bloquantes des secrets (api/_secret.js) sur tout le dossier, tables, schema.json, fonctions.json et restauration.txt ; un secret trouvé = code 1, rien ne part, le robot est rouge ; le message donne fichier, ligne et motif, jamais la valeur |
| `scripts/mesure-rapprochement.mjs` | V5 (06/12) : rejoue chaque appel des tests aux règles de rapprochement relevé ↔ pièce dans deux versions et liste les rapprochements perdus ou gagnés (`node scripts/mesure-rapprochement.mjs HEAD~1 HEAD`) |
| `scripts/compteur-failles.mjs` | Affiche le nombre de failles ouvertes par classe, lu dans `docs/AUDIT-FAILLES.md` (objectif : 0) |
| `scripts/plan-b.mjs` | Plan B hors ligne (FC4, 06/12) : écrit le mode d'emploi manuel d'une déclaration sans Vercel ni Supabase (feuille perso recalculée, ou feuille gardée en fichier) |
| `pc/chercher.mjs` | Chercher un document partout (inventaire complet du PC) avant de dire « tu ne l'as pas » |
| `pc/factures.mjs` | Robot des factures des sites sur le PC (DC20) : lance un vrai Chrome à lui et s'y branche, se connecte seul avec le coffre de Windows (un essai par site et par jour, saisie seulement sur une page https du domaine du site, jamais Google, Apple, Facebook, Microsoft ni FranceConnect), prend les PDF (12 au plus par site), ferme toujours Chrome ; `--passage` relève le texte masqué des pages paiement et profil |
| `pc/sites.mjs` | Règles du robot des factures (DC20) : contrôle de la liste des sites, filtre des liens de PDF (jamais Payer, Valider, Virement), arrêt sur code SMS ou captcha, une demande à Franck à la fois, masquage du relevé |
| `pc/sites-factures.json` | Liste des sites du robot des factures : pages de connexion, des documents, de paiement et de profil (ou null), motif « déconnecté », sélecteurs, source woob ou invoice-collector, sites exclus et pourquoi ; aucun secret |
| `pc/coffre.mjs` | Coffre des mots de passe du robot : Gestionnaire d'identification de Windows (« MonQG:<site> »), secret par l'entrée du processus seulement, jamais en argument ni dans un journal |
| `pc/totp.mjs` | Code d'appli d'authentification (TOTP, RFC 6238) calculé par le robot à la place d'un SMS |
| `pc/seance.mjs` | Règles d'une séance de collecte (SEC4) : un essai par site et par jour, saisie seulement depuis le coffre, bilan « restée ouverte », « reconnexion », « connecté seul », « code à donner par Franck », « mot de passe absent du coffre », « page à régler » |
| `pc/lancer-ranger.bat` | Lance le robot de rangement du PC |
| `pc/connecter-sites.bat` | Double-clic : ouvre le vrai Chrome du robot sur tous les sites, pour un réglage ou une connexion à la main (codes) |
| `pc/ranger-mot-de-passe.bat` | Double-clic : Franck choisit un site et range son identifiant et son mot de passe (tapé masqué) dans le coffre de Windows, et s'il veut le code secret de l'appli d'authentification |
| `pc/importer-tableau.bat` | Double-clic : lit le tableau Word de Franck « sites et sources » sur le PC, lui affiche n°, site, identifiant et mot de passe, puis range dans le coffre de Windows (« MonQG:n<numéro> ») les lignes qu'il valide ; impôts jamais rangés ; rien ne quitte le PC |
| `pc/installer-veilleur.bat` | Double-clic une seule fois : crée la tâche Windows « MonQG veilleur » (toutes les 2 minutes) |
| `scripts/tableau-sites-excel.py` | Tableau des sites en Excel (onglets Sites et Documents, aucun mot de passe), déposé sur le Bureau OneDrive |
| `pc/veilleur.bat` | Lancé par la tâche « MonQG veilleur » : si Claude a déposé OneDrive « 00 - Claude/ordre-robot.txt », l'efface et fait le tour complet (import des mots de passe, recherche des pages, passage) ; second ordre « ordre-connexion.txt » : Chrome visible du robot sur tous les sites pour les connexions de Franck (codes) ; verrou contre deux tours en même temps |
| `pc/ranger-maintenant.bat` | Double-clic : range tout de suite, sans rien afficher, les mots de passe du tableau de Franck dans le coffre de Windows (même travail que le robot de nuit `--importer-auto`, une seule fois) |
| `pc/tester-sites.bat` | Double-clic : range les mots de passe de la v7 puis lance le passage sur tous les sites (`factures.mjs --passage`) ; relevé dans OneDrive « 00 - Claude/Passages sites » |
| `pc/apprendre-sites.bat` | Double-clic : Chrome visible site par site, le robot se connecte et cherche seul, dans les liens du site et de « mon compte », les pages factures, paiement et profil ; sans jamais attendre Franck (site non ouvert seul = passé) ; seule l'adresse est notée (`~/IndexDocs/pages-apprises.json`, copie dans OneDrive « 00 - Claude/Passages sites »), puis passage sur tous les sites |
| `config/sites-depart.json` | Liste de départ des sites et sources (tableau de Franck v7 du 06/12/2026, 46 lignes, sans mot de passe), chargée dans l'outil tant que sa liste est vide (api/_sites.js listeDeDepart) |
| `pc/passage-qg.mjs` | Envoi signé d'un passage de site du PC à Mon QG (V8, 07/12) : identifiant et mode vraiment vus (connexion seule réussie ou identifiant écrit sur le profil), jamais la fiche ; sans clé ou clé refusée = « contrôle impossible » au journal et au bilan |
| `pc/cle-pc.mjs` | Crée une fois la clé du PC (V8, 07/12) : clé privée Ed25519 dans le coffre de Windows « MonQG:clepc », jamais affichée ; clé publique affichée et copiée pour la variable Vercel `QG_PC_CLE` |
| `pc/cle-pc.bat` | Double-clic une seule fois : lance pc/cle-pc.mjs (étape 1 de pc/LISEZ-MOI.txt) |
| `pc/LISEZ-MOI.txt` | Ce que Franck fait une seule fois pour la clé du PC, en 2 étapes (double-clic sur pc/cle-pc.bat, puis variable `QG_PC_CLE` sur Vercel) |
| `pc/passage-sites.bat` | Double-clic : passage de relevé sur tous les sites (lecture seule) : résultat de connexion et texte masqué des pages paiement et profil, copié dans OneDrive « 00 - Claude/Passages sites » |
| `pc/ocr.ps1` | Lecture d'un scan avec l'OCR intégré à Windows (local, gratuit) |
| `pc/pj-outlook.ps1` | Enregistre les pièces jointes utiles des mails d'Outlook du PC (filet de sécurité) |
| `pc/ranger.mjs` | Robot de rangement : reconnaît un PDF par son contenu et le copie au bon endroit |
| `pc/scans-vers-qg.py` | Dépose le texte des scans du portable dans OneDrive pour la mémoire de Mon QG |
| `outils/lien-outlook-pc.bat` | Branche les liens de mail sur Outlook classique du PC |

## config/ — biens, sociétés, chiffres (jamais dans le code)
| Fichier | Rôle |
|---|---|
| `config/suivi.json` | Préalables du tableau d'avancement (espace pro par SIREN, plateforme de factures, relecteur) : échéance par année, SIREN, ce qui est fait et quand |
| `config/boites.json` | Boîtes mail des adresses de facturation (COL15, 06/12) : boîte principale lue par le tri (avec Indésirables), cf@fci-consulting.fr non connectée, Gmail jamais lu, délai de 48 h, sources connues hors catalogue |
| `config/demandes.json` | Demandes de papiers préparées seules : quels papiers sont « sans paiement », délai avant relance, adresse du comptable, gérants des SCI pour la 2072, réglages de la veille |
| `config/calendrier.json` | Dates limites des déclarations (date fixe ou règle), source, confirmée ou estimée, fait le ; obligations de FCI et de Chelsy (T12) avec « s'applique », « sans objet » ou « à confirmer », condition et raison |
| `config/chelsy.json` | Chelsy Invest : bilan 2025 (source, charges) et références |
| `config/commun.json` | Chiffres communs à plusieurs outils et écarts expliqués (cause écrite) |
| `config/fci.json` | FCI : bilan 2025 et références |
| `config/fiscalite.json` | Règles fiscales par année (source écrite à côté) |
| `config/liasse_is.json` | Passage des comptes du plan comptable aux cases 2033 (formulaire et notice 2026) |
| `config/gestion.json` | Chemins OneDrive et catalogue du moteur « Ce qui manque » commun |
| `config/perso.json` | Impôt du foyer : déclarations et avis par année |
| `config/planb.json` | Plan B (FC4, 06/12) : par déclaration, où déposer sur impots.gouv, étapes à la main, dossier des pièces, points à vérifier |
| `config/pointage.json` | Règles du pointage bancaire propres aux comptes et fournisseurs |
| `config/taux-bce.json` | Moyennes annuelles officielles de la BCE (série EXR A.<devise>.EUR.SP00.A, 2023 à 2025, relevées le 07/12/2026 avec leur source) : 1 € = x devise, taux vers l'euro = 1/x sans arrondi ; une année n'y entre qu'une fois finie (COL21) |
| `config/organisation.json` | Réglages propres à l'utilisateur de l'organisation (IND1, DC01, 07/12, provisoire) : prénom, nom, sociétés, lieux, fournisseurs, domaines et identifiants mail, fuseau (à trancher), police ; contacts présents seulement dans le code rangés en empreintes SHA-256, jamais en clair ; lu par `tests/independance.test.js` |
| `config/organisation.exemple.json` | Exemple vide de `config/organisation.json` (mêmes clés) qu'une autre personne remplit avec ses valeurs (IND1, IND2) |
| `config/factures.json` | Contrôles des factures de société (COL21) : noms attendus de FCI et Chelsy, anciens noms à refaire (Altedis), étiquettes du client, taux ESTIMÉS des devises (année en cours ou moyenne BCE pas encore publiée), tolérance de 3 %, services des marques à plusieurs services (servicesParMarque : AWS, achats Amazon, Workspace, Ads…), formes de société, pays de l'UE et hors UE, pays des fournisseurs connus |

## .github/workflows/ — robots planifiés
| Fichier | Rôle |
|---|---|
| `.github/workflows/ecran.yml` | Robot d'écran, à la demande |
| `.github/workflows/lmnp-point.yml` | Point des documents LMNP manquants, à la demande |
| `.github/workflows/lmnp-pointage.yml` | Pointage bancaire, le 10 du mois |
| `.github/workflows/mails-claude.yml` | Réponses de mails préparées par Claude, jamais d'envoi |
| `.github/workflows/memoire.yml` | Mémoire totale et fermeture des attentes, chaque heure |
| `.github/workflows/pieces.yml` | Fiches des pièces : chaque fichier suivi lu une fois dans son contenu (texte, OCR, Gemini), par lots, chaque nuit (05/12) ; puis empreintes (CON1), taux de fiches des 4 outils (COL2) et export mensuel dans OneDrive (CON2) (06/12) |
| `.github/workflows/methode-franck.yml` | Recherche complète par Claude avec garde-fou des 100 sources |
| `.github/workflows/recette.yml` | Étape de test : les corrections vont sur `recette`, puis sur `main` si tout passe |
| `.github/workflows/regroupement-mails.yml` | Regroupement des anciens dossiers mails, à la main |
| `.github/workflows/robot-ohm.yml` | Factures OHM Énergie, le 8 du mois |
| `.github/workflows/robots-sites.yml` | Robots des sites LMNP, le 8 du mois |
| `.github/workflows/sauvegarde.yml` | Sauvegarde nocturne des tables du cœur, gardée 90 jours ; 07/12 : export complet lisible sans service (mémoire et discussions comprises, op `garde` quoi=export), artefact « export-complet-… » gardé 90 jours (CON2) |
| `.github/workflows/secours-gemini.yml` | Brief du matin de secours par Gemini si Claude n'a pas pu |
| `.github/workflows/surveillance.yml` | Robot raté ou appli muette : tâche « le faire réparer par Claude » |
| `.github/workflows/test-mail-claude.yml` | Test de réponse de mail avec un faux mail |
| `.github/workflows/tri-mails.yml` | Tri des mails toutes les 30 minutes |

## tests/ — jeux permanents
| Fichier | Rôle |
|---|---|
| `tests/jours-ouvres.test.js` | REL5 (lot 1a, 07/12) : `joursOuvres` (jours ouvrés, fériés de l'article L3133-1, Pâques calculé) sur 5 cas (vendredi, samedi, veille du 1er mai, lundi de Pâques, 25/12) pour l'année du jour et la suivante, plus 2026 et 2027 en dur ; Pâques connues, n = 0, date invalide ; relance par défaut branchée ; même résultat sous tout fuseau |
| `tests/independance.test.js` | IND1 (lot 1a, 07/12) : aucune valeur de l'utilisateur (lue dans `config/organisation.json` et les réglages, jamais écrite dans le test) dans le code de l'organisation, hors commentaires ; familles 1 prénom et noms, 2 sociétés, lieux, fournisseurs, 3 années (année du jour − 10 à + 3), 4 adresses ; exception figée qui ne fait que rétrécir, plafond par famille |
| `tests/aide-code.js` | Aide partagée des tests (lot 1a, 07/12) : lecteur qui rend la partie « code » de chaque ligne (commentaires retirés hors chaînes : JS, HTML, CSS, YAML, shell, .bat) ; déplacé tel quel de `tests/independance.test.js`, lu aussi par `tests/interdits.test.js` |
| `tests/interdits.test.js` | SEC1, SEC2 (lot 3 puis lot 1a, RA-6) : dans tout le code (périmètre classé depuis la racine), aucun envoi hors la liste fermée (bouton « Envoyer », retiré avec RET2 ; invitations retirées le 07/12, G63), second filet (chaîne « send », verbe en variable), aucune suppression hors de la liste fermée P3 + G59 et des 7 exceptions techniques nommées (un appel par ligne, listes en dur, plafonds), aucun paiement, jamais Gmail ni Google Drive ; garde-fou avant commande (ST3, échec clair si jq manque) |
| `tests/donnees/independance-exception.json` | Exception IND1 figée le 07/12/2026 : empreintes SHA-256 courtes des lignes fautives par fichier et famille (ni texte ni numéro de ligne), comptes 239 / 125 / 17 / 11 sur 66 des 130 fichiers scannés ; empreinte du périmètre (jamais réécrite par IND1_FIGER) et liste des fichiers scannés (ne peut que grandir) ; refaite seulement à la baisse (commande en tête du test) |
| `tests/verite-3.test.js` | V1/V2, 3e relecture (07/12) : « à revérifier » compté partout (bout en bout par etatGestion), preuve à côté du libellé, deux preuves en désaccord = conflit, conflit avec perso.json à faire voir à Franck, lecteur de montants, notes non lues, scan sur une case de perso.json |
| `tests/verite-9.test.js` | V1, 9e relecture (07/12) : libellé officiel 2042 admis après le code, année suivie de « : » seulement, clé gardée après un choix de Franck, conflit avant case déposée ou sans objet (compté par l'autocontrôle et les boîtes) |
| `tests/verite-8.test.js` | V1, 8e relecture (07/12) : autre libellé connu après un code refusé, decision_franck = simple proposition, clic de Franck (session connectée, hors MCP, graphe des imports), historique, une seule année entre libellé et montant |
| `tests/verite-7.test.js` | V1, 7e relecture (07/12) : règle d'adjacence libellé-montant, ligne du dessus sans texte à gauche, decision_franck relue (montant et case, Franck seul), délai Graph, liste à relire sans doublon, libellé coupé et numéro de page |
| `tests/col12-historique-versements.test.js` | COL12 (07/12) : historique annuel des versements relu, appariement sans départage, écarts, pièces attendues ; 1re à 3e relectures, un test par cas |
| `tests/col12-relecture5.test.js` | COL12, 5e relecture (07/12) : total annoncé obligatoire pour un historique texte (par fichier ou par mois), cellules ≠ en-tête, liste de réservations, mots Paiement / Payment sent / Reversement / Transfer to, xlsx par colonnes, un seul historique par bien, plateforme et année ; un test par cas |
| `tests/col12-relecture6.test.js` | COL12, 6e relecture (07/12) : milliers par espace toujours ambigus en PDF (colonne Nuits), CSV échec / attente / type hors liste = ignoré avec mention, date seule et date orpheline, total d'un autre bien, total du CSV, CSV vide pour l'année qui n'écarte pas le PDF ; un test par cas |
| `tests/col12-relecture7.test.js` | COL12, 7e relecture (07/12) : Description CSV en liste blanche (refusé, échec, not sent, bounced, manuel = ignoré avec mention), PDF ≥ 1 000 sans point des milliers = non lu, consigne « export CSV (ou tableur) », lignes ignorées affichées à l'écran ; un test par cas |
| `tests/col12-relecture8.test.js` | COL12, 8e passe (07/12) : historique non lu = « télécharge l'export CSV de la plateforme » et où (Airbnb, Booking, Abritel, Cleerz) ; fichier écarté (CSV lu, PDF ignoré) dit dans etat_lmnp (historiquesIgnores) et à l'écran ; un test par cas |
| `tests/historiques-aide.js` | Aide des tests COL12 (07/12) : écrit les milliers par point et ajoute « Total : … € » aux historiques texte des tests de rapprochement (avecTotal, jugerAvecTotaux, avecTotalAttendu), le lecteur exigeant un total depuis la 5e relecture |
| `tests/col12-listes-blanches.test.js` | COL12, 4e relecture (07/12) : listes blanches (signes, mots, statuts), comptes masqués, en-têtes, « 0,00 », appariement unique sur tous les historiques ; un test par cas des scripts n1 à n5 |
| `tests/verite-6.test.js` | V1, 6e relecture (07/12) : libellé connu le plus proche (dictionnaire unique), avis réaliste 2025, liste à relire avec le vrai libellé, decision_franck relue (journal, Graph), nouvelle décision avec historique, rectificatif contraire en conflit |
| `tests/verite-4.test.js` | V1, 4e relecture (07/12) : preuve par le libellé (mots faibles, code exigé et le plus proche, arrêt au montant précédent, tableau), code postal sur la ligne, 2e lecture hors libellé à faire voir, décision écrite de Franck sur un conflit, 3e valeur prouvée, règle des parts, « Avance : 2000 », même correspondance memeChiffre |
| `tests/fausses-donnees.test.js` | V3 : jeu permanent de 10 fausses données (centime, date d'un jour, mauvaise société, doublon, pièce modifiée, source vide, note périmée, statut à la main, mot de passe dans une note, écriture sans source) passées au vrai code ; un raté = npm test rouge = pas de mise en ligne |
