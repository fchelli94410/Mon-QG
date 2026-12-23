Verdict : pro

Lot e48-carte-2 (carte « cases prouvées » de l'Accueil Compta : erreurs en français avec vrai statut, « calcul à refaire » si périmé).
Relecteur : agent sonnet indépendant a3fee98978ccf5953, lecture seule, différent de l'auteur.
Base : 38ab20b3aa3014194f16f28c0bea7f85e7731425
Relu : 65f1c1f903a6aa946c0de2567b993505e9e53b3d

`node --test tests/e48-carte.test.js` : 10/10 (lancé par le relecteur). Le relecteur n'a lancé ni `npm test` complet ni les tests d'écran, et n'a rien vérifié en ligne.

GRAVE : aucune.
- Les erreurs de la carte sortent en français avec un statut 503, 409 ou 500, et `detail` n'est pas affiché.
- Un calcul périmé ne renvoie ni compteur, ni case, ni écriture.
- Le minuteur est nettoyé et la réponse 200 normale reste de même forme.
- `?v=` et `VERSION` sont montés.
- `recette.yml` n'est pas touché ; aucune valeur réelle ajoutée.

MOYEN
1. `api/_compta_cases_prouvees.js:94` et `public/compta-accueil.js:356` : « les chiffres reviennent après le prochain passage réussi du robot « Journal de banque » » peut tromper : le passage de nuit (`.github/workflows/compta-journal.yml:64-69`) n'a pas d'`entite`, donc il saute `pieces-entite.mjs`, qui recalcule la liasse des sociétés ; aucun déclenchement automatique par société trouvé. Formule venue de la fiche : à signaler dans le compte rendu avec la relance proposée (laissé pour le lot suivant, code non changé après relecture).

FAIBLE
- `tests/e48-carte.test.js:139-143` : le 503 de la route et la phrase pour une réponse 502/504 vérifiés par expression régulière sur le source, sans exécution.
- La valeur de 15 000 ms n'est pas vérifiée (le test utilise 30 ms) ; « liasse de l'année d'avant périmée » et relecture après erreur sans test propre.
- E48K-3, E48K-5, E48K-7 et E48K-9 modifiés : déclarés dans la fiche du lot.
- `api/_compta_cases_prouvees.js:69-71` : à 15 s la réponse part, mais les requêtes vers la base ne sont pas annulées.
