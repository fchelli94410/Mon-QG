Verdict : pro

Base : fe28163fec382595b87ac5717444a7c92fc7de27
Relu : 3b91f17a890e311b80a63a872a1286e08ae2992f

Une relecture du code par un agent neuf qui n'en est pas l'auteur (a795157753141466b) : « pro », aucun grave, aucun moyen. Avant le code, la liste des cas avait eu un « non » (a210b801216d8d2d2), ses huit corrections ont été recopiées telles quelles. La première version du lot, jamais envoyée en recette, avait été relue « pro » ; elle a été reprise sous un nouveau nom parce que deux protections manquaient (sauvegarde récente, relevés contrôlés).

## Essayé par le relecteur
- 40 essais bons ; 18 sabotages, 15 attrapés ; trois fuseaux et quatre dates simulées sans échec ; forme réelle du jeu des relevés comparée à celle des données inventées.
- Exercice à juger, op=societebase et passage complet : mêmes demandes, même ordre, mêmes phrases. Seul « journal-provisoire-<société> » peut être écrit ; 2025 est jugé, donc jamais provisoire.
- Journal public : jours, nombres et codes, ni montant, ni compte, ni libellé.

## Faibles, reportés
- Le branchement des contrôles dans la route est vérifié par le texte du programme, pas par un vrai appel ; s'il sautait, le robot finirait rouge, mais après le rangement.
- L'appel de la phrase de fin dans le programme principal n'est pas essayé (la phrase seule l'est).
- Deux essais passent par le vrai contrôle de la sauvegarde : ils échouent sur une machine où l'adresse de la base est réglée ; ce n'est pas le cas de la recette.
- Un compte ouvert en cours d'année serait compté « à la suite coupée » ; aucun aujourd'hui.
- Un message d'essai cite l'ancien nom du lot.

## Hors du lot
- Suite complète : un essai du lot arret-compta-2 (« une à la fois ») a échoué une fois sous forte charge, bon relancé seul ; signalé au fil des robots.
