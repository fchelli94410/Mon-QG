Verdict : pro

Relecture indépendante du lot d6-ouverture-havre-1 (relecteur neuf : ni auteur du code, ni de la fiche, ni de la règle), 27/12/2026.

- base : 10f1b2c976e36abc2e9a9f896fe4841619b58f48
- relu : 3e0b7222d8fda89853d95714077ca91f47834720

Relu : commit de code 0ebefc8f (compta/preuves/journal-gerants-ouverture.js, journal-gerants.js, journal-lmnp.js « ouvertureDuGerant » et « deja », api/_compta_journal_lmnp.js, config/decisions-compta.json, tests/regles-choix.json, tests), fusion bc658eb9, fusion 793d4546, essais 3e0b7222. Fiche lue avec ses trois points « à tenir au codage ».

Essais lancés (HEAD d4227a68 : seuls des docs ajoutés après relu, aucun code) :
`TZ=Europe/Paris node --test tests/d6-ouverture-havre-1.test.js tests/d6-gerant-havre-1.test.js tests/compta-lot51e.test.js tests/lmnp-attente-en-face-1.test.js tests/ouverture-source-branche.test.js tests/compta-lotA77n.test.js tests/compta-lotA77g1.test.js` : 113 tests, 113 réussis, 0 échec.

## Contrôles faits (expert-comptable et développeur)

- Balance du 467 = f.attendu : l'écriture ajoute le solde de début au 1er janvier et f.attendu ne le retire plus (compta/preuves/journal-gerants.js:356-357) ; vérifié de bout en bout (ecrituresGerants → journalLmnp → virementsGerants → journalLmnp) dans les deux sens (tests/d6-ouverture-havre-1.test.js:62 et :137).
- Aucun effet résultat : 467 contre 108 seulement, deux jambes, montants opposés ; balance des classes 6 et 7 identique avec et sans l'écriture (test :64 et :139).
- Double ouverture : source unique gerant-ouverture|an|gérant, une source reçue deux fois est refusée par le journal (test :165) ; à-nouveaux portant le compte du gérant → rien (anouveaux, journal-gerants.js:347) ; même montant en 411, 467 ou 512 (débit, crédit ou net) → rien (journal-gerants-ouverture.js:32) ; à-nouveaux non lus → rien (:30).
- Montévrain (gérant à récapitulatif) : branche `g.autres_lots !== false` non modifiée ; compteCourant n'est appelé que dans la branche sans récapitulatif (journal-gerants.js:349).
- Forme fermée hors « deja » (point 1 de l'avis) : journal-lmnp.js:46-51 exige journal PG, date an-01-01, source exacte, gérant connu de la configuration et de cfg.intermediaires, deux jambes 467 de ce gérant puis cfg.exploitant, entiers opposés non nuls ; neuf formes voisines testées, toutes rentrent dans « deja » (test :160).
- Signe : signe(ligne lue) doit égaler s.debuts de janvier (journal-gerants-ouverture.js:28) ; début positif (crédit imprimé, dû par le gérant) = débit du 467 ; inverse testé.
- Versement relié (point 2) : `r.imprime.periode === an-01 && r.ligne.montant === debut`, exactement le test `regle` de dernierMoisSolde (journal-gerants-solde.js:51), en plus strict (un seul) ; virementsRelies garde ses refus (ligne entière, vérifiée au classement, délai, doublons).
- Point 3 (à-nouveaux au lieu du FEC de l'année d'avant) : tenu.
- Exploitant : même cfg.exploitant passé aux gérants et au journal (api/_compta_journal_lmnp.js:292 et :322).
- Jamais de chiffre faux en ligne : chaque doute laisse rien écrit et garde la cause d'avant avec la raison ; le statut « prouve » n'est donné qu'après toutes les gardes. Aucune valeur déduite : montant lu sur le compte rendu, page et ligne lues (placeDuFait).
- Dépôt public : montants, dates et noms des tests inventés ; essais sans montant réel.

## GRAVE

Aucun.

## MOYEN

1. docs/essais/LOT-d6-ouverture-havre-1.json (cas 1) : la preuve de fin de la fiche (docs/lancements/LOT-d6-ouverture-havre-1.json, « preuve_de_fin ») promet un « essai sur le vrai jeu 2025 en lecture seule » ; il n'est pas fait (renvoyé au controle_en_ligne). Le champ `fin` de docs/lots/LOT-d6-ouverture-havre-1.json doit le dire `fait: false` avec cette raison, et le contrôle en ligne doit regarder le 467 du gérant du Havre au 31/12 (égal oui/non, sans montant dans le dépôt). Ne bloque pas le code.

## FAIBLE

1. compta/preuves/journal-gerants-ouverture.js:26 : la condition « période commençant le 1er janvier » se réduit à la clé de mois `an-01` (période AAAA-MM imprimée ou du nom, compta/faits/gerant.js:188) ; le jour de début de la période n'est pas lu. Juste pour des comptes rendus mensuels calendaires (cas lu), à dire dans la règle si un gérant à période décalée arrive.
2. tests/d6-ouverture-havre-1.test.js:128 : le cas Montévrain vérifie l'absence d'écriture et de cause nouvelle, pas l'égalité des chiffres à ceux d'avant demandée par la fiche ; sans risque ici (branche non modifiée), mais le test est plus étroit que la fiche.
3. compta/preuves/journal-gerants-ouverture.js:28 : l'égalité `signe(l) !== debut` est redondante avec la garde de soldesImprimes (même ligne) ; inoffensive.

## Fusion bc658eb9

Fusion bc658eb9 (parents 0ebefc8f et 9b32832c) : comparée à `git merge-tree --write-tree` des deux parents, seuls les cinq blocs en conflit diffèrent (api/_compta_journal_lmnp.js VERSION_BRANCHEMENT → journal-lmnp-base-42 ; lignes de version de tests/compta-lotA77g1.test.js, compta-lotA77n.test.js, lmnp-attente-en-face-1.test.js, ouverture-source-branche.test.js), réglées à la main sur les seules lignes de version, commentaires des deux lots gardés ; rien du lot a7 (ni b9) n'est perdu (assertion part_privee_sha et part-privee-controle-1 gardée). La fusion 793d4546 est identique à la fusion automatique.
