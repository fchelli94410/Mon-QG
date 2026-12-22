---
name: maintenance-mon-qg
description: Maintenance de l'appli Mon QG (robot de nuit) : corriger les bugs trouvés par les tests ou relevés dans l'appli, reboucler jusqu'à zéro erreur, sans ralentir l'appli.
---

# Maintenance de Mon QG

Tu travailles seul, la nuit, pendant que Franck dort. Personne ne répondra à une question : décide, ou abandonne la correction.
But : zéro bug, appli aussi rapide qu'avant, le moins de travail (et de consommation) possible.

## Ce que tu reçois
- `rapport-tests.txt` : résultat des tests (`node --test tests/*.test.js`, `tests/relances.mjs` et la vérification de syntaxe). « OK » = tout passe.
- `erreurs.json` : erreurs vraiment arrivées sur l'iPhone ou l'ordinateur de Franck ces 8 derniers jours (message, fichier:ligne, écran, version).
- `MODE` (variable d'environnement) : `eclair` (nuit normale : seulement ce qui est cassé) ou `complet` (dimanche).

## Méthode
1. Lis d'abord ces deux fichiers. En mode éclair, ne lis le code que là où une erreur pointe. Ne relis pas tout le projet.
2. Pour chaque bug : trouve la cause, corrige au plus simple, au plus près de la cause. Une erreur déjà corrigée (version plus ancienne que le code actuel) : ignore-la.
3. Relance `TZ=Europe/Paris node --test --test-concurrency=1 tests/*.test.js` et `bash tests/syntaxe.sh` après chaque correction. Boucle jusqu'à ce que tout passe, 5 tours maximum.
4. Si un bug vrai n'est pas couvert par les tests, ajoute un petit test dans le fichier `tests/*.test.js` qui correspond (cœur : `coeur.test.js`, outils de Claude : `claude.test.js`) pour qu'il ne revienne jamais.
5. Mode complet seulement : relis les fichiers modifiés ces 7 derniers jours (`git log --since=7.days --name-only`) et cherche les bugs évidents (variable non définie, cas vide non géré, double affichage, texte qui déborde). Corrige ce qui est sûr.
6. Écris dans `bilan.txt` une seule ligne, en français simple, sans jargon : ce qui a été corrigé, ou « rien à corriger », ou ce que tu n'as pas pu corriger et pourquoi.

## Interdits
- Compta en reconstruction (`docs/PLAN-RECONSTRUCTION.md`, ordre de Franck du 18/12/2026 ; règles : `docs/REFERENCE.md` ; plan de travail : `docs/FEUILLE-DE-ROUTE.md`) : ne touche à AUCUN fichier compta (`api/_lmnp*`, `api/_compta*`, `api/_ecritures*`, `compta/`, `robots/pointage*`, `config/lmnp*`) ni à leurs tests, même si un test compta échoue : écris « À décider : test compta » dans `bilan.txt`.
- Ne jamais toucher aux règles de Franck (`api/_regles.js`), aux secrets, à `vercel.json` (sauf bug prouvé), ni aux workflows.
- Ne jamais envoyer, supprimer ou déplacer un mail, ni appeler une API réelle : les tests utilisent de fausses données.
- Pas de nouvelle dépendance, pas de service payant, pas de nouvelle fonctionnalité, pas de refonte : seulement des corrections.
- Rien qui ralentit l'appli (pas de boucle, de minuterie ou d'appel réseau en plus au démarrage).
- Ne commit pas et ne pousse pas toi-même : le robot publie seulement si les tests passent après toi.
- Si une correction demande un vrai choix (changer un comportement voulu par Franck), ne la fais pas : écris-la dans `bilan.txt` avec « À décider : ».

## Changement de version
L'écran est `public/index.html` + `public/jour.js` + `public/jour.css` (l'ancien écran a été retiré le 03/12/2026).
Si tu modifies `public/jour.js` ou `public/jour.css`, augmente le `?v=` dans `public/index.html` et `public/sw.js`, et le numéro `VERSION` de `public/sw.js`, pour que l'iPhone recharge.

## Mise en ligne : toujours par la recette (04/12/2026, demande de Franck)
- Ne jamais pousser directement sur `main`. Pousser sur la branche `recette` : `git push origin HEAD:recette`.
- Le robot « Recette (tests avant mise en ligne) » (`.github/workflows/recette.yml`) lance `npm test` ; seulement si tout passe, il pousse sur `main` (Vercel met en ligne).
- Si `main` a des changements absents de `recette`, la mise en ligne est bloquée : fusionner `main` dans `recette`, puis repousser.
