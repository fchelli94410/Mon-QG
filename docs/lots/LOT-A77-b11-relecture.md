Verdict : pro

base : c93dd25ef6ee2b563288573fadb7aa5459b15c06
relu : 92f303d92c04e47bd9bc747990c754a8458f6ebc
(code relu par les deux premiers relecteurs : 560193debdeef63ffc9c8aead41217c7494e2a9f ; fusions avec la recette et main relues à part, plus bas)

Rapport de l'agent a40f4d81e4ca91c57 (sonnet, lecture seule), recopié.

Aucun GRAVE : je n'ai trouvé ni valeur déduite au lieu d'être lue, ni valeur propre à l'utilisateur dans le code, ni 28 écrit sans son 21.

**Corrections du 1er relecteur**
- M1 : corrigé. L'essai de bout en bout (tests/compta-lotA77d.test.js, fin du fichier) échouerait sans le second passage. Il ne couvre que l'achat non payé.
- M2 : corrigé. Famille « dotations » absente, refusée ou non lue : total null, avec ses raisons.
- M3 : corrigé, sauf le cas du MOYEN 2.
- M4 : corrigé. La part de carte est retrouvée, et les à-nouveaux sont exclus.
- M5 : non corrigé, choix annoncé dans la fiche.

**MOYEN**
1. **La recette refusera le lot en l'état.** docs/essais/LOT-A77-b11.json:3 donne `code` = c8a76c51, mais 560193de a changé du code après. scripts/controle-lot.mjs:424-426 répond alors « essais à refaire, code changé après eux ». Il faut refaire les essais, mettre `code` = 560193de, les commiter, et que le `relu` de docs/lots contienne ce commit d'essais.
2. **compta/preuves/cases-lmnp.js:54-57** : les dotations écartées à montant 0 ne sont pas filtrées (compta/preuves/journal-fin-annee.js:95 écarte une ligne à 0 qui porte des raisons). Vérifié en exécutant le code avec des valeurs inventées :
   - une telle ligne entre dans les `manques` comme si elle manquait au journal ;
   - elle fait perdre la raison « achats de l'exercice à prouver », demandée par le coordinateur, au profit de la raison générique, même quand tout l'écart réel vient d'achats.
   - Correction : ignorer `montant === 0`, comme le fait dotationsManquantes (fec-causes.js:140).
3. **compta/preuves/immobilisations-journal.js:50** : si `verdict_paiement` n'est pas « prouve-banque » (relevés incomplets, par exemple), la raison dit « achat non écrit » sans regarder le journal. La ligne de banque peut pourtant y être déjà débitée au 21. La dotation est alors retirée (prudent), avec une raison fausse.
   - L'achat de Courbevoie en dépend. Les essais ne prouvent ni son verdict « prouve-banque », ni le champ `achat` de sa ligne au tableau (point 5 de `preuve_de_fin`). Ils prouvent seulement que l'écriture de banque existe.
   - À vérifier en base avant de dire « fini ».

**FAIBLE**
- compta/preuves/sans-justificatif-liste.js:11 : « amortissements-superieurs » rejoint TOTAUX_NON_SURS. Un écart de bilan masquerait donc les totaux de charges et d'attente de l'écran « sans justificatif ». La fiche ne demandait que la raison au journal et le manque en 254.
- Aucun essai de bout en bout d'un achat payé par banque et reconnu écrit. À la lecture du code, le format des identifiants (`…#0` contre compte|relevé|rang) concorde.
- compta/preuves/dotations-jours.js:104-105 : une ligne avec une mise en service déclarée sort sans champ `achat`. Elle serait dite « achat de l'exercice non relié » même si l'achat est écrit. Sans effet aujourd'hui, `mises_en_service` étant vide.
- cases-lmnp.js:63-67 : famille « incomplete » pour une anomalie (achat sans ligne au tableau) sans rien d'écarté : la case 254 sort un total sans aucun manque.
- cases-lmnp.js:57 : tableau refusé pour « total différent » : `ecart_tableau.montant` additionne quand même les lignes de ce tableau incohérent.

**Essais lancés**
- Les 7 fichiers demandés : 133/133.
- Syntaxe et `tsc` : sans erreur. `eslint` sur les fichiers de code concernés et les essais A77 : sans erreur.
- `node --test tests/*.test.js` : 9308 essais, 9055 réussis, 1 échec, 252 sautés. L'échec est un essai d'écran (tests/ecarts-constates-ecran.test.js, délai dépassé), fichier que le lot ne touche pas ; relancé seul, le fichier passe 35/35.
- Je n'ai pas lancé les scripts `tests/*.mjs` de la fin de `npm test`.
- Aucun fichier modifié ni commit (seulement des journaux et un petit script temporaire dans /tmp), aucune base interrogée.

Suite donnée par l'auteur (24/12) : MOYEN 1 fait (essais refaits sur 560193de). MOYEN 3 vérifié en base : verdict de l'achat de Courbevoie « prouve-banque », sa ligne du tableau porte son achat. MOYEN 2 et FAIBLE : non corrigés dans ce lot (deux relectures déjà faites), écrits dans la fiche de fin comme restes.

Relu de la fiche de fin : 2eb0075bd43705b2fa10a0c9808185ff95431647 = commit des essais, qui ne change que docs/essais/LOT-A77-b11.json (champ « code » mis à 560193debdeef63ffc9c8aead41217c7494e2a9f, demandé par le MOYEN 1 ci-dessus) ; aucun code après 560193de, le code relu par l'agent.

## Fusion avec la recette (d0d1f18f), conflits réglés à la main

Rapport de l'agent ab6003116eecad26a (sonnet, lecture seule), recopié.

Verdict : pro

Aucun constat GRAVE. La résolution de d0d1f18f garde les ajouts des deux côtés et ne calcule aucune valeur nouvelle.

**Ce qui est vérifié**
- **Rien de perdu.** J'ai comparé les lignes ajoutées par chaque parent depuis leur base commune (c93dd25e) avec la fusion, sur les 3 fichiers. Les seules absentes sont les lignes réécrites en les combinant : les deux versions, l'ancien appel direct au journal et la ligne `plus`.
- **Appels au journal.** `journal(od)` (`api/_compta_journal_lmnp.js:256`) passe `taxes: {...}` et tous les autres paramètres de la recette, avec `od` en argument. Il sert à `j0` (`:258`) et au journal final (`:260`).
- **Restes et raisons.** `avecSommesDues(...)` porte sur le journal final (`:264`). La ligne `plus` (`:266`) réunit `amortissements-superieurs` et `plateformes-solde-different`. `controles_immobilisations`, `sources.fin_sha` et le second passage sont présents.
- **Variables.** `finL` (`:227`), `relues` (`:233`), `fl0` et `deFin` (`:235`) sont définies avant le helper.
- **Versions.** `journal-lmnp-base-25` et `journal-fin-annee-4` sont cohérentes. La base commune portait `journal-fin-annee-2`, et chaque côté était passé à 3 pour un changement différent. Aucun test ni code ne dépend de la valeur littérale ; elles ne servent qu'à la fraîcheur, via `VERSIONS` (`:62`), donc elles déclenchent un recalcul.
- **Tests.** Les tests A26j-5 et A77-b11 sont entiers et séparés (`tests/compta-lotA77d.test.js`). Aucune ligne ajoutée par un côté ne manque.

**GRAVE** : aucun.

**MOYEN** (effet de la réunion des deux lots, pas une erreur de résolution)
- `config/forme-journaux.json`, venu de la recette, ne connaît pas le champ `controles_immobilisations` de b11 (`api/_compta_journal_lmnp.js:270`).
    - En jugeant un journal d'essai avec `scripts/forme-journaux.mjs --valeur`, ce champ sort dans « inconnus ». Le juge dirait donc tout journal LMNP non valide, même quand la liste est vide.
    - Le blocage va dans le sens prudent (aucun chiffre faux), et je n'ai trouvé que ce script qui utilise le juge.
    - À déclarer dans un lot suivant.
- Le code `amortissements-superieurs` n'est pas non plus dans la liste ; le script le signale « dit par le code et pas jugé ». `plateformes-solde-different`, venu de la recette, est dans le même cas.

**FAIBLE**
- `api/_compta_journal_lmnp.js:227`, `:235` et `:261` : `finL`, `fl0` et `fl` sont trois fois la même expression. C'est sans effet.

**Tests**
- La commande demandée, sur HEAD ecc5dc46 (qui ne change que `docs/essais/LOT-A77-b11.json` après la fusion) : **72 réussis, 0 échec**.
- En plus, toute la suite `node --test tests/*.test.js` sur un clone temporaire de d0d1f18f, après `bash tests/syntaxe.sh` : **9 475 tests, 9 222 réussis, 0 échec, 253 sautés**. `tsc` est passé sur ce même commit. Je n'ai pas lancé les scripts `.mjs` qui terminent `npm test`.
- Le test A77-b11 de `compta-lotA77d` échoue quand on le lance seul avec `--test-name-pattern` ; il passe avec le fichier entier. Il dépend donc probablement d'un test précédent (je n'ai pas cherché la cause).

**À savoir pour la recette**
- `scripts/controle-lot.mjs` (vers les lignes 331-339) compare une fusion à la fusion automatique de ses parents. Les 3 fichiers réglés à la main devront donc être couverts par une fiche (`base..relu`), sinon la recette peut refuser. Je n'ai pas lancé ce contrôle.

Je n'ai rien modifié, commité ni poussé dans `/home/user/Mon-QG`. Les essais annexes ont été faits dans des clones temporaires, supprimés ensuite.

## Fusion avec main (f253e204ca46dcacdbd0d0e2e0e75033b1b491b8), conflits réglés à la main

Rapport de l'agent a99f9bf4dad821afe (sonnet, lecture seule), recopié.

Verdict : pro

Relecture limitée à la résolution des conflits de f253e204 (diff avec l'arbre fb2a0f57 : seuls `api/_compta_journal_lmnp.js` et `tests/compta-lotA77d.test.js`). Lecture seule, rien modifié ni commité.

**GRAVE** : aucun. La résolution n'introduit aucune valeur déduite à la place d'une valeur lue.

**MOYEN** : aucun.

**FAIBLE**
- `api/_compta_journal_lmnp.js:257-263` : aucun test trouvé ne joue ensemble les deux lots (OD d'affectation + second passage avec une dotation écartée). J'ai jugé ce croisement à la lecture du code seulement.
- `api/_compta_journal_lmnp.js:258-263` : le journal est maintenant calculé 2 fois, et jusqu'à 4 fois si les à-nouveaux sont écartés alors qu'il y a une affectation. C'est sans effet sur les chiffres. Je n'ai pas mesuré le temps de calcul.

**Constats**
1. **Rien de perdu.** J'ai comparé les ajouts et retraits de chaque parent depuis la base commune 34daa202. Les seules lignes absentes telles quelles sont les lignes en conflit, toutes reprises sous forme combinée :
   - `VERSION_BRANCHEMENT` passe à 26.
   - `VERSIONS` contient la liste de main plus `VERSION_IMMOBILISATIONS`.
   - Le helper `journal(od)` passe par `journalAvecAffectation`, avec le second passage conservé.
   - `plus` contient à la fois `codesAff` et `amortissements-superieurs`.
   - Aucune ligne retirée par un parent n'est revenue.
   - Les tests A77t et A77-b11 sont entiers.
2. **L'OD d'affectation ne fausse pas `immobilisationsDuJournal`.**
   - Elle n'est pas d'origine « ouverture », donc elle n'entre pas dans les soldes d'à-nouveau.
   - Sa source `affectation|<an>` ne correspond à aucun identifiant de ligne de banque.
   - Elle ne touche que des comptes 12x et celui de l'exploitant, jamais un compte 21.
   - Le second passage repasse par le même helper : il décide seul, de façon cohérente, de garder ou d'écarter l'OD, et ce sont ses codes qui sont rendus.
3. **Cas `j0` en erreur.** Rendre des codes d'affectation vides est acceptable : `j = j0`, et la fonction sort sur `journal-en-erreur` avant de construire `plus`. Les codes ne seraient donc jamais lus, et aucun code utile n'est perdu.
4. **Versions.** La liste compte 14 entrées (12 communes, l'affectation et les immobilisations), ce qui concorde avec le test. Passer à 26 est nécessaire, les deux côtés ayant 25.
   - Je n'ai trouvé aucune autre référence à `journal-lmnp-base-NN` dans `tests`, `api`, `compta`, `scripts` ou `public`.
   - `api/_compta_cases_lmnp.js:16` compare seulement l'empreinte de `VERSIONS` : les cases déjà rangées seront vues comme périmées puis recalculées, ce qui est voulu.

**Tests** (`TZ=Europe/Paris node --test`, 0 échec, 0 sauté)
| Fichier | Réussis |
|---|---|
| `tests/compta-lotA77d.test.js` | 49 / 49 |
| `tests/compta-lotA77-b11.test.js` | 10 / 10 |
| `tests/compta-lotA26j-1.test.js` | 14 / 14 |
| `tests/compta-lotA77t.test.js` | 11 / 11 |

Ces quatre fichiers, lancés avec `compta-lotA26j9`, `compta-lotA51n`, `compta-lotA77c`, `compta-lotA77g`, `compta-lotA22c` et `sans-justificatif-3` : 165 / 165. `npm test` complet n'a pas été lancé.

Les tests ont tourné sur le HEAD actuel, 92f303d9, qui ne diffère de f253e204 que par `docs/essais/LOT-A77-b11.json`.

Dépôt concerné : `/home/user/Mon-QG`.

Relu de la fiche de fin : 92f303d92c04e47bd9bc747990c754a8458f6ebc = commit des essais refaits sur la fusion, qui ne change que docs/essais ; aucun code après f253e204.
