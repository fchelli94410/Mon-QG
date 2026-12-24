Verdict : pro

Base : 680538b1ee04519622b7c4dbd2ca52597b05a347
Relu : 7ec0cac9ed1074f9c55cfd99e7f74a3347d497f8

Quatre lectures par quatre agents neufs qui n'ont pas écrit le code :
- agent a7a2777256a83dad3, « pro », 0 grave, 2 moyens, sur c6b0d0f320e0cb98c709e836b2dc8c2bb011375c ;
- agent a824434b3b44f2a14, « non », 0 grave, 3 moyens, sur fa7dbef1de42aef857697b5e37ddc46e3c5ff799 ;
- agent a513423c945de2c72, « pro », 0 grave, 0 moyen, sur a8c6c519f56c42550e069959e30740500cd9dc3d ;
- agent aa160d2c51d9e41e6, « pro », 0 grave, 0 moyen, sur la version relue ci-dessus (réunie avec la recette ; le serveur lit le réglage par api/_config.js).

Moyens corrigés : des noms de FEC de l'année n'étaient pas reconnus (année suivie d'un mois, en fin de nombre, collée à un mot), un FEC du loueur dont le nom cite une société était écarté, et deux preuves d'essai étaient insuffisantes. Tout nom qui porte « FEC » et l'année est maintenant à vérifier, sauf le nom convenu d'un autre exercice et celui d'une autre société ; dix-huit noms sont dans les essais.

Faibles, laissés : un nom où « FEC » est collé derrière une lettre, ou dont l'année n'est que dans la date de rangement, est dit absent. Le SIREN du loueur n'est pas dans les réglages : un FEC au SIREN d'une autre société rangé dans son archive bloque, du côté sûr. Les virements internes sont dits justes quand il n'y en a aucun. L'exception de tests/reglages-prives.test.js nomme le robot et la fin de l'expression, pas le fichier de réglages.

À suivre, hors du lot : l'ouverture 2027 se lira dans les écritures de l'appli, puisque le FEC 2026 n'est jamais rangé ; acquisitions, limite 39 C et liasse 2026 se calculent encore depuis le FEC de l'année ; la validation du journal exige encore la comparaison.

Vérifié par les relecteurs : ancien et nouveau robots lancés sur 2025 devant la même appli simulée, mêmes appels, mêmes textes, mêmes valeurs signées ; en 2026 un seul écart en moins par robot, les autres gardés ; rien écrit en base une année sans cabinet.

Non vérifié : vraies données, vrai OneDrive, passage 2026 en ligne.
