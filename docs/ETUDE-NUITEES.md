# Étude : compter les nuits louées de façon sûre (Saint-Maurice, Arles, Courbevoie)

Recherche web du 07/12/2026, lecture seule. Chaque affirmation porte son lien. « NON CONFIRMÉ » = pas trouvé dans une source officielle.

## En une phrase

Une seule source par bien, celle qui voit **tous** les canaux de ce bien :
- **Arles** : l'API Smoobu (elle voit Booking, Airbnb, Abritel et le direct si tout passe par Smoobu).
- **Courbevoie** : le relevé mensuel de Cleerz (c'est Cleerz qui loue). À exiger avec la liste des séjours.
- **Saint-Maurice** : pas d'outil central, donc il faut assembler Booking + Airbnb + Abritel + direct. C'est le bien le plus risqué, et c'est aussi le seul qui a le plafond de 120.
- **Recoupement chaque année** : le relevé DAC7 que chaque plateforme envoie avant le 31 janvier. Il donne le « nombre de jours de location » par bien.

---

## 1. Plateforme par plateforme

### Booking.com (extranet admin.booking.com)

| Source | Accès pour un particulier | Ce qu'elle contient | Toute l'année d'un coup ? |
|---|---|---|---|
| Onglet **Réservations** de l'extranet (liste avec une colonne Statut) | Oui | n° de réservation, arrivée, départ, statut (OK / annulée / no-show) | Oui, par filtre de dates. Le bouton d'export CSV de cette liste : **NON CONFIRMÉ** par l'aide officielle (votre méthode actuelle s'en sert déjà) |
| **Relevé des réservations** (Finances > Relevés des réservations), en XLS ou CSV | Oui | Les réservations comprises dans la facture de commission, **classées par date de départ**, avec le montant par réservation | Non : un fichier par mois |
| API Connectivity (Reservations API) | **Non** : réservée aux « Connectivity Partners » (channel managers) qui remplissent des conditions d'entrée | Tout | Sans objet |
| Mails de réservation | Oui | Incomplets (seulement depuis le 18/09/2026, et les modifications ou annulations peuvent manquer) | Non |

Sources :
- La colonne Statut de l'onglet Réservations, et le relevé annuel des versements : https://partner.booking.com/en-us/help/payments-payouts-invoices/payments-bookingcom/joining-payments-bookingcom
- Relevé mensuel en XLS/CSV, facture établie sur la date de départ : https://partner.booking.com/en-us/help/commission-invoices-tax/invoices/reviewing-your-reservation-statement
- API réservée aux partenaires : https://developers.booking.com/connectivity/docs et https://developers.booking.com/connectivity/docs/reservations-api/reservations-overview
- Les no-shows doivent être marqués dans l'extranet (dans les 48 h après le départ pour ne pas payer de commission) : https://partner.booking.com/en-us/help/commission-invoices-tax/invoices/understanding-your-commission

**Le meilleur choix** : l'export de l'onglet Réservations sur l'année entière, en gardant le statut. Ensuite, recouper chaque mois avec le relevé des réservations (la date de départ sert de clé).

### Airbnb

- **Changement important** : vers septembre 2026, Airbnb a **supprimé l'export CSV de la liste des réservations** (le bouton « Voir toutes les réservations > Exporter »). Le support d'Airbnb l'a confirmé à des hôtes et les renvoie vers le CSV des gains. Source : forum officiel Airbnb, mais des messages d'hôtes et pas une page d'aide : https://communitycenter.airbnb.com/forum/074005e0-0626-4b7e-92f9-8bd3b1daab97/post/bGVnYWN5X2Nj_2293756 et https://community.withairbnb.com/t5/Support-with-your-bookings/Reservations-list-with-CSV-export-and-invoices-has-disappeared/m-p/2300463. Pour vous : un « export Réservations » Airbnb déposé après septembre 2026 n'est probablement plus le même fichier. **À vérifier dans le compte.**
- **Ce qui reste, d'après l'aide officielle** (https://www.airbnb.com/help/article/3632) :
  - le **CSV des gains** (Gains > À venir / Payés > Exporter CSV), filtrable par dates et par annonce. Il est fait pour l'argent : une même réservation peut tenir sur plusieurs lignes (versement, ajustement, etc.), donc il faut regrouper par code de réservation (HM…) ;
  - les **rapports mensuels et annuels en PDF**, avec les statistiques « nuits réservées » et la durée moyenne des séjours, par annonce. C'est un bon contrôle du total de l'année.
- **Flux iCal** (https://www.airbnb.com/help/article/99) : un événement par séjour. « Reserved » veut dire une réservation (avec le lien qui contient le code HM…), « Not available » veut dire un blocage. Les dates sont des jours entiers, sans heure. Les séjours annulés **disparaissent** du flux, et le flux ne montre que le présent et l'avenir, pas l'historique. Description du contenu : sources non officielles, https://renttools.io/blog/ical-feed-url-security et https://scin.es/en/guide/ical/. Le flux est utile pour voir l'avenir, pas pour l'historique.
- **API Airbnb** : réservée aux partenaires (logiciels de gestion), aucun accès pour un hôte seul. **NON CONFIRMÉ** sur une page officielle pendant cette recherche.

**Le meilleur choix** : CSV des gains « Payés » + « À venir » sur l'année, regroupé par code HM, puis total recoupé avec le rapport annuel PDF (nuits réservées par annonce).

### Abritel / Vrbo

- **Export du calendrier iCal** officiel, par annonce, avec une option pour inclure les réservations provisoires : https://aide.abritel.fr/articles/Export-your-reservation-calendar. Le flux ne garantit ni le n° de réservation ni le statut d'annulation.
- Un export CSV des réservations côté propriétaire : **NON CONFIRMÉ** (rien trouvé dans l'aide Abritel).
- API : seulement pour les logiciels partenaires connectés à Vrbo (voir par exemple https://www.ownerrez.com/support/articles/channel-management-vrbo-api-vs-vrbo-non-api, source non officielle).
- **Le meilleur choix** : la liste des réservations de l'Espace Propriétaire (relevé à la main) ou les mails, et le relevé DAC7 Abritel en fin d'année. Pour Arles, passer par Smoobu.

### Smoobu (Arles)

API officielle : https://docs.smoobu.com/
- **Point d'accès** : `GET https://login.smoobu.com/api/reservations`. Filtres possibles : `from`/`to`, `arrivalFrom`/`arrivalTo`, `departureFrom`/`departureTo`, `modifiedFrom`/`modifiedTo`, `apartmentId`, **`showCancellation=true`** (ajoute les réservations annulées), **`excludeBlocked=true`** (retire les blocages), `page` et `pageSize` (100 au plus par page).
- **Champs** : `id`, `reference-id` (le n° de réservation Airbnb ou Booking), `type` (`reservation` / `modification of booking` / `cancellation`), `arrival`, `departure`, `created-at`, `modifiedAt`, `apartment`, `channel` (le nom du canal), `is-blocked-booking`, le prix, le nombre d'adultes et d'enfants. Le nombre de nuits n'est pas fourni : il faut le calculer (départ − arrivée).
- **Clé API, attention** : l'ancienne « Api-Key » (Paramètres > Profil) est **arrêtée depuis le 31/10/2026**. Il faut créer une clé et un secret HMAC dans Paramètres > Avancé > Clés API, puis signer chaque requête. Si le robot Mon QG utilise l'ancienne clé, il ne marche plus.
- **Limite** : 700 requêtes par minute. Il existe aussi des webhooks (newReservation, updateReservation, cancelReservation) pour suivre les changements en direct.
- Une annulation reste dans Smoobu comme « réservation annulée » (paragraphe Cancel Reservation de la doc).
- **Peut-elle être la seule source pour Arles ?** Oui, si tous les canaux d'Arles sont connectés à Smoobu **et** si les locations en direct y sont saisies. Limite : un canal relié seulement par iCal (souvent Abritel) arrive sans n° ni prix, et une annulation sur ce canal fait juste disparaître le séjour. Lien utile : https://support.smoobu.com/hc/en-us/articles/360003170740-Use-the-Smoobu-API-get-an-API-key-set-up-webhooks-and-sign-your-requests

### Cleerz (Courbevoie, loué seulement par la conciergerie)

- Ce que Cleerz annonce publiquement : « Vous recevez un relevé clair chaque mois » et « relevé mensuel en ligne » (https://cleerz.com/, partie FAQ « Que comprend la gestion ? »).
- **NON CONFIRMÉ** : le contenu exact du relevé (liste des séjours avec dates ? n° de réservation ? canal ?), l'existence d'un espace propriétaire avec export CSV, et le logiciel utilisé. Les conciergeries s'appuient souvent sur un logiciel de gestion avec un portail propriétaire (exemples : https://bergpms.com/fr/fonctionnalites/comptabilite-proprietaires/ et Beds24), mais rien de public sur celui de Cleerz.
- **Ce qu'il faut demander à Cleerz, par écrit** :
  1. un export annuel des séjours de Courbevoie (une ligne par séjour : canal, n° de réservation, arrivée, départ, statut, montant) ;
  2. un accès en lecture à l'espace propriétaire ;
  3. les relevés mensuels de janvier à décembre.
- Les annonces sont probablement au nom de Cleerz. Dans ce cas, les relevés DAC7 de Courbevoie vont à Cleerz et pas au propriétaire. **NON CONFIRMÉ** : cela dépend du titulaire des comptes. Il faut demander à Cleerz qui reçoit les relevés DAC7.
- Courbevoie n'a pas de plafond de 120 nuits (ce n'est pas la résidence principale). Le compte sert à la compta et aux demandes de la mairie.

---

## 2. Les pièges

| Piège | Ce qu'il faut faire |
|---|---|
| Annulation tardive payée (frais d'annulation) | **0 nuit occupée**, même si l'argent compte en recette. Il faut séparer « nuits » et « recettes ». Booking facture une commission sur les frais d'annulation et de no-show (lien « understanding your commission » plus haut) |
| No-show | Personne n'a dormi, mais le logement était réservé. Pour le plafond de 120, le texte dit « loué » : **NON CONFIRMÉ** si un no-show compte. Prudence : le compter dans le 120 de Saint-Maurice, et le noter à part |
| Changement de dates | Garder la **dernière version** pour le même n° (Smoobu : `type=modification of booking`, `modifiedAt`). Avec un dédoublonnage « première ligne gardée », on peut garder les anciennes dates |
| Séjour sur deux mois ou deux années | Couper nuit par nuit : la nuit du 31/12 au 01/01 compte pour l'année de départ. Le plafond se compte par année civile (art. L324-1-1 IV) |
| Blocages par le propriétaire | Smoobu : `is-blocked-booking=true`. Airbnb iCal : « Not available ». Ne jamais les compter |
| Fuseau horaire | Toujours utiliser les dates seules (AAAA-MM-JJ), jamais de date-heure convertie en UTC (sinon décalage d'un jour). Smoobu et iCal donnent des dates sans heure |
| Le relevé Booking classe les séjours par **mois de départ** | Ne pas s'en servir pour répartir les nuits par mois, seulement pour vérifier |
| Même séjour vu deux fois (mail + export + Smoobu) | Clé unique = plateforme + n° de réservation (le `reference-id` de Smoobu = le n° Booking ou Airbnb) |
| Plateformes et 120 jours | Chaque plateforme ne bloque qu'au-delà de 120 jours **réservés chez elle** (art. L324-2-1 II). C'est au loueur de faire le total toutes plateformes |

---

## 3. Obligations françaises

- **120 jours par année civile** pour la résidence principale. La commune peut descendre jusqu'à 90 jours. Amende civile jusqu'à 15 000 €. La **commune peut demander, jusqu'au 31/12 de l'année suivante, le nombre de jours loués** de chaque meublé (résidence principale ou non), avec réponse sous un mois : art. L324-1-1 IV et V, en vigueur depuis le 20/05/2026, https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000050623378 (loi n° 2024-1039 du 19/11/2024 : https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000050612711). Il faut donc **garder le détail deux ans**.
- **Déclaration avec enregistrement sur le téléservice national** (numéro à afficher sur les annonces) depuis le 20/05/2026 (même article, III). Le cerfa 14004 (déclaration en mairie) est l'ancien régime : https://www.formulaires.service-public.gouv.fr/cerfas/14004
- **Les plateformes envoient leurs données d'activité** à un organisme public unique. La commune est prévenue si une résidence principale dépasse 120 jours (art. L324-2-1 II) : https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006074073/LEGISCTA000006158462/
- Résumés officiels : https://www.economie.gouv.fr/particuliers/impots-et-fiscalite/gerer-mon-impot-sur-le-revenu/location-meublee-de-tourisme-quelles-sont-les-regles-respecter-pour-sa-residence et https://www.service-public.gouv.fr/particuliers/actualites/A18880
- « Jours » ou « nuits » : le texte dit « jours ». En pratique, on compte une journée louée par nuit. **NON CONFIRMÉ** par un texte d'application.
- **DAC7** : chaque plateforme envoie au loueur un récapitulatif annuel. Le modèle officiel (https://www.impots.gouv.fr/sites/default/files/media/1_metier/3_partenaire/tiers_declarants/cdc_td_bilateral/dac7-attestation-annuelle-personne-physique.pdf) donne, par trimestre, le montant net, le **nombre d'opérations**, les commissions et les taxes, puis **par bien loué : adresse, n° d'enregistrement, nombre de jours de location, type de location**. Cadre officiel : https://www.impots.gouv.fr/transfert-dinformations-en-application-des-dispositifs-dpi-dac7-plateformes-deconomie-collaborative (art. 1649 ter A à E du CGI). Pour les revenus 2026, la date limite d'envoi est le 31/01/2027 (source non officielle : https://www.kreezalid.com/fr/blog/releve-annuel-vendeurs-marketplace-dac7).
  → **C'est un bon recoupement** : jours DAC7 de chaque plateforme = jours calculés par Mon QG pour ce bien et cette plateforme. Il ne remplace pas le calcul : il arrive une fois par an, sans le détail mois par mois, et la façon de compter les jours (annulations payées, no-shows) n'est pas définie. Smoobu n'est pas une plateforme de réservation et n'envoie pas de DAC7.

---

## 4. Ce que font les outils existants

- **Channel managers** (Smoobu, Beds24, Lodgify, etc.) : ils comptent les nuits à partir de leur propre agenda, qui regroupe tous les canaux. Le statut d'annulation et les blocages sont des champs à part (voir l'API Smoobu plus haut). C'est la méthode la plus sûre, mais seulement pour les canaux vraiment connectés par API.
- **Logiciels de conciergerie** : un portail propriétaire avec réservations et relevés mensuels (exemple : https://bergpms.com/fr/fonctionnalites/comptabilite-proprietaires/).
- **Logiciels de compta LMNP** : ils se servent surtout des recettes (DAC7, relevés), pas des nuits. Exemple : https://comptalocatif.fr/blog/dac7-airbnb-fisc/ (non officiel). Aucun n'a été trouvé qui garantisse le compteur de 120 toutes plateformes : **NON CONFIRMÉ**.

---

## 5. Recommandation

### La meilleure source par bien

| Bien | Source principale | Recoupement |
|---|---|---|
| Arles | API Smoobu (HMAC), `showCancellation=true` + `excludeBlocked=true`, toute l'année par `from`/`to` | Export Booking et Airbnb des séjours d'Arles, DAC7 |
| Courbevoie | Export annuel des séjours **demandé à Cleerz**, plus les relevés mensuels | Total des relevés Cleerz ; DAC7 si les comptes sont au nom du propriétaire |
| Saint-Maurice | Booking : onglet Réservations (année entière). Airbnb : CSV des gains regroupé par code HM. Abritel : liste de l'Espace Propriétaire. Direct : liste écrite | Rapport annuel Airbnb (nuits réservées), relevés Booking, DAC7 de chaque plateforme |

### Écart avec la méthode actuelle

1. L'« export Réservations » Airbnb n'existe probablement plus depuis septembre 2026 : la source Airbnb est peut-être cassée sans que personne l'ait remarqué.
2. L'ancienne clé API Smoobu ne marche plus depuis le 31/10/2026 (si le robot l'utilise).
3. Courbevoie n'a pas de source définie, alors que c'est Cleerz qui détient les données.
4. Les changements de dates ne sont pas gérés (le dédoublonnage par n° doit garder la **dernière** version).
5. Pas de recoupement annuel (DAC7, rapport annuel Airbnb).
6. Pas de règle écrite pour les no-shows et les annulations payées, ni sur le fuseau horaire.
7. Contrôle manquant : un total toutes plateformes pour Saint-Maurice, avec une alerte avant 120.

### À changer, par priorité

1. **Tout de suite** : vérifier que la clé Smoobu est bien une clé HMAC. Sinon, en créer une et adapter l'appel.
2. **Tout de suite** : vérifier ce que contient le dernier export Airbnb déposé. S'il manque, passer au CSV des gains (Payés + À venir) regroupé par code HM.
3. **Cette semaine** : écrire à Cleerz pour obtenir l'export annuel des séjours de Courbevoie et un accès à l'espace propriétaire, et savoir qui reçoit les DAC7.
4. Dédoublonner par plateforme + n° en gardant la version la plus récente. Retirer les annulations, même payées. Compter les no-shows à part (et dans le 120 par prudence).
5. Compteur Saint-Maurice : total toutes plateformes + direct, réservations futures comprises, avec une alerte à 100 nuits.
6. En janvier : rapprocher chaque relevé DAC7 (jours par bien) du calcul Mon QG, puis le rapport annuel Airbnb.
7. Garder le détail des nuits de chaque bien jusqu'au 31/12 de l'année suivante (la mairie peut le demander).

---

## 6. Vérification sur les vrais fichiers de Franck (07/12/2026, après-midi, point 19)

Pourquoi cette partie : la source des nuits Airbnb a changé trois fois le 07/12 (CSV des gains, puis export « Réservations terminées », puis rapport PDF), chaque fois sur la foi d'un article ou d'une aide en ligne, jamais d'un vrai fichier. Ici, chaque source est ouverte et comparée à une deuxième source indépendante.

| Source | Fichier réel lu | Ce qu'il contient vraiment | Verdict |
|---|---|---|---|
| Rapport de revenus Airbnb (PDF mensuel) | `LMNP26/Saint-Maurice/2026-01 - Airbnb - Rapport revenus janvier - Saint-Maurice.pdf`, `LMNP26/Courbevoie/2026-02 …fevrier…pdf`, `LMNP26/Courbevoie/2026-04 …avril…pdf` | « Nuits réservées » par annonce, sans dates de séjour | **Faux pour compter les nuits d'un mois.** Comparé au rapport Cleerz (liste des séjours avec dates) pour l'annonce « PRS - T1 Paix - Chelli » : janvier 28 = 28, mais février 13 ≠ 11 et avril 3 ≠ 5 (le séjour HMB2WFJ34C du 10 au 12/04 manque au rapport Airbnb d'avril). Le chiffre suit les revenus du mois, pas les nuits passées. Ne sert pas au compteur. |
| Rapport de gestion mensuel Cleerz (Courbevoie) | `112-Courbevoie/3 - Factures/Cleerz 2026/2026-01 … (fiche1).pdf`, `2026-02 …`, `2026-04 …`, `LMNP26/Courbevoie/2026-10 - Rapport gestion Cleerz - Courbevoie.pdf` | Une ligne par séjour : arrivée, départ, code, plateforme, statut (Active / Annulée / Refusée), nuits | **Bonne source pour Courbevoie.** Nuits de la ligne = départ − arrivée sur toutes les lignes lues. Janvier : 28 nuits, comme Airbnb (2 sources d'accord). Deux logements Cleerz (« PRS - T1 Paix - Chelli » et « … Chelli III ») : leur rattachement à Courbevoie est à confirmer par Franck. |
| Facture de commission Booking (PDF mensuel) | `LMNP26/Saint-Maurice/2026-11-03 - Booking - Commission octobre - 1257,82 € - Saint-Maurice.pdf` | Montants seulement, aucune nuit ; renvoie à « Comptabilité > Relevés de réservations » de l'extranet | Ne sert pas au compteur. |
| « Revenus Booking.com Saint-Maurice » (CSV) | `LMNP26/Saint-Maurice/2026-10 Revenus Booking.com Saint-Maurice.csv` | Mois et montant, aucune nuit | Ne sert pas au compteur. |
| Mails Booking « La demande de X a été confirmée » | Outlook, octobre 2026 | N° de réservation, sans dates de séjour | Ne sert pas au compteur. |
| Mail Airbnb « Réservation confirmée » | Outlook, 01/10/2026 (Kimberly, arrivée le 2 déc.) | Arrivée seulement dans l'objet ; un seul séjour | Incomplet (pas avant le 18/09/2026). |

### Ce qui manque vraiment pour Saint-Maurice 2026 (aucun fichier dans OneDrive)
1. **Airbnb** : un export avec une ligne par séjour. Candidat : CSV « Paiements effectués » + « À venir » (Revenus > Paiements effectués > Exporter en CSV, chemin déjà écrit dans l'appli). À valider sur un vrai fichier 2026 avant de coder sa lecture.
2. **Booking** : « Relevés de réservations » (Comptabilité, un par mois), chemin donné par la facture Booking elle-même. À valider sur un vrai fichier.
3. **Abritel** : utilisé ou non à Saint-Maurice en 2026 ? Aucune trace 2026 trouvée.
4. **Locations directes 2026** : seule trace, Gervais 25/01 → 07/03 (journal du 07/12, hors courte durée).

### Recommandation
Abandonner le rapport PDF Airbnb pour les nuits. Compteur bâti sur des listes de séjours datés seulement (Cleerz pour Courbevoie ; exports Airbnb et Booking pour Saint-Maurice, lus seulement après contrôle d'un vrai fichier). Tant qu'un export manque, le mois est « incomplet » avec le fichier à fournir.

### Mise à jour du 08/12/2026 : exports Airbnb déposés par le robot du PC
Fichiers lus : `LMNP26/Saint-Maurice/Airbnb - Montant payé - toutes dates (export 2026-12-08).csv` (297 lignes) et `Airbnb - À venir (export 2026-12-08).csv`.
- Une ligne « Réservation » par séjour : code, statut, **Date de début**, **Date de fin**, **Nuits**, logement. Dates au format **mois/jour/année** (preuve : HMNTAH3WDR « 12/02/2026 » = arrivée le 2 décembre, comme le mail Airbnb du 01/10 ; HMC4M2AE5H « 04/15/2026 → 04/18/2026, 3 nuits » = rapport Cleerz d'avril 15/04 → 18/04, 3 nuits).
- Lignes à ne pas compter comme séjours : « Payout », « Régularisation de la résolution », « Versement de résolution » (même code qu'une réservation déjà listée).
- Saint-Maurice (« Cosy / Porte De Paris / Parc Floral / Parking ») en 2026 : HMTQPSF5Q5 du 01/01 au 04/01 (3 nuits, courte durée ; revenu brut 439 € = rapport PDF Airbnb de janvier, 2 sources d'accord) et HMNTAH3WDR du 02/12/2026 au 02/02/2027 (62 nuits, plus de 30 : hors courte durée).
- **Limite trouvée** : le séjour HMB2WFJ34C (10 → 12/04/2026, « Active » chez Cleerz, Courbevoie) n'est pas dans l'export « Montant payé ». L'export ne suffit donc pas seul pour Courbevoie : là, le rapport Cleerz reste la source. Pour Saint-Maurice (annonce de Franck, versements à Franck), contrôle par le revenu du rapport PDF Airbnb de chaque mois et par le DAC7 de janvier.
- Annonce « Charmant T1 type loft Proche La Défense/Paris » = Courbevoie (mêmes codes que le rapport Cleerz « PRS - T1 Paix - Chelli »).

### Mise à jour du 08/12/2026 (soir) : Booking, deux sources d'accord

- **Source 1** : « Booking - Relevé de versements 2026 (export 2026-12-08).csv » (LMNP26/Saint-Maurice). Une ligne « Réservation » par séjour : numéro, Date d'arrivée, Date de départ (AAAA-MM-JJ), Statut (OK / Annulée), Nuitées, Identifiant de l'établissement. Ne pas compter : « (Payout) », « Ajustement de la commission », « Dépôt de garantie » (même numéro qu'un séjour).
- **Source 2** : les 11 relevés mensuels « reservationstatements_2026-MM.xls » (LMNP26/Saint-Maurice/Booking relevés 2026), un par mois de **départ**. Chaque ligne : numéro, Check-in, Check-out, Room nights, Status (OK / CANCELLED), Hotel id, **ville**. Les annulations y sont aussi (0 nuit).
- Établissement → bien, lu dans le relevé (colonne City) : 6526564 = Saint-Maurice ; 6144915 = Arles. 16012647 (Courbevoie) n'est pas dans ces relevés mensuels, mais il est dans le relevé de versements CSV (7 réservations jusqu'en avril, versées sur le compte de Cleerz) : pris comme source en plus de Cleerz.
- Les deux sources donnent les **mêmes séjours OK** pour Saint-Maurice de janvier à novembre (dates et nuits identiques). Novembre : un seul départ Saint-Maurice (5884092572, nuit du 31/10). Décembre : pas encore de relevé → « incomplet ».
- Nuits courte durée Saint-Maurice 2026 (arrivée comptée, départ non) : janv 4 (Airbnb 3 + Booking 1), févr 0, mars 12, avr 8, mai 16, juin 10, juil 13, août 15, sept 14, oct 23, nov 0 → **115 de janvier à novembre**. Décembre incomplet. Hors 120 : Gervais (direct, 25/01 → 07/03) et HMNTAH3WDR (Airbnb, 62 nuits).
- Reste inconnu : Abritel et autres locations directes 2026 à Saint-Maurice (pas de source lue).

- Décision de Franck (08/12/2026, soir) : pas d'Abritel ni de location en direct à Saint-Maurice en 2026 (« s'il n'y a rien d'écrit, ça doit être le cas ») ; loué en moyenne durée du 02/12/2026 à février 2027, hors compteur. Booking (112 nuits) est sûr (deux sources) ; Airbnb (3 nuits en janvier) est recoupé en janvier seulement : les mois restent « à vérifier » tant que l'export Airbnb n'est pas recoupé pour les autres mois.

## 7. Formats constatés le 21/12/2026 (lot 31 : nuits depuis la base)

Depuis le lot 31, les nuits ne se lisent plus dans les CSV : elles viennent des faits rangés par le robot « Comptes intermédiaires » (une ligne d'export = un fait, valeurs imprimées seulement). Formats lus dans ces faits :
- **Abritel, export « Revenus »** (CSV « ; ») : colonnes « N° de propriété », « N° de réservation », « Statut de réservation », « Arrivée » et « Départ » (date en toutes lettres, « 3 avril 2031 »), « Nuitées », « Date de paiement », « Montant brut de la réservation », « Déductions », « Montant du paiement », « Devise de paiement ». Une réservation peut avoir plusieurs lignes (paiement, remboursement négatif plus tard) : elles sont regroupées par n°. Statuts lus : « Réservée », « Annulée ». L'export d'une année contient les paiements de cette année : les séjours de fin décembre se prouvent par un paiement de l'export de l'année suivante, ceux de début janvier par l'export de l'année précédente.
- **Airbnb, export « Montant payé - toutes dates »** (CSV « , », date de l'export dans le nom du fichier) : colonnes « Date » (date de la ligne de versement), « Type » (« Payout », « Réservation », « Régularisation de la résolution », « Versement de résolution »), « Code de confirmation », « Statut de la réservation », « Date de début », « Date de fin » (mois/jour/année), « Nuits », « Logement ». Seul le type « Réservation » est un séjour. Statuts lus comme séjour : « Ancien voyageur », « Séjour en cours », « Confirmée », « À venir » ; aucun libellé d'annulation n'a été vu sur un vrai export (une annulation reste « à vérifier »).
- Couverture mesurée dans ces faits (jamais une marge supposée) : Abritel, plus grand écart arrivée → paiement des lignes positives ; Airbnb, plus grand écart arrivée → date de la ligne, + 1 jour. Booking, conciergerie et contrats : pas encore rangés en faits, mois « incomplet » avec la pièce à fournir.
