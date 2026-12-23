Verdict : pro

Lot chelsy-regl, relecture indépendante du code par « relecteur Sonnet C10 » (agent a8ff9cbd0dd45fd31), 23/12/2026.
Base : a5fd7f788cbf6e456fa86029169b00b77b3d83a3
Relu : f648b670b13c7711022c826711692953f3685a97

Tests lancés par le relecteur : chelsy-regl et chelsy-c1-journal verts ; tsc sans erreur.
GRAVE : aucun. Aucune valeur réelle ajoutée au code ; recompter() identique à l'ancien bloc de marquerAProuver ; option appliquée après les marquages de config ; FCI et LMNP sans config reglements.
MOYEN (reporté, lot suivant) : compta/faits/journal-entite.js, relierReglements : l'unicité porte sur le montant exact ; un à-nouveau déjà payé en plusieurs virements d'autres montants reste candidat pour un virement ultérieur égal. À durcir : aucun autre débit du même compte et auxiliaire daté avant le paiement.
FAIBLE : lettrage posé d'un seul côté pour un à-nouveau (prévu par la fiche) ; controlerConfigJournal ne valide pas « reglements » ; test FCI seulement (pas LMNP) ; à-nouveau marqué par config testé à la main ; nom de fournisseur déjà présent en config repris dans un test.
