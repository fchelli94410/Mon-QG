Verdict : pro

Base : e63061769953145484cbbf3435c932e403184072
Relu : 67ce9f5eee10f4c3ef99268fa621f205aa8bdd0f

# Relecture du lot SJ-2c (route de lecture des dépenses sans justificatif à trancher)

Avis avant le code : a350fb66a00a0a060 et ab25dfcc9d18ff38a (« non »), puis afa739475c88caee2 (« pro »).

- aadebc2259ab9726a, lecture seule, sur e630617..853e579 : « non », 1 MOYEN (version du classement pas comparée : un ancien total aurait pu paraître à jour) et 5 FAIBLES, tous corrigés dans 1b8225f et f7a60c0.
- af263f2c318ef3af7, sur e630617..f7a60c0 et la fusion 31d2dad : « pro », 0 GRAVE, 0 MOYEN. Contre-épreuve : version retirée dans une copie, le test échoue bien. Fusion automatique, aucun code ajouté.
- FAIBLE, corrigé dans 67ce9f5 : la version du partage des prêts (journal-prets) n'était pas comparée.
- La suite complète des tests avait deux échecs (faux réglages d'essai écrits en toutes lettres ; un commentaire contenant la forme de lecture interdite) : corrigés dans 67ce9f5.
- a80ebe5b74b255e08, sur 67ce9f5 et la fusion ff657a0 : « pro », 0 GRAVE, 0 MOYEN ; chacune des 9 versions changée seule donne « à recalculer » ; aucune assertion affaiblie.
- 401, 403, 405, 400, 503 et 500 en place ; aucune écriture ; aucun montant ni libellé au journal du serveur.
- Règle comptable inchangée : le lot lit et présente.
