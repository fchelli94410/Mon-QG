Verdict : pro

Lot vercel-cadence, relu de 7c73d55e77313258806d9f3454449b11cbf54aa0 à bceed9f40e91673a5d35b17df5f3634dbd936843.

Avant le code : deux avis indépendants sur les cas réels et les pannes (a8d2e4e2863f49196 « non », addc54e3974179457 « non » avec six cas à écrire, « pro » une fois écrits ; ils le sont dans la fiche).

1re relecture (a087f404f082f4062, sonnet) : pro, 0 GRAVE. 2 MOYEN corrigés avec leur test : « Urgence: » sans raison prenait la ligne suivante ; un lot de documents partait sans attendre après un refus de Vercel, qui aurait construit. Corrigés aussi : jeton GitHub retiré des tests du lot pris, trois documents construits cités dans CLAUDE.md, lecture de main réessayée 3 fois.

2e relecture (a9a21d2259b82a273, sonnet) : pro, 0 GRAVE, 38 tests sur 38.
Restent, dits et non corrigés :
- MOYEN : le lot pris pendant l'attente est testé avec les étapes du passage qui attend ; s'il ajoute un contrôle dans recette.yml, ce contrôle ne tourne qu'au passage suivant. Transmis au fil des tests d'écran, qui doit aussi l'ajouter dans scripts/cadence.mjs.
- FAIBLE : une raison d'urgence de moins de 10 caractères est ignorée (le lot attend) ; après un refus, un envoi de documents peut construire sans compter dans l'heure ; essayer() et lire() sans test automatique.

Après la fusion avec la recette (lots déjà relus sous leurs propres fiches), un seul fichier a changé, tests/cadence.test.js : il rejetait à tort un robot GitHub que l'appli n'importe pas. 3e lecture, limitée à ce test (a24d960731a240ef2) : « non », un import sans « from » passait inaperçu ; corrigé, vérifié par af32daa55d01e6ea1 : pro, la mutation fait échouer le test.

Essai réel sans rien pousser (copie du dépôt, vraie API GitHub) : attente annoncée à la bonne heure, urgence sans attendre, lot déjà en ligne fini aussitôt.
