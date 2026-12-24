Verdict : pro

base : afc31530d454685ef7a9fcb9080961c15583c39b
relu : 5f6c854632062c4d5738017edc5dcfbb9ae6ab86

Deux relectures indépendantes du code, le 23/12/2026. La première (commit b8cff09f) : « pro », 0 GRAVE, 2 MOYEN, 4 FAIBLE. La seconde, au commit relu : « pro », 0 GRAVE, 0 MOYEN, 2 FAIBLE.

Vérifié par le premier relecteur : l'essai lit bien la base restaurée ; sans la copie exacte du lot voisin, ou avec une ligne effacée après la restauration, 72j-1 devient rouge ; les quinze vrais réglages passent par preparer() ; clé donnée et jeu inventé = échec, donc pas de saut silencieux en recette ; aucun message d'échec ne porte une valeur.

Corrigé après la première : le refus nomme le chemin douteux, jamais la valeur ; le mode d'emploi dit que la relecture humaine d'une phrase est la vraie protection ; code de sortie de la restauration contrôlé ; accents, guillemets et retour à la ligne essayés sur une ligne inventée.

MOYEN accepté : une phrase déclarée relue à tort peut porter un mot de passe que le contrôle ne reconnaît pas. Le contrôle du lot secret-reglages-1 a la même limite ; c'est écrit dans le mode d'emploi.

FAIBLE laissés : l'essai du refus n'a qu'un chemin par cas ; la réponse « chemin non isolé » n'a pas d'essai ; 72j-2 joue sur des lignes en mémoire, pas sur la base restaurée ; le saut sans la clé n'a pas d'essai à lui.

Ajout hors de la fiche de lancement : tests/nuit.mjs lisait une adresse écrite en clair et échouait sans la clé (reste du lot 72h) ; il lit maintenant l'adresse dans le réglage.

La fiche de lancement citait le lot voisin au commit c718c1bd ; il a été durci ensuite (phrases connues listées par empreinte) et est entré en recette en 116a13d7 : preparer() a été adapté, d'où « relues ».

Non vérifié par les relecteurs : le passage réel sur la recette GitHub, la suite complète (faite par l'auteur), la sauvegarde de cette nuit.
