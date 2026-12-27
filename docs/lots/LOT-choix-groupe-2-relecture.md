Verdict : pro

base : 9e0eac3a5fdb5f202b7e5a3558385bb5826bc265
relu : 59fe76e92ce97ab7a5e95aea99e821fc977c3afd

Relecture indépendante, agent a6354a87664436af5 (ni auteur, ni agent de l'avis avant code), après un premier refus de l'agent ad379b91c0a0410f2 dont les deux graves et les six moyens sont réglés, vérifiés dans Chromium.

GRAVE : aucun.

MOYEN (rien n'est envoyé sans appui, nombre et total montrés sont justes) : prochain lot de cet écran
1. public/justificatifs.js : une ligne décochée après un refus, puis le groupe annulé, revient cochée à la réouverture.
2. public/justificatifs.js : deux onglets ouverts, l'un enregistre une partie du groupe ; l'autre, rechargé, montre encore cochée la ligne laissée.

FAIBLE
3. « Annuler remet tout le groupe à trier » : au-delà de 200 lignes, par paquets de 200, le reste affiché.
4. Annulation refusée : « Rien n'est enregistré » est dit, le choix encore en place est visible dessous.
5. Mémoire de l'onglet refusée par le navigateur : une ligne décochée revient cochée après un rechargement.
6. Groupe d'un seul mail à lire : titre « Dépenses à valider » et 0,00 €.
7. Une dépense ouverte seule, second refus : « remise à plus tard » dit, elle reste affichée.

Essayé : captures comparées à la maquette ; 13 essais du relecteur (mémoire illisible, périmée, refusée ; deux onglets ; annulation périmée ; 230 lignes ; annulation perdue ; retour pendant un envoi ; autre année) et une vingtaine du premier.
Après cette relecture (version relue : 9baff2ff), la suite complète a montré trois échecs, tous dans des essais à mettre à jour : panne de « un choix annulé est retiré », nom d'un service de paiement dans un réglage, nombre d'écrans gardés (12). Commit a28186de, trois fichiers d'essais seulement, relu par l'agent a668aac7b026d805b : « pro », aucun GRAVE ni MOYEN, un FAIBLE (l'exception vise le mot par son rang, comme ses voisines). Le dernier commit ne change que le numéro de version dans la fiche des essais.
Non vérifié par le relecteur : vraies données, vrai téléphone, lecteur d'écran, npm test complet (lancé par l'auteur).
