Verdict : pro

# Relecture finale indépendante : LOT-FCI-78-ca3od-2 (OD de CA3 trimestrielles), 29/12/2026

- base : 4e333dff44a7e8908817b2b8eb3dd01038b30aa8
- relu : 74ffa29c8d14c6f639c253accf47164150f0cd8c
- fiche 3b8ea8b0 (commitée seule, 1 fichier) ; 1er code 3beca3b8 (relu « non ») ; correction cba87ba707cd129708c037c2ab243106749f8252 ; essais 74ffa29c (docs/essais seulement, 2 lignes changées)

Relecteur : agent développeur senior et expert-comptable, neuf sur ce lot. Il n'a écrit ni le lot, ni sa fiche, ni l'avis avant code, ni la 1re relecture. Travail en lecture seule dans un worktree détaché /tmp/rel78, retiré à la fin. Tout base..74ffa29c a été relu (27 fichiers), pas seulement la correction.

Lu : CLAUDE.md, skill fabrication-appli, docs/PLAN-RECONSTRUCTION.md (93 lignes, règles 11, 14 et 15 et l'étape FCI), docs/lancements/LOT-FCI-78-ca3od-2.json, docs/essais/LOT-FCI-78-ca3od-2.json, fci/LOT-FCI-78-ca3od-2-avis-avant-code.md, fci/lot-78-ca3od-2-essai-reel.md, fci/LOT-FCI-78-ca3od-2-relecture.md, compta/faits/od-ca3.js en entier, le branchement dans journal-entite.js et api/_compta_journal_entite.js, forme-fec.js, et le statut des cases dans ca3-entite.js.

## Commandes (TZ=Europe/Paris)

- `node scripts/reglages-prives.mjs --essais` : réglages inventés posés (git status propre ensuite).
- `node scripts/controle-lot.mjs --fiche docs/lancements/LOT-FCI-78-ca3od-2.json` : « Fiche de lancement complète ».
- Tests du lot et tests touchés : fci-78-ca3od, causes-prets-1, chelsy-*, fci-34-*, fci-78-*, forme-journaux, grand-livre-entite-1, forme-fec*, fci-b3-348. Résultat : 910 tests, 907 réussis, **0 échec**, 3 sautés (clé des vraies données absente du poste).
- Tous les tests, `node --test tests/*.test.js` sur 74ffa29c : 12 564 tests, 12 311 réussis, **0 échec**, 253 sautés.
- Mutations en mémoire, fichiers remis à l'identique après chacune :
  - bornes du trimestre sans date de début : 1 échec (attrapée) ;
  - à-nouveaux inclus dans la garde : 0 échec (voir FAIBLE 1) ;
  - comptes comparés par préfixe et non par numéro exact : 0 échec (voir FAIBLE 2) ;
  - 2e construction du journal sans les autres OD : 0 échec (voir MOYEN 1).

## Points demandés

1. **GRAVE de la 1re relecture : levé.** Dans l'état final du dépôt (diff base..74ffa29c, fiche de lancement comprise), aucune des valeurs réelles de l'essai n'apparaît.
   - Dates cherchées : les 3 dates de prélèvement.
   - Montants cherchés : collectée et déductible des T2 à T4, écarts de paiement, soldes des 3 comptes de TVA, total des débits, montants de la liasse, TVA des frais du T4.
   - Clés cherchées : celles des jeux et du projet.
   - Les seules correspondances sont sans rapport avec l'essai : une valeur dans tests/chelsy-notaire-v5.test.js:165, ligne existante dont seule la version change ; une valeur dans config/journal-entites.json, qui est un numéro de compte d'affectation déjà présent.
   - Le test utilise maintenant d'autres dates et un autre montant (tests/fci-78-ca3od.test.js:168-169, :192, :208, :338-339).
   - Le texte des essais ne donne que des nombres de lignes ou de cases (227, 6, 360, 5, 4), aucun montant ni aucune date.
   - Reste hors code : le commit 3beca3b8, déjà poussé sur le dépôt public, garde ces valeurs dans l'historique. On ne peut pas les retirer sans réécrire l'historique, ce qui est interdit (jamais de rebasage). C'est au coordinateur de décider s'il faut le dire à Franck.
2. **Garde, frais bancaires, pas de 2e calcul, rien de prouvé à tort : juste.**
   - Une OD n'entre au journal que par `g.od` (journal-entite.js:551), et `g.od` n'est rempli que si `egal` (od-ca3.js:130-133).
   - `egal` compare au centime la collectée (crédits − débits) et la déductible (débits − crédits) du journal construit sans OD de CA3 aux cases du jeu. Les comptes sont des numéros exacts, les bornes sont `du`/`au` du jeu, les à-nouveaux sont exclus.
   - Le compte déductible n'est crédité que du montant déjà débité dans le trimestre : il ne devient jamais créditeur (OD-7, propriété sur une grille). Les frais bancaires toutes taxes comprises ne sont jamais déduits une 2e fois (OD-1, OD-3). Le test des pannes retire la garde ou la réduit à « ≤ » et fait rougir OD-3.
   - Aucun calcul de TVA : `mouvement` additionne des lignes déjà écrites, et controleCa3 lit un solde et la nette due du T4.
   - Paiements : relierPaiementsCa3 (od-ca3.js:153-163) ajoute une raison seulement. Statut et montant restent inchangés, et le rattachement est celui du jeu, jamais par le montant.
   - Cases : la jambe de déductible n'est jamais « prouvée » (ca3-entite.js:303 la ramène à « à comparer »), donc l'OD n'est jamais « prouve » dans son ensemble. Voir FAIBLE 3 pour la jambe de collectée.
3. **Ajouts F1, F2, F3 et F5 : justes.**
   - F1 : VERSION_FORME_FEC passe à forme-fec-9 (forme-fec.js:21), dans le même commit que le cas « piece-introuvable » (:22) et son entrée dans `dejaDits.obligatoires` (:227). Aucun autre code ni test ne dépend de forme-fec-8 (grep). Le changement est cohérent avec la version.
   - F2 : les essais nomment les +6 « journal-sans-libelle » et +6 « compte-sans-libelle ». Contrôlé sur l'essai réel : 89→95 et 504→510.
   - F3 : les 3 pannes de la fiche sont recopiées dans `essai_reel`, chacune avec son test (OD-13, OD-21, OD-4, OD-6).
   - F5 : OD-7 relie le statut « écrite » à l'OD présente au journal et à `controles.refusees` vide (tests:161-163).
4. **Liasse avant/après : mesurée et bien décrite.**
   - Jeu en base (ca3-entite-7) : 0 case changée sur 360.
   - Version forcée à ca3-entite-9 : 5 cases du 2033-A changées (072, 169, 172, 176, 180). Les statuts restent « à prouver » avant comme après. Le 2033-B n'a aucune ligne changée.
   - Recalcul fait sur l'essai : la baisse de 072, 169 et 172 vaut, au centime, le solde de TVA collectée liquidé. Cette baisse est égale à la somme du solde de TVA déductible soldé et de la nette due créditée. 176 et 180 ne changent que par leur liste de comptes.
   - Le texte des essais le dit sans aucun montant.
5. **Cas, pannes, M1 à M4 : couverts.**
   - Les 15 cas des essais sont identiques mot pour mot aux 15 `cas_reels` de la fiche (comparaison programmée), tous « conforme ».
   - M1 est recopié dans `depend_de` et `preuve_de_fin` (7). M2 donne les 3 cas 13 à 15. M3 est recopié dans `preuve_de_fin` (2) et dans `risques`, avec le test OD-pannes. M4 est constaté au lancement.
   - Le PLAN est respecté : la ligne d'avancement est écrite (règle 15), aucun montant n'est dans le dépôt (règle 11), la TVA du jeu n'est jamais recalculée.

## GRAVE

Aucun.

## MOYEN

**M1 — tests/fci-78-ca3od.test.js:292-302 (OD-18) ne prouve pas « journal identique hors OD de CA3 » quand le journal a d'autres OD.**
- Les journaux des tests n'ont aucune autre OD.
- Mutation essayée : remplacer `od: [...od, ...g.od]` par `od: [...g.od]` (compta/faits/journal-entite.js:551). Les 24 tests du lot restent verts. Or cette panne ferait perdre toutes les autres OD (encaissements de TVA, inventaire, impôt, don) dès qu'une OD de CA3 est écrite.
- Le code actuel est juste, et l'essai réel le montre : écritures hors CA3 identiques à la base. Mais `npm test` n'arrêterait pas une régression.
- Correction (lot suivant ou élargissement) : dans OD-18, ajouter au moins une autre OD au journal, par exemple un encaissement relié qui donne une OD tva-enc, ou une OD d'inventaire.

## FAIBLE

1. **OD-12 (tests:218-229) ne prouve pas l'exclusion des à-nouveaux.**
   - L'à-nouveau tombe au T1, qui est refusé comme « trimestre à 0 » avant la garde.
   - Mutation essayée : retirer `x.origine !== 'ouverture'` (od-ca3.js:115). Le test reste vert.
   - L'erreur irait dans le sens sûr : elle empêcherait une OD et n'en créerait jamais une. Mais le cas 9 est dit « conforme » sans cette preuve.
   - Correction : jeu avec un T1 non nul et un à-nouveau de la collectée, puis vérifier que l'OD du T1 est écrite.
2. **Aucun test ne prouve que les comptes sont comparés par numéro exact (od-ca3.js:116).**
   - La mutation « préfixe à 4 chiffres » reste verte.
   - Un autre sous-compte de 4456 ou 4457 pourrait alors faire écrire une OD qui rend le compte déductible du réglage créditeur.
   - Correction : un test avec un mouvement sur un sous-compte voisin.
3. **Jambe de collectée « prouve » possible alors que la CA3 déposée est introuvable (od-ca3.js:72, :99).**
   - La case collectée peut être « prouvee » dans ca3-entite-9 (ca3-entite.js:200-205).
   - C'est conforme à « jamais meilleur que sa case ». L'OD reste « à prouver », car la déductible ne l'est jamais. Tout est « à prouver » sur 2025.
   - Point déjà relevé par la 1re relecture (FAIBLE 4) : à surveiller.
4. **Statut « OD de CA3 écrite » posé avant la 2e construction (od-ca3.js:131-134, journal-entite.js:551-552).**
   - Il n'est relié au journal que par un test (OD-7), pas par le code.
   - Il ne peut pas mentir aujourd'hui : l'OD est équilibrée par od-ca3.js:67 et datée dans l'exercice.
5. **Aucun test dédié pour l'entrée de `dejaDits` (forme-fec.js:227).**
   - Il manque un FEC dont la seule faute est « date-piece-piece-introuvable », pour vérifier qu'il n'apparaît pas de « fec-obligatoires ».
6. **FEC de contrôle : les 6 jambes d'OD ajoutent 6 « journal-sans-libelle » et 6 « compte-sans-libelle ».**
   - C'est mesuré et dit dans les essais. Le FEC était déjà « forme-en-erreur ».
   - À traiter avec les libellés du journal OD et des comptes 4455, 4456 et 4457.
7. **Essai réel hors dépôt (fci/lot-78-ca3od-2-essai-reel.md, section liasse) : sortie difficile à lire.**
   - Le détail de chaque comparaison est imprimé avant son titre « == liasse, A/B ». Le bloc qui suit le titre A appartient en fait à B.
   - Le paragraphe « Lecture » le dit correctement.

## Ce qui est bon

- Le module est séparé, pur et sans réseau. Le branchement est petit : journal-entite.js:547-552 et :599, plus le chargeur tvaDuJournal.
- La garde est stricte, sans tolérance. Chaque panne mène à « aucune OD », jamais à un faux 0.
- L'à-nouveau de la collectée n'est jamais liquidé. Le crédit de TVA reste en attente.
- Le contrôle (d′) est lu sans écriture d'ajustement.
- CHELSY et la location meublée donnent un journal identique à l'octet (OD-17, empreinte prise sur la base).
- Les 12 empreintes FIGE ne changent que par la version (contre-épreuve de la 1re relecture).
- Tous les tests passent : 0 échec.

Note de copie (auteur du lot, 29/12/2026) : rapport recopié du dossier du projet (refaire-zero/fci/LOT-FCI-78-ca3od-2-relecture-finale.md), verdict et SHA inchangés ; les valeurs réelles de la société citées par le relecteur (montants, dates, clés de jeux) sont remplacées par « [valeur réelle retirée] », pour qu'aucune n'entre dans le dépôt public (règle 11 du plan, ordre du fil Sécurité). Original intact hors dépôt.
