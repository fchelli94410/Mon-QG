Verdict : pro

Base : 500c378dabaffb246ab7bef500e415c44440cae2
Relu : ebce171c071a733bc4be0cc13c24f5c6edb303f5

0 GRAVE, 1 MOYEN ; 122 essais ciblés sur 122 verts.

MOYEN : la fiche de lancement nomme la clé « base-journal-verifie:<année> » ; le code écrit « base-journal-controle:<année> ». Le contrôle en ligne doit lire la vraie clé (écrit dans la fiche de fin).
FAIBLE : fiche de validation illisible : la réponse n'a pas de champ « verifie » ; le robot dit un écart, l'écran refuse (409).
FAIBLE : la seconde tentative d'annulation de la trace, à la fin du passage, n'est pas essayée.
FAIBLE : l'écriture du journal ratée n'est pas essayée.
