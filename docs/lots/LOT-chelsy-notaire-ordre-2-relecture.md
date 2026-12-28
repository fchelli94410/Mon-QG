Verdict : pro

Lot : chelsy-notaire-ordre-2
Relecteur : relecteur indépendant code notaire-ordre-2 28/12/2026 (pas l'auteur)
base : 38a7eacced52633a35c359405330ce383684de4f
relu : 299da78fe92433cf61c823881a22db4bf4fcb086
GRAVE : 0

## Points vérifiés
- cleNom (compta/faits/notaire-tiers.js) : texte seul, sinon clé vide ; normaliserNom, civilité retirée seulement si premier mot et dans la liste fermée (m, mr, mme, mlle, monsieur, madame, mademoiselle) ; mots triés, doublons gardés (multiensemble) ; clé vide jamais égale (memeNom rend [] si clé vide). Aucune inclusion, aucun nom partiel : égalité stricte des clés.
- memeNom : personnes physiques seulement. memesAssocies : clé triée pour les physiques, chaîne normalisée pour les morales (MOYEN 2 de l'avis traité, testé ordre-10). Contrôle de qualité à la date du débit : payeurs stockés en clé, comparés par la même clé.
- Deux associés physiques à la même clé : AMBIGU, aucune requête de banque (ordre-6).
- Conditions du lot tiers-2 gardées : seule la comparaison des noms change ; banque du tiers, fenêtre, couverture, qualité, liste illisible inchangées (ordre-12, anciens cas verts).
- PAPIER_QP_CONTREPARTIE (compta/faits/od-fin.js) : segment propre de RAISON_QP_CONTREPARTIE, statut et montants inchangés. P-QP-CONTREPARTIE : un seul motif, ancré ^…$ sur la constante exacte, parenthèses et points échappés ; test qui refuse préfixe et suffixe. Contexte lié C-QP-CONTREPARTIE : textes exacts (comparaison par égalité dans liasse-etape38.js), égaux aux segments de la vraie constante, valables seulement avec ce papier sur la même case. Aucun motif large.
- Versions : journal-3, liasse-entite-38, liasse-attente-5, avec la phrase du lot ; tests de version montés ; aucune trace restante de l'ancienne version dans le code ou les tests.
- Essais : les 16 cas et les 3 pannes de la fiche ont une preuve ; écart déclaré (cas du compteur, conforme false) prévu par la fiche elle-même.
- Tests ciblés rejoués sur relu : 14 fichiers, 233 tests, 0 échec.
- Dépôt public : noms inventés ; nombres des tests inventés ; les deux comptes à six chiffres d'un test existant sont des comptes généraux du plan comptable, déjà présents avant le lot (seule la version a changé), pas une valeur privée.

## Écarts déclarés
- Compteur des quotes-parts encore « bloquante » : acceptable. La fiche le prévoit (« sinon la case reste bloquante et la fin le dit »). Le résultat est prudent (bloquant plutôt qu'un faux « en attente »). Le papier est bien nommé.
- MOYEN 3 de l'avis réfuté, avec raison : avec les points, normaliserNom laisse deux espaces et ne colle pas les initiales (« M. J. Durand » donne « durand j ») ; sans les points, les initiales sont collées, la civilité reste et le résultat est ABSENT (sûr). Les deux cas sont testés (ordre-3b).

## MOYEN
- M1 : la preuve du PV, à la fin de la raison des quotes-parts, n'est dans aucune liste : la case reste bloquante. Un lot suivant doit classer ce segment (texte variable) par un motif ancré, ou le sortir de la raison de la jambe du compte courant, pour que la case passe « en attente » du papier.

## FAIBLE
- F1 : la civilité « m » est aussi une initiale possible. Un associé écrit « M. Durand » (initiale) et un payeur « DURAND » donnent la même clé. Il faut quand même deux noms réduits à un seul mot. La comparaison des noms d'un seul mot existait déjà avant le lot.
- F2 : certains tests écrivent la version du journal en dur au lieu d'importer VERSION_JOURNAL. Il faudra les remonter à chaque nouvelle version.
