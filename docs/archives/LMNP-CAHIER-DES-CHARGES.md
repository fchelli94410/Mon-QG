> **Archivé le 05/12/2026 — remplacé par `docs/CAHIER-DES-CHARGES-COMPTA.md` v2 (catalogue repris en exigences L8 à L15 et COL).** Gardé pour l'historique ; ne plus le suivre.

# Outil LMNP — Cahier des charges « autonome à 100 % »

Version 1 du 03/12/2026. Source : demande de Franck du 03/12 (voix), recopiée sans rien retirer dans la section 1. Version éditable et commentable : https://claude.ai/artifact/PGLwyavo9Pybobs7qc9QTa (même contenu, plus détaillé).
Périmètre : LMNP (Le Havre, Montévrain, Saint-Maurice, Arles, Courbevoie), puis FCI, Chelsy Invest, comptes perso (même socle).

## 1. Objectif (mots de Franck)

« Je n'ai rien à faire, que tu récupères directement tous les documents qui sont à ta disposition, que tu fasses tous les calculs tout seul et que tu m'avertisses tout seul. Je ne dois rien avoir à vérifier. » La seule chose que Franck peut avoir à faire : (H1) trancher une décision, (H2) se connecter à un endroit où l'outil ne peut pas entrer, (H3) fournir un document que l'outil ne peut pas récupérer seul. Tout autre besoin est un défaut de l'outil.

## 2. Règles absolues

| N° | Règle | Où elle est appliquée |
|---|---|---|
| R1 | Le relevé bancaire fait foi quand deux sources se contredisent ; au moindre doute, une question | `api/_controles.js` `retenirMontant` |
| R2 | Tolérance zéro : tout est en centimes entiers, recalculé par un second moteur indépendant | `api/_autocontrole.js`, `api/_controles.js` `deuxiemeMoteur` |
| R3 | Un point réglé ne ressort plus jamais ; il ne rouvre que si une donnée source a changé, et l'outil dit laquelle | `api/_reglees.js` |
| R4 | Avant toute question à Franck, preuve que la réponse n'existe pas déjà | `api/_reglees.js` `peutPoserQuestion` (**à brancher sur le robot de questions, voir § 4**) |
| R5 | Jusqu'au 01/12/2026, plus rien n'est demandé à la comptabilité | Registre (entrées `REGLES_INITIALES`) |
| R6 | Aucun envoi de mail, aucune suppression, aucun paiement sans accord ; mails = brouillons Outlook | Règle de conduite (hors code) |
| R7 | Aucune solution payante à l'usage sans accord | Règle de conduite |
| R8 | Jamais « introuvable » ni « je ne peux pas » sans avoir cherché partout et vu l'outil échouer | Règle de conduite |
| R9 | Réponses courtes, une question à la fois, oui/non en premier | Règle de conduite |
| R10 | Tout ce qui concerne les outils Mon QG est enregistré dans Notion | Journal Mon QG + fiche « Outils Gestion LMNP » |

## 3. Pièce centrale : le registre des points réglés

Cause de l'incident du 03/12 : l'outil ne gardait pas la liste de ce qui est tranché, donc il ressortait des points anciens.

- Entrée : `{ id, empreinte | mots[], sujet, decision, par, date (AAAA-MM-JJ), preuve, statut }`. Une entrée sans preuve ou sans date est refusée.
- Empreinte = bien + document + période + code + montant (sans accents, sans casse, montant en centimes).
- Un constat qui correspond à une entrée est masqué et compté dans `autocontrole.masquees`. Si seul le montant ou la période change, il réapparaît avec la raison dans `autocontrole.rouvertes`.
- Jamais masquables : erreurs d'intégrité (totaux faux, centimes non entiers, état inconnu, lecture incomplète…).
- Sources : `REGLES_INITIALES` (dans le code, reprises des fiches Notion et du journal) + fichier OneDrive `LMNPaa/Points réglés.json`.

## 4. Catalogue des situations et état de réalisation

Légende : **FAIT** = codé et testé ; **PARTIEL** = une partie codée ; **À FAIRE** = pas encore codé.

### A. Mémoire et questions déjà traitées
| Situation | État | Détail |
|---|---|---|
| A1 Question déjà tranchée → ne pas la poser | PARTIEL | Fonction `peutPoserQuestion` testée ; à brancher sur `questionsLMNP()` et sur les outils MCP |
| A3 Info donnée en vocal ou dans une autre discussion | À FAIRE | Alimentation automatique du registre depuis les fiches Notion « RÉGLÉ » et la mémoire Mon QG |
| A5 Sujet clos ne ressort pas | FAIT | Statut `clos` du registre |
| A6 Discussion non enregistrée | À FAIRE | Aujourd'hui : appel manuel à `retenir` (hook `.claude/hooks/memoire-discussion.mjs` à auditer) |

### B. Documents et preuves
| Situation | État | Détail |
|---|---|---|
| B1 Case « reçu » sans preuve | FAIT | Cause trouvée : la ligne « Justificatifs de toutes les dépenses » n'avait pas de preuve. Elle porte maintenant le pointage du mois (lignes, justifiées, décidées, sans facture, à justifier) ; sans ligne de relevé ou avec reste à justifier = anomalie |
| B2–B13 (non reconnu, doublon de fichier, mauvais dossier, scan illisible, zip, pièce jointe mail, hors période, version remplacée, accessoire, facture sans paiement…) | PARTIEL | Existant : reconnaissance par nom, `nonReconnus`, robot de rangement `pc/ranger.mjs`, `trouverAilleurs`. Manque : rapprochement par contenu (OCR) et règles « version remplacée » |

### C. Banque et pointage
| Situation | État | Détail |
|---|---|---|
| C1–C10 | PARTIEL | Robot `lmnp-pointage.yml` (le 10 de chaque mois) existant ; relevé fait foi : `retenirMontant` ; manque : relevé absent détecté pour tous les comptes, pointage Chelsy et perso |

### D. Calculs
| Situation | État | Détail |
|---|---|---|
| D1 Centimes entiers, arrondis tracés | FAIT | `centimes`, `quotePart` (arrondi gardé) |
| D2 Second moteur indépendant | FAIT | Recettes et charges recalculées sur les lignes du registre, écart zéro sur le registre 2026 réel |
| D3 Quote-part | PARTIEL | `quotePart` écrit et testé ; à brancher sur les lignes à quote-part (Montévrain 27,94 %, Saint-Maurice 64,1 % (taux des lignes « Mixte 64,1 % » du registre, réglé le 04/12 : ne plus demander)) |
| D4 Amortissements (double immobilisation…) | PARTIEL | Incident du chauffe-eau couvert par le registre ; contrôle automatique « même objet amorti deux fois » à faire |
| D5 Reports, article 39 C | FAIT (existant) | `fiscalite()` testée |
| D6 Recette sur deux biens | À FAIRE | Contrôle « même source de recette sur deux biens » |
| D7 Facture comptée deux fois | FAIT | `doublonsCharges` (même bien, fournisseur, montant, à moins de 5 jours), écartée si la remarque le dit ; point réglé ne ressort pas |
| D8 Facture provisionnée N-1 redéduite en N | PARTIEL | `provisionsRededuites` écrit et testé sur le cas Fideliance 1 032 € ; il manque la lecture automatique des comptes 408 du grand livre N-1 |
| D9 Fonds de travaux de copropriété | À FAIRE | |
| D12 Prélèvements sociaux 18,6 % | FAIT | Taux vérifié le 03/12 (LFSS 2026) ; contrôle annuel automatique à faire |
| D13 Seuils (120 nuits, micro-BIC, LMP, CFE) | PARTIEL | 120 nuits suivi pour Saint-Maurice |

### E. Cohérence entre années et avec le comptable
| Situation | État | Détail |
|---|---|---|
| E1–E4 | PARTIEL | Report 2026 (23 361 €) aligné sur la liasse corrigée Fideliance du 02/12 ; comparaison automatique grand livre / FEC à faire |

### F. Alertes
| Situation | État | Détail |
|---|---|---|
| F1 Garder cartes « On en est où ? » et alerte rouge | FAIT | Inchangés |
| F2–F4 Une alerte = une action = une fois | PARTIEL | Registre en place ; hiérarchie des alertes à finaliser |

### G. Fiabilité technique
| Situation | État | Détail |
|---|---|---|
| G1 Mise à jour à chaque ouverture | À FAIRE | Cache serveur de 5 minutes (`etatLMNP`, `chiffresLMNP`) à réduire ou à invalider ; date de synchronisation à afficher |
| G2 Un seul code source | À FAIRE | `code/pb/` en doublon dans OneDrive (le dépôt GitHub n'en contient qu'un) ; suppression seulement avec l'accord de Franck |
| G3 Robots : échec → alerte | PARTIEL | Onglet « Collecte » existant |
| G7 Tests avant mise en ligne | FAIT | `npm test` : 414 tests unitaires + 7 scripts, tous verts |

## 5. Critères d'acceptation « 100 % »

1. Écart zéro avec la référence 2025 (liasse corrigée Fideliance du 02/12, FEC du 03/12) et avec le second moteur.
2. Aucun point réglé ne ressort sur 30 jours d'utilisation.
3. Aucune question posée dont la réponse existe déjà.
4. Chaque situation du catalogue a sa détection et son test.
5. Franck n'a eu à faire que H1, H2 ou H3.

Aujourd'hui, les critères 1 (second moteur sur 2026) et 4 (partiellement) sont atteints ; les critères 2, 3 et 5 demandent les branchements listés « À FAIRE ».
