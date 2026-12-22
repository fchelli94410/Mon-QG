Verdict : pro

Lot A-4c (actions 19 et 20 : prêts Montévrain et Saint-Maurice 2025), plage relue :
base e59ebea7fc89a6511d684275294800c02bba3591
relu d1a5906f427d1ec4a9b7e7dc7fec2549cfec138b

1re relecture (a6d77ebbb2dfdb737) : « non » (G1 ligne de capitalisation acceptée avec intérêts et frais non nuls, double compte ; M1 attestation à 0 acceptée ; M2 raison d'écart sans contrôle ; M3 texte faux sur le taux ; M4 chemin de dossier sensible dans la config). 2e relecture (a025c2f9b14c8b1d9, modèle Sonnet) de 7499203a..f18d64a1 : « pro », 0 GRAVE ; 144 tests sur 144. Les commits ont ensuite été réunis en un seul (242ddd41, arbre identique à f18d64a1 sauf une ligne de test) pour retirer le chemin sensible de l'historique ; relecture rapide du delta (a697c7d647046d4a0) : « pro ». npm test complet côté auteur : 0 échec ; essai sur les vrais tableaux = attendu écrit avant le code.

MOYEN reporté : case 294 pourrait être « prouvée » avec une dette « à prouver » si la quote-part de Saint-Maurice devenait prouvée : à corriger avant de renseigner cette quote-part (non atteignable aujourd'hui).
FAIBLE reportés : borne d'arrondi selon le nombre de décimales du taux ; échéances à intérêts nuls après la somme versée ; ligne manquante non détectée dans le lecteur bred ; explication du taux du cabinet écrite à l'affirmatif.

Report sur la tête de recette e59ebea7 (un lot FCI avait pris la version juge-is-a3c du juge IS ; ce lot passe à juge-is-a3d, empreinte FCI gardée) : relectures rapides a5baedda2def2c8cf (« non » : empreinte FCI écrasée, corrigée) puis a9f4038d4f432f00d (« pro ») de e59ebea7..d1a5906f : mêmes changements que 7499203a..242ddd41 aux seules versions près. npm test complet 6428 tests, 0 échec.
