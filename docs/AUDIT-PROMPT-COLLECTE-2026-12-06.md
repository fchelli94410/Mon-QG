# Analyse du « prompt de collecte » du 06/12/2026

| Version | Date | État | Auteur |
|---|---|---|---|
| 1.0 | 06/12/2026 | analyse en lecture seule, à relire par Franck | Claude (sous-agent) |

**De quoi on parle.** Un autre Claude a écrit pour Franck un long texte (« prompt ») qui dit comment finir la collecte
des papiers 2026 (51 sites), faire un échéancier des passages et refaire le tableau des sites. Ce document le compare
au cahier des charges figé (`docs/CAHIER-DES-CHARGES-COMPTA.md` v2.0, validé le 05/12) et à ce que le code fait
**vraiment**. Rien du prompt n'a été exécuté. Le prompt corrigé est dans `docs/PROMPT-COLLECTE-CORRIGE-2026-12-06.md`.

**Comment c'est vérifié.** Lecture du cahier, de `docs/MATRICE-EXIGENCES.md` (plus à jour que le cahier : son état
du 06/12), des deux audits, de la config et du code cités. Tests lancés (lecture seule) : `tests/depenses.test.js`,
`tests/collecte-sources.test.js`, `tests/banque-societe.test.js`, `tests/calendrier.test.js`, `tests/config.test.js`,
`tests/papiers-demandes.test.js` : **74 tests, 0 échec**.

**Décisions de Franck du 06/12 prises comme acquises** (précisées par lui, à ne plus discuter) :
- « Destination par défaut = FCI » vaut **seulement pour Bolt et Uber** : un déplacement est a priori professionnel ;
  Franck signale lui-même une course perso par une remarque. **Amazon et Canal+ ne sont pas concernés** : leur
  destination se lit sur le document (Canal+ 40 € déjà tranché LMNP Saint-Maurice).
- « Payé avec un moyen de paiement FCI (compte, carte, PayPal FCI) = FCI ».
- Le tableau des sites doit dire, pour chaque abonnement ou paiement, **sur quel compte, carte ou PayPal il est payé
  aujourd'hui**, pour que Franck mette ses RIB à jour.

---

## 1. Comparaison point par point

Légende du verdict : **Cahier** = la règle du cahier (ou du code) est meilleure, on la garde ; **Prompt** = le prompt
est meilleur ou comble un trou (demande de changement au § 5) ; **Égal** = même chose.

| # | Point du prompt | Ce qui le couvre (fichier:ligne) | Verdict et pourquoi |
|---|---|---|---|
| 1 | Franck valide seulement envoyer, supprimer, payer | Cahier § 2 H1 à H4 (`CAHIER…:46-47`), mesuré par SUI3 (`CAHIER…:160`, matrice `:86` fait) | **Cahier** : il compte aussi H1 (vrai choix), H2 (code SMS), H3 (papier introuvable ailleurs) et dit « tout autre besoin est un défaut ». |
| 2 | Mails = brouillons Outlook | SEC1 (`CAHIER…:170`, matrice `:91` fait : envoi bloqué par un test), COL6 (`api/_papiers_demandes.js:8-9`) | **Cahier** : bloqué techniquement, pas seulement écrit. |
| 3 | Lire aussi cf@fci-consulting.fr | **Non couvert.** COL7 dit « mails » sans liste des boîtes (`CAHIER…:67`) ; le tri ne lit que fchelli@altedis.com (`api/_tri.js:3`, `:286`) | **Prompt** : il voit le trou. Mais la solution PowerShell n'est pas fiable (§ 4.3). DC8. |
| 4 | Référence = Word « sites et sources v6 » (51 lignes) | COL1 : la liste est **dans l'outil** (`CAHIER…:61`) : `config/lmnp.json` (100 cases), `config/gestion.json` (93 cases), testée (`tests/config.test.js`) | **Cahier** à terme : une seule liste, testée. **Décision du 06/12** : maintenant, le Word reste le document visuel de Franck, mis à jour par le Claude de la collecte ; la colonne E « Description » est à Franck (jamais modifiée, jamais effacée, recopiée telle quelle à chaque refonte). Ensuite, le tableau vit dans l'outil et le Word en devient une extraction (DC7). |
| 5 | Un site à la fois, Franck se connecte et dit « c f », jamais de mot de passe ni code tapé par Claude | COL7 (`CAHIER…:67`) ; SEC3 vise seulement impots.gouv et FranceConnect (`CAHIER…:172`) ; robot PC : Franck se connecte lui-même (`pc/factures.mjs:2-4`) | **Prompt** plus strict (aucun site), à écrire (DC15). Attention : une connexion sans code SMS n'est pas H1-H4 → c'est un « défaut » au sens du cahier (`:47`) ; à réduire par la réception par mail. |
| 6 | Un seul essai de connexion | **Non couvert** (l'annexe A `CAHIER…:218-225` parle de la lecture des fichiers) | **Prompt** : évite un compte bloqué. DC15. |
| 7 | Nom « AAAA-MM-JJ - Émetteur - Type - Montant EUR - Bien.pdf » | **Non couvert au cahier.** Le code lit « commence par AAAA-MM » (`api/_gestion.js:3`) ; le robot PC nomme « AAAA-MM - Type - Entité » (`pc/ranger.mjs:4`) ; le montant dans le nom sert au rapprochement bancaire (`api/_banque_societe.js:18-20`) ; l'entité doit être **en fin de nom** (`api/_lmnp.js:188-191`) | **Prompt** meilleur (le montant aide la banque), à une condition : pour un papier FCI le dernier morceau doit être « FCI », pas un bien, sinon la recherche « partout » ne le rattache pas. 3 façons de nommer coexistent → DC12. |
| 8 | Ranger à la main dans LMNP26/<bien>, FCI/FRAIS 2026/<MMAA>, Pièces jointes reçues/2026-MM | **Non couvert** (qui range quoi). Les spécifications acceptent « dépôt à la main » comme entrée (`SPECIFICATIONS-COMPTA.md:263`) ; les robots rangent déjà les abonnements FCI (`api/_lmnp_mails.js:305-330`) et le PC range par contenu (`pc/ranger.mjs:1-6`) | **Ni l'un ni l'autre** : risque de doublons (§ 4.2). DC12. |
| 9 | Relancer etat_lmnp(2026) et etat_gestion(fci, 2026) | L15 (`CAHIER…:92`) ; l'outil relit OneDrive à chaque appel, cache de 5 min (`api/_gestion.js:474`, `api/_lmnp.js:473`) | **Égal** : utile pour vérifier, pas nécessaire pour mettre à jour. |
| 10 | « État au 06/12 : n° 1 à 33 faits » | « Fait » = Code ET Réel verts (`CAHIER…:26`) | **Cahier** : « fait » du prompt = « téléchargé », pas « vu dans l'outil ». Exemple : Hostinger est marqué « 2026 absent » (`config/gestion.json:652`) : la case n'est pas demandée alors que la facture 2026 n'est pas retrouvée → trou caché. |
| 11 | Créer les cases manquantes (Vercel, GitHub…) dans `config/gestion.json`, branche claude/, npm test, recette | COL1 (`CAHIER…:61`), COL8 veille (`:68`, matrice `:24` fait), `CLAUDE.md` | **Égal**. GitHub est connu du robot des dépenses (`robots/depenses.mjs:30`) mais n'a pas de case. |
| 12 | Échéancier : document, fréquence, jour de sortie → jour de passage | COL7 : dates fixes « robot du 8, séance du 10 » (`CAHIER…:67`) ; champ `jour` sur 10 cases de `gestion.json` et 16 de `lmnp.json` ; robots le 8 (`.github/workflows/robots-sites.yml:6`, `robot-ohm.yml:6`), pointage le 10 (`lmnp-pointage.yml:6`) | **Prompt** : une date par site, pas deux dates pour tout. DC6. |
| 13 | Banques à code = passage groupé mensuel avec Franck | COL7 « séance du 10 » ; matrice `:23` « reste : sites à SMS » | **Égal**, pas encore fait. |
| 14 | Stratégie : « rester connecté », étendre `pc/factures.mjs` | `pc/factures.mjs:24-27` (RED, Orange seulement), déconnexion notée `:60` ; dernier passage réussi gardé (`api/_collecte_voyants.js:16-18`) | **Égal** ; code pour 2 sites seulement. |
| 15 | Le mieux : factures par mail ou export auto, 2e e-mail de facturation | **Non couvert** en tant que règle | **Prompt** : réduit H2. DC7 (colonne « réception »). |
| 16 | Contrôle de fin : sessions restées ouvertes ? | **Non couvert** | **Prompt** (sécurité). DC15. |
| 17 | 3 infos par site : connexion, réception, compte rattaché | **Non couvert** (`config` n'a que `collecte` et `ou`, texte libre) | **Prompt**. DC7, DC10. |
| 18 | Règle 1 : vérifier avant de dire « fait » | `CAHIER…:26` ; mémoire de Franck (note « promesse non vérifiée ») | **Cahier** : mesuré (deux colonnes). |
| 19 | Règle 2 : le papier doit remplir une case, sinon question à Franck | COL4 boîte d'arrivée (`CAHIER…:64`), COL8 « nouveau papier à suivre ? » (`:68`) | **Cahier** : la réponse est retenue par fournisseur, une seule question. Et Franck a dit que Claude tranche lui-même ces questions d'analyse (mémoire, 05/12). |
| 20 | Règle 3 : un point réglé ne revient jamais | `docs/REGLES.md:91` (C5), `api/_reglees.js:1-5` | **Cahier/code** : le point revient si le montant ou la période change (empreinte), sinon on cacherait une vraie erreur. |
| 21 | Règle 4 : ses erreurs dans « à vérifier » | **Non couvert** | Plutôt le choix « doublon » de la boîte d'arrivée (matrice `:20`) : déplacer un fichier vide sa case sans le dire. |
| 22 | Règle 5 : notes dans « infos pour le tableau.md » | **Non couvert** | Mieux dans la config (une seule source). DC7. |
| 23 | bunq : créer l'export ; relevé du dernier mois avant de dire « à jour » | bunq « cumul » : à jour si l'export a moins de 40 jours (`api/_lmnp.js:149`), codé ; relevés FCI/Chelsy : mois manquant signalé (`AUDIT-FAILLES.md:26`) | **Égal** ; le prompt est plus strict (dernier mois). Au 06/12 l'export bunq du 26/10 a 41 jours : déjà rouge. |
| 24 | Amazon / carte hors comptes suivis | **Non couvert** : seuls 7 comptes sont lus (`config/lmnp.json:1625`) | **Prompt**. DC11. |
| 25 | Dire quels comptes ont été vérifiés | Perso : comptes « non repris » listés (`config/perso.json` › `releves.nonRepris`, matrice `:21`) | **Prompt** (vaut pour tous). DC10. |
| 26 | Comptes au nom d'Altedis → basculer sur FCI | **Non couvert** | **Prompt**, et c'est fiscal : la TVA n'est déductible que sur une facture au nom de FCI. DC14. |
| 27 | Notion : factures envoyées sur chellifranck@gmail.com | **Non couvert** ; et Gmail n'est **jamais** lu (`api/_chercher.js:4`, `api/_regles.js:6`) | **Prompt** : changer l'adresse est la seule solution. DC8. |
| 28 | À chaque passage : relevés, abonnements, 53 « à justifier », « à classer » | COL5 (`CAHIER…:65`), COL4 (`:64`), compteur des nuits SUI2 (`:159`) | **Égal**. |
| 29 | Agenda annuel (Claude ; Franck pour FCI) | T1 (`CAHIER…:141`) « fait », mais `config/calendrier.json` n'a que **6** dates (CFE, 3 liasses, solde d'IS, revenus) | **Prompt** : T1 est trop maigre. DC5, DC6. |
| 30 | Bolt, Uber : défaut FCI (décision de Franck) | Contredit par la config : `config/pointage.json:49` (bolt, uber = « personnel », sans facture) et `config/perso.json:378` (« Bolt, Uber… = personnel » pour PayPal). Le robot des dépenses pose une question « c'est pour FCI ? » (`robots/depenses.mjs:37`, `:118-123`) | **Décision de Franck** : la config est à aligner (DC9). |
| 31 | Amazon, Canal+ : destination selon le document | Canal+ : fournisseur LMNP (`config/pointage.json:107-115`) et « perso sûr » pour les sociétés (`robots/depenses.mjs:54`) | **Égal** après précision de Franck. |
| 32 | Kolecto/Pennylane avant le 15/12 | COL10 (`CAHIER…:70`) daté « plateforme choisie avant le 15/12 » | **Égal**. |
| 33 | Urssaf « Fideliance s'en occupe » | Case Urssaf collectée par Franck (`config/gestion.json`, groupe « Urssaf du gérant », `collecte: toi`) | Contradiction interne du prompt avec « sans expert-comptable ». À trancher : qui récupère l'échéancier 2027 ? |

---

## 2. Les 5 questions

| | Question | Réponse | Codé et testé ou seulement écrit ? |
|---|---|---|---|
| a | Liste de tous les papiers (société, bien, mois, site) ? | **Oui pour société, bien et mois** : `config/lmnp.json` (100 cases par bien), `config/gestion.json` (93 cases FCI, Chelsy, perso, participations), avec fréquence, mois, jour attendu, méthode (`collecte` : toi, mail, comptable, robot) et `ou` (texte libre). **Par site : non** : pas de table des sites, pas d'adresse de réception, pas de compte de paiement. **Trous** : la case FCI « Factures et justificatifs du mois » accepte **n'importe quel fichier** (`config/gestion.json:526-535`, mots « . ») : un seul ticket rend le mois vert ; aucune case Vercel, GitHub, Make, Airtable, Notion, Supabase, Amazon, Bolt, Uber ; Saur absent (eau d'Arles = « ACCM », `config/lmnp.json:822`) ; Hostinger 2026 « absent » (`config/gestion.json:652`). | COL1 **codé et testé** (`tests/config.test.js`, passé ; matrice `:17`). Le volet « site » est **non couvert**. |
| b | À jour en permanence, même entre deux passages ? | **Oui pour ce qui est dans OneDrive** : relu à chaque appel, cache 5 min (`api/_gestion.js:474`, `api/_lmnp.js:473`) ; recherche « partout » (`api/_lmnp.js:181-193`) ; robot des pièces chaque nuit (`.github/workflows/pieces.yml:9`) ; tri des mails toutes les 30 min de 6 h à 21 h (`tri-mails.yml:5`). **Non pour** : fichiers restés dans Téléchargements jusqu'au passage de `pc/ranger.mjs` ; mails de cf@ et de Gmail ; mails tombés dans Indésirables ou Éléments supprimés (le tri lit la boîte de réception et « À ranger » seulement, `api/_tri.js:286-293`) ; papier rangé hors du dossier de sa case **sans** l'entité en fin de nom (`api/_lmnp.js:188-191`). | **Codé et testé** pour OneDrive (L15 encore « à vérifier » au cahier `:92`). Le reste **non couvert**. |
| c | Ne pas redemander à Franck un papier reçu par mail ? | **En partie** : avant de demander, l'outil cherche partout dans OneDrive (`api/_lmnp.js:181`), lit les mails envoyés (`api/_gestion.js:275`), respecte les points réglés (C5) ; un brouillon de demande n'est fait que si la date limite est passée et rien n'a été demandé (`api/_papiers_demandes.js:2-3`) ; abonnements FCI pris seuls dans la boîte (`api/_lmnp_mails.js:305-330`). **Manque** : aucun contrôle « ce papier est dans une boîte mais pas encore rangé » (facture en lien de téléchargement, dans le corps du mail, pièce non PDF, boîte non lue). | Écrit : H3 « papier introuvable ailleurs » (`CAHIER…:46`) ; mesuré par SUI3 (codé, matrice `:86`). Le contrôle « déjà dans une boîte » est **non couvert**. |
| d | Rapprochement bancaire (rien ne manque, rien en trop) ? | **Moitié.** « Rien ne manque » : chaque débit a un statut (justifié, à justifier, sans facture, décidé) pour LMNP, FCI, Chelsy, perso, PayPal perso ; une facture pour plusieurs débits et l'inverse ; entrées d'argent jugées. **« Rien en trop » : non** : aucun contrôle « chaque facture rangée a un paiement » (seulement des doublons dans le rapprochement, matrice `:25`). Limites : comptes non lus (carte d'Amazon, Uber sur autre adresse), factures en dollars (montant différent du débit en euros). | COL5 partiel **codé et testé** (`api/_banque_societe.js`, `robots/pointage.mjs`, `api/_paypal.js` ; `tests/banque-societe.test.js` passé) ; COL9 fait ; COL12 partiel. « Rien en trop » **non couvert**. |
| e | Pour chaque paiement : quel compte ou carte, quelle société doit payer ? | **En partie, et sans exigence.** Le robot des dépenses donne, pour chaque débit lu, le compte, « payé par la société » ou « payé de ta poche » et la société (FCI, Chelsy, ou question « FCI ? »), et prépare la note de frais du mois (`robots/depenses.mjs:1-8`, `:73-125`, `:128-150`). **Manque** : pas de table « site → moyen de paiement d'aujourd'hui → société qui doit payer », pas d'alerte « abonnement FCI payé hors moyen FCI », PayPal perso hors de ce robot. **Contradiction** : `config/pointage.json:49` dit Bolt, Uber et « ovh sas » = personnel, alors qu'OVH est un abonnement FCI (`config/gestion.json:612`) et que Franck veut Bolt/Uber = FCI. | **Codé et testé** (`tests/depenses.test.js`, 11 tests, passé) **mais écrit nulle part dans le cahier** (« note de frais » : 0 occurrence), contraire à la règle « rien ne se code s'il n'est pas écrit ici » (`CAHIER…:8`). DC9, DC10. |

---

## 3. Être sûr d'être tout le temps à jour

### 3.1 Les moyens (existants ou à créer)

| # | Moyen | Ce qu'il garantit | Existe ? |
|---|---|---|---|
| 1 | Une seule liste des papiers dans l'outil ; à terme le Word en est une extraction (colonne de Franck gardée telle quelle) | ce qu'on **doit** avoir | oui (COL1) ; tableau des sites dans l'outil : DC7 |
| 2 | Relecture d'OneDrive à chaque appel + recherche partout | ce qu'on **a** | oui (L15) |
| 3 | La banque juge : chaque débit → un papier ou une décision | rien ne manque pour ce qui est payé | oui, partiel (COL5) |
| 4 | L'inverse : chaque facture rangée → un paiement trouvé | rien en trop (doublon, facture d'une autre société, payée de sa poche) | **non** : DC11 |
| 5 | Veille : fournisseur nouveau en banque ou expéditeur nouveau → « nouveau papier à suivre ? » | nouvel abonnement pas oublié | oui (COL8) |
| 6 | Tout débit qui revient 2 mois de suite a sa propre case | abonnement sans case | **non** : DC13 |
| 7 | Fraîcheur de chaque source : dernier passage réussi par site, par banque, **par boîte mail** | une source morte se voit | sites et robots : oui (COL7) ; boîtes : **non** (DC8) |
| 8 | Toutes les adresses de facturation sont des boîtes lues | rien ne part sur une boîte aveugle (cf@, Gmail) | **non** : DC8 |
| 9 | Agenda 1 (collectes) et agenda 2 (déclarations) tirés de la config | chaque passage et chaque échéance a une date | **non** (T1 n'a que 6 dates) : DC5, DC6 |
| 10 | Un seul « rangeur » et doublon reconnu par le contenu | pas deux exemplaires sous deux noms | partiel (même dossier et même contenu seulement, `pc/ranger.mjs:126-128`) : DC12 |
| 11 | Facture au nom de la bonne société, devise et TVA autoliquidée signalées | conformité, TVA déductible | **non** : DC14 |
| 12 | Compte payeur d'aujourd'hui comparé à la société qui doit payer | RIB à mettre à jour, note de frais juste | partiel (robot des dépenses) : DC10 |
| 13 | Registre des points réglés, compteur des 30 nuits, contrôle N/N-1 (un poste disparu = abonnement oublié) | rien ne revient à tort ; un oubli se voit à la clôture | oui (C5, SUI2, T11) |
| 14 | Rappel à Franck, à chaque fin de passage, de ce que lui seul peut faire (RIB, nom de facturation, boîte cf@) | les trous qui dépendent de lui se ferment | **non** : écrit dans le prompt corrigé |

### 3.2 Cas que ni le cahier ni les audits ne couvrent

1. **Boîtes mail non lues** : cf@fci-consulting.fr, chellifranck@gmail.com (Notion, peut-être Uber), dossiers
   Indésirables et Éléments supprimés d'altedis (`api/_tri.js:286-293`).
2. **Paiement par un moyen non lu** : carte qui paie Amazon, PayPal financé par carte, compte d'une ancienne société.
3. **Facture sans paiement** (doublon, facture d'une autre société, achat payé de sa poche jamais passé en note de frais).
4. **Facture au nom d'Altedis** pour une dépense de FCI : TVA non déductible, justificatif faible.
5. **Factures en dollars** (Anthropic, OpenAI, Vercel, GitHub, Make, Airtable, Notion…) : le montant du nom ne colle pas au
   débit en euros ; et pour un service acheté hors de l'UE par FCI, la TVA est autoliquidée : la collecte ne le signale pas.
6. **Abonnement marqué « absent »** pour l'année (`parAn`) alors qu'il a été payé (Hostinger 2026, `config/gestion.json:652`).
7. **Même papier dans deux cases** : box Free de Saint-Maurice « payée par FCI depuis août 2025 » à la fois côté LMNP
   (`config/lmnp.json:531`) et FCI (`config/gestion.json:539`) : à vérifier qu'elle n'est déduite qu'une fois.
8. **Changement d'adresse de facturation** (Bolt, Uber vers cf@ le 06/12) : les reçus entre l'ancien et le nouveau
   réglage tombent dans un trou si l'ancienne boîte n'est pas relue.
9. **Rangement à la main en parallèle des robots** : conflits de nom, doublons, case vidée par un déplacement.
10. **Obligations des sociétés sans date** : TVA (périodicité inconnue, `config/fci.json:1081`), DAS2, 2777/IFU si intérêts
    de compte courant versés, approbation et dépôt des comptes, Urssaf du gérant : absents de `config/calendrier.json`.
11. **Sessions laissées ouvertes** dans Chrome après une séance de collecte.
12. **Règles de la config contraires aux décisions de Franck** (Bolt/Uber « personnel », OVH « personnel ») : aucun test
    ne compare la config aux décisions.

---

## 4. Points critiques

### 4.1 « Destination par défaut = FCI » (Bolt, Uber)

- C'est la **décision de Franck du 06/12** : un déplacement est a priori professionnel, il signale lui-même une course
  perso par une remarque. Amazon et Canal+ ne sont pas concernés (destination selon le document ; Canal+ 40 € déjà
  tranché LMNP Saint-Maurice). La décision du 06/12 sur les vols de Thaïlande (perso) et le taxi du retour (pro) reste
  telle quelle.
- **À aligner dans la config** : `config/pointage.json:49` classe « uber », « bolt » (et « ovh sas ») en « personnel,
  sans facture » ; `config/perso.json:378` le reprend pour PayPal ; `robots/depenses.mjs:118-123` pose encore la
  question « VTC … c'est pour FCI ? ». Tant que ce n'est pas changé, l'outil dira « perso » là où Franck a dit « FCI ».
  → **DC9**.
- Garde-fou demandé par la décision elle-même : une course avec la remarque « perso » de Franck n'est jamais mise en FCI,
  et la remarque est gardée comme décision (pas de nouvelle question).

### 4.2 Rangement à la main pendant que les robots rangent

- Le cahier **ne dit pas qui range quoi**. Aujourd'hui rangent : le tri des mails (abonnements FCI dans FRAIS,
  `api/_lmnp_mails.js:305-330` ; pièces jointes dans « Pièces jointes reçues »), le robot du PC (`pc/ranger.mjs`, nom
  « AAAA-MM - Type - Entité »), les robots des sites (`robots/sites.mjs`), et Claude dans Chrome avec un 3e nom.
- Risques : la même facture OpenAI arrive par mail (rangée par le robot) **et** par téléchargement (rangée par Claude)
  sous deux noms : le doublon par contenu n'est vu que dans le même dossier et au même octet près
  (`pc/ranger.mjs:126-128`) ; le rapprochement bancaire compte un doublon une fois seulement si les noms se ressemblent
  (matrice `:25`). Déplacer un fichier « mal rangé » vide une case sans prévenir.
- Règle proposée (DC12) : Claude dans Chrome **ne range pas** : il dépose dans un seul dossier d'arrivée (les
  « sources » du robot du PC, ou l'adresse fchelli+ranger@altedis.com, `api/_boite.js:10`) ; un seul rangeur nomme ;
  un doublon est reconnu par la fiche (fournisseur, date, montant), pas par le nom.

### 4.3 Lecture de cf@fci-consulting.fr par PowerShell sur le PC

- Fragile : le PC doit être allumé, Outlook ouvert, pas de test, pas de « dernier passage réussi », rien dans la nuit.
  Une boîte FCI non lue = **trou de collecte invisible** : l'outil dit « manque » sans savoir que le papier attend dans
  la boîte.
- Le cahier **ne le prévoit pas** (COL7 dit « mails » sans liste). Rien n'alerte si une boîte n'est plus lue.
- Solution durable (attendre le support Hostinger) : règle de transfert cf@ → adresse lue par le tri, ou connexion
  directe ; en attendant, la boîte compte comme « non lue » et chaque case dont la source facture sur cf@ est
  « non vérifiée » (jamais « manque », jamais vert). → **DC8**.

---

## 5. Demandes de changement (format du cahier, § « Demandes de changement » `CAHIER…:227-236`)

### 5.1 Lignes à ajouter au tableau des demandes

| N° | Date | Faille vue | Changement | Exigence |
|---|---|---|---|---|
| DC5 | 06/12/2026 | Le calendrier n'a que 6 dates (`config/calendrier.json`) : TVA, acomptes d'IS, DAS2, approbation, dépôt au greffe, Urssaf du gérant absents, alors que Franck déclare FCI sans expert-comptable à partir de 2027 | Agenda 2 : toutes les obligations de FCI et de Chelsy, datées et sourcées | T12 (nouvelle) |
| DC6 | 06/12/2026 | Collecte réglée sur deux dates fixes (le 8, le 10) au lieu de la date de sortie de chaque papier (prompt du 06/12) | Agenda 1 : une date de passage par source, tirée de la liste des papiers | COL13 (nouvelle) |
| DC7 | 06/12/2026 | Le tableau des sites vit dans un Word (51 lignes) à part de la liste de l'outil ; il manque méthode de connexion, réception des factures, moyen de paiement. Décision de Franck (06/12) : le Word reste son document visuel pour l'instant, sa colonne E est à lui ; à terme, une seule source : l'outil | Tableau de suivi des sites dans Mon QG (une ligne par site) ; le Word devient une extraction, colonne de Franck reprise telle quelle | COL14 (nouvelle) |
| DC8 | 06/12/2026 | cf@fci-consulting.fr et chellifranck@gmail.com reçoivent des factures et ne sont jamais lues ; Indésirables non lus | Toute adresse de facturation est une boîte lue, avec son dernier passage réussi ; sinon les cases concernées sont « non vérifiées » | COL15 (nouvelle) |
| DC9 | 06/12/2026 | Décision de Franck (06/12) : Bolt et Uber = FCI par défaut, course perso signalée par lui ; la config dit « personnel » (`config/pointage.json:49`, `config/perso.json:378`) ; la note de frais est codée (`robots/depenses.mjs`) sans exigence | Règle de destination écrite et alignée ; note de frais du mois devient une exigence | COL16 (nouvelle) |
| DC10 | 06/12/2026 | Personne ne sait sur quel compte, carte ou PayPal chaque abonnement est payé aujourd'hui ; Franck veut « payé par FCI = FCI » et mettre ses RIB à jour | Moyen de paiement d'aujourd'hui par source ; abonnement FCI payé hors moyen FCI = ligne « RIB à changer » | COL17 (nouvelle) |
| DC11 | 06/12/2026 | Aucun contrôle « rien en trop » : une facture rangée sans paiement n'est jamais signalée | Chaque facture rangée a un paiement trouvé, une ligne de note de frais, ou une décision | COL18 (nouvelle) |
| DC12 | 06/12/2026 | Trois rangeurs (robots, PC, Claude dans Chrome) et trois façons de nommer : doublons et cases vidées | Un seul rangeur, un seul nom, doublon reconnu par le contenu | COL19 (nouvelle) |
| DC13 | 06/12/2026 | La case FCI « Factures et justificatifs du mois » est verte avec n'importe quel fichier (`config/gestion.json:526-535`) | Case générique jamais verte seule ; tout débit récurrent a sa case | COL20 (nouvelle) |
| DC14 | 06/12/2026 | Comptes de facturation au nom d'Altedis ; factures en dollars ; TVA autoliquidée non signalée | Nom du client, devise et autoliquidation lus sur chaque facture de société | COL21 (nouvelle) |
| DC15 | 06/12/2026 | Séances de collecte dans Chrome sans règles écrites (mot de passe, essais, sessions ouvertes) | Règles de séance : rien tapé par Claude, un essai, sessions fermées et notées | SEC4 (nouvelle) |

### 5.2 Exigences nouvelles (colonnes du § 4 du cahier)

| N° | Exigence | Prio | Source | Critère d'acceptation | Test | Code | Réel | Effort |
|---|---|---|---|---|---|---|---|---|
| T12 | Agenda 2 : chaque obligation de FCI et de Chelsy a une date dans le calendrier : TVA (selon la périodicité de `config/fci.json` › `tva`), acomptes d'IS (si S4), solde d'IS, liasse, DAS2 (honoraires de plus de 1 200 € par bénéficiaire, à vérifier pour Fideliance), 2777 et IFU si intérêts de compte courant ou dividendes versés, CFE (solde et acompte), approbation des comptes (30/06), dépôt au greffe, échéances Urssaf du gérant, plateforme de factures électroniques | M | Off. | une obligation de la liste sans échéance, ou une périodicité de TVA inconnue au 15/01, rend le test rouge ; chaque date a sa source et « confirmée » ou « estimée » | tests/calendrier.test.js (à étendre, étape 5) | à faire | à faire | 1 |
| COL13 | Agenda 1 : chaque case de collecte a une date de passage calculée (sortie du papier + délai propre à la source : banque = lendemain du relevé, Cleerz du 8 au 10, facture du fournisseur, échéance) ; les passages d'un même jour sont groupés ; banques à code = une séance mensuelle | S | F | 100 % des cases de `config/lmnp.json` et `config/gestion.json` (hors « unique ») ont une date de passage ; une case sans date = alerte | à écrire (étape 5) : tests/agenda-collecte.test.js | à faire | à faire | 1,5 |
| COL14 | Tableau de suivi des sites dans Mon QG, une ligne par site : méthode de connexion réelle, arrivée des factures (mail, site, export, aucune ; adresse), compte, carte ou PayPal qui paie aujourd'hui, fréquence, prochain passage ; chaque case de collecte renvoie à son site. Le Word « Collecte compta 2026 - sites et sources » devient une extraction de ce tableau ; la colonne de remarques de Franck (colonne E « Description ») est stockée à part, jamais lue pour une décision, jamais réécrite par l'outil, recopiée telle quelle dans chaque extraction. Jusqu'à la livraison : le Word reste la référence visuelle, mis à jour par le Claude de la collecte, colonne E intouchée | S | F (décision du 06/12) | chaque case « toi », « mail » ou « robot » renvoie à un site dont les 5 champs sont remplis ; le Word extrait a une ligne par site ; la colonne de Franck d'une extraction est identique, octet pour octet, à celle d'avant | à écrire (étape 5) : tests/tableau-sites.test.js | à faire | à faire | 1,5 |
| COL15 | Toute adresse de facturation d'une source est une boîte lue par la collecte (altedis, cf@fci-consulting.fr, toute autre), y compris Indésirables ; chaque boîte a son dernier passage réussi ; boîte non lue depuis plus de 48 h = alerte bloquante de nuit ; les cases de ses sources sont « non vérifiées », jamais « manque » ni vertes | M | F | une source dont l'adresse n'est pas lue apparaît dans la liste des trous ; une boîte en panne fait passer ses cases à « non vérifié » | à écrire (étape 5) : tests/boites-lues.test.js | à faire | à faire | 2 |
| COL16 | Destination d'une dépense : (1) payée par un moyen FCI = FCI ; (2) Bolt et Uber = FCI par défaut, sauf course signalée « perso » par Franck (remarque gardée comme décision) ; (3) Amazon, Canal+ et le reste = selon le document ; (4) décisions déjà prises jamais réécrites (Canal+ LMNP Saint-Maurice, vols Thaïlande perso, taxi retour pro) ; une dépense FCI payée de sa poche va dans la note de frais du mois | M | F (décision du 06/12) | une course Bolt sur carte perso sans remarque = FCI, note de frais ; avec remarque « perso » = perso ; un Canal+ reste à sa décision ; `config/pointage.json` et `config/perso.json` ne disent plus « Bolt, Uber = personnel » | tests/depenses.test.js (à étendre) | partiel (`robots/depenses.mjs`) | à faire | 1 |
| COL17 | Pour chaque abonnement ou paiement récurrent : le compte, la carte ou le PayPal qui paie aujourd'hui (lu sur les relevés) et la société qui doit payer ; abonnement FCI payé hors moyen FCI = ligne « RIB à changer » dans la liste de Franck (H4) jusqu'au premier paiement par un moyen FCI | S | F | un abonnement FCI payé par la carte Trade Republic apparaît « RIB à changer » ; il disparaît au premier débit sur un compte FCI | à écrire (étape 5) : tests/moyen-paiement.test.js | à faire | à faire | 1 |
| COL18 | Rien en trop : chaque facture rangée chez une société ou un bien a un paiement trouvé (débit, PayPal, ligne de note de frais) ou une décision (« payée par l'ancienne société », « doublon », « pas encore payée ») ; sinon question | S | F | une facture fictive sans débit est signalée ; une facture payée de sa poche passe dans la note de frais | à écrire (étape 5) : tests/rien-en-trop.test.js | à faire | à faire | 1,5 |
| COL19 | Un seul rangeur : les téléchargements manuels vont dans un dossier d'arrivée unique ; le robot nomme « AAAA-MM-JJ - Émetteur - Type - Montant EUR - Entité » (entité = bien, FCI, Chelsy ou perso, en dernier) ; un doublon est reconnu par sa fiche (fournisseur, date, montant), même sous un autre nom ou dans un autre dossier | S | F | la même facture reçue par mail et téléchargée compte une fois, l'autre est « doublon » | à écrire (étape 5) : tests/pieces.test.js (à étendre) | partiel (doublon même dossier) | à faire | 1 |
| COL20 | La case générique FCI « Factures et justificatifs du mois » n'est jamais verte seule : elle l'est quand les débits du mois sont tous jugés ; tout débit qui revient 2 mois de suite sans case déclenche « nouveau papier à suivre ? » | S | F | un mois avec un ticket et un débit « à justifier » reste rouge ; un 2e débit Vercel crée la question | à écrire (étape 5) | à faire | à faire | 0,5 |
| COL21 | Sur chaque facture d'une société : nom du client lu (une facture au nom d'Altedis ou d'une autre société = « à refaire au nom de FCI ») ; devise lue (dollars rapprochés du débit en euros à 3 % près) ; fournisseur hors UE sans TVA = « TVA autoliquidée à vérifier » | S | Off. (TVA déductible sur facture au nom de l'assujetti) | une facture fictive au nom d'Altedis est signalée ; une facture de 20 $ rapproche un débit de 18,40 € | à écrire (étape 5) | à faire | à faire | 1 |
| SEC4 | Séance de collecte : aucun mot de passe ni code tapé par Claude ; un seul essai de connexion par site ; à la fin, sessions fermées ou listées « restées ouvertes » ; site déconnecté = noté « reconnexion » | S | F | une séance de test qui laisse une session ouverte la liste dans son bilan | à écrire (étape 5) | partiel (`pc/factures.mjs:60`) | à faire | 0,5 |

### 5.3 Effet sur la règle des 60 %

Ajout : Must 4 jours (T12, COL15, COL16), Should 8,5 jours. Sur les chiffres du cahier (`CAHIER…:189-193`) :
Must 27,5 + 4 = 31,5 jours sur 49,5 + 12,5 = 62 jours, soit **51 %** (≤ 60 %). La règle reste tenue.

### 5.4 À faire par Franck (H4), rappelé à chaque fin de passage

1. Abonnements FCI payés par la carte ou le RIB FCI (liste fournie par COL17).
2. Nom de facturation « FCI » sur ces sites (au lieu d'Altedis).
3. Boîte cf@fci-consulting.fr connectée (réponse du support Hostinger attendue).
