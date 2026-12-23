Verdict : pro

Lot A51e : texte de la règle « lmnp-journal-passage » aligné sur le code (date d'achat d'un relevé de carte à débit différé, jamais la date de facture), rapport d'expert-comptable, empreinte, test.

Base : a71104014138fec3269561b50c994e571929ea80
Relu : 18996d568f5d11c4a6cac47fd7e22d41cf04f0fe
Relecteur : agent acb2be5768c0c28dc (indépendant de l'auteur, lecture seule).

GRAVE : aucun. MOYEN : aucun.

FAIBLE (non bloquants, reportés) :
1. config/decisions-compta.json : « Ce journal ne le fait pas » est prudent ; compta/preuves/compte-piece.js envoie déjà au compte d'attente une pièce d'un autre exercice (contrôle partiel non mentionné, pas une contradiction).
2. « Les autres dépenses sont à la date de banque » (phrase antérieure au lot) : vrai pour les lignes de banque ; à préciser un jour.
3. tests/regles-choix.json : non_couvert cite encore « date d'achat par carte », désormais couverte (écart prudent).
4. tests/compta-lotA51e.test.js ne teste pas l'exception « exercice précédent → 1er janvier contre 108 » (hors demande de la fiche).

Vérifié : texte contre code (journal-lmnp.js:158-167) conforme ; rapport de règle recopié à l'identique par script ; empreinte 4eadccc24e8a6dc9 juste ; mutations « date de facture » et « date du prélèvement » font échouer les 3 tests ; données inventées ; 4 fichiers, journal-lmnp.js inchangé.
