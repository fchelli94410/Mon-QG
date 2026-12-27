Verdict : pro

Lot b9-transit-avance-1 (étape 77, morceau b9 : produits constatés d'avance 487/4191 des plateformes et versements en transit au 31/12, contrôlés sans écriture).

Plage relue : base 6d9e404a36cb480184784bf87c4ecb418575abac jusqu'à relu 85f2f0c64605b961a3213c238df45e610c4350a1.

Avis avant code : trois « non » (a6e2fc655dcb71399, aebf89546eac420fa, a6370b2f9b0af10b1 : risques de « néant » faux), puis « pro » (a525f14472919c33b) ; corrections intégrées dans la fiche commitée seule (cb987727).

Relecture du code (agent affafb83685cf14c8), plage 6d9e404a..f8884984 : « pro », 0 GRAVE. Vu : aucune famille ne peut sortir complète (raison permanente exports-non-cites-non-lus) ; 418 inchangé (sejours, total_lu, complet, od), comparé ancien et nouveau module sur cas inventés ; aucune OD ni extourne ajoutée ; tests modifiés de même force ; pannes recalées de tests/regles-choix.json avec la même mutation, rejouées ; données inventées. MOYEN 1 (liste b9 illisible = exception du journal entier) et MOYEN 2 (un test par code) corrigés en b2dc0124 ; FAIBLE 7 et 8 corrigés. FAIBLE gardés : rapprochement de tous les versements de l'année peut rendre « a-prouver » un versement récent dont la ligne est prise par un plus ancien de même montant (sens prudent) ; versement-apres-non-trouve et banque-suivante-non-lue du 418 marquent aussi les deux familles (sens prudent, liste fermée de la fiche).

Contrôle des corrections (agent ae7a8767300f83142), plage f8884984..85f2f0c6 : « pro », 0 GRAVE, 0 MOYEN. FAIBLE : champ « prouve » de tests/regles-choix.json l.653 dit encore « signalé par une cause », à aligner au lot suivant.

Tests : npm test complet 10 869 réussis, 0 échec (FIN 0) ; après les dernières corrections, les 72 fichiers touchés relancés et 51e 10/10.
