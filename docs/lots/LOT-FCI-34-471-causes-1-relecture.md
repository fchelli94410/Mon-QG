Verdict : pro

Relecture indépendante du lot FCI-34-471-causes-1 (lecture seule, 29/12/2026).
Relecteur : agent indépendant, qui n'a écrit ni la fiche, ni le code, ni l'avis avant code.
base = 7934d88ae62e41b779c1e7ca46424030b7be7cbb
relu = a971f204a84e43a2143b2d3912ff9c038a622de1
Tout `git diff base..relu` a été relu : 33 fichiers. Le code touche api/_compta_faits_releves.js, compta/faits/banque-entite.js, compta/faits/journal-entite.js, compta/faits/journal.js, config/journal-entites.json et config/forme-journaux.json ; les autres fichiers sont des tests et des docs.

## Ce qui a été lancé
- node --test tests/fci-34-471-causes.test.js : 23 réussis, 0 échec.
- Tests touchés par le lot (fci-34-attente-cg, societes-base, classement-provisoire, causes-prets-1, fci-34-471-2, grand-livre-entite-1, forme-journaux, tous les chelsy-*, fci-32-*, fci31*, fci-34-portefeuille, frais-motif, regles-reglages-valeurs) : 0 échec.
- npm test complet : 12210 tests, 11957 réussis, 0 échec, 253 sautés, code de sortie 0.
- controle-lot, pris sur origin/main comme dans la recette : 3 erreurs, toutes du type « code changé après la relecture ou jamais relu » (f7b746d9, 7e450c92, a971f204). Elles viennent de la fiche docs/lots absente, seule erreur admise.
- La fiche docs/lancements/LOT-FCI-34-471-causes-1.json n'a qu'un commit, 34c887c9 : elle n'a pas été modifiée après.
- SELECT en lecture seule sur Supabase :
  - compta_releves à releves-3 : pour tous les comptes suivis, aucun écart entre « operations » et le nombre de lignes de compta_lignes à releves-3. Les seuls relevés sans ligne sont 2 relevés du compte DAT, dont les opérations valent 0.
  - Jeux de classement en ligne : le segment « non jugés ici » apparaît sur 4 lignes de CHELSY et 8 de FCI, comme le dit l'essai. Ce sont les seules raisons que C1 peut changer.

## Point central : 0/14/346 → 0/180/180
- Le jugement est juste. Les 166 cases passent en attente parce que les deux jambes du compte d'attente portent chacune un pieceManque. Le lot ne touche pas liasse-entite.js (jambesAttenteNommees) ni liasse-etape38.js (compte()).
- Chaque segment admis est un papier nommé et cherché :
  - dette : décompte de l'administrateur, recherche notée, décompte du cabinet « trouvé, à ranger en base », jamais « lu » ;
  - prévoyance : décision de rémunération, recherche notée, appel « trouvé, à ranger en base » ;
  - autres preuves nommées et cherchées (non trouvées), jamais exigées.
- Les cases attendent aussi les relevés de banque (P-RELEVES-BANQUE), un papier déjà nommé.
- Une raison admise à tort (le GRAVE de l'avis) : non trouvée. L'admission demande l'égalité exacte avec raisonGenerique, et :
  - un drapeau objet complet, avec autres_preuves sans chiffre ni « ; » et une recherche notée ;
  - une famille 4 ou 10 et le bon exercice ;
  - pour la famille 4, une date stricte face à la recherche de famille.
  Tout segment en plus (« incomplets », « non jugés ici », candidate en face, mention provisoire) fait échouer l'égalité.
- C1 vérifie bien que chaque relevé du jeu complet est présent dans journalDesReleves à VERSION_LECTEUR, et que chaque ligne lue vient d'un relevé du jeu (api/_compta_faits_releves.js:231). C'est la même garde que rangerClassementEntite.
- Règle des deux « non » de cg-1 : non reproduite.
  - Une raison admise par la famille n'est pas remise en tête de la jambe. La pièce n'est posée que si la raison de la jambe vaut exactement RAISON_SANS_TIERS ET que toutes les jambes sœurs sont prouvées ou reliées (journal-entite.js, poserPiecesAttente, inchangé sur ce point).
  - Si l'entrée attrape plus d'une ligne, ou si plusieurs entrées s'appliquent, e1 vaut null : rien n'est admis.
- Pas de 2e calcul :
  - soldesDuJeu est extrait de lignesSoldes, qui l'appelle ;
  - raisonGenerique est le seul texte générique, réutilisé par le journal ;
  - aucun recalcul de complétude.
- CHELSY : seuls les 4 segments de famille 10 changent. Le texte « non jugés ici » n'est lu nulle part ailleurs dans compta/ ni api/. Chelsy n'a aucune entrée leve_attente, donc ces raisons restent bloquantes.
- Aucun statut ni montant changé.
- Aucun nom ni montant réel ajouté au dépôt :
  - la config ne cite que des rôles (associé unique, administrateur, cabinet) ;
  - les essais ne donnent que des ids tronqués et des nombres.
- Tests :
  - l'exemption de societes-base se limite aux jeux « releves-<X> » des entités des AUTRES comptes suivis, dont l'absence donne « incomplets » ;
  - reglesClassement injectable ne sert qu'aux tests ; en production, le chemin passe par reglesDe(entite), et 471c-19 l'exerce avec la vraie config (null).

## Cas construits pour essayer de casser (script hors dépôt /tmp/l471c-attaque/a.mjs)
1. Relevé dont l'en-tête est au journal à la version du lecteur, mais sans aucune ligne : jugé « complet ». Ce cas ne se produit pas dans la base réelle (vérifié). Voir FAIBLE 1.
2. Compte sans entités, jeu dont « complet » est une chaîne, 2e entité au jeu illisible, document sans compte dans comptes[] : chaque fois « incomplet ». Correct.
3. Aucun autre compte suivi (état vide) : segment « relevés de l'exercice complets », vrai mais vide de sens. Voir FAIBLE 2.
4. Dates de la recherche de famille :
   - date ISO, « 30-12-2030 », « 30.12.30 », « 31/12 » sans année, « 30 décembre » : illisibles, rien n'est admis ;
   - « 30 12 2030 » (chiffres séparés par des espaces) : ignorée, la date retenue est l'autre, plus ancienne, et la ligne est ADMISE alors que la recherche de famille est plus récente. Voir MOYEN 1.
5. Exercice en chaîne, famille 5, famille 6 ou 11 avec le drapeau : rien n'est admis. Famille 10 avec règles null : admise, ce qui est juste (son texte ne dépend pas de la config).

## GRAVE
Aucun.

## MOYEN
1. compta/faits/journal-entite.js:765 (derniereDateRecherche) : seules les suites de chiffres liées par « / . - » sont vues. Une date écrite « JJ MM AAAA » avec des espaces échappe au contrôle. Si une autre date du texte est plus ancienne que la recherche de l'entrée, la famille 4 est admise à tort. Cela va contre M5 de la fiche (« toute suite de chiffres en forme de date hors du gabarit »).
   - Pas de cas réel : le texte de config actuel est au gabarit JJ/MM/AAAA, et l'essai l'a mesuré.
   - À corriger dans un lot suivant : refuser aussi « \d{1,2}\s+\d{1,2}\s+\d{4} », avec un test dans 471c-13.

## FAIBLE
1. api/_compta_faits_releves.js:231 : la garde est journal.has(sha), en-tête présent. Un relevé à la version du lecteur avec « operations » > 0 mais sans ligne serait jugé complet. C'est conforme à la fiche (« même garde que rangerClassementEntite ») et absent des données réelles. Une garde « lignes.length = operations » serait plus sûre, pour l'entité comme pour les autres comptes.
2. compta/faits/banque-entite.js:75 (segmentAutres) : un état vide, sans aucun autre compte suivi, donne « complets ». C'est vrai, mais aucun test ne le fige.
3. Le segment ne juge que les comptes SUIVIS. Le texte le dit, mais ne parle pas des comptes de l'entité qui ne sont pas suivis (banque reprise du cabinet). Ces comptes restent couverts par P-RELEVES-BANQUE.
4. Numérotation des tests : il n'y a pas de 471c-23 (23 tests, numéros 1 à 24).
