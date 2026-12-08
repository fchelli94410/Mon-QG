# Mon QG organisation (agenda) — cahier des charges (étape 2 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 1.0 | 07/12/2026 | **validée par Franck le 07/12/2026, figée** (tout changement passe par une demande de changement ; relue deux fois par un second agent : v0.1 6 GRAVE corrigés ; v0.2 0 GRAVE, ses remarques corrigées) | `docs/archives/CAHIER-DES-CHARGES.md` (26/11), archivé le 07/12 (§ 6) | — |
| 1.1 | 07/12/2026 | demande de changement DC01 (§ 7) : famille IND ajoutée, à la demande de Franck (skill `fabrication-appli` mis à jour le 07/12) ; **validée par Franck le 07/12/2026** (« Validé ») | v1.0 | — |
| 1.2 | 08/12/2026 | demande de changement DC04 (§ 7) : ECR8 à ECR12 (retours de Franck sur l'accueil), ECR3 passe obligatoire ; **validée par Franck le 08/12/2026** (« tu modifies le cahier des charges, il est obligatoire, donc tu refais le boulot comme il faut ») | v1.1 | — |
| 1.3 | 08/12/2026 | demande de changement DC05 (§ 7) : ECR3 = comparatif complet, sourcé, avant la maquette, contrôlé ; demandée par Franck | v1.2 | — |
| 1.4 | 08/12/2026 | demande de changement DC06 (§ 7) : ECR13, ECR14 (design moderne, recensement avant maquette, critère de réussite) ; demandée par Franck | v1.3 | — |

Cadre : `docs/CADRAGE-AGENDA.md` v1.0 (validée le 07/12/2026). Décisions : `docs/DECISIONS-AGENDA.md` (codes G et C).
**Rien ne se code s'il n'est pas écrit ici.** Toute idée nouvelle reçoit un numéro et une priorité ici, puis suit le cycle.

---

## Synthèse d'une page (c'est elle que Franck signe)

**Ce qui a été fait.** Tes décisions (celles du 07/12 et les plus anciennes, toujours valables) sont devenues
**87 points** (78 signés + 2 ajoutés par DC01 + 5 ajoutés par DC04 + 2 par DC06), une idée chacun, avec d'où vient l'information, le chiffre qui dit « c'est bon » et son test.
**13 sont déjà faits**. On a aussi étudié **4 vraies relances ratées**.

**Les 4 ratés et leur cause.**
1. Le Havre (05/11) : le bail signé était arrivé et rangé, la relance est restée : la réponse n'était pas un mail.
2. Amende Opel (fin novembre) : l'avis de réception de La Poste prouvait la réception, et pourtant un brouillon de
   relance à GPE a été préparé : la preuve était un courrier, pas un mail.
3. Vanessa et Sylvain (17/11, la nuit) : deux brouillons de relance hors sujet créés tout seuls après un « Non ».
4. EDF (10/11) : un mail important envoyé sans que Mon QG le suive.
→ Avant de relancer, Mon QG cherchera la réponse **partout** : mails, même personne, même société, documents rangés.

**Ce qui change pour toi.** Plus de relances inutiles ; plus de tâches fausses ni de tâches des robots ; une question
claire à la fois, **5 par jour au plus** ; un accueil de 7 lignes avec tes 3 tâches d'abord ; le micro qui ne coupe
plus ; une animation quand tu finis ; les mails ouverts dans Outlook de l'iPhone ou du PC.

**L'indispensable = 48 % du travail** (44 % avant DC01) (la règle dit 60 % au plus). C'est ce qui permet d'atteindre « terminé ».

**Choix faits à ta place** (tu peux les changer) :
- tes 3 tâches du matin = les 3 premières de ta liste : ton ordre à toi, puis le retard, puis la date limite ;
- une question = Oui ou Non, 20 mots au plus, sans abréviation ;
- le jour de la mise en ligne, toutes tes relances ouvertes sont revérifiées ; les doutes arrivent au plus 5 par jour ;
- quand tu effaces, la raison (« déjà répondu », « en double »…) est un seul appui, facultatif ;
- les contrôles de la compta ne comptent pas dans les alertes de l'organisation ;
- **les dates changent** : premier lot (relances, questions, micro) le 19/12, le reste de l'indispensable le 15/01,
  « terminé » toujours visé fin février.

**Ce qui reste ouvert.** Les coûts : je ne peux pas voir d'ici la facture Google ni l'abonnement de la base ; à
l'étape 4, avant tout code, tu ouvriras une fois ces deux pages pour que je les lise (seul geste en plus). Les heures du tri des mails (heure de Paris ou de Thaïlande) :
étape 4.

Signature de Franck : « Validé », le 07/12/2026.

---

## 1. Règles d'écriture

- Numéro unique ; une seule idée ; vérifiable, jamais « rapide » ou « fiable » sans chiffre (ISO 29148).
- Priorité MoSCoW : **M** (Must : sans lui, un critère de « terminé » T1 à T8 du cadrage ne peut pas être atteint ou
  mesuré, ou une limite du cadrage § 2 (sécurité, coûts), ou un point du lot 1 du cadrage § 8 (micro, accueil 3 tâches)),
  **S** (Should), **C** (Could), **W** (Won't, pas maintenant). Must ≤ 60 % de l'effort.
- Source : code G ou C de `DECISIONS-AGENDA.md`, **Cad.** = note de cadrage, **R** = raté réel du § 3, **M** = méthode
  fabrication-appli, **QG** = `CLAUDE.md` du projet.
- Une question mise en file d'attente du guichet compte comme posée (pour TAC9, REL6 et les critères T2 et T5).
- **Donnée** (règle de la donnée d'entrée) : codes D1 à D7 ci-dessous (d'où, qui la récupère et comment, si elle manque).
- État : `fait` (code en place et test vert sur `recette` af2c35f), `partiel`, `à faire`. La vérification sur les
  vraies données (colonne « Réel » du modèle compta) est faite pour toutes à la recette (étape 8).
- Effort = jours de travail de Claude restants (0 si fait). Test : fichier existant, ou « à écrire (étape 5) ».
- Critère d'erreur sur données réelles : **1 erreur pour 100 au plus**, comme T8.

### Sources de données

| Code | Donnée | Qui la récupère, comment, à quel rythme | Si elle manque (exigence DON1) |
|---|---|---|---|
| D1 | Mails reçus et envoyés d'Outlook | serveur, Microsoft Graph : `api/_tri.js` par le robot `tri-mails.yml` (cron `5 6-20/3 * * *` en heure UTC : 7 h à 19 h à Paris l'hiver, 8 h à 20 h l'été) + alerte à l'arrivée d'un mail (`/api/notif`, réécrit vers `api/home.js?op=notif`, `vercel.json:129`) ; copiés dans la mémoire | « mails non lus depuis … » ; rien n'est fermé ni créé |
| D2 | Documents rangés (OneDrive, PC) | robot `pc/ranger.mjs` sur le PC de Franck chaque nuit à 3 h (inventaire complet ; hors périmètre, seulement lu) | inventaire plus vieux que 48 h (PC éteint) : « documents non vérifiés depuis … » (DON2) ; jamais « manquant » sans recherche |
| D3 | Tâches, attentes, dossiers, questions | cœur Supabase, écrit par l'appli et les outils Claude | « je n'arrive pas à lire tes données », jamais une liste vide |
| D4 | Agenda | Outlook, Microsoft Graph (`api/_rappels.js`, `api/_coeur/api.js`) | « agenda pas lu » |
| D5 | Ce que Franck dit ou touche | écran, micro, Siri, connecteur Claude | — |
| D6 | État des robots | API GitHub Actions (passages des robots) ; lecteur **à construire** (MES4), lu à chaque passage du tri (5 fois par jour) | « état des robots inconnu » = alerte |
| D7 | Coûts | pages de facturation Google (clé Gemini) et Supabase, lues par Claude avec Franck connecté | « coût non vérifié » dans le bilan |

Toutes ces sources existent : vues le 07/12 dans la mémoire de Mon QG (131 766 éléments, synchronisée à 12 h 57 UTC),
sauf D6 (passages GitHub vus le 07/12 pour la sauvegarde ; lecteur à construire) et D7 (pages ouvertes par Franck à
l'étape 4).

## 2. Ce que Franck fait encore (cible du cadrage § 4)

Choisir (une question Oui/Non à la fois), envoyer, supprimer, payer. **Tout autre geste est un défaut**, à écrire ici.

## 3. Ratés réels de relances (demandés par la note de cadrage, étape 2)

| N° | Date | Ce qui s'est passé | Cause | Exigences |
|---|---|---|---|---|
| R1 | 05/11/2026 | Relance au Cabinet Poulet (bail Le Havre) restée ouverte alors que le bail signé était arrivé et rangé ; fermée à la main par Franck (journal, décision du 05/11) | réponse hors des mails (document rangé) | REL1, REL2 |
| R2 | 24/11 – 04/12/2026 | Amende Opel : avis de réception La Poste du 24/11 (Rennes a reçu) ; l'attente « Accusé réception » est restée et un brouillon de relance à GPE a été préparé malgré cette preuve ; Franck l'a refusé (03/12) | preuve = courrier rangé, pas un mail | REL1, REL6 |
| R3 | 17/11/2026, 0 h 40 | Deux brouillons « Relance » hors sujet (Vanessa, Sylvain) créés tout seuls après un « Non » au coach | le « Non » créait un brouillon (corrigé le 17/11, commit 9958a72) | REL6, RET5 |
| R4 | 10/11/2026 | Mail EDF (facture de résiliation) envoyé sans attente créée | mails envoyés non suivis à l'époque (suivi ajouté le 10/11) | REL8 |

## 4. Exigences

Colonnes : N° · Exigence · Prio · Source · Critère d'acceptation · Donnée · Test · État · Effort.

### 4.0 Gardé tel quel (GAR) — ce qui marche, avec sa preuve (G02, cadrage § 0)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| GAR1 | Tâches, attentes, dossiers et questions vivent dans le cœur (une seule vérité) | M | Cad. § 0 | tests verts | D3 | `tests/coeur.test.js`, `tests/schema.test.js` | fait | 0 |
| GAR2 | Une tâche due ou en retard reste en tête de la journée, « en retard (n j) » | S | G12 | tests verts | D3 | `tests/coeur.test.js:146` | fait | 0 |
| GAR3 | Une échéance entre dans la journée la veille, « demain dernier délai » | S | G39 | tests verts | D3 | `tests/coeur.test.js` | fait | 0 |
| GAR4 | Une date limite lue dans un mail crée seule une échéance (et sa tâche) | S | G40 | tests verts | D1 | `tests/mails.test.js`, `tests/claude.test.js` (`api/_mailtache.js`) | fait | 0 |
| GAR5 | Rendez-vous confirmé par mail posé seul avec « Annuler » ; sinon une question | S | G41 | tests verts | D1, D4 | `tests/rdvmail.test.js`, `tests/rdvfait.test.js` | fait | 0 |
| GAR6 | Pub évidente rangée dans « Sans intérêt » (factures gardées) ; mail réglé sorti de la boîte | S | G43 | tests verts | D1 | `tests/coeur.test.js`, `tests/memoire.test.js` | fait | 0 |
| GAR7 | Un dossier sans objectif de fin est une tâche | S | G45 | 2 cas : 2 bons | D3 | à écrire (étape 5) ; `tests/coeur.test.js:241` ne vérifie que l'objectif gardé | partiel | 0,25 |
| GAR8 | Fermeture d'une attente seulement sur preuve (F1 à F6) | M | G34 | tests verts | D1, D2 | `tests/fermeture-auto.test.js` | fait | 0 |
| GAR9 | Tri des mails 5 fois par jour + alerte à l'arrivée d'un mail | S | C06 | passages verts | D1 | `tests/tri-budget.test.js` (coupure à 60 s) ; passages verts de `tri-mails.yml` | fait | 0 |
| GAR10 | Mémoire de Mon QG (mails, fiches, journal, fichiers, discussions) | S | Cad. § 0 | tests verts | D1, D2, D3 | `tests/memoire.test.js` | fait | 0 |
| GAR11 | Copie de la base chaque nuit, restaurable à l'identique | S | Cad. § 0 | restauration à l'identique | D3 | `tests/restauration.test.js` ; passage du 07/12 (artefact `sauvegarde-47731170577`) | fait | 0 |

### 4.1 Relances et attentes (REL)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| REL1 | Avant de préparer une relance, Mon QG cherche la réponse depuis l'envoi : même fil, même personne, même société, document rangé | M | G36, R1, R2 | 10 cas tests (fil, autre fil, autre adresse de la société, document, courrier, rien) : 10 bons | D1, D2 | `tests/relances.mjs`, `tests/fermeture-auto.test.js` (document, société) + à écrire | partiel | 2 |
| REL2 | Réponse sûre trouvée : l'attente passe « Répondu », avec une ligne au journal et « Annuler » | M | G36, G34 | 100 % des fermetures ont leur ligne et leur preuve | D1, D2, D3 | `tests/fermeture-auto.test.js` | partiel | 0,5 |
| REL3 | Doute : une question « Toujours d'actualité ? » (Oui/Non) au guichet, jamais une fermeture | M | G36 | 0 fermeture sans preuve sûre | D3 | à écrire (étape 5) | à faire | 0,5 |
| REL4 | Le jour de la mise en ligne, toutes les attentes ouvertes passent par REL1 ; les doutes sont étalés (QUE5) | M | G36 | 100 % vérifiées, résultat au journal | D1, D2, D3 | à écrire (étape 5) | à faire | 0,5 |
| REL5 | Relance due 5 jours ouvrés après l'envoi ou la relance précédente, jours fériés compris | S | G33 | 5 cas (week-end, jour férié) : 5 bons | D3 | `tests/coeur.test.js:190-192` (sans férié) + à écrire | partiel | 0,25 |
| REL6 | Le jour dû, et seulement si REL1 n'a rien trouvé, le brouillon de relance est préparé seul dans Outlook ; en cas de doute, pas de brouillon : la question REL3 est mise en file | M | G37, R2, R3 | relance due non préparée = 0 ; brouillon sans relance due = 0 | D1, D3 | à écrire (étape 5) | partiel | 1 |
| REL7 | Après 2 relances sans réponse : question « Tu l'appelles ? », pas reposée avant 14 jours, au lieu d'une 3e relance | S | G35 | 0 troisième brouillon | D3 | à écrire (étape 5) | partiel | 0,5 |
| REL8 | Un mail envoyé qui attend une réponse crée l'attente seul si c'est sûr ; sinon une question | S | G38, R4 | sur 100 mails envoyés réels relus à la recette : ≤ 1 erreur | D1 | `tests/suivi.test.js` (fausses données) | partiel | 1 |
| REL9 | Un seul mécanisme « reçu » pour le bouton, la réponse trouvée et l'outil Claude | M | G47 | une seule fonction appelée par les 3 chemins | D3 | à écrire (étape 5) | à faire | 1 |
| REL10 | Les « documents attendus » d'un dossier (`maj_dossier`) deviennent une attente avec ses éléments | S | G47 | 0 document attendu hors attente après migration | D3 | à écrire (étape 5) | à faire | 1 |
| REL11 | Les autres délais de 7 jours s'alignent sur 5 jours ouvrés (`_tri_envois.js:238`, `sites.js`, outils), sauf « Continuer » une échéance | S | G33 | 0 délai de 7 jours restant hors exception | D3 | à écrire (étape 5) | à faire | 0,5 |

### 4.2 Tâches et liste (TAC)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| TAC1 | Un mail ne crée une tâche que s'il vient d'une vraie personne | M | G30 | sur 100 mails réels relus à la recette : ≤ 1 tâche fausse | D1 | `tests/mails.test.js` (fausses données) + recette | partiel | 1 |
| TAC2 | Les tâches que les robots font pour eux-mêmes vont au journal technique, plus dans la liste de Franck | M | G18 | 0 tâche de source robot dans la journée ; 100 % visibles au journal technique | D3 | à écrire (étape 5) | à faire | 1 |
| TAC3 | Doublons : dans `api/_coeur/texte.js` (lignes 8-9), le seuil « même tâche » passe de 0,8 à 0,9 (au-dessus, pas de 2e tâche) ; le seuil « ressemblante » reste à 0,5 (tranche de TAC9). `api/_liens.js` (rattachement à un dossier) n'est pas touché | M | C01, G05 a | 0 paire ≥ 90 % ouverte | D3 | `tests/doublons.test.js` | partiel | 0,5 |
| TAC4 | Retard de plus de 7 jours : retour dans « Un jour », sauf échéance, avec « Annuler » | S | G13 | 5 cas : 5 bons ; ligne au journal | D3 | à écrire (étape 5) | à faire | 0,5 |
| TAC5 | Une tâche sans date va dans « Un jour » | S | G27 | 0 tâche sans date dans la journée | D3 | à écrire (étape 5) | partiel | 0,25 |
| TAC6 | Tâche depuis 30 jours dans « Un jour » : question Oui/Non « Je la remets dans une semaine ? » ; rien n'est jeté sans Franck | C | G28 | question le 31e jour, une seule fois | D3 | à écrire (étape 5) | à faire | 0,5 |
| TAC7 | Tâches et relances dues dans une seule liste | S | G14 | une seule liste à l'écran | D3 | à écrire (étape 5) | à faire | 1,5 |
| TAC8 | Ordre de la liste, règle unique : ton ordre à la main, puis le retard, puis la date limite | S | G16, G12 | 3 cas : 3 bons | D3, D5 | à écrire (étape 5) | à faire | 1 |
| TAC9 | Tâches ressemblantes de 50 à 90 % : regroupement proposé dans les 24 h, une question à la fois | M | G29, Cad. T2 | paires de 50 à 90 % ouvertes plus de 24 h sans question = 0 | D3 | à écrire (étape 5) | à faire | 1 |
| TAC10 | « Effacer » remplace « abandon » sur les tâches (`modifier_tache`, `_outils_aides.js:306`, `_outils_dossiers.js:204`) | S | C03 | 0 « abandon » côté tâches | D3 | à écrire (étape 5) | à faire | 0,25 |

### 4.3 Questions (QUE)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| QUE1 | Une seule question affichée à la fois, toutes sources confondues (guichet unique) | M | Cad. T4 ; guichet du 04/12 | questions affichées ≤ 1 | D3 | `tests/guichet.test.js` | fait | 0 |
| QUE2 | Forme d'une question : Oui/Non, 20 mots au plus, sans abréviation | M | G21 | 100 % des modèles de question passent la règle | D3 | à écrire (étape 5) | partiel | 0,75 |
| QUE3 | Une question répondue n'est jamais reposée | M | Cad. T4 | 0 question reposée | D3 | `tests/guichet.test.js` | partiel | 0,5 |
| QUE4 | Bouton facultatif « pas claire » sur chaque question | M | Cad. T4 | bouton présent, compté par MES2 | D5 | à écrire (étape 5) | à faire | 0,5 |
| QUE5 | 5 questions par jour au plus, toutes sources (REL3, REL4, REL7, TAC6, TAC9, DOS4) ; le reste attend le lendemain | M | QG (5 à 10 interventions par jour), Cad. T4 | ≤ 5 par jour | D3 | à écrire (étape 5) | à faire | 0,5 |
| QUE6 | Une question qui parle d'un mail ou d'un document en donne le lien | S | G55 | 100 % des questions concernées | D1, D2 | à écrire (étape 5) | partiel | 0,25 |

### 4.4 Accueil et écrans (ECR)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| ECR1 | Le matin, l'accueil montre d'abord les 3 premières tâches de la liste (ordre TAC8) | M | G04 | 3 tâches en tête | D3 | à écrire (étape 5) | à faire | 1,5 |
| ECR2 | L'accueil tient en 7 lignes au plus, iPhone de Franck, texte au plus grand, sans défiler | M | Cad. T6, G15 | ≤ 7 lignes (plafond provisoire, revu à l'étape 3) | D3 | à écrire (étape 5, navigateur) | à faire | 1 |
| ECR3 | Écrans redessinés d'après un comparatif **complet** des 3 meilleures applis du moment (choisies avec sources datées : prix, sélections, tests récents), écran par écran (ouverture, liste, dossiers, attentes, ajout, fin de tâche, lisibilité, questions), chaque case remplie avec sa source ou « introuvable après recherche » avec les sources lues, puis « ce que fait Mon QG » et les écarts ; comparatif fait AVANT la maquette et contrôlé par un 2e agent contre la demande de Franck ; maquette validée par Franck avant le code ; **obligatoire et bloquant** (DC04, DC05) | M | G15, DC04, DC05 | 0 case vide, 100 % des affirmations sourcées, comparatif puis maquette signés | — | revue de l'étape 3 | à faire | 1 |
| ECR4 | Compteur qui avance et petite animation à chaque tâche, dossier ou journée finis | S | G26 | animation ≤ 1 s, jamais bloquante | D3 | à écrire (étape 5) | à faire | 1 |
| ECR5 | « Idées » derrière un lien, pas sur l'accueil | C | G07 | 0 idée sur l'accueil | D3 | à écrire (étape 5) | à faire | 0,25 |
| ECR6 | « Métriques » retiré de l'écran, mesures gardées en coulisse | S | G08 | 0 lien Métriques à l'écran | — | à écrire (étape 5) | à faire | 0,25 |
| ECR7 | Ligne « N'oublie pas », à l'essai quelques jours, retirable par un seul réglage | C | G32 | un réglage l'enlève | D3 | à écrire (étape 5) | à faire | 0,5 |
| ECR8 | Compteur de l'accueil compris en une seconde, ou pas de compteur (« 3 de fait sur 42 » n'a pas été compris le 08/12) | M | DC04 | Franck le comprend sans explication à la recette | D3 | revue de la maquette ECR3 | à faire | 0,25 |
| ECR9 | Chaque tâche de l'accueil se lit en entier : le texte passe à la ligne, jamais coupé | M | DC04 | 0 texte coupé sur l'iPhone de Franck, texte au plus grand | D3 | à écrire (navigateur) | à faire | 0,25 |
| ECR10 | La question du moment dit de qui, de quoi (objet, date) et ce que font Oui et Non, à l'écran comme dans Claude | M | DC04 | 100 % des questions affichées portent ces 4 éléments | D3 | à écrire | à faire | 0,5 |
| ECR11 | Chaque case en bas de l'accueil (Dossiers, J'attends, Mails…) montre son chiffre | M | DC04 | 100 % des cases avec chiffre | D3 | à écrire | à faire | 0,25 |
| ECR12 | Aucun écran n'est mis en ligne avant que sa maquette ECR3 soit validée par Franck ; l'aspect part de l'ancien écran (plus joli, mais surchargé), en moins chargé | M | DC04 | maquette signée avant le code | — | revue | à faire | 0 |
| ECR13 | Avant toute maquette : recensement de tout ce qui se fait de plus performant et de plus récent en design et en expérience utilisateur au moment du lancement, **toujours l'année en cours, jamais une année fixe** (chaque lancement ou refonte refait la recherche) (matières et brillance, ouverture et fermeture des écrans, animations, gestes, retour au toucher, typographie, accessibilité), sources datées ; la maquette n'utilise que ces dernières pratiques, jamais d'anciennes méthodes ni d'anciens designs ; chaque choix cite la pratique et sa source ; compatible avec la très mauvaise vue de Franck (contraste, très grand) | M | DC06 | recensement signé avant la maquette ; 0 choix de la maquette sans pratique récente citée | — | revue de l'étape 3, 2e agent | à faire | 1 |
| ECR14 | Le design et l'expérience utilisateur sont un critère de réussite : si l'écran n'est pas jugé moderne, beau et clair par Franck, l'appli n'est pas réussie, même si tout marche | M | DC06 | « réussi » signé par Franck sur les écrans à la recette | — | recette | à faire | 0 |

### 4.5 Agenda et rendez-vous (AGE)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| AGE1 | Une chose à heure précise devient un vrai rendez-vous Outlook | S | G31 | 100 % des heures précises dans Outlook | D4 | à écrire (étape 5) | partiel | 1 |
| AGE2 | Rappel 1 h avant seulement | S | G42, C08 | un seul rappel, 60 min avant | D4 | à écrire (étape 5) | partiel | 0,5 |
| AGE3 | Le bouton rendez-vous ouvre l'agenda de l'iPhone, ou Outlook du PC sur l'ordinateur | S | G17 | 2 cas (iPhone, PC) : 2 bons | — | à écrire (étape 5) | à faire | 0,5 |
| AGE4 | La ligne « Cette semaine » de l'accueil reste (`semaineAVenir`, `api/_coeur/api.js:271`), testée sans passer par le brief, **avant** RET1 | S | G50, C09 | test vert sur le champ `semaine` de l'accueil | D3, D4 | à écrire (étape 5) ; aujourd'hui seulement via `fabriquerBrief` (`tests/coeur.test.js:744-768`) | partiel | 0,25 |

### 4.6 Dossiers (DOS)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| DOS1 | Seulement les dossiers en cours sur l'accueil | S | G19 | 0 dossier en attente ou pas commencé sur l'accueil | D3 | `tests/dossiers.test.js` + à écrire | à faire | 0,5 |
| DOS2 | Page dossiers en 3 groupes : en cours, en attente, pas commencés | S | G20 | chaque dossier dans un seul groupe | D3 | à écrire (étape 5) | partiel | 1 |
| DOS3 | Barre d'avancement par dossier | S | G46 | barre = étapes faites / étapes | D3 | à écrire (étape 5) | à faire | 0,5 |
| DOS4 | Dossier sans prochaine étape depuis 7 jours : « On ajoute une étape ? » | C | G49 | question le 8e jour, une fois | D3 | à écrire (étape 5) | à faire | 0,5 |
| DOS5 | Le mot « dossier » partout : écran, outil `mes_projets` et champ « projet » renommés | C | G48 | 0 « projet » ni « sujet » visible ou dans les noms d'outils | — | à écrire (étape 5) | à faire | 0,5 |

### 4.7 Mails (MAI)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| MAI1 | Un mail s'ouvre dans l'appli Outlook (iPhone ou bureau), jamais Outlook web ; si l'iPhone ne sait pas ouvrir le mail précis, Outlook s'ouvre sur sa recherche (faisabilité vérifiée à l'étape 4) | S | G55 | 0 lien web | D1 | `tests/outlookpc.test.js`, `tests/liens.test.js` + à écrire | partiel | 1 |
| MAI2 | En-tête de `tri-mails.yml` aligné sur l'horaire réel (aujourd'hui « 30 minutes » et « 7 h à 23 h ») | S | C06 | en-tête = cron | — | revue | à faire | 0,25 |
| MAI3 | Heures du tri revues selon le fuseau de Franck | C | Cad. § 7 | décision écrite à l'étape 4 | — | revue | à faire | 0,25 |

### 4.8 Oral (ORA)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| ORA1 | Le micro ne coupe pas pendant une pause ; si Safari coupe, reprise seule et texte gardé | M | G22 | pause de 5 s sur l'iPhone de Franck : 0 mot perdu | D5 | à écrire (étape 5) + essai iPhone | à faire | 1 |
| ORA2 | Une demande Siri pour Claude attend que Franck ouvre Claude | S | G53 | demande visible à la prochaine discussion | D5, D3 | à écrire (étape 5) | à faire | 0,5 |
| ORA3 | Parler librement : phrase courte rangée sans IA, longue par un modèle rapide | S | G23 | tests verts ; ≤ 1 erreur sur 100 phrases réelles à la recette | D5 | `tests/coeur.test.js:893-948` | fait | 0 |

### 4.9 Consignes de Claude (CLA)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| CLA1 | Consigne du connecteur (`mcp.js:54`) : Claude répond en 3 lignes au plus avec le lien du mail ou du document dont il parle | S | G55 | consigne présente | — | à écrire (étape 5) | partiel | 0,25 |

### 4.10 Retraits (RET)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| RET1 | Retirer le brief (`fabriquerBrief`, outil `mon_brief`, workflow `secours-gemini`), après AGE4 | S | G50, C09 | AGE4 reste vert | — | à écrire (étape 5) | à faire | 0,5 |
| RET2 | Retirer les réponses préparées par Claude (`_direct.js` partie réponses dont l'envoi `envoyerReponse`, workflow `mails-claude`, ops `amails` / `reponses`) ; la tâche « Préparer la réponse » reste | S | G44 | workflow et ops absents ; tâche présente | — | `tests/interdits.test.js` (à mettre à jour) | à faire | 0,5 |
| RET3 | Arrêter la copie vers Notion, après avoir déplacé dans le cœur ce que Claude y lit encore | S | G54 | lectures Notion restantes = 0 avant coupure | D3 | à écrire (étape 5) | à faire | 2 |
| RET4 | Retirer la consigne « un document rédigé est aussi rangé en brouillon Outlook » (`mcp.js:54`) ; la fiche du dossier garde le document | S | G52 | consigne absente | — | à écrire (étape 5) | à faire | 0,25 |
| RET5 | Retirer l'ancien écran, le coach du matin et les workflows morts, après relevé des appels réels | C | C07, R3 | 0 appel dans les journaux Vercel sur 7 jours avant retrait | — | un test par route retirée | à faire | 1,5 |
| RET6 | `_rappels.js` : retirer les doubles des tâches, garder les vrais rendez-vous | S | C08 | AGE2 reste vert | D4 | à écrire (étape 5) | à faire | 0,5 |
| RET7 | Retirer les « Objectifs » du journal | C | G51 | 0 type Objectif créé | — | à écrire (étape 5) | à faire | 0,25 |
| RET8 | Retirer la phrase « dès qu'il est testé » de `_regles.js` (mise en ligne une fois par lot) | S | C02 | phrase absente | — | à écrire (étape 5) | à faire | 0,25 |

### 4.11 Données manquantes (DON)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| DON1 | Si une source D1, D3, D4 ou D6 ne répond pas, l'écran le dit en clair (colonne « Si elle manque ») ; jamais une liste vide ni un faux zéro | M | M § 2, Cad. T5 | 4 pannes simulées : 4 messages justes | D1, D3, D4, D6 | à écrire (étape 5) | à faire | 0,5 |
| DON2 | Inventaire des documents plus vieux que 48 h : aucune fermeture sur « pas de document » ; « documents non vérifiés depuis … » | S | M § 2 | 0 décision prise sur un inventaire périmé | D2 | à écrire (étape 5) | à faire | 0,25 |

### 4.12 Mesures de « terminé » (MES)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| MES1 | Raison facultative en un appui quand Franck efface ou ferme (déjà répondu, en double, tâche fausse, pas claire, mauvais dossier) ; sans appui = « non classé », classé par Claude au contrôle | M | Cad. § 5 | 1 appui au plus, jamais obligatoire | D5 | à écrire (étape 5) | à faire | 1 |
| MES2 | Compteurs T1 à T8 calculés chaque nuit, gardés 30 jours glissants | M | Cad. § 5, G08 | 8 compteurs lisibles par Claude | D3 | à écrire (étape 5) | à faire | 1,5 |
| MES3 | Tirage mensuel de 10 relances vérifiées par Claude contre la boîte mail ; liste et résultat au journal | M | Cad. T1 | 1 tirage par mois au journal | D1, D3 | à écrire (étape 5) | à faire | 0,5 |
| MES4 | Alerte si un robot de l'organisation est rouge (tri, nuit, étape « copie » de la sauvegarde) ; les étapes compta de `sauvegarde.yml` sont lues à part, sans toucher ce fichier partagé sans accord de la discussion compta | M | Cad. T7, § 7 | alerte le jour même | D6 | à écrire (étape 5) | à faire | 0,5 |

### 4.13 Sécurité et coûts (SEC)

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| SEC1 | Mon QG ne supprime et ne paie rien ; le seul envoi possible est le bouton « Envoyer » appuyé par Franck (`_direct.js:217`, retiré avec RET2) ; les autres mails sont des brouillons Outlook | M | Cad. § 2 | envoi seulement sur appui de Franck | — | `tests/interdits.test.js:25-34` | fait | 0 |
| SEC2 | Aucun mot de passe écrit ni montré dans le dépôt ni à l'écran ; jamais Gmail ni Google Drive | M | Cad. § 2 | 0 secret trouvé par un test de recherche | — | à écrire (étape 5) | partiel | 0,25 |
| SEC3 | Coûts : gratuit d'abord ; tout outil payant présenté à Franck, qui tranche ; facture Google (Gemini) et formule Supabase lues sur les pages ouvertes par Franck avant la mise en ligne du lot 1a (reporté de l'étape 4 par DC02) | M | G56, DC02 | 0 € de plus sans accord écrit de Franck ; coûts réels notés | D7 | revue avant la mise en ligne du lot 1a | à faire | 0,25 |

### 4.14 Pas maintenant (W)

| N° | Exigence | Source |
|---|---|---|
| W1 | Revue du dimanche | G10 : quand l'appli sera fiable |
| W2 | Bilan du soir | G10 |
| W3 | Brief du matin | G50 : retiré (RET1) |

### 4.15 Appli indépendante (IND) — ajoutée par DC01

| N° | Exigence | Prio | Source | Critère | Donnée | Test | État | Effort |
|---|---|---|---|---|---|---|---|---|
| IND1 | Aucune donnée de l'utilisateur dans le code de l'organisation : ni prénom, nom de personne, société, bien, lieu, adresse, fournisseur, compte, année fixe, montant ni décision de Franck ; tout vient des données lues ou du fichier de réglages `config/organisation.json` qu'une autre personne remplit avec les siennes ; l'année par défaut vient de la date du jour et aucun texte d'écran ne cite une année fixe ; les vrais papiers et mails de Franck servent seulement à tester, jamais à écrire le code | M | skill `fabrication-appli` § 2 (07/12), DC01 | test de détection : 0 valeur de l'utilisateur dans les fichiers de l'organisation (hors tests et réglages), suivi famille par famille (1 prénom et noms, 2 sociétés, lieux et fournisseurs, 3 années, 4 adresses mail) ; chaque famille corrigée retire ses lignes de l'exception | D3, réglages | à écrire **au lot 1a, avant tout code** ; relevé complet par outil, puis correction famille par famille | à faire | 3 (provisoire : 209 lignes trouvées le 07/12 par un premier relevé (18 mots et une année, recomptés par le relecteur, casse respectée, lignes `//` sautées) ; revu après le relevé complet) |
| IND2 | L'organisation marche pour une autre personne et une autre année | M | idem | les tests tournent avec des réglages vides, une autre année et les mails et attentes d'une autre personne (jeu de test inventé) ; les relevés bancaires cités par le skill relèvent de la compta, hors périmètre | jeu de test | à écrire (étape 5) | à faire | 0,5 |

## 5. Bilan chiffré

| Famille | Nombre | Effort | dont Must |
|---|---|---|---|
| GAR | 11 | 0,25 | 0 |
| REL | 11 | 8,75 | 5,5 |
| TAC | 10 | 7,5 | 3,5 |
| QUE | 6 | 2,5 | 2,25 |
| ECR | 14 | 7,75 | 5,75 |
| AGE | 4 | 2,25 | 0 |
| DOS | 5 | 3 | 0 |
| MAI | 3 | 1,5 | 0 |
| ORA | 3 | 1,5 | 1 |
| CLA | 1 | 0,25 | 0 |
| RET | 8 | 5,75 | 0 |
| DON | 2 | 0,75 | 0,5 |
| MES | 4 | 3,5 | 3,5 |
| SEC | 3 | 0,5 | 0,5 |
| IND (DC01) | 2 | 3,5 | 3,5 |
| **Total** | **87** | **49,25** | **26 (53 %)** |

Déjà faites : 13 (GAR1 à GAR6, GAR8 à GAR11, QUE1, ORA3, SEC1 ; SEC1 change encore avec RET2).

**Planning corrigé** (le cadrage § 8 prévoyait tout l'indispensable le 18/12, ce qui ne tient pas avec 19,25 jours d'indispensable, 22,75 avec DC01) :
lot 1a = relances et questions (REL1-4, REL6, REL9, QUE1-5) + micro (ORA1) + test de détection IND1 écrit en premier, avec les familles prénom et années si le temps le permet, en ligne le 19/12 ; lot 1b = le reste de
l'indispensable (TAC, ECR, DON, MES, SEC, familles IND restantes, IND2), en ligne le 15/01/2027 ; « terminé » (semaine de test puis 30 jours verts) visé fin février, sans marge : un ajustement le repousse à mars. Les 3,5 jours de DC01 mangent cette marge : le planning est rechiffré à l'étape 5, et « terminé » glisse à mars si rien n'est retiré.

## 6. Rangement à la signature

L'ancien `docs/CAHIER-DES-CHARGES.md` (26/11) a été relu le 07/12 : toutes ses parties portent sur l'organisation.
Ses règles encore valables sont reprises ici (GAR, et le registre G/C). Les règles d'organisation de `docs/REGLES.md`
(M1-M6, T1-T6, R1-R8, F1-F6, Q5, E1-E9, P1-P5) ont chacune leur verdict dans le relevé du 06/12 (92 règles, 78 gardées) ;
la table de passage « règle → GAR / exigence / G / remplacée » est écrite au début de l'étape 3, avant les écrans ; ses parties techniques (§ 5 données et
migration, § 6 spécifications techniques, § 7 points à confirmer) seront reprises à l'étape 4. Archivé le 07/12/2026
dans `docs/archives/`, en tête « remplacé par `CAHIER-DES-CHARGES-AGENDA.md` (et l'étape 4 pour la technique) ».

## 7. Demandes de changement

| N° | Date | Faille vue | Changement | Exigences créées | État |
|---|---|---|---|---|---|
| DC01 | 07/12/2026 | Le skill `fabrication-appli` (mis à jour le 07/12) exige « aucune donnée de l'utilisateur dans le code » ; un premier relevé (casse respectée, lignes `//` sautées) trouve 209 lignes dans les fichiers de l'organisation (prénom de Franck dans les consignes, lieux, fournisseurs, années) | famille IND ; test de détection écrit au lot 1a avant tout code ; corrections par famille aux lots 1a et 1b ; réglages dans `config/organisation.json` | IND1, IND2 | demandée par Franck le 07/12 ; **validée par Franck le 07/12/2026** (« Validé ») |
| DC02 | 07/12/2026 | Franck ne peut pas se connecter aux pages de facturation Google et Supabase à l'étape 4 | lecture des coûts réels (SEC3) reportée avant la mise en ligne du lot 1a ; d'ici là, aucun outil payant n'est ajouté | SEC3 modifiée | décidée par Franck le 07/12/2026 (« on passe à l'étape 5 ») |
| DC03 | 07/12/2026 | Le plan de tests (étape 5) montre que les lots de la spec technique § 12 ne tiennent pas avec DC01 et que certains gestes de recette n'ont pas d'écran | 1) lot 1b réduit à l'indispensable + TAC7, TAC8 ; É5, É7, É8, heure dictée et REL10 au lot 2 ; 2) « Annuler » des fermetures seules (REL2) dès le lot 1a, écran provisoire (0,5 j, estimation) ; 3) essai du lien agenda (AGE3) au lot 2 ; 4) DON2 : 0 fermeture sur inventaire périmé, brouillon permis (spec § 4.3) ; 5) clé `fuseau` dans `config/organisation.json` ; 6) « terminé » observe les lots 1a et 1b, le lot 2 a son propre contrôle de 7 jours ; planning : 24/12/2026, 25/01/2027, 03/03/2027, « terminé » au mieux le 04/03/2027 (`docs/PLAN-TESTS-AGENDA.md` § 7, § 9 PO2) | aucune (exigences existantes précisées) | validée par Franck le 07/12/2026 (« Validé », avec le plan de tests) |
| DC04 | 08/12/2026 | L'accueil mis en ligne le 08/12 a été codé sans l'étape ECR3 (comparatif + maquette validée). Franck, le 08/12 : « moche », « 3 de fait sur 42 » incompris, 3 tâches en énorme coupées, question qui « ne veut rien dire, il y a juste écrit mail », cases du bas sans chiffre ; l'ancien écran était « plus joli, mais surchargé ». Règle de Franck : rien ne change dans l'appli si ce n'est pas écrit ici | exigences ECR8 à ECR12 ; la refonte de l'accueil attend la maquette ECR3 ; toute décision C de `DECISIONS-AGENDA.md` qui change ce que Franck voit ou ce que l'appli fait seule doit avoir sa ligne ici | ECR8, ECR9, ECR10, ECR11, ECR12 ; ECR3 passe de S à M | **validée par Franck le 08/12/2026** ; l'accueil est refait : comparatif, maquette validée, puis code |
| DC05 | 08/12/2026 | Le 1er comparatif ECR3 était partiel (cases « non trouvé », fait après la maquette, une erreur sur Todoist) : la consigne l'avait réduit à « un petit comparatif ». Franck : « pourquoi tu ne fais pas une recherche complète quand je te dis de faire une recherche complète ? » | ECR3 précise : comparatif complet, écran par écran, sourcé, avant la maquette, contrôlé par un 2e agent | ECR3 modifiée | demandée par Franck le 08/12/2026 |
| DC06 | 08/12/2026 | Franck : « je veux que l'application paraisse très moderne… n'utilises pas d'anciennes méthodes, d'anciens design, d'anciens UI… uniquement les dernières performances existantes, notamment pour ouvrir, fermer, sur brillance… toute la panoplie de la parfaite application de fin 2026 ; avant même d'avancer sur la maquette, un recensement de tout ce qui existe actuellement qui est performant ; c'est une obligation absolue… si le front-end [n'est pas bon], on considère que l'application n'est pas réussie » | ECR13 (recensement avant maquette) et ECR14 (le design est un critère de réussite) | ECR13, ECR14 | demandée par Franck le 08/12/2026 |
