Verdict : pro

Lot A-5a-1d1 (fin d'année LMNP, découpé des lots A-5a-1c2 et A-5a-1c3 après deux relectures « non ») : compta/preuves/ligne-fec.js lit une ligne du FEC rangée en faits et rend la ligne normalisée ou une raison : élément illisible, journal hors liste blanche ASCII (caractères invisibles, homoglyphes refusés avant toute mise en majuscules), compte texte de chiffres de classe 1 à 7, date réelle AAAA-MM-JJ, montants entiers sûrs, champs contradictoires refusés. Aucun appelant dans ce lot.
1re relecture « non » (journaux invisibles ou homoglyphes acceptés) ; corrigé ; 2e relecture « pro » par l'agent indépendant a53801ca80bdc9a43 (Sonnet), en lecture seule.
0 GRAVE. MOYEN reportés au lot suivant : une entrée hostile (getter ou Proxy qui lève) fait lever la fonction au lieu de rendre une raison ; les propriétés héritées d'un prototype pollué sont lues (impossible avec des données jsonb, à fermer quand même). FAIBLE : BOM U+FEFF retiré par trim ; contradictions internes à champs non vues ; type d'aux_num non contrôlé.
Tests du lot 40/40 ; npm test complet (avec les lots d2 et d3 posés dessus) 5 685 réussis, 0 échec ; contrôle des montants 0 erreur.
Base edf50d7ed36e7f0a18e924a3d7c993dc7f344037, relu c1984cff570e4957b59b907d46f2f40451d178ed.
