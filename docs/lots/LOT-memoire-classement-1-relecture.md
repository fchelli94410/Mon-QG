Verdict : pro

Base : 77d6e6a596c7ca16a627aef7fa7286b608384de5
Relu : b79f2e560ff20071f766305724d8861883d69767

Relecture indépendante de cette version par l'agent ad2a68c98198da938, en lecture seule, dans une copie : pro, 0 GRAVE, 0 MOYEN. Avant elle, même code relu « pro » par l'agent a19f67006c71f4fd8 (4ea15a66) ; depuis, une fonction déplacée (plafond de 700 lignes de api/_pieces.js) et deux essais ajoutés à sa demande. Avant le code : un avis « non » (a325ecea24ac635cc), méthode changée, puis « pro » (a14c6641665d54da6).

GRAVE : aucun.
MOYEN : aucun.

FAIBLE laissés, écrits ici
1. La protection autour de l'écriture du fichier (classement.mjs) est vérifiée sur le texte du programme, pas par une écriture ratée.
2. L'empreinte du code de cette mémoire ne compte pas api/_etat_conditionnel.js (lecture des dates) : sans effet constaté.
3. Essai « 2025 puis 2026 » : fait avec deux jeux de clés, pas avec deux années.
4. Une valeur changée à la main en SQL sans sa date reste invisible sept jours au plus : règle écrite en tête du module.

À prouver en ligne : le cache de GitHub (rendu, gardé, repris) au premier passage réel, puis la baisse de la ligne « transfert par l'appli ».

Vérifié par le relecteur : 11 essais sur 11 ; cinq pannes posées dans le code, toutes vues (date ignorée, départ remis à zéro, âge sans fin, périmées gardées, clé tirée du mot de passe) ; deux autres, non vues d'abord, le sont depuis les essais ajoutés ; contrôle d'accès inchangé ; ni clé ni texte au journal.
