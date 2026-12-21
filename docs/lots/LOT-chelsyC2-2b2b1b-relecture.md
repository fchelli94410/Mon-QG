Verdict : pro

Base : 619cf7ca89b30b98798d3ea0048d89ad258637c6
Relu : b5e3a04fa4a8561c5edc10e0222eb914f17481ea

Sous-lot Chelsy C2-2b2b-1b : filtre q de chercherLiasseEntite, et commentaire sur les limites de fraîcheur.
Relecture 1 (agent ac1bcb43303c4cd62, sur 74119b09) : « non ».
- MOYEN : le « | » des identifiants de case était remplacé par une espace, si bien que « 2033-a|084 » ne trouvait plus rien.
- Corrigé dans b5e3a04f.
Relecture 2 (agent a1fa1b3edbfb89bb0, sur b5e3a04f) : « pro ». GRAVE : aucun. MOYEN : aucun.
- Le filtre q suit la même règle que contient : tous les mots, dans n'importe quel ordre, sans accents, « | » cherchable.
- Mutations tuées : ancien filtre, some au lieu de every, « | » remplacé, champ retiré, accents gardés.
- Le commentaire est exact : un FEC ou un journal refusé donne ::error::, la liasse n'est pas appelée et l'ancien journal reste actif.
FAIBLE (lot suivant) :
- Aucun test ne fait venir les mots de champs différents.
- La ligne d'erreur d'un FEC refusé est « ::error::FEC ».
- Une plaquette refusée au dernier passage laisse a_jour à vrai.
