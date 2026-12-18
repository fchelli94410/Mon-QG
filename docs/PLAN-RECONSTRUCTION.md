# Plan de reconstruction de la comptabilité (18/12/2026) — SEULE référence compta

> Ordre de Franck du 18/12/2026 : les anciennes règles (cahier des charges compta, DECISIONS, règles `config/` antérieures au 18/12) sont abandonnées. Pour tout ce qui touche aux chiffres de la comptabilité, ce fichier est la seule référence. Une règle de classement n'est écrite qu'à l'étape 4, et seulement si un écart avec un juge extérieur la justifie (pièce + règle officielle PCG/BOFiP ; Fideliance n'est pas la vérité absolue : s'il a tort, on l'écrit avec la source).
> Franck ne valide rien entre les étapes : chaque étape est jugée par son juge extérieur et son test bloquant ; compte rendu au coordinateur du projet.

## Ce qui change par rapport à avant

| Avant | Maintenant |
|---|---|
| Les chiffres partent du registre Excel, tapé à la main | L'Excel n'est plus jamais lu. Il devient une simple sortie |
| La banque sert seulement à vérifier | Chaque opération de banque devient une ligne dans Supabase, toute seule, une seule fois |
| On corrige ligne par ligne quand une erreur apparaît | Rien n'est tapé à la main. Une opération non classée = « à classer », jamais oubliée |
| « Fait » dès que le code est écrit | « Fait » seulement quand le tableau d'écarts avec un juge extérieur est à 0 € |
| Le juge, c'étaient nos propres tests | Le juge, ce sont tes relevés de banque et les comptes 2025 de Fideliance |
| Chaque fil repart sans mémoire | Ce plan est écrit dans le code ; chaque fil le lit avant de travailler |

## Les 8 étapes, dans l'ordre

On ne passe à l'étape suivante que quand le tableau d'écarts de l'étape est à 0 € (ou chaque écart expliqué par une pièce et une règle officielle).
On commence par la location meublée (LMNP) 2025, parce que Fideliance a fait ses comptes : on sait quel est le bon résultat.

### Étape 1. Les relevés de banque 2025
- **Quoi :** lire tous les relevés 2025 des comptes de la location meublée.
- **Juge :** pour chaque mois, solde de début + opérations = solde de fin imprimé par la banque, au centime. Le solde de fin d'un mois = le solde de début du suivant. Aucun mois manquant.
- **Preuve montrée :** un tableau compte par compte, mois par mois, avec l'écart (0,00 €).

### Étape 2. Chaque opération dans la base
- **Quoi :** chaque opération des relevés devient une ligne dans Supabase (date, montant, libellé, compte, relevé d'origine).
- **Juge :** nombre de lignes et totaux de la base = ceux des relevés, au centime, pour chaque mois.
- **Preuve montrée :** même tableau, base contre relevés.

### Étape 3. Airbnb, Booking, Abritel, gérants, conciergerie
- **Quoi :** lire leurs relevés de versements, comme des comptes à part.
- **Juge :** chaque versement = un crédit sur ta banque, au centime ; leurs totaux de l'année = ceux de Fideliance.
- **Preuve montrée :** liste des versements reliés, et liste de ceux qui ne le sont pas.

### Étape 4. Classer chaque ligne
- **Quoi :** chaque ligne reçoit une catégorie (loyer, type de charge, perso, prêt, virement entre tes comptes) par une règle écrite. Sans règle : « à classer ».
- **Juge :** total de chaque catégorie = total du même compte chez Fideliance 2025, au centime.
- **Preuve montrée :** tableau catégorie par catégorie, et chaque écart ligne par ligne.

### Étape 5. Les factures
- **Quoi :** relier chaque charge à sa facture rangée.
- **Juge :** montant de la facture = montant payé en banque.
- **Preuve montrée :** liste complète des charges sans facture.

### Étape 6. Le bilan de fin d'année
- **Quoi :** amortissements, charges à payer, part perso.
- **Juge :** chaque case de la liasse 2025 = liasse déposée par Fideliance, au centime.
- **Preuve montrée :** la liasse calculée à côté de la liasse déposée, case par case.

### Étape 7. Pareil pour FCI, puis Chelsy, puis le perso
- Mêmes étapes 1 à 6, juge = comptes 2025 de chacune.

### Étape 8. 2026
- Seulement quand 2025 est juste au centime pour les quatre.
- Même chaîne, déjà prouvée. Juge : soldes de tes relevés 2026 ; plus de cabinet pour comparer, donc chaque ligne doit être classée et justifiée.

## Ce qui garantit que ça ne recommence pas
1. Chaque étape a son test automatique qui bloque toute mise en ligne si l'écart n'est plus à 0 €.
2. Aucun outil ne permet plus d'écrire un chiffre à la main.
3. Un chiffre non prouvé s'affiche « à prouver », jamais comme sûr.

## Ce qu'on garde de l'ancien code
Seulement ce qui passe le juge de son étape : la lecture des relevés (étape 1), le calcul de la liasse (étape 6). Le reste n'est pas gardé tant qu'il n'est pas prouvé.

## Avancement (aucun montant ici : dépôt public, D104)
- Étape 1 (LMNP 2025) : TENUE le 18/12/2026. 5 comptes (LCL, BRED, Crédit Agricole : prêts ; Société Générale : versements des plateformes ; N26 : achats), 68 relevés, 0 écart, 0 trou. Comptes trouvés en cherchant chaque montant du FEC 2025 dans tous les relevés rangés. Preuve hors dépôt : dossier du projet `cause-profonde/etape-1/` (tableau + programmes `soldes.py`, `soldes2.py`, `chaine.py`, `match.py`).
- Étape 2 (LMNP 2025) : en cours.
- Fait prouvé en route : le FEC LMNP 2025 du cabinet n'a aucun compte 512 (tout passe par 108000) ; le juge des soldes est donc la banque, le FEC juge les étapes 4 et 6.
