Verdict : pro

base : bd79492947dc2c87c514826cad5d5e4396aa3a2e
relu : 0fd62e0cf3126af7c6a65de73e90b7f655be8141

Deux relectures indépendantes, toutes deux « pro » : agent abb0ee139550b21d1 jusqu'à 75c64a64, agent a25b074ab1f745cd9 sur les corrections et l'ensemble.

GRAVE : aucun. Aucune fuite actuelle du provisoire, aucun montant proposé ni sommé.

Corrigé après la première : recherche des lectures larges, surveillance d'etatPlusieurs, taux en %, « TTC », « HT », apostrophes, essais manquants.

MOYEN (restent, à traiter dans le lot de l'écran, avant qu'une vraie liste soit rangée)
1. Provisoire réappliqué seul si la liste revient à « trouve: null » après un papier trouvé, ou si une ligne change puis revient. La fiche l'interdit à celui qui prépare la liste, le code ne le contrôle pas.
2. L'essai bloquant laisse passer des lectures larges sous d'autres formes : etatPrefixe(''), nom de table ajouté par « + », .from('qg_etat'), début de clé dans une boucle, SQL « ilike » en majuscules. Aucune dans le code actuel. Les journaux et liasses des sociétés ne sont protégés que par cette recherche.
3. Un texte comme « Formulaire 2042 K » ou « Facture 2031 HT » rend la ligne illisible, dite en nombre seulement. Aucun chiffre faux.

FAIBLE
4. Montants non vus dans un texte : « 1500 H.T. », « prêt de 200 000 ». Code innocent parfois bloqué, échec visible.

Essayé : 24 essais du lot, 43 mutations du module et 72 ajouts de code contre l'essai bloquant, au total des deux relectures.
Non vérifié par les relecteurs : npm test complet (lancé par l'auteur après la fusion de main), vraie base, écran, « rouge avant le code » : l'auteur dit que le module a été écrit avant les essais, contrôlés ensuite par 25 pannes provoquées, toutes vues.
