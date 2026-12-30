Verdict : pro

Lot liasse-attente-cases-3 (Mon QG), relecture indépendante du 30/12/2026. Le relecteur n'a écrit ni la fiche, ni le code, ni les essais.

- base : c3118b77ffd1958d8c4dfd4fe9b2c9132023d1aa
- relu : 3cc50f669c1aa2e7670716640af89e58c872801c (dernier commit relu : essais ; fiche a2331bdf763540d7d77ae73a51f657ab945fb6db, code af8ff228fc2cc6638fca4f468b89f0fc74db8ec4)

Zéro GRAVE. Deux MOYEN, gardés en limites.

## Ce qui a été relu

- git diff base..relu en entier : config/liasse-attente.json (version liasse-attente-11, dix papiers, P-PROVISIONS-ND élargi à la case 322, neuf contextes liés, deux contextes élargis), compta/faits/liasse-entite.js (seule la ligne VERSION_LIASSE_ENTITE, liasse-entite-45), test nouveau tests/liasse-attente-cases-3.test.js, dix-sept fichiers de tests adaptés, fiche, essais, ligne d'avancement.
- Rapport d'essais hors dépôt (refaire-zero, essais-attente-cases-3.md) et tri des bloquantes (tri-82-bloquantes-3012.md).
- Code du compteur (liasse-etape38.js) inchangé : aucun calcul, aucun montant, aucun statut changé. Seule la liste fermée change.

## Points vérifiés

- Chaque case gardée n'a qu'un papier pour obstacle : raisons rendues par le vrai code dans le test (lignesCadreB, casesEntite, deficitsEntite, réglages), jamais recopiées. Les motifs de 249, 251, 318 et 322 sont reconstruits par le test depuis config/liasse_is.json (préfixes, « non admis », noms de règle) : un préfixe changé rend le test rouge. Le préfixe à cinq chiffres de la case 318 est un compte du plan comptable déjà présent trois fois dans liasse_is.json à la base : ce n'est pas une valeur réelle.
- 248 : seules les deux formes du segment ecart-opc sans montant passent ; « montants différents », compte d'un seul côté, mot changé : bloquante (la3-6). Le tri confirme que le papier (conditions du dépôt à terme ou relevé de portefeuille) n'a pas été trouvé.
- 982 : le texte « non lue, illisible ou absente » n'est écrit par deficits-entite.js que si la plaquette précédente est rangée sans doute ; « plaquette non rangée » reste bloquante (la3-6).
- Neuf cases retirées toujours bloquantes, avec leur vraie raison (la3-4, la3-7) ; aucun P-ECHEANCES ni P-AVIS-TAXES.
- Contextes liés : texte seul, répété, ou avec un papier non permis = bloquante, pour chacun des neuf (la3-5) ; la2-7 garde ses contrôles sur la liste élargie.
- Statut autre que « a-prouver » : bloquante avec la vraie raison (la3-3).

## Tests changés (intention gardée)

- la2-6 : sept cases sortent de la liste « restent bloquantes », par la règle deux de Franck et la demande de la fiche ; l'inverse est posé case par case (la3-3) avec ses pièges (la3-6) ; les cinq autres cases restent contrôlées. Aucun contrôle retiré.
- la2-0 : nombre de papiers vingt-six puis trente-six (dix ajoutés, nommés par la3-0).
- la2-7 et c2c-1 : listes des contextes et des papiers complétées ; mêmes contrôles sur chaque entrée.
- cg-10 de fci-34-attente-cg : huit cases de plus en attente et huit de moins bloquantes ; ce sont les huit cases FCI à raison fixe, les mêmes que l'essai réel FCI ; justes inchangées à zéro.
- Autres : chaînes de version seules (liasse-attente-11, liasse-entite-45).

## Contrôles lancés par le relecteur

- bash tests/syntaxe.sh : OK.
- tests/liasse-attente-cases-3.test.js, tests/valeurs-privees.test.js et les dix-sept tests changés : deux cent quatre-vingt-quinze réussis, zéro échec, trois sautés (valeurs-privees, clé absente sur ce poste, comme avant le lot).
- Contrôle des montants sur git diff base..HEAD : vide.
- Journal du npm complet sur le code (/tmp/ac3-npm.log) : zéro échec ; entre le code et le relu, seul le fichier d'essais change (aucun test).
- Essai réel relu : société test, quatorze cases bloquantes vers en attente, exactement les cases gardées ; FCI, huit cases ; justes inchangées ; rejeu de la base identique au compteur en ligne.

## MOYEN

- MOYEN 1 : 2033-D 982 et 2065 C4-outremer passent en attente alors que la pièce est rangée et que l'obstacle est un lecteur (ligne 870 illisible, cadre C4 non lu). Voulu par la fiche et l'avis ; le texte du papier dit « lecteur à corriger » ou « lecteur 2065 » et ne redemande rien ; même choix que le MOYEN 2 du lot cases en attente deux. Risque : les deux lecteurs, plus bloquants au compteur, sont oubliés. Les tâches nommées (lecteur de la 2033-D précédente, lot lecteur 2065 C2/C4) doivent rester ouvertes.
- MOYEN 2 : le motif de P-CI-OUTREMER (« à lire : déclaration de résultat déposée ») est un texte générique ; il n'est écrit aujourd'hui que pour C4-outremer (recherche dans config et compta). Un réglage futur qui le réutiliserait mettrait sa case en attente sans revue.
