Verdict : pro

# Lot SJ-4 : relecture indépendante

Base : dfd1ec94be9828f55976fed37f8280ed282957d3
Relu : 35f888f3ecb6b951e81492333de6fc6bf9d32335

Relecteurs, ni auteur ni expert, neufs tous les deux : agent a4b738532590534b7 (tout le code jusqu'à 71e6acc1), puis agent ac0ec51bd89d75dc1 (la suite, et l'ensemble). Verdict des deux : pro, aucun GRAVE.

## Première relecture
- MOYEN, corrigé : un service de paiement retiré à tort de la liste des mots ; remis, essayé, exception du contrôle des prénoms limitée à une clé.
- MOYEN, corrigé : aucun essai pour une carte à paiement différé ; essai ajouté, il rougit si le libellé de la part ou la date d'achat est perdu.
- FAIBLE, gardés : enseigne au nom coupé, collé ou commençant par un chiffre : remboursement d'un autre montant non vu ; mot générique (hôtel, magasin, ville) : refus par prudence ; seul Amazon est dans la liste des sites de vente.
- Les pannes de la règle citées dans tests/regles-choix.json ont été lancées : les 11 nouvelles font rougir leur essai.

## Seconde relecture
- 200 essais ciblés sur 200. Le nouvel essai rougit dans les trois cas (libellé à null, date du prélèvement côté achat, puis côté crédit).
- Retirer « part privée », « livraison inconnue » ou le refus chez le juge : rouge.
- FAIBLE : d'autres sites de vente n'ont aujourd'hui aucune règle de classement « pièce », donc sans effet ; marchand au nom de deux lettres : aucun mot utile, limite écrite dans la fiche.

## Fusion avec la recette
Agent ad298ef384383e7fb : pro. Deux essais en conflit (numéros de version), réglés à la main ; rien d'autre ne s'écarte de la fusion automatique, aucune assertion perdue, essais refaits.
