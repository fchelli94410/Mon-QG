Verdict : non

# Relecture indépendante du lot FCI-78-choix-1

Relecteur : agent indépendant, en lecture seule. Je n'ai écrit ni la fiche, ni le code, ni l'avis.
base = 02297f24a0e4b4950ef8b25e3ca7a1668c880f6d
relu = b46a625dad2750e226d0f38c38f1d4ed4ebaf0a3
Diff relu en entier : 6 fichiers (config/decisions-compta.json, docs/essais/LOT-FCI-78-choix-1.json, docs/lancements/LOT-FCI-78-choix-1.json, docs/lots/LOT-FCI-78-choix-1-regle.md, tests/fci-78-choix.test.js, tests/regles-choix.json).

## Ce qui a été vérifié et tient

- Textes officiels : copie ANC du PCG téléchargée par Microsoft 365 en lecture seule, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b (identique). Les passages de fci-banques-512 (art. 1215-51), fci-virement-580 (art. 1215-58, deux puces) et fci-societe-is (art. 1214-44 et 1221-69) se retrouvent mot pour mot, apostrophes comprises, une fois les blancs normalisés. Chaque passage suit bien l'article cité.
- fci-societe-is : verdict, relecteur et rapport vides. Le choix n'est pas actif, aucun od.is, aucune écriture 695 ni 444. Le texte ne dit pas « IS de plein droit ».
- fci-titres-cloture-releve : entrée identique entre la base et relu (le diff ne fait qu'insérer). passage_l123_12 reste « non vérifié (à recopier) ».
- Fiche de lancement : seul le commit 7ff2f7ed la touche, elle n'a pas changé ensuite.
- Fichiers interdits : aucun dans base..relu. journal-entites.json n'est pas modifié (les pannes y sont posées en mémoire seulement).
- Aucun statut, montant ou lien existant n'est changé. Les montants des tests sont inventés.
- Panne IS (« DGFIP » → 695000 ajouté à la table compte_libelle de fci-impots) : unique, posée. 78C-IS échoue sur une vraie comparaison (lancer : rouge). Le libellé inventé contient bien le mot entier DGFIP (journal-entite.js:165). Elle prouve ce qu'elle dit.
- Pannes fci-ca-excedent et fci-interne : voitLaPanne rend null (vues).
- Lancés : tests/fci-78-choix.test.js 7/7 ; tests/compta-lot51e.test.js 10/10 (il lit tests/regles-choix.json, il n'y a pas de fichier de test regles-choix à part) ; controle-lot de la branche et version origin/main comme dans recette.yml : 2 erreurs seulement, « code changé après la relecture ou jamais relu » sur 76574ac2 et b46a625d, à cause de la fiche docs/lots absente (admise). npm test complet : pas relancé ici.

## GRAVE

G1. tests/fci-78-choix.test.js:133-135, docs/essais/LOT-FCI-78-choix-1.json:23, tests/regles-choix.json:1123 (non_couvert de fci-virement-580). La panne de 78C-panne-annulation ne prouve pas le cas réel qu'on lui attribue. Les deux lignes appariées d'une annulation (statut « annulee ») prennent leur contrepartie dans la clé `annulation` du bloc FCI (config/journal-entites.json:418, lue par compta/faits/journal-entite.js:141), pas dans contreparties["fci-annulation"]. La panne `"fci-annulation": "580000"` → `"471000"` ne casse donc que la ligne non appariée. Essai par sondage sur une copie hors worktree : avec cette panne, l'assertion sur la paire n1/n2 reste verte et seule la ligne seule devient rouge. À l'inverse, la panne `"annulation": "580000",` → `"annulation": "471000",`, unique dans le fichier, rend la paire rouge. Le cas réel 4 (« 580 soldé à 0 » pour l'annulation appariée) et la phrase du choix « les deux lignes passent aussi par 580000 dans le seul journal de ce compte » ne sont donc protégés par aucune panne, alors que l'essai et regles-choix disent le contraire. L'avis d'expert (regle.md § 4, MOYEN 3) proposait déjà cette panne, avec la même erreur.
Correction : ajouter un essai qui pose la panne de la clé `annulation` sur 78C-annulation, en gardant ou non la panne actuelle pour la ligne seule. Corriger le texte de l'essai et le non_couvert. Élargir la fiche docs/lots (même base, nouveau relu) puis faire relire.

## MOYEN

M1. tests/fci-78-choix.test.js:41-62 (78C-512) : la seule panne de fci-banques-512 fusionne deux subdivisions dans la config. Aucune panne ne vérifie qu'un journal est propre à chaque compte (codes BQ distincts) ni qu'il n'y a pas de compensation dans le code. Ce sont des affirmations de réglage plus que du code. C'est acceptable, mais ces deux points doivent être écrits en non_couvert « sans panne propre » (regles-choix.json:1122).

## FAIBLE

F1. docs/lots/LOT-FCI-78-choix-1-regle.md:56 : la date réelle d'un procès-verbal de l'associé unique est recopiée dans le dépôt public. Ce n'est pas un montant, mais c'est un fait propre à la société : à remplacer par « décision de l'associé unique de l'exercice ».
F2. docs/essais/LOT-FCI-78-choix-1.json:43 annonce « npm test : 11855 réussis, 0 échec ». Ce chiffre n'a pas été vérifié par cette relecture.
