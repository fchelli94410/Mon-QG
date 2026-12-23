Verdict : pro

Lot fait-lu-2 (outil de rangement, lu par aucun calcul). Base : 6c1e6375977a1c5e4d3bd7dc6a5475fd6f133095. Relu : 9a14bfeb3a7c2fe0211dc5c0a367db115273b0d7.

Relecture par un agent Sonnet indépendant (a259b83d1d73a2100), en lecture seule : 23 tests sur 23 réussis, aucun GRAVE. Aucun chemin trouvé où un texte reconnu, coupé ou d'origine inconnue donne « vérifié » ; le vrai texte entier d'un PDF reste comparé.

Laissés, écrits comme limites :
- MOYEN : PDF mêlé dont la reconnaissance de caractères échoue : seul le vrai texte est rangé, sans marque (api/_pj.js). Une phrase de la page scannée est alors refusée à tort. C'est un refus, jamais un faux « vérifié ».
- FAIBLE : un test accepte n'importe quel refus pour deux lectures différentes ; texte vide et PDF « cherchable » sans test dédié.
