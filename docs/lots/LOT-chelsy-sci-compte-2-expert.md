Verdict : pro

Choix chelsy-sci-compte-2 : pro (expert-comptable, expert-comptable indépendant (agents a2d53e35a981326df et a31ee7ba8f6c37cd1))

Avis de l'expert-comptable indépendant (agents a2d53e35a981326df et a31ee7ba8f6c37cd1, ni auteurs ni relecteurs du code), 27/12/2026, donné avant le code : note refaire-zero/chelsy/choix-compte-sci-dat-2712.md et son « Complément 27/12 : SCI 3 et passage créditeur » (règle (A)). Recopie de la règle inscrite dans la fiche de lancement docs/lancements/LOT-chelsy-sci-compte-2.json (champ regle_comptable_a_ajouter) et de la note, SANS nom de société ni de personne ni montant (dépôt public) : les SCI sont désignées par leur identifiant de config (sci-1, sci-2, sci-3).

choix :

Compte courant d'une SCI réglée (od.sci.liste) dont l'entité détient des parts lues pour l'exercice, jugé au 31/12 sur le solde du journal de l'appli, règle (A) de l'expert : (1) historique du compte ligne par ligne (FEC du cabinet lus + journal de l'année), solde cumulé après chaque écriture ; (2) repère = date de la dernière écriture où le solde cumulé est ≤ 0 (à défaut, dernier à-nouveau ≤ 0 lu ; ouverture du compte à 0 si elle est lue) ; (3) fonds versés = somme des débits du compte dont toutes les contreparties de l'écriture sont des banques de l'entité (banques_fec), APRÈS le repère ; (4) solde de clôture débiteur S : fonds versés = 0 → subdivision de 467 propre à la SCI (2033-A 072) ; fonds versés ≥ S → 2674 propre à la SCI (2033-A 040, 2033-C cadre I) ; 0 < fonds versés < S → « à prouver » R-MIXTE (le partage min(S, fonds versés) / reste de l'expert n'est PAS appliqué dans ce lot : convention sans texte, réserve (a)) ; solde créditeur → subdivision de 468 propre à la SCI (2033-A 175) si la SCI n'est pas associée de l'entité, jamais 267 ; (5) premier exercice lu ouvert débiteur et aucun solde ≤ 0 ensuite → « à prouver : historique du compte depuis son ouverture » (R-HISTO). Jamais 455 pour une SCI qui n'est pas associée de l'entité ; jamais 451 ni 458. Parts ou associés non lus → compte du cabinet gardé, « à prouver » avec la raison. Le montant ne change pas : seul le numéro de compte (et donc la case du bilan) change ; aucun effet sur le résultat ni l'IS.

source :

PCG (règlement ANC 2014-03, version au 1er janvier 2025, texte lu dans /tmp/pcg2025.txt) art. 1212-26 (267), art. 1011-5 (compte selon la nature), art. 1214-45 (451, 455, 458), art. 1214-46 dernier alinéa (467 / 468), liste des comptes (2674, 467, 468) ; notice 2033-NOT-SD 2026 (lignes 040 et 072) ; avis d'expert refaire-zero/chelsy/choix-compte-sci-dat-2712.md (27/12/2026, choix 1 et 3, choix 2 remplacé par le « Complément 27/12 : SCI 3 et passage créditeur », règle (A))

passage :

Les opérations dont le solde peut être indifféremment soit débiteur, soit créditeur sont comptabilisées à des subdivisions ouvertes sous le compte 467 « Divers comptes débiteurs et produits à recevoir » ou le compte 468 « Divers comptes créditeurs et charges à payer ». (art. 1214-46, dernier alinéa)

Autres passages lus par l'expert (même version du PCG) :

- Le compte 267 « Créances rattachées à des participations » regroupe les créances nées à l'occasion de prêts octroyés à des entités dans lesquelles le prêteur détient une participation. (art. 1212-26)
- Les opérations sont enregistrées dans les comptes dont l'intitulé correspond à leur nature. (art. 1011-5)

Première année : 2025

Date du texte lu : 2025-01-01

Avis recopié (sans nom ni montant) :

- Textes lus : PCG (règlement ANC 2014-03, version au 1er janvier 2025) art. 1212-26 (compte 267 : « créances nées à l'occasion de prêts octroyés à des entités dans lesquelles le prêteur détient une participation » ; versements obligatoires non capitalisés en subdivision de 267), art. 1214-45 (451 groupe, 455 fonds mis à disposition de l'entité PAR ses associés, 458 sociétés en participation et GIE), art. 1214-46 dernier alinéa (subdivisions de 467 / 468 pour les opérations au solde tantôt débiteur tantôt créditeur), art. 1011-5 (compte selon la nature) ; notice 2033-NOT-SD 2026 (lignes 040 et 072).
- Principe commun : 455 exclu pour une créance de l'entité sur une SCI dont elle est associée (le 455 du cabinet est un écart de présentation à signaler, consigne 17, sans effet sur le résultat ni l'impôt) ; 458 exclu (ni société en participation ni GIE) ; 451 exclu (aucun groupe lu) ; l'absence de convention écrite n'empêche pas un prêt : le critère est la remise de fonds, lisible en banque.
- Choix 1 (sci-2, solde débiteur) : pro, subdivision de 467 propre à la SCI, 2033-A ligne 072 : créance née de quotes-parts attribuées et non versées, aucun fonds versé par l'entité ; une OD vers le compte courant d'un associé, sans banque, ne change pas la nature.
- Choix 3 (sci-1, solde créditeur) : pro sous la condition « la SCI n'est pas associée de l'entité » (lisible en base : attestation signée et statuts) : dette, jamais 267 ; pas 455 ; aucun emprunt prouvé (comptes 16 / 17 non lus) ; subdivision de 468 (art. 1214-46) ; le cabinet la présentait en emprunts et dettes financières divers : écart de présentation à signaler.
- Choix 2 (sci-3) REMPLACÉ par le complément, règle (A) : 267 seulement pour une créance NÉE de fonds versés après le dernier solde nul ou créditeur du compte ; fonds versés anciens entièrement absorbés par des pertes imputées (compte créditeur deux clôtures de suite), créance actuelle née ensuite de quotes-parts bénéficiaires et d'intérêts : subdivision de 467, 2033-A ligne 072 (plus 040). Règle programmable : (1) historique ligne par ligne (FEC et journal de l'année) ; (2) repère = dernière ligne où le solde cumulé est ≤ 0 (à défaut, dernier à-nouveau ≤ 0 ; ouverture du compte à 0 si elle est lue) ; (3) fonds versés = débits contre une banque de l'entité après le repère ; (4) solde débiteur : 267 pour la part versée, 467 pour le reste ; solde créditeur : 467 / 468, jamais 267 ; (5) premier exercice lu ouvert débiteur sans solde ≤ 0 ensuite : « à prouver : historique du compte depuis son ouverture ».
- Choix 4 (dépôt à terme) : non (contrat absent) : hors de ce lot, le compte du dépôt reste « à prouver ».
- Réserves de l'expert : (a) partage min(S, fonds versés) = convention d'expert sans texte (le lot ne l'applique pas : cas mixte « à prouver ») ; (b) décision fondée sur les imputations passées au compte ; une pièce contraire rouvre la question ; (c) intérêts portés au compte sans pièce : suivent le compte 467 ; (d) dépréciation éventuelle hors avis ; (e) écart de présentation avec le cabinet à dire, sans effet sur le résultat.

Lien avec la règle voisine : remplace chelsy-sci-compte (pro, 21/12/2026), gardée et marquée « remplacee_par » dans config/decisions-compta.json ; changement déclaré dans changements_methode de la fiche de fin (effet : 2033-A lignes 072, 173, 175, 199, et 040 / 2033-C 480-486 seulement si un cas 267 apparaît ; aucun effet sur le résultat ni l'impôt).

Si la règle n'était pas « pro » (fiche, champ si_non) : règle notée en regles_en_attente ; le code garde l'état d'aujourd'hui (455000/1/2 « à prouver », alternatives 267000) : aucun reclassement sans règle « pro ».
