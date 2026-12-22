Verdict : pro

Lot juge-restaure (étape 73) : juge du journal de banque rejoué sur la base restaurée par le robot de sauvegarde.
Base : 60cec1a6e110d1fb9e201825137db5d60ae06977
Relu : 53043057bcdd290f2a79422d4f3f99effe81e829
Relecteur : agent a82315c8c292f4145, indépendant de l'auteur, lecture seule, le 22/12/2026.

Essayé, rien trouvé : tests du lot 11/11 (programme entier sur un Postgres jetable compris) ; démarrage sans node_modules ; fuite au journal public (identifiants de compte, rangs, comptages et raisons fixes seulement ; sortie d'erreur de psql ignorée) ; sauvegarde perdue si le juge est rouge (étape placée après les envois) ; règle identique au robot « Journal de banque » (enchaînement, couverture, doublons, solde au 31/12, totaux LCL) ; aucun nom, société ou année de l'utilisateur dans le code neuf.

GRAVE : 0. MOYEN : 0.

FAIBLE (reportés au prochain changement de ces fichiers) :
1. compta/preuves/juge-restaure.js:23-33 : une copie de même contenu est écartée sans que son rang et son nombre de lignes soient jugés.
2. scripts/juge-restaure.mjs:15-18 : une liste d'hôtes « /tmp/x,db.exemple.fr » passerait la garde ; cas artificiel, le robot fixe localhost.
3. compta/preuves/juge-restaure.js:64 : copies et contenus différents comptés sur toutes les années en base.
4. .github/workflows/sauvegarde.yml:210 : un juge rouge fait écrire « Sauvegarde : dernier passage en échec » alors que la copie est bonne ; voulu par la fiche.
