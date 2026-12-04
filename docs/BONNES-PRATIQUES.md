# Bonnes pratiques de A à Z : où en est Mon QG (04/12/2026)

Étude demandée par Franck le 04/12 : de l'idée et du cahier des charges jusqu'à l'exploitation au quotidien.
Pour chaque pratique : **Conforme**, **Écart** ou **Non concerné**, avec la preuve dans le dépôt.
Périmètre : un seul utilisateur (Franck), outils gratuits ou déjà payés, plus d'expert-comptable à partir de 2027 (piste d'audit obligatoire).
« Corrigé le 04/12 » = l'écart existait au début de l'étude et a été corrigé dans ce même travail.

## 1. Idée et besoin

| # | Pratique | État | Preuve |
|---|---|---|---|
| 1.1 | Le besoin est écrit avec les mots de l'utilisateur | Conforme | `docs/LMNP-CAHIER-DES-CHARGES.md` §1, `docs/CAHIER-DES-CHARGES.md` |
| 1.2 | Exigences numérotées et vérifiables | Conforme | `CAHIER-DES-CHARGES.md` (A1…, V1…, S1…), `LMNP-CAHIER-DES-CHARGES.md` (R1…R10, A–G) |
| 1.3 | Critères d'acceptation (« quand est-ce fini ? ») | Conforme | `LMNP-CAHIER-DES-CHARGES.md` §5 « 100 % » |
| 1.4 | Périmètre écrit, y compris ce qu'on ne fait pas | Conforme | `docs/CONFIGURATION.md` (pas de comptes utilisateurs ni multi-clients) |
| 1.5 | Contraintes de coût écrites | Conforme | `docs/REGLES.md` P5 (gratuit), R7 du cahier LMNP |
| 1.6 | Plan de travail avec priorités et état | Conforme | `docs/LMNP-PLAN-DE-TRAVAIL.md` |
| 1.7 | Décisions datées, l'ancienne règle rayée quand elle change | Conforme (corrigé le 04/12) | `docs/REGLES.md` §2 ; C10 ; test « registre des règles » (`tests/garde-fous.test.js`). Avant : 20 règles contradictoires |
| 1.8 | Les décisions dites à l'oral sont écrites | Conforme (corrigé le 04/12) | `REGLES.md` C6 (`noter_journal` + `retenir`), test « décision dite » |

## 2. Conception

| # | Pratique | État | Preuve |
|---|---|---|---|
| 2.1 | Carte de l'architecture à jour | Conforme | `docs/CARTOGRAPHIE.md` |
| 2.2 | Un seul point d'écriture pour les données | Conforme | `api/_coeur/index.js` (REGLES S2, P1) |
| 2.3 | Données de l'utilisateur séparées du code (configuration) | Conforme (corrigé le 04/12) | `config/*.json`, `api/_config.js`, `docs/CONFIGURATION.md`. Avant : 7 biens, sociétés, bilans, barèmes écrits dans le code |
| 2.4 | Configuration vérifiée au démarrage | Conforme (corrigé le 04/12) | `verifierLmnp`, `verifierGestion` ; test « configuration fausse refusée » |
| 2.5 | Schéma de base de données versionné | Écart (en partie corrigé) | `docs/schema-coeur.sql` ; `docs/schema-memoire.sql` écrit le 04/12 ; le texte de la fonction `qg_chercher` reste **à copier** depuis Supabase (pas d'accès à la base depuis ici) |
| 2.6 | Calculs déterministes, sans IA | Conforme | README « l'IA propose, une règle fixe écrit » ; tous les calculs dans `api/_lmnp.js`, `_perso.js`, `_fci.js`, `_chelsy.js` |
| 2.7 | Argent en centimes entiers | Conforme | `api/_controles.js` `versCentimes`, `quotePart` ; `api/_autocontrole.js` `centimes_non_entiers` |
| 2.8 | Règles fiscales sourcées | Conforme | `config/fiscalite.json` (champ `source` pour chaque valeur) |
| 2.9 | Second moteur de calcul indépendant | Conforme | `deuxiemeMoteur` (`api/_controles.js`) |
| 2.10 | Recherche rapide sur la mémoire (index adapté) | Conforme (corrigé le 04/12) | `fichiersDesAnnees` lit la tranche de clé `fichier:` (`api/_souvenirs.js`) : fin de la coupure 57014 ; test `souvenirs-pagination` |
| 2.11 | Comptes et droits multi-utilisateurs | Non concerné | un seul utilisateur, décision du 04/12 |

## 3. Développement

| # | Pratique | État | Preuve |
|---|---|---|---|
| 3.1 | Gestion de versions, un changement = un commit expliqué | Conforme | historique git, messages en français avec la raison |
| 3.2 | Travail sur une branche, mise en ligne par `main` | Conforme | branches `claude/…`, `vercel.json` `deploymentEnabled` |
| 3.3 | Un seul exemplaire du code | Écart | dépôt : conforme (test « aucun fichier de code en double ») ; **OneDrive : copie `code/pb/` encore présente**, suppression seulement avec l'accord de Franck |
| 3.4 | Fichiers de taille raisonnable | Écart | `api/mcp.js` 1 366 lignes, `api/_tri.js` 1 290 ; garde ajoutée le 04/12 (ils ne peuvent plus grossir, tout nouveau fichier ≤ 700 lignes). `api/_lmnp.js` passé de 1 134 à 989, `api/_gestion.js` de 404 à 172 |
| 3.5 | Peu de dépendances, versions figées | Conforme | 6 dépendances (`package.json`), `package-lock.json` |
| 3.6 | Aucun secret dans le code | Conforme | variables Vercel (`CARTOGRAPHIE.md` §7) ; robots lisent les secrets GitHub |
| 3.7 | Vérification automatique du style (linter) | Écart | seulement `node --check` (`tests/syntaxe.sh`) ; pas d'ESLint (gratuit, à ajouter plus tard) |
| 3.8 | Typage | Écart mineur | JavaScript sans types ; compensé par la validation de la configuration et les tests |
| 3.9 | Rien d'écrit en dur (noms de biens, montants) | Conforme (corrigé le 04/12) | test « aucun nom de bien ni montant de Franck écrit en dur » |

## 4. Tests

| # | Pratique | État | Preuve |
|---|---|---|---|
| 4.1 | Tests automatiques des règles et des calculs | Conforme | 508 tests (`tests/*.test.js`) + 7 scripts (`npm test`) |
| 4.2 | Test de non-régression chiffré (mêmes résultats) | Conforme (corrigé le 04/12) | `tests/donnees/reference-avant-config.json` comparé à chaque `npm test` |
| 4.3 | Un test par incident | Conforme (corrigé le 04/12) | `tests/garde-fous.test.js` liste `INCIDENTS` (14 incidents, chacun relié à son test) |
| 4.4 | Tests de mutation (le test échoue vraiment si le code est faux) | Conforme | `tests/mutation-renfort*.test.js` |
| 4.5 | Tests lancés à chaque mise en ligne | Conforme (corrigé le 04/12) | `.github/workflows/tests.yml` (push sur `main`) ; avant : seulement à la main et la nuit (`maintenance.yml`) |
| 4.6 | Tests de bout en bout dans un navigateur | Écart | retirés le 03/12 avec l'ancien écran ; les écrans actuels ne sont testés que par la syntaxe et les données |
| 4.7 | Zéro écart accepté sans cause | Conforme (corrigé le 04/12) | `controleCommun` et bilan FCI sans tolérance ; `ecartsExpliques` ; test « zéro écart » |

## 5. Mise en ligne

| # | Pratique | État | Preuve |
|---|---|---|---|
| 5.1 | Mise en ligne automatique et reproductible | Conforme | push `main` → Vercel projet `mon-qg` |
| 5.2 | Pas de mise en ligne inutile (limite Vercel) | Conforme (corrigé le 04/12) | branches `claude/**` sans déploiement ; test « limite Vercel » (≤ 12 fonctions) |
| 5.3 | Retour arrière en minutes | Conforme | Vercel : promotion de la version précédente (`LMNP-PLAN-V2.md` R5) |
| 5.4 | Vérification après mise en ligne | Écart | manuelle (état « READY ») ; pas de contrôle automatique de l'appli en ligne juste après |
| 5.5 | Journal des versions | Conforme | `docs/LMNP-JOURNAL-DE-PROJET.md`, historique git |

## 6. Exploitation au quotidien

| # | Pratique | État | Preuve |
|---|---|---|---|
| 6.1 | Tâches planifiées documentées | Conforme | `CARTOGRAPHIE.md` (crons Vercel), `.github/workflows/` |
| 6.2 | Maintenance automatique de nuit | Conforme | `maintenance.yml` (tests + erreurs relevées dans l'appli) |
| 6.3 | Alerte quand un robot échoue | Écart | onglet « Collecte » (voyant par robot, `voyant()` dans `api/_lmnp.js`) ; pas d'alerte poussée vers Franck |
| 6.4 | Journaux d'erreurs lisibles | Conforme | `console.warn` côté Vercel, relevés par `op=maint` |
| 6.5 | Sauvegarde des données | Écart | Notion = copie du cœur (P1) ; pas d'export régulier de Supabase (`qg_memoire`, `qg_etat`) |
| 6.6 | Sécurité de la connexion | Écart | mot de passe unique ; pas de limite du nombre d'essais (`CARTOGRAPHIE.md` §8) |
| 6.7 | Coûts suivis | Conforme | `AUDIT-2026-12-03.md` §7 (minutes GitHub ≈ 1 650 / 2 000) ; +≈ 2 min par push sur `main` depuis le 04/12 |
| 6.8 | Guide d'exploitation | Conforme | `docs/LMNP-GUIDE-EXPLOITATION.md` |
| 6.9 | Ce qui manque visible en temps réel | Conforme | écran « Ce qui manque » : lecture OneDrive, cache 5 min vidé à chaque décision ou rangement, bouton Actualiser sans cache |
| 6.10 | Piste d'audit sans expert-comptable (2027) | Conforme | FEC (`api/_fec.js`), registre des points réglés (`api/_reglees.js`), écarts expliqués, preuve de chaque case (`recu_sans_preuve`), relevé qui fait foi (`retenirMontant`) |
| 6.11 | Chercher avant de répondre | Conforme | `REGLES.md` C7, `tests/carte.test.js` |

## Bilan

- **Conformes : 40** (dont 11 corrigés le 04/12).
- **Écarts : 10** : fonction `qg_chercher` à copier dans le dépôt (2.5), copie `code/pb/` dans OneDrive (3.3), deux gros fichiers (3.4), pas de linter (3.7),
  pas de typage (3.8), pas de test navigateur (4.6), pas de contrôle automatique après mise en ligne (5.4), pas d'alerte robot poussée (6.3),
  pas de sauvegarde Supabase (6.5), pas de limite d'essais de connexion (6.6).
- **Non concerné : 1** (2.11).

Ordre conseillé pour les écarts : 6.5 sauvegarde (export gratuit par robot GitHub), 3.3 suppression de `code/pb/` (accord de Franck), 6.6 limite d'essais,
6.3 alerte robot, 3.4 découpe de `mcp.js` et `_tri.js`, 3.7 linter.
