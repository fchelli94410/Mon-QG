Verdict : pro

Lot A-55-56 (actions 55 et 56) : taxe de séjour jugée séjour par séjour sur les relevés des plateformes, franchise en base de TVA.
Base : f73b72862625d75e334e8411cf821f840bd40c63
Relu : acc1fdd8ce9e1b2325d3ba8faab738b9bce64c0a

Onze relectures indépendantes, chacune par un agent neuf qui n'a rien écrit du lot. Les dix premières ont dit « non » ; chaque défaut GRAVE ou MOYEN a été corrigé avec son test. Onzième relecture (agent a0956fdedc5a3eb81), en lecture seule sur une copie : 0 GRAVE, 0 MOYEN, 5 FAIBLE.

## Vérifié par exécution (11e relecture)
- Tests du lot : 73 réussis sur 73.
- Balayages des relecteurs précédents relancés : 9 832 cas Abritel à deux biens, 11 700 Abritel, 10 500 Booking, 3 800 Airbnb : 0 « plateforme » faux, 0 doute 706 muet.
- Balayages nouveaux : 30 328 cas Booking à deux biens et 28 000 Abritel à deux biens : 0 faux, 0 muet ; 19 140 cas Airbnb à deux biens : aucun séjour sans taxe jugé « plateforme ».
- Pièces de 2025, hors dépôt : 6 couples « plateforme » et 5 à prouver, dont 3 seulement parce que leurs jeux (Airbnb, conciergerie) manquent dans l'essai ; attendu en ligne : 8 et 3.
- Pannes : OneDrive ou base en panne, jeton absent = erreur, rien d'écrit ; pièce illisible = à prouver, puis réparée au passage suivant.
- Recalcul quand un jeu voisin change ; stable ensuite. Premier passage simulé avec lenteurs : 54 s pour une limite de 120 s.
- 278 mutations : 30 survivent, aucune dans les contrôles de la dernière correction ; deux utiles, notées ci-dessous.
- Aucune valeur personnelle ni année en dur ; fiche de lancement commise seule avant le code et jamais changée.

## Défauts FAIBLES gardés
1. compta/faits/taxe-tva.js, contrôle du code Airbnb : compare les dates, pas le bien. Même code taxé sur deux biens : statuts justes, contradiction non dite.
2. Même endroit : annulée Airbnb sur un bien et même code séjourné sur un autre : dit d'un seul côté. Jugé peu réaliste.
3. compta/faits/taxe-releves.js : versements Booking illisibles dans le dossier d'un autre bien non dits pour ce bien ; l'autre bien le dit s'il a Booking en configuration.
4. api/_compta_faits_taxe.js : chargement des factures et du classement sans test propre du robot ; code relu correct.
5. Marge Airbnb (arrivée → versement) calculée ici et dans compta/faits/nuits.js, même formule, aucun chiffre affiché deux fois.

## Pas vérifié
Résultat et durée en production, dont les couples Airbnb du profil principal et la conciergerie : à lire après la mise en ligne.

## 12e relecture : ce qui a changé après la 11e
La 11e relecture porte sur b6cf9bb0c1b3ac34ad24912fff0d8a80dd537d31. Deux commits ont suivi : la fusion automatique de main (0e7778e9) et deux lignes de config/inventaire.json, oubliées et trouvées par la suite complète. Un autre agent neuf (a28082cc2a8fb778e) a relu ces deux commits jusqu'à 8a22528e5baf6be33e070c6f3836fffed3fb89d5 : « pro », 0 GRAVE, 0 MOYEN, 1 FAIBLE.
- Fusion : arbre identique à la fusion automatique ; rien de ce que main change n'est appelé directement par le lot, sauf l'adresse publique (même valeur par défaut).
- Inventaire : les deux fichiers sont bien chargés par du code gardé, statut « moteur » juste.
- Tests relancés : lot 52 sur 52 (fichier principal), inventaire 18 sur 18, 153 autres fichiers : 1 820 réussis, 0 échec, 13 sautés (clé de test ou outil absent).
- FAIBLE : dans config/decisions-compta.json, « premiere_annee » des deux règles du lot est un nombre, un texte ailleurs ; sans effet, le contrôle accepte les deux.

## 13e relecture : un commentaire
Commit acc1fdd8ce9e1b2325d3ba8faab738b9bce64c0a : « // inventé » ajouté à la fin de la ligne 225 du fichier de tests, demandé par le contrôle de lot. Agent neuf (a312665018f3c25ec) : « pro », 0 défaut ; aucun montant de la ligne n'existe dans les pièces de l'essai ; 52 tests sur 52.
