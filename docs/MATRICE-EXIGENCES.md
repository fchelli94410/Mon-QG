# Matrice exigence → code → test (version 2, 05/12/2026)

Remplace la version 1 du 04/12 (22 exigences). Source des exigences : `docs/CAHIER-DES-CHARGES-COMPTA.md` v2 (77
exigences, validées le 05/12) ; règles détaillées : `docs/SPECIFICATIONS-COMPTA.md` ; plan de tests :
`docs/PLAN-TESTS-COMPTA.md`. Mise à jour à chaque lot (étape 6) dans le même changement que le code.

État : `fait` (code + test qui passe), `partiel` (une partie codée et testée ; le test d'acceptation dit ce qui
manque), `manque` (rien de testé : aucun test cité, le test d'acceptation est à écrire **avant** le code). Cet état est
celui du **code** ; l'état **Réel** (vérifié sur les vraies données) est dans le cahier des charges et se mesure à la
recette (étape 8). `tests/matrice.test.js` vérifie : mêmes numéros que le cahier des charges, états connus, fichiers de
tests et de code qui existent, un test cité pour `fait` et `partiel`, un fichier de code pour `fait`, un test
d'acceptation pour tout ce qui n'est pas `fait`.

| N° | Exigence | État | Tests existants | Test d'acceptation à écrire | Code | Prio |
| --- | --- | --- | --- | --- | --- | --- |
| COL1 | Liste des papiers attendus par déclaration, bien et mois | fait | tests/config.test.js |  | config/lmnp.json, config/gestion.json, api/_lmnp.js, api/_gestion.js | M |
| COL2 | Chaque fichier reconnu par son contenu (fiche d'identité `qg_pieces`), pas par son nom | partiel | tests/pieces.test.js, tests/gestion-fiches.test.js | LMNP, FCI, Chelsy et perso lus par le contenu (robot de nuit sur les 4 depuis le 05/12) ; un papier mal nommé reconnu (CP3, testé) ; reste : 100 % des fichiers lisibles avec fiche, mesuré la nuit | api/_pieces.js, api/_gestion.js, .github/workflows/pieces.yml | M |
| COL3 | Un fichier qui bloque ne retient jamais les autres (8 règles du robot de lecture, annexe A) | fait | tests/pieces.test.js |  | api/_pieces.js | M |
| COL4 | Boîte d'arrivée : un fichier inconnu = une question « c'est quoi ? », réponse retenue | partiel | tests/boite-arrivee.test.js, tests/gestion-fiches.test.js, tests/papiers-jamais-demandes.test.js | réponse retenue par fournisseur dans les 4 outils, âge de la boîte dans etat_lmnp ; choix « doublon » et âge de chaque fichier à l’écran (plus de 7 jours = alerte ; 05/12 : FCI, Chelsy, perso jamais signalés la nuit, tâche « à trancher » ajoutée, reste la question à Franck) ; choix « nouveau papier à suivre » (retenu daté, listé dans etat_lmnp et etat_gestion › papiers_a_suivre pour ajouter sa case) | api/_boite_arrivee.js, api/_lmnp.js, api/_gestion.js, public/lmnp-jeu.js | M |
| COL5 | La banque juge : chaque débit a son papier ou « sans facture » décidé, pour les 4 | partiel | tests/pointage.mjs, tests/banque-juge.test.js, tests/banque-societe.test.js | chaque débit pointé a un statut ; « à justifier » de plus de 45 jours ou débit sans statut = bloquant, donné par etat_lmnp (banque) ; 05/12 : FCI et Chelsy jugés dans etat_gestion (banque) et la tâche de nuit « à trancher » (le robot les disait « sans facture » d'office) ; reste : perso, ligne de la feuille de contrôle | api/_banque_societe.js, api/_banque_juge.js, api/_lmnp.js, robots/pointage.mjs, robots/depenses.mjs, api/_releves.js | M |
| COL6 | Papiers sans paiement (acte, bail, IFU, attestations) : date limite, brouillon de demande prêt dans Outlook | manque |  | papier en retard = brouillon prêt, sans action de Franck | api/_relances.js | S |
| COL7 | Récupération seule : sites à mot de passe (robot du 8), sites à SMS (séance du 10), mails | partiel | tests/collecte-sources.test.js | dernier passage réussi gardé et affiché par source (robots des sites, OHM, tri des mails, pointage), même après un échec ; reste : sites à SMS (séance du 10) | api/_lmnp.js, public/lmnp.js, robots/ohm.mjs, robots/sites.mjs, api/_lmnp_mails.js, api/_pj.js | M |
| COL8 | Veille : nouveau fournisseur en banque ou nouvel expéditeur avec pièce jointe → « nouveau papier à suivre ? » ; question de janvier | manque |  | un fournisseur fictif déclenche « nouveau papier à suivre ? » |  | S |
| COL9 | Une facture pour plusieurs paiements, et l'inverse | manque |  | facture pour 2 débits et 2 factures pour 1 débit : rapprochés sans doublon | robots/pointage.mjs | S |
| COL10 | Factures électroniques : import depuis la plateforme agréée (Factur-X, UBL, CII), fichier d'origine gardé | manque |  | facture Factur-X de test rangée avec son fichier d'origine |  | S |
| COL11 | Relance des gérants de SCI pour la 2072 en avril ; alerte si absente au 30 avril | manque |  | brouillon le 1/04, alerte le 30/04 | api/_relances.js | S |
| COL12 | La banque juge aussi les entrées d'argent (coupons, dividendes) : plus de case « à vérifier » à deviner | partiel | tests/banque-juge-entrees.test.js | un coupon fictif sur le relevé rend son avis obligatoire ; mois sans mouvement = sans objet (05/12 : fait pour le compte-titres FCI, coupons et espèces ; reste loyers hors plateforme, Chelsy, perso) | api/_gestion.js | M |
| L1 | Liasse : 2031, 2031 bis, 2033 A à D, état 39 C (2033-E seulement au-dessus de 152 500 €) | fait | tests/liasse-lmnp-2025.test.js, tests/declaration-lmnp.test.js | relecture case par case de 2026 par l'expert (D15) | api/_lmnp_calculs.js, api/_lmnp_liasse.js | M |
| L2 | Recouper chaque année la liasse avec la plaquette du cabinet | partiel | tests/lmnp.mjs | même recoupement pour 2026 | api/_lmnp.js | S |
| L3 | Reports à jour après toute correction | fait | tests/ecarts-2025.test.js, tests/copie-test.test.js |  | api/_lmnp_calculs.js | M |
| L4 | Loi de finances 2027 : texte voté intégré, daté, sourcé | fait | tests/loi-finances.test.js | texte voté intégré, daté, sourcé | config/fiscalite.json | M |
| L5 | Registre 39 C bien par bien, avec date de mise en location et stock au 31/12/2026 | fait | tests/registre39c.test.js | stock par bien = total de l'état 39 C | api/_registre39c.js, api/_signature.js | M |
| L6 | Cumul des amortissements réellement déduits, suivi à part (plus-value en cas de vente) | manque |  | cumul par bien = somme des années |  | S |
| L7 | Contrôles bloquants : terrain jamais amorti ; composants = prix hors terrain ; l'amortissement ne crée pas de déficit | partiel | tests/controles-compta.test.js | terrain amorti et amortissement créant un déficit bloquent (CP19, CP20, contrôles de la liasse) ; composants ≠ prix hors terrain : règle prête, prix d’achat hors terrain par bien à renseigner (actes) | api/_controles_compta.js, api/_lmnp_liasse.js, api/_lmnp_calculs.js | M |
| L8 | Quote-part branchée sur les lignes mixtes (Montévrain 27,94 %, Saint-Maurice 64,1 %) | partiel | tests/controles.test.js | chaque ligne mixte recalculée au centime (CP17) | api/_lmnp_calculs.js | S |
| L9 | Même objet amorti deux fois détecté | manque |  | le cas du chauffe-eau est signalé (CP14) |  | S |
| L10 | Même recette comptée sur deux biens détectée | manque |  | le cas « T1 Paix » est signalé (CP15) |  | S |
| L11 | Provisions de l'an passé lues seules dans le FEC (comptes 408) | fait | tests/controles.test.js | 1 032 € de 2025 retrouvés sur les vraies données | api/_fec.js | S |
| L12 | Fonds de travaux de copropriété traité | manque |  | fonds de travaux jamais en charge |  | C |
| L13 | Seuils : 120 nuits (Saint-Maurice), LMNP ou LMP (23 000 € et autres revenus), CFE | manque |  | LMP à 23 000 € et aux autres revenus ; 100 et 120 nuits (CP22, CP23) | api/_lmnp_calculs.js | S |
| L14 | Comparaison grand livre ↔ FEC | partiel | tests/lmnp.mjs | écart par compte nul ou expliqué | api/_fec.js | C |
| L15 | À jour à chaque ouverture (cache de 5 minutes), date de mise à jour affichée | manque |  | l'écran affiche l'heure de ses chiffres | api/_lmnp.js | C |
| P1 | Impôt du foyer (2042, 2042 C PRO) | fait | tests/perso.mjs |  | api/_perso.js | M |
| P2 | Revenus fonciers (2044), montants par immeuble | fait | tests/foncier.test.js | 2044 2026 avec les montants par immeuble | api/_foncier.js | M |
| P3 | Cases N-1 et N comparées, case disparue signalée | fait | tests/comparer-cases.test.js |  | api/_perso.js | M |
| P4 | DRI et 3916 | fait | tests/dri3916.test.js | DSEC 2026 remplie dès la fiche de paie de décembre | api/_dri3916.js | M |
| P5 | 3916 : tout compte qui disparaît d'une année sur l'autre est signalé (1 500 € par compte oublié) | fait | tests/controles-compta.test.js | un compte déclaré l’an passé absent de l’année sans preuve de clôture = contrôle rouge du 3916 (CP29) | api/_dri3916.js, api/_controles_compta.js | M |
| P6 | Résultat LMNP = case 2042 C PRO, contrôle bloquant | fait | tests/controles-compta.test.js | écart d’1 € entre 2031 ligne 7 et 5NA/5NY déclarée = contrôle rouge de la liasse (fiable = faux, feuille non signable) | api/_lmnp_liasse.js, api/_controles_compta.js, api/_lmnp.js | M |
| P7 | Déficits LMNP préremplis par l'administration vérifiés (cases à confirmer sur la notice 2027) | manque |  | préremplissage faux signalé |  | S |
| P8 | Réduction Pinel (2042 RICI) préparée chaque année | fait | tests/perso.mjs, tests/comparer-cases.test.js | réduction 2026 préparée ; plafonnée à l'impôt (CP30) | api/_perso.js | M |
| P9 | PDF de la déclaration et de l'avis archivés chaque année | manque |  | déclaration et avis de l'année trouvés |  | S |
| F1 | Compta à partie double de FCI depuis les relevés de tous les comptes | fait | tests/ecritures.test.js | opérations 2026 réelles lues sur les relevés de tous les comptes | api/_releves.js, api/_ecritures.js | M |
| F2 | Liasse FCI (2033 A à D, F, G ; 2065, 2065 bis et ter) | fait | tests/liasse-is.test.js |  | api/_liasse_is.js, config/liasse_is.json | M |
| F3 | IS et déficits FCI | fait | tests/fci.test.js |  | api/_liasse_is.js, api/_fci.js | M |
| C1 | Compta à partie double de Chelsy | fait | tests/ecritures.test.js | opérations 2026 réelles lues sur les relevés | api/_releves.js, api/_ecritures.js | M |
| C2 | Liasse Chelsy et solde d'IS (2572) | fait | tests/liasse-is.test.js |  | api/_liasse_is.js | M |
| C3 | Parts des SCI depuis leurs comptes | fait | tests/participations.test.js | parts 2026 depuis les plaquettes des SCI (été 2027) | api/_chelsy.js | M |
| S1 | FEC conforme par société, accepté par Test Compta Demat chaque année | partiel | tests/ecritures.test.js | FEC 2026 de FCI et Chelsy acceptés par Test Compta Demat | api/_fec.js | M |
| S2 | Écritures validées non modifiables ; correction par écriture inverse ; exercice clos | fait | tests/cloture.test.js | empreinte de clôture comparée chaque nuit ; un centime de différence = alerte bloquante (CP27) | api/_cloture.js, api/_signature.js, api/_bilan_nuit.js | M |
| S3 | FEC des années d'origine des déficits de FCI gardés tant qu'ils servent | partiel | tests/societes-suivi.test.js | années d'origine des 231 038 € d'avant 2025 retrouvées (liasses passées) et leurs FEC rangés dans OneDrive ; aujourd'hui : origine connue 2025 seulement, années inconnues et FEC manquants signalés | api/_societes_suivi.js, config/fci.json | S |
| S4 | Acomptes d'IS : calculés seulement si l'IS de référence dépasse 3 000 € | fait | tests/liasse-is.test.js | règle à 3 000 € (aucun acompte) et 3 001 € (dus) testée (CP24) ; montant des acomptes à calculer le jour où un IS dépasse 3 000 € | api/_ecritures.js, api/_liasse_is.js | S |
| S5 | Comptes annuels et décision d'approbation et d'affectation du résultat, par société | partiel | tests/ecritures.test.js | comptes annuels et décision 2026 prêts au 15/06/2027 | api/_ecritures.js | M |
| S6 | Dossier de dépôt au greffe (option de confidentialité) | partiel | tests/societes-suivi.test.js | liste des pièces FCI (SARL) et dates, Chelsy (société civile) sans dépôt, catégorie micro et confidentialité possible calculées ; reste : choix de confidentialité de Franck (activité de gestion de titres à trancher) et dossier 2026 prêt au 30/06/2027 | api/_societes_suivi.js, config/fci.json, config/chelsy.json | S |
| S7 | TVA de FCI suivie ; Chelsy traitée non assujettie (à confirmer au SIE) | partiel | tests/societes-suivi.test.js | TVA FCI = balance (testé sur 2025) ; reste : montants des déclarations de TVA comparés à la balance, non-assujettissement de Chelsy confirmé au SIE | api/_societes_suivi.js, config/fci.json, config/chelsy.json | S |
| T3 | Écran « Avant dépôt » : un feu par déclaration | fait | tests/avant-depot.test.js |  | api/_avant_depot.js | M |
| T4 | Chaque case à taper sur impots.gouv, case par case | fait | tests/liasse-is.test.js, tests/liasse-lmnp-2025.test.js |  | api/_liasse_is.js, api/_lmnp_liasse.js | M |
| FC1 | Une feuille de contrôle par déclaration : montant, case officielle, pièce source, contrôles ; Franck la signe | fait | tests/feuille.test.js, tests/feuille-societes.test.js | feuilles LMNP, FCI, Chelsy, perso : chaque case avec montant, pièce, contrôles, N-1 ; écran et « Je signe » (serveur : refus si rouge ou sans sauvegarde, empreinte gardée, ligne H4) ; chiffre changé = à resigner ; feuille signée : bouton « Imprimer ou garder en PDF » (seule la feuille, tout dépliée) | api/_feuille.js, api/_lmnp.js, api/_signature.js, public/feuille.js | M |
| FC2 | Feuille dans l'ordre de saisie de l'EFI, numéros de ligne officiels, annexes 2033 d'abord | fait | tests/feuille.test.js, tests/feuille-societes.test.js | ordre LMNP, IS (FCI, Chelsy) et perso = config/efi.json (annexes 2033 d’abord) ; case calculée absente de efi.json = test rouge ; à revoir sur l’écran EFI 2027 dès son ouverture | config/efi.json, api/_feuille.js, api/_signature.js, public/feuille.js | M |
| FC3 | Comparer les totaux affichés par impots.gouv à ceux de Mon QG après saisie | manque |  | écart de saisie signalé |  | S |
| FC4 | Mode d'emploi manuel par déclaration (plan B) | manque |  | feuille + export suffisent hors Mon QG |  | S |
| T1 | Dates limites et rappels | fait | tests/calendrier.test.js |  | config/calendrier.json | M |
| T2 | Règles fiscales sourcées et datées | fait | tests/veille.test.js |  | config/fiscalite.json | M |
| T5 | Sauvegarde restaurée chaque nuit | fait | tests/restauration.test.js |  | api/_garde.js, .github/workflows/sauvegarde.yml | M |
| T6 | Aucun test sur un chiffre périmé | fait | tests/copie-test.test.js |  | tests/copie-test.test.js | S |
| T7 | Double lecture de tout chiffre tiré d'un scan ; l'IA ne produit jamais seule un chiffre déclaré | fait | tests/double-lecture.test.js |  | api/_outils_aides.js | M |
| T8 | Plafond du réel simplifié | fait | tests/regime.test.js |  | api/_regime.js | S |
| R1 | Règles de calcul rangées par année d'imposition | fait | tests/regles-gel.test.js | changer une règle 2027 ne change aucun chiffre 2025 ni 2026 | api/_regles_gel.js, config/fiscalite.json | M |
| R2 | Date de gel des règles 2026, fixée après parution de la loi | fait | tests/regles-gel.test.js | règle gelée modifiée = refus (CP32) | api/_regles_gel.js, api/_bilan_nuit.js | M |
| R3 | Dates 2027 : on ne compte pas sur les 15 jours du dépôt en ligne tant que la DGFiP ne les a pas publiés | fait | tests/calendrier.test.js | liasses 2026 au 4/05/2027, solde d’IS au 18/05/2027 (15 mai, jour ouvré suivant), « estimée » tant que non publié ; les 15 jours en ligne comptés seulement pour une année publiée (delaiEnLignePublie) | config/calendrier.json, api/_calendrier.js | M |
| T9 | Ligne d'arrivée : un pourcentage par déclaration, 100 % seulement si tout est là | fait | tests/audit-7-0412.test.js, tests/bilan-nuit.test.js | 100 % seulement si papiers, banque, contrôles et signature verts | public/comptes.js, api/_bilan_nuit.js | M |
| T10 | Une seule session pilote ; chaque mise en ligne passe par la recette | fait | tests/plan-tests.test.js | la maintenance de nuit passe aussi par la recette (X8), puis le test n'admet que recette.yml | .github/workflows/recette.yml | M |
| SUI1 | Tableau d'avancement : 10 étapes, exigences (Code / Réel), échéances, lois, préalables (espace pro par SIREN, plateforme, relecteur) | manque |  | chaque indicateur calculé |  | S |
| SUI2 | Compteur des nuits sans alerte bloquante (vers 30), dernière alerte et sa cause | fait | tests/bilan-nuit.test.js | alerte bloquante = compteur à 0, mineure non | api/_bilan_nuit.js, .github/workflows/bilan-nuit.yml | M |
| SUI3 | Mesure du critère 3 : toute demande faite à Franck est classée H1 à H4 ou « défaut » | fait | tests/bilan-nuit.test.js | demande hors H1-H4 enregistrée « défaut » | api/_bilan_nuit.js, api/_coeur/guichet.js | M |
| SUI4 | Les 3 critères de « terminé » en haut de l'écran Ligne d'arrivée | fait | tests/bilan-nuit.test.js | les 3 feux visibles en haut de « Mes comptes » | api/_bilan_nuit.js, public/comptes.js | M |
| DOC1 | Index des documents (`docs/INDEX-DOCUMENTS.md`), contrôlé par `tests/cartographie.test.js` | fait | tests/cartographie.test.js |  | docs/INDEX-DOCUMENTS.md | S |
| DOC2 | Carte de la compta : par déclaration, papier → collecte → fiche → calcul → contrôle → case | fait | tests/plan-tests.test.js, tests/cartographie.test.js |  | docs/CARTOGRAPHIE.md | S |
| DOC3 | Matrice exigence → code → test, à jour à chaque lot | fait | tests/matrice.test.js |  | docs/MATRICE-EXIGENCES.md | S |
| SEC1 | Interdits bloqués techniquement : aucun dépôt ni envoi automatique ; aucune écriture sur les vraies données sans sauvegarde | fait | tests/interdits.test.js, tests/porte-ecriture.test.js | appel à impots.gouv, envoi de mail ou paiement dans le code = test rouge ; écriture sans sauvegarde de moins de 26 h refusée ; push sur main refusé par le hook | .claude/hooks/interdits.sh, api/_porte.js | M |
| SEC2 | Rien sur les locataires (pièces d'identité, avis d'impôt) n'est envoyé à une IA | fait | tests/locataires.test.js | un fichier de locataire n'est jamais envoyé à l'IA (CP36) | api/_locataires.js | M |
| SEC3 | Aucun mot de passe impots.gouv ou FranceConnect gardé ; aucune connexion à impots.gouv | fait | tests/garde-fous.test.js |  | tests/garde-fous.test.js | M |
| CON1 | Conservation 10 ans : empreinte et date de chaque pièce | partiel | tests/conservation.test.js | empreinte SHA-256 et date posées à la lecture, 50 recalculées chaque nuit (op empreintes, robot pièces) : différence = robot rouge ; reste : registre complet sur les vraies pièces (mesuré la nuit) | api/_conservation.js, api/_pieces.js, .github/workflows/pieces.yml | S |
| CON2 | Export complet (CSV, PDF) indépendant de Vercel, Supabase et Notion | partiel | tests/conservation.test.js | CSV écritures, pièces (avec empreinte) et décisions écrits et relus sans aucun service (scripts/export-compta.mjs) ; reste : PDF, export mensuel automatique dans OneDrive | api/_conservation.js, scripts/export-compta.mjs | S |
