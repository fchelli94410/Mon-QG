Verdict : pro

# Relecture du lot cadence-coupure

- Base : 18cf6d452b7db01af8e9c4b54cf1adc4868cbc73
- Relu : 0d7b710850cf2b85da756bd0911bda5838eec9bf
- Relecteur : agent indépendant a6949a5107befe776 (sonnet), lecture seule.

GRAVE : aucun.

MOYEN, accepté : la lecture réelle de la réponse de Vercel (scripts/cadence.mjs, outils().reponse) n'est appelée par aucun test ; trois sabotages non détectés (sans limite de 10 s, mauvaise adresse, réponse toujours 200). Le code lu est correct. Preuve exigée en ligne : le journal d'un passage doit dire « Vercel est coupé ».

FAIBLE, laissés tels quels :
- retirer « !coupe » devant le contrôle du refus passe les tests (cas : coupé au départ, puis réponse 200 avec un refus) ;
- le calcul des 96 déploiements ne compte ni documents ni urgences ; risque écrit dans la fiche ;
- docs/REGLES.md, SRV4 du cahier et les commentaires de recette.yml disent encore « une par heure » sans l'exception, qui est temporaire et écrite dans CLAUDE.md.

Essayé : tests/cadence.test.js, 18 sur 18. Sabotages détectés : 402 changé en 503, date future non bornée (deux façons), 402 pas relu au moment d'un refus, Vercel muet pris pour coupé, 30 minutes changées en 20. Aucune boucle sans fin. Phrase de CLAUDE.md fidèle au code.
