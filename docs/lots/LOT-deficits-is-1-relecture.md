Verdict : pro
Base : ace4515695c69b07e7f5557e61339033cc0a0e03
Relu : 641f79b8d78d517a60b49c726ae120f3c0990fd3
Relecteur : agent ae608d3896d3b4cef (relecture neuve du code, lecture seule). Auteur : fil « Refaire l'appli compta de zéro ».

GRAVE : aucun. Aucune valeur déduite, aucun second calcul, aucun contrôle de la recette retiré (recette.yml inchangé), aucune valeur réelle dans le dépôt (tests, essais et règle : montants inventés).

Vérifié conforme :
- Ordre des passes (compta/faits/liasse-entite.js:353) : resultatFiscal, deficitsEntite, resultatFiscal, finCadreII ; la seconde passe rend 312, 314, 352, 354 identiques et recalcule 370 = 352 − 360 et 372 = 354 − 356 (essai hors dépôt avec rangerLiasseEntite) ; 346 reste un « dont » de 350, jamais additionné.
- Statuts : rien de ce qui dépend de 982 n'est « juste » ; 982 repris-n-1, a-prouver ou ecart ; seuls 360 = 0 (352 = 0 juste) et 356 = 0 (354 = 0 juste) peuvent être justes, sans reprise.
- Aucun 0 déduit : 360 chiffré seulement si 982 ≥ min(352, plafond) (deficits-entite.js:94) ; 982 bis et 982 ter toujours à prouver.
- 356 et 346 : crédit au 699 bloque (deficits-entite.js:117) ; montant imprimé montré, jamais pris ; 0 seulement de 354 = 0 ou d'une 352 / 370 précédente lue à 0.
- Plaquette précédente (api/_compta_liasse_entite.js:44-47) : même règle « lue » que la plaquette de l'exercice ; clé dans sources.liasse_n1 ; périmé si rangée à nouveau (testé).
- plafondImputation (api/_societes_suivi.js:49) : l'indice de .map est ignoré ; appels existants verts ; seule fonction du plafond, réutilisée par la 2033-D.

MOYEN :
1. api/_compta_liasse_entite.js:47 : plaquette précédente lue, ses a_prouver mis à [] et absents de la raison de 982 ; défendable (jugement case par case, comme la plaquette de l'exercice), à écrire dans le champ fin et à montrer dans la raison au lot suivant.
2. Type « nombre » de 982 ter non fait (config/liasse-cases.json:294) : avec liasse_repris, repris_depose peut montrer 1 comme des euros ; comportement d'avant le lot, jamais pris dans un calcul ; acceptable en fait:false avec sa raison.

FAIBLE : aucun test d'intégration ne chiffre 370/372 après la seconde passe (unitaires seulement) ; LIMITES_360 aussi dans la raison de 360 = 0 ; 356 = 0 exige 354 juste ou repris et le 699 bloque aussi quand 354 = 0 (plus strict que la fiche) ; garde 984 négatif non atteignable (déclarée).

Lancé : deficits-entite, deficits-rangement, chelsy-rf-formules, regles-fiscales, compta-lot51e, societes-suivi : 64 tests, 62 passés, 0 échec, 2 sautés (S3, clé de test absente, tournent en recette) ; 38 fichiers qui appellent casesEntite, rangerLiasseEntite ou la version : 371/371. Tests : seule la version attendue change (26 → 27), 6 fichiers.
