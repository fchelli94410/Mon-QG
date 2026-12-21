Verdict : pro

Relecture indépendante du lot 9.1 (mesure et serrage des ops compta), lecture seule.
- base : e1647369d53c1e1bf523dd494377ce9769875ab0
- relu : 597eaf6bebbc52143f583e827083128e9ec49587
Spécification : methode-v3.md § 7.1 + relecture-methode-3.md M-A, M-B, M-C, F-4. Relecture complète du diff (11 fichiers), en plus des 3 points.

## Ce qui a été vérifié (preuves)
- `npm test` sur 597eaf6b : 5 249 tests, 0 échec, 3 sautés. Tests touchés et voisins (`compta-garde`, `journaux-publics`, `compta-faits`, `compta-journal`, `compta-base`, `cartographie`, `compta-classement`, `compta-faits-releves`, `compta-intermediaires`, `compta-lot31-nuits`, `plan-reconstruction`) : 0 échec.
- `git fetch origin main && node scripts/controle-lot.mjs --montants` : 0 erreur. Grep du diff : aucun montant, IBAN ni nom privé.
- Fichiers ≤ 700 lignes (api/compta.js 169, _compta_garde.js 153, _compta_acces.js 30, garde.mjs 82, test 232).
- Sécurité : `gardecompta` exige `vientDeGithub` (signature, dépôt, ref main, inchangé) puis `job_workflow_ref` = …/compta-garde.yml@refs/heads/main (`api/_compta_acces.js:11,24`). Le workflow n'a que `workflow_dispatch`. Un lancement depuis une autre branche porte une autre ref, d'où un 401. Le garde n'ouvre aucune autre op (test). La réponse est donnée avant `jetonServeur` (`api/compta.js:70-76`) : rien n'est lu dans OneDrive ni Outlook. Seuls `tranche`, `jeuActif` et `faitsDuDoc` sont lus : aucune écriture.
- `opAutorisee` reprend à l'identique les gardes déjà écrites op par op (`api/compta.js:81` ; puis `:88`, `:93`, `:100`, `:135`, `:146`, `:163` pour basebanque, piecesrobot, mails, liassejuge, nuitsfaits et charger). Les gardes d'origine restent en place.
- Appelants relus un par un, avec le workflow qui lance chaque script : charger.mjs (compta-journal) : releves, pdf, journal, etat, charger, relevefaits ; classement.mjs (compta-classement) : lignes, fec, releves, pdf, piecebien, piecesbiens, empreintes, mailspieces, mailpj, piecesrobot, liassejuge, basebanque ; intermediaires.mjs (compta-intermediaires) : lignes, fec, pieces, piece, empreintes, fecfaits, plateformefaits, gerantfaits, facturefaits, nuitsfaits. Toutes ces ops sont permises à leur workflow. Aucun autre appelant de /api/compta dans le dépôt (yml, html, pc, scripts). Aucune op appelée ne passe à 400 ni à 403.
- Schéma fermé (M-A) : `controlerReponse` (`api/_compta_garde.js:44-70`) tient une liste blanche des clés. Les noms ont la forme `<préfixe>/<MOT>`. Il refuse toute chaîne avec « : », toute chaîne qui passe FORME.jeu ou FORME.fin, et toute suite de 64 hexadécimaux. Les compteurs sont des entiers et les codes viennent d'une liste fermée qui comprend `plafond`. F-4 est traité : `repondreGarde` a son propre try et rend `code: 'erreur'` sans message (`:140-152`).
- Plafond (M-B) : 200 000. S'il est atteint, la mesure rend le code `plafond` avec la valeur du plafond, et des compteurs à 0. Il n'y a jamais de coupure silencieuse. Chaque appel ne lit qu'un préfixe. Les robots de l'an sont lus dans `fin:` et les types dans `fait:`, en base : rien n'est recopié d'un document.
- Journal public : `garde.mjs` n'imprime que des noms recontrôlés par le schéma, des entiers et des codes (`code=http-N`, `hors-schema`, classe et code d'erreur filtrés). Il n'imprime jamais un corps, un message ni une clé, et n'utilise pas node:assert. `tests/journaux-publics.test.js` est étendu à compta/garde/ et à compta-garde.yml. L'entrée `an` passe par env et `garde.mjs` la contrôle.
- Tests probants : données inventées, `stockageMemoire`, table complète ops × workflows (`__proto__` et `toString` compris), comptes et octets recalculés depuis la base de test, plafond forcé à 1, panne avec une clé `jeu:` dans le message (non rendue), 401 du vrai handler. Ce ne sont pas des tautologies.
- Exception dans `tests/compta-faits.test.js:112` : elle est justifiée (les préfixes y sont lus, pas écrits). Elle est compensée par le test statique « ni ajouter( ni inserer( ni etatEcrire » sur `api/_compta_garde.js`.
- vercel.json : aucun fichier nouveau n'est lu par le serveur, donc `includeFiles` reste inchangé à raison.

## GRAVE
Aucun.

## MOYEN
- M1. `compta/garde/garde.mjs:74` : `faitsjeu/<robot>` n'est demandé que si le nom du robot est aussi un type de fait lu. Ce lien robot → type est supposé par l'égalité des noms, il n'est lu nulle part. Il est faux pour des robots réels :
  - `releves` écrit les types `releve` et `carte` (`compta/faits/releves.js:68,78,189`) ;
  - chaque gérant et chaque facture a pour robot `source.id`, avec les types `gerant` ou le nom du lecteur (`compta/faits/gerant.js:95,231` ; `compta/faits/factures.js:89,188`).
  Leurs faits ne sont donc jamais mesurés, et aucune ligne ne le dit : c'est une omission silencieuse. Le point de la consigne « ms de la lecture des faits du jeu le plus gros » peut manquer si le plus gros jeu est `releves` ou celui d'un gérant. Aucun chiffre faux n'est imprimé, d'où le classement MOYEN et non GRAVE. À corriger avant de se fier au rapport `mesure-9-1.md` : imprimer `faitsjeu/<robot> code=absent` pour chaque robot non mesuré, ou mesurer les faits de chaque document du jeu pour chaque type lu. Le test `tests/compta-garde.test.js` (« faitsjeu/classement » exclu) fige aujourd'hui ce comportement.

## FAIBLE
- F1. `api/_compta_garde.js:105-106` : dans les modes `fins` et `faits`, le `ms` de chaque groupe est la durée totale de la lecture, répétée sur chaque groupe. Le rapport de mesure ne doit pas le lire comme une durée par type.
- F2. `api/_compta_acces.js:6` : l'expression n'est pas ancrée sur le propriétaire et le dépôt. Un workflow réutilisable d'un autre dépôt, nommé compta-garde.yml et appelé depuis main, passerait. Il faudrait pour cela du code sur main. C'est le même motif que les gardes existantes. Ancrer sur `^<REPO>/` serait plus strict.
- F3. `compta/garde/garde.mjs:69-73` : si `faits` atteint le plafond, la liste des types est vide. Il n'y a alors ni `fait/<type>` ni `faitsjeu`. C'est visible (code `plafond`), mais rien ne prend le relais, alors que M-B permettait aussi de lire les types dans le code.
- F4. Le mode `faits` charge toutes les valeurs de `fait:` (jusqu'à 200 000 lignes, par pages de 1 000) dans la fonction. Cela risque les 120 s de Vercel. Un dépassement serait vu (http-504 imprimé), pas silencieux. À relever dans `mesure-9-1.md`.
- F5. `tests/compta-faits.test.js:112` : l'exception porte sur le fichier entier. Le verrou statique ne voit pas un appel indirect (par exemple `faits['ajouter']`). Ce risque est acceptable au lot 9.1.

## Information pour le coordinateur
- La base e1647369 contient le lot 9.0, qui n'est pas encore sur origin/main (70a63d9e). Pousser sur `recette` mettra donc les lots 9.0 et 9.1 en ligne ensemble.
