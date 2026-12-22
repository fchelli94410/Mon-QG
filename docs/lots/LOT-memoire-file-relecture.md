Verdict : pro

Lot memoire-file (C185, GAR10) : au plus 2 recherches à la fois dans la mémoire, par serveur ; plus de nouvel essai après 20 s.
Base : a81e7a56d9bab726ef2eb5b00fd83ad88fcf7a57
Relu : d4503a644404b423fb3874170b738630e714b196
Relecteur indépendant, lecture seule, 2e relecture (la 1re portait sur d47475ed1cd9a146c4f515af8fa5b75708beb702). Aucune requête sur la vraie base ni sur la production.

## GRAVE : 0

## MOYEN : 1

1. **La limite de 20 s supprime des essais qui trouvaient** (api/_souvenirs.js, chercher : « Date.now() - debut > 20000 »). Le compteur part avant l'attente du tour. Simulé sur le vrai code, base qui coupe à 8 s :
   - une question seule, sans aucune file : après 3 coupures (24 s), le dernier essai, à 1 mot, n'est plus jamais tenté. Avant le lot : trouvé en 25 s ; maintenant : échec à 25 s ;
   - 4 formulations, base qui ne répond qu'à 2 mots ou moins : avant, trouvé en 19 s ; maintenant, un seul nouvel essai (3 mots) puis erreur à 33 s.
   Il faut une base très lente ; l'échec est dit en clair (« Mémoire : erreur »), jamais un faux « rien trouvé » dans chercher_document. Donc pas bloquant. Mais la phrase de C185 « Aucun changement … dans les résultats » est inexacte dans ces cas.
   Remède essayé sur une copie : 30 s au lieu de 20 s. La question seule retrouve son résultat, et 4 formulations toutes coupées restent sous 55 s (voir le tableau). Les 4 formulations à 2 mots ne sont récupérées qu'en partie.

## FAIBLE : 3 (laissés, déjà signalés)

1. Une recherche abandonnée par la fiche (2,5 s, api/_coeur/ficheClaude.js:35) ou par le guichet (api/_coeur/guichet.js:248) garde son rang ; la carte suivante peut s'afficher sans « Documents trouvés », sans le dire.
2. preuvesDe (api/_fermeture.js:311-325) lance jusqu'à 12 recherches ensemble : passage plus long. Avec la limite de 20 s, celles de fin de file n'ont plus de nouvel essai si elles sont coupées ; elles comptent alors comme « rien trouvé » (déjà le cas avant pour un échec) : l'attente reste ouverte, revue plus tard.
3. Message en anglais quand le délai de 20 s d'un appel est atteint.

## Remarques de la 1re relecture

- MOYEN 1 (chercher_document perdait toute sa réponse à 55 s) : **corrigé**. Rejoué par l'outil complet (api/mcp.js appeler + chercherDocument), OneDrive, Outlook et Notion prêts.
- FAIBLE 3 (délai non testé) : corrigé. Délai retiré, délai à 1 h, limite de 20 s retirée ou nouveaux essais supprimés : le nouveau test échoue à chaque fois.
- FAIBLE 5 (doc) : corrigé, sauf la phrase citée au MOYEN 1.

## Simulation (temps réduit 20 fois, fausse base)

| Cas, 4 formulations | Base a81e7a56 | 1re version | Relu d4503a64 | Essai à 30 s |
|---|---|---|---|---|
| Tout coupé à 8 s | 33 s, autres sources rendues | 55 s, tout perdu | 33 s, autres sources rendues | 42 s, autres sources rendues |
| Tout coupé, plus 4 autres recherches | 33 s | 55 s, tout perdu | 50 s, autres sources rendues | 49 s, autres sources rendues |
| Base muette | 55 s, tout perdu | 40 s | 41 s, autres sources rendues | 41 s, autres sources rendues |

Le cas « plus 4 autres recherches » passe avec seulement 5 s de marge.

## Contrôlé sans remarque

- La file elle-même n'a pas changé depuis la 1re relecture : ni place perdue, ni place comptée deux fois, ni blocage, 2 appels de front au plus dans tous les cas.
- Le nouveau test remet Date.now et AbortSignal.timeout en place tout seul ; les 2 tests C185 réussis 5 fois de suite.
- Aucune valeur propre à l'utilisateur dans le code ajouté.

## Réellement exécuté

- 7 fichiers de tests (memoire, coupure, carte, fermeture-auto, relances-recherche, orga-retraits-ret3, fiche-claude) : 81 réussis, 0 échec.
- 4 versions abîmées du code contre tests/memoire.test.js, sur une copie hors dépôt.

## Pas vérifié

- La vraie base : fréquence de 3 coupures de suite depuis C184, et gain réel de la file.
- Les 45 coupures citées par C185 (journaux non lus).
- La suite complète de tests et les tests d'écran.
