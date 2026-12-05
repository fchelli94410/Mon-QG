# Mon QG comptabilité — cahier des charges unique

Version 1 du 05/12/2026, **à valider par Franck**. Remplace, pour la compta, la lecture séparée de :
`docs/LMNP-CAHIER-DES-CHARGES.md` (03/12), `docs/MATRICE-EXIGENCES.md` (04/12), `docs/AUDIT-FAILLES.md` (05/12),
`docs/PLAN-COLLECTE-SANS-TROU.md` (05/12) et de l'état des lieux de l'autre session (05/12, 13 h). Ces documents restent
le détail ; ce cahier est la seule liste de travail. **Rien ne se code s'il n'est pas écrit ici.**
Une seule session Claude Code pilote la compta (décision de Franck, 05/12).

## 1. Objectif (mots de Franck)

Dès 2027, Franck fait seul, sans comptable, ses 4 déclarations annuelles : **location meublée (LMNP), impôts perso,
FCI, Chelsy Invest**. « Je n'ai rien à faire : tu récupères tous les documents, tu fais tous les calculs et tu
m'avertis. Je ne dois rien avoir à vérifier. »

Franck n'intervient que pour : **H1** trancher une décision, **H2** se connecter là où l'outil ne peut pas entrer
(code SMS), **H3** fournir un papier introuvable ailleurs, **H4** envoyer ou payer. Tout autre besoin est un défaut.

## 2. Périmètre

- Dedans : les 4 déclarations, années 2025 (preuve) et 2026 (à déposer en 2027), puis chaque année suivante.
- Dehors (pour l'instant) : le reste de Mon QG (tâches, mails, agenda), les sociétés suivies en contrôle seulement,
  clients, devis et factures FCI.

## 3. Quand c'est terminé (définition de « fini »)

L'outil compta est **terminé** quand les 3 critères sont vrais en même temps, mesurés par l'outil lui-même :

| N° | Critère | Mesuré où |
|---|---|---|
| T-1 | Les 4 lignes de la « Ligne d'arrivée » (Mes comptes) à **100 %** pour l'année à déclarer, et à jour pour l'année en cours | écran Mes comptes |
| T-2 | **30 nuits de suite sans alerte** des robots (collecte, fiches des pièces, pointage, contrôles, sauvegarde) | surveillance de nuit |
| T-3 | Sur ces 30 jours, Franck n'a eu à faire **que H1 à H4** | journal Mon QG |

Une exigence n'est « faite » que si **les deux** colonnes sont vertes : **Code** (fonction écrite + test qui bloque
son retour) et **Réel** (vérifiée sur les vraies données de Franck, pas seulement en test).

## 4. Exigences

Priorité : **I** indispensable (bloque une déclaration), **M** important, **P** plus tard.
États : `fait`, `partiel`, `à faire`, `à vérifier` (état repris d'un document ancien, pas revérifié).

### 4.1 Collecte : 100 % des papiers (le trou du 05/12)

| N° | Exigence | Prio | Critère d'acceptation | Code | Réel |
|---|---|---|---|---|---|
| COL1 | Liste des papiers attendus par déclaration, bien et mois | I | chaque case attendue apparaît dans l'outil de sa déclaration | fait | fait |
| COL2 | Chaque fichier reconnu par son **contenu**, pas son nom (fiche d'identité, `qg_pieces`) | I | 0 fichier lisible sans fiche ; un papier mal nommé est reconnu | fait (05/12) | partiel : ~50 % des fichiers LMNP lus, FCI/Chelsy/perso pas lancés |
| COL3 | Un fichier qui bloque ne retient jamais les autres (8 règles du robot) | I | test du faux fichier bloquant ; arrêt + alerte après 3 passages vides | fait (05/12) | fait (arrêt vu le 05/12) |
| COL4 | Boîte d'arrivée : un fichier inconnu = une question « c'est quoi ? », réponse retenue | I | 0 fichier sans statut, contrôlé chaque nuit | à faire | à faire |
| COL5 | La banque juge : chaque débit a son papier ou « sans facture » décidé | I | 0 débit sans papier ni décision, pour les 4 | partiel (mensuel, LMNP) | à faire FCI/Chelsy/perso |
| COL6 | Papiers sans paiement (acte, bail, IFU, attestations) : date limite, brouillon de demande prêt dans Outlook | M | papier en retard = brouillon prêt sans action de Franck | partiel (relance existante) | à faire |
| COL7 | Récupération seule : sites à mot de passe (robot du 8), sites à SMS (séance du 10), mails | I | chaque source de la collecte a sa méthode et son dernier passage réussi | partiel | partiel |
| COL8 | Veille : nouveau fournisseur en banque, nouvel expéditeur avec pièce jointe → « nouveau papier à suivre ? » ; question de janvier | M | un fournisseur fictif déclenche la question | à faire | à faire |

### 4.2 Calculs et déclarations

| N° | Exigence | Prio | Critère d'acceptation | Code | Réel |
|---|---|---|---|---|---|
| L1 | Liasse LMNP (2031, 2031 bis, 2033 A à D, 39 C) | I | 2025 refaite = liasse déposée | fait | fait (2025) |
| L2 | Recouper la liasse avec la plaquette du cabinet | M | même recoupement pour 2026 | partiel | 2027 |
| L3 | Reports à jour après toute correction | I | copie de test = registre réel | fait | fait |
| L4 | Loi de finances 2027 | I | texte voté intégré, daté, sourcé | fait (suivi) | après le 9/12 |
| LX | Cas du catalogue LMNP du 03/12 restés ouverts : quote-part branchée (D3), même objet amorti deux fois (D4), recette sur deux biens (D6), comptes 408 lus seuls (D8), fonds de travaux (D9), seuils 120 nuits / LMP / CFE (D13), grand livre ↔ FEC (E), cache 5 min (G1) | M | chaque cas a sa détection et son test | à vérifier | à vérifier |
| P1 | Impôt du foyer (2042, 2042 C PRO) | I | avis 2025 rejoué : 1 203 € | fait | fait (2025) |
| P2 | Revenus fonciers (2044) | I | 2025 = déclaration déposée | fait | 2026 : montants par immeuble en janvier |
| P3 | Cases N-1 / N comparées, case disparue signalée | I | 7JW (Pinel) détectée | fait | fait |
| P4 | DRI et 3916 | I | 2025 = déposée | fait | 2026 : fiche de paie de décembre |
| F1 | Compta à partie double FCI, depuis les relevés de tous les comptes | I | écritures, FEC, liasse ; relevés contrôlés au centime | fait | 2026 : décembre manque |
| F2 | Liasse FCI (2033, 2065) | I | 2025 = déposée (−41 422 €) | fait | fait (2025) |
| F3 | IS et déficits FCI | I | pertes 262 863 € | fait | fait (2025) |
| C1 | Compta à partie double Chelsy | I | comme F1 | fait | 2026 : décembre manque |
| C2 | Liasse Chelsy et solde d'IS | I | 2025 = déposée (4 349 €) | fait | fait (2025) |
| C3 | Parts des SCI depuis leurs comptes | I | 146 + 1 872 + 1 943 € = liasse | fait | 2026 : plaquettes été 2027 |

### 4.3 Contrôles, sécurité, exploitation

| N° | Exigence | Prio | Critère d'acceptation | Code | Réel |
|---|---|---|---|---|---|
| T1 | Dates limites et rappels | I | calendrier = dates publiées | fait | fait |
| T2 | Règles fiscales sourcées et datées | I | règle sans source signalée | fait | fait |
| T3 | Écran « Avant dépôt » | I | validé par Franck (05/12) | fait | fait |
| T4 | Chaque case à taper sur impots.gouv.fr, case par case | I | cases 2025 = liasses déposées | fait | fait (2025) |
| T5 | Sauvegarde restaurée chaque nuit | I | restauration comparée | fait | fait |
| T6 | Aucun test sur un chiffre périmé | M | copie de test comparée au réel | fait | fait |
| T7 | Double lecture de tout chiffre tiré d'un scan | I | lectures différentes refusées | fait | fait |
| T8 | Plafond du réel simplifié | M | bornes testées | fait | fait |
| T9 | **Ligne d'arrivée** : un pourcentage par déclaration sur Mes comptes | I | la ligne passe à 100 % seulement si tout est là | fait (05/12) | à vérifier à l'écran |
| T10 | Une seule session pilote ; chaque mise en ligne passe par la recette | I | aucun envoi direct sur main | fait | fait |

## 5. Ce qui reste, dans l'ordre

1. **COL2** finir les fiches : LMNP, puis FCI, Chelsy, perso (robots de nuit, Claude en secours de Gemini).
2. **T9** vérifier la Ligne d'arrivée à l'écran avec les vraies données.
3. **COL4** boîte d'arrivée, puis **COL5** banque qui juge pour les 4, puis **COL7**, **COL6**, **COL8**.
4. **LX** revérifier les cas du catalogue LMNP du 03/12 un par un (fait ou à faire, avec test).
5. Datés (pas des défauts) : loi de finances 2027 (après le 9/12), papiers de décembre (janvier 2027), plaquettes SCI
   (été 2027), recoupement L2 et relecture unique par un expert (printemps 2027).

## 6. Suivi

- Ce cahier est mis à jour à chaque lot mis en ligne (colonnes Code et Réel) ; la date de version change.
- Écart entre ce cahier et l'outil = défaut, corrigé avant toute nouveauté.
- Franck regarde **3 choses** : la Ligne d'arrivée (T-1), l'alerte de nuit (T-2), et ce cahier (section 5).
