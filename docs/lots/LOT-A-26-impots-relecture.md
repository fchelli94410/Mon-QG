Verdict : pro

- Base : 526857c9d9ecc6e0d8074c34c4bf809aadf64841
- Relu : 701333c0d813e88d56b53998dbb0ec4b5388e388

Deux relectures indépendantes (agents sonnet, lecture seule, 22/12/2026).

## Relecture 1 (commit 32fd6ce781e92c43b451c7fa519923d746416c89) : « non »
- GRAVE : deux avis au même numéro mais de montants différents (dégrèvement compris), l'un disparaissait sans être signalé. Corrigé : copie seulement si numéro, montant, date et bien sont égaux et sans autre débit ; sinon « numero-en-conflit », aucun des deux compté. Test ajouté.
- MOYEN, corrigés avec un test : avis de cotisation foncière rangé hors location meublée alors que son débit y est ; panne du module absente de « erreurs » ; remboursement au libellé abrégé non listé.
- MOYEN, gardé : deux copies sans lien, comme les rend le rapprochement réel, restent à prouver ; prudent, jamais compté deux fois.
- FAIBLE : écriture illisible du cabinet (la comparaison devient vide) ; total zéro au lieu de vide sans avis (corrigé).

## Relecture 2 (commit 701333c0) : « pro », 0 GRAVE, 0 MOYEN
FAIBLE, laissés :
1. écriture 63 illisible : comparaison vide, sans raison écrite ;
2. crédit au libellé générique du Trésor, sans mot de taxe : pas listé ;
3. avis présents mais aucune ligne de banque : total zéro au lieu de vide, statut à prouver ;
4. avis d'un autre domaine relié au même débit qu'un avis de location meublée : pas signalé ;
5. ligne de banque illisible écartée sans mot (refusée en amont par la production).

Essais : l'exercice clos rejoué avec les montants attendus donne un total prouvé égal à l'attendu ; les deux biens à quote-part et la taxe d'habitation sont à prouver, hors total. Tests du lot : 19 sur 19. Un échec vu hors du lot (heure affichée) venait d'un lancement sans TZ=Europe/Paris, posé par `npm test`.
