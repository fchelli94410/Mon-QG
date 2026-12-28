Verdict : pro

Lot FCI-34-ecart-2, relecture indépendante (calcul rangé dans la liasse : relecture complète).
base : c95cb29a2849259b8c3e87b8b719699f70684b6d
relu : b7f412d0f75e82fae0a2cea21a1309d5f7ef5f31
Commits lus : 8cd451d4 (fiche seule), 9658a5d5 (tests), b5ae46f5 (code), b7f412d0 (essais seuls). Lus aussi : CLAUDE.md et docs/PLAN-RECONSTRUCTION.md (règles 4, 11 et 14).

## Ce qui a été essayé
- `node --test` sur les 10 fichiers de tests touchés : 181 tests, 181 réussis, 0 échec. Sur 172 fichiers compta (liasse, chelsy, fci, e48, cadre, déficits, reprise, cases, pme, rf, repris) : 1 569 tests, 1 547 réussis, 0 échec, 22 sautés. `npm test` complet n'a pas fini en 500 s dans ma copie : pas lancé jusqu'au bout.
- 30 mutations faites dans une copie (/tmp/lec2-copie, jamais dans /tmp/lec2) : 26 sont prises par les tests, 4 passent (voir MOYEN 1 et FAIBLES 1 et 2).
- Balayage de 400 journaux inventés au hasard (144 000 cases) : aucune case avec calcule_exact sans calcule, aucun écart sans calcule, aucun refus avec un montant, aucun total comparé dont une composante est refusée ou sans montant.
- `node scripts/controle-lot.mjs --fiche` : fiche complète. La fiche et les essais sont commités seuls (docs).

## Points demandés
- R3, aucun 0 créé : les cinq refus, le total refusé et « aucune ligne » donnent calcule, calcule_exact et ecart à null (liasse-entite.js:504-554) ; z() ne change que -0 en 0. Mutation « null → 0 » : 11 tests échouent. Conforme.
- Statuts : la passe finale ajoute seulement `comparaison` ; T13 compare avec et sans comparaison sur 15 jeux (cases, compteur, causes globales, impôt). Mutation « écart 0 → juste » prise. Les ajouts sansAN, reecrire et refusRaison ne changent rien au calcul : marquer est appelé comme avant, et la suite compta passe. Conforme.
- calcule_exact null dès que calcule est null : liasse-entite.js:546 (`calc === null || re ? null`). Conforme.
- Totaux qui lisent une case refusée (M1) : composante() descend dans les totaux de totaux, rapports compris (liasse-entite.js:515-523, 536). Pris par T9. Conforme.
- raison_ecart passe par sansEmpreinte : _compta_cases_prouvees.js:142. Pris par T15 (carte). Conforme.
- Écran : seulement du texte dans le `<span class="s">` existant, tout échappé, même nombre de cp-r (compta-accueil.js:386-414). Conforme.
- Données : toutes inventées dans les tests. Les essais ne donnent que des nombres de cases (360, 46, 17, 26, 126…), aucun montant réel. Règle 11 respectée.

## Écarts à la fiche, jugés
- Champ `refus` ajouté (journal, sans-montant, sans-valeur-va, a-nouveaux, zero-a-prouver, total) : il n'est pas dans la liste de la fiche. Il reste interne, n'est recopié ni par l'API ni à l'écran, et sert aux comptes des essais. Accepté.
- Option `comparer:false` (liasse-entite.js:184) : elle sert au jumeau de T13. Par défaut elle vaut true, et le seul appelant de production (_compta_liasse_entite.js:48) ne la passe pas. Accepté. Limite : T13 compare le code du lot avec et sans comparaison, pas avec la base. Ce sont les autres tests de la suite qui couvrent les changements internes.
- Ordre des refus : le code teste les à-nouveaux avant zpDe (liasse-entite.js:510-511), la fiche les met dans l'ordre inverse. Pour une case qui tombe dans les deux, seuls l'étiquette et la raison changent, le montant reste null. FAIBLE (voir plus bas).

## GRAVE
Aucun.

## MOYEN
1. tests/fci-34-ecart-2.test.js:143 (T14 / T21) : la panne annoncée par la fiche (« valeur(id) relue à la place » pour une case réécrite) n'est pas prise. J'ai retiré `|| re` à liasse-entite.js:546 et T14 passe encore, car le garde `arrondiEuro(valeur(id)) === x.appli` rend null sur ce cas. Une case réécrite dont le montant vaut 0 aurait alors calcule_exact = 0 au lieu de null. Le code est juste, mais le test n'a pas sa panne propre. À ajouter au lot suivant : une case réécrite à 0 (par exemple une correction fiscale à 0) qui attend calcule_exact null.

## FAIBLE
1. tests/fci-34-ecart-2.test.js:154 (T17) : si on retire refusRaison('sm', …) de liasse-entite.js:361, T17 passe encore, parce que la raison retombe sur x.raison, qui la contient. Seul le texte change, jamais un montant.
2. public/compta-accueil.js:401-402 : les branches « raison de la case qui contient raison_ecart » et « raison_ecart qui contient la raison de la case » (dejaDit) ne sont essayées par aucun cas de T16/T24 : leur mutation passe. Seul le texte change.
3. compta/faits/liasse-entite.js:510-511 : ordre des refus inverse de la fiche (point e, 4 puis 5), sans effet sur les montants.
4. compta/faits/liasse-entite.js:453-461 : les cases réécrites (résultat fiscal, déficits, cadre C) ne passent pas par le refus des totaux. Ce n'est pas atteignable aujourd'hui : aucune composante de 2033-B 310 n'est zpDe ni à-nouveaux, et le cadre C ne reprend un 0 que d'une case juste ou reprise (cadre-c.js:96). C'est à garder en tête si la liste des cases zpDe s'étend au 2033-B.
5. api/_compta_liasse_entite.js:111 : dans la vue liasse brute, raison_ecart n'est pas passée par sansEmpreinte, pas plus que la raison existante sur cette même ligne. Ce n'est pas une fuite nouvelle.
6. compta/faits/liasse-entite.js:511 : quand des causes globales mettent tout à prouver (le cas de FCI), chaque case zpDe est refusée, même prouvée à 0 par absence de compte. C'est plus strict que nécessaire, conforme à la fiche, et ne crée jamais de chiffre.
