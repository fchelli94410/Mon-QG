Verdict : pro

Lot chelsy-cause-case : cause écrite d'une case de solde en écart (compta/faits/liasse-entite.js › causeEcartCase, liasse-entite-21).

Base : 423ce14aa2bed4fb4e6e25152d5c1bc3d0026490
Relu : 49efe18e785704bec71246050b284cfa39699478

Avant code : agent a491eb1734cd9c03a « non » (GRAVE : cause « explique » non revérifiée sur les écritures et la config du jour) ; conditions reprises dans la fiche ; agent a7214c764f3b48a6a « pro » (MOYEN : ligne à écart nul à cheval sur deux cases ; FAIBLE repris).

Code (423ce14a..ec516949) : agent a8ef8941eb6cfa2af « pro », 0 GRAVE. MOYEN : tests manquants (balance périmée, config du jour, entiers, auxiliaires, causes exclues) ; contrôle du compte mêlé redondant avec le contrôle des écarts de ligne nuls et de la somme (gardé en double). FAIBLE : correspondance du jour contrôlée sur sa présence seulement ; complément d'article lié au libellé « même cause que » ; catch global (du bon côté : sans cause) ; la case de trésorerie peut aussi recevoir la cause si elle est en écart.

Tests ajoutés (ec516949..f7eed783) : agent a04e8ccc76f2bdef2 « non » : deux tests ne tombaient pas si leur condition sautait (entiers des lignes, filtre des comptes numériques). Corrigés (f7eed783..49efe18e) : agent acd93d547f2eaf6d2 « pro », chaque condition demandée fait échouer un test si elle saute ; FAIBLE : appli_credit et gl_credit non visés seuls (gl_credit rattrapé par le contrôle du solde).

Graves : 0.
