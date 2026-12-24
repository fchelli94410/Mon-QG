Verdict : pro

Base : ef5b93056537ce79b4fc3ca408b9499557ca8490
Relu : 03bd6eaba36dd9c241d6bdeee28ef732703070bb

Relecture indépendante par l'agent a459d5bd748be26f0, en lecture seule, dans une copie : pro, 0 GRAVE, 0 MOYEN. Avant le code : avis « pro » de l'agent a45455ac1e629f299, remarques prises.

GRAVE : aucun.
MOYEN : aucun.

FAIBLE laissés, écrits ici
1. La liste des paquets (dpkg-query) est essayée avec un faux outil : au premier passage réel, vérifier que « versions des outils illisibles » n'apparaît pas. Si un paquet manque, tout est relu comme avant.
2. La bibliothèque d'images de l'OCR (leptonica) n'est pas dans la liste des paquets : effet limité à sept jours.
3. Deux documents aux mêmes octets, l'un gardé, l'autre pris : le texte est lu sous le nom de celui qui est pris ; sans effet si l'extension est la même.
4. Trois cas sans essai propre : document Office (même chemin que « octets autres que la liste »), passage annulé (réglage du robot vérifié), lecteur changé (vérifié : il n'entre pas dans l'empreinte du code et relit le texte gardé).

À prouver en ligne : cache de GitHub rendu, gardé et repris, chemin et empreinte vraiment annoncés par OneDrive dans la liste, puis « fichiers pris sur OneDrive » en baisse au deuxième passage.

Vérifié par le relecteur : 13 essais sur 13 ; quinze pannes posées dans le code, treize vues, deux sans effet observable (taille retirée de la clé alors que l'empreinte la contient ; texte vide refusé une seconde fois plus loin) ; clé réservée au robot Journal ; autres lecteurs des mêmes listes inchangés ; journal en nombres et phrases fixes.
