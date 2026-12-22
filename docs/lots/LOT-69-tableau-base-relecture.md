Verdict : pro
base : f779327e3fdb6fdf8b338b3cee6d2a0cb529667f
relu : 43e22af57223798c48dfa7d00445791e4713d25a

Relecteurs indépendants, 22/12/2026 : agents a6bf181a2cc545d3e (code entier, sur 05a1239f), a5d831b92c7e6d036 (corrections, sur 6532f7b7) et a2784f68f9ffdf372 (garde-fou des faits, sur 9381039f), puis a93cfc5af36f72c30 (marque « inventé », sur 43e22af57223798c48dfa7d00445791e4713d25a). Avant le code : un avis « non » (a6eb2b7d8b917c5aa, 6 GRAVES), définitions refaites, puis « pro » (ac6c9af85dc0e6a3b).

## 1re relecture du code : pro, 0 GRAVE
- MOYEN : une source citée dans `documents` n'était pas suivie, un jeu périmé pouvait passer pour à jour. Corrigé avec un test.
- FAIBLES corrigés : tête de main sans état Vercel, réponse GitHub inattendue, limite de 15 minutes pour l'étape.

## 2e relecture : pro, 0 GRAVE, 0 MOYEN
FAIBLES laissés, écrits ici : GitHub très lent au-delà de 15 minutes = métriques 10 à 13 non publiées cette nuit-là ; `documents` sous forme de texte ignoré ; source `null` devenue existante non dite périmée ; sans accès à GitHub, l'ancienne mesure est gardée avec sa date.

## 3e relecture : pro, 0 GRAVE, 0 MOYEN
`npm test` avait trouvé un échec : le garde-fou des faits (tests/compta-faits.test.js) refuse les préfixes de clés écrits hors de api/_faits.js. Les deux lectures passent par une expression ancrée ; aucun test n'est changé. Relecteur : 31 clés pièges sur PostgreSQL 16, sélection identique (12 et 12) ; aucune écriture en base, lecture seule forcée.
FAIBLE laissé : une exception écrite dans le test dirait mieux l'intention, mais exempterait tout le fichier.

## 4e relecture : pro, aucun constat
Le contrôle des lots avait refusé un montant d'exemple non marqué (tests/tableau-nuit.test.js, ligne 244) : montant inventé, marqué ; seul changement, tests du fichier 27 sur 27.

## Limite dite
Le tableau à jour chaque nuit est le résumé du passage du robot ; docs/TABLEAU-PRO.md est une copie datée, refaite par `node scripts/tableau-pro.mjs`. L'action 69 n'est pas cochée par ce lot : elle attend un passage réel du robot, comparé à la base.
