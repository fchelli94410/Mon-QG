Verdict : pro

Lot imprimes-81-10 : relecture finale par un agent neuf, en lecture seule, après une première relecture « pro » (22d47e89, 1 MOYEN corrigé ensuite).
base : 16a252a5a2da9c2da329507c24db2768cd7a79c0
relu : 31e6e649c221c8f019b40d90ccaf88b05787bdde

GRAVE : 0. MOYEN : 0 (celui de la première relecture, 26 codes DRI dits sûrs sans dire le doute de la seconde lecture, est corrigé).

Relu à la source par les deux relecteurs (outil de lecture du web) : 2086, 3916, notice DRI, brochure pratique 2026, cinq pages de parution (2042, 2572-SD, 2086, 2777-SD, 2031) : numéros, colonnes, codes, dates de copie et de mise à jour égaux à la config ; aucune ne propose 2027. Le 3916 n'a pas été revu zone par zone.

- `doutes_leves` est vrai : comparé par script à lecture-B.json (39 paires), à la notice et à la brochure. DSAE, DSCA et DSEA n'y sont pas.
- api/_feuille.js : « lue » exige le statut fermé et des cases, sinon « non écrite » ; comptes tirés des listes, sans second calcul.
- Aucun contrôle existant affaibli ; aucun imprimé passé à « paru, relu » ; signer() refuse perso, LMNP et IS 2026.
- Essais de casse vus par les tests : statut inconnu, « paru, relu » sans preuve, renvoi du 3916-bis faussé, DRI retirée, date changée, blocage retiré.

FAIBLE :
1. la brochure porte la même coquille de titre que la notice (partie 5-4) ; seule celle de la notice est signalée ;
2. l'exception des 26 codes est dans doutes_leves, pas dans la raison affichée ;
3. doutes_leves contrôlé par cinq mots, textes des écarts hors empreinte ;
4. une ligne de test mal indentée ;
5. « contrôlé le » affiche la date de la copie lue, voulu par la fiche.

Limite dite par le lot : même outil et mêmes copies pour toutes les lectures ; PDF ni rangés ni recomptés, à garder « fait : false ».
