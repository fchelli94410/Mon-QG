Verdict : pro

# Relecture de la branche propre : LOT-FCI-78-ca3od-2 (claude/lot-fci-78-ca3od-2b), 29/12/2026

- base : 4e333dff44a7e8908817b2b8eb3dd01038b30aa8
- relu : ce5c0eb6f2e0fd9669884bb88895a251baf2413c
- commits : fiche 7af8ae8398db0d9bef62deb5070f262b62711742, code 6b2b672777aacd3b4549dede0d051df9492b4159, essais 10324c6dfa63cbf3633ae003deb8b23c55cb9a15, correction des essais ce5c0eb6f2e0fd9669884bb88895a251baf2413c

Relecteur neuf : il n'a écrit ni le lot, ni sa fiche, ni ses relectures. Il a travaillé en lecture seule, après git fetch, dans un worktree détaché (/tmp/rel-ca3od2b), retiré à la fin.

Ce rapport reprend la relecture finale (« Verdict : pro », fci/LOT-FCI-78-ca3od-2-relecture-finale.md, relu 74ffa29c), car l'arbre de code est le même : le code 6b2b6727 a exactement l'arbre de cba87ba7. Il en recopie donc les remarques :
- MOYEN M1 : OD-18 (tests/fci-78-ca3od.test.js:292-302) ne prouve pas « journal identique hors OD de CA3 » quand le journal a d'autres OD. La mutation `od: [...g.od]` (journal-entite.js:551) reste verte. À corriger dans un lot suivant ou en élargissant le lot : ajouter une autre OD au journal du test.
- FAIBLE 1 : OD-12 ne prouve pas que les à-nouveaux sont exclus. L'à-nouveau tombe au T1, refusé comme « trimestre à 0 ».
- FAIBLE 2 : aucun test ne prouve que les comptes sont comparés par numéro exact (od-ca3.js:116).
- FAIBLE 3 : la jambe de collectée peut être « prouvée » alors que la CA3 déposée est introuvable. L'OD reste « à prouver ».
- FAIBLE 4 : le statut « OD de CA3 écrite » est posé avant la 2e construction. Il n'est relié au journal que par le test OD-7.
- FAIBLE 5 : aucun test dédié pour `dejaDits` (forme-fec.js:227).
- FAIBLE 6 : dans le FEC de contrôle, les 6 jambes d'OD ajoutent 6 « journal-sans-libelle » et 6 « compte-sans-libelle ».
- FAIBLE 7 : l'essai réel est hors dépôt et la section liasse est difficile à lire. Les titres A et B sont décalés ; le paragraphe « Lecture » est juste.

## Vérifications

1. Code identique au code relu : `git rev-parse 6b2b6727^{tree}` et `cba87ba7^{tree}` donnent tous deux 444cb0a2343090d203526cfa6e209e09efca5eb0. Les parents sont en ligne : 7af8ae83 → 4e333dff, 6b2b6727 → 7af8ae83, 10324c6d → 6b2b6727, ce5c0eb6 → 10324c6d. Conforme.
2. Essais : `git diff 74ffa29c ce5c0eb6` ne touche qu'un fichier, docs/essais/LOT-FCI-78-ca3od-2.json, avec 2 lignes changées :
   - « code » : cba87ba707cd129708c037c2ab243106749f8252 devient 6b2b672777aacd3b4549dede0d051df9492b4159 ;
   - phrase npm : « npm test sur cba87ba7 » devient « npm test sur cba87ba7, même arbre que 6b2b6727 ».
   Le reste du fichier est identique, et aucun autre fichier ne diffère de 74ffa29c. La liste des fichiers de 4e333dff..ce5c0eb6 est la même que celle de 4e333dff..74ffa29c (27 fichiers). Conforme.
3. Valeurs réelles :
   - Les 868 lignes ajoutées dans 4e333dff..ce5c0eb6 ont été comparées aux valeurs de fci/lot-78-ca3od-2-essai-reel.md : soldes et total des débits, cases et journal, écarts, liasse, dates des prélèvements, clés des jeux, identifiant du projet de base ([valeur réelle retirée]).
   - Aucune n'est présente, avec une seule exception : une valeur de config/journal-entites.json. C'est le compte « benefice » d'affectation, déjà présent dans la base, et non un montant.
   - Les autres nombres qui ressortent (2100, 1200) sont dans le test et marqués « inventé ».
   - `git merge-base --is-ancestor 3beca3b8 ce5c0eb6` est faux : 3beca3b8 n'est pas un ancêtre. Conforme.
4. Fiche : `7af8ae83:docs/lancements/LOT-FCI-78-ca3od-2.json` et `3b8ea8b0` ont le même arbre, d78c4a40429660f8f74f239f4859ae8e64af7ded. La fiche est identique octet pour octet, et 7af8ae83 la commite seule. Conforme.
5. scripts/controle-lot.mjs, lignes 400 à 440 :
   - « code » = 6b2b6727 est un SHA complet, ancêtre de ce5c0eb6 et pas ancêtre de 4e333dff.
   - Les commits du lot qui ne sont pas ancêtres de 6b2b6727 (10324c6d, ce5c0eb6) ne touchent que docs/essais/, que le contrôle exclut. Il n'y aura donc pas de « essais à refaire ».
   - Les cas de defautsEssais sont inchangés par rapport à 74ffa29c, et la fiche de lancement est identique : même résultat que lors de la relecture finale.
   - docs/lots/LOT-FCI-78-ca3od-2.json est absent de origin/main : pas de « nom déjà en ligne ».
   - Les essais seront donc acceptés. Une condition reste à remplir : la fiche de fin docs/lots/LOT-FCI-78-ca3od-2.json doit porter base 4e333dff44a7e8908817b2b8eb3dd01038b30aa8 et relu ce5c0eb6f2e0fd9669884bb88895a251baf2413c, car les essais sont lus dans la version relue.

GRAVE : aucun. MOYEN : M1, repris tel quel (déjà connu, pas bloquant d'après la relecture finale).

Note de copie (auteur du lot, 29/12/2026) : rapport recopié du dossier du projet (refaire-zero/fci/LOT-FCI-78-ca3od-2-branche-propre-relecture.md), verdict et SHA inchangés ; les valeurs réelles de la société citées par le relecteur (montants, dates, clés de jeux) sont remplacées par « [valeur réelle retirée] », pour qu'aucune n'entre dans le dépôt public (règle 11 du plan, ordre du fil Sécurité). Original intact hors dépôt.
