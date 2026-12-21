Verdict : pro

Lot A-3a (actions 55 taxe de séjour et 56 TVA LMNP), relecture indépendante n° 2 (agent a3c2862262e523c97, modèle Sonnet), en lecture seule.
Plage relue : base c767323519f0565ac396abedb12190283421d948, relu 4b41d491abd5f1984ab507a49b3244345f00fabe.

Relecture n° 1 (agent aad62f4c5f9f00aaa) : « non », 1 GRAVE (rôles des colonnes Abritel déduits du nom), 3 MOYEN (taxe illisible Airbnb changeait les réservations, taxe illisible Abritel faisait échouer l'export, biens « exonere » par défaut), 3 FAIBLE. Corrigés par l'agent a2615c3971ed7a415 (colonnes sans pièce = rôle « inconnu », à prouver non bloquant ; champ taxe_illisible ; statuts TVA « a-prouver » avec raison pour les 5 biens ; FEC 445 affiché).

Relecture n° 2 : 0 GRAVE. Vérifié : rien n'est deviné, aucun « probable » ; jeu « taxe-tva » sans nouveau lecteur (lit les jeux rangés) ; lecteurs airbnb-v2 / abritel-v2 n'ajoutent que des champs ; op taxefaits réservée au robot compta-classement.yml (regex job_workflow_ref + table ACCES_COMPTA + test) ; seuls 706, 445 ou bien sans statut TVA bloquent le robot ; tests bloquants cassés à la main dans une copie : ils échouent bien. 993 tests du périmètre : 969 verts, 0 échec, 24 sautés (données chiffrées absentes).

Reportés au lot suivant (non GRAVE) : MOYEN rôle « plateforme » d'Airbnb fondé sur le contrôle brut − frais = Montant et le nom de colonne, à relire avec une pièce Airbnb ; MOYEN reversement.regles vide (la protection est le test statique regles706) ; FAIBLE chemin de pièce de prestation non vérifié comme fichier ; FAIBLE tests absents de INDEX-FICHIERS.
