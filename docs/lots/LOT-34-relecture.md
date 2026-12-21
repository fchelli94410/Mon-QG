Verdict : pro

Relecture indépendante (7e relecture, agent a3fc256e3e38c64f1, lecture seule) du lot 34 : dans le juge de la liasse LMNP (2033-A, 2033-C, 2033-D), une case à 0 au cabinet et lue à 0 sur la liasse déposée, dont aucun compte du FEC correspondant à ses préfixes (config/liasse_is.json) n'a de ligne ni d'à-nouveau, passe « prouvee » (bilan d'ouverture déposé, PCG art. 112-2). Totaux prouvés seulement si toutes leurs composantes le sont.

SHA de base : 656fad798567a6b26710e94e11c286b1b03cce92
SHA relu : febfbd3423a77f8da5dae3569c23503e26646b3c

Historique : 6 relectures « non » (agents a55de5345e39ae853, af8d6232dc9f0529e, a5a1382eb45574181, a45235e465a60f01e, a945cd1e533946649, a8e0eeabec0a3b677), chaque GRAVE corrigé avec un test : 136/142/180 jamais sans écriture ; comptes touchés comptés par ligne (contre-passation comprise) ; compte de classe 1-5 hors préfixes ou erreur de classement de liasseIS bloque tout ; compte 20-28 hors rangée bloque la 2033-C ; FEC vide, hors centimes, hors année ou compte mal formé bloque ; colonne N-1 lue à 0 ; chaque code de la rangée lu à 0 et aucun montant après.

Tests : node --test tests/compta-lot34.test.js tests/compta-lot29.test.js tests/compta-lot30.test.js : 44 réussis, 0 échec ; tests/compta-*.test.js : 0 échec ; suite complète (npm test) : 0 échec.

GRAVE : aucun.
MOYEN : compte à zéro en tête (« 0401000 ») ignoré sans erreur (cas accepté « hors classes 1-5 ») ; case 084 sans compte de banque au FEC : ajouter la cause « comptes bancaires mixtes ».
FAIBLE : pas de garde ligne par ligne en 2033-D (config actuelle couvre des classes entières) ; erreurs coupées à 10 ; erreurs_liasse pas encore affichées à l'écran.
Aucune valeur propre à l'utilisateur dans le code, aucun montant décimal ajouté.
