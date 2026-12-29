Verdict : pro

Lot entite-achat-paye-1 (Mon QG), relecture indépendante du 29/12/2026. Le relecteur n'a écrit ni la fiche, ni le code, ni les essais.

- base : 65c677cf7bca908f4b1181ca32d2af2e9b202c3e
- relu : fac7a7673bff2ef534e3f7ec76a78ffb92c828b8 (dernier commit relu : essais ; fiche aa8700e6, code 0900dfa5 puis 330e49d26920453d89d84d9486102d78d3f942f8)

Zéro GRAVE.

## Ce qui a été relu et vérifié

- git diff base..relu en entier : journal-entite.js (fonction achatsPayes et son appel), journal.js (ligne VERSION_JOURNAL seule), test nouveau tests/entite-achat-paye.test.js, quinze fichiers de tests adaptés, fiche, essais, ligne d'avancement ; rapports d'essais et de mesure hors dépôt.
- Une seule décision « payée ou non » : achatsPayes, appelée sans condition juste après relierReglements, qui exige un crédit déjà « prouve » : aucun paiement relié n'est perdu. Rien après l'appel ne remet une jambe AC à « prouve » (don, ventes, virement interne, compte d'attente). Le statut « 408 <cle> » est changé avant le calcul des comptes à prouver de la balance.
- Payée seulement si chaque jambe au crédit du compte fournisseur de config a sa ligne de banque « reliee », preuve égale par === à « num pièce », débit égal au centime ; une ligne ne sert qu'une fois ; jamais d'addition. Avoir, compte fournisseur absent : toujours « à prouver ». Aucune AC ne reste « prouve » sans paiement relié (test bloquant AP-18, qui exige aussi que les AC payées restent prouvées).
- Raison faite de faits lus : paiement non relié ; complément du solde créditeur seulement si le solde de j.auxiliaires, lu tel quel, est négatif (AP-3, solde contredit par débit et crédit : seul le solde lu compte). Constantes exportées, jamais recopiées.
- Montants, dates, comptes, nombre d'écritures, balance et auxiliaires identiques avant et après (AP-10) ; seule recompter(j) refait les statuts de balance, comme les autres marquages. Aucun second calcul d'un même chiffre.
- Tests adaptés : versions journal-12 seulement dans neuf fichiers. chelsy-c1-journal 37b-6, detail-408-ouverture (deux tests) et ouverture-societes (quatre contrôles) : l'ancien « prouve » devient « à prouver avec la raison du paiement seule ». Comme achatsPayes ne touche que des jambes « prouve », cette raison prouve que la jambe était prouvée avant la règle du paiement : l'intention (aucun doute sur la facture) est gardée, pas affaiblie. 71j-6 : le cas « paiement-non-relie » exclut toujours « lecture-ia ». Autant de lignes de contrôle ôtées qu'ajoutées dans ces fichiers.
- Empreintes FIGE de causes-prets-1 : recalculées par le relecteur (script hors dépôt), version remise à journal-10 : les douze jeux retrouvent les douze empreintes d'avant, et les nouvelles sont celles du test.
- Aucun test sauté ajouté, aucun contrôle de la recette retiré, aucun test retiré.
- Aucune valeur réelle : le contrôle des montants à séparateur sur git diff base..HEAD est vide ; fournisseur et libellés des tests déjà présents dans la base, marqués inventés.
- bash tests/syntaxe.sh : OK. tests/entite-achat-paye.test.js : dix-neuf réussis, zéro échec. npm test complet relancé par le relecteur sur fac7a767 (après 330e49d2) : douze mille deux cents réussis, zéro échec, deux cent cinquante-quatre sautés (même nombre qu'avant le lot), code de sortie zéro ; les deux arrêts « heap out of memory » du journal sont ceux d'un test de mémoire volontaire, qui réussit.

## MOYEN (lot suivant, aucun ne change un chiffre)

- M1 : le champ pieceManque est lu par compta/preuves/forme-fec.js comme « ce qui manque pour dater la pièce » ; le cas « paiement-non-relie » n'est pas dans sa liste et l'AC garde pieceDate : une AC impayée donnera l'alerte « piece-manque-et-date » dans le contrôle de forme. Aucun cas réel aujourd'hui.
- M2 : liasse-etape38 ne connaît ni le cas « paiement-non-relie » ni la raison : une AC impayée est une cause hors liste, donc bloquante. Prudent, mais à ranger dans la liste d'attente (papier nommé) au lot suivant.
- M3 : Object.assign remplace la raison et le pieceManque de l'écriture ; seules les écritures déjà « à prouver » (jamais touchées) en portent un aujourd'hui. Une AC à deux jambes fournisseur payée à moitié garde sa ligne de banque « reliee » vers une AC « à prouver ».
