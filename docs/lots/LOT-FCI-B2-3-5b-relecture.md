Verdict : pro

Lot FCI-B2-3-5b, relu par l'agent a75e983276fca88e7 (Sonnet), 1re relecture du code, lecture seule. Plan plan-B2-3-5b.md v2.1 relu « pro » (2e relecture du plan).
Base : c9cb1addaf038cd5eb57b94d4efc5a630e43b077
Relu : 5f14819c9ce6685dab148ed660d34d5ff52f9a2e

Objet : intérêts de comptes courants d'associés à recevoir au 31/12 prouvés par les intérêts imprimés pour l'entité dans les rapports des conventions contrôlés (nouveau module compta/faits/interets-entite.js) : pièce du 31/12 (une ligne par société nommée au libellé, montant au centime, aucune autre écriture des deux comptes, aucun autre crédit 76 de même montant, rapport désigné par une seule ligne) ; solde du compte d'intérêts hors du lien par nom des comptes courants, = Σ des intérêts imprimés ; intérêts imprimés sans écriture chez l'entité : à vérifier (note sur la pièce, raison sur le solde). inventaire-entite-12.

Tests : fci-b2* 90/90 ; npm test complet de l'auteur 6064 réussis, 0 échec ; essai local de l'auteur sur les vraies pièces : pièce des intérêts prouvée avec la note « sans ligne », solde du compte d'intérêts à prouver (S4).

GRAVE : aucun.
MOYEN (reportés au lot suivant) : solde à 0 sans écriture ni intérêt imprimé prouvé sans preuve (preuve par l'absence ; cas absent des vraies données) ; une ligne qui désigne deux rapports n'est pas comptée dans le contrôle « rapport désigné par plusieurs lignes » (solde bloqué par S3).
FAIBLE : libellé sans préfixe d'une 2e passation non vu par la désignation ; S7 ajoutée quand le solde n'est pas retenu ; assertion S7 du test indirecte ; conventionsDe sans test ; fonction mots recopiée.
