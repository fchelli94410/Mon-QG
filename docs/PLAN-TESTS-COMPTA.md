# Mon QG comptabilité — plan de tests et de recette (étape 5 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 1.0 | 05/12/2026 | **validé par Franck le 05/12/2026** (figé ; tout changement passe par une demande de changement) | `docs/MATRICE-EXIGENCES.md` v1 (04/12, 22 exigences) → v2 (77) ; `docs/AUDIT-FAILLES.md` et `docs/AUDIT-COMPTA-2026-12-05.md` deviennent ses annexes | — |

Cadre : cahier des charges v2, spécifications fonctionnelles v1.0 et techniques v1.0 (validés le 05/12/2026).
Ce document dit **comment on prouve** que chaque exigence est tenue : par un test automatique (Code) et par un
contrôle sur les vraies données (Réel). La liste exigence par exigence est dans `docs/MATRICE-EXIGENCES.md` v2.

---

## Synthèse d'une page (c'est elle que Franck signe)

1. **Chaque exigence a son test**, écrit dans `docs/MATRICE-EXIGENCES.md` v2 : 77 exigences, chacune avec son
   fichier de code, son test existant ou son test d'acceptation à écrire. Un test automatique refuse la mise en ligne
   si une exigence du cahier des charges manque à la matrice.
2. **Mesure du 05/12/2026** (commande `npm test`, une seule fois, contradiction X5 close) : **1 011 tests, 1 010
   réussis**. Le seul échec est `tests/restauration.test.js` dans la machine de travail de Claude (la base de test
   refuse de démarrer en administrateur) ; il passe sur la recette GitHub (recette verte à 17 h 39).
3. **État du code** : 29 exigences faites, 11 en partie, 37 à faire. Pour les 37, le test est écrit **avant** le code,
   au début de chaque lot de l'étape 6.
4. **Non-régression** : les déclarations 2025 refaites à l'euro près (LMNP, foyer, FCI, Chelsy) sont rejouées à
   chaque mise en ligne. Si un seul euro bouge, le lot est annulé.
5. **Recette sur tes vraies données** (étape 8) : un scénario de 12 contrôles (§ 5), mené par Claude, avec un
   procès-verbal que tu signes. Seuls tes gestes H1 à H4 y figurent.
6. **Défaut trouvé en écrivant ce plan** : le robot de maintenance de nuit publie ses corrections directement en ligne,
   sans passer par la recette (X8). Il n'est pas modifié aujourd'hui ; sa correction est ajoutée au lot T10. Un
   test empêche tout autre robot de faire pareil.

Signature de Franck : « validé », le 05/12/2026 (décision D21 de `docs/DECISIONS.md`).

---

## 1. Niveaux de test

| Niveau | Ce qu'il prouve | Outil | Où | Quand |
|---|---|---|---|---|
| 1. Règle | une règle de calcul ou de contrôle, cas par cas (bornes comprises) | `node --test`, fonctions pures | `tests/*.test.js` | chaque changement |
| 2. Module | une chaîne (relevé → écritures → FEC → liasse ; registre → liasse) sans réseau, avec faux services | `node --test`, `tests/faux.js` | `tests/*.test.js` | chaque changement |
| 3. Non-régression 2025 | les 4 déclarations 2025 = déposées, à l'euro | `tests/liasse-lmnp-2025.test.js`, `tests/liasse-is.test.js`, `tests/perso.mjs`, `tests/ecarts-2025.test.js` | idem | chaque mise en ligne |
| 4. Écran | l'écran s'ouvre, affiche, ne plante pas | Chromium (`tests/navigateur.test.js`, robot `ecran`) | idem | chaque mise en ligne, robot d'écran |
| 5. Documents | carte, index, matrice, failles, règles cohérents avec le code | `tests/cartographie.test.js`, `tests/matrice.test.js`, `tests/failles.test.js`, `tests/garde-fous.test.js`, `tests/plan-tests.test.js` | idem | chaque changement |
| 6. Réel (contrôle de nuit) | les chiffres sur les vraies données : papiers, banque, contrôles bloquants, empreintes | robot `bilan-nuit` (à faire), outils `etat_lmnp`, `etat_gestion` | Supabase, OneDrive | chaque nuit |
| 7. Recette utilisateur | le tout, avec Franck, sur 2026 | scénario § 5 | — | étape 8 |

## 2. Règles de test

| N° | Règle |
|---|---|
| RT-1 | Une exigence `manque` reçoit son test d'acceptation **avant** son code ; le test échoue d'abord, puis passe. |
| RT-2 | Jamais un test désactivé, sauté ou affaibli pour passer au vert. Un test qui gêne se discute à l'étape 2. |
| RT-3 | Chaque incident réel devient un test (`tests/garde-fous.test.js` relie incident → test, existe). |
| RT-4 | Un test cite ses chiffres de référence depuis la configuration ou les déclarations déposées, jamais un chiffre recopié d'un écran (`tests/copie-test.test.js`, existe). |
| RT-5 | Les montants de test sont en centimes ; les bornes sont toujours testées des deux côtés (3 000 € et 3 001 € ; 120 et 121 nuits ; plafond et plafond + 1 €). |
| RT-6 | Aucun test n'appelle impots.gouv, Outlook en envoi, ni la vraie base en écriture (faux services). |
| RT-7 | Un test « Réel » ne modifie rien : lecture seule (session robot `ROBOT_LECTURE`, existe). |
| RT-8 | La matrice est mise à jour dans le même changement que le code ; `tests/matrice.test.js` refuse un état ou un fichier faux. |

## 3. Critères d'entrée et de sortie

| Moment | Entrée | Sortie |
|---|---|---|
| Lot (étape 6) | exigences du lot `manque` ou `partiel`, tests d'acceptation écrits et rouges | tests du lot verts ; `npm test` 0 échec ; chiffres 2025 inchangés ; matrice à jour ; recette GitHub verte |
| Tests automatiques (étape 7) | tous les lots Must livrés | 0 échec ; toutes les exigences Must à `fait` dans la matrice |
| Recette utilisateur (étape 8) | étape 7 finie ; papiers 2026 de décembre reçus (janvier 2027) | 12 contrôles du § 5 verts ; PV signé |
| Mise en production (étape 9) | PV signé | contrôles de nuit verts 30 nuits de suite (critère 2) |

## 4. Tests d'acceptation à écrire, par lot

Ordre de l'étape 6 (cahier des charges § 6). Chaque ligne renvoie à la matrice pour le détail.

| Lot | Exigences | Tests à écrire (fichier prévu) | Cas particuliers couverts |
|---|---|---|---|
| 1. Collecte | COL2, COL4, COL5, COL7 | `tests/boite-arrivee.test.js`, `tests/banque-juge.test.js`, extension de `tests/pieces.test.js` | CP3 à CP7, CP13 |
| 2. Déclarations | FC1, FC2, L5, L7, P5, P6, P8, R1, R3, S1, S5 | `tests/feuille.test.js`, `tests/controles-compta.test.js`, `tests/registre-39c.test.js`, extension de `tests/calendrier.test.js` | CP8 à CP12, CP14 à CP22, CP24 à CP31, CP35 |
| 3. Structure | S2, SEC1, SEC2 | `tests/cloture.test.js`, `tests/interdits.test.js` (lecture du code + hook), `tests/locataires.test.js` | CP27, CP32, CP36 |
| 4. Suivi | T9, SUI2, SUI3, SUI4, T10 | `tests/bilan-nuit.test.js`, `tests/demandes.test.js`, extension de `tests/plan-tests.test.js` (X8) | CP1, CP2, CP37 |
| 5. Should puis Could | le reste | un fichier par exigence ou par famille | CP23, CP33, CP34 |

## 5. Scénario de recette sur les vraies données (étape 8)

Mené par Claude en lecture seule, sur l'année 2026, après réception des papiers de décembre (janvier 2027). Chaque
contrôle a un résultat attendu chiffré et une preuve (capture, fichier, ligne du journal). Franck n'intervient que
pour H1 à H4.

| N° | Contrôle | Attendu | Preuve |
|---|---|---|---|
| R-1 | Ligne d'arrivée 2026 des 4 déclarations | 100 % chacune (papiers, banque, contrôles, signature) | capture de « Mes comptes » |
| R-2 | Banque : débits 2026 des 4 | 0 « à justifier » | export du pointage |
| R-3 | Boîte d'arrivée | 0 fichier en attente depuis plus de 7 jours | capture |
| R-4 | LMNP : registre 2026 → liasse | contrôles bloquants verts ; état 39 C par bien = stock au 31/12 ; 2042 C PRO = 2031 | feuille de contrôle |
| R-5 | FCI et Chelsy : relevés → FEC → liasse | FEC accepté par Test Compta Demat ; bilan équilibré ; IS et 2572 cohérents | rapport Test Compta Demat, feuille |
| R-6 | Foyer : 2042, 2044, DRI, 3916 | 0 case disparue sans raison ; tous les comptes étrangers de 2025 présents | « Avant dépôt » |
| R-7 | Feuilles de contrôle | 4 feuilles, chaque case avec sa pièce, ordre EFI | PDF des feuilles |
| R-8 | Signature puis changement d'un chiffre (sur la copie de test) | signature annulée | journal |
| R-9 | Clôture d'un exercice (copie de test) puis modification d'une écriture | alerte bloquante la nuit suivante | `nuit:<date>` |
| R-10 | Compteur des nuits | au moins 7 nuits sans alerte bloquante avant le PV (30 avant « terminé ») | `compteur-nuits` |
| R-11 | Demandes faites à Franck pendant la recette | toutes classées H1 à H4, 0 « défaut » | journal des demandes |
| R-12 | Plan B | un tiers peut suivre la feuille et l'export sans Mon QG (relecture par l'expert, D15) | avis écrit de l'expert |

**Procès-verbal de recette** : liste des 12 contrôles, résultat, preuve, réserves éventuelles (chaque réserve devient
une exigence à l'étape 2 avec sa priorité). Signé par Franck. Sans signature, pas d'étape 9.

## 6. Environnement de test

- **Machine de Claude** : `npm ci` puis `npm test`. Limite connue : `tests/restauration.test.js` y échoue (PostgreSQL
  refuse `initdb` en administrateur) ; ce test fait foi sur la recette GitHub.
- **Recette GitHub** (`.github/workflows/recette.yml`) : `npm test` complet ; met en ligne seulement si tout passe.
- **Copie de test** des vraies données (`tests/copie-test.test.js`, existe) pour les contrôles qui écrivent (R-8, R-9).
- **Robot d'écran** (`.github/workflows/ecran.yml`) en session lecture seule.

## 7. Annexes

- `docs/MATRICE-EXIGENCES.md` v2 : la matrice exigence → code → test (77 lignes).
- `docs/AUDIT-FAILLES.md` : failles connues par classe, reliées aux exigences ; compteur `node scripts/compteur-failles.mjs`
  (0 ouverte au 05/12).
- `docs/AUDIT-COMPTA-2026-12-05.md` : audit du 05/12, preuve historique.
