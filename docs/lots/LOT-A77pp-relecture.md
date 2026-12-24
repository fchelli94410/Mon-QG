Verdict : pro

Lot A77pp, versements Airbnb reçus sur PayPal, un par un. Deux relectures indépendantes, aucune par l'auteur ; réponses reprises sans changer leur sens.
Base : 61711dc9cbd8817f76cf0055256fd04a14ab1fd8
Relu : 68c814670998db824c315def1a7d9aa2f5e8d5f5

## 1. Lot entier (agent a074ce94b3a3f12bd), jusqu'au commit 169484e5 : « pro », aucun GRAVE
- Aucun chemin trouvé qui crédite le 467 deux fois pour le même argent, ni qui marque « reliée » un reçu non prouvé. Loyers et leur preuve inchangés à la lecture. Les dix pannes de tests/regles-choix.json, appliquées une par une, font chacune échouer un essai.
- MOYEN : une dépense sans justificatif déjà tranchée « compter », du même montant au centime qu'un reçu, est refusée et repart au compte d'attente : le résultat change alors, dans le sens prudent. Gardé, écrit dans la fiche et dans le plan. À comparer après la mise en ligne ; sinon exclure ces écritures du contrôle dans un lot suivant (journal-lmnp.js).
- FAIBLE : le compte de l'exploitant passé par api/_compta_journal_lmnp.js n'est couvert par aucun essai ; sans lui, rien ne serait écrit. À vérifier en ligne.
- FAIBLE : « autre personne », jumeau impayé et versement illisible avec crédit en banque pas essayés ; raison trop affirmative quand deux versements du même montant sont proches. Corrigé, voir 2.
- FAIBLE : la pièce de l'écriture est la clé interne du reçu, pas une référence lisible. Gardé, à reprendre avec les pièces (étape 77, c5).
- docs/FEUILLE-DE-ROUTE.md : copie du suivi du projet, voulue.
- Non contrôlé par ce relecteur : données réelles, comparaison avec le FEC du cabinet, sources du PCG (contrôlées par le relecteur de la règle).

## 2. Retouches (agent afc76618ef3de6f5a), commits 169484e5 à 68c81467 : « pro », aucun GRAVE ni MOYEN
- 16 essais réussis ; comptes et année mis en dur dans une copie : un essai tombe à chaque fois. Rien d'affaibli.
- FAIBLE : l'essai du virement PayPal vers la banque utilise la vraie règle, de type « pièce attendue » ; son titre parle de virement ou d'opération privée. Le 467 y est contrôlé sur les écritures des plateformes seulement.
