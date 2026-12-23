Verdict : pro

Lot A77a (journal en partie double du LMNP, lignes de banque, module non branché) relu par l'agent a320b42b5e0a9360a, distinct de l'auteur, sur l'étendue c5eea46d7922da421605082676b31d353da3e6d4..5f71bd2bdc53f02d5334c46d2187267c85ae17a5, en deux fois : le code jusqu'à fe4a48b383055d986b62c373dfefffdf9d3256c9, puis le dernier commit, qui déplace seulement un bloc dans config/decisions-compta.json (agent ab372e5e006998cb9, « pro » : contenu identique, ordre sans effet). Aucun défaut grave.

Première relecture (agent a61a5700ad5e17330) : « non », un GRAVE (dépense « prouvée » alors que sa pièce est d'un bien à quote-part non prouvée) et quatre MOYENS ; tous corrigés avec un test chacun.

Exécuté par le second relecteur : tests/compta-lotA77a.test.js (29 réussis, 0 échec) ; 20 000 jeux inventés au hasard, chacun rejoué dans le désordre, 0 anomalie (une écriture par ligne imprimée, aucune perdue ni écrite deux fois ; journal équilibré ; 512, 580 et carte soldés ; aucune charge, aucun produit ni immobilisation « prouvé » sans verdict) ; environ 15 cas ciblés.

MOYEN, à régler avant le branchement (journal non branché et toujours « brouillon » d'ici là) :
- M1 : une ligne reliée à deux pièces dont une sans bien lu peut sortir prouvée (verdicts.js retire les biens vides) ;
- M2 : un compte 512, 580 ou 471 autre que ceux de la configuration est accepté dans les à-nouveaux et les écritures reçues : refuser par racine ;
- M3 : un bien à usage mixte n'est plus retenu dès que son taux est écrit, alors que la part privée n'est pas encore sortie ;
- M4 : le solde d'ouverture fourni n'est pas comparé au premier relevé, ni le solde de fin au dernier.

FAIBLE, même lot suivant : tiers distingués par leur seul libellé ; écriture reçue mal formée qui rend une erreur pour tout le journal ; liste d'à-nouveaux vide prise pour « aucune dette » ; relevé hors exercice dit « à cheval » ; source « ouverture » non réservée. Raisons du compte d'attente recopiées du classement : ne jamais les écrire dans un journal de robot public.

Limites : aucune donnée réelle lue ; textes de la règle non relus en ligne par ce relecteur (docs/lots/LOT-A77a-regle.md).
