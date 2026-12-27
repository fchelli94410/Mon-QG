Verdict : pro

Lot plafond-jour-unique-1, relu de 6d9e404a36cb480184784bf87c4ecb418575abac à cc9c7f2471979744f900f971368cfcb63639b490.

GRAVE : 0. MOYEN : 0.

Vérifié
- scripts/garde-fou.mjs:102-111 : 100 ne vaut que si le minuit UTC du départ est exactement le jour écrit. Sans date : 60. Exception mal écrite : refus tous les jours.
- `config/transfert.json` : seul `scripts/garde-fou.mjs` le lit, essais mis à part. La sauvegarde lit une autre partie, inchangée.
- Plafond d'un passage : toujours `passe_mo` (25), non touché par l'exception.
- Mois : 31 × 60 + 40 + 1 800 = 3 700 Mo, sous 5 000.

Essais lancés dans une copie jetable
- `arret-compta` : 27 réussis, 0 échec. `config-sans-montant` et `regles-reglages-valeurs` : 40 réussis, 0 échec, avec réglages privés inventés. eslint (3 fichiers changés) et tsc : rien.
- Cinq altérations, toutes attrapées : date non transmise, « ce jour et avant » au lieu de « ce jour », contrôle du 30 février retiré, passage relevé à 40, jour déplacé au 28.
- Horloge simulée au 28/12/2026 (0 h 10 et 15 h UTC) et au 27/12/2027 : `arret-compta` 27 réussis à chaque fois. Ces essais ne dépendent pas de la date réelle.
- Suite complète non relancée par moi.

FAIBLE
1. docs/essais/LOT-plafond-jour-unique-1.json, cas « Exception mal écrite » : « 16 écritures fausses » ; l'essai (tests/arret-compta.test.js:55-56) en compte 22. Erreur de compte, sans effet sur la preuve. Les autres résultats concordent avec le code et les essais ; ce qui n'a pas été rejoué est dit.
2. docs/lancements/LOT-plafond-jour-unique-1.json, départ à 23 h 50 : « 25 Mo au plus par passage » est juste, mais jusqu'à quatre passages peuvent chevaucher minuit, donc 100 Mo comptés le 28 (60 avant ce lot). Les robots de nuit du 28 pourraient alors être réduits ou refusés. Éviter les lancements juste avant minuit UTC.
3. Même fiche, « risques » : l'accord et le dépassement de l'offre de la base sont déclarés ; je n'ai pas pu les vérifier.

Données privées : aucun montant, compte, adresse ni clé ajouté ; seulement un prénom déjà présent dans le dépôt et des volumes en Mo.
