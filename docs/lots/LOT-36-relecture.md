Verdict : pro

Lot 36 : tableau « travail pro » (14 métriques, docs/TABLEAU-PRO.md généré par scripts/tableau-pro.mjs) et feuille de route dans le dépôt (docs/FEUILLE-DE-ROUTE.md, copie sans montants par scripts/feuille-de-route.mjs), test bloquant tests/tableau-pro.test.js. Demande de Franck du 21/12/2026 10 h 35.

- base : 087b003b8c12013bb9ed01e5ddd806c1567df327
- relu : 72e6913364e461e580ce4eae2c9f890547f0c51e
- relecteur indépendant : a699bc11e1be84c45 (2e relecture ; la 1re, a75c70e0f6d7894a0, avait dit « non » : historique comparé sans masquage, tableau publié périmé, actions sans état invisibles, sous-lignes « Fait » copiées, pas de test du tableau publié, doublon passé bloquant ; tous corrigés).

Résultat : 0 GRAVE. 18 tests sur 18 (tableau-pro, cartographie, garde-fous), CI=1 4 sur 4, controle-lot --montants 0 erreur, eslint et tsc 0 erreur ; tableau régénéré identique octet pour octet au fichier publié ; feuille lue en entier : aucune donnée réelle nouvelle.

MOYEN non bloquant (lot suivant) : la copie écarte une liste d'étiquettes interdites au lieu de ne garder que les critères (« * Fait : », « Commentaire : » passeraient) ; aucun contrôle des noms de personne.
FAIBLE (lot suivant) : montants à point ou numéros avec lettre non masqués ; « Fini quand : » vide suivi d'une sous-ligne quelconque compté ; actions mal écrites (« 1.⬜ », « 1) ») invisibles ; action ✅ modifiée une fois rouverte pour toujours ; liste finiesSansFiniQuand non figée par le test ; resteMontant non appelé par un test sur la feuille.
