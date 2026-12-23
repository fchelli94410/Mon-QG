Verdict : pro

Base : b0af6d68b1edb2d31fb7b4626f856b2a8660443e
Relu : 24d57ef67e0c79de617371a93eae2ab684281302

# Relecture du lot mails-vieux-1

Deux passages, deux agents indépendants, sans lien avec l'auteur, dans des copies à part, sans vrai Outlook ni vraie base.

1er (a1c04bb95db733416, commit 3c6129542e7948ae5b4cf447d3b818b351dda42b) : « pro », 0 GRAVE, 6 MOYEN, 5 FAIBLE. Corrigés : numéros de message mal reconnus (rendez-vous, envoi, réponse qui ferme une attente), numéro ignoré à côté d'une conversation, identifiant fixe jeté, liste des citations relue juste avant la première page, règle recontrôlée sans la fonction dans l'essai, attente sans date d'envoi, attente demandée par Outlook, décodage, tests. Gardé : la durée (limite 150 minutes ; le passage du 23/12 a pris 50 minutes en tout).

2e (a68314d506ab7fbaf, commit relu ci-dessus) : « pro », 0 GRAVE, 1 MOYEN, 6 FAIBLE. Vingt défauts remis exprès dans des copies : 16 vus par les tests, 4 sans effet réel ou non vus.

MOYEN gardé, avec la raison : un identifiant fixe collé à une suite (« …=/fichier », « …=-2026 ») serait une citation perdue. Compté dans la vraie base le 23/12 à 14 h 32, sur les 1 235 citations : 0 cas. De même, 22 numéros codés dans un lien, tous aussi écrits en clair. À reprendre si l'appli écrit un jour ces formes.

FAIBLE gardés : une adresse bizarre refusée par Outlook arrête le passage avant tout effacement ; une adresse collée à « De:< » est cherchée pour rien ; quatre variantes d'écriture sans test à elles.

La liste fermée des suppressions (tests/interdits.test.js) a une entrée de plus : les copies de mails, sur la réponse de Franck du 22/12/2026 à 22 h 28, « Oui, efface les copies ». Les vrais mails ne sont jamais touchés.

Non vérifié par les relecteurs : le vrai Outlook et la vraie base, à lire pendant le passage du robot.
