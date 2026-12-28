# Mon QG — Registre des règles (à jour du 04/12/2026)

Une seule liste : ce qui est **en vigueur** et ce qui a été **remplacé**. Quand deux décisions se contredisent, la plus récente gagne.
**Avant d'ajouter ou de changer une règle** : chercher l'ancienne partout (moteur `api/_coeur/`, `api/_tri.js`, écrans `public/jour.js`, outils de Claude `api/mcp.js` + `api/_regles.js`, tests, ce fichier) et la retirer dans le même changement. Puis mettre ce fichier à jour.

Outils comptables (LMNP, Perso, Chelsy, FCI, Gestion) : règles communes en section « Comptabilité et méthode » ci-dessous ; le détail métier reste dans `docs/LMNP-*.md` et `docs/CARTOGRAPHIE.md` §11. Chaque incident et son test : `tests/garde-fous.test.js` (liste INCIDENTS).

## 1. Règles en vigueur

> **Organisation (tâches, attentes, questions, mails, rendez-vous)** : depuis le 07/12/2026, la référence est
> `docs/SPECIFICATIONS-AGENDA.md` (v1.0), dont le § 7 donne le sort de chaque règle M, T, R, F, Q, E et P ci-dessous.
> Ces règles restent écrites ici jusqu'à la mise en ligne de chaque lot ; en cas d'écart, la spécification gagne.

### Modèle (03/12)
| # | Règle | Où dans le code |
|---|---|---|
| M1 | Il n'y a que **deux choses** : des **tâches** (une chose précise) et des **dossiers** (un objectif, plusieurs tâches). Une **attente** (j'attends quelqu'un) et une **échéance** (date butoir) sont des tâches à vie particulière (table `qg_relances`, `genre`). | `_coeur/index.js`, `docs/schema-coeur.sql` |
| M2 | Un dossier a un **objectif de fin** (« Fini quand : … »). Sans objectif : bouton « Écrire l'objectif de fin » et question à la revue du dimanche. | `_coeur/index.js` `objectifDossier`, `_coeur/revue.js` D2, `public/jour.js` `projets()` |
| M3 | **Dossier fini** : les attentes ouvertes du dossier sont fermées ; les tâches encore ouvertes sont signalées (pas fermées en silence). | `_coeur/index.js` `finirDossier`, `mcp.js` `maj_dossier` (clos) |
| M3b | Fiche dossier = cœur (04/12) : lue et écrite dans Supabase d'abord, puis copiée dans Notion (copie ratée = signalée, jamais bloquante). Une fiche changée dans Notion à la main est recopiée dans le cœur à la nuit si elle n'y est pas encore ; sinon le cœur reste la vérité. RET3 (C91) : temps 1 = lectures dans le cœur, synchro Notion → cœur gardée (elle ramène les dominos écrits dans Notion) ; temps 2 = copie coupée et synchro arrêtée, seulement quand le cœur appliquera lui-même les dominos. | `_coeur/fiches.js`, `_dossiers.js` |
| M4 | Les petits dossiers « · » deviennent une tâche ou une attente ; la fiche Notion est archivée. | `_coeur/petits.js` |
| M5 | Chaque tâche / attente est rattachée à son dossier (`dossier_id`) : la nuit, seule si sûre, sinon question. | `_coeur/index.js` `rattacher` (entretien de nuit, `_tri.js` `entretienListe`) |
| M6 | Écran Dossiers : **une seule liste** « Dossiers » (plus de Projets / Suivis / À trier). | `public/jour.js` `projets()`, `_coeur/api.js` vue `projets` |

### Tâches
| # | Règle | Où |
|---|---|---|
| T1 | 3 états : Aujourd'hui / une date / « Un jour ». Un retard reste visible. | `_coeur/regles.js` |
| T2 | Titre = verbe + objet, 60 caractères. | `mcp.js` `ajouter_tache`, `_coeur/texte.js` (`_titres.js` retiré par RET5, C89) |
| T3 | Ne plus suivre une tâche = **Effacer** (jamais supprimée : historique). | `public/jour.js` menu, `_coeur/index.js` `supprimerTache` |
| T4 | Doublons : réunis seuls si sûrs à **90 %** (`CERTITUDE_MIN`), sinon question Oui/Non. Rien n'est effacé. | `_coeur/juge.js`, `_coeur/index.js` `nettoyerDoublons` / `reunirTaches` |
| T5 | Commentaire = simple note, recopiée dans l'historique de la fiche du dossier ; ne ferme rien. | `_coeur/api.js` `commentaire`, `_coeur/miroir.js` |
| T6 | « Fait » n'est affiché que si l'action a réussi (sinon la case se décoche). | `public/jour.js` `faite()` |

### Attentes et échéances
| # | Règle | Où |
|---|---|---|
| R1 | Prochaine relance par défaut : **5 jours ouvrés** (écran, cœur, outils de Claude, ancienne base). | `_coeur/regles.js` `prochaineRelanceParDefaut`, `_relances.js`, `mcp.js` |
| R2 | Une seule attente par personne et sujet (même → pas recréée ; doute → question). | `_coeur/pont.js` `verdictRelance`, `_coeur/juge.js` |
| R3 | Avant de fermer une attente, l'IA **lit la réponse** : réponse → fermée ; accusé de réception → reste ouverte ; question → fermée + tâche « X demande : … » ; doute → question. | `_tri.js` `lireAvantFermer` |
| R4 | Réponse déposée sur un site (impots.gouv, Ameli, AG2R, CAF, Urssaf, ANTAI) → tâche « Lire / Vérifier sur X », attente repoussée de 7 jours. | `_coeur/sites.js` |
| R4b | Document annoncé sur un extranet (syndic, agence, banque…, 03/12 soir) → tâche « Récupérer le document déposé par X » dans 3 jours ouvrés, avec le lien du site ; une seule fois par mail. | `_coeur/sites.js` `documentDepose` |
| R5 | Après 2 relances sans réponse : **une question** (Relancer encore / Appeler / Attendre 2 semaines / Abandonner), pas reposée avant 14 jours. | `_coeur/index.js` `deciderRelances` (entretien de nuit) |
| R6 | Échéance : « Continuer » (mail, appel, déplacement, attendre une réponse, autre → tâche demain dans le même dossier, échéance à J+7) ou « Finir ». « Attendre une réponse » ne ferme l'échéance que si l'attente est vraiment créée. | `_coeur/api.js` `continuer` |
| R7 | Ne plus suivre une attente = **Abandonner**. | `public/jour.js`, `_coeur/api.js` `relance_abandon` |
| R8 | Brouillons « Préparer la relance » / « Préparer la réponse » : brouillon Outlook dans le fil, Century Gothic 12, style Franck, **jamais envoyé**. | `_coeur/relanceBrouillon.js`, `_coeur/brouillons.js`, `relance.js` |
| F1 | Une attente = des **éléments** pris dans son titre « Qui : A, B et C » (un par chose attendue). Signer ou payer = tâche, jamais un élément attendu. | `_fermeture.js` `elementsDe`, `mcp.js` `ajouter_relance` |
| F2 | Un élément est **coché seul**, quel que soit le fil : fichier rangé (OneDrive) portant ses mots, daté après l'envoi ; ou mail de la même société (même adresse ou domaine, ou nom de la société = morceau du domaine ; jamais gmail/orange…, ni une ville : ville-arles.fr ≠ SIP Arles) avec la pièce ou la réponse complète. Accusé de réception, promesse (« je vous l'envoie demain »), texte cité ou logo seul ne cochent rien. | `_fermeture.js` `evaluerElement`, `config/fermeture.json` |
| F3 | Chaque élément coché est écrit dans les Notes de l'attente (« ☑ élément — preuve (jj/mm) ») ; tous cochés → attente fermée seule + ligne de journal « Attente fermée seule ». | `_fermeture.js` `passerAttentes` |
| F4 | Attente sur un mail resté en **brouillon** (dit dans l'attente) → tâche « Envoyer … », pas d'attente. Ne pas trouver le mail envoyé ne prouve rien (site impots.gouv, lettre, autre boîte) : l'attente reste ouverte (rattrapage du 04/12 : 3 fermées à tort). | `_fermeture.js` `evaluerAttente` |
| F5 | Doute (preuve partielle) → **une** question qui cite le fichier ou le mail trouvé et sa date : « Fichier « X » le jj/mm : ça règle « élément » ? ». Jamais « c'est la même attente que… ». | `_fermeture.js`, `_coeur/guichet.js` |
| F6 | Question encore ouverte sur une attente déjà fermée → « Traité » seule, jamais montrée. Passe chaque heure (6h–24h) sur 12 attentes (`op=attentes`). | `_coeur/guichet.js` `reponseExistante`, `.github/workflows/memoire.yml` |

### Questions
| # | Règle | Où |
|---|---|---|
| QA | **Un seul guichet** (04/12) : toute question de l'accueil (cœur, tri des mails, robots, fiches du matin, Claude, anciennes questions du Coach Notion) passe par `guichet().poser`. Aucun autre module n'écrit dans `qg_questions` ni ne crée de ligne Coach dans Notion (test de contournement). | `_coeur/guichet.js`, `_coeur/index.js` `poserQuestion`, `tests/guichet.test.js` |
| QB | **Avant de poser, chercher la réponse** : journal (ligne qui cite la question, ou décision sur le même sujet), fiche (« RÉGLÉ jj/mm », sujet clos), mail envoyé ou tâche cochée sur le même mail / fil, fil Outlook qui a avancé, même question déjà répondue. Réponse trouvée → pas posée ; déjà ouverte → « Traité » seule + ligne de journal qui dit pourquoi. Exceptions : rendez-vous et questions périodiques (relance après 2 essais, « Un jour », étape du jour) peuvent revenir. | `_coeur/guichet.js` `reponseExistante`, `trier` |
| QC | **Doublons réunis** : même mail, même fil ou même attente → une seule question ; la réponse vaut pour toutes. | `_coeur/guichet.js` `clesFusion`, `apresReponse` |
| QD | **Une seule question à la fois**, file triée par urgence (échéance, puis date) ; « N autres en attente ». | `_coeur/api.js` `fileQuestions`, `public/jour.js` `questions` |
| QE | **Question claire, réponse Oui ou Non seulement** (Franck, 04/12) : qui a écrit, objet du mail, date et heure, ce que Oui et Non déclenchent, mots simples. Une question à plusieurs boutons devient une question fermée (ex. « Je te remets la relance à faire aujourd'hui ? ») ; Non = le choix prudent (rien n'est jeté). Rapprochements sans mot commun fermés seuls. | `_coeur/guichet.js` `ouiNon` / `preparer` / `effets`, `_coeur/api.js` `presenter` |
| QF | **Réponse enregistrée tout de suite** : journal (Décision), fiche « RÉGLÉ jj/mm : … », étape retirée ; jamais reposée. Une réponse donnée à Claude (`retenir`, `maj_dossier`, `noter_journal`) ferme aussi la question. | `_coeur/guichet.js` `apresReponse`, `fermerParClaude`, `mcp.js` |
| QG | **Ne demander que l'introuvable** ; un sujet « RÉGLÉ » n'est jamais rouvert par une question. | `_coeur/guichet.js` |
| Q5 | Revue du dimanche 18 h : expéditeurs douteux, « Un jour » > 30 j, objectifs de fin, dossiers immobiles ; 5 au plus. | `_coeur/revue.js` |

### Mails
| # | Règle | Où |
|---|---|---|
| E1 | Mail reçu → tâche seulement s'il demande une action ; la tâche naît dans le cœur, un seul exemplaire par mail ; mails automatiques d'une même adresse = une seule tâche. | `_tri.js`, `_mailtache.js` `tacheDuMail` |
| E2 | Mail envoyé → l'outil décide s'il attend une réponse (sûr → attente, doute → question). | `_tri.js` |
| E3 | Tâche d'un mail cochée seule quand Franck a répondu dans le fil ou terminé le drapeau (Notion **et** cœur). | `_mailtache.js` `cocherTachesRepondues` |
| E4 | Rangement prudent : lu avant rangé, sauf expéditeurs « sans intérêt » ; une adresse que Franck a dit garder n'est **jamais** rangée en pub. | `_tri.js` |
| E6 | Date limite écrite dans un mail (03/12) : à plus de 7 jours → **échéance** (date butoir) + tâche datée 7 jours avant ; à 7 jours ou moins → tâche datée la veille ; date floue → rien de plus (tâche du jour). Claude crée aussi une échéance (`ajouter_relance` avec `date_limite`). | `_tri.js` (champ `limite`), `_mailtache.js` `planDuMail`, `mcp.js` `ajouter_relance` |
| E7 | Dossier **« À ranger »** (03/12 soir) : Franck y met les mails déjà vus pour vider sa boîte tout de suite. Mon QG les **analyse comme la boîte** (IA, tâches, rendez-vous, réponses attendues, pièces jointes rangées, faits notés sur les fiches, documents à récupérer), puis les range tout de suite, lus ou non (pub → Sans intérêt, règle → son dossier, action → tâche + « À traiter », sinon Archive). Expéditeur rangé à la main sans tâche ni dossier → question « je range ou je garde ? » à la revue du dimanche (de moins en moins de rattrapage). Même rangement pour un mail de « À traiter » à coche verte. | `_tri.js` (`aRanger`), `_coeur/revue.js` `noterDouteux` |
| E8 | Pub évidente non lue (03/12 soir) : jugée pub par l'IA + envoyée en masse (lien de désabonnement) + aucun mot de facture, paiement, contrat, impôt… → Sans intérêt sans attendre la lecture. Les autres non lus restent (E4). | `_tri.js`, `_coeur/regles.js` `TRANSACTIONNEL` |
| E9 | Un seul tri à la fois (verrou de 65 s dans le cœur) ; une étape secondaire ne démarre plus après 45 s, pour que la fin du tri soit toujours enregistrée. « Documents attendus » au plus toutes les 2 h ; si un passage a reporté une étape de fin (tâches répondues, rappels, drapeaux, mails à valider…), le suivant saute « documents attendus » et « questions » pour leur laisser la place (04/12). | `_tri.js` `trierMails`, `_coeur/base.js` `prendreVerrou` |
| E5 | Le tri (`/api/tri`) demande une session connectée ou le jeton du robot GitHub ; sinon refusé. Le rangement de nuit et l'entretien ne partent que des horaires Vercel, par une fonction sans adresse publique (D7, 22/12). | `api/_tri_route.js`, `api/tri-horloge.js` |

### Agenda et principes
| # | Règle | Où |
|---|---|---|
| P1 | Une seule vérité : Supabase (cœur). Notion = copie, jamais relue par l'organisation depuis RET3 temps 1 (C91) ; copie coupée au temps 2 (réglage `notion.copie`, après la refonte compta) ; le Journal reste dans Notion. Outlook = vérité agenda et mails. L'écran, Claude et le tri écrivent d'abord dans le cœur (03/12). | `_coeur/`, `_coeur/claude.js`, `_coeur/miroir.js` |
| P2 | Rendez-vous : Outlook seul agenda ; jamais posé sans prévenir (sauf mail qui confirme jour + heure : posé avec Annuler) ; jamais deux fois ; pas de chevauchement sans accord. | `_coeur/index.js` `verifierRendezVous`, `_tri.js` |
| P3 | Seul Franck envoie, supprime, paie. Rien n'est supprimé (archivé / historique). Exceptions accordées par Franck : « Sans intérêt » de plus de 30 jours (150 par nuit) et, depuis le 03/12 soir, pub / avis de connexion / code qu'il a lui-même mis dans « À ranger » → « Éléments supprimés » (récupérable dans Outlook). | partout, `_tri.js` |
| P4 | Pas de limite muette : une limite atteinte est dite (voir audit, points restants). | — |
| P5 | Vercel : formule payante depuis le 28/12/2026 (dépassement coupé à 1 $), à arrêter le 27/01/2027 pour revenir à la gratuite (Hobby), limites à tenir dès maintenant, par 30 jours : 4 h de calcul et 10 Go ; aucune lecture en masse par l'appli (C191) ; une construction par jour au plus, la nuit (28/12/2026), aucune pour les documents et les tests, main seule. Aucun autre paiement sans accord. | `scripts/cadence.mjs`, `.github/workflows/recette.yml`, `vercel.json` |

### Comptabilité et méthode (04/12)
| # | Règle | Où |
|---|---|---|
| C1 | **Zéro écart** : un chiffre qui ne tombe pas juste est signalé, même d'1 centime. Un écart n'est accepté qu'avec sa cause écrite (`ecartsExpliques` : libellé, année, montant en centimes, cause). | `api/_commun.js` `controleCommun`, `api/_fci.js`, `config/commun.json` |
| C2 | Les biens, sociétés, dossiers, documents attendus et chiffres de référence sont de la **configuration** (`config/*.json`), jamais du code. Ajouter un bien = l'ajouter dans `config/lmnp.json`. | `api/_config.js`, `tests/config.test.js` (garde « écrit en dur ») |
| C3 | Le **relevé bancaire fait foi** : un montant lu sur un scan qui diffère du relevé est remplacé par celui du relevé, l'écart est tracé. | `api/_controles.js` `retenirMontant` |
| C4 | Une case « reçu » a toujours sa **preuve** (fichier, pointage ou décision écrite) ; sinon anomalie `recu_sans_preuve`. | `api/_autocontrole.js` |
| C5 | Un point réglé ne ressort jamais ; une question dont la réponse existe n'est pas posée. | `api/_reglees.js` |
| C6 | Toute **décision** de Franck (écrite ou dite à l'oral) est notée par `noter_journal` avant la réponse, et `retenir` est appelé avant la réponse finale. | `api/mcp.js` (instructions), `lire_en_premier` |
| C7 | Document, fait passé : **chercher d'abord** (`chercher_document`, `memoire`), jamais répondre de mémoire. | `api/_regles.js`, `tests/carte.test.js` |
| C8 | Un seul exemplaire du code (pas de copie `code/`, `pb/`…) ; un fichier de code ne dépasse pas 700 lignes, les gros existants ne grossissent plus. | `tests/garde-fous.test.js` |
| C9 | Mise en ligne seulement par `main` (les branches `claude/` ne créent pas de version Vercel) ; 12 fonctions au plus. | `vercel.json`, `tests/garde-fous.test.js` |
| C11 | **Carte toujours complète** : tout fichier ajouté dans `api/`, `public/`, `robots/`, `pc/`, `scripts/`, `outils/`, `config/` ou `.github/workflows/`, et tout outil Claude, est écrit dans `docs/CARTOGRAPHIE.md` ou `docs/INDEX-FICHIERS.md` (une ligne de rôle) dans le même changement ; une ligne d'index qui désigne un fichier disparu est retirée. | `tests/cartographie.test.js` |
| C10 | Avant toute nouvelle règle : chercher l'ancienne règle (ce fichier, code, tests) et la rayer en section 2 dans le même changement. | ce fichier |
| C12 | **Double lecture** (05/12) : un chiffre lu dans un document (scan, avis, déclaration) n'est sûr qu'après une seconde lecture (`montant_relu`) ; deux lectures différentes = rien n'est noté ; une seule lecture = « à relire » dans le pointage. | `api/_gestion.js` `noterChiffre`, `chiffresARelire` |
| C13 | **Règle fiscale datée** (05/12) : chaque règle de `config/fiscalite.json` a sa source, sa date de contrôle (`verifieLe`) et les années de revenus confirmées (`annees`) ; sinon elle est montrée « à revérifier » sur l'écran perso. | `api/_veille.js` `reglesAVerifier` |
| C14 | **Loi en discussion** (05/12) : une loi de finances non publiée est suivie (`loiFinances` : statut, prochaine étape, mesures, effet pour Franck) mais ne s'applique pas ; étape passée ou suivi de plus de 30 jours = alerte sur l'écran perso. | `api/_veille.js` `suiviLoiFinances` |
| C15 | **Date limite** (05/12) : chaque déclaration a sa date dans `config/calendrier.json` ; non publiée, elle est calculée par la règle de la loi et dite « à confirmer » ; en retard ou à moins de 30 jours, elle sort dans `ma_journee`. | `api/_calendrier.js` `echeances`, `dateLiasse` |
| C16 | **Copie de test = registre réel** (05/12) : `tests/donnees/registre-2026.json` (chiffrée dans le dépôt, mode d’emploi en tête de `tests/aide-registre.js`) est refaite depuis le vrai registre, son empreinte écrite dans `config/lmnp.json › copieTest` ; à chaque lecture, un écart avec le vrai registre sort « copie_test_perimee » dans `autocontrole.entretien` (sans effet sur les chiffres). | `api/_copie_test.js`, `api/_lmnp.js` `chiffresLMNP` |
| C17 | **Sauvegarde restaurée** (05/12) : une sauvegarde ne compte que si elle se restaure ; chaque nuit `scripts/restaurer-sauvegarde.sh` la charge dans une base vide et compare, sinon le robot échoue. | `scripts/restaurer-sauvegarde.sh`, `.github/workflows/sauvegarde.yml` |
| C18 | **Avant dépôt** (05/12) : avant de déposer, l'écran perso donne un feu par déclaration ; rouge = ne pas déposer ; une déclaration pas encore préparée n'est jamais verte. | `api/_avant_depot.js` `avantDepot` |

## 2. Règles remplacées (ne plus appliquer)
| Ancienne règle | Date | Remplacée par | Retirée du code |
|---|---|---|---|
| Attente fermée seulement par une réponse dans le **même fil** de mails (`reponseFerme`, `certitudeReponse`) : un document ou une réponse dans un autre fil laissait l'attente ouverte | — | F1–F6 (éléments cochés quel que soit le fil) | 04/12 (code du même fil gardé, complété par `_fermeture.js`) |
| Tolérance d'1 € dans le contrôle des chiffres communs (`<= 100` centimes) | 20/11 | C1 (zéro écart, cause écrite) | 04/12 |
| Bilan FCI juste « à 1 € près » | 20/11 | C1 | 04/12 |
| Biens, contrats et chiffres écrits dans le code (`BIENS`, `SOCIETES`, `DONNEES_CLOSE`…) | — | C2 (`config/*.json`) | 04/12 |
| Dossiers triés en « Projets / Suivis / À trier » (`genre` d'un dossier, `suivisAFermer`) | 27/11 | M1, M6 (03/12) | 03/12 |
| `creerDossier` / `cloreDossier` / table `qg_dossiers` comme porte d'écriture | 26/11 | M2, M3 (`objectifDossier`, `finirDossier`) | 03/12 (table gardée vide) |
| Jusqu'à 3 questions sur l'accueil | 26/11 | QD (une seule) | 03/12 |
| Questions posées par le coach Notion en plus du cœur | 26/11 | QA (guichet unique) | 04/12 |
| Q1–Q4 du 03/12 (une à la fois, « expirée » avant affichage, présentation, coach muet si cœur actif) : contournées par le Coach du matin, les fiches et Claude | 03/12 | QA–QG | 04/12 |
| Question du Coach écrite dans le journal Notion (Type Coach, Statut « À valider ») | — | QA : `noter_journal` type Coach → guichet | 04/12 |
| Prochaine relance à 7 jours (outils de Claude, ancienne base) | — | R1 (5 jours ouvrés) | 03/12 |
| Cases 1-4 (Tout de suite / Important pas pressé / Vite fait / Peut attendre) comme classement principal | — | T1 (3 états). Le champ reste dans Notion, facultatif | descriptions 03/12 |
| « Jamais de tâche pour répondre à un mail » (outil `ajouter_tache`) | — | E1 (tâche « Préparer la réponse » créée par le tri) | 03/12 |
| Bouton « Abandonner » sur une tâche | — | T3 « Effacer » | 03/12 |
| « Mails version simple : plus d'attentes créées seules depuis les mails » | 08/11 | E2 (refonte 26/11) | 26/11 |
| Gros dossiers permanents (LMNP, impôts, FCI, Chelsy) dans les dossiers du QG | — | Outils à part « Mes comptes » (02/11) | 02/11 |
| Claude écrit d'abord dans Notion, le cœur reçoit une copie (`pont.js`) | 27/11 | P1 (cœur d'abord) | 03/12 |
| La voix route les vraies questions vers « demander à Claude » | — | Q6 (Claude coupé le 04/11) | 03/12 |
| Ancien écran (Notion) gardé pendant la transition | 27/11 | Un seul écran : `public/jour.js` | 03/12 (retiré) |
| Voix directe Gemini Live (Q6 : demande notée pour Claude ; rendez-vous vocal vérifié) | 01/11 | Dictée du bouton micro + Siri | 03/12 (retirée, décision de Franck) |
