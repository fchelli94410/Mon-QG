Verdict : pro

Relecture indépendante du lot 2026-prov-2 (agent a89bbd4e25e799195, lecture seule, rien modifié ni commité).
Base d699a4b737218c3b552aa4a2d4d5ecb352d6629b, relu e603335a58cd24c1c609cdb7f5e16150e03b27da (git diff d699a4b737218c3b552aa4a2d4d5ecb352d6629b..e603335a58cd24c1c609cdb7f5e16150e03b27da).

GRAVE : aucun.

Année complète : chemin identique à avant. jeuBanqueEntite et jugerBanqueEntite ne sont pas touchés (code ajouté seulement à la fin de compta/faits/banque-entite.js). Nom du jeu, objet d'entrée, TVA et réponse inchangés ; seule la lecture du jeu actif se fait après celle des relevés, sans effet. PROV-1 compare les clés à des empreintes calculées avant le lot ; VERSION_BANQUE_ENTITE inchangée.

Robot et refus : le seul refus qui portait le code fin-annee devient une réponse ok provisoire ; un relevé en retard ou une année close reste rouge par finDAnnee (compta/preuves/charger.mjs) ; une exception pendant le calcul provisoire est rattrapée par classementApres et par api/_compta_faits_documents.js (ok faux, écart rouge).

chercherBanqueEntite sans le paramètre ne change pas (écran « papiers à valider ») ; le paramètre est un sixième argument posé en dur dans api/_compta_base.js, l'outil ne peut pas le piloter (PROV-5).

Lecteurs : journal, TVA, controlerProvisoire, tableau de nuit, liasse et gel lisent le nom exact classement-<e> ; la clé se termine par « : », le jeu provisoire ne peut pas être pris pour le définitif. Seule l'archive le lit aussi (documents déjà cités).

Aucune valeur déduite : dates de relevés et date commune lues dans comptes[].releves[].au du jeu des relevés. Aucun montant ni nom réel nouveau dans le dépôt.

MOYEN (reporté au lot suivant, aucun chiffre faux) : pas de garde sur l'année : une année à juger dont le relevé de décembre manque est aussi rangée en provisoire ; le passage « depuis la base » continue alors vers le journal définitif, qui ne lit que classement-<e> et met « jeu de classement absent » à prouver ; le robot reste rouge par finDAnnee.

FAIBLE : PROV-7 prouve le retard par le code source de finDAnnee, pas par un passage ; branche « pasFini » devenue morte face au serveur à jour ; chercher_base peut rendre un ancien jeu provisoire si les relevés régressent (déjà vrai du définitif) ; archive ; date de la mention au format AAAA-MM-JJ.

Tests lancés : node --test tests/classement-provisoire.test.js tests/annee-en-cours.test.js tests/fci31a-classement.test.js tests/societes-base.test.js : 51 réussis, 0 échec.
