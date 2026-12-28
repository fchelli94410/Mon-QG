Verdict : pro

Avis de l'expert-comptable indépendant (expert c2z 28/12, ni auteur ni relecteur du code), 28/12/2026, donné avant le code, sur les règles prévues de la fiche docs/lancements/LOT-chelsy-c2-zero.json (champ regles_comptables_prevues, avis_avant_code MOY-1 à MOY-5). Lecture seule du dépôt. Textes lus : notice 2033-NOT-SD millésime 2026 (/mnt/project-files/refaire-zero/chelsy/notice-2033-NOT-SD-2026.txt) ; PCG = règlement ANC 2014-03, version consolidée au 1er janvier 2025 (/tmp/pcg2025.txt) ; BOFiP lu sur bofip.impots.gouv.fr le 28/12/2026 : BOI-CVAE-BASE-20-10 (version du 22/04/2026, § 20 entier pour sa première phrase, débuts des § 30 et § 40) et BOI-CVAE-BASE-20-20 (version du 22/04/2026, § 160 entier). Légifrance illisible depuis la session (erreur du site à chaque essai) : C. civ. art. 1305 et 1342 et CSS art. L131-6 « non vérifié ».

Résultat : 4 règles « pro » (chelsy-c2z-zero-prefixes, chelsy-c2z-remboursement, chelsy-c2z-non-a-fournir, chelsy-c2z-loyer), 2 règles « non » (chelsy-c2z-cc-echeance, chelsy-c2z-rbs : texte non lu, elles vont en regles_en_attente, cases inchangées).

## chelsy-c2z-zero-prefixes

Choix chelsy-c2z-zero-prefixes : pro (expert-comptable, expert-comptable indépendant expert c2z 28/12)

choix :

Une case de la liasse 2033 est « zéro prouvé » seulement si aucun compte des préfixes écrits pour cette case (liste fermée par case dans le classement CODE, avec la ligne de la notice citée) n'a de ligne au journal complet de l'exercice ; un préfixe couvre tous ses comptes divisionnaires ; un seul compte présent = case « à prouver », jamais un zéro supposé ; une case vide de la plaquette n'est jamais « 0 lu »

source :

PCG (règlement ANC 2014-03, version au 1er janvier 2025, texte lu dans /tmp/pcg2025.txt) art. 1131-1 (subdivisions des comptes) ; notice 2033-NOT-SD 2026 rubriques 131 et 399 ; avis d'expert /mnt/project-files/refaire-zero/chelsy/expert-chelsy-c2-zero.md (28/12/2026)

passage :

Chaque compte à deux chiffres et plus peut être subdivisé en tant que de besoin. Le numéro de chaque compte divisionnaire commence toujours par le numéro du compte ou sous-compte dont il constitue une subdivision. (art. 1131-1)

Première année : 2025

Date du texte lu : 2025-01-01

Reste à prouver : le caractère complet du journal de l'exercice (toutes les banques et toutes les pièces) ; pour 2033-B 260 (MOY-2) la liste fermée en config des tiers ou libellés « appel de cotisation » et une ligne 618 ou 628 = à prouver ; pour 2033-D 398 (MOY-5) la liste fermée des préfixes de produits financiers prouvés (76x), 755 et 757 = à prouver ; 7713 n'existe plus au PCG 2025 (sans effet, à garder). Notice relue : 131 « Cette rubrique correspond exclusivement à la réserve constituée au titre de la déduction des dépenses d'acquisition d'œuvres originales d'artistes vivants (article 238 bis AB du CGI). » ; 399 « Il s'agit de prélèvements en nature (marchandises ou services) évalués à leur coût réel ou, pour les sociétés de capitaux, au prix normal de facturation, effectués par l'exploitant ou le dirigeant pour les besoins de ses salariés ou ses besoins personnels. »

## chelsy-c2z-remboursement

Choix chelsy-c2z-remboursement : pro (expert-comptable, expert-comptable indépendant expert c2z 28/12)

choix :

2033-C cadre III (578 à 599) et 2033-A 184 : zéro prouvé si aucun compte des préfixes du cadre III (657, 757, 6671, 7671, 667, 767, 672, 772, 778, 758, 462, 29, 105, 145, 146, 687, 787, 612, et par prudence 675 et 775) n'a de ligne au journal complet, ET si chaque crédit d'un compte de créance ou de prêt immobilisé (267, 268, 274, 275, 276 et les comptes à alternative 2x de ces seuls préfixes en config) n'a que des banques de l'entité en contrepartie dans son écriture : c'est un remboursement, pas une cession. Un crédit d'un compte 20 à 23, 25, 261, 266, 271, 272 ou 273 (titres, immobilisations), ou une contrepartie 462, 757, 7671 ou tout autre compte non bancaire = à prouver ; 184 « dépend de » 584

source :

PCG (règlement ANC 2014-03, version au 1er janvier 2025, texte lu dans /tmp/pcg2025.txt) art. 1214-46 (cession d'immobilisations : comptes 462, 757, 657, 7671, 6671) et art. 1221-66 (compte 6671) ; notice 2033-NOT-SD 2026 cadre III (prix de cession, col. 4) et rubrique 184 ; avis d'expert /mnt/project-files/refaire-zero/chelsy/expert-chelsy-c2-zero.md (28/12/2026)

passage :

Lors de la cession d'immobilisations financières autres que les titres immobilisés de l'activité de portefeuille, le compte 462 « Créances sur cessions d'immobilisations » est débité du prix de cession des éléments cédés, par le crédit du compte 7671 « Produits des cessions d'immobilisations financières » ; simultanément, le compte d'immobilisations concerné est crédité par le débit du compte 6671 « Valeurs comptables des immobilisations financières cédées ». (art. 1214-46)

Première année : 2025

Date du texte lu : 2025-01-01

Reste à prouver : C. civ. art. 1342 non vérifié (Légifrance illisible) : la règle tient sur le PCG seul. 675 et 775 n'existent plus au PCG 2025 (remplacés par 657 / 757 et 6671 / 7671, règlement ANC 2022-06) : gardés dans la liste par prudence, la fiche doit citer « 6671 / 657 » et non « 6671 / 675 ». La notice définit la cession largement (« Il faut entendre par cession toute opération ou tout événement ayant pour résultat de faire sortir un élément de l'actif de l'entreprise (vente, expropriation, apport en société, échange, partage, donation, retrait d'actif, cessation d'activité, réintégration dans le patrimoine privé). ») : le remboursement au nominal d'un prêt ou d'une créance par la banque ne figure pas dans cette liste et ne dégage ni plus ni moins-value ; tout remboursement à un montant différent du solde, ou toute dation, = à prouver (test). MOY-1 intégré.

## chelsy-c2z-non-a-fournir

Choix chelsy-c2z-non-a-fournir : pro (expert-comptable, expert-comptable indépendant expert c2z 28/12)

choix :

2033-E « non à fournir » (appli : null, jamais 0, ni date ni coche) quand la borne haute du chiffre d'affaires de l'exercice clos, ramené à 12 mois, est au plus 152 500 € HT ; borne haute = soldes créditeurs nets des comptes 701 à 709 (709 en diminution), 751, 757 entier sans déduire 657, 7587 et 775 entier par prudence, avec les six corrections du lot chelsy-zero-1 ; au-dessus du seuil ou borne non calculable = cases 2033-E à prouver ; plaquette : 0 imprimé = concordance, montant imprimé = « plaquette contredit la borne », case vide = non comparée

source :

BOI-CVAE-BASE-20-10 (version du 22/04/2026) § 20, 30 et 40 ; notice 2033-NOT-SD 2026, tableau 2033-E (seuil de 152 500 € HT) ; avis d'expert /mnt/project-files/refaire-zero/chelsy/expert-chelsy-c2-zero.md (28/12/2026)

passage :

Les informations du formulaire n° 2033-E-SD doivent être fournies lorsque le chiffre d'affaires réalisé par l'entreprise au cours de l'exercice clos, quelle que soit sa durée et, le cas échéant, ramené à 12 mois, est supérieur à 152 500 € HT. (notice 2033-NOT-SD 2026) ; Les ventes de produits fabriqués, prestations de services et marchandises s'entendent de l'ensemble des produits à comptabiliser aux comptes 701 à 709 du plan comptable général (PCG) (BOI-CVAE-BASE-20-10 § 20)

Première année : 2025

Date du texte lu : 2026-04-22

Reste à prouver : durée de l'exercice lue (12 mois) ; borne calculée sur le journal complet ; § 30 lu en début seulement (« Les redevances pour concessions, brevets, licences, marques, procédés, solutions informatiques, droits et valeurs simila[ires] », compte 751) et § 40 lu en début seulement (« Les plus-values de cession d'immobilisations corporelles et incorporelles ne donnent pas lieu à comptabilisation dans de[s comptes spécifiques] ») ; § 50 (refacturations 708 / 7587) non recopié : d'où la borne haute prudente (757, 7587, 775 entiers). MOY-3 intégré. Le seuil s'apprécie pour l'obligation déclarative du tableau, pas pour l'assujettissement à la CVAE.

## chelsy-c2z-loyer

Choix chelsy-c2z-loyer : pro (expert-comptable, expert-comptable indépendant expert c2z 28/12)

choix :

2033-E 125 et 146 : le loyer du compte 613200 est un loyer non déductible de la valeur ajoutée (ligne 146, hors 125) si la convention lue porte au moins en partie sur la mise à disposition d'un bien corporel et a une durée de plus de six mois, quelle que soit sa qualification juridique ; sous-location de plus de six mois = déduction à hauteur du produit ; montant = celui du journal prouvé par la banque ; 125 imprimée par le cabinet reste comparée ; 146 « non à fournir » si la règle chelsy-c2z-non-a-fournir s'applique

source :

BOI-CVAE-BASE-20-20 (version du 22/04/2026) § 160 ; notice 2033-NOT-SD 2026, tableau 2033-E, rubriques 125 et 146 ; avis d'expert /mnt/project-files/refaire-zero/chelsy/expert-chelsy-c2-zero.md (28/12/2026)

passage :

L'exclusion du droit à déduction des loyers et redevances de la valeur ajoutée de l'assujetti à la cotisation sur la valeur ajoutée des entreprises (CVAE) s'applique lorsque les conditions cumulatives suivantes sont remplies : - la convention conclue par l'assujetti doit porter au moins en partie sur la mise à disposition de biens corporels ; - elle doit avoir une durée de plus de six mois. La qualification juridique de la convention est sans incidence sur cette analyse. (BOI-CVAE-BASE-20-20 § 160)

Première année : 2025

Date du texte lu : 2026-04-22

Reste à prouver : la convention de 2013 et ses avenants lus (bien corporel désigné, absence de sous-location) ; la convention est « à durée indéterminée » : le § 160 ne traite pas ce cas en toutes lettres, la durée de plus de six mois est donc prouvée par la durée effective lue (loyers reliés sur l'exercice et convention en cours depuis plus de six mois), jamais supposée ; une convention résiliée ou suspendue dans l'exercice = à prouver.

## Règles NON « pro » (regles_en_attente, cases inchangées)

- chelsy-c2z-cc-echeance (2033-A 195 et 197) : non. Seule base : C. civ. art. 1305 a contrario, non vérifié (Légifrance illisible) ; la notice 2033-NOT-SD 2026 ne dit rien des rubriques 195 / 197 ; aucun texte lu ne justifie « sans terme = exigible = à moins d'un an ». Reste aussi MOY-4 (source lue de l'absence de terme, compte par compte). Cases à prouver inchangées.
- chelsy-c2z-rbs (2033-D 690 à 693) : non. CSS art. L131-6 non vérifié (Légifrance illisible). La notice lue (rubriques 690 à 693, « Réforme de l'assiette des cotisations des indépendants ») vise les travailleurs indépendants et « les gérants de société et leurs associés (HORS ENTREPRISES INDIVIDUELLES ET EURL) » sans dire en toutes lettres que les rubriques restent vides pour une société à l'impôt sur les sociétés : le zéro n'est pas fondé sur un texte lu. Cases à prouver inchangées.
