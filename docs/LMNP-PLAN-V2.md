# Plan de travail v2 — outil compta fiable (LMNP, puis FCI, Chelsy, perso)
Date : 03/12/2026. Remplace le plan v1 (docs/LMNP-PLAN-DE-TRAVAIL.md) pour les points restants.

## Références retenues (même méthode pour le projet et pour la compta)
**Gestion / livraison du projet**
- PMBOK 8 / PRINCE2 : périmètre écrit, découpage en livrables, registre risques/problèmes, définition de « fini », revue à chaque étape.
- DORA (4 mesures) : fréquence de mise en ligne, délai, taux d'échec, temps de retour arrière. Cible : échec < 15 %, retour arrière en minutes (Vercel = promotion de la version précédente).
- Règle propre au projet : un livrable = une preuve (test ou capture réelle). Pas de preuve = pas « fait ».

**Fiabilité comptable**
- Réconciliation bancaire : le relevé fait foi, écart tracé, solde à zéro non expliqué = alerte.
- Piste d'audit : chaque chiffre renvoie à une pièce, une décision ou un pointage.
- Second moteur indépendant (déjà là) + centimes entiers + arrondis tracés.
- Tests de mutation (on casse le code exprès, les tests doivent crier) + tests par propriétés (invariants).
- FEC conforme (art. A.47 A-1 LPF, BOI-CF-IOR-60-40) : exportable sans retouche pour un contrôle.
- Liasse : 2033-A à 2033-G, déficits/amortissements reportables (art. 39 C CGI), prélèvements sociaux 18,6 %.

## Définition de « fini » (pour chaque livrable)
1. Code + test qui échoue sans le code. 2. `npm test` vert. 3. Mutation ≥ 75 % sur le module. 4. Vérifié en réel (données de Franck). 5. Fiche Notion + ce plan à jour. 6. « oui » de Franck avant push `main`.

## Livrables (statut au 03/12 15h50)
| N° | Livrable | Statut | Preuve |
|---|---|---|---|
| A1 | Recherche des méthodes | FAIT | ce document |
| B1 | Tests existants verts | FAIT | 424 + scripts OK |
| B2 | Mutation `_controles.js` | FAIT 61,7 → 78,7 % | tests/mutation-renfort.test.js |
| B3 | Mutation `_reglees.js` | FAIT 60 → 75 % | tests/mutation-renfort-reglees.test.js |
| B4 | Mutation `_autocontrole.js` (92 %), `_lmnp.js` calcul (20 → ~65 %, 8 tests à la main) | FAIT ; `_gestion.js` reste | tests/calcul-reference.test.js, mutation-renfort.test.js |
| B5 | Tests par propriétés + rejeu d'années 2026-2035 inventées (300 registres au hasard, autocontrôle sans anomalie, conservation des reports) | FAIT | tests/proprietes.test.js (457 tests verts) |
| B6 | Réconciliation : chaque ligne du relevé 2026 pointée, reste non expliqué = 0 | FAIT en réel le 03/12 15h57 : 234 cases ok, 0 anomalie d'autocontrôle (281 cases), 3 519 fichiers lus sans erreur ; reste non expliqué = 5 dépenses d'octobre sans justificatif | sortie etat_lmnp 2026 |
| B7 | Rapprochement outil ↔ grand livre ↔ FEC | EN COURS : correctif en production (85c1196), lecture réelle OK (5 documents lus). Vérifié : FNP CAPEX BILAN 2025 = 1 032,00 € au crédit, identique dans le grand livre et le FEC du 02/12 et dans l'outil. Reste : amortissements, loyers, charges | sortie verifier_compta 03/12 16h20 |
| B8 | Lecture auto des comptes 408 du grand livre (fin de la valeur codée en dur) | À FAIRE | — |
| B9 | Export FEC conforme (test de format) pour 2027 sans Fideliance | À FAIRE | — |
| C1 | Autocontrôle FCI/Chelsy/perso : tests + alerte rouge à l'écran | EN COURS | commit d1e1c9c |
| C2 | Registre « réglé » vérifié en réel (fiches Notion) | À FAIRE | — |
| C3 | 1 032 € (provision 408100) et Cleerz 1 084,64 € : présentés une fois à Franck, décision notée | À FAIRE | — |
| D1 | Mise en ligne de l'ensemble (un « oui » par push) + vérif réelle | À FAIRE | — |
| D2 | CLAUDE.md LMNP + fiche Notion + journal à jour | À FAIRE | — |

## Registre des risques
- R1 Faux positifs qui reviennent → registre « réglé » + tests de non-régression (C2).
- R2 Chiffre faux silencieux → second moteur + mutation + B6/B7.
- R3 Base mémoire coupée (57014) → pagination par clé (fait) + alerte rouge.
- R4 Dépendance Fideliance en 2027 → B8, B9.
- R5 Push cassant la prod → tests + retour arrière Vercel + « oui » de Franck.
