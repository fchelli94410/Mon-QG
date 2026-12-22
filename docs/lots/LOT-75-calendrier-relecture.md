Verdict : pro

- Base : 11792fc3f3501efba535b5c2e21ca2473dfc7efa
- Relu : c225f0cd6389502efb7772cd29e3e773a97a3058

Objet : action 75, calendrier des obligations 2027 dans « Ma journée » : chaque déclaration produite par l'appli a une échéance sourcée ; une date non publiée est notée « à confirmer » ou « estimée », sans date inventée.

Relectures (agents indépendants, lecture seule)
1. Lot complet (3b82a9b67f3376353a49849bc952073f08ad9acd) : 0 GRAVE, 5 MOYEN, corrigés.
2. Corrections (18c5b8e3641c57519a02c66b654dfbb38cb90918) : 0 GRAVE, 2 MOYEN ; un corrigé, un reporté (janvier 2028).
3. Textes (b2f9bc480131b2da551a99942e05e6e21b83e5b0) : 0 GRAVE, 0 MOYEN.
4. Fin du régime simplifié de TVA passée du code à la configuration (3a3f5137e1e3a4fde216d4a9e1d23028eb6522ac), après l'échec du test T13 : avant/après comparés sur 640 cas (2025 à 2029), aucun écart hors textes ; 0 GRAVE, 1 MOYEN de texte, corrigé.
5. Ce texte (dernier commit relu) : pro ; fusion de main automatique, sans retouche.

Reste (MOYEN ou FAIBLE, non bloquant)
- Échéances de janvier 2028 (taxe de séjour, e-reporting et TVA de fin 2027) à écrire quand les calendriers paraîtront.
- Un mois fait se note dans la configuration (champ « faits »), pas encore à l'écran.
- Les échéances fiscales sortent dans l'outil « Ma journée » et dans l'Agenda ; l'écran web « Ma journée » ne les montre pas (déjà le cas avant ce lot).

Tests : npm test complet après fusion de main : 6374 réussis, 0 échec, 140 sautés.
