Verdict : pro

Base : 6d7cdbd680e7b9962773674e75519a8cd3ad914d
Relu : a6e7cbc97cb0cccc47cf6f35c91ac03c0bdf6e32

# Relecture du lot secret-reglages-1

Trois relectures par des agents indépendants, sans lien avec l'auteur, chacune dans une copie à part, sans vraie base.

1. c718c1bd (a589ea1847f5a0b40) : NON. Un GRAVE : trois anciens tests cassés par le lot. Deux MOYEN : la règle laissait passer un mot de passe simple dit en phrase dans un réglage listé ; la comparaison du sha256 n'était pas testée. Corrigés : le contrôle reste entier dans un réglage listé, sauf une phrase connue dont l'empreinte (avec l'aléa du jeu) est écrite dans config/prives.json.
2. 8fc967fc (a2e0a41a705001d64) : pro. 600 essais de fuite et 60 000 réglages tirés au hasard : rien de refusé avant ne passe. 30 défauts remis exprès, 24 vus. Un MOYEN corrigé ensuite : « valeurs » en liste ou en texte.
3. a6e7cbc9 (a4540c96493ed4ae5) : pro, 0 GRAVE, 0 MOYEN, 4 FAIBLE. 520 formes de fuite : 5 acceptées, d'un seul type, un JSON encodé deux fois avec un champ au nom secret ; déjà vrai de la règle commune avant ce lot, et il faudrait que ce réglage ait été relu et listé. À durcir dans un lot suivant.

Sauvegarde bloquée ou incomplète en silence : non trouvé. Un réglage manquant est écrit au compte rendu, rend l'étape rouge, empêche « noter réussie » et l'effacement ; la copie part quand même, chiffrée.

Essai du fil de l'étape 72 sur les quinze vrais réglages (8fc967fc) : sauvegarde, restauration dans un Postgres vide, reconstruction : quinze jeux identiques.

La limite « mot simple dit en phrase » écrite dans la fiche de lancement n'existe plus : la règle finale est plus stricte.

Non vérifié par les relecteurs : le passage réel du robot.
