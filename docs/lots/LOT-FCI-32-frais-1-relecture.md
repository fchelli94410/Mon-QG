Verdict : pro

# Relecture indépendante du lot FCI-32-frais-1 (30/12/2026), 2e passage après correction

Relecteur : agent indépendant (expert-comptable et développeur senior). Il n'a écrit ni la fiche, ni le code, ni les avis avant code, ni la 1re relecture. Lecture seule dans un worktree temporaire, retiré à la fin.
- base : b8738b3c065647ce1a65d16a8ce64303c7a4a91f
- relu : 530fc88ce0dd1b87c983523a816284f3e252f7f2 (commit d'essais, docs seulement ; dernier code : 92616bfb446065b10ff280d065be21d3e683ec28)

Ce rapport couvre tout base..relu. Il remplace celui de la 1re relecture, faite sur relu 7cd2605806d68861b42eabbaacbc40096221647a, et en reprend les constats.

Lu :
- le diff complet base..relu (8 commits) ;
- le diff 7cd26058..530fc88c en entier : api/_compta_faits_documents.js, docs/essais/LOT-FCI-32-frais-1.json, tests/fci-32-frais-1.test.js, tests/frais-motif.test.js ;
- la fiche docs/lancements/LOT-FCI-32-frais-1.json ;
- compta/faits/note-frais.js (lectureNoteFrais) et compta/faits/frais-entite.js (moisDuNom) ;
- la 1re relecture.

## Bilan : 0 GRAVE, 0 MOYEN ouvert (les 2 MOYEN sont réglés), 7 FAIBLE

## MOYEN de la 1re relecture : réglés
1. **tests/frais-motif.test.js:23 et :60**, réglé. `assert.equal(l.libelle, NU)` et `assert.equal(p.a.statut, 'a-prouver')` sont de nouveau sur leur propre ligne, hors du commentaire. Elles passent.
2. **api/_compta_faits_documents.js:466-467**, réglé.
   - Ce qui change : pour un document à prouver, les mois réunis sont maintenant `lu.moisImprimes` (en-tête) plus les mois du nom. Il n'y a plus de repli sur `lu.mois`.
   - Relevé de km : vérifié dans compta/faits/note-frais.js, lectureNoteFrais ne rend jamais `moisImprimes` pour un relevé de km. Elle rend seulement forme, mois (date du premier trajet), total, taux, km et lignes. `enTete` vaut donc toujours [] pour un relevé : le mois du premier trajet ne peut plus entrer.
   - Note : `lu.mois` vaut `moisImprimes[0]`, le résultat est donc le même qu'avant, sans régression.
   - La phrase de l'auteur « plus le mois du premier trajet » ne correspond pas au code : le code exclut ce mois (commentaires l.449-450 et l.464-465, message du commit 92616bfb). Le défaut ne reste pas.
   - Preuve : le test inventé « Relecture MOYEN 2 » (tests/fci-32-frais-1.test.js:269) passe sur 92616bfb. Rejoué avec api/_compta_faits_documents.js de 7cd26058, il échoue (`not ok 22`) : il montre bien le défaut. Il prend un relevé dont le premier trajet tombe en mai et rend les mois ['2027-06']. La ligne km de mai garde « aucun document du mois rangé », celle de juin reçoit la raison de lecture.
   - Essai réel (cas C7 de docs/essais) : « 8 relevés km : mois identiques avant et après ». Je ne l'ai pas rejoué, faute d'accès à la base : c'est l'auteur qui l'affirme. La correction ne peut que retirer des mois. Le seul risque restant est donc une raison « aucun document » alors qu'un relevé existe. Il est prudent et ne fait aucun lien au centime.

## Diff 7cd26058..530fc88c (correction)
- **Aucune régression** : un seul changement de code, limité à la branche « à prouver » de fraisControles. `imprimes` (l.461) sert toujours aux documents contrôlés, dont les liens au centime ne changent pas.
- **Essais** : `code` vaut 92616bfb446065b10ff280d065be21d3e683ec28. Les 21 cas sont repris mot pour mot de `cas_reels` de la fiche (comparaison exacte) et les 21 sont `conforme: true`. Seuls les résultats de C7 et C16 sont complétés.
- **Dépôt public** : les valeurs sont toutes inventées (exercice 2027, montants 111 et 222, km 10, 20 et 30). Il n'y a aucun montant, aucune date et aucun nom de fichier réel, ni dans le diff ni dans les messages de commit. « 8 relevés km » est un simple nombre de documents.

## Constats repris de la 1re relecture (base..7cd26058), toujours valables
- Les 21 cas de la fiche sont chacun testés (C1 à C21), et les trois raisons fausses du jugement sont corrigées.
- Lien « au centime » : seulement pour un document contrôlé, au même total, seul candidat des deux côtés et aux mêmes mois (frais-entite.js:94). Un document à prouver ne relie jamais. En famille 11, seule la mention change (banque-entite.js:336).
- Aucun 2e calcul : banque-entite.js:344 et ca3-entite.js réutilisent moisDuVirement et FORME_MOTIF.
- Lu une fois = rangé en base : note-frais-v3 ne change pas et aucun fichier n'est relu. Seuls les noms que le motif admet en plus seront lus.
- Versions banque-entite-19 et ca3-entite-10 : aucune autre branche ne les porte.
- Aucune valeur propre à l'utilisateur dans le code : le motif est en config.

## FAIBLE
3. **compta/faits/frais-entite.js:66** : après « frais », « km » ou « kilometrique », un seul MMAA est lu ; « frais km 0925/1025 » ne donne donc qu'un mois. Si les totaux sont égaux, un virement de deux mois pourrait être relié à un document d'un seul mois. Aucun cas réel connu. À reprendre au lot suivant.
4. **compta/faits/frais-entite.js:91** : quand un virement couvre plusieurs mois dont l'un est hors exercice, la raison « hors » est donnée avant toute recherche de document. Elle est inexacte mais prudente, et ne fait aucun lien. À préciser au lot suivant.
5. **compta/faits/frais-entite.js:118 et 142** : en famille 11, la note reste « sans virement relié ». Cette raison est vraie, mais un renvoi vers la ligne candidate serait plus clair.
6. **compta/faits/frais-entite.js:57**, défaut déjà présent dans la base : « frais km sept 0925 » donne le mois « 0925-09 ». À borner (année 20\d\d).
7. **compta/faits/frais-entite.js:57** : dans « frais du 12 mai au 3 juin 2025 », seul juin est lu. C'est prudent, sauf si les totaux sont égaux.
8. **tests/fci-32-frais-1.test.js:105, 251 et 271** : les noms inventés reprennent la forme exacte de noms réels, avec seulement le mois ou l'année décalé. Ils ne contiennent ni montant ni date réelle, mais des noms plus neutres seraient préférables.
9. **api/_compta_faits_documents.js:463 et 467**, nouveau constat. Le lot admet maintenant un préfixe « AAAA-MM-JJ ». Un document à prouver nommé ainsi, sans mois lisible dans ses mots, prend donc le mois de sa date de fichier, souvent le mois d'après. La ligne de ce mois-là pourrait alors recevoir « document du mois à prouver » au lieu de « aucun document ». Aucun cas de la fiche n'est concerné : C2, C19 et les noms cités ont un mois en mots ou en MMAA. La raison reste prudente et ne fait aucun lien. Au lot suivant : ne plus prendre le préfixe d'un nom daté « AAAA-MM-JJ » comme mois.

## Tests lancés (worktree sur 530fc88c)
- tests/fci-32-frais-1.test.js et tests/frais-motif.test.js : 34/34.
- Les 19 fichiers de test du diff base..relu : 338/338, le nouveau test compris.
- Les 70 fichiers qui importent frais-entite, banque-entite, ca3-entite, _compta_faits_documents ou classement-entites : 954/960. Les 6 échecs (51e deux fois, référence, compte mixte, greffe, 51t) sont ceux de la base, déjà relevés par la 1re relecture : il manque des réglages privés dans le bac à sable. Aucun nouvel échec.

## Conclusion
Les deux conditions de la 1re relecture sont remplies :
- les deux assertions sont remises ;
- le mois du premier trajet d'un relevé de km à prouver n'est plus jamais pris. Le test inventé le prouve : il échoue avant la correction et passe après.

Le lot ne fait aucun lien au centime à tort ni aucun 2e calcul. Il ne change aucun montant de TVA et ne contient aucune valeur réelle. Verdict pro.

Les points « lus = 3 / 1 » et la lecture des trois notes restent à « fait »: false jusqu'au contrôle en ligne, comme le prévoit la fiche.
