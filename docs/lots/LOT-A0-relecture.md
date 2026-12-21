Verdict : pro
Base : 575e4c5c684806cc165fadfe4b5f2131f9c73e22
Relu : 826af4c878712f068804ac45ef56fbd50ffd406b

Lot A-0 (feuille de route, actions 73 et 16). Relecteur indépendant : agent a9ae4cb5a443e4042 (4e relecture ; les relectures 1 à 3, agents ad369fe812bbaa888, a02402dee1cf67f0e, a9d7dcf3b5b88c3a4, ont dit « non » et leurs points GRAVE et MOYEN ont été corrigés : secrets du journal de banque non bloquants et comptés à part, repli lu sur le journal de banque et jugé une fois par ligne du journal, lignes sans relevé écartées à la sauvegarde, compteurs restaurés comparés à la sauvegarde, filtre jq testé pour de vrai).

Tests ciblés : 56 réussis, 0 échec (garde, restauration avec Postgres, repli, classement, secrets de la sauvegarde, export complet).

Essais pour casser le repli : même « #0 » deux fois, id sans numéro de part avec « #0 », parts « #1 » et « #01 », parts de signes opposés, montant en texte, id avec espace, ligne du journal jamais envoyée. Chaque ligne du journal tombe dans un seul cas : classée, une seule entrée de repli au montant du journal, ou parts justes (somme = la ligne). Aucune recette du journal ni classée ni comptée ; aucun montant hors du journal sauf parts justes (choix documenté).

Restauration essayée sur un Postgres jetable : cases illisibles = ÉCART et échec ; deux années justes = OK ; set -euo pipefail ; relevés avant lignes ; compteur des id remis ; VERBOSITY terse.

GRAVE : aucun. MOYEN : aucun.
FAIBLE : (1) case non objet dans base-liasse : jq s'arrête sans message clair (échec quand même) ; (2) commentaire « à comparer à la production » : la comparaison se fait au fichier de la sauvegarde ; (3) parts « #n ≥ 1 » : libellé non comparé au journal (déjà avant le lot) ; (4) releve nul impossible (schéma not null).
