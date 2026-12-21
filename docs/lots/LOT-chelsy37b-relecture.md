Verdict : pro

Lot Chelsy-37b (21/12/2026), action 37 de la feuille de route : factures d'honoraires du cabinet lues par programme.

- base : ac50af8de81c353fdbd88c1bb27ad50fcf0e0908
- relu : 24a853eec97c5508f33f59c5d226ef82f0d5417f
- relecteur final : agent indépendant aab0b21a4d2954768 (Sonnet, règle du 21/12 : relecteurs sur Sonnet), verdict « pro », 0 GRAVE.

Historique : trois relectures précédentes « non » (Opus, avant la règle des 2 relectures du 21/12 14 h 56), toutes corrigées dans le lot :
1. d71019db : 401 crédité de la seule part N-1 (corrigé : 401 crédité du T.T.C. entier, reste en charge de N) ; arrondi ligne à ligne (corrigé : prorata du T.T.C. imprimé) ; « solde-egal » sur un compte absent d'un côté (corrigé) ; jeu vide sans « à prouver » (corrigé) ; « cloturant » sans accent (corrigé).
2. 2ddba348 : auxiliaire « solde-egal » alors que le compte parent est à prouver (corrigé : statut du parent) ; ligne négative ou à deux dates (refusée).
3. 08d9708b : faits « fac » refusés par la base (objets dans champs ; nom « cloture » contenant « lot ») : facture rangée en faits autorisés (totaux position 0, une ligne par fait, champs.au_imprime), test par le serveur 37b-7 ; ligne datée sans « clôturant au » refusée.

Vérifié par le relecteur final : chemin serveur (rangerPiecesEntite puis rangerJournalEntite) ; faits conformes à valeurFait ; 16 tests du lot et 449 tests voisins à 0 échec ; tsc et eslint propres ; montants décimaux marqués « // inventé » ; aucune donnée réelle ; compta/faits/journal.js inchangé.

MOYEN gardés pour plus tard : jeu fac présent = fiches IA plus utilisées (prudent) ; la part T.T.C. d'une facture partagée entre deux exercices est un prorata (règle fixe, documentée ici). MOYEN des relectures 2-3 non repris : fournisseur rattaché par le motif du fichier (pas lu sur la pièce) ; 408 de clôture absent sans statut (la comparaison au grand livre le montre en écart).

Mesure locale sur les vraies pièces (hors dépôt) : 7 factures du cabinet lues, 408 FCAPEX 2024 et 2025 prouvés ; 408100, 622600 et FCAPEX égaux au grand livre (solde) ; 30 comptes, 14 égaux, 16 écarts, 0 sans cause.
