Verdict : pro

Base : 195fcdb65f4c594d67b1bea9469e1afc8064b35e
Relu : b443afb9f2b0b16ceff928191c6a96dcea171d5b

Deux relectures par des agents neufs qui n'ont pas écrit le code :
- agent a2aba36d0c340815f, tout le lot jusqu'à c29792a4fd6422b0139d8e0346a3d54ad41e5cb0 : « pro », 0 grave, 0 moyen, 3 faibles, dont 2 repris ensuite ;
- agent a78de6664fa016274, tout le lot jusqu'au commit relu, avec la fusion de l'envoi du soir (fc05ce5cbe03d1efacc95fc25352f5ab36f6c18c) et ses deux conflits réglés (plan d'avancement : lignes des deux côtés gardées ; empreinte de la forme des journaux recalculée) : « pro », 0 grave, 0 moyen.

Restent, dits :
- faible : une réponse 503 sans code est dite « reponse-illisible » au journal ;
- faible : quand la liste a changé en base pendant la lecture, le journal dit « l'ancienne est gardée » : c'est la liste écrite entre-temps qui est en base ;
- faible : le branchement dans api/compta.js est vérifié par le texte du fichier.
