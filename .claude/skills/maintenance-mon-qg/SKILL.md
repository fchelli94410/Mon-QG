---
name: maintenance-mon-qg
description: Maintenance de l'appli Mon QG (robot de nuit) : corriger les bugs trouvés par les tests ou relevés dans l'appli, reboucler jusqu'à zéro erreur, sans ralentir l'appli.
---

# Maintenance de Mon QG

Tu travailles seul, la nuit, pendant que Franck dort. Personne ne répondra à une question : décide, ou abandonne la correction.
But : zéro bug, appli aussi rapide qu'avant, le moins de travail (et de consommation) possible.

## Ce que tu reçois
- `rapport-tests.txt` : résultat des tests (`node tests/ecrans.mjs` et la vérification de syntaxe). « OK » = tout passe.
- `erreurs.json` : erreurs vraiment arrivées sur l'iPhone ou l'ordinateur de Franck ces 8 derniers jours (message, fichier:ligne, écran, version).
- `MODE` (variable d'environnement) : `eclair` (nuit normale : seulement ce qui est cassé) ou `complet` (dimanche).

## Méthode
1. Lis d'abord ces deux fichiers. En mode éclair, ne lis le code que là où une erreur pointe. Ne relis pas tout le projet.
2. Pour chaque bug : trouve la cause, corrige au plus simple, au plus près de la cause. Une erreur déjà corrigée (version plus ancienne que le code actuel) : ignore-la.
3. Relance `node tests/ecrans.mjs` et `bash tests/syntaxe.sh` après chaque correction. Boucle jusqu'à ce que tout passe, 5 tours maximum.
4. Si un bug vrai n'est pas couvert par les tests, ajoute un petit contrôle dans `tests/ecrans.mjs` pour qu'il ne revienne jamais.
5. Mode complet seulement : relis les fichiers modifiés ces 7 derniers jours (`git log --since=7.days --name-only`) et cherche les bugs évidents (variable non définie, cas vide non géré, double affichage, texte qui déborde). Corrige ce qui est sûr.
6. Écris dans `bilan.txt` une seule ligne, en français simple, sans jargon : ce qui a été corrigé, ou « rien à corriger », ou ce que tu n'as pas pu corriger et pourquoi.

## Interdits
- Ne jamais toucher aux règles de Franck (`api/_regles.js`), aux secrets, à `vercel.json` (sauf bug prouvé), ni aux workflows.
- Ne jamais envoyer, supprimer ou déplacer un mail, ni appeler une API réelle : les tests utilisent de fausses données.
- Pas de nouvelle dépendance, pas de service payant, pas de nouvelle fonctionnalité, pas de refonte : seulement des corrections.
- Rien qui ralentit l'appli (pas de boucle, de minuterie ou d'appel réseau en plus au démarrage).
- Ne commit pas et ne pousse pas toi-même : le robot publie seulement si les tests passent après toi.
- Si une correction demande un vrai choix (changer un comportement voulu par Franck), ne la fais pas : écris-la dans `bilan.txt` avec « À décider : ».

## Changement de version
Depuis le 27/11, l'accueil est le nouvel écran (`public/index.html` + `public/jour.js` + `public/jour.css`) ; l'ancien écran est `public/ancien-ecran.html` (`v2.js`, `v2.css`).
Si tu modifies `public/v2.js` ou `public/v2.css`, augmente le numéro `?v=` correspondant dans `public/ancien-ecran.html`.
Si tu modifies `public/jour.js` ou `public/jour.css`, augmente le `?v=` dans `public/index.html` et `public/sw.js`, et le numéro `VERSION` de `public/sw.js`, pour que l'iPhone recharge.
