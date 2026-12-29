Verdict : pro

Relecture indépendante du lot FCI-164-controle-1 (29/12/2026). Le relecteur n'a écrit ni le code, ni la fiche, ni l'avis avant code.
- base : b4e6ac1394867f47fdd42cb66ee4736da54a4162
- relu : 7c0b7986928565d05e11b6c494a01735d4e9f230 (fiche 6cb183f71, docs seulement, inchangée depuis ; code 090297a81ba1719665584a45b131e8a1c2591a09 ; essais 7c0b7986, docs/essais seulement)

Bilan : 0 GRAVE, 2 MOYEN, 3 FAIBLE.

## Ce qui a été lancé (worktree détaché en lecture seule, TZ=Europe/Paris)
- `node scripts/reglages-prives.mjs --essais` : 15 réglages inventés.
- `node scripts/controle-lot.mjs --fiche docs/lancements/LOT-FCI-164-controle-1.json` : fiche complète.
- Les 16 fichiers de test changés par le lot, plus d72*, lmnp*, prets*, valider*, compta-faits : 803 tests, 781 passés, 0 échec (22 sautés).
- `npm test` complet : syntaxe OK, eslint 0 erreur (1 avertissement dans api/_compta_preuves.js, hors du lot), tsc OK, puis 10 112 « ok » et aucun « not ok » avant la limite de 580 s de ma commande. La fin de la suite n'a pas été vue ici ; l'auteur annonce 12 342 / 0 dans les essais.
- J'ai recalculé moi-même les 12 empreintes de tests/causes-prets-1.test.js, avec « journal-16 » remis à « journal-15 » : toutes égales aux empreintes de la base, et aucun jeu ne porte controles.emprunts. Le seul champ qui change est `moteur`. Le changement est justifié.
- Essai de cassage écrit à part (/tmp, valeurs inventées) : voir M1.

## Points demandés
1. restant-du-entite.js lit `t.lecture.echeances`, fourni par annuelsControles (faits rangés, un seul document contrôlé de l'exercice, documents à prouver exclus). Il n'y a pas de 2e lecture. La route fait un seul appel, partagé avec l'épargne (api/_compta_journal_entite.js:172). Il n'y a pas non plus de 2e calcul : le restant est lu sur l'échéance, jamais recalculé. La règle est copiée de lireCapitalRestant au lieu d'être mise en commun. L'avis l'admet (texte contre faits), un renvoi est écrit dans les deux fichiers et le test 164-M1 rejoue les deux fonctions sur 6 séries. Les deux refus M1 sont recopiés mot pour mot : « aucune échéance avant celle retenue : restant non contrôlable » et « tableau arrêté avant la fin de l'exercice ». Le refus « déblocage » est déclaré sans objet, avec sa raison écrite. Le module est même plus strict que LMNP : la 1re échéance seule est toujours refusée.
2. Statut global (restant-du-entite.js:123) : « egal » demande aucun refus, au moins un compte, et tous les comptes à « egal ». La liste des comptes contient chaque compte /^16(?!5)/ de la balance. Un compte sans prêt au réglage donne « tableau-non-lu », et le 1688 aussi (ligne 101). Un compte 16 hors réglage ne peut donc jamais donner « egal ». Vérifié par lecture et par les tests 164-12 et 164-14.
3. Aucun « egal » à tort sur les cas demandés :
   - tableau d'un autre exercice : doc null, donc « non rangé » ;
   - échéance mal choisie : dates en texte ISO, choix ≤ 31/12, dates en double refusées ;
   - prêt remboursé : restant 0 seulement si le tableau est soldé, et un remboursement anticipé donne un écart ;
   - deux prêts : somme, et un seul tableau lu donne « tableau-non-lu » ;
   - 165 exclu ;
   - 164 nul : solde 0, jamais −0.
   Seule réserve : M1.
4. Le statut « repris-n-1 » du 164 ne change pas : le module est pur, ne fait que lire, et seul `j.controles.emprunts` est ajouté (tests 164-J1 et J2). LMNP ne change pas : grand-livre-entite-1 donne un journal LMNP identique octet pour octet hors version. CHELSY ne change pas : pas de réglage, et pas de compte 16 dans la balance 2025 selon la préparation (164-J3, 164-R1).
5. Les 13 tests figés à journal-16 et les 2 empreintes de forme : seule la version change, c'est justifié. Les 12 empreintes de causes-prets-1 ont été vérifiées comme décrit plus haut. Le test anti-contournement de tests/compta-faits.test.js n'est pas modifié par le lot. Le préfixe est écrit en expression régulière (restant-du-entite.js:26) et ne sert qu'à lire une preuve, jamais à écrire une clé. C'est déjà la forme utilisée par compta/preuves/preuve-case.js:31. Le test n'est pas affaibli. La preuve « fait:… doc:… » est bien posée sur la jambe 164 (compta/faits/journal.js:145), donc le contrôle « autre tableau » s'applique vraiment.
6. Valeurs réelles : config/journal-entites.json › entites.FCI.emprunts ne contient que des identifiants (fci-pret-ca, pret-pge) et le compte 164100, qui étaient déjà dans le dépôt avant le lot. Il n'y a ni numéro de prêt ni montant. Les tests utilisent des dates 2030-2031 et des montants inventés de moins de 4 chiffres en euros. Une seule exception : M2.
7. Les 20 cas réels de la fiche sont recopiés mot pour mot dans les essais, et 20 sur 20 sont conformes. Les pannes ont leurs tests : illisible (164-19), service saturé (164-R2, M5), donnée absente (164-7 et 164-14).

## GRAVE
Aucun.

## MOYEN
- M1. compta/preuves/restant-du-entite.js:88-95 : le réglage refuse un prêt en double, mais pas une même entrée (un même tableau) déclarée pour deux prêts. Démonstration avec des valeurs inventées : `reglage [{pret:a, compte:164100, entree:t1}, {pret:b, compte:164200, entree:t1}]`, deux soldes égaux au restant de t1, donne 164100 « egal », 164200 « egal » et un statut global « egal ». Le même tableau est compté deux fois. Sur un même compte, le restant est doublé. Avec la config réelle d'aujourd'hui, ce n'est pas atteignable (FCI n'a qu'un prêt au classement). Un copier-coller lors de l'ajout d'un 2e prêt suffirait pourtant, même si un faux « egal » demanderait en plus une coïncidence de montants. À corriger dans un lot suivant : refuser une entrée (ou un document) citée par deux prêts.
- M2. docs/essais/LOT-FCI-164-controle-1.json:8 : « échéance retenue du [valeur réelle retirée] » est une date d'échéance réelle, dans un dépôt public, alors que la consigne l'interdit. Le jour du mois était déjà public (config/classement-entites.json : « [valeur réelle retirée] »), donc le risque est faible. Écrire plutôt « dernière échéance de l'exercice ». Comme la branche est déjà poussée, la date reste dans l'historique.

## FAIBLE
- F1. api/_compta_journal_entite.js:172 : annuelsControles lit toutes les entrées annuelles et contrat de l'entité, alors que seule l'entrée du prêt sert ici. Sans effet pour FCI, qui l'appelait déjà pour l'épargne (od.interets_suivants.annuel est réglé) ; à noter pour une autre société.
- F2. restant-du-entite.js:123 : `deBalance.every(...)` est toujours vrai, puisque la liste des comptes est faite à partir de deBalance. C'est sans danger : redondance défensive.
- F3. Prêt soldé avant l'exercice, ou 1688 dans la balance : toujours « non-egal ». C'est prudent et voulu (point ouvert 1 de la préparation), mais l'écran restera bloqué tant que le fil Sécurité n'aura pas tranché. Les essais ne listent que les cas, pas les pannes ; les pannes seront à prouver dans le champ `fin` de docs/lots/LOT-FCI-164-controle-1.json.


Note de copie (auteur du lot, 29/12/2026) : rapport recopié du dossier du projet (refaire-zero/fci/LOT-FCI-164-controle-1-relecture.md), verdict, constats et SHA inchangés ; les valeurs réelles de la société citées par le relecteur (date d'échéance, jour du prélèvement) sont remplacées par « [valeur réelle retirée] », pour qu'aucune n'entre dans le dépôt public (règle 11 du plan, ordre du fil Sécurité). Original intact hors dépôt.
