Verdict : pro

Lot forme-journaux-1 : liste des champs rangés des journaux et de ce qu'ils doivent valoir pour valider. Base 5b242be21be6858e8b6ccaebf1480fca88eac9e2, relu d9b00b15f446a7cb4fdbeac8b34054082a433f8d. Relecteurs indépendants, lecture seule.

1. Première relecture (agent a2bd3024eb4825a0e), sur bdc9e80ea0cbe12cfbd76d9093d9199a27a329b0 : pro, 0 grave, 5 moyens, tous repris : une clé qui n'a pas la forme d'un nom de champ est masquée dans la requête ; un réglage arrêtés ou ventes non dit bloque ; les compteurs de l'ouverture jugée par case sont exigés à zéro ; valeurs permises et exigences figées dans l'essai ; blocage permanent déclaré par valeur. Exception de tests/compta-faits.test.js limitée au seul préfixe lu.
2. Deuxième relecture (agent a3baaf7a5ba44bd7b), sur 7c1847ef3648db7a72ba0a86058ce42183a77223 : pro, 0 grave, 0 moyen. Faibles repris : une clé qui contient un point ou un crochet ne passe plus pour un champ connu ; les « données » sont figées aussi ; raison des familles incomplètes précisée.
3. Troisième relecture (agent af242fe67a2e3317d), sur d9b00b15f446a7cb4fdbeac8b34054082a433f8d : pro ; clés à point ou crochet essayées à tous les niveaux des trois formes, toutes bloquent.

Limites dites :
- un champ ou un code inconnu écrit comme ceux du programme (minuscules, « _ » ou « - ») est dit tel quel : c'est voulu, un nom écrit ainsi le serait aussi ;
- la liste ne juge pas si deux contrôles rangés se contredisent (compteur « sans cause » à zéro avec une ligne sans cause, même solde donné deux fois) : aucun code connu ne fabrique ces cas ;
- un code neuf de société bloque, mais n'est dit que devant un journal ou sa forme ;
- « 0 champ inconnu » sur les vrais journaux : constaté par l'auteur sur des formes relevées hors dépôt, non vu par les relecteurs.
