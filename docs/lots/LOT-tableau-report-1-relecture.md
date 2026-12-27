Verdict : pro

Relecture indépendante du lot « tableau-report-1 » par l'agent a0328851293bc994e (n'a pas écrit le lot, lecture seule).
base = d699a4b737218c3b552aa4a2d4d5ecb352d6629b
relu = c52abc76f6e38b471b318264ba4395961e2270c7

Lancé : node --test tests/compta-tableau-reporte.test.js tests/inventaire.test.js tests/compta-lotA28a.test.js : 46 tests, 46 réussis ; eslint et tsc sans erreur ; controle-lot --fiche : complète. Ordre des commits respecté (fiche seule, code, essais seuls).

Conformes : égalité stricte et sens des soldes (débit − crédit ; +valeur sur 21x, −amortFin sur 28x ; 21 créditeur ou 28 débiteur refusé) ; conversion en centimes sans faux refus sur 25 000 montants à 2 décimales, 1000.001 et 1.005 refusés ; refus entier sans tableau partiel ; liste fermée config ↔ code ; entrées non modifiées ; comptes en chaîne exacte, classe 2 inconnue ou double refusée ; lignes « repris », jamais « prouvé », dotation null, terrains dotation 0, dotationsJours refuse le résultat ; rien de déduit entre fichiers (l'ouverture ne sert que de contrôle) ; aucun montant réel, nom ni compte bancaire au dépôt ; 112 lignes ; chaque cas de la fiche testé et essayé.

Aucun GRAVE.
MOYEN (reportés au lot suivant, qui touche ce fichier) : tableau-reporte.js:70 et 87, débit ou crédit absent d'une ligne d'ouverture remplacé par 0 (exiger des entiers, sinon « ouverture-illisible ») ; l.102, sorties N-1 illisibles écartées sans limite (écrire « sorties-n-1-non-lues » ou refuser).
FAIBLE : compte d'ouverture non numérique ignoré par le filtre /^2/ (refuser tout compte hors ^\d+$) ; débit négatif accepté ; an non vérifié ; aucun compteur des lignes reprises ; limite « controle-par-compte » connue et écrite.

---
Correctif après le contrôle des valeurs de branche (ligne 81 du test : comptes inventés à 6 chiffres pris pour un montant), relu par l'agent a2af94ee68c68bff4 (lecture seule) : Verdict : pro.
base = d699a4b737218c3b552aa4a2d4d5ecb352d6629b
relu = 0f4b6d94b39babeb4f753d1e25e2d4ef1390428a
Seule la ligne 81 de tests/compta-tableau-reporte.test.js change (comptes 205, 231, 271, 291, 219, 289) ; même force (mutation de la ligne 88 du code : TR1-7 échoue) ; 10/10 verts ; essais refaits sur 00a3aba9, 13 cas = 13 cas de la fiche ; aucune donnée réelle. GRAVE : aucune. FAIBLE : compte 26 non essayé ; texte de la preuve « classe 2 » à aligner (fait).
