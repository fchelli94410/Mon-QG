Verdict : pro

Lot lmnp-date-piece-1 (étape 77 c6 : date de pièce distincte de la date d'écriture, forme du FEC LMNP).
Base : d0e89ca35f1082085e9bddd92817fe798ce6dc6d
Relu : 914df3aff35085c025c292f85d892bff6c30a6a4

Relecture indépendante en lecture seule, agent a5917d455f88ff7e7 (n'a pas écrit le code). Avant le code : règle jugée « pro »
par un expert-comptable indépendant (agent a38209095b5dc5338, BOI-CF-IOR-60-40-20 § 190, PCG art. 1032-1 et 1032-2) et fiche jugée
« pro » par un relecteur neuf (agent a362f439f0f35f565), ses cinq remarques moyennes reportées dans la fiche avant le code.

Vérifié : les 21 cas et les pannes ont chacun une assertion (11 tests verts) ; les 21 résultats des essais sont exacts ; cinq mutations
du code font échouer les tests (passage hors PS, 30 février, date conventionnelle avant la date lue, début vide, faux amis) ; chemin
des sociétés identique (tests/compta-fec-forme.test.js inchangé et vert, config sans liste, pieceDate null partout) ; diff vide pour
les dix fichiers listés ; liste fermée sans recoupement avec les sources des plateformes, gérants, conciergerie, autre profil, carte ;
date rangée prise seulement si vraie date du calendrier ; versions forme-fec-2 et journal-fin-annee-3, journal et forme recalculés ;
import de journal-prets.js sans cycle, tests/vercel-embarque.test.js vert.

GRAVE : aucun. MOYEN : aucun.
FAIBLE : 1. la fiche annonçait un changement d'assertion du test lmnp-fec-controle (cas 1) : aucune assertion existante n'a changé
(source « s » hors liste). 2. cfgFormeLmnp sans année ne reconnaît aucune dotation (prudent : erreur, jamais une date). 3. une extourne
reprendrait la date de pièce de la dette 401 (non branchée aujourd'hui) : à voir au lot lmnp-date-piece-2. 4. cas 18 prouvé sur
données inventées ; preuve réelle après la mise en ligne (clé base-fec-forme:lmnp:2025). 5. cas 15 : l'égalité complète est prouvée
par le test compta-fec-forme inchangé.
