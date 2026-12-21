Verdict : pro

Lot 20 (étape 6, verdict de chaque ligne de banque « pièce attendue », verdicts-1). Base : 67fdd5137394a84758c259124b72cdee1239ab9c. Relu : 49da75ecd230c6cd8655d2630d4a567ea2eb3a2a.

Objet : compta/preuves/verdicts.js juge chaque ligne de type piece : reliee (pièce LMNP reliée), perso (seulement des pièces d'un autre domaine reliées), annule (achat puis remboursement du même marchand, même compte lu, même montant, 10 jours au plus, contreparties uniques et mutuelles, aucun virement, aucune ligne reliée), a-prouver avec raison. Rangé dans base-verdicts:<an> avec la date de la banque utilisée, recalculé avec les liens (robot « Classement » et noter_pieces) ; chercher_base table banque rend verdict, raison, compte des verdicts et le filtre verdict, seulement si les verdicts suivent la banque et les liens en base. « Payé par un gérant » attend le lot 3 du plan de la base.

Relectures indépendantes :
1. a77f5c664362b598e : non. GRAVE : un mot commun suffisait pour dire « même marchand ». MOYEN : compte non lu, verdicts périmés rendus, ligne illisible oubliée, test rangerBanque affaibli. Tout corrigé (c079b88).
2. a1bd60d365bf01470 : non. GRAVE : verdicts masqués après noter_pieces (date de la banque comparée à la date des liens). Corrigé par banque_maj ; MINEUR corrigés (fenêtre lue de joindre, date d'achat, décompte exact, compte_verdicts) (49da75e).
3. a1275eda772f4e040 : pro, 0 GRAVE, 0 MOYEN. MINEUR restants : raison « aucune pièce rangée au montant » aussi quand la pièce au montant est déjà reliée ailleurs ou d'une autre année ; filtre verdict sur verdicts pas à jour = 0 ligne avec note ; base-banque sans maj jugée à jour ; commentaire −10/+60 en dur.

Tests : tests/compta-lot20.test.js (9) et tests/compta-base.test.js, 52/52 ; npm test complet sur 49da75e.
