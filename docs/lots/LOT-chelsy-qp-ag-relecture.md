Verdict : pro

Relecture indépendante du lot chelsy-qp-ag par le relecteur Sonnet C24 (ni auteur, ni expert-comptable de la règle).
Base relue : f941d4c5ff2f343f0d2cc9c5ec4e3f9498880243
Dernier commit de code relu : 4fc45093dbc68a6308c15205d94db95608233a62
Seconde fusion de recette 4fc45093dbc68a6308c15205d94db95608233a62 relue « pro » : même conflit, même résolution (côté recette plus la seule ligne de la règle du lot).
Avant : 89a729e62c14e99192415df1fad68002cfc9e30f
Fusion de recette 89a729e62c14e99192415df1fad68002cfc9e30f relue « pro » : un seul conflit (tests/regles-choix.json), résolu par le côté recette tel quel plus la ligne de la règle chelsy-qp-sci-decision-ag ; rien d'autre ajouté.
Avant : relecture jusqu'à fe8b11d5398075cff10708b52628f3eec1e26951
Première relecture jusqu'à d9c48b9de48422cfc56ddc71dc65e27d62a37f02 ; puis relecture de d9c48b9..fe8b11d (texte de source d'une règle complété par l'article 1844-1 du Code civil, empreinte de la règle) : « pro », aucun calcul changé, aucune valeur réelle ajoutée.

GRAVE : aucun.

MOYEN (reportés, non corrigés dans ce lot)
1. compta/faits/fait-lu.js (ATTRIBUE / PAS_ATTRIBUE) : des citations négatives ou ajournées (« n'est pas attribué », « décide de ne pas attribuer », « est ajournée », « comptes courants des associés seront rémunérés ») passent le garde-fou d'attribution. Pas GRAVE : la preuve exige aussi la ligne de l'entité et des comptes de la SCI sans report ni réserve. Correctif : refuser négation, « ajourn », « différ », « sursis » ; exiger « affect », « port », « inscri » ou « crédit » avec « comptes courants des associés » ; tests.
2. api/_compta_journal_entite.js : câblage du chargement des faits pv-sci (clé exacte, entité) sans test serveur. Ajouter un test de rangerJournalEntite avec faits simulés.
3. compta/faits/od-fin.js : les statuts « à prouver » ne marquent plus que les comptes du sens de l'écriture, même sans l'option. Choix voulu (remarque MOYEN de l'avis avant code, cas réel n° 20 de la fiche) : le test C2-SCI-C-3 est mis à jour en ce sens.

FAIBLE
4. Anti-doublon : sous-comptes du compte courant et des alternatives non vus (égalité exacte) ; utiliser un début de compte.
5. La ligne 761 prouvée ne porte pas de champ « preuve » (clé du fait du PV).
6. Aucun contrôle d'un produit identique déjà saisi en N (conseil de l'expert-comptable).

Vérifié : tests ciblés verts ; option absente : écriture identique au 31/12 ; perte jamais prouvée ; lecture des faits par clé exacte ; corrections fiscales : montant inchangé, raison seule changée.
