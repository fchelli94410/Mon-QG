Verdict : pro

Lot e65-tva (étape 65, liste des cases de la CA3). Base df7f70b99e985b64cea8f643db28fb2b5322a514 (fiche de lancement seule), relu 7672a8cef8c7a0b9a626ce95481aeac7af210cd1.

Avis avant code : ad0af4105a4ffb267 « non » (déductible 12 et non 13, accise 32 et non 31, empreinte à étendre aux codes, exclusions à écrire), fiche corrigée ; a4adaa91a6a04d0d0 « pro » (136 recompté cadre par cadre sur l'imprimé).

Relecture 1 (a98ef236f59cebbf0, sur 96e08e404612078e5a0c7a87d8e39773d268743d) : pro, 0 GRAVE. Les 136 cases de config/ca3-cases.json relues contre l'imprimé 3310-CA3-SD de 2026 : lignes, colonnes et codes conformes, aucune case oubliée, en trop ou inventée. MOYEN : libellés E6 et A5 tronqués. FAIBLE : « PS » perdu ligne 21, « dans la limite de la ligne TD » omis aux cases (b) de l'accise, note sans Z1-Z3 et M7-M9, CA3 en « aEcrire » non refusée. Tous corrigés dans 7672a8c.

Relecture 2 (a035ac968b4e8bc57) : a lu les corrections dans l'arbre de travail avant leur commit, les a vérifiées contre l'imprimé et la notice (toutes conformes, 0 GRAVE) et a rendu « non » pour la seule raison qu'elles n'étaient pas encore commitées ; elle a donné les empreintes git des deux fichiers lus (ca3-cases.json 379122728350dbd800b5d82ebea654977a6828dc, mesures-2026.test.js c8c7a182a79ee6c696ca569901f2bb546aebf7f8) et écrit : « si elles sont identiques, mon avis sur le contenu est pro pour ce nouveau SHA ». Vérifié après le commit : git rev-parse 7672a8c:config/ca3-cases.json et 7672a8c:tests/mesures-2026.test.js donnent ces deux empreintes exactement. FAIBLE laissé : un JSON illisible fait échouer tests/ca3-cases.test.js sans forcément nommer le fichier.
