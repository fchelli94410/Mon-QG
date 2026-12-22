Verdict : pro

Base : 5a17272b61e39dec64e66030bf530796281b756f
Relu : 34deb6d742fb55cfd8e993185b93e83aea8eaca9

## Vérifié

- `git diff origin/main...HEAD` (hors .md) et fiche de lancement.
- Registre comparé à origin/main par script node : 41 entrées avant et après, identiques une fois « an » retiré, `_source` inchangé, seule année 2025.
- `annees.mjs` joué avec et sans `--limite` :
  - 2026-12-31 : `an=2025`, aucun avertissement, code 0.
  - 2027-01-01 et 2027-04-30 : `an=2025`, `::warning::2026 non jugé`, code 0.
  - 2027-05-01 : `--limite` rend `::error::` et code 1 ; sans `--limite`, code 0.
  - `--an= --date=` vides (passage programmé) : `an=2025`.
  - `--an='2025; echo x'` : refusé, code 1.
- Expressions Actions, par lecture : entrées passées par `env` et citées, aucune injection. Si node échoue, l'étape échoue, rien n'est écrit dans la sortie et les étapes `always()` sont gardées par `outputs.an != ''`. L'étape `--limite` tourne toujours. Les avertissements sur stderr ne polluent pas `$GITHUB_OUTPUT`.
- `surveillance.yml` suit bien les trois noms de robots : échec = alerte.
- Vercel : les deux JSON sont lus par `req()` littéral, comme `config/liasse_is.json`, sans besoin d'`includeFiles`. Pas de `.vercelignore`.
- Liasse : le registre n'a qu'un lecteur serveur. En 2025, mêmes écarts qu'avant ; année non jugée, comportement inchangé.
- Fuseau Europe/Paris et comparaison de dates corrects.
- Tests ciblés (annees, intermediaires, classement, case-generique, config, lot28, autre-personne, garde) : 98, 95 réussis, 0 échec, 3 sautés.
- valeurs-en-dur, independance, journaux-publics, compta-garde : 33/33.
- `tsc -p tsconfig.json` : code 0 ; eslint sur les fichiers modifiés : code 0.
- Non vérifié : passage réel sur GitHub et en production (la preuve de fin de la fiche reste à produire), et `npm test` complet.

## Défauts

GRAVE : aucun.

MOYEN : aucun.

FAIBLE :

1. `compta/preuves/annees.js:41` : seuls les exercices après le dernier jugé sont signalés. Si le lot suivant remplace 2025 par 2026 dans la liste, 2025 cesse d'être jugé sans avertissement, et la liasse 2025 reprend tous les écarts, toutes années confondues. Correction (lot C3-2) : ajouter 2026 sans retirer 2025, avec un test qui exige que toute année du registre reste jugée. Le test actuel du registre réel l'attraperait déjà tant que des écarts 2025 y figurent.
2. `compta/preuves/annees.mjs:16` : un lancement manuel `an=2026` annonce quand même « 2026 non jugé » alors qu'il le juge. Correction : préciser « non jugé chaque nuit ».
3. `.github/workflows/compta-journal.yml:67` : un essai manuel avec une date simulée après la limite ouvre une vraie alerte ; un essai réussi avec une date antérieure, après la limite réelle, la ferme jusqu'à la nuit suivante. Correction : préfixer le nom de l'essai, ou le signaler dans la description de l'entrée.
4. Hors périmètre : `.github/workflows/compta-garde.yml:31` (manuel, mesure seule) choisit encore l'année par la date. `api/_compta.js:252` et `api/_liasse_is.js:322` font de même pour leur année par défaut.
