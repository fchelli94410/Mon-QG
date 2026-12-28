Verdict : pro

Relecture indépendante du lot rf-lignes-2 (étape 34, liasse FCI 2025 : lignes du cadre B de la 2033-B), 28/12/2026. Relecteurs neufs : aucun n'a vu les relectures de rf-lignes-1, aucun n'est auteur du code, de la fiche ou de la règle.

- base : 5b36597bbe1f36588745fea4c3cb98722ba0b6d0
- relu : fba75bf93417a0ea4dc39b848ca83d355be93e71

Trois relectures couvrent base..relu :
1. Code, agent adca238f2a311e42f : 5b36597bbe1f36588745fea4c3cb98722ba0b6d0..936272b9f6e6cab1e624fae53e55ec081882ffcb (fiche c5342a45, code 29e4af09 et d2cde143, essais 936272b9). Verdict « pro », 0 GRAVE.
2. Complément (journal des règles), agent a7ef85463c505e5b2 : 936272b9f6e6cab1e624fae53e55ec081882ffcb..a1637989f2d347c83053d8717537e99ca915c3a2 (règle is-cadre-b-montants dans config/decisions-compta.json, rapport d'expert docs/lots/LOT-rf-lignes-2-regle.md, ligne de tests/regles-choix.json, essais rattachés). Verdict « pro », 0 GRAVE, après un premier « non » d'un autre relecteur neuf (aaae2e295cc87a7e7) sur 936272b9..f60b3cfc, noté dans « refus ».

## 1. Code (résumé fidèle du rapport de adca238f2a311e42f)

Contrôlé : montant seulement à sources lues et égales (journal de l'appli et grand livre du cabinet, même débit, aucun crédit, ligne du cabinet non reprise, aucune écriture prise en partie) ; 0 seulement si les deux sources sont lues, lisibles, avec mouvements et grand livre équilibré, sans aucun compte des préfixes de la case ; lignes nulles, montants non entiers et grand livre déséquilibré tenus pour source partielle ; 695/699 crédités en 350 seulement ; dons et notaire non doublés (sauf_motif) ; repli 67/77 ; somptuaires toujours présents en 330 ; 249 jamais additionné à 251. Tests lancés : tests/lignes-cadre-b.test.js 40/40, suite ciblée liasse, chelsy, corrections, fci, e48, reprise, journal-entite à 0 échec.

MOYEN (lot suivant, aucun chiffre faux aujourd'hui) :
- la boucle des comptes renommés (correspondance du grand livre) ignore « sauf » : un compte renommé vers 63514 serait chiffré ; aucune correspondance de ce genre n'existe aujourd'hui ;
- un compte 21 ouvre 8 lignes « dont » sans montant en 350, et 6125 des lignes en 251 et 249 : lignes « à prouver » en trop, jamais un 0 ;
- raison de la case mère 350 trompeuse quand seules des lignes « dont » existent ;
- sauf_motif « don » écarte aussi des écritures 6713 qui ne viennent pas du don (ligne à prouver manquante possible, jamais un 0 : la case garde la ligne du don).
FAIBLE : 213 vu seulement en à-nouveaux donne 0 en 251 avec un texte inexact ; ligne « non lu » pas ajoutée à toutes les cases ; écritures non itérables font planter ; une ligne du grand livre à plusieurs comptes de l'appli donne son débit entier à chacun ; limites des cas 39 et 41 écrites seulement dans la fiche.

## 2. Complément (rapport de a7ef85463c505e5b2)

Les quatre remarques du relecteur précédent sont réglées : le « choix » dit les exceptions réelles du code (63 hors 631, 633, 63511 à 63513 ; 68 hors 6811, 6812, 6871 ; 21 débité dans l'exercice) ; préfixes comparés case par case à config/liasse_is.json › cadre_b, aucun 0 permis par le code et interdit par le texte ; montants conformes (695 et 63514, sources égales, aucun crédit). La panne de tests/regles-choix.json (« (b.credit || 0) === 0 && Number » → « true && Number ») fait échouer cadre-b-7. Passage vérifié mot pour mot dans la notice 2033-NOT-SD 2026 (cerfa 50448#28, PDF du 17/02/2026). Tests : lignes-cadre-b + compta-lot51e 50/50.

MOYEN (à écrire au prochain lot de la règle) :
- le texte dit « seules deux réintégrations sont chiffrées » alors que corrections-fiscales.js chiffre déjà notaire, don, quotes-parts de SCI et réduction mécénat par d'autres choix « pro » (chelsy-notaire-frais, chelsy-don-reintegre, chelsy-corrections-qp-sci) : à lire « parmi les lignes tirées des comptes » ; aucun chiffre faux ;
- 251 : côté grand livre du cabinet, tout débit d'un 21 (à-nouveaux compris) bloque le 0 : plus de lignes à prouver, jamais un 0 faux.
FAIBLE : 249 refuse aussi le 0 quand un 21 est entré (plus prudent que le texte) ; CGI art. 213 cité sans relecture du texte en vigueur (Légifrance refusé par le réseau ; réserve de l'expert).

## 3. Fusion de la recette (rapport de a8ab9740ca81bf6e3)

Relu : a1637989f2d347c83053d8717537e99ca915c3a2..fba75bf93417a0ea4dc39b848ca83d355be93e71 (fusion 3dc7518b9064bc26e121a61786e9ca29e29aa0a3 de origin/recette, puis fba75bf9 : SHA des essais seulement). Fusion refaite à part et comparée : seuls les 4 fichiers en conflit diffèrent de la fusion automatique (docs/PLAN-RECONSTRUCTION-AVANCEMENT.md : les deux lignes gardées ; tests/chelsy-c2-2c6.test.js, tests/chelsy-c2-rf28.test.js, tests/fci-repris-depose.test.js : version de la recette, tests de version C2-2c6-0, rf28-5, repris-0 retirés par tests-inutiles-1, listés dans docs/essais/tests-inutiles-1.json). Rien du lot perdu ; version liasse-entite-24 encore vérifiée par quatre fichiers de tests ; aucun conflit de sens avec le code de la recette (lignes-cadre-b.js, liasse-entite.js, liasse_is.json, decisions-compta.json non touchés par elle ; regles-choix.json sans doublon). Tests : 65/65 puis 103/103. Verdict « pro », 0 GRAVE, 0 MOYEN. FAIBLE : commentaire de la version 24 (compta/faits/liasse-entite.js:21) qui cite rf-lignes-1.
