# Tableau « travail pro »

Généré par scripts/tableau-pro.mjs. Vert : 3 sur 17.

| N° | Métrique | État | Valeur | Source | Raison si rouge |
|---|---|---|---|---|---|
| 1 | Actions avec « fini quand » et état, ouvertes avec date prévue, numéros uniques | rouge | 82 actions dont 44 ouvertes ; sans « fini quand » : 0 ; ouvertes sans date prévue : 4 (22, 23, 58, 28) ; numéros en double : 0 ; sans état : 0 | docs/FEUILLE-DE-ROUTE.md | Actions reprises ou mises de côté le 22/12 sans nouvelle date prévue (22, 23, 28, 58) : dates à donner par le fil LMNP, aucune inventée. |
| 2 | Plan relu « pro » (ligne « Relecture : pro (date, relecteur) ») | vert | oui | docs/FEUILLE-DE-ROUTE.md |  |
| 3 | 0 action ✅ rouverte | vert | 0 | historique git de docs/FEUILLE-DE-ROUTE.md |  |
| 4 | Écart durée prévue / réelle ≤ 30 % | rouge | non mesuré | journal des actions (à créer) | Pas encore de journal des actions (début, fin, durée prévue) : à ajouter dans la feuille de route. |
| 5 | Avance sur les échéances fiscales | rouge | non mesuré | échéances par action (à créer) | Échéances fiscales 2027 pas encore listées par action : à ajouter (bloc E). |
| 6 | 0 question hors liste, 0 changement sans ordre écrit | rouge | non mesuré | journal du coordinateur | Mesure manuelle seulement (messages du coordinateur) : pas encore de journal lisible par programme. |
| 7 | 0 chiffre sans lien vers sa preuve | rouge | non mesuré | rapports de relecture | Contrôlé par chaque relecteur de lot, pas encore par programme. |
| 8 | Tests 0 échec et chaque règle compta testée | rouge | non mesuré | recette + tableau règle ↔ test (à créer) | Tests : 0 échec vérifié par la recette ; tableau règle ↔ test pas encore construit. |
| 9 | Aucune mise en ligne sans « pro » | vert | 261 fiches de lot, 0 sans « pro » | docs/lots/*.json + scripts/controle-lot.mjs (recette) |  |
| 10 | Rapprochement bancaire à 0,00 par compte et par mois | rouge | non mesuré | base (soldes) | Rapprochement par compte et par mois : en base (robot « Journal de banque »), pas encore lu par ce tableau. |
| 11 | Débit = crédit, 0 doublon, réimport = 0 ligne | rouge | non mesuré | base (journal) | Débit = crédit et 0 doublon : contrôlés en base par les robots, pas encore lus par ce tableau. |
| 12 | Lignes de banque avec pièce ou « à prouver » | rouge | non mesuré | base (liens) | Lignes de banque avec pièce ou « à prouver » : en base (base-liens), pas encore lues par ce tableau. |
| 13 | Compteur « justes » non régressif | rouge | non mesuré | base (liasse) | Compteur « justes » : en base (base-liasse), historique pas encore suivi par ce tableau. |
| 14 | Production sans erreur, robots verts, restauration < 7 jours | rouge | non mesuré | Vercel, GitHub Actions, sauvegarde | Restauration de sauvegarde jamais essayée ; production et robots pas encore lus par ce tableau. |
| 15 | Chaque choix comptable : règle, source officielle et verdict « pro » d’un expert-comptable indépendant | rouge | 21 choix ; sans source : 6 (usage-prive-partiel, repli-prudent, part-pret-prix-acte, part-charges-tantiemes, chelsy-dat-classement, chelsy-sci-compte) ; sans verdict « pro » : 14 | config/decisions-compta.json | Journal des choix comptables créé le 21/12 : aucun choix n'a encore le verdict « pro » d'un relecteur expert-comptable indépendant avec son rapport, et quatre n'ont pas de source officielle écrite. Les décisions déjà tranchées dans config/decisions-ecarts.json ne sont pas encore reportées dans ce journal. |
| 16 | 0 question comptable posée à l’utilisateur | rouge | 1 depuis le 2026-12-21 (2026-12-21 ménage de juillet : facture ou rapport) | config/questions-utilisateur.json | Une question comptable a été posée à Franck le 21/12 (ménage de juillet) : faute, la règle et la source devaient trancher. Journal tenu à la main par le coordinateur, pas encore lu automatiquement. |
| 17 | Durée du dernier passage réussi de chaque robot ≤ son plafond | rouge | Classement (compta) non mesurée (API GitHub 401) ; Journal de banque (compta) non mesurée (API GitHub 401) ; Comptes intermédiaires (compta) non mesurée (API GitHub 401) | API GitHub actions/runs + config/tableau-pro.json › plafondsRobots | Durée des robots mesurée par l'API GitHub seulement quand le tableau est généré avec GH_TOKEN ; le dernier passage réussi du robot Classement mesuré avant le lot « robot incrémental » durait bien plus que 10 min (journal du run 50777849203 : 85 min de travail). |
