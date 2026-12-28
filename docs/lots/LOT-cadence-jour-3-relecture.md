Verdict : pro

- base : 8cb91730d2e9f55f05b50557eea36d2f8baf7a6d
- relu : b3074681a59cfaf2786413ca7c62561fe6463528
- Relecteur : agent indépendant a03ad51c8f6bac4c4 (sonnet), lecture seule, n'a écrit aucune ligne du lot.

## GRAVE

Aucun démontré.

## MOYEN

1. `docs/REGLES.md` P5 présentait l'arrêt de la formule payante comme acquis. Corrigé dans le texte après la relecture (« à arrêter le 27/01/2027 »), aucun code touché.

## FAIBLE

1. Mise en service : au lancement à la main, choisir la branche recette (main est proposée par défaut), entre 0 h et 5 h.
2. Maintenance de nuit : une correction de code sans fiche de lot est refusée par la recette, comme avant ; elle est maintenant rejouée à chaque passage de nuit jusqu'à un `git revert`.
3. Un lot resté rouge plus de 24 h puis corrigé en journée part en journée : une seule mise en ligne ce jour-là quand même.
4. Tableau de nuit : la recette peut y être dite « pas passée à son dernier horaire » la première nuit.
5. Anciens tests de cadence remplacés : à nommer dans la fiche de fin (fait).

## Contrôlé

Horaires et expressions GitHub, sorties entre travaux, travaux sautés, concurrence, permissions, contrôle en ligne de surveillance.yml, contrôle du lot la nuit, tests assouplis un par un, `--vercel` inchangé. Tests ciblés : 45 réussis, 0 échec. Non vérifié : comportement réel de GitHub (horaire, liste des envois) et facturation Vercel.

Refus précédents, lots arrêtés et jamais envoyés : cadence-jour-1 (deux refus), cadence-jour-2 (deux refus).
