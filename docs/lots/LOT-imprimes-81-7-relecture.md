Verdict : pro

Relecture indépendante, en lecture seule, du lot imprimes-81-7 par l'agent aca28e56e40e70346.
Base : b1ac02ea9711b51a5b5877282cd7dcd758d3ea19
Relu : 17d0bd7054df49ba1a1995e81adeef17ff7bdb66
(commit de code 25a28e213c43a3c2d1c468e75ecaf2ca74b0af98, puis les essais)

Il n'y a aucune remarque GRAVE. Le contenu du lot est juste et vérifié sur les vraies sorties. En revanche, le test IMP81-7 ne protège pas contre une ligne de contrôle copiée ou inventée.

Ce qui a été vérifié :
- Script de contrôle : controle-cases.py a l'empreinte attendue (f43e6d9eb6120fa7f3b1ce28cad0e11da9309c54dd02bda3ed93f4c71f26f5b6). Lancé en python3 -I avec ses trois arguments, il finit à 0 sur « TOUT ÉGAL ». Sa sortie est identique, ligne pour ligne, à reperes-81-7-das2.txt et à controle_cases.sortie des essais.
- Lignes recopiées dans le bloc millesime2027 : chaque ligne_controle des cinq « paru, relu » coupée sur « / » : chaque morceau est une ligne réelle de la sortie et porte le nom du bon imprimé. Aucune ligne de l'imprimé n'est oubliée et aucune ne vient d'un autre imprimé. nombre et empreinte égalent imprimes[n].nombre et imprimes[n].empreintePdf pour les cinq.
- Aucun imprimé oublié : la liste lue (formulaires de mesures-2026, clés imprimes, clés statuts_81) compte 29 imprimés ; le bloc en compte 29.
- 2561 justifié par le PDF et la notice : les trois PDF 2561 portent « N° SIRET au 31-12-2026 » ; titre « IFU 2561_R26 » ; la notice dit « au plus tard le 15 février de l'année suivant celle des revenus ». Le statut « paru, relu » est justifié.
- 81-reste.md signale bien la maintenance du site.
- Tests : node --test tests/imprimes-81.test.js tests/imprimes-2026.test.js tests/mesures-2026.test.js : 24 réussis, 0 échec. IMP81-1 à 6 non modifiés (aucune ligne retirée dans le test).
- Données de Franck : aucune dans le dépôt public (pas de nom, SIRET, IBAN ni chemin personnel).
- Essai demandé : sur une copie, une ligne en écarts avec des différences vides rend IMP81-7 rouge (DAS2-I, 2561, et au statut « paru, comparaison à refaire »).

GRAVE : aucune.

MOYEN :
- tests/imprimes-81.test.js:90 et 112-119 : la ligne de contrôle n'est rattachée ni à son imprimé ni à la vraie sortie du script. Essais sur copie, tous VERTS : ligne de DAS2-I recopiée sur le 2561 ; ligne inventée « lecture faite à la main : tout est ÉGAL » ; « paru, relu » posé sur 2086 (sans PDF) avec une ligne inventée contenant « ÉGAL » ; « paru, relu » sur le 2042 (édition 2026) avec sa ligne. La fiche dit cette limite ; aujourd'hui le contenu est juste. Exiger que chaque morceau commence par le nom de l'imprimé et refuser « paru » pour une clé de statuts_81 ne coûterait presque rien.

FAIBLE :
- tests/imprimes-81.test.js:90 : /ÉGAL/ accepte aussi « INÉGAL », et .every sur zéro « manquent » est vrai. Exiger /(^| \/ )TOUT ÉGAL$/ et au moins un « manquent ». Le script n'imprime que « ÉCARTS » ou « TOUT ÉGAL » : risque théorique.
- tests/imprimes-81.test.js:90 : « lus 28 liste 29 manquent {} en trop {} » est pris pour égal (nombres non comparés).
- tests/imprimes-81.test.js:118 : une différence est cherchée comme simple sous-chaîne de la ligne.
- tests/imprimes-81.test.js:106 : statut 2027 imposé seulement si edition contient 2027 (2561 « en attente » passerait) ; limite dite par la fiche.
- config/imprimes-2026.json:1366 et suivantes : la raison cite le chemin relatif de 81-reste.md (la fiche donne le chemin complet) ; « proxy 403 » non vérifiable par le relecteur.
- config/imprimes-2026.json:1361-1362 : virgule en tête de ligne avant "millesime2027" ; JSON valide.

Rapport : relecture indépendante en lecture seule du lot imprimes-81-7, sur l'intervalle base b1ac02ea9711b51a5b5877282cd7dcd758d3ea19 .. relu 17d0bd7054df49ba1a1995e81adeef17ff7bdb66 (commit de code 25a28e213c43a3c2d1c468e75ecaf2ca74b0af98, puis les essais). Le lot touche config/imprimes-2026.json (bloc millesime2027), tests/imprimes-81.test.js (IMP81-7), docs/INDEX-FICHIERS.md et docs/essais/LOT-imprimes-81-7.json. controle-cases.py a l'empreinte f43e6d9e…f5b6 ; relancé en python3 -I, il redonne mot pour mot reperes-81-7-das2.txt et la sortie des essais, et finit sur « TOUT ÉGAL ». Les 29 imprimés de la liste lue ont chacun une entrée. Les cinq « paru, relu » (DAS2-I, DAS2-T-SD, 2561, 2561 bis, 2561 ter) portent des lignes réelles du script, propres à leur imprimé, avec le nombre et l'empreinte de la config. Le statut des 2561 est justifié par le PDF et par la notice. Aucune donnée de Franck. Tests ciblés : 24 réussis, 0 échec. Remarques : 0 GRAVE, 1 MOYEN (le test ne rattache la ligne de contrôle ni à son imprimé ni à la sortie du script), 6 FAIBLES.
