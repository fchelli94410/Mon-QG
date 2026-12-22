Verdict : pro

Base : 559460b00db1f4722ac481306f02dbb1bfd695f3
Relu : 7ef6a568b45d655169a10e5efd6ebb49b0659646
Relecteur indépendant, lecture seule, 2e relecture : ce rapport remplace le premier, qui portait sur 88134952c89157e4d54717716639842e50d2987c. Aucun accès à la base Supabase, rien modifié dans wt-cartes. Le SQL a été relu, pas exécuté.

Lot C186 (GAR10) : dans `qg_chercher`, un mot est compté dans toute la mémoire avant les filtres. Seuil inchangé : 400.

## GRAVE : 0

## MOYEN : 1 (réduit, maintenant écrit dans C186, non bloquant)

**1. Un vieux document peut encore ne plus remonter si un mot cherché est dans plus de 400 textes de toute la mémoire** (docs/fonctions-memoire.sql:43-44).
- **Réduit** : à 100, un nom présent dans 101 à 400 textes était touché. À 400, il ne l'est plus. Mon modèle le montre avec 13 documents d'un assureur fictif :

| Mails de l'assureur | Total des textes | « facture assureurx 2025 » : avant → maintenant | « attestation assureurx » : avant → maintenant |
|---|---|---|---|
| 250 | 263 | 13 → 13 | 13 → 13 |
| 387 | 400 | 13 → 13 | 13 → 13 |
| 388 | 401 | 13 → 0 | 13 → 1 |

- **Ce qui reste** : les noms très présents dans les mails (gros assureur, syndic, banque), rares dans les documents. Leurs vieux papiers qui n'ont qu'une partie des mots peuvent être noyés par une paire courante (« facture + 2025 »).
- **Rattrapage** :
  - La recherche complète ne part que si rien n'est retenu (l.48).
  - api/_souvenirs.js ne réessaie que si la base coupe pour délai dépassé.
  - `chercher_document` et `_compta.js` interrogent aussi OneDrive en direct ; l'outil `memoire` n'a pas ce secours.
- **Pourquoi non bloquant** : un texte qui a tous les mots remonte comme avant, un seul mot ne change rien, et C186 dit maintenant clairement ce résultat qui change. C'est le prix d'une étape qui, avant, pouvait dépasser le délai et ne rien rendre du tout.
- **Piste pour un autre lot** : pour un mot au-dessus de 400, garder ses textes les plus récents dans le filtre, avec une limite. À mesurer d'abord.

## FAIBLE : 3

1. **Les mesures de C186 ne comparent pas la même chose** (docs/DECISIONS-AGENDA.md:274). La ligne d'avant est mesurée sur un essai à 3 mots, sans savoir quel mot était en cours ; la nouvelle sur 6 autres mots pris un par un. Le gain est très probable, mais son ampleur n'est pas prouvée. Il manque dans C186 « mots différents, mot en cours inconnu ». Le temps d'une recherche entière avant / après n'est pas mesuré non plus.
2. **La recherche complète partira un peu plus souvent** : par exemple un mot présent dans plus de 400 textes en tout, mais 400 au plus dans les documents, avec un mot absent. Avant, ces textes étaient retenus ; maintenant rien ne l'est et la recherche complète part (l.48 puis 67). Le résultat est complet, le chemin est lent. C186 cite la recherche complète comme cause restante, pas cet effet du lot.
3. **L'index GIN sur `tsv` (`qg_memoire_tsv`, vu dans la base par le coordinateur) n'est décrit dans aucun fichier du dépôt** (docs/schema-memoire.sql:29-33). Écart ancien, pas créé par ce lot ; à ajouter, car le gain en dépend.

## C186 comparé aux mesures transmises par le coordinateur

| Texte de C186 | Mesure transmise | Avis |
|---|---|---|
| La ligne d'avant dépasse 15 s dans un essai de 3 mots | Plus de 15 s, mot en cours inconnu | Exact ; réserve absente (FAIBLE 1) |
| 0,03 à 0,3 s au premier passage sur 6 mots | 26 à 293 ms | Exact |
| Une répétition à 4,9 s, base chargée | « bonjour » 4922 ms, les autres de 1 à 8 ms | Exact pour le temps ; la charge comme cause n'est pas prouvée |
| 401 textes rendus au plus, seuil inchangé : 400 | Conforme au code | Exact, et « rendus » corrige « lus » |
| D'autres causes restent : niveaux, recherche complète, fichiers par année | Conforme au code pour les deux premières | Exact, remplace « l'autre cause » |
| Un texte qui a tous les mots remonte comme avant | Conforme au code (étape des niveaux inchangée) | Exact |

Les mesures avec la limite 101 (1108 et 1967 ms, puis 1 à 2 ms) ne sont pas dans C186. Ce n'est pas gênant : le seuil de 100 est écarté pour les résultats perdus, pas pour le temps.

## Suites de la 1re relecture

- Point MOYEN : réduit et documenté.
- « L'autre cause » trop affirmatif : corrigé.
- « 101 textes lus au plus » : corrigé en « 401 textes rendus au plus ».
- Test trop faible : corrigé, les 3 mutations non détectées le sont maintenant.
- En-tête du SQL et test cité dans GAR10 : corrigés.
- Gain non mesuré : en partie levé (FAIBLE 1).

## Contrôlé sans remarque

- **SQL** : syntaxe et alias corrects à la lecture ; `sources`, `depuis`, `jusqua` à NULL laissent tout passer ; lot vide sans erreur ; 401 lignes au plus et garde à 400 cohérentes ; doublons sans effet ; aucun résultat hors filtre possible.
- **Chemins** : question vide, un seul mot ou rien retenu → recherche complète ; sinon classement des textes retenus. Chacun rend une réponse.
- **Signature, colonnes rendues, STABLE, search_path** : inchangés ; pas de SECURITY DEFINER ; `create or replace` garde les droits.
- **Dépôt public** : aucun nom, montant ni ville ajouté.
- **C186, GAR10, commentaire SQL et test** disent tous 400, compté dans toute la mémoire avant les filtres.

## Commandes et résultats

- `git diff` base..commit : 4 fichiers, +14 / -5.
- `node --test tests/schema.test.js tests/memoire.test.js tests/matrice-agenda.test.js`, dans wt-cartes : 29 réussis, 0 échec.
- Copie du commit dans scratchpad/relec186b, `tests/schema.test.js` : intact, 7 réussis, 0 échec. Avec l'ancien fichier SQL : 6 réussis, 1 échec, le test C186. **Il échoue donc bien avec l'ancien code.**
- Mutations dans la copie, toutes détectées par le test C186 :
  - les 3 qui passaient avant : `and` changé en `or`, `sources is null or` retiré, lot ajouté aussi sans filtre ;
  - 3 autres : seuil 400→100, limite 401→400, ligne de garde supprimée.
- Modèle JavaScript de la sélection sur corpus inventé : chiffres du point MOYEN. Il montre le mécanisme, pas la fréquence réelle.
- 1re relecture, sur l'ancien commit : interdits + orga-robots avaient 2 échecs dans ma copie (ST3 : `jq` absent de ce PC ; « lot 1a » : cause non lue). Pas relancés sur ce commit ; aucun ne vise un fichier du lot.
- wt-cartes à la fin : `git status` vide, HEAD = commit relu. Les copies relec186 et relec186b peuvent être effacées.

## Pas vérifié

- Exécution réelle du SQL : pas de Postgres sur ce PC, base interdite. Les mesures et l'index sont ceux du coordinateur, non refaits.
- Affirmation de C186 tirée des journaux : l'étape des mots rares est la plus souvent coupée.
- Nombre de noms réels présents dans plus de 400 textes mais dans peu de documents, donc fréquence réelle du point MOYEN.
- Suite complète `npm test` et essai dans l'appli.
