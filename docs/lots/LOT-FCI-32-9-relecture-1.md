Verdict : non

# Relecture indépendante du lot FCI-32-9

- base : 8de3354809badf684511429b7620573347e0295f
- relu : 4bf2938dbc0edac879384e8612eb54463c76d424
- Relecteur : agent indépendant, en lecture seule. Il n'a écrit ni la fiche, ni le code, ni l'avis avant code.
- Lu : tout `git diff base..relu` (24 fichiers), CLAUDE.md (lot 15a), la fiche figée en 5f4805a8, docs/essais/LOT-FCI-32-9.json, les notes hors dépôt (avis avant code, préparations 32-9 et 32-9-b, préparation 32-7 § B, demande 32-7, essai réel 32-9), /tmp/l329-essai (avant.json, apres.json).
- Base : SELECT seulement, sur qg_etat.

## Contrôles faits

- **Fiche après 5f4805a8 :** `git diff 5f4805a8..relu -- docs/lancements/` est vide. La fiche n'a pas été modifiée.
- **Fichiers interdits :** aucun n'est touché (journal-entite.js, journal.js, od-fin.js, pieces-entite.js, liasse-entite.js, liasse-attente.json, lecteurs.json, journal-entites.json). Dans ca3-entite.js, le diff ne touche que les l.18, 26 et 284. Les l.311-312 sont inchangées.
- **« Avenant signé rangé en base » est vrai.** La clé `piece_lue:<empreinte écrite en config>` existe. C'est un objet, `noms` n'est pas vide, `fichiers` porte l'id OneDrive du scan, `texte` vaut false. Rangé le 29/12 à 02:35, donc après la fiche (02:33) et avant le commit du code (03:03), comme l'exige la preuve de fin 1).
- **Le code ne lit qu'une clé :** `piece_lue:` par `faits.lire`, dans api/_compta_faits_releves.js:199-206. Il ne lit jamais `texte-piece:` et ne relit jamais le scan. Quand la base ne répond pas, l'erreur remonte sans try : le texte ne passe jamais à « non rangé ». Aucun autre module ne relit le document.
- **Date d'effet en config (config/classement-entites.json:692) :**
  - Le texte OCR rangé n'a que 3 pages sur 4 (`complet` false) : il ne porte que la convention et le premier avenant. La date ne peut donc pas venir de ce texte, et la config ne le prétend pas.
  - La source citée est la lecture à l'image de la dernière page, écrite dans la préparation 32-7 § B, avec la même empreinte et le même id de fichier.
  - Cette lecture est recoupée par trois éléments : la référence imprimée sur l'attestation, le nom du fichier, et la somme des deux montants manuscrits égale au débit mensuel.
  - Conclusion : la source tient. C'est une valeur lue à l'image, pas déduite. Sa limite est notée en MOYEN 2.
- **Aucun lien, statut ni montant changé :**
  - L'attestation ne sert qu'à choisir l'une des trois formes du texte (banque-entite.js:83-87, 290-295). Elle n'est pas utilisée comme preuve : `preuve` vaut null et `familles` reste [].
  - Essai réel : 12 lignes changent de raison, et les statuts et preuves des 31 lignes jugées sont identiques.
  - Côté TVA : contrôle annuel, cases, trimestres et entrées hors champ sont égaux.
- **CHELSY :** aucune entrée d'avenant en config, donc aucune lecture de base et aucun changement hors version (essai réel sur 48 lignes).
- **Dépôt public :**
  - Le seul ajout réel est l'exception prévue en config : l'empreinte et la date, avec leur source.
  - Le diff ne porte aucun montant, nom, chemin ni id de fichier. Les autres hex ajoutés sont des SHA de commit ou des clés de jeu calculées.
  - Les tests n'utilisent que des valeurs inventées.
- **Tests :**
  - tests/fci-32-9.test.js et les 16 fichiers de tests touchés : 269 tests, 0 échec.
  - `npm test` complet : 12 070 tests, 0 échec, 253 sautés.
- **controle-lot (version origin/main, comme la recette) :** seules erreurs, « code changé après la relecture ou jamais relu » sur c3d18c8d et 4bf2938d. Elles viennent de l'absence de la fiche docs/lots, qui est admise.

## GRAVE

1. **tests/fci-32-9.test.js:204-210 : le test ne prouve pas ce qu'il dit.**
   - Son titre dit « la clé change avec la raison », mais il ne calcule aucune clé. Pour cette partie, il vérifie seulement que `jeuBanqueEntite` est une fonction et qu'une chaîne est présente dans le source de l'api.
   - La moitié « ligne 312 inchangée » est vraie et prouvée.
   - Correction : appeler `jeuBanqueEntite` avec `avenants` rangé, puis non rangé, et vérifier que les deux `jeu[0]` diffèrent. Ou retirer du titre ce qui n'est pas testé.

## MOYEN

1. **tests/fci-32-9.test.js:183-189 : le test CHELSY est en partie tautologique.**
   - Il compare le même code neuf, avec `avenants` vide et sans `avenants` : cela ne dit rien de « identique hors version » face à banque-entite-15.
   - La preuve réelle tient à l'assertion `entreesAvenant(CHELSY) = []` (avec le filtre l.292) et à l'essai réel hors dépôt.
   - Correction : renommer le test, ou y ajouter une ligne de famille 6 et des `avenants` forgés pour montrer qu'ils sont ignorés.
2. **config/classement-entites.json:692 : la date d'effet ne peut pas être revérifiée.**
   - Elle repose sur une note hors dépôt qui décrit des pages rendues en image. Ces images n'ont pas été gardées, et le texte en base n'a pas la page 4.
   - Elle tient grâce aux recoupements, mais aucune trace n'est rejouable.
   - Conseil : garder hors dépôt l'image rendue de la dernière page, avec son empreinte, et la citer dans la fin.
3. **La preuve de fin 3) et 4) reste à faire en ligne.** Elle compare banque-entite-16 et ca3-entite-9 au même passage du robot, ainsi que les jeux journal-fci et journal-chelsy. Le champ `fin` doit le dire tant que ce n'est pas fait.

## FAIBLE

1. **config/classement-entites.json:692 :** le texte dit « date d'effet manuscrite… imprimée en jj/mm/aa » : « manuscrite » et « imprimée » se contredisent. Il dit aussi « l'OCR la lit faux » : en base, l'OCR rangé n'a même pas la dernière page. Écrire plutôt « absente du texte OCR rangé (3 pages sur 4) ».
2. **compta/faits/banque-entite.js:290-295 :** `entreesAvenant(cfg)` est recalculé à chaque entrée de la boucle. Ce n'est pas un défaut, juste un recalcul inutile.
3. **Traçabilité :** le conseil FAIBLE 2 de l'avis n'est pas appliqué. Le contenu du jeu de classement ne porte pas la clé `piece_lue` lue ; seul le texte des raisons le trahit.

## Conclusion

- Le fond est juste : la raison est vraie, la pièce est rangée, et rien n'est relié, prouvé ni chiffré.
- Le GRAVE 1 est un test dont le titre affirme une propriété non vérifiée. La correction est courte : une assertion ou un renommage, puis une nouvelle relecture du nouveau SHA.
