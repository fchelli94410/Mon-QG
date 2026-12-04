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
| 2.5 | Schéma de base de données versionné | Conforme (corrigé le 04/12) | `docs/schema-coeur.sql`, `docs/schema-memoire.sql` (avec la signature de `qg_chercher` et `qg_sujet`), `api/_schema.js` ; chaque nuit la vraie base est comparée au schéma écrit (contrôle « schéma de la base », `api/_garde.js`) et son schéma est gardé avec la sauvegarde ; `tests/schema.test.js`. texte complet de `qg_chercher` et `qg_sujet` dans `docs/fonctions-memoire.sql` (copié de la base le 04/12) |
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
| 3.3 | Un seul exemplaire du code | Conforme (corrigé le 04/12) | dépôt : test « aucun fichier de code en double » ; copie OneDrive `code/pb/` supprimée le 04/12 avec l'accord de Franck (corbeille OneDrive 93 jours) |
| 3.4 | Fichiers de taille raisonnable | Conforme (corrigé le 04/12) | `api/mcp.js` 1 366 → 109 lignes (outils dans `_outils_aides.js`, `_outils_journee.js`, `_outils_notes.js`, `_outils_dossiers.js`, contenu des 29 outils vérifié identique) ; `api/_tri.js` 1 290 → 672 (`_tri_boite.js`, `_tri_envois.js`, mêmes exports). Garde : tout fichier ≤ 700 lignes sauf 4 anciens plafonnés (`_lmnp.js`, `home.js`, `_coeur/index.js`, `_souvenirs.js`) |
| 3.5 | Peu de dépendances, versions figées | Conforme | 6 dépendances (`package.json`), `package-lock.json` |
| 3.6 | Aucun secret dans le code | Conforme | variables Vercel (`CARTOGRAPHIE.md` §7) ; robots lisent les secrets GitHub |
| 3.7 | Vérification automatique du code (linter) | Conforme (corrigé le 04/12) | ESLint (`eslint.config.js`, seulement les règles qui trouvent de vrais bugs), lancé par `npm test` ; a trouvé un bloc mort dans `api/journal.js` (retiré) |
| 3.8 | Typage | Conforme (corrigé le 04/12) | Contrôle des types TypeScript **strict** sans compiler (`tsconfig.json`, `checkJs`, `strict`) sur tout le code serveur (`api/`, 86 fichiers) : 193 + 143 points relevés, tous corrigés sans changer le comportement, aucun vrai bug (1 garde ajoutée par prudence) ; 2 règles coupées avec leur raison (types de ~2 500 paramètres, erreurs attrapées) ; lancé par `npm test` ; `tests/types.test.js` garde la portée et le mode strict |
| 3.9 | Rien d'écrit en dur (noms de biens, montants) | Conforme (corrigé le 04/12) | test « aucun nom de bien ni montant de Franck écrit en dur » |

## 4. Tests

| # | Pratique | État | Preuve |
|---|---|---|---|
| 4.1 | Tests automatiques des règles et des calculs | Conforme | 508 tests (`tests/*.test.js`) + 7 scripts (`npm test`) |
| 4.2 | Test de non-régression chiffré (mêmes résultats) | Conforme (corrigé le 04/12) | `tests/donnees/reference-avant-config.json` comparé à chaque `npm test` |
| 4.3 | Un test par incident | Conforme (corrigé le 04/12) | `tests/garde-fous.test.js` liste `INCIDENTS` (14 incidents, chacun relié à son test) |
| 4.4 | Tests de mutation (le test échoue vraiment si le code est faux) | Conforme | `tests/mutation-renfort*.test.js` |
| 4.5 | Tests lancés à chaque mise en ligne | Conforme (corrigé le 04/12) | `.github/workflows/tests.yml` (push sur `main`) ; avant : seulement à la main et la nuit (`maintenance.yml`) |
| 4.6 | Tests de bout en bout dans un navigateur | Conforme (corrigé le 04/12) | `tests/navigateur.test.js` : Chromium ouvre le vrai écran (`public/`) branché sur le vrai cœur (base en mémoire) ; aucune erreur JavaScript, tâches et onglets affichés ; échoue si l'écran casse (vérifié) |
| 4.7 | Zéro écart accepté sans cause | Conforme (corrigé le 04/12) | `controleCommun` et bilan FCI sans tolérance ; `ecartsExpliques` ; test « zéro écart » |

## 5. Mise en ligne

| # | Pratique | État | Preuve |
|---|---|---|---|
| 5.1 | Mise en ligne automatique et reproductible | Conforme | push `main` → Vercel projet `mon-qg` |
| 5.2 | Pas de mise en ligne inutile (limite Vercel) | Conforme (corrigé le 04/12) | branches `claude/**` sans déploiement ; test « limite Vercel » (≤ 12 fonctions) |
| 5.3 | Retour arrière en minutes | Conforme | Vercel : promotion de la version précédente (`LMNP-PLAN-V2.md` R5) |
| 5.4 | Vérification après mise en ligne | Conforme (corrigé le 04/12) | robot `surveillance.yml` (à chaque mise en ligne Vercel) : page, scripts, fonctions ; panne → tâche du jour pour Franck |
| 5.5 | Journal des versions | Conforme | `docs/LMNP-JOURNAL-DE-PROJET.md`, historique git |

## 6. Exploitation au quotidien

| # | Pratique | État | Preuve |
|---|---|---|---|
| 6.1 | Tâches planifiées documentées | Conforme | `CARTOGRAPHIE.md` (crons Vercel), `.github/workflows/` |
| 6.2 | Maintenance automatique de nuit | Conforme | `maintenance.yml` (tests + erreurs relevées dans l'appli) |
| 6.3 | Alerte quand un robot échoue | Conforme (corrigé le 04/12) | `surveillance.yml` + `api/_garde.js` : tout robot planifié qui échoue → tâche « Robot X en panne : le faire réparer par Claude » (une par robot et par jour) + journal ; test : chaque robot planifié est surveillé |
| 6.4 | Journaux d'erreurs lisibles | Conforme | `console.warn` côté Vercel, relevés par `op=maint` |
| 6.5 | Sauvegarde des données | Conforme (corrigé le 04/12) | robot `sauvegarde.yml` chaque nuit : tables du cœur copiées sans aucun secret (`api/_garde.js`), gardées 90 jours dans GitHub (gratuit) ; la mémoire se reconstruit depuis Outlook / Notion / OneDrive |
| 6.6 | Sécurité de la connexion | Conforme (corrigé le 04/12) | `api/_essais.js` : 10 essais faux en 15 min depuis la même adresse → bloqué 15 min (compteur dans la base) ; `tests/essais.test.js` |
| 6.12 | Aucune fonction coupée à 60 s | Conforme (corrigé le 04/12) | tri des mails : chaque étape de fin a un budget, le travail reporté est gardé (`fichesAttente`) ; `tests/tri-budget.test.js` |
| 6.7 | Coûts suivis | Conforme | `AUDIT-2026-12-03.md` §7 (minutes GitHub ≈ 1 650 / 2 000) ; +≈ 2 min par push sur `main` depuis le 04/12 |
| 6.8 | Guide d'exploitation | Conforme | `docs/LMNP-GUIDE-EXPLOITATION.md` |
| 6.9 | Ce qui manque visible en temps réel | Conforme | écran « Ce qui manque » : lecture OneDrive, cache 5 min vidé à chaque décision ou rangement, bouton Actualiser sans cache |
| 6.10 | Piste d'audit sans expert-comptable (2027) | Conforme | FEC (`api/_fec.js`), registre des points réglés (`api/_reglees.js`), écarts expliqués, preuve de chaque case (`recu_sans_preuve`), relevé qui fait foi (`retenirMontant`) |
| 6.11 | Chercher avant de répondre | Conforme | `REGLES.md` C7, `tests/carte.test.js` |

## Bilan

- **Conformes : 51** (dont 22 corrigés le 04/12).
- **Écarts : 0**. Limites connues : le texte des fonctions n'est comparé à la base que par leur signature (le recopier après une modification dans Supabase) ; contrôle des types strict sauf 2 règles (types des paramètres non écrits, erreurs attrapées non typées).
- **Non concerné : 1** (2.11).
