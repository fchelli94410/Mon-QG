# Audit de la comptabilité Mon QG — 04 et 05/12/2026

**Faille** = cas où l'outil affiche un chiffre ou un statut faux **sans avertir**. Chaque faille a été prouvée par un script, corrigée par famille (cause racine), puis verrouillée par un test (souvent un test de propriété sur des centaines ou des milliers de cas générés). Boucle arrêtée au premier tour sans faille grave ni moyenne.

## Résultat par tour

| Tour | Graves | Moyens | Mineurs | Thèmes principaux |
|---|---|---|---|---|
| 1–2 | ~12 | — | — | FEC, provisions, quotes-parts, dates « 2025 / 2025-Q4 », registre illisible |
| 3 | 1 | — | — | mémoire OneDrive bloquée |
| 4 | 1 | — | — | régression mois/année |
| 5 | 3 | 3 | 1 | trimestres « Q4 », mois abrégés, achat sans date en 2033-C, signature prise pour la société, 3 PDF max |
| 6 | 2 | 2 | 5 | onglet Impôt vert malgré erreurs, déficits > 10 ans projetés |
| 7 | 0 | 3 | 3 | écarts base commune non montrés, cartes Mes comptes |
| 8 | 1 | 2 | — | base commune illisible = vert ; dates à espaces |
| 9 | 1 | 2 | 3 | OneDrive en panne = provision déduite 2 fois en vert |
| 10 | 0 | 2 | 3 | date de réception vs date du document ; liasse IS en panne |
| 11 | 1 | 3 | 1 | dates nues ignorées (régression du tour 10), attente fermée si IA en panne, FEC illisible = absent |
| 12 | 0 | 2 | 4 | dates en lettres ; relance Notion fermée sans lecture |
| 13 | 0 | 3 | 2 | « exigible au », « valeur au », « Lot 3 novembre » |
| 14 | 0 | 2 | 3 | pannes OneDrive partielles |
| 15 | 0 | 2 | 0 | frais Chelsy, « trouvé ailleurs » ≠ moteur des cases |
| **16** | **0** | **0** | 2 (construits, corrigés) | — |

Tests : de ~700 à **944**, tous verts, recette verte à chaque mise en ligne.

## Familles de causes et verrou posé

1. **Lecture des dates dans les noms de fichiers** (la plus récidivante). Règle finale unique (`api/_lmnp_dates.js`) : date de **réception** (tête `AAAA-MM-JJ`, date de modification) ≠ date **propre** du document (« du », « au », « arrêté au », « clos le », date nue, date en lettres) ; dates d'une **autre chose** ignorées (« né le », « envoyée le », « bail du », « échéance » hors appels de fonds…). Verrous : tests d'invariance (séparateur, écriture en chiffres ou en lettres, préfixe « AAAA - », ajout d'une date parasite, numéro de lot) — plus de 50 000 noms générés.
2. **Panne silencieuse d'une source** (OneDrive, FEC, notes, Points réglés, IA). Règle : « absent » seulement si toutes les recherches ont répondu ; sinon `nonLu` → bandeau orange, `fiable = false`, pas de cache. Verrou : test qui met chaque adresse OneDrive en panne tour à tour.
3. **Écran qui n'affiche pas les signaux du moteur** (Impôt, Déclaration, cartes Mes comptes, liasse IS). Règle : tout écran de résultat porte erreurs, autocontrôle, cohérence et sources non lues.
4. **Règles recopiées à deux endroits** (« trouvé ailleurs », `parAn`, `projeter`). Règle : une seule fonction (`docDeLAnnee`, moteur des cases réutilisé). Verrou : test d'équivalence (20 578 essais).
5. **Cas vide pris pour « cette année »**, **plafond silencieux**, **signature prise pour preuve**, **fermeture sans lecture** : corrigés et testés (audits 5, 11, 12).

## Mesure sur les vraies données 2025

- LMNP 2025 en ligne : autocontrôle OK, 0 erreur, aucune source non lue, impôt « fiable ».
- Écarts avec le FEC Fideliance, expliqués (note grise) : Le Havre +36,50 € (erreur Fideliance), +0,08 € produits divers, classement de l'assurance emprunteur (ligne 242 / 294). Résultat imposable identique.
- IR 2025 : avis reproduit exactement.

## Limites connues (non des failles)

- Un nom de fichier vraiment ambigu (« appt 10 décembre 2025 ») est lu dans le sens qui laisse une case rouge visible plutôt qu'un vert silencieux.
- Recherche « partout » 20–35 % plus lente qu'avant dans le pire cas (≈1,5 s pour 25 000 fichiers).
