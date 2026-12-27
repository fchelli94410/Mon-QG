Verdict : pro

Relecture indépendante du lot sejours-nuits-1, code compris, agent adc1150646673ac86 (ni auteur, ni expert-comptable, ni agent de l'avis avant code). Les deux refus du lot d'origine sejours-autre-profil-1 lui ont été donnés dès le départ.
base : 44793a59596bf0d25c22c3430cfafc488feb2c73
relu : f290672ea0e5a21723f7c19b8608969674be2fe2

GRAVE : aucun. MOYEN : aucun.

FAIBLE
1. compta/preuves/journal-autre-profil.js:56 : séjour versé avant le 1er janvier : la ligne du compte de la plateforme dit « la part des nuits d'avant reste », alors que c'est celle de l'exercice ; l'autre raison est juste et tout reste à prouver ; cas réel de 2025 pas concerné.
2. Part nette arrondie à zéro centime : la ligne du compte de la plateforme disparaît avec sa raison ; écriture et famille restent à prouver.
3. tests/regles-reference.json, 11.2 : « un séjour à cheval est écrit en entier » ne vaut qu'à l'ouverture, dit seulement en fin de phrase.
4. tests/regles-choix.json, « dates absentes… autre doute » : l'essai ne vise que le numéro absent ; net nul ou négatif pas nommé dans la règle.
5. docs/PLAN-RECONSTRUCTION.md:390 : le reste à faire oublie la facture Booking du mois.
6. Fiche : l'imprécision sur l'extourne du 418 n'y est pas dite.

Essayé : 3 995 séjours inventés (part d'avant + part écrite = total, écriture équilibrée, commission jamais négative, arrondi exact) ; statuts et refus de partage ; 418 de clôture inchangé ; les 30 pannes posées une à une, chaque essai rougit ; chaque phrase d'explication comparée au code, les deux anciennes erreurs corrigées ; aucune valeur privée vue.
Non vérifié : npm test complet, données réelles, effet en ligne, texte officiel (repris de la lecture de l'auteur et de l'expert), perte de la lettre du versement, écart de la somme due.
