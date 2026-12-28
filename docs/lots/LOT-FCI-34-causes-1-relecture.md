Verdict : pro

Relecture indépendante du lot FCI-34-causes-1 (expert-comptable et développeur, lecture seule), branche claude/lot-fci-34-causes-1.
Base : 217a96800f43ccd88eca2c0b0199b7b2195dd545
Relu : 28940f4ce6aab5ecab38a737aa25308faee7d0d2
Diff relu : `git diff 217a96800f43ccd88eca2c0b0199b7b2195dd545..28940f4ce6aab5ecab38a737aa25308faee7d0d2` (14 fichiers), avec la fiche docs/lancements/LOT-FCI-34-causes-1.json (avis M1 à M4), CLAUDE.md et docs/PLAN-RECONSTRUCTION.md.

## Ce qui a été fait
- `node --test tests/fci-34-causes.test.js` : 23 réussis, 0 échec. Tests de liasse, forme-journaux, regles-reglages-valeurs, inventaire*, chelsy-c2-compteur, chelsy-cause-*, e48-calc, reprise-n1-branche, cartographie, fichiers-gardes et valeurs-privees : 0 échec. Je n'ai pas pu finir `npm test` complet (arrêté au bout de 10 minutes dans une copie) ; les échecs vus dans cette copie (agenda, audit-10-0412) passent dans /tmp/l34c, ils viennent de la copie, pas du lot.
- 16 pannes essayées sur une copie dans /tmp/rv34 (jamais dans /tmp/l34c). 12 font échouer un test : montants inégaux, deux collectifs, contaminer du collectif, M3 compte général, comptes cités différents des lignes, collectifs différents, auxiliaires distincts, plus de deux lignes, global du chemin mixte, contaminer du chemin mixte, pièce du compte d'attente, montants non entiers. 4 ne font échouer aucun test (voir MOYEN et FAIBLE).
- Sondes faites à côté : auxiliaires à code numérique, collectif vide, collectif 706 ou 512 à l'ouverture.

## Réponses aux questions
- Le code fait ce que dit la fiche. La banque reprise et le 471000 restent des causes globales et chacune nomme sa pièce, lue en config (texteLeve, leve_attente). La DK sort des causes globales seulement si toutes ses conditions sont lues ; sinon elle reste globale avec sa raison.
- Aucune case qui dépend d'un doute ne sort « juste » dans mes essais. Avec une seule cause globale, 0 case juste (causes-1, 2, 7). Avec la DK limitée, 068, 175, 096, 110, 176 et 180 sont « à prouver ». Les cases sans lien (084, 218, 242) restent justes : c'est la panne du test.
- La DK ne peut pas être limitée si une condition n'est pas lue : lignes illisibles, comptes différents, plus de deux lignes, montants inégaux, même auxiliaire, ligne hors auxiliaire, collectif non lu, collectif double, collectifs différents, collectif sans case. Dans chaque cas, la pièce reste globale. Les gardes existent toutes, mais trois n'ont pas de test.
- Le choix de ne pas poser la cause DK sur le résultat est juste. La pièce n'est pas écrite au journal, donc elle n'est pas dans la balance. Son effet sur le collectif est nul, et ses deux lignes sont sur des comptes de tiers : aucune case de charge ni de produit n'est touchée. 310 ne somme que les classes 6 et 7, et 136 vient de 310. Les totaux qui somment 068 et 175 (096, 110, 176, 180) reçoivent bien la cause par « dépend de ». Le contrôle actif = passif est calculé sur la balance : il n'est pas touché. Aujourd'hui 310 et 136 sont de toute façon « à prouver » (écriture d'IS attendue).
- Aucune valeur réelle ajoutée : ni montant, ni nom de client, ni numéro de compte bancaire. Montants et auxiliaires des tests sont inventés. « BRED », 512002 et 471000 étaient déjà dans la config ; ce sont un nom de banque et des numéros du plan comptable. valeurs-privees : vert.
- Aucune valeur déduite. Le collectif est lu dans les lignes d'ouverture du journal (texte exact de l'auxiliaire), jamais pris dans un alias ni déduit d'un nom. Aucune égalité de montant n'est prise comme preuve (causes-2).
- Versions bonnes : liasse-entite-31 → 32 et liasse-attente-2 → 3, sur origin/recette (31 et 2), qui est contenue dans la branche. Aucune autre branche récente ne porte une version 32.
- Règles du dépôt : forme-journaux (.statuts[].leve et .statuts[].lignes ajoutés, empreinte changée) vert ; regles-reglages-valeurs vert ; INDEX-FICHIERS et cartographie verts (aucun fichier nouveau dans les dossiers suivis) ; inventaire vert.

## GRAVE
Aucun.

## MOYEN
1. tests/fci-34-causes.test.js:97-110 : le piège « ligne hors auxiliaire », demandé nommément par la fiche (preuve_de_fin), n'a pas de test. Si on retire la garde compta/faits/liasse-entite.js:150, aucun test n'échoue.
2. compta/faits/liasse-entite.js:141 : la garde « un seul sens par ligne » n'a pas de test. Sans elle, une pièce [A débit 100 ; B débit 50 et crédit 100], qui n'est pas équilibrée, serait limitée au collectif, et aucun test n'échoue.
3. tests/fci-34-causes.test.js:44 et 86 : l'assertion sur RESULTAT (310, 136) ne prouve rien. Ces cases sont déjà « à prouver » sans aucune cause (écriture d'IS attendue, lot C2-3) ; elle ne protégera rien le jour où l'IS sera écrit. À dire franchement ou à retirer : le résultat ne dépend pas de la pièce.

## FAIBLE
1. compta/faits/liasse-entite.js:152 : si le collectif lu à l'ouverture est vide (compte ''), la raison affichée est « comptes cités sans case : null ». La pièce reste globale, donc le résultat est sûr, mais le texte est faux.
2. compta/faits/liasse-entite.js:155 (« collectif sans case ») et :276 (branche auxiliaire de M3) : aucun test n'échoue si on retire ces lignes.
3. compta/faits/liasse-entite.js:264 : un auxiliaire dans une pièce mixte n'est rangé que si le statut porte ses lignes. Avec un jeu de journal d'avant le lot, l'auxiliaire est ignoré sans bruit, comme avant le lot : ce n'est pas un recul, mais la condition ne sert à rien (collectifLu n'a pas besoin des lignes).
4. compta/faits/liasse-entite.js:257 : « acte de TUP ou annonce légale » est écrit en dur pour toute pièce entre deux auxiliaires, même quand ce n'est pas une TUP.
5. compta/faits/liasse-entite.js:120-127 : seule l'ouverture est lue. Un auxiliaire rattaché à un autre collectif dans une écriture de l'année n'est pas vu. M3 ne couvre que les statuts à prouver, pas les écritures prouvées du même auxiliaire. Aucun cas réel connu.
6. Aucune limite au compte du collectif : avec un collectif 706 ou 512 à l'ouverture, la pièce serait limitée. Le résultat reste cohérent (effet nul sur ce compte), mais on pourrait réserver la limite aux comptes de tiers.
7. En ligne : la DK ne sort des causes globales que si le journal FCI 2025 est recalculé avec les champs lignes et leve. Un journal figé ou d'avant le lot la garde globale (« lignes illisibles »). C'est le côté sûr, mais il faut le regarder au contrôle en ligne.
8. Règle 15 du plan : la ligne d'avancement dans docs/PLAN-RECONSTRUCTION-AVANCEMENT.md n'est pas encore écrite. Elle peut venir avec la fiche de fin (docs seulement).

## Relecture complémentaire

Verdict : pro (0 GRAVE, 0 MOYEN).

Relu : `git diff 28940f4ce6aab5ecab38a737aa25308faee7d0d2..06c1f1bcd1de17c5e93c3c0e2bcbfbc0d887dbaa`. Le commit 06c1f1bcd1de17c5e93c3c0e2bcbfbc0d887dbaa ne touche que tests/fci-34-causes.test.js (7 lignes ajoutées). L'autre commit de l'intervalle (ff39edfc) n'ajoute que docs/essais/LOT-FCI-34-causes-1.json. Aucun code de compta/ n'a changé.

Points :
1. Les gardes visées sont les bonnes. Deux pièges « ligne hors auxiliaire » visent compta/faits/liasse-entite.js:150 : code tout en chiffres sans case (« 000017 ») en débit puis en crédit, avec une ligne d'ouverture qui le porte en auxiliaire sur le collectif. Deux pièges « lignes illisibles » visent la condition `(l.debit > 0) !== (l.credit > 0)` de :141 : une ligne à la fois au débit et au crédit.
2. Jumeau conforme : chaque piège passe par la boucle causes-4, qui refait la pièce DK() conforme et exige 0 cause globale et au moins une case juste. Ce jumeau est commun à tous les pièges, mais il ne diffère que par l'élément gardé.
3. Essai avec la garde retirée, dans une copie (/tmp/l34c-mut, au commit 06c1f1bc) :
   - sans :150, les tests 17 et 18 échouent : des cases sortent justes, donc la pièce est limitée ;
   - sans le « un seul sens » de :141, les tests 19 et 20 échouent ;
   - le test 19 échoue parce que des cases sortent justes ;
   - le test 20 n'échoue que sur le texte de la raison (« deux auxiliaires distincts attendus »). La garde suivante garde déjà la pièce globale.
   Chaque garde a donc au moins un test qui prouve son effet, pas seulement sa raison (MINEUR : le test 20 ne vérifie que la raison).
4. Dans /tmp/l34c, `node --test tests/fci-34-causes.test.js` donne 27 tests, 27 réussis, 0 échec.
5. Dépôt public : les tests n'ont que des valeurs inventées (CLIA, CLIB, 000017, 10000, 5000). MINEUR, hors du commit de tests : docs/essais/LOT-FCI-34-causes-1.json donne du contexte réel sans montant :
   - le nom de la banque et une date de solde ;
   - la prévoyance Madelin du gérant ;
   - un virement vers une ancienne société en redressement ;
   - un relevé rangé dans un dossier d'impôts personnel.
   La fiche de lancement du lot porte déjà ces éléments. Il reste à voir s'ils doivent rester publics.
6. Remarque : l'arbre de /tmp/l34c porte une modification non commitée de docs/essais/LOT-FCI-34-causes-1.json. Elle n'est pas de ce relecteur, qui n'a rien modifié dans /tmp/l34c.

## Relecture complémentaire 2

Verdict : pro (0 grave).

Plage relue : `git diff 06c1f1bcd1de17c5e93c3c0e2bcbfbc0d887dbaa..d85c7995af33e93d10d9c5b65de03fb274509ff4`.

1. Périmètre : le diff ne touche que docs/essais/LOT-FCI-34-causes-1.json (3 lignes changées, 3 retirées). Aucun code.
2. Champ `code` : il vaut 06c1f1bcd1de17c5e93c3c0e2bcbfbc0d887dbaa. C'est le commit qui ajoute les tests MOYEN 1 et 2 (tests seulement, aucun code de prod).
3. Les résultats décrits correspondent aux tests de tests/fci-34-causes.test.js à 06c1f1bc :
   - MOYEN 2, lignes 115-116 : les pièges [CLIA débit 10000 ; CLIB débit 5000 et crédit 10000] et [CLIA débit et crédit 10000 ; CLIB crédit 10000], en centimes, donc 100 et 50 comme dans la fiche. Le test attend « lignes illisibles », aucune case juste et un jumeau conforme limité.
   - MOYEN 1, lignes 112-113 : le code 000017, au débit puis au crédit, est lu en auxiliaire du collectif à l'ouverture. Le test attend « ligne hors auxiliaire », la cause globale et aucune case juste.
   - Lancement : `node --test tests/fci-34-causes.test.js` donne 27 réussis et 0 échec.
4. Pannes rejouées sur une copie jetable de 06c1f1bc (worktree supprimé ensuite) :
   - sans la condition « un seul sens par ligne » (liasse-entite.js:141), les deux pièges « lignes illisibles » nouveaux échouent (25 réussis, 2 échecs) ;
   - sans la ligne « ligne hors auxiliaire » (liasse-entite.js:150), les deux pièges 000017 échouent (25 réussis, 2 échecs).
   Les numéros de ligne cités sont exacts.
5. Données réelles : le diff n'ajoute aucun montant, nom ni numéro réel. 000017, CLIA et CLIB sont inventés. 411000 est un compte générique du plan comptable. Les montants 100 et 50 sont ceux des tests. Les éléments réels déjà présents dans le fichier avant ce diff sont hors de cette plage : voir le point 5 de la relecture précédente.
