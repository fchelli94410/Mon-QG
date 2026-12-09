# DC09 et DC10 — demande de Franck du 09/12/2026 : « Résumé + 8 jours glissants » et préparation des rendez-vous

Copie de la demande écrite le 09/12/2026 entre 1 h 46 et 2 h 32 (fichier de travail `DC-TRELLO.md`), gardée ici telle
quelle pour que la source des exigences ne se perde pas. Inscrite au cahier des charges
(`docs/CAHIER-DES-CHARGES-AGENDA.md` § 7, **DC09** et **DC10**, v1.7), décision C94 de `docs/DECISIONS-AGENDA.md`.

- **Maquette web validée par Franck le 09/12/2026** (« ok ça m'a l'air bien mieux ») : 4 captures dans
  `docs/captures-dc-trello/` (`maquette-web-01-resume.png`, `maquette-web-02-les-8-jours.png`,
  `maquette-web-03-fiche-ouverte.png`, `maquette-web-04-dentiste-prepare-par-claude.png`). La 4e montre le lien
  « Préparé par Claude » dans l'appli : avec DC10, il **ne reste que pour les réunions avec d'autres invités** (C95) ; sinon la préparation est écrite dans le rendez-vous Outlook.
- **Captures du tableau Trello de Franck** : `trello-idee.png`, `trello-jour.png`, `trello-fiche.png` (ce qu'il ne veut
  pas : une fiche pleine de champs vides), `trello-coche.png`, `trello-archiver.png`, même dossier.
- Comparatif ECR3 (sections 5, 5 bis, 5 quater) : fichier de travail `comparatif-ecr3.md`, repris dans
  `docs/SPECIFICATIONS-AGENDA.md` (É10, É11).

## DC10 — décision de Franck du 09/12/2026 sur les rendez-vous (réponse à la question 5 quater du comparatif)

Mot pour mot : « je pense que c'est le Outlook ou agenda iPhone ; par contre quand je cherche dans le détail du rdv via
Outlook ou l'iPhone, là j'ai les bonnes infos ».

Ce qu'en déduit le chef de projet (**à confirmer à la recette** pour l'écriture dans les notes) : toucher un rendez-vous ouvre Outlook ou Calendrier (AGE3) ; Claude écrit sa préparation **dans les notes du
rendez-vous Outlook**, synchronisées sur l'iPhone, en **ajout seulement** (bloc « Préparé par Claude » à la fin, remplacé
seulement par Claude, texte de Franck jamais effacé ni modifié, rien n'est jamais supprimé dans Outlook) ; une
information non trouvée n'est jamais inventée. Exigences AGE6 à AGE17 (cahier v1.8).

---

## Demande d'origine (copie)

### Demande de changement « vue des jours façon Trello »

Demandée par Franck le 09/12/2026, entre 1 h 46 et 2 h. Captures : trello-idee.png et trello-jour.png (son tableau Trello « organisation »).

### Ce qu'il veut, avec ses mots

1. **Première page : le résumé.**
   - Les métriques : le nombre d'actions par genre (tâches, relances, échéances, rendez-vous, mails…), pour aujourd'hui, la semaine, le mois et l'année, « comme on avait déjà ».
   - L'accès aux autres onglets.
2. **Ensuite, une page par jour**, sur 8 jours glissants. On passe de jour en jour en glissant le doigt, avec des points en bas pour savoir où on est (comme Trello).
3. **Chaque jour** :
   - un titre (par exemple « vendredi 17 ») et le nombre d'actions ;
   - une carte blanche par action, avec sa case ronde ;
   - « + Ajouter une carte » en bas : ajouter doit être aussi facile que dans Trello ;
   - une barre d'avancement, si elle tient sans prendre trop de place (facultatif).
4. **Ordre par défaut des actions du jour sans heure** : Claude les classe selon la priorité estimée et le temps qu'elles demandent. Franck les déplace ensuite comme il veut, en direct, en les faisant glisser comme dans Trello, d'une place à l'autre et d'un jour à l'autre.
5. **Toucher une action** ouvre la page de détail. Si c'est un mail, elle renvoie vers le mail.
6. **Toucher un rendez-vous** ouvre directement l'agenda : Outlook sur l'ordinateur, Calendrier sur l'iPhone. Le détail du rendez-vous se voit dans l'agenda.
7. **Qualité exigée** : la même que Trello pour le glissement, la saisie et la fluidité. « Pas moins bien », sinon « ça le fera pas ».

### Ce que ça change

Cette vue remplace l'accueil actuel. Les compteurs passent sur la page résumé, et la liste « À faire » devient les pages des jours.

Ce qui existe déjà et se réutilise :
- la carte d'une action, Fait, Plus tard, la fiche (lot 2) ;
- l'agenda et ses liens calshow: / outlook: (lot 4) ;
- l'ordre manuel Monter / Descendre (TAC8).

Ce qui est à faire :
- le glissement d'une page à l'autre (scroll-snap natif, fluide) ;
- le glisser-déposer des cartes, avec appui long puis déplacement, et le passage à un autre jour ;
- l'ajout sur place ;
- l'ordre par priorité et par durée ;
- les métriques par période.

### Quand

Juste après les écrans manquants (lots 5 et 6). Franck a gelé le visuel jusque-là.

### Fiche d'une action (ajout du 09/12, 1 h 54, capture trello-fiche.png)

Franck ne comprend pas la fiche de Trello : trop de champs vides (« Ajouter un… », Membres, Date de début, etc.). Il veut une fiche qui ait du sens :
- **déjà remplie par Claude** avec ce qu'on sait déjà :
  - d'où vient l'action (le mail, avec son lien) ;
  - le dossier, le contact ;
  - les documents trouvés (index OneDrive) ;
  - les dates ;
  - ce qui a déjà été fait ;
  - la prochaine étape ;
- **modifiable par Franck**, qui écrit ce qu'il veut ;
- **reliée aux pages liées** : la fiche du dossier, le mail, l'attente, le document.

Pas de champ vide affiché pour rien : une rubrique vide reste cachée.
- **Remplie par l'IA, après réflexion** (ajout 1 h 58) : Claude prépare ce qui est utile pour CETTE action. Pour un rendez-vous : l'adresse, le trajet, quoi apporter, le dernier échange. Pour « dentiste » : le cabinet, le téléphone, le dernier rendez-vous, la mutuelle, les papiers. Ces infos sont tirées de la mémoire, des mails et des documents, avec leur source ; une info non trouvée n'est jamais inventée.

### Cocher ≠ effacer (réflexion du 09/12, 2 h 19, capture trello-coche.png)
- Toucher le rond : la carte est COCHÉE (rond vert, texte grisé) mais RESTE à sa place, pour voir ce qui est fait dans la journée. On peut la décocher.
- Effacer ou archiver est un autre geste : appui long sur la carte, puis « Corbeille » ou « Archiver » (Archivé dans Notion, jamais supprimé).
- À faire : étudier toutes les fonctions de Trello pour reprendre celles qui sont bien pensées (glisser-déposer, ajout rapide, appui long, cocher, compteur par liste, points de pages).
- Geste d'archivage vu chez Trello (capture trello-archiver.png) : sur appui long, la carte se soulève et penche un peu, avec une ombre. Une bande « Déposer ici pour archiver » apparaît en haut. On fait glisser la carte dessus, et le compteur de la liste baisse (22 → 21). Le même geste sert aussi à déplacer la carte vers une autre place ou un autre jour.
- Défilement dans la colonne (2 h 30) : les cartes défilent DANS la colonne du jour (titre du jour et compteur fixes en haut, « + Ajouter une carte » fixe en bas). On peut ainsi avoir beaucoup de tâches sans quitter la journée. Le doigt de haut en bas fait défiler les cartes, de gauche à droite il change de jour.
- Style (2 h 32) : s'inspirer aussi des couleurs, de l'écriture et de la mise en page de Trello : colonne gris clair aux coins arrondis, cartes blanches avec une ombre légère, texte gris foncé, rond vert pour « fait », fond de couleur derrière les colonnes. Le parcours de Trello est jugé très bon.
