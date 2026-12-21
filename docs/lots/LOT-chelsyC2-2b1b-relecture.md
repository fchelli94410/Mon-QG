Verdict : pro

Base : 53f6ab9dbac2d9c26da8c6aebbd4ed29019d070d
Relu : 04fb1b92d837fe63cb31c8702ddd722759a3226e

Lot Chelsy C2-2b1b (compta/faits/liasse-entite.js › casesEntite, statuts R1 des cases de la liasse IS depuis le journal de l'entité).
Historique des relectures (règle : 2 relectures au plus par lot, sinon découpage) :
- Relecture 1 (agent a59d59f0e33baad63, sur 1a47ef38) : « non ». GRAVE : totaux à 0 par défaut (journal absent, composante inconnue). MOYEN : liste des cases d'IS lue dans la config testée ; causes globales non testées une à une. Corrigé dans 2b932a87.
- Relecture 2 (agent ac50afbb5622a80f7, sur 2b932a87) : « non ». GRAVE : 2033-A 098 et 112 « juste » à 0 alors qu'elles lisent 066, 086, 094 (sans règle). MOYEN : arrondi négatif au demi-euro non testé. Le lot est découpé : ces corrections forment le sous-lot 2b1b-2 (commit 04fb1b92), relu à part.
- Relecture du sous-lot 2b1b-2 (agent a723d1464a2108776, sur 04fb1b92, module lu en entier) : « pro ».
  1. Totaux qui lisent une case non calculée : 098 et 112 « a-prouver », valeur null ; mutation retirant la correction = test 12 en échec.
  2. Demi-euro négatif : 270 = −300,50 → −301 ; Math.round à la place = test 12 en échec.
  3. Compte à prouver sans case : cause globale ; la retirer = test 12 en échec.
  GRAVE : aucun. MOYEN : aucun.
  FAIBLE : garde `if (r.cases[id])` du test 12 sur 066, 086, 094 ; filtre formulaire/cadre de estCalculee équivalent aujourd'hui.
