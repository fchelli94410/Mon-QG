# Tableau « travail pro »

Généré par scripts/tableau-pro.mjs. Vert : 2 sur 14.

| N° | Métrique | État | Valeur | Source | Raison si rouge |
|---|---|---|---|---|---|
| 1 | Actions avec « fini quand », état et date | rouge | 54 actions ; sans « fini quand » : 15 (2, 3, 5, 6, 7, 8, 17, 28, 29, 42, 43, 45, 46, 47, 54) ; sans date : 35 | docs/FEUILLE-DE-ROUTE.md | Les actions n'ont pas encore de date prévue ; la feuille de route est en correction après la relecture « non » du 21/12. |
| 2 | Plan relu « pro » (ligne « Relecture : pro (date, relecteur) ») | rouge | non | docs/FEUILLE-DE-ROUTE.md | Relecture indépendante de la feuille de route du 21/12 : « non » (oublis : article 39 C, déficits, LMP/SSI, TVA, taxe de séjour, FEC A47, bloc 2026, inventaire) ; corrections en cours. |
| 3 | 0 action ✅ rouverte | vert | 0 | historique git de docs/FEUILLE-DE-ROUTE.md |  |
| 4 | Écart durée prévue / réelle ≤ 30 % | rouge | non mesuré | journal des actions (à créer) | Pas encore de journal des actions (début, fin, durée prévue) : à ajouter dans la feuille de route. |
| 5 | Avance sur les échéances fiscales | rouge | non mesuré | échéances par action (à créer) | Échéances fiscales 2027 pas encore listées par action : à ajouter (bloc E). |
| 6 | 0 question hors liste, 0 changement sans ordre écrit | rouge | non mesuré | journal du coordinateur | Mesure manuelle seulement (messages du coordinateur) : pas encore de journal lisible par programme. |
| 7 | 0 chiffre sans lien vers sa preuve | rouge | non mesuré | rapports de relecture | Contrôlé par chaque relecteur de lot, pas encore par programme. |
| 8 | Tests 0 échec et chaque règle compta testée | rouge | non mesuré | recette + tableau règle ↔ test (à créer) | Tests : 0 échec vérifié par la recette ; tableau règle ↔ test pas encore construit. |
| 9 | Aucune mise en ligne sans « pro » | vert | 38 fiches de lot, 0 sans « pro » | docs/lots/*.json + scripts/controle-lot.mjs (recette) |  |
| 10 | Rapprochement bancaire à 0,00 par compte et par mois | rouge | non mesuré | base (soldes) | Rapprochement par compte et par mois : en base (robot « Journal de banque »), pas encore lu par ce tableau. |
| 11 | Débit = crédit, 0 doublon, réimport = 0 ligne | rouge | non mesuré | base (journal) | Débit = crédit et 0 doublon : contrôlés en base par les robots, pas encore lus par ce tableau. |
| 12 | Lignes de banque avec pièce ou « à prouver » | rouge | non mesuré | base (liens) | Lignes de banque avec pièce ou « à prouver » : en base (base-liens), pas encore lues par ce tableau. |
| 13 | Compteur « justes » non régressif | rouge | non mesuré | base (liasse) | Compteur « justes » : en base (base-liasse), historique pas encore suivi par ce tableau. |
| 14 | Production sans erreur, robots verts, restauration < 7 jours | rouge | non mesuré | Vercel, GitHub Actions, sauvegarde | Restauration de sauvegarde jamais essayée ; production et robots pas encore lus par ce tableau. |
