Verdict : pro

base : 6d7cdbd680e7b9962773674e75519a8cd3ad914d
relu : c2a8e9ff468a6b370c747cf51187025459147a33

Cinq relectures indépendantes du code, le 23/12/2026. La première (commit 3269104a) : « pro », 0 GRAVE, 1 MOYEN, 5 FAIBLE. La deuxième (8e126f24, corrections) : « pro », 0 GRAVE, 1 MOYEN, 2 FAIBLE. La troisième (6045f405), après la fusion de recette (exceptions de l'essai désignées par l'id de l'entrée au lieu de son rang, un écart permis de 1 € ajouté) : « pro », 0 GRAVE, 0 MOYEN, 4 FAIBLE. La quatrième (1ad9c71a : la cible d'un RIB n'importe plus un module compta, refusé par l'essai IND1) : « pro », 0 GRAVE, 0 MOYEN, 1 FAIBLE. La cinquième, au commit relu : « pro », contenu identique à 1ad9c71a.

Lot refait sur une branche neuve avec le oui de l'utilisateur (carte du 23/12, 18 h 28) : la première fiche de lancement citait un montant inventé à décimales, refusé par controle-lot. La fiche a donc été corrigée APRÈS le code : seuls cet exemple et une phrase dans « limites » changent. Les commits 16d098e3 à 78617e67, avec l'ordre réel (fiche, code, corrections), restent sur la branche claude/project-thread-0vghby.

Vérifié par les relecteurs : sans jeu privé, aucun module de api/ ou compta/ ne se met à échouer au chargement ; la reconnaissance d'un bien et la part de taxe foncière s'arrêtent au lieu de répondre faux ; le rapprochement des robots rend la même chose qu'avant sur les mots essayés ; exceptions comparées par chemin et par valeur ; aucun cycle d'import ; réglages actuels verts.

Corrigé après la première : sur le PC sans jeu, le compte cible d'un changement de RIB s'arrêtait même pour un autre bien ; civilités écrites avec un point ou en minuscules ; limites de l'essai complétées en tête du fichier.

MOYEN accepté : sur le PC sans jeu, une décision du pointage qui citerait à la fois un bien et le mot privé d'un autre donnerait le premier bien, au lieu d'aucun. Aucun script ne lance encore cet outil (config/inventaire.json : « a-brancher ») ; à revoir avant de le brancher.

FAIBLE laissés : deux entrées de même id partageraient une exception (aucun doublon aujourd'hui) ; un id fautif est refusé mais son texte s'imprime au journal ; les entrées sans id restent désignées par leur rang ; civilités collées au nom ou tout en majuscules rares (« DR », « MAITRE », « M.X ») et montants après une barre, dans une plage ou après « Fr. », non vus par l'essai ; un nouveau lecteur direct de config/fin-lmnp.json n'est refusé que s'il écrit « biens_a_part » ; la fiche annonçait l'empreinte de config/prives.json dans celle des calculs, le code prend les valeurs posées, avec le même effet.

Non vérifié par les relecteurs : le vrai jeu, les lignes en base, la suite complète et les écrans (faits par l'auteur), la mise en ligne.
