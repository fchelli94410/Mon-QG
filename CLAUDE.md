# Mon QG : règles pour Claude

## Mise en ligne (décision de Franck du 04/12/2026)
- Vercel gratuit : 100 mises en ligne par jour au plus, sinon tout est bloqué 24 h.
- Pendant le travail : commits et envois seulement sur la branche `claude/...` (elle ne se construit pas, voir vercel.json).
- Mise en ligne : UNE fois par lot de corrections, quand tout est fini et `npm test` à 0 échec, par `git push origin HEAD:recette` (jamais directement sur main). Le robot `.github/workflows/recette.yml` relance les tests et pousse sur main seulement si tout passe ; s'il bloque, fusionner origin/main puis repousser.
- Le projet Vercel « product-builder » est un doublon : sa construction est coupée (commande d'ignorance `exit 0`). Ne pas la rallumer.
