# Plan de reconstruction de la comptabilité — SEULE référence compta (version 2, 18/12/2026)

> Ordre de Franck du 18/12/2026 : les anciennes règles (cahier des charges compta, `docs/DECISIONS.md`, LISTE-100 pour la compta, règles `config/` antérieures au 18/12, test D72 sur le registre) sont abandonnées. Pour tout ce qui touche aux chiffres de la comptabilité, ce fichier est la seule référence. Toute session (Claude Code, appli Claude, robot de nuit) le lit avant de toucher à la compta.
> Franck ne valide rien entre les étapes et ne veut pas de nouvelles avant la fin (ordre du 18/12, 9 h 34). Chaque étape est jugée par son juge extérieur et son test bloquant ; compte rendu au coordinateur du projet (la session Claude qui pilote le projet « finir mon QG compta »).

## A. Règles (numérotées, à appliquer telles quelles)

1. **Un journal par compte bancaire, pas par entité.** Chaque opération de banque = une ligne, une seule fois. Elle reçoit une entité (LMNP, FCI, Chelsy, perso) ou est ventilée en parts dont la somme = la ligne, au centime. Test bloquant permanent : pour chaque relevé, Σ des parts de toutes les entités = total du relevé. Contrepartie des lignes perso sur un compte qui porte du LMNP = compte de l'exploitant 108 (comme Fideliance).
2. **Rien par défaut.** Une ligne sans règle reste « à classer » avec sa raison ; jamais « perso » par défaut, jamais deviné par ressemblance de libellé.
3. **Règles de classement sans montant, sans date, sans numéro de ligne** : seulement libellé, contrepartie, compte, IBAN. Une exception à une seule ligne n'est permise qu'avec sa pièce (chemin du fichier). Plus de 5 % des lignes en exception = étape non finie.
4. **Écarts acceptés écrits.** Tout écart gardé avec un juge est écrit dans `compta/ecarts-acceptes.json` (hors montants si public : identifiant de ligne, pièce, article PCG/BOFiP, relecteur). Interdit : recopier un chiffre de Fideliance pour faire tomber un écart. Fideliance n'est pas la vérité absolue : un écart tranché contre lui est listé « à corriger ou non sur 2025 déposée » ; il ne change jamais les chiffres 2025 du juge, seulement la règle pour 2026.
5. **Aucun chiffre écrit à la main.** Seule saisie permise : « ligne avec pièce » (pièce obligatoire, montant lu dans la pièce par programme), pour les cas sans banque (espèces, paiement par un tiers). Tout autre outil d'écriture compta est retiré (étape 0).
5 bis. **La base n'est jamais écrite à la main.** La table du journal n'est écrite QUE par le programme du dépôt `compta/preuves/charger` (même version que la recette), à partir d'un PDF dont l'empreinte est enregistrée ; elle est en ajout seul (un déclencheur refuse UPDATE et DELETE ; une correction = nouvelle version du chargement, l'ancienne gardée). Interdit à toute session (Claude Code, appli, robot) : SQL direct ou appel REST d'écriture sur les tables compta. L'entité et la catégorie ne sont jamais stockées à la main : elles sont recalculées à chaque fois par les règles versionnées du dépôt (règle 3) ; seule l'exception avec pièce (règle 3) est stockée, avec son chemin. Test bloquant : chaque ligne porte l'empreinte d'un relevé connu et l'id de version du programme ; aucune ligne sans.
6. **Lu, jamais calculé** : brut et commission des plateformes, travaux payés par un gérant, échéances de prêt (capital, intérêts, assurance), TVA d'une facture, sont lus dans la pièce (relevé plateforme, compte rendu du gérant, tableau d'amortissement, facture), jamais recalculés.
7. **Unité = le relevé.** L'année se coupe par date d'opération ; le solde au 31/12 de chaque compte = solde du relevé qui contient le 31/12 − mouvements après le 31/12, prouvé pour chaque compte.
8. **Traçabilité.** Chaque ligne garde : fichier du relevé + empreinte SHA-256, page, rang ; règle appliquée (id + version) ; pièce reliée (chemin + empreinte). Un clic sur un total donne ses lignes.
9. **Doublons.** Clé unique = compte + date + montant + libellé + rang dans le relevé ; un même mouvement lu deux fois (relevés qui se chevauchent) = une seule ligne (test).
10. **Comptes suivis** listés dans `config/` avec date de début et de fin. Alerte « compte non suivi » (test bloquant) : nouveau dossier de relevés sous « Banques », virement d'un compte suivi vers un IBAN de Franck non suivi, prélèvement d'un tiers connu (impôts, assurance, plateforme) depuis un compte non suivi, détecté par l'IBAN imprimé sur la pièce (avis de taxe foncière, échéancier, attestation d'assurance). Le compte entre dans la liste et passe l'étape 1 avant que l'année soit dite juste.
11. **Preuves dans le dépôt, données hors dépôt.** Le dépôt est public : aucun montant, relevé ni numéro de compte complet dans le code, les tests ou les journaux GitHub. Les programmes de preuve vont dans `compta/preuves/` (Node, sans chiffre). Les données (lignes, empreintes des PDF) vont dans Supabase. **Juge rejouable hors de la base :** la recette (ou un robot de nuit dédié, sans IA) relit les PDF depuis OneDrive par l'API déjà utilisée par l'appli, recalcule empreinte, totaux imprimés et lignes, et compare à Supabase. Les totaux imprimés ne sont jamais pris dans la base comme juge. Journal public : seulement « OK n/n » ou « ÉCART relevé <rang> » (jamais un montant). PDF injoignable = test rouge, jamais « sauté » ; PDF changé (empreinte différente) = test rouge. Les tableaux détaillés restent dans le dossier du projet, refaits par le même programme.
12. **Seuls tests compta bloquants = ceux des étapes de ce plan.** Les anciens tests compta (registre) sont retirés par un lot nommé, liste écrite fichier par fichier avec la raison « testait le registre ».
13. **Écran pendant la reconstruction** : bandeau « anciens chiffres, non prouvés, en reconstruction » sur les écrans compta ; aucun ancien total affiché comme sûr. La sortie Excel a un nom différent de l'ancien registre et n'est jamais relue par le code (test).
14. **Mise en ligne** : la PR de l'étape est ouverte ; tests de l'étape verts + relecture par un 2e agent (classe GRAVE toute valeur devinée ou recopiée) ; puis `git push origin HEAD:recette`, sans « validé » de Franck (ordres de Franck du 17/12 16 h 39 et du 18/12 9 h 34). Avant de pousser : vérifier que `recette` ne porte aucun commit d'un fil arrêté (D475, D404) ; sinon le retirer par `git revert`, jamais par écrasement. Si le mode auto bloque : le coordinateur joint les ordres de Franck ; si ça bloque encore, une seule demande à Franck d'un accord durable « mises en ligne compta des étapes du plan », écrit ensuite dans `CLAUDE.md`.
15. **Documentation du même lot** : ce fichier (section « Avancement ») + le rapport d'étape dans le dossier du projet. Plus le cahier ni DECISIONS.

## B. Les étapes, dans l'ordre

On ne passe à l'étape suivante que quand le tableau d'écarts de l'étape est à 0 €, ou chaque écart est inscrit au registre des écarts acceptés (règle 4). On commence par la location meublée (LMNP) 2025, parce que Fideliance a fait ses comptes.

### Étape 0. Couper l'ancien (tout de suite, avant l'étape 2B)
- Retirer du connecteur Mon QG les outils qui écrivent un chiffre ou une ligne compta : `ajouter_charge_lmnp`, `ajouter_recette_lmnp`, `corriger_ligne_lmnp`, `maj_report_lmnp`, `noter_chiffre`, `noter_bilan`, `noter_tva`, `decider_lmnp`, `decider_gestion` (et tout outil équivalent trouvé). Test bloquant : la liste des outils ne contient aucun outil d'écriture compta.
- Arrêter les robots qui écrivent au registre ou au pointage (`lmnp-pointage.yml`, `lmnp-point.yml`, `bilan-nuit.yml`, partie compta de `controles-nuit.yml`, et tout autre trouvé).
- Couper la maintenance de nuit (`maintenance.yml`) pour tout fichier compta (`api/_lmnp*`, `api/_compta*`, `api/_ecritures*`, `compta/`) jusqu'à la fin de l'étape 8.
- Bandeau « anciens chiffres, non prouvés » (règle 13), à l'écran ET dans les réponses des outils de lecture (`verifier_compta`, `chiffres_compta`, `etat_lmnp`, `etat_gestion`).
- `lire_en_premier` : pour la compta, ni `point_regle` ni `noter_journal` « Décision ».
- Consignes alignées : `CLAUDE.md`, `api/_regles.js` (lire_en_premier), les skills `fabrication-appli` et `maintenance-mon-qg`, 1re ligne de la mémoire du projet. Test bloquant : ces fichiers citent « PLAN-RECONSTRUCTION ».
- Le calcul de la liasse (`api/_lmnp.js`) n'est gardé que s'il prend le journal en entrée et passe le juge de l'étape 6 ; le registre Excel n'est plus lu dès que le journal sert à l'écran.

### Étape 1. Les relevés de banque 2025
- **Quoi :** tous les relevés 2025 de tous les comptes qui portent l'entité (comptes trouvés en cherchant chaque montant du FEC dans tous les relevés rangés).
- **Juge :** pour chaque relevé, solde de début + crédits − débits = solde de fin imprimé, au centime ; fin d'un relevé = début du suivant ; aucun trou du 01/01 au 31/12 ; solde au 31/12 prouvé (règle 7).
- **Preuve :** tableau compte par compte, relevé par relevé.

### Étape 2. Chaque opération dans la base
- **A :** chaque opération lue (date, montant signé, libellé complet) ; Σ des lignes = totaux imprimés, au centime, par relevé.
- **B :** chaque ligne dans Supabase (journal par compte, règle 1 ; traçabilité, règle 8 ; doublons, règle 9) ; test bloquant « base = relevés » (règle 11).

### Étape 3. Plateformes, gérants, conciergerie
- Pour chaque plateforme ou gérant : un compte intermédiaire propre (467 ou 411). Brut (706), commission (6226), travaux et charges payés par le gérant (6152, 6140) lus dans le relevé de la plateforme ou le compte rendu du gérant (CRG), jamais calculés. Versement = solde du compte intermédiaire qui part en banque.
- Année d'un loyer = date de fin de séjour (règle d'engagement, écrite avec sa source BOFiP ; si Fideliance a fait autrement en 2025, l'écrire).
- **Juge :** chaque versement = un crédit en banque, au centime ; totaux de l'année = Fideliance ; solde de chaque compte intermédiaire au 31/12 expliqué par les séjours non encore versés.

### Étape 4. Classer chaque ligne
- Chaque ligne reçoit une catégorie par une règle écrite (règles 2 et 3). Échéance de prêt ventilée d'après le tableau d'amortissement de la banque (pièce).
- **Juge :** total de chaque catégorie = total du même compte chez Fideliance 2025, au centime ; Σ entités = relevé (règle 1) ; nombre d'exceptions donné (règle 3).

### Étape 5. Les pièces, dans les deux sens
- (a) Chaque débit classé en charge → ses pièces (une ou plusieurs, somme = débit). (b) Chaque facture rangée au nom d'une entité → son paiement (banque, compte intermédiaire, ou compte non suivi).
- Payée depuis un compte non suivi : écriture 108 (apport de l'exploitant) avec la pièce ET la preuve de paiement ; sans preuve de paiement : « à prouver », hors total. Débit sans pièce : règle de prudence écrite (perso ou non déductible) avec sa source, jamais « probable ».
- **Juge :** montant de la pièce = montant payé ; listes complètes « charge sans pièce » et « pièce sans paiement ».

### Étape 6. Fin d'année
- Registre des immobilisations = pièces (actes, factures de meubles) ; seuil et durées écrits une fois avec leur source (PCG, BOFiP LMNP), appliqués aussi en 2026. Inventaire de fin d'année avec pièces. Charges à payer, part perso.
- **Juge :** tableau des amortissements Fideliance ligne par ligne ; chaque case de la liasse 2025 = liasse déposée, au centime.

### Étape 7. FCI, Chelsy, perso
- Mêmes étapes 1 à 6, avec en plus :
  - **FCI :** juges = CA3 déposées (TVA collectée et déductible par période = journal), liasse IS 2065, FEC 2025 ; TVA lue sur chaque facture, jamais recalculée depuis un TTC ; devises : taux BCE du jour de l'opération, source écrite.
  - **Chelsy :** régime fiscal (IR ou IS) écrit avec sa source avant de coder ; juge = ses comptes 2025.
  - **Perso :** juge = avis d'impôt 2025 et IFU ; pas de liasse.
- Si une échéance légale arrive avant (CA3 FCI), FCI passe avant les autres pour la TVA seule.

### Étape 8. 2026
- Seulement quand 2025 est juste pour les quatre.
- **Juges 2026 :** (a) soldes enchaînés des relevés (étapes 1-2) ; (b) 0 ligne « à classer » ; (c) chaque ligne classée par une règle prouvée sur 2025 (liste figée, avec sa date) ou par une nouvelle règle écrite avec sa source PCG/BOFiP et relue par un 2e agent ; (d) chaque charge = pièce dont le montant = débit, au centime ; (e) chaque versement de plateforme ou gérant = son relevé (étape 3) ; (f) tableaux d'amortissement des prêts et des biens pour 164, 661, 68 ; (g) comparaison 2026/2025 par compte : tout écart de plus de 20 % ou de plus de 500 € expliqué ligne par ligne ; (h) déclarations déjà déposées (avis de taxe foncière, CA3, IFU) = montants du journal ; (i) aucun compte non suivi (règle 10).

## C. Ce qu'on garde de l'ancien code
Seulement ce qui passe le juge de son étape : la lecture des relevés (étape 1), le calcul de la liasse s'il prend le journal en entrée (étape 6). Le reste n'est pas gardé tant qu'il n'est pas prouvé.

## D. Avancement (aucun montant ici : dépôt public)
- Étape 1 (LMNP 2025) : TENUE le 18/12/2026. 5 comptes (LCL, BRED, Crédit Agricole : prêts ; Société Générale : versements des plateformes ; N26 : achats), 68 relevés, 0 écart, 0 trou. Preuve hors dépôt : dossier du projet `cause-profonde/etape-1/`. Reste à ajouter : solde au 31/12 de chaque compte (règle 7).
- Étape 2A (LMNP 2025) : TENUE le 18/12/2026. 1 463 opérations lues, 136 totaux sur 136 égaux au centime. Preuve : `cause-profonde/etape-2/`. Programmes portés en Node le 18/12 : `compta/preuves/releves.js` (lecteur « pdftotext -layout », version `releves-2`) donne sur les 68 relevés exactement les mêmes opérations (nombre, date, montant, libellé), soldes et enchaînements que la preuve Python.
- Étape 2B (LMNP 2025) : CODÉE le 18/12/2026. Tables `compta_releves` et `compta_lignes` créées dans la base de Mon QG (`docs/schema-compta-journal.sql`, ajout seul par déclencheurs, RLS, aucun droit public ; page de chaque opération, règle 8). Écriture seulement par le robot « Journal de banque » (`.github/workflows/compta-journal.yml` → `compta/preuves/charger.mjs` → `api/compta.js`, jeton GitHub de ce robot sur main ; le serveur re-télécharge le PDF, refait l'empreinte et le juge ; reprise d'un chargement coupé sans réécriture). Juge rejouable chaque nuit (lecture seule) : base = relevé ligne à ligne, soldes et périodes enchaînés, 01/01 → 31/12 couverts, doublons entre relevés = écart (règle 9 à appliquer s'il en apparaît ; 0 sur 2025). Comptes suivis : `config/comptes-suivis.json`. Tests : `tests/compta-journal.test.js`. Relu par un 2e agent (2 graves, 5 moyens corrigés). EN PRODUCTION le 18/12/2026 (main 7faff46) : chargement 2025 (robot run 50274954525) puis juge rejoué vert (run 50278149745) : 5 comptes, 67 relevés couvrant 2025, 1 459 opérations, base = relevé ligne à ligne, 0 écart (le lecteur Python de l'étape 2A donnait les mêmes 1 459 lignes sur ces 67 relevés). Depuis la règle 7 (run 50280645612, main bd6708e), le juge lit aussi le relevé N26 de janvier 2026 (le 1er relevé de l'année suivante est toujours lu : une opération datée de l'année peut n'y être imprimée) : 68 relevés, 1 531 opérations, base = relevés, 5 soldes au 31/12 prouvés, 0 écart. Règle 7 codée le 18/12 (`compta/preuves/comptes.js` › `soldeFinAnnee`) : solde au 31/12 de chaque compte = fin du relevé qui contient le 31/12 − mouvements datés d'après ; contrôle croisé au centime avec début du relevé qui contient le 01/01 + mouvements datés de l'année (pas indépendant des soldes imprimés : il attrape une opération datée de l'année mais imprimée dans un autre relevé, et les chevauchements) ; compte ouvert ou fermé en cours d'année = écart « à prouver » (pas encore codé, aucun cas en 2025) ; 5 comptes sur 5 prouvés sur les relevés 2025 (tableau hors dépôt : `cause-profonde/etape-2/soldes-31-12-2025.md`), contrôlé par le robot à chaque passage.
- Étape 0 : codée le 18/12/2026 (en ligne à la prochaine recette). (1) Connecteur : 9 outils d'écriture compta retirés, appel refusé (`api/mcp.js`). (2) Toute écriture compta d'une période refusée en production par la porte d'écriture (`api/_porte.js` › `ecritureComptaCoupee`) : registre, décisions, pointage, entrées, marchands, sociétés, perso, y compris depuis l'écran (`op=registre-ligne`, boutons) et depuis les robots qui appellent l'appli ; aussi, sans période : clôture et signature d'un exercice (`api/_cloture.js`), import de déclaration TVA, saisie de déclaration (`api/_ops_compta.js`), choix d'un chiffre (`api/_trancher.js`) — `refuserEcritureCompta`. (3) Bandeau « non prouvés » sur `compta`, `lmnp`, `gestion`, `perso` et champ `avertissement_compta` dans `verifier_compta`, `chiffres_compta`, `etat_lmnp`, `etat_gestion`. (4) `lmnp-pointage.yml` sans passage mensuel ; `lmnp-point.yml` déjà à la demande seulement ; `maintenance.yml` remet tout fichier compta. (5) Consignes alignées. Tests : `tests/plan-reconstruction.test.js`. Vérifié sans changement : `bilan-nuit.yml` compte les alertes ; `controles-nuit.yml` et `surveillance.yml` : contrôle de bout en bout réduit à la partie 1 (parties compta 2 à 7 coupées, la partie perso dépassait 45 s et rendait le robot rouge) ; leurs autres étapes créent des tâches (écritures compta refusées par la porte) ; l'étape « Papiers attendus jamais demandés » de `controles-nuit.yml` (anciens états compta des sociétés → tâches et brouillons de demande) est coupée aussi (18/12, robot rouge : papiers 2025 trop lents). `chiffres-prets.yml` coupé le 18/12 (plus de passage automatique, retiré de la surveillance et de `config/fraicheur.json` ; les chiffres déjà préparés restent lus avec l'avertissement). Déclencheur « ajout seul » et refus d'une ligne sans empreinte : faits avec 2B. Étape 0 finie.
- Fait prouvé : le FEC LMNP 2025 du cabinet n'a aucun compte 512 (tout passe par 108000) ; le juge des soldes est la banque, le FEC juge les étapes 3, 4 et 6.

## Annexe. Ce qui change par rapport à avant

| Avant | Maintenant |
|---|---|
| Les chiffres partent du registre Excel, tapé à la main | L'Excel n'est plus jamais lu ; il devient une sortie |
| La banque sert seulement à vérifier | Chaque opération de banque devient une ligne, une seule fois |
| Lignes « perso » par défaut, règles avec des montants | « À classer » sans règle ; règles sans montant ni date |
| « Fait » dès que le code est écrit | « Fait » quand le tableau d'écarts avec un juge extérieur est à 0 € |
| Le juge, c'étaient nos propres tests | Le juge : relevés, pièces, comptes Fideliance 2025, règles officielles |
| Chaque fil repart sans mémoire | Ce plan est dans le code ; chaque fil le lit avant de travailler |
