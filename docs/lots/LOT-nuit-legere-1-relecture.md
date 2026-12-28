Verdict : pro

Lot nuit-legere-1, relu de 1d2221c58d2bb0cba525fe4c52297a0426f45ac8 à 281b9a835706ade3bccb93d063c0454c276107a3 par un agent relecteur indépendant neuf, le 28/12/2026.

Première relecture (autre agent) : « pro », 0 GRAVE, 3 MOYEN sur des essais trop faibles (place épuisée en route, étape de calcul sautée ou échec caché, code de sortie). Les trois essais renforcés, puis relus.

Relecture finale : « pro », 0 GRAVE.
- MOYEN (essai trop faible, code juste) : tests/nuit-legere-1.test.js:33 ne voit pas un appel direct au secours ajouté avant le garde-fou, ni GARDE_COMPTA vidé sur l'étape de calcul. Fixer la liste exacte des étapes et leurs env.
- FAIBLE : l'horaire (cron) n'est contrôlé par aucun essai ; l'essai du refus joue un refus lisible quelconque, pas code-different, et la relance d'une ancienne nuit est déduite, non essayée ; « exercice clos » : seule la présence de l'étape est vérifiée.
- Vérifié : passage de jour, seul le « if » de la tâche change ; garde-fou avant tout appel, compte des octets à la fin ; alerte de nuit distincte.
- Lancé en copie : nuit-legere-1 6 sur 6 ; secours, fec-seul-1, societes-base, recalcul-base 88 sur 88 ; 12 sabotages, 9 détectés, les 3 autres sont les points ci-dessus.
- Non lancé par le relecteur : la suite entière, un vrai passage chez GitHub.
