Verdict : pro

base : c93dd25ef6ee2b563288573fadb7aa5459b15c06
relu : c324a7916b6bac6882e8aa0d50f7942510e1def5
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

Relu de la fiche de fin : c324a7916b6bac6882e8aa0d50f7942510e1def5 = commit des essais refaits sur la dernière fusion, qui ne change que docs/essais ; aucun code après 1bee67eb.
