Verdict : pro

- SHA base : 7a5ad7db3d533473e135aa762423c66a797d79f3
- SHA relu : 19403be7247dae7e727f4076acb4f3aa4ee2dfbe

Relecture 7, indépendante, en lecture seule (20/12/2026). Aucun fichier du dépôt modifié. Essais dans /tmp/relecture7/r.mjs. `node --test tests/compta-faits.test.js` : 15/15 verts.

## Suivi des relectures précédentes
- G1 de la relecture 6 (retirer() cassé) : CORRIGÉ. garderEcritureEtat (api/_faits.js:116-130) accepte cle=in.(...) en contrôlant chaque clé, et cle=like.<préfixe> si le préfixe n'est ni le début ni le prolongement d'un préfixe réservé. Test d'exécution de depotSupabase().retirer avec faux fetch : 3 DELETE envoyés (tests/compta-faits.test.js:185-192).
- M1 de la relecture 6 (chemin) : corrigé (barre initiale retirée, casse ignorée, api/_faits.js:118-119). F1, F3, F4 corrigés.
- Écrivains légitimes de qg_etat relus un par un : api/_souvenirs.js:92, 99, 101 ; api/_fichiers_annees.js:31, 66, 80 ; api/_controle_controle.js:306, 310 ; api/_coeur/base.js:134, 141, 144, 147 ; api/_pieces.js:207, 209, 243, 251, 253. Tous passent la garde (filtre eq/in/like non réservé, ou corps tableau de clés non réservées). Aucune régression trouvée.
- Aucune valeur de Franck en dur dans le diff ; aucun montant non entier accepté pour un fait ; ajouter() ne remplace aucune clé et contrôle tout avant d'écrire ; aucun code du dépôt ne contourne la garde aujourd'hui.

## GRAVE
Aucun.

## MOYEN
M1. La garde reste contournable par un code qui serait écrit exprès (aucun appel du dépôt ne le fait ; essais r.mjs, tous « PASSE ») :
- like avec barre oblique inverse (échappement par défaut de LIKE en Postgres) : `cle=like.d\oc:*` ou `\fin:*` est accepté et viserait toutes les clés doc:/fin: (api/_faits.js:124-126). Le « préfixe borné » n'est donc pas une preuve : refuser `\` dans le motif.
- in.() avec échappement entre guillemets : `in.("\fin:...")` accepté (api/_faits.js:123) ; refuser `\` aussi.
- PATCH avec corps objet `{ cle: 'fin:...' }` et filtre `cle=eq.robots:x` : le corps objet n'est pas contrôlé (api/_faits.js:120, seul un tableau l'est), la ligne serait renommée en clé de fait. Contrôler aussi `corps.cle` d'un objet.
- DELETE/PATCH filtré par `or=(cle.like.fin*)` ou `"cle"=` avec un corps tableau leurre `[{cle:'a'}]` : accepté (api/_faits.js:128). Exiger un filtre `cle` pour PATCH et DELETE.
- rpc/ ou autre table/vue : non gardé (api/_faits.js:119).
M2 à M6 des relectures 5 et 6 inchangés (course entre deux écrivains et lots ; montant en texte accepté dans un jeu, ex. { total: '12.5' } ; liste noire de champs ; texte_sha d'un fait o<n> ; exercice ligne/jeu en SQL ; contenu du jeu non vérifié).

## FAIBLE
F1. Fin à date impossible acceptée : Date.parse('2025-02-30T00:00:00Z') rend un nombre, donc la clé fin:r:2025:2025-02-30T00:00:00Z passe (api/_faits.js:106). Un texte illisible (NaN) est bien refusé.
F2. Fiche docs/lots/LOT-<n>.json et ce rapport à commiter avant la recette (lot 15a).
