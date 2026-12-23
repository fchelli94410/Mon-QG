Verdict : pro

Lot robots-sans-document-1 (D482, audit C4 : robots des sites en erreur sans aucun document, mot de passe refusé jamais retenté), relu de f3526cb306679f40ab101c3c237dbafd9ef73af1 à e2892263be13885ad189f1259ff236eec0427378.
Relecteur : agent indépendant (sonnet), en lecture seule, aucun site ouvert. Trois avis avant le code, puis trois relectures :
1. 8d9bea23, « non » : 1 GRAVE (code demandé le 8, redemandé le 9 et le 10), 2 MOYEN (mêmes identifiants essayés deux fois ; rapport Cleerz raté jamais compté), 6 FAIBLE.
2. edf1549a, « non » : 1 GRAVE créé par une correction (des mots de la page pris pour un refus) ; les autres corrigés.
3. 073fe08d, « pro » : cette correction est retirée.

Rejeu, dit ici : le contrôle des lots refusait un libellé trop court de la fiche de lancement (« Site en pause »). Le libellé a été complété et les mêmes trois commits de code, jamais envoyés avant, ont été rejoués par-dessus. Le relecteur a vérifié que seul ce libellé diffère (073fe08d comparé à e2892263) et a confirmé « pro ».

Exécuté par le relecteur : tests du lot, suite de l'agenda sur plusieurs jours, phrases types. Exécuté par l'auteur : le moteur avec le vrai Chrome du PC sur de fausses pages locales (page vide et refus corrects ; téléchargement annulé par ce Chrome, donc compté raté).

GRAVE : aucun. MOYEN : aucun.
FAIBLE, restants et connus :
- un vrai téléchargement réussi avec ce code n'a pas encore été vu : seulement sur une fausse page ; à lire au premier passage réel ;
- un refus affiché par un site qui cache alors le champ du mot de passe est pris pour une connexion, puis « aucun document » ;
- un site très lent peut être pris pour un refus : une nouvelle saisie ou le bouton « Tester » le débloque ;
- un refus jamais corrigé est oublié la deuxième année ;
- deux comptes d'un site : la panne passagère de l'un n'est pas rattrapée si l'autre est allé au bout ;
- « Tester » réussi pendant la fenêtre Cleerz n'efface pas le code demandé avant : pas de nouveau passage jusqu'au mois suivant ;
- agenda en panne : le repli du 8 ne regarde pas le code demandé (le refus, si) ;
- robot du PC : documents listés mais ratés donnent « aucun document trouvé » ;
- robot OHM : coffre illisible, passage rouge sans phrase publique ;
- si Mon QG refuse le bilan juste après un refus, la marque est perdue ; un nom de fichier générique peut passer pour « déjà là ».
