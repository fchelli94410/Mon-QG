Verdict : pro

Lot surveillance. Base : 5a17272b61e39dec64e66030bf530796281b756f. Relu : a9622eb31da282108f173f087c9bbf428631f911. Relecteur : agent indépendant af106af438d1c99f0 (deuxième relecture), différent de l'auteur, en lecture seule.

Première relecture (agent a86cecf2dbd314508) : « non », 1 GRAVE (appli muette : le contrôle s'arrêtait sous bash -e, sans nouvel essai ni alerte), corrigé avec son test ; 1 MOYEN (une ligne d'alerte de plus par jour pour la place de la base), corrigé avec son test.

Deuxième relecture : aucun GRAVE. Étapes de surveillance.yml jouées avec de faux gh et curl ; règle « coupé par sa limite de temps » essayée sur de vrais passages (2 coupés : alerte ; 2 annulés : rien) ; alerte et retabli joués avec la base en mémoire.

Restes, pour le lot de reprise des robots :
- MOYEN : le bandeau rouge dit « Robot en panne » pour la place de la base.
- MOYEN : la taille n'est lue qu'une fois ; un raté passager ouvre l'alerte jusqu'au lendemain.
- MOYEN (déjà vrai avant ce lot) : l'alerte passe par l'appli ; si elle ne répond plus du tout, il ne reste que le passage rouge dans GitHub.
- FAIBLE : date de première ouverture montrée à Claude après une réouverture ; taille non lue si les compteurs de la nuit plantent avant (avertissement GitHub seulement) ; filtres --jq essayés à la main, pas dans les tests.
