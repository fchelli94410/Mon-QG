Verdict : pro

Lot 29 (liasse entière : 2033-A, 2033-C, 2033-D, état de suivi 39 C, corrections fiscales de la 2033-B, jugés sur les pages de la liasse déposée et sur l'accusé de dépôt EDI-TDFC), relu par des agents indépendants de l'auteur.

- base : 08905d6772ff868c154ce194e412a651c4d6ea22
- relu : 0130e85e3306240f8199fa86b8bafa4730978d0f (code relu jusqu'à a15489ce8b0a10a93500553d5ea10ba8e2f364a8, puis fusion automatique de origin/main et déplacement de code relu à part)

Relectures :
1. a0e003412457cc1b8 : non (G1 case 360 « prouvee » sur le seul accusé ; G2 codes non uniques sur la page ; liens 496/576, contrôle 195, contrôle H N-1 = B N, E/F à 0, tests manquants).
2. a5560dd4b93f580fa : non (règles M1, M2, M3 et motif de l'accusé sans test bloquant). Report du contrôle 156 jugé acceptable (capital restant dû rangé dans aucun fait ; sources abandonnées le 18/12 ; case 156 « a-prouver »).
3. a883c3294ca124e68 : non (lien 576 = 048 sans test bloquant).
4. a5d1860ad8bc5001e : pro (base..a15489ce), 0 GRAVE ; mutation 576 → 112 bloquée par le test ; commit a15489ce (déplacement de lectureDuJuge et fusionnerLiasse) vérifié identique.

5. a20553b7d4ca818dc : pro sur 0130e85e3306240f8199fa86b8bafa4730978d0f : déplacement d'etatDesSources identique (api/_compta_base.js sous 700 lignes après la fusion de main) ; fusion b6c00049 = fusion automatique de ses parents.

MOYEN laissés pour la suite : répartition de l'annexe « Divers à réintégrer » non vide entre 316, 322 et 330 (statut déjà « a-prouver ») ; motif de l'accusé pouvant masquer le bon fichier (jamais un statut meilleur) ; texte complet de l'accusé en base, jamais à l'écran ; repères des pages écrits deux fois (serveur et robot) ; contrôle 156 au lot « faits prêts » ; explication du 195 lu au-dessus du 176 sur la liasse déposée.

Tests : tests/compta-lot29.test.js (18), tests/compta-lot28.test.js ; npm test complet sur a15489ce : 5 023 réussis, 0 échec ; après fusion de main et 0130e85e : tests compta, garde-fous, cartographie, vercel-embarque 742 réussis, 0 échec.
