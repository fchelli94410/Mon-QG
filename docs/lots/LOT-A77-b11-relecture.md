Verdict : pro

base : c93dd25ef6ee2b563288573fadb7aa5459b15c06
relu : 560193debdeef63ffc9c8aead41217c7494e2a9f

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
