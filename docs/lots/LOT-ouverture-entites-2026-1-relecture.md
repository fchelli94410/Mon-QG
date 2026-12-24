Verdict : pro

Base : 8bb7c456e7a4a695e90f51b1047494a1ace26143
Relu : 27d4e89e06922eb6b1ab5428e0bec3c18f09a95b

# Relecture du lot ouverture-entites-2026-1

Deux relectures, deux agents indépendants, lecture seule, sans lien avec l'auteur.

1re (a40d11b224b3f521f, commit 49683fc6cc80de9927cfc4f0c036dc5c6d15ecc8) : « non ». GRAVE : une case illisible de la plaquette, hors calcul, laissait dire « repris-egal ». MOYEN : plaquette déclarée mais introuvable = passage vert ; plaquette de forme inattendue = ancien résultat gardé. FAIBLE : année et société hors empreinte. Les quatre sont corrigés, avec un test chacun.

2e (a2bd99084801ac18f, commit relu ci-dessus) : 0 GRAVE, 0 MOYEN, 3 FAIBLE. Lancé : 15 tests du lot, 85 tests voisins, 0 échec, et des essais à part.

FAIBLE, gardés : le détail rangé garde « non-comparee » pour une case hors calcul illisible, alors que le compteur la dit non lue ; un compte 6 ou 7 sans case sort en écart sans nommer la cause (passage rouge) ; un refus d'accès s'affiche « réponse illisible » (passage rouge) ; si la réponse « ouverture-retouchee » se perd sur le réseau, la relance ne la redit pas.

Non vérifié par le relecteur : les vraies données en ligne.
