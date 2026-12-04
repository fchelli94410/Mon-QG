# Mon QG : règles pour Claude

## Mise en ligne (décision de Franck du 04/12/2026)
- Vercel gratuit : 100 mises en ligne par jour au plus, sinon tout est bloqué 24 h.
- Pendant le travail : commits et envois seulement sur la branche `claude/...` (elle ne se construit pas, voir vercel.json).
- `git push origin HEAD:main` : UNE fois par lot de corrections, quand tout est fini et `npm test` à 0 échec. Jamais une mise en ligne par petite correction.
- Le projet Vercel « product-builder » est un doublon : sa construction est coupée (commande d'ignorance `exit 0`). Ne pas la rallumer.
