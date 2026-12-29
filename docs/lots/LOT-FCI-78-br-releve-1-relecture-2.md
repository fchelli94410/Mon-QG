Verdict : pro

# Relecture 2 du lot FCI-78-br-releve-1 (règles 512 et 580, essais)

- base : 209eccd993c061a74ce58a2e56baf103dd69311b
- relu : 0c01201284bb2907760fea6701854ed3f4b77852

Ce rapport complète la 1re relecture (docs/lots/LOT-FCI-78-br-releve-1-relecture.md), qui portait sur base..cc71a5cd8aa80fb964f3b430691c206cd236b790. Il couvre seulement cc71a5cd..0c01201284bb2907760fea6701854ed3f4b77852 : abe17b0b (docs seulement, déjà relu), 148390d04498f977ab7c1d56d03b9e9ac9b953ae et 0c01201284bb2907760fea6701854ed3f4b77852.

Relecteur : agent indépendant (développeur senior et expert-comptable). Je n'ai écrit ni le lot, ni l'avis avant code, ni la 1re relecture, ni l'avis d'expert des règles 512 et 580. Travail en lecture seule dans un worktree temporaire de origin/claude/lot-fci-78-br-releve-1, retiré à la fin.

## Ce qui a été vérifié, et comment

1. **148390d0, config/decisions-compta.json** : comparaison du JSON analysé avant/après (programme, champ par champ, tout le fichier). Seuls 4 champs changent : `choix[81].relecteur`, `choix[81].rapport` (fci-banques-512), `choix[82].relecteur`, `choix[82].rapport` (fci-virement-580). Rien d'autre dans le fichier : ni `choix`, ni `source`, ni `passage`, ni `verdict`, ni `date_texte`, ni `premiere_annee`, ni aucune autre règle.
2. **148390d0, tests/fci-78-choix.test.js:109-111** : seules les deux valeurs attendues de `relecteur` et `rapport` changent, plus un commentaire. Aucune assertion retirée ni assouplie : `verdict` pro, `date_texte`, `premiere_annee`, source officielle, absence de chemin, passage 1215-51, les deux puces de 1215-58 et la phrase « notamment » sont toujours vérifiés. Le test n'est pas affaibli.
3. **148390d0, rapport de l'expert** (docs/lots/LOT-FCI-78-br-releve-1-regles-512-580-expert.md) : la vérification de scripts/controle-lot.mjs:228-230 refaite par programme sur le texte actuel. 1re ligne « Verdict : pro » ; ligne « Choix <id> : pro (expert-comptable, <relecteur>) » présente pour les deux règles ; `choix`, `source`, `passage` et « Première année : 2025 » recopiés. Ils sont même identiques octet pour octet, pas seulement après réduction des espaces, et la date du texte (2025-01-01) aussi. Les 5 FAIBLE de l'expert sont des réserves de rédaction, sans effet sur un chiffre.
4. **0c012012, docs/essais/LOT-FCI-78-br-releve-1.json** : comparaison du JSON analysé avant/après. Une seule différence : `/code` passe de 2a24bc05fb511ce4be701cf0db0385aec10567fc à 148390d04498f977ab7c1d56d03b9e9ac9b953ae. Les 234 lignes de diff viennent seulement de l'indentation (1 espace avant, 2 maintenant).
5. **Exécution, TZ=Europe/Paris** : `node scripts/reglages-prives.mjs --essais` réussit (réglages inventés). `node --test tests/fci-78-choix.test.js tests/fci-78-br-releve.test.js` : 34 réussis, 0 échec. `node --test tests/regles*.test.js tests/controle-lot*.test.js` : 226 réussis, 0 échec (tests/regles-choix.json n'est pas touché ; ses empreintes tiennent toujours). `npm test` complet non relancé ici. `node scripts/controle-lot.mjs` lancé, puis arrêté par moi après plus de 6 minutes sans résultat : non concluant.

## Remarques

### GRAVE
Aucune.

### MOYEN
1. **docs/lots/LOT-FCI-78-br-releve-1.json:8** : la fiche porte encore `relu` = cc71a5cd8aa80fb964f3b430691c206cd236b790. Le code de 148390d0 (config/decisions-compta.json et tests/fci-78-choix.test.js) est donc hors de base..relu, et controle-lot le refusera tant que la fiche n'est pas élargie : même nom, même base, `relu` = 0c01201284bb2907760fea6701854ed3f4b77852 (ou 148390d04498f977ab7c1d56d03b9e9ac9b953ae), un rapport qui contient ce SHA et `rapport_sha256` recalculé. Il faut aussi reporter ce rapport sous docs/lots/LOT-<n>-relecture.md ou l'ajouter au rapport existant. À faire avant la recette, pas un défaut du code relu.
2. **SHA de la consigne de relecture** : la consigne donnait « 0c0122012… » (41 caractères), qui n'existe pas. Le SHA réel de la tête de branche est 0c01201284bb2907760fea6701854ed3f4b77852, recopié ci-dessus. Il faut recopier le SHA réel dans la fiche, sinon le contrôle « rapport contient relu » échoue.

### FAIBLE
1. **docs/essais/LOT-FCI-78-br-releve-1.json:1-234** : le fichier a été réécrit en entier, avec une indentation passée de 1 à 2 espaces. Pas de changement de sens, mais le diff est difficile à relire. À éviter : réécrire en gardant le format d'origine.
2. **docs/essais/LOT-FCI-78-br-releve-1.json:3** : `code` = 148390d0, mais les résultats des cas sont ceux obtenus sur 2a24bc05. C'est acceptable : 148390d0 ne change aucun calcul, seulement deux champs de traçabilité et le test qui les lit. Ce point n'est vrai que tant qu'aucun calcul ne change.
3. **config/decisions-compta.json:1023 et 1036** : `source` cite toujours « avis d'expert du 29/12/2026 (lot FCI-78-choix-1) », alors que `relecteur` et `rapport` désignent le nouvel avis. Trace historique, déjà relevée par l'expert (FAIBLE 5) ; ne pas changer sans nouvel avis.
4. **tests/fci-78-choix.test.js:109-111** : le test fige les valeurs de `relecteur` et `rapport`, mais ne vérifie pas que le rapport recopie le texte actuel. Cette garde n'existe que dans scripts/controle-lot.mjs:230. C'est suffisant, la recette bloque.
