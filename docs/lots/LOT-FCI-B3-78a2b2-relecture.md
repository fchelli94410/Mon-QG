Verdict : pro

Relecture indépendante du lot FCI-B3-78a-2b-2 (plus-value de cession des titres construite par l'appli), agent af91d110646a62dd7 (Sonnet), sur l'écart base..relu :
- base : 6f7ce201ccbf107c3fafdd8781036bd77b49a331
- relu : 3eadd72a1cbe300af0ac52daaef4c8b6e8800035

Plan relu avant le code : plan-B3-78a2b2 v1, v2 après une 1re relecture « non » (agent a10854c711345c166), v2.1 « pro » (agent ac6c256d56896ca85).

Résultat : 0 GRAVE, 0 MOYEN.

Contenu vérifié : pairesCessions (documents complets, aucune moins-value, ventes de l'année = cessions, une seule vente et un seul achat candidat par cession, montant = gain + frais de vente + frais d'achat entier et positif, aucun achat de l'année laissé sans vente), preuvePlusValue réutilise les paires sans changer les contrôles du cabinet, OD de plus-value de l'appli (D compte titres / C 767 de l'appli) prouvée seulement si la vente et l'achat sont chacun reliés à une ligne de banque unique, pièce du cabinet couverte seulement si deux lignes équilibrées au total des paires, jeu « inventaire » porte plusValueAppli, config sans valeur de l'utilisateur dans le code (PCG 767, CGI 221-1 et 213-8 cités en config).

FAIBLE (reportés au lot 78a-2c) :
1. Une année avec des achats et sans vente renvoie plusValueAchat et non une liste vide (cas « paires [] » pratiquement inatteignable).
2. L'ordre des raisons de preuvePlusValue change (moins-values contrôlées d'abord).
3. Commentaire décalé à journal-entite.js:244-245.
4. Tests manquants : chaîne réelle inventaireEntite→journalEntite, deux pièces de constat, pièce datée à l'ouverture, achat postérieur à la cession, plusValueMontant via preuvePlusValue.
5. Cas de test « historique non lu mais plus-value lue » peu réaliste.
6. Ligne d'avancement du plan ajoutée avec la fiche (fait).

Tests : npm test complet 6138 réussis, 0 échec ; tsc 0 erreur. Essai local sur vraies données : 5 paires, total égal au compte 767300 du cabinet au centime ; compte titres 503128 reste « à prouver » (relevé de portefeuille au 31/12 absent).
