# Matrice exigence → code → test de l'organisation (version 1, 07/12/2026)

Source des exigences : `docs/CAHIER-DES-CHARGES-AGENDA.md` v1.0 (80 exigences, validées le 07/12) ; plan de tests :
`docs/PLAN-TESTS-AGENDA.md` (règle RA-4). Fichier séparé de `docs/MATRICE-EXIGENCES.md` (compta, hors périmètre).
Mise à jour dans le même changement que le code (skill fabrication-appli, § 4).

État du **code** : `fait` (code + test qui passe), `partiel` (une partie seulement ; le test d'acceptation dit ce qui
manque), `manque` (rien de testé). Colonne **Réel** : vérifié sur les vraies données, ou « non mesuré ».
Corrections du plan de tests (PO5) appliquées : TAC3, REL8 et DOS1 ne citent plus des tests de la compta ou de l'ancien
Coach ; GAR2 est partiel ; ORA2 a un test partiel. `tests/matrice-agenda.test.js` vérifie : mêmes numéros que le cahier,
états connus, fichiers cités qui existent, un test et un fichier de code pour `fait`, un test d'acceptation sinon.

| N° | Exigence | État | Tests existants | Test d'acceptation à écrire | Code | Réel | Prio |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GAR1 | Tâches, attentes, dossiers et questions vivent dans le cœur (une seule vérité) | fait | tests/coeur.test.js, tests/schema.test.js |  | api/_coeur/base.js, api/_coeur/index.js | non mesuré | M |
| GAR2 | Une tâche due ou en retard reste en tête de la journée, « en retard (n j) » | partiel | tests/coeur.test.js | la tâche due reste en tête et affiche « en retard (n j) » (PO5) | api/_coeur/api.js | non mesuré | S |
| GAR3 | Une échéance entre dans la journée la veille, « demain dernier délai » | fait | tests/coeur.test.js |  | api/_coeur/api.js | non mesuré | S |
| GAR4 | Une date limite lue dans un mail crée seule une échéance (et sa tâche) | fait | tests/mails.test.js, tests/claude.test.js |  | api/_mailtache.js | non mesuré | S |
| GAR5 | Rendez-vous confirmé par mail posé seul avec « Annuler » ; sinon une question | fait | tests/rdvmail.test.js, tests/rdvfait.test.js |  | api/_rdvmail.js | non mesuré | S |
| GAR6 | Pub évidente rangée dans « Sans intérêt » (factures gardées) ; mail réglé sorti de la boîte | fait | tests/coeur.test.js, tests/memoire.test.js |  | api/_tri.js | non mesuré | S |
| GAR7 | Un dossier sans objectif de fin est une tâche | partiel | tests/coeur.test.js | un dossier sans objectif de fin devient une tâche (le test actuel ne vérifie que l’objectif gardé) | api/_coeur/fiches.js | non mesuré | S |
| GAR8 | Fermeture d'une attente seulement sur preuve (F1 à F6) | fait | tests/fermeture-auto.test.js, tests/relances-recherche.test.js |  | api/_fermeture.js | partiel : essai à blanc du 07/12 sur les 10 vraies attentes, 0 fermeture fausse | M |
| GAR9 | Tri des mails 5 fois par jour + alerte à l'arrivée d'un mail | partiel | tests/tri-budget.test.js | 5 passages par jour (cron de tri-mails.yml) et alerte à l’arrivée d’un mail (/api/notif) vérifiés par test ; aujourd’hui seule la coupure à 60 s est testée | api/_tri.js, .github/workflows/tri-mails.yml | passages verts de tri-mails.yml | S |
| GAR10 | Mémoire de Mon QG (mails, fiches, journal, fichiers, discussions) | fait | tests/memoire.test.js |  | api/_souvenirs.js | non mesuré | S |
| GAR11 | Copie de la base chaque nuit, restaurable à l'identique | fait | tests/restauration.test.js |  | .github/workflows/sauvegarde.yml | passage du 07/12 (artefact de sauvegarde) | S |
| REL1 | Avant de préparer une relance, Mon QG cherche la réponse depuis l'envoi : même fil, même personne, même société, document rangé | fait | tests/relances-recherche.test.js, tests/fermeture-auto.test.js |  | api/_fermeture.js, config/fermeture.json | à blanc le 07/12 : 10 vraies attentes, inventaire réel des documents et vrais mails reçus depuis chaque envoi (0 fermeture fausse) ; en production le 08/12 (revue REL4) : 11 vraies attentes, 0 fermeture fausse ; 2 questions fausses (mail venu d’une ancienne adresse de l’utilisateur) corrigées par C17 | M |
| REL2 | Réponse sûre trouvée : l'attente passe « Répondu », avec une ligne au journal et « Annuler » | partiel | tests/relances-fermeture.test.js | écran « Fait seul » avec le bouton Annuler (le retour en arrière n’existe que côté serveur) | api/_coeur/faitSeul.js, api/_fermeture.js, api/_cascade.js | non mesuré : écran « Fait seul » pas encore fait | M |
| REL3 | Doute : une question « Toujours d'actualité ? » (Oui/Non) au guichet, jamais une fermeture | fait | tests/relances-fermeture.test.js, tests/coeur.test.js |  | api/_fermeture.js, api/_coeur/ecrire2.js, api/_coeur/guichet.js, api/_coeur/api.js | texte de la question : spec § 4.10 (« Tu as déjà reçu A de X ? »), qui précise le « Toujours d’actualité ? » du cahier ; à blanc le 07/12 : question de l’avis La Poste du 24/11 et du mail du support d’un hébergeur ; en production le 08/12 : 4 questions posées par la revue, dont 2 fausses retirées par C17 | M |
| REL4 | Le jour de la mise en ligne, toutes les attentes ouvertes passent par REL1 ; les doutes sont étalés (QUE5) | partiel | tests/relances-mise-en-ligne.test.js | étalement des doutes sur plusieurs jours (QUE5), non couvert par le test | api/_fermeture.js, api/home.js, .github/workflows/migration-elements.yml | mesuré le 08/12 : migration 9 attentes (comparaison bonne, drapeau posé), revue 11 attentes en 25 s, 0 fermeture seule, 4 questions | M |
| REL5 | Relance due 5 jours ouvrés après l'envoi ou la relance précédente, jours fériés compris | fait | tests/jours-ouvres.test.js |  | api/_coeur/dates.js, api/_coeur/regles.js | non mesuré | S |
| REL6 | Le jour dû, et seulement si REL1 n'a rien trouvé, le brouillon de relance est préparé seul dans Outlook ; en cas de doute, pas de brouillon : la question REL3 est mise en file | partiel |  | le jour dû, sans réponse trouvée, un brouillon de relance est prêt dans le fil | api/_coeur/relanceBrouillon.js | non mesuré | M |
| REL7 | Après 2 relances sans réponse : question « Tu l'appelles ? », pas reposée avant 14 jours, au lieu d'une 3e relance | partiel |  | après 2 relances : « Tu l’appelles ? », pas reposée avant 14 jours |  | non mesuré | S |
| REL8 | Un mail envoyé qui attend une réponse crée l'attente seul si c'est sûr ; sinon une question | partiel |  | un mail envoyé sûr crée l’attente, sinon une question (tests/suivi.test.js porte sur la compta, PO5) | api/_tri_envois.js | non mesuré | S |
| REL9 | Un seul mécanisme « reçu » pour le bouton, la réponse trouvée et l'outil Claude | manque |  | bouton, réponse trouvée et outil Claude passent par la même fonction « reçu » |  | non mesuré | M |
| REL10 | Les « documents attendus » d'un dossier (`maj_dossier`) deviennent une attente avec ses éléments | manque |  | un document attendu d’un dossier devient une attente avec ses éléments |  | non mesuré | S |
| REL11 | Les autres délais de 7 jours s'alignent sur 5 jours ouvrés (`_tri_envois.js:238`, `sites.js`, outils), sauf « Continuer » une échéance | manque |  | les délais de 7 jours restants passent à 5 jours ouvrés |  | non mesuré | S |
| TAC1 | Un mail ne crée une tâche que s'il vient d'une vraie personne | partiel | tests/mails.test.js | un mail d’un robot ne crée jamais de tâche (recette sur vrais mails) | api/_tri.js | non mesuré | M |
| TAC2 | Les tâches que les robots font pour eux-mêmes vont au journal technique, plus dans la liste de Franck | manque |  | 0 tâche de source robot dans la journée ; 100 % visibles au journal technique |  | non mesuré | M |
| TAC3 | Doublons : dans `api/_coeur/texte.js` (lignes 8-9), le seuil « même tâche » passe de 0,8 à 0,9 (au-dessus, pas de 2e tâche) ; le seuil « ressemblante » reste à 0,5 (tranche de TAC9). `api/_liens.js` (rattachement à un dossier) n'est pas touché | partiel |  | seuil « même tâche » dans api/_coeur/texte.js (tests/doublons.test.js porte sur la compta, PO5) | api/_coeur/texte.js | non mesuré | M |
| TAC4 | Retard de plus de 7 jours : retour dans « Un jour », sauf échéance, avec « Annuler » | manque |  | 5 cas : 5 bons ; ligne au journal |  | non mesuré | S |
| TAC5 | Une tâche sans date va dans « Un jour » | partiel |  | 0 tâche sans date dans la journée |  | non mesuré | S |
| TAC6 | Tâche depuis 30 jours dans « Un jour » : question Oui/Non « Je la remets dans une semaine ? » ; rien n'est jeté sans Franck | manque |  | question le 31e jour, une seule fois |  | non mesuré | C |
| TAC7 | Tâches et relances dues dans une seule liste | manque |  | une seule liste à l'écran |  | non mesuré | S |
| TAC8 | Ordre de la liste, règle unique : ton ordre à la main, puis le retard, puis la date limite | manque |  | 3 cas : 3 bons |  | non mesuré | S |
| TAC9 | Tâches ressemblantes de 50 à 90 % : regroupement proposé dans les 24 h, une question à la fois | manque |  | paires de 50 à 90 % ouvertes plus de 24 h sans question = 0 |  | non mesuré | M |
| TAC10 | « Effacer » remplace « abandon » sur les tâches (`modifier_tache`, `_outils_aides.js:306`, `_outils_dossiers.js:204`) | manque |  | 0 « abandon » côté tâches |  | non mesuré | S |
| QUE1 | Une seule question affichée à la fois, toutes sources confondues (guichet unique) | fait | tests/guichet.test.js |  | api/_coeur/guichet.js | non mesuré | M |
| QUE2 | Forme d'une question : Oui/Non, 20 mots au plus, sans abréviation | partiel |  | 100 % des modèles de question passent la règle |  | non mesuré | M |
| QUE3 | Une question répondue n'est jamais reposée | partiel | tests/guichet.test.js | une question répondue n’est jamais reposée, toutes sources | api/_coeur/guichet.js | non mesuré | M |
| QUE4 | Bouton facultatif « pas claire » sur chaque question | manque |  | bouton présent, compté par MES2 |  | non mesuré | M |
| QUE5 | 5 questions par jour au plus, toutes sources (REL3, REL4, REL7, TAC6, TAC9, DOS4) ; le reste attend le lendemain | manque |  | ≤ 5 par jour |  | non mesuré | M |
| QUE6 | Une question qui parle d'un mail ou d'un document en donne le lien | partiel |  | 100 % des questions concernées |  | non mesuré | S |
| ECR1 | Le matin, l'accueil montre d'abord les 3 premières tâches de la liste (ordre TAC8) | manque |  | 3 tâches en tête |  | non mesuré | M |
| ECR2 | L'accueil tient en 7 lignes au plus, iPhone de Franck, texte au plus grand, sans défiler | manque |  | ≤ 7 lignes (plafond provisoire, revu à l'étape 3) |  | non mesuré | M |
| ECR3 | Écrans redessinés d'après un comparatif d'au moins 3 applis du marché, maquette validée par Franck avant le code | manque |  | comparatif et maquette signés à l'étape 3 |  | non mesuré | S |
| ECR4 | Compteur qui avance et petite animation à chaque tâche, dossier ou journée finis | manque |  | animation ≤ 1 s, jamais bloquante |  | non mesuré | S |
| ECR5 | « Idées » derrière un lien, pas sur l'accueil | manque |  | 0 idée sur l'accueil |  | non mesuré | C |
| ECR6 | « Métriques » retiré de l'écran, mesures gardées en coulisse | manque |  | 0 lien Métriques à l'écran |  | non mesuré | S |
| ECR7 | Ligne « N'oublie pas », à l'essai quelques jours, retirable par un seul réglage | manque |  | un réglage l'enlève |  | non mesuré | C |
| AGE1 | Une chose à heure précise devient un vrai rendez-vous Outlook | partiel |  | 100 % des heures précises dans Outlook |  | non mesuré | S |
| AGE2 | Rappel 1 h avant seulement | partiel |  | un seul rappel, 60 min avant |  | non mesuré | S |
| AGE3 | Le bouton rendez-vous ouvre l'agenda de l'iPhone, ou Outlook du PC sur l'ordinateur | manque |  | 2 cas (iPhone, PC) : 2 bons |  | non mesuré | S |
| AGE4 | La ligne « Cette semaine » de l'accueil reste (`semaineAVenir`, `api/_coeur/api.js:271`), testée sans passer par le brief, **avant** RET1 | partiel |  | test vert sur le champ `semaine` de l'accueil |  | non mesuré | S |
| DOS1 | Seulement les dossiers en cours sur l'accueil | manque |  | seulement les dossiers en cours sur l’accueil (tests/dossiers.test.js porte sur l’ancien rythme du Coach, PO5) |  | non mesuré | S |
| DOS2 | Page dossiers en 3 groupes : en cours, en attente, pas commencés | partiel |  | chaque dossier dans un seul groupe |  | non mesuré | S |
| DOS3 | Barre d'avancement par dossier | manque |  | barre = étapes faites / étapes |  | non mesuré | S |
| DOS4 | Dossier sans prochaine étape depuis 7 jours : « On ajoute une étape ? » | manque |  | question le 8e jour, une fois |  | non mesuré | C |
| DOS5 | Le mot « dossier » partout : écran, outil `mes_projets` et champ « projet » renommés | manque |  | 0 « projet » ni « sujet » visible ou dans les noms d'outils |  | non mesuré | C |
| MAI1 | Un mail s'ouvre dans l'appli Outlook (iPhone ou bureau), jamais Outlook web ; si l'iPhone ne sait pas ouvrir le mail précis, Outlook s'ouvre sur sa recherche (faisabilité vérifiée à l'étape 4) | partiel | tests/outlookpc.test.js, tests/liens.test.js | le lien ouvre l’appli Outlook, jamais Outlook web | api/_outlookpc.js, api/_liens.js | non mesuré | S |
| MAI2 | En-tête de `tri-mails.yml` aligné sur l'horaire réel (aujourd'hui « 30 minutes » et « 7 h à 23 h ») | fait | tests/orga-robots.test.js |  | .github/workflows/tri-mails.yml, .github/workflows/memoire.yml | en ligne le 08/12 ; passages réels à vérifier dans GitHub le 09/12 | S |
| MAI3 | Heures du tri revues selon le fuseau de Franck | fait | tests/orga-robots.test.js |  | config/organisation.json, .github/workflows/tri-mails.yml | décision G58 ; en ligne le 08/12 ; 1er passage à 0 h UTC (7 h en Thaïlande) à vérifier le 09/12 | C |
| ORA1 | Le micro ne coupe pas pendant une pause ; si Safari coupe, reprise seule et texte gardé | fait | tests/micro.test.js |  | public/micro.js, public/jour.js | non mesuré (essai iPhone et PC : recette RA-3, RA-4) | M |
| ORA2 | Une demande Siri pour Claude attend que Franck ouvre Claude | partiel | tests/coeur.test.js | une demande Siri attend l’ouverture de Claude (test actuel partiel, PO5) | api/_coeur/siri.js | non mesuré | S |
| ORA3 | Parler librement : phrase courte rangée sans IA, longue par un modèle rapide | fait | tests/coeur.test.js |  | api/_coeur/oral.js | non mesuré | S |
| CLA1 | Consigne du connecteur (`mcp.js:54`) : Claude répond en 3 lignes au plus avec le lien du mail ou du document dont il parle | partiel |  | consigne présente |  | non mesuré | S |
| RET1 | Retirer le brief (`fabriquerBrief`, outil `mon_brief`, workflow `secours-gemini`), après AGE4 | manque |  | AGE4 reste vert |  | non mesuré | S |
| RET2 | Retirer les réponses préparées par Claude (`_direct.js` partie réponses dont l'envoi `envoyerReponse`, workflow `mails-claude`, ops `amails` / `reponses`) ; la tâche « Préparer la réponse » reste | manque |  | workflow et ops absents ; tâche présente |  | non mesuré | S |
| RET3 | Arrêter la copie vers Notion, après avoir déplacé dans le cœur ce que Claude y lit encore | manque |  | lectures Notion restantes = 0 avant coupure |  | non mesuré | S |
| RET4 | Retirer la consigne « un document rédigé est aussi rangé en brouillon Outlook » (`mcp.js:54`) ; la fiche du dossier garde le document | manque |  | consigne absente |  | non mesuré | S |
| RET5 | Retirer l'ancien écran, le coach du matin et les workflows morts, après relevé des appels réels | manque |  | 0 appel dans les journaux Vercel sur 7 jours avant retrait |  | non mesuré | C |
| RET6 | `_rappels.js` : retirer les doubles des tâches, garder les vrais rendez-vous | manque |  | AGE2 reste vert |  | non mesuré | S |
| RET7 | Retirer les « Objectifs » du journal | manque |  | 0 type Objectif créé |  | non mesuré | C |
| RET8 | Retirer la phrase « dès qu'il est testé » de `_regles.js` (mise en ligne une fois par lot) | manque |  | phrase absente |  | non mesuré | S |
| DON1 | Si une source D1, D3, D4 ou D6 ne répond pas, l'écran le dit en clair (colonne « Si elle manque ») ; jamais une liste vide ni un faux zéro | manque |  | 4 pannes simulées : 4 messages justes |  | non mesuré | M |
| DON2 | Inventaire des documents plus vieux que 48 h : aucune fermeture sur « pas de document » ; « documents non vérifiés depuis … » | manque |  | 0 décision prise sur un inventaire périmé |  | non mesuré | S |
| MES1 | Raison facultative en un appui quand Franck efface ou ferme (déjà répondu, en double, tâche fausse, pas claire, mauvais dossier) ; sans appui = « non classé », classé par Claude au contrôle | manque |  | 1 appui au plus, jamais obligatoire |  | non mesuré | M |
| MES2 | Compteurs T1 à T8 calculés chaque nuit, gardés 30 jours glissants | manque |  | 8 compteurs lisibles par Claude |  | non mesuré | M |
| MES3 | Tirage mensuel de 10 relances vérifiées par Claude contre la boîte mail ; liste et résultat au journal | manque |  | 1 tirage par mois au journal |  | non mesuré | M |
| MES4 | Alerte si un robot de l'organisation est rouge (tri, nuit, étape « copie » de la sauvegarde) ; les étapes compta de `sauvegarde.yml` sont lues à part, sans toucher ce fichier partagé sans accord de la discussion compta | manque |  | alerte le jour même |  | non mesuré | M |
| SEC1 | Mon QG ne supprime et ne paie rien ; le seul envoi possible est le bouton « Envoyer » appuyé par Franck (`_direct.js:217`, retiré avec RET2) ; les autres mails sont des brouillons Outlook | fait | tests/interdits.test.js |  | api/_direct.js, api/journal.js, api/_tri.js, api/_tri_boite.js, api/_rdvmail.js, api/_ms.js, api/event.js | non mesuré | M |
| SEC2 | Aucun mot de passe écrit ni montré dans le dépôt ni à l'écran ; jamais Gmail ni Google Drive | partiel | tests/interdits.test.js | reste : 0 secret dans le texte rendu à l'écran (tests/orga-ecran.test.js, à écrire) ; déjà testés : 0 secret dans le dépôt, champs de mot de passe masqués et jamais pré-remplis, 0 Gmail ni Google Drive |  | non mesuré | M |
| SEC3 | Coûts : gratuit d'abord ; tout outil payant présenté à Franck, qui tranche ; facture Google (Gemini) et formule Supabase lues sur les pages ouvertes par Franck avant la mise en ligne du lot 1a (reporté de l'étape 4 par DC02) | manque |  | 0 € de plus sans accord écrit de Franck ; coûts réels notés |  | non mesuré | M |
| IND1 | Aucune donnée de l'utilisateur dans le code de l'organisation : ni prénom, nom de personne, société, bien, lieu, adresse, fournisseur, compte, année fixe, montant ni décision de Franck ; tout vient des données lues ou du fichier de réglages `config/organisation.json` qu'une autre personne remplit avec les siennes ; l'année par défaut vient de la date du jour et aucun texte d'écran ne cite une année fixe ; les vrais papiers et mails de Franck servent seulement à tester, jamais à écrire le code | partiel | tests/independance.test.js | liste d’exception vidée famille par famille (années, lieux et fournisseurs, sociétés, prénom) | config/organisation.json | non mesuré | M |
| IND2 | L'organisation marche pour une autre personne et une autre année | manque |  | les tests tournent avec des réglages vides, une autre année et les mails et attentes d'une autre personne (jeu de test inventé) ; les relevés bancaires cités par le skill relèvent de la compta, hors périmètre |  | non mesuré | M |

Total : 80 exigences ; fait 17, partiel 23, manque 40.
