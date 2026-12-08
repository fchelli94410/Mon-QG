# Mon QG comptabilité — note de cadrage (étape 1 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 1.0 | 05/12/2026 | **validée par Franck le 05/12/2026 à 16 h 15** (figée ; tout changement passe par une demande de changement) | rien (premier cadrage) | 1.1 |
| 1.1 | 08/12/2026 | **proposée, à valider par Franck** : § 7 Coût et budget, § 8 quotas d'IA : changés par la demande de changement DC32 (cahier des charges) et la décision D23 de Franck | 1.0 | — |

Écrite à partir de l'existant (`docs/PROMPT-CADRAGE-COMPTA.md` v6). Aucune ligne de code dans cette étape.
Décisions et contradictions : `docs/DECISIONS.md`.

---

## Synthèse d'une page (c'est elle que Franck signe)

**Le but.** Dès 2027, Franck dépose seul, sans comptable, ses déclarations : location meublée (LMNP), impôts perso,
FCI, Chelsy Invest. Mon QG récupère les papiers, calcule, contrôle et prévient.

**Ce qui change dans la promesse (décidé le 05/12).** La loi laisse Franck seul responsable, même si l'erreur vient de l'outil.
Donc « rien à vérifier » devient : **une feuille de contrôle par déclaration** (chaque montant, sa case officielle,
sa pièce, les contrôles verts). Franck la lit et la signe avant d'envoyer. C'est sa seule relecture.

**Où on en est.** L'outil existe et marche : les 4 déclarations 2025 sont refaites à l'euro près par Mon QG,
0 faille connue ouverte sur 18. Ce qui manque surtout : **la collecte complète des papiers 2026** (moitié des
fichiers LMNP lus, rien encore pour FCI, Chelsy, perso), le **FEC verrouillé** des sociétés, la **feuille de
contrôle**, l'**export complet** sur 10 ans. Ce qui n'a jamais été fait : faire valider la méthode par Franck.
C'est la vraie cause de l'impression de tourner en rond.

**Ce que Franck fait encore.** Seulement : choisir (H1), taper un code SMS (H2), donner un papier introuvable
ailleurs (H3), signer la feuille, envoyer ou payer (H4).

**Terminé =** les 3 en même temps, mesurés par l'outil : (1) 4 déclarations prêtes à 100 %, (2) 30 nuits de suite
sans alerte bloquante, (3) Franck n'a fait que H1 à H4 pendant ces 30 jours.

**Dates clés 2027** (calculées, en attente de la DGFiP) : liasses FCI, Chelsy et LMNP **prêtes le 30/04**, déposées
au plus tard le **4/05** ; solde d'IS le **18/05** ; impôt perso fin mai ; approbation des comptes le **30/06** ;
dépôt au greffe en juillet. Compteur des 30 nuits lancé au plus tard le **15/03**.

**Plan B (décidé le 05/12).** Si les 3 critères ne sont pas verts le **lundi 15/03/2027**, le dossier 2026 part chez un
comptable ; Mon QG continue à côté.

**Urgent (décembre 2026).** Vérifier que l'espace professionnel impots.gouv est actif pour **chaque SIREN**
(LMNP, FCI, Chelsy Invest) avec « Déclarer le résultat » : le code d'activation ne vaut que 60 jours. Choisir la
plateforme de factures (Kolecto ou Pennylane) avant le 15/12.

**Ce qu'on fait ensuite.** Étape 2 : le cahier des charges signé (la v1 du 05/12 sert de base), puis les étapes
3 à 5, toutes à partir de l'existant. Chaque document ancien est fusionné puis archivé.

Signature de Franck : « validé », le 05/12/2026 à 16 h 15 (heure de Paris).

**Ajout du 08/12/2026 (v1.1, DC32, à valider)** : budget = maximum gratuit, d'abord par l'abonnement Claude ; 0 € de services payants en plus sans accord de Franck ; tableau du budget au § 7.

---

## Contrôle de reprise (05/12/2026, 15 h 39 heure de Paris)

| | Constat | Source |
|---|---|---|
| Dernière décision | Critère 3 de « terminé » : Franck n'intervient que pour H1 à H4 (choix B) | mémoire `d20261204-6hvuju`, 05/12 14 h 01 ; `docs/DECISIONS.md` D10 |
| Point bloquant | Étapes 1 à 5 jamais validées ; collecte 2026 incomplète (COL2 : environ 50 % des fichiers LMNP lus, FCI, Chelsy et perso pas lancés) | `docs/PROMPT-CADRAGE-COMPTA.md` § 1 ; `docs/CAHIER-DES-CHARGES-COMPTA.md` § 4.1 |
| Prochaine action | Faire signer cette note, puis ouvrir l'étape 2 | `docs/PROMPT-CADRAGE-COMPTA.md` § 6 |
| Qui décide | Franck (H1) ; Claude construit et propose | `docs/CAHIER-DES-CHARGES-COMPTA.md` § 1 |

Déclarations 2025 du comptable (référence, non recomparées) : rangées dans OneDrive, dossiers « Compta LMNP »,
« 223 - Bilans et impôts » (sociétés) et « Impôts perso » ; liste dans la fiche « Fideliance : FCI, questions,
visio 25/11 » ; preuve de l'égalité dans `docs/ETAT-DES-LIEUX.md` § 4.

---

## 0. Historique et existant

Un mois de travail (depuis début novembre 2026), dont 48 h continues les 04 et 05/12. Par défaut, on garde.

| Morceau | Décision | Preuve ou raison |
|---|---|---|
| Moteur LMNP (2031, 2031 bis, 2033 A à D, 39 C) | **gardé** | 2025 = liasse déposée : `tests/liasse-lmnp-2025.test.js`, `tests/declaration-lmnp.test.js` |
| Impôts perso (2042, 2042 C PRO, 2044, DRI, 3916, cases N-1/N) | **gardé** | avis 2025 rejoué, 1 203 € : `tests/perso.mjs`, `tests/foncier.test.js`, `tests/dri3916.test.js`, `tests/comparer-cases.test.js` |
| Compta à partie double FCI et Chelsy (relevés, écritures, FEC, liasse 2065/2033, 2572) | **gardé** | FCI 2025 −41 422 €, Chelsy 4 349 € = liasses déposées : `tests/liasse-is.test.js`, `tests/ecritures.test.js` |
| Parts des SCI (Chelsy) | **gardé** | 146 + 1 872 + 1 943 € : `tests/participations.test.js` |
| Contrôles (second moteur, doublons, double lecture, règles datées, calendrier, plafond du réel simplifié, avant dépôt) | **gardé** | `docs/REGLES.md` C1 à C18, `docs/AUDIT-FAILLES.md` (18/18 fermées) |
| Audit en 16 tours (0 grave, 0 moyen au dernier) | **gardé** (preuve) | `docs/AUDIT-COMPTA-2026-12-05.md` |
| Fiches d'identité des pièces (`qg_pieces`) et 8 règles du robot de lecture | **gardé, à compléter** | code fait le 05/12 ; réel : environ 50 % LMNP (`docs/PLAN-COLLECTE-SANS-TROU.md`) |
| Boîte d'arrivée, banque qui juge pour les 4, veille des nouveautés (COL4 à COL8) | **à compléter** | `docs/CAHIER-DES-CHARGES-COMPTA.md` § 4.1 |
| Ligne d'arrivée (T9) | **à compléter** | codée le 05/12, jamais vérifiée à l'écran |
| Cas LMNP du 03/12 restés ouverts (D3, D4, D6, D8, D9, D13, E, G1) | **à vérifier** un par un | `docs/LMNP-CAHIER-DES-CHARGES.md` § 4 (états jamais revérifiés) |
| Trois plans LMNP (v1, v2, journal) | **à archiver** | remplacés par la méthode en 10 étapes (`docs/DECISIONS.md` § 4) |
| Copie du code dans OneDrive (`code/pb/`) | **à jeter** (accord de Franck pour supprimer) | un seul code source (`docs/REGLES.md` C8) |

Rien n'est à jeter dans le code compta.

## 1. Objectif

Dans les mots de Franck : « Je n'ai rien à faire : tu récupères tous les documents, tu fais tous les calculs et tu
m'avertis. Je ne dois rien avoir à vérifier. »

**Alerte.** La loi laisse Franck seul responsable de ses déclarations, même si l'erreur vient d'un logiciel ou d'une
IA : une erreur de bonne foi évite les majorations, pas le rappel d'impôt ni les intérêts. Seules les offres avec un
expert-comptable reprennent cette responsabilité (rapport du 05/12, sources Conseil d'État et lmnp-comptable.fr).

**Décidé par Franck le 05/12/2026 (Q-a, `docs/DECISIONS.md` D14).** Pour chaque déclaration, une seule **feuille de contrôle** : chaque
montant, sa case officielle dans l'ordre de saisie, sa pièce source, et l'état des contrôles. Franck la lit et la
signe avant d'envoyer. Elle entre dans H4.

## 2. Périmètre

**Dedans.** Les déclarations 2025 (preuve, déjà faite), 2026 (à déposer en 2027), puis chaque année. Toutes les
obligations, pas seulement « 4 déclarations » :

| Entité | Obligations |
|---|---|
| LMNP | 2031 + 2033 A à G, registre 39 C bien par bien, CFE, report en 2042 C PRO |
| Perso | 2042, 2042 C PRO, 2044 (parts de SCI), 2042 RICI (Pinel), 3916 (comptes à l'étranger, crypto compris) |
| FCI (SARL à associé unique, IS) et Chelsy Invest (société civile, IS) | 2065 + 2033, solde d'IS (2572), acomptes si l'IS dépasse 3 000 €, comptes annuels, décision d'approbation, dépôt au greffe, FEC, réception des factures électroniques |

**Dehors pour l'instant.** Le reste de Mon QG (tâches, mails, agenda) ; clients, devis et factures FCI.
**Sociétés suivies en contrôle seulement** (Othenys, SleepingParis, Les 3M, Freeriders, Les 5 Fantastiques, Le
Trident…) : proposé dehors, sauf ce qui entre dans un calcul déclaré (quote-part des SCI de Chelsy, revenus 2044).
Contradiction notée (`docs/DECISIONS.md` X2).

**Hors périmètre, noir sur blanc.** Mon QG ne dépose rien lui-même, ne se connecte pas à impots.gouv, ne garde
aucun mot de passe impots.gouv ou FranceConnect, ne fait pas de conseil d'optimisation, ne traite pas les impôts
d'autres personnes et n'est pas une plateforme agréée de factures.

**Options comparées.** (a) Mon QG seul, dépôt gratuit par ressaisie : 0 € hors IA et hébergement, Franck responsable.
(b) Mon QG prépare, un logiciel LMNP (180 à 300 €) et un télétransmetteur (2 liasses, environ 330 € HT) déposent :
environ 500 € par an, pas de ressaisie, Franck toujours responsable. (c) Un expert-comptable : 700 à 1 200 € pour la
LMNP seule, plus les sociétés ; seule option qui reprend la responsabilité. **Choix retenu : (a)**, déjà décidé le
05/12 (`docs/DECISIONS.md` D06), avec une relecture unique en 2027 (D07). Raison : 0 €, et l'atout que personne
n'offre : les 4 entités ensemble, avec des contrôles croisés (résultat LMNP = 2042 C PRO, parts de SCI = 2044 et
liasse Chelsy). Le passage à (b) reste possible si la ressaisie s'avère trop risquée.

## 3. Parties prenantes et rôles

| Qui | Rôle | Budget |
|---|---|---|
| Franck | décide, signe la feuille de contrôle, envoie, paie | — |
| Claude (une seule session) | construit, teste, surveille, prépare les brouillons | abonnement existant ; Claude en secours de Gemini accepté, par l'abonnement (D23) |
| Robots de nuit | collecte, lecture des papiers, pointage, contrôles, sauvegarde | gratuit (GitHub, Vercel) |
| Relecteur indépendant | relit 2026 une fois, sur la justesse seulement : expert-comptable, ou examen de conformité fiscale pour les sociétés | **100 € au plus** (décision du 05/12) ; risque : le marché commence vers 249 € (`docs/DECISIONS.md` X7) |
| Plateforme agréée de factures | reçoit les factures de FCI et Chelsy | Kolecto ou Pennylane, choix avant le 15/12/2026 |
| SIE (service des impôts des entreprises) | questions écrites par la messagerie de l'espace pro (ex. factures électroniques pour la LMNP) | — |
| Gérants des SCI | fournissent la 2072 avant fin avril | — |
| Fideliance | plus de mission compta ; fournit les derniers papiers 2025 (récépissés greffe) | — |
| Administration (DGFiP, greffe) | reçoit les dépôts | — |

## 4. Ce que Franck fait encore à la main

H1 choisir quand il y a un vrai choix · H2 se connecter quand un code SMS est demandé · H3 fournir un papier
introuvable ailleurs · H4 relire et signer la feuille de contrôle, envoyer, payer. **Tout autre besoin est un défaut**
et devient une exigence.

## 5. Définition de « terminé »

Les 3 critères verts en même temps, mesurés par l'outil :

1. **Ligne d'arrivée** : LMNP, perso, FCI, Chelsy à 100 % pour 2025 (**déjà atteint**, preuve
   `docs/ETAT-DES-LIEUX.md` § 4) et à jour pour 2026. Pour 2026, 100 % = tous les papiers sont là et tous les contrôles
   de cohérence sont verts (bilan équilibré, résultat 2033 = 2031/2065, résultat LMNP = case 2042 C PRO).
2. **30 nuits de suite sans alerte bloquante** des robots (collecte, lecture, contrôles, sauvegarde). Seule une alerte
   bloquante remet le compteur à zéro ; les mineures sont listées. Cette règle est écrite avant de lancer le compteur.
3. **Franck n'intervient que pour H1 à H4** sur ces 30 jours, vérifié dans le journal Mon QG (décision du 05/12).

Règles attachées : rien de nouveau tant que les 3 ne sont pas verts ; 0 défaut critique ouvert ; FEC de chaque société
accepté par Test Compta Demat ; plan B à la date fixée ; les 3 critères en haut de l'écran « Ligne d'arrivée » ; une
exigence n'est « faite » que si ses colonnes **Code** (fonction + test) et **Réel** (vérifiée sur les vraies données)
sont vertes.

## 6. Tableau d'avancement (à construire plus tard, calculé par l'outil)

Ce que Franck voit sans rien demander, à l'écran « Ligne d'arrivée » :

| Indicateur | Calcul | Étape où il est construit |
|---|---|---|
| Méthode : 10 étapes « à faire / en cours / validée », date, livrable | lu dans ce registre et les en-têtes de version | 6 |
| Déclarations : % par déclaration, ce qui manque en mots simples | Ligne d'arrivée (T9, existe) | 6 (vérif. réelle) |
| Exigences : faites / total, colonnes Code et Réel | matrice exigence → code → test | 5 |
| Robots : nuits sans alerte (vers 30), dernière alerte et sa cause | surveillance de nuit (existe) | 6 |
| Ce qu'on attend de Franck : une action H1 à H4 à la fois | guichet unique des questions (existe) | 6 |
| Échéances : compte à rebours, « date officielle » ou « calculée » | `config/calendrier.json` (existe) | 6 |
| Lois : loi de finances 2027 votée ou non, date de gel des règles | veille (existe, C14) | 6 |
| Collecte : opérations à justifier par entité | pointage bancaire (LMNP existe) | 6 |
| Préalables : espace pro par SIREN, plateforme choisie, relecteur choisi | nouveau | 6 |

Aucun pourcentage n'est donné « à l'œil ».

**État de la méthode au 05/12/2026** : étape 1 **validée** le 05/12 (cette note) ; étape 2 en cours ; étapes 2 à 5 jamais validées ; étapes 6 et 7
très avancées (lots livrés, tests verts) ; étapes 8 à 10 pas commencées pour 2026.

## 7. Contraintes

- **Dates 2027** (calculées, à remplacer par le calendrier DGFiP) : 2065 + 2033 le mardi 4/05 ; solde d'IS (2572) le
  mardi 18/05 ; 2031 le 5/04 en droit, repoussée en pratique (mi-mai en 2026) ; impôt perso fin mai ou début juin
  selon le département ; approbation des comptes au plus tard le 30/06, dépôt au greffe dans le mois. **On ne compte
  pas sur les 15 jours du dépôt en ligne** (contradiction avec `config/calendrier.json` : `docs/DECISIONS.md` X1).
- **Loi de finances 2027**, pas votée au 05/12 : l'article 7 plafonnerait l'amortissement LMNP à 2,5 % et 7 000 €,
  sauf pour les locations commencées avant le 1/10/2026 (version du Sénat ; les 5 meublés de Franck sont loués avant).
  D'où : règles de calcul rangées par année ; registre 39 C bien par bien avec le stock au 31/12/2026 ; cumul des
  amortissements déduits suivi à part (plus-value) ; date de gel des règles 2026 fixée après parution. Rien
  n'est appliqué d'avance (`docs/REGLES.md` C14).
- **Coût et budget (DC32, D23)** : le maximum se fait **gratuitement, d'abord par l'abonnement Claude de Franck**,
  puis par les offres gratuites (Vercel gratuit selon CLAUDE.md ; Gemini, Supabase, GitHub, Notion : formule et coût à
  relever, SRV1 à SRV8) ; règle de Franck du 03/11/2026 (« plus aucune
  dépense en dehors de l'abonnement Claude à 20 € », journal Mon QG), redite le 08/12/2026. « Claude en secours de
  Gemini » veut dire Claude **par l'abonnement**, pas par une clé API payée à part. Un service payant n'est proposé que
  si le gratuit ne suffit pas, avec son coût mesuré par mois ; il n'est activé qu'après l'accord de Franck et entre alors
  dans le tableau ci-dessous. **Budget mensuel maximum des services payants en plus de l'abonnement : 0 €.** Chaque
  service extérieur a son exigence (BUD1, SRV1 à SRV8 du cahier des charges).

  | Service payant | Compte qui paie | Coût mesuré par mois | Plafond mensuel accepté | Accord de Franck |
  |---|---|---|---|---|
  | Abonnement Claude | compte Claude de Franck (moyen de paiement à relever sur la facture) | 20 € (journal du 03/11/2026) ; coût en plus des robots GitHub qui utilisent son jeton : à relever | 20 € | déjà en place |
  | Clé API Claude (console.anthropic.com) | compte console séparé de l'abonnement (à relever) | à relever sur la console | 0 € (non acceptée) | aucun : à proposer avec son coût si le gratuit ne suffit pas |
  | Microsoft 365 (Outlook, OneDrive) | compte à relever sur la facture (SRV7) | à relever, y compris un éventuel coût de Microsoft Graph | à fixer | à relever |
  | Autres services (Gemini, Vercel, Supabase, GitHub, Notion) | à relever par service (SRV1 à SRV6, SRV8) | Vercel : 0 € (offre gratuite, CLAUDE.md) ; autres : à relever sur la page de facturation | 0 € | — |
- **Technique** : Vercel 60 s par appel et quota de mises en ligne par jour (un lot = une mise en ligne) ; pas de
  changement de structure Supabase par Claude.
- **Sécurité** : aucun secret affiché ; robot d'écran en lecture seule ; jamais de mot de passe impots.gouv.
- **Dépôt** : gratuit et fait soi-même (EFI) seulement au réel simplifié — c'est le cas des 3 entités (liasses 2025 en
  série 2033 ; plafonds surveillés par `api/_regime.js`). L'EFI n'importe aucun fichier : Mon QG sort les montants case
  par case, dans l'ordre de saisie, avec les numéros de ligne officiels, en commençant par les annexes 2033. Seul le
  certificat de dépôt prouve le dépôt. Une correction plus de 24 h après oblige à tout ressaisir.
- **Logiciel comptable** : FEC conforme par société, testé chaque année avec Test Compta Demat (5 000 € d'amende s'il
  manque ou s'il est faux) ; écritures non modifiables une fois validées (correction par écriture inverse), exercices
  clos ; FEC des années d'origine des déficits de FCI gardés tant qu'ils servent. **Le verrou des écritures demandera
  sans doute un changement de structure Supabase : décision de Franck** (à poser à l'étape 4).
- **Conservation 10 ans** des pièces et des données, avec empreinte et date de chaque fichier, et un export complet
  (CSV, PDF) qui ne dépend ni de Vercel, ni de Supabase, ni de Notion.
- **Factures électroniques** : réception par plateforme agréée obligatoire depuis le 1/09/2026 (FCI, assujettie à la
  TVA ; Chelsy Invest, sans compte de TVA dans sa balance 2025, traitée comme non assujettie, à confirmer au SIE), émission à partir du 1/09/2027. Mon QG importe depuis la plateforme et garde
  le fichier d'origine. LMNP : sources contradictoires, question écrite au SIE.
- **Données personnelles** : rien sur les locataires (pièces d'identité, avis d'impôt) n'est envoyé à une IA ;
  hébergement en Europe quand c'est possible ; option « pas d'entraînement » vérifiée par fournisseur ; double
  authentification sur les comptes qui mènent à impots.gouv.
- **IA** : elle classe et lit les papiers ; elle ne produit jamais seule un chiffre déclaré (double lecture, C12).

## 8. Risques et parades

| Risque | Parade |
|---|---|
| Papiers manquants | Ligne d'arrivée + boîte d'arrivée + banque qui juge (COL4, COL5) ; relance en brouillon Outlook |
| Sites à code SMS | séance du 10 de chaque mois (H2), dernier passage réussi affiché |
| Quotas d'IA ou crédit vide (panne du 08/12/2026 : quota Gemini et clé API Claude vides la même nuit) | secours indépendant du même portefeuille et du même quota, essayé pour de vrai (voies candidates : Gemini, offre gratuite à vérifier, et Claude par l'abonnement ; méthode à proposer à Franck, D24) ; alerte à Franck avant le vide (80 % d'un quota, 20 % ou 7 jours d'un crédit) ; pendant la panne « contrôle impossible », jamais vert ; reprise à la minute (règle 8 du robot) ; SRV1 à SRV3 |
| Fichiers illisibles | quarantaine visible, jamais comptés « reçus » (8 règles du robot) |
| Changement de loi | règles par année, sourcées et datées (C13, C14), date de gel |
| Oubli d'un point déjà réglé | registre des points réglés (C5), registre des décisions |
| Code de l'espace pro reçu trop tard | vérification en décembre 2026, SIREN par SIREN |
| Faute de frappe à la ressaisie | feuille dans l'ordre de saisie, puis totaux d'impots.gouv comparés à ceux de Mon QG |
| 2072 des SCI en retard | relance des gérants en avril, alerte si absente au 30/04 |
| Compte à l'étranger oublié au 3916 (1 500 € par compte et par an) | toute ligne qui disparaît d'une année sur l'autre est signalée (P3 étendu au 3916) |
| Déficits LMNP non préremplis (cases à confirmer sur la notice 2027) | contrôle du préremplissage |
| Terrain amorti, ou écart 2031 / 2042 C PRO | contrôles bloquants |
| Doublons et pièces manquantes | un statut par opération bancaire, relances automatiques |
| Fournisseur (IA, hébergement) qui disparaît | export complet en formats ouverts |
| Outil pas prêt à temps | **plan B daté** : le 15/03/2027, le dossier part chez un comptable, avec un mode d'emploi manuel par déclaration |
| Le cadrage déborde | 2 séances au plus ; sinon Claude le dit avec la cause |

## 9. Planning

Les liasses des sociétés et de la LMNP avant l'impôt perso.

| Quand | Quoi |
|---|---|
| 05-06/12/2026 | Étape 1 : cette note, signée |
| avant le 15/12/2026 | Espace pro par SIREN vérifié ; plateforme de factures choisie |
| 13/12/2026 | Étape 2 : cahier des charges signé |
| 20/12/2026 | Étape 3 : spécifications fonctionnelles signées (dont la feuille de contrôle) |
| 27/12/2026 | Étape 4 : spécifications techniques (verrou des écritures, export 10 ans) |
| 03/01/2027 | Étape 5 : plan de tests et de recette, une exigence = un test |
| dès parution (fin décembre ?) | Loi de finances 2027 intégrée, date de gel des règles 2026 |
| janvier-février 2027 | Étapes 6-7 : lots (collecte complète, FEC verrouillé, feuille de contrôle, export) ; papiers de décembre ; IFU au 15/02 |
| février-mars 2027 | Étape 8 : recette sur les vraies données 2026, PV signé |
| **15/03/2027** | Compteur des 30 nuits lancé ; **date du plan B** |
| 14/04/2027 | 30 nuits atteintes au plus tôt |
| avril 2027 | Relecture indépendante ; relance des gérants de SCI (2072) |
| **30/04/2027** | Liasses LMNP, FCI, Chelsy prêtes, feuilles signées |
| 4/05/2027 | Dépôt 2065 + 2033 (FCI, Chelsy) et 2031 + 2033 (LMNP) |
| 18/05/2027 | Solde d'IS (2572) |
| fin mai 2027 | Impôt perso |
| 30/06/2027, puis juillet | Approbation des comptes, dépôt au greffe |

## 10. Règles de suivi et plan de rangement

**Suivi.** Une seule session pilote la compta (D09). À chaque lot : cahier des charges (colonnes Code et Réel),
matrice, index et carte mis à jour dans le même changement. Chaque décision va dans `docs/DECISIONS.md`. Chaque
document porte une version et « remplace / remplacé par » ; signé en v1.0, il est figé.

**Garde-fou de la remise au propre.** Tous les tests verts et les chiffres 2025 identiques à l'euro près, vérifiés
automatiquement après chaque lot ; si un résultat bouge, le lot est annulé.

| Quoi | Ce qu'on fait | Étape |
|---|---|---|
| `LMNP-CAHIER-DES-CHARGES`, `MATRICE-EXIGENCES`, `PLAN-COLLECTE-SANS-TROU` | fusionnés dans le cahier des charges compta, puis `docs/archives/` « remplacé par » | 2 |
| `LMNP-PLAN-DE-TRAVAIL`, `LMNP-PLAN-V2`, `LMNP-JOURNAL-DE-PROJET` | archivés ; incidents repris dans le plan de tests | 2 |
| `ETAT-DES-LIEUX` | archivé après reprise dans le cahier des charges | 2 |
| `AUDIT-FAILLES`, `AUDIT-COMPTA-2026-12-05` | annexes du plan de tests | 5 |
| `LMNP-GUIDE-EXPLOITATION` | réécrit en guide d'exploitation compta | 10 |
| `docs/INDEX-DOCUMENTS.md` (**manque**) | créé : chaque document, rôle, version, en vigueur ou remplacé ; contrôlé par `tests/cartographie.test.js` | 2 |
| Carte de la compta dans `docs/CARTOGRAPHIE.md` (**manque**) : par déclaration, papier → collecte → fiche → calcul → contrôle → case, avec fichiers et robots | écrite | 4 |
| Matrice exigence → code → test (**partielle** : 22 exigences reliées aux tests, pas au code) | complète, tenue à chaque lot | 5 |
| Code | chaque lot remet au propre ce qu'il touche (noms, doublons, fonction reliée à une exigence) | 6 |

**Ce qui est complet** : carte du code (`docs/CARTOGRAPHIE.md`, `docs/INDEX-FICHIERS.md`, test C11).
**Ce qui manque** : index des documents, carte de la compta par déclaration, lien exigence → code.

## 11. Glossaire

| Mot | Sens |
|---|---|
| EFI | dépôt gratuit en ligne sur impots.gouv : on tape les montants case par case |
| EDI | dépôt par fichier, via un prestataire payant (obligatoire au réel normal) |
| FEC | fichier de toutes les écritures comptables, au format imposé, à remettre en cas de contrôle |
| 2031 | déclaration du résultat de la location meublée (LMNP) |
| 2033 (A à G) | annexes du régime simplifié : bilan, résultat, immobilisations, amortissements, déficits… |
| 2065 | déclaration de résultat d'une société à l'impôt sur les sociétés |
| 2572 | relevé de solde de l'impôt sur les sociétés |
| 39 C | règle qui reporte la part d'amortissement non déduite (l'amortissement ne crée pas de déficit) |
| 2042 C PRO | case de la déclaration perso où va le résultat LMNP |
| 2044 | revenus fonciers (dont les parts de SCI) |
| 3916 | déclaration des comptes à l'étranger (crypto compris) |
| 2072 | déclaration de résultat d'une SCI, envoyée par son gérant |
| Plateforme agréée | société autorisée par l'État à recevoir et émettre les factures électroniques |
| SIE | service des impôts des entreprises |
| Réel simplifié | régime des petites entreprises, qui permet le dépôt gratuit EFI |
| Feuille de contrôle | une page par déclaration : montant, case, pièce, contrôles ; Franck la signe |
| H1 à H4 | les seules actions de Franck : choisir, code SMS, papier introuvable, signer-envoyer-payer |
| Recette | contrôle final sur les vraies données, fermé par un PV signé |
| MoSCoW | priorité : indispensable, important, souhaitable, pas maintenant |
