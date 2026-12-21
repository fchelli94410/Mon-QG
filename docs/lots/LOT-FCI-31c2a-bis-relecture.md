Verdict : pro

Lot FCI-31c-2a bis (21/12/2026) : le robot « Journal de banque » (run 50862061673) mettait 15 des 19 notes de frais et relevés de km de l'exercice « à prouver ». Causes lues sur les vrais fichiers et corrigées dans compta/faits/note-frais.js (version note-frais-v2) : feuille « clients » d'un classeur lue comme des trajets (seule la feuille de l'en-tête est lue) ; total km × taux gardé au millième par le tableur et imprimé au centime (arrondi demi vers le haut, millièmes en champ) ; en-têtes à année sur 2 chiffres, mois abrégé, deux mois, mot « Déplacement » ; « Virement le jj/mm » qui n'est pas une dépense ; espace insécable dans « 6 .10 » ; date sans année hors des mois imprimés gardée sans date (jamais d'année supposée). Le journal du robot compte les documents par raison (phrases fixes, sans nom ni montant).

Base : aadbc93bf99e2fbdb41cb5a60e1ea18c4e091d73
Relu : 6a20f926f7ee541d767a0756c22fd3e0ebc69e58

Relecteur indépendant : agent aa37de1b2d57aaba8 (Sonnet), lecture seule, 1 relecture. GRAVE : 0. MOYEN : 0.
FAIBLE reportés au lot 31c-2b-1 : un montant à 2 chiffres suivi de « .50 » peut être pris pour une année d'en-tête (attrapé par le contrôle du nom du fichier) ; message « plus de 3 décimales » aussi pour un total négatif ; date avec année antérieure aux mois imprimés acceptée (année imprimée, comportement d'avant).
Essais du relecteur : arrondi au millième sans bruit flottant, feuilles séparées, « Virement le » en fin de texte, lignes sans date triées, faits conformes à api/_faits.js, aucune valeur propre à l'utilisateur.
