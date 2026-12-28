Verdict : pro
Base : 64ba3713d952f723f8ff26ee6211c732cbee0dd5
Relu : c06e0f34a70fdcabce2c777143e48c088c1f7454 (essais, docs seulement ; dernier commit de code relu : 5c1f0dbbf97a43b5675b90281c419461c5af4e24)
Relecteur : agent adba0a85257bfa323 (relecture neuve du code, lecture seule). Auteur : fil « Refaire l'appli compta de zéro ». Essais lus : docs/essais/LOT-liasse-cases-d-1.json (commit c06e0f34, docs seulement).

GRAVE : aucun. MOYEN : aucun.

Vérifié : tests/liasse-cases-d.test.js et tests/cases-sans-regle.test.js à 0 échec (21 essais) ; panne de tests/regles-choix.json posée dans une copie : cd-2 échoue (et cd-3, cd-4, cd-5) ; ligne cases-d-divers sans erreur dans tests/compta-lot51e.test.js (2 échecs identiques sur base et relu, venus d'avant). Comparaison base / relu par casesEntite sur quatre jeux (simple, crédit au 101, journal absent, journal vide) : seule la case 2033-D|397 change de statut ou de montant (juste 0 sans crédit du capital, à prouver sans montant sinon) ; les autres changements ne touchent que le texte de repli « lot suivant » des cases 2033-C et 2033-D. Aucun total ne lit 397. Aucun chemin trouvé où 397 sortirait 0 à tort (cause générale, journal null, à-nouveaux non marqués, montant non entier, débit ou crédit négatif, compte en nombre ou parent). Entrées zero et report du fil Recettes inchangées. Fichiers sous 700 lignes, aucune valeur réelle.

FAIBLE :
1. compta/faits/cases-sans-regle.js:11 : seule la présence de « credits » est contrôlée au chargement ; un p vide donnerait 397 à 0 ; seul cd-0 (préfixes figés) l'empêche.
2. compta/faits/cases-sans-regle.js:83 : la partie « !e » ne sert jamais (écritures nulles déjà retirées), sans effet.
3. tests/cases-sans-regle.test.js:37 : csr-0 ne contrôle plus que les clés 2033-E ; une raison ajoutée en 2033-A, B ou C ne serait vue par aucun test.
4. Hors lot, sur la base : la panne de la ligne cases-sans-regle de tests/regles-choix.json cherche un texte qui n'existe plus depuis 64ba3713 (signalé au fil Recettes).
5. Écrit dans les limites : le compteur de l'étape 38 (config/liasse-attente.json) ne connaît pas encore les pièces nommées.
