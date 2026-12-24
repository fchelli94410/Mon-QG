Verdict : pro

Lot corrections-charges-2 (24/12/2026, étape 64b, morceau a) : compta/preuves/corrections-charges.js propose, sans rien passer ni enregistrer, l'écriture débit du compte de l'exploitant (108) et crédit du 772 pour les charges comptées en trop d'un exercice clos, cas 1, 2 et 4 du choix correction-erreur-comptable. Une pièce payée au total (exercice clos plus exercice de correction) plus que sa juste dépense n'a aucune écriture : le trop-payé est une créance sur le fournisseur. Un paiement pas lu laisse l'écriture, avec les clés lues et la marque « double-paiement-pas-verifie », comptée.

Base : 7984f2c52e33231c84f53eed1c5c3aa6c1eb6402
Relu : 9d399b1e802d710c9dffb736b140c2fc08b0d23c (code 4aae52f0fc14ac266dee7426ce00a76e7e7b46a0, données d'un test changées en dcbfde63d11367f19300b542ad68c10037da6320, essais rattachés)

Avis avant code : agent a06aed51c3e7227a3, « pro ».
Relecture du code :
- agent aa8dc8283ad8a2837 sur b310a8fa : « non ». GRAVE : un second paiement dans l'exercice de correction était ignoré aux cas 1 et 2. MOYEN : paiement de l'exercice de correction accepté sans clé ; six écarts des cas 5 et 6 sortis « faits-illisibles » sans que l'essai le dise. FAIBLE : nombre non fini devenu « pas lu » ; ligne du plan absente ; nom d'un bien dans les essais. Tout corrigé et testé (a2e19820).
- agent a4caac5dc1597222c sur a2e19820 : « pro », 0 GRAVE. MOYEN : clés du paiement perdues avec la marque ; débit d'immobilisation à pièce non lue qui laissait passer l'écriture. FAIBLE : dépense lue payée par personne. Corrigés et testés (4aae52f0).
- agent af08cc0b42bb8c4c0 sur 4aae52f0 : « pro », 0 GRAVE, 0 MOYEN. FAIBLE gardés : clôture à zéro et suite non lue = marque « double paiement pas vérifié » plutôt que « paiement pas vu » (aucun cas réel) ; le résultat d'essai sur les clés ne dit pas que celle de D21 est une ligne de banque (gardé : vrai pour les 7 paiements du gérant, D21 cite sa ligne de banque) ; un ancien commit d'essais garde un nom de bien (déjà présent ailleurs dans le dépôt).
Lancé par les relecteurs : test du lot 16/16, eslint, tsc, test 51e, essai réel sur le FEC 2025 complet (8 écritures, 21 sans, un mouvement oublié bloque tout, correction déjà passée et double paiement simulés ne bloquent que l'écart visé). npm test complet : pas fini par le premier relecteur (délai), à prouver par la recette.
- agent ac267820a3522071b sur dcbfde63 et 9d399b1e (comptes de tiers du test écrits en trois chiffres pour le contrôle des valeurs privées ; essais rattachés) : « pro », 0 GRAVE, 0 MOYEN ; même sens du test, fusion de la recette sans effet sur les fichiers du lot.
