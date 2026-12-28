Verdict : pro

Lot FCI-34-ecart-2, relecture indépendante de la branche recommitée claude/lot-fci-34-ecart-2-b (relecteur neuf : je n'ai écrit ni le lot ni la fusion ; lecture seule, rien commité).
Base : c95cb29a2849259b8c3e87b8b719699f70684b6d
Relu : ed27316b6bd3f0458a609b0141b19a3a0ff4b5ae

Résumé : la branche b remplace c4f877e4 par ed27316b, posé directement sur la fusion bc5bfbb8, avec un arbre identique. La fiche de lancement n'est plus touchée après le code. Aucun code nouveau par rapport aux deux relectures « pro » déjà faites. 0 GRAVE, 3 MOYEN (dont 2 repris), 2 FAIBLE.

## Vérifications faites
1. `git diff c4f877e4 ed27316b` : vide (arbres identiques).
2. `git diff bc5bfbb8 ed27316b -- docs/lancements` : vide. ed27316b ne change que docs/essais/LOT-FCI-34-ecart-2.json et docs/lots/LOT-FCI-34-ecart-2.json (docs seulement).
3. Parents de ed27316b : bc5bfbb88265d65aeb69e4509547eac38445a93f seul (premier et unique parent).
4. `git log --first-parent c95cb29a..ed27316b` : 8cd451d4 (fiche de lancement), 9658a5d5 (tests), b5ae46f5 (code), b7f412d0 (essais), acf8c2eb (relecture, docs), bc5bfbb8 (fusion), ed27316b (essais, docs). Le code du lot (9658a5d5, b5ae46f5) est couvert par la relecture 1 (c95cb29a..b7f412d0) ; la fusion bc5bfbb8 et sa résolution de conflits par la relecture de fusion (acf8c2eb..c4f877e4). Les commits du second parent (d1f8faca7, envoi unique : conciergerie-annuelle-1, liasse-chelsy-ameliorations-1, grand-livre-entite-1, etc.) relèvent de leurs propres fiches. ed27316b n'ajoute aucun code. Aucun commit sans couverture.
5. docs/essais/LOT-FCI-34-ecart-2.json : code = bc5bfbb88265d65aeb69e4509547eac38445a93f ; 16 cas, chacun identique mot pour mot, au même rang, au champ « cas » des 16 cas_reels de docs/lancements/LOT-FCI-34-ecart-2.json (comparaison faite par programme), tous conformes ; preuve_fusion (T25) présente.
6. `node --test tests/fci-34-ecart-2.test.js tests/e48-carte.test.js` : 40 tests, 40 réussis, 0 échec.
7. `node scripts/controle-lot.mjs` (contre origin/main) : 77 commits de code, 14 fiches, 2 erreurs seulement : « bc5bfbb8 … code changé après la relecture ou jamais relu » et « ed27316b … idem ». Plus d'erreur de fiche de lancement modifiée après le code (les refus de :403 et :527 ont disparu). Ces 2 erreurs tombent quand la fiche docs/lots sera élargie à relu = ed27316b avec ce rapport.

## GRAVE
Aucun.

## MOYEN
1. (repris, toujours ouvert) docs/essais/LOT-FCI-34-ecart-2.json, essai_reel : l'essai réel FCI 2025 n'a pas été rejoué sur le code de la fusion bc5bfbb8 ; le texte dit encore « code du lot b5ae46f5 rejoués ». La fusion ajoute la règle « non à fournir » du 2033-E (T25 ne la prouve que sur un journal inventé). Pour FCI, elle est très probablement refusée (cause globale), donc 43 / 17 / 26 restent probables, mais ce n'est pas lu. À faire avant « fini » : rejouer sur bc5bfbb8, ou au moins lire non_a_fournir.applique et sa raison pour FCI 2025. Je n'ai pas accès à la base ici.
2. (repris) tests/fci-34-ecart-2.test.js, T14 / T21 : la panne annoncée (« valeur(id) relue à la place » pour une case réécrite) n'est pas prise par le test ; retirer `|| re` dans compta/faits/liasse-entite.js laisse T14 vert. Le code est juste ; test à ajouter au lot suivant (case réécrite à 0, calcule_exact attendu null).
3. (repris de la relecture de fusion, toujours ouvert) docs/lots/LOT-FCI-34-ecart-2.json, fin.controle_en_ligne et fin.points : la fiche dit « version liasse-entite-34 » (2 occurrences) alors que le code écrit liasse-entite-35 (compta/faits/liasse-entite.js:30). Suivre la fiche après la mise en ligne ferait lire le mauvais jeu. À corriger en élargissant la fiche de fin (docs seulement).

## FAIBLE
1. docs/lots/LOT-FCI-34-ecart-2.json pointe encore relu = b7f412d0 et rapport = docs/lots/LOT-FCI-34-ecart-2-relecture.md (contenu de la relecture 1). À élargir (même nom, même base c95cb29a, relu ed27316b, ce rapport, rapport_sha256) avant la recette ; sinon controle-lot refuse (2 erreurs ci-dessus).
2. Les deux fichiers JSON de ed27316b n'ont plus de saut de ligne final (« \ No newline at end of file »). Sans effet sur le contrôle ni les tests.
