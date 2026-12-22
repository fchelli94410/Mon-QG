Verdict : pro

Lot A25 (action 25) : nuits louées prouvées par le relevé fiscal annuel de chaque plateforme ; clé du bien loué une partie de l'année.
Relecteurs indépendants de l'auteur : agent a688bd6f92de211e9 (1re relecture, « non »), agent a3c5bb48eb93bf407 (2e relecture, « pro »). Avis avant code : agent a59292082da8b95e5 (« pro »).

Base : 120f57d2864cd779b055f12a411de4e88bdac5d4
Relu : 4e02271199bebeb88ebba3bfbf50858ffdbacb16

GRAVE : 0 à la 2e relecture.

1re relecture, corrigée dans le commit relu :
- GRAVE : une plateforme non prouvée par son relevé annuel laissait sortir une clé si son export couvrait les mois. Corrigé : aucune clé tant que chaque plateforme du bien n'est pas prouvée ; pièce manquante nommée ; tests Airbnb ajoutés.
- MOYEN : encaissements de janvier à avril non lus. Les douze mois ont été lus : un seul séjour direct reconnu.
- FAIBLE corrigés : pièce illisible réessayée, relevé d'une plateforme absente de la config signalé, même nuit sur deux plateformes testée.

Reste après la 2e relecture :
- MOYEN : deux remises de chèques de l'exercice sont sans pièce ; la clé haute n'est donc pas un plafond sûr tant qu'elles ne sont pas expliquées. La clé reste « à prouver » : aucun chiffre faux affiché, aucune charge modifiée.
- FAIBLE : un relevé Booking d'un bien qui ne liste pas Booking n'est pas signalé (cas absent de la config).

Choix lmnp-cle-part-privee : pro (expert-comptable, agent a688bd6f92de211e9)
Confirmé par la 2e relecture. Réserve : version du BOFiP citée = 14/02/2024, une version plus récente existe et reste à comparer avant toute écriture de charge ; l'amortissement est aussi à répartir à ce moment-là.
