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

## Deuxième relecture : fusion de origin/recette (conflit avec le découpage en parties du lot 51h-journal)

Verdict de cette relecture : pro. Relecteur : agent a39513f10b06a7876 (indépendant, lecture seule).
Base : a71104014138fec3269561b50c994e571929ea80
Relu : 7349b6c5fe2ab69897393faa863705b71f1dc0b5 (parents 7013ae41c352c46a08bff0d72e6bd1f4ce85d528 et 20f3309c55942bbdc8f7de7d0389b1de1c9bdcef)

Relu : tests/regles-choix.json (parties du choix lmnp-journal-passage refaites sur le nouveau texte, mot pour mot, dans l'ordre) et tests/compta-lot51e.test.js (listes fermées : 1 essai ajouté, sans_code −1 +3, hors_regle +1). Nouvelle panne (date de la facture reliée à la place de la date d'achat) : règle contraire, fait échouer les 3 tests A51e. 13/13 tests réussis sur la fusion. GRAVE : aucun. MOYEN : aucun.
FAIBLE : l'essai de la phrase « facture et livraison » ne prouve que la facture (livraison non lue) ; l'essai de « Ce journal ne le fait pas… » ne prouve que la seconde moitié ; « même s'il a été livré dans l'exercice » classé sans_code par prudence.
