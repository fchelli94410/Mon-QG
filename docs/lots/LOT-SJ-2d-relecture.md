Verdict : pro

Base : ff657a058ab957bb3b5205f1d7208542193ba3ed
Relu : 71bfb07ef5e1177d9ff18e38524a33105e813353

# Relecture du lot SJ-2d (enregistrer et annuler un choix sur une dépense sans justificatif)

Avis avant le code : a56ff879b424fd499 et a9093843c380c7872 (« non », recalcul immédiat retiré du lot), puis a01f583972074af74 (« pro »).

- a95f403f50652299b, lecture seule, sur 5510f21 : « non », 1 MOYEN (la garde commune des clés réservées n'était pas nommée dans l'écriture conditionnelle ; test existant rouge) et 6 FAIBLES (trous de tests). 36 changements volontaires du code. Tout est corrigé dans 71bfb07.
- a28185291ee56547a, sur 71bfb07 et tout le lot : « pro », 0 GRAVE, 0 MOYEN. Chaque faute refaite dans une copie : un test tombe à chaque fois.
- FAIBLE, laissés : le texte du message « erreur » n'est pas éprouvé (son statut et son code le sont) ; la garde de la version base fait double emploi avec celle de tous les envois.
- Choix perdu, double écriture, accès sans connexion, valeur prise à la demande au lieu de la base, ancien total dit à jour : essayés, rien de cassé.
- Règle comptable inchangée : la route range le choix, le juge du journal décide au calcul.
