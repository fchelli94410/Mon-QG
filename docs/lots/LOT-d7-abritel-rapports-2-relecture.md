Verdict : pro

Lot d7-abritel-rapports-2, relecture indépendante du code par l'agent aa56a707eb377e070, en lecture seule.
Base : d8336d1c92e01a0efb3997f433399a3e42ded598
Relu : 7f7709ac4e745800150ad8c50b53ad8a41b50e89

Le lot fait entrer au 418 les séjours Abritel des rapports de paiement absents de l'export « Revenus » sans second calcul. La règle des lignes est sortie telle quelle de preuvePaiement dans lignesDuRapport, le brut, les frais et le net suivent la même égalité que la preuve de taxe, et le partage par nuits reste à regularisation.js. Un séjour n'entre au 418 que s'il est relié à une seule ligne de banque de l'année suivante au montant net exact, avec le motif de la config et le n° d'annonce entier ; tout doute (export, jeu « nuits », banque de l'exercice non prouvée complète, ligne déjà prise, ambigu, remboursé, gérant, config illisible, panne de base) écrit une cause marquée abritel et ne met rien au 418. Les clés des jeux « taxe-tva » et « abritel » entrent dans les sources et dans la signature de fin d'année ; une panne donne « non-lu » et le reste est calculé comme avant. Les tests ciblés passent (31 sur 31, puis 1475 réussis et 0 échec sur les 90 fichiers voisins), et aucune valeur réelle n'est ajoutée au dépôt.

GRAVE : aucun.
MOYEN (non bloquant, lot suivant) : sejours-a-recevoir.js:161, un séjour dont la première ligne lue dit une arrivée avant le 1er janvier et une autre ligne une arrivée dans l'exercice est écarté sans cause ; aucun chiffre faux, cas peu probable sur les vraies données.
FAIBLE : ligne sans n° ignorée (comme avant) ; n° exclus pris du seul jeu « abritel » de l'exercice ; config/taxe-tva.json couverte indirectement par la clé du jeu « taxe-tva » ; bien absent du jeu « nuits » classé « bien inconnu » par regularisation.js.
