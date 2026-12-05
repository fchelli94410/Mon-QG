> **Archivé le 05/12/2026 — remplacé par `docs/DECISIONS.md` (décisions) et `docs/CADRAGE-COMPTA.md` § 0 (historique).** Gardé pour l'historique ; ne plus le suivre.

# Outil LMNP — Journal de projet

## Décisions de Franck (reprises du journal Mon QG)
- 26/11 : on ne touche pas aux chiffres du registre sans son accord.
- 03/12 : audit complet (fonctionnel + code) avant toute correction ponctuelle ; outil fiable à 100 %, à jour à chaque ouverture, avec pointage, tests des calculs et contrôles automatiques.
- 03/12 : relevé bancaire = vérité en cas de contradiction ; marge d'erreur zéro ; arrondis tracés ; plus d'expert-comptable dès 2027 ; un point réglé ne ressort plus ; rien n'est demandé à la comptabilité jusqu'au 01/12.
- 03/12 : cahier des charges avant le code ; documentation de niveau professionnel ; tests automatiques.

## Incidents passés devenus tests permanents
| Incident | Date | Test |
|---|---|---|
| Chauffe-eau Le Havre amorti deux fois (52 €) | 26/11 | Entrée du registre des points réglés ; contrôle « même objet amorti deux fois » : à faire |
| Cleerz 1 182,84 € passé deux fois en 2025 (grand livre Fideliance) | 26/11 | `tests/controles.test.js` (doublons) + registre |
| Recette Airbnb « T1 Paix » (~23 787 €) comptée sur deux biens | 26/10 | Registre ; contrôle automatique : à faire |
| Facture non parvenue 1 032 € provisionnée en 2025 | 03/12 | `tests/controles.test.js` (provisions) |
| 9 cases « reçu » sans preuve | 03/12 | `tests/autocontrole.test.js` (4 cas pointage) |
| Un point réglé ressorti comme nouveau | 03/12 | `tests/reglees.test.js` (8 cas) |

## Journal des changements
### 03/12/2026
- Audit : code du moteur lu en entier ; 395 tests de départ, tous verts.
- Cause des 9 « reçu » sans preuve : `etatLMNP` créait la ligne « Justificatifs de toutes les dépenses » en `ok` sans pièce ni décision. Correctif : `lirePointage` renvoie les comptes par mois et chaque case `ok` porte sa preuve ; `autocontroleEtat` accepte la preuve par pointage et signale deux nouveaux cas (`pointage_sans_ligne`, `pointage_incoherent`).
- Ajout `api/_reglees.js` (registre des points réglés) branché sur `etatLMNP` ; fichier optionnel `Points réglés.json`.
- Ajout `api/_controles.js` : second moteur, doublons de charges, provisions N-1, relevé qui fait foi, quote-part tracée. Second moteur et doublons branchés sur `chiffresLMNP`.
- Tests : 395 → 414 unitaires, tous verts ; `npm test` complet vert.

## Risques et points ouverts
- Le cache de 5 minutes empêche « à jour à chaque ouverture » (G1).
- Les données OneDrive réelles n'ont pas été relues pendant cette séance : les nouveaux contrôles ont été testés sur le registre 2026 de test (`tests/registre-2026.json`, avant les lignes du 20/11). Un passage en ligne reste à faire après mise en ligne.
- `pointage_sans_ligne` peut sonner pour un mois sans aucune ligne de relevé (relevé manquant ou mois vraiment vide) : à confirmer sur les vraies données.
- Estimation : la quote-part de l'assurance du prêt de Montévrain (1 059,96 × 27,94 % = 296,15 €) diffère de 4 centimes de la ligne saisie (296,11 €) : le taux exact (rapport des surfaces) n'est pas encore connu ; le contrôle de quote-part le dira.
- Non faits : lecture automatique des comptes 408 du grand livre, contrôle « recette sur deux biens », contrôle « même objet amorti deux fois », branchement de `peutPoserQuestion`, fonds de travaux, comparaison grand livre / FEC.
