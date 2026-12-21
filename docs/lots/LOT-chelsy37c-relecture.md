Verdict : pro

Lot Chelsy-37c (21/12/2026), action 37 : avoir du cabinet lu par programme.

- base : 06951d81982a29d41c3191ce13c4a0a3d347378a
- relu : 7203a863f51eb4b55c5e509f4512ed82e5c5a358
- relecteur : agent indépendant abb99bdba95e6c8d3 (Sonnet), 1 relecture, 0 GRAVE, 0 MOYEN.

Cause : en production (robot 50834263425), l'avoir du cabinet de décembre 2026 (lignes négatives, sans « clôturant au ») était refusé par le lecteur et rendait tout le 408 de 2025 « à prouver ».
Correctif : avoir à lignes toutes négatives lu ; ligne nulle ou signes mêlés refusés ; journal : avoir sans clôture daté de N = charge diminuée (sens inversé, aucun montant négatif), daté de N+1 = sans effet ; avoir citant une clôture = « à prouver ». Un avoir ne diminue jamais un 408.
Vérifié : 18 tests du lot à 0 échec, tsc et eslint propres, montants de test marqués « // inventé », aucune donnée réelle.
FAIBLE gardés : arrondi de TVA à demi-centime négatif (refus prudent) ; lettrage de l'avoir ouvert ; avoir de N+1 ignoré sans trace (voulu, testé).
