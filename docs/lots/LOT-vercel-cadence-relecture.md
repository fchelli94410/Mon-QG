Verdict : pro

Lot vercel-cadence, relu de 7c73d55e77313258806d9f3454449b11cbf54aa0 à a96c0db09e76a1a27435152b3c66d3ad4d84574b.

Avant le code : deux avis indépendants sur les cas réels et les pannes (a8d2e4e2863f49196 « non », addc54e3974179457 « non » avec six cas à écrire, « pro » une fois écrits ; ils le sont dans la fiche).

1re relecture (a087f404f082f4062, sonnet) : pro, 0 GRAVE. 2 MOYEN corrigés avec leur test : « Urgence: » sans raison prenait la ligne suivante ; un lot de documents partait sans attendre après un refus de Vercel, qui aurait construit. Corrigés aussi : jeton GitHub retiré des tests du lot pris, trois documents construits cités dans CLAUDE.md, lecture de main réessayée 3 fois.

2e relecture (a9a21d2259b82a273, sonnet) : pro, 0 GRAVE, 38 tests sur 38.
Restent, dits et non corrigés :
- MOYEN : le lot pris pendant l'attente est testé avec les étapes du passage qui attend ; s'il ajoute un contrôle dans recette.yml, ce contrôle ne tourne qu'au passage suivant. Transmis au fil des tests d'écran, qui doit aussi l'ajouter dans scripts/cadence.mjs.
- FAIBLE : une raison d'urgence de moins de 10 caractères est ignorée (le lot attend) ; après un refus, un envoi de documents peut construire sans compter dans l'heure ; essayer() et lire() sans test automatique.

Essai réel sans rien pousser (copie du dépôt, vraie API GitHub) : attente annoncée à la bonne heure, urgence sans attendre, lot déjà en ligne fini aussitôt.
