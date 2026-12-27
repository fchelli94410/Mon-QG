Verdict : pro

Lot reprise-n1-1 : un module pur juge si une ligne d'à-nouveau 2025 d'une société est reprise des comptes N-1 approuvés (« repris-n-1 », jamais « prouvé ») ou reste à prouver avec sa raison. Pas branché : aucun journal ne change. Base f3ee98995834fcd27b92965d332f8f3e94d4fd5f, relu 6f2d34a2f78be534598d00a5f43a4afcb7f64fec. Relecteur indépendant du code entier : agent a613acc5aff896041 ; de la dernière correction (une ligne) : agent ad2422864c5baf721 ; de la fusion (deux choix ajoutés au même endroit, gardés tous les deux) : agent a351254e980275b94. Lecture seule, aucun GRAVE.

Première relecture du code (agent ac4fe554e57c6ccd9) : une liste de pièces contraires illisible était ignorée, et la plaquette d'une autre société au même capital laissait reprendre deux lignes. Les deux refus sont écrits, avec leurs essais ; les sept autres remarques aussi.

Calcul sur les vraies lignes, hors dépôt, le 27/12/2026 : première société, 33 lignes reprises, 4 à prouver (deux fournisseurs et deux clients dont seule la somme est imprimée), 3 banques jugées ailleurs, aucun manque, aucun écart. Seconde société : pas calculé, sa plaquette 2024 n'est pas rangée en base ; sans plaquette, le module ne reprend rien (essai « absente »).

Suite complète sur 5981711b : dix mille trois cent quarante-deux réussis, un échec (un préfixe de fait écrit dans le module). Corrigé en une ligne, essai en échec et essais du module relancés seuls : 0 échec.

Défauts gardés, à reprendre au branchement :
- FAIBLE, théorique : une ligne négative inexpliquée dont le libellé finit par un chiffre n'interdit pas de lever le doute d'un nombre collé (compta/preuves/reprise-n1.js, negatifInconnu).
- FAIBLE, théorique : un libellé finissant par un chiffre suivi de son montant est lu comme le libellé sans ce chiffre, si ce libellé est absent du FEC et que l'autre n'a pas de ligne à lui.
- FAIBLE : lignes absentes (null), raison générale vide ; rien n'est repris et les manques bloquent.
- FAIBLE : tests/regles-choix.json dit que les signatures du procès-verbal sont jugées par affectation.js ; elles le sont par compta/faits/juridique.js, dont affectation.js lit le résultat.
- FAIBLE : « autres réserves », cité dans un cas, suit la même règle que la réserve légale, sans essai à son nom.
