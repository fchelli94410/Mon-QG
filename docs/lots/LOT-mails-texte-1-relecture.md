Verdict : pro

Base : a82cadb891e9bd62819672401797bd9bfb460b2e
Relu : 76d382cf4431867419178902514405926200b572

# Relecture du lot mails-texte-1

Trois passages, trois agents indépendants, sans lien avec l'auteur, dans des copies à part, sans vraie base ni Outlook.

1er (a24cd35ba8cc862f2, commit b1debee1f4446feb118ee9a2c3b1d6ccafc54f09) : « pro », 0 GRAVE, 3 MOYEN, 6 FAIBLE. 54 tests réussis, règle du code comparée à la règle SQL sur 1 540 lignes, 26 cassures essayées dont 18 attrapées, appel complet joué du robot jusqu'à la fonction SQL. MOYEN corrigés : un vieux mail sans texte pouvait encore donner une tâche par son objet, l'outil memoire ne disait pas que le texte est dans Outlook, délai du robot trop court.

2e (a816977787455a83b, commit edfce09c5ace86b3bbecd131424e602d089bfceb) : « pro », 0 GRAVE, 1 MOYEN (vieux mail d'une autre société et « jamais demandé »), corrigé.

3e (aa873efabae55844b, commit relu ci-dessus) : « pro », 0 GRAVE, 0 MOYEN. 26 tests réussis.

Gardés : une relance où il reste 20 textes ou moins finit en vert même si rien n'est retiré (le nombre est au journal) ; quelques cassures sans effet réel pas attrapées par les tests.

Non vérifié par les relecteurs : durée réelle, taux de réponse d'Outlook, droits et délais de la vraie base : à lire pendant le passage réel.
