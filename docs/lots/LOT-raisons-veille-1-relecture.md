Verdict : pro
base f1a810af1caaf442da2523bac84c63dadf3b7591, relu 536e34511922359364eaf92bc5a3f2842db509d6

## Relecture 1 (base..d4e4d18ca8f9731744a91d876c079b6f30aea9b4)

Relecteur : agent a6c5cae5610bf5065 (ni auteur ni relecteur avant code). Diff relu en entier (5 fichiers) contre la fiche de lancement (demande, cas, pannes, avis avant code et ses MOYEN) et les essais.

Lancé : TZ=Europe/Paris node --test sur raisons-veille-1, achats-decembre-carte-1, compta-lotA77n-branchement et compta-lot-piece-verifiee-2 : 41 réussis, 0 échec. npx eslint compta/preuves/veille-cloture.js tests/raisons-veille-1.test.js : sortie 0. Essai à part en lecture seule dans /tmp : ancien module (git show f1a810af) et nouveau sur 20 000 situations tirées au hasard (1 à 4 pièces, deux débits, liens variés), tout le résultat comparé sauf version et texte de la raison (présence comparée) : 0 différence. Statut, motif, pièces, nombre_a_prouver et raisons globales identiques.

GRAVE : aucun. causesPiece() vide = exactement l'ancienne condition, cause par cause (veille-cloture.js:25-31), grille du test et essai à part. Raisons vraies dans tous les cas (l. 36-41) sous la condition inchangée de la l. 247 : une seule pièce vue non retenue a au moins une cause, est du même vendeur et dans la fenêtre (vuesDe, illisibles écartées avant) ; pièces écartées au même chiffre : jamais « montant illisible » ni « différent », ordre fixe sans doublon, singulier et pluriel justes ; le débit est toujours un entier sûr (l. 194). Journal rangé inchangé (raison seulement dans le résultat et veille_sha). Une seule fonction source. Aucune donnée réelle. 271 lignes. Aucun contrôle de la recette retiré.

MOYEN : aucun.

FAIBLE : (1) l. 27 : type « Facture » dit hors facture et ticket, devise « eur » dite autre que EUR : vrai au sens strict, trompeur à la lecture ; (2) type absent « illisible », devise absente « absente » : mots différents pour des cas semblables ; (3) l. 38 : la liste ordre recopie les textes de causesPiece (une liste de constantes partagée éviterait un oubli) ; (4) l'essai « ancien module = nouveau » n'est pas dans le dépôt (test « inchangés » écrit à la main) ; l'essai à part le remplace pour cette relecture.

## Relecture 2 (d4e4d18ca8f9731744a91d876c079b6f30aea9b4..536e34511922359364eaf92bc5a3f2842db509d6), verdict « pro »
Relecteur : agent a8ab14d297289e333. Hors docs/lots, seul docs/essais/LOT-raisons-veille-1.json change (2 noms de cas recopiés de la fiche, comparés par programme : identiques, même ordre) ; chaque résultat correspond toujours à son essai. Code f1a810af..536e3451 relu en entier : causesPiece = ancien filtre (grille 7×5×6×9), seul op.raison change, version montée, plus aucun code ne lit l'ancien texte, aucun chiffre déduit. node --test raisons-veille-1 et achats-decembre-carte-1 : 30 réussis, 0 échec. GRAVE : aucune. MOYEN : aucune. FAIBLE : le nom du cas 1 cite l'essai réel du lot A alors que l'essai est inventé (vrai contrôle dans controle_en_ligne) ; la liste ordre de raisonVues omet les causes de montant, voulu (écartées toutes au même chiffre) mais sans commentaire.
