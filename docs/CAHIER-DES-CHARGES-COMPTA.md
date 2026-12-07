# Mon QG comptabilité — cahier des charges (étape 2 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 2.0 | 05/12/2026 | **validée par Franck le 05/12/2026** (figée ; tout changement passe par une demande de changement) | v1 du 05/12 (même fichier), `LMNP-CAHIER-DES-CHARGES`, `PLAN-COLLECTE-SANS-TROU` (archivés, voir § 7) | — |

Cadre : `docs/CADRAGE-COMPTA.md` v1.0 (validé le 05/12/2026). Décisions : `docs/DECISIONS.md`.
**Rien ne se code s'il n'est pas écrit ici.** Toute idée nouvelle reçoit un numéro et une priorité ici, puis suit le cycle.

---

## Synthèse d'une page (c'est elle que Franck signe)

- **101 exigences** (hors « pas maintenant »), une idée chacune, chacune avec sa source, sa priorité, son critère d'acceptation et son test.
- **Déjà faites (Code et Réel verts) : 21**, dont les 4 déclarations 2025 refaites à l'euro près. Rien n'est refait.
- **Avec du travail restant : 74**, estimé à **76 jours de travail de Claude** (les autres attendent seulement une date ou un papier).
- **Indispensables (« Must ») : 41,5 jours sur 76, soit 55 %** (règle : 60 % au plus). Si le temps manque, on
  coupe dans les « Should » et « Could », jamais dans les « Must ».
- Les plus gros morceaux restants, dans l'ordre :
  1. **Collecte complète** des papiers 2026 pour les 4 (lecture du contenu, boîte d'arrivée, banque qui juge).
  2. **Feuille de contrôle** par déclaration, dans l'ordre de saisie sur impots.gouv, que Franck signe.
  3. **FEC verrouillé** des sociétés (écritures figées, exercice clos, Test Compta Demat).
  4. **Règles par année** et **registre 39 C bien par bien** (loi de finances 2027).
  5. **Comptes annuels et décision d'approbation** des sociétés.
  6. **Compteur des 30 nuits** et **journal H1 à H4** (critères 2 et 3 de « terminé »).
- Une exigence n'est « faite » que si ses deux colonnes sont vertes : **Code** (fonction + test) et **Réel**
  (vérifiée sur tes vraies données).

Signature de Franck : « validé », le 05/12/2026 (décision D18 de `docs/DECISIONS.md`).

---

## 1. Règles d'écriture

- Numéro unique par exigence ; une seule idée ; vérifiable (aucun « rapide » ou « fiable » sans chiffre) — ISO 29148.
- Priorité MoSCoW : **M** (Must, indispensable : bloque une déclaration ou un critère de « terminé »), **S** (Should,
  important), **C** (Could, si le temps le permet), **W** (Won't, pas maintenant, écrit pour mémoire).
- Source : **Off.** = obligation officielle (formulaire, loi), **F** = besoin de Franck, **Cad.** = note de cadrage.
- États : `fait`, `partiel`, `à faire`, `à vérifier` (repris d'un document ancien, pas revérifié), `daté` (attend
  une date ou un papier, ce n'est pas un défaut).
- Effort : jours de travail de Claude **restants** (0 si fait). Sert seulement à la règle des 60 %.
- **Collecte de chaque donnée (V9, 07/12/2026)** : pour chaque donnée d'entrée d'une exigence, écrire qui la récupère (robot PC, robot GitHub, serveur, ou Franck) et par quel code. Par défaut l'outil va la chercher seul (site avec validation de Franck par code si besoin, API, mail, export) ; « Franck à la main » seulement si c'est impossible autrement, raison écrite. Une donnée attendue sans code qui la récupère est un trou : elle n'est pas signable.
- **Chercher d'abord dans l'appli (décision de Franck du 07/12/2026, reprend REGLES.md C7)** : avant de fouiller OneDrive, Outlook
  ou Internet, et avant toute réponse sur un document ou un fait passé, Claude cherche d'abord avec `chercher_document`, les
  fiches de l'appli (`etat_lmnp`, `etat_gestion`) et `memoire`. Jamais de réponse de mémoire. Une relecture classe GRAVE
  toute réponse donnée sans cette recherche.
- Test : fichier existant, ou « à écrire (étape 5) ». Le lien exigence → code → test complet est fait à l'étape 5.

## 2. Ce que Franck fait encore (H1 à H4)

H1 choisir quand il y a un vrai choix · H2 taper un code SMS · H3 donner un papier introuvable ailleurs · H4 signer la
feuille de contrôle, envoyer, payer. **Tout autre besoin est un défaut**, à écrire ici comme exigence.

## 3. Définition de « terminé » (rappel du cadrage § 5)

Les 3 en même temps, mesurés par l'outil : (1) Ligne d'arrivée à 100 % pour l'année à déclarer et à jour pour l'année
en cours ; (2) 30 nuits de suite sans alerte bloquante ; (3) Franck n'a fait que H1 à H4 sur ces 30 jours. Exigences
liées : T9, SUI2, SUI3.

Un point (exigence, ligne de LISTE-100) n'est « fait » que quand on l'a VU marcher de bout en bout en production, sur les
vraies données (décision de Franck du 07/12/2026). Ce qui tourne sur le PC de Franck (robot des factures, coffre, rangement)
est lancé avec lui, pendant qu'il est là. Les tests automatiques et la lecture des fichiers depuis le serveur ne suffisent
pas : sans essai réel vu, la colonne « Réel » reste « à voir » et le point n'est pas annoncé fini.

## 4. Exigences

### 4.1 Collecte des papiers

| N° | Exigence | Prio | Source | Critère d'acceptation | Test | Code | Réel | Effort |
|---|---|---|---|---|---|---|---|---|
| COL1 | Liste des papiers attendus par déclaration, bien et mois | M | F | chaque papier attendu a sa case dans l'outil de sa déclaration | tests/config.test.js | fait | fait | 0 |
| COL2 | Chaque fichier reconnu par son contenu (fiche d'identité `qg_pieces`), pas par son nom | M | F | 0 fichier lisible sans fiche, pour les 4 ; un papier mal nommé est reconnu | tests/pieces.test.js | fait | partiel (≈ 50 % LMNP ; FCI, Chelsy, perso pas lancés) | 2 |
| COL3 | Un fichier qui bloque ne retient jamais les autres (8 règles du robot de lecture, annexe A) | M | F | un faux fichier bloquant finit en quarantaine ; arrêt et alerte après 3 passages vides | tests/pieces.test.js | fait | fait | 0 |
| COL4 | Boîte d'arrivée : un fichier inconnu = une question « c'est quoi ? », réponse retenue | M | F | 0 fichier sans statut, contrôlé chaque nuit | tests/papiers-jamais-demandes.test.js (à trancher) | partiel (05/12 : tâche de nuit « à trancher » pour les 4) | à faire | 1,5 |
| COL5 | La banque juge : chaque débit a son papier ou « sans facture » décidé, pour les 4. Source de la couverture des relevés (DC24) : période écrite dans le relevé ou dans son nom (un export cumulé couvre chacun de ses mois entiers) ; date d'ouverture d'un compte prouvée par son premier relevé (`config/lmnp.json` › comptesPointes), rien d'attendu avant ; un mois en partie couvert n'est jamais vert (« relevé lu du … au …, manque du … au … »). 2e relecture : un export cumulé peut être exporté après la fin de sa période (seule règle : fin ≤ date d'export du nom) ; un début avant le 01/01 de N-1 est ramené à cette date ; un compte qui dort se prouve par « aucune opération » ou par un solde daté au début de la période ; chaque relevé qui ne couvre aucun mois est listé avec sa raison (« à renommer … »). | M | Off. (justification des charges) | 0 débit sans papier ni décision ; statut par opération (justifiée, à justifier, sans pièce possible) | tests/pointage (robots/pointage.mjs), tests/banque-societe.test.js | partiel (mensuel, LMNP ; 05/12 : FCI et Chelsy ; 06/12 : perso BRED et Crédit Agricole repris du pointage LMNP, PayPal jugé, dons PayPal : reçu fiscal ou « sans facture », total case 7UF) | à vérifier perso | 3 |
| COL6 | Papiers sans paiement (acte, bail, IFU, attestations) : date limite, brouillon de demande prêt dans Outlook | S | F | papier en retard = brouillon prêt sans action de Franck | à écrire (étape 5) | partiel (relances) | à faire | 1 |
| COL7 | Récupération seule : sites à mot de passe (robot du 8), sites à SMS (séance du 10), mails | M | F | chaque source a sa méthode et son dernier passage réussi affiché | à écrire (étape 5) | partiel | partiel | 2 |
| COL8 | Veille : nouveau fournisseur en banque ou nouvel expéditeur avec pièce jointe → « nouveau papier à suivre ? » ; question de janvier | S | F | un fournisseur fictif déclenche la question | à écrire (étape 5) | à faire | à faire | 1,5 |
| COL9 | Une facture pour plusieurs paiements, et l'inverse | S | Cad. | les deux cas rapprochés sans doublon ni trou | tests/banque-societe.test.js | partiel (06/12 : FCI et Chelsy ; LMNP à faire) | à vérifier | 0,5 |
| COL10 | Factures électroniques : import depuis la plateforme agréée (Factur-X, UBL, CII), fichier d'origine gardé | S | Off. (réception obligatoire depuis le 1/09/2026) | une facture de la plateforme arrive dans la bonne case avec son fichier d'origine | tests/factures-electroniques.test.js | partiel (06/12 : Factur-X, UBL et CII reçus par mail ou OneDrive lus dans leur XML ; pas de connexion à la plateforme) | daté (plateforme choisie avant le 15/12) | 2 |
| COL11 | Relance des gérants de SCI pour la 2072 en avril ; alerte si absente au 30 avril | S | Cad. | brouillon de relance prêt le 1/04 ; alerte le 30/04 | à écrire (étape 5) | à faire | daté (avril 2027) | 0,5 |
| COL12 | La banque juge aussi les entrées d'argent (coupons, dividendes, loyers hors plateforme) : un mois « seulement si mouvement » passe seul à « sans objet » s'il n'y a rien sur le relevé, sinon le papier est exigé ; plus aucune case « à vérifier » laissée à deviner (trou vu le 05/12 : compte-titres FCI) | M | F | 0 case « à vérifier » quand le relevé du mois est rangé ; un coupon fictif sur le relevé rend son avis obligatoire | tests/banque-juge-entrees.test.js | partiel (05/12 : compte-titres FCI, coupons et espèces ; 06/12 : toutes les entrées des relevés FCI et Chelsy, inconnue = question obligatoire ; LMNP : plus aucune case « à vérifier » : versement de plateforme pas rapproché = pièce nommée avec date limite puis question, « Compté : Non » = question obligatoire qui cite la ligne (relecture du 06/12)) | à faire | 2 |
| COL13 | Agenda 1 : chaque case de collecte a une date de passage calculée (sortie du papier + délai propre à la source : banque = lendemain du relevé, Cleerz du 8 au 10, facture du fournisseur, échéance) ; les passages d'un même jour sont groupés ; banques à code = une séance mensuelle | S | F | 100 % des cases de `config/lmnp.json` et `config/gestion.json` (hors « unique ») ont une date de passage ; une case sans date = alerte | tests/agenda-collecte.test.js | partiel (06/12 : dates calculées, groupées, séance à code jamais après une limite ; les robots des sites et OHM tournent à ces dates, avec passage mensuel et repli si l'agenda plante ; la séance à code n'affiche pas encore sa date) | à faire | 1,5 |
| COL14 | Tableau de suivi des sites dans Mon QG, une ligne par site : méthode de connexion réelle, arrivée des factures (mail, site, export, aucune ; adresse), compte, carte ou PayPal qui paie aujourd'hui, fréquence, prochain passage ; chaque case de collecte renvoie à son site. Le Word « Collecte compta 2026 - sites et sources » devient une extraction de ce tableau ; la colonne de remarques de Franck (colonne E « Description ») est stockée à part, jamais lue pour une décision, jamais réécrite par l'outil, recopiée telle quelle dans chaque extraction. Jusqu'à la livraison : le Word reste la référence visuelle, mis à jour par le Claude de la collecte, colonne E intouchée Comparaison avec le Word de Franck (07/12) : l'outil fait foi ; « Word pas relu » tant qu'un élément du Word n'est pas comparé ; une ligne d'une seule cellule ou un paragraphe hors tableau qui n'est qu'une note peut être validé une fois par Franck (bouton « C'est une note, pas un site ») : seule son empreinte est gardée, il ne bloque plus tant que son texte ne change pas, et l'écran compte ces éléments ignorés. | S | F (décision du 06/12) | chaque case « toi », « mail » ou « robot » renvoie à un site dont les 5 champs sont remplis ; le Word extrait a une ligne par site ; la colonne de Franck d'une extraction est identique, octet pour octet, à celle d'avant | tests/tableau-sites.test.js, tests/comparaison-word.test.js | partiel | à faire | 1,5 |
| COL15 | Toute adresse de facturation d'une source est une boîte lue par la collecte (altedis, cf@fci-consulting.fr, toute autre), y compris Indésirables ; chaque boîte a son dernier passage réussi ; boîte non lue depuis plus de 48 h = alerte bloquante de nuit ; les cases de ses sources sont « non vérifiées », jamais « manque » ni vertes | M | F | une source dont l'adresse n'est pas lue apparaît dans la liste des trous ; une boîte en panne fait passer ses cases à « non vérifié » | à écrire (étape 5) : tests/boites-lues.test.js | à faire | à faire | 2 |
| COL16 | Destination d'une dépense : (1) payée par un moyen FCI = FCI ; (2) Bolt et Uber = FCI par défaut, sauf course signalée « perso » par Franck (remarque gardée comme décision) ; (3) Amazon, Canal+ et le reste = selon le document ; (4) décisions déjà prises jamais réécrites (Canal+ LMNP Saint-Maurice, vols Thaïlande perso, taxi retour pro) ; une dépense FCI payée de sa poche va dans la note de frais du mois | M | F (décision du 06/12) | une course Bolt sur carte perso sans remarque = FCI, note de frais ; avec remarque « perso » = perso ; un Canal+ reste à sa décision ; `config/pointage.json` et `config/perso.json` ne disent plus « Bolt, Uber = personnel » | tests/depenses.test.js (à étendre) | partiel (`robots/depenses.mjs`) | à faire | 1 |
| COL17 | Pour chaque abonnement ou paiement récurrent : le compte, la carte ou le PayPal qui paie aujourd'hui (lu sur les relevés) et la société qui doit payer ; abonnement FCI payé hors moyen FCI = ligne « RIB à changer » dans la liste de Franck (H4) jusqu'au premier paiement par un moyen FCI | S | F | un abonnement FCI payé par la carte Trade Republic apparaît « RIB à changer » ; il disparaît au premier débit sur un compte FCI | à écrire (étape 5) : tests/moyen-paiement.test.js | à faire | à faire | 1 |
| COL18 | Rien en trop : chaque facture rangée chez une société ou un bien a un paiement trouvé (débit, PayPal, ligne de note de frais) ou une décision (« payée par l'ancienne société », « doublon », « pas encore payée ») ; sinon question | S | F | une facture fictive sans débit est signalée ; une facture payée de sa poche passe dans la note de frais | à écrire (étape 5) : tests/rien-en-trop.test.js | à faire | à faire | 1,5 |
| COL19 | Un seul rangeur : les téléchargements manuels vont dans un dossier d'arrivée unique ; le robot nomme « AAAA-MM-JJ - Émetteur - Type - Montant EUR - Entité » (entité = bien, FCI, Chelsy ou perso, en dernier) ; un doublon est reconnu par sa fiche (fournisseur, date, montant), même sous un autre nom ou dans un autre dossier | S | F | la même facture reçue par mail et téléchargée compte une fois, l'autre est « doublon » | à écrire (étape 5) : tests/pieces.test.js (à étendre) | partiel (doublon même dossier) | à faire | 1 |
| COL20 | La case générique FCI « Factures et justificatifs du mois » n'est jamais verte seule : elle l'est quand les débits du mois sont tous jugés ; tout débit qui revient 2 mois de suite sans case déclenche « nouveau papier à suivre ? » | S | F | un mois avec un ticket et un débit « à justifier » reste rouge ; un 2e débit Vercel crée la question | à écrire (étape 5) | à faire | à faire | 0,5 |
| COL21 | Sur chaque facture d'une société : nom du client lu (une facture au nom d'Altedis ou d'une autre société = « à refaire au nom de FCI ») ; devise lue (dollars rapprochés du débit en euros à 3 % près) ; fournisseur hors UE sans TVA = « TVA autoliquidée à vérifier » | S | Off. (TVA déductible sur facture au nom de l'assujetti) | une facture fictive au nom d'Altedis est signalée ; une facture de 20 $ rapproche un débit de 18,40 € | à écrire (étape 5) | à faire | à faire | 1 |

### 4.2 Location meublée (LMNP)

| N° | Exigence | Prio | Source | Critère d'acceptation | Test | Code | Réel | Effort |
|---|---|---|---|---|---|---|---|---|
| L1 | Liasse : 2031, 2031 bis, 2033 A à D, état 39 C (2033-E seulement au-dessus de 152 500 €) | M | Off. | 2025 refaite = liasse déposée | tests/liasse-lmnp-2025.test.js, tests/declaration-lmnp.test.js | fait | fait (2025) | 0 |
| L2 | Recouper chaque année la liasse avec la plaquette du cabinet. Source (DC24) : plaquette du cabinet jusqu'à 2025 ; dès 2026 (D01 : plus d'expert-comptable) la case plaquette est « sans objet » et la liasse 2026 est recoupée par la relecture ponctuelle de l'expert (D07). | S | F | même recoupement pour 2026 | tests/lmnp.mjs | partiel | daté (2027) | 1 |
| L3 | Reports à jour après toute correction | M | Off. | copie de test = registre réel | tests/ecarts-2025.test.js, tests/copie-test.test.js | fait | fait | 0 |
| L4 | Loi de finances 2027 : texte voté intégré, daté, sourcé | M | Off. | règles 2026 conformes au texte publié | tests/loi-finances.test.js | fait (suivi) | daté (après le vote) | 1 |
| L5 | Registre 39 C bien par bien, avec date de mise en location et stock au 31/12/2026. Source (DC24) : date de mise en location lue dans `config/lmnp.json` › cumulOuverture.parBien[].debutAmortissement (tableau des dotations du cabinet), recoupée avec la première recette comptée de l'année ; absente ou illisible = alerte bloquante « à fournir » sur la feuille, signature refusée. | M | Off. (LF 2027 art. 7) | stock par bien = total de l'état 39 C | tests/registre39c.test.js, tests/sources-dc24.test.js | partiel (07/12 : par bien, date lue et recoupée, alerte bloquante ; pas encore vérifié sur les vraies données) | à faire | 1 |
| L6 | Cumul des amortissements réellement déduits, suivi à part (plus-value en cas de vente) | S | Off. (depuis le 15/02/2025) | cumul par bien affiché et égal à la somme des années | à écrire (étape 5) | à faire | à faire | 0,5 |
| L7 | Contrôles bloquants : terrain jamais amorti ; composants = prix hors terrain ; l'amortissement ne crée pas de déficit. Source (DC24) : prix hors terrain et part du terrain lus sur l'acte d'achat (case acte), page citée. | M | Off. | chaque cas faux bloque la déclaration | à écrire (étape 5) | partiel (terrain classé à part) | à vérifier | 1 |
| L8 | Quote-part branchée sur les lignes mixtes (Montévrain 27,94 %, Saint-Maurice 64,1 %) | S | F | chaque ligne à quote-part recalculée au centime | tests/controles.test.js | partiel | à vérifier | 0,5 |
| L9 | Même objet amorti deux fois détecté | S | F (incident chauffe-eau 26/11) | le cas du chauffe-eau est signalé | à écrire (étape 5) | à vérifier | à vérifier | 0,5 |
| L10 | Même recette comptée sur deux biens détectée | S | F (incident « T1 Paix ») | le cas du 26/10 est signalé | à écrire (étape 5) | à vérifier | à vérifier | 0,5 |
| L11 | Provisions de l'an passé lues seules dans le FEC (comptes 408) | S | F | 1 032 € de 2025 retrouvés sans valeur écrite en dur | tests/controles.test.js | fait (03/12) | à vérifier | 0 |
| L12 | Fonds de travaux de copropriété traité | C | Off. | le fonds n'est pas déduit en charge | à écrire (étape 5) | à faire | à faire | 0,5 |
| L13 | Seuils : 120 nuits (Saint-Maurice), LMNP ou LMP (23 000 € et autres revenus), CFE. Source des autres revenus (DC24) : FEC FCI de l'année, compte 644 (646 seulement avec une source fiscale écrite), pris seulement si l'outil a enregistré la clôture de l'exercice (sinon « à confirmer ») ; la saisie « Revenus de gérant (case 1GB) » et toute ligne « gérant » qui ne nomme pas une autre société sont alors écartées (jamais comptées deux fois) ; plus `perso.json` › annee<N>.revenus pour les autres activités ; FEC en panne = source non lue, jamais un 0. | S | Off. | chaque seuil testé à ses bornes | à écrire (étape 5) | partiel (120 nuits) | à vérifier | 0,5 |
| L14 | Comparaison grand livre ↔ FEC | C | F | écart par compte nul ou expliqué | tests/lmnp.mjs | partiel | à vérifier | 0,5 |
| L15 | À jour à chaque ouverture (cache de 5 minutes), date de mise à jour affichée | C | F | l'écran dit l'heure de ses chiffres | à écrire (étape 5) | à vérifier | à vérifier | 0,5 |
| L16 | Recettes LMNP recoupées avec les plateformes : le total annuel du registre par plateforme (Booking, Airbnb, Abritel, Smoobu) et par bien égale le récapitulatif annuel que la plateforme envoie aussi aux impôts (DC23) ; chaque bien loué en courte durée a une recette ou une raison écrite chaque mois | M | F | un écart de plus de 1 € avec le récapitulatif = contrôle rouge ; un mois sans recette ni raison pour Saint-Maurice, Arles ou Courbevoie = alerte ; récapitulatif pas encore reçu = « non vérifié », jamais vert | à écrire (étape 5) | à vérifier | à vérifier | 1 |
| L17 | Compteur de nuits courte durée par bien, par mois et par an, tiré des réservations (Booking, Airbnb, Abritel, Smoobu, location directe) ; séjour de plus de 30 nuits = moyenne durée hors des 120 ; contrôles du calendrier : jamais plus de nuits que de jours dans le mois, jamais deux réservations la même nuit dans le même bien (DC23) | M | F | nuit comptée de l'arrivée incluse au départ exclu ; annulation = 0 ; chevauchement ou mois trop plein = contrôle rouge ; mois sans source de nuits = « incomplet », jamais 0 ; collecte : mails de réservation lus chaque nuit (dès le 18/09/2026), export « Réservations » de chaque plateforme (Booking, Airbnb, Abritel) importé depuis OneDrive pour les mois sans mails, Smoobu pour Arles, liste écrite pour les locations directes ; un export manquant devient une case de collecte « à fournir par Franck » | à écrire (étape 5) | à vérifier | à vérifier | 2 |

### 4.3 Impôts perso

| N° | Exigence | Prio | Source | Critère d'acceptation | Test | Code | Réel | Effort |
|---|---|---|---|---|---|---|---|---|
| P1 | Impôt du foyer (2042, 2042 C PRO) | M | Off. | avis 2025 rejoué : 1 203 € | tests/perso.mjs | fait | fait (2025) | 0 |
| P2 | Revenus fonciers (2044), montants par immeuble | M | Off. | 2025 = déclaration déposée | tests/foncier.test.js | fait | daté (montants 2026 en janvier) | 0 |
| P3 | Cases N-1 et N comparées, case disparue signalée | M | F (oubli Pinel 7JW) | 7JW détectée | tests/comparer-cases.test.js | fait | fait | 0 |
| P4 | DRI et 3916 | M | Off. | 2025 = déposée | tests/dri3916.test.js | fait | daté (fiche de paie de décembre) | 0 |
| P5 | 3916 : tout compte qui disparaît d'une année sur l'autre est signalé (1 500 € par compte oublié) | M | Off. | un compte retiré de la liste déclenche l'alerte | à écrire (étape 5) | à vérifier | à vérifier | 0,5 |
| P6 | Résultat LMNP = case 2042 C PRO, contrôle bloquant | M | Off. | écart d'1 € bloque | à écrire (étape 5) | partiel (case calculée) | à vérifier | 0,5 |
| P7 | Déficits LMNP préremplis par l'administration vérifiés (cases à confirmer sur la notice 2027) | S | Off. | un préremplissage faux est signalé | à écrire (étape 5) | à faire | daté (avril 2027) | 0,5 |
| P8 | Réduction Pinel (2042 RICI) préparée chaque année | M | Off. | 2025 = 4 340 € en 7JW | tests/comparer-cases.test.js | partiel | fait (2025) | 0,5 |
| P9 | PDF de la déclaration et de l'avis archivés chaque année | S | Cad. | déclaration et avis de l'année trouvés dans l'outil | à écrire (étape 5) | à faire | à faire | 0,5 |

### 4.4 FCI et Chelsy Invest

| N° | Exigence | Prio | Source | Critère d'acceptation | Test | Code | Réel | Effort |
|---|---|---|---|---|---|---|---|---|
| F1 | Compta à partie double de FCI depuis les relevés de tous les comptes | M | Off. | relevés contrôlés au centime ; écritures, FEC, liasse | tests/ecritures.test.js | fait | daté (décembre en janvier) | 0 |
| F2 | Liasse FCI (2033 A à D, F, G ; 2065, 2065 bis et ter) | M | Off. | 2025 = déposée (−41 422 €) | tests/liasse-is.test.js | fait | fait (2025) | 0 |
| F3 | IS et déficits FCI | M | Off. | pertes 262 863 € | tests/fci.test.js | fait | fait (2025) | 0 |
| C1 | Compta à partie double de Chelsy | M | Off. | comme F1 | tests/ecritures.test.js | fait | daté (décembre en janvier) | 0 |
| C2 | Liasse Chelsy et solde d'IS (2572) | M | Off. | 2025 = déposée (4 349 €) | tests/liasse-is.test.js | fait | fait (2025) | 0 |
| C3 | Parts des SCI depuis leurs comptes | M | Off. | 146 + 1 872 + 1 943 € = liasse | tests/participations.test.js | fait | daté (plaquettes été 2027) | 0 |
| S1 | FEC conforme par société, accepté par Test Compta Demat chaque année | M | Off. (art. A47 A-1 LPF ; 5 000 € d'amende) | FEC 2026 de FCI et de Chelsy acceptés sans erreur | tests/ecritures.test.js (format) | partiel (format relu) | à faire (Test Compta Demat) | 1 |
| S2 | Écritures validées non modifiables ; correction par écriture inverse ; exercice clos | M | Off. (BOI-BIC-DECLA-30-10-20-40) | une modification d'écriture validée est refusée | à écrire (étape 5) | à faire (structure Supabase : décision de Franck, étape 4) | à faire | 2 |
| S3 | FEC des années d'origine des déficits de FCI gardés tant qu'ils servent | S | Off. | FEC de chaque année d'origine retrouvé | tests/societes-suivi.test.js | partiel (origine 2025 seule connue) | à vérifier | 0,5 |
| S4 | Acomptes d'IS : calculés seulement si l'IS de référence dépasse 3 000 € | S | Off. | règle testée à 3 000 € et 3 001 € | tests/liasse-is.test.js | fait | à vérifier | 0,5 |
| S5 | Comptes annuels et décision d'approbation et d'affectation du résultat, par société | M | Off. (Code de commerce, 30/06) | documents 2026 prêts au 15/06/2027 | tests/ecritures.test.js (affectation) | partiel (affectation calculée) | à faire | 1,5 |
| S6 | Dossier de dépôt au greffe (option de confidentialité) | S | Off. | dossier 2026 prêt au 30/06/2027 | tests/societes-suivi.test.js | partiel (liste et confidentialité ; choix à faire) | à faire | 1 |
| S7 | TVA de FCI suivie ; Chelsy traitée non assujettie (à confirmer au SIE) | S | Off. | montants de TVA FCI = balance | tests/societes-suivi.test.js | partiel (TVA = balance) | à vérifier | 0,5 |

### 4.5 Feuille de contrôle et dépôt

| N° | Exigence | Prio | Source | Critère d'acceptation | Test | Code | Réel | Effort |
|---|---|---|---|---|---|---|---|---|
| T3 | Écran « Avant dépôt » : un feu par déclaration | M | F | validé par Franck (05/12) | tests/avant-depot.test.js | fait | fait | 0 |
| T4 | Chaque case à taper sur impots.gouv, case par case | M | F (D06) | cases 2025 = liasses déposées | tests/liasse-is.test.js, tests/liasse-lmnp-2025.test.js | fait | fait (2025) | 0 |
| FC1 | Une feuille de contrôle par déclaration : montant, case officielle, pièce source, contrôles ; Franck la signe | M | F (D14) | 4 feuilles 2025 sorties ; chaque montant a sa pièce | à écrire (étape 5) | à faire | à faire | 2 |
| FC2 | Feuille dans l'ordre de saisie de l'EFI, numéros de ligne officiels, annexes 2033 d'abord | M | Off. (fiche DGFiP RSI) | l'ordre suit l'écran EFI | à écrire (étape 5) | à faire | à faire | 1 |
| FC3 | Comparer les totaux affichés par impots.gouv à ceux de Mon QG après saisie | S | Cad. | un écart de saisie est signalé | à écrire (étape 5) | à faire | daté (mai 2027) | 0,5 |
| FC4 | Mode d'emploi manuel par déclaration (plan B) | S | F (D16) | un comptable peut reprendre le dossier avec ce seul document | à écrire (étape 5) | à faire | à faire | 1,5 |

### 4.6 Règles, dates et contrôles transverses

| N° | Exigence | Prio | Source | Critère d'acceptation | Test | Code | Réel | Effort |
|---|---|---|---|---|---|---|---|---|
| T1 | Dates limites et rappels | M | Off. | calendrier = dates publiées | tests/calendrier.test.js | fait | fait | 0 |
| T2 | Règles fiscales sourcées et datées | M | Off. | règle sans source signalée | tests/veille.test.js | fait | fait | 0 |
| T5 | Sauvegarde restaurée chaque nuit | M | F | restauration comparée | tests/restauration.test.js | fait | fait | 0 |
| T6 | Aucun test sur un chiffre périmé | S | F | copie de test comparée au réel | tests/copie-test.test.js | fait | fait | 0 |
| T7 | Double lecture de tout chiffre tiré d'un scan ; l'IA ne produit jamais seule un chiffre déclaré | M | Cad. | lectures différentes refusées | tests/double-lecture.test.js | fait | fait | 0 |
| T8 | Plafond du réel simplifié | S | Off. | bornes testées | tests/regime.test.js | fait | fait | 0 |
| R1 | Règles de calcul rangées par année d'imposition | M | Off. (LF 2027) | changer une règle 2027 ne change aucun chiffre 2025 | tests/veille.test.js (années) | partiel | à vérifier | 0,5 |
| R2 | Date de gel des règles 2026, fixée après parution de la loi | M | Cad. | après le gel, une règle 2026 modifiée bloque | à écrire (étape 5) | à faire | daté | 0,5 |
| R3 | Dates 2027 : on ne compte pas sur les 15 jours du dépôt en ligne tant que la DGFiP ne les a pas publiés | M | Cad. (X1) | liasses 2026 affichées au 4/05/2027, solde d'IS au 18/05/2027 | tests/calendrier.test.js | à faire (corriger `config/calendrier.json`) | à faire | 0,5 |

### 4.7 Suivi, « terminé » et documentation

| N° | Exigence | Prio | Source | Critère d'acceptation | Test | Code | Réel | Effort |
|---|---|---|---|---|---|---|---|---|
| T9 | Ligne d'arrivée : un pourcentage par déclaration, 100 % seulement si tout est là | M | F | vérifiée à l'écran sur les vraies données | tests (Ligne d'arrivée) | fait (05/12) | à vérifier | 0,5 |
| T10 | Une seule session pilote ; chaque mise en ligne passe par la recette | M | F | aucun envoi direct sur main | .github/workflows/recette.yml | fait | fait | 0 |
| T11 | Contrôle d'écart N/N-1 : chaque poste de l'année (FCI, Chelsy, LMNP) comparé à l'an dernier ; plus de 20 % et 500 €, poste nouveau ou disparu, sans raison écrite = contrôle bloquant pour le compte de résultat (sauf l'impôt), point « à vérifier » pour le bilan ; année en cours comparée à la clôture (DC4) | M | F | un poste doublé, disparu ou nouveau du compte de résultat bloque la feuille ; un écart expliqué (ecartsExpliques : même poste, même année, écart réel entre 0,8 et 1,25 fois l'écrit) ne bloque pas ; second niveau « à vérifier » non bloquant (plus de 1 000 € ou 20 %) ; FCI 2025 contre elle-même = 0 alerte ; Chelsy 2025 contre le FEC 2024 = 0 bloquant | tests/ecart-n1.test.js | fait (06/12) | à vérifier | 0,5 |
| T12 | Agenda 2 : chaque obligation de FCI et de Chelsy a une date dans le calendrier : TVA (selon la périodicité de `config/fci.json` › `tva`), acomptes d'IS (si S4), solde d'IS, liasse, DAS2 (honoraires de plus de 2 400 € par bénéficiaire depuis les revenus 2024, BOFiP ; à vérifier pour Fideliance), 2777 et IFU si intérêts de compte courant ou dividendes versés, CFE (solde et acompte), approbation des comptes (30/06), dépôt au greffe, échéances Urssaf du gérant, plateforme de factures électroniques. Source (DC24) : « s'applique » ou « sans objet » recalculé sur les données de l'année (FEC : 6221, 6222, 6226 et 6228 pour la DAS2, bénéficiaire identifié par son numéro de compte auxiliaire (CompAuxNum), chaque honoraire relié à sa propre ligne 401 par la pièce, 455 et 457 pour 2777 et IFU, 644 et 646 pour l'Urssaf du gérant ; avis de CFE pour l'acompte) ; une estimation donne au plus « à confirmer » ; « sans objet » seulement sur un FEC clos ou un avis lu. | M | Off. | une obligation de la liste sans échéance, ou une périodicité de TVA inconnue au 01/01, rend l'alerte bloquante ; chaque date a sa source et « confirmée », « estimée » ou « à confirmer » | tests/agenda-societes.test.js | partiel (07/12 : recalcul sur le FEC codé et testé, pas encore branché sur les vrais appels : relecture M6) | partiel | 1 |
| T13 | Appli indépendante : aucune valeur de l'utilisateur écrite dans le code (api/, public/, scripts/) : ni année fixe, ni bien, ni société, ni cabinet, ni fournisseur ou contact personnel, ni prénom ; tout vient des réglages (`config/*.json`) et de la date du jour, pour marcher en 2027 et pour une autre personne. Source : relevé du code par l'analyseur (commentaires exclus), mots cherchés lus dans les réglages. | M | F (07/12) | une valeur ajoutée dans le code fait échouer les tests (fichier et ligne) ; l'appli copiée avec les réglages d'une autre personne et l'horloge en 2027 ne fournit aucune nouvelle valeur de Franck ; réglages vides = arrêt avec un message clair ; les cas déjà là sont listés « à corriger » et la liste ne fait que baisser | tests/valeurs-en-dur.test.js, tests/autre-personne.test.js | partiel (07/12 : surveillance en place ; 1 074 cas à corriger, points 2 à 5) | à faire | 3 |
| SUI1 | Tableau d'avancement : 10 étapes, exigences (Code / Réel), échéances, lois, préalables (espace pro par SIREN, plateforme, relecteur) | S | Cad. § 6 | chaque indicateur calculé, aucun « à l'œil » | à écrire (étape 5) | à faire | à faire | 1 |
| SUI2 | Compteur des nuits sans alerte bloquante (vers 30), dernière alerte et sa cause | M | F (critère 2) | une alerte bloquante remet à 0, une mineure non | à écrire (étape 5) | à faire | daté (au plus tard le 15/03/2027) | 1 |
| SUI3 | Mesure du critère 3 : toute demande faite à Franck est classée H1 à H4 ou « défaut » | M | F (critère 3, D10) | une demande hors H1-H4 apparaît comme défaut | à écrire (étape 5) | à faire | à faire | 1 |
| SUI4 | Les 3 critères de « terminé » en haut de l'écran Ligne d'arrivée | M | Cad. § 5 | les 3 états visibles | à écrire (étape 5) | à faire | à faire | 1 |
| SUI5 | Chaque écran marche sur ordinateur et sur téléphone (responsive design, ou une version adaptée à chaque appareil) : rien ne dépasse ni n'est coupé, tout se touche du doigt | M | F (07/12) | capture de chaque écran en 390 px et 1440 px avant chaque mise en ligne | à écrire | à faire | à faire | 1 |
| DOC1 | Index des documents (`docs/INDEX-DOCUMENTS.md`), contrôlé par `tests/cartographie.test.js` | S | F (05/12) | un document absent de l'index bloque la mise en ligne | tests/cartographie.test.js | fait (05/12) | fait | 0 |
| DOC2 | Carte de la compta : par déclaration, papier → collecte → fiche → calcul → contrôle → case | S | F (05/12) | chaque déclaration a son chemin, avec fichiers et robots | tests/cartographie.test.js | à faire | — | 1 |
| DOC3 | Matrice exigence → code → test, à jour à chaque lot | S | Cad. | chaque exigence cite au moins un fichier de code et un test qui existent | tests/matrice.test.js | partiel (exigence → test) | — | 1 |

### 4.8 Sécurité et conservation

| N° | Exigence | Prio | Source | Critère d'acceptation | Test | Code | Réel | Effort |
|---|---|---|---|---|---|---|---|---|
| SEC1 | Interdits bloqués techniquement : aucun dépôt ni envoi automatique ; aucune écriture sur les vraies données sans sauvegarde | M | Cad. | la tentative est refusée par un hook ou une permission, pas seulement par un texte | à écrire (étape 5) | à faire | à faire | 1 |
| SEC2 | Rien sur les locataires (pièces d'identité, avis d'impôt) n'est envoyé à une IA | M | Off. (RGPD) | un tel fichier n'est jamais lu par l'IA | à écrire (étape 5) | à faire | à faire | 0,5 |
| SEC3 | Aucun mot de passe impots.gouv ou FranceConnect gardé ; aucune connexion à impots.gouv | M | Cad. | aucun tel secret dans le code, la config ou la base | tests/garde-fous.test.js | fait (aucun) | fait | 0 |
| SEC4 | Séance de collecte : aucun mot de passe ni code tapé par Claude ; le robot du PC se reconnecte seul avec les mots de passe rangés une fois par Franck dans le coffre de Windows (Gestionnaire d'identification, « MonQG:<site> », par `pc/ranger-mot-de-passe.bat`) : il remplit un champ seulement avec une valeur du coffre, jamais une valeur écrite dans le code, et le secret ne va jamais dans un argument, un journal, un bilan ou un fichier ; code d'appli d'authentification (TOTP, RFC 6238) calculé par le robot si le coffre en a le secret ; Franck n'intervient que pour un code SMS, une double authentification ou un captcha (DC20), une demande à la fois ; un seul essai de connexion par site et par jour ; banques en lecture seule ; à la fin, sessions fermées ou listées « restées ouvertes » ; site déconnecté = noté « reconnexion » | S | F | une séance de test qui laisse une session ouverte la liste dans son bilan ; le secret du coffre n'est jamais dans la commande lancée ; vecteurs du RFC 6238 | tests/seance-collecte.test.js, tests/sites-factures.test.js, tests/totp.test.js | fait (`pc/seance.mjs`, `pc/factures.mjs`, `pc/coffre.mjs`, `pc/totp.mjs`) | fait | 0 |
| CON1 | Conservation 10 ans : empreinte et date de chaque pièce | S | Off. (L123-22 C. com.) | empreinte vérifiée chaque nuit sur un échantillon | tests/conservation.test.js | partiel (empreintes + échantillon de nuit) | à faire | 1 |
| CON2 | Export complet (CSV, PDF) indépendant de Vercel, Supabase et Notion | S | Cad. | export relu sans aucun de ces services | tests/conservation.test.js, tests/export-pdf.test.js, tests/export-complet.test.js | partiel (07/12 : toutes les tables en CSV pour Excel, PDF complet et par année et société, LISEZ-MOI, relu sans aucun service ; le robot de nuit n'a jamais tourné) | à faire | 1,5 |
| V1 | Toute information affichée (site, identifiant, mode de connexion, « reçu », « rangé », « à jour ») est un enregistrement : valeur, source (ligne de relevé, pièce avec empreinte, lecture de site datée), date, méthode ; sans ces 4 champs l'écriture est refusée ; une note libre n'est jamais une preuve ; toutes les notes existantes partent « non vérifié » | M | F (prompt du 06/12) | une écriture sans source est refusée ; une note libre ne fait passer aucune case en vert | à écrire : tests/verite.test.js | à faire | à faire | 1 |
| V2 | Statuts posés uniquement par un code de contrôle fixe (jamais par Claude ni à la main) : vérifié, à revérifier, non vérifiable, contrôle impossible, non vérifié (défaut), compte clos, aucun document attendu ; seul « vérifié » est vert ; source en panne ou lecture vide/échouée = « contrôle impossible », jamais vert ni rouge, alerte au-delà de 7 jours ; « rien à télécharger » exige une liste vide lue et datée ; faits d'un site (identifiant, mode de connexion) revérifiés à chaque passage et au plus tous les 12 mois ; « rangé » et « à jour » recalculés chaque jour | M | F (prompt du 06/12) | un statut « vérifié » posé à la main est refusé ; une source en panne ne donne ni vert ni rouge | à écrire : tests/verite.test.js | à faire | à faire | 1 |
| V3 | Jeu permanent de 10 fausses données, toutes refusées ou détectées : montant décalé d'un centime, date décalée d'un jour, mauvaise société, doublon, pièce modifiée, source vide, note périmée, statut posé à la main, mot de passe dans une note, écriture sans source ; un seul échec bloque la mise en ligne | M | F (prompt du 06/12) | les 10 cas sont détectés par npm test ; un seul raté = « # fail » non nul | tests/fausses-donnees.test.js | partiel (10 cas détectés par le vrai code ; reste : « justifié » sans papier dans jugerBanque, notes de mémoire) | à faire | 1 |
| V4 | Contrôle quotidien sans connexion aux sites (outil comparé à la banque et aux pièces rangées), avec un test témoin ; un seul résumé par jour classé par gravité, envoyé en notification sur le téléphone de Franck ; rapport absent = alerte ; chaque écran montre la date de dernière vérification (heure de Paris) et deux chiffres « vérifiées » / « non vérifiables », jamais « 100 % » tant que le second n'est pas à zéro | S | F (prompt du 06/12) | un jour sans rapport déclenche une alerte ; le témoin échoue si le contrôle ne tourne pas | à écrire : tests/controle-quotidien.test.js | à faire | à faire | 1 |
| V5 | Rapprochement relevé ↔ pièce : le montant en euros du relevé fait foi, au centime pour une pièce en euros ; une pièce en devise garde sa devise et son montant d'origine (rapprochement selon COL21) ; le tiers doit correspondre ; fenêtre de date écrite par type de pièce (facture, loyer, prélèvement) ; plusieurs pièces pour une ligne ou l'inverse seulement si la somme est exacte ; une pièce ne justifie jamais deux lignes | S | F (prompt du 06/12) | un écart d'un centime en euros n'est pas rapproché ; une pièce déjà utilisée ne justifie pas une 2e ligne | tests/rapprochement-strict.test.js | partiel (06/12 : règles uniques api/_rapprochement.js, utilisées partout ; exceptions « approx » gardées, voir la matrice) | à faire | 1 |
| V6 | Une période validée par Franck est verrouillée : toute modification ensuite crée une nouvelle version avec motif écrit ; les décisions de Franck sont versionnées (la plus récente gagne, l'ancienne reste visible avec sa date) ; décision donnée à la voix relue (nom, montant, société) avant enregistrement ; journal de toute modification (qui, quand, avant, après) | S | F (prompt du 06/12) | une modification d'une période validée sans motif est refusée ; l'ancienne décision reste lisible | à écrire : tests/periodes-verrouillees.test.js | à faire | à faire | 1 |
| V7 | Sites gérés dans l'outil sans toucher au code : fiche (nom, adresse de connexion, identifiant, mode de connexion, module, source de paiement, documents attendus par an) ; retrait = « compte clos » daté avec raison, historique gardé ; nouveau site « non vérifié » ; onglet « Ce qu'on va chercher » : par site, chaque document attendu (type, fréquence, nombre sur l'année, module), trouvé et rapproché, manquant, avec total annuel ; même liste que le contrôle quotidien et la fiche de passage | S | F (prompt du 06/12) | un site ajouté apparaît dans le tableau, l'onglet, le total et le contrôle sans changement de code | tests/tableau-sites.test.js | partiel | à faire | 1 |
| V8 | Contrôle du contrôle : chaque mois, 10 informations « vérifiées » tirées au hasard sont revérifiées par un second moyen ; règles de chaque site relues au moins tous les 12 mois ; formats contrôlés (SIRET 14 chiffres, IBAN, e-mail, date, montant à 2 décimales) ; test mensuel de restauration d'une sauvegarde ; relecture indépendante du code de contrôle avant chaque mise en ligne ; audit des angles morts (pour chaque donnée : d'où elle vient, qui la fournit, que se passe-t-il si elle manque, quel test le prouve) à chaque nouveauté (site, bien, loi, plateforme qui change son export) sur cette nouveauté seulement, et audit complet de toutes les exigences une fois par an avant les déclarations (décision de Franck du 07/12/2026, DC25) | S | F (prompt du 06/12) | une valeur hors format est refusée ; un tirage mensuel est tracé | à écrire : tests/controle-du-controle.test.js | à faire | à faire | 1 |
| V9 | Chaque donnée d'entrée de chaque exigence a un collecteur écrit et prouvé : robot PC, robot GitHub, serveur (API, Outlook, OneDrive) ou Franck ; par défaut l'outil la récupère seul (site + validation de Franck par code, API, mail, export) ; « Franck à la main » seulement si impossible autrement, avec la raison ; une donnée attendue dans un dossier sans code qui l'y dépose est un trou et bloque la signature de l'exigence ; audit complet le 07/12/2026 (docs/AUDIT-COLLECTE-2026-12-07.md), puis à chaque nouveauté (V8) | M | F (07/12) | chaque donnée de la matrice a son collecteur et son fichier de code | à écrire | à faire | à faire | 2 |

### 4.9 Pas maintenant (W)

| N° | Exigence | Raison |
|---|---|---|
| W1 | Dépôt par télétransmission (EDI) | dépôt gratuit EFI choisi (D06) |
| W2 | Sociétés suivies en contrôle seulement (hors parts de SCI de Chelsy) | hors périmètre (cadrage § 2) |
| W3 | Clients, devis et factures émises par FCI | hors périmètre ; émission électronique obligatoire au 1/09/2027 : à rouvrir avant |
| W4 | Version commerciale de Mon QG | hors périmètre |

## 5. Bilan chiffré

| | Nombre | Effort restant (jours) |
|---|---|---|
| Must | 57 | 41,5 |
| Should | 41 | 33 |
| Could | 3 | 1,5 |
| **Total (hors W)** | **101** | **76** |
| Part des Must dans l'effort | | **55 %** (≤ 60 %) |

Comptes faits par script sur ce fichier le 05/12/2026, refaits par script le 07/12/2026 après la fusion de DC25 et DC29 et la relecture de DC24 (101 exigences, les nouvelles venues des demandes de changement ; lignes du § 4, colonnes Prio, Code, Réel et Effort). Faites (Code et Réel verts) : 21.

## 6. Ordre de travail (après signature, et après les étapes 3 à 5)

1. Must de collecte : COL2, COL4, COL5, COL7.
2. Must de déclaration : FC1, FC2, L5, L7, P5, P6, P8, R1, R3, S1, S5.
3. Must de structure : S2 (après décision de Franck à l'étape 4), SEC1, SEC2.
4. Must de suivi : T9, SUI2 (avant le 15/03/2027), SUI3, SUI4.
5. Datés : L4 et R2 (loi de finances), papiers de décembre (janvier), P7 (avril), plaquettes SCI (été).
6. Puis Should, puis Could.

## 7. Rangement à la signature (fait le 05/12/2026)

| Document | Devient |
|---|---|
| `docs/LMNP-CAHIER-DES-CHARGES.md` | `docs/archives/`, « remplacé par CAHIER-DES-CHARGES-COMPTA v2 » (catalogue A à H repris en L8 à L15, COL) |
| `docs/PLAN-COLLECTE-SANS-TROU.md` | `docs/archives/` ; ses 8 règles du robot sont l'annexe A ci-dessous |
| `docs/LMNP-PLAN-DE-TRAVAIL.md`, `docs/LMNP-PLAN-V2.md`, `docs/LMNP-JOURNAL-DE-PROJET.md`, `docs/ETAT-DES-LIEUX.md` | `docs/archives/`, « remplacé par CADRAGE-COMPTA et CAHIER-DES-CHARGES-COMPTA » |
| `docs/MATRICE-EXIGENCES.md` | reste en place (lue par `tests/matrice.test.js` et `tests/failles.test.js`) jusqu'à l'étape 5, où elle devient la matrice exigence → code → test |
| `docs/INDEX-DOCUMENTS.md` | créé avec le test (DOC1) |

## Annexe A — Règles du robot de lecture (reprises de `PLAN-COLLECTE-SANS-TROU.md`, 05/12)

1. La fiche est écrite « en cours » avant d'ouvrir le fichier ; un plantage compte comme un essai.
2. 20 secondes au plus par fichier ; au-delà : « trop long », on passe au suivant.
3. Quarantaine au 2e échec, visible ; un fichier déjà en échec passe après les neufs.
4. Fichier de plus de 15 Mo : quarantaine directe, visible.
5. 3 passages de suite sans fiche nouvelle : le robot s'arrête en échec (alerte).
6. Test automatique : un faux fichier qui ne répond jamais finit en quarantaine sans retenir les autres.
7. 6 robots en même temps, chacun sa part de la pile, sans doublon.
8. IA saturée : repris au passage suivant (1 minute).

## Demandes de changement (après la validation du 05/12)

Chaque faille trouvée en recette devient une demande ici, puis une exigence numérotée ; Franck la voit dans la réponse du jour.

| N° | Date | Faille vue | Changement | Exigence |
|---|---|---|---|---|
| DC1 | 05/12/2026 | Compte-titres FCI : coupons et relevés laissés « à vérifier », personne ne savait s'il fallait un papier | La banque juge aussi les entrées d'argent | COL12 (nouvelle) |
| DC2 | 05/12/2026 | 11 fichiers perso non classés depuis mai, jamais signalés (le résumé de nuit ne comptait que le LMNP) | Tâche de nuit « à trancher » pour les 4 | COL4 (avancée) |
| DC3 | 05/12/2026 | Le robot de pointage déclarait « sans facture » d'office tous les débits de FCI et Chelsy : aucun n'était jugé | Chaque débit de société a un statut, « à justifier » remonte la nuit | COL5 (avancée) |
| DC4 | 06/12/2026 | Demandé par Franck : bloquer une erreur imprévue (poste doublé, oublié, nouveau) qu'aucun contrôle de calcul ne voit | Chaque poste de N comparé à N-1 : écart de plus de 20 % et 500 € sans raison écrite = contrôle rouge (compte de résultat) ou point à vérifier (bilan) | T11 (nouvelle) |
| DC5 | 06/12/2026 | Le calendrier n'a que 6 dates (`config/calendrier.json`) : TVA, acomptes d'IS, DAS2, approbation, dépôt au greffe, Urssaf du gérant absents, alors que Franck déclare FCI sans expert-comptable à partir de 2027 | Agenda 2 : toutes les obligations de FCI et de Chelsy, datées et sourcées | T12 (nouvelle) |
| DC6 | 06/12/2026 | Collecte réglée sur deux dates fixes (le 8, le 10) au lieu de la date de sortie de chaque papier (prompt du 06/12) | Agenda 1 : une date de passage par source, tirée de la liste des papiers | COL13 (nouvelle) |
| DC7 | 06/12/2026 | Le tableau des sites vit dans un Word (51 lignes) à part de la liste de l'outil ; il manque méthode de connexion, réception des factures, moyen de paiement. Décision de Franck (06/12) : le Word reste son document visuel pour l'instant, sa colonne E est à lui ; à terme, une seule source : l'outil | Tableau de suivi des sites dans Mon QG (une ligne par site) ; le Word devient une extraction, colonne de Franck reprise telle quelle | COL14 (nouvelle) |
| DC8 | 06/12/2026 | cf@fci-consulting.fr et chellifranck@gmail.com reçoivent des factures et ne sont jamais lues ; Indésirables non lus | Toute adresse de facturation est une boîte lue, avec son dernier passage réussi ; sinon les cases concernées sont « non vérifiées » | COL15 (nouvelle) |
| DC9 | 06/12/2026 | Décision de Franck (06/12) : Bolt et Uber = FCI par défaut, course perso signalée par lui ; la config dit « personnel » (`config/pointage.json:49`, `config/perso.json:378`) ; la note de frais est codée (`robots/depenses.mjs`) sans exigence | Règle de destination écrite et alignée ; note de frais du mois devient une exigence | COL16 (nouvelle) |
| DC10 | 06/12/2026 | Personne ne sait sur quel compte, carte ou PayPal chaque abonnement est payé aujourd'hui ; Franck veut « payé par FCI = FCI » et mettre ses RIB à jour | Moyen de paiement d'aujourd'hui par source ; abonnement FCI payé hors moyen FCI = ligne « RIB à changer » | COL17 (nouvelle) |
| DC11 | 06/12/2026 | Aucun contrôle « rien en trop » : une facture rangée sans paiement n'est jamais signalée | Chaque facture rangée a un paiement trouvé, une ligne de note de frais, ou une décision | COL18 (nouvelle) |
| DC12 | 06/12/2026 | Trois rangeurs (robots, PC, Claude dans Chrome) et trois façons de nommer : doublons et cases vidées | Un seul rangeur, un seul nom, doublon reconnu par le contenu | COL19 (nouvelle) |
| DC13 | 06/12/2026 | La case FCI « Factures et justificatifs du mois » est verte avec n'importe quel fichier (`config/gestion.json:526-535`) | Case générique jamais verte seule ; tout débit récurrent a sa case | COL20 (nouvelle) |
| DC14 | 06/12/2026 | Comptes de facturation au nom d'Altedis ; factures en dollars ; TVA autoliquidée non signalée | Nom du client, devise et autoliquidation lus sur chaque facture de société | COL21 (nouvelle) |
| DC15 | 06/12/2026 | Séances de collecte dans Chrome sans règles écrites (mot de passe, essais, sessions ouvertes) | Règles de séance : rien tapé par Claude, un essai, sessions fermées et notées | SEC4 (nouvelle) |
| DC16 | 06/12/2026 | T12 citait un seuil DAS2 de 1 200 € ; le BOFiP le fixe à 2 400 € par bénéficiaire depuis les revenus 2024 ; TVA inconnue signalée trop tard (15/01) | Seuil 2 400 € ; alerte TVA inconnue bloquante dès le 01/01 ; une obligation possible mais non certaine s'affiche « à confirmer », jamais comme ferme | T12 |
| DC17 | 06/12/2026 | Prompt de Franck « l'outil est sûr à 100 % de ce qu'il affiche » (52 points, Claude Chat) : beaucoup existait déjà (COL5, COL15, COL19, COL21, CON1, SEC4, T11, T12) ; manquaient la preuve de chaque information, les statuts calculés, les fausses données, le contrôle quotidien, le verrou des périodes, la gestion des sites | Exigences V1 à V8 ajoutées ; le cahier l'emporte sur le prompt | V1 à V8 (nouvelles) |
| DC18 | 06/12/2026 | Le prompt mettait une colonne « Mot de passe » dans le Word et 30 jours d'expiration pour l'identifiant | Pas de colonne mot de passe dans l'outil ni dans le Word (SEC3, SEC4 ; un mot de passe se garde dans un gestionnaire de mots de passe) ; la colonne « Description » de Franck reste recopiée telle quelle ; identifiant et mode de connexion revérifiés à chaque passage et au plus tous les 12 mois (30 jours = une connexion par mois et des codes SMS sans fin) | COL14, V2 |
| DC19 | 06/12/2026 | Le prompt voulait « aucune tolérance » sur tout rapprochement | Au centime pour une pièce en euros ; une pièce en devise garde sa devise, rapprochée à ±3 % (COL21), sinon aucune facture en dollars ne serait jamais rapprochée | V5, COL21 |
| DC20 | 06/12/2026 | Franck : « que j'aie le moins de choses à faire » ; le cahier supposait qu'il se reconnecte lui-même à chaque session expirée | Les mots de passe sont rangés une fois par Franck dans le coffre de Windows (`pc/ranger-mot-de-passe.bat`, saisie masquée) ; le robot du PC lance un vrai Chrome à lui, s'y branche, remplit identifiant et mot de passe du coffre et clique « se connecter » (un essai par site et par jour), en vérifiant avant chaque saisie que la page est en https sur le domaine du site ; il ne clique que des liens « télécharger » ou PDF ; le relevé de passage (`pc/passage-sites.bat`) masque IBAN, carte et numéro de compte avant copie dans OneDrive ; s'il a le secret d'une appli d'authentification, il calcule lui-même le code (TOTP) ; Franck n'intervient que pour SMS, double authentification ou captcha (une demande à la fois, la plus ancienne d'abord). Sites, pages et sélecteurs dans `pc/sites-factures.json` (repris de woob et invoice-collector). Méthode : `docs/AUDIT-CONNEXION-SITES-2026-12-06.md`, seulement des outils gratuits. Toujours aucun mot de passe dans l'outil, le Word, une note ou le dépôt (SEC3, DC18) ; impots.gouv et FranceConnect exclus | SEC4, COL13, COL14 ; le tableau des sites est gardé pour l'instant dans qg_etat (contrôle de version) et passera dans le cœur Supabase à clés uniques dans un lot suivant (refonte) |
| DC21 | 06/12/2026 | Ranger les mots de passe un par un était trop long ; Franck ne veut rien retaper | Import des mots de passe du tableau de Franck (v7, Bureau) vers le coffre de Windows par le PC seul : `pc/ranger-maintenant.bat` (double-clic, rien affiché) et le robot de nuit (`lancer-ranger.bat`, une fois) ; colonnes repérées par leur titre (MDP, Homonyme, Note perso Franck), identifiant pris dans la liste de l'appli quand le tableau n'en a pas ; lignes 4 (EDF), 14 (Matera), 48 à 51 (Bolt, Uber : appli seulement) jamais rangées ; impôts 27 et 28 rangés à la demande de Franck mais jamais utilisés par le robot (SEC3). 06/12 : 11 sites rangés au premier essai | SEC4, DC20 |
| DC22 | 06/12/2026 | Passage du 06/12 : 28 sites sur 31 sans adresse de page factures, paiement ou profil (« page à régler »), rien récupéré ; Franck veut un seul tableau à jour (IBAN, connexion, documents) | Ordre décidé avec Franck : 1) finir le pointage (COL5, COL12, V5, COL18, COL20), car c'est lui qui dit quels documents manquent ; 2) régler les pages de chaque site (COL7) ; 3) tableau Excel final : onglet Sites (toutes les colonnes COL14/V7 remplies, colonne Description de Franck intacte) et onglet Documents (pris des cases de collecte et du pointage, pas des sites). Franck décide de son tableau : partir de son fichier, ne changer que ce qu'il demande | COL5, COL7, COL12, COL14, COL18, COL20, V5, V7 |
| DC23 | 07/12/2026 | Franck demande comment être encore plus sûr des chiffres LMNP ; le nombre de nuits 2026 de Saint-Maurice est introuvable (mails de réservation seulement depuis le 18/09/2026, factures Booking sans nuits) | Recoupement avec le récapitulatif annuel des plateformes et contrôle mois par mois ; compteur de nuits avec contrôles du calendrier ; l'écart N/N-1 existe déjà (T11) | L16, L17 (nouvelles) |
| DC24 | 07/12/2026 | Audit des sources : 20 exigences sur 100 sans source de donnée écrite ; relevés bunq (sous-comptes) et Trade Republic dits manquants alors que les relevés cumulés sont là | Chaque exigence dit d'où vient sa donnée (phrase « Source » dans le cahier et la matrice) ; date de mise en location par bien lue et recoupée, absente = bloquant ; obligations des sociétés recalculées sur les données de l'année (une estimation donne au plus « à confirmer ») ; plaquette 2026 sans objet (D01), relecture de l'expert (D07) ; revenus de gérant tirés du FEC FCI ; relevés : période du relevé ou de son nom, date d'ouverture prouvée par le premier relevé, mois en partie couvert jamais vert ; relecture du 07/12 (2 graves, 8 moyens, 5 faibles) : période du nom bornée par la date d'export et prouvée par les opérations, compte principal bunq attendu, ouverture prouvée par la première opération, DAS2 sur 6221, 6222, 6226 et 6228, revenus de gérant sur le seul 644 d'un FEC clos ; T12 repasse partiel (FEC pas encore branché sur les vrais appels) ; 2e relecture du 07/12 (aucun grave) : export cumulé exporté après sa fin accepté, compte qui dort prouvé (« aucune opération » ou solde daté au début), début avant N-1 ramené au 01/01 de N-1, raison dite pour chaque relevé sans mois, revenus de gérant jamais comptés deux fois, FEC clos seulement si la clôture est enregistrée, DAS2 par numéro de compte auxiliaire et par pièce | L2, L5, L7, L13, T12, COL5 (et, pour l'autre lot, L6, L14, P2, P4, S5, S6, S7, W5) |
| DC25 | 07/12/2026 | L'oubli de la source des nuits a été trouvé par hasard : aucune recherche régulière des angles morts n'était prévue (l'audit du 07/12 en a trouvé 20 sur 100) | Audit des angles morts à chaque nouveauté, et audit complet une fois par an avant les déclarations | V8 (élargie) |
| DC29 | 07/12/2026 | Les exports Booking et Airbnb, les pages Cleerz, bunq et Trade Republic étaient attendus mais aucun robot ne savait les récupérer : le cahier disait d'où venait chaque donnée, jamais qui allait la chercher | Règle de collecte de chaque donnée, audit complet de la collecte | V9 (nouvelle) |
| DC30 | 07/12/2026 | Demandé par Franck : l'appli sert sur ordinateur et téléphone, rien ne l'exigeait pour la compta | Chaque écran responsive, vérifié en 390 px et 1440 px | SUI5 (nouvelle) |
| DC31 | 07/12/2026 | Franck découvre que l'appli contient ses propres valeurs dans le code (années 2025-2026, biens, FCI, Chelsy, Fideliance, son prénom) : le cahier n'exigeait nulle part qu'elle marche pour une autre année ou une autre personne | Exigence d'appli indépendante, surveillée par deux tests (nouveau cas = échec) ; correction en 5 points (années, lieux et fournisseurs, sociétés dans le calcul, pages des sociétés, prénom) | T13 (nouvelle) |
