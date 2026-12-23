Verdict : pro

Base : 2f9a1a30041861fa92774ae3a5120f876a808b65
Relu : 54ed7d2b9f9c5032a6f8618051d1a256234a116f

# Relecture du lot mails-liens-1

Trois passages, trois agents indépendants, sans lien avec l'auteur, dans des copies à part, sans vrai Outlook ni vraie base.

1er (a0994090e0a71b94d, commit e89bdaff4c4a774fc266c00c76cdadec2be2c9c7) : « pro », 0 GRAVE, 3 MOYEN (jumeau coupé par la limite, avertissement écrasé, mail sans objet), 2 FAIBLE. Tous corrigés.

2e (ad835293eb2c0ff8f, commit a500c2d3275480a88513dde7832a66e44f9a7506) : « non ». 1 GRAVE créé par ces corrections : un texte qui est le début d'un autre passait pour le même mail, et montrait un mauvais dossier. Corrigé, avec un test qui échoue sans la correction.

3e (ae05485b023874b65, commit relu ci-dessus) : « pro », 0 GRAVE, 0 MOYEN, 3 FAIBLE. 40 tests sur 40, une vingtaine d'essais en plus.

Gardés, sans danger réel (conversation, seconde, objet, personnes et pièces déjà identiques) : une copie finie d'elle-même par « … » est prise pour une coupe ; un texte vide d'un seul côté n'est pas comparé ; deux jumeaux identiques sur leurs 3 499 premiers caractères ne se distinguent pas.

Écart voulu avec la fiche de lancement : le repli de la copie à 50 lignes dit « liste coupée » seulement si une ligne au moins a tous les mots demandés.

Non vérifié par les relecteurs : le vrai Outlook et la vraie base, à lire au contrôle en ligne.
