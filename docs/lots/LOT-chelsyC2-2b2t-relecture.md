Verdict : pro

Base : 766db55e168ad7a7ab476527cfc85c24a7ade068
Relu : 1c2d01d71b828feafd3b1378f7d8f066ae7b2e4d

Sous-lot Chelsy C2-2b2-2 (tests seulement), relu par l'agent indépendant ab8f468338c8f03d1. Le test C2-2b2-8 comble les 4 trous signalés par la relecture 2 du lot 2b2.
Mutations faites sur une copie ; chacune fait maintenant échouer C2-2b2-8 :
- `if (cs)` au lieu de la condition limitée à la liasse ;
- code final calculé sur les seuls contrôles du journal ;
- `::error::` retiré, puis `sansChiffre` retiré ;
- condition « cases non vides » retirée.
Le test ne dépend ni du réseau, ni de l'horloge, ni d'un fichier. Ses montants sont inventés et marqués.
GRAVE : aucun. MOYEN : aucun. FAIBLE : aucun.
