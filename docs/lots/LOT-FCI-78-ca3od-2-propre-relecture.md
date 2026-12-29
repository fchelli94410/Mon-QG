Verdict : non

# Relecture indépendante de la branche propre : LOT-FCI-78-ca3od-2 (claude/lot-fci-78-ca3od-2b), 29/12/2026

- base : 4e333dff44a7e8908817b2b8eb3dd01038b30aa8
- relu : 10324c6dfa63cbf3633ae003deb8b23c55cb9a15
- commits de base..relu (3, chacun à 1 parent, chaîne linéaire) : fiche 7af8ae8398db0d9bef62deb5070f262b62711742, code 6b2b672777aacd3b4549dede0d051df9492b4159, essais 10324c6dfa63cbf3633ae003deb8b23c55cb9a15

Ce rapport reprend la relecture finale (« pro », 1 MOYEN, 7 FAIBLE ; fci/LOT-FCI-78-ca3od-2-relecture-finale.md, relu 74ffa29c8d14c6f639c253accf47164150f0cd8c) pour le même arbre de code, et il en recopie les MOYEN et les FAIBLE ci-dessous. Il ajoute un GRAVE propre à la branche refaite : le champ « code » des essais n'a pas été changé.

Relecteur : agent indépendant ; n'a écrit ni le lot, ni sa fiche, ni ses relectures. Lecture seule : git fetch, objets git lus, worktree détaché /tmp/rv78b à 10324c6d, retiré à la fin. Aucun commit, aucun envoi.

## Contrôles

1. **Arbre du code : identique.** `6b2b6727^{tree}` = `cba87ba7^{tree}` = 444cb0a2343090d203526cfa6e209e09efca5eb0.
2. **Arbre des essais : identique à 74ffa29c en TOUT, champ « code » compris.** `10324c6d^{tree}` = `74ffa29c^{tree}` = ebb9031fac0ab2bfd01ee2f34cf6864a380d4452 ; `git diff 74ffa29c 10324c6d` est vide. Donc docs/essais/LOT-FCI-78-ca3od-2.json:3 vaut encore `"code": "cba87ba707cd129708c037c2ab243106749f8252"` (et `essai_reel` dit « npm test sur cba87ba7 »), alors que le message du commit dit « essais sur le code 6b2b6727 ». Voir GRAVE 1.
3. **Fiche : identique octet pour octet.** Seul fichier des deux commits ; même blob d2db9f6dfbc41346830d655176bc38fd3c9e54df, même arbre d78c4a40429660f8f74f239f4859ae8e64af7ded, même parent 4e333dff ; `cmp` sans écart ; sha256 a9c68272fa07e793d1e857e54c8b3f7a7ad50e03c79030a027bd91dc04d5ecbc des deux côtés.
4. **3beca3b8 n'est pas un ancêtre de 10324c6d** (`git merge-base --is-ancestor` : non). cba87ba7 non plus.
5. **Aucune valeur réelle dans les 3 commits.** Recherche sur les lignes ajoutées de chaque commit (pas seulement l'état final) : les 3 dates de prélèvement (sous les formes « 2025-MM-JJ » et « MM-JJ »), le montant du T1 signalé en GRAVE par la 1re relecture, les collectées et déductibles des T2 à T4, la TVA des frais du T4, les écarts de paiement, les soldes des 3 comptes de TVA, le total des débits avant/après, les montants de la liasse (centimes et euros), les clés des jeux et l'identifiant du projet. Seules correspondances, sans rapport avec l'essai : une valeur dans tests/chelsy-notaire-v5.test.js (ligne déjà à la base, seule la version change), une valeur dans config/journal-entites.json (valeur déjà à la base, 2 fois), 2100 inventé dans un test de frais (case = 2000 + 100). Le test utilise d'autres dates (04-11) et d'autres montants (23700, 50000), tous marqués « inventé ».

## GRAVE

**G1 — docs/essais/LOT-FCI-78-ca3od-2.json:3 : « code » vaut cba87ba7…, qui n'est pas dans la branche propre.**
- scripts/controle-lot.mjs (version de main, l. 422-423) exige que `code` soit un ancêtre de la version relue et pas de la base : sinon « « code » : SHA complet de la version essayée, dans ce lot et avant la version relue ». cba87ba7 n'est pas ancêtre de 10324c6d : la recette refusera le lot.
- Ce SHA renvoie aussi à l'ancienne branche, dont l'historique (parent 3beca3b8) porte les valeurs réelles que la refonte voulait écarter.
- Le message du commit (« essais sur le code 6b2b6727 ») ne dit pas ce que contient le fichier.
- Correction : remplacer dans ce fichier `cba87ba707cd129708c037c2ab243106749f8252` par `6b2b672777aacd3b4549dede0d051df9492b4159` (2 endroits : « code » et « npm test sur cba87ba7 » dans `essai_reel`, même arbre, donc mêmes résultats), dans un commit docs/essais seulement, puis faire relire ce nouveau commit (relu = ce commit). Rien d'autre à changer : le code et la fiche sont justes.

## MOYEN (recopié de la relecture finale)

**M1 — tests/fci-78-ca3od.test.js:292-302 (OD-18) ne prouve pas « journal identique hors OD de CA3 » quand le journal a d'autres OD.** Les journaux des tests n'ont aucune autre OD. Mutation `od: [...od, ...g.od]` → `od: [...g.od]` (compta/faits/journal-entite.js:551) : les 24 tests du lot restent verts, alors que cette panne ferait perdre toutes les autres OD (encaissements de TVA, inventaire, impôt, don). Le code actuel est juste (essai réel : écritures hors CA3 identiques à la base), mais `npm test` n'arrêterait pas une régression. Correction (lot suivant ou élargissement) : ajouter au moins une autre OD au journal d'OD-18.

## FAIBLE (recopiés de la relecture finale)

1. OD-12 (tests:218-229) ne prouve pas l'exclusion des à-nouveaux : l'à-nouveau tombe au T1, refusé comme « trimestre à 0 » ; retirer `x.origine !== 'ouverture'` (od-ca3.js:115) laisse le test vert. Erreur dans le sens sûr. Correction : T1 non nul avec un à-nouveau de la collectée.
2. Aucun test ne prouve que les comptes sont comparés par numéro exact (od-ca3.js:116) : la mutation « préfixe à 4 chiffres » reste verte. Correction : un mouvement sur un sous-compte voisin.
3. Jambe de collectée « prouve » possible alors que la CA3 déposée est introuvable (od-ca3.js:72, :99) ; conforme à « jamais meilleur que sa case », l'OD reste « à prouver ». À surveiller.
4. Statut « OD de CA3 écrite » posé avant la 2e construction (od-ca3.js:131-134, journal-entite.js:551-552), relié au journal par un test (OD-7) seulement ; ne peut pas mentir aujourd'hui.
5. Aucun test dédié pour l'entrée de `dejaDits` (forme-fec.js:227) : il manque un FEC dont la seule faute est « date-piece-piece-introuvable ».
6. FEC de contrôle : les 6 jambes d'OD ajoutent 6 « journal-sans-libelle » et 6 « compte-sans-libelle » ; mesuré et dit ; à traiter avec les libellés du journal OD et des comptes 4455, 4456, 4457.
7. Essai réel hors dépôt (fci/lot-78-ca3od-2-essai-reel.md, section liasse) : le détail de chaque comparaison est imprimé avant son titre ; le paragraphe « Lecture » le dit correctement.

## Ce qui est bon

- Branche linéaire de 3 commits sur 4e333dff, sans fusion, fiche commitée seule et identique à l'octet à 3b8ea8b0.
- Code identique à l'arbre relu « pro » ; aucune valeur réelle dans aucun commit ; 3beca3b8 hors de l'historique.

Note de copie (auteur du lot, 29/12/2026) : rapport recopié du dossier du projet (refaire-zero/fci/LOT-FCI-78-ca3od-2-propre-relecture.md), verdict et SHA inchangés ; les valeurs réelles de la société citées par le relecteur (montants, dates, clés de jeux) sont remplacées par « [valeur réelle retirée] », pour qu'aucune n'entre dans le dépôt public (règle 11 du plan, ordre du fil Sécurité). Original intact hors dépôt.
