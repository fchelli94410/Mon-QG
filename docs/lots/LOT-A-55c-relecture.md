Verdict : pro

Lot A-55c (action 55) : un versement Booking est contrôlé hors du 706 par la banque et par la facture de commission du mois du départ.
Base : 2580b9f14d3fece9b41d7a3ad1c31f8d758ffb06
Relu : ae418e0991b11916e46c5bde1b6950d218fa874a

Avis avant le code : agent a8086b8644dd97dc7 (« non », onze points, intégrés), puis agent a482d658529c6445b (« pro »).

## 1re relecture (agent af2d59285bbd8aef0, 1b082d89) : « pro », 0 GRAVE, 2 MOYEN
- Chemin réel (compte intermédiaire) : aucun faux « prouvé ». 23 mutations, 21 détectées.
- MOYEN : versement classé directement au 706, facture de plusieurs mois ou séjour d'une autre année admis à tort ; en-tête du fichier devenu faux. Repris au commit suivant.

## 2e relecture (agent ace474cd45b763566, da647e02) : « non », 1 GRAVE
- Même branche, cas dormant : facture douteuse d'un autre mois ou à cheval sur deux exercices encore admise. Correction demandée : un versement au 706 reste à prouver dès que des factures sont configurées. Faite.

## 3e relecture (agent a7e46101511c6b54d, ae418e0991b11916e46c5bde1b6950d218fa874a) : « pro », 0 GRAVE
- Défaut corrigé ; aucun faux « prouvé », aucune exception, aucune phrase fausse, aucun montant réel ni nom. 11 mutations, 9 détectées.
- Plus strict que la fiche sur le versement direct au 706 : jugé acceptable, écrit dans « fin ».
- Restes : net qui ne tombe pas juste testé sur le statut du couple seulement ; branche « aucune facture configurée » sans test (sans elle le code refuse quand même).

Rejeu de l'auteur, hors dépôt, sur les vraies données de 2025 : 25 versements, 15 contrôlés, 10 à prouver faute de facture lue (décembre et le bien sans facture). Non refait par les relecteurs.
