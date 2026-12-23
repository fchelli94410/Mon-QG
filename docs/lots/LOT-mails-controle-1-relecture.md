Verdict : pro

Base : daff4984ff40c6021678d103d0503a941755a996
Relu : 5e83edf6b0d1d1fa2dce8e7fcbf2a5c9c88a2d46

# Relecture du lot mails-controle-1

Deux relectures, deux agents indépendants, sans lien avec l'auteur, dans une copie à part, sans vraie base ni Outlook.

1re (a85f9ef7b21a5b692, commit 62044e590c71f9be26b2780719059bb09e062c48) : « pro », 0 GRAVE, 5 MOYEN, 7 FAIBLE. MOYEN, tous corrigés : total de caractères retirés trompeur, octets du contrôle pas comptés, vérification un par un trop pressée, appel à Outlook sans délai maximum, onze cassures volontaires non vues par les tests. FAIBLE corrigés : liste d'hôtes acceptée, identifiant pas revérifié par le robot, attente d'Outlook raccourcie. Passage entier de 140 000 lignes inventées : 4 min 03 s.

2e (ae1e95b627b1a7f57, commit relu ci-dessus) : « pro », 0 GRAVE. 38 tests réussis, 0 échec, 19 cassures essayées, 15 attrapées.

Gardés : les fonctions de somme, de témoin et d'index sont testées seules, pas leur appel (le code les appelle, relu) ; les réponses ratées puis redemandées ne sont pas dans les octets de Mon QG ; un mail rangé dans un dossier comme « Problèmes de synchronisation » compte comme présent ; la clé Outlook peut être renouvelée par le mécanisme déjà en place.

Non vérifié par les relecteurs : le temps réel d'Outlook et les vraies données.
