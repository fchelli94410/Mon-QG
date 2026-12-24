Verdict : pro

Lot chelsy-qp-ag2. Base : 54ba3663e86007130674544914eaadce6151c07d. Relu : ee271802a90fba61ce940e6595de0dcba4d79323.

Relecture 1 (agent Sonnet a2569f37234fe84c6, indépendant de l'auteur et de l'expert), sur 54ba3663..0ea9307a : verdict pro, aucun GRAVE. Sans PV prouvé, aucune écriture (perte comprise) ; la seule branche d'écriture restante est la prouvée, inchangée ; aucune valeur déduite affichée comme lue ; aucun montant réel ajouté. Pannes de tests/regles-choix.json lues : chacune est bien la règle contraire. Phrase réelle des deux PV : passe le garde-fou.
MOYEN 1 (fait-lu.js, négations « suspendue », « annulée », « renvoyée », « renoncent », « compte d'attente jusqu'à nouvelle décision » acceptées) : corrigé dans ee271802, testé (qp-ag-8).
MOYEN 2 (od-fin.js, aFournirSci : « pièces fournies » quand le PV listé n'est pas rangé, ou pour une perte) : corrigé dans ee271802, testé (qp-ag-7).
MOYEN 3 (VERSION_JOURNAL non montée alors que la fiche de lancement le dit) : non fait ; le journal et la liasse sont recalculés par le robot après la mise en ligne (contrôle en ligne) ; noté fait: false dans la fin.
MOYEN 4 (demi-centime de quotePartSci plus vérifié) : corrigé, assertion des deux signes dans C2-SCI-C-1.
FAIBLE : refus à tort possibles (« au plus tard ») sans danger ; « vers » et « porteurs » acceptés comme placement ; raison de la quote-part nulle inchangée (prévu par la fiche) ; branche raisonPv de corrections-fiscales.js devenue inatteignable ; PLAN-RECONSTRUCTION décrit l'ancienne écriture.

Relecture 2 (agent Sonnet a6643240d96f67f78), sur 0ea9307a..ee271802 : verdict pro, aucun GRAVE ni MOYEN ; phrase réelle toujours acceptée ; « assemblée annuelle » non pris pour « annul ». FAIBLE : liste de mots non exhaustive (« retirée », « gelées »…) ; « pièces fournies » reste dit si le PV listé n'a pas d'empreinte ou sans option ; message lié au texte des raisons de fait-enregistre.js.
