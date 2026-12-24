Verdict : pro

Base : cd047f923bf12abc878aabeb4249bd97a14bb89b
Relu : bc5ecb4354d8c78abb94695f5f8654ba15abd86c

# Relecture du lot EC-1 (écarts constatés : lire la liste, enregistrer ou annuler un choix)

Avis avant le code : ac9e0c222f327beb1, a070253af656a2557 et a5d2cdc78922b3712 (« non »), puis aa59f57f08a549350 (« pro »), données réelles lues ligne à ligne hors du dépôt.

Relectures du code, chacune par un agent différent, en lecture seule :

- a9c19a10b361ccbc1, sur 9f279cec : « pro », 0 GRAVE, 0 MOYEN, 4 FAIBLES (vraie porte de sauvegarde non essayée ; journal du GET non contrôlé ; cookie du robot d'écran non essayé au POST ; message inexact quand la liste manque). 28 mutations essayées, 26 rougissent, les 2 autres sont les deux premiers points.
- af18d90978ade176c, sur bc5ecb43 : « pro », les quatre points corrigés, 5 mutations sur 5 rougissent.

Vérifié aussi avec la vraie version base et un réseau simulé : réponse perdue à la création puis à l'annulation = enregistrée une fois ; nouvel envoi = « deja ».

Aucun calcul comptable ne lit ces deux clés : aucun chiffre ne change.
