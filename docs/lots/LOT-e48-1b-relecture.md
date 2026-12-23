Verdict : pro

Lot e48-1b (suite du lot e48-1 : deux tests bloquants refusaient la page /justes). Base a60dffb4a8b6debb9e15c2794cfd2a05e90cbf98 (fiche de lancement seule), relu 62a50750ffd5eff3977e066b25e762903957716c.

Avis avant code : a8e1b2399cb5934ee « pro » : exception au bandeau justifiée (statuts et montants des jeux de la reconstruction, jamais l'ancien registre ; raison à écrire avec les montants non tous prouvés) ; recopier aussi la remise à zéro globale, .row:first-child et les deux règles .charge.

Relecture (a778bc017c89ed854, sur 62a50750ffd5eff3977e066b25e762903957716c) : pro, 0 GRAVE. compta.css n'est plus chargé ; remise à zéro, .card, .row, .row:first-child, les deux .charge et .err recopiés à l'identique et dans le même ordre ; aucune autre règle utilisée ne manque ; l'exception au bandeau ne vise que « justes », les autres pages restent contrôlées ; aucune donnée réelle. Tests ciblés (inventaire, plan-reconstruction, e48-justes, e48-justes-ecran) : 0 échec.
MOYEN gardé tel quel, choix de l'auteur : la police de la page est maintenant celle de l'écran validé (Inter, SF Pro Text… de compta.css), au lieu de system-ui écrit au lot e48-1 ; cohérent avec /compta, aucun chiffre ni texte changé.
FAIBLE : aucun test n'arrêterait un ancien chiffre ajouté plus tard sur /justes (la raison de l'exception est écrite dans le test).
