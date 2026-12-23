Verdict : pro

# Relecture du lot 52c-noms

Relu : `8aa615a5c3d2bfa8cdb10e3088c5f004c5474c7e..7aee1db3288a578fb22a839026e55b2bcea19a1a`, en quatre passes, par quatre agents indépendants qui n'ont pas écrit le lot.

## Passes 1 et 2 : non
- GRAVE : des personnes d'apparence réelle, inconnues des empreintes, restaient dans des essais. Remplacées.

## Passe 3 (ab09d5eda19a1a78b) : non
- GRAVE : un essai de tests/sites-relecture3.test.js échouait sans la clé. Corrigé : adresses inventées sur les domaines publics des réglages.
- MOYEN : un nom de tiers dans tests/pieces-lent.test.js. Remplacé, l'attendu avec.
- FAIBLE : deux prénoms seuls. Remplacés.
- Constaté : aucune assertion retirée ni élargie ; trois pannes posées dans api/, toutes vues.

## Passe 4 (a5077a904591e6582), sur le dernier commit : pro, 0 GRAVE, 0 MOYEN, 0 FAIBLE
- Vrai jeu : 46 essais réussis sur 46. Exemple : 44 réussis, 0 échec, 2 sautés faute de clé.

## Limites
- Cinq lignes laissées exprès : ce sont les mots que deux contrôles interdisent.
- Un nom sans empreinte ne serait pas bloqué s'il revenait.
- Montants des essais et documents : lots suivants. L'étape 52 reste ouverte.
