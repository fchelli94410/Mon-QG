Verdict : pro

Relecture indépendante du lot A77s (étape 77, b9 : versements des plateformes datés après le 31/12 contrôlés dans la banque de l'année suivante, sans écriture), par l'agent a22d2ca2ea788c5a7, sur git diff 9db283effa3540117685ef152648ac50de2d3eba..c4714ae1ab3ae32d515dc8baf181075c6f6338cc (base 9db283effa3540117685ef152648ac50de2d3eba, relu c4714ae1ab3ae32d515dc8baf181075c6f6338cc, version qui contient les essais docs/essais/LOT-A77s.json du code 920c34df2e9b1f43a1919520e1ef4a2ec970f06f).

Essais lancés par le relecteur : tests A77s, A24b et A5a5c 34 sur 34 ; tests A77* et A24* 401 sur 401.

Conforme à la fiche : séjour relié au versement entier qui le contient (versementsApres), somme des nets = « verse » exigée ; ligne de banque au centime, libellé de la config, délai, jamais réutilisée ; deux lignes identiques = ambigu ; toute autre ligne du même code après le 31/12 empêche « prouve » ; banque N+1 en panne = comportement d'avant ; nouvelles causes sans effet sur le total ; l'écriture du journal reste « à prouver » tant que le module l'est (limite écrite dans la fiche). Aucune valeur réelle, aucune valeur déduite.

GRAVE : aucun.

MOYEN (reporté, sans effet sur 2025 : aucun versement en transit) : sejours-a-recevoir.js:162 contre :189, les séjours versés après le 31/12 sont cherchés avant les versements en transit plus anciens ; la fiche dit « par date ». Correction prévue : une seule liste triée par date, ou « ambigu » pour une ligne candidate aux deux recherches.

FAIBLE (reportés) : deux versements du même jour et du même montant pour une ligne (ordre de la liste) ; doublon sur deux comptes différents non signalé ; test « ordre de l'export faux » qui force « verse » au lieu de déplacer une réservation ; aucun test que fin-lmnp.js passe « suivantes » (et null en panne).
