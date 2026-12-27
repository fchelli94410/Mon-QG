Verdict : pro

Relecture indépendante du lot FCI-32-4 (agent aaf45c064d6437028, lecture seule, rien modifié ni commité).
Base cce05063940b493ddc6760527b469569871d24d1, relu f393be77f35e706a7f29c1e92984dcae791fe05b (git diff cce05063940b493ddc6760527b469569871d24d1..f393be77f35e706a7f29c1e92984dcae791fe05b).
Tests ciblés : 43 passés, 0 échec ; tsc sans erreur. GRAVE : aucun.

Relecture indépendante du lot FCI-32-4 : la formule du contrôle annuel est juste et ses signes aussi. Le prélèvement de janvier de l'exercice est écarté, le dernier trimestre est lu dans le classement de l'exercice suivant (définitif, sinon provisoire, couverture par les dates des relevés) et avril suivant n'est jamais rattaché. La clé du classement lu est dans l'empreinte, les montants sont en centimes entiers et aucune case n'est « prouvee » sans pièce. Restent : le motif hors famille impôts n'est pas borné dans l'exercice suivant (trop prudent), et le contrôle ne peut pas devenir « prouvé » tant que collectée et paiement sont plafonnés.

MOYEN (gardés, écrits dans la fin du lot) :
1. compta/faits/ca3-entite.js (recherche hors famille et non attribués) : le motif n'est pas borné du 1er du mois de dépôt à la date du débit dans l'exercice suivant. Effet : plus de « à prouver », jamais un faux chiffre.
2. Contrôle annuel : « prouvee » inatteignable tant que la collectée (option non lue) et le paiement (CA3 introuvable) sont plafonnés à « a-comparer ». Plus strict que la fiche ; à dire au coordinateur.

FAIBLE : mois des prélèvements du début de l'exercice suivant non utilisés pour reconstituer la périodicité ; paiement gardé quand la périodicité est à prouver ; couverture provisoire prise sur le plus petit « dernier » de tous les comptes (prudent).
