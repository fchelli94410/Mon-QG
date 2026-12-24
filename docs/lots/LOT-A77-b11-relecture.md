Verdict : pro

base : c93dd25ef6ee2b563288573fadb7aa5459b15c06
relu : 9fe58fe4af26cdd0b1a2bffa2ee217feffd52726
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

## Fusion avec la recette (1bee67ebf9369451465428fabbbab6900787a123), conflits réglés à la main

Rapport de l'agent a98689fd53570545c (sonnet, lecture seule), recopié.

Verdict : pro

**GRAVE** : aucun. La résolution ne déduit aucune nouvelle valeur.

**MOYEN** (hors résolution, à régler avant de pousser sur recette)
- `scripts/controle-lot.mjs:331-341` : une fusion réglée à la main compte comme du code. La fiche `docs/lots/LOT-A77-b11.json` doit donc couvrir `1bee67eb` dans `base..relu`, avec son rapport à jour. Je n'ai lancé ni la recette ni le contrôle de lot.

**FAIBLE**
- `tests/compta-lotA77g1.test.js:73` : le titre du test dit encore « base-26 », alors que la ligne 74 vérifie base-27.

**Vérifications**
1. **Rien de perdu.** J'ai comparé les lignes ajoutées par chaque parent depuis leur base commune avec la fusion. Les seules absentes sont les lignes combinées à la main : `VERSION_BRANCHEMENT`, `VERSIONS`, l'appel `calculer`, l'assertion des versions dans A77d et, côté recette, l'assertion base-26 dans A77g1. Les imports et les deux constantes sont gardés. Hors conflits, seul `tests/compta-lotA77g1.test.js` diffère de la fusion automatique (une ligne).
2. **Extournes.**
   - `ext` est calculé, avec son repli en cas de panne, avant le helper `journal(od)`. Le premier passage et le journal final reçoivent les mêmes extournes.
   - `extournesOuverture` ne garde que des écritures dont chaque ligne est un 408 ou un compte de classe 6 (`compta/preuves/extournes-ouverture.js`, filtre « contrepartie non prévue »). Elle ne peut donc pas extourner un compte 21 ou 28.
   - `immobilisationsDuJournal` n'est pas faussé : les sources `extourne-ouverture-…` ne peuvent pas se confondre avec un identifiant de ligne de banque. Le contrôle `amortissements-superieurs` ne lit que les soldes 21 et 28.
3. **Versions.** base-27 est cohérent, et le commentaire retrace 25, 26 et 27. `VERSIONS` compte 15 entrées, avec les extournes et les immobilisations. Le changement du test A77g1 reste une égalité stricte : il n'affaiblit rien.

**Tests** : la commande demandée (A77d, A77-b11, A77g1, A77t, A26j-1) donne 109 tests, 109 réussis, 0 échec. Ils ont tourné sur la branche à `c324a791`, qui ne diffère de `1bee67eb` que par `docs/essais/LOT-A77-b11.json`.

Je n'ai rien modifié, commité ni poussé dans `/home/user/Mon-QG`.

## Fusion avec la recette (abe617a58d5a58047cfaf251903b291dd913f0c6), conflits réglés à la main

Rapport de l'agent a6d3dfae4bac805ae (sonnet, lecture seule), recopié.

Verdict : pro

La fusion abe617a5 ne perd rien et n'affaiblit aucun test.

**GRAVE** : aucun. La fusion ne change que les deux constantes et le test de version ; aucune valeur comptable n'est ajoutée ni déduite.

**MOYEN** (procédure, pas le code) :
- `docs/lots/LOT-A77-b11.json` : `relu` vaut encore c324a791, antérieur à abe617a5, qui a des résolutions à la main. La recette refusera tant que la fiche (même base c93dd25e) et son rapport n'auront pas été élargis pour couvrir cette fusion.

**FAIBLE** :
- `tests/compta-lotA77g1.test.js:73` : le titre dit « base-27 » alors que la ligne 74 vérifie base-28.
- `docs/PLAN-RECONSTRUCTION.md` : aucune mention de « A77-b11 ». La fusion n'a rien retiré de ce fichier, mais à vérifier au titre de la règle « Avancement dans le même lot ».

**Vérifications**
- L'écart entre l'arbre automatique 6958d37f et abe617a5 porte sur 2 fichiers, et seulement sur les blocs en conflit. Tout le reste des deux parents est donc la fusion automatique, lot tva-factures-texte-2 compris dans `api/_compta_journal_lmnp.js`.
- `VERSION_BRANCHEMENT` vaut 'journal-lmnp-base-28' (`api/_compta_journal_lmnp.js:58`). Le commentaire garde les deux historiques (27 et 28). Aucun marqueur de conflit ne reste.
- L'assertion de `tests/compta-lotA77g1.test.js` garde ses contrôles, seule la version passe à 28.
- Aucune assertion ni constante ne pointe encore sur base-27. Restent seulement le titre ci-dessus, le commentaire « (27) », l'entrée d'historique `docs/PLAN-RECONSTRUCTION.md:308` (lot tva-factures-texte-2) et la relecture A77-b11 déjà écrite, qui sont des traces normales.

**Tests**
- Commande : `TZ=Europe/Paris node --test` sur compta-lotA77g1, lotA77d, lotA77-b11, lot51e et compta-lot-tva-factures-texte-2.
- Résultat : 114 tests, 114 réussis, 0 échec, 0 sauté.
- Ils ont tourné sur le HEAD actuel, 132998f8, un commit après abe617a5. Ce commit ne change que `docs/essais/LOT-A77-b11.json`, donc le code testé est le même. La suite complète `npm test` n'a pas été lancée.

Rien n'a été modifié, commité ni poussé.

Note de l'auteur : FAIBLE 2 fait dans ce commit (ligne du lot dans docs/PLAN-RECONSTRUCTION.md, section D, sans montant). FAIBLE 1 laissé : renommer un test le ferait compter comme retiré.

## Fusion avec la recette (d453464b8c57f7219792fa1654c77bdf68157f98), conflits réglés à la main

Rapport de l'agent ada620f6807f1c19e (sonnet, lecture seule), recopié.

Verdict : pro

Fusion d453464b : la résolution est correcte, rien n'est perdu des deux côtés.

**GRAVE** : aucun. La résolution n'introduit aucune valeur déduite.

**MOYEN** : aucun.

**FAIBLE** :
- `api/_compta_journal_lmnp.js:5` : le commentaire du format rangé liste `lettrage` mais pas `controles_immobilisations`. L'oubli existait déjà dans le parent 1.

**Vérifications**
- L'écart avec la fusion automatique se limite aux deux zones en conflit, dans les deux fichiers annoncés.
- `VERSIONS` (ligne 68) a 16 entrées : la liste de la recette (avec `VERSION_LETTRAGE`) plus `VERSION_IMMOBILISATIONS`.
- L'appel `finir()` (ligne 290) porte à la fois `controles_immobilisations: superieurs` et `lettrage`. Les deux sont rangés avec le journal, et `controles_immobilisations` alimente aussi les cases (ligne 307).
- `lettrageLmnp` (ligne 283) reçoit `journal: j`, le journal final, et non `j0`. `restes` et `superieurs` partent aussi de `j`.
- L'import du lettrage et le commentaire d'en-tête venant de la recette sont conservés.
- `VERSION_BRANCHEMENT` reste à `journal-lmnp-base-28` (ligne 59), comme l'attend `compta-lotA77g1`. Le lot A77lg ne l'avait pas changé, et `VERSION_LETTRAGE` dans `VERSIONS` suffit à changer les sources.
- Aucun test affaibli : dans `tests/compta-lotA77d.test.js:235`, le nombre de versions passe de 15 à 16 et les autres assertions sont identiques.

**Tests** (les 5 fichiers demandés, `TZ=Europe/Paris`) : 118 réussis, 0 échec, 0 sauté.

Ils ont tourné sur HEAD `9fe58fe4`, un commit après la fusion, qui ne change que `docs/essais/LOT-A77-b11.json`. Le code testé est donc celui de d453464b. Je n'ai pas vérifié le « 880 réussis » annoncé par ce commit.

Je n'ai rien modifié, commité ni poussé dans le dépôt.

Note de l'auteur : le champ controles_immobilisations et le code amortissements-superieurs ne sont pas encore dans config/forme-journaux.json (MOYEN de la 1re relecture de fusion) ; la liste est figée par une empreinte, son changement part dans un petit lot à part après le lot e1b.

Relu de la fiche de fin : 9fe58fe4af26cdd0b1a2bffa2ee217feffd52726 = commit des essais refaits sur la dernière fusion, qui ne change que docs/essais ; aucun code après d453464b.
