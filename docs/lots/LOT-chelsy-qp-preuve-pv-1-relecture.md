Verdict : pro

Relecteur : relecteur indépendant code preuve-pv 28/12/2026 (pas l'auteur).
Lot : chelsy-qp-preuve-pv-1.
base : b6960278b16bf073705d566dd7a93bce92300698
relu : 4e21d907c0734ecd2dcd078075ae71f6a4f5852e
Code relu (champ code des essais) : ca84789f494baf3feeab8569902c67ff8b982429

GRAVE : 0.

Points vérifiés
- od-fin.js : segmentPreuvePv est la seule construction du texte ; preuvePvSci l'appelle avec les mêmes arguments qu'avant (gabarit identique caractère pour caractère) : raisons, statuts et montants des écritures QP inchangés ; tests chelsy-qp-ag et grand-livre-entite-1 non modifiés et verts.
- lirePreuvePv : préfixe et fin exacts (startsWith/endsWith sur les morceaux du gabarit lui-même), toutes les décompositions date + deux sources énumérées, refus si plus d'une, dateIsoStricte (aller-retour AAAA-MM-JJ, refuse 02-30 et 04-31), sources non vides, sans blanc autour, 300 caractères au plus, parenthèses et guillemets équilibrés à profondeur jamais négative, reconstruction par segmentPreuvePv égale au segment. Aucune regex, aucun « contient ».
- liasse-etape38.js : RECONNAISSEURS figé (Object.freeze), une seule entrée ; contexte reconnu à clés fermées (id, reconnaisseur, papiers, source), nom inconnu ou hérité (toString) = erreur, reconnaisseur en double = erreur, papiers permis non vides et connus ; mêlé à textes, forme ou motif = erreur ; C-ALTERNATIVE (forme seule) toujours accepté et appliqué (test pv-11).
- Une fois par raison : le second segment reconnu retombe dans le chemin normal et finit bloquant et hors liste (test pv-6, segments différents puis identiques).
- Règle du contexte lié sans papier permis direct sur la même raison = bloquant : inchangée et couvre le nouveau contexte (pv-8). Règle du pire du compte inchangée (pv-1b). Cases juste, ecart, illisible inchangées (pv-9). Rien de « juste » ni « prouvé » en plus.
- Versions : liasse-attente-6 et liasse-entite-39 ; les 11 fichiers de test touchés ne changent que la chaîne de version, sauf c2c-qp.
- c2c-qp passé de bloquante à en attente : c'est l'effet demandé par la fiche (demande et preuve de fin), pas un affaiblissement ; le contrôle « contexte sans papier = bloquant » du même test est gardé, et les pièges sont repris en plus fort dans tests/chelsy-qp-preuve-pv.test.js. Aucun test retiré.
- Essais : chaque cas et chaque panne présents, jeux inventés, champ code = ca84789f494baf3feeab8569902c67ff8b982429 ; cas « journal figé » marqué conforme:false avec raison (fonction pure, renvoyé au contrôle en ligne) : honnête.
- Tests ciblés lancés : 15 fichiers du lot et voisins, 235 tests, 0 échec. npm test complet non fini dans le temps de la relecture (coupé à 10 minutes) : à faire par l'auteur avant la recette.
- Dépôt public : aucun nom de personne, montant réel ni compte réel dans le code, la config, les tests et les essais (compte et dates inventés).

MOYEN
- M1 : npm test complet non vu par le relecteur ; l'auteur doit montrer 0 échec avant git push origin HEAD:recette.

FAIBLE
- F1 : dateOk de od-fin.js accepte encore une date irréelle (ex. 30 février) pour preuvePvSci ; sans effet sur le compteur (lirePreuvePv la refuse, la case reste bloquante, sens prudent), mais deux contrôles de date coexistent : à unifier dans un lot suivant.
- F2 : une source libre peut contenir, entre parenthèses, un texte du type « réserve » qui serait alors classé avec la preuve ; la source vient du fait enregistré lu deux fois, risque faible, à garder en tête.
- F3 : le cas « journal figé » reste à constater au contrôle en ligne.
