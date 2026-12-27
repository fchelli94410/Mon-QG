Verdict : pro

Lot liasse-apres-taxe-1 — relecture indépendante (relecteur neuf, n'a écrit ni le code ni la fiche), lecture seule.

- base : 10f1b2c976e36abc2e9a9f896fe4841619b58f48
- relu : cf05afbbe3def840708c2050160424cb3b441b06

Relu : `git diff base..relu` (compta/preuves/fin-lmnp.js, tests/compta-lot-liasse-apres-taxe-1.test.js, tests/compta-lot-d7-abritel-rapports-2.test.js, fiche de lancement, essais). Le code ne change que compta/preuves/fin-lmnp.js.

Essais lancés : `node --test tests/compta-lot-liasse-apres-taxe-1.test.js tests/compta-lot-d7-abritel-rapports-2.test.js` : 33/33 verts ; `node --test tests/compta-lotA77d.test.js` (non touché) : 64/64 verts.

## Ce qui est juste
- compta/preuves/fin-lmnp.js:116-125 : `empreinteRapportsAbritel` et `piecesPaiements` partagés par le calcul (rapportsAbritelDe, l. 133) et la lecture (signatureFinLmnp, l. 179) : même fonction des deux côtés, aucune lecture en plus, aucun calcul changé (les pièces et leurs faits passés au calcul sont les mêmes qu'avant). Jeu absent = null, illisible = « illisible », panne = « non-lu » (l. 231) : distincts et stables.
- L'empreinte porte sur les champs rangés des pièces (doc, bien, version, illisible) ; les faits sont lus par `p.doc` (clé de document immuable), donc un même ensemble de pièces donne les mêmes faits : la liasse jugée « à jour » l'est vraiment pour ce que la fin d'année lit. Le jeu entier « taxe-tva » ne sert à rien d'autre dans fin-lmnp.js.
- Changement de clé (`taxe_tva_jeu` → `rapports_abritel`, l. 113) : périme une fois les fin_lmnp rangés ; les deux seuls appelants de journallmnp (compta/preuves/classement.mjs:173, compta/preuves/classement-base.mjs:24) passent après basebanque / recalculbase réussis, qui rangent la liasse de nouveau au même passage.
- Aucune donnée réelle : essais sur données inventées (ZORGLUB, b-sud, an 2031, sha factices) ; fiche et essais sans montant, nom ni compte réel.

## Garde B retirée : jugement
Le retrait ne met pas de chiffre faux en ligne. Sans la garde, liasse périmée = comportement d'avant le lot : api/_compta_journal_lmnp.js:190-191 › finAnnee rend `od: null` (jamais une liste vide) avec le code « liasse-perimee », et la raison « ecritures-de-fin-d-annee-non-fournies » est dite ; le journal reste un brouillon qui dit qu'il lui manque la fin d'année ; un journal figé n'est pas réécrit (journal-fige-refuse). Le lot réduit fortement la fréquence du cas (jeu refait sans nouveau rapport Abritel) et n'en crée aucun nouveau. C'est l'état d'avant, pas une régression.

## Points
- MOYEN — compta/preuves/journal-message.js:48-55 (non touché, d'avant le lot) : un journal rangé sans fin d'année pour cause de liasse périmée reste `ok: true`, donc passage VERT au robot (raisons dites, mais pas d'ÉCART). Les cas 2, 5, 10 et 11 de la fiche (« jamais un journal sans fin d'année ») ne sont pas tenus ; ils sont bien marqués `conforme: false` avec raison dans docs/essais/LOT-liasse-apres-taxe-1.json. À reprendre dans un lot suivant avec sa fiche (garde B, en ajustant les 5 essais de tests/compta-lotA77d.test.js). Le champ `fin` de docs/lots/LOT-liasse-apres-taxe-1.json doit dire ces points `fait: false` avec la raison.
- FAIBLE — tests/compta-lot-liasse-apres-taxe-1.test.js:93 : l'essai « cas 13 » annonce « fin_lmnp rangé avec l'ancienne clé : signature différente » mais ne range aucun fin_lmnp à l'ancienne clé ; il vérifie seulement que `taxe_tva_jeu` n'est plus dans le code. Preuve indirecte (la clé renommée change forcément l'empreinte canonique) ; intitulé trompeur.
- FAIBLE — tests/compta-lot-liasse-apres-taxe-1.test.js:1-3 et cas 2/5 : ces essais figent le comportement d'origine « journal rangé sans fin d'année » ; le lot qui ajoutera la garde B devra les changer (à nommer dans sa fiche).
- FAIBLE — compta/preuves/fin-lmnp.js:50 : commentaire historique du lot d7 cite encore `taxe_tva_jeu` (correct pour l'histoire, le commentaire du lot l. 51-53 dit le remplacement).

Aucun GRAVE.
