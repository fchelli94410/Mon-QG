Verdict : pro

# Relecture du lot ouverture-lue-1 (étape 66a)

Relecteur final : agent ab2fbc73684ac1196, indépendant de l'auteur, lecture seule, 24/12/2026. Il a relu tout le lot.
Base : 8a0f08988aaf667df350a81ed2909e220cb707af
Relu : f13a93138f05024b49ae04aa950f7a15277ef10a

Premier avis : agent ada2cb24772452e68, « pro », 0 grave, sur fd34485d. Ensuite la suite entière a refusé le nouveau réglage, inconnu de l'inventaire des nombres : une ligne ajoutée dans tests/regles-reglages-valeurs.test.js, essais rejoués, lot relu en entier.

GRAVE : aucun.

MOYEN
1. tests/regles-reglages-valeurs.test.js : premiere_annee est écartée (HORS) avec une raison vraie ; un suivi (SUIVIS, pas de 1) protégerait mieux un nombre ajouté plus tard. Pas grave tant que le lecteur n'est pas branché. À faire au plus tard dans 66b.
2. Le lecteur n'a pas encore lu une vraie clé de bout en bout (empreinte non recalculée). Écrit « fait : false » dans la fiche de fin, à faire avant 66b et 66c.

FAIBLE
1. Réglages « journaux » ou « tiers » absents : une exception sort au lieu de « reglage-illisible » (seulement si la config du dépôt est cassée).
2. Champ « erreur » qui n'est pas un texte : ignoré ; contenu de « raisons » pas contrôlé ; « egal-depose » avec une raison dit « repris du bilan déposé ». Les programmes d'écriture ne produisent pas ces cas (le tiers fait d'un seul espace : pas vérifié).
3. Toute version du bon programme est acceptée, même future.
4. Test « déséquilibrée » : il manque le cas « crédit des lignes faux, deux totaux rangés égaux au débit ». Le code est juste.
5. Pour 66c : l'extourne des intérêts courus est posée « prouve » en dur dans journal-entite.js ; « auxLib » sera vide.

Essayé par le relecteur final : 19 essais sur 19 et 35 sur 35 (réglages) sur une copie ; 23 clés ou appels, la plupart piégés, jamais « prouve », jamais de retour au FEC à partir de 2026, aucune ligne sur un arrêt ; 10 altérations du code, 9 vues ; premiere_annee mise à 2025 puis 2027 : l'essai « réglages réels » échoue à chaque fois sur une comparaison.

« Aucune règle comptable changée » : vrai, aucun code ne lit le lecteur hors son essai. Non vérifié par le relecteur : la suite entière, les vraies clés en base.
