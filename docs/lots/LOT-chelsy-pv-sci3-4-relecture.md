Verdict : pro

Lot chelsy-pv-sci3-4 (Mon QG), relecture indépendante du code, 29/12/2026. Le relecteur n'a écrit ni la fiche, ni le code, ni les essais.

- base : 86ce5e62e9b01bb1bb06c751a5ed4ebedddc85ff (commit de la fiche seule)
- relu : a0fec3f214156201d2f94d10d05604a8e12cd4af (dernier commit relu : essais du lot, après les commits de tests, de code, de config et de réglages)

## Ce qui a été relu et vérifié

- git diff base..relu en entier : compta/faits/od-fin.js (unPvListe, lirePvSci sortie de preuvePvSci, DECISION_PERTE, segmentPerteLue, motifPerteLue, aFournirSci, quotesPartsLues), compta/faits/journal-entite.js (perte_lue recopié au statut, motifPerte dans comparer), compta/faits/journal.js (journal-7), config/journal-entites.json (sci-3 : statuts lus faux avec la recherche, un PV listé sous l'exercice N-1 avec empreinte, page, date vue, source et réserve), tests, essais, ligne d'avancement. Aucun fichier d'écran, d'api ni de public : le lot ne touche aucun écran (node scripts/tests-ecran.mjs lancé, trop long, arrêté ; sans objet ici).
- Ordre des contrôles de preuvePvSci gardé : un seul PV listé, statuts, puis le fait (lirePvSci : fait, texte vérifié, AG dans N, signature vue, SIREN, exercice, approbation et attribution, résultat, parts, quote-part), puis refus de la perte, puis FEC N-1. Aucun contrôle retiré ni réordonné.
- Aucune valeur déduite : perte_lue et le motif prennent la quote-part imprimée du fait, déjà contrôlée égale au centime à quotePartSci (fonction source unique) ; le motif compare des soldes déjà calculés par comparer ; aucun calcul parts fois perte. Un seul texte de motif (motifPerteLue).
- Aucun statut, montant ni écriture changé : cause, egal, statut et compteurs de comparer inchangés, seul un champ motif s'ajoute.
- Contrôle propre du relecteur, code de base et code relu extraits par git archive et exécutés sur les mêmes entrées inventées : cent soixante cas (aucun PV, config pv vide, liste vide, un PV, deux PV ; statuts absents, recherche écrite, recherche vide, statuts lus ; perte et bénéfice ; fait présent ou absent ; FEC N-1 vide ou non). Hors un seul PV listé : zéro différence, raison entière à l'octet et objet entier identiques. Un seul PV en bénéfice : zéro différence. Différences seulement avec un seul PV listé en perte (seize cas, permis par la règle unique) ; aucun segment écrit deux fois dans aucun cas ; aucune écriture ni statut changé ; état au compteur de l'étape 38 identique dans ces seize cas (déjà bloquante en base).
- Empreintes FIGE de tests/causes-prets-1.test.js : les douze jeux, moteur remis à journal-6, redonnent les douze empreintes d'avant.
- bash tests/syntaxe.sh : OK. TZ=Europe/Paris node --test tests/chelsy-pv-sci3.test.js : seize tests, zéro échec.
- npm test complet sur le relu (journal lu) : douze mille cent trente-cinq tests, onze mille huit cent quatre-vingt-un réussis, zéro échec, deux cent cinquante-quatre sautés, tous antérieurs au lot (vraies données absentes de ce poste) ; aucun test du lot sauté.
- Contrôle des valeurs des lignes ajoutées : seul le numéro de pourvoi déjà en config ressort. Valeurs réelles seulement dans config/.
- Avis avant code M1 à M4 tenus : état des statuts lu en config dans le motif ; deux faits pour deux empreintes testés ; expression de HEAD gardée pour la lecture à deux ; segment des statuts introuvables soumis à la règle unique.

## Constats

GRAVE : aucun.

MOYEN 1 (à dire à Franck) : la case de liasse de sci-3 passe d'« en attente » à « bloquante » pour la seule décision sur la règle de quote-part de perte : hausse des bloquantes attendue et nommée au contrôle en ligne.

MOYEN 2 (à dire à Franck) : deux contradictions du PV, recopiées dans la réserve de config : perte dite « portée au crédit » des comptes courants ; compte courant dit rémunéré pour l'exercice puis non rémunéré. Le sens est lu par le signe imprimé, jamais par le libellé.

MOYEN 3 : date des signatures électroniques non vérifiée (certificat non trouvé), dit dans la source du PV listé ; la signature est vue à l'image seulement.

MOYEN 4 : un seul PV listé, statuts lus, perte, fait absent : la raison gagne aussi le segment de décision de perte ; permis par la règle unique, état au compteur inchangé (déjà bloquante).

MINEUR : préfixe « PV de l'AG de la SCI » répété dans deux segments quand les statuts et le fait manquent (texte antérieur repris) ; motif posé en donnée, sans écran.
