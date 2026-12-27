Verdict : pro

Lot d6-ouverture-havre-2 — relecture indépendante (relecteur neuf : n'a écrit ni le code, ni la fiche, ni les essais).
base = 256089fbf8136bc415c1013f908afcb43adab516
relu = a30758c08fe213445b8ea930efa89fb62706dae0
Relu : `git diff base..relu` en entier (11 fichiers ; code : compta/preuves/journal-gerants-ouverture.js, versions dans compta/preuves/journal-gerants.js et api/_compta_journal_lmnp.js ; 6 essais).
Essais lancés : `TZ=Europe/Paris node --test tests/d6-ouverture-havre-1.test.js tests/compta-lotA77lh.test.js tests/compta-lot51e.test.js` → 43 réussis, 0 échec.

## Jugement d'expert-comptable
- Le montant ne change pas : toujours le « Solde précédent » lu (fait du compte rendu de janvier), contrôlé, et le versement relié au centime à une seule ligne de banque (compta/preuves/journal-gerants-ouverture.js:35, inchangé et placé avant la nouvelle condition). Seule la précision de la pièce change : le compte rendu lui-même (document connu) au lieu de sa page et ligne. C'est une pièce justificative valable et c'est déjà la pièce des autres lignes des gérants (compta/preuves/journal-gerants.js:218 et :314, même placeDuFait). La parenthèse « (page et ligne) » de la règle lmnp-gerant-ouverture-passage est descriptive, pas une condition : pas de changement de méthode.
- Document inconnu (place → null, doc vide ou absent) = aucune écriture (journal-gerants-ouverture.js:39), raison dite. Jamais d'écriture sans pièce. Aucun chiffre faux possible.

## Jugement de développeur
- Condition `typeof ref.doc === 'string' && ref.doc` correcte ; piece_ref recopiée telle quelle ; statut « prouve » conservé.
- Versions : journal-gerants-12 → 13, journal-lmnp-base-42 → 43 ; journal-lmnp-22 non touchée ; toutes les assertions de version suivies (compta-lotA77g1, compta-lotA77n, lmnp-attente-en-face-1, ouverture-source-branche).
- Aucune donnée réelle : montants et empreintes inventés (tests/d6-ouverture-havre-1.test.js:18 « inventé »).

## Points
- FAIBLE — compta/preuves/journal-gerants-ouverture.js:35 avant :39 : si le document est absent de la base, la raison dite est « versement du solde précédent non relié à la banque » et non « document du solde précédent inconnu ». Sans risque comptable (rien n'est écrit dans les deux cas) ; seul le diagnostic montré est moins précis. À noter fait:false dans la fin, comme prévu.
- FAIBLE — tests/d6-ouverture-havre-1.test.js:55 : la fiche annonçait l'aide « avant » par filtre sur la source de l'écriture d'ouverture ; elle est faite en rendant l'exploitant illisible (ouverture refusée). Équivalent pour ce qu'elle prouve (l'attendu sans l'ouverture) : le gérant des essais n'a pas de récapitulatif, donc l'exploitant n'est lu ailleurs que par l'ouverture (journal-gerants.js:327 non atteint). L'essai prouve toujours que l'ouverture ajoute exactement le solde précédent (:65) et que chaque refus garde l'attendu d'avant (:87, :94, :111).
- FAIBLE — tests/compta-lotA77lh.test.js:32 : la fiche disait « si le versement de janvier est relié… sinon la cause comme avant » ; l'essai affirme sans condition une écriture d'ouverture et l'absence de la cause. Plus strict, juste pour ce jeu fixe ; l'essai garde sa preuve d'origine (toutes les pièces au niveau du document, page null, ligne :33).
- Essais modifiés de tests/d6-ouverture-havre-1.test.js:159-164 : les trois cas « document inconnu » (null, doc vide, doc absent) refusés ; les deux cas « document connu sans page ou sans ligne » écrits, prouvés, piece_ref recopiée. Rien de GRAVE ni MOYEN.
