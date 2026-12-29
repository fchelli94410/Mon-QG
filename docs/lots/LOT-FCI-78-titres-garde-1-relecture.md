Verdict : pro

# Relecture du code : LOT-FCI-78-titres-garde-1 (29/12/2026)

- base : 9a38ffcf212f6e4649a8ea654fd431f3ba6f1acd
- relu : 64f14303ff40e78fbf9d8d70fbe9b1ad433858a4
- fiche : ba82812eb (fiche de lancement seule, docs/lancements/LOT-FCI-78-titres-garde-1.json, 1 fichier) ; code : e15d798d2bda2ab73078eb8b4b602e52df09afd9 ; essais : 64f14303ff40e78fbf9d8d70fbe9b1ad433858a4

Relecteur : agent indépendant (développeur senior et expert-comptable). Je n'ai écrit ni le lot, ni sa fiche, ni l'avis avant code, et je ne suis pas l'expert de la règle (« expert-comptable indépendant expert règle titres-garde 29/12 »). Le travail a été fait dans un worktree détaché à 64f14303 (/tmp/rv78), en lecture seule, et dans un 2e worktree jetable à e15d798d (/tmp/rv78x) pour les essais de mutation. Les deux sont retirés à la fin.

Bilan : 0 GRAVE, 1 MOYEN, 4 FAIBLE.

## Ce qui a été lu et rejoué

- CLAUDE.md, docs/PLAN-RECONSTRUCTION.md (règles 11, 14 et 15), la fiche de lancement, et dans fci/ : l'avis avant code, la relecture de portefeuille-1, L123-12-sources.md, preparation-lot-78-choix-1.md et preparation-lot-78-titres-garde-1.md.
- `git diff base..relu` en entier (26 fichiers), plus tous les ajouts de chaque commit de base..relu.
- `node scripts/reglages-prives.mjs --essais` : réglages inventés posés.
- TZ=Europe/Paris, tests du lot et tests touchés (fci-34-portefeuille, fci-78-choix, causes-prets-1, grand-livre-entite-1, compta-lot51e et les 13 tests qui figent la version) : 385 / 385, 0 échec.
- `npm test` complet sur 64f14303 : 12 597 tests, 12 344 réussis, 0 échec, 253 sautés, sortie 0 (même nombre que l'auteur).
- `node scripts/controle-lot.mjs --fiche docs/lancements/LOT-FCI-78-titres-garde-1.json` : « Fiche de lancement complète ».

## Les 9 points demandés

1. **Garde : conforme.** Voir compta/faits/journal-entite.js:1310-1313. `if (!regle || regle.verdict !== 'pro') return non(verdict)` est la 1re instruction, avant le contrôle du délai (F2). Le contrôle du passage vient ensuite : regex `PCG art\. 1021-3 : « ([^«»]*) »`, texte vidé de ses espaces, refusé s'il est vide ou s'il porte « non vérifié ». Production : la règle vient de CHOIX_CONFIG (journal-entite.js:579). Aucun appelant de production ne passe `e.choix`.
   - J'ai fait quatre mutations sur une copie jetable : retirer le test du verdict, retirer le test du passage, accepter « non vérifié », accepter « Pro » ou « pro » entouré d'espaces. Chacune fait échouer PF-26 ou PF-31.
   - Le statut ne passe à « prouve » que si r.ok est vrai (journal-entite.js:581-582). Dans tous les autres cas, marquerAProuver est appelé et aucun montant ne change. PF-26 compare les montants à chaque cas.
2. **Recopie du PCG : conforme, vérifiée par moi.**
   - La copie ANC est présente : /tmp/pcg78/pcg.txt, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, la même empreinte.
   - J'ai rejoint les retours à la ligne par une espace. Les textes 1021-3 et 112-1 du `passage` (config/decisions-compta.json:1090) se retrouvent alors mot pour mot dans le fichier (pcg.txt:6291-6295 et 326-328).
   - Chaque article est entier : il s'arrête avant « Chapitre III » et avant « Art. 112-2 ».
   - Apostrophes : 1021-3 n'a aucune U+2019. 112-1 en a une seule, dans « l’annexe ». Les autres sont droites, comme dans le fichier.
3. **Retrait de passage_l123_12 : propre.**
   - `git grep` hors docs : le champ ne reste que dans des commentaires, et dans des tests qui vérifient son absence ou qui montrent qu'il n'est plus lu (tests/fci-34-portefeuille.test.js:392-398, 429, 436, 442 ; tests/fci-78-choix.test.js:128).
   - L'ancienne assertion de tests/fci-78-choix.test.js:127 est remplacée par une assertion plus forte (champ absent, verdict « pro »). Aucun test n'est retiré ni sauté.
   - L'empreinte du choix couvre le passage. Dans PF-31, `empreinteChoix(r) === L.empreinte` (e64f71fe65155f1f), et elle change si l’annexe perd son apostrophe courbe ou si 1021-3 est retiré. tests/compta-lot51e.test.js est vert.
4. **Limite des deux comptes-titres : identique aux 3 endroits.** Je l'ai vérifié par programme (indexOf de la même chaîne) :
   - dans le choix de la règle (config/decisions-compta.json:1087) ;
   - dans le non_couvert de tests/regles-choix.json:1129 ;
   - dans le _source de config/journal-entites.json (FCI › od.inventaire.titres.cloture).
   PF-30 le fige.
5. **Essais 1 et 15 de portefeuille-1 passés à false : justifié.**
   - Cas 1 : l'essai réel donnait 140 → 140 (garde L123-12). Le 140 → 115 n'était obtenu qu'en mémoire.
   - Cas 15 : l'attendu de la fiche était « ni le n° ni le nom ». Or le titulaire imprimé est rangé (releve-portefeuille.js:102).
   - Pour les deux cas, le texte est celui de fin.cas[0] et fin.cas[14] de docs/lots/LOT-FCI-34-portefeuille-1.json (fait: false), vérifié par programme. Le champ `code` reste c6f6852c, ce qui rend defautsEssais cohérent.
6. **Aucune valeur réelle ni numéro de compte.** J'ai cherché dans tous les ajouts de chaque commit de base..relu (356 lignes) :
   - aucune suite de 9 chiffres ou plus ;
   - les suites hexadécimales de 40 à 64 caractères sont seulement : des SHA git, la sha256 de la copie PCG, et les 12 empreintes de causes-prets-1, qui portent sur des données inventées ;
   - aucun `compte_sha256`, aucune empreinte de n° de compte.
   Le seul n° de test est '99999999999', inventé, déjà sur la base. Les comptes « 140 → 115 » et « 25 jambes » sont des comptes de lignes, pas des montants.
7. **Empreintes de causes-prets-1 : justes.** Sur e15d798d, j'ai remis VERSION_JOURNAL à journal-16 et les anciennes empreintes de la base : 17 / 17 réussis. Seule la version change donc.
   - Version : j'ai parcouru les 376 branches origin/*. journal-17 n'existe que sur cette branche ; la plus haute ailleurs est journal-16 (164-controle-1 et -1b).
   - Base différente d'origin/main : acceptable sous condition, voir MOYEN 1.
8. **Rien dit prouvé ou clos à tort.**
   - Essai 1 : conforme: false, « non vérifiable, relevé non rangé ».
   - Essai 2 : à prouver, 0 jambe levée.
   - La ligne d'avancement dit « effet attendu, non mesuré ».
   - La fiche de fin n'est pas encore écrite. Elle devra dire fait: false pour ce cas tant que le jeu documents-fci-portefeuille manque.
   - Effet réel aujourd'hui : 0. Le code exige le relevé rangé (contrôle 1 de clotureTitres). Je n'ai pas refait moi-même le SELECT en base (pas d'accès). Je m'appuie sur l'essai de l'auteur et sur l'avis de l'expert, qui tous deux disent aucun jeu documents-fci-portefeuille au 29/12.
9. **Cas, pannes, regles-choix.json et rapport de règle : couverts.**
   - Les 12 cas de la fiche sont présents dans docs/essais/LOT-FCI-78-titres-garde-1.json, avec les mêmes textes.
   - Pannes : illisible ⇒ réglage sans effet (PF-26) ; saturé ⇒ aucun appel réseau dans le journal ; absent ⇒ PF-11, 12, 26, 27.
   - La ligne de tests/regles-choix.json garde sa panne PF-13.
   - docs/lots/LOT-FCI-78-titres-garde-1-regle.md :
     - 1re ligne « Verdict : pro » ;
     - la ligne « Choix fci-titres-cloture-releve : pro (expert-comptable, expert-comptable indépendant expert règle titres-garde 29/12) », égale aux deux premières lignes de l'avis hors dépôt ;
     - il recopie choix, source, passage et « Première année : 2025 » (PF-31).
   - La règle n'est pas sur origin/main (absente), donc defautsMethode n'exige aucun changements_methode.

## GRAVE

Aucun.

## MOYEN

1. **La base n'est pas origin/main (écart au M3 de l'avis).** Voir docs/lancements/LOT-FCI-78-titres-garde-1.json:3 (depend_de).
   - La base 9a38ffcf est la tête de claude/lot-fci-164-controle-1b. origin/main est encore à journal-3 et ne contient ni la règle ni clotureTitres.
   - L'écart est décidé par le coordinateur et écrit honnêtement dans la fiche (« envoi en ligne avec eux ou après eux, jamais avant »). Il est donc acceptable.
   - Condition, à reprendre dans la fin : ne pas pousser sur recette avant que portefeuille-1, choix-1, 471-causes-1, achats-2, br-releve-1, ca3od-2 et 164-controle-1 soient sur main, ou poussés dans le même envoi.
   - Avant de pousser, revérifier que journal-17 est toujours libre sur toutes les branches origin/*. Recevoir main par fusion, jamais par rebase.
   - Sans cela, le code serait refusé par la recette (code hors base..relu de toute fiche) ou partirait avant ses dépendances.

## FAIBLE

1. compta/faits/journal-entite.js:578 : le commentaire dit encore « règle du journal des choix (garde L123-12, G1) », alors que la garde lit maintenant le verdict et le PCG 1021-3. Il est trompeur pour le prochain lecteur. À corriger au prochain lot qui touche ce fichier.
2. compta/faits/journal-entite.js:1311-1313 : pour une règle quelconque, la garde ne vérifie que la présence d'un texte 1021-3 non vide, pas sa concordance avec le PCG. Toute règle « pro » avec « PCG art. 1021-3 : « x » » passerait.
   - La concordance n'est prouvée que pour la règle réelle : PF-31 la compare à une recopie, l'empreinte du choix la verrouille, et l'expert l'a contrôlée (M4).
   - C'est le choix de conception accepté par l'avis, à garder en tête.
3. config/journal-entites.json, _source de FCI › od.inventaire.titres.cloture : la phrase commence par « Lot FCI-34-portefeuille-1 (…) : Lot FCI-78-titres-garde-1 : SANS EFFET… ». Les deux lots sont collés sans séparation. C'est lisible, mais maladroit.
4. config/decisions-compta.json:1085 et :1097 : `date` est resté « 2026-12-28 » et `auteur` est resté « lot FCI-34-portefeuille-1 », alors que choix, source et passage ont été réécrits le 29/12 par FCI-78-titres-garde-1.
   - L'historique git et le rapport de règle donnent la trace. Pas d'effet sur le contrôle.
   - Une mention du lot réécrivant dans `auteur` aiderait.

## Conclusion

Les quatre exigences sont tenues :
- la garde refuse toute règle sans « pro », puis tout passage sans texte 1021-3 non vide, et ne touche à aucun montant ;
- le PCG est recopié octet pour octet de la copie ANC (vérifié sur le fichier à la même sha256) ;
- le champ L123-12 est retiré sans test affaibli ;
- la limite est la même aux trois endroits.

Aucune valeur réelle ni numéro de compte dans base..relu. Les tests sont à 0 échec. Verdict : pro, sous la condition de mise en ligne du MOYEN 1.


Note de copie (auteur du lot, 29/12/2026) : rapport recopié du dossier du projet (refaire-zero/fci/LOT-FCI-78-titres-garde-1-relecture.md), verdict, constats et SHA inchangés. Valeurs réelles cherchées avant la copie (montants, dates d’opération, n° de compte, noms) : aucune dans le rapport ; « 140 → 115 » et « 25 jambes » sont des nombres de lignes du journal, déjà écrits dans la fiche de lancement, pas des montants ; les empreintes citées portent sur la copie publique du PCG, le texte de la règle ou des données inventées. Rien n’est donc retiré (règle 11 du plan). Original intact hors dépôt.
