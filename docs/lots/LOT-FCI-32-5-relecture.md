Verdict : pro

Troisième relecture indépendante du lot FCI-32-5 (code), 28/12/2026.
Relecteur : agent neuf. Il n'a écrit ni le lot, ni la fiche, ni ses avis, ni les deux premières relectures. Lecture seule : rien n'a été commité ni modifié dans /tmp/l325.
Base : 16a252a5a2da9c2da329507c24db2768cd7a79c0
Relu : ffe68870a29e1df59da0fa5f52f10b6119d5d3ac
Lu : CLAUDE.md (consigne 24, lot 15a), la 2e relecture (/tmp/l325-relecture2.md), `git diff 5d0d3acc..ffe68870`, et en contre-lecture rapide `git diff base..relu` : compta/faits/ventes-entite.js (étape C, soldesClientsN1), api/_compta_faits_documents.js (ventesEtapeC, raisonsLien, noterSansDate, achatsControles), api/_compta_faits_releves.js (ventesC, lecture du FEC N-1).

## 1. Le diff 5d0d3acc..ffe68870
Un seul fichier : tests/fci-32-5.test.js, 2 lignes ajoutées et 1 retirée.
La ligne 420 finit maintenant par « // inventé ». Le texte « 2e version sans date certaine ; 904 hors ordre » passe en commentaire sur la ligne 421.
Rien d'autre ne change : ni code, ni montant, ni attendu de test. Le GRAVE 1 de la 2e relecture est corrigé.

## 2. Ce qui a tourné (sur ffe68870)
- `node --test tests/fci-32-5.test.js` : 39 tests, 39 verts, 0 échec.
- `node scripts/controle-lot.mjs` : 6 commits de code, 0 fiche, **1 erreur** : « code changé (6 commit(s)) sans docs/lots/LOT-<n>.json ». C'est l'erreur attendue avant le commit de la fiche de fin. Plus aucune erreur « montant décimal ajouté en clair ».
- `npm test` complet (lancé en arrière-plan, attendu jusqu'à la fin, environ 11 min 30) : 11 491 tests, 11 239 verts, **0 échec**, 252 sautés (vraies données absentes de ce poste, lancées en recette), code de sortie 0. Les scripts qui suivent (relances, rangement de nuit, zip, pointage…) disent tous OK. Les lignes « heap out of memory » du journal sont la sortie d'un test qui passe (programme à part testé exprès), pas un échec.

## 3. Contre-lecture du fond (base..relu)
- **Étape B** : le diff n'en change aucune ligne. Il ajoute seulement l'appel à l'étape C après B (ventes-entite.js:168). Le MOYEN 1 de la 2e relecture est donc bien hérité de la base (lot FCI-31d-2) : ce lot ne crée pas ce lien.
- **Étape C** (ventes-entite.js:176-213) : elle ne relie que si toutes ces conditions tiennent :
  - un seul client lu sur le libellé ;
  - une seule facture non touchée de ce client à ce TTC ;
  - aucune facture touchée par A ou B avec un reste dû égal ;
  - l'étape B n'a pas refusé la ligne pour « candidats » ;
  - un seul encaissement libre de ce client à ce montant, toutes années comprises ;
  - aucune raison bloquante, sauf « n° en double » avec un autre client ;
  - la facture est datée au plus tard le jour de l'encaissement ;
  - un seul compte auxiliaire N-1 a ce nom, avec un solde de 0.
  Le jeu des factures incomplet ou une facture sans TTC ou sans client lu bloque toute l'étape C. Les liens C sont posés après la boucle : ils sont indépendants de l'ordre des lignes.
- **ventesEtapeC** (_compta_faits_documents.js) : elle compte toutes les factures (sans n° et bloquées comprises, copies écartées) et les mêmes raisons que ventesControlees (raisonsLien, noterSansDate, marquerSansDate). Ce qui manque au jeu remonte dans `manque`. Aucun fichier n'est relu.
- **FEC N-1** : la lecture passe par faitsDuDoc avec un plafond de 200 000. Si le plafond est atteint, la tranche lève une erreur (_faits.js:155) : rien n'est coupé en silence. Un montant illisible ou une ligne 411 sans aux_num donne `lu: false`, donc aucun lien. Aucun 0 n'est créé.
- **Aucun lien faux créé par ce lot** sur les cas lus. Le seul lien discutable est celui du MOYEN 2 (noms voisins). Il est conforme à la définition « client imprimé » de la fiche et suppose en plus un compte auxiliaire N-1 unique, au même nom, soldé. Ce n'est pas un lien prouvé faux : je le garde MOYEN.

## GRAVE (0)
Aucun. Le GRAVE 1 de la 2e relecture (marque « // inventé » de la ligne 420) est corrigé et vérifié par controle-lot.

## MOYEN (2, repris de la 2e relecture)
1. **MOYEN 1 (hérité de la base, hors diff)** : compta/faits/ventes-entite.js:147-162, étape B. Elle relie au reste dû d'une facture touchée par A sans voir une facture non touchée du même client au même TTC (sonde S1 de la 2e relecture). Le comportement est identique à la base 16a252a5 et le lot n'y touche pas : ce n'est pas un GRAVE pour ce lot. Il va pourtant contre « uniques des deux côtés ». À corriger dans un lot suivant : l'étape B refuse le lien quand une facture non touchée du client a ce TTC (liste déjà dans `etapeC.factures`).
2. **MOYEN 2 (créé par ce lot, étape C)** : compta/faits/ventes-entite.js:190-192. Le client est reconnu par égalité exacte des mots. Avec « Client Alpha » (901) et « Client Alpha SAS » (905) au même TTC, le libellé « Virement Client Alpha » relie 901 (sonde S2). Ce n'est pas un GRAVE :
   - c'est la définition de la fiche ;
   - un libellé qui contient les deux noms ne relie rien ;
   - le lien demande en plus un compte auxiliaire N-1 unique au nom exact, soldé.
   À durcir dans un lot suivant : compter comme concurrente toute facture au même TTC dont les mots du client contiennent `cl` ou y sont contenus.

## FAIBLE (4 : 3 repris de la 2e relecture, 1 nouveau)
1. **compta/faits/banque-entite.js:293** (repris) : le texte `regle` du jeu classement ne décrit ni l'étape C ni le jugement tiers par tiers des noms à voir. Seul le commentaire de VERSION_BANQUE_ENTITE les cite.
2. **compta/faits/ventes-entite.js:89** (repris) : le solde N-1 ne lit que les comptes 411. Une pièce ouverte au 416 ou au 4191 sur le même auxiliaire n'est pas vue. Ce cas est rare.
3. **docs/lancements/LOT-FCI-32-5.json:179** (repris) : l'identifiant du projet de base de données est cité dans l'avis. Il figure déjà ailleurs dans le dépôt, et la fiche est figée. À éviter dans les prochaines fiches.
4. **api/_compta_faits_releves.js:174** (nouveau) : un FEC N-1 de plus de 200 000 faits ferait échouer tout le rangement du classement (erreur levée), au lieu de donner seulement « pièces de l'exercice précédent non lues » pour l'étape C. Aucun chiffre faux, seulement un blocage trop large. Ce cas est très peu probable.

## Conclusion
Le seul changement depuis la 2e relecture est le commentaire de la ligne 420, qui corrige son GRAVE de forme. npm test est à 0 échec sur 11 491 tests. controle-lot ne garde que l'erreur attendue de fiche de fin absente. Sur le fond, ce lot ne crée aucun lien faux prouvé.
Verdict : pro, avec 0 GRAVE. Les MOYEN 1 et 2 vont dans un lot suivant.
