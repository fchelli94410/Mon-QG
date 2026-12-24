Verdict : pro

base : f1035b15d5d0fabd18b628f58df97ed93099aea6
relu : d8857640e26bfee7ad378d139e24ec7344f05448

GRAVE : aucun.

MOYEN
1. scripts/essais-branche.mjs, lignes 3-4 et 42 : « rouge si un fichier ne joue aucun essai » est faux pour un fichier qui n'a qu'un `describe` vide. Essayé à côté d'un bon fichier : vert, rien de nommé. Même chose pour un fichier coupé par un `process.exit(0)` différé après un premier essai : les suivants disparaissent. Node rend aussi 0, donc la recette ne le verrait pas non plus ; aucun `describe` dans la suite actuelle (« suites 0 »).
2. tests/essais-branche.test.js, lignes 81-89 : le titre promet « même commande que la recette », mais seule recette.yml est contrôlée. `npm test` remplacé par une autre commande dans le robot : l'essai reste vert.

FAIBLE
- Restent verts une fois changés : dernier résumé (`pop`), coupe avant le résumé, `|| NaN`, exclusion des lignes `ok` ; délai, version de node et openpyxl dans le robot.
- docs/essais/LOT-essais-branche.json : la suite complète date d'avant la version finale : ni les essais du lot, ni les remarques 72e-4 et 72e-5 n'y sont.
- « ##[ » n'est pas neutralisé pour les contrôles réduits. Sans danger vu : node l'échappe, et la sortie brute est déjà publique.

Essayé
- Vraie sortie sans clé : vert, 9518 réussis, 253 nommés, 13 raisons. Journal de la recette avec clé : vert, 148 nommés. Noms comparés : aucun essai de la recette ne manque sans clé.
- 15 fichiers d'essais dans une copie, comme sous GitHub, sans clé : 165 réussis, 10 sautés, 0 échec, 72e-4 et 72e-5 recopiés. tsc et eslint : rien.
- Fichiers piégés (after ou before en erreur, erreur tardive, faux « ok », dièse, retour à la ligne, « ::error:: ») : jugement juste.
- 28 changements dans la copie : 19 rouges, 9 verts ; les refus principaux, pipefail, les droits et le jeton sont prouvés.
- Durée « six minutes » juste : recette du 24/12, 5 h 26 à 5 h 33 (heure universelle).
- Sécurité : aucun secret, lecture seule, départ sur claude/** seulement.

Pas vu : un vrai passage GitHub.
