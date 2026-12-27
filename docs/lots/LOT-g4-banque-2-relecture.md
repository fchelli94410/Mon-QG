Verdict : pro

Lot g4-banque-2 (étape 77, morceau g4, second petit lot), relu par un agent indépendant (a3d7b51a84f3a15a6) en lecture seule.
Base : c31aceb3913b905550569d7be7644215af60fc9a
Relu : 0a0c07c057a431b8ad3d37d1037ab75184d79932 (essais, docs seulement ; code relu 49af6fd6f99eb7ed1c81115ddafadfbcc14e3bed)

GRAVE : aucun. MOYEN : aucun.
FAIBLE :
- compta/preuves/journal-lmnp.js:113 et :179 : une raison vide rendue par le juge des virements afficherait le texte par défaut avec le code cause-inconnue ; cas impossible aujourd'hui (deux sorties seulement, garde testée) et prudent (cause-inconnue bloque).
- tests/g4-banque-2.test.js : décision, pièce reliée et échéance partagée ne sont pas testées une par une dans ce fichier ; couvertes par le code (aucun codesBanque sur ces chemins, pose sur statut final a-prouver) et par les tests existants verts.
- tests/compta-lotA77g1.test.js:73 : titre « journal-lmnp-19 » antérieur au lot.

Vérifié : achatCarte ne lit que c.codes (aucune fuite des codesBanque vers les achats de carte) ; lignes lettrées, partagées et prouvées sans cause ; chaque code vient de sa branche, jamais du texte relu ; cause-inconnue ajoutée aux seules lignes de ce lot, sans doublon ; statut, raison, compte en face, montants et balance inchangés ; seules les 4 lignes de tests déclarées changent ; fichiers sous 700 lignes ; aucune valeur réelle dans le dépôt.
Commandes du relecteur : tests du lot, de A77ls et de g4-verdicts-1 38/38 ; controle-lot --fiche complet ; tsc et eslint 0 erreur ; tous les tests du journal LMNP réussis, 0 échec.
Avis complémentaire sur la ligne A77ls:48 ajoutée à la fiche avant le code (acb6835e2730a4969) : « pro ».
