Verdict : pro

Lot acquisitions-banque-prise-1. Base : d62a32f9428ec2bd03dcf76b13b869eca9500b90. Relu : 5f1b340e3fb514439c24e5887bbd6fe0f392f8d8.

Relecture 1 (agent a01b0f751533400e7) : « non », un GRAVE : raison 'paiement-ligne-reutilisee' écrite sans R(…) dans lignePrise (acquisitions-paiement.js), test de liste fermée tests/compta-lotA5a2-acquisitions.test.js rouge. Corrigé en c439ff1f (R(…), phrase de banque-non-reliee précisée), essais refaits.

Relecture 2 (agent ad5f3e4427d005940, neuf) : « pro ». GRAVE réglé ; 103/103 sur les tests du lot et des acquisitions ; 99 fichiers voisins comparés à une copie de la base : mêmes échecs d'environnement, aucun nouveau ; tsc, eslint propres. Ordre filet → verdict → prises, liste achats figée avant la boucle ; aucune fausse prise (prouve-banque exige débit, somme au centime, même bien, sans réutilisation ; autre compte, gérant, terrain, verdict ou paiement illisible : non pris) ; controlerAcquisitions égal ; totauxPaiements inchangé ; double retiré de comparerComptes ; immobilisations-journal.js inchangé ; acquisitionsLues vrai seulement sans ligne « banque » restante ; dotations-jours ne compare que la source fec : rien n'est déduit. Test compta-lotA23b recalé : plus strict, pas affaibli. Cas des essais mot pour mot de la fiche ; valeurs inventées ; acquisitions.js 699 lignes.

GRAVE : aucun. MOYEN : aucun.
FAIBLE : 1) jeu du cas 1 à prouver pour paiement-autre-bien (plan à prouver aussi), phrase de la fiche plus étroite ; 2) autre compte, deux achats, crédit testés sur lignePrise seule ; 3) cas avant/après vérifié après seulement ; 4) commentaires « lot A-5a-6 » périmés près de acquisitions-24 dans deux tests ; 5) acquisitions.js à 699 lignes : le prochain lot devra le découper.
