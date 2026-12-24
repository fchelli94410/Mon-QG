Verdict : pro

# Relecture du lot 52a-registre

Relu : `53ec62d0f7d42bd7205d3d0d67586cebbeb45e84..22ee7f3129b79fccf6e3f971e241978e932e30d7`, en trois passes, par trois agents indépendants qui n'ont pas écrit le lot.

## Première passe (a8f7df4507f17c9e4) : pro, 0 GRAVE
- MOYEN : l'exemple gardait des vrais fournisseurs, dates et biens (montants déjà inventés). Corrigé dans be821dd2 : fournisseurs et jours inventés.
- FAIBLE : quatre derniers chiffres de deux comptes dans config/comptes-suivis.json (motifs de fichiers) : lot 52b.
- FAIBLE : hors CI, clé donnée et .enc absent = exemple employé, sans erreur ; en recette, erreur. Comportement de tests/donnees-lues.js, inchangé.
- FAIBLE : exemple vidé, seuls 2 des essais lancés échouent. Avec l'exemple, les essais ne prouvent donc pas à eux seuls que les lignes sont lues ; le vrai registre, en recette, le prouve.
- Constaté : copie en clair identique à l'octet à l'ancien fichier ; mêmes essais, mêmes résultats avant et après avec le vrai jeu ; api/ et pc/ : commentaires seulement ; critère de l'étape 52 inchangé.
- La phrase ajoutée à l'étape 52 a été écrite dans la feuille de travail, puis copiée par scripts/feuille-de-route.mjs.

## Seconde passe, sur la correction (a1d4496d1bf6d8141) : pro, 0 GRAVE
- Aucun montant repris ; fournisseurs communs : banques, impôts, plateformes, Cleerz et « Divers » seulement ; douze fichiers d'essais à 0 échec avec l'exemple.
- MOYEN : l'exemple d'avant la correction reste dans l'historique de la branche. Accepté : l'ancien registre entier y est déjà, jusqu'au dépôt privé ; l'historique n'est pas réécrit.
- FAIBLE : les charges et recettes de l'exemple gardent leur mois, leur bien et leur catégorie.

## Troisième passe, dernier commit (a401213ae523640ae) : pro, 0 GRAVE
- D118 : dix montants masqués, sens gardé, aucun code n'en dépend ; D315 : la règle ne regarde que le libellé, l'essai contrôle la même chose.
- FAIBLE : deux montants ronds restent dans D118 et trois valeurs ailleurs dans le code et les essais : lots 52b à 52d.
