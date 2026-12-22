Verdict : pro

Lot memoire-rapide (C184, GAR10) : fonction SQL qg_chercher réécrite pour aller plus vite.
Base : a0a18c728adee868f1c299f5a6c60c322e47baa7
Relu : b05088c9c2ad8055b0d5c66432b8da18c1f9e9cb
Relecteur indépendant, lecture seule sur le code et la base, 2e relecture (la 1re portait sur 8b6ccfcc859ffb82d2cbb4e264a786716e48235b).

## GRAVE : 0

## MOYEN : 1

1. **GAR10 promet encore trop : « une recherche de 2 mots et plus répond en moins de 8 s », statut « fait »** (docs/CAHIER-DES-CHARGES-AGENDA.md:123). Deux cas mesurés le contredisent :
   - un mot courant + un mot mal tapé ou absent de la base (« facture ramonnage ») : rien n'est trouvé, donc recherche complète (docs/fonctions-memoire.sql:48, puis :67) : 33,7 s. Dans l'appli, la base couperait à 8 s ; api/_souvenirs.js (motsForts) rejouerait les deux mêmes mots dans l'autre ordre, sans doute une 2e coupure, puis le mot mal tapé seul, qui ne trouve rien. Soit environ 16 s pour une réponse vide ;
   - 8 mots moyennement courants (environ 1 250 textes chacun), limite 50 : 14,0 s au premier passage, dont 10,1 s dans la boucle des niveaux. Mots tirés des statistiques de la base, donc cas construit ; un autre groupe de 8 mots a pris 3,6 s puis 1,0 s une fois la base chaude.
   Pas une régression : l'ancienne fonction faisait la recherche complète dans tous ces cas. C184 le dit bien pour « rien trouvé » ; le cahier, non. À corriger dans le cahier : « presque toujours », avec l'exception de C184.

## FAIBLE : 3

1. docs/fonctions-memoire.sql:29 : « facture » et « factures » comptent pour 2 mots alors que la racine est la même (déjà signalé).
2. tests/schema.test.js:73 : le test lit seulement le texte SQL, n'exécute rien, et ne vérifie ni l'ajout des mots rares ni la condition « rien trouvé » (déjà signalé). Retirer l'étape des mots rares ne ferait échouer aucun test.
3. docs/fonctions-memoire.sql:43 : un mot courant est lu jusqu'à 401 textes pour rien. Coût mesuré de cette étape : 0,1 à 2,1 s pour toute la question.

## Remarques de la 1re relecture

- Recherche complète pour un mot courant + un mot rare : corrigé. « facture ramonage » passe de 16,2 s à 0,4 s et rend les 2 textes du mot rare.
- Mot rare noyé, niveaux remplacés au lieu d'être ajoutés, limite de 8 mots absente de C184, « questions longues » : corrigés.

## Risque nouveau : moins de 15 résultats

- Réel et voulu : « facture ramonage » rend 2 résultats au lieu de 15. Ce sont les textes du mot rare ; ceux qui manquent n'ont que le mot courant. C184 le dit.
- Mot mal tapé avec au moins deux autres mots courants : 15 résultats, par les paires restantes (2,8 s). Une faute présente dans un seul texte de la base peut en revanche ne rendre que ce texte (cas lu, pas essayé).
- Avec un filtre étroit, le mot courant devient rare dans ce filtre et tous ses textes reviennent : mails de 3 jours, limite 20, 16 résultats. Cela protège mailDeLaPersonne (guichetProd.js).
- Appelants lus : _dossiers.js exige tous les mots dans le nom du fichier, ficheClaude.js au moins 2, _fermeture.js tous ou une part minimale pour un document. Un nom de contact seul garde la recherche complète. _chercher.js et _compta.js fouillent aussi OneDrive. Aucun ne suppose un nombre minimum de résultats.

## Contrôlé sans remarque

- Aucune erreur SQL ; pas de nom ambigu ; tableaux vides corrects (question sans mot utile ou un seul mot : les nouvelles étapes sont sautées).
- Filtres sources et dates présents dans la nouvelle étape ; aucun résultat hors filtre dans deux essais avec sources et dates.
- Signature, STABLE, search_path et absence de SECURITY DEFINER inchangés.

## Réellement exécuté

- Lecture du diff 8b6ccfcc..b05088c9, de la fonction entière et des appelants.
- `node --test tests/schema.test.js tests/memoire.test.js` : 20 réussis, 0 échec.
- 2 appels à la vraie base (4 permis), fonctions provisoires pg_temp et select seulement : 1 avec une copie qui note le temps de chaque étape (recherche complète remplacée par un repère), 1 avec le code exact du commit, commentaires retirés. Ancienne qg_chercher : aucun appel.
- Autres temps : phrase de 17 mots 2,3 s ; 5 mots moyens 1,5 s ; 3 mots avec sources et dates 2,7 s ; 8 mots courants, limite 50, 3,1 s.
- Non fait : suite complète de tests, essai dans l'appli, les 11 mesures citées par C184. Mesures faites une fois, base en service : ordre de grandeur.
