Verdict : pro

# Relecture indépendante n° 2 du lot FCI-32-9

- base : 8de3354809badf684511429b7620573347e0295f
- relu : c17fe8f4a46812a366fdc07cbe977cff131cd3ba
- Relecteur : agent neuf, en lecture seule. Il n'a écrit ni la fiche, ni le code, ni l'avis avant code, ni la relecture 1.
- Lu : tout `git diff base..relu` (24 fichiers), CLAUDE.md (lot 15a), la fiche figée en 5f4805a8, docs/essais/LOT-FCI-32-9.json, la relecture 1 (/tmp/l329-relecture.md), les notes hors dépôt (avis avant code, préparations 32-9, préparation 32-7 § B, essai réel 32-9), /tmp/l329-essai.
- Base : SELECT seulement, sur qg_etat.

## Les points de la relecture 1

- **GRAVE 1 (test de la clé) : réglé.** tests/fci-32-9.test.js:212-231 appelle maintenant `jeuBanqueEntite` sur l'entrée réelle de la config FCI, une fois avec le scan rangé et une fois sans. Il vérifie que `jeu[0]` diffère, que seule la colonne raison change (et `pieces_avenant`), et que la colonne raison seule change `cleJeu`. Le test prouve ce que dit son titre.
- **MOYEN 1 (CHELSY tautologique) : réglé.** tests/fci-32-9.test.js:183-197 compare à une sortie figée. J'ai fait tourner le code de la base (banque-entite-15) sur les mêmes lignes : sa sortie est égale, mot pour mot. Mutation faite : sans le filtre `entreesAv.find` (banque-entite.js:294), ce test échoue (1 échec sur 19).
- **MOYEN 2 (date d'effet impossible à revérifier) : reste comme limite écrite.** La limite est écrite dans config/classement-entites.json:692, avec la façon de revérifier. Cette source est lue, pas déduite : la préparation 32-7 § B lit « A partir du 01/01/21 » à l'image de la page 4, et l'essai réel lit l'effet de l'attestation à une autre date. Je la classe FAIBLE.
- **MOYEN 3 (preuve de fin 3 et 4 en ligne) : toujours ouvert.** Voir MOYEN 1 ci-dessous.
- **FAIBLE 1-3 : réglés.**
  - Le texte de la config est corrigé.
  - `entreesAvenant` n'est calculé qu'une fois (banque-entite.js:291).
  - Le jeu porte `pieces_avenant` (banque-entite.js:340).

## Contrôles faits

- **Fiche :** `git diff 5f4805a8..relu -- docs/lancements/` est vide. `controle-lot --fiche` dit « Fiche de lancement complète ».
- **Fichiers interdits :** diff vide pour journal-entite.js, journal.js, od-fin.js, pieces-entite.js, liasse-entite.js, liasse-attente.json, lecteurs.json et journal-entites.json. Dans ca3-entite.js, seules les l.18, 26 et 284 changent ; les l.311-312 sont intactes.
- **Une seule lecture :** api/_compta_faits_releves.js:181 et 199-206 lisent la seule clé `piece_lue:<empreinte>`, par `faits.lire` (qg_etat). Il n'y a pas de try. `stockageQgEtat.lire` lève l'erreur si la base répond mal, donc une base muette n'est jamais lue comme « non rangé ». Rien ne lit `texte-piece:` et rien ne relit le scan.
- **En base (SELECT) :** la fiche `piece_lue` de l'empreinte de config existe. C'est un objet, avec 1 nom, 1 fichier et `texte` false, rangé à 02:35, donc après la fiche et avant le code.
- **Raison vraie, attestation jamais preuve :**
  - L'attestation choisit seulement la forme du texte (`texteAvenant`, banque-entite.js:80-84). `preuve` vaut null, le statut reste a-prouver et `familles` reste [].
  - Les tests le vérifient : cas 1, « attestation seule » et « ordre des raisons ».
- **TVA, essai fait par moi :**
  - Sur des données inventées, j'ai lancé ca3-entite-8 (base) et ca3-entite-9 (lot).
  - Scan non rangé : sorties égales à l'octet près, hors numéro de version.
  - Scan rangé : sorties égales une fois le texte d'avenant remis en « bail en attente ». Seul ce texte change.
- **Consommateurs de la raison :** aucun module (journal, od-fin, liasse) ne lit l'ancienne raison RAISONS[6] ni « bail en attente » pour décider quoi que ce soit.
- **Nouveau champ `pieces_avenant` :**
  - config/forme-journaux.json ne décrit que les journaux (lmnp, fec-lmnp, societe), pas le jeu de classement.
  - journal-entite.js ne lit du classement que `colonnes`, `lignes` et `compteurs` (l.132, 489). Le champ n'atteint donc aucun journal.
  - C'est déjà le cas d'un champ comparable : `achats_dits` (lot 32-5) n'y est pas déclaré non plus.
  - Aucune déclaration n'est due : ce n'est pas un GRAVE.
- **Dépôt public :**
  - Les seules valeurs réelles ajoutées sont l'empreinte et la date d'effet, en config, avec leur source. C'est l'exception écrite.
  - Les lignes ajoutées ne portent ni montant, ni chemin, ni id OneDrive, ni nom de fichier réel. Les tests n'emploient que des valeurs inventées.
- **CHELSY :** pas d'entrée d'avenant, donc 0 lecture de base (test l.111-117). La sortie est égale à celle de la base (contrôle ci-dessus). L'essai réel donne 48 lignes identiques hors version.
- **Tests :**
  - tests/fci-32-9.test.js : 19 tests, 0 échec.
  - Les 17 fichiers de tests touchés : 270 tests, 0 échec.
- **controle-lot (version origin/main, comme la recette) :** il sort avec le code 0. Ses seules erreurs, « code changé après la relecture ou jamais relu » sur c3d18c8d, 4bf2938d, e20860f5 et c17fe8f4, viennent de l'absence de la fiche docs/lots, qui est admise.

## GRAVE

Aucun.

## MOYEN

1. **docs/lots/LOT-FCI-32-9.json (à écrire) : la preuve de fin 3), 4) et 6) reste à faire en ligne.**
   - Il faut voir banque-entite-16 et ca3-entite-9 au même passage du robot.
   - Il faut aussi comparer les jeux journal-fci et journal-chelsy, en montants et en statuts.
   - Tant que ce n'est pas fait, le champ `fin` doit porter `fait: false` pour ces points.
   - Ce n'est pas un défaut du code.

## FAIBLE

1. **compta/faits/banque-entite.js:632-633 : le jeu provisoire reçoit aussi le texte.**
   - `jeuBanqueProvisoire` passe par `jeuBanqueEntite`. Le classement provisoire de l'année en cours dira donc « avenant signé rangé en base : lien à confirmer » pour ses loyers, sans partie attestation tant qu'aucune attestation de l'année n'est contrôlée.
   - Le texte reste vrai, mais aucun cas de la fiche ni aucun test ne le couvre.
2. **compta/faits/banque-entite.js:333 : le texte `regle` du jeu ne décrit pas la nouvelle raison de la famille 6.** Elle est seulement nommée en commentaire et dans `pieces_avenant`.
3. **config/classement-entites.json:692 : l'image de la page 4 n'est pas gardée** (ancien MOYEN 2). La source est écrite hors dépôt et le moyen de revérifier est noté.
4. **tests/fci-32-9.test.js:161-172 : le test TVA compare le code neuf à lui-même** (raisons « avant » et « après »), pas à ca3-entite-8. Je l'ai vérifié à part et c'est égal, mais le test n'en garde pas la trace.
