Verdict : pro

Lot 27 (pièces payées par un gérant, suite du lot 26), relu par des agents indépendants de l'auteur.
Base : fb46855d25ba6b16a64c9c1e03c0037981896b6a
Relu : 6c616c2b9621f930830f942e9ce60c1e39d1e9c1

Relecture 1 (a37f4c110841fb27c) : non.
- GRAVE : montants réels dans les tests. Remplacés par des montants fictifs.
- MOYEN : une ligne ambiguë était donnée à un appel commun. Corrigé.
- MOYEN : la part et le reste n'étaient pas gardés dans le lien. Corrigé, et la fin d'année ne compte jamais une part comme payée en entier.
- MOYEN : le texte n'avait pas à être complet. Il est maintenant exigé.
- MINEUR, corrigés :
  - lot de copropriété lié à son gérant ;
  - mois en toutes lettres reconnus ;
  - règle du fichier seulement si aucune pièce du fichier n'est déjà payée.

Relecture 2 (a03ebfb9253f6f7eb) : non. Elle demandait des tests bloquants pour le texte coupé et pour chaque garde, et le refus d'une part plus grande que la pièce. Les montants réels ont été retirés de config/ et de docs/.

Relecture 3 (ac5e39e17b1fa3969) : non. Elle demandait des tests bloquants pour :
- les gardes entre règles ;
- les cas à plusieurs lignes ;
- l'alias entier ;
- le vendeur unique.

Relecture 4 (a5ac8b87fc30e45e8) : pro, sans GRAVE ni MOYEN. Chacune des gardes demandées, retirée, fait échouer un test.
MINEUR restants :
- la garde « déjà prise » de la règle du fichier est inatteignable, gardée en défense ;
- `v.length > 0` de l'alias n'a pas de test.

Le taux de 27,94 % appliqué aux appels a été refusé : la part imprimée sur l'appel diffère de la part calculée.
