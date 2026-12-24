Verdict : pro

Base : ce0d071e3a8715f04f48e7916cdea58034e82ab0
Relu : 742b1180d8eef14e091776e305694d2a22650b57

Deux relectures indépendantes, en lecture seule. La première a porté sur b34682cac5f1b629142a5242b0c9f01a98cee649 (verdict pro, 0 GRAVE) ; ses deux MOYEN (bloc d'erreur caché compté avec Playwright 1.49.1 ; protections sans essai) sont corrigés dans 742b1180. La seconde a relu tout le lot :

GRAVE : aucun.

MOYEN
1. robots/ecrans.mjs:80-81, faux vert ouvert par la tolérance des mots techniques : seul le premier mot est examiné, et il est cherché n'importe où dans les réponses. Essais : « undefined » dans une donnée, puis « NaN € » écrit par la page = bon. À corriger dans le lot suivant, avant que le robot tourne seul : examiner tous les mots et comparer le nombre à l'écran au nombre dans les réponses.

FAIBLE
1. robots/ecrans.mjs:54-55 : retirer l'interception du tri, de l'image d'un papier ou le blocage des service workers ne fait tomber aucun essai lancé ; la mention « tri et image jamais demandés » de l'essai ne le prouve donc pas.

Protections retirées une à une sur copie, un essai tombe pour chacune : erreur JavaScript, messages visibles et « :visible », 5xx d'un autre appel, POST bloqué, autre origine bloquée, code de la page, texte technique, repère, faux service de notifications.
Vérifié : 32 essais sur 32 en 90 s ; six lancements en parallèle sans échec ; journal public limité à deux phrases fixes ; ni écriture ni cookie envoyé à une autre origine.
Non fait : aucun passage réel contre l'appli en ligne.
