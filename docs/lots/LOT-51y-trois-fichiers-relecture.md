Verdict : pro

- base : 3461186ff3f10c2af40cdd76892dd5943c3553b2
- relu : acd2ce2ff54bfccd27487e1de323eea3f47018f6
- relecteur : agent indépendant sonnet a963489f81c1b9f8e (lot commité, 0 GRAVE, 0 MOYEN), après l'avis de l'agent a95dcf12bf98464d3 (« non », deux moyens corrigés avant la fiche).

## Contrôles
- 28 nombres (lmnp 11, commun 5, fci 12) : vraies fonctions, vrais réglages, résultat attendu écrit en clair ; chaque nombre changé en plus et en moins fait échouer son essai sur une comparaison.
- Délai de dépôt au greffe vu aussi dans l'étape greffe du bilan (api/_compta_bilan_societe.js) ; papiers attendus écartés par une liste de clés précise (255 nombres), essayée avec cinq ajouts en mémoire.
- 35 essais sur 35 ; plancher relevé de 90 à 118 ; aucun montant réel, nom ni secret ajouté.

## Remarques faibles, gardées
- Un nombre rangé sous une clé « annee » ou « annees » n'est pas suivi : règle de nombresFiscaux depuis le lot 51r. La phrase « tout autre nombre est suivi » se lit donc « sauf les années ».
- Dossier du greffe avec un délai à zéro (même date qu'à un mois) : vu par lecture du code, pas par un essai ; l'étape greffe du bilan, elle, est essayée.
- La feuille de route recopiée dans le même commit porte aussi les étapes 52 et 72, écrites par un autre fil : pas relues ici.
