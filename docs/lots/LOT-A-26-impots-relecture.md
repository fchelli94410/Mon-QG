Verdict : pro

- Base : 526857c9d9ecc6e0d8074c34c4bf809aadf64841
- Relu : c84da7d1048261a467322f8fe15be41f6d1d4077 (code du lot relu au commit 701333c0d813e88d56b53998dbb0ec4b5388e388, puis fusion relue)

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

## Fusion avec la branche de recette : « pro »
- Relu après fusion : 020a557fded4fd0a87bead8bbb3019a179b4e558
- Un seul conflit, réglé à la main dans `compta/preuves/fin-lmnp.js` (signature des sources : version des impôts d'un lot, jeu du statut d'un autre). Agent indépendant : rien de perdu des deux côtés, seul ce fichier diffère de la fusion automatique, 156 tests sur 156.

## Seconde fusion et lecture de la config : « pro »
- Commits relus : 3a413ec396ecfec66ba71b11600547c6bcd58b70 et c84da7d1048261a467322f8fe15be41f6d1d4077
- Les tests complets avaient refusé la forme de lecture de la config (panne possible en ligne) : corrigée. Conflits de `fin-lmnp.js` et de l'index des fichiers : rien de perdu, « banque complète » du lot A23a calculée avant l'appel. FAIBLE : pas de test de bout en bout avec une banque partielle.
