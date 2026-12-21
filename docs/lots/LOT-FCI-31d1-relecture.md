Verdict : pro

Lot FCI-31d-1 : factures émises (ventes) de l'entité lues en faits (lecteur facture-emise, entrée documents « ventes », jeu documents-fci-ventes), contrôles de lecture fermés et contrôles d'ensemble (copie, n° en double, doublon possible, autre exercice, ordre, n° manquants hors n° douteux).

Base : fbf6153688764deb49662d6309ab3cd69775e587
Relu : 0c89871d2b9544521d8fe9cf18244d14b636b54a

Relecture 1 (agent af3f268b9f75886cc, Sonnet) : « non », 3 GRAVE (tests des entrées cassés ; n° OCR « 1O2 », « 102A », « 102 103 » deviné ; avoir lu positif) et 4 MOYEN (montant lu sur un préfixe, date hors calendrier, SIREN noyé dans une suite de chiffres, n° en double entre exercices). Tous corrigés au commit 0c89871d, avec tests. Le SIREN n'est plus recopié dans l'entrée : « societe » = celui de la fiche de la société (config/<entité>.json, chiffresSociete).

Relecture 2 (agent a98d550bc34308a8d, Sonnet) : « pro », 0 GRAVE ; 104 tests des lots liés verts (vercel-embarque, valeurs-en-dur, IND1, indépendance compris). Défauts de la relecture 1 tous corrigés sans régression.

MOYEN reportés au lot 31d-2 (à corriger AVANT de relier un encaissement par le n°) :
1. n° du modèle « FACTURE N° » lu sur un préfixe pour « 2025-102 », « 102/2025 », « 102.1 », « 102-A », « 102,5 » : exiger une fin de jeton après le n°, tests associés.
2. n° manquants : plafonner l'écart listé (un n° isolé à 6 chiffres remplirait le jeu), raison « séquence illisible » au-delà.
FAIBLE reportés : « avoir » en minuscules (verbe) écarte une vraie facture (refus du côté sûr) ; montant suivi de « ,5 » ; SIREN en « 123.456.789 » refusé ; ordre comparé hors exercice ; n° « 0 » accepté ; client du modèle tableur non validé hors PDF réels.

Contrôle sur les 13 PDF réels (local, OCR des 4 scans) : 12 n° lus = nom du fichier ; 274 (OCR « 27477 ») signalé « nom différent du texte » et sorti de la séquence ; n° manquants 271 et 274 ; 265 copie 2 date ambiguë ; 266 et 268 en double ; 268 (2e exemplaire), 273, 274 doublons possibles ; 275 OCR somme et taux à prouver. Aucun chiffre deviné.
