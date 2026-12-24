Verdict : pro

Lot « secours-suit », relecture indépendante, en lecture seule (agent a696e853ad974762c).
Base : 0c0d73d121511ab5b217b5a5db9fc841435c2924
Relu : 2a1404f8fe41325c8b234dc2969c88c15be9857c

## Contrôlé et essayé
- Le diff complet, la fiche de lancement, les essais ; recette.yml, surveillance.yml, cadence.mjs, serveur-secours.mjs, render.yaml, vercel.json.
- tests/secours.test.js : 20 sur 20. `--suivre` en vraie ligne de commande (dépôt local, faux `gh`) : création, déjà à jour, avancée. `--controler` avec faux `gh` et faux `fetch` : 402 et bonne version = code 0 et `coupe=1` ; 200 = aucune sortie ; comparaison illisible = code 1.
- Non essayé : les vraies réponses de GitHub et de Render.
- Jugé correct : étape placée après la publication, sans effet sur elle ; `bash -e` ; `coupe=1` écrit avant les contrôles ; copie du dépôt ratée = contrôle ordinaire ; droits du jeton ; limite de 330 par mois ; aucune clé, aucune valeur personnelle.

## GRAVE
Aucun.

## MOYEN
- scripts/secours.mjs:72-96 : le branchement en ligne de commande n'est couvert par aucun test (sept changements volontaires passent inaperçus). Le code est juste, essayé à la main. À ajouter au lot suivant : lancer le programme avec un faux `gh` et un faux `fetch`.

## FAIBLE
- Version attendue figée avant l'attente : une seconde publication pendant les 10 minutes peut donner un faux rouge, jamais un faux vert.
- Adresse du secours supposée d'après le nom du dépôt : à vérifier en ligne.
- La limite ne tient que si Render suit la branche secours avant la mise à jour automatique, synchronisation du fichier coupée.
- Pendant la coupure et tant que Render n'est pas réglé : 10 minutes d'attente avant le rouge.
- Branche divergée avec des documents seulement : pas d'avertissement dans la recette, mais rouge au contrôle.
- Le message « GitHub muet » couvre aussi une erreur de programme.
- Un test tournerait sans fin si la boucle d'attente cassait.

## Ajouts du 24/12/2026
- 2e relecture (agent a954fcb91c91cb8e9), jusqu'à 7577f19feccac0f163291afc2a9b68382c3b17c1 : conflit de surveillance.yml réglé à la main (étape de l'adresse, puis contrôle du secours), rien de perdu, 60 tests sur 60, « pro », 0 GRAVE. MOYEN corrigé : essais rejoués après le conflit. MOYEN laissé, sans effet aujourd'hui : surveillance.yml:205, si la variable MONQG_URL est posée pendant que Vercel répond 402, le contrôle de la base et des calculs est sauté et l'alerte reste dans GitHub ; à corriger AVANT de poser cette variable.
- 3e relecture (agent aece97ccdf91e6186), jusqu'à 91738cabb5c77b735d6177b4c944940aa06daaad : fusion automatique, 90 secondes de réveil comptées dans la durée au pire, essais cités sur la dernière version ; 57 tests sur 57, « pro », 0 GRAVE, 0 MOYEN.
