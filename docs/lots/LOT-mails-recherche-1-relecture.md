Verdict : pro

Base : e82a205f728f76ce5729c9a5886d389d05e68264
Relu : d84961bde139e66ca20b49edf6b56425ba385b2f

# Relecture du lot mails-recherche-1

Trois passages, trois agents indépendants, sans lien avec l'auteur, dans des copies à part, sans vrai Outlook ni vraie base.

1er (ac1f8217bcb19b9e0, commit 281f11cad8f5f24408c0a9e61c013f2be45637fa) : « non ». 1 GRAVE : la note de la recherche en base ne prouve pas que tous les mots sont là, la copie pouvait masquer le bon mail. Corrigé, avec 4 MOYEN et 5 FAIBLE.

2e (a4e8bd4660e591d10, commit e7376c1cc1561d5f712f415b04aabe0f152b74ff) : « non ». 1 GRAVE sur le même point : « travaux » n'était pas trouvé dans la copie d'un mail effacé d'Outlook, et la réponse se disait complète. Corrigé, avec 1 MOYEN et 4 FAIBLE ; filtre essayé sur une vraie base Postgres jetable.

Après ces deux refus, la recherche à fond dans la copie des mails effacés d'Outlook est mise de côté, « à prouver » : « complet » ne vaut que pour Outlook, et l'outil le dit à chaque réponse.

3e (a56be81cf846f32c7, commit relu ci-dessus) : « pro », 0 GRAVE, 2 MOYEN, 5 FAIBLE. 32 tests du lot et 92 tests voisins réussis, 10 cassures essayées dont 8 vues. Point « à prouver » jugé honnête et sans danger.

Gardés pour le lot suivant : la recherche habituelle de la copie, si elle rend 50 mails, ne dit pas que la liste est coupée ; copie lente = extraits non pris autour du mot ; file de 2 recherches contournée par ce repli ; question sans mot utilisable ; 31 février accepté ; deux conditions sans test.

Non vérifié par les relecteurs : le vrai Outlook, la vraie base et la durée : à lire au contrôle en ligne.
